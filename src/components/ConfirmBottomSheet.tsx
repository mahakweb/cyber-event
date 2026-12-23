import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { SolarIcon } from './SolarIcon';

export type ConfirmSheetTone = 'danger' | 'warning' | 'success' | 'primary';

export interface ConfirmBottomSheetProps {
  open: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: ConfirmSheetTone;
  icon?: string;
  loading?: boolean;
  onConfirm: () => void | Promise<void>;
  onCancel: () => void;
}

const TONE_STYLES: Record<
  ConfirmSheetTone,
  { iconWrap: string; confirmBtn: string; defaultIcon: string }
> = {
  danger: {
    iconWrap: 'bg-red-500/12 text-red-600 dark:text-red-400',
    confirmBtn:
      'bg-gradient-to-l from-red-600 to-rose-500 text-white shadow-[0_12px_26px_-8px_rgba(225,29,72,0.55)] hover:shadow-[0_16px_34px_-8px_rgba(225,29,72,0.72)]',
    defaultIcon: 'trash',
  },
  warning: {
    iconWrap: 'bg-amber-500/12 text-amber-600 dark:text-amber-400',
    confirmBtn:
      'bg-gradient-to-l from-amber-600 to-orange-500 text-white shadow-[0_12px_26px_-8px_rgba(217,119,6,0.52)] hover:shadow-[0_16px_34px_-8px_rgba(217,119,6,0.68)]',
    defaultIcon: 'alert-circle',
  },
  success: {
    iconWrap: 'bg-emerald-500/12 text-emerald-600 dark:text-emerald-400',
    confirmBtn:
      'bg-gradient-to-l from-emerald-600 to-teal-500 text-white shadow-[0_12px_26px_-8px_rgba(5,150,105,0.52)] hover:shadow-[0_16px_34px_-8px_rgba(5,150,105,0.68)]',
    defaultIcon: 'check-circle',
  },
  primary: {
    iconWrap: 'bg-gradient-to-br from-rose-500/15 to-orange-400/15 text-[#e14974] dark:text-rose-400',
    confirmBtn:
      'bg-gradient-to-l from-[#e14974] via-[#f0606b] to-[#f4824f] text-white shadow-[0_12px_26px_-8px_rgba(240,96,107,0.58)] hover:shadow-[0_16px_34px_-8px_rgba(240,96,107,0.75)]',
    defaultIcon: 'sparkles',
  },
};

export const ConfirmBottomSheet: React.FC<ConfirmBottomSheetProps> = ({
  open,
  title,
  description,
  confirmLabel = 'تایید',
  cancelLabel = 'انصراف',
  tone = 'danger',
  icon,
  loading = false,
  onConfirm,
  onCancel,
}) => {
  const [mounted, setMounted] = useState(open);
  const [closing, setClosing] = useState(false);
  const [dragOffsetY, setDragOffsetY] = useState(0);
  const closeTimerRef = useRef<number | null>(null);
  const touchStartYRef = useRef<number | null>(null);

  useEffect(() => {
    if (open) {
      if (closeTimerRef.current) {
        window.clearTimeout(closeTimerRef.current);
        closeTimerRef.current = null;
      }
      setDragOffsetY(0);
      setClosing(false);
      setMounted(true);
    } else if (mounted && !closing) {
      setClosing(true);
      closeTimerRef.current = window.setTimeout(() => {
        setMounted(false);
        setClosing(false);
        setDragOffsetY(0);
      }, 210);
    }
  }, [open, mounted, closing]);

  useEffect(() => {
    return () => {
      if (closeTimerRef.current) window.clearTimeout(closeTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (!mounted) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !loading) {
        onCancel();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [mounted, loading, onCancel]);

  if (!mounted) return null;

  const toneStyle = TONE_STYLES[tone];

  const handleTouchStart = (e: React.TouchEvent) => {
    if (loading) return;
    touchStartYRef.current = e.touches[0].clientY;
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (loading || touchStartYRef.current === null) return;
    const delta = e.touches[0].clientY - touchStartYRef.current;
    if (delta > 0) setDragOffsetY(delta);
  };

  const handleTouchEnd = () => {
    if (!loading && dragOffsetY > 85) {
      onCancel();
    } else {
      setDragOffsetY(0);
    }
    touchStartYRef.current = null;
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[110] flex items-end justify-center p-0 sm:p-4 font-['Vazirmatn']"
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="confirm-sheet-title"
      aria-describedby="confirm-sheet-desc"
    >
      {/* Blurred Backdrop */}
      <div
        onClick={() => {
          if (!loading) onCancel();
        }}
        className={`fixed inset-0 bg-slate-950/45 dark:bg-black/65 backdrop-blur-sm ${
          closing ? 'animate-backdrop-out' : 'animate-backdrop-in'
        }`}
      />

      {/* Floating Inset Rounded Bottom Sheet (matching Registration sheet) */}
      <div
        style={dragOffsetY > 0 ? { transform: `translate3d(0, ${dragOffsetY}px, 0)` } : undefined}
        className={`relative z-10 w-[calc(100%-2rem)] max-w-[400px] sm:max-w-[460px] mb-4 sm:mb-6 bg-white dark:bg-[#13182a] border border-slate-200/80 dark:border-white/10 rounded-[2rem] sm:rounded-[2.25rem] shadow-[0_28px_80px_-16px_rgba(15,23,42,0.35)] dark:shadow-[0_32px_90px_-16px_rgba(0,0,0,0.85)] overflow-hidden ${
          closing ? 'animate-sheet-out' : dragOffsetY > 0 ? '' : 'animate-sheet-in'
        }`}
      >
        {/* Drag Handle */}
        <div
          onTouchStart={handleTouchStart}
          onTouchMove={handleTouchMove}
          onTouchEnd={handleTouchEnd}
          className="px-6 pt-3 pb-1 touch-none select-none"
        >
          <div className="w-11 h-1.5 rounded-full bg-slate-200 dark:bg-slate-700 mx-auto" />
        </div>

        {/* Body */}
        <div className="px-6 sm:px-7 pt-4 pb-6 text-center">
          <div
            className={`w-14 h-14 rounded-2xl flex items-center justify-center mx-auto mb-4 ${toneStyle.iconWrap}`}
          >
            <SolarIcon name={icon || toneStyle.defaultIcon} className="w-7 h-7" />
          </div>

          <h3
            id="confirm-sheet-title"
            className="text-lg sm:text-xl font-black text-slate-900 dark:text-white mb-2 [text-wrap:balance]"
          >
            {title}
          </h3>
          <p
            id="confirm-sheet-desc"
            className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed mb-6"
          >
            {description}
          </p>

          <div className="flex flex-col-reverse sm:flex-row gap-2.5 sm:gap-3">
            <button
              type="button"
              disabled={loading}
              onClick={onCancel}
              className="flex-1 px-5 py-3.5 rounded-full bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-semibold text-sm transition-colors cursor-pointer disabled:opacity-50 min-h-[48px]"
            >
              {cancelLabel}
            </button>
            <button
              type="button"
              disabled={loading}
              onClick={() => onConfirm()}
              className={`flex-1 inline-flex items-center justify-center gap-2 px-5 py-3.5 rounded-full font-bold text-sm transition-all hover:-translate-y-0.5 active:translate-y-0 cursor-pointer disabled:opacity-60 min-h-[48px] ${toneStyle.confirmBtn}`}
            >
              {loading && (
                <span className="w-4 h-4 rounded-full border-2 border-white/30 border-t-white animate-spin" />
              )}
              <span>{loading ? 'در حال انجام...' : confirmLabel}</span>
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
};
