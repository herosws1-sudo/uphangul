import type { HwpUnit } from './units';

/** Bumped whenever the serialized shape of KDocument changes (autosave snapshots carry it). */
export const SCHEMA_VERSION = 1 as const;

export type CharShapeId = string & { readonly __kind: 'charShape' };
export type ParaShapeId = string & { readonly __kind: 'paraShape' };
export type StyleId = string & { readonly __kind: 'style' };
export type ParagraphId = string & { readonly __kind: 'paragraph' };

export type Alignment = 'left' | 'center' | 'right' | 'justify';

export interface CharShape {
  readonly fontFace: string;
  readonly size: HwpUnit;
  readonly bold: boolean;
  readonly italic: boolean;
  readonly underline: boolean;
  readonly strike: boolean;
  /** #RRGGBB */
  readonly color: string;
}

export interface ParaShape {
  readonly align: Alignment;
  /** Percentage line spacing, as HWPX `lineSpacing type="PERCENT"`. */
  readonly lineSpacingPercent: number;
  readonly indentFirstLine: HwpUnit;
  readonly marginLeft: HwpUnit;
  readonly marginRight: HwpUnit;
  readonly spaceBefore: HwpUnit;
  readonly spaceAfter: HwpUnit;
}

export interface NamedStyle {
  readonly name: string;
  readonly paraShape: ParaShapeId;
  readonly charShape: CharShapeId;
}

export interface StyleSheet {
  readonly charShapes: Readonly<Record<CharShapeId, CharShape>>;
  readonly paraShapes: Readonly<Record<ParaShapeId, ParaShape>>;
  readonly styles: Readonly<Record<StyleId, NamedStyle>>;
}

export interface PageMargins {
  readonly left: HwpUnit;
  readonly right: HwpUnit;
  readonly top: HwpUnit;
  readonly bottom: HwpUnit;
  readonly header: HwpUnit;
  readonly footer: HwpUnit;
  readonly gutter: HwpUnit;
}

export interface PageDef {
  readonly width: HwpUnit;
  readonly height: HwpUnit;
  readonly landscape: boolean;
  readonly margins: PageMargins;
}

export interface TextRun {
  readonly kind: 'text';
  readonly charShape: CharShapeId;
  readonly text: string;
}

export interface Paragraph {
  readonly kind: 'paragraph';
  readonly id: ParagraphId;
  readonly style: StyleId;
  readonly paraShape: ParaShapeId;
  readonly pageBreakBefore: boolean;
  readonly runs: readonly TextRun[];
  /**
   * Controls the model does not edit but must keep, such as a section definition or column setting
   * stored in runs before the text (raw HWPX `hp:run` XML, ADR 0003). They stay with this paragraph.
   */
  readonly controls?: readonly string[];
}

/** Content the model does not understand yet, preserved verbatim for lossless saving (ADR 0003). */
export interface OpaqueBlock {
  readonly kind: 'opaque';
  readonly id: ParagraphId;
  readonly rawXml: string;
  readonly reason: string;
  /** Plain text inside the preserved content, shown read-only so the user still sees it. */
  readonly previewText: string;
}

export type Block = Paragraph | OpaqueBlock;

export interface Section {
  readonly page: PageDef;
  readonly blocks: readonly Block[];
}

export interface KDocument {
  readonly schemaVersion: typeof SCHEMA_VERSION;
  readonly styles: StyleSheet;
  readonly sections: readonly Section[];
}

/** A caret position: character offset inside one paragraph. */
export interface Position {
  readonly section: number;
  readonly block: number;
  readonly offset: number;
}

export interface Selection {
  readonly anchor: Position;
  readonly head: Position;
}
