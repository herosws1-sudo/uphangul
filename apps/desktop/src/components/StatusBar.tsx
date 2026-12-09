import { paragraphText } from '@kword/doc-model';
import { useApp } from '../context';

export function StatusBar() {
  const { doc, selection } = useApp((s) => s.history.present);
  const zoom = useApp((s) => s.zoom);
  const blocks = doc.sections[0]?.blocks ?? [];
  const chars = blocks.reduce((n, b) => n + (b.kind === 'paragraph' ? paragraphText(b).length : 0), 0);
  return (
    <footer className="kw-statusbar">
      <span>
        문단 {selection.head.block + 1}/{blocks.length}
      </span>
      <span>글자 {chars.toLocaleString('ko-KR')}자</span>
      <span>쪽 나누기 미적용 (5단계)</span>
      <span className="kw-status-spacer" />
      <span>{Math.round(zoom * 100)}%</span>
    </footer>
  );
}
