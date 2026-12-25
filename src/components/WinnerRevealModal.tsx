import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { SolarIcon } from './SolarIcon';
import { LiveWinnerCard } from '../types';
import { formatWinnerBadge, maskMiddleThreeMobile } from '../utils/winnerLabel';

interface WinnerRevealModalProps {
  open: boolean;
  winner: LiveWinnerCard | null;
  questionIndex?: number;
  rankLabelPrefix?: string;
  onClose: () => void;
  /** Optional primary action (e.g. admin "انتظار سوال بعدی") */
  primaryActionLabel?: string;
  onPrimaryAction?: () => void;
  primaryActionDisabled?: boolean;
  /** When true, format mobile as exact 3-middle stars (safe for public & hall projection) */
  maskMiddleThree?: boolean;
}

export const WinnerRevealModal: React.FC<WinnerRevealModalProps> = ({
  open,
  winner,
  questionIndex,
  rankLabelPrefix,
  onClose,
  primaryActionLabel,
  onPrimaryAction,
  primaryActionDisabled = false,
  maskMiddleThree = true
}) => {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open || !winner || typeof document === 'undefined') return null;

  const displayMobile = maskMiddleThree ? maskMiddleThreeMobile(winner.mobile) : winner.mobile;
  const badgeLabel = formatWinnerBadge(
    {
      ...winner,
      question_number:
        winner.question_number ?? (typeof questionIndex === 'number' ? questionIndex + 1 : null)
    },
    rankLabelPrefix
  );
  const headingLabel = winner.prize_title || `برنده ${badgeLabel}`;

  return createPortal(
    <div
      className="fixed inset-0 z-[120] flex items-end sm:items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="اعلام برنده قرعه‌کشی"
      dir="rtl"
    >
      {/* Backdrop */}
      <div
        className="absolute inset-0 bg-slate-950/60 backdrop-blur-sm transition-opacity"
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Modal on desktop / Bottom sheet on mobile */}
      <div className="relative w-full sm:max-w-md bg-white dark:bg-[#111629] border-t sm:border border-white/80 dark:border-white/10 rounded-t-[2rem] sm:rounded-[2.25rem] shadow-[0_-12px_50px_-10px_rgba(15,23,42,0.35)] sm:shadow-[0_30px_90px_-20px_rgba(0,0,0,0.65)] overflow-hidden p-6 sm:p-8 text-center">
        {/* Decorative top glow */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-20 inset-x-0 h-44 bg-gradient-to-b from-rose-500/20 via-amber-400/12 to-transparent dark:from-rose-500/25 dark:via-amber-500/10"
        />

        {/* Mobile drag handle */}
        <div className="w-10 h-1 rounded-full bg-slate-300 dark:bg-slate-700 mx-auto mb-5 sm:hidden" aria-hidden="true" />

        {/* Close X */}
        <button
          type="button"
          onClick={onClose}
          aria-label="بستن"
          className="absolute top-4 end-4 w-9 h-9 rounded-full bg-slate-100/90 dark:bg-slate-800/90 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 flex items-center justify-center transition-colors cursor-pointer"
        >
          <SolarIcon name="x" className="w-4 h-4" />
        </button>

        {/* Trophy icon */}
        <div className="relative w-20 h-20 rounded-3xl bg-gradient-to-br from-amber-400 via-[#f4824f] to-[#e14974] text-white flex items-center justify-center mx-auto mb-5 shadow-[0_16px_38px_-10px_rgba(225,73,116,0.65)]">
          <SolarIcon name="trophy" className="w-10 h-10" />
        </div>

        <div className="relative space-y-1.5 mb-5">
          <div className="text-xs sm:text-sm font-bold text-[#e14974] dark:text-rose-400">
            تبریک! {headingLabel}
          </div>
          <h3 className="text-2xl sm:text-3xl font-black text-slate-900 dark:text-white tracking-tight">
            {winner.first_name} {winner.last_name}
          </h3>
        </div>

        {/* Details card */}
        <div className="relative rounded-2xl bg-slate-50 dark:bg-slate-950/70 border border-slate-200/80 dark:border-white/10 p-4 space-y-2.5 text-sm mb-6">
          <div className="flex items-center justify-between gap-3">
            <span className="text-xs text-slate-500 dark:text-slate-400">شماره موبایل</span>
            <span className="font-black text-base text-[#e14974] dark:text-rose-400 tabular-nums tracking-wider" dir="ltr">
              {displayMobile}
            </span>
          </div>

          {winner.organization && (
            <div className="flex items-center justify-between gap-3 pt-2 border-t border-slate-200/70 dark:border-white/5">
              <span className="text-xs text-slate-500 dark:text-slate-400 shrink-0">سازمان / محل ثبت‌نام</span>
              <span className="font-bold text-slate-800 dark:text-slate-200 text-end truncate">
                {winner.organization}
              </span>
            </div>
          )}

          {winner.selected_answer && (
            <div className="pt-2 border-t border-slate-200/70 dark:border-white/5 text-start">
              <span className="text-[11px] text-slate-500 dark:text-slate-400 block mb-1">پاسخ صحیح انتخاب‌شده</span>
              <span className="text-xs sm:text-sm font-bold text-emerald-700 dark:text-emerald-400 leading-relaxed block">
                {winner.selected_answer}
              </span>
            </div>
          )}
        </div>

        {/* Actions */}
        <div className="relative flex flex-col sm:flex-row gap-2.5">
          {primaryActionLabel && onPrimaryAction && (
            <button
              type="button"
              disabled={primaryActionDisabled}
              onClick={onPrimaryAction}
              className="flex-1 bg-gradient-to-l from-[#e14974] via-[#f0606b] to-[#f4824f] text-white font-bold px-5 py-3.5 rounded-full text-sm transition-all shadow-[0_12px_28px_-8px_rgba(240,96,107,0.58)] cursor-pointer disabled:opacity-50 min-h-[48px]"
            >
              {primaryActionLabel}
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className={`${
              primaryActionLabel ? 'sm:w-auto px-6' : 'w-full'
            } bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 font-bold py-3.5 rounded-full text-sm transition-colors cursor-pointer min-h-[48px]`}
          >
            {primaryActionLabel ? 'بستن' : 'متوجه شدم'}
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
};
