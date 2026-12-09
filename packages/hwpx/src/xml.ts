import { err, ok, type Result } from '@kword/shared';
import { DOMParser, XMLSerializer, type Document, type Element, type Node } from '@xmldom/xmldom';
import { MAX_XML_BYTES } from './limits';

export const NS = {
  hp: 'http://www.hancom.co.kr/hwpml/2011/paragraph',
  hs: 'http://www.hancom.co.kr/hwpml/2011/section',
  hh: 'http://www.hancom.co.kr/hwpml/2011/head',
  hc: 'http://www.hancom.co.kr/hwpml/2011/core',
  opf: 'http://www.idpf.org/2007/opf/',
} as const;

const ELEMENT_NODE = 1;
const TEXT_NODE = 3;
const CDATA_SECTION_NODE = 4;

const decoder = new TextDecoder('utf-8', { fatal: true });
const encoder = new TextEncoder();

/**
 * Parse an XML part from an untrusted package. DOCTYPE declarations are refused outright, which
 * rules out entity expansion and external entity (XXE) attacks; OWPML parts do not use them.
 */
export const parseXml = (bytes: Uint8Array, part: string): Result<Document> => {
  if (bytes.length > MAX_XML_BYTES) return err('FILE_TOO_LARGE', `${part} is too large`);
  let text: string;
  try {
    text = decoder.decode(bytes);
  } catch {
    return err('XML_INVALID', `${part} is not valid UTF-8`);
  }
  if (/<!DOCTYPE|<!ENTITY/i.test(text))
    return err('XML_INVALID', `${part} contains a DOCTYPE, which is not allowed`);
  try {
    let fatal = false;
    const doc = new DOMParser({
      onError: (level) => {
        if (level !== 'warning') fatal = true;
      },
    }).parseFromString(text, 'text/xml');
    if (fatal || !doc.documentElement) return err('XML_INVALID', `${part} is not well-formed XML`);
    return ok(doc);
  } catch {
    return err('XML_INVALID', `${part} is not well-formed XML`);
  }
};

export const serializeXml = (doc: Document): Uint8Array => {
  const body = new XMLSerializer().serializeToString(doc);
  const withDecl = body.startsWith('<?xml')
    ? body
    : `<?xml version="1.0" encoding="UTF-8" standalone="yes" ?>${body}`;
  return encoder.encode(withDecl);
};

export const serializeNode = (node: Node): string => new XMLSerializer().serializeToString(node);

export const isElement = (node: Node | null | undefined): node is Element => node?.nodeType === ELEMENT_NODE;

export const childElements = (parent: Node): Element[] => {
  const out: Element[] = [];
  for (let n = parent.firstChild; n; n = n.nextSibling) if (isElement(n)) out.push(n);
  return out;
};

export const is = (el: Element, ns: string, local: string): boolean =>
  el.namespaceURI === ns && el.localName === local;

export const child = (parent: Node, ns: string, local: string): Element | undefined =>
  childElements(parent).find((e) => is(e, ns, local));

export const children = (parent: Node, ns: string, local: string): Element[] =>
  childElements(parent).filter((e) => is(e, ns, local));

/** Text of direct text/CDATA children only. */
export const ownText = (el: Element): string => {
  let text = '';
  for (let n = el.firstChild; n; n = n.nextSibling) {
    if (n.nodeType === TEXT_NODE || n.nodeType === CDATA_SECTION_NODE) text += n.nodeValue ?? '';
  }
  return text;
};

/** All text of `hp:t` elements under a node, for read-only previews. */
export const allHpText = (el: Element): string => {
  const parts: string[] = [];
  const walk = (node: Node) => {
    for (let n = node.firstChild; n; n = n.nextSibling) {
      if (!isElement(n)) continue;
      if (is(n, NS.hp, 't')) parts.push(ownText(n));
      else walk(n);
    }
  };
  walk(el);
  return parts.join('');
};

export const intAttr = (el: Element | undefined, name: string, fallback: number): number => {
  const raw = el?.getAttribute(name);
  if (raw === null || raw === undefined || raw === '') return fallback;
  const n = Number(raw);
  return Number.isFinite(n) ? n : fallback;
};

export const decodeUtf8 = (bytes: Uint8Array): Result<string> => {
  try {
    return ok(decoder.decode(bytes));
  } catch {
    return err('XML_INVALID', 'text part is not valid UTF-8');
  }
};

export const encodeUtf8 = (text: string): Uint8Array => encoder.encode(text);

export type { Document, Element, Node };
