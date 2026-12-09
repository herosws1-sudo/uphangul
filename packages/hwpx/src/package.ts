import {
  SCHEMA_VERSION,
  type KDocument,
  type PageDef,
  type Section,
  type StyleSheet,
} from '@kword/doc-model';
import { err, ok, type Result } from '@kword/shared';
import { readHeader, writeHeader } from './header';
import { readSection, writeSection } from './section';
import { TEMPLATE_HWPX_BASE64 } from './template';
import { children, child, decodeUtf8, encodeUtf8, NS, parseXml, serializeXml, type Document } from './xml';
import { safeUnzip, zipPackage, type Entries } from './zip';

export const HWPX_MIMETYPE = 'application/hwp+zip';
const HEADER_PART = 'Contents/header.xml';
const CONTENT_PART = 'Contents/content.hpf';
const PREVIEW_TEXT_PART = 'Preview/PrvText.txt';
/** Characters of body text written to the package's preview text part. */
const PREVIEW_TEXT_CHARS = 1024;

/**
 * Everything needed to write a document back without losing what the model does not represent:
 * the original package entries plus what was read from them. Kept next to the document, not in it.
 */
export interface HwpxSource {
  readonly entries: Entries;
  readonly sectionParts: readonly string[];
  readonly styles: StyleSheet;
  readonly pages: readonly PageDef[];
}

export interface ReadResult {
  readonly doc: KDocument;
  readonly source: HwpxSource;
  /** Number of blocks kept read-only because the model cannot edit them yet. */
  readonly preservedBlocks: number;
}

/** Section part paths in reading order, from the OPF spine in Contents/content.hpf. */
const sectionPartsOf = (hpf: Document): string[] => {
  const root = hpf.documentElement;
  const manifest = root ? child(root, NS.opf, 'manifest') : undefined;
  const spine = root ? child(root, NS.opf, 'spine') : undefined;
  if (!manifest || !spine) return [];
  const hrefById = new Map(
    children(manifest, NS.opf, 'item').map((i) => [i.getAttribute('id') ?? '', i.getAttribute('href') ?? '']),
  );
  return children(spine, NS.opf, 'itemref')
    .map((r) => hrefById.get(r.getAttribute('idref') ?? '') ?? '')
    .filter((href) => /^Contents\/section\d+\.xml$/.test(href));
};

export const readHwpx = (bytes: Uint8Array): Result<ReadResult> => {
  const unzipped = safeUnzip(bytes);
  if (!unzipped.ok) return unzipped;
  const entries = unzipped.value;
  const mimetype = entries.get('mimetype');
  const mime = mimetype ? decodeUtf8(mimetype) : undefined;
  if (!mime?.ok || mime.value.trim() !== HWPX_MIMETYPE)
    return err('ZIP_INVALID', 'not an HWPX package (mimetype)');

  const hpfBytes = entries.get(CONTENT_PART);
  if (!hpfBytes) return err('HWPX_UNSUPPORTED', 'Contents/content.hpf is missing');
  const hpf = parseXml(hpfBytes, CONTENT_PART);
  if (!hpf.ok) return hpf;
  const sectionParts = sectionPartsOf(hpf.value);
  if (sectionParts.length === 0) return err('HWPX_UNSUPPORTED', 'no sections listed in content.hpf');

  const headerBytes = entries.get(HEADER_PART);
  if (!headerBytes) return err('HWPX_UNSUPPORTED', 'Contents/header.xml is missing');
  const headerDoc = parseXml(headerBytes, HEADER_PART);
  if (!headerDoc.ok) return headerDoc;
  const header = readHeader(headerDoc.value);
  if (!header.ok) return header;

  const sections: Section[] = [];
  for (const part of sectionParts) {
    const data = entries.get(part);
    if (!data) return err('HWPX_UNSUPPORTED', `${part} is listed but missing`);
    const xml = parseXml(data, part);
    if (!xml.ok) return xml;
    const section = readSection(xml.value, part);
    if (!section.ok) return section;
    sections.push(section.value);
  }
  const doc: KDocument = { schemaVersion: SCHEMA_VERSION, styles: header.value.styles, sections };
  const preservedBlocks = sections.reduce(
    (n, s) => n + s.blocks.filter((b) => b.kind === 'opaque').length,
    0,
  );
  return ok({
    doc,
    source: { entries, sectionParts, styles: header.value.styles, pages: sections.map((s) => s.page) },
    preservedBlocks,
  });
};

const base64ToBytes = (b64: string): Uint8Array => {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
};

/** A new, empty document based on the bundled skeleton package (third_party/python-hwpx). */
export const newHwpxDocument = (): Result<ReadResult> => readHwpx(base64ToBytes(TEMPLATE_HWPX_BASE64));

const previewText = (doc: KDocument): string =>
  doc.sections
    .flatMap((s) =>
      s.blocks.map((b) => (b.kind === 'paragraph' ? b.runs.map((r) => r.text).join('') : b.previewText)),
    )
    .join('\r\n')
    .slice(0, PREVIEW_TEXT_CHARS);

/** Serialize the document into an HWPX package, reusing every part of the source it does not rewrite. */
export const writeHwpx = (doc: KDocument, source: HwpxSource): Result<Uint8Array> => {
  if (doc.sections.length !== source.sectionParts.length)
    return err('HWPX_UNSUPPORTED', 'adding or removing sections is not supported yet');
  const headerBytes = source.entries.get(HEADER_PART);
  if (!headerBytes) return err('HWPX_UNSUPPORTED', 'source header is missing');
  const header = parseXml(headerBytes, HEADER_PART);
  if (!header.ok) return header;
  const ids = writeHeader(header.value, doc.styles, source.styles);
  if (!ids.ok) return ids;

  const out = new Map(source.entries);
  out.set(HEADER_PART, serializeXml(header.value));
  for (const [i, part] of source.sectionParts.entries()) {
    const section = doc.sections[i];
    const original = source.entries.get(part);
    const page = source.pages[i];
    if (!section || !original || !page) return err('HWPX_UNSUPPORTED', `section ${i} is missing`);
    const xml = parseXml(original, part);
    if (!xml.ok) return xml;
    const written = writeSection(xml.value, section, page, ids.value);
    if (!written.ok) return written;
    out.set(part, serializeXml(written.value));
  }
  if (out.has(PREVIEW_TEXT_PART)) out.set(PREVIEW_TEXT_PART, encodeUtf8(previewText(doc)));
  return ok(zipPackage(out));
};
