import type { AiProvider, CommandRegistry } from '@kword/app';
import { createContext, useContext } from 'react';
import { useStore } from 'zustand';
import type { AppState, AppStore } from './state/store';

export interface AppServices {
  readonly store: AppStore;
  readonly commands: CommandRegistry<AppStore>;
  readonly ai: AiProvider;
}

export const ServicesContext = createContext<AppServices | undefined>(undefined);

export const useServices = (): AppServices => {
  const services = useContext(ServicesContext);
  if (!services) throw new Error('ServicesContext is missing'); // programming error, not a user-facing failure
  return services;
};

export const useApp = <T>(selector: (state: AppState) => T): T => useStore(useServices().store, selector);
