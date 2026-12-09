import type { Result } from '@kword/shared';
import { ok } from '@kword/shared';
import {
  canRedo,
  canUndo,
  createHistory,
  pushState,
  redo,
  undo,
  type EditorState,
  type History,
  type Selection,
} from '@kword/doc-model';
import { createStore } from 'zustand/vanilla';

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
export type DialogId = 'pageSetup';

export interface AppState {
  readonly history: History;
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
}

let toastSeq = 0;

export const createAppStore = (initial: EditorState) =>
  createStore<AppState>()((set, get) => ({
    history: createHistory(initial),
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
  }));

export type AppStore = ReturnType<typeof createAppStore>;
