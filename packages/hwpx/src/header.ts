import {
  hwp,
  type Alignment,
  type CharShape,
  type CharShapeId,
  type NamedStyle,
  type ParaShape,
  type ParaShapeId,
  type StyleId,
  type StyleSheet,
} from '@kword/doc-model';
import { err, ok, type Result } from '@kword/shared';
import { child, childElements, children, intAttr, is, NS, type Document, type Element } from './xml';

/** Model ids are derived from HWPX ids so that unchanged shapes map back to the same entries. */
export const charShapeId = (hwpxId: number) => `c${hwpxId}` as CharShapeId;
export const paraShapeId = (hwpxId: number) => `p${hwpxId}` as ParaShapeId;
export const styleId = (hwpxId: number) => `s${hwpxId}` as StyleId;

const DEFAULT_CHAR_HEIGHT = 1000;
const DEFAULT_LINE_SPACING = 160;
const DEFAULT_COLOR = '#000000';

const ALIGN_FROM_HWPX: Readonly<Record<string, Alignment>> = {
  LEFT: 'left',
  CENTER: 'center',
  RIGHT: 'right',
  JUSTIFY: 'justify',
  // Distributed alignment has no CSS equivalent; it is shown as justify and kept as stored.
  DISTRIBUTE: 'justify',
  DISTRIBUTE_SPACE: 'justify',
};
const ALIGN_TO_HWPX: Readonly<Record<Alignment, string>> = {
  left: 'LEFT',
  center: 'CENTER',
  right: 'RIGHT',
  justify: 'JUSTIFY',
};

export interface HeaderInfo {
  readonly styles: StyleSheet;
  /** Hangul font faces by HWPX font id. */
  readonly hangulFonts: ReadonlyMap<number, string>;
}

const refList = (header: Document): Element | undefined => {
  const root = header.documentElement;
  return root ? child(root, NS.hh, 'refList') : undefined;
};

const hangulFontsOf = (list: Element | undefined): Map<number, string> => {
  const fonts = new Map<number, string>();
  const faces = list ? child(list, NS.hh, 'fontfaces') : undefined;
  const hangul = faces
    ? children(faces, NS.hh, 'fontface').find((f) => f.getAttribute('lang') === 'HANGUL')
    : undefined;
  for (const font of hangul ? children(hangul, NS.hh, 'font') : []) {
    fonts.set(intAttr(font, 'id', -1), font.getAttribute('face') ?? '');
  }
  return fonts;
};

const readCharPr = (el: Element, fonts: ReadonlyMap<number, string>): CharShape => {
  const fontRef = child(el, NS.hh, 'fontRef');
  const underline = child(el, NS.hh, 'underline');
  const strike = child(el, NS.hh, 'strikeout');
  return {
    fontFace: fonts.get(intAttr(fontRef, 'hangul', 0)) ?? '',
    size: hwp(intAttr(el, 'height', DEFAULT_CHAR_HEIGHT)),
    bold: child(el, NS.hh, 'bold') !== undefined,
    italic: child(el, NS.hh, 'italic') !== undefined,
    underline: (underline?.getAttribute('type') ?? 'NONE').toUpperCase() !== 'NONE',
    strike: !['NONE', ''].includes((strike?.getAttribute('shape') ?? 'NONE').toUpperCase()),
    color: el.getAttribute('textColor') ?? DEFAULT_COLOR,
  };
};

/**
 * Lengths and spacing of a paraPr. Hancom wraps them in `hp:switch`: the `hp:case` branch holds the
 * value and `hp:default` twice a length (python-hwpx 7.3.1, oxml/formatting.py apply_line_spacing),
 * so lengths are read from the case branch, then the element itself, then half the default.
 */
const branches = (paraPr: Element, name: string) => {
  let caseNode: Element | undefined;
  let defaultNode: Element | undefined;
  for (const sw of children(paraPr, NS.hp, 'switch')) {
    for (const branch of childElements(sw)) {
      const found = childElements(branch).find((e) => e.localName === name);
      if (!found) continue;
      if (branch.localName === 'case') caseNode ??= found;
      else if (branch.localName === 'default') defaultNode ??= found;
    }
  }
  return { caseNode, own: child(paraPr, NS.hh, name), defaultNode };
};

const marginValue = (paraPr: Element, name: string): number => {
  const { caseNode, own, defaultNode } = branches(paraPr, 'margin');
  for (const [node, scale] of [
    [caseNode, 1],
    [own, 1],
    [defaultNode, 2],
  ] as const) {
    const v = node ? childElements(node).find((e) => e.localName === name) : undefined;
    if (v) return Math.round(intAttr(v, 'value', 0) / scale);
  }
  return 0;
};

const readParaPr = (el: Element): ParaShape => {
  const { caseNode, own, defaultNode } = branches(el, 'lineSpacing');
  const spacing = caseNode ?? own ?? defaultNode;
  const percent =
    spacing && (spacing.getAttribute('type') ?? 'PERCENT').toUpperCase() === 'PERCENT'
      ? intAttr(spacing, 'value', DEFAULT_LINE_SPACING)
      : DEFAULT_LINE_SPACING;
  return {
    align:
      ALIGN_FROM_HWPX[(child(el, NS.hh, 'align')?.getAttribute('horizontal') ?? 'JUSTIFY').toUpperCase()] ??
      'justify',
    lineSpacingPercent: percent,
    // OWPML spells the first-line indent element "intent".
    indentFirstLine: hwp(marginValue(el, 'intent')),
    marginLeft: hwp(marginValue(el, 'left')),
    marginRight: hwp(marginValue(el, 'right')),
    spaceBefore: hwp(marginValue(el, 'prev')),
    spaceAfter: hwp(marginValue(el, 'next')),
  };
};

export const readHeader = (header: Document): Result<HeaderInfo> => {
  const list = refList(header);
  if (!list) return err('HWPX_UNSUPPORTED', 'header.xml has no refList');
  const fonts = hangulFontsOf(list);
  const charShapes: Record<CharShapeId, CharShape> = {};
  const paraShapes: Record<ParaShapeId, ParaShape> = {};
  const styles: Record<StyleId, NamedStyle> = {};
  const charProps = child(list, NS.hh, 'charProperties');
  for (const el of charProps ? children(charProps, NS.hh, 'charPr') : []) {
    charShapes[charShapeId(intAttr(el, 'id', -1))] = readCharPr(el, fonts);
  }
  const paraProps = child(list, NS.hh, 'paraProperties');
  for (const el of paraProps ? children(paraProps, NS.hh, 'paraPr') : []) {
    paraShapes[paraShapeId(intAttr(el, 'id', -1))] = readParaPr(el);
  }
  const styleList = child(list, NS.hh, 'styles');
  for (const el of styleList ? children(styleList, NS.hh, 'style') : []) {
    styles[styleId(intAttr(el, 'id', -1))] = {
      name: el.getAttribute('name') ?? '',
      paraShape: paraShapeId(intAttr(el, 'paraPrIDRef', 0)),
      charShape: charShapeId(intAttr(el, 'charPrIDRef', 0)),
    };
  }
  if (Object.keys(charShapes).length === 0 || Object.keys(paraShapes).length === 0)
    return err('HWPX_UNSUPPORTED', 'header.xml defines no character or paragraph shapes');
  return ok({ styles: { charShapes, paraShapes, styles }, hangulFonts: fonts });
};

// ---------- writing ----------

/** Maps model shape ids to the numeric HWPX ids used in the written package. */
export interface IdMaps {
  readonly char: ReadonlyMap<CharShapeId, number>;
  readonly para: ReadonlyMap<ParaShapeId, number>;
}

const ORDER_OF_CHAR_CHILDREN = [
  'fontRef',
  'ratio',
  'spacing',
  'relSz',
  'offset',
  'italic',
  'bold',
  'underline',
  'strikeout',
  'outline',
  'shadow',
  'emboss',
  'engrave',
  'supscript',
  'subscript',
];

/** Insert or remove a flag element (`hh:bold`, `hh:italic`) keeping schema child order. */
const setFlag = (doc: Document, charPr: Element, name: 'bold' | 'italic', on: boolean) => {
  const existing = child(charPr, NS.hh, name);
  if (!on) {
    if (existing) charPr.removeChild(existing);
    return;
  }
  if (existing) return;
  const el = doc.createElementNS(NS.hh, `hh:${name}`);
  const rank = ORDER_OF_CHAR_CHILDREN.indexOf(name);
  const before = childElements(charPr).find((c) => {
    const r = ORDER_OF_CHAR_CHILDREN.indexOf(c.localName ?? '');
    return r === -1 || r > rank;
  });
  charPr.insertBefore(el, before ?? null);
};

const ensureChild = (
  doc: Document,
  parent: Element,
  name: string,
  attrs: Record<string, string>,
): Element => {
  const found = child(parent, NS.hh, name);
  if (found) return found;
  const el = doc.createElementNS(NS.hh, `hh:${name}`);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
  const rank = ORDER_OF_CHAR_CHILDREN.indexOf(name);
  const before = childElements(parent).find((c) => {
    const r = ORDER_OF_CHAR_CHILDREN.indexOf(c.localName ?? '');
    return r === -1 || r > rank;
  });
  parent.insertBefore(el, before ?? null);
  return el;
};

const applyCharShape = (
  doc: Document,
  el: Element,
  shape: CharShape,
  fontIdOf: (face: string) => number | undefined,
) => {
  el.setAttribute('height', String(shape.size));
  el.setAttribute('textColor', shape.color);
  setFlag(doc, el, 'italic', shape.italic);
  setFlag(doc, el, 'bold', shape.bold);
  const underline = ensureChild(doc, el, 'underline', { type: 'NONE', shape: 'SOLID', color: '#000000' });
  if (shape.underline) {
    if ((underline.getAttribute('type') ?? 'NONE').toUpperCase() === 'NONE')
      underline.setAttribute('type', 'BOTTOM');
  } else underline.setAttribute('type', 'NONE');
  const strike = ensureChild(doc, el, 'strikeout', { shape: 'NONE', color: '#000000' });
  if (shape.strike) {
    if ((strike.getAttribute('shape') ?? 'NONE').toUpperCase() === 'NONE')
      strike.setAttribute('shape', 'SOLID');
  } else strike.setAttribute('shape', 'NONE');
  const fontId = fontIdOf(shape.fontFace);
  const fontRef = child(el, NS.hh, 'fontRef');
  // Only the Hangul and Latin faces follow the chosen font; other scripts keep the base shape's faces.
  if (fontId !== undefined && fontRef) {
    fontRef.setAttribute('hangul', String(fontId));
    fontRef.setAttribute('latin', String(fontId));
  }
};

const applyParaShape = (el: Element, shape: ParaShape) => {
  const align = child(el, NS.hh, 'align');
  const current = (align?.getAttribute('horizontal') ?? 'JUSTIFY').toUpperCase();
  // Keep distributed alignment unless the user actually picked another alignment.
  if (align && ALIGN_FROM_HWPX[current] !== shape.align)
    align.setAttribute('horizontal', ALIGN_TO_HWPX[shape.align]);
  const { caseNode, own, defaultNode } = branches(el, 'lineSpacing');
  for (const node of [caseNode, own, defaultNode]) {
    if (!node) continue;
    if (
      (node.getAttribute('type') ?? 'PERCENT').toUpperCase() === 'PERCENT' &&
      intAttr(node, 'value', -1) === shape.lineSpacingPercent
    )
      continue;
    node.setAttribute('type', 'PERCENT');
    node.setAttribute('value', String(shape.lineSpacingPercent));
  }
};

const similarity = <S extends object>(a: S, b: S): number =>
  (Object.keys(a) as (keyof S)[]).filter((k) => a[k] === b[k]).length;

/** The existing shape closest to `shape`, so a new entry inherits everything the model does not track. */
const closest = <Id extends string, S extends object>(
  shape: S,
  source: Readonly<Record<Id, S>>,
  ids: ReadonlyMap<Id, number>,
): number | undefined => {
  let best: number | undefined;
  let bestScore = -1;
  for (const [id, n] of ids) {
    const s = source[id];
    if (!s) continue;
    const score = similarity(shape, s);
    if (score > bestScore || (score === bestScore && best !== undefined && n < best)) {
      best = n;
      bestScore = score;
    }
  }
  return best;
};

/**
 * Write the model's shapes into a copy of the source header: unchanged shapes keep their original XML
 * byte for byte (they are not touched), changed or new shapes are appended as new entries cloned from
 * the closest existing one. Returns the id maps the section writer needs.
 */
export const writeHeader = (header: Document, model: StyleSheet, source: StyleSheet): Result<IdMaps> => {
  const list = refList(header);
  const charProps = list ? child(list, NS.hh, 'charProperties') : undefined;
  const paraProps = list ? child(list, NS.hh, 'paraProperties') : undefined;
  if (!list || !charProps || !paraProps) return err('HWPX_UNSUPPORTED', 'header.xml is missing shape lists');
  const fonts = hangulFontsOf(list);
  const fontIdOf = (face: string) => [...fonts].find(([, f]) => f === face)?.[0];

  const charEls = new Map(children(charProps, NS.hh, 'charPr').map((e) => [intAttr(e, 'id', -1), e]));
  const paraEls = new Map(children(paraProps, NS.hh, 'paraPr').map((e) => [intAttr(e, 'id', -1), e]));

  const mapShapes = <Id extends string, S extends object>(
    modelTable: Readonly<Record<Id, S>>,
    sourceTable: Readonly<Record<Id, S>>,
    els: Map<number, Element>,
    container: Element,
    sourceIdOf: (id: Id) => number | undefined,
    apply: (el: Element, shape: S) => void,
  ): Map<Id, number> => {
    const map = new Map<Id, number>();
    const sourceIds = new Map<Id, number>();
    for (const id of Object.keys(sourceTable) as Id[]) {
      const n = sourceIdOf(id);
      if (n !== undefined && els.has(n)) sourceIds.set(id, n);
    }
    let next = Math.max(-1, ...els.keys()) + 1;
    for (const id of Object.keys(modelTable) as Id[]) {
      const shape = modelTable[id];
      const n = sourceIds.get(id);
      const original = sourceTable[id];
      if (n !== undefined && original && similarity(shape, original) === Object.keys(shape).length) {
        map.set(id, n);
        continue;
      }
      const baseId = closest(shape, sourceTable, sourceIds) ?? Math.min(...els.keys());
      const base = els.get(baseId);
      if (!base) continue;
      const clone = base.cloneNode(true) as Element;
      clone.setAttribute('id', String(next));
      apply(clone, shape);
      container.appendChild(clone);
      els.set(next, clone);
      map.set(id, next);
      next += 1;
    }
    container.setAttribute('itemCnt', String(els.size));
    return map;
  };

  const numberOf = (prefix: string) => (id: string) => {
    const m = new RegExp(`^${prefix}(\\d+)$`).exec(id);
    return m ? Number(m[1]) : undefined;
  };
  const char = mapShapes<CharShapeId, CharShape>(
    model.charShapes,
    source.charShapes,
    charEls,
    charProps,
    numberOf('c'),
    (el, s) => applyCharShape(header, el, s, fontIdOf),
  );
  const para = mapShapes<ParaShapeId, ParaShape>(
    model.paraShapes,
    source.paraShapes,
    paraEls,
    paraProps,
    numberOf('p'),
    applyParaShape,
  );
  return ok({ char, para });
};

export const styleNumber = (id: StyleId): number => {
  const m = /^s(\d+)$/.exec(id);
  return m ? Number(m[1]) : 0;
};

export { is };
