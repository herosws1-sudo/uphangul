import { paragraphText } from '@kword/doc-model';
import { readHwpx } from '@kword/hwpx';
import { ok } from '@kword/shared';
import { describe, expect, it } from 'vitest';
import { newDocument, openDocumentFile, saveDocumentFile } from './documentIO';
import type { FileService } from './files';
import { createSample } from './sampleDocument';
import { typeText } from './state/editing';
import { createAppStore } from './state/store';

const fakeFiles = (opened?: Uint8Array) => {
  const saved: { bytes: Uint8Array; name: string; saveAs: boolean }[] = [];
  const service: FileService = {
    savesInPlace: true,
    open: async () => ok(opened ? { handle: { name: '보고서.hwpx', token: 7 }, bytes: opened } : undefined),
    save: async (bytes, name, handle, saveAs) => {
      saved.push({ bytes, name, saveAs });
      return ok({ name: handle?.name ?? name, token: handle?.token ?? 1 });
    },
  };
  return { service, saved };
};

const setup = () => {
  const sample = createSample();
  return createAppStore(sample.state, {
    ...(sample.source ? { source: sample.source } : {}),
    blank: newDocument,
  });
};

describe('document open/save', () => {
  it('saves the active document as HWPX and clears the modified state', async () => {
    const store = setup();
    store.getState().edit((s) => typeText(s, '저장 시험 '));
    const { service, saved } = fakeFiles();
    expect((await saveDocumentFile(store, service, false)).ok).toBe(true);
    expect(saved[0]?.name).toBe('새 문서.hwpx');
    expect(store.getState().isModified()).toBe(false);
    expect(store.getState().activeTabRecord()?.file).toEqual({ name: '새 문서.hwpx', token: 1 });
    const back = readHwpx(saved[0]?.bytes ?? new Uint8Array());
    if (!back.ok) throw new Error(back.error.message);
    const first = back.value.doc.sections[0]?.blocks[0];
    expect(first?.kind === 'paragraph' && paragraphText(first)).toBe('저장 시험 K-Word AI 시작하기');
  });

  it('opens a saved file into a new tab named after the file', async () => {
    const store = setup();
    const { service, saved } = fakeFiles();
    await saveDocumentFile(store, service, false);
    const reopen = fakeFiles(saved[0]?.bytes);
    await openDocumentFile(store, reopen.service);
    expect(store.getState().tabs.map((t) => t.title)).toEqual(['새 문서', '보고서']);
    expect(store.getState().isModified()).toBe(false);
    expect(store.getState().toast?.text).toContain('보고서.hwpx');
  });

  it('reports an invalid file instead of opening it', async () => {
    const store = setup();
    const { service } = fakeFiles(new TextEncoder().encode('not a zip'));
    await openDocumentFile(store, service);
    expect(store.getState().tabs).toHaveLength(1);
    expect(store.getState().toast).toMatchObject({ tone: 'error' });
  });
});
