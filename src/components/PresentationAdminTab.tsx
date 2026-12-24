import React, { useState, useEffect, useCallback, useRef } from 'react';
import { api, socket } from '../services/api';
import { EventSettings } from '../types';
import {
  PresentationSlide,
  PresentationSlideItem,
  PRESENTATION_CHAPTERS,
  SLIDE_LAYOUT_OPTIONS,
  SLIDE_ICON_OPTIONS,
  SlideAccent,
  SlideLayout,
} from '../data/defaultSlides';
import {
  PresentationSlideCanvas,
  CANVAS_W,
  CANVAS_H,
} from './PresentationSlideCanvas';
import { PdfSlideViewer } from './PdfSlideViewer';
import { SolarIcon } from './SolarIcon';
import { safeImageUrl } from '../utils/safeUrl';
import type { ConfirmSheetTone } from './ConfirmBottomSheet';

interface PresentationAdminTabProps {
  settings: EventSettings | null;
  onSettingsChanged: (updated: EventSettings) => void;
  navigate: (route: string) => void;
  requestConfirm: (cfg: {
    title: string;
    message: string;
    confirmLabel: string;
    tone: ConfirmSheetTone;
    icon: string;
    onConfirm: () => Promise<void> | void;
  }) => void;
}

const ACCENT_LABELS: { value: SlideAccent; label: string; dot: string }[] = [
  { value: 'rose', label: 'مرجانی', dot: 'bg-[#e14974]' },
  { value: 'indigo', label: 'سرمه‌ای', dot: 'bg-[#3544a3]' },
  { value: 'amber', label: 'کهربایی', dot: 'bg-[#d97706]' },
  { value: 'emerald', label: 'سبز', dot: 'bg-[#047857]' },
  { value: 'slate', label: 'خاکستری', dot: 'bg-slate-500' },
];

function createEmptySlideDraft(nextOrder: number): PresentationSlide {
  return {
    id: 0,
    order_index: nextOrder,
    active: 1,
    chapter: 'مقدمه و ضرورت',
    chapter_index: 1,
    layout: 'cards_grid',
    theme: 'light',
    kicker: '',
    title: 'اسلاید جدید',
    subtitle: '',
    icon: 'shield',
    image_url: '',
    quote: '',
    footer_note: '',
    items: [
      { id: `item_${Date.now()}_1`, badge: '۰۱', title: 'محور اول', description: 'توضیح کوتاه و گویا درباره این محور', icon: 'check-circle', accent: 'rose' },
      { id: `item_${Date.now()}_2`, badge: '۰۲', title: 'محور دوم', description: 'توضیح کوتاه و گویا درباره این محور', icon: 'shield', accent: 'indigo' },
    ],
  };
}

const MiniPreview: React.FC<{
  slide: PresentationSlide;
  allSlides: PresentationSlide[];
  slideIndex: number;
  eventTitle?: string;
}> = ({ slide, allSlides, slideIndex, eventTitle }) => {
  const boxRef = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0.24);

  useEffect(() => {
    const el = boxRef.current;
    if (!el) return;
    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const { width, height } = entry.contentRect;
        if (width > 0 && height > 0) {
          setScale(Math.min(width / CANVAS_W, height / CANVAS_H));
        }
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  return (
    <div
      ref={boxRef}
      className="relative w-full aspect-video rounded-2xl overflow-hidden border border-slate-200 dark:border-white/10 bg-[#0d1226] flex items-center justify-center"
    >
      <div
        className="shrink-0 pointer-events-none"
        style={{
          width: CANVAS_W,
          height: CANVAS_H,
          transform: `scale(${scale})`,
          transformOrigin: 'center center',
        }}
      >
        <PresentationSlideCanvas
          slide={slide}
          allSlides={allSlides}
          slideIndex={slideIndex}
          eventTitle={eventTitle}
        />
      </div>
    </div>
  );
};

export const PresentationAdminTab: React.FC<PresentationAdminTabProps> = ({
  settings,
  onSettingsChanged,
  navigate,
  requestConfirm,
}) => {
  const [slides, setSlides] = useState<PresentationSlide[]>([]);
  const [source, setSource] = useState<'builtin' | 'file'>('builtin');
  const [fileUrl, setFileUrl] = useState<string>('');
  const [fileName, setFileName] = useState<string>('');
  const [fileType, setFileType] = useState<'' | 'pdf' | 'pptx'>('');
  const [filePages, setFilePages] = useState<number>(0);
  const [fileUploadedAt, setFileUploadedAt] = useState<string | null>(null);
  const [pptxConverterAvailable, setPptxConverterAvailable] = useState<boolean>(false);
  const [uploading, setUploading] = useState<boolean>(false);
  const [uploadProgress, setUploadProgress] = useState<number>(0);
  const [dragOver, setDragOver] = useState<boolean>(false);
  const [currentIndex, setCurrentIndex] = useState<number>(0);
  const [loading, setLoading] = useState<boolean>(true);
  const [busy, setBusy] = useState<boolean>(false);
  const [notice, setNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [navLabelDraft, setNavLabelDraft] = useState<string>(settings?.nav_presentation_label || 'ارائه کلیدی');
  const [editingSlide, setEditingSlide] = useState<PresentationSlide | null>(null);
  const [savingSlide, setSavingSlide] = useState<boolean>(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const deckFileInputRef = useRef<HTMLInputElement>(null);
  const filePagesRef = useRef<number>(0);
  filePagesRef.current = filePages;

  const showNotice = (type: 'success' | 'error', text: string) => {
    setNotice({ type, text });
    setTimeout(() => setNotice(null), 5000);
  };

  const fetchSlides = useCallback(async () => {
    try {
      const data = await api.getAdminPresentationSlides();
      setSlides(Array.isArray(data.slides) ? data.slides : []);
      setSource(data.source === 'file' ? 'file' : 'builtin');
      setFileUrl(typeof data.file_url === 'string' ? data.file_url : '');
      setFileName(typeof data.file_name === 'string' ? data.file_name : '');
      setFileType(data.file_type === 'pdf' || data.file_type === 'pptx' ? data.file_type : '');
      setFilePages(typeof data.file_pages === 'number' ? data.file_pages : 0);
      setFileUploadedAt(data.file_uploaded_at || null);
      setPptxConverterAvailable(Boolean(data.pptx_converter_available));
      setCurrentIndex(typeof data.current_index === 'number' ? data.current_index : 0);
      if (data.nav_presentation_label) setNavLabelDraft(data.nav_presentation_label);
    } catch (err: any) {
      showNotice('error', err?.response?.data?.error || 'خطا در دریافت لیست اسلایدها');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchSlides();
    const onSlideChanged = (payload: { current_index?: number }) => {
      if (typeof payload?.current_index === 'number') setCurrentIndex(payload.current_index);
    };
    const onPresentationUpdated = (payload: {
      source?: 'builtin' | 'file';
      file_url?: string;
      file_name?: string;
      file_type?: '' | 'pdf' | 'pptx';
      file_pages?: number;
      file_uploaded_at?: string | null;
      current_index?: number;
    }) => {
      if (payload?.source === 'file' || payload?.source === 'builtin') setSource(payload.source);
      if (typeof payload?.file_url === 'string') setFileUrl(payload.file_url);
      if (typeof payload?.file_name === 'string') setFileName(payload.file_name);
      if (payload?.file_type === '' || payload?.file_type === 'pdf' || payload?.file_type === 'pptx') {
        setFileType(payload.file_type);
      }
      if (typeof payload?.file_pages === 'number') setFilePages(payload.file_pages);
      if (payload?.file_uploaded_at !== undefined) setFileUploadedAt(payload.file_uploaded_at || null);
      if (typeof payload?.current_index === 'number') setCurrentIndex(payload.current_index);
    };
    socket.on('presentation_slide_changed', onSlideChanged);
    socket.on('presentation_updated', onPresentationUpdated);
    return () => {
      socket.off('presentation_slide_changed', onSlideChanged);
      socket.off('presentation_updated', onPresentationUpdated);
    };
  }, [fetchSlides]);

  useEffect(() => {
    if (settings?.nav_presentation_label !== undefined) {
      setNavLabelDraft(settings.nav_presentation_label);
    }
  }, [settings?.nav_presentation_label]);

  const activeSlides = slides.filter((s) => s.active === 1);
  const isFileMode = source === 'file' && Boolean(fileUrl);
  const liveTotalCount = isFileMode ? Math.max(1, filePages) : activeSlides.length;
  const safeCurrentIdx = Math.max(0, Math.min(Math.max(0, liveTotalCount - 1), currentIndex));
  const currentLiveSlide = activeSlides[safeCurrentIdx];

  const handleSwitchMode = async (nextSource: 'builtin' | 'file') => {
    if (nextSource === source || busy) return;
    if (nextSource === 'file' && !fileUrl) {
      showNotice('error', 'ابتدا یک فایل PDF یا پاورپوینت بارگذاری کنید.');
      deckFileInputRef.current?.click();
      return;
    }
    setBusy(true);
    try {
      const res = await api.setPresentationMode(nextSource);
      setSource(nextSource);
      if (typeof res?.current_index === 'number') setCurrentIndex(res.current_index);
      if (res?.settings) onSettingsChanged(res.settings);
      showNotice(
        'success',
        nextSource === 'file'
          ? 'ارائه روی فایل آپلودشده قرار گرفت و برای همه حضار به‌روزرسانی شد.'
          : 'ارائه روی اسلایدهای آماده سایت قرار گرفت و برای همه حضار به‌روزرسانی شد.'
      );
    } catch (err: any) {
      showNotice('error', err?.response?.data?.error || 'خطا در تغییر حالت ارائه');
    } finally {
      setBusy(false);
    }
  };

  const processPresentationUpload = async (file: File) => {
    const ext = (file.name.split('.').pop() || '').toLowerCase();
    if (ext !== 'pdf' && ext !== 'pptx') {
      showNotice('error', 'فقط فایل‌های PDF (.pdf) یا پاورپوینت (.pptx) پشتیبانی می‌شوند.');
      return;
    }
    if (file.size > 60 * 1024 * 1024) {
      showNotice('error', 'حجم فایل نباید بیشتر از ۶۰ مگابایت باشد.');
      return;
    }
    setUploading(true);
    setUploadProgress(0);
    try {
      const res = await api.uploadPresentationFile(file, (pct) => setUploadProgress(pct));
      setSource('file');
      setFileUrl(res.file_url || '');
      setFileName(res.file_name || file.name);
      setFileType(res.file_type || ext);
      setFilePages(typeof res.file_pages === 'number' ? res.file_pages : 1);
      setFileUploadedAt(res.file_uploaded_at || new Date().toISOString());
      setCurrentIndex(0);
      if (res?.settings) onSettingsChanged(res.settings);
      showNotice(
        'success',
        ext === 'pptx'
          ? 'فایل پاورپوینت با موفقیت تبدیل شد و روی صفحه ارائه زنده فعال گردید.'
          : 'فایل PDF با موفقیت بارگذاری شد و روی صفحه ارائه زنده فعال گردید.'
      );
    } catch (err: any) {
      const msg = err?.response?.data?.error || 'خطا در بارگذاری فایل ارائه';
      showNotice('error', msg);
    } finally {
      setUploading(false);
      setUploadProgress(0);
    }
  };

  const handleDeckFileInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (file) processPresentationUpload(file);
  };

  const handleDeckDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragOver(false);
    const file = e.dataTransfer.files?.[0];
    if (file) processPresentationUpload(file);
  };

  const handleDeleteUploadedFile = () => {
    if (!fileUrl) return;
    requestConfirm({
      title: 'حذف فایل ارائه آپلودشده',
      message: `آیا از حذف فایل «${fileName || 'فایل ارائه'}» مطمئن هستید؟ پس از حذف، نمایش زنده به‌صورت خودکار به اسلایدهای آماده سایت برمی‌گردد.`,
      confirmLabel: 'حذف فایل',
      tone: 'danger',
      icon: 'trash',
      onConfirm: async () => {
        const res = await api.deletePresentationFile();
        setFileUrl('');
        setFileName('');
        setFileType('');
        setFilePages(0);
        setFileUploadedAt(null);
        setSource('builtin');
        setCurrentIndex(0);
        if (res?.settings) onSettingsChanged(res.settings);
        showNotice('success', 'فایل ارائه حذف شد و نمایش به اسلایدهای آماده سایت بازگشت.');
      },
    });
  };

  const handlePdfLoaded = useCallback((numPages: number) => {
    if (numPages > 0 && numPages !== filePagesRef.current) {
      setFilePages(numPages);
      api.updatePresentationFileMeta(numPages).catch(() => {});
    }
  }, []);

  const handleToggleSetting = async (key: 'show_nav_presentation' | 'presentation_active', nextVal: number) => {
    setBusy(true);
    try {
      const res = await api.updateSettings({ [key]: nextVal });
      if (res?.settings) onSettingsChanged(res.settings);
      showNotice('success', 'تنظیم نمایش ذخیره شد.');
    } catch (err: any) {
      showNotice('error', err?.response?.data?.error || 'خطا در ذخیره تنظیم');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveNavLabel = async () => {
    setBusy(true);
    try {
      const res = await api.updateSettings({ nav_presentation_label: navLabelDraft.trim() || 'ارائه کلیدی' });
      if (res?.settings) onSettingsChanged(res.settings);
      showNotice('success', 'عنوان لینک منو به‌روزرسانی شد.');
    } catch (err: any) {
      showNotice('error', err?.response?.data?.error || 'خطا در ذخیره عنوان لینک');
    } finally {
      setBusy(false);
    }
  };

  const handlePresenterNav = async (payload: { index?: number; direction?: 'next' | 'prev' | 'first' | 'last' }) => {
    setBusy(true);
    try {
      const res = await api.navigatePresentationSlide(payload);
      if (typeof res?.current_index === 'number') setCurrentIndex(res.current_index);
    } catch (err: any) {
      showNotice('error', err?.response?.data?.error || 'خطا در جابه‌جایی اسلاید');
    } finally {
      setBusy(false);
    }
  };

  const handleCopyPublicLink = async () => {
    const url = `${window.location.origin}/presentation`;
    try {
      await navigator.clipboard.writeText(url);
      showNotice('success', 'لینک صفحه ارائه کپی شد.');
    } catch {
      showNotice('error', 'امکان کپی خودکار نبود؛ آدرس /presentation است.');
    }
  };

  const handleToggleSlideActive = async (slide: PresentationSlide) => {
    setBusy(true);
    try {
      await api.updatePresentationSlide(slide.id, { ...slide, active: slide.active === 1 ? 0 : 1 });
      await fetchSlides();
      showNotice('success', slide.active === 1 ? 'اسلاید مخفی شد.' : 'اسلاید فعال شد.');
    } catch (err: any) {
      showNotice('error', err?.response?.data?.error || 'خطا در تغییر وضعیت اسلاید');
    } finally {
      setBusy(false);
    }
  };

  const handleMoveSlide = async (idx: number, delta: -1 | 1) => {
    const targetIdx = idx + delta;
    if (targetIdx < 0 || targetIdx >= slides.length) return;
    const copy = [...slides];
    const [moved] = copy.splice(idx, 1);
    copy.splice(targetIdx, 0, moved);
    setSlides(copy);
    try {
      await api.reorderPresentationSlides(copy.map((s) => s.id));
      await fetchSlides();
    } catch (err: any) {
      showNotice('error', err?.response?.data?.error || 'خطا در تغییر ترتیب اسلایدها');
      await fetchSlides();
    }
  };

  const handleDeleteSlide = (slide: PresentationSlide) => {
    requestConfirm({
      title: 'حذف اسلاید',
      message: `آیا از حذف اسلاید «${slide.title}» مطمئن هستید؟ این عمل بلافاصله روی صفحه ارائه زنده اعمال می‌شود.`,
      confirmLabel: 'حذف اسلاید',
      tone: 'danger',
      icon: 'trash',
      onConfirm: async () => {
        await api.deletePresentationSlide(slide.id);
        await fetchSlides();
        showNotice('success', 'اسلاید با موفقیت حذف شد.');
      },
    });
  };

  const handleResetDefault = () => {
    requestConfirm({
      title: 'بازنشانی به ۱۵ اسلاید پیش‌فرض سخنرانی',
      message: 'تمام اسلایدهای فعلی با مجموعه اصلی ۱۵ اسلایدی سخنرانی هفته امنیت سایبری جایگزین می‌شوند. ادامه می‌دهید؟',
      confirmLabel: 'بازنشانی اسلایدها',
      tone: 'warning',
      icon: 'refresh',
      onConfirm: async () => {
        await api.resetDefaultPresentationSlides();
        await fetchSlides();
        showNotice('success', 'مجموعه ۱۵ اسلاید پیش‌فرض بازیابی شد.');
      },
    });
  };

  const handleUploadSlideImage = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !editingSlide) return;
    const allowed = ['image/png', 'image/jpeg', 'image/webp', 'image/gif'];
    if (!allowed.includes(file.type)) {
      showNotice('error', 'فقط تصاویر PNG، JPG، WEBP یا GIF مجاز هستند.');
      return;
    }
    if (file.size > 2.5 * 1024 * 1024) {
      showNotice('error', 'حجم تصویر نباید بیشتر از ۲.۵ مگابایت باشد.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setEditingSlide((prev) => (prev ? { ...prev, image_url: reader.result as string } : null));
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleSaveSlideDraft = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingSlide) return;
    if (!editingSlide.title.trim()) {
      showNotice('error', 'عنوان اسلاید الزامی است.');
      return;
    }
    setSavingSlide(true);
    try {
      if (editingSlide.id === 0) {
        await api.createPresentationSlide(editingSlide);
        showNotice('success', 'اسلاید جدید اضافه شد.');
      } else {
        await api.updatePresentationSlide(editingSlide.id, editingSlide);
        showNotice('success', 'تغییرات اسلاید ذخیره و برای همه هم‌زمان شد.');
      }
      setEditingSlide(null);
      await fetchSlides();
    } catch (err: any) {
      showNotice('error', err?.response?.data?.error || 'خطا در ذخیره اسلاید');
    } finally {
      setSavingSlide(false);
    }
  };

  const updateDraftItem = (idx: number, patch: Partial<PresentationSlideItem>) => {
    setEditingSlide((prev) => {
      if (!prev) return null;
      const items = [...prev.items];
      items[idx] = { ...items[idx], ...patch };
      return { ...prev, items };
    });
  };

  const addDraftItem = () => {
    setEditingSlide((prev) => {
      if (!prev) return null;
      if (prev.items.length >= 12) return prev;
      return {
        ...prev,
        items: [
          ...prev.items,
          {
            id: `item_${Date.now()}`,
            badge: String(prev.items.length + 1).padStart(2, '0'),
            title: 'مورد جدید',
            description: '',
            icon: 'check-circle',
            accent: 'rose',
            group: 'left',
          },
        ],
      };
    });
  };

  const removeDraftItem = (idx: number) => {
    setEditingSlide((prev) => {
      if (!prev) return null;
      return { ...prev, items: prev.items.filter((_, i) => i !== idx) };
    });
  };

  const showNav = settings ? settings.show_nav_presentation === 1 : true;
  const pubActive = settings ? settings.presentation_active === 1 : true;

  if (loading) {
    return (
      <div className="py-16 flex items-center justify-center">
        <div className="w-8 h-8 rounded-full border-2 border-rose-500/25 border-t-rose-500 animate-spin" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {notice && (
        <div
          className={`rounded-2xl px-4 py-3 text-sm font-bold flex items-center gap-2 border ${
            notice.type === 'success'
              ? 'bg-emerald-50 dark:bg-emerald-500/15 border-emerald-200 dark:border-emerald-500/30 text-emerald-700 dark:text-emerald-300'
              : 'bg-rose-50 dark:bg-rose-500/15 border-rose-200 dark:border-rose-500/30 text-rose-700 dark:text-rose-300'
          }`}
        >
          <SolarIcon name={notice.type === 'success' ? 'check-circle' : 'alert-circle'} className="w-5 h-5" />
          <span>{notice.text}</span>
        </div>
      )}

      {/* Presentation Source Mode Switcher & PDF/PPTX File Upload */}
      <div className="rounded-3xl bg-white dark:bg-[#111629] border border-slate-200/80 dark:border-white/10 p-5 sm:p-6 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-black text-slate-900 dark:text-white">منبع نمایش ارائه زنده</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              می‌توانید بین اسلایدهای آماده سایت یا یک فایل PDF / پاورپوینت دلخواه در هر لحظه جابه‌جا شوید.
            </p>
          </div>

          <div className="inline-flex p-1 rounded-2xl bg-slate-100 dark:bg-slate-900/90 border border-slate-200/80 dark:border-white/10 self-start lg:self-auto">
            <button
              type="button"
              disabled={busy}
              onClick={() => handleSwitchMode('builtin')}
              className={`px-4 py-2.5 rounded-xl text-xs font-bold flex items-center gap-2 transition-all cursor-pointer whitespace-nowrap ${
                source === 'builtin'
                  ? 'bg-gradient-to-l from-[#e14974] to-[#f4824f] text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <SolarIcon name="layers" className="w-4 h-4" />
              <span>اسلایدهای آماده سایت</span>
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => handleSwitchMode('file')}
              className={`px-4 py-2.5 rounded-xl text-xs font-bold flex items-center gap-2 transition-all cursor-pointer whitespace-nowrap ${
                source === 'file'
                  ? 'bg-gradient-to-l from-[#e14974] to-[#f4824f] text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <SolarIcon name="file-text" className="w-4 h-4" />
              <span>فایل آپلودشده (PDF / پاورپوینت)</span>
            </button>
          </div>
        </div>

        <input
          ref={deckFileInputRef}
          type="file"
          accept=".pdf,.pptx,application/pdf,application/vnd.openxmlformats-officedocument.presentationml.presentation"
          className="hidden"
          onChange={handleDeckFileInputChange}
        />

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
          {/* Upload / Replace Dropzone */}
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragOver(true);
            }}
            onDragLeave={() => setDragOver(false)}
            onDrop={handleDeckDrop}
            onClick={() => !uploading && deckFileInputRef.current?.click()}
            className={`lg:col-span-7 rounded-2xl border-2 border-dashed p-5 flex flex-col sm:flex-row items-center justify-between gap-4 transition-colors cursor-pointer ${
              dragOver
                ? 'border-[#e14974] bg-rose-50/70 dark:bg-rose-500/10'
                : 'border-slate-300/90 dark:border-slate-700 bg-slate-50/80 dark:bg-slate-900/50 hover:border-rose-400/80'
            }`}
          >
            <div className="flex items-center gap-3.5 min-w-0">
              <div className="w-12 h-12 rounded-2xl bg-rose-500/10 text-[#e14974] dark:text-rose-400 flex items-center justify-center shrink-0">
                <SolarIcon name="upload" className="w-6 h-6" />
              </div>
              <div className="min-w-0">
                <div className="text-sm font-bold text-slate-900 dark:text-white">
                  {uploading
                    ? uploadProgress < 100
                      ? `در حال بارگذاری فایل... (${uploadProgress}%)`
                      : 'در حال پردازش و آماده‌سازی اسلایدها...'
                    : fileUrl
                    ? 'جایگزینی فایل ارائه (کلیک یا رها کردن فایل)'
                    : 'بارگذاری فایل PDF یا پاورپوینت (.pptx)'}
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  حداکثر ۶۰ مگابایت · با بارگذاری، فایل جدید بلافاصله برای همه حضار فعال می‌شود.
                </p>
              </div>
            </div>

            <button
              type="button"
              disabled={uploading}
              onClick={(e) => {
                e.stopPropagation();
                deckFileInputRef.current?.click();
              }}
              className="px-4 py-2.5 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-bold shrink-0 cursor-pointer disabled:opacity-50 whitespace-nowrap"
            >
              {uploading ? 'صبر کنید...' : fileUrl ? 'تعویض فایل' : 'انتخاب فایل'}
            </button>
          </div>

          {/* Current Uploaded File Summary */}
          <div className="lg:col-span-5 rounded-2xl border border-slate-200/80 dark:border-white/10 bg-slate-50/70 dark:bg-slate-900/60 p-4 flex flex-col justify-between gap-3">
            {fileUrl ? (
              <>
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-[#be123c] dark:text-rose-300 mb-1">
                      {source === 'file' ? 'در حال پخش روی صحنه' : 'فایل ذخیره‌شده (غیرفعال)'}
                    </div>
                    <div className="text-sm font-black text-slate-900 dark:text-white truncate" title={fileName}>
                      {fileName || 'presentation.pdf'}
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                      <span>{fileType === 'pptx' ? 'پاورپوینت تبدیل‌شده' : 'سند PDF'}</span>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">{filePages > 0 ? `${filePages} صفحه` : 'محاسبه خودکار'}</span>
                      {fileUploadedAt && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="tabular-nums">
                            {new Date(fileUploadedAt).toLocaleString('fa-IR', {
                              month: 'short',
                              day: 'numeric',
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </span>
                        </>
                      )}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={handleDeleteUploadedFile}
                    disabled={busy || uploading}
                    title="حذف فایل"
                    className="w-9 h-9 rounded-xl bg-rose-50 dark:bg-rose-500/15 text-rose-600 dark:text-rose-300 flex items-center justify-center shrink-0 cursor-pointer disabled:opacity-40"
                  >
                    <SolarIcon name="trash" className="w-4 h-4" />
                  </button>
                </div>
                {source !== 'file' && (
                  <button
                    type="button"
                    onClick={() => handleSwitchMode('file')}
                    className="w-full py-2 rounded-xl bg-[#e14974] text-white text-xs font-bold cursor-pointer"
                  >
                    فعال‌سازی این فایل برای نمایش زنده
                  </button>
                )}
              </>
            ) : (
              <div className="h-full flex flex-col justify-center gap-1.5 text-center py-2">
                <div className="text-xs font-bold text-slate-700 dark:text-slate-200">
                  هنوز فایلی بارگذاری نشده است
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                  در حال حاضر اسلایدهای آماده سایت نمایش داده می‌شوند.
                </p>
              </div>
            )}
          </div>
        </div>

        {uploading && (
          <div className="w-full h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
            <div
              className="h-full bg-gradient-to-l from-[#e14974] to-[#f4824f] transition-all duration-200"
              style={{ width: `${Math.max(4, uploadProgress)}%` }}
            />
          </div>
        )}

        <div className="rounded-2xl px-4 py-3 bg-amber-50/80 dark:bg-amber-500/10 border border-amber-200/80 dark:border-amber-500/25 text-xs text-amber-900 dark:text-amber-200 leading-relaxed flex items-start gap-2.5">
          <SolarIcon name="alert-circle" className="w-4 h-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-300" />
          <span>
            برای حفظ کامل <strong>رنگ‌ها، آیکون‌ها، فونت‌های فارسی و جهت راست‌به‌چپ/چپ‌به‌راست</strong> پاورپوینت، در Microsoft PowerPoint از مسیر{' '}
            <strong dir="ltr">File → Save As → PDF</strong> خروجی بگیرید و همان PDF را بارگذاری کنید.
            {pptxConverterAvailable
              ? ' تبدیل مستقیم .pptx روی سرور توسط LibreOffice انجام می‌شود که ممکن است بعضی فونت‌های ویندوزی یا افکت‌های خاص پاورپوینت را دقیقاً بازتولید نکند.'
              : (
                <>
                  {' '}برای تبدیل مستقیم <strong>.pptx</strong> روی سرور Ubuntu، نصب{' '}
                  <code className="px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-500/20 font-mono text-[11px] dir-ltr inline-block">
                    libreoffice fonts-noto-core fonts-dejavu
                  </code>{' '}
                  لازم است.
                </>
              )}
          </span>
        </div>
      </div>

      {/* Visibility & Link Settings + Live Presenter Remote */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        <div className="xl:col-span-5 rounded-3xl bg-white dark:bg-[#111629] border border-slate-200/80 dark:border-white/10 p-5 sm:p-6 space-y-5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="text-lg font-black text-slate-900 dark:text-white">تنظیمات لینک و دسترسی</h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                کنترل نمایش دکمه ارائه در منوی سایت و دسترسی زنده شرکت‌کنندگان
              </p>
            </div>
            <div className="w-10 h-10 rounded-xl bg-rose-500/10 text-[#e14974] dark:text-rose-400 flex items-center justify-center shrink-0">
              <SolarIcon name="presentation" className="w-5 h-5" />
            </div>
          </div>

          <div className="space-y-3">
            <label className="flex items-center justify-between gap-3 p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200/70 dark:border-white/5 cursor-pointer">
              <div>
                <div className="text-sm font-bold text-slate-900 dark:text-white">نمایش لینک در منوی سایت</div>
                <div className="text-xs text-slate-500 dark:text-slate-400">در صورت خاموش بودن، لینک از هدر مخفی می‌شود</div>
              </div>
              <input
                type="checkbox"
                checked={showNav}
                disabled={busy}
                onChange={(e) => handleToggleSetting('show_nav_presentation', e.target.checked ? 1 : 0)}
                className="w-5 h-5 accent-[#e14974] cursor-pointer"
              />
            </label>

            <label className="flex items-center justify-between gap-3 p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200/70 dark:border-white/5 cursor-pointer">
              <div>
                <div className="text-sm font-bold text-slate-900 dark:text-white">دسترسی عمومی به صفحه ارائه</div>
                <div className="text-xs text-slate-500 dark:text-slate-400">مخاطبان فقط تماشا می‌کنند و دکمه عقب/جلو ندارند</div>
              </div>
              <input
                type="checkbox"
                checked={pubActive}
                disabled={busy}
                onChange={(e) => handleToggleSetting('presentation_active', e.target.checked ? 1 : 0)}
                className="w-5 h-5 accent-[#e14974] cursor-pointer"
              />
            </label>
          </div>

          <div className="flex gap-2">
            <input
              type="text"
              value={navLabelDraft}
              onChange={(e) => setNavLabelDraft(e.target.value)}
              placeholder="عنوان دکمه در منو"
              className="flex-1 bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-700 rounded-xl px-3.5 py-2.5 text-sm text-slate-900 dark:text-white focus:outline-none focus:border-rose-400"
            />
            <button
              type="button"
              disabled={busy}
              onClick={handleSaveNavLabel}
              className="px-4 py-2.5 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-bold cursor-pointer whitespace-nowrap"
            >
              ذخیره نام
            </button>
          </div>

          <div className="flex flex-wrap gap-2 pt-2 border-t border-slate-200/70 dark:border-white/5">
            <button
              type="button"
              onClick={() => navigate('presentation')}
              className="flex-1 h-10 px-4 rounded-xl bg-gradient-to-l from-[#e14974] to-[#f4824f] text-white text-xs font-bold flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap"
            >
              <SolarIcon name="external-link" className="w-4 h-4" />
              <span>باز کردن نمای ارائه زنده</span>
            </button>
            <button
              type="button"
              onClick={handleCopyPublicLink}
              className="h-10 px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap hover:bg-slate-50 dark:hover:bg-white/5"
            >
              <SolarIcon name="copy" className="w-4 h-4" />
              <span>کپی لینک</span>
            </button>
          </div>
        </div>

        {/* Live Remote Control Deck */}
        <div className="xl:col-span-7 rounded-3xl bg-white dark:bg-[#111629] border border-slate-200/80 dark:border-white/10 p-5 sm:p-6 flex flex-col gap-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-lg font-black text-slate-900 dark:text-white">کنترل زنده سخنران</h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {isFileMode
                  ? `صفحه فعلی فایل «${fileName || 'ارائه'}» به‌صورت لحظه‌ای روی صفحه همه حضار هم‌زمان می‌شود`
                  : `اسلاید فعلی به‌صورت لحظه‌ای روی صفحه همه حضار (${activeSlides.length} اسلاید فعال) نمایش داده می‌شود`}
              </p>
            </div>
            <span className="text-sm font-black tabular-nums text-[#be123c] dark:text-rose-300">
              {isFileMode
                ? `صفحه ${safeCurrentIdx + 1} از ${liveTotalCount}`
                : `اسلاید ${activeSlides.length > 0 ? safeCurrentIdx + 1 : 0} از ${activeSlides.length}`}
            </span>
          </div>

          {isFileMode ? (
            <div className="relative w-full aspect-video rounded-2xl overflow-hidden border border-slate-200 dark:border-white/10 bg-[#0d1226]">
              <PdfSlideViewer
                fileUrl={fileUrl}
                pageIndex={safeCurrentIdx}
                compact
                onDocumentLoaded={handlePdfLoaded}
              />
            </div>
          ) : currentLiveSlide ? (
            <MiniPreview
              slide={currentLiveSlide}
              allSlides={activeSlides}
              slideIndex={safeCurrentIdx}
              eventTitle={settings?.event_title}
            />
          ) : (
            <div className="aspect-video rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 flex items-center justify-center text-sm text-slate-500">
              هیچ اسلاید فعالی وجود ندارد
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={busy || safeCurrentIdx <= 0}
                onClick={() => handlePresenterNav({ direction: 'first' })}
                className="h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 disabled:opacity-40 cursor-pointer"
              >
                ابتدا
              </button>
              <button
                type="button"
                disabled={busy || safeCurrentIdx <= 0}
                onClick={() => handlePresenterNav({ direction: 'prev' })}
                className="h-10 px-4 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-white text-xs font-bold flex items-center gap-1.5 disabled:opacity-40 cursor-pointer"
              >
                <SolarIcon name="chevron-right" className="w-4 h-4" />
                <span>قبلی</span>
              </button>
              <button
                type="button"
                disabled={busy || safeCurrentIdx >= liveTotalCount - 1}
                onClick={() => handlePresenterNav({ direction: 'next' })}
                className="h-10 px-5 rounded-xl bg-gradient-to-l from-[#e14974] to-[#f4824f] text-white text-xs font-bold flex items-center gap-1.5 disabled:opacity-40 cursor-pointer shadow-md"
              >
                <span>بعدی</span>
                <SolarIcon name="chevron-left" className="w-4 h-4" />
              </button>
            </div>
            {isFileMode ? (
              <button
                type="button"
                onClick={() => deckFileInputRef.current?.click()}
                className="h-10 px-3.5 rounded-xl bg-indigo-50 dark:bg-indigo-500/15 text-indigo-700 dark:text-indigo-200 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <SolarIcon name="upload" className="w-4 h-4" />
                <span>تعویض فایل</span>
              </button>
            ) : (
              currentLiveSlide && (
                <button
                  type="button"
                  onClick={() => setEditingSlide(JSON.parse(JSON.stringify(currentLiveSlide)))}
                  className="h-10 px-3.5 rounded-xl bg-indigo-50 dark:bg-indigo-500/15 text-indigo-700 dark:text-indigo-200 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  <SolarIcon name="edit" className="w-4 h-4" />
                  <span>ویرایش همین اسلاید</span>
                </button>
              )
            )}
          </div>

          {isFileMode && liveTotalCount > 1 && (
            <div className="flex gap-1.5 overflow-x-auto pb-1 scrollbar-none pt-1 border-t border-slate-200/70 dark:border-white/5">
              {Array.from({ length: liveTotalCount }).map((_, idx) => (
                <button
                  key={`admin-pdf-page-${idx}`}
                  type="button"
                  disabled={busy}
                  onClick={() => handlePresenterNav({ index: idx })}
                  className={`shrink-0 min-w-[38px] h-8 px-2.5 rounded-lg text-xs font-bold tabular-nums border cursor-pointer transition-colors ${
                    idx === safeCurrentIdx
                      ? 'bg-[#e14974] text-white border-[#e14974]'
                      : 'bg-slate-50 dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-rose-300'
                  }`}
                >
                  {idx + 1}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Slides CRUD List */}
      <div className="rounded-3xl bg-white dark:bg-[#111629] border border-slate-200/80 dark:border-white/10 p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
          <div>
            <h2 className="text-lg font-black text-slate-900 dark:text-white">
              مدیریت اسلایدهای آماده سایت ({slides.length})
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {isFileMode
                ? 'در حال حاضر فایل آپلودشده روی صحنه است؛ اسلایدهای آماده زیر محفوظ هستند و با تغییر حالت دوباره فعال می‌شوند.'
                : 'اسلاید جدید بسازید، متن‌ها و آیکون‌ها و تصاویر را ویرایش کنید یا ترتیب نمایش را تغییر دهید.'}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleResetDefault}
              className="h-10 px-3.5 rounded-xl border border-amber-300/80 dark:border-amber-500/35 bg-amber-50 dark:bg-amber-500/10 text-amber-800 dark:text-amber-200 text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <SolarIcon name="refresh" className="w-4 h-4" />
              <span>بازنشانی پیش‌فرض</span>
            </button>
            <button
              type="button"
              onClick={() => setEditingSlide(createEmptySlideDraft(slides.length + 1))}
              className="h-10 px-4 rounded-xl bg-gradient-to-l from-[#e14974] to-[#f4824f] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap shadow-sm"
            >
              <SolarIcon name="plus" className="w-4 h-4" />
              <span>افزودن اسلاید جدید</span>
            </button>
          </div>
        </div>

        <div className="space-y-2.5">
          {slides.map((sl, idx) => {
            const activeIdx = activeSlides.findIndex((a) => a.id === sl.id);
            const isLiveNow = activeIdx === safeCurrentIdx && activeIdx >= 0;
            const layoutLabel = SLIDE_LAYOUT_OPTIONS.find((l) => l.value === sl.layout)?.label || sl.layout;
            return (
              <div
                key={sl.id}
                className={`rounded-2xl p-3.5 sm:p-4 border flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-colors ${
                  isLiveNow
                    ? 'bg-rose-50/70 dark:bg-rose-500/10 border-rose-300 dark:border-rose-500/40'
                    : sl.active === 0
                    ? 'bg-slate-50/60 dark:bg-slate-900/40 border-slate-200/70 dark:border-white/5 opacity-65'
                    : 'bg-slate-50/80 dark:bg-slate-900/60 border-slate-200/70 dark:border-white/5'
                }`}
              >
                <div className="flex items-center gap-3.5 min-w-0">
                  <div
                    className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 text-sm font-black tabular-nums ${
                      isLiveNow
                        ? 'bg-[#e14974] text-white'
                        : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700'
                    }`}
                  >
                    {idx + 1}
                  </div>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                      <span className="text-sm font-bold text-slate-900 dark:text-white truncate max-w-[360px]">
                        {sl.title}
                      </span>
                      {isLiveNow && (
                        <span className="text-[11px] font-bold text-[#be123c] dark:text-rose-300">
                          · روی صحنه
                        </span>
                      )}
                      {sl.active === 0 && (
                        <span className="text-[11px] font-bold text-slate-500">· مخفی</span>
                      )}
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 flex items-center gap-2">
                      <span>{sl.chapter}</span>
                      <span aria-hidden="true">·</span>
                      <span>{layoutLabel}</span>
                      <span aria-hidden="true">·</span>
                      <span>{sl.theme === 'dark' ? 'تیره' : 'روشن'}</span>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">{sl.items.length} آیتم</span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0 self-end sm:self-center">
                  {activeIdx >= 0 && (
                    <button
                      type="button"
                      onClick={() => handlePresenterNav({ index: activeIdx })}
                      title="نمایش زنده همین اسلاید"
                      className="h-9 px-3 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 hover:border-rose-300 cursor-pointer"
                    >
                      نمایش
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={idx === 0}
                    onClick={() => handleMoveSlide(idx, -1)}
                    title="انتقال به بالا"
                    className="w-9 h-9 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex items-center justify-center text-slate-600 dark:text-slate-300 disabled:opacity-30 cursor-pointer"
                  >
                    <SolarIcon name="arrow-up" className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    disabled={idx === slides.length - 1}
                    onClick={() => handleMoveSlide(idx, 1)}
                    title="انتقال به پایین"
                    className="w-9 h-9 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex items-center justify-center text-slate-600 dark:text-slate-300 disabled:opacity-30 cursor-pointer"
                  >
                    <SolarIcon name="arrow-down" className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleToggleSlideActive(sl)}
                    title={sl.active === 1 ? 'مخفی کردن' : 'فعال کردن'}
                    className="w-9 h-9 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex items-center justify-center text-slate-600 dark:text-slate-300 cursor-pointer"
                  >
                    <SolarIcon name={sl.active === 1 ? 'eye' : 'eye-off'} className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditingSlide(JSON.parse(JSON.stringify(sl)))}
                    title="ویرایش اسلاید"
                    className="w-9 h-9 rounded-xl bg-indigo-50 dark:bg-indigo-500/15 text-indigo-700 dark:text-indigo-200 flex items-center justify-center cursor-pointer"
                  >
                    <SolarIcon name="edit" className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteSlide(sl)}
                    title="حذف اسلاید"
                    className="w-9 h-9 rounded-xl bg-rose-50 dark:bg-rose-500/15 text-rose-600 dark:text-rose-300 flex items-center justify-center cursor-pointer"
                  >
                    <SolarIcon name="trash" className="w-4 h-4" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Full Slide Editor Modal with Live 1920x1080 Preview */}
      {editingSlide && (
        <div className="fixed inset-0 z-[105] bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-3 sm:p-6 overflow-y-auto">
          <form
            onSubmit={handleSaveSlideDraft}
            className="w-full max-w-5xl max-h-[92vh] overflow-y-auto rounded-[2rem] bg-white dark:bg-[#111629] border border-slate-200 dark:border-white/10 shadow-2xl p-5 sm:p-7 space-y-5"
          >
            <div className="flex items-center justify-between gap-3 pb-4 border-b border-slate-200 dark:border-white/10">
              <div>
                <h3 className="text-lg font-black text-slate-900 dark:text-white">
                  {editingSlide.id === 0 ? 'افزودن اسلاید جدید' : 'ویرایش اسلاید'}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">پیش‌نمایش لحظه‌ای در بوم ۱۹۲۰×۱۰۸۰</p>
              </div>
              <button
                type="button"
                onClick={() => setEditingSlide(null)}
                className="w-10 h-10 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 flex items-center justify-center cursor-pointer"
              >
                <SolarIcon name="x" className="w-5 h-5" />
              </button>
            </div>

            {/* Live Preview */}
            <MiniPreview
              slide={editingSlide}
              allSlides={slides.length > 0 ? slides : [editingSlide]}
              slideIndex={Math.max(0, slides.findIndex((s) => s.id === editingSlide.id))}
              eventTitle={settings?.event_title}
            />

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              <div className="sm:col-span-2">
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">عنوان اصلی اسلاید</label>
                <input
                  type="text"
                  required
                  value={editingSlide.title}
                  onChange={(e) => setEditingSlide({ ...editingSlide, title: e.target.value })}
                  className="w-full rounded-xl bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-700 px-3.5 py-2.5 text-sm text-slate-900 dark:text-white"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">طرح‌بندی (Layout)</label>
                <select
                  value={editingSlide.layout}
                  onChange={(e) => setEditingSlide({ ...editingSlide, layout: e.target.value as SlideLayout })}
                  className="w-full rounded-xl bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-700 px-3 py-2.5 text-sm text-slate-900 dark:text-white"
                >
                  {SLIDE_LAYOUT_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">زیرعنوان</label>
                <input
                  type="text"
                  value={editingSlide.subtitle}
                  onChange={(e) => setEditingSlide({ ...editingSlide, subtitle: e.target.value })}
                  className="w-full rounded-xl bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-700 px-3.5 py-2.5 text-sm text-slate-900 dark:text-white"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">تم رنگی اسلاید</label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setEditingSlide({ ...editingSlide, theme: 'light' })}
                    className={`py-2.5 rounded-xl text-xs font-bold border cursor-pointer ${
                      editingSlide.theme === 'light'
                        ? 'bg-rose-50 border-rose-400 text-rose-700'
                        : 'bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    روشن
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditingSlide({ ...editingSlide, theme: 'dark' })}
                    className={`py-2.5 rounded-xl text-xs font-bold border cursor-pointer ${
                      editingSlide.theme === 'dark'
                        ? 'bg-[#12172b] border-rose-400 text-white'
                        : 'bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    تیره
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">فصل (ستون فهرست)</label>
                <select
                  value={editingSlide.chapter_index}
                  onChange={(e) => {
                    const idx = Number(e.target.value);
                    const ch = PRESENTATION_CHAPTERS.find((c) => c.index === idx);
                    setEditingSlide({
                      ...editingSlide,
                      chapter_index: idx,
                      chapter: ch?.title || editingSlide.chapter,
                    });
                  }}
                  className="w-full rounded-xl bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-700 px-3 py-2.5 text-sm text-slate-900 dark:text-white"
                >
                  {PRESENTATION_CHAPTERS.map((c) => (
                    <option key={c.index} value={c.index}>
                      {c.index}. {c.title}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">عنوان کوچک بالا (Kicker)</label>
                <input
                  type="text"
                  value={editingSlide.kicker}
                  onChange={(e) => setEditingSlide({ ...editingSlide, kicker: e.target.value })}
                  className="w-full rounded-xl bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-700 px-3.5 py-2.5 text-sm text-slate-900 dark:text-white"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">آیکون اصلی</label>
                <select
                  value={editingSlide.icon}
                  onChange={(e) => setEditingSlide({ ...editingSlide, icon: e.target.value })}
                  className="w-full rounded-xl bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-700 px-3 py-2.5 text-sm text-slate-900 dark:text-white"
                >
                  {SLIDE_ICON_OPTIONS.map((ic) => (
                    <option key={ic} value={ic}>
                      {ic}
                    </option>
                  ))}
                </select>
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">آدرس تصویر یا آپلود تصویر</label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={editingSlide.image_url}
                    onChange={(e) => setEditingSlide({ ...editingSlide, image_url: e.target.value })}
                    placeholder="/assets/presentation/pres_cover_shield.jpg"
                    className="flex-1 rounded-xl bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-700 px-3.5 py-2.5 text-xs text-slate-900 dark:text-white dir-ltr"
                  />
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/png,image/jpeg,image/webp,image/gif"
                    className="hidden"
                    onChange={handleUploadSlideImage}
                  />
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="px-3.5 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                  >
                    <SolarIcon name="upload" className="w-4 h-4" />
                    <span>آپلود</span>
                  </button>
                  {safeImageUrl(editingSlide.image_url) && (
                    <button
                      type="button"
                      onClick={() => setEditingSlide({ ...editingSlide, image_url: '' })}
                      className="px-3 py-2.5 rounded-xl bg-rose-50 dark:bg-rose-500/15 text-rose-600 dark:text-rose-300 text-xs font-bold cursor-pointer"
                    >
                      حذف
                    </button>
                  )}
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">متن پاورقی</label>
                <input
                  type="text"
                  value={editingSlide.footer_note}
                  onChange={(e) => setEditingSlide({ ...editingSlide, footer_note: e.target.value })}
                  className="w-full rounded-xl bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-700 px-3.5 py-2.5 text-sm text-slate-900 dark:text-white"
                />
              </div>

              <div className="sm:col-span-3">
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">جمله کلیدی / نقل‌قول / بسم‌الله</label>
                <input
                  type="text"
                  value={editingSlide.quote}
                  onChange={(e) => setEditingSlide({ ...editingSlide, quote: e.target.value })}
                  className="w-full rounded-xl bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-700 px-3.5 py-2.5 text-sm text-slate-900 dark:text-white"
                />
              </div>
            </div>

            {/* Dynamic Items Editor */}
            <div className="pt-4 border-t border-slate-200 dark:border-white/10 space-y-3">
              <div className="flex items-center justify-between">
                <h4 className="text-sm font-black text-slate-900 dark:text-white">
                  آیتم‌ها و کارت‌های اسلاید ({editingSlide.items.length})
                </h4>
                <button
                  type="button"
                  onClick={addDraftItem}
                  className="px-3 py-1.5 rounded-xl bg-indigo-50 dark:bg-indigo-500/15 text-indigo-700 dark:text-indigo-200 text-xs font-bold flex items-center gap-1 cursor-pointer"
                >
                  <SolarIcon name="plus" className="w-3.5 h-3.5" />
                  <span>افزودن آیتم</span>
                </button>
              </div>

              <div className="space-y-2.5">
                {editingSlide.items.map((item, idx) => (
                  <div
                    key={item.id}
                    className="rounded-2xl p-3.5 bg-slate-50 dark:bg-slate-900/70 border border-slate-200/80 dark:border-white/10 grid grid-cols-1 md:grid-cols-12 gap-2.5 items-center"
                  >
                    <input
                      type="text"
                      value={item.badge || ''}
                      onChange={(e) => updateDraftItem(idx, { badge: e.target.value })}
                      placeholder="نشان (۰۱ / A)"
                      className="md:col-span-2 rounded-lg bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 px-2.5 py-2 text-xs text-slate-900 dark:text-white"
                    />
                    <input
                      type="text"
                      value={item.title}
                      onChange={(e) => updateDraftItem(idx, { title: e.target.value })}
                      placeholder="عنوان کارت"
                      className="md:col-span-3 rounded-lg bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 px-2.5 py-2 text-xs text-slate-900 dark:text-white"
                    />
                    <input
                      type="text"
                      value={item.description || ''}
                      onChange={(e) => updateDraftItem(idx, { description: e.target.value })}
                      placeholder="توضیح"
                      className="md:col-span-3 rounded-lg bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 px-2.5 py-2 text-xs text-slate-900 dark:text-white"
                    />
                    <select
                      value={item.accent || 'rose'}
                      onChange={(e) => updateDraftItem(idx, { accent: e.target.value as SlideAccent })}
                      className="md:col-span-2 rounded-lg bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 px-2 py-2 text-xs text-slate-900 dark:text-white"
                    >
                      {ACCENT_LABELS.map((ac) => (
                        <option key={ac.value} value={ac.value}>{ac.label}</option>
                      ))}
                    </select>
                    <div className="md:col-span-2 flex items-center gap-1.5 justify-end">
                      {editingSlide.layout === 'compare_split' && (
                        <select
                          value={item.group || 'left'}
                          onChange={(e) => updateDraftItem(idx, { group: e.target.value as 'left' | 'right' })}
                          className="flex-1 rounded-lg bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 px-2 py-2 text-[11px] text-slate-900 dark:text-white"
                        >
                          <option value="right">ستون راست</option>
                          <option value="left">ستون چپ</option>
                        </select>
                      )}
                      <button
                        type="button"
                        onClick={() => removeDraftItem(idx)}
                        className="w-8 h-8 rounded-lg bg-rose-50 dark:bg-rose-500/15 text-rose-600 dark:text-rose-300 flex items-center justify-center shrink-0 cursor-pointer"
                        title="حذف آیتم"
                      >
                        <SolarIcon name="trash" className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-4 border-t border-slate-200 dark:border-white/10">
              <button
                type="button"
                onClick={() => setEditingSlide(null)}
                className="px-5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
              >
                انصراف
              </button>
              <button
                type="submit"
                disabled={savingSlide}
                className="px-6 py-2.5 rounded-xl bg-gradient-to-l from-[#e14974] to-[#f4824f] text-white text-sm font-bold cursor-pointer disabled:opacity-50 shadow-md"
              >
                {savingSlide ? 'در حال ذخیره...' : 'ذخیره و هم‌زمان‌سازی'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
