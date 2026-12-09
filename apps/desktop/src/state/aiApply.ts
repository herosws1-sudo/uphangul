import type { ApplyMode } from '@kword/app';
import { orderRange, paragraphText, type KDocument, type Position, type Selection } from '@kword/doc-model';
import { err, type Result } from '@kword/shared';
import { collapsed } from './caret';
import { selectedText, typeText } from './editing';
import type { AppStore } from './store';

/** What a request was made against; a suggestion is only applied to the same document state. */
export interface AiTarget {
  readonly tabId: string;
  readonly doc: KDocument;
  readonly selection: Selection;
  readonly scope: 'selection' | 'document';
}

/** All paragraph text of the document. Preserved blocks (tables, pictures) are not included. */
export const documentText = (doc: KDocument): string =>
  doc.sections
    .flatMap((s) => s.blocks)
    .flatMap((b) => (b.kind === 'paragraph' ? [paragraphText(b)] : []))
    .join('\n');

/** The text a task would work on, and which part of the document it is. */
export const aiContext = (store: AppStore): { target: AiTarget; text: string } => {
  const state = store.getState();
  const { doc, selection } = state.history.present;
  const scope = collapsed(selection) ? 'document' : 'selection';
  const text = scope === 'selection' ? selectedText({ doc, selection }) : documentText(doc);
  return { target: { tabId: state.activeTab, doc, selection, scope }, text };
};

/** Whether the suggestion can still be applied (same tab, document unchanged since the request). */
export const targetIsCurrent = (store: AppStore, target: AiTarget): boolean => {
  const state = store.getState();
  return state.activeTab === target.tabId && state.history.present.doc === target.doc;
};

const paragraphAt = (doc: KDocument, p: Position): string => {
  const block = doc.sections[p.section]?.blocks[p.block];
  return block?.kind === 'paragraph' ? paragraphText(block) : '';
};

/**
 * Apply a suggestion as one undoable edit. "replace" swaps the selected text; "insert" adds the
 * text as new paragraphs after the paragraph where the selection ends (or where the caret is).
 */
export const applySuggestion = (
  store: AppStore,
  target: AiTarget,
  text: string,
  mode: ApplyMode,
): Result<void> => {
  if (!targetIsCurrent(store, target)) return err('INVALID_ARGUMENT', 'document changed since the request');
  if (mode === 'replace') {
    if (target.scope !== 'selection') return err('INVALID_ARGUMENT', 'nothing selected to replace');
    return store.getState().edit((s) => typeText({ ...s, selection: target.selection }, text));
  }
  const [, end] = orderRange(target.selection.anchor, target.selection.head);
  const existing = paragraphAt(target.doc, end);
  const at: Position = { ...end, offset: existing.length };
  // Start a new paragraph unless the paragraph is empty.
  const prefix = existing === '' ? '' : '\n';
  return store.getState().edit((s) => typeText({ ...s, selection: { anchor: at, head: at } }, prefix + text));
};
