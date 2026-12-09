import { useApp } from '../context';
import { MenuBar } from './MenuBar';

export function TitleBar() {
  const modified = useApp((s) => s.history.past.length > 0);
  return (
    <header className="kw-titlebar">
      <span className="kw-logo" aria-hidden="true">
        K
      </span>
      <MenuBar />
      <span className="kw-title">새 문서</span>
      <span className="kw-save-state" aria-live="polite">
        {modified ? '수정됨 · 아직 저장 기능 없음' : '변경 없음'}
      </span>
    </header>
  );
}
