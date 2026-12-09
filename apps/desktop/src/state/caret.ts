import { getParagraph, paragraphText, type KDocument, type Position, type Selection } from '@kword/doc-model';

export const collapsed = (s: Selection): boolean =>
  s.anchor.section === s.head.section && s.anchor.block === s.head.block && s.anchor.offset === s.head.offset;

export const caretAt = (p: Position): Selection => ({ anchor: p, head: p });

const lengthOf = (doc: KDocument, section: number, block: number): number | undefined => {
  const p = getParagraph(doc, section, block);
  return p.ok ? paragraphText(p.value).length : undefined;
};

/** Index of the nearest editable paragraph from `block` in direction `step`, skipping preserved blocks. */
const nearestParagraph = (
  doc: KDocument,
  section: number,
  block: number,
  step: 1 | -1,
): number | undefined => {
  const count = doc.sections[section]?.blocks.length ?? 0;
  for (let b = block; b >= 0 && b < count; b += step) if (lengthOf(doc, section, b) !== undefined) return b;
  return undefined;
};

/** The nearest editable paragraph before/after `from`, continuing into neighbouring sections. */
const neighbour = (doc: KDocument, from: Position, step: 1 | -1): Position | undefined => {
  for (let section = from.section; section >= 0 && section < doc.sections.length; section += step) {
    const count = doc.sections[section]?.blocks.length ?? 0;
    const start = section === from.section ? from.block + step : step === 1 ? 0 : count - 1;
    const block = nearestParagraph(doc, section, start, step);
    if (block !== undefined) return { section, block, offset: 0 };
  }
  return undefined;
};

export type CaretMove = 'left' | 'right' | 'up' | 'down' | 'lineStart' | 'lineEnd';

/**
 * Logical caret movement. Up/down move by paragraph because there is no line layout yet
 * (the layout engine arrives in phase 5); the offset is clamped to the target paragraph.
 */
export const moveCaret = (doc: KDocument, from: Position, move: CaretMove): Position => {
  const len = lengthOf(doc, from.section, from.block) ?? 0;
  switch (move) {
    case 'lineStart':
      return { ...from, offset: 0 };
    case 'lineEnd':
      return { ...from, offset: len };
    case 'left': {
      if (from.offset > 0) return { ...from, offset: from.offset - 1 };
      const prev = neighbour(doc, from, -1);
      return prev ? { ...prev, offset: lengthOf(doc, prev.section, prev.block) ?? 0 } : from;
    }
    case 'right': {
      if (from.offset < len) return { ...from, offset: from.offset + 1 };
      const next = neighbour(doc, from, 1);
      return next ? { ...next, offset: 0 } : from;
    }
    case 'up':
    case 'down': {
      const target = neighbour(doc, from, move === 'up' ? -1 : 1);
      if (!target) return from;
      return { ...target, offset: Math.min(from.offset, lengthOf(doc, target.section, target.block) ?? 0) };
    }
  }
};

/** Character shape id in effect at a caret: the character before it, else the paragraph's first run. */
export const charShapeIdAt = (doc: KDocument, at: Position) => {
  const p = getParagraph(doc, at.section, at.block);
  if (!p.ok) return undefined;
  let pos = 0;
  for (const run of p.value.runs) {
    if (at.offset > pos && at.offset <= pos + run.text.length) return run.charShape;
    pos += run.text.length;
  }
  return p.value.runs[0]?.charShape;
};
