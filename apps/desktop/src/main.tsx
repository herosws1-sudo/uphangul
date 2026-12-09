import '@kword/ui/tokens.css';
import './app.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { createCommands } from './commands';
import { ServicesContext } from './context';
import { createSampleState } from './sampleDocument';
import { createAppStore } from './state/store';

const root = document.getElementById('root');
const commands = createCommands();
if (!root) throw new Error('#root element is missing from index.html');
if (!commands.ok) throw new Error(`command setup failed: ${commands.error.message}`);

createRoot(root).render(
  <StrictMode>
    <ServicesContext.Provider
      value={{ store: createAppStore(createSampleState()), commands: commands.value }}
    >
      <App />
    </ServicesContext.Provider>
  </StrictMode>,
);
