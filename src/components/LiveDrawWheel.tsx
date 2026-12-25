import React, { useEffect, useState } from 'react';
import { SolarIcon } from './SolarIcon';

interface LiveDrawWheelProps {
  /** Target 11-char mobile string (masked for public, full for admin) */
  targetMobile: string;
  /** ISO timestamp when the spin should finish (server-synced) */
  endsAt: string;
  /** Total spin duration in ms */
  durationMs: number;
  /** Optional server-now offset in ms (serverNow - localNow) */
  serverOffsetMs?: number;
  /** Compact variant for admin preview deck */
  compact?: boolean;
  /** Optional heading label */
  label?: string;
}

function normalizeTargetDigits(raw: string): string[] {
  const safe = String(raw || '').padEnd(11, '*').slice(0, 11);
  return safe.split('');
}

export const LiveDrawWheel: React.FC<LiveDrawWheelProps> = ({
  targetMobile,
  endsAt,
  durationMs,
  serverOffsetMs = 0,
  compact = false,
  label = 'در حال چرخش گردونه قرعه‌کشی...'
}) => {
  const [digits, setDigits] = useState<string[]>(() =>
    Array.from({ length: 11 }, () => String(Math.floor(Math.random() * 10)))
  );
  const [lockedCount, setLockedCount] = useState<number>(0);

  useEffect(() => {
    const target = normalizeTargetDigits(targetMobile);
    const endsAtMs = Date.parse(endsAt);
    const totalMs = Math.max(1200, Number(durationMs) || 3800);

    const tick = () => {
      const nowServerMs = Date.now() + serverOffsetMs;
      const remaining = Math.max(0, endsAtMs - nowServerMs);
      const progress = Math.max(0, Math.min(1, 1 - remaining / totalMs));

      // First 55%: all 11 digits spin rapidly.
      // Last 45%: lock digits sequentially left-to-right for dramatic reveal.
      let locked = 0;
      if (remaining <= 0) {
        locked = 11;
      } else if (progress > 0.55) {
        const lockProgress = (progress - 0.55) / 0.45;
        locked = Math.min(11, Math.floor(lockProgress * 11));
      }

      setLockedCount(locked);
      setDigits(
        target.map((ch, idx) =>
          idx < locked ? ch : String(Math.floor(Math.random() * 10))
        )
      );

      if (remaining <= 0) {
        window.clearInterval(interval);
      }
    };

    tick();
    const interval = window.setInterval(tick, 75);
    return () => window.clearInterval(interval);
  }, [targetMobile, endsAt, durationMs, serverOffsetMs]);

  const tileClass = compact
    ? 'w-7 h-10 sm:w-9 sm:h-12 text-base sm:text-lg rounded-xl'
    : 'w-8 h-12 sm:w-11 sm:h-15 md:w-12 md:h-16 text-lg sm:text-2xl md:text-3xl rounded-2xl';

  return (
    <div className={`rounded-3xl bg-gradient-to-br from-rose-500/8 via-white/80 to-orange-500/8 dark:from-rose-500/12 dark:via-slate-950/80 dark:to-orange-500/10 border border-[#e14974]/30 text-center ${compact ? 'p-4 sm:p-5' : 'p-6 sm:p-8'}`}>
      <div className="inline-flex items-center gap-2 text-xs sm:text-sm font-bold text-[#e14974] dark:text-rose-400 mb-5">
        <SolarIcon name="sparkles" className="w-4 h-4 sm:w-5 sm:h-5 animate-pulse" />
        <span>{label}</span>
      </div>

      <div className="flex flex-wrap items-center justify-center gap-1 sm:gap-1.5 md:gap-2" dir="ltr">
        {digits.map((digit, index) => {
          const isLocked = index < lockedCount;
          return (
            <div
              key={index}
              className={`${tileClass} border flex items-center justify-center font-black tabular-nums transition-colors duration-150 ${
                isLocked
                  ? 'bg-emerald-500/12 dark:bg-emerald-500/18 border-emerald-500/60 text-emerald-700 dark:text-emerald-300 shadow-sm'
                  : 'bg-rose-50 dark:bg-rose-950/45 border-[#e14974]/55 text-[#e14974] dark:text-rose-300 shadow-[0_8px_20px_-8px_rgba(240,96,107,0.4)]'
              }`}
            >
              {digit}
            </div>
          );
        })}
      </div>

      <p className="mt-4 text-xs text-slate-500 dark:text-slate-400">
        {lockedCount < 11 ? 'انتخاب تصادفی و عادلانه از میان پاسخ‌دهندگان صحیح...' : 'برنده مشخص شد! در حال نمایش اطلاعات...'}
      </p>
    </div>
  );
};
