import type { Result } from '@kword/shared';
import { describe, expect, it } from 'vitest';
import { createEmptyDocument, DEFAULT_CHAR_SHAPE_ID, newParagraphId } from './defaults';
import {
  applyCharFormat,
  deleteBackward,
  deleteRange,
  getParagraph,
  insertText,
  normalizeRuns,
  paragraphText,
  rangeHasCharFlag,
  setAlignment,
  setPageMargins,
  splitParagraph,
} from './ops';
import type { KDocument, Paragraph, Position } from './types';
import { hwp } from './units';

const unwrap = <T>(r: Result<T>): T => {
  if (!r.ok) throw new Error(`${r.error.code}: ${r.error.message}`);
  return r.value;
};
const pos = (block: number, offset: number): Position => ({ section: 0, block, offset });
const para = (doc: KDocument, block: number): Paragraph => unwrap(getParagraph(doc, 0, block));
const texts = (doc: KDocument): string[] =>
  (doc.sections[0]?.blocks ?? []).map((b) => (b.kind === 'paragraph' ? paragraphText(b) : `<${b.reason}>`));

const docWith = (...lines: string[]): KDocument => {
  let doc = createEmptyDocument();
  let caret = pos(0, 0);
  lines.forEach((line, i) => {
    if (i > 0) ({ doc, caret } = unwrap(splitParagraph(doc, caret)));
    ({ doc, caret } = unwrap(insertText(doc, caret, line)));
  });
  return doc;
};

const withOpaque = (doc: KDocument, at: number): KDocument => ({
  ...doc,
  sections: doc.sections.map((s) => {
    const blocks = [...s.blocks];
    blocks.splice(at, 0, {
      kind: 'opaque',
      id: newParagraphId(),
      rawXml: '<hp:tbl/>',
      reason: 'table',
      previewText: '',
    });
    return { ...s, blocks };
  }),
});

describe('insertText', () => {
  it('inserts Korean text and advances the caret', () => {
    const { doc, caret } = unwrap(insertText(createEmptyDocument(), pos(0, 0), '안녕하세요'));
    expect(texts(doc)).toEqual(['안녕하세요']);
    expect(caret).toEqual(pos(0, 5));
  });

  it('does not mutate the input document', () => {
    const before = createEmptyDocument();
    const snapshot = JSON.stringify(before);
    unwrap(insertText(before, pos(0, 0), 'x'));
    expect(JSON.stringify(before)).toBe(snapshot);
  });

  it('rejects newlines and out-of-range offsets', () => {
    const doc = createEmptyDocument();
    expect(insertText(doc, pos(0, 0), 'a\nb')).toMatchObject({
      ok: false,
      error: { code: 'INVALID_ARGUMENT' },
    });
    expect(insertText(doc, pos(0, 3), 'a')).toMatchObject({ ok: false, error: { code: 'OUT_OF_RANGE' } });
    expect(insertText(doc, pos(9, 0), 'a')).toMatchObject({ ok: false, error: { code: 'OUT_OF_RANGE' } });
  });

  it('inherits the formatting of the character before the caret', () => {
    let doc = docWith('가나다');
    doc = unwrap(applyCharFormat(doc, pos(0, 0), pos(0, 2), { bold: true }));
    doc = unwrap(insertText(doc, pos(0, 2), '라')).doc;
    expect(paragraphText(para(doc, 0))).toBe('가나라다');
    expect(rangeHasCharFlag(doc, pos(0, 0), pos(0, 3), 'bold')).toBe(true);
    expect(rangeHasCharFlag(doc, pos(0, 3), pos(0, 4), 'bold')).toBe(false);
  });

  it('refuses to edit preserved (opaque) content', () => {
    const doc = withOpaque(docWith('a'), 0);
    expect(insertText(doc, pos(0, 0), 'x')).toMatchObject({ ok: false, error: { code: 'HWPX_UNSUPPORTED' } });
  });
});

describe('splitParagraph', () => {
  it('splits text at the caret and moves the caret to the new paragraph', () => {
    const { doc, caret } = unwrap(splitParagraph(docWith('가나다라'), pos(0, 2)));
    expect(texts(doc)).toEqual(['가나', '다라']);
    expect(caret).toEqual(pos(1, 0));
    expect(para(doc, 0).id).not.toBe(para(doc, 1).id);
  });

  it('creates empty paragraphs at the start and end', () => {
    expect(texts(unwrap(splitParagraph(docWith('ab'), pos(0, 0))).doc)).toEqual(['', 'ab']);
    expect(texts(unwrap(splitParagraph(docWith('ab'), pos(0, 2))).doc)).toEqual(['ab', '']);
  });

  it('keeps one run in each empty paragraph', () => {
    const { doc } = unwrap(splitParagraph(docWith(''), pos(0, 0)));
    expect(para(doc, 0).runs).toHaveLength(1);
    expect(para(doc, 1).runs).toHaveLength(1);
  });
});

describe('deleteRange / deleteBackward', () => {
  it('deletes inside one paragraph', () => {
    const { doc, caret } = unwrap(deleteRange(docWith('가나다라'), pos(0, 3), pos(0, 1)));
    expect(texts(doc)).toEqual(['가라']);
    expect(caret).toEqual(pos(0, 1));
  });

  it('merges paragraphs when deleting across them', () => {
    const { doc } = unwrap(deleteRange(docWith('하나', '둘', '셋넷'), pos(0, 1), pos(2, 1)));
    expect(texts(doc)).toEqual(['하넷']);
  });

  it('blocks a range that would silently drop preserved content', () => {
    const doc = withOpaque(docWith('a', 'b'), 1);
    expect(deleteRange(doc, pos(0, 0), pos(2, 1))).toMatchObject({
      ok: false,
      error: { code: 'LOSSY_SAVE_BLOCKED' },
    });
    expect(texts(doc)).toEqual(['a', '<table>', 'b']);
  });

  it('backspace deletes one character, or joins with the previous paragraph', () => {
    const doc = docWith('ab', 'cd');
    expect(texts(unwrap(deleteBackward(doc, pos(1, 1))).doc)).toEqual(['ab', 'd']);
    const joined = unwrap(deleteBackward(doc, pos(1, 0)));
    expect(texts(joined.doc)).toEqual(['abcd']);
    expect(joined.caret).toEqual(pos(0, 2));
    expect(unwrap(deleteBackward(doc, pos(0, 0))).doc).toBe(doc);
  });
});

describe('formatting', () => {
  it('applies bold to part of a run and reuses an identical shape', () => {
    let doc = docWith('가나다라');
    doc = unwrap(applyCharFormat(doc, pos(0, 1), pos(0, 3), { bold: true }));
    expect(para(doc, 0).runs.map((r) => r.text)).toEqual(['가', '나다', '라']);
    const shapesAfterFirst = Object.keys(doc.styles.charShapes).length;
    doc = unwrap(applyCharFormat(doc, pos(0, 3), pos(0, 4), { bold: true }));
    expect(Object.keys(doc.styles.charShapes)).toHaveLength(shapesAfterFirst);
    expect(para(doc, 0).runs.map((r) => r.text)).toEqual(['가', '나다라']);
  });

  it('removing bold returns to the original shape and merges runs', () => {
    let doc = docWith('abc');
    doc = unwrap(applyCharFormat(doc, pos(0, 0), pos(0, 3), { bold: true }));
    doc = unwrap(applyCharFormat(doc, pos(0, 0), pos(0, 3), { bold: false }));
    expect(para(doc, 0).runs).toEqual([{ kind: 'text', charShape: DEFAULT_CHAR_SHAPE_ID, text: 'abc' }]);
  });

  it('formats across paragraphs and skips preserved content', () => {
    let doc = withOpaque(docWith('ab', 'cd'), 1);
    doc = unwrap(applyCharFormat(doc, pos(0, 1), pos(2, 1), { italic: true }));
    expect(rangeHasCharFlag(doc, pos(0, 1), pos(2, 1), 'italic')).toBe(true);
    expect(rangeHasCharFlag(doc, pos(0, 0), pos(0, 1), 'italic')).toBe(false);
    expect(doc.sections[0]?.blocks[1]?.kind).toBe('opaque');
  });

  it('rangeHasCharFlag is false for an empty range', () => {
    expect(rangeHasCharFlag(docWith('ab'), pos(0, 1), pos(0, 1), 'bold')).toBe(false);
  });

  it('sets alignment on a block range', () => {
    let doc = docWith('a', 'b', 'c');
    doc = unwrap(setAlignment(doc, 0, 2, 1, 'center'));
    const align = (i: number) => doc.styles.paraShapes[para(doc, i).paraShape]?.align;
    expect([align(0), align(1), align(2)]).toEqual(['justify', 'center', 'center']);
  });

  it('validates page margins', () => {
    const doc = createEmptyDocument();
    const margins = doc.sections[0]?.page.margins;
    if (!margins) throw new Error('missing section');
    expect(setPageMargins(doc, 0, { ...margins, left: hwp(-1) })).toMatchObject({ ok: false });
    expect(setPageMargins(doc, 0, { ...margins, left: hwp(30000), right: hwp(30000) })).toMatchObject({
      ok: false,
      error: { code: 'OUT_OF_RANGE' },
    });
    const next = unwrap(setPageMargins(doc, 0, { ...margins, left: hwp(7200) }));
    expect(next.sections[0]?.page.margins.left).toBe(7200);
    expect(setPageMargins(doc, 3, margins)).toMatchObject({ ok: false, error: { code: 'OUT_OF_RANGE' } });
  });
});

describe('normalizeRuns', () => {
  it('merges equal neighbours and drops empty runs', () => {
    const c = DEFAULT_CHAR_SHAPE_ID;
    expect(
      normalizeRuns([
        { kind: 'text', charShape: c, text: 'a' },
        { kind: 'text', charShape: c, text: '' },
        { kind: 'text', charShape: c, text: 'b' },
      ]),
    ).toEqual([{ kind: 'text', charShape: c, text: 'ab' }]);
  });
});

describe('preserved paragraph controls', () => {
  const withControls = (doc: KDocument, block: number): KDocument => ({
    ...doc,
    sections: doc.sections.map((s) => ({
      ...s,
      blocks: s.blocks.map((b, i) =>
        i === block && b.kind === 'paragraph' ? { ...b, controls: ['<hp:run/>'] } : b,
      ),
    })),
  });

  it('keeps controls with the first half when splitting', () => {
    const { doc } = unwrap(splitParagraph(withControls(docWith('abcd'), 0), pos(0, 2)));
    expect(para(doc, 0).controls).toEqual(['<hp:run/>']);
    expect(para(doc, 1).controls).toBeUndefined();
  });

  it('blocks merges that would drop a later paragraph with controls', () => {
    const doc = withControls(docWith('ab', 'cd'), 1);
    expect(deleteBackward(doc, pos(1, 0))).toMatchObject({
      ok: false,
      error: { code: 'LOSSY_SAVE_BLOCKED' },
    });
    // Merging into the paragraph that owns the controls is fine.
    const first = withControls(docWith('ab', 'cd'), 0);
    expect(texts(unwrap(deleteBackward(first, pos(1, 0))).doc)).toEqual(['abcd']);
  });
});
