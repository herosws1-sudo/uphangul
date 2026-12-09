import { SCHEMA_VERSION } from './types';
import type { CharShapeId, KDocument, PageDef, ParaShapeId, Paragraph, ParagraphId, StyleId } from './types';
import { hwp } from './units';

/**
 * Defaults observed in an HWPX sample package (python-hwpx 7.3.1 template, version.xml:
 * application="Hancom Office Hangul"): Contents/section0.xml hp:pagePr and hp:margin,
 * Contents/header.xml charPr id=0 height=1000 and lineSpacing PERCENT 160.
 */
export const DEFAULT_PAGE: PageDef = {
  width: hwp(59528),
  height: hwp(84186),
  landscape: false,
  margins: {
    left: hwp(8504),
    right: hwp(8504),
    top: hwp(5668),
    bottom: hwp(4252),
    header: hwp(4252),
    footer: hwp(4252),
    gutter: hwp(0),
  },
};

export const DEFAULT_CHAR_SHAPE_ID = 'c0' as CharShapeId;
export const DEFAULT_PARA_SHAPE_ID = 'p0' as ParaShapeId;
/** "바탕글" is style id 0 in the sample header.xml. */
export const DEFAULT_STYLE_ID = 's0' as StyleId;

/** Serif fallback used until Hancom fonts are confirmed redistributable (docs/DESIGN_SYSTEM.md §3). */
export const DEFAULT_FONT_FACE = 'Noto Serif KR';

let paragraphCounter = 0;
/** Generates ids unique within this process; ids are not persisted to HWPX. */
export const newParagraphId = (): ParagraphId => `para-${(++paragraphCounter).toString(36)}` as ParagraphId;

export const emptyParagraph = (): Paragraph => ({
  kind: 'paragraph',
  id: newParagraphId(),
  style: DEFAULT_STYLE_ID,
  paraShape: DEFAULT_PARA_SHAPE_ID,
  pageBreakBefore: false,
  runs: [{ kind: 'text', charShape: DEFAULT_CHAR_SHAPE_ID, text: '' }],
});

export const createEmptyDocument = (): KDocument => ({
  schemaVersion: SCHEMA_VERSION,
  styles: {
    charShapes: {
      [DEFAULT_CHAR_SHAPE_ID]: {
        fontFace: DEFAULT_FONT_FACE,
        size: hwp(1000),
        bold: false,
        italic: false,
        underline: false,
        strike: false,
        color: '#000000',
      },
    },
    paraShapes: {
      [DEFAULT_PARA_SHAPE_ID]: {
        align: 'justify',
        lineSpacingPercent: 160,
        indentFirstLine: hwp(0),
        marginLeft: hwp(0),
        marginRight: hwp(0),
        spaceBefore: hwp(0),
        spaceAfter: hwp(0),
      },
    },
    styles: {
      [DEFAULT_STYLE_ID]: {
        name: '바탕글',
        paraShape: DEFAULT_PARA_SHAPE_ID,
        charShape: DEFAULT_CHAR_SHAPE_ID,
      },
    },
  },
  sections: [{ page: DEFAULT_PAGE, blocks: [emptyParagraph()] }],
});
