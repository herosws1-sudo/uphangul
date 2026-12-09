import { describe, expect, it } from 'vitest';
import { createEmptyDocument } from './defaults';
import { canRedo, canUndo, createHistory, pushState, redo, undo, type EditorState } from './history';
import { insertText } from './ops';

const caret = { section: 0, block: 0, offset: 0 };
const state = (doc = createEmptyDocument()): EditorState => ({
  doc,
  selection: { anchor: caret, head: caret },
});

const typed = (s: EditorState, text: string): EditorState => {
  const r = insertText(s.doc, s.selection.head, text);
  if (!r.ok) throw new Error(r.error.message);
  return { doc: r.value.doc, selection: { anchor: r.value.caret, head: r.value.caret } };
};

describe('history', () => {
  it('undoes and redoes edits in order', () => {
    const s0 = state();
    const s1 = typed(s0, 'a');
    const s2 = typed(s1, 'b');
    let h = pushState(pushState(createHistory(s0), s1), s2);
    expect(canUndo(h)).toBe(true);
    h = undo(h);
    expect(h.present).toBe(s1);
    h = undo(h);
    expect(h.present).toBe(s0);
    expect(canUndo(h)).toBe(false);
    expect(undo(h)).toBe(h);
    h = redo(h);
    expect(h.present).toBe(s1);
    expect(canRedo(h)).toBe(true);
  });

  it('a new edit clears the redo stack', () => {
    const s0 = state();
    let h = pushState(createHistory(s0), typed(s0, 'a'));
    h = undo(h);
    h = pushState(h, typed(s0, 'z'));
    expect(canRedo(h)).toBe(false);
    expect(redo(h)).toBe(h);
  });

  it('selection-only changes do not create undo steps', () => {
    const s0 = state();
    const moved: EditorState = { ...s0, selection: { anchor: caret, head: caret } };
    const h = pushState(createHistory(s0), moved);
    expect(canUndo(h)).toBe(false);
    expect(h.present).toBe(moved);
  });

  it('keeps at most `limit` undo steps', () => {
    let s = state();
    let h = createHistory(s);
    for (let i = 0; i < 5; i++) {
      s = typed(s, 'x');
      h = pushState(h, s, 3);
    }
    expect(h.past).toHaveLength(3);
  });
});
