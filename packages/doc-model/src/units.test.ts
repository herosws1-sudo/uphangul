import { describe, expect, it } from 'vitest';
import { hwp, hwpToMm, hwpToPt, hwpToPx, mmToHwp, ptToHwp, roundMm } from './units';

describe('units', () => {
  it('maps the HWPX A4 sample size to 210 × 297 mm', () => {
    expect(roundMm(hwpToMm(hwp(59528)))).toBe(210);
    expect(roundMm(hwpToMm(hwp(84186)))).toBe(297);
  });

  it('treats charPr height 1000 as 10pt', () => {
    expect(hwpToPt(hwp(1000))).toBe(10);
    expect(ptToHwp(10)).toBe(1000);
  });

  it('round-trips millimetres within one HWPUNIT', () => {
    expect(Math.abs(mmToHwp(30) - 8504)).toBeLessThanOrEqual(1);
  });

  it('converts to CSS pixels at 96 px per inch, scaled by zoom', () => {
    expect(hwpToPx(hwp(7200))).toBe(96);
    expect(hwpToPx(hwp(7200), 1.5)).toBe(144);
  });
});
