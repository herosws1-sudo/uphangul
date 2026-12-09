import type { KDocument, Selection } from './types';

/** Maximum undo depth (docs/ARCHITECTURE.md: snapshot history, bounded memory). */
export const HISTORY_LIMIT = 200;

export interface EditorState {
  readonly doc: KDocument;
  readonly selection: Selection;
}

export interface History {
  readonly past: readonly EditorState[];
  readonly present: EditorState;
  readonly future: readonly EditorState[];
}

export const createHistory = (present: EditorState): History => ({ past: [], present, future: [] });

/**
 * Record a new state. Snapshots are cheap because documents are immutable and share structure.
 * A no-op edit (same document object) only moves the selection and does not create an undo step.
 */
export const pushState = (history: History, next: EditorState, limit = HISTORY_LIMIT): History => {
  if (next.doc === history.present.doc) return { ...history, present: next };
  const past = [...history.past, history.present];
  return { past: past.length > limit ? past.slice(past.length - limit) : past, present: next, future: [] };
};

export const canUndo = (history: History): boolean => history.past.length > 0;
export const canRedo = (history: History): boolean => history.future.length > 0;

export const undo = (history: History): History => {
  const previous = history.past[history.past.length - 1];
  if (!previous) return history;
  return { past: history.past.slice(0, -1), present: previous, future: [history.present, ...history.future] };
};

export const redo = (history: History): History => {
  const [next, ...rest] = history.future;
  if (!next) return history;
  return { past: [...history.past, history.present], present: next, future: rest };
};
