import { useEffect, useRef, type KeyboardEvent } from 'react';
import { useServices } from '../context';
import { focusEditor } from '../focus';
import { deleteSelection, selectedText, typeText } from '../state/editing';
import { collapsed } from '../state/caret';
import { useRunCommand } from '../useCommand';

interface Item {
  readonly label: string;
  readonly shortcut?: string;
  readonly disabled?: boolean;
  readonly act: () => void;
}

/** Writes to the system clipboard; failure (e.g. permission denied) is reported, never swallowed. */
const writeClipboard = async (text: string): Promise<boolean> => {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
};

export function ContextMenu({
  x,
  y,
  onClose,
}: {
  readonly x: number;
  readonly y: number;
  readonly onClose: () => void;
}) {
  const { store, commands } = useServices();
  const run = useRunCommand();
  const ref = useRef<HTMLDivElement>(null);
  const state = store.getState().history.present;
  const hasRange = !collapsed(state.selection);
  const notify = store.getState().notify;

  useEffect(() => {
    ref.current?.querySelector<HTMLElement>('[role="menuitem"]:not([aria-disabled="true"])')?.focus();
    const close = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node)) onClose();
    };
    window.addEventListener('mousedown', close);
    return () => window.removeEventListener('mousedown', close);
  }, [onClose]);

  const copy = async (cut: boolean) => {
    const text = selectedText(store.getState().history.present);
    if (!(await writeClipboard(text))) {
      notify('클립보드에 쓸 수 없습니다. Ctrl+C를 사용하세요.', 'error');
      return;
    }
    if (cut) store.getState().edit(deleteSelection);
  };

  const paste = async () => {
    try {
      const text = await navigator.clipboard.readText();
      const r = store.getState().edit((s) => typeText(s, text));
      if (!r.ok) notify('붙여넣지 못했습니다.', 'error');
    } catch {
      notify('클립보드를 읽을 수 없습니다. Ctrl+V를 사용하세요.', 'error');
    }
  };

  const label = (id: string) => commands.list().find((c) => c.id === id);
  const cmd = (id: string): Item => {
    const c = label(id);
    return { label: c?.label ?? id, ...(c?.shortcut ? { shortcut: c.shortcut } : {}), act: () => run(id) };
  };
  const groups: Item[][] = [
    [
      { label: '잘라내기', shortcut: 'Ctrl+X', disabled: !hasRange, act: () => void copy(true) },
      { label: '복사', shortcut: 'Ctrl+C', disabled: !hasRange, act: () => void copy(false) },
      { label: '붙여넣기', shortcut: 'Ctrl+V', act: () => void paste() },
    ],
    [cmd('format.bold'), cmd('format.italic'), cmd('format.underline')],
    [cmd('para.alignLeft'), cmd('para.alignCenter'), cmd('para.alignRight'), cmd('para.alignJustify')],
    [cmd('file.pageSetup')],
  ];

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const items = [
      ...e.currentTarget.querySelectorAll<HTMLElement>('[role="menuitem"]:not([aria-disabled="true"])'),
    ];
    const i = items.indexOf(document.activeElement as HTMLElement);
    if (e.key === 'ArrowDown') items[(i + 1) % items.length]?.focus();
    else if (e.key === 'ArrowUp') items[(i - 1 + items.length) % items.length]?.focus();
    else if (e.key === 'Escape') {
      onClose();
      focusEditor();
    } else return;
    e.preventDefault();
  };

  return (
    <div
      ref={ref}
      className="kw-ctxmenu"
      role="menu"
      aria-label="문맥 메뉴"
      style={{ left: Math.min(x, window.innerWidth - 220), top: Math.min(y, window.innerHeight - 360) }}
      onKeyDown={onKeyDown}
    >
      {groups.map((g, gi) => (
        <div key={gi}>
          {gi > 0 && <div role="separator" className="kw-menu-sep" />}
          {g.map((item) => (
            <button
              key={item.label}
              type="button"
              role="menuitem"
              tabIndex={-1}
              aria-disabled={item.disabled === true}
              className="kw-menuitem"
              onClick={() => {
                if (item.disabled) return;
                onClose();
                item.act();
                if (item.label !== '쪽 설정…') focusEditor();
              }}
            >
              <span className="kw-menu-check" aria-hidden="true" />
              <span className="kw-menu-label">{item.label}</span>
              <span className="kw-menu-shortcut">{item.shortcut ?? ''}</span>
            </button>
          ))}
        </div>
      ))}
    </div>
  );
}
