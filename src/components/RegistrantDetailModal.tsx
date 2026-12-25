import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { CompetitionSession, Registrant, Winner } from '../types';
import { SolarIcon } from './SolarIcon';

interface RegistrantDetailModalProps {
  registrant: Registrant | null;
  session?: CompetitionSession | null;
  winners: Winner[];
  onClose: () => void;
  onTogglePresent: (id: number, currentPresent: number) => void;
  onDelete: (reg: Registrant) => void;
  onOpenTicket: (token: string) => void;
}

function formatDateFa(iso?: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  try {
    return new Intl.DateTimeFormat('fa-IR', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    }).format(d);
  } catch {
    return iso.slice(0, 16).replace('T', ' ');
  }
}

export const RegistrantDetailModal: React.FC<RegistrantDetailModalProps> = ({
  registrant,
  session,
  winners,
  onClose,
  onTogglePresent,
  onDelete,
  onOpenTicket,
}) => {
  const [copiedField, setCopiedField] = useState<string | null>(null);

  if (!registrant || typeof document === 'undefined') return null;

  const isFake = registrant.is_fake === 1;
  const isPresent = registrant.present === 1;

  const copyValue = async (key: string, value: string) => {
    if (!value) return;
    try {
      await navigator.clipboard.writeText(value);
      setCopiedField(key);
      window.setTimeout(() => setCopiedField((prev) => (prev === key ? null : prev)), 1500);
    } catch {
      // Clipboard API unavailable in restricted iframe
    }
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[130] flex items-end sm:items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="جزئیات ثبت‌نام‌کننده"
      dir="rtl"
    >
      <div
        className="absolute inset-0 bg-slate-950/65 backdrop-blur-sm"
        onClick={onClose}
      />

      <div className="relative w-full sm:max-w-xl max-h-[90vh] flex flex-col bg-white dark:bg-[#111629] border-t sm:border border-slate-200 dark:border-white/10 rounded-t-[2rem] sm:rounded-[2rem] shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="px-5 sm:px-6 py-4 sm:py-5 border-b border-slate-200/80 dark:border-white/10 flex items-start justify-between gap-3 shrink-0">
          <div className="flex items-start gap-3 min-w-0">
            <div
              className={`w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 ${
                isFake
                  ? 'bg-violet-500/15 text-violet-600 dark:text-violet-400'
                  : 'bg-[#e14974]/12 text-[#e14974] dark:text-rose-400'
              }`}
            >
              <SolarIcon name={isFake ? 'sparkles' : 'user'} className="w-6 h-6" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-lg font-black text-slate-900 dark:text-white truncate">
                  {registrant.first_name} {registrant.last_name}
                </h3>
                {isFake && (
                  <span className="px-2 py-0.5 rounded-lg bg-violet-500/15 text-violet-700 dark:text-violet-300 text-[11px] font-black">
                    کاربر تستی
                  </span>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-2 mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                <span>شناسه #{registrant.id}</span>
                <span>·</span>
                <span
                  className={
                    isPresent
                      ? 'text-emerald-600 dark:text-emerald-400 font-bold'
                      : 'text-slate-500 dark:text-slate-400 font-semibold'
                  }
                >
                  {isPresent ? 'حاضر در سالن' : 'غایب / ثبت‌نام‌شده'}
                </span>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="بستن"
            className="w-9 h-9 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 flex items-center justify-center cursor-pointer shrink-0"
          >
            <SolarIcon name="x" className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-5 sm:px-6 py-4 space-y-4">
          {/* Core Info Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200/70 dark:border-white/5 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">شماره موبایل</div>
                <div className="text-sm font-black text-[#e14974] dark:text-rose-400 tabular-nums mt-0.5" dir="ltr">
                  {registrant.mobile}
                </div>
              </div>
              <button
                type="button"
                onClick={() => copyValue('mobile', registrant.mobile)}
                className="w-8 h-8 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-white/10 text-slate-500 dark:text-slate-300 flex items-center justify-center cursor-pointer shrink-0"
                title="کپی موبایل"
              >
                <SolarIcon name={copiedField === 'mobile' ? 'check' : 'copy'} className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200/70 dark:border-white/5 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">کد ملی</div>
                <div className="text-sm font-bold text-slate-900 dark:text-white tabular-nums mt-0.5" dir={registrant.national_id ? 'ltr' : 'rtl'}>
                  {registrant.national_id || 'ثبت نشده'}
                </div>
              </div>
              {registrant.national_id && (
                <button
                  type="button"
                  onClick={() => copyValue('nid', registrant.national_id)}
                  className="w-8 h-8 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-white/10 text-slate-500 dark:text-slate-300 flex items-center justify-center cursor-pointer shrink-0"
                  title="کپی کد ملی"
                >
                  <SolarIcon name={copiedField === 'nid' ? 'check' : 'copy'} className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200/70 dark:border-white/5">
              <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">سازمان / دستگاه</div>
              <div className="text-sm font-bold text-slate-900 dark:text-white mt-0.5">
                {registrant.organization || '—'}
              </div>
            </div>

            <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200/70 dark:border-white/5">
              <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">زمان ثبت‌نام</div>
              <div className="text-xs font-bold text-slate-900 dark:text-white tabular-nums mt-1">
                {formatDateFa(registrant.registered_at)}
              </div>
            </div>
          </div>

          {/* Ticket Token */}
          <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200/70 dark:border-white/5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div className="min-w-0">
              <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">توکن / کد پیگیری بلیت</div>
              <div className="text-xs font-mono font-semibold text-slate-800 dark:text-slate-200 break-all mt-0.5" dir="ltr">
                {registrant.token}
              </div>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => copyValue('token', registrant.token)}
                className="px-3 py-1.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-white/10 text-xs font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1.5 cursor-pointer"
              >
                <SolarIcon name={copiedField === 'token' ? 'check' : 'copy'} className="w-3.5 h-3.5" />
                <span>{copiedField === 'token' ? 'کپی شد' : 'کپی'}</span>
              </button>
              <button
                type="button"
                onClick={() => onOpenTicket(registrant.token)}
                className="px-3 py-1.5 rounded-xl bg-indigo-500/12 text-indigo-700 dark:text-indigo-300 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <SolarIcon name="external-link" className="w-3.5 h-3.5" />
                <span>بلیت</span>
              </button>
            </div>
          </div>

          {/* Check-in Details */}
          <div className="p-4 rounded-2xl border border-slate-200/80 dark:border-white/10 bg-white dark:bg-slate-950/40 space-y-2">
            <div className="flex items-center gap-2 text-xs font-black text-slate-800 dark:text-slate-100">
              <SolarIcon name="check-circle" className="w-4 h-4 text-emerald-500" />
              <span>اطلاعات حضور در رویداد</span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs pt-1">
              <div>
                <span className="text-slate-500 dark:text-slate-400 block text-[11px]">وضعیت</span>
                <span className={`font-bold ${isPresent ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-600 dark:text-slate-300'}`}>
                  {isPresent ? 'حاضر در سالن' : 'ثبت حضور نشده'}
                </span>
              </div>
              <div>
                <span className="text-slate-500 dark:text-slate-400 block text-[11px]">ساعت حضور</span>
                <span className="font-bold text-slate-900 dark:text-white tabular-nums">
                  {formatDateFa(registrant.checked_in_at)}
                </span>
              </div>
              <div>
                <span className="text-slate-500 dark:text-slate-400 block text-[11px]">منبع / ثبت‌کننده</span>
                <span className="font-bold text-slate-900 dark:text-white">
                  {registrant.checkin_source === 'walkin' ? 'حضوری جلوی در' : registrant.checked_in_by ? `ثبت‌نام قبلی (${registrant.checked_in_by})` : '—'}
                </span>
              </div>
            </div>
          </div>

          {/* Competition & Prize History */}
          <div className="p-4 rounded-2xl border border-slate-200/80 dark:border-white/10 bg-white dark:bg-slate-950/40 space-y-2.5">
            <div className="flex items-center gap-2 text-xs font-black text-slate-800 dark:text-slate-100">
              <SolarIcon name="trophy" className="w-4 h-4 text-amber-500" />
              <span>وضعیت در مسابقه و قرعه‌کشی</span>
            </div>
            {session ? (
              <div className="grid grid-cols-3 gap-2 text-center">
                <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-900">
                  <div className="text-base font-black text-indigo-600 dark:text-indigo-400 tabular-nums">{session.score}</div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">امتیاز</div>
                </div>
                <div className="p-2.5 rounded-xl bg-emerald-500/8">
                  <div className="text-base font-black text-emerald-600 dark:text-emerald-400 tabular-nums">{session.correct_count}</div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">پاسخ صحیح</div>
                </div>
                <div className="p-2.5 rounded-xl bg-rose-500/8">
                  <div className="text-base font-black text-rose-600 dark:text-rose-400 tabular-nums">{session.incorrect_count}</div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">پاسخ غلط</div>
                </div>
              </div>
            ) : (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                هنوز در مسابقه شرکت نکرده است.
              </p>
            )}

            {winners.length > 0 && (
              <div className="pt-2 border-t border-slate-100 dark:border-white/5 space-y-1.5">
                <div className="text-[11px] font-bold text-amber-600 dark:text-amber-400 flex items-center gap-1.5">
                  <SolarIcon name="gift" className="w-3.5 h-3.5" />
                  <span>جوایز برنده شده ({winners.length})</span>
                </div>
                {winners.map((w) => (
                  <div
                    key={w.id}
                    className="px-3 py-2 rounded-xl bg-amber-500/10 text-amber-800 dark:text-amber-300 text-xs font-bold flex items-center justify-between gap-2"
                  >
                    <span>{w.prize_title || 'جایزه مسابقه'}</span>
                    <span className="text-[11px] font-normal tabular-nums">{formatDateFa(w.drawn_at)}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Footer Actions */}
        <div className="px-5 sm:px-6 py-4 border-t border-slate-200/80 dark:border-white/10 bg-slate-50/90 dark:bg-slate-950/70 flex flex-wrap items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onTogglePresent(registrant.id, registrant.present)}
              className={`px-4 py-2 rounded-xl text-xs font-bold cursor-pointer transition-colors ${
                isPresent
                  ? 'bg-slate-200 dark:bg-slate-800 text-slate-800 dark:text-slate-200'
                  : 'bg-emerald-600 hover:bg-emerald-500 text-white'
              }`}
            >
              {isPresent ? 'لغو حضور' : 'ثبت حضور'}
            </button>
            <button
              type="button"
              onClick={() => {
                onClose();
                onDelete(registrant);
              }}
              className="px-3.5 py-2 rounded-xl bg-red-500/10 hover:bg-red-500/20 text-red-600 dark:text-red-400 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <SolarIcon name="trash" className="w-3.5 h-3.5" />
              <span>حذف</span>
            </button>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl border border-slate-300 dark:border-white/15 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-bold cursor-pointer"
          >
            بستن
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
};
