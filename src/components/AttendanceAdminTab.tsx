import React, { useEffect, useMemo, useState } from 'react';
import { api, socket } from '../services/api';
import { AttendancePayload, CheckinAttendee } from '../types';
import { SolarIcon } from './SolarIcon';
import { exportCsv } from '../utils/spreadsheet';

interface AttendanceAdminTabProps {
  navigate: (route: string) => void;
  onNotice: (success: boolean, text: string) => void;
}

const PERSIAN_DIGITS = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹'];
function toPersianNum(v: number | string): string {
  return String(v).replace(/\d/g, (d) => PERSIAN_DIGITS[Number(d)] || d);
}

function formatDateTimeFa(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('fa-IR', {
    hour: '2-digit',
    minute: '2-digit',
    day: '2-digit',
    month: '2-digit',
  });
}

type FilterMode = 'present_all' | 'present_registered' | 'present_walkin' | 'absent';

export const AttendanceAdminTab: React.FC<AttendanceAdminTabProps> = ({ navigate, onNotice }) => {
  const [data, setData] = useState<AttendancePayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<FilterMode>('present_all');
  const [search, setSearch] = useState('');
  const [busyId, setBusyId] = useState<number | null>(null);

  // Receptionist passcode state
  const [passcodeInput, setPasscodeInput] = useState('');
  const [passcodeBusy, setPasscodeBusy] = useState(false);

  const loadAttendance = async () => {
    try {
      const res = await api.getAdminAttendance();
      setData(res);
    } catch (err) {
      console.error('Error loading attendance:', err);
      onNotice(false, 'خطا در دریافت لیست حاضرین.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAttendance();
    const handleUpdate = () => {
      loadAttendance();
    };
    socket.on('attendance_updated', handleUpdate);
    return () => {
      socket.off('attendance_updated', handleUpdate);
    };
  }, []);

  const rows: CheckinAttendee[] = useMemo(() => {
    if (!data) return [];
    let base: CheckinAttendee[] = [];
    if (filter === 'present_all') base = data.present_list;
    else if (filter === 'present_registered') base = data.present_list.filter((r) => r.checkin_source !== 'walkin');
    else if (filter === 'present_walkin') base = data.present_list.filter((r) => r.checkin_source === 'walkin');
    else base = data.absent_list;

    const q = search.trim().toLowerCase();
    if (!q) return base;
    return base.filter((r) =>
      `${r.first_name} ${r.last_name}`.toLowerCase().includes(q) ||
      (r.mobile || '').includes(q) ||
      (r.national_id || '').includes(q) ||
      (r.organization || '').toLowerCase().includes(q)
    );
  }, [data, filter, search]);

  const handleTogglePresent = async (row: CheckinAttendee) => {
    setBusyId(row.id);
    try {
      await api.togglePresent(row.id, row.present !== 1);
      await loadAttendance();
      onNotice(true, row.present === 1 ? 'حضور لغو شد.' : 'حضور ثبت شد.');
    } catch {
      onNotice(false, 'خطا در تغییر وضعیت حضور.');
    } finally {
      setBusyId(null);
    }
  };

  const handleSavePasscode = async (e: React.FormEvent) => {
    e.preventDefault();
    setPasscodeBusy(true);
    try {
      const res = await api.updateCheckinPasscode(passcodeInput.trim());
      setData((prev) => (prev ? { ...prev, has_checkin_passcode: res.has_checkin_passcode } : prev));
      setPasscodeInput('');
      onNotice(true, res.has_checkin_passcode ? 'رمز اختصاصی مسئول پذیرش ذخیره شد.' : 'رمز اختصاصی حذف شد.');
    } catch (err: any) {
      onNotice(false, err?.response?.data?.error || 'خطا در ذخیره رمز پذیرش.');
    } finally {
      setPasscodeBusy(false);
    }
  };

  const handleClearPasscode = async () => {
    setPasscodeBusy(true);
    try {
      await api.updateCheckinPasscode('');
      setData((prev) => (prev ? { ...prev, has_checkin_passcode: false } : prev));
      onNotice(true, 'رمز اختصاصی مسئول پذیرش حذف شد.');
    } catch {
      onNotice(false, 'خطا در حذف رمز.');
    } finally {
      setPasscodeBusy(false);
    }
  };

  const handleCopyLink = async () => {
    const url = `${window.location.origin}/checkin`;
    try {
      await navigator.clipboard.writeText(url);
      onNotice(true, 'لینک صفحه پذیرش جلوی در کپی شد.');
    } catch {
      onNotice(true, `لینک پذیرش: ${url}`);
    }
  };

  const handleExportPresent = () => {
    if (!data || data.present_list.length === 0) {
      onNotice(false, 'هنوز فرد حاضری برای خروجی وجود ندارد.');
      return;
    }
    const headers = ['ردیف', 'نام', 'نام خانوادگی', 'موبایل', 'کد ملی', 'سازمان', 'نحوه ثبت', 'زمان ورود', 'اپراتور'];
    const csvRows = data.present_list.map((r, i) => [
      i + 1,
      r.first_name,
      r.last_name,
      r.mobile,
      r.national_id || '',
      r.organization,
      r.checkin_source === 'walkin' ? 'حضوری جلوی در' : 'ثبت‌نام قبلی',
      formatDateTimeFa(r.checked_in_at),
      r.checked_in_by || '',
    ]);
    exportCsv(`present_attendees_${new Date().toISOString().slice(0, 10)}.csv`, headers, csvRows);
    onNotice(true, 'فایل گزارش حاضرین امروز دانلود شد.');
  };

  if (loading || !data) {
    return (
      <div className="flex items-center justify-center py-16">
        <div className="w-8 h-8 rounded-full border-2 border-rose-500/25 border-t-rose-500 animate-spin" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Top Action Header */}
      <div className="bg-white/95 dark:bg-[#111629]/92 border border-slate-200/80 dark:border-white/10 rounded-3xl p-5 sm:p-6 shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <h2 className="text-lg font-black text-slate-900 dark:text-white flex items-center gap-2">
            <SolarIcon name="check-circle" className="w-5 h-5 text-emerald-500" />
            <span>گزارش حاضرین روز رویداد (پذیرش جلوی در)</span>
          </h2>
          <p className="text-xs text-slate-600 dark:text-slate-400">
            این بخش فقط افرادی را که هنگام ورود به سالن حضور زده‌اند (چه ثبت‌نام قبلی و چه ثبت‌نام حضوری) جدا از کل ثبت‌نام‌های هفته قبل نمایش می‌دهد.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => navigate('checkin')}
            className="min-h-[42px] px-4 rounded-xl bg-gradient-to-l from-[#e14974] to-[#f4824f] text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-sm cursor-pointer whitespace-nowrap"
          >
            <SolarIcon name="external-link" className="w-4 h-4" />
            <span>باز کردن صفحه پذیرش</span>
          </button>
          <button
            type="button"
            onClick={handleCopyLink}
            className="min-h-[42px] px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-bold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <SolarIcon name="copy" className="w-4 h-4" />
            <span>کپی لینک</span>
          </button>
          <button
            type="button"
            onClick={handleExportPresent}
            className="min-h-[42px] px-3.5 rounded-xl border border-emerald-200 dark:border-emerald-500/30 bg-emerald-50 dark:bg-emerald-500/10 text-xs font-bold text-emerald-700 dark:text-emerald-300 inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <SolarIcon name="download" className="w-4 h-4" />
            <span>خروجی اکسل حاضرین</span>
          </button>
        </div>
      </div>

      {/* Attendance KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        {[
          { label: 'کل حاضرین امروز', value: data.summary.present_count, tone: 'text-emerald-600 dark:text-emerald-400' },
          { label: 'حاضر از ثبت‌نام قبلی', value: data.summary.pre_registered_present, tone: 'text-blue-600 dark:text-blue-400' },
          { label: 'ثبت‌نام حضوری جلوی در', value: data.summary.walkin_count, tone: 'text-[#e14974] dark:text-rose-400' },
          { label: 'غایبین / نیامده', value: data.summary.absent_count, tone: 'text-slate-600 dark:text-slate-400' },
        ].map((kpi) => (
          <div
            key={kpi.label}
            className="bg-white/95 dark:bg-[#111629]/92 border border-slate-200/80 dark:border-white/10 rounded-3xl p-4 sm:p-5 shadow-sm"
          >
            <div className="text-xs text-slate-500 dark:text-slate-400 mb-1.5">{kpi.label}</div>
            <div className={`text-3xl font-black tabular-nums ${kpi.tone}`}>{toPersianNum(kpi.value)}</div>
          </div>
        ))}
      </div>

      {/* Dedicated Receptionist Passcode Setup */}
      <div className="bg-white/95 dark:bg-[#111629]/92 border border-slate-200/80 dark:border-white/10 rounded-3xl p-5 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1">
          <h3 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-2">
            <SolarIcon name="lock" className="w-4 h-4 text-[#e14974] dark:text-rose-400" />
            <span>رمز اختصاصی مسئول پذیرش جلوی در</span>
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {data.has_checkin_passcode
              ? 'یک رمز اختصاصی فعال است. فرد جلوی در با آدرس /checkin و این رمز فقط به پذیرش دسترسی دارد.'
              : 'می‌توانید یک رمز ساده اختصاصی تعریف کنید تا بدون دادن رمز مدیر، گوشی را به مسئول پذیرش بسپارید.'}
          </p>
        </div>

        <form onSubmit={handleSavePasscode} className="flex flex-wrap items-center gap-2 shrink-0">
          <input
            type="password"
            value={passcodeInput}
            onChange={(e) => setPasscodeInput(e.target.value)}
            placeholder={data.has_checkin_passcode ? 'رمز جدید (حداقل ۴ حرف)' : 'تعریف رمز پذیرش'}
            className="w-48 bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-700 rounded-xl px-3.5 py-2 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-rose-400"
          />
          <button
            type="submit"
            disabled={passcodeBusy || passcodeInput.trim().length < 4}
            className="min-h-[38px] px-4 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-bold cursor-pointer disabled:opacity-40"
          >
            ذخیره رمز
          </button>
          {data.has_checkin_passcode && (
            <button
              type="button"
              disabled={passcodeBusy}
              onClick={handleClearPasscode}
              className="min-h-[38px] px-3 rounded-xl border border-rose-200 dark:border-rose-500/30 text-rose-600 dark:text-rose-400 text-xs font-bold cursor-pointer"
            >
              حذف
            </button>
          )}
        </form>
      </div>

      {/* Filters & Attendee Table */}
      <div className="bg-white/95 dark:bg-[#111629]/92 border border-slate-200/80 dark:border-white/10 rounded-3xl p-5 sm:p-6 shadow-sm space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex overflow-x-auto gap-1.5 pb-1">
            {[
              { id: 'present_all' as const, label: `همه حاضرین (${toPersianNum(data.summary.present_count)})` },
              { id: 'present_registered' as const, label: `ثبت‌نام قبلی (${toPersianNum(data.summary.pre_registered_present)})` },
              { id: 'present_walkin' as const, label: `حضوری جلوی در (${toPersianNum(data.summary.walkin_count)})` },
              { id: 'absent' as const, label: `غایبین (${toPersianNum(data.summary.absent_count)})` },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id)}
                className={`min-h-[38px] px-3.5 rounded-xl text-xs font-bold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  filter === tab.id
                    ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900'
                    : 'bg-slate-100 dark:bg-slate-800/70 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="جستجوی نام، موبایل، کد ملی یا سازمان..."
            className="w-full md:w-72 bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-700 rounded-xl px-3.5 py-2 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-rose-400"
          />
        </div>

        {rows.length === 0 ? (
          <div className="py-12 text-center text-sm text-slate-500 dark:text-slate-400 border border-dashed border-slate-200 dark:border-slate-700 rounded-2xl">
            موردی در این بخش یافت نشد.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-start">
              <thead>
                <tr className="border-b border-slate-200 dark:border-white/10 text-xs text-slate-500 dark:text-slate-400">
                  <th className="py-3 px-3 text-start font-semibold">#</th>
                  <th className="py-3 px-3 text-start font-semibold">نام و نام خانوادگی</th>
                  <th className="py-3 px-3 text-start font-semibold">موبایل</th>
                  <th className="py-3 px-3 text-start font-semibold">سازمان</th>
                  <th className="py-3 px-3 text-start font-semibold">وضعیت / منبع</th>
                  <th className="py-3 px-3 text-start font-semibold">ساعت حضور</th>
                  <th className="py-3 px-3 text-end font-semibold">عملیات</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-white/5">
                {rows.map((row, idx) => (
                  <tr key={row.id} className="hover:bg-slate-50/80 dark:hover:bg-white/[0.02]">
                    <td className="py-3 px-3 text-xs tabular-nums text-slate-500">{toPersianNum(idx + 1)}</td>
                    <td className="py-3 px-3 font-bold text-slate-900 dark:text-white whitespace-nowrap">
                      {row.first_name} {row.last_name}
                    </td>
                    <td className="py-3 px-3 tabular-nums text-slate-700 dark:text-slate-300" dir="ltr">
                      {row.mobile}
                    </td>
                    <td className="py-3 px-3 text-xs text-slate-600 dark:text-slate-300">{row.organization}</td>
                    <td className="py-3 px-3 text-xs font-semibold whitespace-nowrap">
                      {row.present === 1 ? (
                        <span className={row.checkin_source === 'walkin' ? 'text-[#e14974] dark:text-rose-400' : 'text-emerald-600 dark:text-emerald-400'}>
                          {row.checkin_source === 'walkin' ? 'حاضر (حضوری جلوی در)' : 'حاضر (ثبت‌نام قبلی)'}
                        </span>
                      ) : (
                        <span className="text-slate-500 dark:text-slate-400">غایب</span>
                      )}
                    </td>
                    <td className="py-3 px-3 text-xs tabular-nums text-slate-600 dark:text-slate-300 whitespace-nowrap">
                      {row.present === 1 ? formatDateTimeFa(row.checked_in_at) : '—'}
                    </td>
                    <td className="py-3 px-3 text-end whitespace-nowrap">
                      <button
                        type="button"
                        disabled={busyId === row.id}
                        onClick={() => handleTogglePresent(row)}
                        className={`min-h-[34px] px-3 rounded-lg text-xs font-bold cursor-pointer disabled:opacity-40 ${
                          row.present === 1
                            ? 'border border-rose-200 dark:border-rose-500/30 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/10'
                            : 'bg-emerald-600 text-white hover:bg-emerald-700'
                        }`}
                      >
                        {row.present === 1 ? 'لغو حضور' : 'ثبت حضور'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
