import { createEmptyDocument } from '@kword/doc-model';
import { describe, expect, it } from 'vitest';
import { createSampleState } from '../sampleDocument';
import { caretAt } from './caret';
import { typeText } from './editing';
import { createAppStore } from './store';

const start = caretAt({ section: 0, block: 0, offset: 0 });
const blank = () => ({ doc: createEmptyDocument(), selection: start });

describe('document tabs', () => {
  it('opens new documents with distinct titles and keeps each history separate', () => {
    const store = createAppStore(createSampleState());
    const firstId = store.getState().activeTab;
    store.getState().edit((s) => typeText(s, 'A'));
    store.getState().openDocument(blank());
    store.getState().openDocument(blank());
    expect(store.getState().tabs.map((t) => t.title)).toEqual(['새 문서', '새 문서 2', '새 문서 3']);
    expect(store.getState().isModified()).toBe(false);
    store.getState().switchTab(firstId);
    expect(store.getState().isModified()).toBe(true);
    expect(store.getState().history.past).toHaveLength(1);
  });

  it('asks before closing a modified tab, and closes after confirmation', () => {
    const store = createAppStore(createSampleState());
    const id = store.getState().activeTab;
    store.getState().edit((s) => typeText(s, 'A'));
    expect(store.getState().closeTab(id).ok).toBe(true);
    expect(store.getState()).toMatchObject({ dialog: 'confirmClose', pendingClose: id });
    expect(store.getState().tabs).toHaveLength(1);
    store.getState().closeTab(id, true);
    expect(store.getState().tabs).toHaveLength(1);
    expect(store.getState().tabs[0]?.id).not.toBe(id);
    expect(store.getState().isModified()).toBe(false);
  });

  it('activates the neighbour when the active tab closes; unknown tabs are an error', () => {
    const store = createAppStore(blank());
    store.getState().openDocument(blank(), { title: '둘' });
    store.getState().openDocument(blank(), { title: '셋' });
    const second = store.getState().tabs[1]?.id ?? '';
    store.getState().switchTab(second);
    store.getState().closeTab(second);
    expect(store.getState().tabs.find((t) => t.id === store.getState().activeTab)?.title).toBe('셋');
    expect(store.getState().closeTab('nope')).toMatchObject({ ok: false, error: { code: 'NOT_FOUND' } });
  });

  it('markSaved clears the modified state and records the file name', () => {
    const store = createAppStore(blank());
    store.getState().edit((s) => typeText(s, '가'));
    store.getState().markSaved({ name: '보고서.hwpx', token: undefined }, '보고서');
    expect(store.getState().isModified()).toBe(false);
    expect(store.getState().tabs[0]).toMatchObject({ title: '보고서', file: { name: '보고서.hwpx' } });
  });
});
