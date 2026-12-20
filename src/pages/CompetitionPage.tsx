import React, { useState, useEffect } from 'react';
import { Trophy, Clock, AlertCircle, Award, Gift, ArrowLeft, CheckCircle2 } from 'lucide-react';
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

    return () => {
      socket.off('competition_status_changed');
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

  return (
    <div className="max-w-3xl mx-auto px-4 py-12 transition-colors">
      {/* 1. Login Step */}
      {step === 'login' && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-8 shadow-2xl max-w-lg mx-auto text-center transition-colors">
          <div className="w-16 h-16 bg-amber-500/10 text-amber-600 dark:text-amber-400 rounded-full flex items-center justify-center mx-auto mb-6 border border-amber-500/20">
            <Trophy className="w-8 h-8" />
          </div>
          <h2 className="text-2xl font-bold text-slate-900 dark:text-white mb-2">ورود به مسابقه آنلاین</h2>
          <p className="text-slate-600 dark:text-slate-400 text-sm mb-8">
            برای شرکت در مسابقه امنیت سایبری، شماره موبایل یا کد ملی ثبت‌نامی خود را وارد کنید.
          </p>

          {error && (
            <div className="mb-6 p-4 rounded-xl bg-red-500/10 border border-red-500/30 text-red-500 dark:text-red-400 text-sm flex items-center space-x-2 space-x-reverse">
              <AlertCircle className="w-5 h-5 flex-shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleLogin} className="space-y-4">
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-800 rounded-xl px-4 py-3.5 text-slate-900 dark:text-white text-center focus:outline-none focus:border-amber-500 transition-all"
              required
            />
            <button
              type="submit"
              disabled={loading}
              className="w-full bg-gradient-to-r from-amber-500 to-orange-600 hover:from-amber-400 hover:to-orange-500 text-white font-bold py-3.5 rounded-xl transition-all shadow-lg shadow-amber-500/20 disabled:opacity-50"
            >
              {loading ? 'در حال بررسی...' : 'ورود به مسابقه'}
            </button>
          </form>
        </div>
      )}

      {/* 2. Waiting Step */}
      {step === 'waiting' && registrant && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-10 shadow-2xl text-center max-w-lg mx-auto transition-colors">
          <div className="w-20 h-20 bg-cyan-500/10 text-cyan-600 dark:text-cyan-400 rounded-full flex items-center justify-center mx-auto mb-6 border border-cyan-500/20 animate-pulse">
            <Clock className="w-10 h-10" />
          </div>
          <h2 className="text-2xl font-bold text-slate-900 dark:text-white mb-2">سلام، {registrant.first_name} {registrant.last_name}</h2>
          <p className="text-slate-600 dark:text-slate-300 text-sm mb-6">
            شما با موفقیت وارد شدید. مسابقه هنوز توسط مدیریت آغاز نشده است. لطفاً منتظر بمانید...
          </p>
          <div className="bg-slate-100 dark:bg-slate-950 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 text-xs text-cyan-600 dark:text-cyan-400">
            به محض آغاز مسابقه توسط ادمین، صفحه به‌صورت خودکار به سوالات منتقل خواهد شد.
          </div>
        </div>
      )}

      {/* 3. Arena Step (Quiz Questions) */}
      {step === 'arena' && questions.length > 0 && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-8 shadow-2xl transition-colors">
          <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-6 mb-6">
            <div className="flex items-center space-x-2 space-x-reverse text-sm font-medium text-slate-600 dark:text-slate-300">
              <span>سوال {currentIndex + 1} از {questions.length}</span>
            </div>
            <div className="flex items-center space-x-2 space-x-reverse bg-amber-500/10 border border-amber-500/30 text-amber-600 dark:text-amber-400 px-4 py-1.5 rounded-full text-sm font-bold">
              <Clock className="w-4 h-4" />
              <span>{timeLeft} ثانیه</span>
            </div>
          </div>

          <div className="mb-8">
            <h3 className="text-xl font-bold text-slate-900 dark:text-white leading-relaxed mb-6">
              {questions[currentIndex].text}
            </h3>

            <div className="space-y-3">
              {questions[currentIndex].options.map((option, idx) => {
                const isSelected = selectedAnswers[questions[currentIndex].id] === option;
                return (
                  <button
                    key={idx}
                    onClick={() => handleSelectAnswer(option)}
                    className={`w-full text-right p-4 rounded-2xl border transition-all text-sm font-medium flex items-center justify-between ${
                      isSelected
                        ? 'bg-amber-500/10 border-amber-500 text-amber-700 dark:text-amber-300 shadow-lg shadow-amber-500/10'
                        : 'bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 hover:border-slate-300 dark:hover:border-slate-700'
                    }`}
                  >
                    <span>{option}</span>
                    <span className={`w-5 h-5 rounded-full border flex items-center justify-center text-xs ${
                      isSelected ? 'bg-amber-500 border-amber-500 text-white' : 'border-slate-300 dark:border-slate-700'
                    }`}>
                      {isSelected ? '✓' : ''}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex justify-between items-center pt-4 border-t border-slate-200 dark:border-slate-800">
            <span className="text-xs text-slate-500 dark:text-slate-400">امتیاز این سوال: {questions[currentIndex].points} امتیاز</span>
            <button
              onClick={handleNextQuestion}
              className="flex items-center space-x-2 space-x-reverse bg-amber-600 hover:bg-amber-500 text-white px-6 py-3 rounded-xl font-medium transition-all shadow-lg shadow-amber-600/20 text-sm"
            >
              <span>{currentIndex < questions.length - 1 ? 'سوال بعدی' : 'پایان و ثبت نهایی'}</span>
              <ArrowLeft className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* 4. Result Step */}
      {step === 'result' && resultData && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-8 shadow-2xl text-center max-w-xl mx-auto transition-colors">
          <div className={`w-16 h-16 rounded-full flex items-center justify-center mx-auto mb-6 border ${
            resultData.session.score >= (settings?.min_passing_score || 60)
              ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20'
              : 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20'
          }`}>
            <Award className="w-8 h-8" />
          </div>

          <h2 className="text-2xl font-bold text-slate-900 dark:text-white mb-2">نتیجه مسابقه آنلاین</h2>
          <p className="text-slate-600 dark:text-slate-300 text-sm mb-8">
            {resultData.session.first_name} عزیز، آزمون شما با موفقیت به پایان رسید.
          </p>

          <div className="grid grid-cols-3 gap-4 mb-8">
            <div className="bg-slate-50 dark:bg-slate-950 p-4 rounded-2xl border border-slate-200 dark:border-slate-800">
              <span className="text-xs text-slate-500 dark:text-slate-400 block mb-1">امتیاز نهایی</span>
              <span className="text-xl font-bold text-cyan-600 dark:text-cyan-400">{resultData.session.score}</span>
            </div>
            <div className="bg-slate-50 dark:bg-slate-950 p-4 rounded-2xl border border-slate-200 dark:border-slate-800">
              <span className="text-xs text-slate-500 dark:text-slate-400 block mb-1">پاسخ صحیح</span>
              <span className="text-xl font-bold text-emerald-600 dark:text-emerald-400">{resultData.session.correct_count}</span>
            </div>
            <div className="bg-slate-50 dark:bg-slate-950 p-4 rounded-2xl border border-slate-200 dark:border-slate-800">
              <span className="text-xs text-slate-500 dark:text-slate-400 block mb-1">کل سوالات</span>
              <span className="text-xl font-bold text-slate-900 dark:text-white">{resultData.totalQuestions}</span>
            </div>
          </div>

          <div className="bg-slate-100 dark:bg-slate-800/50 p-4 rounded-2xl border border-slate-200 dark:border-slate-700/50 mb-8 text-sm">
            {resultData.session.score >= (settings?.min_passing_score || 60) ? (
              <div className="text-emerald-600 dark:text-emerald-400 font-semibold flex items-center justify-center space-x-2 space-x-reverse">
                <CheckCircle2 className="w-5 h-5" />
                <span>تبریک! شما حد نصاب قبولی را کسب کرده و واجد شرایط قرعه‌کشی شدید.</span>
              </div>
            ) : (
              <div className="text-amber-600 dark:text-amber-400 font-semibold flex items-center justify-center space-x-2 space-x-reverse">
                <AlertCircle className="w-5 h-5" />
                <span>امتیاز شما به حد نصاب قرعه‌کشی نرسید، اما از شرکت شما سپاسگزاریم!</span>
              </div>
            )}
          </div>

          <div className="text-xs text-slate-500 dark:text-slate-400 mb-6">
            انتقال خودکار به قرعه‌کشی زنده تا {countdownToDraw} ثانیه دیگر...
          </div>

          <div className="flex flex-col sm:flex-row gap-4 justify-center">
            <button
              onClick={() => navigate('draw')}
              className="flex items-center justify-center space-x-2 space-x-reverse bg-gradient-to-r from-pink-600 to-purple-600 text-white font-bold px-6 py-3 rounded-xl transition-all shadow-lg shadow-pink-600/30"
            >
              <Gift className="w-5 h-5" />
              <span>ورود به صفحه قرعه‌کشی زنده</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
