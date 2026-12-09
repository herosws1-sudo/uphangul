/**
 * Explicit success/failure value used across module boundaries instead of thrown exceptions
 * (see docs/API_SPECIFICATION.md §1).
 */
export type ErrorCode =
  | 'INVALID_ARGUMENT'
  | 'OUT_OF_RANGE'
  | 'NOT_FOUND'
  | 'DUPLICATE'
  | 'COMMAND_DISABLED'
  | 'SHORTCUT_CONFLICT'
  | 'FILE_TOO_LARGE'
  | 'ZIP_INVALID'
  | 'ZIP_BOMB_SUSPECTED'
  | 'PATH_TRAVERSAL'
  | 'XML_INVALID'
  | 'HWPX_UNSUPPORTED'
  | 'LOSSY_SAVE_BLOCKED'
  | 'IO_ERROR'
  | 'AI_AUTH'
  | 'AI_TIMEOUT'
  | 'AI_RATE_LIMIT'
  | 'AI_PROVIDER'
  | 'AI_REFUSED'
  | 'AI_NETWORK'
  | 'AI_BAD_REQUEST'
  | 'AI_CONSENT_REQUIRED';

export interface AppError {
  readonly code: ErrorCode;
  /** Developer-facing message. Must never contain document text or secrets. */
  readonly message: string;
}

export type Result<T, E extends AppError = AppError> =
  { readonly ok: true; readonly value: T } | { readonly ok: false; readonly error: E };

export const ok = <T>(value: T): Result<T, never> => ({ ok: true, value });

export const err = (code: ErrorCode, message: string): Result<never> => ({
  ok: false,
  error: { code, message },
});
