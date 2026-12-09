# ADR 0005 — AI 계층: 공급자 어댑터 + Rust 측 호출 + 키체인
- 상태: 채택 (6단계 구현, 2026-12-09)
## 결정
- `AiProvider` 인터페이스(API_SPECIFICATION §4) 뒤에 Claude 어댑터를 둔다. 공급자 교체 시 편집기 수정 불필요.
- API 키는 OS 자격 증명 저장소(Windows 자격 증명 관리자)에 저장, 프런트엔드 JS로 전달하지 않는다. HTTP 호출은 Rust 측에서.
- 조직 배포용으로 "사내 프록시 백엔드" 모드를 선택 가능하게 설계 (요청서의 "secure backend service"). MVP는 사용자 개인 키 모드.
- 문서 내용은 시스템 지시와 분리된 비신뢰 데이터 블록으로 전달. 결과는 항상 제안 → 미리보기 → 수락/거절, 수락은 실행취소 가능.
- 시간 제한·재시도(지수 백오프, 최대 횟수 설정)·토큰/비용 기록(로컬).

## 구현 결과 (6단계)
- 포트: `packages/app/src/ai.ts`(`AiProvider`, `buildAiRequest`), 데스크톱 어댑터 `apps/desktop/src/ai.ts`, Rust `src-tauri/src/ai.rs`(명령 `ai_key_status`·`ai_set_key`·`ai_clear_key`·`ai_complete`).
- 요청 형식(출처: Anthropic Messages API 문서, 구현 시점 Claude API 레퍼런스): `POST https://api.anthropic.com/v1/messages`, 헤더 `x-api-key`·`anthropic-version: 2026-10-21`·`anthropic-beta: server-side-fallback-2026-07-01`, 본문 `model: claude-opus-5-5`, `max_tokens: 16000`, `thinking: {type: "adaptive"}`, `output_config.effort`(low/medium/high), `fallbacks: "default"`.
- 서버 측 거절 대체(fallbacks)를 기본으로 켬: 기본 모델이 안전 분류기로 거절하면 API가 같은 호출 안에서 대체 모델로 다시 실행. 대체 모델이 답하면 미리보기에 표시. 원하지 않으면 끌 수 있도록 설정화 예정.
- 재시도: 429·5xx·529에서 최대 2회(지수 백오프 2초부터, `retry-after`가 20초 이하일 때만). 시간 제한 300초(연결 20초).
- TLS: Windows는 OS 인증서 저장소(schannel, reqwest `native-tls`).
- 알려진 한계: 9개 작업 중 5개(다시 쓰기·맞춤법·요약·번역·초안)만. 표 생성·추출·분석·비교, 스트리밍 출력, 토큰/비용 로컬 기록, 사내 프록시 모드는 미구현. Linux 빌드는 키 저장소가 없어 환경 변수만 사용. 실제 API 호출은 사용자 키로 PC에서 확인 필요.
