import React, { useState, useEffect, useRef, useCallback } from 'react';
import { SolarIcon } from '../components/SolarIcon';
import { ConfirmBottomSheet } from '../components/ConfirmBottomSheet';
import { LiveDrawWheel } from '../components/LiveDrawWheel';
import { WinnerRevealModal } from '../components/WinnerRevealModal';
import { api, socket } from '../services/api';
import { EventSettings, Question, CompetitionSession, Registrant, LiveWinnerCard, LiveDrawRoll, Winner } from '../types';
import { formatWinnerBadge, maskMiddleThreeMobile } from '../utils/winnerLabel';

interface CompetitionPageProps {
  navigate: (route: string) => void;
}

interface LiveQuestionStats {
  total_answered: number;
  correct_count: number;
  wrong_count?: number;
  eligible_count: number;
  connected_count: number;
  eligible_connected_count?: number;
  all_online_answered?: boolean;
}

interface LiveQuestionPayload {
  index: number;
  total_questions: number;
  phase: 'waiting' | 'ready' | 'answering' | 'review' | 'drawing' | 'drawn' | 'finished';
  started_at: string | null;
  ends_at: string | null;
  question: Question;
  stats: LiveQuestionStats;
  winner: LiveWinnerCard | null;
  draw_roll?: LiveDrawRoll | null;
  server_now?: string;
}

function formatClock(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export const CompetitionPage: React.FC<CompetitionPageProps> = ({ navigate }) => {
  const [step, setStep] = useState<'login' | 'waiting' | 'arena' | 'result'>('login');
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saveNotice, setSaveNotice] = useState<string | null>(null);

  const [registrant, setRegistrant] = useState<Registrant | null>(null);
  const [session, setSession] = useState<CompetitionSession | null>(null);
  const [sessionToken, setSessionToken] = useState<string | null>(null);
  const [settings, setSettings] = useState<EventSettings | null>(null);
  const [questions, setQuestions] = useState<Question[]>([]);
  const [totalPossibleScore, setTotalPossibleScore] = useState<number>(0);

  // Mode 1: timed_quiz state
  const [currentIndex, setCurrentIndex] = useState(0);
  const [selectedAnswers, setSelectedAnswers] = useState<{ [questionId: number]: string }>({});
  const [quizSecondsLeft, setQuizSecondsLeft] = useState<number>(0);
  const [confirmFinish, setConfirmFinish] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  // Mode 2: live_question_draw state
  const [liveQuestion, setLiveQuestion] = useState<LiveQuestionPayload | null>(null);
  const [liveSecondsLeft, setLiveSecondsLeft] = useState<number>(0);
  const [callerHasWon, setCallerHasWon] = useState(false);
  const [liveSubmitting, setLiveSubmitting] = useState(false);
  const [onlineCount, setOnlineCount] = useState<number>(0);
  const [editingLiveAnswer, setEditingLiveAnswer] = useState(false);
  const [winnerModalOpen, setWinnerModalOpen] = useState(false);
  const lastOpenedWinnerKeyRef = useRef<string | null>(null);

  // Result state
  const [resultData, setResultData] = useState<any>(null);
  const [countdownToDraw, setCountdownToDraw] = useState(20);
  const [finalWinners, setFinalWinners] = useState<Winner[]>([]);
  const [finalWinnersLoading, setFinalWinnersLoading] = useState(false);

  const loadFinalWinners = useCallback(async () => {
    setFinalWinnersLoading(true);
    try {
      const list = await api.getWinners();
      setFinalWinners(Array.isArray(list) ? list : []);
    } catch {
      setFinalWinners([]);
    } finally {
      setFinalWinnersLoading(false);
    }
  }, []);

  useEffect(() => {
    const mode = settings?.competition_mode || 'timed_quiz';
    const isFinished = settings?.competition_status === 'finished' || liveQuestion?.phase === 'finished';
    if (mode === 'live_question_draw' && isFinished) {
      void loadFinalWinners();
    }
  }, [settings?.competition_mode, settings?.competition_status, liveQuestion?.phase, loadFinalWinners]);

  // Refs for fresh values inside socket listeners / timers
  const serverOffsetMsRef = useRef(0);
  const stepRef = useRef(step);
  const sessionRef = useRef(session);
  const sessionTokenRef = useRef(sessionToken);
  const registrantRef = useRef(registrant);
  const settingsRef = useRef(settings);
  const finishingRef = useRef(false);

  useEffect(() => { stepRef.current = step; }, [step]);
  useEffect(() => { sessionRef.current = session; }, [session]);
  useEffect(() => { sessionTokenRef.current = sessionToken; }, [sessionToken]);
  useEffect(() => { registrantRef.current = registrant; }, [registrant]);
  useEffect(() => { settingsRef.current = settings; }, [settings]);

  const updateServerClock = useCallback((serverNow?: string) => {
    if (!serverNow) return;
    const parsed = Date.parse(serverNow);
    if (!Number.isNaN(parsed)) {
      serverOffsetMsRef.current = parsed - Date.now();
    }
  }, []);

  const getServerNowMs = useCallback(() => Date.now() + serverOffsetMsRef.current, []);

  const loadResult = useCallback(async (sessionId: number, tokenOverride?: string) => {
    try {
      const res = await api.getSessionResult(sessionId, tokenOverride ?? sessionTokenRef.current ?? undefined);
      setResultData(res);
      setStep('result');
      setConfirmFinish(false);
    } catch (err) {
      console.error('Error loading result:', err);
    } finally {
      finishingRef.current = false;
    }
  }, []);

  const finishQuiz = useCallback(async () => {
    const activeSession = sessionRef.current;
    if (!activeSession || finishingRef.current) return;
    finishingRef.current = true;
    setSubmitting(true);
    try {
      await api.submitSession(activeSession.id, sessionTokenRef.current || undefined);
      await loadResult(activeSession.id, sessionTokenRef.current || undefined);
    } catch (err) {
      console.error('Error finishing quiz:', err);
      finishingRef.current = false;
    } finally {
      setSubmitting(false);
    }
  }, [loadResult]);

  const syncStatusFromServer = useCallback(async (tokenOverride?: string) => {
    const tok = tokenOverride ?? sessionTokenRef.current ?? undefined;
    try {
      const res = await api.getCompetitionStatus(tok);
      updateServerClock(res.server_now);
      setSettings(res.settings);
      setQuestions(res.questions || []);
      setTotalPossibleScore(Number(res.total_possible_score || 0));
      setCallerHasWon(Boolean(res.caller_has_won));
      if (typeof res.online_count === 'number') {
        setOnlineCount(res.online_count);
      }

      if (res.live_question) {
        setLiveQuestion(res.live_question);
        if (typeof res.live_question.stats?.connected_count === 'number') {
          setOnlineCount(res.live_question.stats.connected_count);
        }
        if (res.my_current_answer && res.live_question.question?.id) {
          setSelectedAnswers(prev => ({
            ...prev,
            [res.live_question.question.id]: res.my_current_answer
          }));
        }
      } else {
        setLiveQuestion(null);
      }
      return res;
    } catch (err) {
      console.error('Error syncing competition status:', err);
      return null;
    }
  }, [updateServerClock]);

  // Initial fetch + Socket.io subscriptions
  useEffect(() => {
    syncStatusFromServer();

    const handleConnect = () => {
      if (sessionRef.current && sessionTokenRef.current) {
        socket.emit('join_competition', {
          session_id: sessionRef.current.id,
          session_token: sessionTokenRef.current
        });
      }
      syncStatusFromServer();
    };

    const handleCompetitionStatus = (data: any) => {
      if (data.server_now) updateServerClock(data.server_now);
      setSettings(prev =>
        prev
          ? {
              ...prev,
              competition_status: data.status,
              competition_active: data.active ?? prev.competition_active,
              competition_mode: data.mode ?? prev.competition_mode,
              competition_started_at: data.started_at ?? prev.competition_started_at,
              competition_ends_at: data.ends_at ?? prev.competition_ends_at
            }
          : prev
      );

      if (data.status === 'running') {
        if (sessionRef.current && stepRef.current === 'waiting') {
          syncStatusFromServer().then(() => {
            setStep('arena');
          });
        }
      } else if (data.status === 'finished') {
        if (sessionRef.current && stepRef.current === 'arena') {
          const mode = data.mode ?? settingsRef.current?.competition_mode;
          if (mode === 'timed_quiz') {
            finishQuiz();
          } else {
            syncStatusFromServer();
            void loadFinalWinners();
          }
        }
      } else if (data.status === 'waiting') {
        if (sessionRef.current && (stepRef.current === 'arena' || stepRef.current === 'result')) {
          setLiveQuestion(null);
          setResultData(null);
          setConfirmFinish(false);
          setStep('waiting');
        }
      }
    };

    const handleLiveQuestionState = (payload: LiveQuestionPayload) => {
      if (payload.server_now) updateServerClock(payload.server_now);
      setLiveQuestion(payload);
      if (typeof payload.stats?.connected_count === 'number') {
        setOnlineCount(payload.stats.connected_count);
      }
      setSaveNotice(null);
      if (payload.phase === 'ready' || payload.phase === 'answering') {
        setEditingLiveAnswer(false);
        setWinnerModalOpen(false);
      }
      if (
        payload.phase === 'drawn' &&
        payload.winner
      ) {
        const key = `${payload.question?.id}-${payload.winner.registrant_id}-${payload.winner.rank}`;
        if (lastOpenedWinnerKeyRef.current !== key) {
          lastOpenedWinnerKeyRef.current = key;
          setWinnerModalOpen(true);
        }
        if (registrantRef.current && payload.winner.registrant_id === registrantRef.current.id) {
          setCallerHasWon(true);
        }
      }
      if (
        sessionRef.current &&
        stepRef.current === 'waiting' &&
        (payload.phase === 'ready' || payload.phase === 'answering')
      ) {
        setStep('arena');
      }
    };

    const handleLiveQuestionDrawRoll = (data: {
      question_index: number;
      question_id: number;
      draw_roll: LiveDrawRoll;
      server_now?: string;
    }) => {
      if (data.server_now) updateServerClock(data.server_now);
      setLiveQuestion(prev => {
        if (!prev || prev.question?.id !== data.question_id) return prev;
        return {
          ...prev,
          phase: 'drawing',
          winner: null,
          draw_roll: data.draw_roll
        };
      });
    };

    const handleOnlineCountUpdated = (data: { online_count: number }) => {
      if (typeof data?.online_count === 'number') {
        setOnlineCount(data.online_count);
      }
    };

    const handleLiveQuestionStats = (data: { question_id: number; stats: LiveQuestionStats }) => {
      if (typeof data.stats?.connected_count === 'number') {
        setOnlineCount(data.stats.connected_count);
      }
      setLiveQuestion(prev => {
        if (!prev || prev.question?.id !== data.question_id) return prev;
        return { ...prev, stats: data.stats };
      });
    };

    const handleWinnerSelected = (data: { winner: LiveWinnerCard }) => {
      if (registrantRef.current && data.winner?.registrant_id === registrantRef.current.id) {
        setCallerHasWon(true);
      }
      if (settingsRef.current?.competition_status === 'finished') {
        void loadFinalWinners();
      }
    };

    const handleSettingsUpdated = (updated: EventSettings) => {
      setSettings(updated);
    };

    socket.on('connect', handleConnect);
    socket.on('competition_status_changed', handleCompetitionStatus);
    socket.on('live_question_state', handleLiveQuestionState);
    socket.on('live_question_draw_roll', handleLiveQuestionDrawRoll);
    socket.on('live_question_stats', handleLiveQuestionStats);
    socket.on('online_count_updated', handleOnlineCountUpdated);
    socket.on('winner_selected', handleWinnerSelected);
    socket.on('settings_updated', handleSettingsUpdated);

    return () => {
      socket.off('connect', handleConnect);
      socket.off('competition_status_changed', handleCompetitionStatus);
      socket.off('live_question_state', handleLiveQuestionState);
      socket.off('live_question_draw_roll', handleLiveQuestionDrawRoll);
      socket.off('live_question_stats', handleLiveQuestionStats);
      socket.off('online_count_updated', handleOnlineCountUpdated);
      socket.off('winner_selected', handleWinnerSelected);
      socket.off('settings_updated', handleSettingsUpdated);
    };
  }, [finishQuiz, syncStatusFromServer, updateServerClock]);

  // Mode 1: Global server-synced countdown timer
  useEffect(() => {
    if (step !== 'arena' || settings?.competition_mode !== 'timed_quiz') return;
    const endsAtIso = settings?.competition_ends_at;
    if (!endsAtIso) return;

    const tick = () => {
      const msLeft = Date.parse(endsAtIso) - getServerNowMs();
      const secs = Math.max(0, Math.ceil(msLeft / 1000));
      setQuizSecondsLeft(secs);
      if (msLeft <= 0 && sessionRef.current) {
        finishQuiz();
      }
    };

    tick();
    const timer = window.setInterval(tick, 500);
    return () => window.clearInterval(timer);
  }, [step, settings?.competition_mode, settings?.competition_ends_at, getServerNowMs, finishQuiz]);

  // Mode 2: Per-question server-synced countdown timer
  useEffect(() => {
    if (step !== 'arena' || settings?.competition_mode !== 'live_question_draw') return;
    if (!liveQuestion || liveQuestion.phase !== 'answering' || !liveQuestion.ends_at) {
      setLiveSecondsLeft(0);
      return;
    }

    const tick = () => {
      const msLeft = Date.parse(liveQuestion.ends_at!) - getServerNowMs();
      setLiveSecondsLeft(Math.max(0, Math.ceil(msLeft / 1000)));
    };

    tick();
    const timer = window.setInterval(tick, 250);
    return () => window.clearInterval(timer);
  }, [step, settings?.competition_mode, liveQuestion?.question?.id, liveQuestion?.phase, liveQuestion?.ends_at, getServerNowMs]);

  // Optional auto-redirect to /draw when draw is active (Mode 1 result screen)
  useEffect(() => {
    if (step !== 'result' || settings?.draw_active !== 1) return;
    setCountdownToDraw(20);
    const drawTimer = window.setInterval(() => {
      setCountdownToDraw(prev => {
        if (prev <= 1) {
          window.clearInterval(drawTimer);
          navigate('draw');
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(drawTimer);
  }, [step, settings?.draw_active, navigate]);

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
        const tok = res.session_token || null;
        setRegistrant(res.registrant);
        setSession(res.session);
        setSessionToken(tok);

        // Register presence for live_question_draw early-close detection
        socket.emit('join_competition', {
          session_id: res.session.id,
          session_token: tok
        });

        const st = await syncStatusFromServer(tok || undefined);
        const mode = st?.settings?.competition_mode || 'timed_quiz';
        const compStatus = st?.settings?.competition_status || 'waiting';

        if (mode === 'timed_quiz' && res.session.status === 'finished') {
          await loadResult(res.session.id, tok || undefined);
        } else if (compStatus === 'running') {
          setStep('arena');
        } else if (mode === 'live_question_draw' && compStatus === 'finished') {
          setStep('arena');
        } else {
          setStep('waiting');
        }
      }
    } catch (err: any) {
      setError(err.response?.data?.error || 'خطا در ورود به مسابقه.');
    } finally {
      setLoading(false);
    }
  };

  // Mode 1: save/update answer on click (allows going back & changing freely)
  const handleSelectTimedAnswer = async (questionId: number, answer: string) => {
    if (!session) return;
    setSaveNotice(null);
    setSelectedAnswers(prev => ({ ...prev, [questionId]: answer }));
    try {
      await api.submitAnswer(session.id, questionId, answer, sessionToken || undefined);
    } catch (err: any) {
      setSaveNotice(err.response?.data?.error || 'خطا در ذخیره پاسخ.');
    }
  };

  // Mode 2: submit answer for current active question (shows calm waiting view immediately after saving)
  const handleSelectLiveAnswer = async (answer: string) => {
    if (!session || !liveQuestion || liveQuestion.phase !== 'answering') return;
    const qId = liveQuestion.question.id;
    setSaveNotice(null);
    setLiveSubmitting(true);
    setSelectedAnswers(prev => ({ ...prev, [qId]: answer }));
    try {
      await api.submitAnswer(session.id, qId, answer, sessionToken || undefined);
      setEditingLiveAnswer(false);
    } catch (err: any) {
      setSaveNotice(err.response?.data?.error || 'امکان ثبت پاسخ در این لحظه وجود ندارد.');
    } finally {
      setLiveSubmitting(false);
    }
  };

  const cardShell =
    'bg-white/95 dark:bg-[#111629]/92 backdrop-blur-xl rounded-[2rem] sm:rounded-[2.5rem] border border-white dark:border-white/10 shadow-[0_24px_70px_-24px_rgba(15,23,42,0.12)] dark:shadow-[0_28px_80px_-24px_rgba(0,0,0,0.75)] transition-colors';

  const mode = settings?.competition_mode || 'timed_quiz';
  const currentQ = questions[currentIndex];
  const answeredCount = questions.filter(q => Boolean(selectedAnswers[q.id])).length;
  const timedUrgent = quizSecondsLeft > 0 && quizSecondsLeft <= 30;
  const liveUrgent = liveSecondsLeft > 0 && liveSecondsLeft <= 5;
  const quizDurationSec = Math.max(10, Number(settings?.quiz_duration_seconds || 300));
  const timedProgressPct = settings?.competition_ends_at
    ? Math.max(0, Math.min(100, (quizSecondsLeft / quizDurationSec) * 100))
    : 0;
  const displayOnlineCount = liveQuestion?.stats?.connected_count ?? onlineCount;
  const isCenteredStep = step === 'login';

  return (
    <div
      className={`flex-grow flex justify-center px-3 sm:px-6 ${
        isCenteredStep ? 'items-center py-8 sm:py-14' : 'items-start pt-5 sm:pt-8 pb-14'
      }`}
    >
      <div className="w-full max-w-3xl space-y-4">
        {/* Always-visible Online Presence Bar right below the sticky header (never clipped!) */}
        {step !== 'login' && step !== 'result' && (
          <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 rounded-2xl bg-white/90 dark:bg-[#111629]/90 backdrop-blur-xl border border-emerald-500/25 shadow-sm tabular-nums">
            <div className="inline-flex items-center gap-2 text-xs sm:text-sm font-bold text-emerald-700 dark:text-emerald-400">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse shrink-0" aria-hidden="true" />
              <SolarIcon name="users" className="w-4 h-4 shrink-0" />
              <span>{displayOnlineCount} نفر هم‌اکنون آنلاین هستند</span>
            </div>
            {mode === 'live_question_draw' && liveQuestion && (
              <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                سوال {liveQuestion.index + 1} از {liveQuestion.total_questions}
              </span>
            )}
          </div>
        )}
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
            <p className="text-slate-600 dark:text-slate-300 text-sm sm:text-base mb-5 leading-relaxed">
              شما با موفقیت وارد شدید. مسابقه هنوز توسط مدیریت آغاز نشده است، لطفاً منتظر بمانید.
            </p>
            <div className="inline-flex items-center gap-2 text-xs font-semibold text-slate-500 dark:text-slate-400 mb-6">
              <SolarIcon name={mode === 'live_question_draw' ? 'sparkles' : 'clock'} className="w-4 h-4 text-[#e14974] dark:text-rose-400" />
              <span>
                {mode === 'live_question_draw'
                  ? 'حالت مسابقه: سوال‌به‌سوال زنده با قرعه‌کشی'
                  : `حالت مسابقه: آزمون زمان‌دار (${Math.max(1, Math.round(quizDurationSec / 60))} دقیقه)`}
              </span>
            </div>
            <div className="pt-5 border-t border-slate-100 dark:border-white/5 text-xs sm:text-sm text-[#e14974] dark:text-rose-400 font-medium">
              به محض شروع مسابقه، صفحه به‌صورت خودکار به سوالات منتقل می‌شود.
            </div>
          </div>
        )}

        {/* 3A. Arena Step — Mode 1: Timed Full Quiz (Previous/Next + Global Countdown) */}
        {step === 'arena' && mode === 'timed_quiz' && currentQ && (
          <div className={`${cardShell} overflow-hidden`}>
            {/* Top global countdown bar */}
            <div className="h-1.5 w-full bg-slate-100 dark:bg-slate-800/80">
              <div
                className={`h-full transition-all duration-500 ${
                  timedUrgent
                    ? 'bg-gradient-to-l from-red-500 to-rose-500'
                    : 'bg-gradient-to-l from-[#e14974] via-[#f0606b] to-[#f4824f]'
                }`}
                style={{ width: `${timedProgressPct}%` }}
              />
            </div>

            <div className="p-5 sm:p-9">
              {/* Header row: progress + global countdown */}
              <div className="flex flex-wrap items-center justify-between gap-3 pb-4 mb-5 border-b border-slate-100 dark:border-white/5">
                <div className="flex items-center gap-2 text-xs sm:text-sm font-semibold text-slate-600 dark:text-slate-300 tabular-nums">
                  <span>سوال {currentIndex + 1} از {questions.length}</span>
                  <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">·</span>
                  <span className="text-slate-500 dark:text-slate-400">پاسخ داده‌شده: {answeredCount}</span>
                  <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">·</span>
                  <span className="text-slate-500 dark:text-slate-400">امتیاز: {currentQ.points}</span>
                </div>

                <div
                  className={`inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full text-sm font-black tabular-nums border transition-colors ${
                    timedUrgent
                      ? 'bg-red-500/10 border-red-500/30 text-red-600 dark:text-red-400'
                      : 'bg-rose-500/10 border-rose-500/20 text-[#e14974] dark:text-rose-400'
                  }`}
                >
                  <SolarIcon name="clock" className="w-4 h-4" />
                  <span dir="ltr">{formatClock(quizSecondsLeft)}</span>
                </div>
              </div>

              {/* Clickable Question Navigator */}
              <div className="flex flex-wrap gap-1.5 mb-6" aria-label="ناوبری سوالات">
                {questions.map((q, idx) => {
                  const isCurrent = idx === currentIndex;
                  const isAnswered = Boolean(selectedAnswers[q.id]);
                  return (
                    <button
                      key={q.id}
                      type="button"
                      onClick={() => {
                        setCurrentIndex(idx);
                        setConfirmFinish(false);
                      }}
                      className={`w-9 h-9 rounded-xl text-xs font-bold tabular-nums transition-all cursor-pointer border ${
                        isCurrent
                          ? 'bg-gradient-to-br from-[#e14974] to-[#f4824f] text-white border-transparent shadow-sm scale-105'
                          : isAnswered
                            ? 'bg-emerald-500/12 border-emerald-500/30 text-emerald-700 dark:text-emerald-400'
                            : 'bg-slate-50 dark:bg-slate-900/70 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400 hover:border-rose-300'
                      }`}
                    >
                      {idx + 1}
                    </button>
                  );
                })}
              </div>

              {saveNotice && (
                <div className="mb-4 p-3 rounded-2xl bg-red-500/10 border border-red-500/25 text-red-600 dark:text-red-400 text-xs flex items-center gap-2">
                  <SolarIcon name="alert-circle" className="w-4 h-4 shrink-0" />
                  <span>{saveNotice}</span>
                </div>
              )}

              {/* Question Body */}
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
                        onClick={() => handleSelectTimedAnswer(currentQ.id, option)}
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

              {/* Navigation Footer: Previous / Next / Submit */}
              <div className="pt-5 border-t border-slate-100 dark:border-white/5 space-y-3">

                <div className="flex flex-wrap items-center justify-between gap-3">
                  <button
                    type="button"
                    disabled={currentIndex === 0}
                    onClick={() => {
                      setCurrentIndex(prev => Math.max(0, prev - 1));
                      setConfirmFinish(false);
                    }}
                    className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-full border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/70 text-slate-700 dark:text-slate-200 font-semibold text-sm hover:border-rose-300 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer min-h-[46px]"
                  >
                    <SolarIcon name="arrow-left" className="w-4 h-4 rtl:rotate-180 ltr:rotate-0" />
                    <span>سوال قبلی</span>
                  </button>

                  <div className="flex items-center gap-2.5">
                    {currentIndex < questions.length - 1 ? (
                      <>
                        <button
                          type="button"
                          onClick={() => setConfirmFinish(true)}
                          className="px-5 py-3 rounded-full text-xs sm:text-sm font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/5 cursor-pointer min-h-[46px]"
                        >
                          ثبت نهایی
                        </button>
                        <button
                          type="button"
                          onClick={() => setCurrentIndex(prev => Math.min(questions.length - 1, prev + 1))}
                          className="inline-flex items-center justify-center gap-2 bg-gradient-to-l from-[#e14974] via-[#f0606b] to-[#f4824f] text-white px-7 py-3 rounded-full font-bold transition-all shadow-[0_12px_28px_-8px_rgba(240,96,107,0.55)] hover:-translate-y-0.5 text-sm cursor-pointer min-h-[46px]"
                        >
                          <span>سوال بعدی</span>
                          <SolarIcon name="arrow-left" className="w-4 h-4 rtl:rotate-0 ltr:rotate-180" />
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        disabled={submitting}
                        onClick={() => setConfirmFinish(true)}
                        className="inline-flex items-center justify-center gap-2 bg-gradient-to-l from-emerald-600 to-teal-500 text-white px-8 py-3 rounded-full font-bold transition-all shadow-[0_12px_28px_-8px_rgba(16,185,129,0.5)] hover:-translate-y-0.5 text-sm cursor-pointer min-h-[46px] disabled:opacity-50"
                      >
                        <SolarIcon name="check-circle" className="w-4 h-4" />
                        <span>پایان و ثبت نهایی</span>
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* 3B. Arena Step — Mode 2: Live Question-by-Question + Instant Draw */}
        {step === 'arena' && mode === 'live_question_draw' && (() => {
          const isFinished = settings?.competition_status === 'finished' || liveQuestion?.phase === 'finished';
          if (isFinished) {
            return (
              <div className="space-y-6 max-w-4xl mx-auto">
                <div className={`${cardShell} p-7 sm:p-10 text-center`}>
                  <div className="w-16 h-16 bg-emerald-500/12 text-emerald-600 dark:text-emerald-400 rounded-2xl flex items-center justify-center mx-auto mb-5">
                    <SolarIcon name="award" className="w-8 h-8" />
                  </div>
                  <h2 className="text-2xl sm:text-3xl font-black text-slate-900 dark:text-white mb-2">
                    مسابقه زنده به پایان رسید
                  </h2>
                  <p className="text-slate-600 dark:text-slate-300 text-sm mb-6 leading-relaxed">
                    از حضور و مشارکت پرشور شما سپاسگزاریم. فهرست کامل برندگان قرعه‌کشی این رویداد در ادامه نمایش داده شده است.
                  </p>
                  <button
                    type="button"
                    onClick={() => navigate('draw')}
                    className="inline-flex items-center justify-center gap-2.5 bg-gradient-to-l from-[#e14974] via-[#f0606b] to-[#f4824f] text-white font-bold px-8 py-3 rounded-full transition-all shadow-[0_12px_28px_-8px_rgba(240,96,107,0.58)] text-sm cursor-pointer min-h-[46px]"
                  >
                    <SolarIcon name="gift" className="w-5 h-5" />
                    <span>مشاهده صفحه قرعه‌کشی</span>
                  </button>
                </div>

                {/* Final Winners Showcase */}
                <div className={`${cardShell} p-6 sm:p-8`}>
                  <div className="flex flex-wrap items-center justify-between gap-3 mb-5 pb-4 border-b border-slate-100 dark:border-white/5">
                    <h3 className="text-lg sm:text-xl font-black text-slate-900 dark:text-white flex items-center gap-2">
                      <SolarIcon name="trophy" className="w-5 h-5 text-[#e14974] dark:text-rose-400" />
                      <span>فهرست نهایی برندگان</span>
                    </h3>
                    <span className="text-xs font-bold text-slate-500 dark:text-slate-400 tabular-nums">
                      {finalWinners.length} برنده
                    </span>
                  </div>

                  {finalWinnersLoading ? (
                    <div className="py-10 text-center text-sm text-slate-500 dark:text-slate-400">
                      در حال بارگذاری لیست برندگان...
                    </div>
                  ) : finalWinners.length === 0 ? (
                    <div className="py-10 text-center text-sm text-slate-500 dark:text-slate-400">
                      هنوز برنده‌ای در این مسابقه ثبت نشده است.
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      {finalWinners.map((w) => (
                        <div
                          key={w.id}
                          className="relative overflow-hidden rounded-2xl border border-slate-200/80 dark:border-white/10 bg-slate-50/80 dark:bg-slate-950/60 p-5"
                        >
                          <div className="absolute top-0 end-0 bg-gradient-to-l from-[#e14974] to-[#f4824f] text-white px-3 py-1 rounded-es-xl text-[11px] font-bold tabular-nums">
                            {formatWinnerBadge(w, settings?.winner_rank_label)}
                          </div>
                          <div className="flex items-center gap-3 mb-2.5">
                            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-rose-500/15 to-orange-400/15 text-[#e14974] dark:text-rose-400 flex items-center justify-center shrink-0">
                              <SolarIcon name="trophy" className="w-5 h-5" />
                            </div>
                            <div className="min-w-0">
                              <h4 className="font-bold text-slate-900 dark:text-white truncate">
                                {w.first_name} {w.last_name}
                              </h4>
                              <p className="text-xs font-bold text-[#e14974] dark:text-rose-400 tabular-nums" dir="ltr">
                                {maskMiddleThreeMobile(w.mobile)}
                              </p>
                            </div>
                          </div>
                          {(w.organization || w.selected_answer) && (
                            <div className="space-y-1 text-xs text-slate-600 dark:text-slate-300 mb-2">
                              {w.organization && (
                                <div className="flex items-center gap-1.5 truncate">
                                  <SolarIcon name="building" className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                                  <span className="truncate">{w.organization}</span>
                                </div>
                              )}
                              {w.selected_answer && (
                                <div className="truncate">
                                  پاسخ: <strong className="text-emerald-700 dark:text-emerald-400">{w.selected_answer}</strong>
                                </div>
                              )}
                            </div>
                          )}
                          <div className="pt-2.5 border-t border-slate-200/70 dark:border-white/5 flex items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                            <span className="truncate">{w.prize_title}</span>
                            <span className="tabular-nums shrink-0">{new Date(w.drawn_at).toLocaleTimeString('fa-IR')}</span>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            );
          }

          if (!liveQuestion) {
            return (
              <div className={`${cardShell} p-8 sm:p-12 max-w-lg mx-auto text-center space-y-4`}>
                <div className="w-16 h-16 bg-rose-500/12 text-[#e14974] dark:text-rose-400 rounded-2xl flex items-center justify-center mx-auto">
                  <SolarIcon name="clock" className="w-8 h-8" />
                </div>
                <h3 className="text-xl font-black text-slate-900 dark:text-white">
                  در انتظار نمایش سوال بعدی
                </h3>
                <p className="text-slate-600 dark:text-slate-300 text-sm leading-relaxed">
                  لطفاً روی همین صفحه بمانید؛ به محض فعال‌شدن سوال جدید توسط مدیر، به‌صورت خودکار نمایش داده می‌شود.
                </p>
              </div>
            );
          }

          // Phase: ready (waiting room between questions before admin reveals the question & starts timer)
          if (liveQuestion.phase === 'ready') {
            return (
              <div className={`${cardShell} p-8 sm:p-12 max-w-xl mx-auto text-center space-y-5`}>
                <div className="w-20 h-20 bg-gradient-to-br from-rose-500/15 to-orange-400/15 text-[#e14974] dark:text-rose-400 rounded-3xl flex items-center justify-center mx-auto">
                  <SolarIcon name="sparkles" className="w-10 h-10" />
                </div>
                <div className="space-y-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#e14974] dark:text-rose-400 tabular-nums">
                    سوال {liveQuestion.index + 1} از {liveQuestion.total_questions}
                  </span>
                  <h3 className="text-2xl sm:text-3xl font-black text-slate-900 dark:text-white">
                    آماده سوال {liveQuestion.index + 1} باشید
                  </h3>
                  <p className="text-slate-600 dark:text-slate-300 text-sm sm:text-base leading-relaxed">
                    زمان‌بندی و متن سوال هنوز آغاز نشده است. به محض اینکه مدیریت دکمه شروع سوال را بزند، سوال به‌طور هم‌زمان برای همه نمایش داده می‌شود.
                  </p>
                </div>
                <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-slate-100 dark:bg-slate-800/80 text-xs font-semibold text-slate-600 dark:text-slate-300 tabular-nums">
                  <SolarIcon name="clock" className="w-4 h-4 text-[#e14974] dark:text-rose-400" />
                  <span>مدت پاسخ‌دهی این سوال: {liveQuestion.question?.time_limit || settings?.question_time_limit || 30} ثانیه</span>
                </div>
              </div>
            );
          }

          const q = liveQuestion.question;
          const myChoice = selectedAnswers[q.id];
          const isAnswering = liveQuestion.phase === 'answering';
          const isReview = liveQuestion.phase === 'review';
          const isDrawing = liveQuestion.phase === 'drawing';
          const isDrawn = liveQuestion.phase === 'drawn';
          const isRevealed = isReview || isDrawing || isDrawn;
          const cannotAnswerBecauseWon = callerHasWon && settings?.allow_winners_to_answer === 0 && isAnswering;
          const playingWithoutPrize =
            callerHasWon &&
            settings?.allow_winners_to_answer === 1 &&
            settings?.allow_repeat_winners === 0 &&
            isAnswering;
          const qLimit = Math.max(5, Number(q.time_limit || settings?.question_time_limit || 30));
          const pct = isAnswering ? Math.max(0, Math.min(100, (liveSecondsLeft / qLimit) * 100)) : 100;
          const iAnsweredCorrectly = isRevealed && myChoice && q.correct_answer && myChoice === q.correct_answer;
          const wrongCount =
            typeof liveQuestion.stats?.wrong_count === 'number'
              ? liveQuestion.stats.wrong_count
              : Math.max(0, (liveQuestion.stats?.total_answered ?? 0) - (liveQuestion.stats?.correct_count ?? 0));
          const showWaitingAfterAnswer = isAnswering && Boolean(myChoice) && !editingLiveAnswer && !cannotAnswerBecauseWon;

          return (
            <>
              <div className={`${cardShell} overflow-hidden`}>
                {/* Per-question timer rail */}
                <div className="h-1.5 w-full bg-slate-100 dark:bg-slate-800/80">
                  <div
                    className={`h-full transition-all duration-300 ${
                      liveUrgent
                        ? 'bg-gradient-to-l from-red-500 to-rose-500'
                        : isDrawing
                          ? 'bg-gradient-to-l from-amber-500 via-[#e14974] to-[#f4824f] animate-pulse'
                          : 'bg-gradient-to-l from-[#e14974] via-[#f0606b] to-[#f4824f]'
                    }`}
                    style={{ width: `${pct}%` }}
                  />
                </div>

                <div className="p-5 sm:p-9 space-y-6">
                  {/* Question meta & countdown bar */}
                  <div className="flex flex-wrap items-center justify-between gap-2.5 pb-4 border-b border-slate-100 dark:border-white/5">
                    <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs sm:text-sm font-semibold text-slate-600 dark:text-slate-300 tabular-nums">
                      <span>سوال {liveQuestion.index + 1} از {liveQuestion.total_questions}</span>
                      <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">·</span>
                      <span className="text-slate-500 dark:text-slate-400">
                        پاسخ‌داده: {liveQuestion.stats?.total_answered ?? 0}
                      </span>
                    </div>

                    {isAnswering ? (
                      <div
                        className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-sm font-black tabular-nums border ${
                          liveUrgent
                            ? 'bg-red-500/10 border-red-500/30 text-red-600 dark:text-red-400'
                            : 'bg-rose-500/10 border-rose-500/20 text-[#e14974] dark:text-rose-400'
                        }`}
                      >
                        <SolarIcon name="clock" className="w-4 h-4" />
                        <span>{liveSecondsLeft} ثانیه</span>
                      </div>
                    ) : isDrawing ? (
                      <div className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-bold bg-amber-500/12 border border-amber-500/30 text-amber-700 dark:text-amber-300">
                        <SolarIcon name="sparkles" className="w-4 h-4 animate-pulse" />
                        <span>در حال قرعه‌کشی...</span>
                      </div>
                    ) : (
                      <div className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-bold bg-emerald-500/10 border border-emerald-500/25 text-emerald-700 dark:text-emerald-400">
                        <SolarIcon name="check-circle" className="w-4 h-4" />
                        <span>{isReview ? 'آماده قرعه‌کشی' : 'قرعه‌کشی انجام شد'}</span>
                      </div>
                    )}
                  </div>

                  {/* Question text */}
                  <h3 className="text-lg sm:text-2xl font-bold text-slate-900 dark:text-white leading-relaxed [text-wrap:balance]">
                    {q.text}
                  </h3>

                  {/* Subtle info when previous winner can answer for fun but won't re-win */}
                  {playingWithoutPrize && (
                    <div className="px-4 py-2.5 rounded-2xl bg-amber-500/10 border border-amber-500/25 text-xs text-amber-800 dark:text-amber-300 flex items-center gap-2">
                      <SolarIcon name="trophy" className="w-4 h-4 shrink-0" />
                      <span>شما قبلاً برنده شده‌اید؛ می‌توانید برای همراهی پاسخ دهید اما نام شما دوباره در قرعه‌کشی قرار نمی‌گیرد.</span>
                    </div>
                  )}

                  {/* Winner lockout notice when repeat answering is disabled */}
                  {cannotAnswerBecauseWon ? (
                    <div className="p-6 rounded-3xl bg-gradient-to-br from-emerald-500/10 to-teal-500/5 border border-emerald-500/25 text-center space-y-2">
                      <div className="w-12 h-12 rounded-2xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center mx-auto">
                        <SolarIcon name="trophy" className="w-6 h-6" />
                      </div>
                      <h4 className="text-base font-black text-emerald-700 dark:text-emerald-400">
                        شما در مراحل قبل برنده شده‌اید
                      </h4>
                      <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                        مطابق قوانین این مسابقه، برندگان قبلی در سوالات بعدی شرکت نمی‌کنند. می‌توانید قرعه‌کشی این سوال را زنده ببینید.
                      </p>
                    </div>
                  ) : showWaitingAfterAnswer ? (
                    /* Dedicated calm waiting panel right after user submits their answer */
                    <div className="p-6 sm:p-8 rounded-3xl bg-gradient-to-br from-rose-500/8 via-white/80 to-emerald-500/8 dark:from-rose-500/12 dark:via-slate-950/70 dark:to-emerald-500/10 border border-rose-500/25 text-center space-y-4">
                      <div className="w-14 h-14 rounded-2xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center mx-auto">
                        <SolarIcon name="check-circle" className="w-8 h-8" />
                      </div>
                      <div className="space-y-1.5">
                        <h4 className="text-lg sm:text-xl font-black text-slate-900 dark:text-white">
                          پاسخ شما با موفقیت ثبت شد
                        </h4>
                        <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                          منتظر پایان زمان سوال، ثبت پاسخ سایر شرکت‌کنندگان یا اعلام مدیر برای ورود به مرحله نتایج و قرعه‌کشی باشید.
                        </p>
                      </div>
                      <div className="inline-block max-w-full px-4 py-2 rounded-2xl bg-white/90 dark:bg-slate-900/90 border border-slate-200/80 dark:border-white/10 text-xs sm:text-sm">
                        <span className="text-slate-500 dark:text-slate-400">گزینه انتخابی شما: </span>
                        <strong className="text-slate-900 dark:text-white">{myChoice}</strong>
                      </div>
                      <div className="flex flex-wrap items-center justify-center gap-3 text-xs text-slate-600 dark:text-slate-300 tabular-nums pt-1">
                        <span>زمان باقی‌مانده: <strong className="text-[#e14974] dark:text-rose-400">{liveSecondsLeft} ثانیه</strong></span>
                        <span className="text-slate-300 dark:text-slate-700">·</span>
                        <span>پاسخ‌داده‌شده: <strong className="text-slate-900 dark:text-white">{liveQuestion.stats?.total_answered ?? 0}</strong></span>
                      </div>
                      {liveSecondsLeft > 0 && (
                        <button
                          type="button"
                          onClick={() => setEditingLiveAnswer(true)}
                          className="text-xs font-semibold text-[#e14974] dark:text-rose-400 hover:underline cursor-pointer"
                        >
                          می‌خواهم پاسخ خود را تغییر دهم
                        </button>
                      )}
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {q.options.map((option, idx) => {
                        const isSelected = myChoice === option;
                        const isCorrectOption = isRevealed && q.correct_answer === option;
                        const isWrongSelected = isRevealed && isSelected && !isCorrectOption;

                        let btnStyle =
                          'bg-slate-50/80 dark:bg-slate-950/60 border-slate-200/80 dark:border-slate-800 text-slate-700 dark:text-slate-200';
                        if (isCorrectOption) {
                          btnStyle =
                            'bg-emerald-500/12 border-emerald-500 text-emerald-800 dark:text-emerald-300 font-bold';
                        } else if (isWrongSelected) {
                          btnStyle = 'bg-red-500/10 border-red-500/60 text-red-700 dark:text-red-400';
                        } else if (isSelected && isAnswering) {
                          btnStyle =
                            'bg-rose-500/10 dark:bg-rose-500/15 border-[#e14974] dark:border-rose-400 text-slate-900 dark:text-white shadow-sm';
                        } else if (isAnswering) {
                          btnStyle += ' hover:border-rose-300 dark:hover:border-rose-500/40 cursor-pointer';
                        }

                        return (
                          <button
                            key={idx}
                            type="button"
                            disabled={!isAnswering || liveSubmitting}
                            onClick={() => handleSelectLiveAnswer(option)}
                            className={`w-full text-start px-5 py-4 rounded-2xl border transition-all text-sm sm:text-[15px] font-medium flex items-center justify-between gap-3 disabled:cursor-default ${btnStyle}`}
                          >
                            <span className="leading-relaxed">{option}</span>
                            {isCorrectOption ? (
                              <SolarIcon name="check-circle" className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                            ) : isWrongSelected ? (
                              <SolarIcon name="x" className="w-5 h-5 text-red-500 shrink-0" />
                            ) : (
                              <span
                                className={`w-6 h-6 rounded-full border-2 flex items-center justify-center shrink-0 transition-all ${
                                  isSelected
                                    ? 'bg-gradient-to-br from-[#e14974] to-[#f4824f] border-transparent text-white text-xs'
                                    : 'border-slate-300 dark:border-slate-600'
                                }`}
                              >
                                {isSelected ? '✓' : ''}
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  )}

                  {saveNotice && (
                    <div className="p-3 rounded-2xl bg-red-500/10 border border-red-500/25 text-red-600 dark:text-red-400 text-xs flex items-center gap-2">
                      <SolarIcon name="alert-circle" className="w-4 h-4 shrink-0" />
                      <span>{saveNotice}</span>
                    </div>
                  )}

                  {/* Revealed Stats + Phase-specific Review / Rolling Wheel / Winner Card */}
                  {isRevealed && (
                    <div className="space-y-4 pt-4 border-t border-slate-100 dark:border-white/5">
                      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 text-center tabular-nums">
                        <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200/70 dark:border-white/10">
                          <span className="text-[11px] text-slate-500 dark:text-slate-400 block mb-0.5">آنلاین</span>
                          <span className="text-lg font-black text-slate-900 dark:text-white">{displayOnlineCount}</span>
                        </div>
                        <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200/70 dark:border-white/10">
                          <span className="text-[11px] text-slate-500 dark:text-slate-400 block mb-0.5">پاسخ‌داده</span>
                          <span className="text-lg font-black text-slate-900 dark:text-white">{liveQuestion.stats?.total_answered ?? 0}</span>
                        </div>
                        <div className="p-3 rounded-2xl bg-emerald-500/8 border border-emerald-500/20">
                          <span className="text-[11px] text-emerald-700 dark:text-emerald-400 block mb-0.5">صحیح</span>
                          <span className="text-lg font-black text-emerald-600 dark:text-emerald-400">{liveQuestion.stats?.correct_count ?? 0}</span>
                        </div>
                        <div className="p-3 rounded-2xl bg-red-500/8 border border-red-500/20">
                          <span className="text-[11px] text-red-700 dark:text-red-400 block mb-0.5">اشتباه</span>
                          <span className="text-lg font-black text-red-600 dark:text-red-400">{wrongCount}</span>
                        </div>
                        <div className="col-span-2 sm:col-span-1 p-3 rounded-2xl bg-rose-500/8 border border-rose-500/20">
                          <span className="text-[11px] text-[#e14974] dark:text-rose-400 block mb-0.5">واجد شرایط</span>
                          <span className="text-lg font-black text-[#e14974] dark:text-rose-400">{liveQuestion.stats?.eligible_count ?? 0}</span>
                        </div>
                      </div>

                      {myChoice && (
                        <div className={`text-center text-xs sm:text-sm font-bold ${iAnsweredCorrectly ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-600 dark:text-red-400'}`}>
                          {iAnsweredCorrectly ? 'آفرین! پاسخ شما صحیح بود.' : 'متأسفانه پاسخ شما نادرست بود.'}
                        </div>
                      )}

                      {/* Phase: review (timer ended, waiting for admin to press draw) */}
                      {isReview && (
                        <div className="p-5 sm:p-6 rounded-3xl bg-gradient-to-br from-rose-500/8 to-amber-500/6 border border-rose-500/25 text-center space-y-2">
                          <div className="w-12 h-12 rounded-2xl bg-rose-500/15 text-[#e14974] dark:text-rose-400 flex items-center justify-center mx-auto">
                            <SolarIcon name="gift" className="w-6 h-6" />
                          </div>
                          {(liveQuestion.stats?.eligible_count ?? 0) > 0 ? (
                            <>
                              <h4 className="text-base font-black text-slate-900 dark:text-white">
                                زمان سوال پایان یافت
                              </h4>
                              <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                                در انتظار آغاز قرعه‌کشی این سوال توسط مدیریت... به محض شروع، گردونه ۱۱ رقمی شماره برنده همین‌جا نمایش داده می‌شود.
                              </p>
                            </>
                          ) : (
                            <>
                              <h4 className="text-base font-black text-slate-900 dark:text-white">
                                زمان سوال پایان یافت
                              </h4>
                              <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                                برای این سوال پاسخ‌دهنده صحیح واجد شرایطی ثبت نشده است؛ منتظر سوال بعدی باشید.
                              </p>
                            </>
                          )}
                        </div>
                      )}

                      {/* Phase: drawing (synchronized 11-digit rolling phone wheel — middle 3 digits masked) */}
                      {isDrawing && liveQuestion.draw_roll && (
                        <LiveDrawWheel
                          targetMobile={liveQuestion.draw_roll.target_mobile}
                          endsAt={liveQuestion.draw_roll.ends_at}
                          durationMs={liveQuestion.draw_roll.duration_ms}
                          serverOffsetMs={serverOffsetMsRef.current}
                          label={`در حال قرعه‌کشی سوال ${liveQuestion.index + 1}...`}
                        />
                      )}

                      {/* Phase: drawn (persistent summary + button to reopen Winner Modal / BottomSheet) */}
                      {isDrawn && (
                        <>
                          {liveQuestion.winner ? (
                            <div className="p-6 rounded-3xl bg-gradient-to-br from-emerald-500/12 via-teal-500/6 to-amber-500/8 border border-emerald-500/30 text-center space-y-2.5">
                              <div className="inline-flex items-center gap-1.5 text-emerald-700 dark:text-emerald-400 font-bold text-xs sm:text-sm">
                                <SolarIcon name="trophy" className="w-5 h-5" />
                                <span>{liveQuestion.winner.prize_title || `برنده سوال ${liveQuestion.index + 1}`}</span>
                              </div>
                              <div className="text-2xl font-black text-slate-900 dark:text-white">
                                {liveQuestion.winner.first_name} {liveQuestion.winner.last_name}
                              </div>
                              <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1.5 text-xs sm:text-sm text-slate-700 dark:text-slate-300">
                                {liveQuestion.winner.organization && (
                                  <span className="inline-flex items-center gap-1.5">
                                    <SolarIcon name="building" className="w-4 h-4 text-[#e14974] dark:text-rose-400" />
                                    <span>{liveQuestion.winner.organization}</span>
                                  </span>
                                )}
                                <span className="font-bold text-[#e14974] dark:text-rose-400 tabular-nums tracking-wider" dir="ltr">
                                  {liveQuestion.winner.mobile}
                                </span>
                              </div>
                              {liveQuestion.winner.selected_answer && (
                                <div className="pt-1 text-xs text-slate-600 dark:text-slate-300">
                                  پاسخ انتخاب‌شده:{' '}
                                  <strong className="text-emerald-700 dark:text-emerald-400">
                                    {liveQuestion.winner.selected_answer}
                                  </strong>
                                </div>
                              )}
                              <div className="pt-2">
                                <button
                                  type="button"
                                  onClick={() => setWinnerModalOpen(true)}
                                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-white/90 dark:bg-slate-900/90 border border-emerald-500/30 text-xs font-bold text-emerald-700 dark:text-emerald-400 hover:bg-emerald-500/10 transition-colors cursor-pointer"
                                >
                                  <SolarIcon name="trophy" className="w-3.5 h-3.5" />
                                  <span>نمایش مجدد کارت برنده</span>
                                </button>
                              </div>
                            </div>
                          ) : (
                            <div className="p-5 rounded-2xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200/80 dark:border-white/10 text-center text-sm text-slate-600 dark:text-slate-300">
                              برای این سوال هیچ پاسخ‌دهنده صحیح و واجد شرایطی وجود نداشت.
                            </div>
                          )}

                          <p className="text-center text-xs text-slate-500 dark:text-slate-400">
                            منتظر اعلام سوال بعدی توسط مدیریت باشید...
                          </p>
                        </>
                      )}
                    </div>
                  )}
                </div>
              </div>

              <WinnerRevealModal
                open={winnerModalOpen && isDrawn && Boolean(liveQuestion.winner)}
                winner={liveQuestion.winner}
                questionIndex={liveQuestion.index}
                rankLabelPrefix={settings?.winner_rank_label}
                maskMiddleThree
                onClose={() => setWinnerModalOpen(false)}
              />
            </>
          );
        })()}

        {/* 4. Result Step (Mode 1: timed_quiz) */}
        {step === 'result' && resultData && (() => {
          const passed = Boolean(resultData.eligible ?? resultData.session?.eligible);
          const answeredCountResult = Number(resultData.answeredCount ?? resultData.answers?.length ?? 0);
          const totalPossible = Number(resultData.totalPossibleScore ?? resultData.session?.total_possible_score ?? totalPossibleScore);
          const scorePercent = Number(resultData.scorePercent ?? resultData.session?.score_percent ?? 0);
          const passingMode = settings?.passing_score_mode || 'percent';
          const thresholdValue = Number(settings?.min_passing_score ?? 0);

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

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-7 py-6 border-y border-slate-100 dark:border-white/5">
                <div>
                  <span className="text-xs text-slate-500 dark:text-slate-400 block mb-1">کل سوالات</span>
                  <span className="text-2xl font-black text-slate-900 dark:text-white tabular-nums">
                    {resultData.totalQuestions}
                  </span>
                </div>
                <div>
                  <span className="text-xs text-slate-500 dark:text-slate-400 block mb-1">پاسخ داده‌شده</span>
                  <span className="text-2xl font-black text-slate-700 dark:text-slate-200 tabular-nums">
                    {answeredCountResult}
                  </span>
                </div>
                <div>
                  <span className="text-xs text-slate-500 dark:text-slate-400 block mb-1">پاسخ صحیح</span>
                  <span className="text-2xl font-black text-emerald-600 dark:text-emerald-400 tabular-nums">
                    {resultData.session.correct_count}
                  </span>
                </div>
                <div>
                  <span className="text-xs text-slate-500 dark:text-slate-400 block mb-1">درصد امتیاز</span>
                  <span className="text-2xl font-black text-[#e14974] dark:text-rose-400 tabular-nums">
                    {scorePercent}%
                  </span>
                </div>
              </div>

              <p className="text-xs text-slate-500 dark:text-slate-400 mb-6 tabular-nums">
                امتیاز خام: <strong className="text-slate-900 dark:text-white">{resultData.session.score}</strong> از{' '}
                <strong className="text-slate-900 dark:text-white">{totalPossible}</strong>
                <span className="mx-2 text-slate-300 dark:text-slate-700">·</span>
                حداقل نصاب قرعه‌کشی:{' '}
                <strong className="text-slate-900 dark:text-white">
                  {thresholdValue} {passingMode === 'percent' ? 'درصد' : 'امتیاز'}
                </strong>
              </p>

              <div
                className={`mb-7 p-4 rounded-2xl border text-sm font-semibold flex items-center justify-center gap-2 ${
                  passed
                    ? 'bg-emerald-500/8 border-emerald-500/25 text-emerald-700 dark:text-emerald-400'
                    : 'bg-amber-500/8 border-amber-500/25 text-amber-700 dark:text-amber-400'
                }`}
              >
                <SolarIcon name={passed ? 'check-circle' : 'alert-circle'} className="w-5 h-5 shrink-0" />
                <span>
                  {passed
                    ? 'تبریک! شما واجد شرایط شرکت در قرعه‌کشی شدید.'
                    : 'امتیاز شما به حد نصاب قرعه‌کشی نرسید، از همراهی شما سپاسگزاریم.'}
                </span>
              </div>

              {settings?.draw_active === 1 && (
                <p className="text-xs text-slate-500 dark:text-slate-400 mb-5 tabular-nums">
                  انتقال خودکار به قرعه‌کشی زنده تا {countdownToDraw} ثانیه دیگر...
                </p>
              )}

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

      <ConfirmBottomSheet
        open={confirmFinish}
        tone="success"
        icon="check-circle"
        title="ثبت نهایی آزمون"
        description={`شما به ${answeredCount} از ${questions.length} سوال پاسخ داده‌اید. پس از ثبت نهایی امکان تغییر پاسخ‌ها وجود نخواهد داشت.`}
        confirmLabel="بله، ثبت نهایی"
        cancelLabel="بازگشت به سوالات"
        loading={submitting}
        onConfirm={finishQuiz}
        onCancel={() => setConfirmFinish(false)}
      />
    </div>
  );
};
