import {
  PDFDocument,
  PDFName,
  PDFRef,
  PDFStream,
  PDFTextField,
  TextRenderingMode,
  rgb,
  adjustDimsForRotation,
  beginMarkedContent,
  beginText,
  endMarkedContent,
  endText,
  moveText,
  popGraphicsState,
  pushGraphicsState,
  reduceRotation,
  rotateInPlace,
  setFillingRgbColor,
  setFontAndSize,
  setLineWidth,
  setStrokingRgbColor,
  setTextRenderingMode,
  showText,
  type AppearanceProviderFor,
  type PDFFont,
  type PDFForm,
  type PDFPage,
  type PDFImage,
} from 'pdf-lib';
import fontkit from '@pdf-lib/fontkit';
import contractTemplateUrl from '../../assets/contract-template.pdf';
import notoSansArabicUrl from '../../assets/NotoSansArabic.ttf';
import type { HrEmployee } from '../types/hrApi';
import { nationalityAr } from '../data/nameData';

// The template PDF already has real fillable form fields (verified by
// rendering it with debug markers and checking where each one lands) —
// setting values on those is far more reliable than drawing text at
// hardcoded X/Y coordinates. The field names below are Adobe Acrobat's
// auto-generated ones (meaningless on their own: "fill_6", "Second Mr_3"),
// confirmed one at a time against the rendered page.
//
// NOTE: every field filled here was confirmed by matching its widget rect
// (pdf-lib) against the template's printed text positions (pdfjs text
// content). The Arabic name's continuation field ("fill_4#1_…") and the PO
// Box fields remain intentionally unused.

// Smallest size a long value is shrunk to (see fitFontSize below).
const FIELD_MIN_FONT_SIZE = 6;

function formatDateEn(iso: string): string {
  return new Date(iso).toLocaleDateString('en-GB'); // DD/MM/YYYY
}

// Page 1's "It is on {day} corresponding to {date}, in Doha..." line wants
// the day name (e.g. "Monday"), not another date — confirmed by stamping
// 'on'/'Date 12' (English) and 'fill_2'/'Date 11' (Arabic mirror) and
// rendering the page: the day-name blank comes first on both sides, the
// date blank second.
const DAY_NAMES_EN = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const DAY_NAMES_AR = ['الأحد', 'الإثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];

function dayNameEn(date: Date): string {
  return DAY_NAMES_EN[date.getDay()];
}

function dayNameAr(date: Date): string {
  return DAY_NAMES_AR[date.getDay()];
}

function formatCurrency(amount: number): string {
  return amount.toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 2 });
}

// The "Second: Works and Tasks" department blank is immediately followed by
// a literal printed "Department"/"إدارة" in the template — department names
// in this system already include that word (e.g. "Operation Department",
// "إدارة العمليات"), so filling the blank unmodified doubles it (confirmed
// by rendering: "...at the Operation Department **Department** (as
// prescribed...)"). Strip it off for just this one blank.
function stripDepartmentSuffixEn(name: string | null | undefined): string | null | undefined {
  const stripped = name?.replace(/\s*Department\s*$/i, '').trim();
  return stripped || name;
}

function stripDepartmentSuffixAr(name: string | null | undefined): string | null | undefined {
  const stripped = name?.replace(/^\s*إدارة\s*/, '').trim();
  return stripped || name;
}

// Largest size a value is drawn at before shrinking to fit its field.
const FIELD_MAX_FONT_SIZE = 10;
const FIELD_PADDING = 2;
// Fields narrower than this (month counts) are centred instead of aligned.
const NARROW_FIELD_WIDTH = 40;
const ARABIC_RE = /[\u0600-\u06FF]/;

/** Largest font size (from FIELD_MAX_FONT_SIZE down to a floor) at which the
 * text fits the field width minus a small inner padding. */
function fitFontSize(font: PDFFont, text: string, width: number): number {
  let size = FIELD_MAX_FONT_SIZE;
  const maxWidth = Math.max(width - 4, 0);
  while (size > FIELD_MIN_FONT_SIZE && font.widthOfTextAtSize(text, size) > maxWidth) {
    size -= 0.5;
  }
  return size;
}

/** Appearance for single-line contract fields. pdf-lib's default centres the
 * text using the font's full line height (Noto Sans Arabic is ~2 em tall),
 * which pushes the baseline below the template's 11-17pt boxes and clips it.
 * This centres on cap height with no clip rectangle, aligns Arabic right and
 * everything else left, and fakes bold with a fill+stroke render mode. */
const contractTextAppearanceProvider: AppearanceProviderFor<PDFTextField> = (field, widget, font) => {
  const text = field.getText() ?? '';
  const rotation = reduceRotation(widget.getAppearanceCharacteristics()?.getRotation());
  const { width, height } = adjustDimsForRotation(widget.getRectangle(), rotation);
  const rotate = rotateInPlace({ ...widget.getRectangle(), rotation });

  const size = fitFontSize(font, text, width);
  const textWidth = font.widthOfTextAtSize(text, size);
  const baseline = Math.max(2, (height - 0.72 * size) / 2);

  let x = FIELD_PADDING;
  if (width < NARROW_FIELD_WIDTH) x = (width - textWidth) / 2;
  else if (ARABIC_RE.test(text)) x = width - FIELD_PADDING - textWidth;

  return [
    ...rotate,
    beginMarkedContent('Tx'),
    pushGraphicsState(),
    beginText(),
    setFontAndSize(font.name, size),
    setTextRenderingMode(TextRenderingMode.FillAndOutline),
    setLineWidth(size * 0.035),
    setFillingRgbColor(0, 0, 0),
    setStrokingRgbColor(0, 0, 0),
    moveText(x, baseline),
    showText(font.encodeText(text)),
    endText(),
    popGraphicsState(),
    endMarkedContent(),
  ];
};

/** Redraws every filled single-line text field with the contract provider
 * (also fixing contracts saved with the old appearance), then lets pdf-lib's
 * default handle whatever else is dirty (multiline / combed fields). */
function refreshFieldAppearances(form: PDFForm, font: PDFFont) {
  for (const field of form.getFields()) {
    if (!(field instanceof PDFTextField)) continue;
    if (field.isMultiline() || field.isCombed()) continue;
    const text = field.getText();
    if (!text) continue;
    const rect = field.acroField.getWidgets()[0]?.getRectangle();
    if (rect) field.setFontSize(fitFontSize(font, text, rect.width));
    field.updateAppearances(font, contractTextAppearanceProvider);
  }
  form.updateFieldAppearances(font);
}

/** Flattens the form into page content once it's final (signed), so values
 * print as shown, viewers draw no highlight boxes and nobody can retype them. */
function flattenForm(form: PDFForm, font: PDFFont) {
  if (form.getFields().length === 0) return;
  refreshFieldAppearances(form, font);
  // Empty fields can still carry stale template appearance streams (page
  // 12's Arabic tasks field holds leftover, malformed text with no value
  // behind it — flattened as-is it renders as giant glyphs). Redraw every
  // empty text field as blank before it becomes permanent page content.
  for (const field of form.getFields()) {
    if (field instanceof PDFTextField && !field.getText()) field.updateAppearances(font);
  }
  ensureAppearanceStreamsAreForms(form);
  form.flatten({ updateFieldAppearances: false });
  pruneDanglingAnnots(form.doc);
}

// The template's page-12 Arabic "Contracted services and tasks" field ships
// with a pre-filled appearance stream that has no /Subtype. As a widget
// appearance viewers tolerate that, but once flatten turns it into a page
// XObject a strict reader (e.g. PDFium in Chrome/Edge) may skip it and the
// printed Arabic text would vanish — so mark any such stream as a Form.
function ensureAppearanceStreamsAreForms(form: PDFForm) {
  const { context } = form.doc;
  for (const field of form.getFields()) {
    for (const widget of field.acroField.getWidgets()) {
      const normal = widget.getNormalAppearance();
      const stream = normal instanceof PDFRef ? context.lookup(normal) : undefined;
      if (stream instanceof PDFStream && !stream.dict.has(PDFName.of('Subtype'))) {
        stream.dict.set(PDFName.of('Type'), PDFName.of('XObject'));
        stream.dict.set(PDFName.of('Subtype'), PDFName.of('Form'));
      }
    }
  }
}

// pdf-lib's flatten deletes each widget object but leaves some of their
// references behind in the pages' /Annots arrays (confirmed on this
// template: every page with fields kept refs to deleted objects). Viewers
// mostly tolerate that, but it's a malformed PDF — drop any ref that no
// longer resolves.
function pruneDanglingAnnots(doc: PDFDocument) {
  for (const page of doc.getPages()) {
    const annots = page.node.Annots();
    if (!annots) continue;
    for (let i = annots.size() - 1; i >= 0; i--) {
      const entry = annots.get(i);
      if (entry instanceof PDFRef && !doc.context.lookup(entry)) annots.remove(i);
    }
  }
}

/** Sets a text field's value; the font size is fitted to the field width when
 * its appearance is generated (see refreshFieldAppearances). */
function setFieldFitted(form: PDFForm, _font: PDFFont, name: string, value: string | null | undefined) {
  if (!value) return;
  try {
    form.getTextField(name).setText(value);
  } catch {
    // Field missing or not a text field — skip rather than throw, so one
    // bad name doesn't break the whole fill.
  }
}

// Page 3, "Third: The Contract Term and Enforceability" — confirmed by
// stamping each candidate field with its own name and rendering the page:
// English reads "...set as of {Date 20} until {Date 21}", the Arabic mirror
// (read right-to-left) is "...في تاريخ {Date 19} وحتى تاريخ {Date 18}". The
// month-count fields are oddly named by the original PDF conversion tool —
// "until" is actually the English numeral blank ("( until ) ......... calendar
// months"), not a date field at all; its spelled-out words blank is fill_3_2.
// The Arabic line "( ...... ) / ........ أشهر ميلادية" is the reverse: the
// bracket numeral is fill_1_3__1 and the slot after the "/" (words) is
// fill_1_3. Page 11's "Date of commencement of providing the
// contracted services" row also gets the Start Date — its English field is
// misleadingly named "Times of providing the services" (like "until"),
// confirmed by widget position.
const CONTRACT_DATE_FIELD_NAMES = {
  startDateEn: 'Date 20',
  endDateEn: 'Date 21',
  startDateAr: 'Date 19',
  endDateAr: 'Date 18',
  monthsEn: 'until',
  monthsAr: 'fill_1_3__1',
  monthsWordsEn: 'fill_3_2',
  monthsWordsAr: 'fill_1_3',
  commencementEn: 'Times of providing the services',
  commencementAr: 'fill_7_3',
} as const;

// Page 3, "Fourth: The Value of Services" — confirmed the same way as the
// date fields above: English reads "...a Total amount of {total} QR (Only
// {spelled-out} Qatari Riyals) to be paid on a monthly basis at an amount of
// (QR {monthly})...", Arabic mirrors the same structure. The spelled-out
// blanks are the long dotted lines: "Total amount of" (after "QR (Only") in
// English and fill_8_3 (inside "(فقط … ريال قطري لا غير)") in Arabic.
const VALUE_OF_SERVICES_FIELD_NAMES = {
  totalEn: 'Total amount of_8',
  totalAr: 'fill_6_3',
  totalWordsEn: 'Total amount of',
  totalWordsAr: 'fill_8_3',
  monthlyEn: 'Qatari Riyals to be paid on a monthly basis at an',
  monthlyAr: 'fill_6_333',
} as const;

const MS_PER_DAY = 24 * 60 * 60 * 1000;

// Start date shifted by k calendar months, clamped to the target month's last
// day (31 Jan + 1 month = 28/29 Feb, never 2/3 Mar).
function addMonthsClamped(start: Date, k: number): Date {
  const y = start.getUTCFullYear();
  const m = start.getUTCMonth() + k;
  const lastDay = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  return new Date(Date.UTC(y, m, Math.min(start.getUTCDate(), lastDay)));
}

// The end date is inclusive (1 Jan – 30 Jun is 6 months, 1 Nov – 31 Dec is 2,
// 1 Dec – 10 Jan is 1 month + 10 days), so count whole monthly anniversaries
// of the start up to the day after it; whatever is left over is days. Dates
// are parsed as UTC so the 'YYYY-MM-DD' inputs don't drift with the local
// timezone.
function contractTerm(startIso: string, endIso: string): { months: number; days: number } {
  const start = new Date(startIso);
  const endExclusive = new Date(endIso);
  endExclusive.setUTCDate(endExclusive.getUTCDate() + 1);

  let months = 0;
  while (addMonthsClamped(start, months + 1).getTime() <= endExclusive.getTime()) months++;
  const days = Math.round((endExclusive.getTime() - addMonthsClamped(start, months).getTime()) / MS_PER_DAY);
  return { months, days: Math.max(days, 0) };
}

const EN_ONES = [
  'zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven',
  'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen',
];
const EN_TENS = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];

function belowThousandEn(n: number): string {
  const parts: string[] = [];
  const h = Math.floor(n / 100);
  const r = n % 100;
  if (h) parts.push(`${EN_ONES[h]} hundred`);
  if (r) {
    if (r < 20) parts.push(EN_ONES[r]);
    else parts.push(r % 10 ? `${EN_TENS[Math.floor(r / 10)]}-${EN_ONES[r % 10]}` : EN_TENS[Math.floor(r / 10)]);
  }
  return parts.join(' ');
}

/** Spelled-out integer (0..999,999,999) for the contract's "Only ... Qatari
 * Riyals" / "calendar months" blanks — lowercase, no "and" (record style). */
function numberToWordsEn(n: number): string {
  if (n === 0) return EN_ONES[0];
  const parts: string[] = [];
  const millions = Math.floor(n / 1_000_000);
  const thousands = Math.floor(n / 1000) % 1000;
  const rest = n % 1000;
  if (millions) parts.push(`${belowThousandEn(millions)} million`);
  if (thousands) parts.push(`${belowThousandEn(thousands)} thousand`);
  if (rest) parts.push(belowThousandEn(rest));
  return parts.join(' ');
}

const AR_ONES = ['', 'واحد', 'اثنان', 'ثلاثة', 'أربعة', 'خمسة', 'ستة', 'سبعة', 'ثمانية', 'تسعة'];
const AR_TENS = ['', '', 'عشرون', 'ثلاثون', 'أربعون', 'خمسون', 'ستون', 'سبعون', 'ثمانون', 'تسعون'];
const AR_HUNDREDS = [
  '', 'مائة', 'مائتان', 'ثلاثمائة', 'أربعمائة', 'خمسمائة', 'ستمائة', 'سبعمائة', 'ثمانمائة', 'تسعمائة',
];

function belowThousandAr(n: number): string {
  const parts: string[] = [];
  const h = Math.floor(n / 100);
  const r = n % 100;
  if (h) parts.push(AR_HUNDREDS[h]);
  if (r) {
    if (r < 10) parts.push(AR_ONES[r]);
    else if (r === 10) parts.push('عشرة');
    else if (r === 11) parts.push('أحد عشر');
    else if (r === 12) parts.push('اثنا عشر');
    else if (r < 20) parts.push(`${AR_ONES[r - 10]} عشر`);
    else if (r % 10) parts.push(`${AR_ONES[r % 10]} و${AR_TENS[Math.floor(r / 10)]}`);
    else parts.push(AR_TENS[Math.floor(r / 10)]);
  }
  return parts.join(' و');
}

// Arabic counts nouns differently by magnitude: 1 and 2 use the singular /
// dual form, 3–10 the plural, 11+ the singular again.
function scaledGroupAr(n: number, singular: string, dual: string, plural: string): string {
  if (n === 1) return singular;
  if (n === 2) return dual;
  return `${belowThousandAr(n)} ${n <= 10 ? plural : singular}`;
}

/** Arabic masculine cardinal for an integer (0..999,999,999) — same use as
 * numberToWordsEn, for the Arabic side of the contract. */
function numberToWordsAr(n: number): string {
  if (n === 0) return 'صفر';
  const parts: string[] = [];
  const millions = Math.floor(n / 1_000_000);
  const thousands = Math.floor(n / 1000) % 1000;
  const rest = n % 1000;
  if (millions) parts.push(scaledGroupAr(millions, 'مليون', 'مليونان', 'ملايين'));
  if (thousands) parts.push(scaledGroupAr(thousands, 'ألف', 'ألفان', 'آلاف'));
  if (rest) parts.push(belowThousandAr(rest));
  return parts.join(' و');
}

const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** "One month and ten days" / "Twenty days" — only used when the term has a
 * part month; whole-month terms keep the plain spelled-out count. */
function termWordsEn(months: number, days: number): string {
  const unit = (n: number, one: string, many: string) => `${numberToWordsEn(n)} ${n === 1 ? one : many}`;
  const parts: string[] = [];
  if (months) parts.push(unit(months, 'month', 'months'));
  if (days) parts.push(unit(days, 'day', 'days'));
  return capitalize(parts.join(' and '));
}

// Arabic counted noun: 1 = singular + واحد, 2 = dual, 3–10 = number + plural,
// 11+ = number + singular accusative.
function countedAr(n: number, singular: string, dual: string, plural: string, accusative: string): string {
  if (n === 1) return `${singular} واحد`;
  if (n === 2) return dual;
  return `${numberToWordsAr(n)} ${n % 100 >= 3 && n % 100 <= 10 ? plural : accusative}`;
}

/** Arabic counterpart of termWordsEn, e.g. "شهر واحد وعشرة أيام". */
function termWordsAr(months: number, days: number): string {
  const parts: string[] = [];
  if (months) parts.push(countedAr(months, 'شهر', 'شهران', 'أشهر', 'شهراً'));
  if (days) parts.push(countedAr(days, 'يوم', 'يومان', 'أيام', 'يوماً'));
  return parts.join(' و');
}

/** Keeps the contract's validity-period and value-of-services fields (page
 * 3) in sync with the Start/End Date and the employee's monthly rate
 * captured when the contract was created — same "inject into the live
 * field-value map" pattern used for the Interview/Starting Date forms. Both
 * the English and Arabic sides get the same Gregorian dates (same "no Hijri
 * conversion" simplification already used for the contract date elsewhere
 * in this file) and the same numerals (QR amounts aren't translated). */
export function withContractDateFields(
  values: Record<string, string>,
  data: { startDateIso: string; endDateIso: string; monthlyRate?: number | null }
): Record<string, string> {
  const startEn = formatDateEn(data.startDateIso);
  const endEn = formatDateEn(data.endDateIso);
  const { months, days } = contractTerm(data.startDateIso, data.endDateIso);
  // Whole-month terms keep the original wording ("Two"); a part month spells
  // out both parts ("One month and ten days").
  const monthsWordsEn = days ? termWordsEn(months, days) : capitalize(numberToWordsEn(months));
  const monthsWordsAr = days ? termWordsAr(months, days) : numberToWordsAr(months);

  const result: Record<string, string> = {
    ...values,
    [CONTRACT_DATE_FIELD_NAMES.startDateEn]: startEn,
    [CONTRACT_DATE_FIELD_NAMES.endDateEn]: endEn,
    [CONTRACT_DATE_FIELD_NAMES.startDateAr]: startEn,
    [CONTRACT_DATE_FIELD_NAMES.endDateAr]: endEn,
    [CONTRACT_DATE_FIELD_NAMES.monthsEn]: String(months),
    [CONTRACT_DATE_FIELD_NAMES.monthsAr]: String(months),
    [CONTRACT_DATE_FIELD_NAMES.monthsWordsEn]: monthsWordsEn,
    [CONTRACT_DATE_FIELD_NAMES.monthsWordsAr]: monthsWordsAr,
    [CONTRACT_DATE_FIELD_NAMES.commencementEn]: startEn,
    [CONTRACT_DATE_FIELD_NAMES.commencementAr]: startEn,
  };

  if (data.monthlyRate != null && data.monthlyRate > 0) {
    const monthly = formatCurrency(data.monthlyRate);
    // Extra days are paid at monthly ÷ 30 and a part-month total is rounded
    // to whole riyals (HR decision, 2026-12-14) so it can always be spelled
    // out; whole-month totals are unchanged.
    const totalAmount = days
      ? Math.round(data.monthlyRate * months + (data.monthlyRate / 30) * days)
      : Math.round(data.monthlyRate * months * 100) / 100;
    const total = formatCurrency(totalAmount);
    result[VALUE_OF_SERVICES_FIELD_NAMES.totalEn] = total;
    result[VALUE_OF_SERVICES_FIELD_NAMES.totalAr] = total;
    result[VALUE_OF_SERVICES_FIELD_NAMES.monthlyEn] = monthly;
    result[VALUE_OF_SERVICES_FIELD_NAMES.monthlyAr] = monthly;
    // Spelled-out total only for whole amounts — the converters don't handle
    // fractions, so a fractional total leaves the dotted lines blank.
    if (Number.isInteger(totalAmount)) {
      result[VALUE_OF_SERVICES_FIELD_NAMES.totalWordsEn] = numberToWordsEn(totalAmount);
      result[VALUE_OF_SERVICES_FIELD_NAMES.totalWordsAr] = numberToWordsAr(totalAmount);
    }
  }

  return result;
}

/** Merges the coordinator's field values (read live from the interactive
 * editor) into the contract PDF and returns the updated bytes — same
 * mechanism as the auto-fill, just driven by the coordinator's own typing
 * instead of the employee record. */
export async function applyCoordinatorFields(
  pdfBytes: Uint8Array,
  values: Record<string, string>
): Promise<Uint8Array> {
  const fontBytes = await fetch(notoSansArabicUrl).then((r) => r.arrayBuffer());

  const pdfDoc = await PDFDocument.load(pdfBytes);
  pdfDoc.registerFontkit(fontkit);
  const font = await pdfDoc.embedFont(fontBytes, { subset: true });
  const form = pdfDoc.getForm();

  for (const [name, value] of Object.entries(values)) {
    if (!value.trim()) continue;
    setFieldFitted(form, font, name, value);
  }

  refreshFieldAppearances(form, font);
  return pdfDoc.save();
}

export async function fillContractTemplate(employee: HrEmployee): Promise<Uint8Array> {
  const [templateBytes, fontBytes] = await Promise.all([
    fetch(contractTemplateUrl).then((r) => r.arrayBuffer()),
    fetch(notoSansArabicUrl).then((r) => r.arrayBuffer()),
  ]);

  const pdfDoc = await PDFDocument.load(templateBytes);
  pdfDoc.registerFontkit(fontkit);
  const font = await pdfDoc.embedFont(fontBytes, { subset: true });

  const form = pdfDoc.getForm();
  const setField = (name: string, value: string | null | undefined) => setFieldFitted(form, font, name, value);

  const now = new Date();
  const today = formatDateEn(now.toISOString());

  // Contract date line — "It is on {day} corresponding to {date}, in
  // Doha...": day-name blank first, Gregorian-date blank second, confirmed
  // by stamping each candidate field and rendering the page. The template
  // has a Gregorian + Hijri pair for the date itself; we don't do Hijri
  // conversion, so both sides get the same Gregorian-formatted date (low-
  // stakes, coordinator reviews before this goes anywhere near a signature).
  setField('on', dayNameEn(now));
  setField('Date 12', today);
  setField('Date 11', today);
  setField('fill_2', dayNameAr(now));

  // Job title — appears twice: the Preamble's "requires the services of
  // ___" and "Second: Works and Tasks"'s "in the field of ___". Both are
  // the same concept (what the employee was engaged to do), confirmed by
  // stamping each field and rendering the page.
  setField('for Qatar Media Corporation QBC and likewise', employee.jobTitleEn);
  setField('fill_1_2', employee.jobTitleAr);
  setField('as prescribed in Appendix No 1 of this contract at 1111', employee.jobTitleEn);
  setField('fill_6_2', employee.jobTitleAr);

  // Department — "Second: Works and Tasks"'s "at the ___ Department".
  setField('as prescribed in Appendix No 1 of this contract at the', stripDepartmentSuffixEn(employee.departmentNameEn));
  setField('fill_4_2', stripDepartmentSuffixAr(employee.departmentNameAr));

  // Page 11, "The field of required services" — same printed
  // "Department"/"إدارة" suffix problem as above. fill_1_4 (the Arabic
  // second dotted line) is left blank.
  setField('fill_1_26', stripDepartmentSuffixEn(employee.departmentNameEn));
  setField('fill_1_25', stripDepartmentSuffixAr(employee.departmentNameAr));

  // Employee name
  setField('Second Mr', employee.fullNameEn);
  setField('fill_4', employee.fullNameAr);

  // Nationality / passport / QID — English side confirmed.
  setField('Second Mr_3', employee.nationality);
  setField('Second Mr_4', employee.passportNumber);
  setField('Second Mr_6', employee.qid);
  if (employee.qidExpiry) setField('Date 15', formatDateEn(employee.qidExpiry));

  // Arabic mirror of the same cluster, read right-to-left — confirmed by
  // matching each widget's rect against the template's printed text
  // positions: fill_6 is the blank before "الجنسية", fill_67 continues
  // "...جواز سفر رقم", fill_7 continues "...هوية قطرية برقم", Date 13 sits
  // after "سارية حتى تاريخ". PO Box (fill_1111 / Second Mr_555) stays blank
  // on both sides — no source field on the employee record.
  setField('fill_6', nationalityAr(employee.nationality));
  setField('fill_67', employee.passportNumber);
  setField('fill_7', employee.qid);
  if (employee.qidExpiry) setField('Date 13', formatDateEn(employee.qidExpiry));

  // Contact info — confirmed on both sides.
  const email = employee.emailWork ?? employee.emailPersonal;
  setField('Mobile number', employee.mobileNumber);
  setField('Email', email);
  setField('fill_10', email);
  setField('Date 14', employee.mobileNumber);

  refreshFieldAppearances(form, font);

  return pdfDoc.save();
}

/** One signature the employee dropped onto the document via the DocuSign-
 * style placement editor — page index plus a PDF-space rect (bottom-left
 * origin, matching pdf-lib's coordinate system) it should be stamped into. */
export interface SignaturePlacement {
  pageIndex: number;
  x: number;
  y: number;
  width: number;
  height: number;
  imageBytes: Uint8Array;
  imageType: 'png' | 'jpeg';
}

// Draws one "Signed by: <image> <verificationId>" stamp box — the shared
// visual used for every signer (employee, Department Head, ...). A single
// non-cryptographic verification code per call keeps the two mirrored EN/AR
// boxes matching each other but distinct from other signers' stamps.
async function drawSignatureStampBox(
  page: PDFPage,
  font: PDFFont,
  image: PDFImage,
  rect: { x: number; y: number; width: number; height: number },
  verificationId: string
) {
  const { x, y, width: boxWidth, height: boxHeight } = rect;

  page.drawRectangle({
    x,
    y,
    width: boxWidth,
    height: boxHeight,
    borderColor: rgb(0.29, 0.33, 0.85),
    borderWidth: 1,
  });
  page.drawText('Signed by:', {
    x: x + 3,
    y: y + boxHeight - 9,
    size: 6,
    font,
    color: rgb(0.29, 0.33, 0.85),
  });

  const imgAreaHeight = boxHeight - 20;
  const scale = Math.min((boxWidth - 6) / image.width, imgAreaHeight / image.height, 1);
  const w = image.width * scale;
  const h = image.height * scale;
  page.drawImage(image, {
    x: x + (boxWidth - w) / 2,
    y: y + 10 + (imgAreaHeight - h) / 2,
    width: w,
    height: h,
  });

  page.drawText(verificationId, {
    x: x + 3,
    y: y + 2,
    size: 5,
    font,
    color: rgb(0.5, 0.5, 0.5),
  });
}

// A real UUID (not a Math.random() label) — this same value is stamped onto
// the PDF below AND sent to the backend on the sign call so it's stored
// verbatim in the signature row. What's printed on the document is then a
// provable reference into that row, not just cosmetic text that happens to
// look like an ID.
function newVerificationId(): string {
  return crypto.randomUUID();
}

// Page 10's printed name/date next to the Second Party's signature line ARE
// real form fields ("Mr", "Mr_2", "Date 29", "Date 30" — confirmed the same
// way as the page 1 fields) and get filled automatically here regardless of
// where the employee actually drops their signature image below — the
// signature itself isn't a form field on this template at all, just static
// dotted text, so it's drawn directly onto the page at whatever rect(s) the
// coordinator/employee placed it at.
export async function stampSignaturesAtPositions(
  filledPdfBytes: Uint8Array,
  placements: SignaturePlacement[],
  employee: HrEmployee
): Promise<{ bytes: Uint8Array; verificationId: string }> {
  const fontBytes = await fetch(notoSansArabicUrl).then((r) => r.arrayBuffer());

  const pdfDoc = await PDFDocument.load(filledPdfBytes);
  pdfDoc.registerFontkit(fontkit);
  const font = await pdfDoc.embedFont(fontBytes, { subset: true });
  const form = pdfDoc.getForm();
  const setField = (name: string, value: string | null | undefined) => setFieldFitted(form, font, name, value);

  const today = formatDateEn(new Date().toISOString());
  setField('Mr', employee.fullNameEn);
  setField('Mr_2', employee.fullNameAr);
  setField('Date 29', today);
  setField('Date 30', today);
  // Signed from here on: bake the values into the page so they can't be edited.
  flattenForm(form, font);

  const verificationId = newVerificationId();
  const pages = pdfDoc.getPages();

  for (const placement of placements) {
    const page = pages[placement.pageIndex];
    if (!page) continue;

    const image = placement.imageType === 'jpeg'
      ? await pdfDoc.embedJpg(placement.imageBytes)
      : await pdfDoc.embedPng(placement.imageBytes);

    await drawSignatureStampBox(page, font, image, placement, verificationId);
  }

  const bytes = await pdfDoc.save();
  return { bytes, verificationId };
}

// The Department Head's approval doesn't need manual placement the way the
// employee's did — there's nowhere else it could sensibly go, and speed
// matters more here (a Department Head is clearing a queue of many
// contracts, not carefully placing one). It's stamped automatically at a
// fixed spot: the blank space at the bottom of page 11's appendix table
// (verified by rendering the real template — page 12 is almost entirely
// consumed by the "Contracted services and tasks" field and has no room;
// page 11's last row has unused space below its text with no printed
// content in it).
const DEPARTMENT_HEAD_PAGE_INDEX = 10; // page 11
const DEPARTMENT_HEAD_RECT_EN = { x: 50, y: 55, width: 240, height: 80 };
const DEPARTMENT_HEAD_RECT_AR = { x: 305, y: 55, width: 240, height: 80 };

export async function stampDepartmentHeadSignature(
  filledPdfBytes: Uint8Array,
  signatureImageBytes: Uint8Array,
  signatureImageType: 'png' | 'jpeg'
): Promise<{ bytes: Uint8Array; verificationId: string }> {
  const fontBytes = await fetch(notoSansArabicUrl).then((r) => r.arrayBuffer());

  const pdfDoc = await PDFDocument.load(filledPdfBytes);
  pdfDoc.registerFontkit(fontkit);
  const font = await pdfDoc.embedFont(fontBytes, { subset: true });

  // Contracts employee-signed before flattening existed still carry live fields.
  flattenForm(pdfDoc.getForm(), font);

  const image = signatureImageType === 'jpeg'
    ? await pdfDoc.embedJpg(signatureImageBytes)
    : await pdfDoc.embedPng(signatureImageBytes);

  const page = pdfDoc.getPages()[DEPARTMENT_HEAD_PAGE_INDEX];
  const verificationId = newVerificationId();

  await drawSignatureStampBox(page, font, image, DEPARTMENT_HEAD_RECT_EN, verificationId);
  await drawSignatureStampBox(page, font, image, DEPARTMENT_HEAD_RECT_AR, verificationId);

  const bytes = await pdfDoc.save();
  return { bytes, verificationId };
}

// GM (Final Signatory) approval — the last stage before Completed. Page 10
// already has the printed "Manager of QBC" officer block (name/title are
// static text baked into the template; only the blank space after
// "Signature:"/"التوقيع:" is actually open) — that's the correct, dedicated
// spot for this, not an improvised blank margin elsewhere. Verified by
// rendering the real template with test rectangles at these exact
// coordinates: they sit cleanly in the gap between the Signature and Date
// lines on both the EN and AR sides, without touching either.
// Sized and positioned to match the Second Party (Employee) signature box on
// this same page exactly — same 44pt height, same column widths (177 EN /
// 206 AR) — rather than the boxier/inconsistent EN-vs-AR proportions used
// before, which looked out of place sitting on the same page as the
// employee's box right below it.
const FINAL_SIGNATORY_PAGE_INDEX = 9; // page 10
const FINAL_SIGNATORY_RECT_EN = { x: 100, y: 334, width: 177, height: 44 };
const FINAL_SIGNATORY_RECT_AR = { x: 327, y: 359, width: 206, height: 44 };

export async function stampFinalSignatorySignature(
  filledPdfBytes: Uint8Array,
  signatureImageBytes: Uint8Array,
  signatureImageType: 'png' | 'jpeg'
): Promise<{ bytes: Uint8Array; verificationId: string }> {
  const fontBytes = await fetch(notoSansArabicUrl).then((r) => r.arrayBuffer());

  const pdfDoc = await PDFDocument.load(filledPdfBytes);
  pdfDoc.registerFontkit(fontkit);
  const font = await pdfDoc.embedFont(fontBytes, { subset: true });

  // Contracts employee-signed before flattening existed still carry live fields.
  flattenForm(pdfDoc.getForm(), font);

  const image = signatureImageType === 'jpeg'
    ? await pdfDoc.embedJpg(signatureImageBytes)
    : await pdfDoc.embedPng(signatureImageBytes);

  const page = pdfDoc.getPages()[FINAL_SIGNATORY_PAGE_INDEX];
  const verificationId = newVerificationId();

  await drawSignatureStampBox(page, font, image, FINAL_SIGNATORY_RECT_EN, verificationId);
  await drawSignatureStampBox(page, font, image, FINAL_SIGNATORY_RECT_AR, verificationId);

  const bytes = await pdfDoc.save();
  return { bytes, verificationId };
}
