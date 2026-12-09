import { IconButton } from '@kword/ui';
import type { ReactNode } from 'react';
import { useServices } from '../context';
import { useCommandState, useRunCommand } from '../useCommand';

const svg = (d: string) => (
  <svg
    width="16"
    height="16"
    viewBox="0 0 16 16"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.5"
    strokeLinecap="round"
  >
    <path d={d} />
  </svg>
);

const ICONS: Readonly<Record<string, ReactNode>> = {
  'file.open': svg('M2 4h4l1.5 1.5H14V13H2z'),
  'file.save': svg('M3 2h8l2 2v10H3zM5 2v4h6V2M5 14v-4h6v4'),
  'file.print': svg('M4 6V2h8v4M4 11H2V6h12v5h-2M4 9h8v5H4z'),
  'file.pageSetup': svg('M4 1.5h8v13H4zM6 4h4M6 12h4M6 4v8M10 4v8'),
  'view.leftPanel': svg('M2 3h12v10H2zM6 3v10'),
  'view.rightPanel': svg('M2 3h12v10H2zM10 3v10'),
  'edit.undo': svg('M5 4 2 7l3 3M2 7h7a4 4 0 0 1 0 8H7'),
  'edit.redo': svg('m11 4 3 3-3 3M14 7H7a4 4 0 0 0 0 8h2'),
  'format.bold': <b>가</b>,
  'format.italic': <i>가</i>,
  'format.underline': <u>가</u>,
  'para.alignLeft': svg('M2 3h12M2 6.5h8M2 10h12M2 13.5h8'),
  'para.alignCenter': svg('M2 3h12M4 6.5h8M2 10h12M4 13.5h8'),
  'para.alignRight': svg('M2 3h12M6 6.5h8M2 10h12M6 13.5h8'),
  'para.alignJustify': svg('M2 3h12M2 6.5h12M2 10h12M2 13.5h12'),
  'view.zoomOut': svg('M7 2a5 5 0 1 0 0 10A5 5 0 0 0 7 2zM14 14l-3.5-3.5M5 7h4'),
  'view.zoomIn': svg('M7 2a5 5 0 1 0 0 10A5 5 0 0 0 7 2zM14 14l-3.5-3.5M5 7h4M7 5v4'),
  'view.toggleTheme': svg('M13 9.5A5.5 5.5 0 0 1 6.5 3 5.5 5.5 0 1 0 13 9.5z'),
  'ai.open': (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor" className="kw-ai-mark">
      <path d="M8 1.5 9.6 6.4 14.5 8 9.6 9.6 8 14.5 6.4 9.6 1.5 8 6.4 6.4z" />
    </svg>
  ),
};

const TOGGLES = new Set([
  'format.bold',
  'format.italic',
  'format.underline',
  'para.alignLeft',
  'para.alignCenter',
  'para.alignRight',
  'para.alignJustify',
  'view.toggleTheme',
  'view.leftPanel',
  'view.rightPanel',
]);

export function CommandButton({ id }: { readonly id: string }) {
  const { commands } = useServices();
  const run = useRunCommand();
  const { enabled, active } = useCommandState(id);
  const info = commands.list().find((c) => c.id === id);
  if (!info) return null;
  return (
    <IconButton
      label={info.label}
      title={info.shortcut ? `${info.label} (${info.shortcut})` : info.label}
      icon={ICONS[id] ?? info.label}
      disabled={!enabled}
      {...(TOGGLES.has(id) ? { pressed: active } : {})}
      // Keep keyboard focus in the document while clicking the ribbon.
      onMouseDown={(e) => e.preventDefault()}
      onClick={() => run(id)}
    />
  );
}

const GROUPS: readonly { readonly name: string; readonly ids: readonly string[] }[] = [
  { name: '파일', ids: ['file.open', 'file.save', 'file.print', 'file.pageSetup'] },
  { name: '편집', ids: ['edit.undo', 'edit.redo'] },
  { name: '글자', ids: ['format.bold', 'format.italic', 'format.underline'] },
  { name: '문단', ids: ['para.alignLeft', 'para.alignCenter', 'para.alignRight', 'para.alignJustify'] },
  {
    name: '보기',
    ids: ['view.leftPanel', 'view.rightPanel', 'view.zoomOut', 'view.zoomIn', 'view.toggleTheme'],
  },
  { name: 'AI', ids: ['ai.open'] },
];

export function Ribbon() {
  return (
    <section className="kw-ribbon" aria-label="리본">
      <div className="kw-ribbon-bar" role="toolbar" aria-label="서식 도구">
        {GROUPS.map((g) => (
          <div className="kw-ribbon-group" role="group" aria-label={g.name} key={g.name}>
            <div className="kw-ribbon-row">
              {g.ids.map((id) => (
                <CommandButton id={id} key={id} />
              ))}
            </div>
            <div className="kw-ribbon-group-name">{g.name}</div>
          </div>
        ))}
      </div>
    </section>
  );
}
