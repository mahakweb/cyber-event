import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { SolarIcon } from './SolarIcon';

interface FakeUserModalProps {
  open: boolean;
  submitting: boolean;
  onClose: () => void;
  onSubmit: (payload: {
    mode: 'single' | 'bulk';
    first_name?: string;
    last_name?: string;
    mobile?: string;
    national_id?: string;
    national_id_mode?: 'empty' | 'fake' | 'custom';
    organization?: string;
    present?: boolean;
    count?: number;
  }) => Promise<void>;
}

export const FakeUserModal: React.FC<FakeUserModalProps> = ({
  open,
  submitting,
  onClose,
  onSubmit,
}) => {
  const [mode, setMode] = useState<'single' | 'bulk'>('single');
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [mobile, setMobile] = useState('');
  const [organization, setOrganization] = useState('اکانت تستی');
  const [nidMode, setNidMode] = useState<'empty' | 'fake' | 'custom'>('empty');
  const [customNid, setCustomNid] = useState('');
  const [present, setPresent] = useState(true);
  const [count, setCount] = useState(5);
  const [errorMsg, setErrorMsg] = useState('');

  if (!open || typeof document === 'undefined') return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    try {
      await onSubmit({
        mode,
        first_name: firstName.trim() || undefined,
        last_name: lastName.trim() || undefined,
        mobile: mode === 'single' ? mobile.trim() || undefined : undefined,
        national_id: mode === 'single' && nidMode === 'custom' ? customNid.trim() : undefined,
        national_id_mode: mode === 'bulk' && nidMode === 'custom' ? 'empty' : nidMode,
        organization: organization.trim() || 'اکانت تستی',
        present,
        count: mode === 'bulk' ? count : 1,
      });
      setFirstName('');
      setLastName('');
      setMobile('');
      setCustomNid('');
      setErrorMsg('');
    } catch (err: any) {
      setErrorMsg(err?.response?.data?.error || err?.message || 'خطا در ایجاد کاربر تستی.');
    }
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[130] flex items-end sm:items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="ساخت کاربر تستی"
      dir="rtl"
    >
      <div
        className="absolute inset-0 bg-slate-950/65 backdrop-blur-sm"
        onClick={() => !submitting && onClose()}
      />

      <div className="relative w-full sm:max-w-lg max-h-[92vh] flex flex-col bg-white dark:bg-[#111629] border-t sm:border border-slate-200 dark:border-white/10 rounded-t-[2rem] sm:rounded-[2rem] shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="px-5 sm:px-6 py-4 border-b border-slate-200/80 dark:border-white/10 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-violet-500/12 dark:bg-violet-500/20 text-violet-600 dark:text-violet-400 flex items-center justify-center shrink-0">
              <SolarIcon name="sparkles" className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base sm:text-lg font-black text-slate-900 dark:text-white">
                ساخت کاربر تستی (فیک)
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                بدون تداخل با کاربران واقعی و با برچسب مجزا
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            aria-label="بستن"
            className="w-9 h-9 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 flex items-center justify-center cursor-pointer disabled:opacity-50"
          >
            <SolarIcon name="x" className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="overflow-y-auto px-5 sm:px-6 py-4 space-y-4">
          <div className="p-3 rounded-2xl bg-violet-500/8 dark:bg-violet-500/12 border border-violet-500/20 text-violet-800 dark:text-violet-300 text-xs leading-relaxed flex items-start gap-2">
            <SolarIcon name="shield" className="w-4 h-4 mt-0.5 shrink-0" />
            <span>
              این کاربران با پیش‌شماره اختصاصی <span dir="ltr" className="font-bold tabular-nums">0900</span> ساخته می‌شوند، برچسب «تستی» دارند و هر زمان بخواهید می‌توانید همه آن‌ها را بدون دست‌خوردن اعضای واقعی پاک کنید.
            </span>
          </div>

          {/* Mode Toggle */}
          <div className="grid grid-cols-2 p-1 rounded-2xl bg-slate-100 dark:bg-slate-900/80 gap-1">
            <button
              type="button"
              onClick={() => { setMode('single'); setErrorMsg(''); }}
              className={`py-2 rounded-xl text-xs sm:text-sm font-bold transition-all cursor-pointer ${
                mode === 'single'
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              ساخت تکی
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('bulk');
                if (nidMode === 'custom') setNidMode('empty');
                setErrorMsg('');
              }}
              className={`py-2 rounded-xl text-xs sm:text-sm font-bold transition-all cursor-pointer ${
                mode === 'bulk'
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              ساخت گروهی
            </button>
          </div>

          {errorMsg && (
            <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/25 text-xs font-bold text-rose-700 dark:text-rose-300 flex items-center gap-2">
              <SolarIcon name="alert-circle" className="w-4 h-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {mode === 'bulk' && (
            <div className="space-y-2">
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                تعداد کاربر تستی (۱ تا ۵۰)
              </label>
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  min={1}
                  max={50}
                  value={count}
                  onChange={(e) => setCount(Math.min(50, Math.max(1, Number(e.target.value) || 1)))}
                  className="w-24 bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 text-center text-sm font-black tabular-nums text-slate-900 dark:text-white focus:outline-none focus:border-violet-400"
                />
                {[3, 5, 10, 20].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setCount(preset)}
                    className={`px-3 py-2 rounded-xl text-xs font-bold border transition-all cursor-pointer tabular-nums ${
                      count === preset
                        ? 'bg-violet-600 text-white border-violet-600'
                        : 'bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    {preset}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                {mode === 'bulk' ? 'پیش‌وند نام (اختیاری)' : 'نام (اختیاری)'}
              </label>
              <input
                type="text"
                value={firstName}
                onChange={(e) => setFirstName(e.target.value)}
                placeholder="کاربر"
                className="w-full bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-700 rounded-xl px-3.5 py-2.5 text-sm text-slate-900 dark:text-white focus:outline-none focus:border-violet-400"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                {mode === 'bulk' ? 'پیش‌وند نام خانوادگی (اختیاری)' : 'نام خانوادگی (اختیاری)'}
              </label>
              <input
                type="text"
                value={lastName}
                onChange={(e) => setLastName(e.target.value)}
                placeholder="تستی"
                className="w-full bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-700 rounded-xl px-3.5 py-2.5 text-sm text-slate-900 dark:text-white focus:outline-none focus:border-violet-400"
              />
            </div>
          </div>

          {mode === 'single' && (
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                شماره موبایل (اختیاری)
              </label>
              <input
                type="tel"
                dir="ltr"
                value={mobile}
                onChange={(e) => setMobile(e.target.value)}
                placeholder="خالی = ساخت خودکار 0900xxxxxxx"
                className="w-full bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-700 rounded-xl px-3.5 py-2.5 text-sm tabular-nums text-slate-900 dark:text-white focus:outline-none focus:border-violet-400"
              />
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              سازمان / برچسب
            </label>
            <input
              type="text"
              value={organization}
              onChange={(e) => setOrganization(e.target.value)}
              placeholder="اکانت تستی"
              className="w-full bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-700 rounded-xl px-3.5 py-2.5 text-sm text-slate-900 dark:text-white focus:outline-none focus:border-violet-400"
            />
          </div>

          <div className="space-y-2">
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
              وضعیت کد ملی
            </label>
            <div className="flex flex-wrap gap-1.5">
              {([
                { id: 'empty', label: 'بدون کد ملی' },
                { id: 'fake', label: 'کد ملی فیک خودکار' },
                ...(mode === 'single' ? [{ id: 'custom', label: 'کد ملی دلخواه' }] : []),
              ] as { id: 'empty' | 'fake' | 'custom'; label: string }[]).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setNidMode(opt.id)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                    nidMode === opt.id
                      ? 'bg-violet-600 text-white border-violet-600'
                      : 'bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
            {mode === 'single' && nidMode === 'custom' && (
              <input
                type="text"
                dir="ltr"
                maxLength={10}
                value={customNid}
                onChange={(e) => setCustomNid(e.target.value)}
                placeholder="۱۰ رقم کد ملی تستی"
                className="w-full bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-700 rounded-xl px-3.5 py-2.5 text-sm tabular-nums text-slate-900 dark:text-white focus:outline-none focus:border-violet-400"
              />
            )}
          </div>

          <label className="flex items-center gap-2.5 text-xs font-semibold text-slate-700 dark:text-slate-300 cursor-pointer pt-1">
            <input
              type="checkbox"
              checked={present}
              onChange={(e) => setPresent(e.target.checked)}
              className="w-4 h-4 accent-violet-600 rounded"
            />
            <span>از ابتدا به عنوان «حاضر در سالن» ثبت شود</span>
          </label>

          <div className="flex items-center gap-2.5 pt-2">
            <button
              type="button"
              disabled={submitting}
              onClick={onClose}
              className="px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-bold text-slate-700 dark:text-slate-300 cursor-pointer disabled:opacity-50"
            >
              انصراف
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="flex-1 py-2.5 rounded-xl bg-violet-600 hover:bg-violet-500 text-white text-sm font-black shadow-lg shadow-violet-500/25 cursor-pointer disabled:opacity-50 flex items-center justify-center gap-2"
            >
              <SolarIcon name="plus" className="w-4 h-4" />
              <span>
                {submitting
                  ? 'در حال ساخت...'
                  : mode === 'bulk'
                    ? `ساخت ${count} کاربر تستی`
                    : 'ساخت کاربر تستی'}
              </span>
            </button>
          </div>
        </form>
      </div>
    </div>,
    document.body
  );
};
