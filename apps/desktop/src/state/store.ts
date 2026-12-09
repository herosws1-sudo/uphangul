import type { Result } from '@kword/shared';
import { err, ok } from '@kword/shared';
import {
  canRedo,
  canUndo,
  createEmptyDocument,
  createHistory,
  pushState,
  redo,
  undo,
  type EditorState,
  type History,
  type KDocument,
  type Selection,
} from '@kword/doc-model';
import { createStore } from 'zustand/vanilla';

const CARET_START = {
  anchor: { section: 0, block: 0, offset: 0 },
  head: { section: 0, block: 0, offset: 0 },
} as const;

export type Theme = 'light' | 'dark';

export const ZOOM_STEPS = [0.5, 0.75, 0.9, 1, 1.1, 1.25, 1.5, 2] as const;
export const DEFAULT_ZOOM = 1;
/** How long a toast stays visible. */
export const TOAST_MS = 3200;

export interface Toast {
  readonly id: number;
  readonly text: string;
  readonly tone: 'info' | 'error';
}

export type RightTab = 'props' | 'ai';
export type DialogId = 'pageSetup' | 'confirmClose';

/** One open document. For the active tab, `history` here is stale: AppState.history is the live copy. */
export interface DocTab {
  readonly id: string;
  readonly title: string;
  /** File name when the document came from or was saved to a file. */
  readonly fileName: string | undefined;
  /** The document as last opened or saved; the tab is "modified" when the live document differs. */
  readonly savedDoc: KDocument | undefined;
  readonly history: History;
}

/** Title for unsaved new documents, numbered from the second one. */
export const NEW_DOC_TITLE = '새 문서';

export interface AppState {
  readonly history: History;
  readonly tabs: readonly DocTab[];
  readonly activeTab: string;
  /** Tab waiting for the "close without saving?" answer. */
  readonly pendingClose: string | undefined;
  readonly zoom: number;
  readonly theme: Theme;
  readonly toast: Toast | undefined;
  readonly leftPanel: boolean;
  readonly rightPanel: boolean;
  readonly rightTab: RightTab;
  readonly dialog: DialogId | undefined;
  /** Apply an edit. Failures leave the document unchanged and are returned to the caller. */
  edit: (fn: (state: EditorState) => Result<EditorState>) => Result<void>;
  setSelection: (selection: Selection) => void;
  undo: () => void;
  redo: () => void;
  canUndo: () => boolean;
  canRedo: () => boolean;
  zoomBy: (direction: 1 | -1) => void;
  setTheme: (theme: Theme) => void;
  notify: (text: string, tone?: Toast['tone']) => void;
  dismissToast: () => void;
  setPanels: (patch: Partial<Pick<AppState, 'leftPanel' | 'rightPanel' | 'rightTab'>>) => void;
  openDialog: (dialog: DialogId | undefined) => void;
  isModified: (tabId?: string) => boolean;
  openDocument: (state: EditorState, title?: string, fileName?: string) => void;
  switchTab: (tabId: string) => void;
  /** Close a tab. A modified tab is only closed with force=true (after the user confirmed). */
  closeTab: (tabId: string, force?: boolean) => Result<void>;
  markSaved: (fileName: string, title: string) => void;
}

let toastSeq = 0;
let tabSeq = 0;

const makeTab = (state: EditorState, title: string, fileName: string | undefined): DocTab => ({
  id: `tab-${++tabSeq}`,
  title,
  fileName,
  savedDoc: fileName === undefined ? undefined : state.doc,
  history: createHistory(state),
});

export const createAppStore = (initial: EditorState, initialTitle = NEW_DOC_TITLE) => {
  const first = makeTab(initial, initialTitle, undefined);
  // A fresh, never-saved document counts as unmodified until it is edited.
  const firstTab: DocTab = { ...first, savedDoc: initial.doc };
  return createStore<AppState>()((set, get) => {
    /** Copy the live history back into the active tab record. */
    const syncedTabs = (): DocTab[] =>
      get().tabs.map((t) => (t.id === get().activeTab ? { ...t, history: get().history } : t));
    const nextNewTitle = (): string => {
      const used = new Set(get().tabs.map((t) => t.title));
      if (!used.has(NEW_DOC_TITLE)) return NEW_DOC_TITLE;
      let n = 2;
      while (used.has(`${NEW_DOC_TITLE} ${n}`)) n += 1;
      return `${NEW_DOC_TITLE} ${n}`;
    };
    return {
      history: firstTab.history,
      tabs: [firstTab],
      activeTab: firstTab.id,
      pendingClose: undefined,
      zoom: DEFAULT_ZOOM,
      theme: 'light',
      toast: undefined,
      leftPanel: true,
      rightPanel: true,
      rightTab: 'props',
      dialog: undefined,
      edit: (fn) => {
        const next = fn(get().history.present);
        if (!next.ok) return next;
        set({ history: pushState(get().history, next.value) });
        return ok(undefined);
      },
      setSelection: (selection) => {
        const h = get().history;
        set({ history: { ...h, present: { ...h.present, selection } } });
      },
      undo: () => set({ history: undo(get().history) }),
      redo: () => set({ history: redo(get().history) }),
      canUndo: () => canUndo(get().history),
      canRedo: () => canRedo(get().history),
      zoomBy: (direction) => {
        const steps: readonly number[] = ZOOM_STEPS;
        const i = steps.indexOf(get().zoom);
        const next =
          steps[
            Math.min(steps.length - 1, Math.max(0, (i === -1 ? steps.indexOf(DEFAULT_ZOOM) : i) + direction))
          ];
        if (next !== undefined) set({ zoom: next });
      },
      setTheme: (theme) => set({ theme }),
      notify: (text, tone = 'info') => set({ toast: { id: ++toastSeq, text, tone } }),
      dismissToast: () => set({ toast: undefined }),
      setPanels: (patch) => set(patch),
      openDialog: (dialog) => set({ dialog }),
      isModified: (tabId) => {
        const id = tabId ?? get().activeTab;
        const tab = get().tabs.find((t) => t.id === id);
        if (!tab) return false;
        const doc = id === get().activeTab ? get().history.present.doc : tab.history.present.doc;
        return doc !== tab.savedDoc;
      },
      openDocument: (state, title, fileName) => {
        const fresh = makeTab(state, title ?? nextNewTitle(), fileName);
        const tab = fileName === undefined ? { ...fresh, savedDoc: state.doc } : fresh;
        set({ tabs: [...syncedTabs(), tab], activeTab: tab.id, history: tab.history });
      },
      switchTab: (tabId) => {
        const target = get().tabs.find((t) => t.id === tabId);
        if (!target || tabId === get().activeTab) return;
        set({ tabs: syncedTabs(), activeTab: tabId, history: target.history });
      },
      closeTab: (tabId, force = false) => {
        const tabs = syncedTabs();
        const index = tabs.findIndex((t) => t.id === tabId);
        if (index === -1) return err('NOT_FOUND', `tab ${tabId} is not open`);
        if (!force && get().isModified(tabId)) {
          set({ pendingClose: tabId, dialog: 'confirmClose' });
          return ok(undefined);
        }
        const rest = tabs.filter((t) => t.id !== tabId);
        if (rest.length === 0) {
          // Keep one empty document open, like other word processors.
          const blank = makeTab(
            { doc: createEmptyDocument(), selection: CARET_START },
            NEW_DOC_TITLE,
            undefined,
          );
          const tab = { ...blank, savedDoc: blank.history.present.doc };
          set({ tabs: [tab], activeTab: tab.id, history: tab.history, pendingClose: undefined });
          return ok(undefined);
        }
        if (tabId !== get().activeTab) {
          set({ tabs: rest, pendingClose: undefined });
          return ok(undefined);
        }
        const next = rest[Math.min(index, rest.length - 1)];
        if (!next) return err('NOT_FOUND', 'no tab to activate');
        set({ tabs: rest, activeTab: next.id, history: next.history, pendingClose: undefined });
        return ok(undefined);
      },
      markSaved: (fileName, title) =>
        set({
          tabs: get().tabs.map((t) =>
            t.id === get().activeTab ? { ...t, fileName, title, savedDoc: get().history.present.doc } : t,
          ),
        }),
    };
  });
};

export type AppStore = ReturnType<typeof createAppStore>;
