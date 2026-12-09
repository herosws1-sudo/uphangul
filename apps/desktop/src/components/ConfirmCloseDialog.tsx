import { Button } from '@kword/ui';
import { useEffect, useRef } from 'react';
import { useApp, useServices } from '../context';
import { focusEditor } from '../focus';

export function ConfirmCloseDialog() {
  const { store } = useServices();
  const tabId = useApp((s) => s.pendingClose);
  const title = useApp((s) => s.tabs.find((t) => t.id === s.pendingClose)?.title);
  const cancelRef = useRef<HTMLButtonElement>(null);
  useEffect(() => cancelRef.current?.focus(), []);
  if (!tabId) return null;

  const finish = (close: boolean) => {
    store.setState({ dialog: undefined, pendingClose: undefined });
    if (close) store.getState().closeTab(tabId, true);
    focusEditor();
  };

  return (
    <div className="kw-scrim">
      <div
        className="kw-dialog"
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="kw-close-title"
        aria-describedby="kw-close-desc"
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            e.preventDefault();
            finish(false);
          }
        }}
      >
        <h2 id="kw-close-title" className="kw-dialog-title">
          저장하지 않은 변경 사항
        </h2>
        <p id="kw-close-desc">“{title}”의 변경 사항을 저장하지 않고 닫을까요? 닫으면 되돌릴 수 없습니다.</p>
        <div className="kw-dialog-actions">
          <Button ref={cancelRef} onClick={() => finish(false)}>
            취소
          </Button>
          <Button variant="primary" onClick={() => finish(true)}>
            저장하지 않고 닫기
          </Button>
        </div>
      </div>
    </div>
  );
}
