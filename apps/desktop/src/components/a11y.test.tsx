// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import axe from 'axe-core';
import { afterEach, describe, expect, it } from 'vitest';
import { App } from '../App';
import { createCommands } from '../commands';
import { ServicesContext } from '../context';
import { createSampleState } from '../sampleDocument';
import { createAppStore } from '../state/store';
import { createFakeAi } from '../testing/fakeAi';

afterEach(cleanup);

/** jsdom has no layout or colours, so contrast and target-size checks run in the design review instead. */
const AXE_OPTIONS: axe.RunOptions = {
  rules: { 'color-contrast': { enabled: false }, 'target-size': { enabled: false } },
};

const violations = async (): Promise<string[]> => {
  const result = await axe.run(document.body, AXE_OPTIONS);
  return result.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`);
};

const renderApp = () => {
  const commands = createCommands();
  if (!commands.ok) throw new Error(commands.error.message);
  const store = createAppStore(createSampleState());
  render(
    <ServicesContext.Provider value={{ store, commands: commands.value, ai: createFakeAi() }}>
      <App />
    </ServicesContext.Provider>,
  );
  return store;
};

describe('accessibility (axe-core)', () => {
  it('main window has no violations', async () => {
    renderApp();
    expect(await violations()).toEqual([]);
  });

  it('AI panel has no violations', async () => {
    const store = renderApp();
    act(() => store.getState().setPanels({ rightPanel: true, rightTab: 'ai' }));
    await screen.findByText(/자격 증명 저장소에 저장됨/);
    expect(await violations()).toEqual([]);
  });

  it('page setup dialog has no violations', async () => {
    const store = renderApp();
    act(() => store.getState().openDialog('pageSetup'));
    expect(screen.getByRole('dialog')).toBeTruthy();
    expect(await violations()).toEqual([]);
  });

  it('an open menu has no violations', async () => {
    renderApp();
    fireEvent.click(screen.getByRole('menuitem', { name: '파일' }));
    expect(await violations()).toEqual([]);
  });
});
