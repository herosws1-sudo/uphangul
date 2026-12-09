# CLAUDE.md — K-Word AI 작업 규칙
## 소통·사실
- 사용자는 한국어로 소통. 모든 사실(HWPX/OWPML 스펙, 한컴 동작)은 출처를 달고, 확인 안 된 것은 "가정"으로 표기.
- 요청 없는 문서 파일 생성, 사용량이 큰 작업은 사전에 묻는다.
- 실행하지 않은 명령·테스트·빌드를 성공했다고 쓰지 않는다. 무동작 컨트롤 금지(프로토타입의 미구현 버튼은 안내 피드백 필수).
## 구조
- Clean Architecture: Presentation → Application → Domain ← Infrastructure. Domain은 UI/Tauri/DOM import 금지. (`ARCHITECTURE.md`)
- 중요한 결정은 `adr/NNNN-*.md`. 기존 구조 변경은 ADR 없이 하지 않는다.
- 공개 스펙과 독자 구현만. 비공개 코드·상표·보호 자산 복제 금지.
## 코드 품질 (4단계부터)
- TypeScript strict, `any` 금지(사유 주석 시 예외), ESLint+Prettier, Rust clippy.
- 예외 대신 `Result` 타입, 조용한 예외 무시 금지, 매직 넘버는 이름 있는 상수(단위: HWPUNIT).
- 로그에 문서 내용·키 금지.
## 완료 정의 (DoD)
요구사항 구현 · 디자인 시스템 준수 · 오류 처리 · 관련 자동 테스트 통과 · 회귀 없음 · 보안 검토 · 성능 확인 · 문서 갱신 · 알려진 한계 공개.
## 문서 목록
TECH_ASSESSMENT · PRD · ARCHITECTURE · DATA_MODEL · API_SPECIFICATION · SECURITY · TEST_PLAN · IMPLEMENTATION_PLAN · DESIGN_SYSTEM · UI_COMPONENTS · RELEASE_NOTES · adr/
## 검증 한계
이 클라우드 환경은 Linux: 한컴오피스 실행·MSI 빌드 불가 → 사용자 PC/Windows CI에서 검증.
