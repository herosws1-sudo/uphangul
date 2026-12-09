# ADR 0003 — HWPX 코덱: 독자 구현 + 미지원 요소 보존
- 상태: 채택 (5단계 1차 구현, 2026-12-09)
## 결정
- ZIP+XML 패키지를 직접 파싱/생성한다. 구조는 실제 샘플 분석(`PRD.md` §1)과 공개 자료 기반. 비공개 구현 복제 금지.
- 매핑하지 못한 XML은 `OpaqueNode{ns, raw}`로 보존해 저장 시 원위치에 기록.
- 보존 불가능한 편집(예: 미지원 개체를 포함한 문단 삭제 후 구조 변경)이 있으면 저장 전 경고, 사용자가 "손실 감수"를 선택하지 않으면 저장 차단.
- 검증기: 저장 직후 다시 decode → 모델 비교(왕복 테스트를 런타임에도 축약 실행).
## 참고 구현 (코드 복사가 아닌 동작 비교용)
python-hwpx(Apache-2.0), rhwp(MIT), HwpForge. 라이선스가 허용하는 범위에서만 참고하고, 코드를 가져올 경우 고지 의무를 따른다.
## 구현 결과 (5단계 1차)
- 위치: `packages/hwpx` (TypeScript, fflate·@xmldom/xmldom, 둘 다 MIT).
- 읽기: `content.hpf` spine 순서로 구역을 읽는다. 문단은 텍스트 run만 있으면 편집 가능, 텍스트 앞의 컨트롤 run(`hp:secPr`, `hp:ctrl`)은 문단의 `controls`(원본 XML)로 보존, 그 밖(표·그림·탭·줄 바꿈 등)이 섞인 문단은 `OpaqueBlock`(원본 XML + 미리보기 텍스트)으로 읽기 전용 보존.
- 쓰기: 원본 패키지의 모든 항목을 그대로 두고 `header.xml`·`sectionN.xml`·`Preview/PrvText.txt`만 다시 쓴다. 바뀌지 않은 글자/문단 모양은 원본 XML을 건드리지 않고, 새 모양은 가장 비슷한 기존 항목을 복제해 덧붙인다(`itemCnt` 갱신). `mimetype`은 첫 항목·무압축.
- 새 문서: python-hwpx 7.3.1의 `Skeleton.hwpx`(Apache-2.0, `third_party/python-hwpx`)를 템플릿으로 사용.
- 검증: 단위 테스트(왕복·편집·보안) + CI에서 python-hwpx의 `hwpx-validate-package`·`hwpx-validate`(OWPML 스키마)와 텍스트·표 재확인.
- **가정(사용자 PC에서 확인 필요)**: `hp:linesegarray`(줄 배치 캐시)를 쓰지 않아도 한컴오피스가 다시 계산한다. 모든 `hp:p`의 `id`를 `0`으로 쓴다(Skeleton과 동일).
- 한계: 표·그림 편집, 구역 추가/삭제, 보존 개체 안에 구역 정의가 있는 경우의 쪽 설정 변경은 아직 불가(저장 시 오류로 알림).
