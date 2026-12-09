import { createEmptyDocument, type EditorState } from '@kword/doc-model';
import { newHwpxDocument, readHwpx, writeHwpx, type HwpxSource } from '@kword/hwpx';
import { err, ok, type AppError, type Result } from '@kword/shared';
import type { FileService } from './files';
import { caretAt } from './state/caret';
import type { AppStore } from './state/store';

const START = caretAt({ section: 0, block: 0, offset: 0 });
const HWPX_EXT = /\.hwpx$/i;

/** A new document built on the bundled HWPX skeleton, so it can be saved as HWPX. */
export const newDocument = (): { state: EditorState; source?: HwpxSource } => {
  const r = newHwpxDocument();
  // The template is bundled and covered by tests; the fallback keeps the app usable if it ever fails.
  if (!r.ok) return { state: { doc: createEmptyDocument(), selection: START } };
  return { state: { doc: r.value.doc, selection: START }, source: r.value.source };
};

/** Korean, user-facing description of an open/save failure. Never includes document content. */
export const describeFileError = (error: AppError): string => {
  switch (error.code) {
    case 'FILE_TOO_LARGE':
      return '파일이 너무 큽니다(최대 100MB).';
    case 'ZIP_INVALID':
      return 'HWPX 문서가 아니거나 파일이 손상되었습니다.';
    case 'ZIP_BOMB_SUSPECTED':
      return '압축을 풀면 비정상적으로 커지는 파일이라 열지 않았습니다.';
    case 'PATH_TRAVERSAL':
      return '안전하지 않은 경로가 들어 있는 파일이라 열지 않았습니다.';
    case 'XML_INVALID':
      return '문서 내부 XML이 올바르지 않거나 허용되지 않는 선언이 있습니다.';
    case 'HWPX_UNSUPPORTED':
      return `아직 지원하지 않는 HWPX 구조입니다. (${error.message})`;
    default:
      return '파일을 처리하지 못했습니다.';
  }
};

export const openFromBytes = (
  store: AppStore,
  bytes: Uint8Array,
  name: string,
  token: number | undefined,
): Result<number> => {
  const r = readHwpx(bytes);
  if (!r.ok) return r;
  store
    .getState()
    .openDocument(
      { doc: r.value.doc, selection: START },
      { title: name.replace(HWPX_EXT, ''), file: { name, token }, source: r.value.source },
    );
  return ok(r.value.preservedBlocks);
};

export const openDocumentFile = async (store: AppStore, files: FileService): Promise<void> => {
  const { notify } = store.getState();
  const picked = await files.open();
  if (!picked.ok) return notify(describeFileError(picked.error), 'error');
  if (!picked.value) return;
  const { handle, bytes } = picked.value;
  const opened = openFromBytes(store, bytes, handle.name, handle.token);
  if (!opened.ok) return notify(describeFileError(opened.error), 'error');
  notify(
    opened.value > 0
      ? `“${handle.name}”을 열었습니다. 표·그림 등 ${opened.value}개 개체는 그대로 보존되며 아직 편집할 수 없습니다.`
      : `“${handle.name}”을 열었습니다.`,
  );
};

export const saveDocumentFile = async (
  store: AppStore,
  files: FileService,
  saveAs: boolean,
): Promise<Result<void>> => {
  const state = store.getState();
  const tab = state.activeTabRecord();
  if (!tab) return err('NOT_FOUND', 'no active document');
  const source = tab.source ?? newDocument().source;
  if (!source) return err('HWPX_UNSUPPORTED', 'no HWPX template available');
  const bytes = writeHwpx(state.history.present.doc, source);
  if (!bytes.ok) {
    state.notify(describeFileError(bytes.error), 'error');
    return bytes;
  }
  const name = tab.file?.name ?? `${tab.title}.hwpx`;
  const saved = await files.save(bytes.value, name, tab.file, saveAs);
  if (!saved.ok) {
    state.notify('저장하지 못했습니다. 다른 위치에 저장해 보세요.', 'error');
    return saved;
  }
  if (!saved.value) return ok(undefined); // cancelled
  // Later saves start from what was written, so the saved file is the new source package.
  const reread = readHwpx(bytes.value);
  store
    .getState()
    .markSaved(saved.value, saved.value.name.replace(HWPX_EXT, ''), reread.ok ? reread.value.source : source);
  store
    .getState()
    .notify(
      files.savesInPlace
        ? `“${saved.value.name}”에 저장했습니다.`
        : `“${saved.value.name}”을 내려받았습니다.`,
    );
  return ok(undefined);
};
