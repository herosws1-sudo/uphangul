import { err, ok, type Result } from '@kword/shared';
import {
  formatShortcut,
  parseShortcut,
  sameShortcut,
  type KeyLike,
  type Shortcut,
  shortcutFromEvent,
} from './shortcuts';

/**
 * One command, shared by the ribbon, menus, keyboard shortcuts and the context menu
 * (docs/ARCHITECTURE.md §CommandRegistry). `Ctx` is whatever the host passes in (editor state, services).
 */
export interface Command<Ctx> {
  readonly id: string;
  /** Korean UI label. */
  readonly label: string;
  readonly shortcut?: string;
  readonly isEnabled?: (ctx: Ctx) => boolean;
  readonly isActive?: (ctx: Ctx) => boolean;
  readonly run: (ctx: Ctx) => Result<void>;
}

export interface CommandInfo {
  readonly id: string;
  readonly label: string;
  readonly shortcut?: string;
}

export class CommandRegistry<Ctx> {
  readonly #commands = new Map<string, Command<Ctx>>();
  readonly #shortcuts = new Map<string, { shortcut: Shortcut; id: string }>();

  register(command: Command<Ctx>): Result<void> {
    if (command.id.trim() === '') return err('INVALID_ARGUMENT', 'command id must not be empty');
    if (this.#commands.has(command.id))
      return err('DUPLICATE', `command "${command.id}" is already registered`);
    let parsed: Shortcut | undefined;
    if (command.shortcut !== undefined) {
      const r = parseShortcut(command.shortcut);
      if (!r.ok) return r;
      parsed = r.value;
      const key = formatShortcut(parsed);
      const owner = this.#shortcuts.get(key);
      if (owner) return err('SHORTCUT_CONFLICT', `${key} is already used by "${owner.id}"`);
    }
    this.#commands.set(command.id, command);
    if (parsed) this.#shortcuts.set(formatShortcut(parsed), { shortcut: parsed, id: command.id });
    return ok(undefined);
  }

  has(id: string): boolean {
    return this.#commands.has(id);
  }

  isEnabled(id: string, ctx: Ctx): boolean {
    const command = this.#commands.get(id);
    return command !== undefined && (command.isEnabled?.(ctx) ?? true);
  }

  isActive(id: string, ctx: Ctx): boolean {
    return this.#commands.get(id)?.isActive?.(ctx) ?? false;
  }

  execute(id: string, ctx: Ctx): Result<void> {
    const command = this.#commands.get(id);
    if (!command) return err('NOT_FOUND', `command "${id}" is not registered`);
    if (!(command.isEnabled?.(ctx) ?? true)) return err('COMMAND_DISABLED', `command "${id}" is disabled`);
    return command.run(ctx);
  }

  /** The command bound to a key event, if any. */
  findByEvent(event: KeyLike): string | undefined {
    const pressed = shortcutFromEvent(event);
    if (!pressed) return undefined;
    for (const { shortcut, id } of this.#shortcuts.values()) if (sameShortcut(shortcut, pressed)) return id;
    return undefined;
  }

  list(): CommandInfo[] {
    return [...this.#commands.values()].map(({ id, label, shortcut }) =>
      shortcut === undefined ? { id, label } : { id, label, shortcut },
    );
  }
}
