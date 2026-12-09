import { CommandRegistry } from '@kword/app';
import {
  applyCharFormat,
  orderRange,
  ptToHwp,
  rangeHasCharFlag,
  setAlignment,
  setParagraphShape,
  type Alignment,
  type EditorState,
} from '@kword/doc-model';
import { err, ok, type AppError, type Result } from '@kword/shared';
import { newDocument, openDocumentFile, saveDocumentFile } from './documentIO';
import { defaultFileService, type FileService } from './files';
import { printDocument } from './print';
import { collapsed } from './state/caret';
import type { AppStore } from './state/store';

type CharFlag = 'bold' | 'italic' | 'underline';

const toggleCharFlag =
  (flag: CharFlag) =>
  (store: AppStore): Result<void> => {
    const { history, edit } = store.getState();
    const { selection } = history.present;
    if (collapsed(selection)) return err('INVALID_ARGUMENT', 'NO_RANGE');
    const value = !rangeHasCharFlag(history.present.doc, selection.anchor, selection.head, flag);
    return edit((s: EditorState) => {
      const r = applyCharFormat(s.doc, s.selection.anchor, s.selection.head, { [flag]: value });
      return r.ok ? ok({ ...s, doc: r.value }) : r;
    });
  };

const align =
  (alignment: Alignment) =>
  (store: AppStore): Result<void> =>
    store.getState().edit((s) => {
      const [from, to] = orderRange(s.selection.anchor, s.selection.head);
      const r = setAlignment(s.doc, from.section, from.block, to.block, alignment);
      return r.ok ? ok({ ...s, doc: r.value }) : r;
    });

const currentAlignment = (store: AppStore): Alignment | undefined => {
  const { doc, selection } = store.getState().history.present;
  const block = doc.sections[selection.head.section]?.blocks[selection.head.block];
  return block?.kind === 'paragraph' ? doc.styles.paraShapes[block.paraShape]?.align : undefined;
};

export const createCommands = (
  files: FileService = defaultFileService(),
): Result<CommandRegistry<AppStore>> => {
  const registry = new CommandRegistry<AppStore>();
  const flag = (id: string, label: string, shortcut: string, f: CharFlag) =>
    registry.register({
      id,
      label,
      shortcut,
      run: toggleCharFlag(f),
      isActive: (s) => {
        const { doc, selection } = s.getState().history.present;
        return !collapsed(selection) && rangeHasCharFlag(doc, selection.anchor, selection.head, f);
      },
    });
  const alignCommand = (id: string, label: string, a: Alignment) =>
    registry.register({ id, label, run: align(a), isActive: (s) => currentAlignment(s) === a });

  const results = [
    flag('format.bold', '진하게', 'Ctrl+B', 'bold'),
    flag('format.italic', '기울임', 'Ctrl+I', 'italic'),
    flag('format.underline', '밑줄', 'Ctrl+U', 'underline'),
    alignCommand('para.alignLeft', '왼쪽 정렬', 'left'),
    alignCommand('para.alignCenter', '가운데 정렬', 'center'),
    alignCommand('para.alignRight', '오른쪽 정렬', 'right'),
    alignCommand('para.alignJustify', '양쪽 정렬', 'justify'),
    registry.register({
      id: 'edit.undo',
      label: '실행 취소',
      shortcut: 'Ctrl+Z',
      isEnabled: (s) => s.getState().canUndo(),
      run: (s) => {
        s.getState().undo();
        return ok(undefined);
      },
    }),
    registry.register({
      id: 'edit.redo',
      label: '다시 실행',
      shortcut: 'Ctrl+Y',
      isEnabled: (s) => s.getState().canRedo(),
      run: (s) => {
        s.getState().redo();
        return ok(undefined);
      },
    }),
    registry.register({
      id: 'view.zoomIn',
      label: '확대',
      shortcut: 'Ctrl+=',
      run: (s) => {
        s.getState().zoomBy(1);
        return ok(undefined);
      },
    }),
    registry.register({
      id: 'view.zoomOut',
      label: '축소',
      shortcut: 'Ctrl+-',
      run: (s) => {
        s.getState().zoomBy(-1);
        return ok(undefined);
      },
    }),
    registry.register({
      id: 'view.toggleTheme',
      label: '다크 테마',
      isActive: (s) => s.getState().theme === 'dark',
      run: (s) => {
        const { theme, setTheme } = s.getState();
        setTheme(theme === 'dark' ? 'light' : 'dark');
        return ok(undefined);
      },
    }),
    registry.register({
      id: 'file.open',
      label: '열기',
      shortcut: 'Ctrl+O',
      run: (s) => {
        void openDocumentFile(s, files);
        return ok(undefined);
      },
    }),
    registry.register({
      id: 'file.save',
      label: '저장',
      shortcut: 'Ctrl+S',
      run: (s) => {
        void saveDocumentFile(s, files, false);
        return ok(undefined);
      },
    }),
    registry.register({
      id: 'file.saveAs',
      label: '다른 이름으로 저장…',
      shortcut: 'Ctrl+Shift+S',
      run: (s) => {
        void saveDocumentFile(s, files, true);
        return ok(undefined);
      },
    }),
    registry.register({
      id: 'file.print',
      label: '인쇄 / PDF로 저장…',
      shortcut: 'Ctrl+P',
      run: (s) => {
        printDocument(s);
        return ok(undefined);
      },
    }),
    registry.register({
      id: 'file.new',
      label: '새 문서',
      shortcut: 'Ctrl+N',
      run: (s) => {
        const fresh = newDocument();
        s.getState().openDocument(fresh.state, fresh.source ? { source: fresh.source } : {});
        return ok(undefined);
      },
    }),
    registry.register({
      id: 'file.close',
      label: '문서 닫기',
      shortcut: 'Ctrl+W',
      run: (s) => s.getState().closeTab(s.getState().activeTab),
    }),
    registry.register({
      id: 'file.pageSetup',
      label: '쪽 설정…',
      run: (s) => {
        s.getState().openDialog('pageSetup');
        return ok(undefined);
      },
    }),
    registry.register({
      id: 'view.leftPanel',
      label: '탐색 창',
      isActive: (s) => s.getState().leftPanel,
      run: (s) => {
        s.getState().setPanels({ leftPanel: !s.getState().leftPanel });
        return ok(undefined);
      },
    }),
    registry.register({
      id: 'view.rightPanel',
      label: '속성 창',
      isActive: (s) => s.getState().rightPanel,
      run: (s) => {
        s.getState().setPanels({ rightPanel: !s.getState().rightPanel });
        return ok(undefined);
      },
    }),
    registry.register({
      id: 'ai.open',
      label: 'Claude',
      shortcut: 'Ctrl+J',
      run: (s) => {
        s.getState().setPanels({ rightPanel: true, rightTab: 'ai' });
        return ok(undefined);
      },
    }),
  ];
  const failed = results.find((r) => !r.ok);
  return failed && !failed.ok ? failed : ok(registry);
};

/** Smallest and largest font size offered in the properties panel, in pt. */
export const MIN_FONT_PT = 1;
export const MAX_FONT_PT = 400;

/** Set the font size of the selected range (pt → HWPUNIT). */
export const setFontSize = (store: AppStore, pt: number): Result<void> => {
  if (!Number.isFinite(pt) || pt < MIN_FONT_PT || pt > MAX_FONT_PT)
    return err('OUT_OF_RANGE', `font size must be ${MIN_FONT_PT}–${MAX_FONT_PT}pt`);
  const { selection } = store.getState().history.present;
  if (collapsed(selection)) return err('INVALID_ARGUMENT', 'NO_RANGE');
  return store.getState().edit((s) => {
    const r = applyCharFormat(s.doc, s.selection.anchor, s.selection.head, { size: ptToHwp(pt) });
    return r.ok ? ok({ ...s, doc: r.value }) : r;
  });
};

/** Line spacing presets (percent) offered in the panel; 160 is the HWPX sample default. */
export const LINE_SPACING_PRESETS = [100, 130, 160, 180, 200, 250] as const;

/** Set percentage line spacing on every paragraph the selection touches. */
export const setLineSpacing = (store: AppStore, percent: number): Result<void> =>
  store.getState().edit((s) => {
    const [from, to] = orderRange(s.selection.anchor, s.selection.head);
    const r = setParagraphShape(s.doc, from.section, from.block, to.block, { lineSpacingPercent: percent });
    return r.ok ? ok({ ...s, doc: r.value }) : r;
  });

/** Korean, user-facing text for a command failure. Never includes document content. */
export const describeError = (error: AppError): string => {
  if (error.message === 'NO_RANGE') return '글자 범위를 먼저 선택하세요 (Shift + 방향키).';
  switch (error.code) {
    case 'COMMAND_DISABLED':
      return '지금은 사용할 수 없는 명령입니다.';
    case 'HWPX_UNSUPPORTED':
      return '보존된 개체는 아직 편집할 수 없습니다.';
    case 'OUT_OF_RANGE':
      return '값이 허용 범위를 벗어났습니다.';
    case 'LOSSY_SAVE_BLOCKED':
      return '보존된 개체가 지워질 수 있어 작업을 막았습니다.';
    default:
      return `작업을 완료하지 못했습니다 (${error.code}).`;
  }
};
