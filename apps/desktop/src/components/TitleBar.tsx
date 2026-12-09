import { useApp } from '../context';
import { MenuBar } from './MenuBar';

export function TitleBar() {
  useApp((s) => s.history);
  const modified = useApp((s) => s.isModified());
  const title = useApp((s) => s.tabs.find((t) => t.id === s.activeTab)?.title ?? '');
  return (
    <header className="kw-titlebar">
      <span className="kw-logo" aria-hidden="true">
        K
      </span>
      <MenuBar />
      <span className="kw-title">{title}</span>
      <span className="kw-save-state" aria-live="polite">
        {modified ? '수정됨' : '저장됨'}
      </span>
    </header>
  );
}
