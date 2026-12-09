import { err, ok, type Result } from '@kword/shared';
import { newParagraphId } from './defaults';
import type {
  Alignment,
  Block,
  CharShape,
  CharShapeId,
  KDocument,
  ParaShape,
  ParaShapeId,
  Paragraph,
  Position,
  Section,
  StyleSheet,
  TextRun,
} from './types';

// ---------- lookup ----------

export const comparePositions = (a: Position, b: Position): number =>
  a.section - b.section || a.block - b.block || a.offset - b.offset;

export const orderRange = (a: Position, b: Position): [Position, Position] =>
  comparePositions(a, b) <= 0 ? [a, b] : [b, a];

export const paragraphText = (p: Paragraph): string => p.runs.map((r) => r.text).join('');

export const getSection = (doc: KDocument, index: number): Result<Section> => {
  const section = doc.sections[index];
  return section ? ok(section) : err('OUT_OF_RANGE', `section ${index} does not exist`);
};

export const getParagraph = (doc: KDocument, section: number, block: number): Result<Paragraph> => {
  const s = getSection(doc, section);
  if (!s.ok) return s;
  const b = s.value.blocks[block];
  if (!b) return err('OUT_OF_RANGE', `block ${block} does not exist in section ${section}`);
  if (b.kind !== 'paragraph')
    return err('HWPX_UNSUPPORTED', `block ${block} is preserved content and cannot be edited`);
  return ok(b);
};

const checkOffset = (p: Paragraph, offset: number): Result<true> =>
  Number.isInteger(offset) && offset >= 0 && offset <= paragraphText(p).length
    ? ok(true)
    : err('OUT_OF_RANGE', `offset ${offset} is outside the paragraph`);

// ---------- immutable helpers ----------

const replaceBlocks = (
  doc: KDocument,
  section: number,
  from: number,
  count: number,
  blocks: Block[],
): KDocument => ({
  ...doc,
  sections: doc.sections.map((s, i) => {
    if (i !== section) return s;
    const next = [...s.blocks];
    next.splice(from, count, ...blocks);
    return { ...s, blocks: next };
  }),
});

/** Merge neighbouring runs with the same shape; keep exactly one run in an empty paragraph. */
export const normalizeRuns = (runs: readonly TextRun[]): TextRun[] => {
  const merged: TextRun[] = [];
  for (const run of runs) {
    if (run.text === '') continue;
    const last = merged[merged.length - 1];
    if (last && last.charShape === run.charShape)
      merged[merged.length - 1] = { ...last, text: last.text + run.text };
    else merged.push(run);
  }
  if (merged.length === 0) {
    const first = runs[0];
    if (first) merged.push({ ...first, text: '' });
  }
  return merged;
};

/** Split runs so that `offset` falls on a run boundary. Returns the new runs and the boundary index. */
const splitRunsAt = (runs: readonly TextRun[], offset: number): { runs: TextRun[]; index: number } => {
  const out: TextRun[] = [];
  let pos = 0;
  let index = -1;
  for (const run of runs) {
    const end = pos + run.text.length;
    if (index === -1 && offset === pos) index = out.length;
    if (index === -1 && offset > pos && offset < end) {
      out.push({ ...run, text: run.text.slice(0, offset - pos) });
      index = out.length;
      out.push({ ...run, text: run.text.slice(offset - pos) });
    } else {
      out.push(run);
    }
    pos = end;
  }
  if (index === -1) index = out.length;
  return { runs: out, index };
};

const shapeKey = (shape: object): string => JSON.stringify(shape, Object.keys(shape).sort());

const findOrCreate = <Id extends string, S extends object>(
  table: Readonly<Record<Id, S>>,
  shape: S,
  prefix: string,
): { table: Readonly<Record<Id, S>>; id: Id } => {
  const key = shapeKey(shape);
  for (const [id, existing] of Object.entries(table) as [Id, S][]) {
    if (shapeKey(existing) === key) return { table, id };
  }
  let n = Object.keys(table).length;
  while ((`${prefix}${n}` as Id) in table) n += 1;
  const id = `${prefix}${n}` as Id;
  return { table: { ...table, [id]: shape }, id };
};

// ---------- text editing ----------

export const insertText = (
  doc: KDocument,
  at: Position,
  text: string,
): Result<{ doc: KDocument; caret: Position }> => {
  if (text.includes('\n')) return err('INVALID_ARGUMENT', 'use splitParagraph for line breaks');
  const p = getParagraph(doc, at.section, at.block);
  if (!p.ok) return p;
  const o = checkOffset(p.value, at.offset);
  if (!o.ok) return o;
  if (text === '') return ok({ doc, caret: at });

  // Inherit the shape of the character before the caret (word-processor convention), else the first run.
  let pos = 0;
  let target = 0;
  p.value.runs.forEach((run, i) => {
    if (at.offset > pos && at.offset <= pos + run.text.length) target = i;
    pos += run.text.length;
  });
  let start = 0;
  for (let i = 0; i < target; i++) start += p.value.runs[i]?.text.length ?? 0;
  const runs = p.value.runs.map((run, i) =>
    i === target
      ? { ...run, text: run.text.slice(0, at.offset - start) + text + run.text.slice(at.offset - start) }
      : run,
  );
  const paragraph: Paragraph = { ...p.value, runs: normalizeRuns(runs) };
  return ok({
    doc: replaceBlocks(doc, at.section, at.block, 1, [paragraph]),
    caret: { ...at, offset: at.offset + text.length },
  });
};

export const splitParagraph = (doc: KDocument, at: Position): Result<{ doc: KDocument; caret: Position }> => {
  const p = getParagraph(doc, at.section, at.block);
  if (!p.ok) return p;
  const o = checkOffset(p.value, at.offset);
  if (!o.ok) return o;
  const { runs, index } = splitRunsAt(p.value.runs, at.offset);
  const before: Paragraph = {
    ...p.value,
    runs: normalizeRuns(
      runs.slice(0, index).length ? runs.slice(0, index) : runs.slice(0, 1).map((r) => ({ ...r, text: '' })),
    ),
  };
  const afterRuns = runs.slice(index);
  const lastRun = runs[runs.length - 1];
  // Preserved controls stay with the first half.
  const { controls: _controls, ...rest } = p.value;
  const after: Paragraph = {
    ...rest,
    id: newParagraphId(),
    pageBreakBefore: false,
    runs: normalizeRuns(afterRuns.length ? afterRuns : lastRun ? [{ ...lastRun, text: '' }] : []),
  };
  return ok({
    doc: replaceBlocks(doc, at.section, at.block, 1, [before, after]),
    caret: { section: at.section, block: at.block + 1, offset: 0 },
  });
};

/** Delete [from, to) — may span paragraphs within one section. Preserved (opaque) blocks are never deleted silently. */
export const deleteRange = (
  doc: KDocument,
  a: Position,
  b: Position,
): Result<{ doc: KDocument; caret: Position }> => {
  const [from, to] = orderRange(a, b);
  if (from.section !== to.section)
    return err('INVALID_ARGUMENT', 'ranges across sections are not supported yet');
  const first = getParagraph(doc, from.section, from.block);
  if (!first.ok) return first;
  const last = getParagraph(doc, to.section, to.block);
  if (!last.ok) return last;
  const o1 = checkOffset(first.value, from.offset);
  if (!o1.ok) return o1;
  const o2 = checkOffset(last.value, to.offset);
  if (!o2.ok) return o2;
  const section = doc.sections[from.section];
  for (let i = from.block + 1; i <= to.block; i++) {
    const block = section?.blocks[i];
    if (block?.kind !== 'paragraph' || (block.controls?.length ?? 0) > 0)
      return err('LOSSY_SAVE_BLOCKED', 'the range contains preserved content that would be lost');
  }
  const head = splitRunsAt(first.value.runs, from.offset);
  const tail = splitRunsAt(last.value.runs, to.offset);
  const merged: Paragraph = {
    ...first.value,
    runs: normalizeRuns([...head.runs.slice(0, head.index), ...tail.runs.slice(tail.index)]),
  };
  return ok({
    doc: replaceBlocks(doc, from.section, from.block, to.block - from.block + 1, [merged]),
    caret: from,
  });
};

/** Backspace semantics: delete one character before the caret, or merge with the previous paragraph. */
export const deleteBackward = (doc: KDocument, at: Position): Result<{ doc: KDocument; caret: Position }> => {
  if (at.offset > 0) return deleteRange(doc, { ...at, offset: at.offset - 1 }, at);
  if (at.block === 0) return ok({ doc, caret: at });
  const prev = getParagraph(doc, at.section, at.block - 1);
  if (!prev.ok) return prev;
  const end = { section: at.section, block: at.block - 1, offset: paragraphText(prev.value).length };
  return deleteRange(doc, end, at);
};

// ---------- formatting ----------

export const applyCharFormat = (
  doc: KDocument,
  a: Position,
  b: Position,
  patch: Partial<CharShape>,
): Result<KDocument> => {
  const [from, to] = orderRange(a, b);
  if (from.section !== to.section)
    return err('INVALID_ARGUMENT', 'ranges across sections are not supported yet');
  let charShapes = doc.styles.charShapes;
  let next = doc;
  for (let block = from.block; block <= to.block; block++) {
    const p = getParagraph(next, from.section, block);
    if (!p.ok) {
      if (p.error.code === 'HWPX_UNSUPPORTED') continue; // formatting skips preserved content
      return p;
    }
    const len = paragraphText(p.value).length;
    const start = block === from.block ? from.offset : 0;
    const end = block === to.block ? to.offset : len;
    if (start < 0 || end > len) return err('OUT_OF_RANGE', 'range is outside the paragraph');
    if (start === end) continue;
    const s1 = splitRunsAt(p.value.runs, start);
    const s2 = splitRunsAt(s1.runs, end);
    const runs = s2.runs.map((run, i) => {
      if (i < s1.index || i >= s2.index) return run;
      const base = charShapes[run.charShape];
      if (!base) return run;
      const found = findOrCreate<CharShapeId, CharShape>(charShapes, { ...base, ...patch }, 'c');
      charShapes = found.table;
      return { ...run, charShape: found.id };
    });
    next = replaceBlocks(next, from.section, block, 1, [{ ...p.value, runs: normalizeRuns(runs) }]);
  }
  return ok({ ...next, styles: { ...next.styles, charShapes } });
};

/** The value of a boolean character property across a range: true only if every character has it. */
export const rangeHasCharFlag = (
  doc: KDocument,
  a: Position,
  b: Position,
  flag: 'bold' | 'italic' | 'underline' | 'strike',
): boolean => {
  const [from, to] = orderRange(a, b);
  let seen = false;
  for (let block = from.block; block <= to.block; block++) {
    const p = getParagraph(doc, from.section, block);
    if (!p.ok) continue;
    let pos = 0;
    const start = block === from.block ? from.offset : 0;
    const end = block === to.block ? to.offset : Number.POSITIVE_INFINITY;
    for (const run of p.value.runs) {
      const rEnd = pos + run.text.length;
      if (rEnd > start && pos < end) {
        seen = true;
        if (!doc.styles.charShapes[run.charShape]?.[flag]) return false;
      }
      pos = rEnd;
    }
  }
  return seen;
};

export const setParagraphShape = (
  doc: KDocument,
  section: number,
  fromBlock: number,
  toBlock: number,
  patch: Partial<ParaShape>,
): Result<KDocument> => {
  let paraShapes: StyleSheet['paraShapes'] = doc.styles.paraShapes;
  let next = doc;
  const lo = Math.min(fromBlock, toBlock);
  const hi = Math.max(fromBlock, toBlock);
  for (let block = lo; block <= hi; block++) {
    const p = getParagraph(next, section, block);
    if (!p.ok) {
      if (p.error.code === 'HWPX_UNSUPPORTED') continue;
      return p;
    }
    const base = paraShapes[p.value.paraShape];
    if (!base) return err('NOT_FOUND', `paragraph shape ${p.value.paraShape} is missing`);
    const found = findOrCreate<ParaShapeId, ParaShape>(paraShapes, { ...base, ...patch }, 'p');
    paraShapes = found.table;
    next = replaceBlocks(next, section, block, 1, [{ ...p.value, paraShape: found.id }]);
  }
  return ok({ ...next, styles: { ...next.styles, paraShapes } });
};

export const setAlignment = (
  doc: KDocument,
  section: number,
  fromBlock: number,
  toBlock: number,
  align: Alignment,
) => setParagraphShape(doc, section, fromBlock, toBlock, { align });

export const setPageMargins = (
  doc: KDocument,
  section: number,
  margins: Section['page']['margins'],
): Result<KDocument> => {
  const s = getSection(doc, section);
  if (!s.ok) return s;
  const { width, height } = s.value.page;
  const horizontal = margins.left + margins.right + margins.gutter;
  const vertical = margins.top + margins.bottom + margins.header + margins.footer;
  if (Object.values(margins).some((v) => v < 0)) return err('OUT_OF_RANGE', 'margins must not be negative');
  if (horizontal >= width || vertical >= height)
    return err('OUT_OF_RANGE', 'margins leave no room for the body');
  return ok({
    ...doc,
    sections: doc.sections.map((sec, i) =>
      i === section ? { ...sec, page: { ...sec.page, margins } } : sec,
    ),
  });
};
