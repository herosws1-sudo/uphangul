import { paragraphText } from '@kword/doc-model';
import { describe, expect, it } from 'vitest';
import { createSampleState } from '../sampleDocument';
import { aiContext, applySuggestion, documentText, targetIsCurrent } from './aiApply';
import { createAppStore } from './store';

const texts = (store: ReturnType<typeof createAppStore>) =>
  store
    .getState()
    .history.present.doc.sections[0]?.blocks.map((b) => (b.kind === 'paragraph' ? paragraphText(b) : '#'));

const selectWord = (store: ReturnType<typeof createAppStore>) =>
  store.getState().setSelection({
    anchor: { section: 0, block: 0, offset: 0 },
    head: { section: 0, block: 0, offset: 6 },
  });

describe('aiContext', () => {
  it('uses the selection, or the whole document when nothing is selected', () => {
    const store = createAppStore(createSampleState());
    const whole = aiContext(store);
    expect(whole.target.scope).toBe('document');
    expect(whole.text).toBe(documentText(store.getState().history.present.doc));
    selectWord(store);
    expect(aiContext(store)).toMatchObject({ text: 'K-Word', target: { scope: 'selection' } });
  });
});

describe('applySuggestion', () => {
  it('replaces the selection in one undoable step', () => {
    const store = createAppStore(createSampleState());
    selectWord(store);
    const { target } = aiContext(store);
    expect(applySuggestion(store, target, '케이워드', 'replace').ok).toBe(true);
    expect(texts(store)?.[0]).toBe('케이워드 AI 시작하기');
    store.getState().undo();
    expect(texts(store)?.[0]).toBe('K-Word AI 시작하기');
  });

  it('inserts paragraphs after the paragraph where the selection ends', () => {
    const store = createAppStore(createSampleState());
    selectWord(store);
    const before = texts(store)?.length ?? 0;
    expect(applySuggestion(store, aiContext(store).target, '하나\n둘', 'insert').ok).toBe(true);
    const after = texts(store);
    expect(after?.slice(0, 3)).toEqual(['K-Word AI 시작하기', '하나', '둘']);
    expect(after?.length).toBe(before + 2);
  });

  it('refuses when the document changed after the request', () => {
    const store = createAppStore(createSampleState());
    selectWord(store);
    const { target } = aiContext(store);
    store.getState().edit((s) => ({ ok: true, value: { ...s, doc: { ...s.doc } } }));
    expect(targetIsCurrent(store, target)).toBe(false);
    expect(applySuggestion(store, target, 'x', 'replace').ok).toBe(false);
  });

  it('cannot replace without a selection', () => {
    const store = createAppStore(createSampleState());
    expect(applySuggestion(store, aiContext(store).target, 'x', 'replace').ok).toBe(false);
  });
});
