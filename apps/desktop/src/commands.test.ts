import { rangeHasCharFlag } from '@kword/doc-model';
import { describe, expect, it } from 'vitest';
import { createCommands, describeError, setFontSize, setLineSpacing } from './commands';
import { createSampleState } from './sampleDocument';
import { caretAt, charShapeIdAt } from './state/caret';
import { createAppStore } from './state/store';

const setup = () => {
  const commands = createCommands();
  if (!commands.ok) throw new Error(commands.error.message);
  return { store: createAppStore(createSampleState()), commands: commands.value };
};
const at = (block: number, offset: number) => ({ section: 0, block, offset });

describe('desktop commands', () => {
  it('registers without shortcut conflicts', () => {
    expect(createCommands().ok).toBe(true);
  });

  it('bold toggles the selected range and is undoable', () => {
    const { store, commands } = setup();
    store.getState().setSelection({ anchor: at(0, 0), head: at(0, 5) });
    expect(commands.execute('format.bold', store).ok).toBe(true);
    const bold = () => rangeHasCharFlag(store.getState().history.present.doc, at(0, 0), at(0, 5), 'bold');
    expect(bold()).toBe(true);
    expect(commands.isActive('format.bold', store)).toBe(true);
    expect(commands.execute('format.bold', store).ok).toBe(true);
    expect(bold()).toBe(false);
    commands.execute('edit.undo', store);
    expect(bold()).toBe(true);
    commands.execute('edit.redo', store);
    expect(bold()).toBe(false);
  });

  it('bold without a selection reports a helpful error instead of doing nothing', () => {
    const { store, commands } = setup();
    const r = commands.execute('format.bold', store);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(describeError(r.error)).toContain('범위를 먼저 선택');
  });

  it('alignment applies to the caret paragraph', () => {
    const { store, commands } = setup();
    store.getState().setSelection(caretAt(at(1, 0)));
    commands.execute('para.alignCenter', store);
    expect(commands.isActive('para.alignCenter', store)).toBe(true);
    store.getState().setSelection(caretAt(at(0, 0)));
    expect(commands.isActive('para.alignCenter', store)).toBe(false);
  });

  it('undo is disabled until there is something to undo', () => {
    const { store, commands } = setup();
    expect(commands.isEnabled('edit.undo', store)).toBe(false);
    expect(commands.execute('edit.undo', store)).toMatchObject({
      ok: false,
      error: { code: 'COMMAND_DISABLED' },
    });
  });

  it('zoom and theme commands change view state; later-phase commands explain themselves', () => {
    const { store, commands } = setup();
    commands.execute('view.zoomIn', store);
    expect(store.getState().zoom).toBe(1.1);
    commands.execute('view.zoomOut', store);
    commands.execute('view.zoomOut', store);
    expect(store.getState().zoom).toBe(0.9);
    commands.execute('view.toggleTheme', store);
    expect(store.getState().theme).toBe('dark');
    commands.execute('file.save', store);
    expect(store.getState().toast?.text).toContain('5단계');
  });
});

describe('panel, dialog and property commands', () => {
  it('toggles panels and opens the page setup dialog', () => {
    const { store, commands } = setup();
    commands.execute('view.leftPanel', store);
    expect(store.getState().leftPanel).toBe(false);
    expect(commands.isActive('view.leftPanel', store)).toBe(false);
    commands.execute('view.rightPanel', store);
    expect(store.getState().rightPanel).toBe(false);
    commands.execute('file.pageSetup', store);
    expect(store.getState().dialog).toBe('pageSetup');
  });

  it('Ctrl+J opens the AI tab of the right panel', () => {
    const { store, commands } = setup();
    store.getState().setPanels({ rightPanel: false });
    commands.execute('ai.open', store);
    expect(store.getState()).toMatchObject({ rightPanel: true, rightTab: 'ai' });
  });

  it('sets font size on a range, and rejects out-of-range sizes', () => {
    const { store } = setup();
    expect(setFontSize(store, 12).ok).toBe(false);
    store.getState().setSelection({ anchor: at(0, 0), head: at(0, 3) });
    expect(setFontSize(store, 0)).toMatchObject({ ok: false, error: { code: 'OUT_OF_RANGE' } });
    expect(setFontSize(store, 14).ok).toBe(true);
    const { doc } = store.getState().history.present;
    const id = charShapeIdAt(doc, at(0, 1));
    expect(id && doc.styles.charShapes[id]?.size).toBe(1400);
  });

  it('sets line spacing on the touched paragraphs only', () => {
    const { store } = setup();
    store.getState().setSelection({ anchor: at(1, 2), head: at(2, 1) });
    expect(setLineSpacing(store, 200).ok).toBe(true);
    const { doc } = store.getState().history.present;
    const spacing = (i: number) => {
      const b = doc.sections[0]?.blocks[i];
      return b?.kind === 'paragraph' ? doc.styles.paraShapes[b.paraShape]?.lineSpacingPercent : undefined;
    };
    expect([spacing(0), spacing(1), spacing(2), spacing(3)]).toEqual([160, 200, 200, 160]);
  });
});
