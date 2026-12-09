# API_SPECIFICATION — 내부 모듈 인터페이스 v0.1 (설계안)
K-Word AI는 데스크톱 앱이므로 "API"는 (1) 모듈 간 TypeScript 포트 (2) Tauri 명령(프런트 ↔ Rust) (3) 외부 AI 공급자 호출로 나뉜다.

## 1. 결과 타입 (예외 대신 명시적 오류)
```ts
type Result<T, E extends AppError = AppError> = { ok: true; value: T } | { ok: false; error: E };
interface AppError { code: ErrorCode; message: string; detail?: Record<string, unknown> } // 로그에 문서 내용 금지
type ErrorCode = 'FILE_TOO_LARGE'|'ZIP_INVALID'|'ZIP_BOMB_SUSPECTED'|'PATH_TRAVERSAL'|'XML_INVALID'
  |'HWPX_UNSUPPORTED'|'LOSSY_SAVE_BLOCKED'|'IO_ERROR'|'AI_AUTH'|'AI_TIMEOUT'|'AI_RATE_LIMIT'|'AI_PROVIDER';
```

## 2. 문서 코덱 포트
```ts
interface DocumentCodec {
  readonly format: 'hwpx' | 'hwp5';
  decode(bytes: Uint8Array, opts: DecodeOptions): Promise<Result<{ doc: KDocument; warnings: Warning[] }>>;
  encode(doc: KDocument, opts: EncodeOptions): Promise<Result<{ bytes: Uint8Array; report: LossReport }>>;
  validate(bytes: Uint8Array): Promise<Result<ValidationReport>>;
}
interface DecodeOptions { limits: { maxEntries: number; maxUncompressedBytes: number; maxRatio: number } }
interface LossReport { droppedElements: { path: string; reason: string }[] } // 비어있지 않으면 저장 전 확인
```

## 3. 레이아웃·편집 포트
```ts
interface LayoutEngine { layout(doc: KDocument, dirty: Set<Id<'p'>>|'all', metrics: FontMetrics): PageTree }
interface FontMetrics { measure(text: string, font: ResolvedFont): { width: number; ascent: number; descent: number } }
interface CommandRegistry {
  register(cmd: { id: CommandId; label: string; shortcut?: string; isEnabled(ctx): boolean; run(ctx): Result<void> }): void;
  execute(id: CommandId): Result<void>;   // 리본·메뉴·단축키·컨텍스트 메뉴 모두 여기로
}
```

## 4. AI 포트
```ts
interface AiProvider {
  id: string;
  complete(req: AiRequest, signal: AbortSignal): Promise<Result<AiResponse>>;
}
interface AiRequest {
  task: 'generate'|'rewrite'|'summarize'|'proofread'|'translate'|'table'|'extract'|'analyze'|'compare';
  instruction: string;                 // 사용자 지시 (신뢰)
  documentContext: { text: string; scope: 'selection'|'document' }; // 비신뢰 데이터로 래핑되어 전송
  model?: string; maxOutputTokens?: number; timeoutMs: number;
}
interface AiResponse { suggestion: Suggestion; usage: { inputTokens: number; outputTokens: number } }
interface Suggestion { kind: 'insert'|'replace'; target: Selection; content: Block[] } // 자동 적용 금지
```

## 5. Tauri 명령 (프런트 → Rust)
| 명령 | 입력 | 출력 | 비고 |
|---|---|---|---|
| `file_open` | 대화상자 결과 경로 | bytes(검증 후) | 크기 상한 검사 |
| `file_save_atomic` | path, bytes | Result | 임시파일→rename |
| `autosave_write` / `autosave_list` / `autosave_restore` | docId, snapshot | Result | SQLite |
| `ai_key_status` | — | `{source: keychain\|environment\|none, keychainAvailable}` | 키 값은 반환하지 않음 |
| `ai_set_key` / `ai_clear_key` | key | Result | 키체인, 반환값에 키 없음 |
| `ai_complete` | `{system, prompt, effort}` | `{text, model, truncated, fallbackUsed, inputTokens, outputTokens}` | 키는 Rust 내부에서만 사용. 오류는 `"CODE: 설명"` 문자열(AI_AUTH·AI_TIMEOUT·AI_RATE_LIMIT·AI_PROVIDER·AI_REFUSED·AI_NETWORK·AI_BAD_REQUEST) |
| `settings_get` / `settings_set` | key, value | Result | |
| `print_pdf` | PDF bytes / 옵션 | Result | |

## 6. 외부: Claude API
Anthropic Messages API 사용. 구현 시점에 고정한 값은 ADR 0005 "구현 결과" 참조. 문서 텍스트는 프롬프트의 `<document>` 블록으로만 전달하고 시스템 지시에는 넣지 않는다.
