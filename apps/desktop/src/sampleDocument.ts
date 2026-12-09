import {
  createEmptyDocument,
  insertText,
  splitParagraph,
  type EditorState,
  type Position,
} from '@kword/doc-model';

/** Starter text shown on first launch until file opening exists (phase 5). Written for this app. */
const LINES = [
  'K-Word AI 시작하기',
  '이 문서는 문서 모델(doc-model)로 만들어져 화면에 그려집니다. 글자를 입력하고, Shift와 방향키로 범위를 선택한 뒤 진하게·기울임·밑줄을 적용해 보세요.',
  '정렬 버튼은 커서가 있는 문단에 적용되고, 모든 편집은 실행 취소(Ctrl+Z)와 다시 실행(Ctrl+Y)이 됩니다.',
  'HWPX 열기·저장, 쪽 나누기 레이아웃, Claude 연동은 다음 단계에서 연결됩니다.',
];

export const createSampleState = (): EditorState => {
  let doc = createEmptyDocument();
  let caret: Position = { section: 0, block: 0, offset: 0 };
  for (const [i, line] of LINES.entries()) {
    if (i > 0) {
      const split = splitParagraph(doc, caret);
      if (split.ok) ({ doc, caret } = split.value);
    }
    const typed = insertText(doc, caret, line);
    if (typed.ok) ({ doc, caret } = typed.value);
  }
  const start: Position = { section: 0, block: 0, offset: 0 };
  return { doc, selection: { anchor: start, head: start } };
};
