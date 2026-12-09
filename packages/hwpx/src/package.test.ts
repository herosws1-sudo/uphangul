import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  applyCharFormat,
  insertText,
  paragraphText,
  setAlignment,
  setPageMargins,
  splitParagraph,
  type KDocument,
  type Position,
} from '@kword/doc-model';
import type { Result } from '@kword/shared';
import { strToU8, zipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { HWPX_MIMETYPE, newHwpxDocument, readHwpx, writeHwpx } from './index';
import { RATIO_CHECK_MIN_BYTES } from './limits';
import { safeUnzip } from './zip';

const unwrap = <T>(r: Result<T>): T => {
  if (!r.ok) throw new Error(`${r.error.code}: ${r.error.message}`);
  return r.value;
};
const fixture = (name: string) =>
  new Uint8Array(readFileSync(join(import.meta.dirname, '../fixtures', name)));
const pos = (block: number, offset: number): Position => ({ section: 0, block, offset });
const texts = (doc: KDocument) =>
  (doc.sections[0]?.blocks ?? []).map((b) => (b.kind === 'paragraph' ? paragraphText(b) : `[${b.reason}]`));

/** When KW_HWPX_OUT is set, written packages are kept for the python-hwpx cross-check (CI). */
const keep = (name: string, bytes: Uint8Array) => {
  const dir = process.env['KW_HWPX_OUT'];
  if (!dir) return;
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, name), bytes);
};

describe('reading', () => {
  it('opens the bundled new-document template', () => {
    const { doc, preservedBlocks } = unwrap(newHwpxDocument());
    expect(texts(doc)).toEqual(['']);
    expect(preservedBlocks).toBe(0);
    expect(doc.sections[0]?.page).toMatchObject({ width: 59528, height: 84186, landscape: false });
    expect(doc.styles.styles['s0' as never]).toMatchObject({ name: '바탕글' });
    const first = doc.sections[0]?.blocks[0];
    expect(first?.kind === 'paragraph' && first.controls?.length).toBe(1);
  });

  it('reads text runs, styles and preserves a table written by python-hwpx', () => {
    const { doc, preservedBlocks } = unwrap(readHwpx(fixture('mixed.hwpx')));
    expect(texts(doc)).toEqual([
      '첫째 문단입니다.',
      '보통 진하게 그리고 기울임',
      '개요 제목',
      '[표]',
      '표 다음 문단',
    ]);
    expect(preservedBlocks).toBe(1);
    const second = doc.sections[0]?.blocks[1];
    if (second?.kind !== 'paragraph') throw new Error('expected paragraph');
    const bold = second.runs.find((r) => r.text === '진하게');
    expect(bold && doc.styles.charShapes[bold.charShape]?.bold).toBe(true);
    const table = doc.sections[0]?.blocks[3];
    expect(table?.kind === 'opaque' && table.previewText).toBe('표 안의 글');
  });
});

describe('writing', () => {
  it('round-trips an unchanged document', () => {
    const first = unwrap(readHwpx(fixture('mixed.hwpx')));
    const bytes = unwrap(writeHwpx(first.doc, first.source));
    keep('roundtrip-mixed.hwpx', bytes);
    const second = unwrap(readHwpx(bytes));
    expect(texts(second.doc)).toEqual(texts(first.doc));
    expect(second.doc.styles).toEqual(first.doc.styles);
    const raw = (d: KDocument) => d.sections[0]?.blocks.find((b) => b.kind === 'opaque');
    expect(raw(second.doc)).toMatchObject({ reason: '표', previewText: '표 안의 글' });
  });

  it('writes the mimetype entry first and uncompressed', () => {
    const { doc, source } = unwrap(newHwpxDocument());
    const bytes = unwrap(writeHwpx(doc, source));
    const view = new DataView(bytes.buffer, bytes.byteOffset);
    expect(view.getUint32(0, true)).toBe(0x04034b50); // local file header
    expect(view.getUint16(8, true)).toBe(0); // compression method: stored
    const nameLength = view.getUint16(26, true);
    expect(new TextDecoder().decode(bytes.subarray(30, 30 + nameLength))).toBe('mimetype');
  });

  it('saves edits: text, new paragraph, bold, alignment and margins', () => {
    const { doc: start, source } = unwrap(newHwpxDocument());
    let doc = unwrap(insertText(start, pos(0, 0), '한글 문서 저장 시험')).doc;
    doc = unwrap(splitParagraph(doc, pos(0, 5))).doc;
    doc = unwrap(applyCharFormat(doc, pos(0, 0), pos(0, 2), { bold: true }));
    doc = unwrap(setAlignment(doc, 0, 1, 1, 'center'));
    const margins = doc.sections[0]?.page.margins;
    if (!margins) throw new Error('no page');
    doc = unwrap(setPageMargins(doc, 0, { ...margins, left: 7200 as never }));

    const bytes = unwrap(writeHwpx(doc, source));
    keep('edited-new.hwpx', bytes);
    const back = unwrap(readHwpx(bytes)).doc;
    expect(texts(back)).toEqual(['한글 문서', ' 저장 시험']);
    const p0 = back.sections[0]?.blocks[0];
    const p1 = back.sections[0]?.blocks[1];
    if (p0?.kind !== 'paragraph' || p1?.kind !== 'paragraph') throw new Error('expected paragraphs');
    expect(back.styles.charShapes[p0.runs[0]?.charShape ?? ('' as never)]?.bold).toBe(true);
    expect(back.styles.charShapes[p0.runs[1]?.charShape ?? ('' as never)]?.bold).toBe(false);
    expect(back.styles.paraShapes[p1.paraShape]?.align).toBe('center');
    expect(back.sections[0]?.page.margins.left).toBe(7200);
    // The section definition stays with the first paragraph only.
    expect(p0.controls?.length).toBe(1);
    expect(p1.controls).toBeUndefined();
  });

  it('keeps the table when editing around it', () => {
    const { doc: start, source } = unwrap(readHwpx(fixture('mixed.hwpx')));
    const doc = unwrap(insertText(start, pos(4, 0), '수정된 ')).doc;
    const bytes = unwrap(writeHwpx(doc, source));
    keep('edited-mixed.hwpx', bytes);
    const back = unwrap(readHwpx(bytes)).doc;
    expect(texts(back)).toEqual([
      '첫째 문단입니다.',
      '보통 진하게 그리고 기울임',
      '개요 제목',
      '[표]',
      '수정된 표 다음 문단',
    ]);
  });
});

describe('untrusted input', () => {
  const pkg = (files: Record<string, Uint8Array>) => zipSync(files);
  const minimal = (extra: Record<string, Uint8Array> = {}) =>
    pkg({ mimetype: strToU8(HWPX_MIMETYPE), ...extra });

  it('rejects data that is not a ZIP', () => {
    expect(readHwpx(strToU8('hello'))).toMatchObject({ ok: false, error: { code: 'ZIP_INVALID' } });
  });

  it('rejects a ZIP with the wrong mimetype', () => {
    expect(readHwpx(pkg({ mimetype: strToU8('application/zip') }))).toMatchObject({
      ok: false,
      error: { code: 'ZIP_INVALID' },
    });
  });

  it('rejects path traversal entry names', () => {
    expect(safeUnzip(pkg({ '../evil.txt': strToU8('x') }))).toMatchObject({
      ok: false,
      error: { code: 'PATH_TRAVERSAL' },
    });
    expect(safeUnzip(pkg({ 'a/./b': strToU8('x') }))).toMatchObject({
      ok: false,
      error: { code: 'PATH_TRAVERSAL' },
    });
  });

  it('stops an entry with an implausible compression ratio (ZIP bomb)', () => {
    const zeros = new Uint8Array(RATIO_CHECK_MIN_BYTES + 1024 * 1024);
    expect(safeUnzip(minimal({ 'Contents/bomb.xml': zeros }))).toMatchObject({
      ok: false,
      error: { code: 'ZIP_BOMB_SUSPECTED' },
    });
  });

  it('refuses XML with a DOCTYPE (entity expansion / XXE)', () => {
    const { source } = unwrap(newHwpxDocument());
    const files: Record<string, Uint8Array> = {};
    for (const [name, data] of source.entries) files[name] = data;
    files['Contents/header.xml'] = strToU8(
      '<?xml version="1.0"?><!DOCTYPE x [<!ENTITY a "aaaa">]><hh:head xmlns:hh="http://www.hancom.co.kr/hwpml/2011/head">&a;</hh:head>',
    );
    expect(readHwpx(pkg(files))).toMatchObject({ ok: false, error: { code: 'XML_INVALID' } });
  });

  it('rejects malformed XML', () => {
    const { source } = unwrap(newHwpxDocument());
    const files: Record<string, Uint8Array> = {};
    for (const [name, data] of source.entries) files[name] = data;
    files['Contents/section0.xml'] = strToU8('<hs:sec xmlns:hs="x"><unclosed></hs:sec>');
    expect(readHwpx(pkg(files))).toMatchObject({ ok: false, error: { code: 'XML_INVALID' } });
  });
});
