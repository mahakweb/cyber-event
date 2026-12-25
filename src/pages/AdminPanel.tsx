import React, { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { SolarIcon } from '../components/SolarIcon';
import { ConfirmBottomSheet, ConfirmSheetTone } from '../components/ConfirmBottomSheet';
import { PresentationAdminTab } from '../components/PresentationAdminTab';
import { TimelineAdminTab } from '../components/TimelineAdminTab';
import { AttendanceAdminTab } from '../components/AttendanceAdminTab';
import { LiveDrawWheel } from '../components/LiveDrawWheel';
import { WinnerRevealModal } from '../components/WinnerRevealModal';
import { AdminReportsTab } from '../components/AdminReportsTab';
import {
  RegistrantImportModal,
  DuplicateAction,
  ImportPreviewResponse
} from '../components/RegistrantImportModal';
import { FakeUserModal } from '../components/FakeUserModal';
import { RegistrantDetailModal } from '../components/RegistrantDetailModal';
import { api, socket, setAdminAuthToken } from '../services/api';
import { EventSettings, Registrant, Question, CompetitionSession, Winner, AuditLog, LiveQuestionRespondent } from '../types';
import { safeImageUrl } from '../utils/safeUrl';
import { formatWinnerBadge } from '../utils/winnerLabel';
import {
  exportCsv,
  parseTableFile,
  mapRegistrantRows,
  mapQuestionRows,
  mapParticipantRows,
  mapWinnerRows
} from '../utils/spreadsheet';

interface AdminPanelProps {
  isAdminLoggedIn: boolean;
  onAdminLoginSuccess: (token: string) => void;
  onAdminLogout: () => void;
  navigate: (route: string) => void;
}

type AdminTab = 'dashboard' | 'registrants' | 'attendance' | 'questions' | 'participants' | 'draw' | 'reports' | 'timeline' | 'presentation' | 'settings' | 'logs' | 'backup';
type SettingsSubTab = 'identity' | 'navigation' | 'home' | 'competition' | 'pages' | 'security';

const HEADER_ICON_OPTIONS = [
  { name: 'shield', label: 'سپر' },
  { name: 'award', label: 'مدال' },
  { name: 'trophy', label: 'جام' },
  { name: 'sparkles', label: 'ستاره' },
  { name: 'building', label: 'سازمان' },
  { name: 'calendar', label: 'تقویم' },
  { name: 'ticket', label: 'بلیت' },
  { name: 'gift', label: 'هدیه' },
  { name: 'home', label: 'خانه' },
  { name: 'users', label: 'کاربران' },
  { name: 'database', label: 'داده' },
  { name: 'settings', label: 'تنظیمات' },
];

const NAV_TABS: { id: AdminTab; label: string; icon: string }[] = [
  { id: 'dashboard', label: 'داشبورد', icon: 'shield' },
  { id: 'registrants', label: 'ثبت‌نام‌ها', icon: 'users' },
  { id: 'attendance', label: 'حاضرین امروز', icon: 'check-circle' },
  { id: 'questions', label: 'سوالات مسابقه', icon: 'file-text' },
  { id: 'participants', label: 'شرکت‌کنندگان', icon: 'trophy' },
  { id: 'draw', label: 'قرعه‌کشی', icon: 'gift' },
  { id: 'reports', label: 'گزارش و آمار', icon: 'award' },
  { id: 'timeline', label: 'سین جلسه', icon: 'calendar' },
  { id: 'presentation', label: 'ارائه و اسلایدها', icon: 'presentation' },
  { id: 'settings', label: 'تنظیمات سایت', icon: 'settings' },
  { id: 'logs', label: 'لاگ رویدادها', icon: 'clock' },
  { id: 'backup', label: 'پشتیبان‌گیری', icon: 'database' },
];

const LOG_ACTION_LABELS: Record<string, string> = {
  ADMIN_LOGIN_SUCCESS: 'ورود موفق مدیر',
  ADMIN_LOGIN_FAIL: 'تلاش ناموفق ورود',
  ADMIN_LOGOUT: 'خروج مدیر',
  CHANGE_ADMIN_PASSWORD: 'تغییر رمز مدیر',
  UPDATE_SETTINGS: 'بروزرسانی تنظیمات',
  REGISTER_USER: 'ثبت‌نام کاربر',
  DELETE_REGISTRANT: 'حذف ثبت‌نام',
  CREATE_FAKE_REGISTRANT: 'ایجاد کاربر تستی',
  DELETE_FAKE_REGISTRANTS: 'حذف کاربران تستی',
  DELETE_REGISTRANTS_BULK: 'حذف انتخابی ثبت‌نام‌ها',
  DELETE_REGISTRANTS_ALL: 'حذف کلی ثبت‌نام‌ها',
  DELETE_QUESTION: 'حذف سوال',
  BULK_TOGGLE_QUESTIONS: 'تغییر وضعیت سوالات',
  SELECT_RANDOM_QUESTIONS: 'انتخاب تصادفی سوالات مسابقه',
  RESET_DEFAULT_QUESTIONS: 'بازنشانی سوالات استاندارد همایش',
  DELETE_QUESTIONS_BULK: 'حذف انتخابی سوالات',
  DELETE_QUESTIONS_ALL: 'حذف کلی سوالات',
  DELETE_PARTICIPANT: 'حذف شرکت‌کننده',
  DELETE_PARTICIPANTS_BULK: 'حذف انتخابی شرکت‌کنندگان',
  DELETE_PARTICIPANTS_ALL: 'حذف کلی شرکت‌کنندگان',
  DELETE_WINNER: 'حذف برنده',
  DELETE_WINNERS_BULK: 'حذف انتخابی برندگان',
  DELETE_WINNERS_ALL: 'حذف کلی برندگان',
  DELETE_LOGS_BULK: 'حذف انتخابی لاگ‌ها',
  START_COMPETITION: 'شروع مسابقه',
  FINISH_COMPETITION: 'پایان مسابقه',
  RESET_COMPETITION: 'بازنشانی مسابقه',
  PREPARE_LIVE_QUESTION: 'آماده‌سازی سوال بعدی',
  LAUNCH_LIVE_QUESTION: 'نمایش و شروع سوال',
  NEXT_LIVE_QUESTION: 'سوال بعدی',
  CLOSE_LIVE_QUESTION: 'پایان زمان سوال',
  RETRY_LIVE_QUESTION: 'تکرار سوال زنده',
  SWAP_LIVE_QUESTION: 'تعویض سوال زنده',
  DRAW_QUESTION_WINNER: 'برنده سوال زنده',
  QUESTION_REVIEW_NO_WINNER: 'پایان سوال بدون برنده',
  DRAW_WINNER: 'انتخاب برنده قرعه‌کشی',
  IMPORT_REGISTRANTS: 'ایمپورت ثبت‌نام‌ها',
  IMPORT_QUESTIONS: 'ایمپورت سوالات',
  IMPORT_PARTICIPANTS: 'ایمپورت شرکت‌کنندگان',
  IMPORT_WINNERS: 'ایمپورت برندگان',
  IMPORT_REPORT_ANSWERS: 'ایمپورت گزارش پاسخ‌ها',
  EXPORT_BACKUP: 'دریافت بکاپ',
  IMPORT_BACKUP: 'بازیابی بکاپ',
  CLEAR_LOGS: 'پاک‌سازی لاگ‌ها',
  CREATE_SLIDE: 'ایجاد اسلاید ارائه',
  UPDATE_SLIDE: 'ویرایش اسلاید ارائه',
  DELETE_SLIDE: 'حذف اسلاید ارائه',
  REORDER_SLIDES: 'تغییر ترتیب اسلایدها',
  RESET_SLIDES: 'بازنشانی اسلایدها',
  UPLOAD_PRESENTATION_FILE: 'بارگذاری فایل ارائه',
  DELETE_PRESENTATION_FILE: 'حذف فایل ارائه',
  CREATE_TIMELINE_ITEM: 'افزودن مرحله سین جلسه',
  UPDATE_TIMELINE_ITEM: 'ویرایش مرحله سین جلسه',
  DELETE_TIMELINE_ITEM: 'حذف مرحله سین جلسه',
  REORDER_TIMELINE_ITEMS: 'تغییر ترتیب سین جلسه',
  SET_TIMELINE_STEP: 'تغییر مرحله فعلی سین جلسه',
  RESET_TIMELINE: 'بازنشانی سین جلسه',
  CHECKIN_PRESENT: 'ثبت حضور جلوی در',
  CHECKIN_UNDO: 'لغو حضور',
  CHECKIN_WALKIN_REGISTER: 'ثبت‌نام حضوری جلوی در',
  CHECKIN_LOGIN_SUCCESS: 'ورود مسئول پذیرش',
  CHECKIN_LOGIN_FAIL: 'ورود ناموفق پذیرش',
  UPDATE_CHECKIN_PASSCODE: 'تغییر رمز پذیرش',
};

const SETTINGS_SUBTABS: { id: SettingsSubTab; label: string; icon: string }[] = [
  { id: 'identity', label: 'هویت و لوگو', icon: 'sparkles' },
  { id: 'navigation', label: 'منوی بالا', icon: 'home' },
  { id: 'home', label: 'صفحه اصلی', icon: 'calendar' },
  { id: 'competition', label: 'تنظیمات مسابقه', icon: 'trophy' },
  { id: 'pages', label: 'سایر صفحات', icon: 'file-text' },
  { id: 'security', label: 'امنیت و رمز', icon: 'shield' },
];

const cardClass =
  'bg-white/95 dark:bg-[#111629]/92 backdrop-blur-xl border border-white dark:border-white/10 rounded-[1.75rem] sm:rounded-[2rem] p-5 sm:p-7 shadow-[0_18px_50px_-24px_rgba(15,23,42,0.12)] dark:shadow-[0_22px_60px_-24px_rgba(0,0,0,0.7)] transition-colors';
const inputClass =
  'w-full bg-slate-50/90 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-700/80 rounded-2xl px-4 py-3 text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 text-sm focus:outline-none focus:border-rose-400 focus:ring-4 focus:ring-rose-500/10 transition-all';
const labelClass = 'block text-xs sm:text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5';
const primaryBtnClass =
  'inline-flex items-center justify-center gap-2 bg-gradient-to-l from-[#e14974] via-[#f0606b] to-[#f4824f] text-white font-bold px-6 py-3 rounded-full shadow-[0_12px_26px_-8px_rgba(240,96,107,0.55)] hover:shadow-[0_16px_34px_-8px_rgba(240,96,107,0.72)] hover:-translate-y-0.5 active:translate-y-0 transition-all text-sm cursor-pointer whitespace-nowrap';

export const AdminPanel: React.FC<AdminPanelProps> = ({ isAdminLoggedIn, onAdminLoginSuccess, onAdminLogout, navigate }) => {
  const [activeTab, setActiveTab] = useState<AdminTab>('dashboard');
  const [settingsSubTab, setSettingsSubTab] = useState<SettingsSubTab>('identity');

  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [loginError, setLoginError] = useState<string | null>(null);
  const [adminNotice, setAdminNotice] = useState<{ success: boolean; text: string } | null>(null);

  const [stats, setStats] = useState<any>(null);
  const [registrants, setRegistrants] = useState<Registrant[]>([]);
  const [settings, setSettings] = useState<EventSettings | null>(null);
  const [settingsMsg, setSettingsMsg] = useState<{ success: boolean; text: string } | null>(null);
  const [questions, setQuestions] = useState<Question[]>([]);
  const [participants, setParticipants] = useState<CompetitionSession[]>([]);
  const [winners, setWinners] = useState<Winner[]>([]);

  // Password change states
  const [currentPass, setCurrentPass] = useState('');
  const [newPass, setNewPass] = useState('');
  const [passMsg, setPassMsg] = useState<{ success: boolean; text: string } | null>(null);

  // Backup import states
  const [backupFileName, setBackupFileName] = useState<string | null>(null);
  const [pendingBackupPayload, setPendingBackupPayload] = useState<any | null>(null);
  const [backupPreviewCounts, setBackupPreviewCounts] = useState<{
    registrants: number;
    questions: number;
    sessions: number;
    winners: number;
    logs: number;
  } | null>(null);
  const [backupImporting, setBackupImporting] = useState(false);
  const [backupDownloading, setBackupDownloading] = useState(false);
  const [backupMsg, setBackupMsg] = useState<{ success: boolean; text: string } | null>(null);
  const [sectionImporting, setSectionImporting] = useState<string | null>(null);
  const [importPreviewState, setImportPreviewState] = useState<{
    filename: string;
    rows: any[];
    preview: ImportPreviewResponse;
  } | null>(null);
  const [importSubmitting, setImportSubmitting] = useState(false);
  const [fakeModalOpen, setFakeModalOpen] = useState(false);
  const [fakeSubmitting, setFakeSubmitting] = useState(false);
  const [detailRegistrantId, setDetailRegistrantId] = useState<number | null>(null);

  // Audit logs states
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [auditLogActions, setAuditLogActions] = useState<string[]>([]);
  const [auditLogTotal, setAuditLogTotal] = useState(0);
  const [auditLogQuery, setAuditLogQuery] = useState('');
  const [auditLogActionFilter, setAuditLogActionFilter] = useState('ALL');
  const [auditLogsLoading, setAuditLogsLoading] = useState(false);

  // Multi-selection states for bulk deletion
  const [selectedRegistrants, setSelectedRegistrants] = useState<number[]>([]);
  const [selectedQuestions, setSelectedQuestions] = useState<number[]>([]);
  const [selectedParticipants, setSelectedParticipants] = useState<number[]>([]);
  const [selectedWinners, setSelectedWinners] = useState<number[]>([]);
  const [selectedLogs, setSelectedLogs] = useState<number[]>([]);

  // Reusable Floating Bottom Sheet confirmation modal state
  const [confirmSheet, setConfirmSheet] = useState<{
    open: boolean;
    title: string;
    description: string;
    confirmLabel: string;
    cancelLabel?: string;
    tone: ConfirmSheetTone;
    icon?: string;
    action: () => Promise<void> | void;
  } | null>(null);
  const [confirmBusy, setConfirmBusy] = useState(false);

  const requestConfirm = (opts: {
    title: string;
    description: string;
    confirmLabel: string;
    cancelLabel?: string;
    tone?: ConfirmSheetTone;
    icon?: string;
    action: () => Promise<void> | void;
  }) => {
    setConfirmSheet({
      open: true,
      title: opts.title,
      description: opts.description,
      confirmLabel: opts.confirmLabel,
      cancelLabel: opts.cancelLabel || 'انصراف',
      tone: opts.tone || 'danger',
      icon: opts.icon,
      action: opts.action,
    });
  };

  const closeConfirmSheet = () => {
    if (confirmBusy) return;
    setConfirmSheet((prev) => (prev ? { ...prev, open: false } : null));
  };

  const executeConfirmSheet = async () => {
    if (!confirmSheet) return;
    setConfirmBusy(true);
    try {
      await confirmSheet.action();
      setConfirmSheet((prev) => (prev ? { ...prev, open: false } : null));
    } finally {
      setConfirmBusy(false);
    }
  };

  const toggleIdInList = (
    setter: React.Dispatch<React.SetStateAction<number[]>>,
    id: number
  ) => {
    setter((prev) => (prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]));
  };

  const toggleAllIds = (
    setter: React.Dispatch<React.SetStateAction<number[]>>,
    allIds: number[],
    current: number[]
  ) => {
    if (allIds.length === 0) return;
    setter(current.length === allIds.length ? [] : allIds);
  };

  // Question Form Modal
  const [showQuestionModal, setShowQuestionModal] = useState(false);
  const [editingQuestion, setEditingQuestion] = useState<Question | null>(null);
  const [qText, setQText] = useState('');
  const [qType, setQType] = useState<'multiple_choice' | 'true_false'>('multiple_choice');
  const [qOptions, setQOptions] = useState<string[]>(['', '', '', '']);
  const [correctIndex, setCorrectIndex] = useState<number>(0);
  const [qPoints, setQPoints] = useState(10);
  const [qTime, setQTime] = useState(30);
  const [qActive, setQActive] = useState(true);
  const [questionFilter, setQuestionFilter] = useState<'all' | 'active' | 'bank'>('all');
  const [randomPickCount, setRandomPickCount] = useState(10);
  const [questionBusy, setQuestionBusy] = useState(false);

  const [selectedParticipantResult, setSelectedParticipantResult] = useState<any>(null);
  const [showParticipantModal, setShowParticipantModal] = useState(false);
  const [adminClockTick, setAdminClockTick] = useState<number>(Date.now());
  const [liveActionBusy, setLiveActionBusy] = useState(false);

  // Live question respondents & winner reveal modal states
  const [respondents, setRespondents] = useState<LiveQuestionRespondent[]>([]);
  const [respondentFilter, setRespondentFilter] = useState<'all' | 'correct' | 'wrong' | 'eligible'>('all');
  const [respondentsLoading, setRespondentsLoading] = useState(false);
  const [adminWinnerModalOpen, setAdminWinnerModalOpen] = useState(false);
  const lastAdminWinnerKeyRef = useRef<string | null>(null);
  const activeRespondentQuestionIdRef = useRef<number | null>(null);
  const [swapModalOpen, setSwapModalOpen] = useState(false);
  const [swapCandidates, setSwapCandidates] = useState<Question[]>([]);
  const [swapLoading, setSwapLoading] = useState(false);
  const [swapResetAnswers, setSwapResetAnswers] = useState(true);

  const fetchQuestionRespondents = async (questionId: number, silent = false) => {
    if (!silent) setRespondentsLoading(true);
    try {
      const data = await api.getQuestionRespondents(questionId);
      const list = Array.isArray(data)
        ? data
        : Array.isArray(data?.respondents)
          ? data.respondents
          : [];
      setRespondents(list);
      if (data?.stats) {
        setStats((prev: any) => {
          if (!prev?.currentLiveQuestion || prev.currentLiveQuestion.question?.id !== questionId) {
            return prev;
          }
          return {
            ...prev,
            currentLiveQuestion: {
              ...prev.currentLiveQuestion,
              stats: data.stats
            }
          };
        });
      }
    } catch {
      if (!silent) setRespondents([]);
    } finally {
      if (!silent) setRespondentsLoading(false);
    }
  };

  const flashNotice = (success: boolean, text: string) => {
    setAdminNotice({ success, text });
    window.setTimeout(() => {
      setAdminNotice(prev => (prev?.text === text ? null : prev));
    }, 4500);
  };

  const viewParticipantDetails = async (sessionId: number) => {
    try {
      const res = await api.getSessionResult(sessionId);
      setSelectedParticipantResult(res);
      setShowParticipantModal(true);
    } catch {
      flashNotice(false, 'خطا در دریافت جزئیات پاسخ‌های شرکت‌کننده.');
    }
  };

  useEffect(() => {
    if (isAdminLoggedIn) {
      loadAdminData();
    }

    const handleRefresh = () => {
      if (isAdminLoggedIn) loadAdminData();
    };

    const handleLiveStats = (data: { question_id: number; stats: any }) => {
      setStats((prev: any) => {
        if (!prev) return prev;
        const nextOnline =
          typeof data.stats?.connected_count === 'number'
            ? data.stats.connected_count
            : prev.onlineCount;
        if (!prev.currentLiveQuestion || prev.currentLiveQuestion.question?.id !== data.question_id) {
          return { ...prev, onlineCount: nextOnline };
        }
        return {
          ...prev,
          onlineCount: nextOnline,
          currentLiveQuestion: {
            ...prev.currentLiveQuestion,
            stats: data.stats
          }
        };
      });
      if (isAdminLoggedIn && activeTab === 'dashboard' && data?.question_id) {
        activeRespondentQuestionIdRef.current = data.question_id;
        void fetchQuestionRespondents(data.question_id, true);
      }
    };

    const handleOnlineCount = (data: { online_count: number }) => {
      if (typeof data?.online_count !== 'number') return;
      setStats((prev: any) => {
        if (!prev) return prev;
        return {
          ...prev,
          onlineCount: data.online_count,
          currentLiveQuestion: prev.currentLiveQuestion
            ? {
                ...prev.currentLiveQuestion,
                stats: {
                  ...prev.currentLiveQuestion.stats,
                  connected_count: data.online_count
                }
              }
            : prev.currentLiveQuestion
        };
      });
    };

    socket.on('competition_status_changed', handleRefresh);
    socket.on('draw_status_changed', handleRefresh);
    socket.on('live_question_state', handleRefresh);
    socket.on('live_question_draw_roll', handleRefresh);
    socket.on('winner_selected', handleRefresh);
    socket.on('live_question_stats', handleLiveStats);
    socket.on('online_count_updated', handleOnlineCount);

    return () => {
      socket.off('competition_status_changed', handleRefresh);
      socket.off('draw_status_changed', handleRefresh);
      socket.off('live_question_state', handleRefresh);
      socket.off('live_question_draw_roll', handleRefresh);
      socket.off('winner_selected', handleRefresh);
      socket.off('live_question_stats', handleLiveStats);
      socket.off('online_count_updated', handleOnlineCount);
    };
  }, [isAdminLoggedIn, activeTab]);

  useEffect(() => {
    if (!isAdminLoggedIn || activeTab !== 'dashboard') return;
    if (settings?.competition_status !== 'running') return;
    const t = window.setInterval(() => setAdminClockTick(Date.now()), 500);
    return () => window.clearInterval(t);
  }, [isAdminLoggedIn, activeTab, settings?.competition_status]);

  // Keep live question respondents synchronized and auto-open winner reveal modal once per draw
  useEffect(() => {
    const lq = stats?.currentLiveQuestion;
    const qId = lq?.question?.id ?? null;
    const phase = lq?.phase;

    if (!isAdminLoggedIn || activeTab !== 'dashboard' || !qId) {
      return;
    }

    if (phase === 'ready' || phase === 'waiting') {
      if (activeRespondentQuestionIdRef.current !== null) {
        activeRespondentQuestionIdRef.current = null;
        setRespondents([]);
        setRespondentFilter('all');
      }
    } else if (phase === 'answering' || phase === 'review' || phase === 'drawing' || phase === 'drawn') {
      const changedQuestion = activeRespondentQuestionIdRef.current !== qId;
      activeRespondentQuestionIdRef.current = qId;
      if (changedQuestion) {
        setRespondentFilter('all');
        void fetchQuestionRespondents(qId, false);
      } else if (phase === 'review' || phase === 'drawn') {
        void fetchQuestionRespondents(qId, true);
      }
    }

    if (phase === 'drawn' && lq?.winner) {
      const key = `${lq.question?.id ?? lq.index}-${lq.winner.mobile}-${lq.winner.prize_title ?? ''}`;
      if (lastAdminWinnerKeyRef.current !== key) {
        lastAdminWinnerKeyRef.current = key;
        setAdminWinnerModalOpen(true);
      }
    } else if (phase !== 'drawn') {
      setAdminWinnerModalOpen(false);
    }
  }, [
    isAdminLoggedIn,
    activeTab,
    stats?.currentLiveQuestion?.question?.id,
    stats?.currentLiveQuestion?.phase,
    stats?.currentLiveQuestion?.winner?.mobile
  ]);

  const loadAdminData = async () => {
    try {
      const st = await api.getSettings();
      setSettings(prev => (activeTab === 'settings' && prev ? prev : st));

      if (activeTab === 'dashboard') {
        const s = await api.getAdminStats();
        setStats(s);
      } else if (activeTab === 'registrants') {
        const regs = await api.getRegistrants();
        setRegistrants(regs);
      } else if (activeTab === 'questions') {
        const qs = await api.getQuestions();
        setQuestions(qs);
      } else if (activeTab === 'participants') {
        const parts = await api.getParticipants();
        setParticipants(parts);
      } else if (activeTab === 'draw') {
        const ws = await api.getWinners();
        setWinners(ws);
      } else if (activeTab === 'logs') {
        await fetchAuditLogs(auditLogQuery, auditLogActionFilter);
      }
    } catch (err) {
      console.error('Error loading admin data:', err);
    }
  };

  const fetchAuditLogs = async (q = auditLogQuery, action = auditLogActionFilter) => {
    setAuditLogsLoading(true);
    try {
      const res = await api.getAuditLogs({
        q: q.trim() || undefined,
        action: action !== 'ALL' ? action : undefined,
        limit: 500
      });
      setAuditLogs(res.logs || []);
      setAuditLogTotal(res.total || 0);
      setAuditLogActions(res.actions || []);
    } catch {
      flashNotice(false, 'خطا در دریافت لاگ رویدادها.');
    } finally {
      setAuditLogsLoading(false);
    }
  };

  const handleExportLogs = () => {
    const headers = ['شناسه', 'زمان', 'نوع رویداد', 'کد رویداد', 'جزئیات'];
    const rows = auditLogs.map((l) => [
      l.id,
      l.timestamp ? new Date(l.timestamp).toLocaleString('fa-IR') : '',
      LOG_ACTION_LABELS[l.action] || l.action,
      l.action,
      l.details || ''
    ]);
    exportCsv(`cyber_event_logs_${new Date().toISOString().slice(0, 10)}.csv`, headers, rows);
  };

  const handleClearLogs = async () => {
    try {
      const res = await api.clearAuditLogs();
      setSelectedLogs([]);
      flashNotice(true, `${res.cleared} رکورد لاگ پاک‌سازی شد.`);
      await fetchAuditLogs('', 'ALL');
      setAuditLogQuery('');
      setAuditLogActionFilter('ALL');
    } catch {
      flashNotice(false, 'خطا در پاک‌سازی لاگ رویدادها.');
    }
  };

  const requestDeleteSelectedLogs = () => {
    if (selectedLogs.length === 0) return;
    requestConfirm({
      title: `حذف ${selectedLogs.length} لاگ انتخاب‌شده`,
      description: 'آیا از حذف رکوردهای انتخاب‌شده در لاگ رویدادها اطمینان دارید؟ این عملیات قابل بازگشت نیست.',
      confirmLabel: 'حذف انتخاب‌شده‌ها',
      tone: 'danger',
      action: async () => {
        const res = await api.bulkDeleteAuditLogs({ ids: selectedLogs });
        setSelectedLogs([]);
        flashNotice(true, `${res.deleted} رکورد لاگ حذف شد.`);
        await fetchAuditLogs(auditLogQuery, auditLogActionFilter);
      }
    });
  };

  const requestClearAllLogs = () => {
    requestConfirm({
      title: 'پاک‌سازی کامل لاگ رویدادها',
      description: `آیا از حذف تمام ${auditLogTotal} رکورد لاگ ثبت‌شده اطمینان دارید؟`,
      confirmLabel: 'پاک‌سازی همه',
      tone: 'danger',
      action: handleClearLogs
    });
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError(null);
    try {
      const res = await api.adminLogin({ username, password });
      if (res.success && res.token) {
        setPassword('');
        onAdminLoginSuccess(res.token);
      }
    } catch (err: any) {
      setLoginError(err.response?.data?.error || 'نام کاربری یا رمز عبور اشتباه است.');
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!settings) return;
    setSettingsMsg(null);
    try {
      await api.updateSettings(settings);
      setSettingsMsg({ success: true, text: 'تمام تنظیمات با موفقیت ذخیره و به‌صورت زنده اعمال شد.' });
    } catch (err: any) {
      setSettingsMsg({ success: false, text: err.response?.data?.error || 'خطا در ذخیره تنظیمات. لطفاً دوباره تلاش کنید.' });
    }
  };

  const handleLogoFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !settings) return;

    const allowedTypes = ['image/png', 'image/jpeg', 'image/jpg', 'image/webp', 'image/gif'];
    if (!allowedTypes.includes(file.type)) {
      setSettingsMsg({ success: false, text: 'برای امنیت سایت، فقط فایل‌های تصویری PNG، JPG، WebP یا GIF مجاز هستند.' });
      e.target.value = '';
      return;
    }

    if (file.size > 2 * 1024 * 1024) {
      setSettingsMsg({ success: false, text: 'حجم تصویر نباید بیشتر از ۲ مگابایت باشد.' });
      e.target.value = '';
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string' && safeImageUrl(reader.result)) {
        setSettings({ ...settings, header_logo_url: reader.result });
        setSettingsMsg({ success: true, text: 'تصویر لوگو بارگذاری شد. برای اعمال نهایی، دکمه «ذخیره تنظیمات» را بزنید.' });
      } else {
        setSettingsMsg({ success: false, text: 'فرمت تصویر انتخاب‌شده مجاز نیست.' });
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleBackupFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setBackupMsg(null);
    setPendingBackupPayload(null);
    setBackupPreviewCounts(null);

    if (!file.name.toLowerCase().endsWith('.json')) {
      setBackupMsg({ success: false, text: 'لطفاً یک فایل پشتیبان با پسوند JSON انتخاب کنید.' });
      e.target.value = '';
      return;
    }

    if (file.size > 20 * 1024 * 1024) {
      setBackupMsg({ success: false, text: 'حجم فایل پشتیبان نباید بیشتر از ۲۰ مگابایت باشد.' });
      e.target.value = '';
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result || ''));
        const src = parsed?.data && typeof parsed.data === 'object' ? parsed.data : parsed;
        if (!src || typeof src !== 'object' || Array.isArray(src)) {
          throw new Error('invalid');
        }
        const hasKeys = ['settings', 'registrants', 'questions', 'competition_sessions', 'winners', 'admin_users']
          .some((k) => k in src);
        if (!hasKeys) {
          throw new Error('missing-keys');
        }
        setBackupFileName(file.name);
        setPendingBackupPayload(parsed);
        setBackupPreviewCounts({
          registrants: Array.isArray(src.registrants) ? src.registrants.length : 0,
          questions: Array.isArray(src.questions) ? src.questions.length : 0,
          sessions: Array.isArray(src.competition_sessions) ? src.competition_sessions.length : 0,
          winners: Array.isArray(src.winners) ? src.winners.length : 0,
          logs: Array.isArray(src.audit_logs) ? src.audit_logs.length : 0,
        });
      } catch {
        setBackupMsg({ success: false, text: 'ساختار فایل پشتیبان معتبر نیست. لطفاً فایل خروجی‌شده از همین سامانه را انتخاب کنید.' });
      }
    };
    reader.readAsText(file, 'utf-8');
    e.target.value = '';
  };

  const handleConfirmImportBackup = async () => {
    if (!pendingBackupPayload) return;
    setBackupImporting(true);
    setBackupMsg(null);
    try {
      const res = await api.importBackup(pendingBackupPayload);
      if (res.token) {
        setAdminAuthToken(res.token);
      }
      setBackupMsg({
        success: true,
        text: `بازیابی با موفقیت انجام شد (${res.counts.registrants} ثبت‌نام، ${res.counts.questions} سوال، ${res.counts.sessions} شرکت‌کننده، ${res.counts.winners} برنده).`
      });
      setPendingBackupPayload(null);
      setBackupPreviewCounts(null);
      setBackupFileName(null);
      loadAdminData();
    } catch (err: any) {
      setBackupMsg({
        success: false,
        text: err.response?.data?.error || 'خطا در بازیابی فایل پشتیبان.'
      });
    } finally {
      setBackupImporting(false);
    }
  };

  const handleDownloadBackup = async () => {
    setBackupDownloading(true);
    setBackupMsg(null);
    try {
      await api.downloadBackup();
    } catch (err: any) {
      setBackupMsg({
        success: false,
        text: err.response?.data?.error || 'خطا در دانلود فایل پشتیبان.'
      });
    } finally {
      setBackupDownloading(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPassMsg(null);
    if (newPass.length < 8) {
      setPassMsg({ success: false, text: 'رمز عبور جدید باید حداقل ۸ کاراکتر باشد.' });
      return;
    }
    try {
      const res = await api.changeAdminPassword(currentPass, newPass);
      if (res.success) {
        if (res.token) {
          setAdminAuthToken(res.token);
        }
        setPassMsg({ success: true, text: 'رمز عبور با موفقیت تغییر یافت و سایر نشست‌ها بسته شدند.' });
        setCurrentPass('');
        setNewPass('');
      }
    } catch (err: any) {
      setPassMsg({ success: false, text: err.response?.data?.error || 'خطا در تغییر رمز عبور.' });
    }
  };

  const handleDeleteRegistrant = (reg: Registrant) => {
    requestConfirm({
      title: 'حذف ثبت‌نام‌کننده',
      description: `آیا از حذف «${reg.first_name} ${reg.last_name}» و تمام نتایج مسابقه و برنده شدن احتمالی او اطمینان دارید؟`,
      confirmLabel: 'بله، حذف شود',
      tone: 'danger',
      action: async () => {
        await api.deleteRegistrant(reg.id);
        setSelectedRegistrants((prev) => prev.filter((id) => id !== reg.id));
        flashNotice(true, 'ثبت‌نام موردنظر با موفقیت حذف شد.');
        await loadAdminData();
      }
    });
  };

  const requestDeleteSelectedRegistrants = () => {
    if (selectedRegistrants.length === 0) return;
    requestConfirm({
      title: `حذف ${selectedRegistrants.length} ثبت‌نام‌کننده انتخاب‌شده`,
      description: 'تمام کاربران انتخاب‌شده همراه با نتایج مسابقه و رکورد برنده‌شدن آن‌ها حذف می‌شوند. ادامه می‌دهید؟',
      confirmLabel: 'حذف انتخاب‌شده‌ها',
      tone: 'danger',
      action: async () => {
        const res = await api.bulkDeleteRegistrants({ ids: selectedRegistrants });
        setSelectedRegistrants([]);
        flashNotice(true, `${res.deleted} ثبت‌نام‌کننده حذف شدند.`);
        await loadAdminData();
      }
    });
  };

  const requestDeleteAllRegistrants = () => {
    requestConfirm({
      title: 'حذف کلی تمام ثبت‌نام‌ها',
      description: `هشدار: تمام ${registrants.length} ثبت‌نام‌کننده همراه با نتایج مسابقه و برندگان پاک خواهند شد. آیا کاملاً مطمئن هستید؟`,
      confirmLabel: 'بله، حذف همه',
      tone: 'danger',
      action: async () => {
        const res = await api.bulkDeleteRegistrants({ all: true });
        setSelectedRegistrants([]);
        flashNotice(true, `تمام ثبت‌نام‌ها (${res.deleted} مورد) حذف شدند.`);
        await loadAdminData();
      }
    });
  };

  const handleCreateFakeUsers = async (payload: {
    mode: 'single' | 'bulk';
    first_name?: string;
    last_name?: string;
    mobile?: string;
    national_id?: string;
    national_id_mode?: 'empty' | 'fake' | 'custom';
    organization?: string;
    present?: boolean;
    count?: number;
  }) => {
    setFakeSubmitting(true);
    try {
      const res = await api.createFakeRegistrants(payload);
      setFakeModalOpen(false);
      flashNotice(true, `${res.created_count} کاربر تستی با موفقیت ساخته شد.`);
      await loadAdminData();
    } finally {
      setFakeSubmitting(false);
    }
  };

  const requestDeleteAllFakeUsers = () => {
    const fakeCount = registrants.filter((r) => r.is_fake === 1).length;
    if (fakeCount === 0) return;
    requestConfirm({
      title: 'حذف همه کاربران تستی',
      description: `فقط ${fakeCount} کاربر تستی (همراه با نتایج و جوایز تستی آن‌ها) حذف می‌شوند. هیچ‌کدام از کاربران واقعی تغییری نمی‌کنند.`,
      confirmLabel: 'حذف کاربران تستی',
      tone: 'danger',
      action: async () => {
        const res = await api.deleteAllFakeRegistrants();
        setSelectedRegistrants([]);
        if (detailRegistrantId && registrants.find((r) => r.id === detailRegistrantId)?.is_fake === 1) {
          setDetailRegistrantId(null);
        }
        flashNotice(true, `${res.deleted} کاربر تستی حذف شدند.`);
        await loadAdminData();
      }
    });
  };

  const handleDeleteParticipant = (p: CompetitionSession) => {
    requestConfirm({
      title: 'حذف شرکت‌کننده مسابقه',
      description: `آیا از حذف نتیجه آزمون «${p.first_name} ${p.last_name}» اطمینان دارید؟ اطلاعات ثبت‌نام کاربر باقی می‌ماند.`,
      confirmLabel: 'بله، حذف شود',
      tone: 'danger',
      action: async () => {
        await api.deleteParticipant(p.id);
        setSelectedParticipants((prev) => prev.filter((id) => id !== p.id));
        flashNotice(true, 'رکورد شرکت‌کننده با موفقیت حذف شد.');
        await loadAdminData();
      }
    });
  };

  const requestDeleteSelectedParticipants = () => {
    if (selectedParticipants.length === 0) return;
    requestConfirm({
      title: `حذف ${selectedParticipants.length} شرکت‌کننده انتخاب‌شده`,
      description: 'نتایج مسابقه و پاسخ‌های افراد انتخاب‌شده حذف می‌شود (ثبت‌نام اصلی آن‌ها باقی می‌ماند).',
      confirmLabel: 'حذف انتخاب‌شده‌ها',
      tone: 'danger',
      action: async () => {
        const res = await api.bulkDeleteParticipants({ ids: selectedParticipants });
        setSelectedParticipants([]);
        flashNotice(true, `${res.deleted} شرکت‌کننده حذف شدند.`);
        await loadAdminData();
      }
    });
  };

  const requestDeleteAllParticipants = () => {
    requestConfirm({
      title: 'حذف کلی نتایج شرکت‌کنندگان',
      description: `تمام ${participants.length} نتیجه مسابقه و پاسخ‌ها حذف می‌شوند (ثبت‌نام‌کنندگان اصلی حفظ می‌شوند). ادامه می‌دهید؟`,
      confirmLabel: 'بله، حذف همه',
      tone: 'danger',
      action: async () => {
        const res = await api.bulkDeleteParticipants({ all: true });
        setSelectedParticipants([]);
        flashNotice(true, `تمام نتایج مسابقه (${res.deleted} مورد) حذف شدند.`);
        await loadAdminData();
      }
    });
  };

  const handleDeleteWinner = (w: Winner) => {
    requestConfirm({
      title: 'حذف برنده قرعه‌کشی',
      description: `آیا از حذف «${w.first_name} ${w.last_name}» (${formatWinnerBadge(w, settings?.winner_rank_label)}) از لیست برندگان اطمینان دارید؟`,
      confirmLabel: 'بله، حذف شود',
      tone: 'danger',
      action: async () => {
        await api.deleteWinner(w.id);
        setSelectedWinners((prev) => prev.filter((id) => id !== w.id));
        flashNotice(true, 'برنده موردنظر حذف شد.');
        await loadAdminData();
      }
    });
  };

  const requestDeleteSelectedWinners = () => {
    if (selectedWinners.length === 0) return;
    requestConfirm({
      title: `حذف ${selectedWinners.length} برنده انتخاب‌شده`,
      description: 'برندگان انتخاب‌شده از لیست حذف می‌شوند و ترتیب باقی‌مانده‌ها به‌صورت خودکار مرتب می‌شود.',
      confirmLabel: 'حذف انتخاب‌شده‌ها',
      tone: 'danger',
      action: async () => {
        const res = await api.bulkDeleteWinners({ ids: selectedWinners });
        setSelectedWinners([]);
        flashNotice(true, `${res.deleted} برنده حذف شدند.`);
        await loadAdminData();
      }
    });
  };

  const requestDeleteAllWinners = () => {
    requestConfirm({
      title: 'حذف کلی تمام برندگان',
      description: `آیا از پاک کردن تمام ${winners.length} برنده از لیست قرعه‌کشی اطمینان دارید؟`,
      confirmLabel: 'بله، حذف همه',
      tone: 'danger',
      action: async () => {
        const res = await api.bulkDeleteWinners({ all: true });
        setSelectedWinners([]);
        flashNotice(true, `تمام برندگان (${res.deleted} مورد) حذف شدند.`);
        await loadAdminData();
      }
    });
  };

  const handleTogglePresent = async (id: number, current: number) => {
    await api.togglePresent(id, current !== 1);
    loadAdminData();
  };

  const handleExportRegistrants = () => {
    const headers = ['شناسه', 'نام', 'نام خانوادگی', 'موبایل', 'کد ملی', 'سازمان', 'کد بلیت', 'تاریخ ثبت‌نام', 'حضور'];
    const rows = registrants.map((r) => [
      r.id,
      r.first_name,
      r.last_name,
      r.mobile,
      r.national_id,
      r.organization || '',
      r.token,
      r.registered_at,
      r.present === 1 ? 'حاضر' : 'ثبت‌نام‌شده'
    ]);
    exportCsv(`cyber_event_registrants_${new Date().toISOString().slice(0, 10)}.csv`, headers, rows);
  };

  const handleExportQuestions = () => {
    const headers = ['شناسه', 'متن سوال', 'نوع', 'گزینه ۱', 'گزینه ۲', 'گزینه ۳', 'گزینه ۴', 'پاسخ صحیح', 'امتیاز', 'زمان (ثانیه)', 'ترتیب', 'فعال'];
    const rows = questions.map((q) => {
      const opts = Array.isArray(q.options) ? q.options : [];
      return [
        q.id,
        q.text,
        q.type === 'true_false' ? 'بله / خیر' : 'چهارگزینه‌ای',
        opts[0] || '',
        opts[1] || '',
        opts[2] || '',
        opts[3] || '',
        q.correct_answer || '',
        q.points,
        q.time_limit,
        q.order_index,
        q.active === 1 ? 'فعال' : 'غیرفعال'
      ];
    });
    exportCsv(`cyber_event_questions_${new Date().toISOString().slice(0, 10)}.csv`, headers, rows);
  };

  const handleExportParticipants = () => {
    const headers = ['شناسه', 'نام', 'نام خانوادگی', 'موبایل', 'کد ملی', 'امتیاز', 'پاسخ صحیح', 'پاسخ غلط', 'وضعیت', 'شروع', 'پایان'];
    const rows = participants.map((p) => [
      p.id,
      p.first_name || '',
      p.last_name || '',
      p.mobile || '',
      p.national_id || '',
      p.score,
      p.correct_count,
      p.incorrect_count,
      p.status === 'finished' ? 'پایان‌یافته' : p.status === 'in_progress' ? 'در حال آزمون' : 'در انتظار',
      p.started_at || '',
      p.finished_at || ''
    ]);
    exportCsv(`cyber_event_participants_${new Date().toISOString().slice(0, 10)}.csv`, headers, rows);
  };

  const handleExportWinners = () => {
    const labelHead = (settings?.winner_rank_label || '').trim() || 'سوال';
    const headers = [labelHead, 'نام', 'نام خانوادگی', 'موبایل', 'کد ملی', 'سازمان', 'عنوان جایزه', 'تاریخ قرعه‌کشی'];
    const rows = winners.map((w) => [
      formatWinnerBadge(w, settings?.winner_rank_label),
      w.first_name || '',
      w.last_name || '',
      w.mobile || '',
      w.national_id || '',
      w.organization || '',
      w.prize_title || '',
      w.drawn_at || ''
    ]);
    exportCsv(`cyber_event_winners_${new Date().toISOString().slice(0, 10)}.csv`, headers, rows);
  };

  const handleSectionImport = async (
    section: 'registrants' | 'questions' | 'participants' | 'winners',
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setSectionImporting(section);
    try {
      const records = await parseTableFile(file);
      if (section === 'registrants') {
        const mapped = mapRegistrantRows(records);
        const preview = await api.previewImportRegistrants(mapped);
        setImportPreviewState({ filename: file.name, rows: mapped, preview });
        return;
      } else if (section === 'questions') {
        const res = await api.importQuestions(mapQuestionRows(records));
        const errHint = res.errors?.[0] ? ` (${res.errors[0]})` : '';
        flashNotice(
          res.added > 0 || res.updated > 0,
          `ایمپورت سوالات: ${res.added} جدید، ${res.updated} بروزرسانی، ${res.skipped} رد شده${errHint}`
        );
      } else if (section === 'participants') {
        const res = await api.importParticipants(mapParticipantRows(records));
        const errHint = res.errors?.[0] ? ` (${res.errors[0]})` : '';
        flashNotice(
          res.added > 0 || res.updated > 0,
          `ایمپورت نتایج مسابقه: ${res.added} جدید، ${res.updated} بروزرسانی، ${res.skipped} رد شده${errHint}`
        );
      } else if (section === 'winners') {
        const res = await api.importWinners(mapWinnerRows(records));
        const errHint = res.errors?.[0] ? ` (${res.errors[0]})` : '';
        flashNotice(
          res.added > 0,
          `ایمپورت برندگان: ${res.added} جدید، ${res.skipped} رد شده${errHint}`
        );
      }
      await loadAdminData();
    } catch (err: any) {
      flashNotice(false, err?.response?.data?.error || err?.message || 'خطا در خواندن یا ایمپورت فایل.');
    } finally {
      setSectionImporting(null);
    }
  };

  const handleConfirmRegistrantImport = async (
    resolutions: Record<string, DuplicateAction>,
    defaultAction: DuplicateAction
  ) => {
    if (!importPreviewState) return;
    setImportSubmitting(true);
    try {
      const res = await api.importRegistrants(importPreviewState.rows, {
        resolutions,
        default_duplicate_action: defaultAction
      });
      const parts: string[] = [`${res.added} جدید`];
      if ((res.merged || 0) > 0) parts.push(`${res.merged} ادغام هوشمند`);
      if ((res.replaced || 0) > 0) parts.push(`${res.replaced} جایگزین`);
      if ((res.kept_existing || 0) > 0) parts.push(`${res.kept_existing} حفظ قبلی`);
      if (res.skipped > 0) parts.push(`${res.skipped} رد شده`);
      const errHint = res.errors?.[0] ? ` (${res.errors[0]})` : '';
      flashNotice(
        res.added > 0 || res.updated > 0 || (res.kept_existing || 0) > 0,
        `ایمپورت ثبت‌نام‌ها انجام شد: ${parts.join('، ')}${errHint}`
      );
      setImportPreviewState(null);
      await loadAdminData();
    } catch (err: any) {
      flashNotice(false, err?.response?.data?.error || err?.message || 'خطا در ثبت ایمپورت.');
    } finally {
      setImportSubmitting(false);
    }
  };

  const handleSaveQuestion = async (e: React.FormEvent) => {
    e.preventDefault();
    const opts = qType === 'true_false' ? ['صحیح', 'غلط'] : qOptions;
    const correctAns = opts[correctIndex] || opts[0];

    const data = {
      id: editingQuestion?.id,
      text: qText,
      type: qType,
      options: opts,
      correct_answer: correctAns,
      points: qPoints,
      time_limit: qTime,
      order_index: editingQuestion?.order_index || questions.length + 1,
      active: qActive ? 1 : 0
    };

    await api.saveQuestion(data, !!editingQuestion);
    setShowQuestionModal(false);
    setEditingQuestion(null);
    flashNotice(true, editingQuestion ? 'سوال با موفقیت ویرایش شد.' : 'سوال جدید اضافه شد.');
    loadAdminData();
  };

  const openEditQuestion = (q: Question) => {
    setEditingQuestion(q);
    setQText(q.text);
    setQType(q.type);
    const opts = q.options || ['', '', '', ''];
    setQOptions(opts);
    const cIdx = opts.indexOf(q.correct_answer || '');
    setCorrectIndex(cIdx >= 0 ? cIdx : 0);
    setQPoints(q.points);
    setQTime(q.time_limit);
    setQActive(q.active === 1);
    setShowQuestionModal(true);
  };

  const openNewQuestion = () => {
    setEditingQuestion(null);
    setQText('');
    setQType('multiple_choice');
    setQOptions(['', '', '', '']);
    setCorrectIndex(0);
    setQPoints(10);
    setQTime(30);
    setQActive(true);
    setShowQuestionModal(true);
  };

  const handleToggleQuestionActive = async (q: Question) => {
    setQuestionBusy(true);
    try {
      const nextActive = q.active === 1 ? 0 : 1;
      await api.saveQuestion({ id: q.id, active: nextActive }, true);
      flashNotice(
        true,
        nextActive === 1
          ? 'سوال به لیست مسابقه فعال اضافه شد.'
          : 'سوال به بانک سوالات منتقل شد (از مسابقه فعلی خارج شد).'
      );
      await loadAdminData();
    } catch (err: any) {
      flashNotice(false, err?.response?.data?.error || 'خطا در تغییر وضعیت سوال.');
    } finally {
      setQuestionBusy(false);
    }
  };

  const handleBulkToggleQuestionsActive = async (active: boolean) => {
    if (selectedQuestions.length === 0) return;
    setQuestionBusy(true);
    try {
      const res = await api.bulkSetQuestionsActive(selectedQuestions, active);
      setSelectedQuestions([]);
      flashNotice(
        true,
        `${res.updated} سوال ${active ? 'برای مسابقه فعال شد' : 'به بانک منتقل شد'} (${res.active_count} سوال فعال از ${res.total_count}).`
      );
      await loadAdminData();
    } catch (err: any) {
      flashNotice(false, err?.response?.data?.error || 'خطا در تغییر گروهی وضعیت سوالات.');
    } finally {
      setQuestionBusy(false);
    }
  };

  const handleSelectRandomQuestions = async () => {
    if (questions.length === 0) return;
    setQuestionBusy(true);
    try {
      const desired = Math.min(questions.length, Math.max(1, Number(randomPickCount) || 10));
      const res = await api.selectRandomQuestions(desired);
      setSelectedQuestions([]);
      flashNotice(
        true,
        `${res.active_count} سوال به‌صورت تصادفی از مجموع ${res.total_count} سوال بانک برای مسابقه انتخاب شد.`
      );
      await loadAdminData();
    } catch (err: any) {
      flashNotice(false, err?.response?.data?.error || 'خطا در انتخاب تصادفی سوالات.');
    } finally {
      setQuestionBusy(false);
    }
  };

  const requestResetDefaultQuestions = () => {
    requestConfirm({
      title: 'بارگذاری ۱۰ سوال استاندارد همایش',
      description: 'تمام سوالات فعلی بانک جایگزین ۱۰ سوال تخصصی و استاندارد همایش امنیت سایبری می‌شوند. آیا ادامه می‌دهید؟',
      confirmLabel: 'بارگذاری سوالات',
      tone: 'danger',
      action: async () => {
        setQuestionBusy(true);
        try {
          const res = await api.resetDefaultQuestions();
          setSelectedQuestions([]);
          flashNotice(true, `${res.total_count} سوال استاندارد همایش با موفقیت بارگذاری و فعال شدند.`);
          await loadAdminData();
        } finally {
          setQuestionBusy(false);
        }
      }
    });
  };

  const handleDeleteQuestion = (q: Question) => {
    requestConfirm({
      title: 'حذف سوال مسابقه',
      description: 'آیا از حذف این سوال و پاسخ‌های ثبت‌شده برای آن اطمینان دارید؟',
      confirmLabel: 'بله، حذف شود',
      tone: 'danger',
      action: async () => {
        await api.deleteQuestion(q.id);
        setSelectedQuestions((prev) => prev.filter((id) => id !== q.id));
        flashNotice(true, 'سوال با موفقیت حذف شد.');
        await loadAdminData();
      }
    });
  };

  const requestDeleteSelectedQuestions = () => {
    if (selectedQuestions.length === 0) return;
    requestConfirm({
      title: `حذف ${selectedQuestions.length} سوال انتخاب‌شده`,
      description: 'سوالات انتخاب‌شده و پاسخ‌های ثبت‌شده برای آن‌ها حذف خواهند شد.',
      confirmLabel: 'حذف انتخاب‌شده‌ها',
      tone: 'danger',
      action: async () => {
        const res = await api.bulkDeleteQuestions({ ids: selectedQuestions });
        setSelectedQuestions([]);
        flashNotice(true, `${res.deleted} سوال حذف شدند.`);
        await loadAdminData();
      }
    });
  };

  const requestDeleteAllQuestions = () => {
    requestConfirm({
      title: 'حذف کلی تمام سوالات',
      description: `آیا از حذف تمام ${questions.length} سوال مسابقه اطمینان دارید؟`,
      confirmLabel: 'بله، حذف همه',
      tone: 'danger',
      action: async () => {
        const res = await api.bulkDeleteQuestions({ all: true });
        setSelectedQuestions([]);
        flashNotice(true, `تمام سوالات (${res.deleted} مورد) حذف شدند.`);
        await loadAdminData();
      }
    });
  };

  const handleStartCompetition = async () => {
    setLiveActionBusy(true);
    lastAdminWinnerKeyRef.current = null;
    setAdminWinnerModalOpen(false);
    setRespondents([]);
    try {
      const res = await api.startCompetition();
      if (res.success) {
        flashNotice(
          true,
          settings?.competition_mode === 'live_question_draw'
            ? 'اتاق انتظار سوال ۱ فعال شد؛ هر زمان آماده بودید روی «شروع و نمایش سوال» بزنید.'
            : (res.message || 'مسابقه آنلاین با موفقیت آغاز شد.')
        );
        await loadAdminData();
      }
    } catch (err: any) {
      flashNotice(false, err.response?.data?.error || 'خطا در شروع مسابقه.');
    } finally {
      setLiveActionBusy(false);
    }
  };

  const handleLaunchCurrentQuestion = async () => {
    setLiveActionBusy(true);
    try {
      const res = await api.launchLiveQuestion();
      if (res.success) {
        flashNotice(true, 'سوال برای تمام شرکت‌کنندگان نمایش داده شد و تایمر آغاز گردید.');
        await loadAdminData();
      }
    } catch (err: any) {
      flashNotice(false, err.response?.data?.error || 'خطا در نمایش و شروع سوال.');
    } finally {
      setLiveActionBusy(false);
    }
  };

  const handleNextQuestion = async () => {
    setLiveActionBusy(true);
    setAdminWinnerModalOpen(false);
    try {
      const res = await api.nextCompetitionQuestion();
      if (res.success) {
        flashNotice(
          true,
          res.finished
            ? 'تمام سوالات به پایان رسید و مسابقه خاتمه یافت.'
            : 'اتاق انتظار سوال بعدی فعال شد؛ برای نمایش سوال و شروع تایمر روی «شروع و نمایش سوال» بزنید.'
        );
        await loadAdminData();
      }
    } catch (err: any) {
      flashNotice(false, err.response?.data?.error || 'خطا در رفتن به سوال بعدی.');
    } finally {
      setLiveActionBusy(false);
    }
  };

  const handleCloseCurrentQuestion = async () => {
    setLiveActionBusy(true);
    try {
      const res = await api.closeCurrentQuestion();
      if (res.success) {
        flashNotice(true, 'زمان سوال بسته شد؛ حالا می‌توانید قرعه‌کشی این سوال را آغاز کنید.');
        await loadAdminData();
      }
    } catch (err: any) {
      flashNotice(false, err.response?.data?.error || 'خطا در بستن زمان سوال.');
    } finally {
      setLiveActionBusy(false);
    }
  };

  const handleDrawCurrentQuestion = async () => {
    setLiveActionBusy(true);
    try {
      const res = await api.drawCurrentQuestionWinner();
      if (res.success) {
        if (res.rolling) {
          flashNotice(true, 'گردونه قرعه‌کشی برای تمام کاربران آغاز شد...');
        } else if (res.noEligible) {
          flashNotice(false, 'هیچ پاسخ‌دهنده صحیح واجد شرایطی برای قرعه‌کشی این سوال وجود نداشت.');
        } else if (res.winner) {
          flashNotice(true, `برنده این سوال: ${res.winner.first_name} ${res.winner.last_name}`);
        }
        await loadAdminData();
      }
    } catch (err: any) {
      flashNotice(false, err.response?.data?.error || 'خطا در قرعه‌کشی این سوال.');
    } finally {
      setLiveActionBusy(false);
    }
  };

  const handleRetryCurrentQuestion = async () => {
    setLiveActionBusy(true);
    setRespondents([]);
    lastAdminWinnerKeyRef.current = null;
    try {
      const res = await api.retryLiveQuestion();
      if (res.success) {
        flashNotice(true, 'پاسخ‌های قبلی این سوال پاک شد و همه کاربران به اتاق انتظار تکرار سوال منتقل شدند.');
        await loadAdminData();
      }
    } catch (err: any) {
      flashNotice(false, err.response?.data?.error || 'خطا در تکرار سوال.');
    } finally {
      setLiveActionBusy(false);
    }
  };

  const openSwapQuestionModal = async () => {
    setSwapModalOpen(true);
    setSwapLoading(true);
    setSwapResetAnswers(true);
    try {
      const list = await api.getQuestions();
      const currentId = stats?.currentLiveQuestion?.question?.id;
      const others = (Array.isArray(list) ? list : []).filter(
        (q: Question) => q.active === 1 && q.id !== currentId
      );
      setSwapCandidates(others);
    } catch {
      setSwapCandidates([]);
      flashNotice(false, 'خطا در دریافت لیست سوالات جایگزین.');
    } finally {
      setSwapLoading(false);
    }
  };

  const handleConfirmSwapQuestion = async (targetQuestionId: number) => {
    setLiveActionBusy(true);
    setRespondents([]);
    lastAdminWinnerKeyRef.current = null;
    try {
      const res = await api.swapLiveQuestion(targetQuestionId, swapResetAnswers);
      if (res.success) {
        setSwapModalOpen(false);
        flashNotice(true, 'سوال جایگزین شد و همه کاربران به اتاق انتظار سوال جدید منتقل شدند.');
        await loadAdminData();
      }
    } catch (err: any) {
      flashNotice(false, err.response?.data?.error || 'خطا در تعویض سوال.');
    } finally {
      setLiveActionBusy(false);
    }
  };

  const handleQuickToggleSetting = async (
    key: 'allow_repeat_winners' | 'allow_winners_to_answer',
    checked: boolean
  ) => {
    if (!settings) return;
    const nextVal = checked ? 1 : 0;
    setSettings({ ...settings, [key]: nextVal });
    try {
      await api.updateSettings({ [key]: nextVal });
      flashNotice(
        true,
        key === 'allow_repeat_winners'
          ? checked
            ? 'برنده شدن مجدد برندگان قبلی فعال شد.'
            : 'برنده شدن مجدد برندگان قبلی غیرفعال شد.'
          : checked
            ? 'پاسخ‌دهی برندگان قبلی در سوالات بعدی فعال شد.'
            : 'پاسخ‌دهی برندگان قبلی در سوالات بعدی غیرفعال شد.'
      );
      await loadAdminData();
    } catch (err: any) {
      setSettings({ ...settings, [key]: checked ? 0 : 1 });
      flashNotice(false, err.response?.data?.error || 'خطا در ذخیره تغییر.');
    }
  };

  const handleResetCompetition = async () => {
    setLiveActionBusy(true);
    try {
      const res = await api.resetCompetition();
      if (res.success) {
        flashNotice(true, res.message || 'وضعیت مسابقه به حالت انتظار بازگشت.');
        await loadAdminData();
      }
    } catch (err: any) {
      flashNotice(false, err.response?.data?.error || 'خطا در بازنشانی مسابقه.');
    } finally {
      setLiveActionBusy(false);
    }
  };

  const handleFinishCompetition = async () => {
    setLiveActionBusy(true);
    try {
      const res = await api.finishCompetition();
      if (res.success) {
        flashNotice(true, 'مسابقه آنلاین با موفقیت پایان یافت.');
        await loadAdminData();
      }
    } catch (err: any) {
      flashNotice(false, err.response?.data?.error || 'خطا در پایان مسابقه.');
    } finally {
      setLiveActionBusy(false);
    }
  };

  const formatCountdown = (endsAtIso?: string | null) => {
    if (!endsAtIso) return '00:00';
    const secs = Math.max(0, Math.ceil((Date.parse(endsAtIso) - adminClockTick) / 1000));
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  if (!isAdminLoggedIn) {
    return (
      <div className="flex-grow flex items-center justify-center px-3 sm:px-6 py-12 sm:py-16">
        <div className="w-full max-w-md bg-white/95 dark:bg-[#111629]/92 backdrop-blur-xl rounded-[2rem] sm:rounded-[2.5rem] border border-white dark:border-white/10 shadow-[0_24px_70px_-24px_rgba(15,23,42,0.14)] dark:shadow-[0_28px_80px_-24px_rgba(0,0,0,0.75)] p-7 sm:p-10 transition-colors">
          <div className="w-16 h-16 bg-gradient-to-br from-rose-500/15 to-orange-400/15 text-[#e14974] dark:text-rose-400 rounded-2xl flex items-center justify-center mx-auto mb-6">
            <SolarIcon name="shield" className="w-8 h-8" />
          </div>
          <h2 className="text-2xl font-black text-slate-900 dark:text-white text-center mb-2">
            ورود به پنل مدیریت
          </h2>
          <p className="text-slate-600 dark:text-slate-400 text-sm text-center mb-8 leading-relaxed">
            لطفاً نام کاربری و رمز عبور مدیریت را وارد کنید.
          </p>

          {loginError && (
            <div className="mb-5 p-3.5 rounded-2xl bg-red-500/10 border border-red-500/25 text-red-600 dark:text-red-400 text-sm flex items-center gap-2">
              <SolarIcon name="alert-circle" className="w-5 h-5 shrink-0" />
              <span>{loginError}</span>
            </div>
          )}

          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <label className={labelClass}>نام کاربری</label>
              <input
                type="text"
                autoComplete="username"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                className={inputClass}
                required
              />
            </div>
            <div>
              <label className={labelClass}>رمز عبور</label>
              <input
                type="password"
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className={inputClass}
                required
              />
            </div>
            <button type="submit" className={`${primaryBtnClass} w-full min-h-[48px] mt-2`}>
              ورود به مدیریت
            </button>
          </form>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-7xl w-full mx-auto px-3 sm:px-6 lg:px-8 py-5 sm:py-7 transition-colors">
      <div className="flex flex-col lg:flex-row items-stretch lg:items-start gap-5 lg:gap-6">
        {/* Vertical Sidebar Menu (Desktop sticky side rail / Mobile compact horizontal strip + logout) */}
        <aside className="lg:w-[252px] shrink-0 lg:sticky lg:top-24 bg-white/95 dark:bg-[#111629]/92 backdrop-blur-xl border border-white dark:border-white/10 rounded-[1.75rem] sm:rounded-[2rem] shadow-[0_18px_50px_-24px_rgba(15,23,42,0.12)] dark:shadow-[0_22px_60px_-24px_rgba(0,0,0,0.7)] p-3 sm:p-4 transition-colors">
          {/* Minimal Sidebar Label */}
          <div className="hidden lg:flex items-center gap-2.5 px-3 pt-1 pb-4 mb-2 border-b border-slate-100 dark:border-white/5">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#e14974] to-[#f4824f] text-white flex items-center justify-center shrink-0 overflow-hidden shadow-sm">
              {safeImageUrl(settings?.header_logo_url) ? (
                <img src={safeImageUrl(settings?.header_logo_url)} alt="" className="w-full h-full object-contain p-1 bg-white/95" />
              ) : (
                <SolarIcon name={settings?.header_icon || 'shield'} className="w-4 h-4" />
              )}
            </div>
            <span className="text-sm font-black text-slate-900 dark:text-white truncate">
              پنل مدیریت
            </span>
          </div>

          {/* Menu Items */}
          <nav
            className="flex lg:flex-col overflow-x-auto lg:overflow-x-visible gap-1.5 scrollbar-none"
            aria-label="منوی پنل مدیریت"
          >
            {NAV_TABS.map((tab) => {
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`flex items-center gap-2.5 px-3.5 py-2.5 rounded-2xl text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0 transition-all cursor-pointer text-start ${
                    active
                      ? 'bg-gradient-to-l from-[#e14974] via-[#f0606b] to-[#f4824f] text-white shadow-[0_10px_22px_-8px_rgba(240,96,107,0.6)]'
                      : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100/90 dark:hover:bg-white/5 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <SolarIcon name={tab.icon} className="w-4 h-4" />
                  <span>{tab.label}</span>
                </button>
              );
            })}

            {/* Logout moved cleanly into the menu (mobile inline at end, desktop pinned below divider) */}
            <div className="lg:pt-3 lg:mt-3 lg:border-t lg:border-slate-100 dark:lg:border-white/5 shrink-0">
              <button
                type="button"
                onClick={onAdminLogout}
                className="flex items-center gap-2.5 lg:w-full px-3.5 py-2.5 rounded-2xl text-xs sm:text-sm font-semibold whitespace-nowrap text-red-600 dark:text-red-400 hover:bg-red-500/10 transition-colors cursor-pointer"
              >
                <SolarIcon name="logout" className="w-4 h-4" />
                <span>خروج از پنل</span>
              </button>
            </div>
          </nav>
        </aside>

        {/* Main Active View Content */}
        <div className="flex-1 min-w-0 space-y-5">
          {adminNotice && (
            <div
              className={`p-4 rounded-2xl border text-sm flex items-center gap-2.5 ${
                adminNotice.success
                  ? 'bg-emerald-500/10 border-emerald-500/25 text-emerald-700 dark:text-emerald-400'
                  : 'bg-red-500/10 border-red-500/25 text-red-600 dark:text-red-400'
              }`}
            >
              <SolarIcon name={adminNotice.success ? 'check-circle' : 'alert-circle'} className="w-5 h-5 shrink-0" />
              <span>{adminNotice.text}</span>
            </div>
          )}

          {/* Dashboard Page */}
          {activeTab === 'dashboard' && stats && (() => {
            const compMode = settings?.competition_mode || 'timed_quiz';
            const compStatus = settings?.competition_status || 'waiting';
            const liveQ = stats.currentLiveQuestion;
            const thresholdLabel = settings
              ? `${Number(settings.min_passing_score ?? 0)} ${settings.passing_score_mode === 'points' ? 'امتیاز' : 'درصد'}`
              : '—';
            const isLastLiveQuestion =
              liveQ && liveQ.index + 1 >= liveQ.total_questions;

            return (
              <div className="space-y-5">
                <div className="grid grid-cols-2 xl:grid-cols-4 gap-4">
                  {[
                    { label: 'کل ثبت‌نام‌ها', value: stats.totalRegistrants, tone: 'text-slate-900 dark:text-white' },
                    { label: 'ثبت‌نام امروز', value: stats.todayRegistrants, tone: 'text-[#e14974] dark:text-rose-400' },
                    { label: 'شرکت‌کنندگان مسابقه', value: stats.totalParticipants, tone: 'text-amber-600 dark:text-amber-400' },
                    { label: 'واجد شرایط قرعه‌کشی', value: stats.eligibleCount, tone: 'text-emerald-600 dark:text-emerald-400' },
                  ].map((kpi) => (
                    <div key={kpi.label} className={cardClass}>
                      <span className="text-xs text-slate-500 dark:text-slate-400 block mb-2">{kpi.label}</span>
                      <span className={`text-3xl sm:text-4xl font-black tabular-nums ${kpi.tone}`}>
                        {kpi.value}
                      </span>
                    </div>
                  ))}
                </div>

                {/* Quick Registration Open/Close & Door Check-In Strip */}
                <div className={`${cardClass} flex flex-col md:flex-row md:items-center justify-between gap-4`}>
                  <div className="space-y-1">
                    <h3 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-2">
                      <SolarIcon
                        name={(settings?.registration_open ?? 1) === 1 ? 'check-circle' : 'lock'}
                        className={`w-4 h-4 ${(settings?.registration_open ?? 1) === 1 ? 'text-emerald-500' : 'text-rose-500'}`}
                      />
                      <span>
                        ثبت‌نام عمومی صفحه اصلی: {(settings?.registration_open ?? 1) === 1 ? 'باز است' : 'بسته است'}
                      </span>
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {(settings?.registration_open ?? 1) === 1
                        ? 'کاربران هم‌اکنون می‌توانند از صفحه اصلی ثبت‌نام کنند. هر زمان خواستید می‌توانید آن را متوقف کنید.'
                        : 'دکمه ثبت‌نام از صفحه اصلی برداشته شده و پیام پایان مهلت به کاربران نمایش داده می‌شود.'}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                    <button
                      type="button"
                      onClick={async () => {
                        const nextOpen = (settings?.registration_open ?? 1) === 1 ? 0 : 1;
                        try {
                          const res = await api.updateSettings({ registration_open: nextOpen });
                          if (res?.settings) setSettings(res.settings);
                          flashNotice(
                            true,
                            nextOpen === 1
                              ? 'ثبت‌نام عمومی صفحه اصلی فعال شد.'
                              : 'ثبت‌نام عمومی صفحه اصلی بسته شد.'
                          );
                        } catch {
                          flashNotice(false, 'خطا در تغییر وضعیت ثبت‌نام.');
                        }
                      }}
                      className={`min-h-[42px] px-4 rounded-xl text-xs font-bold cursor-pointer transition-colors ${
                        (settings?.registration_open ?? 1) === 1
                          ? 'bg-rose-600 hover:bg-rose-700 text-white'
                          : 'bg-emerald-600 hover:bg-emerald-700 text-white'
                      }`}
                    >
                      {(settings?.registration_open ?? 1) === 1 ? 'بستن ثبت‌نام صفحه اصلی' : 'باز کردن دوباره ثبت‌نام'}
                    </button>
                    <button
                      type="button"
                      onClick={() => navigate('checkin')}
                      className="min-h-[42px] px-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-bold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <SolarIcon name="ticket" className="w-4 h-4 text-[#e14974] dark:text-rose-400" />
                      <span>صفحه پذیرش جلوی در</span>
                    </button>
                  </div>
                </div>

                <div className={`${cardClass} space-y-5`}>
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <h3 className="text-lg font-black text-slate-900 dark:text-white">
                        کنترل زنده مسابقه
                      </h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-1 tabular-nums">
                        <span>
                          حالت:{' '}
                          <strong className="text-slate-800 dark:text-slate-200">
                            {compMode === 'live_question_draw' ? 'سوال‌به‌سوال با قرعه‌کشی گردونه' : 'آزمون زمان‌دار کامل'}
                          </strong>
                        </span>
                        <span className="text-slate-300 dark:text-slate-700">·</span>
                        <span>
                          وضعیت:{' '}
                          <strong className={compStatus === 'running' ? 'text-emerald-600 dark:text-emerald-400' : compStatus === 'finished' ? 'text-slate-700 dark:text-slate-300' : 'text-[#e14974] dark:text-rose-400'}>
                            {compStatus === 'running' ? 'در حال برگزاری' : compStatus === 'finished' ? 'پایان یافته' : 'در حال انتظار'}
                          </strong>
                        </span>
                        <span className="text-slate-300 dark:text-slate-700">·</span>
                        <span>سوالات فعال: <strong className="text-slate-900 dark:text-white">{stats.totalQuestions ?? 0}</strong></span>
                        <span className="text-slate-300 dark:text-slate-700">·</span>
                        <span>جمع امتیاز: <strong className="text-slate-900 dark:text-white">{stats.totalPossibleScore ?? 0}</strong></span>
                        <span className="text-slate-300 dark:text-slate-700">·</span>
                        <span>حد نصاب: <strong className="text-slate-900 dark:text-white">{thresholdLabel}</strong></span>
                        <span className="text-slate-300 dark:text-slate-700">·</span>
                        <span>برندگان: <strong className="text-[#e14974] dark:text-rose-400">{stats.winnerCount ?? 0} از {settings?.prize_count ?? 5}</strong></span>
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-3">
                      <button
                        type="button"
                        onClick={() => setActiveTab('reports')}
                        className="inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                      >
                        <SolarIcon name="award" className="w-4 h-4" />
                        <span>گزارش و نمودارها</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setActiveTab('settings');
                          setSettingsSubTab('competition');
                        }}
                        className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#e14974] dark:text-rose-400 hover:underline cursor-pointer"
                      >
                        <SolarIcon name="settings" className="w-4 h-4" />
                        <span>تغییر تنظیمات مسابقه</span>
                      </button>
                    </div>
                  </div>

                  {/* Mode 1: Timed Quiz Controls */}
                  {compMode === 'timed_quiz' && (
                    <div className="space-y-4">
                      {compStatus === 'running' && settings?.competition_ends_at && (
                        <div className="p-4 rounded-2xl bg-rose-500/8 border border-rose-500/20 flex flex-wrap items-center justify-between gap-3 text-sm">
                          <span className="text-slate-700 dark:text-slate-200 font-medium">
                            زمان باقی‌مانده آزمون (همگام با تمام کاربران):
                          </span>
                          <span className="text-xl font-black text-[#e14974] dark:text-rose-400 tabular-nums" dir="ltr">
                            {formatCountdown(settings.competition_ends_at)}
                          </span>
                        </div>
                      )}

                      <div className="flex flex-wrap gap-2.5 items-center">
                        <button
                          type="button"
                          disabled={liveActionBusy}
                          onClick={() =>
                            requestConfirm({
                              title: compStatus === 'running' ? 'شروع مجدد تایمر آزمون' : 'شروع مسابقه زمان‌دار',
                              description:
                                compStatus === 'running'
                                  ? 'تایمر آزمون برای تمام کاربران از ابتدا شروع می‌شود. ادامه می‌دهید؟'
                                  : `مسابقه زمان‌دار برای تمام شرکت‌کنندگان با مدت ${Math.max(1, Math.round(Number(settings?.quiz_duration_seconds || 300) / 60))} دقیقه آغاز می‌شود.`,
                              confirmLabel: compStatus === 'running' ? 'شروع مجدد' : 'شروع مسابقه',
                              tone: 'success',
                              icon: 'trophy',
                              action: handleStartCompetition,
                            })
                          }
                          className="bg-emerald-600 hover:bg-emerald-500 text-white px-6 py-2.5 rounded-full font-bold text-sm transition-all shadow-sm cursor-pointer disabled:opacity-50"
                        >
                          {compStatus === 'running' ? 'شروع مجدد تایمر' : 'شروع مسابقه زمان‌دار'}
                        </button>
                        <button
                          type="button"
                          disabled={liveActionBusy || compStatus === 'finished'}
                          onClick={() =>
                            requestConfirm({
                              title: 'پایان مسابقه آنلاین',
                              description: 'با پایان مسابقه، زمان پاسخ‌دهی تمام کاربران بلافاصله بسته و نتایج نهایی ثبت می‌شود.',
                              confirmLabel: 'پایان مسابقه',
                              tone: 'warning',
                              icon: 'alert-circle',
                              action: handleFinishCompetition,
                            })
                          }
                          className="bg-slate-900 dark:bg-slate-800 hover:bg-red-600 text-white px-6 py-2.5 rounded-full font-bold text-sm transition-all shadow-sm cursor-pointer disabled:opacity-40"
                        >
                          پایان مسابقه
                        </button>
                        <button
                          type="button"
                          disabled={liveActionBusy}
                          onClick={() =>
                            requestConfirm({
                              title: 'بازنشانی مسابقه به حالت انتظار',
                              description: 'وضعیت مسابقه و تایمر فعال به حالت انتظار برمی‌گردد تا دوباره آماده شروع شود.',
                              confirmLabel: 'بازنشانی',
                              tone: 'danger',
                              icon: 'clock',
                              action: handleResetCompetition,
                            })
                          }
                          className="bg-slate-100 dark:bg-slate-800/80 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 px-5 py-2.5 rounded-full font-semibold text-sm transition-all cursor-pointer disabled:opacity-50"
                        >
                          بازنشانی به انتظار
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Mode 2: Live Question-by-Question + Two-Step Draw Controls */}
                  {compMode === 'live_question_draw' && (() => {
                    const filteredRespondents = respondents.filter((r) => {
                      if (respondentFilter === 'correct') return r.is_correct;
                      if (respondentFilter === 'wrong') return !r.is_correct;
                      if (respondentFilter === 'eligible') return r.eligible;
                      return true;
                    });
                    const countAll = respondents.length;
                    const countCorrect = respondents.filter((r) => r.is_correct).length;
                    const countWrong = respondents.filter((r) => !r.is_correct).length;
                    const countEligible = respondents.filter((r) => r.eligible).length;
                    const showRespondentsSection = Boolean(
                      liveQ &&
                        compStatus !== 'waiting' &&
                        (liveQ.phase === 'review' ||
                          liveQ.phase === 'drawing' ||
                          liveQ.phase === 'drawn' ||
                          (liveQ.phase === 'answering' && countAll > 0))
                    );

                    return (
                    <div className="space-y-4">
                      {/* Online presence banner (always visible, even before Q1 starts) */}
                      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 rounded-2xl bg-emerald-500/8 border border-emerald-500/20">
                        <div className="inline-flex items-center gap-2 text-xs sm:text-sm font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">
                          <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse" aria-hidden="true" />
                          <SolarIcon name="users" className="w-4 h-4" />
                          <span>شرکت‌کنندگان آنلاین هم‌اکنون: {stats.onlineCount ?? liveQ?.stats?.connected_count ?? 0} نفر</span>
                        </div>
                        <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                          {compStatus === 'waiting'
                            ? 'آماده رفتن به انتظار سوال ۱'
                            : liveQ?.phase === 'ready'
                              ? 'در اتاق انتظار سوال (مخفی برای شرکت‌کنندگان)'
                              : liveQ?.phase === 'answering'
                                ? 'منتظر پایان زمان سوال یا اتمام دستی مدیر'
                                : liveQ?.phase === 'review'
                                  ? 'زمان پایان یافت؛ آماده قرعه‌کشی دستی'
                                  : liveQ?.phase === 'drawing'
                                    ? 'گردونه همگام در حال چرخش است...'
                                    : liveQ?.phase === 'drawn'
                                      ? 'برنده این سوال اعلام شد'
                                      : 'مسابقه خاتمه یافته است'}
                        </span>
                      </div>

                      {/* Pulsing banner when all online eligible participants answered */}
                      {compStatus === 'running' &&
                        liveQ?.phase === 'answering' &&
                        liveQ.stats?.all_online_answered && (
                          <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5 rounded-2xl bg-amber-500/15 border border-amber-500/40 text-amber-900 dark:text-amber-200 animate-pulse">
                            <div className="inline-flex items-center gap-2 text-xs sm:text-sm font-bold">
                              <SolarIcon name="check-circle" className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0" />
                              <span>همه شرکت‌کنندگان آنلاین پاسخ دادند! می‌توانید همین الان سوال را پایان دهید.</span>
                            </div>
                          </div>
                        )}

                      {/* Quick inline rules toggles */}
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        <label className="flex items-center justify-between gap-3 px-4 py-3 rounded-2xl bg-slate-50/80 dark:bg-slate-950/60 border border-slate-200/80 dark:border-white/10 cursor-pointer">
                          <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                            اجازه پاسخ برندگان قبلی در سوالات بعدی
                          </span>
                          <input
                            type="checkbox"
                            checked={settings?.allow_winners_to_answer === 1}
                            onChange={(e) => handleQuickToggleSetting('allow_winners_to_answer', e.target.checked)}
                            className="w-4 h-4 accent-[#e14974] rounded shrink-0"
                          />
                        </label>
                        <label className="flex items-center justify-between gap-3 px-4 py-3 rounded-2xl bg-slate-50/80 dark:bg-slate-950/60 border border-slate-200/80 dark:border-white/10 cursor-pointer">
                          <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                            اجازه برنده شدن مجدد در قرعه‌کشی
                          </span>
                          <input
                            type="checkbox"
                            checked={settings?.allow_repeat_winners === 1}
                            onChange={(e) => handleQuickToggleSetting('allow_repeat_winners', e.target.checked)}
                            className="w-4 h-4 accent-[#e14974] rounded shrink-0"
                          />
                        </label>
                      </div>

                      {liveQ && compStatus !== 'waiting' && (
                        <div className="p-5 rounded-2xl bg-slate-50/90 dark:bg-slate-950/60 border border-slate-200/80 dark:border-white/10 space-y-4">
                          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                            <span className="font-bold text-[#e14974] dark:text-rose-400 tabular-nums">
                              سوال {liveQ.index + 1} از {liveQ.total_questions}
                              <span className="mx-2 text-slate-300 dark:text-slate-700">·</span>
                              {liveQ.phase === 'ready'
                                ? 'حالت انتظار — هنوز نمایش داده نشده'
                                : liveQ.phase === 'answering'
                                  ? 'در حال دریافت پاسخ'
                                  : liveQ.phase === 'review'
                                    ? 'بسته‌شده — آماده قرعه‌کشی'
                                    : liveQ.phase === 'drawing'
                                      ? 'در حال چرخش گردونه قرعه‌کشی'
                                      : liveQ.phase === 'drawn'
                                        ? 'قرعه‌کشی انجام شد'
                                        : 'پایان‌یافته'}
                            </span>
                            {liveQ.phase === 'answering' && liveQ.ends_at && (
                              <span className="font-black text-base text-[#e14974] dark:text-rose-400 tabular-nums" dir="ltr">
                                {formatCountdown(liveQ.ends_at)}
                              </span>
                            )}
                            {liveQ.phase === 'ready' && liveQ.question?.time_limit && (
                              <span className="text-xs font-bold text-slate-500 dark:text-slate-400 tabular-nums">
                                زمان پاسخ‌دهی: {liveQ.question.time_limit} ثانیه
                              </span>
                            )}
                          </div>

                          {/* Question text (admin preview even in ready state!) */}
                          <div className="space-y-2.5">
                            {liveQ.phase === 'ready' && (
                              <div className="inline-flex items-center gap-1.5 text-[11px] font-bold text-amber-700 dark:text-amber-300 bg-amber-500/12 border border-amber-500/25 px-3 py-1 rounded-full">
                                <SolarIcon name="lock" className="w-3.5 h-3.5" />
                                <span>پیش‌نمایش مخصوص مدیر — شرکت‌کنندگان فعلاً فقط صفحه انتظار را می‌بینند</span>
                              </div>
                            )}
                            <p className="font-bold text-slate-900 dark:text-white text-sm sm:text-base leading-relaxed">
                              {liveQ.question?.text}
                            </p>
                            {Array.isArray(liveQ.question?.options) && liveQ.question.options.length > 0 && (
                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                                {liveQ.question.options.map((opt: string, idx: number) => {
                                  const isCorrectOpt = opt === liveQ.question?.correct_answer;
                                  return (
                                    <div
                                      key={idx}
                                      className={`px-3 py-2 rounded-xl text-xs sm:text-sm border flex items-center justify-between gap-2 ${
                                        isCorrectOpt
                                          ? 'bg-emerald-500/10 border-emerald-500/35 text-emerald-800 dark:text-emerald-300 font-bold'
                                          : 'bg-white dark:bg-slate-900/70 border-slate-200/70 dark:border-white/10 text-slate-700 dark:text-slate-300'
                                      }`}
                                    >
                                      <span>{opt}</span>
                                      {isCorrectOpt && (
                                        <span className="text-[10px] font-bold text-emerald-700 dark:text-emerald-400 shrink-0">
                                          پاسخ صحیح
                                        </span>
                                      )}
                                    </div>
                                  );
                                })}
                              </div>
                            )}
                          </div>

                          {/* 5 Clear live counters */}
                          {liveQ.phase !== 'ready' && (
                            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 text-center tabular-nums">
                              <div className="p-2.5 rounded-xl bg-white dark:bg-slate-900/80 border border-slate-200/70 dark:border-white/10">
                                <span className="text-[11px] text-slate-500 dark:text-slate-400 block">آنلاین</span>
                                <span className="text-lg font-black text-slate-900 dark:text-white">
                                  {stats.onlineCount ?? liveQ.stats?.connected_count ?? 0}
                                </span>
                              </div>
                              <div className="p-2.5 rounded-xl bg-white dark:bg-slate-900/80 border border-slate-200/70 dark:border-white/10">
                                <span className="text-[11px] text-slate-500 dark:text-slate-400 block">پاسخ‌داده</span>
                                <span className="text-lg font-black text-slate-900 dark:text-white">
                                  {liveQ.stats?.total_answered ?? 0}
                                </span>
                              </div>
                              <div className="p-2.5 rounded-xl bg-emerald-500/8 border border-emerald-500/20">
                                <span className="text-[11px] text-emerald-700 dark:text-emerald-400 block">صحیح</span>
                                <span className="text-lg font-black text-emerald-600 dark:text-emerald-400">
                                  {liveQ.stats?.correct_count ?? 0}
                                </span>
                              </div>
                              <div className="p-2.5 rounded-xl bg-slate-200/60 dark:bg-slate-800/70 border border-slate-300/60 dark:border-white/10">
                                <span className="text-[11px] text-slate-600 dark:text-slate-300 block">اشتباه</span>
                                <span className="text-lg font-black text-slate-700 dark:text-slate-200">
                                  {liveQ.stats?.wrong_count ?? Math.max(0, (liveQ.stats?.total_answered ?? 0) - (liveQ.stats?.correct_count ?? 0))}
                                </span>
                              </div>
                              <div className="p-2.5 rounded-xl bg-rose-500/8 border border-rose-500/20 col-span-2 sm:col-span-1">
                                <span className="text-[11px] text-[#e14974] dark:text-rose-400 block">واجد شرایط</span>
                                <span className="text-lg font-black text-[#e14974] dark:text-rose-400">
                                  {liveQ.stats?.eligible_count ?? 0}
                                </span>
                              </div>
                            </div>
                          )}

                          {/* Live 11-digit wheel preview during 'drawing' phase (3 middle digits masked for projection safety) */}
                          {liveQ.phase === 'drawing' && liveQ.draw_roll && (
                            <LiveDrawWheel
                              compact
                              targetMobile={liveQ.draw_roll.target_mobile}
                              endsAt={liveQ.draw_roll.ends_at}
                              durationMs={liveQ.draw_roll.duration_ms}
                              label="در حال چرخش همگام گردونه برای تمام شرکت‌کنندگان..."
                            />
                          )}

                          {/* Review helper message when 0 eligible — offer retry, swap, or skip */}
                          {liveQ.phase === 'review' && (liveQ.stats?.eligible_count ?? 0) === 0 && (
                            <div className="p-4 rounded-2xl bg-amber-500/12 border border-amber-500/30 space-y-3">
                              <div className="text-xs sm:text-sm font-bold text-amber-900 dark:text-amber-200 flex items-center gap-2">
                                <SolarIcon name="alert-circle" className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0" />
                                <span>هیچ پاسخ‌دهنده صحیح واجد شرایطی برای این سوال وجود ندارد. می‌توانید سوال را تکرار کنید، با سوال دیگری تعویض کنید، یا به انتظار سوال بعدی بروید.</span>
                              </div>
                              <div className="flex flex-wrap gap-2">
                                <button
                                  type="button"
                                  disabled={liveActionBusy}
                                  onClick={() =>
                                    requestConfirm({
                                      title: 'تکرار همین سوال',
                                      description: 'پاسخ‌های ثبت‌شده برای این سوال پاک می‌شود تا همه دوباره پاسخ دهند و شما پس از زدن «شروع و نمایش سوال» زمان را آغاز کنید.',
                                      confirmLabel: 'تکرار سوال',
                                      tone: 'warning',
                                      icon: 'clock',
                                      action: handleRetryCurrentQuestion,
                                    })
                                  }
                                  className="px-4 py-2 rounded-full bg-amber-600 hover:bg-amber-500 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                                >
                                  تکرار همین سوال
                                </button>
                                <button
                                  type="button"
                                  disabled={liveActionBusy}
                                  onClick={() => void openSwapQuestionModal()}
                                  className="px-4 py-2 rounded-full bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                                >
                                  تعویض با سوال دیگر
                                </button>
                              </div>
                            </div>
                          )}

                          {/* Persistent winner card after wheel stops */}
                          {liveQ.phase !== 'drawing' && liveQ.winner && (
                            <div className="p-4 rounded-2xl bg-emerald-500/10 border border-emerald-500/25 flex flex-wrap items-center justify-between gap-3">
                              <div className="space-y-0.5">
                                <div className="text-xs font-bold text-emerald-700 dark:text-emerald-400">
                                  {liveQ.winner.prize_title}
                                </div>
                                <div className="text-base font-black text-slate-900 dark:text-white">
                                  {liveQ.winner.first_name} {liveQ.winner.last_name}
                                </div>
                                <div className="text-xs text-slate-600 dark:text-slate-300 flex flex-wrap gap-x-3 gap-y-0.5">
                                  {liveQ.winner.organization && <span>سازمان: <strong>{liveQ.winner.organization}</strong></span>}
                                  <span className="tabular-nums font-bold text-[#e14974] dark:text-rose-400" dir="ltr">
                                    {liveQ.winner.mobile}
                                  </span>
                                  {liveQ.winner.selected_answer && (
                                    <span>پاسخ: <strong className="text-emerald-700 dark:text-emerald-400">{liveQ.winner.selected_answer}</strong></span>
                                  )}
                                </div>
                              </div>
                              <button
                                type="button"
                                onClick={() => setAdminWinnerModalOpen(true)}
                                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-white dark:bg-slate-900 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300 text-xs font-bold hover:bg-emerald-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                              >
                                <SolarIcon name="trophy" className="w-4 h-4" />
                                <span>نمایش مجدد کارت برنده</span>
                              </button>
                            </div>
                          )}

                          {/* Full Filterable Respondents List for Admin */}
                          {showRespondentsSection && (
                            <div className="pt-4 border-t border-slate-200/70 dark:border-white/10 space-y-3">
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <div className="inline-flex items-center gap-2 text-xs sm:text-sm font-bold text-slate-800 dark:text-slate-100">
                                  <SolarIcon name="users" className="w-4 h-4 text-[#e14974] dark:text-rose-400" />
                                  <span>لیست پاسخ‌دهندگان این سوال</span>
                                  <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 tabular-nums">
                                    ({countAll} نفر)
                                  </span>
                                </div>

                                <div className="flex flex-wrap gap-1.5 text-[11px] font-bold">
                                  {(
                                    [
                                      { id: 'all', label: `همه (${countAll})` },
                                      { id: 'correct', label: `صحیح (${countCorrect})` },
                                      { id: 'wrong', label: `اشتباه (${countWrong})` },
                                      { id: 'eligible', label: `واجد شرایط (${countEligible})` },
                                    ] as const
                                  ).map((tab) => (
                                    <button
                                      key={tab.id}
                                      type="button"
                                      onClick={() => setRespondentFilter(tab.id)}
                                      className={`px-3 py-1 rounded-full transition-colors cursor-pointer tabular-nums ${
                                        respondentFilter === tab.id
                                          ? 'bg-[#e14974] text-white'
                                          : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                                      }`}
                                    >
                                      {tab.label}
                                    </button>
                                  ))}
                                </div>
                              </div>

                              {respondentsLoading && respondents.length === 0 ? (
                                <div className="py-5 text-center text-xs text-slate-500 dark:text-slate-400">
                                  در حال بارگذاری لیست پاسخ‌دهندگان...
                                </div>
                              ) : filteredRespondents.length === 0 ? (
                                <div className="py-5 text-center text-xs text-slate-500 dark:text-slate-400 bg-white/70 dark:bg-slate-900/40 rounded-xl border border-dashed border-slate-200 dark:border-white/10">
                                  موردی در این فیلتر ثبت نشده است.
                                </div>
                              ) : (
                                <div className="max-h-72 overflow-y-auto divide-y divide-slate-200/70 dark:divide-white/5 rounded-2xl bg-white dark:bg-slate-900/75 border border-slate-200/80 dark:border-white/10">
                                  {filteredRespondents.map((r) => (
                                    <div
                                      key={r.session_id}
                                      className="px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs"
                                    >
                                      <div className="min-w-0 space-y-0.5">
                                        <div className="flex flex-wrap items-center gap-1.5">
                                          <span className="font-bold text-slate-900 dark:text-white">
                                            {r.first_name} {r.last_name}
                                          </span>
                                          {r.organization && (
                                            <span className="text-[11px] text-slate-500 dark:text-slate-400">
                                              · {r.organization}
                                            </span>
                                          )}
                                          {r.has_won && (
                                            <span className="px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-700 dark:text-amber-300 text-[10px] font-bold">
                                              برنده قبلی
                                            </span>
                                          )}
                                        </div>
                                        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                                          <span className="tabular-nums font-medium text-slate-700 dark:text-slate-300" dir="ltr">
                                            {r.mobile}
                                          </span>
                                          <span>
                                            پاسخ: <strong className="text-slate-800 dark:text-slate-200">{r.selected_answer}</strong>
                                          </span>
                                        </div>
                                      </div>

                                      <div className="flex items-center gap-1.5 shrink-0">
                                        <span
                                          className={`px-2.5 py-1 rounded-full text-[11px] font-bold ${
                                            r.is_correct
                                              ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-400'
                                              : 'bg-slate-200/80 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                                          }`}
                                        >
                                          {r.is_correct ? 'صحیح' : 'اشتباه'}
                                        </span>
                                        {r.eligible && (
                                          <span className="px-2 py-1 rounded-full text-[10px] font-bold bg-rose-500/12 text-[#e14974] dark:text-rose-400">
                                            واجد شرایط
                                          </span>
                                        )}
                                      </div>
                                    </div>
                                  ))}
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                      )}

                      <div className="flex flex-wrap gap-2.5 items-center">
                        <button
                          type="button"
                          disabled={liveActionBusy || liveQ?.phase === 'drawing'}
                          onClick={() =>
                            requestConfirm({
                              title: compStatus === 'running' ? 'بازگشت به انتظار سوال ۱' : 'شروع مسابقه (انتظار سوال ۱)',
                              description: 'کاربران به اتاق انتظار سوال ۱ منتقل می‌شوند تا شما هر زمان آماده بودید سوال را نمایش دهید و تایمر را آغاز کنید.',
                              confirmLabel: 'رفتن به انتظار سوال ۱',
                              tone: 'success',
                              icon: 'trophy',
                              action: handleStartCompetition,
                            })
                          }
                          className="bg-slate-800 hover:bg-slate-700 dark:bg-slate-800 dark:hover:bg-slate-700 text-white px-5 py-2.5 rounded-full font-bold text-sm transition-all shadow-sm cursor-pointer disabled:opacity-50"
                        >
                          {compStatus === 'running' ? 'بازگشت به انتظار سوال ۱' : 'شروع مسابقه (انتظار سوال ۱)'}
                        </button>

                        {/* Step 0: Ready waiting room → explicit launch to reveal question & start timer */}
                        {compStatus === 'running' && liveQ?.phase === 'ready' && (
                          <button
                            type="button"
                            disabled={liveActionBusy}
                            onClick={handleLaunchCurrentQuestion}
                            className="inline-flex items-center gap-2 bg-emerald-600 hover:bg-emerald-500 text-white px-6 py-2.5 rounded-full font-bold text-sm transition-all shadow-md cursor-pointer disabled:opacity-50"
                          >
                            <SolarIcon name="sparkles" className="w-4 h-4" />
                            <span>شروع و نمایش سوال {liveQ.index + 1}</span>
                          </button>
                        )}

                        {/* Step 1: While answering, let admin close timer to enter review phase (NOT instant draw!) */}
                        {compStatus === 'running' && liveQ?.phase === 'answering' && (
                          <button
                            type="button"
                            disabled={liveActionBusy}
                            onClick={() =>
                              requestConfirm({
                                title: 'پایان زمان این سوال',
                                description: 'پاسخ‌دهی بسته می‌شود و آمار و لیست کامل پاسخ‌دهندگان نمایش داده خواهد شد. سپس می‌توانید دکمه قرعه‌کشی این سوال را بزنید.',
                                confirmLabel: 'پایان زمان سوال',
                                tone: 'warning',
                                icon: 'clock',
                                action: handleCloseCurrentQuestion,
                              })
                            }
                            className={`${
                              liveQ.stats?.all_online_answered
                                ? 'bg-amber-500 hover:bg-amber-400 ring-4 ring-amber-500/30 animate-pulse'
                                : 'bg-amber-600 hover:bg-amber-500'
                            } text-white px-6 py-2.5 rounded-full font-bold text-sm transition-all shadow-sm cursor-pointer disabled:opacity-50`}
                          >
                            پایان زمان سوال
                          </button>
                        )}

                        {/* Step 2: In review phase, draw winner or allow retry/swap */}
                        {compStatus === 'running' && liveQ?.phase === 'review' && (
                          <>
                            <button
                              type="button"
                              disabled={liveActionBusy || (liveQ.stats?.eligible_count ?? 0) === 0}
                              onClick={handleDrawCurrentQuestion}
                              className="inline-flex items-center gap-2 bg-gradient-to-l from-[#e14974] to-[#f4824f] text-white px-6 py-2.5 rounded-full font-bold text-sm transition-all shadow-sm cursor-pointer disabled:opacity-45"
                            >
                              <SolarIcon name="gift" className="w-4 h-4" />
                              <span>شروع قرعه‌کشی این سوال</span>
                            </button>
                            {(liveQ.stats?.eligible_count ?? 0) > 0 && (
                              <>
                                <button
                                  type="button"
                                  disabled={liveActionBusy}
                                  onClick={() =>
                                    requestConfirm({
                                      title: 'تکرار همین سوال',
                                      description: 'پاسخ‌های ثبت‌شده برای این سوال پاک می‌شود و کاربران به اتاق انتظار بازمی‌گردند.',
                                      confirmLabel: 'تکرار سوال',
                                      tone: 'warning',
                                      icon: 'clock',
                                      action: handleRetryCurrentQuestion,
                                    })
                                  }
                                  className="px-4 py-2.5 rounded-full bg-amber-500/15 hover:bg-amber-500/25 text-amber-800 dark:text-amber-300 text-xs font-bold cursor-pointer disabled:opacity-50"
                                >
                                  تکرار سوال
                                </button>
                                <button
                                  type="button"
                                  disabled={liveActionBusy}
                                  onClick={() => void openSwapQuestionModal()}
                                  className="px-4 py-2.5 rounded-full bg-indigo-500/15 hover:bg-indigo-500/25 text-indigo-700 dark:text-indigo-300 text-xs font-bold cursor-pointer disabled:opacity-50"
                                >
                                  تعویض سوال
                                </button>
                              </>
                            )}
                          </>
                        )}

                        {/* Step 3: Next question waiting room (available after review or drawn) */}
                        {compStatus === 'running' && liveQ && (liveQ.phase === 'review' || liveQ.phase === 'drawn') && (
                          <button
                            type="button"
                            disabled={liveActionBusy}
                            onClick={() =>
                              requestConfirm({
                                title: isLastLiveQuestion ? 'پایان مسابقه زنده' : `رفتن به انتظار سوال ${liveQ.index + 2}`,
                                description: isLastLiveQuestion
                                  ? 'این آخرین سوال بود؛ با تایید، مسابقه به پایان می‌رسد.'
                                  : `همه کاربران به اتاق انتظار سوال ${liveQ.index + 2} می‌روند. تا شما دکمه «شروع و نمایش سوال» را نزنید، سوال نمایش داده نمی‌شود و تایمر شروع نخواهد شد.`,
                                confirmLabel: isLastLiveQuestion ? 'پایان مسابقه' : `انتظار سوال ${liveQ.index + 2}`,
                                tone: isLastLiveQuestion ? 'warning' : 'primary',
                                icon: isLastLiveQuestion ? 'award' : 'clock',
                                action: handleNextQuestion,
                              })
                            }
                            className={`${
                              liveQ.phase === 'drawn'
                                ? 'bg-gradient-to-l from-[#e14974] to-[#f4824f] text-white'
                                : 'bg-slate-900 dark:bg-slate-800 hover:bg-slate-700 text-white'
                            } px-6 py-2.5 rounded-full font-bold text-sm transition-all shadow-sm cursor-pointer disabled:opacity-50`}
                          >
                            {isLastLiveQuestion ? 'پایان مسابقه' : `رفتن به انتظار سوال ${liveQ.index + 2}`}
                          </button>
                        )}

                        <button
                          type="button"
                          disabled={liveActionBusy || compStatus === 'finished'}
                          onClick={() =>
                            requestConfirm({
                              title: 'پایان مسابقه آنلاین',
                              description: 'آیا می‌خواهید مسابقه زنده همین الان خاتمه یابد؟',
                              confirmLabel: 'پایان مسابقه',
                              tone: 'warning',
                              icon: 'alert-circle',
                              action: handleFinishCompetition,
                            })
                          }
                          className="bg-slate-900 dark:bg-slate-800 hover:bg-red-600 text-white px-5 py-2.5 rounded-full font-bold text-sm transition-all shadow-sm cursor-pointer disabled:opacity-40"
                        >
                          پایان مسابقه
                        </button>
                        <button
                          type="button"
                          disabled={liveActionBusy}
                          onClick={() =>
                            requestConfirm({
                              title: 'بازنشانی مسابقه به حالت انتظار',
                              description: 'وضعیت فعلی و سوال فعال بازنشانی می‌شود و کاربران به صفحه انتظار برمی‌گردند.',
                              confirmLabel: 'بازنشانی',
                              tone: 'danger',
                              icon: 'clock',
                              action: handleResetCompetition,
                            })
                          }
                          className="bg-slate-100 dark:bg-slate-800/80 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 px-5 py-2.5 rounded-full font-semibold text-sm transition-all cursor-pointer disabled:opacity-50"
                        >
                          بازنشانی به انتظار
                        </button>
                      </div>
                    </div>
                    );
                  })()}
                </div>
              </div>
            );
          })()}

          {/* Registrants Page */}
          {activeTab === 'registrants' && (() => {
            const fakeCount = registrants.filter((r) => r.is_fake === 1).length;
            return (
            <div className={cardClass}>
              <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 mb-5">
                <div>
                  <h3 className="text-lg sm:text-xl font-black text-slate-900 dark:text-white">
                    مدیریت ثبت‌نام‌کنندگان{' '}
                    <span className="text-sm font-semibold text-slate-500 dark:text-slate-400 tabular-nums">
                      ({registrants.length}
                      {fakeCount > 0 ? ` · ${fakeCount} تستی` : ''})
                    </span>
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    برای مشاهده جزئیات کامل هر نفر، روی ردیف او کلیک کنید.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setFakeModalOpen(true)}
                    className="inline-flex items-center gap-2 bg-violet-600 hover:bg-violet-500 text-white px-4 py-2.5 rounded-full text-xs sm:text-sm font-bold transition-all shadow-sm cursor-pointer whitespace-nowrap"
                  >
                    <SolarIcon name="sparkles" className="w-4 h-4" />
                    <span>ساخت کاربر تستی</span>
                  </button>
                  <label className="inline-flex items-center gap-2 bg-slate-900 dark:bg-white text-white dark:text-slate-900 hover:opacity-90 px-4 py-2.5 rounded-full text-xs sm:text-sm font-bold transition-all shadow-sm cursor-pointer whitespace-nowrap">
                    <SolarIcon name="upload" className="w-4 h-4" />
                    <span>{sectionImporting === 'registrants' ? 'در حال ایمپورت...' : 'ایمپورت فایل'}</span>
                    <input
                      type="file"
                      accept=".xlsx,.csv,.tsv"
                      onChange={(e) => handleSectionImport('registrants', e)}
                      disabled={sectionImporting === 'registrants'}
                      className="hidden"
                    />
                  </label>
                  <button
                    type="button"
                    onClick={handleExportRegistrants}
                    className="inline-flex items-center gap-2 bg-emerald-600 hover:bg-emerald-500 text-white px-4 py-2.5 rounded-full text-xs sm:text-sm font-bold transition-all shadow-sm cursor-pointer whitespace-nowrap"
                  >
                    <SolarIcon name="download" className="w-4 h-4" />
                    <span>خروجی اکسل</span>
                  </button>
                  {fakeCount > 0 && (
                    <button
                      type="button"
                      onClick={requestDeleteAllFakeUsers}
                      className="inline-flex items-center gap-1.5 bg-violet-500/12 hover:bg-violet-500/20 text-violet-700 dark:text-violet-300 px-4 py-2.5 rounded-full text-xs sm:text-sm font-bold transition-colors cursor-pointer whitespace-nowrap tabular-nums"
                    >
                      <SolarIcon name="trash" className="w-4 h-4" />
                      <span>حذف تستی‌ها ({fakeCount})</span>
                    </button>
                  )}
                  {selectedRegistrants.length > 0 && (
                    <button
                      type="button"
                      onClick={requestDeleteSelectedRegistrants}
                      className="inline-flex items-center gap-1.5 bg-red-600 hover:bg-red-500 text-white px-4 py-2.5 rounded-full text-xs sm:text-sm font-bold transition-all shadow-sm cursor-pointer whitespace-nowrap tabular-nums"
                    >
                      <SolarIcon name="trash" className="w-4 h-4" />
                      <span>حذف انتخاب‌شده ({selectedRegistrants.length})</span>
                    </button>
                  )}
                  {registrants.length > 0 && (
                    <button
                      type="button"
                      onClick={requestDeleteAllRegistrants}
                      className="inline-flex items-center gap-1.5 bg-red-500/10 hover:bg-red-500/20 text-red-600 dark:text-red-400 px-4 py-2.5 rounded-full text-xs sm:text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <SolarIcon name="trash" className="w-4 h-4" />
                      <span>حذف همه</span>
                    </button>
                  )}
                </div>
              </div>

              {registrants.length === 0 ? (
                <div className="py-12 text-center text-sm text-slate-500 dark:text-slate-400">
                  هنوز ثبت‌نامی انجام نشده است.
                </div>
              ) : (
                <div className="overflow-x-auto rounded-2xl border border-slate-200/80 dark:border-white/10">
                  <table className="w-full text-start text-sm">
                    <thead className="bg-slate-50/90 dark:bg-slate-950/60 text-slate-600 dark:text-slate-400 border-b border-slate-200/80 dark:border-white/10">
                      <tr>
                        <th className="p-3.5 w-10">
                          <input
                            type="checkbox"
                            checked={registrants.length > 0 && selectedRegistrants.length === registrants.length}
                            onChange={() =>
                              toggleAllIds(
                                setSelectedRegistrants,
                                registrants.map((r) => r.id),
                                selectedRegistrants
                              )
                            }
                            aria-label="انتخاب همه ثبت‌نام‌کنندگان"
                            className="w-4 h-4 accent-[#e14974] rounded cursor-pointer"
                          />
                        </th>
                        <th className="p-3.5 font-semibold whitespace-nowrap">نام و نام خانوادگی</th>
                        <th className="p-3.5 font-semibold whitespace-nowrap">سازمان / دستگاه</th>
                        <th className="p-3.5 font-semibold whitespace-nowrap">شماره موبایل</th>
                        <th className="p-3.5 font-semibold whitespace-nowrap">کد ملی</th>
                        <th className="p-3.5 font-semibold whitespace-nowrap">کد پیگیری</th>
                        <th className="p-3.5 font-semibold whitespace-nowrap">وضعیت حضور</th>
                        <th className="p-3.5 font-semibold whitespace-nowrap">عملیات</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-white/5">
                      {registrants.map((reg) => {
                        const checked = selectedRegistrants.includes(reg.id);
                        return (
                          <tr
                            key={reg.id}
                            onClick={() => setDetailRegistrantId(reg.id)}
                            className={`transition-colors cursor-pointer ${
                              checked
                                ? 'bg-rose-500/8 dark:bg-rose-500/12'
                                : reg.is_fake === 1
                                  ? 'bg-violet-500/[0.03] hover:bg-violet-500/10 dark:bg-violet-500/[0.05] dark:hover:bg-violet-500/12'
                                  : 'hover:bg-rose-50/40 dark:hover:bg-white/5'
                            }`}
                          >
                            <td className="p-3.5" onClick={(e) => e.stopPropagation()}>
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={() => toggleIdInList(setSelectedRegistrants, reg.id)}
                                aria-label={`انتخاب ${reg.first_name} ${reg.last_name}`}
                                className="w-4 h-4 accent-[#e14974] rounded cursor-pointer"
                              />
                            </td>
                            <td className="p-3.5 font-bold text-slate-900 dark:text-white whitespace-nowrap">
                              <div className="inline-flex items-center gap-2">
                                <span>{reg.first_name} {reg.last_name}</span>
                                {reg.is_fake === 1 && (
                                  <span className="px-1.5 py-0.5 rounded-md bg-violet-500/15 text-violet-700 dark:text-violet-300 text-[10px] font-black">
                                    تستی
                                  </span>
                                )}
                              </div>
                            </td>
                            <td className="p-3.5 text-slate-700 dark:text-slate-300">{reg.organization}</td>
                            <td className="p-3.5 text-[#e14974] dark:text-rose-400 tabular-nums whitespace-nowrap" dir="ltr">{reg.mobile}</td>
                            <td className="p-3.5 text-slate-700 dark:text-slate-300 tabular-nums whitespace-nowrap" dir={reg.national_id ? 'ltr' : 'rtl'}>
                              {reg.national_id || <span className="text-slate-400 dark:text-slate-500 text-xs">—</span>}
                            </td>
                            <td className="p-3.5 text-xs font-mono text-slate-500 dark:text-slate-400 tabular-nums">{reg.token.substring(0, 10)}...</td>
                            <td className="p-3.5" onClick={(e) => e.stopPropagation()}>
                              <button
                                type="button"
                                onClick={() => handleTogglePresent(reg.id, reg.present)}
                                className={`px-3.5 py-1 rounded-full text-xs font-semibold cursor-pointer transition-colors ${
                                  reg.present === 1
                                    ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-400'
                                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400'
                                }`}
                              >
                                {reg.present === 1 ? 'حاضر' : 'غایب'}
                              </button>
                            </td>
                            <td className="p-3.5" onClick={(e) => e.stopPropagation()}>
                              <button
                                type="button"
                                onClick={() => handleDeleteRegistrant(reg)}
                                className="p-2 bg-red-500/10 hover:bg-red-500/20 text-red-600 dark:text-red-400 rounded-xl transition-colors cursor-pointer"
                                title="حذف"
                              >
                                <SolarIcon name="trash" className="w-4 h-4" />
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
            );
          })()}

          {/* Questions Page */}
          {activeTab === 'questions' && (() => {
            const activeQuestionsList = questions.filter((q) => q.active === 1);
            const activeCount = activeQuestionsList.length;
            const bankCount = questions.length - activeCount;
            const activeIndexMap = new Map<number, number>();
            activeQuestionsList.forEach((aq, i) => activeIndexMap.set(aq.id, i + 1));
            const filteredQuestions = questions.filter((q) => {
              if (questionFilter === 'active') return q.active === 1;
              if (questionFilter === 'bank') return q.active !== 1;
              return true;
            });

            return (
            <div className={cardClass}>
              <div className="flex flex-wrap items-center justify-between gap-4 mb-5">
                <div>
                  <h3 className="text-lg sm:text-xl font-black text-slate-900 dark:text-white">
                    بانک سوالات و انتخاب سوالات مسابقه{' '}
                    <span className="text-sm font-semibold text-slate-500 dark:text-slate-400 tabular-nums">
                      ({activeCount} فعال از {questions.length})
                    </span>
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                    می‌توانید ده‌ها سوال در بانک نگه دارید و فقط سوالات دلخواه (مثلاً ۱۰ تا) را برای نمایش روی صفحه و قرعه‌کشی فعال کنید.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={questionBusy}
                    onClick={requestResetDefaultQuestions}
                    className="inline-flex items-center gap-1.5 bg-indigo-500/12 hover:bg-indigo-500/20 text-indigo-700 dark:text-indigo-300 px-3.5 py-2.5 rounded-full text-xs sm:text-sm font-bold transition-colors cursor-pointer whitespace-nowrap disabled:opacity-50"
                  >
                    <SolarIcon name="sparkles" className="w-4 h-4" />
                    <span>۱۰ سوال همایش</span>
                  </button>
                  <label className="inline-flex items-center gap-2 bg-slate-900 dark:bg-white text-white dark:text-slate-900 hover:opacity-90 px-4 py-2.5 rounded-full text-xs sm:text-sm font-bold transition-all shadow-sm cursor-pointer whitespace-nowrap">
                    <SolarIcon name="upload" className="w-4 h-4" />
                    <span>{sectionImporting === 'questions' ? 'در حال ایمپورت...' : 'ایمپورت'}</span>
                    <input
                      type="file"
                      accept=".xlsx,.csv,.tsv"
                      onChange={(e) => handleSectionImport('questions', e)}
                      disabled={sectionImporting === 'questions'}
                      className="hidden"
                    />
                  </label>
                  <button
                    type="button"
                    onClick={handleExportQuestions}
                    className="inline-flex items-center gap-2 bg-emerald-600 hover:bg-emerald-500 text-white px-4 py-2.5 rounded-full text-xs sm:text-sm font-bold transition-all shadow-sm cursor-pointer whitespace-nowrap"
                  >
                    <SolarIcon name="download" className="w-4 h-4" />
                    <span>خروجی</span>
                  </button>
                  {questions.length > 0 && (
                    <button
                      type="button"
                      onClick={requestDeleteAllQuestions}
                      className="inline-flex items-center gap-1.5 bg-red-500/10 hover:bg-red-500/20 text-red-600 dark:text-red-400 px-4 py-2.5 rounded-full text-xs sm:text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <SolarIcon name="trash" className="w-4 h-4" />
                      <span>حذف همه</span>
                    </button>
                  )}
                  <button type="button" onClick={openNewQuestion} className={primaryBtnClass}>
                    <SolarIcon name="plus" className="w-4 h-4" />
                    <span>افزودن سوال جدید</span>
                  </button>
                </div>
              </div>

              {/* Bank Summary + Random Picker */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 mb-5">
                <div className="lg:col-span-7 grid grid-cols-3 gap-2.5">
                  <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200/80 dark:border-white/10">
                    <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">کل بانک سوالات</div>
                    <div className="text-xl font-black text-slate-900 dark:text-white tabular-nums mt-0.5">{questions.length}</div>
                  </div>
                  <div className="p-3 rounded-2xl bg-emerald-500/10 border border-emerald-500/25">
                    <div className="text-[11px] font-bold text-emerald-700 dark:text-emerald-300">فعال در مسابقه</div>
                    <div className="flex items-baseline gap-1.5 mt-0.5">
                      <span className="text-xl font-black text-emerald-600 dark:text-emerald-400 tabular-nums">{activeCount}</span>
                      <span className="text-[10px] font-semibold text-emerald-700/80 dark:text-emerald-300/80">
                        ({activeCount} قرعه‌کشی)
                      </span>
                    </div>
                  </div>
                  <div className="p-3 rounded-2xl bg-slate-100/70 dark:bg-slate-900/60 border border-slate-200/80 dark:border-white/10">
                    <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">ذخیره در بانک</div>
                    <div className="text-xl font-black text-slate-600 dark:text-slate-300 tabular-nums mt-0.5">{bankCount}</div>
                  </div>
                </div>

                <div className="lg:col-span-5 p-3 rounded-2xl bg-indigo-500/[0.06] dark:bg-indigo-500/[0.1] border border-indigo-500/20 flex flex-wrap items-center justify-between gap-2">
                  <div className="text-xs font-bold text-indigo-900 dark:text-indigo-200">
                    انتخاب تصادفی برای مسابقه:
                  </div>
                  <div className="flex items-center gap-1.5">
                    <input
                      type="number"
                      min={1}
                      max={Math.max(1, questions.length)}
                      value={randomPickCount}
                      onChange={(e) => setRandomPickCount(Math.max(1, Number(e.target.value) || 1))}
                      aria-label="تعداد سوال تصادفی"
                      className="w-16 bg-white dark:bg-slate-950 border border-indigo-300/70 dark:border-indigo-500/40 rounded-xl px-2 py-1.5 text-center text-xs font-black tabular-nums text-slate-900 dark:text-white focus:outline-none"
                    />
                    <span className="text-xs text-slate-600 dark:text-slate-300">سوال</span>
                    <button
                      type="button"
                      disabled={questionBusy || questions.length === 0}
                      onClick={handleSelectRandomQuestions}
                      className="px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                    >
                      اعمال
                    </button>
                  </div>
                </div>
              </div>

              {/* Filter Pills + Select All + Bulk Actions */}
              {questions.length > 0 && (
                <div className="flex flex-wrap items-center justify-between gap-3 mb-4 pb-3 border-b border-slate-100 dark:border-white/5">
                  <div className="flex flex-wrap items-center gap-2">
                    <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-600 dark:text-slate-300 cursor-pointer select-none ml-2">
                      <input
                        type="checkbox"
                        checked={filteredQuestions.length > 0 && filteredQuestions.every((q) => selectedQuestions.includes(q.id))}
                        onChange={() =>
                          toggleAllIds(
                            setSelectedQuestions,
                            filteredQuestions.map((q) => q.id),
                            selectedQuestions
                          )
                        }
                        className="w-4 h-4 accent-[#e14974] rounded cursor-pointer"
                      />
                      <span>انتخاب همه</span>
                    </label>
                    {([
                      { id: 'all', label: `همه (${questions.length})` },
                      { id: 'active', label: `فعال در مسابقه (${activeCount})` },
                      { id: 'bank', label: `بانک / غیرفعال (${bankCount})` },
                    ] as const).map((tab) => (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setQuestionFilter(tab.id)}
                        className={`px-3 py-1.5 rounded-full text-xs font-bold transition-all cursor-pointer tabular-nums ${
                          questionFilter === tab.id
                            ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900'
                            : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                        }`}
                      >
                        {tab.label}
                      </button>
                    ))}
                  </div>

                  {selectedQuestions.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        disabled={questionBusy}
                        onClick={() => handleBulkToggleQuestionsActive(true)}
                        className="px-3 py-1.5 rounded-full bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold cursor-pointer tabular-nums disabled:opacity-50"
                      >
                        فعال در مسابقه ({selectedQuestions.length})
                      </button>
                      <button
                        type="button"
                        disabled={questionBusy}
                        onClick={() => handleBulkToggleQuestionsActive(false)}
                        className="px-3 py-1.5 rounded-full bg-slate-200 dark:bg-slate-700 hover:bg-slate-300 dark:hover:bg-slate-600 text-slate-800 dark:text-white text-xs font-bold cursor-pointer tabular-nums disabled:opacity-50"
                      >
                        انتقال به بانک ({selectedQuestions.length})
                      </button>
                      <button
                        type="button"
                        onClick={requestDeleteSelectedQuestions}
                        className="inline-flex items-center gap-1 bg-red-600 hover:bg-red-500 text-white px-3 py-1.5 rounded-full text-xs font-bold cursor-pointer tabular-nums"
                      >
                        <SolarIcon name="trash" className="w-3.5 h-3.5" />
                        <span>حذف ({selectedQuestions.length})</span>
                      </button>
                    </div>
                  )}
                </div>
              )}

              <div className="space-y-4">
                {filteredQuestions.length === 0 ? (
                  <div className="py-10 text-center text-sm text-slate-500 dark:text-slate-400">
                    سوالی در این فیلتر وجود ندارد.
                  </div>
                ) : filteredQuestions.map((q, idx) => {
                  const checked = selectedQuestions.includes(q.id);
                  const isActive = q.active === 1;
                  const matchOrder = activeIndexMap.get(q.id);
                  return (
                    <div
                      key={q.id}
                      className={`border-b border-slate-100 dark:border-white/5 pb-5 last:border-b-0 last:pb-0 flex flex-col md:flex-row items-start md:items-center justify-between gap-4 rounded-2xl transition-all ${
                        checked
                          ? 'bg-rose-500/8 dark:bg-rose-500/12 p-3 -mx-3'
                          : !isActive
                            ? 'opacity-70 hover:opacity-100'
                            : ''
                      }`}
                    >
                      <div className="flex items-start gap-3 min-w-0">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleIdInList(setSelectedQuestions, q.id)}
                          aria-label={`انتخاب سوال ${idx + 1}`}
                          className="w-4 h-4 accent-[#e14974] rounded mt-1 shrink-0 cursor-pointer"
                        />
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2 text-xs font-semibold mb-1.5 tabular-nums">
                            {isActive ? (
                              <span className="px-2 py-0.5 rounded-lg bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 font-black">
                                مسابقه #{matchOrder}
                              </span>
                            ) : (
                              <span className="px-2 py-0.5 rounded-lg bg-slate-200/80 dark:bg-slate-800 text-slate-600 dark:text-slate-400 font-bold">
                                بانک سوالات
                              </span>
                            )}
                            <span className="text-[#e14974] dark:text-rose-400">
                              {q.type === 'true_false' ? 'بله / خیر' : 'چهارگزینه‌ای'} · امتیاز: {q.points} · زمان: {q.time_limit} ثانیه
                            </span>
                          </div>
                          <h4 className="text-slate-900 dark:text-white font-bold text-sm sm:text-base mb-3 leading-relaxed">
                            {q.text}
                          </h4>
                          <div className="flex flex-wrap gap-2">
                            {Array.isArray(q.options) && q.options.map((opt, oIdx) => (
                              <span
                                key={oIdx}
                                className={`text-xs px-3 py-1 rounded-xl border ${
                                  opt === q.correct_answer
                                    ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-400 font-bold'
                                    : 'bg-slate-50 dark:bg-slate-950/60 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300'
                                }`}
                              >
                                {opt}
                              </span>
                            ))}
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          disabled={questionBusy}
                          onClick={() => handleToggleQuestionActive(q)}
                          className={`px-3 py-2 rounded-xl text-xs font-bold cursor-pointer transition-colors whitespace-nowrap disabled:opacity-50 ${
                            isActive
                              ? 'bg-emerald-500/12 hover:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300'
                              : 'bg-slate-100 dark:bg-slate-800 hover:bg-emerald-500/12 text-slate-600 dark:text-slate-300 hover:text-emerald-700 dark:hover:text-emerald-300'
                          }`}
                          title={isActive ? 'خارج کردن از مسابقه فعلی و نگهداری در بانک' : 'فعال کردن برای نمایش در مسابقه فعلی'}
                        >
                          {isActive ? 'در مسابقه ✓' : '+ افزودن به مسابقه'}
                        </button>
                        <button
                          type="button"
                          onClick={() => openEditQuestion(q)}
                          className="p-2.5 bg-slate-100 dark:bg-slate-800 hover:bg-rose-500/10 text-slate-700 dark:text-slate-300 hover:text-[#e14974] dark:hover:text-rose-400 rounded-xl cursor-pointer transition-colors"
                          title="ویرایش"
                        >
                          <SolarIcon name="edit" className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteQuestion(q)}
                          className="p-2.5 bg-red-500/10 hover:bg-red-500/20 text-red-600 dark:text-red-400 rounded-xl cursor-pointer transition-colors"
                          title="حذف"
                        >
                          <SolarIcon name="trash" className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              {showQuestionModal && createPortal(
                <div className="fixed inset-0 z-[100] bg-slate-950/45 dark:bg-black/65 backdrop-blur-sm flex items-center justify-center p-4 font-['Vazirmatn']">
                  <div className="bg-white dark:bg-[#13182a] border border-slate-200/80 dark:border-white/10 rounded-[2rem] p-6 sm:p-8 max-w-lg w-full shadow-[0_28px_80px_-16px_rgba(15,23,42,0.35)] max-h-[90dvh] overflow-y-auto animate-sheet-in">
                    <div className="flex items-center justify-between gap-3 mb-6">
                      <h3 className="text-lg font-black text-slate-900 dark:text-white">
                        {editingQuestion ? 'ویرایش سوال' : 'افزودن سوال جدید'}
                      </h3>
                      <button
                        type="button"
                        onClick={() => setShowQuestionModal(false)}
                        className="w-9 h-9 rounded-full bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-500 dark:text-slate-300 flex items-center justify-center cursor-pointer"
                      >
                        <SolarIcon name="x" className="w-4 h-4" />
                      </button>
                    </div>
                    <form onSubmit={handleSaveQuestion} className="space-y-4">
                      <div>
                        <label className={labelClass}>نوع سوال</label>
                        <select
                          value={qType}
                          onChange={(e) => {
                            const t = e.target.value as any;
                            setQType(t);
                            if (t === 'true_false') setCorrectIndex(0);
                          }}
                          className={inputClass}
                        >
                          <option value="multiple_choice">چهارگزینه‌ای</option>
                          <option value="true_false">بله / خیر (صحیح / غلط)</option>
                        </select>
                      </div>

                      <div>
                        <label className={labelClass}>متن سوال</label>
                        <textarea
                          value={qText}
                          onChange={(e) => setQText(e.target.value)}
                          className={inputClass}
                          rows={3}
                          required
                        />
                      </div>

                      {qType === 'multiple_choice' ? (
                        <div>
                          <label className={labelClass}>گزینه‌ها (۴ گزینه)</label>
                          {qOptions.map((opt, oIdx) => (
                            <input
                              key={oIdx}
                              type="text"
                              value={opt}
                              onChange={(e) => {
                                const newOpts = [...qOptions];
                                newOpts[oIdx] = e.target.value;
                                setQOptions(newOpts);
                              }}
                              className={`${inputClass} mb-2`}
                              required
                            />
                          ))}

                          <label className={`${labelClass} mt-3`}>انتخاب پاسخ درست</label>
                          <select
                            value={correctIndex}
                            onChange={(e) => setCorrectIndex(Number(e.target.value))}
                            className={inputClass}
                          >
                            {qOptions.map((opt, oIdx) => (
                              <option key={oIdx} value={oIdx}>
                                گزینه {oIdx + 1}: {opt || `گزینه ${oIdx + 1}`}
                              </option>
                            ))}
                          </select>
                        </div>
                      ) : (
                        <div>
                          <label className={labelClass}>انتخاب پاسخ درست</label>
                          <select
                            value={correctIndex}
                            onChange={(e) => setCorrectIndex(Number(e.target.value))}
                            className={inputClass}
                          >
                            <option value={0}>صحیح</option>
                            <option value={1}>غلط</option>
                          </select>
                        </div>
                      )}

                      <div className="grid grid-cols-2 gap-3.5">
                        <div>
                          <label className={labelClass}>امتیاز</label>
                          <input
                            type="number"
                            value={qPoints}
                            onChange={(e) => setQPoints(Number(e.target.value))}
                            className={`${inputClass} tabular-nums`}
                          />
                        </div>
                        <div>
                          <label className={labelClass}>زمان (ثانیه)</label>
                          <input
                            type="number"
                            value={qTime}
                            onChange={(e) => setQTime(Number(e.target.value))}
                            className={`${inputClass} tabular-nums`}
                          />
                        </div>
                      </div>

                      <label className="flex items-center gap-2.5 text-xs font-semibold text-slate-700 dark:text-slate-300 cursor-pointer pt-1">
                        <input
                          type="checkbox"
                          checked={qActive}
                          onChange={(e) => setQActive(e.target.checked)}
                          className="w-4 h-4 accent-emerald-600 rounded"
                        />
                        <span>فعال در مسابقه (روی صفحه نمایش داده شود و قرعه‌کشی داشته باشد)</span>
                      </label>

                      <div className="flex justify-end gap-2.5 pt-3">
                        <button
                          type="button"
                          onClick={() => setShowQuestionModal(false)}
                          className="px-6 py-2.5 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 rounded-full text-sm font-medium cursor-pointer"
                        >
                          انصراف
                        </button>
                        <button type="submit" className={primaryBtnClass}>
                          ذخیره سوال
                        </button>
                      </div>
                    </form>
                  </div>
                </div>,
                document.body
              )}
            </div>
            );
          })()}

          {/* Participants Page */}
          {activeTab === 'participants' && (
            <div className={cardClass}>
              <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 mb-6">
                <div>
                  <h3 className="text-lg sm:text-xl font-black text-slate-900 dark:text-white">
                    نتایج و شرکت‌کنندگان مسابقه{' '}
                    <span className="text-sm font-semibold text-slate-500 dark:text-slate-400 tabular-nums">
                      ({participants.length})
                    </span>
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                    برای مشاهده جزئیات پاسخ‌ها روی نام هر شرکت‌کننده کلیک کنید.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <label className="inline-flex items-center gap-2 bg-slate-900 dark:bg-white text-white dark:text-slate-900 hover:opacity-90 px-4 py-2.5 rounded-full text-xs sm:text-sm font-bold transition-all shadow-sm cursor-pointer whitespace-nowrap">
                    <SolarIcon name="upload" className="w-4 h-4" />
                    <span>{sectionImporting === 'participants' ? 'در حال ایمپورت...' : 'ایمپورت فایل'}</span>
                    <input
                      type="file"
                      accept=".xlsx,.csv,.tsv"
                      onChange={(e) => handleSectionImport('participants', e)}
                      disabled={sectionImporting === 'participants'}
                      className="hidden"
                    />
                  </label>
                  <button
                    type="button"
                    onClick={handleExportParticipants}
                    className="inline-flex items-center gap-2 bg-emerald-600 hover:bg-emerald-500 text-white px-4 py-2.5 rounded-full text-xs sm:text-sm font-bold transition-all shadow-sm cursor-pointer whitespace-nowrap"
                  >
                    <SolarIcon name="download" className="w-4 h-4" />
                    <span>خروجی اکسل</span>
                  </button>
                  {selectedParticipants.length > 0 && (
                    <button
                      type="button"
                      onClick={requestDeleteSelectedParticipants}
                      className="inline-flex items-center gap-1.5 bg-red-600 hover:bg-red-500 text-white px-4 py-2.5 rounded-full text-xs sm:text-sm font-bold transition-all shadow-sm cursor-pointer whitespace-nowrap tabular-nums"
                    >
                      <SolarIcon name="trash" className="w-4 h-4" />
                      <span>حذف انتخاب‌شده ({selectedParticipants.length})</span>
                    </button>
                  )}
                  {participants.length > 0 && (
                    <button
                      type="button"
                      onClick={requestDeleteAllParticipants}
                      className="inline-flex items-center gap-1.5 bg-red-500/10 hover:bg-red-500/20 text-red-600 dark:text-red-400 px-4 py-2.5 rounded-full text-xs sm:text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <SolarIcon name="trash" className="w-4 h-4" />
                      <span>حذف همه</span>
                    </button>
                  )}
                </div>
              </div>

              {participants.length === 0 ? (
                <div className="py-12 text-center text-sm text-slate-500 dark:text-slate-400">
                  هنوز کسی در مسابقه شرکت نکرده است.
                </div>
              ) : (
                <div className="overflow-x-auto rounded-2xl border border-slate-200/80 dark:border-white/10">
                  <table className="w-full text-start text-sm">
                    <thead className="bg-slate-50/90 dark:bg-slate-950/60 text-slate-600 dark:text-slate-400 border-b border-slate-200/80 dark:border-white/10">
                      <tr>
                        <th className="p-3.5 w-10">
                          <input
                            type="checkbox"
                            checked={participants.length > 0 && selectedParticipants.length === participants.length}
                            onChange={() =>
                              toggleAllIds(
                                setSelectedParticipants,
                                participants.map((p) => p.id),
                                selectedParticipants
                              )
                            }
                            aria-label="انتخاب همه شرکت‌کنندگان"
                            className="w-4 h-4 accent-[#e14974] rounded cursor-pointer"
                          />
                        </th>
                        <th className="p-3.5 font-semibold whitespace-nowrap">نام و نام خانوادگی</th>
                        <th className="p-3.5 font-semibold whitespace-nowrap">شماره موبایل</th>
                        <th className="p-3.5 font-semibold whitespace-nowrap">امتیاز</th>
                        <th className="p-3.5 font-semibold whitespace-nowrap">پاسخ صحیح</th>
                        <th className="p-3.5 font-semibold whitespace-nowrap">وضعیت</th>
                        <th className="p-3.5 font-semibold whitespace-nowrap">عملیات</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-white/5">
                      {participants.map((p) => {
                        const checked = selectedParticipants.includes(p.id);
                        return (
                          <tr
                            key={p.id}
                            onClick={() => viewParticipantDetails(p.id)}
                            className={`cursor-pointer transition-colors ${
                              checked
                                ? 'bg-rose-500/8 dark:bg-rose-500/12'
                                : 'hover:bg-rose-50/40 dark:hover:bg-white/5'
                            }`}
                          >
                            <td className="p-3.5" onClick={(e) => e.stopPropagation()}>
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={() => toggleIdInList(setSelectedParticipants, p.id)}
                                aria-label={`انتخاب ${p.first_name} ${p.last_name}`}
                                className="w-4 h-4 accent-[#e14974] rounded cursor-pointer"
                              />
                            </td>
                            <td className="p-3.5 font-bold text-slate-900 dark:text-white whitespace-nowrap">{p.first_name} {p.last_name}</td>
                            <td className="p-3.5 text-[#e14974] dark:text-rose-400 tabular-nums whitespace-nowrap">{p.mobile}</td>
                            <td className="p-3.5 font-bold text-amber-600 dark:text-amber-400 tabular-nums">{p.score}</td>
                            <td className="p-3.5 text-emerald-600 dark:text-emerald-400 tabular-nums">{p.correct_count}</td>
                            <td className="p-3.5">
                              <span
                                className={`text-xs font-semibold ${
                                  p.status === 'finished'
                                    ? 'text-emerald-600 dark:text-emerald-400'
                                    : p.status === 'in_progress'
                                      ? 'text-amber-600 dark:text-amber-400'
                                      : 'text-slate-500 dark:text-slate-400'
                                }`}
                              >
                                {p.status === 'finished' ? 'پایان‌یافته' : p.status === 'in_progress' ? 'در حال آزمون' : 'در انتظار'}
                              </span>
                            </td>
                            <td className="p-3.5" onClick={(e) => e.stopPropagation()}>
                              <button
                                type="button"
                                onClick={() => handleDeleteParticipant(p)}
                                className="p-2 bg-red-500/10 hover:bg-red-500/20 text-red-600 dark:text-red-400 rounded-xl transition-colors cursor-pointer"
                                title="حذف نتیجه"
                              >
                                <SolarIcon name="trash" className="w-4 h-4" />
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}

              {showParticipantModal && selectedParticipantResult && createPortal(
                <div className="fixed inset-0 z-[100] bg-slate-950/45 dark:bg-black/65 backdrop-blur-sm flex items-center justify-center p-4 font-['Vazirmatn']">
                  <div className="bg-white dark:bg-[#13182a] border border-slate-200/80 dark:border-white/10 rounded-[2rem] p-6 sm:p-8 max-w-2xl w-full shadow-[0_28px_80px_-16px_rgba(15,23,42,0.35)] max-h-[90dvh] overflow-y-auto animate-sheet-in">
                    <div className="flex justify-between items-start border-b border-slate-100 dark:border-white/10 pb-4 mb-6 gap-3">
                      <div>
                        <h3 className="text-lg sm:text-xl font-black text-slate-900 dark:text-white">
                          جزئیات پاسخ‌های {selectedParticipantResult.session.first_name} {selectedParticipantResult.session.last_name}
                        </h3>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 tabular-nums">
                          امتیاز کل: <strong className="text-[#e14974] dark:text-rose-400">{selectedParticipantResult.session.score}</strong>
                          <span className="mx-2 text-slate-300 dark:text-slate-700">·</span>
                          پاسخ صحیح: <strong className="text-emerald-600 dark:text-emerald-400">{selectedParticipantResult.session.correct_count}</strong>
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setShowParticipantModal(false)}
                        className="w-9 h-9 rounded-full bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-500 dark:text-slate-300 flex items-center justify-center cursor-pointer shrink-0"
                      >
                        <SolarIcon name="x" className="w-4 h-4" />
                      </button>
                    </div>

                    <div className="space-y-3.5">
                      {selectedParticipantResult.answers.map((ans: any, idx: number) => (
                        <div
                          key={ans.id}
                          className={`p-4 rounded-2xl border ${
                            ans.is_correct === 1
                              ? 'bg-emerald-500/5 border-emerald-500/25'
                              : 'bg-red-500/5 border-red-500/25'
                          }`}
                        >
                          <div className="flex justify-between items-center mb-2 gap-2">
                            <span className="text-xs font-bold text-slate-500 dark:text-slate-400 tabular-nums">سوال {idx + 1}</span>
                            <span className={`text-xs font-bold tabular-nums ${ans.is_correct === 1 ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-600 dark:text-red-400'}`}>
                              {ans.is_correct === 1 ? `صحیح (+${ans.points})` : 'اشتباه (۰)'}
                            </span>
                          </div>
                          <h4 className="font-bold text-slate-900 dark:text-white text-sm mb-3">{ans.question_text}</h4>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                            <div className="p-2.5 rounded-xl bg-white/80 dark:bg-slate-950/70 border border-slate-200/70 dark:border-white/5">
                              <span className="text-slate-500 block mb-0.5">پاسخ کاربر</span>
                              <span className={ans.is_correct === 1 ? 'text-emerald-600 dark:text-emerald-400 font-bold' : 'text-red-600 dark:text-red-400 font-bold'}>
                                {ans.selected_answer || 'بدون پاسخ'}
                              </span>
                            </div>
                            <div className="p-2.5 rounded-xl bg-white/80 dark:bg-slate-950/70 border border-slate-200/70 dark:border-white/5">
                              <span className="text-slate-500 block mb-0.5">پاسخ صحیح</span>
                              <span className="text-emerald-600 dark:text-emerald-400 font-bold">{ans.correct_answer}</span>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>

                    <div className="mt-6 flex justify-end">
                      <button
                        type="button"
                        onClick={() => setShowParticipantModal(false)}
                        className="px-7 py-2.5 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-white rounded-full text-sm font-medium cursor-pointer"
                      >
                        بستن
                      </button>
                    </div>
                  </div>
                </div>,
                document.body
              )}
            </div>
          )}

          {/* Draw Page */}
          {activeTab === 'draw' && (
            <div className={`${cardClass} space-y-6`}>
              <div className="flex flex-wrap items-center justify-between gap-4">
                <h3 className="text-lg sm:text-xl font-black text-slate-900 dark:text-white">
                  مدیریت قرعه‌کشی و برندگان{' '}
                  <span className="text-sm font-semibold text-slate-500 dark:text-slate-400 tabular-nums">
                    ({winners.length})
                  </span>
                </h3>
                <div className="flex flex-wrap items-center gap-2">
                  <label className="inline-flex items-center gap-2 bg-slate-900 dark:bg-white text-white dark:text-slate-900 hover:opacity-90 px-4 py-2.5 rounded-full text-xs sm:text-sm font-bold transition-all shadow-sm cursor-pointer whitespace-nowrap">
                    <SolarIcon name="upload" className="w-4 h-4" />
                    <span>{sectionImporting === 'winners' ? 'در حال ایمپورت...' : 'ایمپورت'}</span>
                    <input
                      type="file"
                      accept=".xlsx,.csv,.tsv"
                      onChange={(e) => handleSectionImport('winners', e)}
                      disabled={sectionImporting === 'winners'}
                      className="hidden"
                    />
                  </label>
                  <button
                    type="button"
                    onClick={handleExportWinners}
                    className="inline-flex items-center gap-2 bg-emerald-600 hover:bg-emerald-500 text-white px-4 py-2.5 rounded-full text-xs sm:text-sm font-bold transition-all shadow-sm cursor-pointer whitespace-nowrap"
                  >
                    <SolarIcon name="download" className="w-4 h-4" />
                    <span>خروجی</span>
                  </button>
                  {selectedWinners.length > 0 && (
                    <button
                      type="button"
                      onClick={requestDeleteSelectedWinners}
                      className="inline-flex items-center gap-1.5 bg-red-600 hover:bg-red-500 text-white px-4 py-2.5 rounded-full text-xs sm:text-sm font-bold transition-all shadow-sm cursor-pointer whitespace-nowrap tabular-nums"
                    >
                      <SolarIcon name="trash" className="w-4 h-4" />
                      <span>حذف انتخاب‌شده ({selectedWinners.length})</span>
                    </button>
                  )}
                  {winners.length > 0 && (
                    <button
                      type="button"
                      onClick={requestDeleteAllWinners}
                      className="inline-flex items-center gap-1.5 bg-red-500/10 hover:bg-red-500/20 text-red-600 dark:text-red-400 px-4 py-2.5 rounded-full text-xs sm:text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <SolarIcon name="trash" className="w-4 h-4" />
                      <span>حذف همه</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      const nextActive = settings?.draw_active !== 1;
                      requestConfirm({
                        title: nextActive ? 'فعال‌سازی صفحه قرعه‌کشی' : 'غیرفعال‌سازی قرعه‌کشی',
                        description: nextActive
                          ? 'پس از فعال‌سازی، شرکت‌کنندگان به صورت خودکار به صفحه قرعه‌کشی زنده هدایت می‌شوند.'
                          : 'آیا می‌خواهید وضعیت فعال‌بودن قرعه‌کشی را خاموش کنید؟',
                        confirmLabel: nextActive ? 'بله، فعال شود' : 'غیرفعال شود',
                        tone: nextActive ? 'success' : 'warning',
                        icon: 'gift',
                        action: async () => {
                          await api.activateDraw(nextActive);
                          await loadAdminData();
                        }
                      });
                    }}
                    className={`px-5 py-2.5 rounded-full text-xs sm:text-sm font-bold transition-all cursor-pointer whitespace-nowrap ${
                      settings?.draw_active === 1
                        ? 'bg-emerald-600 hover:bg-emerald-500 text-white shadow-sm'
                        : 'bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700'
                    }`}
                  >
                    {settings?.draw_active === 1 ? 'قرعه‌کشی فعال است' : 'فعال‌سازی قرعه‌کشی'}
                  </button>
                </div>
              </div>

              {winners.length > 0 && (
                <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-600 dark:text-slate-300 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={winners.length > 0 && selectedWinners.length === winners.length}
                    onChange={() =>
                      toggleAllIds(
                        setSelectedWinners,
                        winners.map((w) => w.id),
                        selectedWinners
                      )
                    }
                    className="w-4 h-4 accent-[#e14974] rounded cursor-pointer"
                  />
                  <span>انتخاب همه برندگان</span>
                </label>
              )}

              <div className="divide-y divide-slate-100 dark:divide-white/5">
                {winners.length === 0 ? (
                  <div className="text-center py-10 text-sm text-slate-500 dark:text-slate-400">
                    هنوز برنده‌ای انتخاب نشده است.
                  </div>
                ) : (
                  winners.map((w) => {
                    const checked = selectedWinners.includes(w.id);
                    return (
                      <div
                        key={w.id}
                        className={`py-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl transition-colors ${
                          checked ? 'bg-rose-500/8 dark:bg-rose-500/12 px-3 -mx-3' : ''
                        }`}
                      >
                        <div className="flex items-start gap-3">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleIdInList(setSelectedWinners, w.id)}
                            aria-label={`انتخاب ${w.first_name} ${w.last_name}`}
                            className="w-4 h-4 accent-[#e14974] rounded mt-1 shrink-0 cursor-pointer"
                          />
                          <div className="space-y-0.5">
                            <span className="text-xs text-[#e14974] dark:text-rose-400 font-bold tabular-nums">
                              {formatWinnerBadge(w, settings?.winner_rank_label)}
                            </span>
                            <h4 className="text-slate-900 dark:text-white font-bold">{w.first_name} {w.last_name}</h4>
                            <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-slate-500 dark:text-slate-400">
                              <span className="tabular-nums" dir="ltr">{w.mobile}</span>
                              {w.organization && <span>{w.organization}</span>}
                              {w.selected_answer && (
                                <span>پاسخ: <strong className="text-emerald-600 dark:text-emerald-400">{w.selected_answer}</strong></span>
                              )}
                            </div>
                          </div>
                        </div>
                        <div className="flex items-center gap-3">
                          <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
                            {w.prize_title}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleDeleteWinner(w)}
                            className="p-2 bg-red-500/10 hover:bg-red-500/20 text-red-600 dark:text-red-400 rounded-xl transition-colors cursor-pointer"
                            title="حذف برنده"
                          >
                            <SolarIcon name="trash" className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          )}

          {/* Settings Page — Cleanly Organized into Dedicated Sub-Tabs */}
          {activeTab === 'settings' && settings && (
            <div className={cardClass}>
              {/* Settings Sub-Tab Bar */}
              <div className="flex overflow-x-auto gap-1.5 border-b border-slate-100 dark:border-white/10 pb-4 mb-6 scrollbar-none">
                {SETTINGS_SUBTABS.map((sub) => {
                  const active = settingsSubTab === sub.id;
                  return (
                    <button
                      key={sub.id}
                      type="button"
                      onClick={() => {
                        setSettingsSubTab(sub.id);
                        setSettingsMsg(null);
                        setPassMsg(null);
                      }}
                      className={`inline-flex items-center gap-2 px-4 py-2 rounded-full text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0 transition-all cursor-pointer ${
                        active
                          ? 'bg-rose-500/12 text-[#e14974] dark:text-rose-400'
                          : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-white/5 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      <SolarIcon name={sub.icon} className="w-4 h-4" />
                      <span>{sub.label}</span>
                    </button>
                  );
                })}
              </div>

              {settingsSubTab !== 'security' ? (
                <form onSubmit={handleSaveSettings} className="space-y-6">
                  {settingsMsg && (
                    <div
                      className={`p-4 rounded-2xl text-sm flex items-center gap-2 ${
                        settingsMsg.success
                          ? 'bg-emerald-500/10 border border-emerald-500/25 text-emerald-700 dark:text-emerald-400'
                          : 'bg-red-500/10 border border-red-500/25 text-red-600 dark:text-red-400'
                      }`}
                    >
                      <SolarIcon name={settingsMsg.success ? 'check-circle' : 'alert-circle'} className="w-5 h-5 shrink-0" />
                      <span>{settingsMsg.text}</span>
                    </div>
                  )}

                  {/* Sub-tab 1: Identity & Logo */}
                  {settingsSubTab === 'identity' && (
                    <div className="space-y-5">
                      <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                        عنوان تب مرورگر، آیکون یا لوگوی بالای صفحه و متون کنار آیکون را تنظیم کنید. هر فیلد اختیاری خالی، در سایت مخفی می‌شود.
                      </p>

                      {/* Live Header Preview */}
                      <div className="p-4 rounded-2xl bg-slate-50/90 dark:bg-slate-950/60 border border-slate-200/80 dark:border-white/10 flex items-center gap-3">
                        <div className="w-11 h-11 rounded-xl bg-rose-500/10 dark:bg-rose-500/15 text-[#e14974] dark:text-rose-400 flex items-center justify-center shrink-0 overflow-hidden">
                          {safeImageUrl(settings.header_logo_url) ? (
                            <img src={safeImageUrl(settings.header_logo_url)} alt="پیش‌نمایش لوگو" className="w-full h-full object-contain p-1 bg-white/95 dark:bg-slate-900/80" />
                          ) : (
                            <SolarIcon name={settings.header_icon || 'shield'} className="w-5 h-5" />
                          )}
                        </div>
                        {(settings.event_title?.trim() || settings.event_subtitle?.trim()) && (
                          <div className="min-w-0">
                            {settings.event_title?.trim() && (
                              <div className="text-sm font-bold text-slate-900 dark:text-white truncate">{settings.event_title.trim()}</div>
                            )}
                            {settings.event_subtitle?.trim() && (
                              <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">{settings.event_subtitle.trim()}</div>
                            )}
                          </div>
                        )}
                        <span className="ms-auto text-[11px] text-slate-500 dark:text-slate-400 shrink-0">پیش‌نمایش زنده</span>
                      </div>

                      <div>
                        <label className={labelClass}>عنوان تب مرورگر (Title)</label>
                        <input
                          type="text"
                          value={settings.site_title || ''}
                          onChange={(e) => setSettings({ ...settings, site_title: e.target.value })}
                          className={inputClass}
                        />
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div>
                          <label className={labelClass}>عنوان اصلی کنار آیکون (هدر)</label>
                          <input
                            type="text"
                            value={settings.event_title || ''}
                            onChange={(e) => setSettings({ ...settings, event_title: e.target.value })}
                            className={inputClass}
                          />
                        </div>
                        <div>
                          <label className={labelClass}>زیرعنوان کنار آیکون (هدر)</label>
                          <input
                            type="text"
                            value={settings.event_subtitle || ''}
                            onChange={(e) => setSettings({ ...settings, event_subtitle: e.target.value })}
                            className={inputClass}
                          />
                        </div>
                      </div>

                      <div>
                        <label className={labelClass}>انتخاب آیکون بالای صفحه</label>
                        <div className="grid grid-cols-4 sm:grid-cols-6 gap-2">
                          {HEADER_ICON_OPTIONS.map((opt) => {
                            const active = (settings.header_icon || 'shield') === opt.name && !settings.header_logo_url;
                            return (
                              <button
                                key={opt.name}
                                type="button"
                                onClick={() => setSettings({ ...settings, header_icon: opt.name, header_logo_url: '' })}
                                className={`flex flex-col items-center justify-center gap-1.5 py-3 px-2 rounded-2xl border text-xs transition-all cursor-pointer ${
                                  active
                                    ? 'bg-rose-500/10 border-[#e14974] text-[#e14974] dark:text-rose-400 font-bold'
                                    : 'bg-slate-50/80 dark:bg-slate-950/60 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:border-rose-300 dark:hover:border-rose-500/40'
                                }`}
                              >
                                <SolarIcon name={opt.name} className="w-5 h-5" />
                                <span>{opt.label}</span>
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      <div className="space-y-3 pt-2 border-t border-slate-100 dark:border-white/5">
                        <label className={labelClass}>آپلود تصویر آیکون / لوگوی اختصاصی (اختیاری)</label>
                        <div className="flex flex-wrap items-center gap-3">
                          <label className={`${primaryBtnClass} py-2.5 px-5`}>
                            <SolarIcon name="download" className="w-4 h-4 rotate-180" />
                            <span>انتخاب تصویر از دستگاه</span>
                            <input
                              type="file"
                              accept="image/png,image/jpeg,image/webp,image/gif"
                              onChange={handleLogoFileUpload}
                              className="hidden"
                            />
                          </label>
                          {settings.header_logo_url && (
                            <button
                              type="button"
                              onClick={() => setSettings({ ...settings, header_logo_url: '' })}
                              className="inline-flex items-center gap-1.5 bg-red-500/10 hover:bg-red-500/20 text-red-600 dark:text-red-400 px-5 py-2.5 rounded-full text-sm font-medium cursor-pointer transition-colors"
                            >
                              <SolarIcon name="trash" className="w-4 h-4" />
                              <span>حذف تصویر</span>
                            </button>
                          )}
                          <span className="text-xs text-slate-500 dark:text-slate-400">
                            PNG، JPG، WebP یا GIF (حداکثر ۲ مگابایت)
                          </span>
                        </div>
                        <div>
                          <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1.5">
                            یا وارد کردن لینک مستقیم تصویر (اختیاری)
                          </label>
                          <input
                            type="text"
                            dir="ltr"
                            value={settings.header_logo_url?.startsWith('data:') ? '' : (settings.header_logo_url || '')}
                            onChange={(e) => setSettings({ ...settings, header_logo_url: e.target.value })}
                            placeholder={
                              settings.header_logo_url?.startsWith('data:')
                                ? 'تصویر آپلودشده انتخاب شده است'
                                : 'https://example.com/logo.png'
                            }
                            className={inputClass}
                          />
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Sub-tab 2: Top Navigation */}
                  {settingsSubTab === 'navigation' && (
                    <div className="space-y-5">
                      <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                        نمایش یا مخفی‌کردن و متن هر لینک منوی بالا را تعیین کنید. اگر هیچ تیکی فعال نباشد، کل نوار بالا مخفی می‌شود. مسیر فعلی پنل مدیریت:{' '}
                        <span className="text-[#e14974] dark:text-rose-400 font-semibold" dir="ltr">{window.location.pathname}</span>
                      </p>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        {[
                          { toggleKey: 'show_nav_home' as const, labelKey: 'nav_home_label' as const, title: 'لینک صفحه ثبت‌نام' },
                          { toggleKey: 'show_nav_competition' as const, labelKey: 'nav_competition_label' as const, title: 'لینک مسابقه آنلاین' },
                          { toggleKey: 'show_nav_draw' as const, labelKey: 'nav_draw_label' as const, title: 'لینک قرعه‌کشی زنده' },
                          { toggleKey: 'show_nav_ticket' as const, labelKey: 'nav_ticket_label' as const, title: 'لینک پیگیری بلیت' },
                          { toggleKey: 'show_nav_presentation' as const, labelKey: 'nav_presentation_label' as const, title: 'لینک ارائه کلیدی (پاورپوینت)' },
                          { toggleKey: 'show_nav_timeline' as const, labelKey: 'nav_timeline_label' as const, title: 'لینک سین جلسه (زمان‌بندی برنامه)' },
                        ].map((item) => (
                          <div
                            key={item.toggleKey}
                            className="bg-slate-50/80 dark:bg-slate-950/60 border border-slate-200/80 dark:border-white/10 rounded-2xl p-4 space-y-3"
                          >
                            <label className="flex items-center gap-2.5 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={settings[item.toggleKey] === 1}
                                onChange={(e) => setSettings({ ...settings, [item.toggleKey]: e.target.checked ? 1 : 0 })}
                                className="w-4 h-4 accent-[#e14974] rounded"
                              />
                              <span className="text-sm font-semibold text-slate-800 dark:text-slate-200">{item.title}</span>
                            </label>
                            <input
                              type="text"
                              value={settings[item.labelKey] || ''}
                              onChange={(e) => setSettings({ ...settings, [item.labelKey]: e.target.value })}
                              placeholder="متن نمایشی لینک"
                              className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700/80 rounded-xl px-3.5 py-2.5 text-slate-900 dark:text-white text-sm focus:outline-none focus:border-rose-400 focus:ring-4 focus:ring-rose-500/10 transition-all"
                            />
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Sub-tab 3: Home Page & Event Details */}
                  {settingsSubTab === 'home' && (
                    <div className="space-y-4">
                      <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed mb-2">
                        متون صفحه اصلی، اطلاعات زمان و مکان و عنوان فرم ثبت‌نام داخل باتم‌شیت را تنظیم کنید.
                      </p>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div>
                          <label className={labelClass}>متن بالای عنوان (Kicker)</label>
                          <input
                            type="text"
                            value={settings.hero_badge_text || ''}
                            onChange={(e) => setSettings({ ...settings, hero_badge_text: e.target.value })}
                            className={inputClass}
                          />
                        </div>
                        <div>
                          <label className={labelClass}>تیتر اصلی صفحه</label>
                          <input
                            type="text"
                            value={settings.hero_title || ''}
                            onChange={(e) => setSettings({ ...settings, hero_title: e.target.value })}
                            className={inputClass}
                          />
                        </div>
                      </div>

                      <div>
                        <label className={labelClass}>توضیحات صفحه اصلی</label>
                        <textarea
                          rows={3}
                          value={settings.event_description || ''}
                          onChange={(e) => setSettings({ ...settings, event_description: e.target.value })}
                          className={inputClass}
                        />
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                        <div>
                          <label className={labelClass}>تاریخ برگزاری</label>
                          <input
                            type="text"
                            value={settings.event_date || ''}
                            onChange={(e) => setSettings({ ...settings, event_date: e.target.value })}
                            className={inputClass}
                          />
                        </div>
                        <div>
                          <label className={labelClass}>ساعت شروع</label>
                          <input
                            type="text"
                            dir="ltr"
                            value={settings.start_time || ''}
                            onChange={(e) => setSettings({ ...settings, start_time: e.target.value })}
                            className={`${inputClass} tabular-nums`}
                          />
                        </div>
                        <div>
                          <label className={labelClass}>ساعت پایان</label>
                          <input
                            type="text"
                            dir="ltr"
                            value={settings.end_time || ''}
                            onChange={(e) => setSettings({ ...settings, end_time: e.target.value })}
                            className={`${inputClass} tabular-nums`}
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div>
                          <label className={labelClass}>محل برگزاری</label>
                          <input
                            type="text"
                            value={settings.venue || ''}
                            onChange={(e) => setSettings({ ...settings, venue: e.target.value })}
                            className={inputClass}
                          />
                        </div>
                        <div>
                          <label className={labelClass}>آدرس دقیق (نمایش روی بلیت)</label>
                          <input
                            type="text"
                            value={settings.address || ''}
                            onChange={(e) => setSettings({ ...settings, address: e.target.value })}
                            className={inputClass}
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div>
                          <label className={labelClass}>عنوان فرم ثبت‌نام (باتم‌شیت)</label>
                          <input
                            type="text"
                            value={settings.register_form_title || ''}
                            onChange={(e) => setSettings({ ...settings, register_form_title: e.target.value })}
                            className={inputClass}
                          />
                        </div>
                        <div>
                          <label className={labelClass}>متن دکمه ثبت‌نام</label>
                          <input
                            type="text"
                            value={settings.register_button_text || ''}
                            onChange={(e) => setSettings({ ...settings, register_button_text: e.target.value })}
                            className={inputClass}
                          />
                        </div>
                      </div>

                      <div className="p-4 rounded-2xl bg-slate-50/80 dark:bg-slate-950/60 border border-slate-200/80 dark:border-white/10 space-y-3">
                        <label className="flex items-center gap-2.5 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={(settings.registration_open ?? 1) === 1}
                            onChange={(e) => setSettings({ ...settings, registration_open: e.target.checked ? 1 : 0 })}
                            className="w-4 h-4 accent-[#e14974]"
                          />
                          <span className="text-sm font-bold text-slate-800 dark:text-slate-100">
                            دکمه ثبت‌نام در صفحه اصلی فعال باشد (امکان ثبت‌نام عمومی)
                          </span>
                        </label>
                        <div>
                          <label className={labelClass}>پیام نمایشی هنگام بسته بودن ثبت‌نام</label>
                          <input
                            type="text"
                            value={settings.registration_closed_message || ''}
                            onChange={(e) => setSettings({ ...settings, registration_closed_message: e.target.value })}
                            placeholder="مهلت ثبت‌نام رویداد به پایان رسیده است."
                            className={inputClass}
                          />
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Sub-tab 4: Competition Modes & Rules */}
                  {settingsSubTab === 'competition' && (
                    <div className="space-y-6">
                      <div>
                        <label className={labelClass}>نوع برگزاری مسابقه</label>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 mt-2">
                          <button
                            type="button"
                            onClick={() => setSettings({ ...settings, competition_mode: 'timed_quiz' })}
                            className={`text-start p-5 rounded-2xl border transition-all cursor-pointer space-y-1.5 ${
                              (settings.competition_mode || 'timed_quiz') === 'timed_quiz'
                                ? 'bg-rose-500/8 border-[#e14974] dark:border-rose-400 shadow-sm'
                                : 'bg-slate-50/80 dark:bg-slate-950/60 border-slate-200/80 dark:border-white/10 hover:border-rose-300'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-black text-sm text-slate-900 dark:text-white">
                                ۱. آزمون زمان‌دار کامل
                              </span>
                              {(settings.competition_mode || 'timed_quiz') === 'timed_quiz' && (
                                <SolarIcon name="check-circle" className="w-5 h-5 text-[#e14974] dark:text-rose-400 shrink-0" />
                              )}
                            </div>
                            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                              تایمر کلی همگام برای کل آزمون (مثلاً ۵ دقیقه)؛ کاربر آزادانه بین سوالات قبلی/بعدی جابه‌جا می‌شود و پس از پایان، قرعه‌کشی از بین واجدین شرایط انجام می‌گیرد.
                            </p>
                          </button>

                          <button
                            type="button"
                            onClick={() => setSettings({ ...settings, competition_mode: 'live_question_draw' })}
                            className={`text-start p-5 rounded-2xl border transition-all cursor-pointer space-y-1.5 ${
                              settings.competition_mode === 'live_question_draw'
                                ? 'bg-rose-500/8 border-[#e14974] dark:border-rose-400 shadow-sm'
                                : 'bg-slate-50/80 dark:bg-slate-950/60 border-slate-200/80 dark:border-white/10 hover:border-rose-300'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-black text-sm text-slate-900 dark:text-white">
                                ۲. سوال‌به‌سوال با قرعه‌کشی فوری
                              </span>
                              {settings.competition_mode === 'live_question_draw' && (
                                <SolarIcon name="check-circle" className="w-5 h-5 text-[#e14974] dark:text-rose-400 shrink-0" />
                              )}
                            </div>
                            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                              هر سوال زمان مشخص دارد؛ پس از اتمام زمان سوال، آمار آنلاین‌ها و پاسخ‌های صحیح نمایش داده می‌شود و با زدن دکمه «شروع قرعه‌کشی»، گردونه ۱۱ رقمی شماره برنده به‌صورت همگام برای همه می‌چرخد.
                            </p>
                          </button>
                        </div>
                      </div>

                      {/* Timing settings */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-5 border-t border-slate-100 dark:border-white/5">
                        <div>
                          <label className={labelClass}>مدت کل آزمون زمان‌دار (دقیقه)</label>
                          <input
                            type="number"
                            min={1}
                            max={180}
                            value={Math.max(1, Math.round(Number(settings.quiz_duration_seconds || 300) / 60))}
                            onChange={(e) => {
                              const mins = Math.max(1, Math.min(180, Number(e.target.value) || 1));
                              setSettings({ ...settings, quiz_duration_seconds: mins * 60 });
                            }}
                            className={`${inputClass} tabular-nums`}
                          />
                        </div>
                        <div>
                          <label className={labelClass}>زمان پیش‌فرض هر سوال در حالت زنده (ثانیه)</label>
                          <input
                            type="number"
                            min={5}
                            max={300}
                            value={Number(settings.question_time_limit || 30)}
                            onChange={(e) =>
                              setSettings({
                                ...settings,
                                question_time_limit: Math.max(5, Math.min(300, Number(e.target.value) || 30))
                              })
                            }
                            className={`${inputClass} tabular-nums`}
                          />
                        </div>
                      </div>

                      {/* Eligibility & Prize rules */}
                      <div className="space-y-4 pt-5 border-t border-slate-100 dark:border-white/5">
                        <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                          شرایط قبولی و قرعه‌کشی
                        </h4>
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                          <div>
                            <label className={labelClass}>واحد حد نصاب قبولی</label>
                            <select
                              value={settings.passing_score_mode || 'percent'}
                              onChange={(e) =>
                                setSettings({
                                  ...settings,
                                  passing_score_mode: e.target.value === 'points' ? 'points' : 'percent'
                                })
                              }
                              className={inputClass}
                            >
                              <option value="percent">درصد از کل امتیاز</option>
                              <option value="points">امتیاز خام</option>
                            </select>
                          </div>
                          <div>
                            <label className={labelClass}>
                              حداقل نصاب ({settings.passing_score_mode === 'points' ? 'امتیاز' : 'درصد'})
                            </label>
                            <input
                              type="number"
                              min={0}
                              max={settings.passing_score_mode === 'points' ? 10000 : 100}
                              value={Number(settings.min_passing_score ?? 0)}
                              onChange={(e) => {
                                const raw = e.target.value === '' ? 0 : Math.max(0, Number(e.target.value));
                                setSettings({ ...settings, min_passing_score: Number.isFinite(raw) ? raw : 0 });
                              }}
                              className={`${inputClass} tabular-nums`}
                            />
                          </div>
                          <div>
                            <label className={labelClass}>حداقل تعداد پاسخ صحیح</label>
                            <input
                              type="number"
                              min={0}
                              max={500}
                              value={Number(settings.min_correct_count ?? 0)}
                              onChange={(e) => {
                                const raw = e.target.value === '' ? 0 : Math.max(0, Number(e.target.value));
                                setSettings({ ...settings, min_correct_count: Number.isFinite(raw) ? raw : 0 });
                              }}
                              className={`${inputClass} tabular-nums`}
                            />
                          </div>
                          <div>
                            <label className={labelClass}>تعداد کل برندگان</label>
                            <input
                              type="number"
                              min={1}
                              max={500}
                              value={Number(settings.prize_count || 5)}
                              onChange={(e) =>
                                setSettings({
                                  ...settings,
                                  prize_count: Math.max(1, Number(e.target.value) || 1)
                                })
                              }
                              className={`${inputClass} tabular-nums`}
                            />
                          </div>
                        </div>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          اگر حداقل نصاب و حداقل پاسخ صحیح را روی <strong className="tabular-nums">۰</strong> بگذارید، تمام شرکت‌کنندگان واجد شرایط قرعه‌کشی خواهند بود.
                        </p>
                      </div>

                      {/* Repeat winner & answering rules */}
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-5 border-t border-slate-100 dark:border-white/5">
                        <label className="flex items-start gap-3 p-4 rounded-2xl bg-slate-50/80 dark:bg-slate-950/60 border border-slate-200/80 dark:border-white/10 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={settings.allow_repeat_winners === 1}
                            onChange={(e) =>
                              setSettings({ ...settings, allow_repeat_winners: e.target.checked ? 1 : 0 })
                            }
                            className="w-4 h-4 accent-[#e14974] rounded mt-0.5 shrink-0"
                          />
                          <div>
                            <span className="text-sm font-bold text-slate-900 dark:text-white block">
                              مجاز بودن برنده تکراری
                            </span>
                            <span className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                              در صورت غیرفعال بودن، فردی که یک‌بار برنده شده در قرعه‌کشی‌های بعدی دوباره انتخاب نمی‌شود.
                            </span>
                          </div>
                        </label>

                        <label className="flex items-start gap-3 p-4 rounded-2xl bg-slate-50/80 dark:bg-slate-950/60 border border-slate-200/80 dark:border-white/10 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={settings.allow_winners_to_answer === 1}
                            onChange={(e) =>
                              setSettings({ ...settings, allow_winners_to_answer: e.target.checked ? 1 : 0 })
                            }
                            className="w-4 h-4 accent-[#e14974] rounded mt-0.5 shrink-0"
                          />
                          <div>
                            <span className="text-sm font-bold text-slate-900 dark:text-white block">
                              امکان پاسخ‌دهی برندگان قبلی
                            </span>
                            <span className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                              در حالت سوال‌به‌سوال، مشخص می‌کند افرادی که برنده شده‌اند باز هم بتوانند به سوالات بعدی پاسخ دهند یا خیر.
                            </span>
                          </div>
                        </label>
                      </div>

                      {/* Configurable Winner Position Label (replaces "رتبه") */}
                      <div className="pt-5 border-t border-slate-100 dark:border-white/5 space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <label className={`${labelClass} !mb-0`}>
                            برچسب نمایش شماره برنده (به جای «رتبه»)
                          </label>
                          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-gradient-to-l from-[#e14974] to-[#f4824f] text-white text-[11px] font-bold tabular-nums">
                            پیش‌نمایش: {(settings.winner_rank_label || '').trim() || 'سوال'} ۱
                          </span>
                        </div>
                        <div className="flex flex-col sm:flex-row gap-3">
                          <input
                            type="text"
                            maxLength={40}
                            value={settings.winner_rank_label ?? 'سوال'}
                            onChange={(e) => setSettings({ ...settings, winner_rank_label: e.target.value })}
                            placeholder="مثلاً: سوال یا برنده سوال شماره"
                            className={`${inputClass} sm:max-w-xs`}
                          />
                          <div className="flex flex-wrap items-center gap-1.5">
                            {['سوال', 'برنده سوال', 'برنده سوال شماره', 'جایزه', 'قرعه‌کشی', 'نفر'].map((preset) => (
                              <button
                                key={preset}
                                type="button"
                                onClick={() => setSettings({ ...settings, winner_rank_label: preset })}
                                className={`px-3 py-1.5 rounded-full text-xs font-bold transition-colors cursor-pointer ${
                                  ((settings.winner_rank_label || '').trim() || 'سوال') === preset
                                    ? 'bg-[#e14974] text-white'
                                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                                }`}
                              >
                                {preset}
                              </button>
                            ))}
                          </div>
                        </div>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          این عبارت در صفحه پایانی مسابقه، صفحه قرعه‌کشی زنده، مودال اعلام برنده و گزارش‌های پنل مدیریت به جای کلمه «رتبه» نمایش داده می‌شود.
                        </p>
                      </div>
                    </div>
                  )}

                  {/* Sub-tab 5: Ticket, Competition & Draw Page Texts */}
                  {settingsSubTab === 'pages' && (
                    <div className="space-y-6">
                      {/* Ticket search */}
                      <div className="space-y-4">
                        <h4 className="text-sm font-bold text-slate-900 dark:text-white">صفحه پیگیری بلیت</h4>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                          <div>
                            <label className={labelClass}>عنوان صفحه</label>
                            <input
                              type="text"
                              value={settings.ticket_search_title || ''}
                              onChange={(e) => setSettings({ ...settings, ticket_search_title: e.target.value })}
                              className={inputClass}
                            />
                          </div>
                          <div>
                            <label className={labelClass}>متن دکمه جستجو</label>
                            <input
                              type="text"
                              value={settings.ticket_search_button_text || ''}
                              onChange={(e) => setSettings({ ...settings, ticket_search_button_text: e.target.value })}
                              className={inputClass}
                            />
                          </div>
                        </div>
                        <div>
                          <label className={labelClass}>توضیحات</label>
                          <input
                            type="text"
                            value={settings.ticket_search_description || ''}
                            onChange={(e) => setSettings({ ...settings, ticket_search_description: e.target.value })}
                            className={inputClass}
                          />
                        </div>
                        <div>
                          <label className={labelClass}>متن راهنمای داخل کادر جستجو (Placeholder - اختیاری)</label>
                          <input
                            type="text"
                            value={settings.ticket_search_placeholder || ''}
                            onChange={(e) => setSettings({ ...settings, ticket_search_placeholder: e.target.value })}
                            className={inputClass}
                          />
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                            اگر خالی باشد، داخل کادر جستجو هیچ متنی نمایش داده نمی‌شود.
                          </p>
                        </div>
                      </div>

                      {/* Competition */}
                      <div className="pt-5 border-t border-slate-100 dark:border-white/5 space-y-4">
                        <h4 className="text-sm font-bold text-slate-900 dark:text-white">صفحه مسابقه آنلاین</h4>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                          <div>
                            <label className={labelClass}>عنوان ورود</label>
                            <input
                              type="text"
                              value={settings.competition_title || ''}
                              onChange={(e) => setSettings({ ...settings, competition_title: e.target.value })}
                              className={inputClass}
                            />
                          </div>
                          <div>
                            <label className={labelClass}>توضیحات</label>
                            <input
                              type="text"
                              value={settings.competition_description || ''}
                              onChange={(e) => setSettings({ ...settings, competition_description: e.target.value })}
                              className={inputClass}
                            />
                          </div>
                        </div>
                      </div>

                      {/* Draw */}
                      <div className="pt-5 border-t border-slate-100 dark:border-white/5 space-y-4">
                        <h4 className="text-sm font-bold text-slate-900 dark:text-white">صفحه قرعه‌کشی و قوانین</h4>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                          <div>
                            <label className={labelClass}>متن بالای عنوان (Kicker)</label>
                            <input
                              type="text"
                              value={settings.draw_badge_text || ''}
                              onChange={(e) => setSettings({ ...settings, draw_badge_text: e.target.value })}
                              className={inputClass}
                            />
                          </div>
                          <div>
                            <label className={labelClass}>عنوان صفحه</label>
                            <input
                              type="text"
                              value={settings.draw_title || ''}
                              onChange={(e) => setSettings({ ...settings, draw_title: e.target.value })}
                              className={inputClass}
                            />
                          </div>
                        </div>
                        <div>
                          <label className={labelClass}>توضیحات</label>
                          <textarea
                            rows={2}
                            value={settings.draw_description || ''}
                            onChange={(e) => setSettings({ ...settings, draw_description: e.target.value })}
                            className={inputClass}
                          />
                        </div>
                      </div>
                    </div>
                  )}

                  <div className="flex justify-end pt-4 border-t border-slate-100 dark:border-white/5">
                    <button type="submit" className={`${primaryBtnClass} px-9 py-3.5`}>
                      <SolarIcon name="check-circle" className="w-5 h-5" />
                      <span>ذخیره و اعمال تنظیمات</span>
                    </button>
                  </div>
                </form>
              ) : (
                /* Sub-tab 5: Security & Admin Password */
                <div className="space-y-5 max-w-md">
                  <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                    برای حفظ امنیت پنل مدیریت، رمز عبور پیش‌فرض را تغییر دهید.
                  </p>
                  {passMsg && (
                    <div
                      className={`p-4 rounded-2xl text-sm flex items-center gap-2 ${
                        passMsg.success
                          ? 'bg-emerald-500/10 border border-emerald-500/25 text-emerald-700 dark:text-emerald-400'
                          : 'bg-red-500/10 border border-red-500/25 text-red-600 dark:text-red-400'
                      }`}
                    >
                      <SolarIcon name={passMsg.success ? 'check-circle' : 'alert-circle'} className="w-5 h-5 shrink-0" />
                      <span>{passMsg.text}</span>
                    </div>
                  )}
                  <form onSubmit={handleChangePassword} className="space-y-4">
                    <div>
                      <label className={labelClass}>رمز عبور فعلی</label>
                      <input
                        type="password"
                        value={currentPass}
                        onChange={(e) => setCurrentPass(e.target.value)}
                        className={inputClass}
                        required
                      />
                    </div>
                    <div>
                      <label className={labelClass}>رمز عبور جدید (حداقل ۸ کاراکتر)</label>
                      <input
                        type="password"
                        autoComplete="new-password"
                        minLength={8}
                        value={newPass}
                        onChange={(e) => setNewPass(e.target.value)}
                        className={inputClass}
                        required
                      />
                    </div>
                    <button type="submit" className={`${primaryBtnClass} px-8`}>
                      تغییر رمز عبور
                    </button>
                  </form>
                </div>
              )}
            </div>
          )}

          {/* Event Logs Page */}
          {activeTab === 'logs' && (
            <div className={`${cardClass} space-y-5`}>
              <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                <div>
                  <h3 className="text-lg sm:text-xl font-black text-slate-900 dark:text-white">
                    لاگ رویدادهای سامانه{' '}
                    <span className="text-sm font-semibold text-slate-500 dark:text-slate-400 tabular-nums">
                      ({auditLogs.length}{auditLogTotal > auditLogs.length ? ` از ${auditLogTotal}` : ''})
                    </span>
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                    تمام فعالیت‌های مهم شامل ثبت‌نام، ورود مدیر، مسابقه، قرعه‌کشی، ایمپورت و بکاپ در اینجا ثبت می‌شوند.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => fetchAuditLogs()}
                    disabled={auditLogsLoading}
                    className="inline-flex items-center gap-1.5 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 px-4 py-2.5 rounded-full text-xs sm:text-sm font-semibold cursor-pointer transition-colors disabled:opacity-50"
                  >
                    <SolarIcon name="clock" className="w-4 h-4" />
                    <span>{auditLogsLoading ? 'در حال دریافت...' : 'بروزرسانی'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleExportLogs}
                    disabled={auditLogs.length === 0}
                    className="inline-flex items-center gap-1.5 bg-emerald-600 hover:bg-emerald-500 text-white px-4 py-2.5 rounded-full text-xs sm:text-sm font-bold cursor-pointer transition-all disabled:opacity-40"
                  >
                    <SolarIcon name="download" className="w-4 h-4" />
                    <span>خروجی اکسل</span>
                  </button>
                  {selectedLogs.length > 0 && (
                    <button
                      type="button"
                      onClick={requestDeleteSelectedLogs}
                      className="inline-flex items-center gap-1.5 bg-red-600 hover:bg-red-500 text-white px-4 py-2.5 rounded-full text-xs sm:text-sm font-bold transition-all shadow-sm cursor-pointer whitespace-nowrap tabular-nums"
                    >
                      <SolarIcon name="trash" className="w-4 h-4" />
                      <span>حذف انتخاب‌شده ({selectedLogs.length})</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={requestClearAllLogs}
                    disabled={auditLogTotal === 0}
                    className="inline-flex items-center gap-1.5 bg-red-500/10 hover:bg-red-500/20 text-red-600 dark:text-red-400 px-4 py-2.5 rounded-full text-xs sm:text-sm font-semibold cursor-pointer transition-colors disabled:opacity-40"
                  >
                    <SolarIcon name="trash" className="w-4 h-4" />
                    <span>حذف همه</span>
                  </button>
                </div>
              </div>

              {/* Search & Action Filter */}
              <div className="flex flex-col sm:flex-row gap-3">
                <input
                  type="text"
                  value={auditLogQuery}
                  onChange={(e) => {
                    const nextQ = e.target.value;
                    setAuditLogQuery(nextQ);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      fetchAuditLogs(auditLogQuery, auditLogActionFilter);
                    }
                  }}
                  placeholder="جستجو در جزئیات یا نام رویداد..."
                  className={`${inputClass} flex-1`}
                />
                <select
                  value={auditLogActionFilter}
                  onChange={(e) => {
                    const nextAction = e.target.value;
                    setAuditLogActionFilter(nextAction);
                    fetchAuditLogs(auditLogQuery, nextAction);
                  }}
                  className={`${inputClass} sm:w-56`}
                >
                  <option value="ALL">همه رویدادها</option>
                  {auditLogActions.map((act) => (
                    <option key={act} value={act}>
                      {LOG_ACTION_LABELS[act] || act}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => fetchAuditLogs(auditLogQuery, auditLogActionFilter)}
                  className="px-6 py-3 rounded-2xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 font-bold text-sm cursor-pointer hover:opacity-90 transition-opacity whitespace-nowrap"
                >
                  جستجو
                </button>
              </div>

              {auditLogs.length === 0 ? (
                <div className="py-12 text-center text-sm text-slate-500 dark:text-slate-400">
                  {auditLogsLoading ? 'در حال بارگذاری لاگ‌ها...' : 'هیچ لاگی مطابق فیلتر انتخاب‌شده یافت نشد.'}
                </div>
              ) : (
                <div className="overflow-x-auto rounded-2xl border border-slate-200/80 dark:border-white/10">
                  <table className="w-full text-start text-sm">
                    <thead className="bg-slate-50/90 dark:bg-slate-950/60 text-slate-600 dark:text-slate-400 border-b border-slate-200/80 dark:border-white/10">
                      <tr>
                        <th className="p-3.5 w-10">
                          <input
                            type="checkbox"
                            checked={auditLogs.length > 0 && selectedLogs.length === auditLogs.length}
                            onChange={() =>
                              toggleAllIds(
                                setSelectedLogs,
                                auditLogs.map((l) => l.id),
                                selectedLogs
                              )
                            }
                            aria-label="انتخاب همه لاگ‌ها"
                            className="w-4 h-4 accent-[#e14974] rounded cursor-pointer"
                          />
                        </th>
                        <th className="p-3.5 font-semibold whitespace-nowrap">زمان</th>
                        <th className="p-3.5 font-semibold whitespace-nowrap">نوع رویداد</th>
                        <th className="p-3.5 font-semibold">جزئیات</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-white/5">
                      {auditLogs.map((entry) => {
                        const checked = selectedLogs.includes(entry.id);
                        const isError = entry.action.includes('FAIL') || entry.action.includes('DELETE') || entry.action.includes('CLEAR');
                        const isSuccess = entry.action.includes('SUCCESS') || entry.action.includes('WINNER') || entry.action.includes('REGISTER');
                        const toneClass = isError
                          ? 'bg-red-500/10 text-red-600 dark:text-red-400'
                          : isSuccess
                            ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400'
                            : 'bg-rose-500/10 text-[#e14974] dark:text-rose-400';

                        return (
                          <tr
                            key={entry.id}
                            className={`transition-colors ${
                              checked
                                ? 'bg-rose-500/8 dark:bg-rose-500/12'
                                : 'hover:bg-rose-50/30 dark:hover:bg-white/5'
                            }`}
                          >
                            <td className="p-3.5">
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={() => toggleIdInList(setSelectedLogs, entry.id)}
                                aria-label={`انتخاب لاگ ${entry.id}`}
                                className="w-4 h-4 accent-[#e14974] rounded cursor-pointer"
                              />
                            </td>
                            <td className="p-3.5 text-xs text-slate-500 dark:text-slate-400 tabular-nums whitespace-nowrap">
                              {entry.timestamp ? new Date(entry.timestamp).toLocaleString('fa-IR') : '—'}
                            </td>
                            <td className="p-3.5 whitespace-nowrap">
                              <span className={`inline-flex items-center px-3 py-1 rounded-full text-xs font-bold ${toneClass}`}>
                                {LOG_ACTION_LABELS[entry.action] || entry.action}
                              </span>
                            </td>
                            <td className="p-3.5 text-slate-700 dark:text-slate-300 text-xs sm:text-sm leading-relaxed">
                              {entry.details || '—'}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {/* Reports & Analytics Tab */}
          {activeTab === 'reports' && (
            <AdminReportsTab
              winnerRankLabel={settings?.winner_rank_label}
              onNotice={flashNotice}
              requestConfirm={requestConfirm}
            />
          )}

          {/* Event-Day Present Attendees Tab */}
          {activeTab === 'attendance' && (
            <AttendanceAdminTab navigate={navigate} onNotice={flashNotice} />
          )}

          {/* Event Timeline («سین جلسه») Live Controller Tab */}
          {activeTab === 'timeline' && (
            <TimelineAdminTab
              settings={settings}
              onSettingsChanged={(updated) => setSettings(updated)}
              navigate={navigate}
              onNotice={(message, tone) => flashNotice(tone !== 'error', message)}
              requestConfirm={(cfg) =>
                requestConfirm({
                  title: cfg.title,
                  description: cfg.message,
                  confirmLabel: cfg.confirmLabel || 'تأیید',
                  tone: cfg.tone,
                  icon: cfg.icon,
                  action: cfg.onConfirm,
                })
              }
            />
          )}

          {/* Presentation Slides & Live Presenter Tab */}
          {activeTab === 'presentation' && (
            <PresentationAdminTab
              settings={settings}
              onSettingsChanged={(updated) => setSettings(updated)}
              navigate={navigate}
              requestConfirm={(cfg) =>
                requestConfirm({
                  title: cfg.title,
                  description: cfg.message,
                  confirmLabel: cfg.confirmLabel,
                  tone: cfg.tone,
                  icon: cfg.icon,
                  action: cfg.onConfirm,
                })
              }
            />
          )}

          {/* Backup Page (Export & Import) */}
          {activeTab === 'backup' && (
            <div className="space-y-5">
              {backupMsg && (
                <div
                  className={`p-4 rounded-2xl border text-sm flex items-center gap-2.5 ${
                    backupMsg.success
                      ? 'bg-emerald-500/10 border-emerald-500/25 text-emerald-700 dark:text-emerald-400'
                      : 'bg-red-500/10 border-red-500/25 text-red-600 dark:text-red-400'
                  }`}
                >
                  <SolarIcon name={backupMsg.success ? 'check-circle' : 'alert-circle'} className="w-5 h-5 shrink-0" />
                  <span>{backupMsg.text}</span>
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                {/* Export Card */}
                <div className={`${cardClass} flex flex-col justify-between`}>
                  <div>
                    <div className="w-12 h-12 bg-gradient-to-br from-rose-500/15 to-orange-400/15 text-[#e14974] dark:text-rose-400 rounded-2xl flex items-center justify-center mb-5">
                      <SolarIcon name="download" className="w-6 h-6" />
                    </div>
                    <h3 className="text-lg font-black text-slate-900 dark:text-white mb-2">
                      خروجی و دانلود نسخه پشتیبان
                    </h3>
                    <p className="text-slate-600 dark:text-slate-400 text-sm leading-relaxed mb-6">
                      تمامی اطلاعات شامل تنظیمات، ثبت‌نام‌کنندگان، سوالات، نتایج مسابقه، برندگان و رمز مدیریت را به‌صورت یک فایل JSON ذخیره کنید.
                    </p>
                  </div>
                  <div>
                    <button
                      type="button"
                      onClick={handleDownloadBackup}
                      disabled={backupDownloading}
                      className={`${primaryBtnClass} w-full sm:w-auto px-8 disabled:opacity-50`}
                    >
                      <SolarIcon name="download" className="w-4 h-4" />
                      <span>{backupDownloading ? 'در حال آماده‌سازی...' : 'دانلود فایل پشتیبان'}</span>
                    </button>
                  </div>
                </div>

                {/* Import Card */}
                <div className={`${cardClass} flex flex-col justify-between`}>
                  <div>
                    <div className="w-12 h-12 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 rounded-2xl flex items-center justify-center mb-5">
                      <SolarIcon name="upload" className="w-6 h-6" />
                    </div>
                    <h3 className="text-lg font-black text-slate-900 dark:text-white mb-2">
                      آپلود و بازیابی دیتابیس
                    </h3>
                    <p className="text-slate-600 dark:text-slate-400 text-sm leading-relaxed mb-6">
                      فایل پشتیبان JSON دریافت‌شده از همین سامانه را انتخاب کنید تا اطلاعات فعلی بازگردانی شوند.
                    </p>
                  </div>

                  {pendingBackupPayload && backupPreviewCounts ? (
                    <div className="space-y-4">
                      <div className="p-4 rounded-2xl bg-slate-50/90 dark:bg-slate-950/60 border border-slate-200/80 dark:border-white/10 text-xs space-y-2">
                        <div className="font-bold text-slate-900 dark:text-white truncate">
                          فایل انتخاب‌شده: {backupFileName}
                        </div>
                        <div className="text-slate-600 dark:text-slate-400 flex flex-wrap gap-x-3 gap-y-1 tabular-nums">
                          <span>ثبت‌نام‌ها: <strong className="text-slate-900 dark:text-white">{backupPreviewCounts.registrants}</strong></span>
                          <span>سوالات: <strong className="text-slate-900 dark:text-white">{backupPreviewCounts.questions}</strong></span>
                          <span>شرکت‌کنندگان: <strong className="text-slate-900 dark:text-white">{backupPreviewCounts.sessions}</strong></span>
                          <span>برندگان: <strong className="text-slate-900 dark:text-white">{backupPreviewCounts.winners}</strong></span>
                          <span>لاگ‌ها: <strong className="text-slate-900 dark:text-white">{backupPreviewCounts.logs}</strong></span>
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center gap-2.5">
                        <button
                          type="button"
                          onClick={() =>
                            requestConfirm({
                              title: 'بازیابی نسخه پشتیبان دیتابیس',
                              description: `فایل «${backupFileName}» جایگزین داده‌های فعلی می‌شود (${backupPreviewCounts.registrants} ثبت‌نام، ${backupPreviewCounts.questions} سوال، ${backupPreviewCounts.sessions} شرکت‌کننده، ${backupPreviewCounts.winners} برنده، ${backupPreviewCounts.logs} لاگ). ادامه می‌دهید؟`,
                              confirmLabel: 'تایید و بازیابی',
                              tone: 'warning',
                              icon: 'database',
                              action: handleConfirmImportBackup,
                            })
                          }
                          disabled={backupImporting}
                          className={`${primaryBtnClass} px-7 disabled:opacity-50`}
                        >
                          <SolarIcon name="check-circle" className="w-4 h-4" />
                          <span>{backupImporting ? 'در حال بازیابی...' : 'تایید و بازیابی'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setPendingBackupPayload(null);
                            setBackupPreviewCounts(null);
                            setBackupFileName(null);
                          }}
                          className="px-6 py-2.5 rounded-full bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-sm font-medium cursor-pointer transition-colors"
                        >
                          انصراف
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div>
                      <label className="inline-flex items-center justify-center gap-2 w-full sm:w-auto bg-slate-900 dark:bg-white text-white dark:text-slate-900 hover:opacity-90 font-bold px-8 py-3 rounded-full text-sm transition-all cursor-pointer">
                        <SolarIcon name="upload" className="w-4 h-4" />
                        <span>انتخاب فایل پشتیبان (JSON)</span>
                        <input
                          type="file"
                          accept=".json,application/json"
                          onChange={handleBackupFileSelect}
                          className="hidden"
                        />
                      </label>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      <ConfirmBottomSheet
        open={Boolean(confirmSheet?.open)}
        title={confirmSheet?.title || ''}
        description={confirmSheet?.description || ''}
        confirmLabel={confirmSheet?.confirmLabel}
        cancelLabel={confirmSheet?.cancelLabel}
        tone={confirmSheet?.tone}
        icon={confirmSheet?.icon}
        loading={confirmBusy}
        onConfirm={executeConfirmSheet}
        onCancel={closeConfirmSheet}
      />

      <WinnerRevealModal
        open={adminWinnerModalOpen && stats?.currentLiveQuestion?.phase === 'drawn'}
        winner={stats?.currentLiveQuestion?.winner || null}
        questionIndex={stats?.currentLiveQuestion?.index}
        rankLabelPrefix={settings?.winner_rank_label}
        maskMiddleThree={true}
        onClose={() => setAdminWinnerModalOpen(false)}
        primaryActionLabel={
          stats?.currentLiveQuestion
            ? stats.currentLiveQuestion.index >= stats.currentLiveQuestion.total_questions - 1
              ? 'پایان مسابقه'
              : `رفتن به انتظار سوال ${stats.currentLiveQuestion.index + 2}`
            : undefined
        }
        primaryActionDisabled={liveActionBusy}
        onPrimaryAction={handleNextQuestion}
      />

      {/* Swap Replacement Question Picker Modal */}
      {swapModalOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="fixed inset-0 z-[125] flex items-end sm:items-center justify-center p-0 sm:p-4"
            role="dialog"
            aria-modal="true"
            aria-label="انتخاب سوال جایگزین"
            dir="rtl"
          >
            <div
              className="absolute inset-0 bg-slate-950/60 backdrop-blur-sm"
              onClick={() => !liveActionBusy && setSwapModalOpen(false)}
            />
            <div className="relative w-full sm:max-w-xl max-h-[85vh] flex flex-col bg-white dark:bg-[#111629] border-t sm:border border-white/80 dark:border-white/10 rounded-t-[2rem] sm:rounded-[2rem] shadow-2xl overflow-hidden">
              <div className="p-5 sm:p-6 border-b border-slate-100 dark:border-white/10 flex items-center justify-between gap-3">
                <div>
                  <h3 className="text-lg font-black text-slate-900 dark:text-white">انتخاب سوال جایگزین</h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    یکی از سوالات فعال را انتخاب کنید تا جایگزین سوال فعلی شود و همه به اتاق انتظار آن منتقل شوند.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => !liveActionBusy && setSwapModalOpen(false)}
                  className="w-9 h-9 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 flex items-center justify-center cursor-pointer"
                >
                  <SolarIcon name="x" className="w-4 h-4" />
                </button>
              </div>

              <div className="px-5 sm:px-6 pt-3 pb-1">
                <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={swapResetAnswers}
                    onChange={(e) => setSwapResetAnswers(e.target.checked)}
                    className="w-4 h-4 accent-[#e14974] rounded"
                  />
                  <span>پاک‌سازی پاسخ‌های قبلی سوال انتخاب‌شده (برای شروع کاملاً تازه)</span>
                </label>
              </div>

              <div className="p-5 sm:p-6 overflow-y-auto space-y-2.5">
                {swapLoading ? (
                  <div className="py-10 text-center text-sm text-slate-500 dark:text-slate-400">
                    در حال بارگذاری لیست سوالات...
                  </div>
                ) : swapCandidates.length === 0 ? (
                  <div className="py-10 text-center text-sm text-slate-500 dark:text-slate-400">
                    سوال فعال دیگری برای جایگزینی وجود ندارد.
                  </div>
                ) : (
                  swapCandidates.map((q) => (
                    <button
                      key={q.id}
                      type="button"
                      disabled={liveActionBusy}
                      onClick={() => void handleConfirmSwapQuestion(q.id)}
                      className="w-full text-start p-4 rounded-2xl border border-slate-200 dark:border-white/10 bg-slate-50/80 dark:bg-slate-950/60 hover:border-indigo-400 hover:bg-indigo-500/8 transition-all cursor-pointer disabled:opacity-50 space-y-1"
                    >
                      <div className="flex items-center justify-between gap-2 text-[11px] font-bold text-indigo-600 dark:text-indigo-400 tabular-nums">
                        <span>سوال #{q.order_index || q.id}</span>
                        <span>{q.time_limit} ثانیه · {q.points} امتیاز</span>
                      </div>
                      <p className="text-sm font-bold text-slate-900 dark:text-white leading-relaxed">
                        {q.text}
                      </p>
                      {q.correct_answer && (
                        <p className="text-[11px] text-emerald-700 dark:text-emerald-400">
                          پاسخ صحیح: {q.correct_answer}
                        </p>
                      )}
                    </button>
                  ))
                )}
              </div>
            </div>
          </div>,
          document.body
        )}

      <RegistrantImportModal
        open={!!importPreviewState}
        filename={importPreviewState?.filename || ''}
        preview={importPreviewState?.preview || null}
        submitting={importSubmitting}
        onClose={() => !importSubmitting && setImportPreviewState(null)}
        onConfirm={handleConfirmRegistrantImport}
      />

      <FakeUserModal
        open={fakeModalOpen}
        submitting={fakeSubmitting}
        onClose={() => !fakeSubmitting && setFakeModalOpen(false)}
        onSubmit={handleCreateFakeUsers}
      />

      <RegistrantDetailModal
        registrant={detailRegistrantId ? (registrants.find((r) => r.id === detailRegistrantId) || null) : null}
        session={detailRegistrantId ? (participants.find((p) => p.registrant_id === detailRegistrantId) || null) : null}
        winners={detailRegistrantId ? winners.filter((w) => w.registrant_id === detailRegistrantId) : []}
        onClose={() => setDetailRegistrantId(null)}
        onTogglePresent={handleTogglePresent}
        onDelete={handleDeleteRegistrant}
        onOpenTicket={(token) => {
          setDetailRegistrantId(null);
          navigate(`ticket/${token}`);
        }}
      />
    </div>
  );
};
