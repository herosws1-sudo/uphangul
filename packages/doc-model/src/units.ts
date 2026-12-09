/**
 * Length units.
 *
 * HWPUNIT: 1/7200 inch. Verified against a real HWPX sample (python-hwpx 7.3.1 template whose
 * version.xml names Hancom Office Hangul): A4 is stored as width=59528 height=84186, which is
 * 210.0 × 297.0 mm at 7200 units per inch, and the default character height 1000 equals 10pt.
 */
export type HwpUnit = number & { readonly __unit: 'HwpUnit' };

export const HWPUNIT_PER_INCH = 7200;
export const MM_PER_INCH = 25.4;
export const PT_PER_INCH = 72;
/** CSS reference pixel density. */
export const CSS_PX_PER_INCH = 96;

export const hwp = (value: number): HwpUnit => Math.round(value) as HwpUnit;

export const mmToHwp = (mm: number): HwpUnit => hwp((mm / MM_PER_INCH) * HWPUNIT_PER_INCH);
export const hwpToMm = (value: HwpUnit): number => (value / HWPUNIT_PER_INCH) * MM_PER_INCH;
export const ptToHwp = (pt: number): HwpUnit => hwp((pt / PT_PER_INCH) * HWPUNIT_PER_INCH);
export const hwpToPt = (value: HwpUnit): number => (value / HWPUNIT_PER_INCH) * PT_PER_INCH;
export const hwpToPx = (value: HwpUnit, zoom = 1): number =>
  (value / HWPUNIT_PER_INCH) * CSS_PX_PER_INCH * zoom;

/** Round a length in mm to one decimal place for display. */
export const roundMm = (mm: number): number => Math.round(mm * 10) / 10;
