import { createEmptyDocument, paragraphText, type EditorState } from '@kword/doc-model';
import type { Result } from '@kword/shared';
import { describe, expect, it } from 'vitest';
import { caretAt, moveCaret } from './caret';
import { pressBackspace, pressDelete, pressEnter, typeText } from './editing';

const unwrap = <T>(r: Result<T>): T => {
  if (!r.ok) throw new Error(r.error.message);
  return r.value;
};
const at = (block: number, offset: number) => ({ section: 0, block, offset });
const texts = (s: EditorState) =>
  (s.doc.sections[0]?.blocks ?? []).map((b) => (b.kind === 'paragraph' ? paragraphText(b) : '?'));
const start = (): EditorState => ({ doc: createEmptyDocument(), selection: caretAt(at(0, 0)) });

describe('editing', () => {
  it('types Korean text and splits on line breaks (paste)', () => {
    const s = unwrap(typeText(start(), '첫째 줄\r\n둘째 줄'));
    expect(texts(s)).toEqual(['첫째 줄', '둘째 줄']);
    expect(s.selection.head).toEqual(at(1, 4));
  });

  it('replaces the selected range when typing', () => {
    let s = unwrap(typeText(start(), '가나다라'));
    s = { ...s, selection: { anchor: at(0, 1), head: at(0, 3) } };
    s = unwrap(typeText(s, '마'));
    expect(texts(s)).toEqual(['가마라']);
  });

  it('Enter, Backspace and Delete behave like a word processor', () => {
    let s = unwrap(typeText(start(), 'abcd'));
    s = { ...s, selection: caretAt(at(0, 2)) };
    s = unwrap(pressEnter(s));
    expect(texts(s)).toEqual(['ab', 'cd']);
    s = unwrap(pressBackspace(s));
    expect(texts(s)).toEqual(['abcd']);
    s = unwrap(pressDelete(s));
    expect(texts(s)).toEqual(['abd']);
    s = { ...s, selection: caretAt(at(0, 3)) };
    expect(unwrap(pressDelete(s))).toBe(s);
  });

  it('Backspace with a range deletes only the range', () => {
    let s = unwrap(typeText(start(), 'abcd'));
    s = unwrap(pressBackspace({ ...s, selection: { anchor: at(0, 3), head: at(0, 1) } }));
    expect(texts(s)).toEqual(['ad']);
    expect(s.selection.head).toEqual(at(0, 1));
  });
});

describe('moveCaret', () => {
  const s = unwrap(typeText(start(), 'abc\nd'));
  it('moves across paragraph boundaries', () => {
    expect(moveCaret(s.doc, at(0, 3), 'right')).toEqual(at(1, 0));
    expect(moveCaret(s.doc, at(1, 0), 'left')).toEqual(at(0, 3));
    expect(moveCaret(s.doc, at(0, 0), 'left')).toEqual(at(0, 0));
  });
  it('clamps the offset when moving up/down', () => {
    expect(moveCaret(s.doc, at(0, 3), 'down')).toEqual(at(1, 1));
    expect(moveCaret(s.doc, at(1, 1), 'up')).toEqual(at(0, 1));
    expect(moveCaret(s.doc, at(1, 0), 'lineEnd')).toEqual(at(1, 1));
  });
});

describe('selectedText', () => {
  it('joins paragraphs with newlines', async () => {
    const { selectedText } = await import('./editing');
    let s = unwrap(typeText(start(), '하나둘\n셋넷'));
    s = { ...s, selection: { anchor: at(1, 1), head: at(0, 2) } };
    expect(selectedText(s)).toBe('둘\n셋');
  });
});

describe('moveCaret across sections', () => {
  it('continues into the next and previous section', () => {
    const one = unwrap(typeText(start(), 'ab'));
    const section = one.doc.sections[0];
    if (!section) throw new Error('no section');
    const doc = { ...one.doc, sections: [section, section] };
    expect(moveCaret(doc, { section: 0, block: 0, offset: 2 }, 'right')).toEqual({
      section: 1,
      block: 0,
      offset: 0,
    });
    expect(moveCaret(doc, { section: 1, block: 0, offset: 0 }, 'left')).toEqual({
      section: 0,
      block: 0,
      offset: 2,
    });
    expect(moveCaret(doc, { section: 1, block: 0, offset: 1 }, 'up')).toEqual({
      section: 0,
      block: 0,
      offset: 1,
    });
  });
});
