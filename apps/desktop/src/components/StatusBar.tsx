import { paragraphText } from '@kword/doc-model';
import { useApp } from '../context';

export function StatusBar() {
  const { doc, selection } = useApp((s) => s.history.present);
  const zoom = useApp((s) => s.zoom);
  const pageInfo = useApp((s) => s.pageInfo);
  const blocks = doc.sections.flatMap((s) => s.blocks);
  const sectionBlocks = doc.sections[selection.head.section]?.blocks.length ?? 0;
  const chars = blocks.reduce((n, b) => n + (b.kind === 'paragraph' ? paragraphText(b).length : 0), 0);
  return (
    <footer className="kw-statusbar">
      <span>
        쪽 {pageInfo.current}/{pageInfo.total}
      </span>
      <span>
        {doc.sections.length > 1 ? `${selection.head.section + 1}구역 · ` : ''}문단 {selection.head.block + 1}
        /{sectionBlocks}
      </span>
      <span>글자 {chars.toLocaleString('ko-KR')}자</span>
      <span className="kw-status-spacer" />
      <span>{Math.round(zoom * 100)}%</span>
    </footer>
  );
}
