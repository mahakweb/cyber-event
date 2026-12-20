import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { SolarIcon } from '../components/SolarIcon';
import { api, socket } from '../services/api';
import { EventSettings, Registrant, Question, CompetitionSession, Winner } from '../types';
import * as XLSX from 'xlsx';
import axios from 'axios';

interface AdminPanelProps {
  isAdminLoggedIn: boolean;
  onAdminLoginSuccess: (token: string) => void;
  onAdminLogout: () => void;
  navigate: (route: string) => void;
}

type AdminTab = 'dashboard' | 'registrants' | 'questions' | 'participants' | 'draw' | 'settings' | 'backup';
type SettingsSubTab = 'identity' | 'navigation' | 'home' | 'pages' | 'security';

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
  { id: 'questions', label: 'سوالات مسابقه', icon: 'file-text' },
  { id: 'participants', label: 'شرکت‌کنندگان', icon: 'trophy' },
  { id: 'draw', label: 'قرعه‌کشی', icon: 'gift' },
  { id: 'settings', label: 'تنظیمات سایت', icon: 'settings' },
  { id: 'backup', label: 'پشتیبان‌گیری', icon: 'database' },
];

const SETTINGS_SUBTABS: { id: SettingsSubTab; label: string; icon: string }[] = [
  { id: 'identity', label: 'هویت و لوگو', icon: 'sparkles' },
  { id: 'navigation', label: 'منوی بالا', icon: 'home' },
  { id: 'home', label: 'صفحه اصلی', icon: 'calendar' },
  { id: 'pages', label: 'سایر صفحات', icon: 'trophy' },
  { id: 'security', label: 'امنیت و رمز', icon: 'shield' },
];

const cardClass =
  'bg-white/95 dark:bg-[#111629]/92 backdrop-blur-xl border border-white dark:border-white/10 rounded-[1.75rem] sm:rounded-[2rem] p-5 sm:p-7 shadow-[0_18px_50px_-24px_rgba(15,23,42,0.12)] dark:shadow-[0_22px_60px_-24px_rgba(0,0,0,0.7)] transition-colors';
const inputClass =
  'w-full bg-slate-50/90 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-700/80 rounded-2xl px-4 py-3 text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 text-sm focus:outline-none focus:border-rose-400 focus:ring-4 focus:ring-rose-500/10 transition-all';
const labelClass = 'block text-xs sm:text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5';
const primaryBtnClass =
  'inline-flex items-center justify-center gap-2 bg-gradient-to-l from-[#e14974] via-[#f0606b] to-[#f4824f] text-white font-bold px-6 py-3 rounded-full shadow-[0_12px_26px_-8px_rgba(240,96,107,0.55)] hover:shadow-[0_16px_34px_-8px_rgba(240,96,107,0.72)] hover:-translate-y-0.5 active:translate-y-0 transition-all text-sm cursor-pointer whitespace-nowrap';

export const AdminPanel: React.FC<AdminPanelProps> = ({ isAdminLoggedIn, onAdminLoginSuccess, onAdminLogout }) => {
  const [activeTab, setActiveTab] = useState<AdminTab>('dashboard');
  const [settingsSubTab, setSettingsSubTab] = useState<SettingsSubTab>('identity');

  const [username, setUsername] = useState('admin');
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
  } | null>(null);
  const [backupImporting, setBackupImporting] = useState(false);
  const [backupMsg, setBackupMsg] = useState<{ success: boolean; text: string } | null>(null);

  // Question Form Modal
  const [showQuestionModal, setShowQuestionModal] = useState(false);
  const [editingQuestion, setEditingQuestion] = useState<Question | null>(null);
  const [qText, setQText] = useState('');
  const [qType, setQType] = useState<'multiple_choice' | 'true_false'>('multiple_choice');
  const [qOptions, setQOptions] = useState<string[]>(['', '', '', '']);
  const [correctIndex, setCorrectIndex] = useState<number>(0);
  const [qPoints, setQPoints] = useState(10);
  const [qTime, setQTime] = useState(30);

  const [selectedParticipantResult, setSelectedParticipantResult] = useState<any>(null);
  const [showParticipantModal, setShowParticipantModal] = useState(false);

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

    socket.on('competition_status_changed', () => {
      loadAdminData();
    });

    socket.on('draw_status_changed', () => {
      loadAdminData();
    });

    return () => {
      socket.off('competition_status_changed');
      socket.off('draw_status_changed');
    };
  }, [isAdminLoggedIn, activeTab]);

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
      }
    } catch (err) {
      console.error('Error loading admin data:', err);
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError(null);
    try {
      const res = await api.adminLogin({ username, password });
      if (res.success) {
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
      const adminToken = localStorage.getItem('cyber_admin_token') || 'token';
      await api.updateSettings(settings, adminToken);
      setSettingsMsg({ success: true, text: 'تمام تنظیمات با موفقیت ذخیره و به‌صورت زنده اعمال شد.' });
    } catch {
      setSettingsMsg({ success: false, text: 'خطا در ذخیره تنظیمات. لطفاً دوباره تلاش کنید.' });
    }
  };

  const handleLogoFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !settings) return;

    if (!file.type.startsWith('image/')) {
      setSettingsMsg({ success: false, text: 'لطفاً فقط فایل تصویری (PNG، JPG، SVG یا WebP) انتخاب کنید.' });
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
      if (typeof reader.result === 'string') {
        setSettings({ ...settings, header_logo_url: reader.result });
        setSettingsMsg({ success: true, text: 'تصویر لوگو بارگذاری شد. برای اعمال نهایی، دکمه «ذخیره تنظیمات» را بزنید.' });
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

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPassMsg(null);
    try {
      const res = await axios.put('/api/admin/password', { current_password: currentPass, new_password: newPass });
      if (res.data.success) {
        setPassMsg({ success: true, text: 'رمز عبور با موفقیت تغییر یافت.' });
        setCurrentPass('');
        setNewPass('');
      }
    } catch (err: any) {
      setPassMsg({ success: false, text: err.response?.data?.error || 'خطا در تغییر رمز عبور.' });
    }
  };

  const handleDeleteRegistrant = async (id: number) => {
    if (confirm('آیا از حذف این کاربر اطمینان دارید؟')) {
      await api.deleteRegistrant(id);
      flashNotice(true, 'ثبت‌نام موردنظر با موفقیت حذف شد.');
      loadAdminData();
    }
  };

  const handleTogglePresent = async (id: number, current: number) => {
    await api.togglePresent(id, current !== 1);
    loadAdminData();
  };

  const handleExportExcel = () => {
    const worksheet = XLSX.utils.json_to_sheet(registrants);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Registrants');
    XLSX.writeFile(workbook, 'cyber_event_registrants.xlsx');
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
      order_index: editingQuestion?.order_index || questions.length + 1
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
    setShowQuestionModal(true);
  };

  const handleDeleteQuestion = async (id: number) => {
    if (confirm('آیا از حذف این سوال اطمینان دارید؟')) {
      await api.deleteQuestion(id);
      flashNotice(true, 'سوال با موفقیت حذف شد.');
      loadAdminData();
    }
  };

  const handleStartCompetition = async () => {
    try {
      const res = await api.startCompetition();
      if (res.success) {
        flashNotice(true, 'مسابقه آنلاین با موفقیت آغاز شد.');
        loadAdminData();
      }
    } catch (err: any) {
      flashNotice(false, err.response?.data?.error || 'خطا در شروع مسابقه.');
    }
  };

  const handleFinishCompetition = async () => {
    try {
      const res = await api.finishCompetition();
      if (res.success) {
        flashNotice(true, 'مسابقه آنلاین با موفقیت پایان یافت.');
        loadAdminData();
      }
    } catch (err: any) {
      flashNotice(false, err.response?.data?.error || 'خطا در پایان مسابقه.');
    }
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
          <p className="text-slate-600 dark:text-slate-400 text-sm text-center mb-8">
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
              {settings?.header_logo_url ? (
                <img src={settings.header_logo_url} alt="" className="w-full h-full object-contain p-1 bg-white/95" />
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
          {activeTab === 'dashboard' && stats && (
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

              <div className={cardClass}>
                <h3 className="text-lg font-black text-slate-900 dark:text-white mb-4">
                  کنترل زنده مسابقه
                </h3>
                <div className="flex flex-wrap gap-3 items-center">
                  <div className="text-sm text-slate-600 dark:text-slate-300 me-3">
                    وضعیت فعلی:{' '}
                    <strong className="text-[#e14974] dark:text-rose-400">
                      {settings?.competition_status === 'running' ? 'در حال برگزاری' : settings?.competition_status === 'finished' ? 'پایان یافته' : 'در حال انتظار'}
                    </strong>
                  </div>
                  <button
                    type="button"
                    onClick={handleStartCompetition}
                    className="bg-emerald-600 hover:bg-emerald-500 text-white px-6 py-2.5 rounded-full font-bold text-sm transition-all shadow-sm cursor-pointer"
                  >
                    شروع مسابقه آنلاین
                  </button>
                  <button
                    type="button"
                    onClick={handleFinishCompetition}
                    className="bg-slate-900 dark:bg-slate-800 hover:bg-red-600 text-white px-6 py-2.5 rounded-full font-bold text-sm transition-all shadow-sm cursor-pointer"
                  >
                    پایان مسابقه آنلاین
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Registrants Page */}
          {activeTab === 'registrants' && (
            <div className={cardClass}>
              <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 mb-6">
                <h3 className="text-lg sm:text-xl font-black text-slate-900 dark:text-white">
                  مدیریت ثبت‌نام‌کنندگان{' '}
                  <span className="text-sm font-semibold text-slate-500 dark:text-slate-400 tabular-nums">
                    ({registrants.length})
                  </span>
                </h3>
                <button
                  type="button"
                  onClick={handleExportExcel}
                  className="inline-flex items-center gap-2 bg-emerald-600 hover:bg-emerald-500 text-white px-5 py-2.5 rounded-full text-sm font-bold transition-all shadow-sm cursor-pointer"
                >
                  <SolarIcon name="download" className="w-4 h-4" />
                  <span>خروجی اکسل</span>
                </button>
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
                      {registrants.map((reg) => (
                        <tr key={reg.id} className="hover:bg-rose-50/40 dark:hover:bg-white/5 transition-colors">
                          <td className="p-3.5 font-bold text-slate-900 dark:text-white whitespace-nowrap">
                            {reg.first_name} {reg.last_name}
                          </td>
                          <td className="p-3.5 text-slate-700 dark:text-slate-300">{reg.organization}</td>
                          <td className="p-3.5 text-[#e14974] dark:text-rose-400 tabular-nums whitespace-nowrap">{reg.mobile}</td>
                          <td className="p-3.5 text-slate-700 dark:text-slate-300 tabular-nums whitespace-nowrap">{reg.national_id}</td>
                          <td className="p-3.5 text-xs font-mono text-slate-500 dark:text-slate-400 tabular-nums">{reg.token.substring(0, 10)}...</td>
                          <td className="p-3.5">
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
                          <td className="p-3.5">
                            <button
                              type="button"
                              onClick={() => handleDeleteRegistrant(reg.id)}
                              className="p-2 bg-red-500/10 hover:bg-red-500/20 text-red-600 dark:text-red-400 rounded-xl transition-colors cursor-pointer"
                              title="حذف"
                            >
                              <SolarIcon name="trash" className="w-4 h-4" />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {/* Questions Page */}
          {activeTab === 'questions' && (
            <div className={cardClass}>
              <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
                <h3 className="text-lg sm:text-xl font-black text-slate-900 dark:text-white">
                  مدیریت سوالات مسابقه{' '}
                  <span className="text-sm font-semibold text-slate-500 dark:text-slate-400 tabular-nums">
                    ({questions.length})
                  </span>
                </h3>
                <button type="button" onClick={openNewQuestion} className={primaryBtnClass}>
                  <SolarIcon name="plus" className="w-4 h-4" />
                  <span>افزودن سوال جدید</span>
                </button>
              </div>

              <div className="space-y-4">
                {questions.map((q, idx) => (
                  <div
                    key={q.id}
                    className="border-b border-slate-100 dark:border-white/5 pb-5 last:border-b-0 last:pb-0 flex flex-col md:flex-row items-start md:items-center justify-between gap-4"
                  >
                    <div className="min-w-0">
                      <div className="text-xs text-[#e14974] dark:text-rose-400 font-semibold mb-1.5 tabular-nums">
                        سوال {idx + 1} · {q.type === 'true_false' ? 'بله / خیر' : 'چهارگزینه‌ای'} · امتیاز: {q.points} · زمان: {q.time_limit} ثانیه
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
                    <div className="flex items-center gap-2 shrink-0">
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
                        onClick={() => handleDeleteQuestion(q.id)}
                        className="p-2.5 bg-red-500/10 hover:bg-red-500/20 text-red-600 dark:text-red-400 rounded-xl cursor-pointer transition-colors"
                        title="حذف"
                      >
                        <SolarIcon name="trash" className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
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
          )}

          {/* Participants Page */}
          {activeTab === 'participants' && (
            <div className={cardClass}>
              <div className="mb-6">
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

              {participants.length === 0 ? (
                <div className="py-12 text-center text-sm text-slate-500 dark:text-slate-400">
                  هنوز کسی در مسابقه شرکت نکرده است.
                </div>
              ) : (
                <div className="overflow-x-auto rounded-2xl border border-slate-200/80 dark:border-white/10">
                  <table className="w-full text-start text-sm">
                    <thead className="bg-slate-50/90 dark:bg-slate-950/60 text-slate-600 dark:text-slate-400 border-b border-slate-200/80 dark:border-white/10">
                      <tr>
                        <th className="p-3.5 font-semibold whitespace-nowrap">نام و نام خانوادگی</th>
                        <th className="p-3.5 font-semibold whitespace-nowrap">شماره موبایل</th>
                        <th className="p-3.5 font-semibold whitespace-nowrap">امتیاز</th>
                        <th className="p-3.5 font-semibold whitespace-nowrap">پاسخ صحیح</th>
                        <th className="p-3.5 font-semibold whitespace-nowrap">وضعیت</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-white/5">
                      {participants.map((p) => (
                        <tr
                          key={p.id}
                          onClick={() => viewParticipantDetails(p.id)}
                          className="hover:bg-rose-50/40 dark:hover:bg-white/5 cursor-pointer transition-colors"
                        >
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
                        </tr>
                      ))}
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
                <button
                  type="button"
                  onClick={async () => {
                    await api.activateDraw(!settings?.draw_active);
                    loadAdminData();
                  }}
                  className={`px-6 py-2.5 rounded-full text-sm font-bold transition-all cursor-pointer ${
                    settings?.draw_active === 1
                      ? 'bg-emerald-600 hover:bg-emerald-500 text-white shadow-sm'
                      : 'bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700'
                  }`}
                >
                  {settings?.draw_active === 1 ? 'قرعه‌کشی فعال است' : 'فعال‌سازی قرعه‌کشی'}
                </button>
              </div>

              <div className="divide-y divide-slate-100 dark:divide-white/5">
                {winners.length === 0 ? (
                  <div className="text-center py-10 text-sm text-slate-500 dark:text-slate-400">
                    هنوز برنده‌ای انتخاب نشده است.
                  </div>
                ) : (
                  winners.map((w) => (
                    <div key={w.id} className="py-4 flex items-center justify-between gap-3">
                      <div>
                        <span className="text-xs text-[#e14974] dark:text-rose-400 font-bold tabular-nums">رتبه {w.rank}</span>
                        <h4 className="text-slate-900 dark:text-white font-bold">{w.first_name} {w.last_name}</h4>
                        <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">{w.mobile}</span>
                      </div>
                      <div className="text-xs font-medium text-slate-600 dark:text-slate-300">
                        {w.prize_title}
                      </div>
                    </div>
                  ))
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
                          {settings.header_logo_url ? (
                            <img src={settings.header_logo_url} alt="پیش‌نمایش لوگو" className="w-full h-full object-contain p-1 bg-white/95 dark:bg-slate-900/80" />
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
                              accept="image/*"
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
                            PNG، JPG، SVG، WebP (حداکثر ۲ مگابایت)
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
                        نمایش یا مخفی‌کردن و متن هر لینک منوی بالا را تعیین کنید. اگر هیچ تیکی فعال نباشد، کل نوار بالا مخفی می‌شود. مسیر پنل مدیریت:{' '}
                        <span className="text-[#e14974] dark:text-rose-400 font-semibold" dir="ltr">/admin</span>
                      </p>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        {[
                          { toggleKey: 'show_nav_home' as const, labelKey: 'nav_home_label' as const, title: 'لینک صفحه ثبت‌نام' },
                          { toggleKey: 'show_nav_competition' as const, labelKey: 'nav_competition_label' as const, title: 'لینک مسابقه آنلاین' },
                          { toggleKey: 'show_nav_draw' as const, labelKey: 'nav_draw_label' as const, title: 'لینک قرعه‌کشی زنده' },
                          { toggleKey: 'show_nav_ticket' as const, labelKey: 'nav_ticket_label' as const, title: 'لینک پیگیری بلیت' },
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
                    </div>
                  )}

                  {/* Sub-tab 4: Ticket, Competition & Draw Pages + Rules */}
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
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                          <div>
                            <label className={labelClass}>حداقل امتیاز قبولی قرعه‌کشی</label>
                            <input
                              type="number"
                              value={settings.min_passing_score}
                              onChange={(e) => setSettings({ ...settings, min_passing_score: Number(e.target.value) })}
                              className={`${inputClass} tabular-nums`}
                            />
                          </div>
                          <div>
                            <label className={labelClass}>تعداد برندگان قرعه‌کشی</label>
                            <input
                              type="number"
                              value={settings.prize_count}
                              onChange={(e) => setSettings({ ...settings, prize_count: Number(e.target.value) })}
                              className={`${inputClass} tabular-nums`}
                            />
                          </div>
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
                      <label className={labelClass}>رمز عبور جدید</label>
                      <input
                        type="password"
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
                    <a href="/api/admin/backup" download className={`${primaryBtnClass} w-full sm:w-auto px-8`}>
                      <SolarIcon name="download" className="w-4 h-4" />
                      <span>دانلود فایل پشتیبان</span>
                    </a>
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
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center gap-2.5">
                        <button
                          type="button"
                          onClick={handleConfirmImportBackup}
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
    </div>
  );
};
