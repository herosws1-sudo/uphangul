import { err, ok, type Result } from '@kword/shared';

/**
 * Keyboard shortcuts in a canonical form such as "Ctrl+Shift+B".
 * "Ctrl" means the primary modifier; on macOS the desktop shell maps it to Cmd (docs/UI_COMPONENTS.md).
 */
export interface Shortcut {
  readonly ctrl: boolean;
  readonly alt: boolean;
  readonly shift: boolean;
  /** Upper-case letter/digit, or a named key such as "Enter", "F7", "ArrowUp". */
  readonly key: string;
}

const MODIFIERS = new Set(['ctrl', 'control', 'cmd', 'meta', 'mod', 'alt', 'option', 'shift']);

const NAMED_KEYS: Readonly<Record<string, string>> = {
  enter: 'Enter',
  escape: 'Escape',
  esc: 'Escape',
  tab: 'Tab',
  space: 'Space',
  backspace: 'Backspace',
  delete: 'Delete',
  home: 'Home',
  end: 'End',
  pageup: 'PageUp',
  pagedown: 'PageDown',
  arrowup: 'ArrowUp',
  arrowdown: 'ArrowDown',
  arrowleft: 'ArrowLeft',
  arrowright: 'ArrowRight',
  plus: '+',
  minus: '-',
  equal: '=',
};

const normalizeKey = (raw: string): string | undefined => {
  const lower = raw.toLowerCase();
  if (NAMED_KEYS[lower]) return NAMED_KEYS[lower];
  if (/^f([1-9]|1[0-2])$/.test(lower)) return lower.toUpperCase();
  if (raw.length === 1 && raw.trim() !== '') return raw.toUpperCase();
  return undefined;
};

export const parseShortcut = (text: string): Result<Shortcut> => {
  const parts = text
    .split('+')
    .map((p) => p.trim())
    .filter((p, i, all) => p !== '' || (i === all.length - 1 && text.endsWith('++')));
  if (text.endsWith('++')) parts[parts.length - 1] = '+';
  if (parts.length === 0) return err('INVALID_ARGUMENT', 'empty shortcut');
  let ctrl = false;
  let alt = false;
  let shift = false;
  let key: string | undefined;
  for (const part of parts) {
    const lower = part.toLowerCase();
    if (MODIFIERS.has(lower)) {
      if (lower === 'alt' || lower === 'option') alt = true;
      else if (lower === 'shift') shift = true;
      else ctrl = true;
      continue;
    }
    if (key !== undefined) return err('INVALID_ARGUMENT', `shortcut "${text}" has more than one key`);
    key = normalizeKey(part);
    if (key === undefined) return err('INVALID_ARGUMENT', `unknown key "${part}" in "${text}"`);
  }
  if (key === undefined) return err('INVALID_ARGUMENT', `shortcut "${text}" has no key`);
  return ok({ ctrl, alt, shift, key });
};

export const formatShortcut = (s: Shortcut): string =>
  [s.ctrl ? 'Ctrl' : '', s.alt ? 'Alt' : '', s.shift ? 'Shift' : '', s.key].filter(Boolean).join('+');

/** Minimal shape of a DOM KeyboardEvent, so this module stays testable without a browser. */
export interface KeyLike {
  readonly key: string;
  readonly code?: string;
  readonly ctrlKey: boolean;
  readonly metaKey: boolean;
  readonly altKey: boolean;
  readonly shiftKey: boolean;
}

/**
 * Resolve the key from `code` when available so that shortcuts work while a Korean IME is active
 * (event.key is then a Hangul jamo or "Process").
 */
export const shortcutFromEvent = (e: KeyLike): Shortcut | undefined => {
  let key: string | undefined;
  const code = e.code ?? '';
  if (/^Key[A-Z]$/.test(code)) key = code.slice(3);
  else if (/^Digit[0-9]$/.test(code)) key = code.slice(5);
  else key = normalizeKey(e.key === ' ' ? 'Space' : e.key);
  if (key === undefined) return undefined;
  return { ctrl: e.ctrlKey || e.metaKey, alt: e.altKey, shift: e.shiftKey, key };
};

export const sameShortcut = (a: Shortcut, b: Shortcut): boolean =>
  a.ctrl === b.ctrl && a.alt === b.alt && a.shift === b.shift && a.key === b.key;
