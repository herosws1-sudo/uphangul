# RELEASE_NOTES — K-Word AI
## [미출시]
- 2026-12-09: 기획 문서(PRD, ARCHITECTURE, DATA_MODEL, API_SPECIFICATION, SECURITY, TEST_PLAN, ADR 0001–0006) 초안. 코드·빌드 없음.
- 2026-12-09: 3단계 디자인 — 디자인 캔버스(앱 셸 작동 프로토타입, 토큰, 컴포넌트 상태, 대화상자/AI 상태), DESIGN_SYSTEM.md, UI_COMPONENTS.md. 문서 엔진·HWPX·AI 미연결.
- 2026-12-09: 4단계 1차 단위 — pnpm 모노레포(packages/shared·doc-model·app·ui, apps/desktop). 문서 모델(단위 변환, 불변 편집 연산, 보존 블록 보호, 스냅숏 실행 취소), 명령 레지스트리·단축키(충돌 검출, 한글 IME 상태에서도 물리 키로 인식), 디자인 토큰(라이트/다크)·Button/IconButton, Vite+React 셸(글자 입력, Shift+방향키 선택, 진하게·기울임·밑줄, 정렬, 실행 취소/다시 실행, 확대/축소, 다크 테마). 단위 테스트 58개, GitHub Actions CI(ubuntu/windows). 아직 없음: Tauri 데스크톱 창, HWPX 열기/저장, 쪽 나누기, Claude 연동.
