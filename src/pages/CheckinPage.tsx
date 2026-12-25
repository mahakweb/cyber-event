import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { api, getAdminAuthToken, getCheckinAuthToken, setCheckinAuthToken, socket } from '../services/api';
import { AttendanceSummary, CheckinAttendee } from '../types';
import { SolarIcon } from '../components/SolarIcon';

interface CheckinPageProps {
  isAdminLoggedIn: boolean;
  navigate: (route: string) => void;
}

const PERSIAN_DIGITS = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹'];
function toPersianNum(v: number | string): string {
  return String(v).replace(/\d/g, (d) => PERSIAN_DIGITS[Number(d)] || d);
}

function normalizeDigits(raw: string): string {
  return raw
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 1776))
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 1632))
    .replace(/[^\d]/g, '');
}

function normalizeMobileClient(raw: string): string {
  const digits = normalizeDigits(raw);
  if (/^9\d{9}$/.test(digits)) return `0${digits}`;
  if (/^989\d{9}$/.test(digits)) return `0${digits.slice(2)}`;
  if (/^00989\d{9}$/.test(digits)) return `0${digits.slice(4)}`;
  return digits;
}

function isLikelyMobile(raw: string): boolean {
  return /^09\d{9}$/.test(normalizeMobileClient(raw));
}

function normalizeNationalIdClient(raw: string): string {
  const digits = normalizeDigits(raw);
  if (digits.length > 0 && digits.length < 10) return digits.padStart(10, '0');
  return digits;
}

function formatTimeFa(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleTimeString('fa-IR', { hour: '2-digit', minute: '2-digit' });
}

type LookupOutcome =
  | { state: 'idle' }
  | { state: 'ready'; registrant: CheckinAttendee }
  | { state: 'already'; registrant: CheckinAttendee }
  | { state: 'marked'; registrant: CheckinAttendee; isWalkin: boolean };

export const CheckinPage: React.FC<CheckinPageProps> = ({ isAdminLoggedIn, navigate }) => {
  const [authChecking, setAuthChecking] = useState(true);
  const [authenticated, setAuthenticated] = useState(false);
  const [operatorLabel, setOperatorLabel] = useState('');
  const [operatorRole, setOperatorRole] = useState<'admin' | 'checkin'>('checkin');
  const [loginPassword, setLoginPassword] = useState('');
  const [loginError, setLoginError] = useState('');
  const [loginBusy, setLoginBusy] = useState(false);

  const [summary, setSummary] = useState<AttendanceSummary>({
    total_registered: 0,
    present_count: 0,
    pre_registered_present: 0,
    walkin_count: 0,
    absent_count: 0,
    recent_checkins: [],
  });

  const [mobileInput, setMobileInput] = useState('');
  const [autoCheckin, setAutoCheckin] = useState(false);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [outcome, setOutcome] = useState<LookupOutcome>({ state: 'idle' });
  const mobileInputRef = useRef<HTMLInputElement | null>(null);

  // Bottom sheet for on-the-spot walk-in registration
  const [sheetOpen, setSheetOpen] = useState(false);
  const [walkinForm, setWalkinForm] = useState({
    first_name: '',
    last_name: '',
    mobile: '',
    national_id: '',
    organization: '',
  });
  const [sheetError, setSheetError] = useState('');
  const [duplicateExisting, setDuplicateExisting] = useState<CheckinAttendee | null>(null);
  const firstNameRef = useRef<HTMLInputElement | null>(null);

  const focusMobileInput = () => {
    window.setTimeout(() => {
      mobileInputRef.current?.focus();
    }, 80);
  };

  const fetchSummary = async () => {
    try {
      const data = await api.getCheckinSummary();
      if (data) setSummary(data);
    } catch (err: any) {
      if (err?.response?.status === 401) {
        setAuthenticated(false);
        setCheckinAuthToken(null);
      }
    }
  };

  useEffect(() => {
    let mounted = true;
    const checkAuth = async () => {
      if (isAdminLoggedIn || getAdminAuthToken() || getCheckinAuthToken()) {
        try {
          const sess = await api.checkinSession();
          if (mounted && sess?.authenticated) {
            setAuthenticated(true);
            setOperatorLabel(sess.label || '');
            setOperatorRole(sess.role || 'admin');
            await fetchSummary();
          }
        } catch {
          if (mounted) setAuthenticated(false);
        } finally {
          if (mounted) setAuthChecking(false);
        }
      } else {
        setAuthenticated(false);
        setAuthChecking(false);
      }
    };
    checkAuth();

    const handleAttendanceUpdated = (data: AttendanceSummary) => {
      if (data && typeof data.present_count === 'number') {
        setSummary(data);
      }
    };
    socket.on('attendance_updated', handleAttendanceUpdated);
    return () => {
      mounted = false;
      socket.off('attendance_updated', handleAttendanceUpdated);
    };
  }, [isAdminLoggedIn]);

  useEffect(() => {
    if (authenticated && !sheetOpen) {
      focusMobileInput();
    }
  }, [authenticated, sheetOpen]);

  useEffect(() => {
    if (sheetOpen) {
      window.setTimeout(() => firstNameRef.current?.focus(), 140);
    }
  }, [sheetOpen]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError('');
    setLoginBusy(true);
    try {
      const res = await api.checkinLogin(loginPassword);
      setCheckinAuthToken(res.token);
      setAuthenticated(true);
      setOperatorLabel(res.label || 'مسئول پذیرش');
      setOperatorRole(res.role || 'checkin');
      setLoginPassword('');
      await fetchSummary();
    } catch (err: any) {
      setLoginError(err?.response?.data?.error || 'رمز عبور نامعتبر است.');
    } finally {
      setLoginBusy(false);
    }
  };

  const handleLogout = async () => {
    await api.checkinLogout();
    setAuthenticated(false);
    setOutcome({ state: 'idle' });
    setMobileInput('');
    setErrorMsg('');
  };

  const openWalkinSheet = (prefill: string | { mobile?: string; national_id?: string }) => {
    const mobile =
      typeof prefill === 'string'
        ? (isLikelyMobile(prefill) ? normalizeMobileClient(prefill) : '')
        : (prefill.mobile || '');
    const national_id =
      typeof prefill === 'string'
        ? (!isLikelyMobile(prefill) && normalizeDigits(prefill).length >= 8 && normalizeDigits(prefill).length <= 10
            ? normalizeNationalIdClient(prefill)
            : '')
        : (prefill.national_id || '');
    setWalkinForm({
      first_name: '',
      last_name: '',
      mobile,
      national_id,
      organization: '',
    });
    setSheetError('');
    setDuplicateExisting(null);
    setSheetOpen(true);
  };

  const resetForNext = (keepOutcome = false) => {
    setMobileInput('');
    setErrorMsg('');
    if (!keepOutcome) setOutcome({ state: 'idle' });
    focusMobileInput();
  };

  const performLookup = async (rawQuery?: string) => {
    const clean = normalizeDigits(rawQuery ?? mobileInput).slice(0, 14);
    const mobileNorm = normalizeMobileClient(clean);
    const looksMobile = /^09\d{9}$/.test(mobileNorm);
    const looksNid = clean.length >= 8 && clean.length <= 12;
    setErrorMsg('');
    if (!looksMobile && !looksNid) {
      setErrorMsg('لطفاً شماره موبایل معتبر (با یا بدون صفر) یا کد ملی را وارد کنید.');
      return;
    }

    setBusy(true);
    try {
      const res = await api.lookupCheckinMobile(clean);
      if (!res.found) {
        setOutcome({ state: 'idle' });
        openWalkinSheet({
          mobile: res.mobile || (looksMobile ? mobileNorm : ''),
          national_id: res.national_id || (!looksMobile && looksNid ? normalizeNationalIdClient(clean) : ''),
        });
        return;
      }

      const reg: CheckinAttendee = res.registrant;
      if (reg.present === 1) {
        setOutcome({ state: 'already', registrant: reg });
      } else if (autoCheckin) {
        const markRes = await api.markCheckin(reg.id, true);
        if (markRes?.summary) setSummary(markRes.summary);
        setOutcome({ state: 'marked', registrant: markRes.registrant || reg, isWalkin: false });
        setMobileInput('');
        focusMobileInput();
      } else {
        setOutcome({ state: 'ready', registrant: reg });
      }
    } catch (err: any) {
      if (err?.response?.status === 401) {
        setAuthenticated(false);
        setCheckinAuthToken(null);
      } else {
        setErrorMsg(err?.response?.data?.error || 'خطا در بررسی شماره موبایل یا کد ملی.');
      }
    } finally {
      setBusy(false);
    }
  };

  const handleMark = async (reg: CheckinAttendee, present: boolean) => {
    setBusy(true);
    setErrorMsg('');
    try {
      const res = await api.markCheckin(reg.id, present);
      if (res?.summary) setSummary(res.summary);
      if (present) {
        setOutcome({ state: 'marked', registrant: res.registrant || reg, isWalkin: false });
        setMobileInput('');
        focusMobileInput();
      } else {
        setOutcome({ state: 'ready', registrant: res.registrant || { ...reg, present: 0, checked_in_at: null } });
      }
    } catch (err: any) {
      setErrorMsg(err?.response?.data?.error || 'خطا در تغییر وضعیت حضور.');
    } finally {
      setBusy(false);
    }
  };

  const handleWalkinSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSheetError('');
    setDuplicateExisting(null);

    const mobile = normalizeMobileClient(walkinForm.mobile);
    const national_id = normalizeNationalIdClient(walkinForm.national_id);
    if (!walkinForm.first_name.trim() || !walkinForm.last_name.trim() || !walkinForm.organization.trim()) {
      setSheetError('لطفاً نام، نام خانوادگی و سازمان را وارد کنید.');
      return;
    }
    if (!/^09\d{9}$/.test(mobile)) {
      setSheetError('شماره موبایل نامعتبر است (مثال: 09123456789 یا 9123456789).');
      return;
    }
    if (!/^\d{10}$/.test(national_id)) {
      setSheetError('کد ملی باید ۱۰ رقم باشد.');
      return;
    }

    setBusy(true);
    try {
      const res = await api.registerAndCheckin({
        first_name: walkinForm.first_name.trim(),
        last_name: walkinForm.last_name.trim(),
        mobile,
        national_id,
        organization: walkinForm.organization.trim(),
      });
      if (res?.summary) setSummary(res.summary);
      setSheetOpen(false);
      setWalkinForm({ first_name: '', last_name: '', mobile: '', national_id: '', organization: '' });
      setMobileInput('');
      setOutcome({ state: 'marked', registrant: res.registrant, isWalkin: true });
      focusMobileInput();
    } catch (err: any) {
      setSheetError(err?.response?.data?.error || 'خطا در ثبت‌نام حضوری.');
      if (err?.response?.data?.existing) {
        setDuplicateExisting(err.response.data.existing);
      }
    } finally {
      setBusy(false);
    }
  };

  if (authChecking) {
    return (
      <div className="flex-grow flex items-center justify-center py-20">
        <div className="w-8 h-8 rounded-full border-2 border-rose-500/25 border-t-rose-500 animate-spin" />
      </div>
    );
  }

  if (!authenticated) {
    return (
      <div className="flex-grow flex items-center justify-center px-4 py-12">
        <div className="w-full max-w-md bg-white/95 dark:bg-[#111629]/92 backdrop-blur-xl rounded-[2rem] border border-white dark:border-white/10 shadow-[0_24px_70px_-24px_rgba(15,23,42,0.16)] p-7 sm:p-9 space-y-6">
          <div className="text-center space-y-2">
            <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-rose-500/15 to-orange-400/15 text-[#e14974] dark:text-rose-400 flex items-center justify-center mx-auto mb-3">
              <SolarIcon name="ticket" className="w-8 h-8" />
            </div>
            <h1 className="text-2xl font-black text-slate-900 dark:text-white">پذیرش جلوی در سالن</h1>
            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
              برای بررسی شماره موبایل یا کد ملی مهمانان و ثبت حضور، رمز پذیرش یا رمز مدیر را وارد کنید.
            </p>
          </div>

          <form onSubmit={handleLogin} className="space-y-4">
            {loginError && (
              <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/30 text-xs font-semibold text-rose-700 dark:text-rose-300 text-center">
                {loginError}
              </div>
            )}
            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                رمز پذیرش یا مدیریت
              </label>
              <input
                type="password"
                value={loginPassword}
                onChange={(e) => setLoginPassword(e.target.value)}
                placeholder="رمز عبور را وارد کنید"
                autoFocus
                required
                className="w-full bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-700 rounded-2xl px-4 py-3.5 text-center text-sm text-slate-900 dark:text-white focus:outline-none focus:border-rose-400 focus:ring-4 focus:ring-rose-500/10"
              />
            </div>
            <button
              type="submit"
              disabled={loginBusy}
              className="w-full min-h-[48px] rounded-full bg-gradient-to-l from-[#e14974] via-[#f0606b] to-[#f4824f] text-white font-bold text-sm shadow-[0_12px_28px_-8px_rgba(240,96,107,0.58)] cursor-pointer disabled:opacity-50"
            >
              {loginBusy ? 'در حال بررسی...' : 'ورود به بخش پذیرش'}
            </button>
          </form>
        </div>
      </div>
    );
  }

  return (
    <div className="flex-grow w-full max-w-3xl mx-auto px-3 sm:px-6 py-5 sm:py-8 space-y-5">
      {/* Header Bar */}
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white">
            پذیرش و ثبت حضور مهمانان
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            اپراتور فعال: <strong className="text-slate-700 dark:text-slate-200">{operatorLabel}</strong>
          </p>
        </div>
        <div className="flex items-center gap-2">
          {operatorRole === 'admin' && (
            <button
              type="button"
              onClick={() => navigate('admin')}
              className="min-h-[40px] px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
            >
              پنل مدیر
            </button>
          )}
          <button
            type="button"
            onClick={handleLogout}
            className="min-h-[40px] px-3.5 rounded-xl border border-rose-200 dark:border-rose-500/30 bg-rose-50/70 dark:bg-rose-500/10 text-xs font-bold text-rose-700 dark:text-rose-300 cursor-pointer"
          >
            خروج
          </button>
        </div>
      </div>

      {/* Live Attendance Counter Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {[
          { label: 'حاضرین امروز', value: summary.present_count, color: 'text-emerald-600 dark:text-emerald-400' },
          { label: 'ثبت‌نام قبلی', value: summary.pre_registered_present, color: 'text-blue-600 dark:text-blue-400' },
          { label: 'حضوری جدید', value: summary.walkin_count, color: 'text-[#e14974] dark:text-rose-400' },
          { label: 'کل ثبت‌نام‌ها', value: summary.total_registered, color: 'text-slate-900 dark:text-white' },
        ].map((stat) => (
          <div
            key={stat.label}
            className="bg-white/95 dark:bg-[#111629]/92 border border-slate-200/80 dark:border-white/10 rounded-2xl p-3.5 text-center shadow-sm"
          >
            <div className={`text-2xl sm:text-3xl font-black tabular-nums ${stat.color}`}>
              {toPersianNum(stat.value)}
            </div>
            <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 mt-0.5">
              {stat.label}
            </div>
          </div>
        ))}
      </div>

      {/* Fast Mobile Lookup Card */}
      <section className="bg-white/95 dark:bg-[#111629]/92 border border-white dark:border-white/10 rounded-[2rem] shadow-[0_20px_50px_-24px_rgba(15,23,42,0.16)] p-5 sm:p-7 space-y-4">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            performLookup();
          }}
          className="space-y-4"
        >
          <div className="space-y-2">
            <label htmlFor="checkin-mobile" className="block text-sm font-bold text-slate-800 dark:text-slate-100">
              شماره موبایل یا کد ملی مهمان را وارد کنید
            </label>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              شماره موبایل با صفر، بدون صفر یا با پیش‌شماره ۹۸+ و همچنین کد ملی پشتیبانی می‌شود.
            </p>
            <div className="relative">
              <input
                ref={mobileInputRef}
                id="checkin-mobile"
                type="tel"
                inputMode="numeric"
                dir="ltr"
                value={mobileInput}
                onChange={(e) => {
                  const clean = normalizeDigits(e.target.value).slice(0, 14);
                  setMobileInput(clean);
                  setErrorMsg('');
                }}
                placeholder="09123456789 / کد ملی"
                className="w-full bg-slate-50 dark:bg-slate-950/80 border-2 border-slate-200 dark:border-slate-700 focus:border-[#e14974] rounded-2xl px-4 py-4 text-center text-2xl font-black tracking-widest tabular-nums text-slate-900 dark:text-white focus:outline-none focus:ring-4 focus:ring-rose-500/10"
              />
              {mobileInput && (
                <button
                  type="button"
                  onClick={() => resetForNext(true)}
                  className="absolute inset-y-0 start-3 flex items-center text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                  aria-label="پاک کردن ورودی"
                >
                  <SolarIcon name="x" className="w-5 h-5" />
                </button>
              )}
            </div>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
            <button
              type="submit"
              disabled={busy || mobileInput.length < 8}
              className="flex-1 min-h-[52px] rounded-2xl bg-gradient-to-l from-[#e14974] via-[#f0606b] to-[#f4824f] text-white font-black text-base shadow-[0_12px_28px_-8px_rgba(225,73,116,0.6)] disabled:opacity-45 cursor-pointer disabled:cursor-not-allowed flex items-center justify-center gap-2"
            >
              <SolarIcon name="check-circle" className="w-5 h-5" />
              <span>{busy ? 'در حال بررسی...' : 'بررسی و استعلام'}</span>
            </button>

            <button
              type="button"
              onClick={() => openWalkinSheet(normalizeDigits(mobileInput).slice(0, 14))}
              className="min-h-[52px] px-5 rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm font-bold text-slate-800 dark:text-slate-100 hover:border-rose-300 cursor-pointer whitespace-nowrap"
            >
              ثبت‌نام سریع
            </button>
          </div>

          <label className="flex items-center gap-2.5 text-xs font-semibold text-slate-600 dark:text-slate-400 cursor-pointer pt-1">
            <input
              type="checkbox"
              checked={autoCheckin}
              onChange={(e) => setAutoCheckin(e.target.checked)}
              className="w-4 h-4 accent-[#e14974]"
            />
            <span>ثبت حضور خودکار در صورت ثبت‌نام قبلی (مناسب صف شلوغ)</span>
          </label>
        </form>

        {errorMsg && (
          <div className="p-3.5 rounded-2xl bg-rose-50 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/30 text-sm font-semibold text-rose-700 dark:text-rose-300 flex items-center gap-2">
            <SolarIcon name="alert-circle" className="w-5 h-5 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        {/* Instant Lookup Outcome Card */}
        {outcome.state === 'ready' && (
          <div className="p-5 rounded-2xl bg-emerald-50/90 dark:bg-emerald-500/10 border-2 border-emerald-400/70 dark:border-emerald-500/50 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-1">
                <p className="text-xs font-bold text-emerald-700 dark:text-emerald-300">
                  ثبت‌نام قبلی تأیید شد — هنوز حضور ثبت نشده
                </p>
                <h2 className="text-xl font-black text-slate-900 dark:text-white">
                  {outcome.registrant.first_name} {outcome.registrant.last_name}
                </h2>
                <p className="text-xs text-slate-600 dark:text-slate-300 flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
                  <span>{outcome.registrant.organization}</span>
                  <span>·</span>
                  <span className="tabular-nums" dir="ltr">{outcome.registrant.mobile}</span>
                  {outcome.registrant.national_id && (
                    <>
                      <span>·</span>
                      <span className="tabular-nums" dir="ltr">کد ملی: {outcome.registrant.national_id}</span>
                    </>
                  )}
                </p>
              </div>
              <div className="w-11 h-11 rounded-2xl bg-emerald-500 text-white flex items-center justify-center shrink-0">
                <SolarIcon name="user" className="w-6 h-6" />
              </div>
            </div>
            <div className="flex gap-2.5">
              <button
                type="button"
                disabled={busy}
                onClick={() => handleMark(outcome.registrant, true)}
                className="flex-1 min-h-[48px] rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-black text-sm cursor-pointer disabled:opacity-50"
              >
                ثبت حضور در سالن
              </button>
              <button
                type="button"
                onClick={() => resetForNext(false)}
                className="min-h-[48px] px-4 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
              >
                بعدی
              </button>
            </div>
          </div>
        )}

        {outcome.state === 'already' && (
          <div className="p-5 rounded-2xl bg-blue-50/90 dark:bg-blue-500/10 border-2 border-blue-400/60 dark:border-blue-500/40 space-y-3">
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-1">
                <p className="text-xs font-bold text-blue-700 dark:text-blue-300">
                  حضور این فرد قبلاً ساعت {formatTimeFa(outcome.registrant.checked_in_at)} ثبت شده است
                </p>
                <h2 className="text-lg font-black text-slate-900 dark:text-white">
                  {outcome.registrant.first_name} {outcome.registrant.last_name}
                </h2>
                <p className="text-xs text-slate-600 dark:text-slate-300 flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
                  <span>{outcome.registrant.organization}</span>
                  <span>·</span>
                  <span className="tabular-nums" dir="ltr">{outcome.registrant.mobile}</span>
                  {outcome.registrant.national_id && (
                    <>
                      <span>·</span>
                      <span className="tabular-nums" dir="ltr">کد ملی: {outcome.registrant.national_id}</span>
                    </>
                  )}
                </p>
              </div>
              <SolarIcon name="check-circle" className="w-8 h-8 text-blue-600 dark:text-blue-400 shrink-0" />
            </div>
            <div className="flex gap-2.5">
              <button
                type="button"
                onClick={() => resetForNext(false)}
                className="flex-1 min-h-[44px] rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold cursor-pointer"
              >
                بررسی نفر بعدی
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => handleMark(outcome.registrant, false)}
                className="min-h-[44px] px-4 rounded-xl border border-rose-300 dark:border-rose-500/40 text-rose-700 dark:text-rose-300 text-xs font-bold cursor-pointer"
              >
                لغو حضور
              </button>
            </div>
          </div>
        )}

        {outcome.state === 'marked' && (
          <div className="p-5 rounded-2xl bg-emerald-500/12 border-2 border-emerald-500 space-y-2">
            <div className="flex items-center gap-2.5 text-emerald-700 dark:text-emerald-300">
              <SolarIcon name="check-circle" className="w-6 h-6 shrink-0" />
              <span className="text-sm font-black">
                {outcome.isWalkin
                  ? 'ثبت‌نام حضوری و ورود با موفقیت ثبت شد'
                  : 'حضور مهمان با موفقیت ثبت شد'}
              </span>
            </div>
            <p className="text-sm font-bold text-slate-900 dark:text-white">
              {outcome.registrant.first_name} {outcome.registrant.last_name}
              <span className="text-xs font-normal text-slate-600 dark:text-slate-300 mr-2">
                — {outcome.registrant.organization}
              </span>
            </p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              فرم خالی و آماده ورود شماره موبایل یا کد ملی نفر بعدی است.
            </p>
          </div>
        )}
      </section>

      {/* Live Recent Check-Ins List */}
      <section className="bg-white/95 dark:bg-[#111629]/92 border border-slate-200/80 dark:border-white/10 rounded-3xl p-5 sm:p-6 space-y-3.5">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-black text-slate-900 dark:text-white">
            آخرین افراد حاضرشده ({toPersianNum(summary.present_count)})
          </h2>
          <span className="text-[11px] text-slate-500 dark:text-slate-400">بروزرسانی زنده</span>
        </div>

        {(summary.recent_checkins || []).length === 0 ? (
          <p className="text-xs text-slate-500 dark:text-slate-400 text-center py-6">
            هنوز هیچ مهمانی ثبت حضور نشده است.
          </p>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-white/5 max-h-[340px] overflow-y-auto">
            {(summary.recent_checkins || []).map((person) => (
              <div key={person.id} className="py-3 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-sm font-bold text-slate-900 dark:text-white truncate">
                    {person.first_name} {person.last_name}
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-1.5">
                    <span>{person.organization}</span>
                    <span>·</span>
                    <span className="tabular-nums" dir="ltr">{person.mobile}</span>
                    <span>·</span>
                    <span className={person.checkin_source === 'walkin' ? 'text-[#e14974] dark:text-rose-400 font-semibold' : 'text-emerald-600 dark:text-emerald-400 font-semibold'}>
                      {person.checkin_source === 'walkin' ? 'حضوری جدید' : 'ثبت‌نام قبلی'}
                    </span>
                  </div>
                </div>
                <span className="text-xs font-bold tabular-nums text-slate-600 dark:text-slate-300 shrink-0">
                  {formatTimeFa(person.checked_in_at)}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Slide-Up Bottom Sheet for On-the-Spot Walk-In Registration */}
      {sheetOpen &&
        createPortal(
          <div
            className="fixed inset-0 z-[100] flex items-end justify-center p-0 sm:p-4 font-['Vazirmatn']"
            role="dialog"
            aria-modal="true"
            aria-label="ثبت‌نام سریع حضوری"
          >
            <div
              onClick={() => setSheetOpen(false)}
              className="fixed inset-0 bg-slate-950/55 backdrop-blur-sm animate-backdrop-in"
            />
            <div className="relative z-10 w-[calc(100%-1.5rem)] max-w-lg mb-3 sm:mb-6 bg-white dark:bg-[#13182a] border border-slate-200 dark:border-white/10 rounded-[2rem] shadow-2xl max-h-[90dvh] flex flex-col overflow-hidden animate-sheet-in">
              <div className="px-6 pt-3 pb-3.5 border-b border-slate-100 dark:border-white/5">
                <div className="w-11 h-1.5 rounded-full bg-slate-200 dark:bg-slate-700 mx-auto mb-3" />
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <h2 className="text-base sm:text-lg font-black text-slate-900 dark:text-white">
                      ثبت‌نام و ثبت حضور لحظه‌ای
                    </h2>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      این مشخصات در سامانه ثبت‌نام نشده است؛ اطلاعات را وارد کنید.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSheetOpen(false)}
                    className="w-9 h-9 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-500 flex items-center justify-center cursor-pointer"
                    aria-label="بستن"
                  >
                    <SolarIcon name="x" className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <form onSubmit={handleWalkinSubmit} className="overflow-y-auto px-6 py-5 space-y-3.5">
                {sheetError && (
                  <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/30 text-xs font-semibold text-rose-700 dark:text-rose-300 space-y-2">
                    <p>{sheetError}</p>
                    {duplicateExisting && (
                      <button
                        type="button"
                        onClick={async () => {
                          setSheetOpen(false);
                          await handleMark(duplicateExisting, true);
                        }}
                        className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-bold cursor-pointer"
                      >
                        ثبت حضور {duplicateExisting.first_name} {duplicateExisting.last_name}
                      </button>
                    )}
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">نام *</label>
                    <input
                      ref={firstNameRef}
                      type="text"
                      value={walkinForm.first_name}
                      onChange={(e) => setWalkinForm({ ...walkinForm, first_name: e.target.value })}
                      className="w-full bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-700 rounded-xl px-3.5 py-2.5 text-sm text-slate-900 dark:text-white focus:outline-none focus:border-rose-400"
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">نام خانوادگی *</label>
                    <input
                      type="text"
                      value={walkinForm.last_name}
                      onChange={(e) => setWalkinForm({ ...walkinForm, last_name: e.target.value })}
                      className="w-full bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-700 rounded-xl px-3.5 py-2.5 text-sm text-slate-900 dark:text-white focus:outline-none focus:border-rose-400"
                      required
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">شماره موبایل *</label>
                    <input
                      type="tel"
                      inputMode="numeric"
                      dir="ltr"
                      maxLength={14}
                      value={walkinForm.mobile}
                      onChange={(e) => setWalkinForm({ ...walkinForm, mobile: normalizeDigits(e.target.value).slice(0, 14) })}
                      placeholder="09123456789"
                      className="w-full bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-700 rounded-xl px-3.5 py-2.5 text-sm tabular-nums text-slate-900 dark:text-white focus:outline-none focus:border-rose-400"
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">کد ملی (۱۰ رقم) *</label>
                    <input
                      type="text"
                      inputMode="numeric"
                      dir="ltr"
                      maxLength={10}
                      value={walkinForm.national_id}
                      onChange={(e) => setWalkinForm({ ...walkinForm, national_id: normalizeDigits(e.target.value).slice(0, 10) })}
                      className="w-full bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-700 rounded-xl px-3.5 py-2.5 text-sm tabular-nums text-slate-900 dark:text-white focus:outline-none focus:border-rose-400"
                      required
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">سازمان / دستگاه *</label>
                  <input
                    type="text"
                    value={walkinForm.organization}
                    onChange={(e) => setWalkinForm({ ...walkinForm, organization: e.target.value })}
                    placeholder="نام سازمان یا محل فعالیت"
                    className="w-full bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-700 rounded-xl px-3.5 py-2.5 text-sm text-slate-900 dark:text-white focus:outline-none focus:border-rose-400"
                    required
                  />
                </div>

                <div className="flex gap-2.5 pt-2">
                  <button
                    type="button"
                    onClick={() => setSheetOpen(false)}
                    className="min-h-[48px] px-5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-300 cursor-pointer"
                  >
                    انصراف
                  </button>
                  <button
                    type="submit"
                    disabled={busy}
                    className="flex-1 min-h-[48px] rounded-xl bg-gradient-to-l from-[#e14974] via-[#f0606b] to-[#f4824f] text-white text-sm font-black shadow-md disabled:opacity-50 cursor-pointer"
                  >
                    {busy ? 'در حال ثبت...' : 'ثبت‌نام و ثبت حضور'}
                  </button>
                </div>
              </form>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
};
