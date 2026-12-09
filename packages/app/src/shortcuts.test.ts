import { describe, expect, it } from 'vitest';
import { formatShortcut, parseShortcut, sameShortcut, shortcutFromEvent } from './shortcuts';

const parse = (s: string) => {
  const r = parseShortcut(s);
  if (!r.ok) throw new Error(r.error.message);
  return r.value;
};

describe('parseShortcut', () => {
  it('normalizes modifier order, aliases and case', () => {
    expect(formatShortcut(parse('shift+ctrl+b'))).toBe('Ctrl+Shift+B');
    expect(formatShortcut(parse('Cmd+J'))).toBe('Ctrl+J');
    expect(formatShortcut(parse('Alt+F7'))).toBe('Alt+F7');
    expect(formatShortcut(parse('Ctrl+Esc'))).toBe('Ctrl+Escape');
  });

  it('accepts Ctrl++ for the plus key', () => {
    expect(parse('Ctrl++').key).toBe('+');
  });

  it('rejects malformed shortcuts', () => {
    expect(parseShortcut('')).toMatchObject({ ok: false });
    expect(parseShortcut('Ctrl+Shift')).toMatchObject({ ok: false });
    expect(parseShortcut('Ctrl+A+B')).toMatchObject({ ok: false });
    expect(parseShortcut('Ctrl+Hyper')).toMatchObject({ ok: false });
  });
});

describe('shortcutFromEvent', () => {
  const base = { ctrlKey: false, metaKey: false, altKey: false, shiftKey: false };

  it('uses the physical key code so shortcuts work with the Korean IME', () => {
    const s = shortcutFromEvent({ ...base, key: 'ㅠ', code: 'KeyB', ctrlKey: true });
    expect(s && sameShortcut(s, parse('Ctrl+B'))).toBe(true);
  });

  it('treats Meta as the primary modifier', () => {
    const s = shortcutFromEvent({ ...base, key: 'z', code: 'KeyZ', metaKey: true, shiftKey: true });
    expect(s && formatShortcut(s)).toBe('Ctrl+Shift+Z');
  });

  it('ignores lone modifier keys', () => {
    expect(
      shortcutFromEvent({ ...base, key: 'Control', code: 'ControlLeft', ctrlKey: true }),
    ).toBeUndefined();
  });
});
