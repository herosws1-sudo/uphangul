import { useEffect } from 'react';
import { ConfirmCloseDialog } from './components/ConfirmCloseDialog';
import { DocTabs } from './components/DocTabs';
import { DocumentPage } from './components/DocumentPage';
import { LeftPanel } from './components/LeftPanel';
import { PageSetupDialog } from './components/PageSetupDialog';
import { Ribbon } from './components/Ribbon';
import { RightPanel } from './components/RightPanel';
import { StatusBar } from './components/StatusBar';
import { TitleBar } from './components/TitleBar';
import { ToastHost } from './components/ToastHost';
import { useApp } from './context';

export function App() {
  const theme = useApp((s) => s.theme);
  const leftPanel = useApp((s) => s.leftPanel);
  const rightPanel = useApp((s) => s.rightPanel);
  const dialog = useApp((s) => s.dialog);
  useEffect(() => {
    document.documentElement.dataset['kwTheme'] = theme;
  }, [theme]);
  return (
    <div className="kw kw-shell">
      <TitleBar />
      <Ribbon />
      <DocTabs />
      <div className="kw-body" data-left={leftPanel} data-right={rightPanel}>
        {leftPanel && <LeftPanel />}
        <main className="kw-main">
          <DocumentPage />
        </main>
        {rightPanel && <RightPanel />}
      </div>
      <StatusBar />
      <ToastHost />
      {dialog === 'pageSetup' && <PageSetupDialog />}
      {dialog === 'confirmClose' && <ConfirmCloseDialog />}
    </div>
  );
}
