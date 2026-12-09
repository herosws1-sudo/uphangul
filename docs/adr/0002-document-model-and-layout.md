# ADR 0002 — 자체 문서 모델 + 자체 쪽 레이아웃 엔진
- 상태: 제안됨 · 구현 언어는 5단계 스파이크 후 확정
## 맥락
요청서: "리치텍스트 편집기는 자동으로 전문 쪽 레이아웃 엔진이 되지 않는다." HWPX는 구역·쪽 정의·글자/문단 모양 ID 참조 구조. Tiptap Pages는 유료·Beta이며 분할 불가 대형 블록의 무한 루프를 hard limit로 명시 ([문서](https://tiptap.dev/docs/pages/getting-started/overview)).
## 결정
1. HWPX 개념에 맞춘 자체 문서 모델(`DATA_MODEL.md`)을 Domain 계층에 둔다.
2. 레이아웃은 순수 함수형 엔진: `layout(document, fontMetrics) → PageTree`. 증분 재계산 지원.
3. 화면은 PageTree를 DOM으로 그리고, 입력은 숨은 입력 프록시(IME 처리)로 받는다.
4. ProseMirror/Tiptap은 편집 엔진 기반으로 쓰지 않는다. (선택·트랜잭션 개념은 참고)
## 스파이크 판단 기준 (5단계 초반)
- 후보 A: TypeScript 레이아웃 엔진 / 후보 B: rhwp(MIT, Rust/WASM) 기반 또는 참고 구현
- 측정: (a) 50쪽 증분 레이아웃 시간 (b) 표 분할 정확도 (c) IME 안정성 (d) HWPX 왕복 보존율
## 결과
초기 구현량이 크다(위험 R1). 대신 쪽 단위 정확도·HWPX 충실도를 직접 통제할 수 있다.
