import { deleteBackward, deleteRange, insertText, splitParagraph, type EditorState } from '@kword/doc-model';
import { ok, type Result } from '@kword/shared';
import { caretAt, collapsed, moveCaret } from './caret';

/** Remove the selected range (if any), leaving a collapsed caret. */
const clearRange = (s: EditorState): Result<EditorState> => {
  if (collapsed(s.selection)) return ok(s);
  const r = deleteRange(s.doc, s.selection.anchor, s.selection.head);
  return r.ok ? ok({ doc: r.value.doc, selection: caretAt(r.value.caret) }) : r;
};

export const typeText = (s: EditorState, text: string): Result<EditorState> => {
  const cleared = clearRange(s);
  if (!cleared.ok) return cleared;
  // Pasted or IME text may contain line breaks: split paragraphs for each.
  let state = cleared.value;
  for (const [i, line] of text.replace(/\r\n?/g, '\n').split('\n').entries()) {
    if (i > 0) {
      const split = splitParagraph(state.doc, state.selection.head);
      if (!split.ok) return split;
      state = { doc: split.value.doc, selection: caretAt(split.value.caret) };
    }
    const r = insertText(state.doc, state.selection.head, line);
    if (!r.ok) return r;
    state = { doc: r.value.doc, selection: caretAt(r.value.caret) };
  }
  return ok(state);
};

export const pressEnter = (s: EditorState): Result<EditorState> => typeText(s, '\n');

export const pressBackspace = (s: EditorState): Result<EditorState> => {
  if (!collapsed(s.selection)) return clearRange(s);
  const r = deleteBackward(s.doc, s.selection.head);
  return r.ok ? ok({ doc: r.value.doc, selection: caretAt(r.value.caret) }) : r;
};

export const pressDelete = (s: EditorState): Result<EditorState> => {
  if (!collapsed(s.selection)) return clearRange(s);
  const next = moveCaret(s.doc, s.selection.head, 'right');
  if (next === s.selection.head) return ok(s);
  const r = deleteRange(s.doc, s.selection.head, next);
  return r.ok ? ok({ doc: r.value.doc, selection: caretAt(r.value.caret) }) : r;
};
