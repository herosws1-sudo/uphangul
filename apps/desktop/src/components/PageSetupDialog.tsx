import { setPageMargins } from '@kword/doc-model';
import { ok } from '@kword/shared';
import { Button } from '@kword/ui';
import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { describeError } from '../commands';
import { useApp, useServices } from '../context';
import { focusEditor } from '../focus';
import {
  MARGIN_FIELDS,
  MARGIN_LABELS,
  marginsToForm,
  parseMarginForm,
  type MarginErrors,
  type MarginForm,
} from '../state/pageSetup';

export function PageSetupDialog() {
  const { store } = useServices();
  const section = useApp((s) => s.history.present.selection.head.section);
  const margins = useApp((s) => s.history.present.doc.sections[section]?.page.margins);
  const [form, setForm] = useState<MarginForm | undefined>(margins ? marginsToForm(margins) : undefined);
  const [errors, setErrors] = useState<MarginErrors>({});
  const [formError, setFormError] = useState('');
  const dialogRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    dialogRef.current?.querySelector<HTMLInputElement>('input')?.focus();
  }, []);

  if (!form) return null;

  const close = () => {
    store.getState().openDialog(undefined);
    focusEditor();
  };

  const submit = () => {
    const parsed = parseMarginForm(form);
    if (!parsed.ok) {
      setErrors(parsed.error.fields);
      setFormError('');
      return;
    }
    setErrors({});
    const r = store.getState().edit((s) => {
      const next = setPageMargins(s.doc, section, parsed.value);
      return next.ok ? ok({ ...s, doc: next.value }) : next;
    });
    if (!r.ok) {
      setFormError(
        r.error.message.includes('no room')
          ? '여백이 너무 커서 본문이 들어갈 자리가 없습니다. 여백을 줄이세요.'
          : describeError(r.error),
      );
      return;
    }
    store.getState().notify('쪽 여백을 바꿨습니다. 실행 취소(Ctrl+Z)로 되돌릴 수 있습니다.');
    close();
  };

  // Keep Tab inside the dialog while it is open.
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      close();
      return;
    }
    if (e.key !== 'Tab') return;
    const focusable = [...e.currentTarget.querySelectorAll<HTMLElement>('input, button:not(:disabled)')];
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last?.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first?.focus();
    }
  };

  return (
    <div className="kw-scrim" onMouseDown={(e) => e.target === e.currentTarget && close()}>
      <div
        className="kw-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="kw-page-setup-title"
        ref={dialogRef}
        onKeyDown={onKeyDown}
      >
        <h2 id="kw-page-setup-title" className="kw-dialog-title">
          쪽 설정
        </h2>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            submit();
          }}
          noValidate
        >
          <fieldset className="kw-fieldset">
            <legend>여백 (mm)</legend>
            <div className="kw-grid2">
              {MARGIN_FIELDS.map((f) => (
                <label className="kw-field" key={f}>
                  <span>{MARGIN_LABELS[f]}</span>
                  <input
                    className="kw-input"
                    name={f}
                    inputMode="decimal"
                    value={form[f]}
                    aria-invalid={errors[f] !== undefined}
                    aria-describedby={errors[f] ? `kw-err-${f}` : undefined}
                    onChange={(e) => setForm({ ...form, [f]: e.target.value })}
                  />
                  {errors[f] && (
                    <span className="kw-field-error" id={`kw-err-${f}`} role="alert">
                      {errors[f]}
                    </span>
                  )}
                </label>
              ))}
            </div>
          </fieldset>
          <p className="kw-dialog-note">용지 크기·방향 변경은 쪽 나누기 레이아웃(5단계)과 함께 추가됩니다.</p>
          {formError && (
            <p className="kw-field-error" role="alert">
              {formError}
            </p>
          )}
          <div className="kw-dialog-actions">
            <Button onClick={close}>취소</Button>
            <Button variant="primary" type="submit">
              적용
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
