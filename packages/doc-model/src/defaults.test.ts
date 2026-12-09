import { describe, expect, it } from 'vitest';
import {
  createEmptyDocument,
  DEFAULT_CHAR_SHAPE_ID,
  DEFAULT_PARA_SHAPE_ID,
  DEFAULT_STYLE_ID,
} from './defaults';
import { SCHEMA_VERSION } from './types';

describe('createEmptyDocument', () => {
  it('creates one A4 section with one empty paragraph', () => {
    const doc = createEmptyDocument();
    expect(doc.schemaVersion).toBe(SCHEMA_VERSION);
    expect(doc.sections).toHaveLength(1);
    const section = doc.sections[0];
    expect(section?.page.width).toBe(59528);
    expect(section?.blocks).toHaveLength(1);
    expect(section?.blocks[0]).toMatchObject({ kind: 'paragraph', style: DEFAULT_STYLE_ID });
  });

  it('uses the sample defaults: 10pt text, 160% line spacing, style 바탕글', () => {
    const doc = createEmptyDocument();
    expect(doc.styles.charShapes[DEFAULT_CHAR_SHAPE_ID]?.size).toBe(1000);
    expect(doc.styles.paraShapes[DEFAULT_PARA_SHAPE_ID]?.lineSpacingPercent).toBe(160);
    expect(doc.styles.styles[DEFAULT_STYLE_ID]?.name).toBe('바탕글');
  });

  it('gives every paragraph a distinct id', () => {
    const a = createEmptyDocument().sections[0]?.blocks[0]?.id;
    const b = createEmptyDocument().sections[0]?.blocks[0]?.id;
    expect(a).not.toBe(b);
  });
});
