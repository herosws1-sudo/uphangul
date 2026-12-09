import { useApp, useServices } from '../context';
import { focusEditor } from '../focus';
import { useRunCommand } from '../useCommand';

export function DocTabs() {
  const { store } = useServices();
  const run = useRunCommand();
  const tabs = useApp((s) => s.tabs);
  const active = useApp((s) => s.activeTab);
  // Subscribe to edits so the modified dot updates.
  useApp((s) => s.history);
  const { isModified, switchTab, closeTab } = store.getState();

  return (
    <section className="kw-doctabs" aria-label="문서 탭">
      <div className="kw-doctab-list" role="tablist" aria-label="열린 문서">
        {tabs.map((t, i) => {
          const modified = isModified(t.id);
          return (
            <div className="kw-doctab" role="presentation" data-active={t.id === active} key={t.id}>
              <button
                type="button"
                role="tab"
                id={`kw-doctab-${t.id}`}
                aria-selected={t.id === active}
                tabIndex={t.id === active ? 0 : -1}
                className="kw-doctab-main"
                title={t.file?.name ?? t.title}
                onClick={() => {
                  switchTab(t.id);
                  focusEditor();
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Delete') {
                    e.preventDefault();
                    const r = closeTab(t.id);
                    if (!r.ok) store.getState().notify('문서를 닫지 못했습니다.', 'error');
                    return;
                  }
                  if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
                  e.preventDefault();
                  const next = tabs[(i + (e.key === 'ArrowRight' ? 1 : tabs.length - 1)) % tabs.length];
                  if (!next) return;
                  switchTab(next.id);
                  document.getElementById(`kw-doctab-${next.id}`)?.focus();
                }}
              >
                {t.title}
                {modified && (
                  <span className="kw-doctab-dot" aria-label="수정됨">
                    ●
                  </span>
                )}
              </button>
              {/* Mouse shortcut only: a button inside a tablist breaks the tab pattern for screen readers,
                  which close the tab with Delete on the tab, Ctrl+W or the File menu instead. */}
              <button
                type="button"
                className="kw-doctab-close"
                tabIndex={-1}
                aria-hidden="true"
                title={`${t.title} 닫기 (Ctrl+W)`}
                onClick={() => {
                  const r = closeTab(t.id);
                  if (!r.ok) store.getState().notify('문서를 닫지 못했습니다.', 'error');
                }}
              >
                ×
              </button>
            </div>
          );
        })}
      </div>
      <button
        type="button"
        className="kw-doctab-new"
        aria-label="새 문서 (Ctrl+N)"
        title="새 문서 (Ctrl+N)"
        onClick={() => run('file.new')}
      >
        +
      </button>
    </section>
  );
}
