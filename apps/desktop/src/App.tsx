import { useEffect } from 'react';
import { DocumentPage } from './components/DocumentPage';
import { Ribbon } from './components/Ribbon';
import { StatusBar } from './components/StatusBar';
import { TitleBar } from './components/TitleBar';
import { ToastHost } from './components/ToastHost';
import { useApp } from './context';

export function App() {
  const theme = useApp((s) => s.theme);
  useEffect(() => {
    document.documentElement.dataset['kwTheme'] = theme;
  }, [theme]);
  return (
    <div className="kw kw-shell">
      <TitleBar />
      <Ribbon />
      <main className="kw-main">
        <DocumentPage />
      </main>
      <StatusBar />
      <ToastHost />
    </div>
  );
}
