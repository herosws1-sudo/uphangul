import { err, ok, type Result } from '@kword/shared';

/** A document file the user opened or saved. `token` identifies it to the desktop host. */
export interface FileHandle {
  readonly name: string;
  readonly token: number | undefined;
}

export interface FileService {
  /** Ask the user for a file. `undefined` means the user cancelled. */
  open(): Promise<Result<{ handle: FileHandle; bytes: Uint8Array } | undefined>>;
  /** Save to the handle's file, or ask where (save-as, or no handle yet). `undefined` = cancelled. */
  save(
    bytes: Uint8Array,
    suggestedName: string,
    handle: FileHandle | undefined,
    saveAs: boolean,
  ): Promise<Result<FileHandle | undefined>>;
  /** Whether saving writes back to the same file (desktop) or downloads a copy (browser). */
  readonly savesInPlace: boolean;
}

interface TauriFileRef {
  readonly token: number;
  readonly name: string;
}

const codeOf = (e: unknown): string => (typeof e === 'string' ? (e.split(':')[0] ?? 'IO_ERROR') : 'IO_ERROR');

/** Desktop: native dialogs and file access through the Rust commands in src-tauri/src/files.rs. */
export const tauriFiles = (): FileService => ({
  savesInPlace: true,
  open: async () => {
    const { invoke } = await import('@tauri-apps/api/core');
    try {
      const ref = await invoke<TauriFileRef | null>('open_document');
      if (!ref) return ok(undefined);
      const buffer = await invoke<ArrayBuffer>('take_document', { token: ref.token });
      return ok({ handle: { name: ref.name, token: ref.token }, bytes: new Uint8Array(buffer) });
    } catch (e) {
      return codeOf(e) === 'FILE_TOO_LARGE'
        ? err('FILE_TOO_LARGE', 'file too large')
        : err('IO_ERROR', 'open failed');
    }
  },
  save: async (bytes, suggestedName, handle, saveAs) => {
    const { invoke } = await import('@tauri-apps/api/core');
    const headers: Record<string, string> = { 'x-kw-name': encodeURIComponent(suggestedName) };
    if (handle?.token !== undefined) headers['x-kw-token'] = String(handle.token);
    if (saveAs) headers['x-kw-save-as'] = '1';
    try {
      const ref = await invoke<TauriFileRef | null>('save_document', bytes, { headers });
      return ok(ref ? { name: ref.name, token: ref.token } : undefined);
    } catch {
      return err('IO_ERROR', 'save failed');
    }
  },
});

/** Browser (development and tests): file picker and download. Saving always downloads a copy. */
export const browserFiles = (): FileService => ({
  savesInPlace: false,
  open: () =>
    new Promise((resolve) => {
      const input = document.createElement('input');
      input.type = 'file';
      input.accept = '.hwpx';
      input.addEventListener('change', () => {
        const file = input.files?.[0];
        if (!file) return resolve(ok(undefined));
        file.arrayBuffer().then(
          (buffer) =>
            resolve(ok({ handle: { name: file.name, token: undefined }, bytes: new Uint8Array(buffer) })),
          () => resolve(err('IO_ERROR', 'read failed')),
        );
      });
      input.addEventListener('cancel', () => resolve(ok(undefined)));
      input.click();
    }),
  save: async (bytes, suggestedName) => {
    const blob = new Blob([bytes as Uint8Array<ArrayBuffer>], { type: 'application/hwp+zip' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = suggestedName;
    a.click();
    URL.revokeObjectURL(url);
    return ok({ name: suggestedName, token: undefined });
  },
});

export const isTauri = (): boolean => typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;

export const defaultFileService = (): FileService => (isTauri() ? tauriFiles() : browserFiles());
