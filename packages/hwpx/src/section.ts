import {
  DEFAULT_PAGE,
  hwp,
  newParagraphId,
  type Block,
  type PageDef,
  type Paragraph,
  type Section,
  type TextRun,
} from '@kword/doc-model';
import { err, ok, type Result } from '@kword/shared';
import { DOMParser } from '@xmldom/xmldom';
import { charShapeId, paraShapeId, styleId, styleNumber, type IdMaps } from './header';
import {
  allHpText,
  child,
  childElements,
  intAttr,
  is,
  NS,
  ownText,
  serializeNode,
  type Document,
  type Element,
} from './xml';

/** Korean names shown for preserved content, by OWPML element name. */
const REASONS: Readonly<Record<string, string>> = {
  tbl: '표',
  pic: '그림',
  equation: '수식',
  rect: '도형',
  ellipse: '도형',
  line: '도형',
  arc: '도형',
  polygon: '도형',
  curve: '도형',
  connectLine: '도형',
  container: '묶음 개체',
  ole: 'OLE 개체',
  chart: '차트',
  textart: '글맵시',
  footNote: '각주',
  endNote: '미주',
  header: '머리말',
  footer: '꼬리말',
  fieldBegin: '필드',
  bookmark: '책갈피',
  tab: '탭',
  lineBreak: '줄 바꿈',
  hyperlink: '하이퍼링크',
};

const describe = (el: Element): string => {
  let name = el.localName ?? '';
  // Report the most specific known element inside a wrapper such as hp:ctrl or hp:t.
  const walk = (node: Element): string | undefined => {
    for (const c of childElements(node)) {
      if (REASONS[c.localName ?? '']) return c.localName ?? undefined;
      const inner = walk(c);
      if (inner) return inner;
    }
    return undefined;
  };
  if (!REASONS[name]) name = walk(el) ?? name;
  return REASONS[name] ?? `미지원 요소(${name})`;
};

/** Is this run only made of plain text (`hp:t` with no child elements)? */
const isTextRun = (run: Element): boolean =>
  childElements(run).every((c) => is(c, NS.hp, 't') && childElements(c).length === 0);

const isControlRun = (run: Element): boolean =>
  childElements(run).length > 0 &&
  childElements(run).every((c) => is(c, NS.hp, 'secPr') || is(c, NS.hp, 'ctrl'));

/** The page definition from a run's `hp:secPr`, if present. */
const pageFromRun = (run: Element): PageDef | undefined => {
  const pagePr = child(child(run, NS.hp, 'secPr') ?? run, NS.hp, 'pagePr');
  if (!child(run, NS.hp, 'secPr') || !pagePr) return undefined;
  const m = child(pagePr, NS.hp, 'margin');
  const d = DEFAULT_PAGE.margins;
  return {
    width: hwp(intAttr(pagePr, 'width', DEFAULT_PAGE.width)),
    height: hwp(intAttr(pagePr, 'height', DEFAULT_PAGE.height)),
    // Hancom stores portrait as WIDELY and landscape as NARROWLY with the portrait size
    // (python-hwpx 7.3.1, _document/layout.py).
    landscape: pagePr.getAttribute('landscape') === 'NARROWLY',
    margins: {
      left: hwp(intAttr(m, 'left', d.left)),
      right: hwp(intAttr(m, 'right', d.right)),
      top: hwp(intAttr(m, 'top', d.top)),
      bottom: hwp(intAttr(m, 'bottom', d.bottom)),
      header: hwp(intAttr(m, 'header', d.header)),
      footer: hwp(intAttr(m, 'footer', d.footer)),
      gutter: hwp(intAttr(m, 'gutter', d.gutter)),
    },
  };
};

const opaque = (p: Element, reasonFrom: Element): Block => ({
  kind: 'opaque',
  id: newParagraphId(),
  rawXml: serializeNode(p),
  reason: describe(reasonFrom),
  previewText: allHpText(p),
});

/** Read one `hp:p`: editable when it is text runs, optionally preceded by control-only runs. */
const readParagraph = (p: Element): { block: Block; page: PageDef | undefined } => {
  let page: PageDef | undefined;
  const runs: TextRun[] = [];
  const controls: string[] = [];
  for (const c of childElements(p)) {
    if (is(c, NS.hp, 'linesegarray')) continue; // layout cache, recomputed by the reader application
    if (!is(c, NS.hp, 'run')) return { block: opaque(p, c), page };
    page ??= pageFromRun(c);
    if (isTextRun(c)) {
      const text = childElements(c)
        .map((t) => ownText(t))
        .join('');
      runs.push({ kind: 'text', charShape: charShapeId(intAttr(c, 'charPrIDRef', 0)), text });
    } else if (isControlRun(c) && runs.length === 0) {
      controls.push(serializeNode(c));
    } else {
      const reason = childElements(c).find((e) => !is(e, NS.hp, 't') || childElements(e).length > 0) ?? c;
      return { block: opaque(p, reason), page };
    }
  }
  if (p.getAttribute('columnBreak') === '1') return { block: opaque(p, p), page };
  const paragraph: Paragraph = {
    kind: 'paragraph',
    id: newParagraphId(),
    style: styleId(intAttr(p, 'styleIDRef', 0)),
    paraShape: paraShapeId(intAttr(p, 'paraPrIDRef', 0)),
    pageBreakBefore: p.getAttribute('pageBreak') === '1',
    runs: runs.length > 0 ? runs : [{ kind: 'text', charShape: charShapeId(0), text: '' }],
    ...(controls.length > 0 ? { controls } : {}),
  };
  return { block: paragraph, page };
};

export const readSection = (doc: Document, part: string): Result<Section> => {
  const root = doc.documentElement;
  if (!root || !is(root, NS.hs, 'sec')) return err('HWPX_UNSUPPORTED', `${part} is not an hs:sec section`);
  const blocks: Block[] = [];
  let page: PageDef | undefined;
  for (const el of childElements(root)) {
    if (!is(el, NS.hp, 'p')) {
      blocks.push({
        kind: 'opaque',
        id: newParagraphId(),
        rawXml: serializeNode(el),
        reason: describe(el),
        previewText: allHpText(el),
      });
      continue;
    }
    const r = readParagraph(el);
    page ??= r.page;
    blocks.push(r.block);
  }
  if (blocks.length === 0) return err('HWPX_UNSUPPORTED', `${part} has no paragraphs`);
  return ok({ page: page ?? DEFAULT_PAGE, blocks });
};

// ---------- writing ----------

/** Parse preserved XML in the context of the section's namespace declarations and import it. */
const importFragment = (target: Document, root: Element, xml: string): Result<Element> => {
  const decls: string[] = [];
  for (let i = 0; i < root.attributes.length; i++) {
    const a = root.attributes.item(i);
    if (a && (a.name === 'xmlns' || a.name.startsWith('xmlns:'))) decls.push(`${a.name}="${a.value}"`);
  }
  let failed = false;
  const wrapper = new DOMParser({
    onError: (level) => {
      if (level !== 'warning') failed = true;
    },
  }).parseFromString(`<kw-wrap ${decls.join(' ')}>${xml}</kw-wrap>`, 'text/xml');
  const el = wrapper.documentElement ? childElements(wrapper.documentElement)[0] : undefined;
  if (failed || !el) return err('XML_INVALID', 'preserved content could not be re-read');
  const imported = target.importNode(el, true) as Element;
  // Drop namespace declarations the section root already makes (added when the fragment was serialized).
  const rootDecls = new Map(decls.map((d) => d.split('=') as [string, string]));
  for (const name of [...rootDecls.keys()]) {
    const value = imported.getAttribute(name);
    if (value !== null && `"${value}"` === rootDecls.get(name)) imported.removeAttribute(name);
  }
  return ok(imported);
};

const setPageOnRun = (run: Element, page: PageDef) => {
  const secPr = child(run, NS.hp, 'secPr');
  const pagePr = secPr ? child(secPr, NS.hp, 'pagePr') : undefined;
  if (!pagePr) return;
  pagePr.setAttribute('width', String(page.width));
  pagePr.setAttribute('height', String(page.height));
  pagePr.setAttribute('landscape', page.landscape ? 'NARROWLY' : 'WIDELY');
  const margin = child(pagePr, NS.hp, 'margin');
  if (!margin) return;
  for (const k of ['left', 'right', 'top', 'bottom', 'header', 'footer', 'gutter'] as const)
    margin.setAttribute(k, String(page.margins[k]));
};

/**
 * Rebuild a section document from the model, in place: the original root element (with its namespace
 * declarations) is kept; paragraphs are regenerated and preserved blocks are re-inserted verbatim.
 * `hp:linesegarray` is not written: it is a layout cache (assumption: Hancom Office recomputes it;
 * to be confirmed on a Windows PC, see docs/TEST_PLAN.md).
 */
export const writeSection = (
  source: Document,
  section: Section,
  originalPage: PageDef,
  ids: IdMaps,
): Result<Document> => {
  // Reuse the source document so the root element keeps its namespace declarations exactly.
  const doc = source;
  const newRoot = doc.documentElement;
  if (!newRoot) return err('HWPX_UNSUPPORTED', 'section has no root');
  while (newRoot.firstChild) newRoot.removeChild(newRoot.firstChild);
  let pageWritten = false;
  for (const block of section.blocks) {
    if (block.kind === 'opaque') {
      const el = importFragment(doc, newRoot, block.rawXml);
      if (!el.ok) return el;
      newRoot.appendChild(el.value);
      continue;
    }
    const p = doc.createElementNS(NS.hp, 'hp:p');
    p.setAttribute('id', '0');
    const para = ids.para.get(block.paraShape);
    p.setAttribute('paraPrIDRef', String(para ?? 0));
    p.setAttribute('styleIDRef', String(styleNumber(block.style)));
    p.setAttribute('pageBreak', block.pageBreakBefore ? '1' : '0');
    p.setAttribute('columnBreak', '0');
    p.setAttribute('merged', '0');
    for (const xml of block.controls ?? []) {
      const run = importFragment(doc, newRoot, xml);
      if (!run.ok) return run;
      if (!pageWritten && child(run.value, NS.hp, 'secPr')) {
        setPageOnRun(run.value, section.page);
        pageWritten = true;
      }
      p.appendChild(run.value);
    }
    for (const r of block.runs) {
      const run = doc.createElementNS(NS.hp, 'hp:run');
      run.setAttribute('charPrIDRef', String(ids.char.get(r.charShape) ?? 0));
      const t = doc.createElementNS(NS.hp, 'hp:t');
      if (r.text !== '') t.appendChild(doc.createTextNode(r.text));
      run.appendChild(t);
      p.appendChild(run);
    }
    newRoot.appendChild(p);
  }
  if (!pageWritten && JSON.stringify(section.page) !== JSON.stringify(originalPage))
    // The section definition sits inside preserved content, which is written back verbatim.
    return err('HWPX_UNSUPPORTED', 'page settings of this section cannot be changed yet');
  return ok(doc);
};
