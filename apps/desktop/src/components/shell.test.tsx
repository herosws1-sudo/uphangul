// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { App } from '../App';
import { createCommands } from '../commands';
import { ServicesContext } from '../context';
import { createSampleState } from '../sampleDocument';
import { createAppStore } from '../state/store';
import { createFakeAi } from '../testing/fakeAi';

afterEach(cleanup);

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

const margin = (store: ReturnType<typeof createAppStore>) =>
  store.getState().history.present.doc.sections[0]?.page.margins;

describe('menu bar', () => {
  it('opens with the keyboard, lists shortcuts and runs a command', () => {
    const store = renderApp();
    fireEvent.click(screen.getByRole('menuitem', { name: '보기' }));
    const menu = screen.getByRole('menu', { name: '보기' });
    expect(within(menu).getByRole('menuitem', { name: /확대.*Ctrl\+=/ })).toBeTruthy();
    fireEvent.click(within(menu).getByRole('menuitemcheckbox', { name: /탐색 창/ }));
    expect(store.getState().leftPanel).toBe(false);
    expect(screen.queryByRole('menu')).toBeNull();
  });

  it('moves between menus with arrow keys and closes with Escape', () => {
    renderApp();
    fireEvent.click(screen.getByRole('menuitem', { name: '파일' }));
    fireEvent.keyDown(screen.getByRole('menu', { name: '파일' }), { key: 'ArrowRight' });
    expect(screen.getByRole('menu', { name: '편집' })).toBeTruthy();
    fireEvent.keyDown(screen.getByRole('menu', { name: '편집' }), { key: 'Escape' });
    expect(screen.queryByRole('menu')).toBeNull();
  });

  it('marks undo as disabled until there is an edit', () => {
    renderApp();
    fireEvent.click(screen.getByRole('menuitem', { name: '편집' }));
    expect(screen.getByRole('menuitem', { name: /실행 취소/ }).getAttribute('aria-disabled')).toBe('true');
  });
});

describe('page setup dialog', () => {
  it('shows field errors and does not change the document', () => {
    const store = renderApp();
    const before = margin(store);
    fireEvent.click(screen.getAllByRole('button', { name: '쪽 설정…' })[0] as HTMLElement);
    const dialog = screen.getByRole('dialog', { name: '쪽 설정' });
    fireEvent.change(within(dialog).getByRole('textbox', { name: /왼쪽/ }), { target: { value: '-3' } });
    fireEvent.click(within(dialog).getByRole('button', { name: '적용' }));
    expect(within(dialog).getByRole('alert').textContent).toBe('0 이상이어야 합니다.');
    expect(margin(store)).toBe(before);
  });

  it('rejects margins that leave no body area', () => {
    const store = renderApp();
    act(() => store.getState().openDialog('pageSetup'));
    const dialog = screen.getByRole('dialog');
    fireEvent.change(within(dialog).getByRole('textbox', { name: /왼쪽/ }), { target: { value: '150' } });
    fireEvent.change(within(dialog).getByRole('textbox', { name: /오른쪽/ }), { target: { value: '150' } });
    fireEvent.click(within(dialog).getByRole('button', { name: '적용' }));
    expect(within(dialog).getByRole('alert').textContent).toContain('본문이 들어갈 자리가 없습니다');
  });

  it('applies valid margins as one undoable step and closes', () => {
    const store = renderApp();
    act(() => store.getState().openDialog('pageSetup'));
    const dialog = screen.getByRole('dialog');
    fireEvent.change(within(dialog).getByRole('textbox', { name: /왼쪽/ }), { target: { value: '25.4' } });
    fireEvent.click(within(dialog).getByRole('button', { name: '적용' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(margin(store)?.left).toBe(7200);
    act(() => store.getState().undo());
    expect(margin(store)?.left).toBe(8504);
  });

  it('closes on Escape without changes', () => {
    const store = renderApp();
    act(() => store.getState().openDialog('pageSetup'));
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
    expect(store.getState().dialog).toBeUndefined();
    expect(store.getState().history.past).toHaveLength(0);
  });
});

describe('panels', () => {
  it('navigator moves the caret to the clicked paragraph', () => {
    const store = renderApp();
    const nav = screen.getByRole('navigation', { name: '문단 탐색' });
    fireEvent.click(within(nav).getAllByRole('button')[2] as HTMLElement);
    expect(store.getState().history.present.selection.head).toEqual({ section: 0, block: 2, offset: 0 });
  });

  it('right panel switches to the AI tab with arrow keys', () => {
    renderApp();
    const tab = screen.getByRole('tab', { name: '속성' });
    fireEvent.keyDown(tab, { key: 'ArrowRight' });
    expect(screen.getByRole('tab', { name: 'AI' }).getAttribute('aria-selected')).toBe('true');
    expect(screen.getByRole('tabpanel').textContent).toContain('Claude 글쓰기 도우미');
  });
});

describe('document tabs and context menu', () => {
  it('creates a tab with Ctrl+N via the + button and switches with arrow keys', () => {
    const store = renderApp();
    fireEvent.click(screen.getByRole('button', { name: /새 문서 \(Ctrl\+N\)/ }));
    const tabs = screen.getAllByRole('tab').filter((t) => t.id.startsWith('kw-doctab'));
    expect(tabs).toHaveLength(2);
    expect(store.getState().tabs.map((t) => t.title)).toEqual(['새 문서', '새 문서 2']);
    fireEvent.keyDown(screen.getByRole('tab', { name: '새 문서 2' }), { key: 'ArrowLeft' });
    expect(store.getState().activeTab).toBe(store.getState().tabs[0]?.id);
  });

  it('shows a confirmation before closing a modified document', () => {
    const store = renderApp();
    act(() => {
      store.getState().setSelection({
        anchor: { section: 0, block: 0, offset: 0 },
        head: { section: 0, block: 0, offset: 2 },
      });
    });
    fireEvent.click(screen.getAllByRole('button', { name: '진하게' })[0] as HTMLElement);
    fireEvent.keyDown(screen.getByRole('tab', { name: /새 문서/ }), { key: 'Delete' });
    const dialog = screen.getByRole('alertdialog');
    fireEvent.click(within(dialog).getByRole('button', { name: '취소' }));
    expect(store.getState().tabs).toHaveLength(1);
    expect(store.getState().isModified()).toBe(true);
  });

  it('opens the context menu on right click with cut/copy disabled without a range', () => {
    renderApp();
    fireEvent.contextMenu(document.querySelector('.kw-page') as HTMLElement, { clientX: 400, clientY: 300 });
    const menu = screen.getByRole('menu', { name: '문맥 메뉴' });
    expect(
      within(menu)
        .getByRole('menuitem', { name: /잘라내기/ })
        .getAttribute('aria-disabled'),
    ).toBe('true');
    fireEvent.keyDown(menu, { key: 'Escape' });
    expect(screen.queryByRole('menu', { name: '문맥 메뉴' })).toBeNull();
  });
});
