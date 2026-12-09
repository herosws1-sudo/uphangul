import {
  AI_TASK_ORDER,
  AI_TASKS,
  buildAiRequest,
  sharesDocument,
  suggestionText,
  TRANSLATE_LANGUAGES,
  type AiEffort,
  type AiKeyStatus,
  type AiResponse,
  type AiTask,
  type ApplyMode,
  type TranslateLanguage,
} from '@kword/app';
import { Button } from '@kword/ui';
import { useEffect, useId, useRef, useState } from 'react';
import { describeAiError } from '../ai';
import { useApp, useServices } from '../context';
import { focusEditor } from '../focus';
import { aiContext, applySuggestion, targetIsCurrent, type AiTarget } from '../state/aiApply';
import { collapsed } from '../state/caret';

const EFFORTS: readonly { id: AiEffort; label: string }[] = [
  { id: 'low', label: '빠르게' },
  { id: 'medium', label: '보통' },
  { id: 'high', label: '꼼꼼하게' },
];

type Phase =
  | { readonly kind: 'idle' }
  | { readonly kind: 'running' }
  | {
      readonly kind: 'preview';
      readonly target: AiTarget;
      readonly response: AiResponse;
      readonly text: string;
      /** The button to emphasise: replacing suits rewrite/proofread/translate, inserting suits summaries. */
      readonly primary: ApplyMode;
    }
  | { readonly kind: 'error'; readonly message: string };

function KeySection({ status, onChange }: { status: AiKeyStatus; onChange: () => void }) {
  const { ai, store } = useServices();
  const [key, setKey] = useState('');
  const inputId = useId();
  if (status.source === 'keychain') {
    return (
      <div className="kw-ai-key">
        <p>API 키: 운영체제 자격 증명 저장소에 저장됨</p>
        <Button
          onClick={() => {
            void ai.clearKey().then((r) => {
              store
                .getState()
                .notify(
                  r.ok ? 'API 키를 삭제했습니다' : describeAiError(r.error.code),
                  r.ok ? 'info' : 'error',
                );
              onChange();
            });
          }}
        >
          키 삭제
        </Button>
      </div>
    );
  }
  return (
    <form
      className="kw-ai-key"
      onSubmit={(e) => {
        e.preventDefault();
        const value = key.trim();
        if (!value) return;
        void ai.setKey(value).then((r) => {
          setKey('');
          store
            .getState()
            .notify(r.ok ? 'API 키를 저장했습니다' : describeAiError(r.error.code), r.ok ? 'info' : 'error');
          onChange();
        });
      }}
    >
      {status.source === 'environment' && <p>환경 변수 ANTHROPIC_API_KEY의 키를 사용 중입니다.</p>}
      {status.keychainAvailable ? (
        <>
          <label className="kw-field" htmlFor={inputId}>
            <span>Claude API 키 (Claude Console에서 발급)</span>
          </label>
          <div className="kw-props-row">
            <input
              id={inputId}
              className="kw-input kw-grow"
              type="password"
              autoComplete="off"
              spellCheck={false}
              value={key}
              onChange={(e) => setKey(e.target.value)}
            />
            <Button type="submit" variant="primary" disabled={!key.trim()}>
              저장
            </Button>
          </div>
          <p className="kw-hint">
            키는 이 PC의 자격 증명 저장소에만 저장되고 화면·로그에 다시 표시되지 않습니다.
          </p>
        </>
      ) : (
        status.source === 'none' && (
          <p>이 운영체제에서는 키 저장소를 쓸 수 없습니다. ANTHROPIC_API_KEY 환경 변수를 설정해 주세요.</p>
        )
      )}
    </form>
  );
}

export function AiPanel() {
  const { ai, store } = useServices();
  const consent = useApp((s) => s.aiConsent);
  const selection = useApp((s) => s.history.present.selection);
  // Re-render on edits so the scope and "document changed" state stay current.
  useApp((s) => s.history.present.doc);
  const [keyStatus, setKeyStatus] = useState<AiKeyStatus | undefined>(undefined);
  const [task, setTask] = useState<AiTask>('rewrite');
  const [instruction, setInstruction] = useState('');
  const [language, setLanguage] = useState<TranslateLanguage>('영어');
  const [effort, setEffort] = useState<AiEffort>('medium');
  const [phase, setPhase] = useState<Phase>({ kind: 'idle' });
  const requestSeq = useRef(0);
  const ids = useId();

  const refreshKey = () => {
    void ai
      .keyStatus()
      .then((r) => setKeyStatus(r.ok ? r.value : { source: 'none', keychainAvailable: false }));
  };
  useEffect(refreshKey, [ai]);

  if (!ai.available) {
    return (
      <div className="kw-ai-tab" role="status">
        <p className="kw-ai-heading">
          <span className="kw-ai-mark" aria-hidden="true">
            ✦
          </span>{' '}
          Claude는 데스크톱 앱에서 사용할 수 있습니다
        </p>
        <p>브라우저 미리보기에서는 키를 저장하거나 요청을 보내지 않습니다.</p>
      </div>
    );
  }

  const info = AI_TASKS[task];
  const { target, text } = aiContext(store);
  const hasSelection = !collapsed(selection);
  const built = buildAiRequest({ task, instruction, context: text, language, effort });
  const needsConsent = sharesDocument(task);
  const hasKey = keyStatus !== undefined && keyStatus.source !== 'none';
  const blocked: string | undefined = !hasKey
    ? 'API 키를 먼저 저장해 주세요.'
    : info.needsSelection && !hasSelection
      ? '이 작업은 바꿀 텍스트를 먼저 선택해야 합니다.'
      : !built.ok
        ? task === 'generate' && built.error.code === 'INVALID_ARGUMENT'
          ? '무엇을 쓸지 입력해 주세요.'
          : describeAiError(built.error.code)
        : needsConsent && !consent
          ? describeAiError('AI_CONSENT_REQUIRED')
          : undefined;

  const send = () => {
    if (blocked || !built.ok) return;
    const id = ++requestSeq.current;
    setPhase({ kind: 'running' });
    void ai.complete(built.value).then((r) => {
      if (id !== requestSeq.current) return; // cancelled or superseded
      if (!r.ok) return setPhase({ kind: 'error', message: describeAiError(r.error.code) });
      const suggestion = suggestionText(r.value.text);
      if (!suggestion) return setPhase({ kind: 'error', message: 'Claude가 빈 결과를 돌려주었습니다.' });
      const primary = target.scope === 'selection' ? info.defaultMode : 'insert';
      setPhase({ kind: 'preview', target, response: r.value, text: suggestion, primary });
    });
  };

  const apply = (mode: ApplyMode) => {
    if (phase.kind !== 'preview') return;
    const r = applySuggestion(store, phase.target, phase.text, mode);
    if (!r.ok) {
      store.getState().notify(describeAiError(r.error.code), 'error');
      return;
    }
    store
      .getState()
      .notify(
        mode === 'replace'
          ? '제안으로 바꿨습니다 (Ctrl+Z로 되돌리기)'
          : '제안을 삽입했습니다 (Ctrl+Z로 되돌리기)',
      );
    setPhase({ kind: 'idle' });
    focusEditor();
  };

  const scopeText = !info.usesDocument
    ? '문서 내용은 보내지 않습니다.'
    : info.needsSelection && !hasSelection
      ? '바꿀 텍스트를 문서에서 선택해 주세요.'
      : hasSelection
        ? `선택한 텍스트 ${text.length.toLocaleString('ko-KR')}자를 보냅니다.`
        : `문서 전체 본문 ${text.length.toLocaleString('ko-KR')}자를 보냅니다 (표·그림 제외).`;

  return (
    <div className="kw-ai-tab">
      <p className="kw-ai-heading">
        <span className="kw-ai-mark" aria-hidden="true">
          ✦
        </span>{' '}
        Claude 글쓰기 도우미
      </p>
      {keyStatus && <KeySection status={keyStatus} onChange={refreshKey} />}

      <fieldset className="kw-ai-tasks">
        <legend>작업</legend>
        {AI_TASK_ORDER.map((t) => (
          <label key={t} className="kw-radio">
            <input type="radio" name={`${ids}-task`} checked={task === t} onChange={() => setTask(t)} />
            {AI_TASKS[t].label}
          </label>
        ))}
      </fieldset>

      {task === 'translate' && (
        <label className="kw-field">
          <span>번역할 언어</span>
          <select
            className="kw-input"
            value={language}
            onChange={(e) => setLanguage(e.target.value as TranslateLanguage)}
          >
            {TRANSLATE_LANGUAGES.map((l) => (
              <option key={l}>{l}</option>
            ))}
          </select>
        </label>
      )}
      <label className="kw-field">
        <span>{task === 'generate' ? '무엇을 쓸까요? (필수)' : '추가 요청 (선택)'}</span>
        <textarea
          className="kw-input kw-textarea"
          rows={3}
          value={instruction}
          onChange={(e) => setInstruction(e.target.value)}
        />
      </label>
      <label className="kw-field">
        <span>작업 깊이</span>
        <select className="kw-input" value={effort} onChange={(e) => setEffort(e.target.value as AiEffort)}>
          {EFFORTS.map((x) => (
            <option key={x.id} value={x.id}>
              {x.label}
            </option>
          ))}
        </select>
      </label>

      <p className="kw-hint">{scopeText}</p>
      {needsConsent && (
        <label className="kw-check">
          <input
            type="checkbox"
            checked={consent}
            onChange={(e) => store.getState().setAiConsent(e.target.checked)}
          />
          문서 내용을 Anthropic의 Claude API로 보내는 데 동의합니다 (이번 실행 동안 유지)
        </label>
      )}
      {built.ok && !(info.needsSelection && !hasSelection) && (
        <details className="kw-ai-request">
          <summary>보낼 내용 보기</summary>
          <pre aria-label="시스템 지시">{built.value.system}</pre>
          <pre aria-label="요청 본문">{built.value.prompt}</pre>
        </details>
      )}

      {phase.kind === 'running' ? (
        <div className="kw-props-row" role="status">
          <span className="kw-grow">Claude가 작성 중입니다…</span>
          <Button
            onClick={() => {
              requestSeq.current += 1;
              setPhase({ kind: 'idle' });
            }}
          >
            취소
          </Button>
        </div>
      ) : (
        <>
          <Button variant="primary" disabled={blocked !== undefined} onClick={send}>
            Claude에게 요청
          </Button>
          {blocked && <p className="kw-hint">{blocked}</p>}
        </>
      )}

      {phase.kind === 'error' && (
        <p className="kw-field-error" role="alert">
          {phase.message}
        </p>
      )}
      {phase.kind === 'preview' && (
        <section className="kw-ai-preview" aria-label="Claude 제안">
          <h3 className="kw-props-title">제안 미리보기</h3>
          <div className="kw-ai-suggestion" tabIndex={0}>
            {phase.text.split('\n').map((line, i) => (
              <p key={i}>{line}</p>
            ))}
          </div>
          <p className="kw-hint">
            {phase.response.model} · 입력 {phase.response.inputTokens.toLocaleString('ko-KR')} / 출력{' '}
            {phase.response.outputTokens.toLocaleString('ko-KR')} 토큰
            {phase.response.fallbackUsed && ' · 기본 모델이 거절해 대체 모델이 답했습니다'}
            {phase.response.truncated && ' · 출력 한도에서 잘렸습니다'}
          </p>
          {!targetIsCurrent(store, phase.target) && (
            <p className="kw-field-error">
              요청 이후 문서가 바뀌어 넣을 수 없습니다. 복사하거나 다시 요청해 주세요.
            </p>
          )}
          <div className="kw-props-row kw-wrap">
            {phase.target.scope === 'selection' && (
              <Button
                variant={phase.primary === 'replace' ? 'primary' : 'default'}
                disabled={!targetIsCurrent(store, phase.target)}
                onClick={() => apply('replace')}
              >
                선택 영역 바꾸기
              </Button>
            )}
            <Button
              variant={phase.primary === 'insert' ? 'primary' : 'default'}
              disabled={!targetIsCurrent(store, phase.target)}
              onClick={() => apply('insert')}
            >
              {phase.target.scope === 'selection' ? '아래에 삽입' : '커서 문단 아래에 삽입'}
            </Button>
            <Button
              onClick={() => {
                void navigator.clipboard.writeText(phase.text).then(
                  () => store.getState().notify('제안을 복사했습니다'),
                  () => store.getState().notify('클립보드에 복사할 수 없습니다', 'error'),
                );
              }}
            >
              복사
            </Button>
            <Button variant="ghost" onClick={() => setPhase({ kind: 'idle' })}>
              버리기
            </Button>
          </div>
        </section>
      )}
    </div>
  );
}
