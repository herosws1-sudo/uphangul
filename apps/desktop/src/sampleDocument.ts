import { insertText, splitParagraph, type EditorState, type Position } from '@kword/doc-model';
import type { HwpxSource } from '@kword/hwpx';
import { newDocument } from './documentIO';

/** Starter text shown on first launch. Written for this app. */
const LINES = [
  'K-Word AI 시작하기',
  '이 문서는 문서 모델(doc-model)로 만들어져 화면에 그려집니다. 글자를 입력하고, Shift와 방향키로 범위를 선택한 뒤 진하게·기울임·밑줄을 적용해 보세요.',
  '정렬 버튼은 커서가 있는 문단에 적용되고, 모든 편집은 실행 취소(Ctrl+Z)와 다시 실행(Ctrl+Y)이 됩니다.',
  '파일 메뉴에서 HWPX 문서를 열고 저장할 수 있습니다. 표·그림처럼 아직 편집하지 못하는 개체는 원래대로 보존됩니다.',
];

export const createSampleState = (): EditorState => createSample().state;

/** The starter document on the HWPX skeleton, so it can be saved. */
export const createSample = (): { state: EditorState; source?: HwpxSource } => {
  const fresh = newDocument();
  let doc = fresh.state.doc;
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
  return {
    state: { doc, selection: { anchor: start, head: start } },
    ...(fresh.source ? { source: fresh.source } : {}),
  };
};
