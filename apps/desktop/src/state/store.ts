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
import type { HwpxSource } from '@kword/hwpx';
import { createStore } from 'zustand/vanilla';
import type { FileHandle } from '../files';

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
  /** The file the document came from or was last saved to. */
  readonly file: FileHandle | undefined;
  /** Original HWPX package, needed to save without losing what the model does not represent. */
  readonly source: HwpxSource | undefined;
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
  /** True while the print dialog is open: the UI renders pages only. */
  readonly printing: boolean;
  /** The user allowed sending document text to Claude in this session (asked again on next launch). */
  readonly aiConsent: boolean;
  setAiConsent: (consent: boolean) => void;
  /** Caret page and page count from the last layout, for the status bar. */
  readonly pageInfo: { readonly current: number; readonly total: number };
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
  openDocument: (
    state: EditorState,
    options?: { title?: string; file?: FileHandle; source?: HwpxSource },
  ) => void;
  switchTab: (tabId: string) => void;
  /** Close a tab. A modified tab is only closed with force=true (after the user confirmed). */
  closeTab: (tabId: string, force?: boolean) => Result<void>;
  markSaved: (file: FileHandle, title: string, source?: HwpxSource) => void;
  activeTabRecord: () => DocTab | undefined;
}

let toastSeq = 0;
let tabSeq = 0;

const makeTab = (state: EditorState, title: string, file?: FileHandle, source?: HwpxSource): DocTab => ({
  id: `tab-${++tabSeq}`,
  title,
  file,
  source,
  // A document that was just opened, or a fresh new one, starts unmodified.
  savedDoc: state.doc,
  history: createHistory(state),
});

export const createAppStore = (
  initial: EditorState,
  options: {
    title?: string;
    source?: HwpxSource;
    blank?: () => { state: EditorState; source?: HwpxSource };
  } = {},
) => {
  const firstTab = makeTab(initial, options.title ?? NEW_DOC_TITLE, undefined, options.source);
  const blank =
    options.blank ??
    ((): { state: EditorState; source?: HwpxSource } => ({
      state: { doc: createEmptyDocument(), selection: CARET_START },
    }));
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
      printing: false,
      aiConsent: false,
      setAiConsent: (aiConsent) => set({ aiConsent }),
      pageInfo: { current: 1, total: 1 },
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
      openDocument: (state, opts = {}) => {
        const tab = makeTab(state, opts.title ?? nextNewTitle(), opts.file, opts.source);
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
          const fresh = blank();
          const tab = makeTab(fresh.state, NEW_DOC_TITLE, undefined, fresh.source);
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
      markSaved: (file, title, source) =>
        set({
          tabs: get().tabs.map((t) =>
            t.id === get().activeTab
              ? { ...t, file, title, savedDoc: get().history.present.doc, source: source ?? t.source }
              : t,
          ),
        }),
      activeTabRecord: () => get().tabs.find((t) => t.id === get().activeTab),
    };
  });
};

export type AppStore = ReturnType<typeof createAppStore>;
