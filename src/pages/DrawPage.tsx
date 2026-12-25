import React, { useState, useEffect, useRef } from 'react';
import { SolarIcon } from '../components/SolarIcon';
import { ConfirmBottomSheet } from '../components/ConfirmBottomSheet';
import { LiveDrawWheel } from '../components/LiveDrawWheel';
import { WinnerRevealModal } from '../components/WinnerRevealModal';
import { api, socket } from '../services/api';
import { EventSettings, Winner, LiveDrawRoll, LiveWinnerCard } from '../types';
import { formatWinnerBadge, maskMiddleThreeMobile } from '../utils/winnerLabel';

interface DrawPageProps {
  navigate: (route: string) => void;
  isAdminLoggedIn: boolean;
}

export const DrawPage: React.FC<DrawPageProps> = ({ isAdminLoggedIn }) => {
  const [settings, setSettings] = useState<EventSettings | null>(null);
  const [winners, setWinners] = useState<Winner[]>([]);
  const [eligibleCount, setEligibleCount] = useState<number>(0);
  const [activeRoll, setActiveRoll] = useState<LiveDrawRoll | null>(null);
  const [latestWinner, setLatestWinner] = useState<LiveWinnerCard | null>(null);
  const [winnerModalOpen, setWinnerModalOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [notice, setNotice] = useState<{ type: 'error' | 'info'; text: string } | null>(null);
  const [confirmDrawOpen, setConfirmDrawOpen] = useState(false);
  const lastWinnerKeyRef = useRef<string | null>(null);

  const refreshData = async () => {
    try {
      const [st, wins, drawSt] = await Promise.all([
        api.getSettings(),
        api.getWinners(),
        api.getDrawStatus().catch(() => ({ active_roll: null }))
      ]);
      setSettings(st);
      setWinners(Array.isArray(wins) ? wins : []);
      if (drawSt?.active_roll) {
        setActiveRoll(drawSt.active_roll);
      } else {
        setActiveRoll(null);
      }
      if (isAdminLoggedIn) {
        api.getEligibleDraw().then((list) => setEligibleCount(Array.isArray(list) ? list.length : 0)).catch(() => {});
      }
    } catch {
      // ignore transient refresh failure
    }
  };

  useEffect(() => {
    void refreshData();

    const handleDrawRollStarted = (data: { draw_roll: LiveDrawRoll }) => {
      if (!data?.draw_roll) return;
      setNotice(null);
      setWinnerModalOpen(false);
      setLatestWinner(null);
      setActiveRoll(data.draw_roll);
    };

    const handleWinnerSelected = (data: { winner: LiveWinnerCard }) => {
      setActiveRoll(null);
      if (data?.winner) {
        setLatestWinner(data.winner);
        const key = `${data.winner.registrant_id}-${data.winner.rank}-${data.winner.prize_title}`;
        if (lastWinnerKeyRef.current !== key) {
          lastWinnerKeyRef.current = key;
          setWinnerModalOpen(true);
        }
      }
      api.getWinners().then((list) => setWinners(Array.isArray(list) ? list : [])).catch(() => {});
      if (isAdminLoggedIn) {
        api.getEligibleDraw().then((list) => setEligibleCount(Array.isArray(list) ? list.length : 0)).catch(() => {});
      }
    };

    const handleDrawStatus = (data: { draw_active: number }) => {
      setSettings((prev) => (prev ? { ...prev, draw_active: data.draw_active } : null));
    };

    const handleCompetitionStatus = (data: { status: EventSettings['competition_status'] }) => {
      setSettings((prev) => (prev ? { ...prev, competition_status: data.status } : null));
      if (isAdminLoggedIn) {
        api.getEligibleDraw().then((list) => setEligibleCount(Array.isArray(list) ? list.length : 0)).catch(() => {});
      }
    };

    const handleSettingsUpdated = (updated: EventSettings) => {
      setSettings(updated);
      if (isAdminLoggedIn) {
        api.getEligibleDraw().then((list) => setEligibleCount(Array.isArray(list) ? list.length : 0)).catch(() => {});
      }
    };

    socket.on('draw_roll_started', handleDrawRollStarted);
    socket.on('winner_selected', handleWinnerSelected);
    socket.on('draw_status_changed', handleDrawStatus);
    socket.on('competition_status_changed', handleCompetitionStatus);
    socket.on('settings_updated', handleSettingsUpdated);

    return () => {
      socket.off('draw_roll_started', handleDrawRollStarted);
      socket.off('winner_selected', handleWinnerSelected);
      socket.off('draw_status_changed', handleDrawStatus);
      socket.off('competition_status_changed', handleCompetitionStatus);
      socket.off('settings_updated', handleSettingsUpdated);
    };
  }, [isAdminLoggedIn]);

  const requestTriggerDraw = () => {
    setNotice(null);
    if (settings?.competition_mode === 'timed_quiz' && settings?.competition_status !== 'finished') {
      setNotice({ type: 'error', text: 'لطفاً ابتدا آزمون آنلاین را پایان دهید، سپس قرعه‌کشی را شروع کنید.' });
      return;
    }
    const maxWinners = Number(settings?.prize_count || 5);
    if (maxWinners > 0 && winners.length >= maxWinners) {
      setNotice({ type: 'info', text: `سقف تعداد برندگان (${maxWinners} نفر) تکمیل شده است.` });
      return;
    }
    if (eligibleCount === 0) {
      setNotice({ type: 'info', text: 'فرد واجد شرایطی برای قرعه‌کشی باقی نمانده است.' });
      return;
    }
    setConfirmDrawOpen(true);
  };

  const handleTriggerDraw = async () => {
    setLoading(true);
    try {
      const res = await api.drawWinner();
      setConfirmDrawOpen(false);
      if (res?.draw_roll) {
        setActiveRoll(res.draw_roll);
      }
    } catch (err: any) {
      setConfirmDrawOpen(false);
      setNotice({ type: 'error', text: err.response?.data?.error || 'خطا در اجرای قرعه‌کشی.' });
    } finally {
      setLoading(false);
    }
  };

  const badge = settings?.draw_badge_text?.trim() || '';
  const title = settings?.draw_title?.trim() || 'قرعه‌کشی رویداد';
  const desc = settings?.draw_description?.trim() || '';
  const prizeCount = Number(settings?.prize_count || 5);
  const isTimedMode = settings?.competition_mode === 'timed_quiz';
  const waitingForQuizFinish = isTimedMode && settings?.competition_status !== 'finished';
  const allPrizesDrawn = prizeCount > 0 && winners.length >= prizeCount;
  const drawComplete =
    allPrizesDrawn || (isTimedMode && settings?.competition_status === 'finished' && winners.length > 0 && isAdminLoggedIn && eligibleCount === 0);
  const thresholdLabel = settings
    ? `${Number(settings.min_passing_score ?? 0)} ${settings.passing_score_mode === 'points' ? 'امتیاز' : 'درصد'}`
    : '';
  const isSpinning = Boolean(activeRoll);
  const labelPrefix = settings?.winner_rank_label;
  const displayLatestMobile = latestWinner ? maskMiddleThreeMobile(latestWinner.mobile) : '09*******00';

  return (
    <div className="max-w-5xl w-full mx-auto px-3 sm:px-6 lg:px-8 py-8 sm:py-12 transition-colors">
      {/* Clean Simple Header */}
      <div className="text-center mb-8 sm:mb-10">
        {badge && (
          <div className="inline-flex items-center gap-2 text-xs sm:text-sm font-semibold text-[#e14974] dark:text-rose-400 mb-2">
            <SolarIcon name="gift" className="w-4 h-4" />
            <span>{badge}</span>
          </div>
        )}
        <h1 className="text-[clamp(1.75rem,3.6vw,2.75rem)] font-black text-slate-900 dark:text-white mb-2.5 tracking-tight">
          {title}
        </h1>
        {desc && (
          <p className="text-slate-600 dark:text-slate-300 max-w-xl mx-auto text-sm sm:text-base leading-relaxed">
            {desc}
          </p>
        )}
      </div>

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

      {/* Pre-draw waiting card when timed quiz is still waiting/running */}
      {waitingForQuizFinish && (
        <div className="mb-8 bg-white/95 dark:bg-[#111629]/92 backdrop-blur-xl border border-amber-500/25 rounded-[1.75rem] p-5 sm:p-6 flex flex-col sm:flex-row items-center justify-between gap-4 shadow-sm">
          <div className="flex items-center gap-3.5 text-center sm:text-start">
            <div className="w-11 h-11 rounded-2xl bg-amber-500/12 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
              <SolarIcon name="clock" className="w-5 h-5" />
            </div>
            <div>
              <h4 className="font-bold text-slate-900 dark:text-white text-sm">
                {settings?.competition_status === 'running'
                  ? 'آزمون در حال برگزاری است'
                  : 'در انتظار شروع و پایان آزمون آنلاین'}
              </h4>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                پس از پایان زمان آزمون و ثبت نتایج، قرعه‌کشی افراد واجد شرایط از همین صفحه انجام می‌شود.
              </p>
            </div>
          </div>
          {isAdminLoggedIn && settings?.competition_status === 'running' && (
            <button
              type="button"
              onClick={async () => {
                setLoading(true);
                try {
                  await api.finishCompetition();
                  await refreshData();
                } finally {
                  setLoading(false);
                }
              }}
              disabled={loading}
              className="px-5 py-2.5 rounded-full bg-slate-900 dark:bg-slate-800 hover:bg-red-600 text-white text-xs font-bold cursor-pointer transition-colors whitespace-nowrap"
            >
              پایان آزمون و آماده‌سازی قرعه‌کشی
            </button>
          )}
        </div>
      )}

      {/* Admin Control Strip */}
      {isAdminLoggedIn && (
        <div className="bg-white/95 dark:bg-[#111629]/92 backdrop-blur-xl border border-white dark:border-white/10 rounded-[1.75rem] p-5 sm:p-6 mb-8 flex flex-col sm:flex-row items-center justify-between gap-4 shadow-[0_14px_40px_-22px_rgba(15,23,42,0.12)] dark:shadow-[0_18px_48px_-22px_rgba(0,0,0,0.65)]">
          <div className="flex items-center gap-3.5 text-center sm:text-start">
            <div className="w-11 h-11 bg-rose-500/12 text-[#e14974] dark:text-rose-400 rounded-2xl flex items-center justify-center shrink-0">
              <SolarIcon name="trophy" className="w-5 h-5" />
            </div>
            <div>
              <h4 className="text-slate-900 dark:text-white font-bold text-sm">مدیریت قرعه‌کشی</h4>
              <p className="text-slate-500 dark:text-slate-400 text-xs tabular-nums mt-0.5 flex flex-wrap justify-center sm:justify-start gap-x-2 gap-y-0.5">
                <span>واجد شرایط باقی‌مانده: <strong className="text-slate-900 dark:text-white">{eligibleCount} نفر</strong></span>
                <span className="text-slate-300 dark:text-slate-700">·</span>
                <span>انتخاب‌شده: <strong className="text-[#e14974] dark:text-rose-400">{winners.length} از {prizeCount}</strong></span>
                {thresholdLabel && (
                  <>
                    <span className="text-slate-300 dark:text-slate-700">·</span>
                    <span>حد نصاب: <strong className="text-slate-900 dark:text-white">{thresholdLabel}</strong></span>
                  </>
                )}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={requestTriggerDraw}
            disabled={loading || isSpinning || allPrizesDrawn || waitingForQuizFinish}
            className="w-full sm:w-auto bg-gradient-to-l from-[#e14974] via-[#f0606b] to-[#f4824f] text-white font-bold px-8 py-3 rounded-full transition-all shadow-[0_10px_24px_-8px_rgba(240,96,107,0.5)] hover:-translate-y-0.5 disabled:opacity-45 text-sm cursor-pointer whitespace-nowrap min-h-[46px]"
          >
            {isSpinning
              ? 'در حال چرخش گردونه...'
              : allPrizesDrawn
                ? 'قرعه‌کشی تکمیل شد'
                : eligibleCount === 0
                  ? 'واجد شرایط باقی نمانده'
                  : winners.length === 0
                    ? 'انتخاب نفر اول'
                    : `انتخاب نفر ${winners.length + 1}`}
          </button>
        </div>
      )}

      {/* Simple, Clean Draw Stage */}
      <section className="bg-white/95 dark:bg-[#111629]/92 backdrop-blur-xl rounded-[2rem] border border-white dark:border-white/10 shadow-[0_20px_60px_-24px_rgba(15,23,42,0.12)] dark:shadow-[0_24px_70px_-24px_rgba(0,0,0,0.7)] p-6 sm:p-10 text-center mb-10 transition-colors">
        {activeRoll ? (
          <LiveDrawWheel
            targetMobile={activeRoll.target_mobile}
            endsAt={activeRoll.ends_at}
            durationMs={activeRoll.duration_ms}
            label="در حال چرخش گردونه قرعه‌کشی..."
          />
        ) : (
          <div className="space-y-6">
            <h3 className="text-sm sm:text-base font-bold text-slate-600 dark:text-slate-300">
              شماره موبایل برنده
            </h3>

            {/* Static 11-digit display showing last drawn masked mobile or clean placeholder */}
            <div className="flex flex-wrap justify-center gap-1.5 sm:gap-2" dir="ltr">
              {(latestWinner ? displayLatestMobile : '09*******00').padEnd(11, '*').slice(0, 11).split('').map((digit, index) => (
                <div
                  key={index}
                  className="w-9 h-13 sm:w-12 sm:h-16 md:w-14 md:h-20 rounded-2xl border bg-slate-50 dark:bg-slate-950/80 border-slate-200/90 dark:border-slate-700/80 text-slate-900 dark:text-white flex items-center justify-center text-xl sm:text-2xl md:text-3xl font-black tabular-nums shadow-sm"
                >
                  {digit}
                </div>
              ))}
            </div>

            {latestWinner && (
              <div className="bg-emerald-500/8 border border-emerald-500/25 rounded-2xl p-5 max-w-md mx-auto space-y-1.5">
                <div className="text-xs font-bold text-emerald-700 dark:text-emerald-400">
                  {formatWinnerBadge(latestWinner, labelPrefix)}
                </div>
                <div className="text-slate-900 dark:text-white text-xl sm:text-2xl font-black">
                  {latestWinner.first_name} {latestWinner.last_name}
                </div>
                {latestWinner.organization && (
                  <div className="text-xs text-slate-600 dark:text-slate-300">
                    {latestWinner.organization}
                  </div>
                )}
                <div className="text-[#e14974] dark:text-rose-400 text-sm font-bold tabular-nums" dir="ltr">
                  {displayLatestMobile}
                </div>
                <button
                  type="button"
                  onClick={() => setWinnerModalOpen(true)}
                  className="mt-2 inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-white dark:bg-slate-900 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300 text-xs font-bold cursor-pointer hover:bg-emerald-50 dark:hover:bg-slate-800"
                >
                  <SolarIcon name="trophy" className="w-3.5 h-3.5" />
                  <span>نمایش کارت برنده</span>
                </button>
              </div>
            )}

            {drawComplete && (
              <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-emerald-500/12 border border-emerald-500/25 text-emerald-700 dark:text-emerald-300 text-xs sm:text-sm font-bold">
                <SolarIcon name="check-circle" className="w-4 h-4" />
                <span>قرعه‌کشی به پایان رسید — فهرست کامل برندگان در ادامه نمایش داده شده است.</span>
              </div>
            )}
          </div>
        )}
      </section>

      {/* Complete Winners List */}
      <section>
        <div className="flex items-center justify-between gap-4 mb-5 px-1">
          <h3 className="text-lg sm:text-xl font-black text-slate-900 dark:text-white flex items-center gap-2.5">
            <SolarIcon name="award" className="w-5 h-5 text-[#e14974] dark:text-rose-400" />
            <span>{drawComplete ? 'فهرست نهایی تمام برندگان' : 'فهرست برندگان قرعه‌کشی'}</span>
            <span className="text-sm font-semibold text-slate-500 dark:text-slate-400 tabular-nums">
              ({winners.length}{prizeCount > 0 ? ` / ${prizeCount}` : ''})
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
                className="bg-white/95 dark:bg-[#111629]/92 backdrop-blur-xl border border-white dark:border-white/10 rounded-[1.75rem] p-5 sm:p-6 shadow-[0_14px_40px_-20px_rgba(15,23,42,0.12)] dark:shadow-[0_18px_45px_-20px_rgba(0,0,0,0.6)] relative overflow-hidden transition-colors"
              >
                <div className="absolute top-0 end-0 bg-gradient-to-l from-[#e14974] to-[#f4824f] text-white px-3.5 py-1 rounded-es-2xl text-[11px] font-bold tabular-nums">
                  {formatWinnerBadge(winner, labelPrefix)}
                </div>
                <div className="flex items-center gap-3.5 mb-3">
                  <div className="w-11 h-11 bg-rose-500/12 text-[#e14974] dark:text-rose-400 rounded-2xl flex items-center justify-center shrink-0">
                    <SolarIcon name="trophy" className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <h4 className="text-slate-900 dark:text-white font-bold truncate">
                      {winner.first_name} {winner.last_name}
                    </h4>
                    <p className="text-xs text-[#e14974] dark:text-rose-400 font-bold tabular-nums" dir="ltr">
                      {isAdminLoggedIn ? winner.mobile : maskMiddleThreeMobile(winner.mobile)}
                    </p>
                  </div>
                </div>
                {(winner.organization || winner.selected_answer) && (
                  <div className="space-y-1 mb-3 text-xs text-slate-600 dark:text-slate-300">
                    {winner.organization && (
                      <div className="flex items-center gap-1.5 truncate">
                        <SolarIcon name="building" className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        <span className="truncate">{winner.organization}</span>
                      </div>
                    )}
                    {winner.selected_answer && (
                      <div className="truncate">
                        پاسخ: <strong className="text-emerald-700 dark:text-emerald-400">{winner.selected_answer}</strong>
                      </div>
                    )}
                  </div>
                )}
                <div className="text-xs text-slate-500 dark:text-slate-400 pt-3 border-t border-slate-100 dark:border-white/5 flex items-center justify-between gap-2">
                  <span className="truncate">{winner.prize_title}</span>
                  <span className="tabular-nums shrink-0">{new Date(winner.drawn_at).toLocaleTimeString('fa-IR')}</span>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      <WinnerRevealModal
        open={winnerModalOpen && Boolean(latestWinner) && !isSpinning}
        winner={latestWinner}
        rankLabelPrefix={labelPrefix}
        maskMiddleThree={true}
        onClose={() => setWinnerModalOpen(false)}
      />

      <ConfirmBottomSheet
        open={confirmDrawOpen}
        tone="primary"
        icon="gift"
        title={winners.length === 0 ? 'انتخاب نفر اول قرعه‌کشی' : `انتخاب نفر ${winners.length + 1}`}
        description={`گردونه به‌صورت همگام برای همه از میان ${eligibleCount} نفر واجد شرایط می‌چرخد و یک نفر انتخاب می‌شود.`}
        confirmLabel="شروع قرعه‌کشی"
        cancelLabel="انصراف"
        loading={loading}
        onConfirm={handleTriggerDraw}
        onCancel={() => setConfirmDrawOpen(false)}
      />
    </div>
  );
};
