# UI_COMPONENTS — K-Word AI v0.1 (3단계 산출물)

> 각 컴포넌트는 DESIGN_SYSTEM §7의 7가지 상태를 따른다. 캔버스의 "컴포넌트 상태" 보드가 시각 기준.
> 구현 위치(4단계 예정): `packages/ui/src/<Component>/` (React + TS + CSS Modules), 모든 동작은 `CommandRegistry.execute(id)` 호출.

## 1. 셸 컴포넌트
| 컴포넌트 | 역할 / 구조 | 접근성 | 프로토타입 동작 |
|---|---|---|---|
| `TitleBar` | 로고, `MenuBar`, 문서 제목, 저장 상태, 실행 취소/다시 실행, 찾기 입력, Claude 버튼 | `nav[aria-label=주 메뉴]` | 메뉴 열기, 실행 취소 스택, 찾기 → 좌측 찾기 탭 |
| `MenuBar` / `Menu` | 7개 메뉴, 항목 28px, 구분선, 단축키 표시 | `role=menu/menuitem`, ↑↓ Esc | 동작. 미구현 항목은 안내 토스트 |
| `Ribbon` | `RibbonTabs`(tablist) + `RibbonGroup` × n | 탭 ←→, 로빙 tabindex | 7탭 + 맥락 탭 '표 레이아웃'(표 선택 시) |
| `RibbonGroup` | 큰 버튼 열 + 작은 버튼 행(최대 3) + 그룹 이름 18px | `role=group[aria-label]` | — |
| `RibbonButton` (lg/sm/icon/toggle) | 64px 세로형 / 22px 가로형 / 아이콘 전용 | 아이콘 전용 `aria-label`, 토글 `aria-pressed` | 굵게·기울임·밑줄 등 → 선택 영역에 반영 |
| `StyleGallery` | 3×3 스타일 칩. 이름은 HWPX 샘플 기본 스타일명(바탕글·본문·개요 1~…·머리말·각주·캡션·차례 제목) | `listbox/option` | 선택 상태 변경 + 실행 취소 |
| `DocumentTabs` | 열린 문서 탭, 수정 점, 닫기, + 새 문서 | `tablist` | 전환, 닫기, 새 문서 생성, 빈 상태 |
| `NavigationPanel` | 개요(현재 위치 표시) · 쪽(썸네일) · 찾기(결과 목록) | `tablist`, 개요 항목 `aria-current` | 개요·썸네일 클릭 시 해당 위치로 스크롤, 실제 본문 검색 |
| `Workspace` | 가로 눈금자(여백 음영·표시기), 쪽 목록, 확대 | 쪽 `article[aria-label=N쪽]` | 확대 50–200%, 여백 변경 즉시 반영 |
| `DocumentPage` | A4, 머리말/꼬리말, 쪽 번호, 세로 눈금 막대 | — | 글꼴 변경, 정렬, 표 선택 |
| `PropertiesPanel` | 맥락형: 표 속성(표 선택 시) → 글자 → 문단 → 쪽 | 섹션 `h3` | 글꼴·서식·정렬 연동, 쪽 설정 열기 |
| `AssistantPanel` | 작업 칩 9개, 대화, 제안 카드, 보낼 범위, 입력 | 진행 `role=status`, 오류 `role=alert` | 예시 응답(AI 미연결 명시), 바꾸기/삽입/버리기, 중지 |
| `StatusBar` | 쪽·구역·글자 수·줄 간격·입력 모드·자동 저장·확대 | — | 글자 수 계산, 확대 슬라이더 |

## 2. 기본 컴포넌트
| 컴포넌트 | 변형 | 크기 | 비고 |
|---|---|---|---|
| `Button` | primary / secondary / ghost / danger | 30px (대화상자), 28px (패널) | 로딩 시 회전 + 동사형 문구 |
| `IconButton` / `ToggleButton` | — | 22·24·28px | `aria-pressed` |
| `TextField` / `NumberField` | 단위 라벨, 범위 검증 | 26–28px | 오류 시 err 테두리 + 메시지 |
| `Select` / `FontSelect` | 글꼴 이름을 해당 글꼴로 미리 보기 | 26px | |
| `SegmentedControl` | 정렬 4종 | 24px | `radiogroup` |
| `ColorSwatch` | 6색 + 사용자 지정 | 20px | 선택 = 포커스 링과 동일 표현 |
| `Tooltip` | 이름 + 단축키 + 설명 | 최대 240px | 0.45초 지연, 포커스에도 표시 |
| `ContextMenu` | 메뉴와 동일, 위치는 포인터 | 230px | 위험 동작 맨 아래 |
| `Dialog` | 제목 44px, 본문 16px 여백, 바닥 버튼 오른쪽 정렬 | 320–460px | `aria-modal`, Esc 취소, 포커스 가둠(4단계) |
| `Toast` | 결과 + 실행 취소 | 최대 560px | 3.2초, `aria-live=polite` |
| `InfoBar` | info / success / warning / error | 전체 폭 | 문서 상태, 닫을 때까지 유지 |
| `EmptyState` / `ProgressSteps` / `Skeleton` | — | — | 열기 단계 표시, 취소 |

## 3. 대화상자 목록 (설계 완료 → 4~6단계 구현)
| 대화상자 | 트리거 | 핵심 규칙 |
|---|---|---|
| 쪽 설정 | 쪽 탭 / 파일 메뉴 / 속성 패널 | 0~80mm 검증, 미리 보기, 적용은 실행 취소 가능 (**프로토타입에서 동작**) |
| 표 만들기 | 입력 › 표 | 격자 호버 선택 또는 숫자 입력 (**프로토타입에서 동작**: 문서에 빈 표 추가) |
| 글자 모양 / 문단 모양 | 서식 메뉴, 문맥 메뉴 | 탭(기본·확장·테두리), 미리 보기 |
| PDF로 내보내기 | 파일 메뉴 | 범위, 글꼴 포함, 책갈피 |
| 문서 복구 | 비정상 종료 후 시작 | 복구본/원본 선택 |
| 손실 저장 확인 | 저장 시 LossReport 비어 있지 않음 | 확인 체크 전 저장 비활성 (ADR 0003) |
| 닫기 전 저장 | 수정된 문서 닫기 | 저장 안 함은 왼쪽, 빨간 글자 |
| AI 첫 사용 동의 | Claude 첫 실행 | 전송 범위 선택, AI 끄기 선택지, 키 저장 위치 안내 (ADR 0005) |

## 4. 명령 ID 초안 (리본·메뉴·단축키 공통)
`file.new` Ctrl+N · `file.open` Ctrl+O · `file.save` Ctrl+S · `file.saveAs` F12 · `file.print` Ctrl+P · `edit.undo` Ctrl+Z · `edit.redo` Ctrl+Y · `edit.find` Ctrl+F · `edit.replace` Ctrl+H · `format.bold` Ctrl+B · `format.italic` Ctrl+I · `format.underline` Ctrl+U · `para.align.left|center|right` Ctrl+L/E/R · `para.align.justify` Ctrl+Shift+J · `insert.pageBreak` Ctrl+Enter · `insert.link` Ctrl+K · `ai.open` Ctrl+J · `view.zoomIn/out` Ctrl++ / Ctrl+-
(4단계에서 OS·IME 단축키 충돌 검토 후 확정)
