import { paragraphText } from '@kword/doc-model';
import { useApp, useServices } from '../context';
import { focusEditor } from '../focus';
import { caretAt } from '../state/caret';

/** Characters of each paragraph shown in the navigator. */
const PREVIEW_CHARS = 40;

export function LeftPanel() {
  const { store } = useServices();
  const { doc, selection } = useApp((s) => s.history.present);
  const blocks = doc.sections[0]?.blocks ?? [];
  return (
    <nav className="kw-panel kw-left" aria-label="문단 탐색">
      <h2 className="kw-panel-title">문단 탐색</h2>
      <p className="kw-panel-note">제목 스타일(개요)은 스타일 기능과 함께 추가됩니다.</p>
      <ol className="kw-nav-list">
        {blocks.map((b, i) => {
          const text = b.kind === 'paragraph' ? paragraphText(b) : `보존된 개체 (${b.reason})`;
          const current = selection.head.block === i;
          return (
            <li key={b.id}>
              <button
                type="button"
                className="kw-nav-item"
                aria-current={current ? 'location' : undefined}
                disabled={b.kind !== 'paragraph'}
                onClick={() => {
                  store.getState().setSelection(caretAt({ section: 0, block: i, offset: 0 }));
                  focusEditor();
                }}
              >
                <span className="kw-nav-num">{i + 1}</span>
                <span className="kw-nav-text">
                  {text === ''
                    ? '(빈 문단)'
                    : text.length > PREVIEW_CHARS
                      ? `${text.slice(0, PREVIEW_CHARS)}…`
                      : text}
                </span>
              </button>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
