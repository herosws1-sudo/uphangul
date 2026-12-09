import '@kword/ui/tokens.css';
import './app.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { defaultAiProvider } from './ai';
import { App } from './App';
import { createCommands } from './commands';
import { ServicesContext } from './context';
import { newDocument } from './documentIO';
import { createSample } from './sampleDocument';
import { createAppStore } from './state/store';

const root = document.getElementById('root');
const commands = createCommands();
if (!root) throw new Error('#root element is missing from index.html');
if (!commands.ok) throw new Error(`command setup failed: ${commands.error.message}`);

const sample = createSample();
const store = createAppStore(sample.state, {
  ...(sample.source ? { source: sample.source } : {}),
  blank: newDocument,
});

createRoot(root).render(
  <StrictMode>
    <ServicesContext.Provider value={{ store, commands: commands.value, ai: defaultAiProvider() }}>
      <App />
    </ServicesContext.Provider>
  </StrictMode>,
);
