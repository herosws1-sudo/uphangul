import {
  comparePositions,
  hwp,
  hwpToPx,
  orderRange,
  paragraphText,
  type CharShape,
  type EditorState,
  type Paragraph,
  type Position,
} from '@kword/doc-model';
import type { Result } from '@kword/shared';
import {
  useCallback,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type MouseEvent,
} from 'react';
import { describeError } from '../commands';
import { useApp, useServices } from '../context';
import { caretAt, collapsed, moveCaret, type CaretMove } from '../state/caret';
import {
  deleteSelection,
  pressBackspace,
  pressDelete,
  pressEnter,
  selectedText,
  typeText,
} from '../state/editing';
import { ContextMenu } from './ContextMenu';

const MOVES: Readonly<Record<string, CaretMove>> = {
  ArrowLeft: 'left',
  ArrowRight: 'right',
  ArrowUp: 'up',
  ArrowDown: 'down',
  Home: 'lineStart',
  End: 'lineEnd',
};

const charStyle = (shape: CharShape | undefined, zoom: number): CSSProperties =>
  shape
    ? {
        fontFamily: `'${shape.fontFace}', var(--kw-font-doc)`,
        fontSize: `${hwpToPx(shape.size, zoom)}px`,
        fontWeight: shape.bold ? 700 : 400,
        fontStyle: shape.italic ? 'italic' : 'normal',
        textDecoration:
          [shape.underline ? 'underline' : '', shape.strike ? 'line-through' : ''].join(' ').trim() || 'none',
        color: shape.color,
      }
    : {};

interface Segment {
  readonly start: number;
  readonly text: string;
  readonly style: CSSProperties;
  readonly selected: boolean;
}

/** Cut runs at selection edges so the selection can be painted. */
const segmentsOf = (
  p: Paragraph,
  shapes: Readonly<Record<string, CharShape>>,
  zoom: number,
  selStart: number,
  selEnd: number,
): Segment[] => {
  const out: Segment[] = [];
  let pos = 0;
  for (const run of p.runs) {
    const cuts = [0, run.text.length, selStart - pos, selEnd - pos]
      .filter((c) => c >= 0 && c <= run.text.length)
      .sort((a, b) => a - b);
    for (let i = 0; i < cuts.length - 1; i++) {
      const a = cuts[i] ?? 0;
      const b = cuts[i + 1] ?? 0;
      if (a === b) continue;
      out.push({
        start: pos + a,
        text: run.text.slice(a, b),
        style: charStyle(shapes[run.charShape], zoom),
        selected: pos + a >= selStart && pos + b <= selEnd,
      });
    }
    pos += run.text.length;
  }
  return out;
};

/** Find the model position under the pointer from the DOM text layout. */
const positionFromPoint = (x: number, y: number, fallback: Position): Position => {
  const range = document.caretRangeFromPoint?.(x, y);
  const node = range?.startContainer;
  const span = node?.nodeType === Node.TEXT_NODE ? node.parentElement : node instanceof Element ? node : null;
  const seg = span?.closest<HTMLElement>('[data-start]');
  const para = span?.closest<HTMLElement>('[data-block]');
  if (!para) return fallback;
  const block = Number(para.dataset['block']);
  const section = Number(para.dataset['section']);
  if (!seg || !range) return { section, block, offset: Number(para.dataset['length']) };
  return {
    section,
    block,
    offset: Number(seg.dataset['start']) + (node?.nodeType === Node.TEXT_NODE ? range.startOffset : 0),
  };
};

export function DocumentPage() {
  const { store, commands } = useServices();
  const state = useApp((s) => s.history.present);
  const zoom = useApp((s) => s.zoom);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const composingRef = useRef(false);
  const [composition, setComposition] = useState('');
  const [focused, setFocused] = useState(false);
  const [menu, setMenu] = useState<{ x: number; y: number } | undefined>(undefined);
  const closeMenu = useCallback(() => setMenu(undefined), []);

  const section = state.doc.sections[0];
  if (!section) return null;
  const { page } = section;
  const px = (v: number) => hwpToPx(hwp(v), zoom);
  const [selFrom, selTo] = orderRange(state.selection.anchor, state.selection.head);

  const apply = (fn: (s: EditorState) => Result<EditorState>) => {
    const r = store.getState().edit(fn);
    if (!r.ok) store.getState().notify(describeError(r.error), 'error');
  };

  const commitInput = () => {
    const el = inputRef.current;
    if (!el || el.value === '') return;
    const text = el.value;
    el.value = '';
    setComposition('');
    apply((s) => typeText(s, text));
  };

  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (composingRef.current || e.nativeEvent.isComposing) return;
    const id = commands.findByEvent(e.nativeEvent);
    if (id) {
      e.preventDefault();
      const r = commands.execute(id, store);
      if (!r.ok) store.getState().notify(describeError(r.error), 'error');
      return;
    }
    const move = MOVES[e.key];
    if (move) {
      e.preventDefault();
      const { selection, doc } = store.getState().history.present;
      const head = moveCaret(doc, selection.head, move);
      store.getState().setSelection(e.shiftKey ? { anchor: selection.anchor, head } : caretAt(head));
      return;
    }
    if (e.key === 'Enter') {
      e.preventDefault();
      apply(pressEnter);
    } else if (e.key === 'Backspace') {
      e.preventDefault();
      apply(pressBackspace);
    } else if (e.key === 'Delete') {
      e.preventDefault();
      apply(pressDelete);
    }
  };

  const onMouseDown = (e: MouseEvent<HTMLDivElement>) => {
    e.preventDefault();
    const current = store.getState().history.present.selection;
    if (e.button === 2) {
      // Right click keeps an existing range so it can be cut/copied from the menu.
      if (collapsed(current))
        store.getState().setSelection(caretAt(positionFromPoint(e.clientX, e.clientY, current.head)));
      inputRef.current?.focus();
      return;
    }
    const at = positionFromPoint(e.clientX, e.clientY, current.head);
    store.getState().setSelection(e.shiftKey ? { anchor: current.anchor, head: at } : caretAt(at));
    inputRef.current?.focus();
  };

  const pageStyle: CSSProperties = {
    width: px(page.width),
    minHeight: px(page.height),
    paddingLeft: px(page.margins.left),
    paddingRight: px(page.margins.right),
    paddingTop: px(page.margins.top + page.margins.header),
    paddingBottom: px(page.margins.bottom + page.margins.footer),
  };

  return (
    <div className="kw-canvas">
      <div
        className="kw-page"
        style={pageStyle}
        onMouseDown={onMouseDown}
        onContextMenu={(e) => {
          e.preventDefault();
          setMenu({ x: e.clientX, y: e.clientY });
        }}
        data-focused={focused}
      >
        <textarea
          ref={inputRef}
          className="kw-input-sink"
          aria-label="문서 본문 입력"
          aria-multiline="true"
          autoCapitalize="off"
          spellCheck={false}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          onKeyDown={onKeyDown}
          onCompositionStart={() => {
            composingRef.current = true;
          }}
          onCompositionUpdate={(e) => setComposition(e.data)}
          onCompositionEnd={() => {
            composingRef.current = false;
            commitInput();
          }}
          onChange={() => {
            if (!composingRef.current) commitInput();
          }}
          onCopy={(e) => {
            e.preventDefault();
            e.clipboardData.setData('text/plain', selectedText(store.getState().history.present));
          }}
          onCut={(e) => {
            e.preventDefault();
            e.clipboardData.setData('text/plain', selectedText(store.getState().history.present));
            apply(deleteSelection);
          }}
          onPaste={(e) => {
            e.preventDefault();
            const text = e.clipboardData.getData('text/plain');
            if (text !== '') apply((s) => typeText(s, text));
          }}
        />
        {section.blocks.map((block, bi) => {
          if (block.kind === 'opaque')
            return (
              <div key={block.id} className="kw-opaque" title={block.reason}>
                보존된 개체 ({block.reason})
              </div>
            );
          const shape = state.doc.styles.paraShapes[block.paraShape];
          const here: Position = { section: 0, block: bi, offset: 0 };
          const len = paragraphText(block).length;
          const inSel =
            comparePositions({ ...here, offset: len }, selFrom) >= 0 && comparePositions(here, selTo) <= 0;
          const selStart = inSel ? (selFrom.block === bi ? selFrom.offset : 0) : -1;
          const selEnd = inSel ? (selTo.block === bi ? selTo.offset : len) : -1;
          const caretHere = state.selection.head.block === bi;
          const segments = segmentsOf(block, state.doc.styles.charShapes, zoom, selStart, selEnd);
          const caretOffset = state.selection.head.offset;
          const before = segments.filter((s) => s.start < caretOffset);
          const after = segments.filter((s) => s.start >= caretOffset);
          const renderSeg = (s: Segment, text = s.text, start = s.start) => (
            <span
              key={start}
              data-start={start}
              style={s.style}
              className={s.selected && !collapsed(state.selection) ? 'kw-sel' : undefined}
            >
              {text}
            </span>
          );
          const firstRun = block.runs[0];
          const firstShape = firstRun ? state.doc.styles.charShapes[firstRun.charShape] : undefined;
          return (
            <p
              key={block.id}
              data-section={0}
              data-block={bi}
              data-length={len}
              className="kw-para"
              style={{
                textAlign: shape?.align ?? 'justify',
                lineHeight: `${shape?.lineSpacingPercent ?? 160}%`,
                minHeight: `${hwpToPx(firstShape?.size ?? hwp(1000), zoom) * ((shape?.lineSpacingPercent ?? 160) / 100)}px`,
                ...charStyle(firstShape, zoom),
              }}
            >
              {caretHere ? (
                <>
                  {before.map((s) => {
                    const end = s.start + s.text.length;
                    if (end <= caretOffset) return renderSeg(s);
                    return renderSeg(s, s.text.slice(0, caretOffset - s.start));
                  })}
                  {composition !== '' && <span className="kw-composition">{composition}</span>}
                  <span className="kw-caret" data-visible={focused} aria-hidden="true" />
                  {before
                    .filter((s) => s.start + s.text.length > caretOffset)
                    .map((s) => renderSeg(s, s.text.slice(caretOffset - s.start), caretOffset))}
                  {after.map((s) => renderSeg(s))}
                </>
              ) : (
                segments.map((s) => renderSeg(s))
              )}
            </p>
          );
        })}
      </div>
      {menu && <ContextMenu x={menu.x} y={menu.y} onClose={closeMenu} />}
    </div>
  );
}
