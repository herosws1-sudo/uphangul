import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { useServices } from '../context';
import { focusEditor } from '../focus';
import { useApp } from '../context';
import { useRunCommand } from '../useCommand';

type Entry = string | '-';

export const MENUS: readonly { readonly name: string; readonly items: readonly Entry[] }[] = [
  {
    name: '파일',
    items: [
      'file.new',
      'file.open',
      'file.save',
      'file.saveAs',
      '-',
      'file.pageSetup',
      'file.print',
      '-',
      'file.close',
    ],
  },
  { name: '편집', items: ['edit.undo', 'edit.redo'] },
  {
    name: '서식',
    items: [
      'format.bold',
      'format.italic',
      'format.underline',
      '-',
      'para.alignLeft',
      'para.alignCenter',
      'para.alignRight',
      'para.alignJustify',
    ],
  },
  {
    name: '보기',
    items: ['view.leftPanel', 'view.rightPanel', '-', 'view.zoomIn', 'view.zoomOut', 'view.toggleTheme'],
  },
  { name: '도구', items: ['ai.open'] },
];

const CHECKABLE = new Set([
  'format.bold',
  'format.italic',
  'format.underline',
  'para.alignLeft',
  'para.alignCenter',
  'para.alignRight',
  'para.alignJustify',
  'view.leftPanel',
  'view.rightPanel',
  'view.toggleTheme',
]);

export function MenuBar() {
  const { store, commands } = useServices();
  const run = useRunCommand();
  // Re-render on any state change so checked/disabled items stay current.
  useApp((s) => s);
  const [open, setOpen] = useState<number | undefined>(undefined);
  const barRef = useRef<HTMLDivElement>(null);
  const info = new Map(commands.list().map((c) => [c.id, c]));

  useEffect(() => {
    if (open === undefined) return undefined;
    barRef.current
      ?.querySelector<HTMLElement>(
        `[data-menu="${open}"] [role="menu"] [role^="menuitem"]:not([aria-disabled="true"])`,
      )
      ?.focus();
    const close = (e: MouseEvent) => {
      if (!barRef.current?.contains(e.target as Node)) setOpen(undefined);
    };
    window.addEventListener('mousedown', close);
    return () => window.removeEventListener('mousedown', close);
  }, [open]);

  const close = (refocus: boolean) => {
    setOpen(undefined);
    if (refocus) focusEditor();
  };

  const onMenuKeyDown = (e: KeyboardEvent<HTMLDivElement>, menu: number) => {
    const items = [...e.currentTarget.querySelectorAll<HTMLElement>('[role^="menuitem"]')];
    const i = items.indexOf(document.activeElement as HTMLElement);
    const step = (d: number) => items[(i + d + items.length) % items.length]?.focus();
    if (e.key === 'ArrowDown') step(1);
    else if (e.key === 'ArrowUp') step(-1);
    else if (e.key === 'Home') items[0]?.focus();
    else if (e.key === 'End') items[items.length - 1]?.focus();
    else if (e.key === 'ArrowRight') setOpen((menu + 1) % MENUS.length);
    else if (e.key === 'ArrowLeft') setOpen((menu - 1 + MENUS.length) % MENUS.length);
    else if (e.key === 'Escape') {
      setOpen(undefined);
      barRef.current?.querySelector<HTMLElement>(`[data-menubutton="${menu}"]`)?.focus();
    } else return;
    e.preventDefault();
  };

  return (
    <div className="kw-menubar" role="menubar" aria-label="메뉴" ref={barRef}>
      {MENUS.map((menu, mi) => (
        <div className="kw-menu-wrap" key={menu.name} data-menu={mi}>
          <button
            type="button"
            role="menuitem"
            aria-haspopup="menu"
            aria-expanded={open === mi}
            data-menubutton={mi}
            className="kw-menubutton"
            onClick={() => setOpen(open === mi ? undefined : mi)}
            onMouseEnter={() => open !== undefined && setOpen(mi)}
            onKeyDown={(e) => {
              if (e.key === 'ArrowDown' || e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                setOpen(mi);
              }
            }}
          >
            {menu.name}
          </button>
          {open === mi && (
            <div
              className="kw-menu"
              role="menu"
              aria-label={menu.name}
              onKeyDown={(e) => onMenuKeyDown(e, mi)}
            >
              {menu.items.map((id, ii) => {
                if (id === '-') return <div role="separator" className="kw-menu-sep" key={`sep-${ii}`} />;
                const c = info.get(id);
                if (!c) return null;
                const enabled = commands.isEnabled(id, store);
                const checkable = CHECKABLE.has(id);
                return (
                  <button
                    type="button"
                    key={id}
                    role={checkable ? 'menuitemcheckbox' : 'menuitem'}
                    {...(checkable ? { 'aria-checked': commands.isActive(id, store) } : {})}
                    aria-disabled={!enabled}
                    tabIndex={-1}
                    className="kw-menuitem"
                    onClick={() => {
                      if (!enabled) return;
                      close(id !== 'file.pageSetup');
                      run(id);
                    }}
                  >
                    <span className="kw-menu-check" aria-hidden="true">
                      {checkable && commands.isActive(id, store) ? '✓' : ''}
                    </span>
                    <span className="kw-menu-label">{c.label}</span>
                    <span className="kw-menu-shortcut">{c.shortcut ?? ''}</span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      ))}
    </div>
  );
}
