import type { AiKeyStatus, AiProvider, AiRequest, AiResponse } from '@kword/app';
import { err, ok, type ErrorCode, type Result } from '@kword/shared';
import { isTauri } from './files';

const AI_CODES: readonly ErrorCode[] = [
  'AI_AUTH',
  'AI_TIMEOUT',
  'AI_RATE_LIMIT',
  'AI_PROVIDER',
  'AI_REFUSED',
  'AI_NETWORK',
  'AI_BAD_REQUEST',
  'INVALID_ARGUMENT',
];

/** Host errors are "CODE: detail" strings (src-tauri/src/ai.rs). Unknown codes become AI_PROVIDER. */
const hostError = (e: unknown): Result<never> => {
  const code = typeof e === 'string' ? e.split(':')[0]?.trim() : undefined;
  const known = AI_CODES.find((c) => c === code);
  return err(known ?? 'AI_PROVIDER', typeof e === 'string' ? e : 'host call failed');
};

/** Desktop: calls go through the Rust host, which holds the key and talks to the Claude API. */
export const tauriAi = (): AiProvider => {
  const call = async <T>(command: string, args?: Record<string, unknown>): Promise<Result<T>> => {
    const { invoke } = await import('@tauri-apps/api/core');
    try {
      return ok(await invoke<T>(command, args));
    } catch (e) {
      return hostError(e);
    }
  };
  return {
    available: true,
    complete: (request: AiRequest) => call<AiResponse>('ai_complete', { request }),
    keyStatus: () => call<AiKeyStatus>('ai_key_status'),
    setKey: (key: string) => call<null>('ai_set_key', { key }).then((r) => (r.ok ? ok(undefined) : r)),
    clearKey: () => call<null>('ai_clear_key').then((r) => (r.ok ? ok(undefined) : r)),
  };
};

/** Browser preview: no key storage and no network calls. */
export const unavailableAi = (): AiProvider => {
  const none = (): Promise<Result<never>> => Promise.resolve(err('AI_AUTH', 'desktop app required'));
  return {
    available: false,
    complete: none,
    keyStatus: () => Promise.resolve(ok({ source: 'none', keychainAvailable: false })),
    setKey: none,
    clearKey: none,
  };
};

export const defaultAiProvider = (): AiProvider => (isTauri() ? tauriAi() : unavailableAi());

/** Korean message for an AI failure. Never includes document text. */
export const describeAiError = (code: ErrorCode): string => {
  switch (code) {
    case 'AI_AUTH':
      return 'API 키가 없거나 올바르지 않습니다. 키를 확인해 주세요.';
    case 'AI_TIMEOUT':
      return '응답 시간이 초과되었습니다. 잠시 후 다시 시도해 주세요.';
    case 'AI_RATE_LIMIT':
      return '요청 한도에 걸렸습니다. 잠시 후 다시 시도해 주세요.';
    case 'AI_REFUSED':
      return 'Claude가 이 요청을 처리하지 않았습니다. 요청 내용을 바꿔 다시 시도해 주세요.';
    case 'AI_NETWORK':
      return 'Claude API에 연결할 수 없습니다. 인터넷 연결을 확인해 주세요.';
    case 'AI_BAD_REQUEST':
      return '요청 형식이 올바르지 않습니다. 문서가 너무 길면 일부만 선택해 주세요.';
    case 'FILE_TOO_LARGE':
      return '보낼 텍스트가 너무 깁니다. 일부만 선택해 주세요.';
    case 'AI_CONSENT_REQUIRED':
      return '문서 내용 전송에 동의해야 요청할 수 있습니다.';
    case 'INVALID_ARGUMENT':
      return '요청을 만들 수 없습니다. 입력을 확인해 주세요.';
    case 'LOSSY_SAVE_BLOCKED':
      return '선택 범위에 표·그림 같은 보존 영역이 있어 바꿀 수 없습니다. 삽입을 사용해 주세요.';
    default:
      return 'Claude 요청 중 오류가 발생했습니다.';
  }
};
