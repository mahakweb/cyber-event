import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { api, socket } from '../services/api';
import { EventSettings, TimelineItem, TimelineStatePayload } from '../types';
import { SolarIcon } from './SolarIcon';
import { ConfirmSheetTone } from './ConfirmBottomSheet';

interface TimelineAdminTabProps {
  settings: EventSettings | null;
  onSettingsChanged: (updated: EventSettings) => void;
  navigate: (route: string) => void;
  onNotice?: (message: string, tone?: 'success' | 'error' | 'info') => void;
  requestConfirm: (cfg: {
    title: string;
    message: string;
    confirmLabel?: string;
    tone?: ConfirmSheetTone;
    icon?: string;
    onConfirm: () => Promise<void> | void;
  }) => void;
}

const TIMELINE_ICON_CHOICES = [
  { id: 'ticket', label: 'پذیرش' },
  { id: 'mic', label: 'سخنرانی' },
  { id: 'presentation', label: 'ارائه' },
  { id: 'coffee', label: 'استراحت' },
  { id: 'trophy', label: 'مسابقه' },
  { id: 'gift', label: 'قرعه‌کشی' },
  { id: 'shield', label: 'امنیت' },
  { id: 'award', label: 'جایزه' },
  { id: 'users', label: 'پنل' },
  { id: 'clock', label: 'زمان' },
  { id: 'calendar', label: 'تقویم' },
  { id: 'flag', label: 'افتتاح' },
  { id: 'play', label: 'شروع' },
  { id: 'sparkles', label: 'ویژه' },
  { id: 'building', label: 'سازمان' },
  { id: 'map-pin', label: 'مکان' },
  { id: 'book-open', label: 'کارگاه' },
  { id: 'cpu', label: 'فناوری' },
  { id: 'network', label: 'شبکه' },
  { id: 'lock', label: 'حفاظت' },
  { id: 'target', label: 'هدف' },
  { id: 'activity', label: 'پایش' },
  { id: 'check-circle', label: 'جمع‌بندی' },
  { id: 'file-text', label: 'سند' },
];

const INTERNAL_ROUTE_OPTIONS = [
  { value: '', label: 'بدون دکمه' },
  { value: 'home', label: 'صفحه ثبت‌نام (اصلی)' },
  { value: 'presentation', label: 'صفحه ارائه کلیدی' },
  { value: 'competition', label: 'صفحه مسابقه آنلاین' },
  { value: 'draw', label: 'صفحه قرعه‌کشی زنده' },
  { value: 'ticket-search', label: 'صفحه پیگیری بلیت' },
  { value: '__custom__', label: 'لینک دلخواه (https://...)' },
];

const PERSIAN_DIGITS = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹'];
function toPersianNum(n: number | string): string {
  return String(n).replace(/\d/g, (d) => PERSIAN_DIGITS[Number(d)] || d);
}

interface ItemFormState {
  title: string;
  description: string;
  time_label: string;
  speaker: string;
  icon: string;
  route_preset: string;
  custom_url: string;
  action_label: string;
}

const EMPTY_FORM: ItemFormState = {
  title: '',
  description: '',
  time_label: '',
  speaker: '',
  icon: 'clock',
  route_preset: '',
  custom_url: '',
  action_label: '',
};

export const TimelineAdminTab: React.FC<TimelineAdminTabProps> = ({
  settings,
  onSettingsChanged,
  navigate,
  onNotice,
  requestConfirm,
}) => {
  const [timeline, setTimeline] = useState<TimelineStatePayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  // Header & nav settings local form
  const [timelineTitle, setTimelineTitle] = useState('');
  const [timelineSubtitle, setTimelineSubtitle] = useState('');
  const [navLabel, setNavLabel] = useState('سین جلسه');
  const [showNav, setShowNav] = useState(true);
  const [timelineActive, setTimelineActive] = useState(true);

  // Modal state for creating / editing timeline steps
  const [modalOpen, setModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<TimelineItem | null>(null);
  const [form, setForm] = useState<ItemFormState>(EMPTY_FORM);
  const [formError, setFormError] = useState('');

  const syncSettingsFromProp = (st: EventSettings | null) => {
    if (!st) return;
    setTimelineTitle(st.timeline_title || 'سین جلسه و زمان‌بندی برنامه');
    setTimelineSubtitle(st.timeline_subtitle || 'برنامه گام‌به‌گام رویداد هفته ملی امنیت سایبری');
    setNavLabel(st.nav_timeline_label || 'سین جلسه');
    setShowNav((st.show_nav_timeline ?? 1) === 1);
    setTimelineActive((st.timeline_active ?? 1) === 1);
  };

  const fetchTimeline = async () => {
    try {
      const data = await api.getTimeline();
      setTimeline(data);
    } catch (err) {
      console.error('Error loading timeline:', err);
      onNotice?.('خطا در دریافت اطلاعات سین جلسه.', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchTimeline();
    syncSettingsFromProp(settings);
    const handleTimelineUpdated = (payload: TimelineStatePayload) => {
      if (payload && Array.isArray(payload.items)) {
        setTimeline(payload);
      }
    };
    socket.on('timeline_updated', handleTimelineUpdated);
    return () => {
      socket.off('timeline_updated', handleTimelineUpdated);
    };
  }, []);

  useEffect(() => {
    syncSettingsFromProp(settings);
  }, [
    settings?.timeline_title,
    settings?.timeline_subtitle,
    settings?.nav_timeline_label,
    settings?.show_nav_timeline,
    settings?.timeline_active,
  ]);

  const items = timeline?.items || [];
  const currentIndex = timeline?.current_index ?? 0;
  const completedAll = timeline?.completed_all ?? false;

  const setLiveStep = async (nextIndex: number) => {
    setBusy(true);
    try {
      const res = await api.setTimelineStep(nextIndex);
      if (res?.timeline) setTimeline(res.timeline);
      onNotice?.('مرحله فعلی سین جلسه برای همه کاربران بروزرسانی شد.', 'success');
    } catch (err: any) {
      onNotice?.(err?.response?.data?.error || 'خطا در تغییر مرحله.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await api.updateSettings({
        timeline_title: timelineTitle.trim() || 'سین جلسه و زمان‌بندی برنامه',
        timeline_subtitle: timelineSubtitle.trim(),
        nav_timeline_label: navLabel.trim() || 'سین جلسه',
        show_nav_timeline: showNav ? 1 : 0,
        timeline_active: timelineActive ? 1 : 0,
      });
      if (res?.settings) onSettingsChanged(res.settings);
      onNotice?.('تنظیمات صفحه سین جلسه ذخیره شد.', 'success');
    } catch (err: any) {
      onNotice?.(err?.response?.data?.error || 'خطا در ذخیره تنظیمات.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const openCreateModal = () => {
    setEditingItem(null);
    setForm(EMPTY_FORM);
    setFormError('');
    setModalOpen(true);
  };

  const openEditModal = (item: TimelineItem) => {
    const isInternal = ['','home','competition','draw','presentation','ticket-search'].includes(item.action_route || '');
    setEditingItem(item);
    setForm({
      title: item.title || '',
      description: item.description || '',
      time_label: item.time_label || '',
      speaker: item.speaker || '',
      icon: item.icon || 'clock',
      route_preset: isInternal ? (item.action_route || '') : '__custom__',
      custom_url: isInternal ? '' : (item.action_route || ''),
      action_label: item.action_label || '',
    });
    setFormError('');
    setModalOpen(true);
  };

  const handleSubmitItem = async (e: React.FormEvent) => {
    e.preventDefault();
    const title = form.title.trim();
    if (!title) {
      setFormError('عنوان مرحله الزامی است.');
      return;
    }

    let finalRoute = '';
    if (form.route_preset === '__custom__') {
      const rawUrl = form.custom_url.trim();
      if (!/^https?:\/\//i.test(rawUrl)) {
        setFormError('لینک دلخواه باید با https:// یا http:// شروع شود.');
        return;
      }
      finalRoute = rawUrl;
    } else {
      finalRoute = form.route_preset;
    }

    if (finalRoute && !form.action_label.trim()) {
      setFormError('لطفاً متن دکمه را وارد کنید.');
      return;
    }

    setBusy(true);
    setFormError('');
    try {
      const payload = {
        title,
        description: form.description.trim(),
        time_label: form.time_label.trim(),
        speaker: form.speaker.trim(),
        icon: form.icon,
        action_label: finalRoute ? form.action_label.trim() : '',
        action_route: finalRoute,
      };
      if (editingItem) {
        const res = await api.updateTimelineItem(editingItem.id, payload);
        if (res?.timeline) setTimeline(res.timeline);
        onNotice?.('مرحله ویرایش شد.', 'success');
      } else {
        const res = await api.createTimelineItem(payload);
        if (res?.timeline) setTimeline(res.timeline);
        onNotice?.('مرحله جدید به سین جلسه اضافه شد.', 'success');
      }
      setModalOpen(false);
    } catch (err: any) {
      setFormError(err?.response?.data?.error || 'خطا در ذخیره‌سازی مرحله.');
    } finally {
      setBusy(false);
    }
  };

  const handleMove = async (idx: number, direction: 'up' | 'down') => {
    const swapIdx = direction === 'up' ? idx - 1 : idx + 1;
    if (swapIdx < 0 || swapIdx >= items.length) return;
    const orderedIds = items.map((it) => it.id);
    const tmp = orderedIds[idx];
    orderedIds[idx] = orderedIds[swapIdx];
    orderedIds[swapIdx] = tmp;

    setBusy(true);
    try {
      const res = await api.reorderTimelineItems(orderedIds);
      if (res?.timeline) setTimeline(res.timeline);
    } catch (err: any) {
      onNotice?.(err?.response?.data?.error || 'خطا در تغییر ترتیب.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = (item: TimelineItem) => {
    requestConfirm({
      title: 'حذف مرحله از سین جلسه',
      message: `آیا از حذف «${item.title}» اطمینان دارید؟`,
      confirmLabel: 'حذف مرحله',
      tone: 'danger',
      icon: 'trash',
      onConfirm: async () => {
        setBusy(true);
        try {
          const res = await api.deleteTimelineItem(item.id);
          if (res?.timeline) setTimeline(res.timeline);
          onNotice?.('مرحله حذف شد.', 'success');
        } catch (err: any) {
          onNotice?.(err?.response?.data?.error || 'خطا در حذف مرحله.', 'error');
        } finally {
          setBusy(false);
        }
      },
    });
  };

  const handleReset = () => {
    requestConfirm({
      title: 'بازنشانی سین جلسه به پیش‌فرض',
      message: 'تمام مراحل فعلی جایگزین برنامه پیش‌فرض ۸ مرحله‌ای می‌شوند. ادامه می‌دهید؟',
      confirmLabel: 'بازنشانی',
      tone: 'warning',
      icon: 'refresh',
      onConfirm: async () => {
        setBusy(true);
        try {
          const res = await api.resetTimeline();
          if (res?.timeline) setTimeline(res.timeline);
          onNotice?.('سین جلسه به حالت پیش‌فرض بازنشانی شد.', 'success');
        } catch (err: any) {
          onNotice?.(err?.response?.data?.error || 'خطا در بازنشانی.', 'error');
        } finally {
          setBusy(false);
        }
      },
    });
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-16">
        <div className="w-8 h-8 rounded-full border-2 border-rose-500/25 border-t-rose-500 animate-spin" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Live Stage Controller Card */}
      <div className="bg-white/95 dark:bg-[#111629]/92 border border-slate-200/80 dark:border-white/10 rounded-3xl p-5 sm:p-6 shadow-sm space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <h2 className="text-lg font-black text-slate-900 dark:text-white flex items-center gap-2">
              <SolarIcon name="calendar" className="w-5 h-5 text-[#e14974] dark:text-rose-400" />
              <span>کنترل زنده سین جلسه</span>
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-400">
              {completedAll
                ? 'وضعیت فعلی: تمامی مراحل تکمیل و تیک خورده‌اند.'
                : currentIndex < 0
                  ? 'وضعیت فعلی: در انتظار شروع رویداد (همه مراحل پیش‌رو).'
                  : items[currentIndex]
                    ? `مرحله فعال اکنون: ${toPersianNum(currentIndex + 1)} — ${items[currentIndex].title}`
                    : 'هیچ مرحله‌ای وجود ندارد.'}
            </p>
          </div>

          <button
            type="button"
            onClick={() => navigate('timeline')}
            className="min-h-[42px] px-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 hover:border-rose-300 dark:hover:border-rose-500/50 text-xs font-bold text-slate-800 dark:text-slate-100 inline-flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap"
          >
            <SolarIcon name="external-link" className="w-4 h-4 text-[#e14974] dark:text-rose-400" />
            <span>مشاهده صفحه عمومی</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            disabled={busy || items.length === 0 || currentIndex <= -1}
            onClick={() => setLiveStep(currentIndex - 1)}
            className="min-h-[44px] px-4 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
          >
            <SolarIcon name="chevron-right" className="w-4 h-4" />
            <span>مرحله قبلی</span>
          </button>

          <button
            type="button"
            disabled={busy || items.length === 0 || currentIndex >= items.length}
            onClick={() => setLiveStep(currentIndex + 1)}
            className="min-h-[44px] px-5 rounded-xl bg-gradient-to-l from-[#e14974] via-[#f0606b] to-[#f4824f] text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-[0_10px_24px_-8px_rgba(225,73,116,0.65)] disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
          >
            <span>مرحله بعدی و تیک‌زدن فعلی</span>
            <SolarIcon name="chevron-left" className="w-4 h-4" />
          </button>

          <button
            type="button"
            disabled={busy || items.length === 0 || completedAll}
            onClick={() => setLiveStep(items.length)}
            className="min-h-[44px] px-4 rounded-xl bg-emerald-500/12 hover:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30 text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
          >
            <SolarIcon name="check-circle" className="w-4 h-4" />
            <span>تکمیل همه</span>
          </button>

          <button
            type="button"
            disabled={busy || items.length === 0 || currentIndex === -1}
            onClick={() => setLiveStep(-1)}
            className="min-h-[44px] px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
          >
            <SolarIcon name="refresh" className="w-4 h-4" />
            <span>بازگشت به شروع</span>
          </button>
        </div>
      </div>

      {/* Header & Visibility Settings */}
      <form
        onSubmit={handleSaveSettings}
        className="bg-white/95 dark:bg-[#111629]/92 border border-slate-200/80 dark:border-white/10 rounded-3xl p-5 sm:p-6 shadow-sm space-y-4"
      >
        <div className="flex items-center justify-between gap-3">
          <h3 className="text-sm font-black text-slate-900 dark:text-white">تنظیمات نمایش صفحه سین جلسه</h3>
          <button
            type="submit"
            disabled={busy}
            className="min-h-[40px] px-4 rounded-xl bg-slate-900 hover:bg-slate-800 dark:bg-white dark:hover:bg-slate-100 text-white dark:text-slate-900 text-xs font-bold cursor-pointer disabled:opacity-50"
          >
            ذخیره تنظیمات
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">عنوان صفحه</label>
            <input
              type="text"
              value={timelineTitle}
              onChange={(e) => setTimelineTitle(e.target.value)}
              className="w-full bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-700 rounded-xl px-3.5 py-2.5 text-sm text-slate-900 dark:text-white focus:outline-none focus:border-rose-400"
            />
          </div>
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">زیرعنوان / توضیح کوتاه</label>
            <input
              type="text"
              value={timelineSubtitle}
              onChange={(e) => setTimelineSubtitle(e.target.value)}
              className="w-full bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-700 rounded-xl px-3.5 py-2.5 text-sm text-slate-900 dark:text-white focus:outline-none focus:border-rose-400"
            />
          </div>
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">متن لینک در منوی بالا</label>
            <input
              type="text"
              value={navLabel}
              onChange={(e) => setNavLabel(e.target.value)}
              className="w-full bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-700 rounded-xl px-3.5 py-2.5 text-sm text-slate-900 dark:text-white focus:outline-none focus:border-rose-400"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-6 pt-1">
          <label className="flex items-center gap-2.5 cursor-pointer text-xs font-semibold text-slate-700 dark:text-slate-300">
            <input
              type="checkbox"
              checked={timelineActive}
              onChange={(e) => setTimelineActive(e.target.checked)}
              className="w-4 h-4 accent-[#e14974]"
            />
            <span>صفحه عمومی سین جلسه فعال باشد</span>
          </label>
          <label className="flex items-center gap-2.5 cursor-pointer text-xs font-semibold text-slate-700 dark:text-slate-300">
            <input
              type="checkbox"
              checked={showNav}
              onChange={(e) => setShowNav(e.target.checked)}
              className="w-4 h-4 accent-[#e14974]"
            />
            <span>نمایش لینک «سین جلسه» در منوی بالای سایت</span>
          </label>
        </div>
      </form>

      {/* Dynamic Items Manager */}
      <div className="bg-white/95 dark:bg-[#111629]/92 border border-slate-200/80 dark:border-white/10 rounded-3xl p-5 sm:p-6 shadow-sm space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-black text-slate-900 dark:text-white">مراحل سین جلسه ({toPersianNum(items.length)})</h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              مراحل را ویرایش، مرتب یا حذف کنید؛ یا روی «انتخاب به‌عنوان مرحله فعلی» بزنید.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={handleReset}
              className="min-h-[42px] px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 cursor-pointer"
            >
              <SolarIcon name="refresh" className="w-4 h-4" />
              <span>پیش‌فرض</span>
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={openCreateModal}
              className="min-h-[42px] px-4 rounded-xl bg-gradient-to-l from-[#e14974] to-[#f4824f] text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-sm cursor-pointer"
            >
              <SolarIcon name="plus" className="w-4 h-4" />
              <span>افزودن مرحله</span>
            </button>
          </div>
        </div>

        {items.length === 0 ? (
          <div className="py-12 text-center text-sm text-slate-500 dark:text-slate-400 border border-dashed border-slate-200 dark:border-slate-700 rounded-2xl">
            هنوز مرحله‌ای ثبت نشده است. روی «افزودن مرحله» بزنید.
          </div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-white/5 border border-slate-200/80 dark:border-white/10 rounded-2xl overflow-hidden">
            {items.map((item, idx) => {
              const isCompleted = completedAll || idx < currentIndex;
              const isActive = !completedAll && idx === currentIndex;
              return (
                <div
                  key={item.id}
                  className={`p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4 transition-colors ${
                    isActive
                      ? 'bg-rose-50/75 dark:bg-rose-500/10'
                      : isCompleted
                        ? 'bg-emerald-50/35 dark:bg-emerald-500/5'
                        : 'bg-transparent'
                  }`}
                >
                  <div className="flex items-start gap-3.5 min-w-0">
                    {/* Icon circle */}
                    <div
                      className={`w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 ${
                        isActive
                          ? 'bg-gradient-to-br from-[#e14974] to-[#f4824f] text-white shadow-sm'
                          : isCompleted
                            ? 'bg-emerald-500 text-white'
                            : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      <SolarIcon name={isCompleted ? 'check' : item.icon || 'clock'} className="w-5 h-5" />
                    </div>

                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span className="font-bold tabular-nums text-slate-500 dark:text-slate-400">
                          {toPersianNum(idx + 1)}
                        </span>
                        {item.time_label && (
                          <>
                            <span className="text-slate-300 dark:text-slate-600">·</span>
                            <span className="font-semibold tabular-nums text-slate-600 dark:text-slate-300">{item.time_label}</span>
                          </>
                        )}
                        {isActive && (
                          <>
                            <span className="text-rose-300 dark:text-rose-600">·</span>
                            <span className="font-extrabold text-[#e14974] dark:text-rose-400">در حال اجرا</span>
                          </>
                        )}
                        {isCompleted && (
                          <>
                            <span className="text-emerald-300 dark:text-emerald-700">·</span>
                            <span className="font-bold text-emerald-600 dark:text-emerald-400">انجام شد</span>
                          </>
                        )}
                      </div>
                      <h4 className="text-sm font-bold text-slate-900 dark:text-white">{item.title}</h4>
                      {item.description && (
                        <p className="text-xs text-slate-600 dark:text-slate-400 line-clamp-2">{item.description}</p>
                      )}
                      <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                        {item.speaker && <span>{item.speaker}</span>}
                        {item.speaker && item.action_label && <span>·</span>}
                        {item.action_label && (
                          <span className="text-[#e14974] dark:text-rose-400 font-semibold">
                            دکمه: {item.action_label}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Row Controls */}
                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      disabled={busy || isActive}
                      onClick={() => setLiveStep(idx)}
                      className={`min-h-[38px] px-3 rounded-xl text-xs font-bold cursor-pointer transition-colors ${
                        isActive
                          ? 'bg-[#e14974]/15 text-[#e14974] dark:text-rose-300 cursor-default'
                          : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-rose-400'
                      }`}
                    >
                      {isActive ? 'مرحله فعلی' : 'تنظیم فعلی'}
                    </button>

                    <button
                      type="button"
                      disabled={busy || idx === 0}
                      onClick={() => handleMove(idx, 'up')}
                      className="min-w-[38px] min-h-[38px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 flex items-center justify-center disabled:opacity-30 cursor-pointer disabled:cursor-not-allowed"
                      title="انتقال به بالا"
                    >
                      <SolarIcon name="arrow-up" className="w-4 h-4" />
                    </button>

                    <button
                      type="button"
                      disabled={busy || idx === items.length - 1}
                      onClick={() => handleMove(idx, 'down')}
                      className="min-w-[38px] min-h-[38px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 flex items-center justify-center disabled:opacity-30 cursor-pointer disabled:cursor-not-allowed"
                      title="انتقال به پایین"
                    >
                      <SolarIcon name="arrow-down" className="w-4 h-4" />
                    </button>

                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => openEditModal(item)}
                      className="min-w-[38px] min-h-[38px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:border-blue-400 flex items-center justify-center cursor-pointer"
                      title="ویرایش"
                    >
                      <SolarIcon name="edit" className="w-4 h-4" />
                    </button>

                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleDelete(item)}
                      className="min-w-[38px] min-h-[38px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/10 flex items-center justify-center cursor-pointer"
                      title="حذف"
                    >
                      <SolarIcon name="trash" className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Create / Edit Modal */}
      {modalOpen &&
        createPortal(
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-sm">
            <div className="w-full max-w-xl max-h-[90vh] overflow-y-auto bg-white dark:bg-[#111629] border border-slate-200 dark:border-white/10 rounded-3xl p-5 sm:p-7 shadow-2xl">
              <div className="flex items-center justify-between gap-3 mb-5">
                <h3 className="text-lg font-black text-slate-900 dark:text-white">
                  {editingItem ? 'ویرایش مرحله سین جلسه' : 'افزودن مرحله جدید'}
                </h3>
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="min-w-[40px] min-h-[40px] rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 flex items-center justify-center cursor-pointer"
                  aria-label="بستن"
                >
                  <SolarIcon name="x" className="w-5 h-5" />
                </button>
              </div>

              <form onSubmit={handleSubmitItem} className="space-y-4">
                {formError && (
                  <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/30 text-xs font-semibold text-rose-700 dark:text-rose-300">
                    {formError}
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div className="space-y-1.5 sm:col-span-2">
                    <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">عنوان مرحله *</label>
                    <input
                      type="text"
                      value={form.title}
                      onChange={(e) => setForm({ ...form, title: e.target.value })}
                      placeholder="مثلاً: مسابقه آنلاین امنیت سایبری"
                      className="w-full bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-700 rounded-xl px-3.5 py-2.5 text-sm text-slate-900 dark:text-white focus:outline-none focus:border-rose-400"
                      required
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">بازه زمانی</label>
                    <input
                      type="text"
                      value={form.time_label}
                      onChange={(e) => setForm({ ...form, time_label: e.target.value })}
                      placeholder="مثلاً: ۱۰:۳۰ - ۱۱:۰۰"
                      className="w-full bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-700 rounded-xl px-3.5 py-2.5 text-sm text-slate-900 dark:text-white tabular-nums focus:outline-none focus:border-rose-400"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">سخنران / مجری (اختیاری)</label>
                    <input
                      type="text"
                      value={form.speaker}
                      onChange={(e) => setForm({ ...form, speaker: e.target.value })}
                      placeholder="مثلاً: تیم اجرایی رویداد"
                      className="w-full bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-700 rounded-xl px-3.5 py-2.5 text-sm text-slate-900 dark:text-white focus:outline-none focus:border-rose-400"
                    />
                  </div>

                  <div className="space-y-1.5 sm:col-span-2">
                    <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">توضیحات</label>
                    <textarea
                      rows={3}
                      value={form.description}
                      onChange={(e) => setForm({ ...form, description: e.target.value })}
                      placeholder="توضیح کوتاه و خوانا درباره این بخش..."
                      className="w-full bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-700 rounded-xl px-3.5 py-2.5 text-sm text-slate-900 dark:text-white focus:outline-none focus:border-rose-400"
                    />
                  </div>
                </div>

                {/* Visual Icon Picker */}
                <div className="space-y-2">
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">انتخاب آیکون</label>
                  <div className="grid grid-cols-6 sm:grid-cols-8 gap-2">
                    {TIMELINE_ICON_CHOICES.map((ic) => {
                      const selected = form.icon === ic.id;
                      return (
                        <button
                          key={ic.id}
                          type="button"
                          onClick={() => setForm({ ...form, icon: ic.id })}
                          title={ic.label}
                          className={`aspect-square rounded-xl flex flex-col items-center justify-center gap-0.5 border transition-all cursor-pointer ${
                            selected
                              ? 'bg-gradient-to-br from-[#e14974] to-[#f4824f] text-white border-transparent shadow-sm scale-105'
                              : 'bg-slate-50 dark:bg-slate-900/70 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-rose-300'
                          }`}
                        >
                          <SolarIcon name={ic.id} className="w-5 h-5" />
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Optional Action Button */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 pt-2 border-t border-slate-100 dark:border-white/5">
                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">مقصد دکمه (اختیاری)</label>
                    <select
                      value={form.route_preset}
                      onChange={(e) => {
                        const val = e.target.value;
                        const defaultLabels: Record<string, string> = {
                          home: 'صفحه ثبت‌نام',
                          presentation: 'مشاهده ارائه',
                          competition: 'ورود به مسابقه',
                          draw: 'مشاهده قرعه‌کشی',
                          'ticket-search': 'پیگیری بلیت',
                        };
                        setForm({
                          ...form,
                          route_preset: val,
                          action_label: form.action_label || defaultLabels[val] || '',
                        });
                      }}
                      className="w-full bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-700 rounded-xl px-3.5 py-2.5 text-sm text-slate-900 dark:text-white focus:outline-none focus:border-rose-400"
                    >
                      {INTERNAL_ROUTE_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>{opt.label}</option>
                      ))}
                    </select>
                  </div>

                  {form.route_preset && (
                    <div className="space-y-1.5">
                      <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">متن روی دکمه</label>
                      <input
                        type="text"
                        value={form.action_label}
                        onChange={(e) => setForm({ ...form, action_label: e.target.value })}
                        placeholder="مثلاً: ورود به مسابقه"
                        className="w-full bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-700 rounded-xl px-3.5 py-2.5 text-sm text-slate-900 dark:text-white focus:outline-none focus:border-rose-400"
                      />
                    </div>
                  )}

                  {form.route_preset === '__custom__' && (
                    <div className="space-y-1.5 sm:col-span-2">
                      <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">آدرس لینک دلخواه</label>
                      <input
                        type="url"
                        dir="ltr"
                        value={form.custom_url}
                        onChange={(e) => setForm({ ...form, custom_url: e.target.value })}
                        placeholder="https://example.com"
                        className="w-full bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-700 rounded-xl px-3.5 py-2.5 text-sm text-slate-900 dark:text-white focus:outline-none focus:border-rose-400"
                      />
                    </div>
                  )}
                </div>

                <div className="flex items-center justify-end gap-2.5 pt-3">
                  <button
                    type="button"
                    onClick={() => setModalOpen(false)}
                    className="min-h-[44px] px-5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-300 cursor-pointer"
                  >
                    انصراف
                  </button>
                  <button
                    type="submit"
                    disabled={busy}
                    className="min-h-[44px] px-6 rounded-xl bg-gradient-to-l from-[#e14974] to-[#f4824f] text-white text-xs font-bold shadow-md disabled:opacity-50 cursor-pointer"
                  >
                    {editingItem ? 'ذخیره تغییرات' : 'افزودن مرحله'}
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
