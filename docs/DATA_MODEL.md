# DATA_MODEL — K-Word AI v0.1 (설계안)

## 1. 원칙
- HWPX의 구조(구역 → 문단 → 런, 모양은 ID 참조)를 따르되 직렬화와 분리된 순수 모델.
- 길이 단위는 **HWPUNIT 정수** (샘플에서 A4 = 59528 × 84186 → 1/7200 inch로 환산 시 210 × 297 mm, PRD §1).
- 모든 직렬화 형식(자동 저장 스냅샷 등)에 `schemaVersion` 포함.

## 2. 문서 모델 (TypeScript 타입 초안)
```ts
type HwpUnit = number & { readonly __brand: 'HwpUnit' };
type Id<T extends string> = string & { readonly __kind: T };

interface KDocument {
  schemaVersion: 1;
  meta: { title?: string; createdAt?: string; modifiedAt?: string; sourceFormat: 'hwpx' | 'new' };
  styles: StyleSheet;              // header.xml 대응
  sections: Section[];             // section0.xml, section1.xml ...
  binData: Map<Id<'bin'>, BinaryItem>;  // BinData/
  opaque: OpaquePart[];            // 이해하지 못한 패키지 파트 (그대로 기록)
}
interface StyleSheet {
  fontFaces: FontFace[];                       // hh:fontface/hh:font
  charShapes: Map<Id<'charPr'>, CharShape>;    // hh:charPr
  paraShapes: Map<Id<'paraPr'>, ParaShape>;    // hh:paraPr
  styles: Map<Id<'style'>, NamedStyle>;        // hh:style (예: 바탕글, 본문, 개요 1~10, 머리말, 각주, 캡션 …)
  borderFills: Map<Id<'borderFill'>, BorderFill>;
}
interface Section {
  page: PageDef;                   // hp:secPr/hp:pagePr
  columns: ColumnDef;              // hp:colPr
  headers: HeaderFooter[]; footers: HeaderFooter[];
  blocks: Block[];
}
interface PageDef { width: HwpUnit; height: HwpUnit; landscape: boolean;
  margin: { left; right; top; bottom; header; footer; gutter: HwpUnit } }
type Block = Paragraph | Table | OpaqueBlock;
interface Paragraph { kind: 'p'; id: Id<'p'>; paraShape: Id<'paraPr'>; style: Id<'style'>;
  pageBreakBefore: boolean; runs: Inline[] }
type Inline = TextRun | InlineObject | FieldRun | OpaqueInline;
interface TextRun { kind: 'text'; charShape: Id<'charPr'>; text: string }
interface Table { kind: 'table'; id: Id<'tbl'>; rows: TableRow[]; colWidths: HwpUnit[];
  borderFill: Id<'borderFill'>; repeatHeaderRows: number }
interface TableCell { rowSpan: number; colSpan: number; blocks: Block[]; borderFill: Id<'borderFill'> }
interface InlineObject { kind: 'picture' | 'shape' | 'equation'; bin?: Id<'bin'>;
  size: { w: HwpUnit; h: HwpUnit }; placement: 'inline' | 'float'; wrap?: WrapMode }
interface OpaqueBlock { kind: 'opaque'; ns: string; rawXml: string; reason: string }
```
`CharShape`, `ParaShape` 필드(글꼴, 크기, 장평, 자간, 정렬, 줄 간격 %, 여백 등)는 header.xml 실제 속성을 확인하며 구현 단계에서 확정한다. 샘플 확인 값: 기본 `charPr` height=1000(10pt), 기본 줄 간격 `lineSpacing type="PERCENT" value="160"`, 기본 글꼴 `함초롬돋움`/`함초롬바탕`.

## 3. 편집 모델
- `Position { blockPath: number[]; offset: number }`, `Selection { anchor; head }`
- `Step`(원자 변경) → `Transaction`(Step 묶음 + 선택 변화) → 실행취소 스택은 Transaction 역연산 보관.
- AI 제안 수락 = Transaction 1개.

## 4. 레이아웃 결과 모델
`PageTree { pages: Page[] }`, `Page { index; section; boxes: LayoutBox[] }`, `LineBox { paragraphId; startOffset; endOffset; x; y; height }`. 문단 단위 캐시 키 = (문단 내용 해시, 문단 모양, 사용 가능 폭).

## 5. 로컬 DB (SQLite) 스키마 초안
```sql
CREATE TABLE schema_migrations (version INTEGER PRIMARY KEY, applied_at TEXT NOT NULL);
CREATE TABLE documents (id TEXT PRIMARY KEY, path TEXT UNIQUE, title TEXT, last_opened_at TEXT);
CREATE INDEX idx_documents_last_opened ON documents(last_opened_at DESC);
CREATE TABLE snapshots (id INTEGER PRIMARY KEY, document_id TEXT NOT NULL REFERENCES documents(id),
  kind TEXT CHECK(kind IN ('autosave','version')) NOT NULL, schema_version INTEGER NOT NULL,
  created_at TEXT NOT NULL, label TEXT, blob_path TEXT NOT NULL, sha256 TEXT NOT NULL);
CREATE INDEX idx_snapshots_doc_time ON snapshots(document_id, created_at DESC);
CREATE TABLE settings (key TEXT PRIMARY KEY, value_json TEXT NOT NULL);
CREATE TABLE ai_usage (id INTEGER PRIMARY KEY, at TEXT NOT NULL, provider TEXT, model TEXT,
  input_tokens INTEGER, output_tokens INTEGER, action TEXT);   -- 문서 내용은 저장하지 않음
```

## 6. 구현 반영 (5단계, 2026-12-09)
- `Paragraph.controls?: string[]` — 텍스트 앞 컨트롤 run의 원본 XML(구역 정의 등). 문단을 나누면 앞 문단에 남고, 이 문단이 병합으로 사라지는 삭제는 `LOSSY_SAVE_BLOCKED`로 막는다.
- `OpaqueBlock.previewText` — 보존 개체 안의 글(읽기 전용 표시용).
- 모양 id는 HWPX id에서 만든다: 글자 `c<n>`, 문단 `p<n>`, 스타일 `s<n>`. 원본 패키지(`HwpxSource`)는 문서 모델 밖, 탭 상태에 둔다.
