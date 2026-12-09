import {
  hwp,
  hwpToPx,
  paragraphText,
  type CharShape,
  type OpaqueBlock,
  type Paragraph,
  type StyleSheet,
} from '@kword/doc-model';
import { memo, type CSSProperties } from 'react';

/** Fallbacks when a paragraph has no shape (HWPX sample defaults: 10pt, 160%). */
const DEFAULT_CHAR_SIZE = 1000;
const DEFAULT_LINE_SPACING = 160;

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

interface ParagraphViewProps {
  readonly block: Paragraph;
  readonly si: number;
  readonly bi: number;
  readonly styles: StyleSheet;
  readonly zoom: number;
  /** Selected character range in this paragraph, or -1 when it has none. */
  readonly selStart: number;
  readonly selEnd: number;
  /** Caret offset when the caret is in this paragraph, otherwise -1. */
  readonly caretOffset: number;
  /** IME text being composed at the caret. */
  readonly composition: string;
  readonly focused: boolean;
}

/** One paragraph. Memoised: blocks keep their identity across edits elsewhere in the document. */
export const ParagraphView = memo(function ParagraphView({
  block,
  si,
  bi,
  styles,
  zoom,
  selStart,
  selEnd,
  caretOffset,
  composition,
  focused,
}: ParagraphViewProps) {
  const px = (v: number) => hwpToPx(hwp(v), zoom);
  const shape = styles.paraShapes[block.paraShape];
  const len = paragraphText(block).length;
  const segments = segmentsOf(block, styles.charShapes, zoom, selStart, selEnd);
  const renderSeg = (s: Segment, text = s.text, start = s.start) => (
    <span key={start} data-start={start} style={s.style} className={s.selected ? 'kw-sel' : undefined}>
      {text}
    </span>
  );
  const firstRun = block.runs[0];
  const firstShape = firstRun ? styles.charShapes[firstRun.charShape] : undefined;
  const lineSpacing = shape?.lineSpacingPercent ?? DEFAULT_LINE_SPACING;
  const caretHere = caretOffset >= 0;
  const before = segments.filter((s) => s.start < caretOffset);
  const after = segments.filter((s) => s.start >= caretOffset);
  return (
    <p
      data-section={si}
      data-block={bi}
      data-length={len}
      className="kw-para"
      style={{
        textAlign: shape?.align ?? 'justify',
        lineHeight: `${lineSpacing}%`,
        minHeight: `${hwpToPx(firstShape?.size ?? hwp(DEFAULT_CHAR_SIZE), zoom) * (lineSpacing / 100)}px`,
        paddingTop: shape ? px(shape.spaceBefore) : 0,
        paddingBottom: shape ? px(shape.spaceAfter) : 0,
        paddingLeft: shape ? px(shape.marginLeft) : 0,
        paddingRight: shape ? px(shape.marginRight) : 0,
        textIndent: shape ? px(shape.indentFirstLine) : 0,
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
});

/** Content kept verbatim (tables, pictures…), shown read-only with its text. */
export const OpaqueView = memo(function OpaqueView({
  block,
  si,
  bi,
}: {
  readonly block: OpaqueBlock;
  readonly si: number;
  readonly bi: number;
}) {
  return (
    <div
      className="kw-opaque"
      data-section={si}
      data-block={bi}
      title="아직 편집할 수 없는 개체입니다. 저장할 때 원래대로 보존됩니다."
    >
      <span className="kw-opaque-label">{block.reason} · 읽기 전용</span>
      {block.previewText && <span className="kw-opaque-text">{block.previewText}</span>}
    </div>
  );
});
