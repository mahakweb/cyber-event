import React, { useState, useEffect } from 'react';
import { SolarIcon } from '../components/SolarIcon';
import { api, socket } from '../services/api';
import { EventSettings, Winner } from '../types';

interface DrawPageProps {
  navigate: (route: string) => void;
  isAdminLoggedIn: boolean;
}

export const DrawPage: React.FC<DrawPageProps> = ({ isAdminLoggedIn }) => {
  const [settings, setSettings] = useState<EventSettings | null>(null);
  const [winners, setWinners] = useState<Winner[]>([]);
  const [eligibleCount, setEligibleCount] = useState<number>(0);
  const [currentWinner, setCurrentWinner] = useState<any>(null);
  const [spinningDigits, setSpinningDigits] = useState<string[]>(Array(11).fill('0'));
  const [isSpinning, setIsSpinning] = useState(false);
  const [loading, setLoading] = useState(false);
  const [notice, setNotice] = useState<{ type: 'error' | 'info'; text: string } | null>(null);

  useEffect(() => {
    api.getSettings().then(setSettings);
    api.getWinners().then(setWinners);

    if (isAdminLoggedIn) {
      api.getEligibleDraw().then(list => setEligibleCount(list.length));
    }

    socket.on('winner_selected', (data) => {
      startWheelAnimation(data.winner);
    });

    socket.on('draw_status_changed', (data) => {
      setSettings(prev => prev ? { ...prev, draw_active: data.draw_active } : null);
    });

    socket.on('competition_status_changed', (data) => {
      setSettings(prev => prev ? { ...prev, competition_status: data.status } : null);
    });

    const handleSettingsUpdated = (updated: EventSettings) => {
      setSettings(updated);
    };
    socket.on('settings_updated', handleSettingsUpdated);

    return () => {
      socket.off('winner_selected');
      socket.off('draw_status_changed');
      socket.off('competition_status_changed');
      socket.off('settings_updated', handleSettingsUpdated);
    };
  }, [isAdminLoggedIn]);

  const startWheelAnimation = (winnerData: any) => {
    setIsSpinning(true);
    setCurrentWinner(null);
    setNotice(null);

    const targetMobile = winnerData.mobile;
    let iterations = 0;
    const maxIterations = 20;

    const interval = setInterval(() => {
      iterations++;
      const randomDigits = Array.from({ length: 11 }, () => Math.floor(Math.random() * 10).toString());
      setSpinningDigits(randomDigits);

      if (iterations >= maxIterations) {
        clearInterval(interval);
        setSpinningDigits(targetMobile.split(''));
        setIsSpinning(false);
        setCurrentWinner(winnerData);
        api.getWinners().then(setWinners);
        if (isAdminLoggedIn) {
          api.getEligibleDraw().then(list => setEligibleCount(list.length));
        }
      }
    }, 100);
  };

  const handleTriggerDraw = async () => {
    setNotice(null);
    if (settings?.competition_status !== 'finished') {
      setNotice({ type: 'error', text: 'لطفاً ابتدا مسابقه آنلاین را پایان دهید، سپس قرعه‌کشی را شروع کنید.' });
      return;
    }
    if (settings?.prize_count && winners.length >= settings.prize_count) {
      setNotice({ type: 'info', text: `سقف تعداد برندگان (${settings.prize_count} نفر) تکمیل شده است.` });
      return;
    }
    setLoading(true);
    try {
      await api.drawWinner();
    } catch (err: any) {
      setNotice({ type: 'error', text: err.response?.data?.error || 'خطا در اجرای قرعه‌کشی.' });
    } finally {
      setLoading(false);
    }
  };

  const maskMobile = (mobile: string) => {
    if (!mobile || mobile.length < 11) return '09********';
    return mobile.substring(0, 2) + 'X***' + mobile.substring(7);
  };

  const badge = settings?.draw_badge_text?.trim() || '';
  const title = settings?.draw_title?.trim() || '';
  const desc = settings?.draw_description?.trim() || '';
  const hasHeader = Boolean(badge || title || desc);

  return (
    <div className="max-w-6xl w-full mx-auto px-3 sm:px-6 lg:px-8 py-8 sm:py-12 transition-colors">
      {hasHeader && (
        <div className="text-center mb-10 sm:mb-12">
          {badge && (
            <div className="inline-flex items-center gap-2 text-xs sm:text-sm font-semibold text-[#e14974] dark:text-rose-400 mb-3">
              <SolarIcon name="gift" className="w-4 h-4" />
              <span>{badge}</span>
            </div>
          )}
          {title && (
            <h1 className="text-[clamp(1.9rem,4vw,3.2rem)] font-black text-slate-900 dark:text-white mb-3 tracking-tight [text-wrap:balance]">
              {title}
            </h1>
          )}
          {desc && (
            <p className="text-slate-600 dark:text-slate-300 max-w-xl mx-auto text-sm sm:text-base leading-relaxed">
              {desc}
            </p>
          )}
        </div>
      )}

      {notice && (
        <div
          className={`mb-6 p-4 rounded-2xl border text-sm flex items-center justify-center gap-2 ${
            notice.type === 'error'
              ? 'bg-red-500/10 border-red-500/25 text-red-600 dark:text-red-400'
              : 'bg-amber-500/10 border-amber-500/25 text-amber-700 dark:text-amber-300'
          }`}
        >
          <SolarIcon name="alert-circle" className="w-5 h-5 shrink-0" />
          <span>{notice.text}</span>
        </div>
      )}

      {isAdminLoggedIn && (
        <div className="bg-white/95 dark:bg-[#111629]/92 backdrop-blur-xl border border-white dark:border-white/10 rounded-[1.75rem] p-5 sm:p-6 mb-8 flex flex-col sm:flex-row items-center justify-between gap-4 shadow-[0_16px_45px_-20px_rgba(15,23,42,0.12)] dark:shadow-[0_20px_50px_-20px_rgba(0,0,0,0.65)]">
          <div className="flex items-center gap-3.5 text-center sm:text-start">
            <div className="w-11 h-11 bg-gradient-to-br from-rose-500/15 to-orange-400/15 text-[#e14974] dark:text-rose-400 rounded-2xl flex items-center justify-center shrink-0">
              <SolarIcon name="trophy" className="w-5 h-5" />
            </div>
            <div>
              <h4 className="text-slate-900 dark:text-white font-bold text-sm">کنترل قرعه‌کشی زنده</h4>
              <p className="text-slate-500 dark:text-slate-400 text-xs tabular-nums mt-0.5">
                واجد شرایط: <strong className="text-slate-900 dark:text-white">{eligibleCount} نفر</strong>
                <span className="mx-2 text-slate-300 dark:text-slate-700">·</span>
                سقف برندگان: <strong className="text-[#e14974] dark:text-rose-400">{settings?.prize_count || 5} نفر</strong>
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleTriggerDraw}
            disabled={loading || isSpinning}
            className="w-full sm:w-auto bg-gradient-to-l from-[#e14974] via-[#f0606b] to-[#f4824f] text-white font-bold px-8 py-3.5 rounded-full transition-all shadow-[0_12px_28px_-8px_rgba(240,96,107,0.58)] hover:shadow-[0_16px_36px_-8px_rgba(240,96,107,0.75)] hover:-translate-y-0.5 disabled:opacity-50 text-sm cursor-pointer whitespace-nowrap min-h-[48px]"
          >
            {isSpinning ? 'در حال چرخش گردونه...' : 'انتخاب برنده بعدی'}
          </button>
        </div>
      )}

      {/* Main Live Draw Stage */}
      <section className="bg-white/95 dark:bg-[#111629]/92 backdrop-blur-xl rounded-[2rem] sm:rounded-[2.5rem] border border-white dark:border-white/10 shadow-[0_24px_70px_-24px_rgba(15,23,42,0.14)] dark:shadow-[0_28px_80px_-24px_rgba(0,0,0,0.75)] p-6 sm:p-12 text-center mb-12 relative overflow-hidden transition-colors">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-tr from-rose-200/20 via-transparent to-indigo-200/20 dark:from-rose-500/8 dark:via-transparent dark:to-indigo-500/10"
        />

        <h3 className="relative text-sm sm:text-base font-bold text-slate-600 dark:text-slate-300 mb-7 flex items-center justify-center gap-2">
          <SolarIcon name="sparkles" className="w-5 h-5 text-[#e14974] dark:text-rose-400" />
          <span>شماره موبایل برنده خوش‌اقبال</span>
        </h3>

        <div className="relative flex flex-wrap justify-center gap-1.5 sm:gap-2.5 md:gap-3 mb-8" dir="ltr">
          {spinningDigits.map((digit, index) => (
            <div
              key={index}
              className={`w-9 h-14 sm:w-12 sm:h-16 md:w-14 md:h-20 rounded-2xl border flex items-center justify-center text-xl sm:text-2xl md:text-3xl font-black tabular-nums transition-all duration-150 ${
                isSpinning
                  ? 'bg-rose-50 dark:bg-rose-950/40 border-[#e14974]/60 text-[#e14974] dark:text-rose-300 shadow-[0_8px_24px_-8px_rgba(240,96,107,0.45)] scale-105'
                  : 'bg-slate-50 dark:bg-slate-950/80 border-slate-200/90 dark:border-slate-700/80 text-slate-900 dark:text-white shadow-sm'
              }`}
            >
              {digit}
            </div>
          ))}
        </div>

        {currentWinner && !isSpinning && (
          <div className="relative bg-gradient-to-br from-emerald-500/10 to-teal-500/5 border border-emerald-500/25 rounded-3xl p-6 max-w-md mx-auto">
            <div className="inline-flex items-center gap-1.5 text-emerald-600 dark:text-emerald-400 font-bold text-sm mb-2">
              <SolarIcon name="check-circle" className="w-5 h-5" />
              <span>تبریک! برنده مشخص شد</span>
            </div>
            <div className="text-slate-900 dark:text-white text-2xl font-black">
              {currentWinner.first_name} {currentWinner.last_name}
            </div>
            <div className="text-[#e14974] dark:text-rose-400 text-sm font-semibold tabular-nums mt-1">
              {maskMobile(currentWinner.mobile)}
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400 mt-2">
              {currentWinner.prize_title}
            </div>
          </div>
        )}
      </section>

      {/* Winners List */}
      <section>
        <div className="flex items-center justify-between gap-4 mb-5 px-1">
          <h3 className="text-lg sm:text-xl font-black text-slate-900 dark:text-white flex items-center gap-2.5">
            <SolarIcon name="award" className="w-5 h-5 text-[#e14974] dark:text-rose-400" />
            <span>فهرست برندگان قرعه‌کشی</span>
            <span className="text-sm font-semibold text-slate-500 dark:text-slate-400 tabular-nums">
              ({winners.length})
            </span>
          </h3>
        </div>

        {winners.length === 0 ? (
          <div className="bg-white/90 dark:bg-[#111629]/85 backdrop-blur-xl border border-white dark:border-white/10 rounded-[2rem] p-12 text-center text-slate-500 dark:text-slate-400 text-sm shadow-sm">
            هنوز برنده‌ای انتخاب نشده است.
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5">
            {winners.map((winner) => (
              <div
                key={winner.id}
                className="bg-white/95 dark:bg-[#111629]/92 backdrop-blur-xl border border-white dark:border-white/10 rounded-[1.75rem] p-6 shadow-[0_14px_40px_-20px_rgba(15,23,42,0.12)] dark:shadow-[0_18px_45px_-20px_rgba(0,0,0,0.6)] relative overflow-hidden transition-colors"
              >
                <div className="absolute top-0 end-0 bg-gradient-to-l from-[#e14974] to-[#f4824f] text-white px-3.5 py-1 rounded-es-2xl text-[11px] font-bold tabular-nums">
                  رتبه {winner.rank}
                </div>
                <div className="flex items-center gap-3.5 mb-4">
                  <div className="w-11 h-11 bg-gradient-to-br from-rose-500/15 to-orange-400/15 text-[#e14974] dark:text-rose-400 rounded-2xl flex items-center justify-center shrink-0">
                    <SolarIcon name="trophy" className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <h4 className="text-slate-900 dark:text-white font-bold truncate">
                      {winner.first_name} {winner.last_name}
                    </h4>
                    <p className="text-xs text-[#e14974] dark:text-rose-400 font-medium tabular-nums">
                      {maskMobile(winner.mobile)}
                    </p>
                  </div>
                </div>
                <div className="text-xs text-slate-500 dark:text-slate-400 pt-3 border-t border-slate-100 dark:border-white/5 flex items-center justify-between gap-2">
                  <span className="truncate">{winner.prize_title}</span>
                  <span className="tabular-nums shrink-0">{new Date(winner.drawn_at).toLocaleTimeString('fa-IR')}</span>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
