# ARCHITECTURE — K-Word AI v0.2 (2026-12-09)

> 상태: 설계안. 코드 없음. 중요한 결정은 `adr/`에 기록.

## 1. 계층 (Clean Architecture, 의존성은 안쪽으로만)
```
Presentation   React UI 컴포넌트, 리본·패널·대화상자, 테마        (packages/ui, apps/desktop/src)
Application    유스케이스·명령(Command) 레지스트리, 실행취소 스택,  (packages/app)
               상태 스토어(Zustand), 단축키 바인딩
Domain         문서 모델·편집 연산·스타일 규칙 (순수 TS, I/O 없음) (packages/doc-model)
               레이아웃 엔진 (순수 계산: 모델 → 쪽/줄/박스)        (packages/layout)
Infrastructure HWPX 코덱, PDF 출력, 글꼴 측정, 파일 시스템,         (packages/hwpx, packages/render-*)
               로컬 저장소(SQLite)                                 (src-tauri)
External       AI 공급자 어댑터(Claude), 업데이트 서버, 충돌 보고   (src-tauri/ai, ...)
```
규칙: Domain은 React·Tauri·DOM을 import 하지 않는다. Infrastructure는 Domain의 인터페이스(`ports`)를 구현한다(의존성 역전).

## 2. 14개 모듈 ↔ 패키지 매핑
| 모듈 | 패키지/위치 | 계층 |
|---|---|---|
| 1 편집 엔진 | `doc-model` (트랜잭션·선택), `app` (명령) | Domain/App |
| 2 쪽 레이아웃 | `layout` | Domain |
| 3 렌더링 | `render-dom` (화면), `render-pdf` | Infra |
| 4 HWPX | `hwpx` (codec: decode/encode/validate) | Infra |
| 5 HWP 호환 | `hwp5` (읽기 전용, 별도 트랙) | Infra |
| 6 표 | `doc-model/table`, `layout/table` | Domain |
| 7 개체 | `doc-model/object`, `layout/float` | Domain |
| 8 머리말·각주 | `doc-model/section`, `layout/notes` | Domain |
| 9 수식 | `equation` (v1) | Domain/Infra |
| 10 인쇄·PDF | `render-pdf`, Tauri print | Infra |
| 11 AI | `ai-core`(TS 인터페이스) + `src-tauri/ai`(키 보관·HTTP) | App/External |
| 12 문서 관리 | `src-tauri/store` (SQLite: 최근 문서, 버전, 자동 저장) | Infra |
| 13 설정 | `app/settings` + `src-tauri/store` | App/Infra |
| 14 플러그인 | `plugin-api` (이후 단계, 명령 레지스트리 확장점) | App |

## 3. 핵심 데이터 흐름
- **열기**: 파일 → (Rust) 크기/ZIP 검증 → (TS 또는 Rust) `HwpxCodec.decode` → `Document` + `warnings` → 레이아웃 → 화면.
- **편집**: 키 입력/IME → 명령 → `Transaction` → 변경된 문단만 재레이아웃(증분) → 변경된 쪽만 다시 그림.
- **저장**: `Document` → `HwpxCodec.encode` → 검증(`validate`) → 임시 파일에 쓰고 원자적 교체(rename) → 버전 스냅샷.
- **AI**: 선택/문서 → 직렬화(비신뢰 데이터로 감쌈) → Tauri 명령 → Rust가 API 키로 호출 → 응답 → **제안(Suggestion)** → 미리보기 → 수락 시 하나의 트랜잭션(실행취소 가능).

## 4. 기술 선택 (근거는 ADR)
| 영역 | 선택 | ADR |
|---|---|---|
| 데스크톱 셸 | Tauri 2 | 0001 |
| 편집·레이아웃 | 자체 문서 모델 + 자체 레이아웃 엔진. 리치텍스트 라이브러리는 레이아웃 엔진으로 쓰지 않음. 엔진 구현 언어(TS vs Rust/WASM)는 스파이크 후 확정 | 0002 |
| HWPX 코덱 | 독자 구현, 미지원 요소 보존 | 0003 |
| 상태 관리 | Zustand (UI 상태만). 문서 상태는 doc-model이 소유 | 0004 |
| AI | 공급자 교체 가능한 어댑터, 키는 OS 키체인, 호출은 Rust 측 | 0005 |
| 로컬 저장 | SQLite (버전·자동 저장 메타데이터), 문서 본문은 파일 | 0006 |
| 스타일 | CSS Modules + CSS 변수 토큰 (Tailwind 미사용 이유: 토큰을 런타임 테마 전환과 문서 렌더러에서 공용으로 쓰기 위함) | 0004 |
| 테스트 | Vitest(단위·통합), Playwright(E2E·시각 회귀), cargo test | TEST_PLAN |

## 5. 성능 예산 (목표, 측정 전 가정치 — PERFORMANCE 측정 후 확정)
| 지표 | 목표 | 측정 조건 |
|---|---|---|
| 키 입력 → 화면 반영 | p95 < 16 ms | 50쪽 문서, 기준 PC(사양은 TEST_PLAN에서 지정) |
| 문서 열기 | < 2 s | 50쪽, 표 20개, 그림 10개 |
| 앱 시작 | < 1.5 s (콜드) | 기준 PC |
| 메모리 | < 400 MB | 50쪽 문서 열린 상태 |

## 6. 보안 요약 → `SECURITY.md`
외부 문서는 비신뢰 입력. ZIP/XML 방어, 키는 프런트엔드에 두지 않음, AI 전송 범위 명시.
