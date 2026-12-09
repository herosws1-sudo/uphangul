import { insertText, newParagraphId, type Block, type KDocument, type Paragraph } from '@kword/doc-model';
import { describe, expect, it } from 'vitest';
import { newHwpxDocument, readHwpx, writeHwpx } from './package';

/** A long report: about 200 A4 pages of plain paragraphs. */
const PARAGRAPHS = 6_000;
const LINE = '대규모 문서 성능 측정을 위한 문단입니다. 한글과 English, 숫자 12345가 섞여 있습니다.';
/**
 * Budgets are generous (CI machines vary) and catch order-of-magnitude regressions, not small drifts.
 * Measured locally (Linux container, Node 22): see docs/TEST_PLAN.md §7.
 */
const BUDGET_WRITE_MS = 4_000;
const BUDGET_READ_MS = 4_000;
const BUDGET_EDIT_MS = 50;

const bigDocument = (): { doc: KDocument; source: Parameters<typeof writeHwpx>[1] } => {
  const fresh = newHwpxDocument();
  if (!fresh.ok) throw new Error(fresh.error.message);
  const { doc, source } = fresh.value;
  const section = doc.sections[0];
  const first = section?.blocks.find((b): b is Paragraph => b.kind === 'paragraph');
  const charShape = first?.runs[0]?.charShape;
  if (!section || !first || !charShape) throw new Error('template has no text paragraph');
  const blocks: Block[] = [...section.blocks];
  for (let i = 0; i < PARAGRAPHS; i++) {
    blocks.push({
      ...first,
      id: newParagraphId(),
      controls: [],
      runs: [{ kind: 'text', charShape, text: `${i + 1}. ${LINE}` }],
    });
  }
  return { doc: { ...doc, sections: [{ ...section, blocks }, ...doc.sections.slice(1)] }, source };
};

const time = <T>(fn: () => T): [T, number] => {
  const start = performance.now();
  const value = fn();
  return [value, performance.now() - start];
};

describe('performance (large document)', () => {
  it(`saves, opens and edits a ${PARAGRAPHS}-paragraph document within budget`, () => {
    const { doc, source } = bigDocument();
    const [bytes, writeMs] = time(() => writeHwpx(doc, source));
    expect(bytes.ok).toBe(true);
    if (!bytes.ok) return;
    const [read, readMs] = time(() => readHwpx(bytes.value));
    expect(read.ok).toBe(true);
    if (!read.ok) return;
    const blocks = read.value.doc.sections[0]?.blocks.length ?? 0;
    expect(blocks).toBeGreaterThan(PARAGRAPHS);

    const at = { section: 0, block: Math.floor(blocks / 2), offset: 0 };
    const [edited, editMs] = time(() => insertText(read.value.doc, at, '가'));
    expect(edited.ok).toBe(true);

    // Timing report for docs/TEST_PLAN.md §7.
    // eslint-disable-next-line no-console
    console.info(
      `perf: ${PARAGRAPHS} paragraphs, ${(bytes.value.length / 1024).toFixed(0)} KiB; write ${writeMs.toFixed(0)} ms, read ${readMs.toFixed(0)} ms, edit ${editMs.toFixed(2)} ms`,
    );
    expect(writeMs).toBeLessThan(BUDGET_WRITE_MS);
    expect(readMs).toBeLessThan(BUDGET_READ_MS);
    expect(editMs).toBeLessThan(BUDGET_EDIT_MS);
  });
});
