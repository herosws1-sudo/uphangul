import { describeError } from './commands';
import { useApp, useServices } from './context';

/** Run a command and surface any failure as a toast, so no control fails silently. */
export const useRunCommand = () => {
  const { store, commands } = useServices();
  return (id: string): void => {
    const result = commands.execute(id, store);
    if (!result.ok) store.getState().notify(describeError(result.error), 'error');
  };
};

/** Subscribes to history/theme so enabled/active state re-renders after every change. */
export const useCommandState = (id: string): { enabled: boolean; active: boolean } => {
  const { store, commands } = useServices();
  useApp((s) => s.history);
  useApp((s) => s.theme);
  return { enabled: commands.isEnabled(id, store), active: commands.isActive(id, store) };
};
