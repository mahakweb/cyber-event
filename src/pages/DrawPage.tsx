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

    return () => {
      socket.off('winner_selected');
      socket.off('draw_status_changed');
      socket.off('competition_status_changed');
    };
  }, [isAdminLoggedIn]);

  const startWheelAnimation = (winnerData: any) => {
    setIsSpinning(true);
    setCurrentWinner(null);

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
      }
    }, 100);
  };

  const handleTriggerDraw = async () => {
    if (settings?.competition_status !== 'finished') {
      alert('لطفاً ابتدا مسابقه آنلاین را پایان دهید، سپس به سراغ قرعه‌کشی بروید.');
      return;
    }
    if (settings?.prize_count && winners.length >= settings.prize_count) {
      alert(`سقف تعداد برندگان (${settings.prize_count} نفر) تکمیل شده است.`);
      return;
    }
    setLoading(true);
    try {
      await api.drawWinner();
    } catch (err: any) {
      alert(err.response?.data?.error || 'خطا در قرعه‌کشی.');
    } finally {
      setLoading(false);
    }
  };

  const maskMobile = (mobile: string) => {
    if (!mobile || mobile.length < 11) return '09********';
    return mobile.substring(0, 2) + 'X***' + mobile.substring(7);
  };

  return (
    <div className="max-w-6xl mx-auto px-4 py-12 transition-colors">
      <div className="text-center mb-12">
        <div className="inline-flex items-center space-x-2 space-x-reverse px-4 py-1.5 rounded-full bg-pink-500/10 text-pink-600 dark:text-pink-400 border border-pink-500/30 text-sm font-semibold mb-4">
          <SolarIcon name="gift" className="w-4 h-4" />
          <span>قرعه‌کشی زنده و جوایز ویژه</span>
        </div>
        <h1 className="text-4xl md:text-5xl font-extrabold text-slate-900 dark:text-white mb-4 tracking-tight">
          گردونه دیجیتال انتخاب برندگان
        </h1>
        <p className="text-slate-600 dark:text-slate-300 max-w-xl mx-auto text-sm md:text-base">
          برندگان از میان شرکت‌کنندگانی که حد نصاب امتیاز مسابقه را کسب کرده‌اند به‌صورت کاملاً تصادفی انتخاب می‌شوند.
        </p>
      </div>

      {isAdminLoggedIn && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 mb-12 flex flex-col sm:flex-row items-center justify-between gap-4 shadow-xl transition-colors">
          <div className="flex items-center space-x-3 space-x-reverse">
            <div className="w-10 h-10 bg-cyan-500/10 text-cyan-600 dark:text-cyan-400 rounded-xl flex items-center justify-center">
              <SolarIcon name="trophy" className="w-5 h-5" />
            </div>
            <div>
              <h4 className="text-slate-900 dark:text-white font-bold text-sm">پنل کنترل ادمین قرعه‌کشی</h4>
              <p className="text-slate-500 dark:text-slate-400 text-xs">
                تعداد افراد واجد شرایط: <strong className="text-cyan-600 dark:text-cyan-400">{eligibleCount} نفر</strong> | سقف برندگان: <strong className="text-pink-600 dark:text-pink-400">{settings?.prize_count || 5} نفر</strong>
              </p>
            </div>
          </div>
          <button
            onClick={handleTriggerDraw}
            disabled={loading || isSpinning}
            className="bg-gradient-to-r from-pink-600 to-purple-600 hover:from-pink-500 hover:to-purple-500 text-white font-bold px-6 py-3 rounded-xl transition-all shadow-lg shadow-pink-600/30 disabled:opacity-50 text-sm"
          >
            {isSpinning ? 'در حال چرخش گردونه...' : 'انتخاب برنده بعدی (شروع گردونه)'}
          </button>
        </div>
      )}

      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-8 md:p-12 shadow-2xl text-center mb-16 relative overflow-hidden transition-colors">
        <div className="absolute inset-0 bg-gradient-to-r from-pink-500/5 via-purple-500/5 to-cyan-500/5 pointer-events-none"></div>

        <h3 className="text-lg font-bold text-slate-700 dark:text-slate-300 mb-8 flex items-center justify-center space-x-2 space-x-reverse">
          <SolarIcon name="sparkles" className="w-5 h-5 text-pink-500 dark:text-pink-400 animate-spin" />
          <span>شماره موبایل برنده خوش‌اقبال</span>
        </h3>

        <div className="flex flex-wrap justify-center gap-2 md:gap-3 mb-8">
          {spinningDigits.map((digit, index) => (
            <div
              key={index}
              className={`w-12 h-16 md:w-16 md:h-24 bg-slate-100 dark:bg-slate-950 border ${
                isSpinning ? 'border-pink-500/50 text-pink-600 dark:text-pink-400 shadow-lg shadow-pink-500/20' : 'border-cyan-500/40 text-cyan-700 dark:text-cyan-300 shadow-xl shadow-cyan-500/10'
              } rounded-2xl flex items-center justify-center text-2xl md:text-4xl font-extrabold transition-all transform duration-150`}
            >
              {digit}
            </div>
          ))}
        </div>

        {currentWinner && !isSpinning && (
          <div className="bg-emerald-500/10 border border-emerald-500/30 rounded-2xl p-6 max-w-md mx-auto animate-bounce">
            <div className="text-emerald-600 dark:text-emerald-400 font-bold text-lg mb-1">🎉 تبریک! برنده مشخص شد</div>
            <div className="text-slate-900 dark:text-white text-xl font-extrabold">{currentWinner.first_name} {currentWinner.last_name}</div>
            <div className="text-cyan-600 dark:text-cyan-400 text-sm mt-1">{maskMobile(currentWinner.mobile)}</div>
            <div className="text-xs text-slate-500 dark:text-slate-400 mt-2">{currentWinner.prize_title}</div>
          </div>
        )}
      </div>

      <div>
        <h3 className="text-2xl font-bold text-slate-900 dark:text-white mb-6 flex items-center space-x-3 space-x-reverse">
          <SolarIcon name="award" className="w-6 h-6 text-pink-500 dark:text-pink-400" />
          <span>فهرست برندگان قرعه‌کشی ({winners.length})</span>
        </h3>

        {winners.length === 0 ? (
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-12 text-center text-slate-500 dark:text-slate-400 transition-colors">
            هنوز برنده‌ای انتخاب نشده است.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {winners.map((winner) => (
              <div key={winner.id} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-xl relative overflow-hidden transition-colors">
                <div className="absolute top-0 right-0 bg-pink-500/10 text-pink-600 dark:text-pink-400 px-4 py-1 rounded-bl-xl text-xs font-bold border-l border-b border-pink-500/20">
                  رتبه #{winner.rank}
                </div>
                <div className="flex items-center space-x-3 space-x-reverse mb-4">
                  <div className="w-12 h-12 bg-pink-500/10 text-pink-600 dark:text-pink-400 rounded-xl flex items-center justify-center border border-pink-500/20">
                    <SolarIcon name="trophy" className="w-6 h-6" />
                  </div>
                  <div>
                    <h4 className="text-slate-900 dark:text-white font-bold">{winner.first_name} {winner.last_name}</h4>
                    <p className="text-xs text-cyan-600 dark:text-cyan-400">{maskMobile(winner.mobile)}</p>
                  </div>
                </div>
                <div className="text-xs text-slate-500 dark:text-slate-400 pt-3 border-t border-slate-200 dark:border-slate-800 flex justify-between">
                  <span>{winner.prize_title}</span>
                  <span>{new Date(winner.drawn_at).toLocaleTimeString('fa-IR')}</span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
