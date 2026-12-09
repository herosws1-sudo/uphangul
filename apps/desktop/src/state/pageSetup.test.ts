import { createEmptyDocument } from '@kword/doc-model';
import { describe, expect, it } from 'vitest';
import { marginsToForm, parseMarginForm } from './pageSetup';

const margins = () => {
  const m = createEmptyDocument().sections[0]?.page.margins;
  if (!m) throw new Error('missing section');
  return m;
};

describe('page setup form', () => {
  it('shows the HWPX sample margins in mm', () => {
    expect(marginsToForm(margins())).toMatchObject({
      left: '30',
      right: '30',
      top: '20',
      bottom: '15',
      header: '15',
    });
  });

  it('round-trips the default margins within one HWPUNIT', () => {
    const r = parseMarginForm(marginsToForm(margins()));
    expect(r.ok).toBe(true);
    if (r.ok) expect(Math.abs(r.value.left - margins().left)).toBeLessThanOrEqual(1);
  });

  it('accepts a decimal comma', () => {
    const r = parseMarginForm({ ...marginsToForm(margins()), left: '25,4' });
    expect(r.ok && r.value.left).toBe(7200);
  });

  it('reports every invalid field with a Korean message', () => {
    const r = parseMarginForm({
      ...marginsToForm(margins()),
      left: '',
      top: '-1',
      right: 'abc',
      bottom: '999',
    });
    expect(r.ok).toBe(false);
    if (!r.ok)
      expect(r.error.fields).toEqual({
        left: '숫자를 입력하세요.',
        top: '0 이상이어야 합니다.',
        right: '숫자를 입력하세요.',
        bottom: '420mm 이하로 입력하세요.',
      });
  });
});
