# K-Word AI — 기술 평가서 (1단계: 저장소·환경 분석)

> 작성 2026-12-09 · 근거가 있는 사실은 출처를 달고, 나머지는 "가정"으로 표기

## 1. 저장소 현황
| 항목 | 결과 | 근거 |
|---|---|---|
| Git 저장소 | `herosws1-sudo/uphangul` 연결됨 (2026-12-09), **커밋 없는 빈 저장소** | 2026-12-09 클론 결과: "cloned an empty repository" |
| 기존 코드·의존성 | 없음 (그린필드) | 위와 동일 |
| 기존 산출물 | 기획 문서 초안(`docs/`) | 이 폴더 |
| 기술 부채 | 아직 없음. 단, 코드 없이 문서만 앞서 나가는 "문서 부채" 위험 → 구현 시 문서를 코드와 함께 갱신 | — |

**필요 조치**: 4단계 시작 시 이 저장소에 초기 구조(monorepo, CI)를 올린다. 커밋·푸시·PR은 사용자 승인 후 진행.

## 2. 실행 환경의 한계 (검증 가능 범위)
| 항목 | 상태 |
|---|---|
| 클라우드 작업 환경 | Linux 컨테이너. Windows 빌드(MSI)·한컴오피스 실행 불가 |
| MSI 빌드 | WiX는 Windows에서만 동작 → Windows CI 러너 필요 ([Tauri 문서](https://v2.tauri.app/distribute/windows-installer/)) |
| NSIS 설치 파일 | Linux에서 교차 빌드 가능하나 "덜 테스트됨, 최후 수단"으로 문서화 (같은 문서) |
| 한컴오피스에서 열림 확인 | 사용자 PC 또는 Windows 테스트 장비에서 수동/반자동 검증 필요 |
| 사용자 PC 연결 | 이 스레드에 사용자 기기 폴더 도구 연결됨 → 추후 수동 검증 파일 전달에 활용 가능 |

## 3. 외부 기술 현황 (확인된 사실)
- **HWPX**: OWPML(KS X 6101) 기반 XML 형식. 한컴은 2026-11-24 한글 기본 저장 형식을 HWPX로 전환 발표 ([Digital Today](https://www.digitaltoday.co.kr/en/view/129802/hancom-to-switch-hangul-default-save-format-to-hwpx)).
- **패키지 구조**: python-hwpx 7.3.1이 만든 샘플을 직접 열어 확인 (PRD §1 표).
- **rhwp**: MIT, Rust/WASM, HWP·HWPX 파싱·렌더·편집, v1.0 이전 초기 단계를 스스로 명시 ([GitHub](https://github.com/edwardkim/rhwp)).
- **python-hwpx**: Apache-2.0, Alpha. README에 자체 측정 수치(한컴에서 476/476 열림, 렌더 검증 416/476)가 있으나 독립 검증된 값은 아님 ([GitHub](https://github.com/airmang/python-hwpx)).
- **HwpForge**(Rust): HWPX 디코드·인코드·왕복 편집 제공 ([문서](https://ai-scream.ai/HwpForge/guide/hwpx-codec.html)).
- **Tiptap Pages**: 유료 Pro, Beta, 한 쪽보다 큰 분할 불가 블록에서 무한 레이아웃 루프를 "hard limit"으로 명시 ([문서](https://tiptap.dev/docs/pages/getting-started/overview)).
- **Tauri 2 Windows**: MSI(WiX v3)·NSIS 지원. Windows 10(2018년 4월 이후)·11은 WebView2 런타임 내장 (Tauri 문서).

## 4. 주요 위험 (심각도 순)
| # | 위험 | 심각도 | 대응 |
|---|---|---|---|
| R1 | 쪽 레이아웃 엔진 자체 구현의 난이도 (표 분할, 개체 배치, 한글 줄바꿈) | 치명 | 5단계 초반 스파이크, 범위를 MVP 요소로 한정, 성능 예산 측정 |
| R2 | HWPX 왕복 충실도 (미지원 요소 손실) | 치명 | OpaqueNode 보존, 손실 저장 차단, 서식 충실도 측정 코퍼스 |
| R3 | 공개 스펙 접근성: KS X 6101 원문은 유료 표준 문서일 수 있음 (확인 필요) | 높음 | 한컴 공개 자료·실제 샘플 분석·오픈소스 구현 참고. 비공개 구현 복제 금지 |
| R4 | 한컴 렌더링과 시각 차이 (함초롬 글꼴은 한컴 글꼴로, 재배포 조건 확인 필요) | 높음 | 글꼴 대체표 + 사용자 설치 글꼴 사용, 차이 허용 기준 정의 |
| R5 | IME(한글 조합) + 커스텀 레이아웃 입력 처리 | 높음 | 4단계에서 IME 프록시 조기 검증 |
| R6 | 문서 내 프롬프트 인젝션 → AI 오작동 | 중 | 신뢰 지시/비신뢰 문서 분리, 미리보기·수락 필수 |
| R7 | 악성 HWPX (ZIP 폭탄, 경로 조작, XXE) | 중 | SECURITY.md 체크리스트 |
| R8 | 범위: 14개 모듈 전체를 상용 수준으로 구현하는 것은 대규모 장기 작업 | 높음 | 단계별 출시 범위(MVP→v1) 명확화 |

## 5. 결론 및 권고
1. 그린필드이므로 아키텍처를 먼저 고정하고(ADR 0001~0006), 엔진 선택은 근거 측정 후 결정.
2. **MVP 정의**: 셸 + 문단/글자 서식 + 표(기본) + 그림(인라인) + 쪽 설정 + HWPX 열기/저장(지원 범위) + PDF + AI 미리보기/수락. 수식·도형·HWP 바이너리·플러그인은 v1 이후.
3. 3단계(디자인 시스템·프로토타입)는 위험과 독립적이므로 바로 진행.
