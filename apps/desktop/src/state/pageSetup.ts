import { hwpToMm, mmToHwp, roundMm, type HwpUnit, type PageMargins } from '@kword/doc-model';
import { ok, type Result } from '@kword/shared';

export const MARGIN_FIELDS = ['top', 'bottom', 'left', 'right', 'header', 'footer', 'gutter'] as const;
export type MarginField = (typeof MARGIN_FIELDS)[number];

export const MARGIN_LABELS: Readonly<Record<MarginField, string>> = {
  top: '위쪽',
  bottom: '아래쪽',
  left: '왼쪽',
  right: '오른쪽',
  header: '머리말',
  footer: '꼬리말',
  gutter: '제본',
};

/** Largest margin accepted in one field; A3 long edge is 420 mm, so anything above is a typo. */
export const MAX_MARGIN_MM = 420;

export type MarginForm = Readonly<Record<MarginField, string>>;

export const marginsToForm = (m: PageMargins): MarginForm =>
  Object.fromEntries(MARGIN_FIELDS.map((f) => [f, String(roundMm(hwpToMm(m[f])))])) as MarginForm;

export type MarginErrors = Partial<Record<MarginField, string>>;

/** Parse the dialog fields (mm, decimal point or comma) into HWPUNIT margins, or per-field messages. */
export const parseMarginForm = (
  form: MarginForm,
): Result<PageMargins, { code: 'INVALID_ARGUMENT'; message: string; fields: MarginErrors }> => {
  const fields: MarginErrors = {};
  const values: Partial<Record<MarginField, HwpUnit>> = {};
  for (const f of MARGIN_FIELDS) {
    const text = form[f].trim().replace(',', '.');
    const mm = Number(text);
    if (text === '' || !Number.isFinite(mm)) fields[f] = '숫자를 입력하세요.';
    else if (mm < 0) fields[f] = '0 이상이어야 합니다.';
    else if (mm > MAX_MARGIN_MM) fields[f] = `${MAX_MARGIN_MM}mm 이하로 입력하세요.`;
    else values[f] = mmToHwp(mm);
  }
  const { top, bottom, left, right, header, footer, gutter } = values;
  if (
    Object.keys(fields).length > 0 ||
    top === undefined ||
    bottom === undefined ||
    left === undefined ||
    right === undefined ||
    header === undefined ||
    footer === undefined ||
    gutter === undefined
  )
    return { ok: false, error: { code: 'INVALID_ARGUMENT', message: 'invalid margin fields', fields } };
  return ok({ top, bottom, left, right, header, footer, gutter });
};
