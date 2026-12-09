import { err, ok } from '@kword/shared';
import { describe, expect, it, vi } from 'vitest';
import { CommandRegistry } from './commands';

interface Ctx {
  readonly readOnly: boolean;
}
const ctx: Ctx = { readOnly: false };

describe('CommandRegistry', () => {
  it('executes a registered command', () => {
    const r = new CommandRegistry<Ctx>();
    const run = vi.fn(() => ok(undefined));
    expect(r.register({ id: 'format.bold', label: '진하게', shortcut: 'Ctrl+B', run })).toEqual({
      ok: true,
      value: undefined,
    });
    expect(r.execute('format.bold', ctx)).toEqual({ ok: true, value: undefined });
    expect(run).toHaveBeenCalledWith(ctx);
  });

  it('rejects duplicate ids and conflicting shortcuts', () => {
    const r = new CommandRegistry<Ctx>();
    const run = () => ok(undefined);
    r.register({ id: 'a', label: 'A', shortcut: 'Ctrl+B', run });
    expect(r.register({ id: 'a', label: 'A2', run })).toMatchObject({
      ok: false,
      error: { code: 'DUPLICATE' },
    });
    expect(r.register({ id: 'b', label: 'B', shortcut: 'ctrl+b', run })).toMatchObject({
      ok: false,
      error: { code: 'SHORTCUT_CONFLICT' },
    });
    expect(r.has('b')).toBe(false);
  });

  it('reports unknown and disabled commands without running them', () => {
    const r = new CommandRegistry<Ctx>();
    const run = vi.fn(() => ok(undefined));
    r.register({ id: 'edit.type', label: '입력', isEnabled: (c) => !c.readOnly, run });
    expect(r.execute('nope', ctx)).toMatchObject({ ok: false, error: { code: 'NOT_FOUND' } });
    expect(r.isEnabled('edit.type', { readOnly: true })).toBe(false);
    expect(r.execute('edit.type', { readOnly: true })).toMatchObject({
      ok: false,
      error: { code: 'COMMAND_DISABLED' },
    });
    expect(run).not.toHaveBeenCalled();
  });

  it('passes command failures through', () => {
    const r = new CommandRegistry<Ctx>();
    r.register({ id: 'x', label: 'X', run: () => err('IO_ERROR', 'disk full') });
    expect(r.execute('x', ctx)).toMatchObject({ ok: false, error: { code: 'IO_ERROR' } });
  });

  it('finds the command bound to a key event and lists commands', () => {
    const r = new CommandRegistry<Ctx>();
    r.register({ id: 'ai.open', label: 'Claude', shortcut: 'Ctrl+J', run: () => ok(undefined) });
    r.register({ id: 'view.zoomIn', label: '확대', run: () => ok(undefined) });
    const event = { key: 'ㅓ', code: 'KeyJ', ctrlKey: true, metaKey: false, altKey: false, shiftKey: false };
    expect(r.findByEvent(event)).toBe('ai.open');
    expect(r.findByEvent({ ...event, shiftKey: true })).toBeUndefined();
    expect(r.list()).toEqual([
      { id: 'ai.open', label: 'Claude', shortcut: 'Ctrl+J' },
      { id: 'view.zoomIn', label: '확대' },
    ]);
  });

  it('rejects an invalid shortcut at registration', () => {
    const r = new CommandRegistry<Ctx>();
    expect(r.register({ id: 'x', label: 'X', shortcut: 'Ctrl+', run: () => ok(undefined) })).toMatchObject({
      ok: false,
    });
  });
});
