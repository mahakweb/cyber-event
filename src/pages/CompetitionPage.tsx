import React, { useState, useEffect } from 'react';
import { SolarIcon } from '../components/SolarIcon';
import { api, socket } from '../services/api';
import { EventSettings, Question, CompetitionSession, Registrant } from '../types';

interface CompetitionPageProps {
  navigate: (route: string) => void;
}

export const CompetitionPage: React.FC<CompetitionPageProps> = ({ navigate }) => {
  const [step, setStep] = useState<'login' | 'waiting' | 'arena' | 'result'>('login');
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [registrant, setRegistrant] = useState<Registrant | null>(null);
  const [session, setSession] = useState<CompetitionSession | null>(null);
  const [settings, setSettings] = useState<EventSettings | null>(null);
  const [questions, setQuestions] = useState<Question[]>([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [selectedAnswers, setSelectedAnswers] = useState<{ [key: number]: string }>({});
  const [timeLeft, setTimeLeft] = useState(30);
  const [resultData, setResultData] = useState<any>(null);
  const [countdownToDraw, setCountdownToDraw] = useState(30);

  useEffect(() => {
    api.getCompetitionStatus().then(res => {
      setSettings(res.settings);
      setQuestions(res.questions);
    });

    socket.on('competition_status_changed', (data) => {
      setSettings(prev => prev ? { ...prev, competition_status: data.status, competition_active: data.active ?? prev.competition_active } : null);
      if (data.status === 'running' && step === 'waiting') {
        setStep('arena');
      } else if (data.status === 'finished' && step === 'arena') {
        finishQuiz();
      }
    });

    const handleSettingsUpdated = (updated: EventSettings) => {
      setSettings(updated);
    };
    socket.on('settings_updated', handleSettingsUpdated);

    return () => {
      socket.off('competition_status_changed');
      socket.off('settings_updated', handleSettingsUpdated);
    };
  }, [step]);

  useEffect(() => {
    if (step !== 'arena' || questions.length === 0) return;

    const currentQ = questions[currentIndex];
    const limit = currentQ?.time_limit || 30;
    setTimeLeft(limit);

    const timer = setInterval(() => {
      setTimeLeft(prev => {
        if (prev <= 1) {
          clearInterval(timer);
          handleNextQuestion();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(timer);
  }, [currentIndex, step, questions]);

  useEffect(() => {
    if (step !== 'result') return;

    const drawTimer = setInterval(() => {
      setCountdownToDraw(prev => {
        if (prev <= 1) {
          clearInterval(drawTimer);
          navigate('draw');
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(drawTimer);
  }, [step, navigate]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!query.trim()) {
      setError('لطفاً شماره موبایل یا کد ملی خود را وارد کنید.');
      return;
    }

    setLoading(true);
    try {
      const res = await api.competitionAuth(query);
      if (res.success) {
        setRegistrant(res.registrant);
        setSession(res.session);

        if (res.session.status === 'finished') {
          loadResult(res.session.id);
        } else {
          const st = await api.getCompetitionStatus();
          setSettings(st.settings);
          setQuestions(st.questions);

          if (st.settings.competition_status === 'running') {
            setStep('arena');
          } else {
            setStep('waiting');
          }
        }
      }
    } catch (err: any) {
      setError(err.response?.data?.error || 'خطا در ورود به مسابقه.');
    } finally {
      setLoading(false);
    }
  };

  const handleSelectAnswer = async (answer: string) => {
    if (!session || !questions[currentIndex]) return;
    const currentQ = questions[currentIndex];

    setSelectedAnswers(prev => ({ ...prev, [currentQ.id]: answer }));

    try {
      await api.submitAnswer(session.id, currentQ.id, answer);
    } catch (err) {
      console.error('Error submitting answer:', err);
    }
  };

  const handleNextQuestion = () => {
    if (currentIndex < questions.length - 1) {
      setCurrentIndex(prev => prev + 1);
    } else {
      finishQuiz();
    }
  };

  const finishQuiz = async () => {
    if (!session) return;
    try {
      await api.submitSession(session.id);
      loadResult(session.id);
    } catch (err) {
      console.error('Error finishing quiz:', err);
    }
  };

  const loadResult = async (sessionId: number) => {
    try {
      const res = await api.getSessionResult(sessionId);
      setResultData(res);
      setStep('result');
    } catch (err) {
      console.error('Error loading result:', err);
    }
  };

  const cardShell =
    'bg-white/95 dark:bg-[#111629]/92 backdrop-blur-xl rounded-[2rem] sm:rounded-[2.5rem] border border-white dark:border-white/10 shadow-[0_24px_70px_-24px_rgba(15,23,42,0.12)] dark:shadow-[0_28px_80px_-24px_rgba(0,0,0,0.75)] transition-colors';

  const currentQ = questions[currentIndex];
  const currentLimit = currentQ?.time_limit || 30;
  const progressPct = questions.length > 0 ? Math.round(((currentIndex + 1) / questions.length) * 100) : 0;
  const timerUrgent = timeLeft <= 5;

  return (
    <div className="flex-grow flex items-center justify-center px-3 sm:px-6 py-8 sm:py-14">
      <div className="w-full max-w-3xl">
        {/* 1. Login Step */}
        {step === 'login' && (
          <div className={`${cardShell} p-7 sm:p-11 max-w-md mx-auto text-center`}>
            <div className="w-16 h-16 bg-gradient-to-br from-rose-500/15 to-orange-400/15 text-[#e14974] dark:text-rose-400 rounded-2xl flex items-center justify-center mx-auto mb-6">
              <SolarIcon name="trophy" className="w-8 h-8" />
            </div>
            {settings?.competition_title?.trim() && (
              <h2 className="text-2xl sm:text-3xl font-black text-slate-900 dark:text-white mb-2.5 [text-wrap:balance]">
                {settings.competition_title.trim()}
              </h2>
            )}
            {settings?.competition_description?.trim() && (
              <p className="text-slate-600 dark:text-slate-300 text-sm mb-8 leading-relaxed">
                {settings.competition_description.trim()}
              </p>
            )}

            {error && (
              <div className="mb-5 p-3.5 rounded-2xl bg-red-500/10 border border-red-500/25 text-red-600 dark:text-red-400 text-xs sm:text-sm flex items-center justify-center gap-2">
                <SolarIcon name="alert-circle" className="w-5 h-5 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <form onSubmit={handleLogin} className="space-y-4">
              <input
                type="text"
                inputMode="numeric"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="شماره موبایل یا کد ملی"
                className="w-full bg-slate-50/90 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-700/80 rounded-2xl px-4 py-3.5 text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 text-center text-sm tabular-nums focus:outline-none focus:border-rose-400 focus:ring-4 focus:ring-rose-500/10 transition-all"
                required
              />
              <button
                type="submit"
                disabled={loading}
                className="w-full bg-gradient-to-l from-[#e14974] via-[#f0606b] to-[#f4824f] text-white font-bold py-3.5 rounded-full transition-all shadow-[0_12px_28px_-8px_rgba(240,96,107,0.58)] hover:shadow-[0_16px_36px_-8px_rgba(240,96,107,0.75)] hover:-translate-y-0.5 active:translate-y-0 disabled:opacity-50 text-sm cursor-pointer min-h-[48px]"
              >
                {loading ? 'در حال بررسی...' : 'ورود به مسابقه'}
              </button>
            </form>
          </div>
        )}

        {/* 2. Waiting Step */}
        {step === 'waiting' && registrant && (
          <div className={`${cardShell} p-8 sm:p-12 max-w-lg mx-auto text-center`}>
            <div className="w-20 h-20 bg-gradient-to-br from-rose-500/15 to-orange-400/15 text-[#e14974] dark:text-rose-400 rounded-3xl flex items-center justify-center mx-auto mb-6">
              <SolarIcon name="clock" className="w-10 h-10" />
            </div>
            <h2 className="text-2xl font-black text-slate-900 dark:text-white mb-3">
              سلام، {registrant.first_name} {registrant.last_name}
            </h2>
            <p className="text-slate-600 dark:text-slate-300 text-sm sm:text-base mb-8 leading-relaxed">
              شما با موفقیت وارد شدید. مسابقه هنوز توسط مدیریت آغاز نشده است، لطفاً منتظر بمانید.
            </p>
            <div className="pt-5 border-t border-slate-100 dark:border-white/5 text-xs sm:text-sm text-[#e14974] dark:text-rose-400 font-medium">
              به محض شروع مسابقه، صفحه به‌صورت خودکار به سوالات منتقل می‌شود.
            </div>
          </div>
        )}

        {/* 3. Arena Step (Quiz Questions) */}
        {step === 'arena' && currentQ && (
          <div className={`${cardShell} overflow-hidden`}>
            {/* Smooth Progress Rail */}
            <div className="h-1.5 w-full bg-slate-100 dark:bg-slate-800/80">
              <div
                className="h-full bg-gradient-to-l from-[#e14974] via-[#f0606b] to-[#f4824f] transition-all duration-300"
                style={{ width: `${progressPct}%` }}
              />
            </div>

            <div className="p-6 sm:p-10">
              <div className="flex flex-wrap items-center justify-between gap-3 pb-5 mb-6 border-b border-slate-100 dark:border-white/5">
                <div className="flex items-center gap-2 text-xs sm:text-sm font-semibold text-slate-600 dark:text-slate-300 tabular-nums">
                  <span>سوال {currentIndex + 1} از {questions.length}</span>
                  <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">·</span>
                  <span className="text-slate-500 dark:text-slate-400">امتیاز: {currentQ.points}</span>
                </div>

                <div
                  className={`inline-flex items-center gap-1.5 text-sm font-bold tabular-nums transition-colors ${
                    timerUrgent ? 'text-red-500 dark:text-red-400' : 'text-[#e14974] dark:text-rose-400'
                  }`}
                >
                  <SolarIcon name="clock" className="w-4 h-4" />
                  <span>{timeLeft} ثانیه</span>
                  <span className="text-[11px] font-normal text-slate-400 dark:text-slate-500">
                    / {currentLimit}
                  </span>
                </div>
              </div>

              <div className="mb-8">
                <h3 className="text-lg sm:text-2xl font-bold text-slate-900 dark:text-white leading-relaxed mb-6 [text-wrap:balance]">
                  {currentQ.text}
                </h3>

                <div className="space-y-3">
                  {currentQ.options.map((option, idx) => {
                    const isSelected = selectedAnswers[currentQ.id] === option;
                    return (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => handleSelectAnswer(option)}
                        className={`w-full text-start px-5 py-4 rounded-2xl border transition-all text-sm sm:text-[15px] font-medium flex items-center justify-between gap-3 cursor-pointer ${
                          isSelected
                            ? 'bg-rose-500/8 dark:bg-rose-500/15 border-[#e14974] dark:border-rose-400 text-slate-900 dark:text-white shadow-sm'
                            : 'bg-slate-50/80 dark:bg-slate-950/60 border-slate-200/80 dark:border-slate-800 text-slate-700 dark:text-slate-200 hover:border-rose-300 dark:hover:border-rose-500/40'
                        }`}
                      >
                        <span className="leading-relaxed">{option}</span>
                        <span
                          className={`w-6 h-6 rounded-full border-2 flex items-center justify-center shrink-0 transition-all ${
                            isSelected
                              ? 'bg-gradient-to-br from-[#e14974] to-[#f4824f] border-transparent text-white text-xs'
                              : 'border-slate-300 dark:border-slate-600'
                          }`}
                        >
                          {isSelected ? '✓' : ''}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex items-center justify-end pt-5 border-t border-slate-100 dark:border-white/5">
                <button
                  type="button"
                  onClick={handleNextQuestion}
                  className="inline-flex items-center justify-center gap-2.5 bg-gradient-to-l from-[#e14974] via-[#f0606b] to-[#f4824f] text-white px-8 py-3.5 rounded-full font-bold transition-all shadow-[0_12px_28px_-8px_rgba(240,96,107,0.55)] hover:shadow-[0_16px_36px_-8px_rgba(240,96,107,0.75)] hover:-translate-y-0.5 text-sm cursor-pointer min-h-[48px]"
                >
                  <span>{currentIndex < questions.length - 1 ? 'سوال بعدی' : 'پایان و ثبت نهایی'}</span>
                  <SolarIcon name="arrow-left" className="w-4 h-4 rtl:rotate-0 ltr:rotate-180" />
                </button>
              </div>
            </div>
          </div>
        )}

        {/* 4. Result Step */}
        {step === 'result' && resultData && (() => {
          const passed = resultData.session.score >= (settings?.min_passing_score || 60);
          return (
            <div className={`${cardShell} p-7 sm:p-11 text-center max-w-xl mx-auto`}>
              <div
                className={`w-16 h-16 rounded-2xl flex items-center justify-center mx-auto mb-6 ${
                  passed
                    ? 'bg-emerald-500/12 text-emerald-600 dark:text-emerald-400'
                    : 'bg-amber-500/12 text-amber-600 dark:text-amber-400'
                }`}
              >
                <SolarIcon name="award" className="w-8 h-8" />
              </div>

              <h2 className="text-2xl sm:text-3xl font-black text-slate-900 dark:text-white mb-2">
                نتیجه مسابقه آنلاین
              </h2>
              <p className="text-slate-600 dark:text-slate-300 text-sm mb-8">
                {resultData.session.first_name} عزیز، آزمون شما با موفقیت به پایان رسید.
              </p>

              <div className="grid grid-cols-3 gap-3 sm:gap-4 mb-8 py-6 border-y border-slate-100 dark:border-white/5">
                <div>
                  <span className="text-xs text-slate-500 dark:text-slate-400 block mb-1">امتیاز نهایی</span>
                  <span className="text-2xl sm:text-3xl font-black text-[#e14974] dark:text-rose-400 tabular-nums">
                    {resultData.session.score}
                  </span>
                </div>
                <div className="border-x border-slate-100 dark:border-white/5">
                  <span className="text-xs text-slate-500 dark:text-slate-400 block mb-1">پاسخ صحیح</span>
                  <span className="text-2xl sm:text-3xl font-black text-emerald-600 dark:text-emerald-400 tabular-nums">
                    {resultData.session.correct_count}
                  </span>
                </div>
                <div>
                  <span className="text-xs text-slate-500 dark:text-slate-400 block mb-1">کل سوالات</span>
                  <span className="text-2xl sm:text-3xl font-black text-slate-900 dark:text-white tabular-nums">
                    {resultData.totalQuestions}
                  </span>
                </div>
              </div>

              <div
                className={`mb-7 text-sm font-semibold flex items-center justify-center gap-2 ${
                  passed
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-amber-600 dark:text-amber-400'
                }`}
              >
                <SolarIcon name={passed ? 'check-circle' : 'alert-circle'} className="w-5 h-5 shrink-0" />
                <span>
                  {passed
                    ? 'تبریک! شما واجد شرایط شرکت در قرعه‌کشی شدید.'
                    : 'امتیاز شما به حد نصاب قرعه‌کشی نرسید، از همراهی شما سپاسگزاریم.'}
                </span>
              </div>

              <p className="text-xs text-slate-500 dark:text-slate-400 mb-6 tabular-nums">
                انتقال خودکار به قرعه‌کشی زنده تا {countdownToDraw} ثانیه دیگر...
              </p>

              <button
                type="button"
                onClick={() => navigate('draw')}
                className="inline-flex items-center justify-center gap-2.5 bg-gradient-to-l from-[#e14974] via-[#f0606b] to-[#f4824f] text-white font-bold px-9 py-3.5 rounded-full transition-all shadow-[0_12px_28px_-8px_rgba(240,96,107,0.58)] hover:shadow-[0_16px_36px_-8px_rgba(240,96,107,0.75)] hover:-translate-y-0.5 text-sm cursor-pointer min-h-[48px]"
              >
                <SolarIcon name="gift" className="w-5 h-5" />
                <span>ورود به صفحه قرعه‌کشی زنده</span>
              </button>
            </div>
          );
        })()}
      </div>
    </div>
  );
};
