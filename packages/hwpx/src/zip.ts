import { err, ok, type Result } from '@kword/shared';
import { Unzip, UnzipInflate, zipSync, type Zippable } from 'fflate';
import {
  MAX_COMPRESSION_RATIO,
  MAX_ENTRIES,
  MAX_ENTRY_BYTES,
  MAX_INPUT_BYTES,
  MAX_TOTAL_BYTES,
  RATIO_CHECK_MIN_BYTES,
} from './limits';

export type Entries = ReadonlyMap<string, Uint8Array>;

/** Reject names that could escape the package or confuse path handling. */
export const isSafeEntryName = (name: string): boolean =>
  name.length > 0 &&
  !name.startsWith('/') &&
  !name.includes('\\') &&
  !name.includes('\0') &&
  !/^[A-Za-z]:/.test(name) &&
  !name.split('/').some((part) => part === '..' || part === '.');

const concat = (chunks: Uint8Array[], length: number): Uint8Array => {
  const out = new Uint8Array(length);
  let pos = 0;
  for (const c of chunks) {
    out.set(c, pos);
    pos += c.length;
  }
  return out;
};

/**
 * Unzip untrusted bytes with streaming size checks, so a ZIP bomb is stopped while it inflates
 * instead of after it has filled memory.
 */
export const safeUnzip = (bytes: Uint8Array): Result<Entries> => {
  if (bytes.length > MAX_INPUT_BYTES) return err('FILE_TOO_LARGE', `input is ${bytes.length} bytes`);
  const entries = new Map<string, Uint8Array>();
  let total = 0;
  let failure: Result<never> | undefined;
  const fail = (r: Result<never>) => {
    failure ??= r;
  };

  const unzip = new Unzip();
  unzip.register(UnzipInflate);
  unzip.onfile = (file) => {
    if (failure) return;
    if (entries.size >= MAX_ENTRIES) return fail(err('ZIP_BOMB_SUSPECTED', 'too many entries'));
    if (!isSafeEntryName(file.name)) return fail(err('PATH_TRAVERSAL', 'unsafe entry name'));
    if (entries.has(file.name)) return fail(err('ZIP_INVALID', 'duplicate entry name'));
    if (file.name.endsWith('/')) return; // directory entry
    const chunks: Uint8Array[] = [];
    let size = 0;
    file.ondata = (error, chunk, final) => {
      if (failure) return;
      if (error) {
        fail(err('ZIP_INVALID', 'corrupt compressed data'));
        file.terminate();
        return;
      }
      size += chunk.length;
      total += chunk.length;
      const compressed = file.size ?? 0;
      if (size > MAX_ENTRY_BYTES || total > MAX_TOTAL_BYTES) {
        fail(err('ZIP_BOMB_SUSPECTED', 'entry expands beyond the size limit'));
        file.terminate();
        return;
      }
      if (size > RATIO_CHECK_MIN_BYTES && compressed > 0 && size / compressed > MAX_COMPRESSION_RATIO) {
        fail(err('ZIP_BOMB_SUSPECTED', 'compression ratio is implausible'));
        file.terminate();
        return;
      }
      chunks.push(chunk);
      if (final) entries.set(file.name, concat(chunks, size));
    };
    file.start();
  };
  try {
    unzip.push(bytes, true);
  } catch {
    return err('ZIP_INVALID', 'not a readable ZIP archive');
  }
  if (failure) return failure;
  if (entries.size === 0) return err('ZIP_INVALID', 'archive has no files');
  return ok(entries);
};

/**
 * Build an HWPX ZIP. `mimetype` goes first and stored (uncompressed), as in packages written by
 * Hancom Office (observed in the python-hwpx skeleton and documented by python-hwpx's repair tool).
 */
export const zipPackage = (entries: Entries): Uint8Array => {
  const files: Zippable = {};
  const mimetype = entries.get('mimetype');
  if (mimetype) files['mimetype'] = [mimetype, { level: 0 }];
  for (const [name, data] of entries) {
    if (name !== 'mimetype') files[name] = [data, { level: 6 }];
  }
  return zipSync(files);
};
