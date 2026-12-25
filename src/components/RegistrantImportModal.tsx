import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { SolarIcon } from './SolarIcon';

export type DuplicateAction = 'keep_existing' | 'use_new' | 'smart_merge';

export interface ImportRowData {
  source_id?: string;
  first_name: string;
  last_name: string;
  mobile: string;
  national_id: string;
  organization: string;
  token?: string;
  registered_at?: string;
  present: number;
}

export interface ImportExistingData {
  id: number;
  first_name: string;
  last_name: string;
  mobile: string;
  national_id: string;
  organization: string;
  token: string;
  registered_at: string;
  present: number;
}

export interface ImportDuplicateEntry {
  row_key: string;
  row_number: number;
  match_by: 'mobile' | 'national_id' | 'both';
  differences: string[];
  existing: ImportExistingData;
  incoming: ImportRowData;
}

export interface ImportPreviewEntry {
  row_key: string;
  row_number: number;
  incoming: ImportRowData;
  reason?: string;
}

export interface ImportPreviewResponse {
  success: boolean;
  total_rows: number;
  new_rows: ImportPreviewEntry[];
  duplicates: ImportDuplicateEntry[];
  in_file_duplicates: ImportPreviewEntry[];
  invalid_rows: ImportPreviewEntry[];
}

interface RegistrantImportModalProps {
  open: boolean;
  filename: string;
  preview: ImportPreviewResponse | null;
  submitting: boolean;
  onClose: () => void;
  onConfirm: (resolutions: Record<string, DuplicateAction>, defaultAction: DuplicateAction) => void;
}

const MATCH_LABELS: Record<ImportDuplicateEntry['match_by'], string> = {
  mobile: 'تطبیق با شماره موبایل',
  national_id: 'تطبیق با کد ملی',
  both: 'تطبیق با موبایل و کد ملی',
};

const FIELD_LABELS: Record<string, string> = {
  first_name: 'نام',
  last_name: 'نام خانوادگی',
  mobile: 'موبایل',
  national_id: 'کد ملی',
  organization: 'سازمان',
  present: 'حضور',
};

function formatDateShort(raw?: string): string {
  if (!raw) return '—';
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return raw;
  try {
    return new Intl.DateTimeFormat('fa-IR', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    }).format(d);
  } catch {
    return raw.slice(0, 16).replace('T', ' ');
  }
}

function presenceText(val?: number): string {
  return val === 1 ? 'حاضر در سالن' : 'ثبت‌نام‌شده';
}

export const RegistrantImportModal: React.FC<RegistrantImportModalProps> = ({
  open,
  filename,
  preview,
  submitting,
  onClose,
  onConfirm,
}) => {
  const [resolutions, setResolutions] = useState<Record<string, DuplicateAction>>({});
  const [defaultAction, setDefaultAction] = useState<DuplicateAction>('smart_merge');
  const [activeView, setActiveView] = useState<'duplicates' | 'new' | 'invalid' | 'in_file'>('duplicates');

  useEffect(() => {
    if (!open || !preview) return;
    const init: Record<string, DuplicateAction> = {};
    preview.duplicates.forEach((dup) => {
      init[dup.row_key] = 'smart_merge';
    });
    setResolutions(init);
    setDefaultAction('smart_merge');

    if (preview.duplicates.length > 0) {
      setActiveView('duplicates');
    } else if (preview.invalid_rows.length > 0) {
      setActiveView('invalid');
    } else if (preview.new_rows.length > 0) {
      setActiveView('new');
    } else {
      setActiveView('in_file');
    }
  }, [open, preview]);

  const counts = useMemo(() => {
    if (!preview) {
      return { newCount: 0, dupCount: 0, inFileCount: 0, invalidCount: 0, keep: 0, replace: 0, merge: 0 };
    }
    let keep = 0;
    let replace = 0;
    let merge = 0;
    preview.duplicates.forEach((dup) => {
      const action = resolutions[dup.row_key] || defaultAction;
      if (action === 'keep_existing') keep++;
      else if (action === 'use_new') replace++;
      else merge++;
    });
    return {
      newCount: preview.new_rows.length,
      dupCount: preview.duplicates.length,
      inFileCount: preview.in_file_duplicates.length,
      invalidCount: preview.invalid_rows.length,
      keep,
      replace,
      merge,
    };
  }, [preview, resolutions, defaultAction]);

  if (!open || !preview || typeof document === 'undefined') return null;

  const applyAllDuplicates = (action: DuplicateAction) => {
    setDefaultAction(action);
    const next: Record<string, DuplicateAction> = {};
    preview.duplicates.forEach((dup) => {
      next[dup.row_key] = action;
    });
    setResolutions(next);
  };

  const setRowAction = (rowKey: string, action: DuplicateAction) => {
    setResolutions((prev) => ({ ...prev, [rowKey]: action }));
  };

  const actionableCount = counts.newCount + counts.replace + counts.merge;
  const canConfirm = !submitting && (actionableCount > 0 || counts.keep > 0);

  return createPortal(
    <div
      className="fixed inset-0 z-[130] flex items-end sm:items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="پیش‌نمایش و بررسی ایمپورت ثبت‌نام‌کنندگان"
      dir="rtl"
    >
      <div
        className="absolute inset-0 bg-slate-950/65 backdrop-blur-sm"
        onClick={() => !submitting && onClose()}
      />

      <div className="relative w-full sm:max-w-4xl max-h-[92vh] sm:max-h-[88vh] flex flex-col bg-white dark:bg-[#111629] border-t sm:border border-slate-200 dark:border-white/10 rounded-t-[2rem] sm:rounded-[2rem] shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="px-5 sm:px-6 py-4 sm:py-5 border-b border-slate-200/80 dark:border-white/10 flex items-start justify-between gap-3 shrink-0">
          <div className="flex items-start gap-3 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-indigo-500/12 dark:bg-indigo-500/20 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
              <SolarIcon name="upload" className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3 className="text-base sm:text-lg font-black text-slate-900 dark:text-white leading-snug">
                پیش‌نمایش ایمپورت ثبت‌نام‌کنندگان
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 truncate" dir="ltr">
                {filename} · {preview.total_rows} ردیف بررسی‌شده
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            aria-label="بستن"
            className="w-9 h-9 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 flex items-center justify-center cursor-pointer disabled:opacity-50 shrink-0"
          >
            <SolarIcon name="x" className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto px-5 sm:px-6 py-4 space-y-4">
          {/* Safety Banner */}
          <div className="flex items-start gap-2.5 p-3.5 rounded-2xl bg-emerald-500/8 dark:bg-emerald-500/12 border border-emerald-500/20 text-emerald-800 dark:text-emerald-300 text-xs sm:text-sm leading-relaxed">
            <SolarIcon name="shield" className="w-4 h-4 mt-0.5 shrink-0" />
            <span>
              اطلاعات قبلی سامانه پاک نمی‌شوند. برای ردیف‌های جدید شناسه خودکار جدید صادر می‌شود و فرمت شماره موبایل، کد ملی و تاریخ به‌صورت خودکار استانداردسازی شده است.
            </span>
          </div>

          {/* KPI Summary Tabs */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <button
              type="button"
              onClick={() => setActiveView('new')}
              className={`text-start p-3 rounded-2xl border transition-all cursor-pointer ${
                activeView === 'new'
                  ? 'border-emerald-500 bg-emerald-500/10 ring-2 ring-emerald-500/20'
                  : 'border-slate-200 dark:border-white/10 bg-slate-50/70 dark:bg-slate-900/50 hover:border-emerald-400/50'
              }`}
            >
              <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">جدید (آماده ثبت)</div>
              <div className="text-xl font-black text-emerald-600 dark:text-emerald-400 tabular-nums mt-0.5">
                {counts.newCount}
              </div>
            </button>

            <button
              type="button"
              onClick={() => setActiveView('duplicates')}
              className={`text-start p-3 rounded-2xl border transition-all cursor-pointer ${
                activeView === 'duplicates'
                  ? 'border-amber-500 bg-amber-500/10 ring-2 ring-amber-500/20'
                  : 'border-slate-200 dark:border-white/10 bg-slate-50/70 dark:bg-slate-900/50 hover:border-amber-400/50'
              }`}
            >
              <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">تکراری در سیستم</div>
              <div className="text-xl font-black text-amber-600 dark:text-amber-400 tabular-nums mt-0.5">
                {counts.dupCount}
              </div>
            </button>

            <button
              type="button"
              onClick={() => setActiveView('in_file')}
              className={`text-start p-3 rounded-2xl border transition-all cursor-pointer ${
                activeView === 'in_file'
                  ? 'border-sky-500 bg-sky-500/10 ring-2 ring-sky-500/20'
                  : 'border-slate-200 dark:border-white/10 bg-slate-50/70 dark:bg-slate-900/50 hover:border-sky-400/50'
              }`}
            >
              <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">تکراری داخل فایل</div>
              <div className="text-xl font-black text-sky-600 dark:text-sky-400 tabular-nums mt-0.5">
                {counts.inFileCount}
              </div>
            </button>

            <button
              type="button"
              onClick={() => setActiveView('invalid')}
              className={`text-start p-3 rounded-2xl border transition-all cursor-pointer ${
                activeView === 'invalid'
                  ? 'border-rose-500 bg-rose-500/10 ring-2 ring-rose-500/20'
                  : 'border-slate-200 dark:border-white/10 bg-slate-50/70 dark:bg-slate-900/50 hover:border-rose-400/50'
              }`}
            >
              <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">نامعتبر (رد شده)</div>
              <div className="text-xl font-black text-rose-600 dark:text-rose-400 tabular-nums mt-0.5">
                {counts.invalidCount}
              </div>
            </button>
          </div>

          {/* Duplicates View */}
          {activeView === 'duplicates' && (
            <div className="space-y-3">
              {preview.duplicates.length === 0 ? (
                <div className="py-10 text-center rounded-2xl border border-dashed border-slate-200 dark:border-white/10 bg-slate-50/50 dark:bg-slate-900/40">
                  <SolarIcon name="check-circle" className="w-8 h-8 text-emerald-500 mx-auto mb-2" />
                  <p className="text-sm font-bold text-slate-700 dark:text-slate-200">
                    هیچ رکورد تکراری با دیتابیس فعلی پیدا نشد.
                  </p>
                </div>
              ) : (
                <>
                  {/* Bulk Actions Bar */}
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 p-3.5 rounded-2xl bg-slate-100/80 dark:bg-slate-900/80 border border-slate-200/80 dark:border-white/10">
                    <div className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                      <span className="font-bold text-slate-900 dark:text-white">انتخاب گروهی برای {preview.duplicates.length} رکورد تکراری:</span>
                      <span className="block text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                        در «ادغام هوشمند» شناسه و کد بلیت فعلی حفظ می‌شود، فیلدهای خالی تکمیل می‌شوند و وضعیت «حاضر» از بین نمی‌رود.
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => applyAllDuplicates('keep_existing')}
                        className="px-3 py-1.5 rounded-xl text-xs font-bold border border-slate-300 dark:border-white/15 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 cursor-pointer"
                      >
                        همه: نگه‌داشتن قبلی
                      </button>
                      <button
                        type="button"
                        onClick={() => applyAllDuplicates('use_new')}
                        className="px-3 py-1.5 rounded-xl text-xs font-bold border border-amber-400/50 bg-amber-500/10 text-amber-800 dark:text-amber-300 hover:bg-amber-500/20 cursor-pointer"
                      >
                        همه: جایگزینی با جدید
                      </button>
                      <button
                        type="button"
                        onClick={() => applyAllDuplicates('smart_merge')}
                        className="px-3 py-1.5 rounded-xl text-xs font-bold bg-indigo-600 text-white hover:bg-indigo-500 cursor-pointer"
                      >
                        همه: ادغام هوشمند
                      </button>
                    </div>
                  </div>

                  {/* Per-row Comparison Cards */}
                  <div className="space-y-3">
                    {preview.duplicates.map((dup) => {
                      const chosen = resolutions[dup.row_key] || defaultAction;
                      const diffSet = new Set(dup.differences);
                      const renderField = (label: string, key: string, oldVal: string, newVal: string, dir?: 'ltr') => {
                        const changed = diffSet.has(key);
                        return { label, oldVal: oldVal || '—', newVal: newVal || '—', changed, dir };
                      };
                      const fields = [
                        renderField('نام', 'first_name', dup.existing.first_name, dup.incoming.first_name),
                        renderField('نام خانوادگی', 'last_name', dup.existing.last_name, dup.incoming.last_name),
                        renderField('موبایل', 'mobile', dup.existing.mobile, dup.incoming.mobile, 'ltr'),
                        renderField('کد ملی', 'national_id', dup.existing.national_id, dup.incoming.national_id, 'ltr'),
                        renderField('سازمان', 'organization', dup.existing.organization, dup.incoming.organization),
                        renderField('حضور', 'present', presenceText(dup.existing.present), presenceText(dup.incoming.present)),
                      ];

                      return (
                        <div
                          key={dup.row_key}
                          className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-slate-900/60 overflow-hidden shadow-sm"
                        >
                          {/* Card Header */}
                          <div className="px-4 py-3 bg-slate-50/90 dark:bg-slate-950/60 border-b border-slate-200/70 dark:border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-2 text-xs">
                              <span className="font-black text-slate-900 dark:text-white tabular-nums">
                                ردیف {dup.row_number} فایل
                              </span>
                              <span className="px-2 py-0.5 rounded-lg bg-amber-500/15 text-amber-800 dark:text-amber-300 font-bold">
                                {MATCH_LABELS[dup.match_by]}
                              </span>
                              {dup.incoming.source_id && (
                                <span className="text-[11px] text-slate-500 dark:text-slate-400">
                                  (شناسه فایل #{dup.incoming.source_id} نادیده گرفته می‌شود)
                                </span>
                              )}
                            </div>

                            {/* Per-row Segmented Action */}
                            <div className="inline-flex rounded-xl p-0.5 bg-slate-200/80 dark:bg-slate-800 gap-0.5 self-start sm:self-auto">
                              {([
                                { id: 'keep_existing', label: 'قبلی' },
                                { id: 'use_new', label: 'جدید' },
                                { id: 'smart_merge', label: 'ادغام هوشمند' },
                              ] as { id: DuplicateAction; label: string }[]).map((opt) => (
                                <button
                                  key={opt.id}
                                  type="button"
                                  onClick={() => setRowAction(dup.row_key, opt.id)}
                                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all cursor-pointer ${
                                    chosen === opt.id
                                      ? opt.id === 'keep_existing'
                                        ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-sm'
                                        : opt.id === 'use_new'
                                          ? 'bg-amber-500 text-white shadow-sm'
                                          : 'bg-indigo-600 text-white shadow-sm'
                                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                                  }`}
                                >
                                  {opt.label}
                                </button>
                              ))}
                            </div>
                          </div>

                          {/* Side-by-Side Comparison */}
                          <div className="grid grid-cols-1 sm:grid-cols-2 divide-y sm:divide-y-0 sm:divide-x sm:divide-x-reverse divide-slate-200/70 dark:divide-white/10">
                            {/* Existing */}
                            <div className="p-3.5 space-y-1.5">
                              <div className="flex items-center justify-between text-[11px] font-black text-slate-500 dark:text-slate-400 mb-2">
                                <span>فعلی در سیستم (شناسه #{dup.existing.id})</span>
                                <span className="font-normal tabular-nums">{formatDateShort(dup.existing.registered_at)}</span>
                              </div>
                              {fields.map((f) => (
                                <div key={`ex-${f.label}`} className="flex items-center justify-between gap-2 text-xs">
                                  <span className="text-slate-500 dark:text-slate-400">{f.label}:</span>
                                  <span
                                    dir={f.dir}
                                    className={`font-semibold truncate max-w-[65%] ${
                                      f.changed
                                        ? 'text-slate-900 dark:text-white bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 rounded'
                                        : 'text-slate-700 dark:text-slate-300'
                                    }`}
                                  >
                                    {f.oldVal}
                                  </span>
                                </div>
                              ))}
                            </div>

                            {/* Incoming */}
                            <div className="p-3.5 space-y-1.5 bg-indigo-500/[0.02] dark:bg-indigo-500/[0.04]">
                              <div className="flex items-center justify-between text-[11px] font-black text-indigo-600 dark:text-indigo-400 mb-2">
                                <span>جدید در فایل</span>
                                <span className="font-normal tabular-nums">{formatDateShort(dup.incoming.registered_at)}</span>
                              </div>
                              {fields.map((f) => (
                                <div key={`in-${f.label}`} className="flex items-center justify-between gap-2 text-xs">
                                  <span className="text-slate-500 dark:text-slate-400">{f.label}:</span>
                                  <span
                                    dir={f.dir}
                                    className={`font-semibold truncate max-w-[65%] ${
                                      f.changed
                                        ? 'text-amber-800 dark:text-amber-300 bg-amber-500/15 px-1.5 py-0.5 rounded font-bold'
                                        : 'text-slate-700 dark:text-slate-300'
                                    }`}
                                  >
                                    {f.newVal}
                                  </span>
                                </div>
                              ))}
                            </div>
                          </div>

                          {dup.differences.length > 0 ? (
                            <div className="px-4 py-2 bg-amber-500/6 dark:bg-amber-500/10 border-t border-amber-500/15 text-[11px] text-amber-800 dark:text-amber-300">
                              فیلدهای متفاوت: {dup.differences.map((d) => FIELD_LABELS[d] || d).join('، ')}
                            </div>
                          ) : (
                            <div className="px-4 py-2 bg-slate-50 dark:bg-slate-950/40 border-t border-slate-200/70 dark:border-white/10 text-[11px] text-slate-500 dark:text-slate-400">
                              تمام مشخصات یکسان است.
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </>
              )}
            </div>
          )}

          {/* New Rows View */}
          {activeView === 'new' && (
            <div className="rounded-2xl border border-slate-200 dark:border-white/10 overflow-hidden">
              {preview.new_rows.length === 0 ? (
                <div className="py-10 text-center text-sm text-slate-500 dark:text-slate-400">
                  ردیف جدیدی برای ثبت وجود ندارد.
                </div>
              ) : (
                <div className="overflow-x-auto max-h-80">
                  <table className="w-full text-xs text-start">
                    <thead className="bg-slate-50 dark:bg-slate-900/90 text-slate-600 dark:text-slate-300 sticky top-0">
                      <tr>
                        <th className="px-3 py-2.5 text-start font-bold">ردیف</th>
                        <th className="px-3 py-2.5 text-start font-bold">نام و نام خانوادگی</th>
                        <th className="px-3 py-2.5 text-start font-bold">موبایل</th>
                        <th className="px-3 py-2.5 text-start font-bold">کد ملی</th>
                        <th className="px-3 py-2.5 text-start font-bold">سازمان</th>
                        <th className="px-3 py-2.5 text-start font-bold">حضور</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-white/5">
                      {preview.new_rows.slice(0, 100).map((item) => (
                        <tr key={item.row_key} className="hover:bg-slate-50/70 dark:hover:bg-white/[0.02]">
                          <td className="px-3 py-2 tabular-nums text-slate-500">{item.row_number}</td>
                          <td className="px-3 py-2 font-bold text-slate-900 dark:text-white">
                            {item.incoming.first_name} {item.incoming.last_name}
                          </td>
                          <td className="px-3 py-2 tabular-nums" dir="ltr">{item.incoming.mobile}</td>
                          <td className="px-3 py-2 tabular-nums" dir="ltr">{item.incoming.national_id || '—'}</td>
                          <td className="px-3 py-2 text-slate-600 dark:text-slate-300">{item.incoming.organization || '—'}</td>
                          <td className="px-3 py-2">
                            <span className={item.incoming.present === 1 ? 'text-emerald-600 dark:text-emerald-400 font-bold' : 'text-slate-500'}>
                              {presenceText(item.incoming.present)}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  {preview.new_rows.length > 100 && (
                    <div className="px-4 py-2 text-[11px] text-slate-500 dark:text-slate-400 bg-slate-50 dark:bg-slate-900/60 border-t border-slate-200/70 dark:border-white/10">
                      نمایش ۱۰۰ ردیف اول از {preview.new_rows.length} ردیف جدید.
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* In-File Duplicates View */}
          {activeView === 'in_file' && (
            <div className="space-y-2">
              {preview.in_file_duplicates.length === 0 ? (
                <div className="py-10 text-center text-sm text-slate-500 dark:text-slate-400 rounded-2xl border border-dashed border-slate-200 dark:border-white/10">
                  مورد تکراری داخل خود فایل پیدا نشد.
                </div>
              ) : (
                preview.in_file_duplicates.map((item) => (
                  <div
                    key={item.row_key}
                    className="p-3 rounded-2xl border border-sky-500/20 bg-sky-500/5 dark:bg-sky-500/10 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                  >
                    <div>
                      <span className="font-black text-slate-900 dark:text-white tabular-nums">ردیف {item.row_number}:</span>{' '}
                      <span className="font-bold text-slate-800 dark:text-slate-200">
                        {item.incoming.first_name} {item.incoming.last_name}
                      </span>{' '}
                      <span className="text-slate-500 dark:text-slate-400 tabular-nums" dir="ltr">({item.incoming.mobile})</span>
                    </div>
                    <span className="text-sky-700 dark:text-sky-300 font-semibold">{item.reason}</span>
                  </div>
                ))
              )}
            </div>
          )}

          {/* Invalid Rows View */}
          {activeView === 'invalid' && (
            <div className="space-y-2">
              {preview.invalid_rows.length === 0 ? (
                <div className="py-10 text-center text-sm text-slate-500 dark:text-slate-400 rounded-2xl border border-dashed border-slate-200 dark:border-white/10">
                  همه ردیف‌ها معتبر هستند.
                </div>
              ) : (
                preview.invalid_rows.map((item) => (
                  <div
                    key={item.row_key}
                    className="p-3.5 rounded-2xl border border-rose-500/25 bg-rose-500/6 dark:bg-rose-500/12 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                  >
                    <div className="space-y-0.5">
                      <div>
                        <span className="font-black text-rose-700 dark:text-rose-300 tabular-nums">ردیف {item.row_number}:</span>{' '}
                        <span className="font-bold text-slate-900 dark:text-white">
                          {item.incoming.first_name} {item.incoming.last_name || '(بدون نام)'}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-600 dark:text-slate-400 tabular-nums" dir="ltr">
                        {item.incoming.mobile || '—'} {item.incoming.national_id ? `· NID: ${item.incoming.national_id}` : ''}
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 text-rose-700 dark:text-rose-300 font-bold">
                      <SolarIcon name="alert-circle" className="w-4 h-4 shrink-0" />
                      <span>{item.reason}</span>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 sm:px-6 py-4 border-t border-slate-200/80 dark:border-white/10 bg-slate-50/90 dark:bg-slate-950/70 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shrink-0">
          <div className="text-xs text-slate-600 dark:text-slate-300 tabular-nums leading-relaxed">
            خلاصه اجرا: <span className="font-bold text-emerald-600 dark:text-emerald-400">{counts.newCount} جدید</span>
            {counts.merge > 0 && <> · <span className="font-bold text-indigo-600 dark:text-indigo-400">{counts.merge} ادغام هوشمند</span></>}
            {counts.replace > 0 && <> · <span className="font-bold text-amber-600 dark:text-amber-400">{counts.replace} جایگزینی</span></>}
            {counts.keep > 0 && <> · <span className="font-bold text-slate-500">{counts.keep} حفظ قبلی</span></>}
            {counts.invalidCount > 0 && <> · <span className="font-bold text-rose-600 dark:text-rose-400">{counts.invalidCount} رد شده</span></>}
          </div>

          <div className="flex items-center gap-2 justify-end">
            <button
              type="button"
              disabled={submitting}
              onClick={onClose}
              className="px-4 py-2.5 rounded-xl border border-slate-300 dark:border-white/15 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-sm font-bold hover:bg-slate-100 dark:hover:bg-slate-700 cursor-pointer disabled:opacity-50"
            >
              انصراف
            </button>
            <button
              type="button"
              disabled={!canConfirm}
              onClick={() => onConfirm(resolutions, defaultAction)}
              className="px-5 py-2.5 rounded-xl bg-gradient-to-l from-indigo-600 to-[#e14974] text-white text-sm font-black shadow-lg shadow-indigo-500/20 hover:opacity-95 transition-opacity cursor-pointer disabled:opacity-50 flex items-center gap-2"
            >
              <SolarIcon name={submitting ? 'clock' : 'check-circle'} className="w-4 h-4" />
              <span>{submitting ? 'در حال ثبت...' : 'تأیید و اجرای ایمپورت'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
};
