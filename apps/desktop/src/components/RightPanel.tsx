import { hwpToMm, hwpToPt, orderRange, roundMm } from '@kword/doc-model';
import { Button } from '@kword/ui';
import { useState } from 'react';
import { describeError, LINE_SPACING_PRESETS, setFontSize, setLineSpacing } from '../commands';
import { useApp, useServices } from '../context';
import { focusEditor } from '../focus';
import { charShapeIdAt, collapsed } from '../state/caret';
import { CommandButton } from './Ribbon';

function PropsTab() {
  const { store } = useServices();
  const { doc, selection } = useApp((s) => s.history.present);
  const [from] = orderRange(selection.anchor, selection.head);
  // The first selected character, or the character before a collapsed caret.
  const shapeId = charShapeIdAt(doc, collapsed(selection) ? from : { ...from, offset: from.offset + 1 });
  const shape = shapeId ? doc.styles.charShapes[shapeId] : undefined;
  const block = doc.sections[selection.head.section]?.blocks[selection.head.block];
  const para = block?.kind === 'paragraph' ? doc.styles.paraShapes[block.paraShape] : undefined;
  const page = doc.sections[selection.head.section]?.page;
  const sizePt = shape ? String(hwpToPt(shape.size)) : '';
  // Text being typed; undefined shows the value at the caret.
  const [draft, setDraft] = useState<string | undefined>(undefined);
  const size = draft ?? sizePt;

  const commitSize = () => {
    if (draft === undefined) return;
    setDraft(undefined);
    const r = setFontSize(store, Number(draft.replace(',', '.')));
    if (!r.ok) store.getState().notify(describeError(r.error), 'error');
  };

  return (
    <div className="kw-props">
      <section aria-labelledby="kw-props-char">
        <h3 id="kw-props-char" className="kw-props-title">
          글자
        </h3>
        <label className="kw-field">
          <span>크기 (pt)</span>
          <input
            className="kw-input"
            inputMode="decimal"
            value={size}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                // Without preventDefault the Enter would reach the document input after focus moves.
                e.preventDefault();
                commitSize();
                focusEditor();
              } else if (e.key === 'Escape') {
                e.preventDefault();
                setDraft(undefined);
                focusEditor();
              }
            }}
            onBlur={commitSize}
          />
        </label>
        <div className="kw-props-row">
          <CommandButton id="format.bold" />
          <CommandButton id="format.italic" />
          <CommandButton id="format.underline" />
        </div>
      </section>
      <section aria-labelledby="kw-props-para">
        <h3 id="kw-props-para" className="kw-props-title">
          문단
        </h3>
        <div className="kw-props-row">
          <CommandButton id="para.alignLeft" />
          <CommandButton id="para.alignCenter" />
          <CommandButton id="para.alignRight" />
          <CommandButton id="para.alignJustify" />
        </div>
        <label className="kw-field">
          <span>줄 간격</span>
          <select
            className="kw-input"
            value={para?.lineSpacingPercent ?? ''}
            onChange={(e) => {
              const r = setLineSpacing(store, Number(e.target.value));
              if (!r.ok) store.getState().notify(describeError(r.error), 'error');
            }}
          >
            {para && !(LINE_SPACING_PRESETS as readonly number[]).includes(para.lineSpacingPercent) && (
              <option value={para.lineSpacingPercent}>{para.lineSpacingPercent}%</option>
            )}
            {LINE_SPACING_PRESETS.map((p) => (
              <option key={p} value={p}>
                {p}%
              </option>
            ))}
          </select>
        </label>
      </section>
      {page && (
        <section aria-labelledby="kw-props-page">
          <h3 id="kw-props-page" className="kw-props-title">
            쪽
          </h3>
          <dl className="kw-props-dl">
            <dt>용지</dt>
            <dd>
              {roundMm(hwpToMm(page.width))} × {roundMm(hwpToMm(page.height))} mm
            </dd>
            <dt>여백 (위·아래·왼쪽·오른쪽)</dt>
            <dd>
              {[page.margins.top, page.margins.bottom, page.margins.left, page.margins.right]
                .map((v) => roundMm(hwpToMm(v)))
                .join(' · ')}{' '}
              mm
            </dd>
          </dl>
          <Button onClick={() => store.getState().openDialog('pageSetup')}>쪽 설정…</Button>
        </section>
      )}
    </div>
  );
}

function AiTab() {
  return (
    <div className="kw-ai-tab" role="status">
      <p className="kw-ai-heading">
        <span className="kw-ai-mark" aria-hidden="true">
          ✦
        </span>{' '}
        Claude는 아직 연결되지 않았습니다
      </p>
      <p>
        6단계에서 연결됩니다. 연결되면 결과는 항상 미리보기로 먼저 보여 주고, 수락해야 문서에 들어가며, 수락한
        내용도 실행 취소할 수 있습니다.
      </p>
      <p>API 키는 운영체제 키체인에 저장하고, 문서 내용은 전송 전에 동의를 받습니다.</p>
    </div>
  );
}

export function RightPanel() {
  const { store } = useServices();
  const tab = useApp((s) => s.rightTab);
  const tabs = [
    { id: 'props', label: '속성' },
    { id: 'ai', label: 'AI' },
  ] as const;
  return (
    <aside className="kw-panel kw-right" aria-label="속성 창">
      <div className="kw-tabs" role="tablist" aria-label="속성 창 탭">
        {tabs.map((t, i) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            id={`kw-tab-${t.id}`}
            aria-selected={tab === t.id}
            aria-controls="kw-right-tabpanel"
            tabIndex={tab === t.id ? 0 : -1}
            className="kw-tab"
            onClick={() => store.getState().setPanels({ rightTab: t.id })}
            onKeyDown={(e) => {
              if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
              e.preventDefault();
              const next = tabs[(i + (e.key === 'ArrowRight' ? 1 : tabs.length - 1)) % tabs.length];
              if (!next) return;
              store.getState().setPanels({ rightTab: next.id });
              document.getElementById(`kw-tab-${next.id}`)?.focus();
            }}
          >
            {t.label}
          </button>
        ))}
      </div>
      <div id="kw-right-tabpanel" role="tabpanel" aria-labelledby={`kw-tab-${tab}`} className="kw-tabpanel">
        {tab === 'props' ? <PropsTab /> : <AiTab />}
      </div>
    </aside>
  );
}
