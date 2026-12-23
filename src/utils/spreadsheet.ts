import { readSheet } from 'read-excel-file/browser';

const MAX_IMPORT_ROWS = 5000;
const MAX_FILE_BYTES = 15 * 1024 * 1024;

export function normalizeDigits(raw: string): string {
  return String(raw ?? '')
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660));
}

function unescapeFormulaPrefix(val: string): string {
  if (/^'[=+\-@\t\r]/.test(val)) {
    return val.slice(1);
  }
  return val;
}

function formatCellValue(val: unknown): string {
  if (val === null || val === undefined) return '';
  if (val instanceof Date && !Number.isNaN(val.getTime())) {
    return val.toISOString().replace('T', ' ').slice(0, 19);
  }
  return unescapeFormulaPrefix(String(val).trim());
}

/**
 * Formula-safe UTF-8 BOM CSV export (opens cleanly in Microsoft Excel with Persian support).
 */
export function exportCsv(filename: string, headers: string[], rows: (string | number | null | undefined)[][]) {
  const csvCell = (val: unknown): string => {
    let s = String(val ?? '');
    if (/^[=+\-@\t\r]/.test(s)) {
      s = `'${s}`;
    }
    return `"${s.replace(/"/g, '""')}"`;
  };
  const csvContent = '\uFEFF' + [headers, ...rows].map((row) => row.map(csvCell).join(',')).join('\r\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

function detectDelimiter(headerLine: string): string {
  const counts = [
    { d: ',', n: (headerLine.match(/,/g) || []).length },
    { d: ';', n: (headerLine.match(/;/g) || []).length },
    { d: '\t', n: (headerLine.match(/\t/g) || []).length }
  ].sort((a, b) => b.n - a.n);
  return counts[0].n > 0 ? counts[0].d : ',';
}

function parseDelimitedText(rawText: string): string[][] {
  const text = rawText.replace(/^\uFEFF/, '');
  const firstLine = text.split(/\r?\n/, 1)[0] || '';
  const delimiter = detectDelimiter(firstLine);

  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    const next = text[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        field += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        field += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === delimiter) {
      row.push(unescapeFormulaPrefix(field.trim()));
      field = '';
    } else if (ch === '\r' && next === '\n') {
      row.push(unescapeFormulaPrefix(field.trim()));
      rows.push(row);
      row = [];
      field = '';
      i++;
    } else if (ch === '\n' || ch === '\r') {
      row.push(unescapeFormulaPrefix(field.trim()));
      rows.push(row);
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }

  if (field.length > 0 || row.length > 0) {
    row.push(unescapeFormulaPrefix(field.trim()));
    rows.push(row);
  }

  return rows.filter((r) => r.some((cell) => cell.trim() !== ''));
}

/**
 * Parses either an .xlsx Excel workbook or a .csv/.tsv file into row objects keyed by header name.
 */
export async function parseTableFile(file: File): Promise<Record<string, string>[]> {
  if (file.size > MAX_FILE_BYTES) {
    throw new Error('حجم فایل نباید بیشتر از ۱۵ مگابایت باشد.');
  }

  const lower = file.name.toLowerCase();
  let grid: string[][];

  if (lower.endsWith('.xlsx')) {
    const sheetData = await readSheet(file);
    grid = sheetData
      .map((row) => row.map((cell) => formatCellValue(cell)))
      .filter((r) => r.some((cell) => cell !== ''));
  } else if (lower.endsWith('.csv') || lower.endsWith('.tsv') || lower.endsWith('.txt')) {
    const text = await file.text();
    grid = parseDelimitedText(text);
  } else {
    throw new Error('فرمت فایل پشتیبانی نمی‌شود. لطفاً فایل Excel (.xlsx) یا CSV (.csv) انتخاب کنید.');
  }

  if (grid.length < 2) {
    throw new Error('فایل انتخاب‌شده خالی است یا هیچ ردیف داده‌ای ندارد.');
  }

  const headers = grid[0].map((h) => h.replace(/^\uFEFF/, '').trim());
  const dataRows = grid.slice(1, MAX_IMPORT_ROWS + 1);

  return dataRows
    .map((cells) => {
      const obj: Record<string, string> = {};
      headers.forEach((header, idx) => {
        if (header) {
          obj[header] = (cells[idx] ?? '').trim();
        }
      });
      return obj;
    })
    .filter((rec) => Object.values(rec).some((v) => v !== ''));
}

function pickField(record: Record<string, string>, keys: string[]): string {
  const normalizedKeys = new Map<string, string>();
  for (const [k, v] of Object.entries(record)) {
    normalizedKeys.set(k.replace(/\s+/g, ' ').trim().toLowerCase(), v);
  }
  for (const key of keys) {
    const found = normalizedKeys.get(key.replace(/\s+/g, ' ').trim().toLowerCase());
    if (found !== undefined && found !== '') return found.trim();
  }
  return '';
}

function parseBoolFlag(raw: string): number {
  const norm = normalizeDigits(raw).trim().toLowerCase();
  if (['1', 'true', 'yes', 'حاضر', 'فعال', 'بله', 'checked', 'present'].includes(norm)) return 1;
  return 0;
}

export function normalizeIranMobile(raw: string): string {
  const digits = normalizeDigits(raw).replace(/\D/g, '');
  if (/^9\d{9}$/.test(digits)) return `0${digits}`;
  if (/^989\d{9}$/.test(digits)) return `0${digits.slice(2)}`;
  if (/^00989\d{9}$/.test(digits)) return `0${digits.slice(4)}`;
  return digits;
}

export function normalizeNationalId(raw: string): string {
  const digits = normalizeDigits(raw).replace(/\D/g, '');
  if (digits.length > 0 && digits.length < 10) {
    return digits.padStart(10, '0');
  }
  return digits;
}

export function mapRegistrantRows(records: Record<string, string>[]) {
  return records.map((r) => ({
    first_name: pickField(r, ['نام', 'first_name', 'firstname', 'first name']),
    last_name: pickField(r, ['نام خانوادگی', 'last_name', 'lastname', 'last name']),
    mobile: normalizeIranMobile(pickField(r, ['موبایل', 'شماره موبایل', 'تلفن همراه', 'mobile', 'phone'])),
    national_id: normalizeNationalId(pickField(r, ['کد ملی', 'کدملی', 'national_id', 'nationalid', 'national id'])),
    organization: pickField(r, ['سازمان', 'سازمان / دستگاه', 'دستگاه', 'اداره', 'organization', 'org']),
    token: pickField(r, ['کد بلیت', 'کد پیگیری', 'توکن', 'token']),
    registered_at: pickField(r, ['تاریخ ثبت‌نام', 'تاریخ ثبت نام', 'registered_at']),
    present: parseBoolFlag(pickField(r, ['حضور', 'وضعیت حضور', 'present']))
  }));
}

export function mapQuestionRows(records: Record<string, string>[]) {
  return records.map((r) => {
    const typeRaw = pickField(r, ['نوع', 'نوع سوال', 'type']).toLowerCase();
    const isTrueFalse = ['true_false', 'بله / خیر', 'بله/خیر', 'صحیح/غلط', 'صحیح / غلط'].includes(typeRaw);
    const jsonOptsRaw = pickField(r, ['گزینه‌ها', 'گزینه ها', 'options']);
    let options: string[] = [];

    if (jsonOptsRaw) {
      try {
        const parsed = JSON.parse(jsonOptsRaw);
        if (Array.isArray(parsed)) {
          options = parsed.map((o) => String(o ?? '').trim()).filter(Boolean);
        }
      } catch {
        options = jsonOptsRaw.split(/[|،]/).map((o) => o.trim()).filter(Boolean);
      }
    } else {
      options = [
        pickField(r, ['گزینه ۱', 'گزینه 1', 'option1', 'option_1']),
        pickField(r, ['گزینه ۲', 'گزینه 2', 'option2', 'option_2']),
        pickField(r, ['گزینه ۳', 'گزینه 3', 'option3', 'option_3']),
        pickField(r, ['گزینه ۴', 'گزینه 4', 'option4', 'option_4']),
      ].filter(Boolean);
    }

    if (isTrueFalse && options.length < 2) {
      options = ['صحیح', 'غلط'];
    }

    const activeRaw = pickField(r, ['فعال', 'وضعیت', 'active']);
    const active = activeRaw === '' ? 1 : (['0', 'false', 'خیر', 'غیرفعال', 'no'].includes(normalizeDigits(activeRaw).toLowerCase()) ? 0 : 1);

    return {
      text: pickField(r, ['متن سوال', 'سوال', 'text', 'question']),
      type: isTrueFalse ? 'true_false' : 'multiple_choice',
      options,
      correct_answer: pickField(r, ['پاسخ صحیح', 'جواب صحیح', 'پاسخ درست', 'correct_answer', 'answer']),
      points: Number(normalizeDigits(pickField(r, ['امتیاز', 'points']))) || 10,
      time_limit: Number(normalizeDigits(pickField(r, ['زمان (ثانیه)', 'زمان', 'time_limit', 'time']))) || 30,
      order_index: Number(normalizeDigits(pickField(r, ['ترتیب', 'order_index', 'order']))) || 0,
      active
    };
  });
}

export function mapParticipantRows(records: Record<string, string>[]) {
  return records.map((r) => {
    const statusRaw = pickField(r, ['وضعیت', 'status']).toLowerCase();
    const status = ['finished', 'پایان‌یافته', 'پایان یافته', 'تمام‌شده'].includes(statusRaw)
      ? 'finished'
      : ['in_progress', 'در حال آزمون', 'درحال آزمون'].includes(statusRaw)
        ? 'in_progress'
        : 'waiting';

    return {
      registrant_id: Number(normalizeDigits(pickField(r, ['شناسه کاربر', 'registrant_id']))) || undefined,
      mobile: normalizeIranMobile(pickField(r, ['موبایل', 'شماره موبایل', 'mobile', 'phone'])),
      national_id: normalizeNationalId(pickField(r, ['کد ملی', 'کدملی', 'national_id', 'nationalid'])),
      score: Number(normalizeDigits(pickField(r, ['امتیاز', 'score']))) || 0,
      correct_count: Number(normalizeDigits(pickField(r, ['پاسخ صحیح', 'تعداد صحیح', 'correct_count']))) || 0,
      incorrect_count: Number(normalizeDigits(pickField(r, ['پاسخ غلط', 'تعداد غلط', 'incorrect_count']))) || 0,
      status,
      started_at: pickField(r, ['شروع', 'تاریخ شروع', 'started_at']),
      finished_at: pickField(r, ['پایان', 'تاریخ پایان', 'finished_at'])
    };
  });
}

export function mapWinnerRows(records: Record<string, string>[]) {
  return records.map((r) => ({
    registrant_id: Number(normalizeDigits(pickField(r, ['شناسه کاربر', 'registrant_id']))) || undefined,
    rank: Number(normalizeDigits(pickField(r, ['رتبه', 'rank']))) || 0,
    mobile: normalizeIranMobile(pickField(r, ['موبایل', 'شماره موبایل', 'mobile', 'phone'])),
    national_id: normalizeNationalId(pickField(r, ['کد ملی', 'کدملی', 'national_id', 'nationalid'])),
    prize_title: pickField(r, ['عنوان جایزه', 'جایزه', 'prize_title', 'prize']),
    drawn_at: pickField(r, ['تاریخ قرعه‌کشی', 'تاریخ قرعه کشی', 'drawn_at'])
  }));
}
