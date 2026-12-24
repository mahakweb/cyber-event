import React, { useState, useEffect, useRef, useCallback } from 'react';
import { api, socket } from '../services/api';
import { EventSettings } from '../types';
import { PresentationSlide } from '../data/defaultSlides';
import {
  PresentationSlideCanvas,
  CANVAS_W,
  CANVAS_H,
} from '../components/PresentationSlideCanvas';
import { SolarIcon } from '../components/SolarIcon';

interface PresentationPageProps {
  settings: EventSettings | null;
  isAdminLoggedIn: boolean;
  navigate: (route: string) => void;
}

export const PresentationPage: React.FC<PresentationPageProps> = ({
  settings,
  isAdminLoggedIn,
  navigate,
}) => {
  const [slides, setSlides] = useState<PresentationSlide[]>([]);
  const [currentIndex, setCurrentIndex] = useState<number>(0);
  const [direction, setDirection] = useState<number>(1);
  const [isActive, setIsActive] = useState<number>(1);
  const [deckTitle, setDeckTitle] = useState<string>('');
  const [loading, setLoading] = useState<boolean>(true);
  const [navBusy, setNavBusy] = useState<boolean>(false);
  const [showJumpStrip, setShowJumpStrip] = useState<boolean>(false);

  // Stage measurement, zoom, pan, fullscreen & mobile landscape rotation
  const wrapperRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const [stageSize, setStageSize] = useState<{ w: number; h: number }>({ w: 1280, h: 720 });
  const [zoom, setZoom] = useState<number>(1);
  const [pan, setPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);
  const [rotatedLandscape, setRotatedLandscape] = useState<boolean>(false);
  const [isPortraitMobile, setIsPortraitMobile] = useState<boolean>(false);
  const [dismissRotateHint, setDismissRotateHint] = useState<boolean>(false);
  const [rotateFeedback, setRotateFeedback] = useState<string>('');

  // Pointer & pinch zoom tracking
  const dragRef = useRef<{ active: boolean; startX: number; startY: number; origX: number; origY: number }>({
    active: false,
    startX: 0,
    startY: 0,
    origX: 0,
    origY: 0,
  });
  const pointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const pinchStartRef = useRef<{ dist: number; zoom: number } | null>(null);

  const loadPresentation = useCallback(async () => {
    try {
      const data = await api.getPresentation();
      setSlides(Array.isArray(data.slides) ? data.slides : []);
      setCurrentIndex(typeof data.current_index === 'number' ? data.current_index : 0);
      setIsActive(typeof data.active === 'number' ? data.active : 1);
      setDeckTitle(data.title || '');
    } catch (err) {
      console.error('Error loading presentation:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadPresentation();

    const handleSlideChanged = (payload: { current_index?: number }) => {
      if (typeof payload?.current_index === 'number') {
        setCurrentIndex((prev) => {
          setDirection(payload.current_index! >= prev ? 1 : -1);
          return payload.current_index!;
        });
      }
    };

    const handlePresentationUpdated = (payload: {
      slides?: PresentationSlide[];
      current_index?: number;
      active?: number;
      title?: string;
    }) => {
      if (Array.isArray(payload?.slides)) setSlides(payload.slides);
      if (typeof payload?.active === 'number') setIsActive(payload.active);
      if (typeof payload?.title === 'string') setDeckTitle(payload.title);
      if (typeof payload?.current_index === 'number') {
        setCurrentIndex((prev) => {
          setDirection(payload.current_index! >= prev ? 1 : -1);
          return payload.current_index!;
        });
      }
    };

    socket.on('presentation_slide_changed', handleSlideChanged);
    socket.on('presentation_updated', handlePresentationUpdated);
    socket.on('connect', loadPresentation);

    return () => {
      socket.off('presentation_slide_changed', handleSlideChanged);
      socket.off('presentation_updated', handlePresentationUpdated);
      socket.off('connect', loadPresentation);
    };
  }, [loadPresentation]);

  // Monitor viewport orientation for mobile landscape prompt
  useEffect(() => {
    const checkViewport = () => {
      const portrait = window.innerHeight > window.innerWidth && window.innerWidth < 900;
      setIsPortraitMobile(portrait);
      if (!portrait && rotatedLandscape) {
        setRotatedLandscape(false);
      }
    };
    checkViewport();
    window.addEventListener('resize', checkViewport);
    window.addEventListener('orientationchange', checkViewport);
    return () => {
      window.removeEventListener('resize', checkViewport);
      window.removeEventListener('orientationchange', checkViewport);
    };
  }, [rotatedLandscape]);

  // Track native fullscreen changes
  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
      if (!document.fullscreenElement) {
        try {
          (screen.orientation as any)?.unlock?.();
        } catch {
          // ignore
        }
      }
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  // Measure available stage size precisely
  useEffect(() => {
    if (rotatedLandscape) {
      const updateRotatedSize = () => {
        setStageSize({ w: window.innerHeight, h: window.innerWidth });
      };
      updateRotatedSize();
      window.addEventListener('resize', updateRotatedSize);
      return () => window.removeEventListener('resize', updateRotatedSize);
    }

    const el = stageRef.current;
    if (!el) return;
    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const { width, height } = entry.contentRect;
        if (width > 0 && height > 0) {
          setStageSize({ w: width, h: height });
        }
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [rotatedLandscape, loading, slides.length]);

  // Reset pan when zoom returns to 1
  useEffect(() => {
    if (zoom <= 1.01) {
      setPan({ x: 0, y: 0 });
    }
  }, [zoom]);

  const adminNavigate = useCallback(
    async (payload: { index?: number; direction?: 'next' | 'prev' | 'first' | 'last'; slide_id?: number }) => {
      if (!isAdminLoggedIn || navBusy || slides.length === 0) return;
      setNavBusy(true);
      try {
        const res = await api.navigatePresentationSlide(payload);
        if (typeof res?.current_index === 'number') {
          setCurrentIndex((prev) => {
            setDirection(res.current_index >= prev ? 1 : -1);
            return res.current_index;
          });
        }
      } catch (err) {
        console.error('Failed to navigate slide:', err);
      } finally {
        setNavBusy(false);
      }
    },
    [isAdminLoggedIn, navBusy, slides.length]
  );

  // Presenter-only keyboard shortcuts (ArrowLeft advances in RTL, ArrowRight goes back in RTL)
  useEffect(() => {
    if (!isAdminLoggedIn) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key === 'ArrowLeft' || e.key === ' ' || e.key === 'PageDown') {
        e.preventDefault();
        adminNavigate({ direction: 'next' });
      } else if (e.key === 'ArrowRight' || e.key === 'PageUp') {
        e.preventDefault();
        adminNavigate({ direction: 'prev' });
      } else if (e.key === 'Home') {
        e.preventDefault();
        adminNavigate({ direction: 'first' });
      } else if (e.key === 'End') {
        e.preventDefault();
        adminNavigate({ direction: 'last' });
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isAdminLoggedIn, adminNavigate]);

  // Fit 1920x1080 canvas identically inside ANY container size
  const fitScale = Math.min(stageSize.w / CANVAS_W, stageSize.h / CANVAS_H);
  const effectiveScale = fitScale * zoom;

  const handleZoomIn = () => setZoom((z) => Math.min(3, Number((z + 0.25).toFixed(2))));
  const handleZoomOut = () => setZoom((z) => Math.max(1, Number((z - 0.25).toFixed(2))));
  const handleZoomReset = () => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
  };

  const handleToggleFullscreen = async () => {
    if (rotatedLandscape) {
      setRotatedLandscape(false);
      return;
    }
    const el = wrapperRef.current;
    if (!el) return;
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      } else if (el.requestFullscreen) {
        await el.requestFullscreen();
      }
    } catch {
      // Fallback: ignore if browser disallows fullscreen
    }
  };

  const handleRotateLandscape = async () => {
    if (rotatedLandscape) {
      setRotatedLandscape(false);
      setRotateFeedback('');
      if (document.fullscreenElement) {
        try {
          await document.exitFullscreen();
        } catch {
          // ignore
        }
      }
      return;
    }

    // First try native fullscreen + orientation lock (works on Android Chrome / Edge)
    const el = wrapperRef.current;
    let lockedNative = false;
    try {
      if (el?.requestFullscreen && !document.fullscreenElement) {
        await el.requestFullscreen();
      }
      if ((screen.orientation as any)?.lock) {
        await (screen.orientation as any).lock('landscape');
        lockedNative = true;
      }
    } catch {
      lockedNative = false;
    }

    if (!lockedNative) {
      // Smooth CSS 90° rotated fullscreen mode for iOS Safari & browsers without orientation lock
      if (document.fullscreenElement) {
        try {
          await document.exitFullscreen();
        } catch {
          // ignore
        }
      }
      setZoom(1);
      setPan({ x: 0, y: 0 });
      setRotatedLandscape(true);
      setRotateFeedback('نمایش افقی فعال شد');
      setTimeout(() => setRotateFeedback(''), 2200);
    }
  };

  // Pointer drag & two-finger pinch zoom handlers
  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement)?.closest('button')) return;
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointersRef.current.size === 2) {
      const pts = Array.from(pointersRef.current.values()) as { x: number; y: number }[];
      const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      pinchStartRef.current = { dist, zoom };
      dragRef.current.active = false;
    } else if (pointersRef.current.size === 1 && zoom > 1.01) {
      dragRef.current = {
        active: true,
        startX: e.clientX,
        startY: e.clientY,
        origX: pan.x,
        origY: pan.y,
      };
      (e.currentTarget as HTMLDivElement).setPointerCapture?.(e.pointerId);
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!pointersRef.current.has(e.pointerId)) return;
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (pointersRef.current.size === 2 && pinchStartRef.current) {
      const pts = Array.from(pointersRef.current.values()) as { x: number; y: number }[];
      const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      const ratio = dist / Math.max(10, pinchStartRef.current.dist);
      const nextZoom = Math.max(1, Math.min(3, pinchStartRef.current.zoom * ratio));
      setZoom(Number(nextZoom.toFixed(2)));
    } else if (dragRef.current.active && zoom > 1.01) {
      const dx = e.clientX - dragRef.current.startX;
      const dy = e.clientY - dragRef.current.startY;
      // Rotate drag axes smoothly when in 90-degree CSS rotated landscape view
      if (rotatedLandscape) {
        setPan({ x: dragRef.current.origX + dy, y: dragRef.current.origY - dx });
      } else {
        setPan({ x: dragRef.current.origX + dx, y: dragRef.current.origY + dy });
      }
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    pointersRef.current.delete(e.pointerId);
    if (pointersRef.current.size < 2) pinchStartRef.current = null;
    dragRef.current.active = false;
  };

  if (loading) {
    return (
      <div className="flex-grow flex flex-col items-center justify-center py-24 gap-4">
        <div className="w-10 h-10 rounded-full border-2 border-rose-500/25 border-t-rose-500 animate-spin" />
        <p className="text-sm font-medium text-slate-600 dark:text-slate-300">در حال بارگذاری اسلایدهای ارائه...</p>
      </div>
    );
  }

  if (!isAdminLoggedIn && isActive !== 1) {
    return (
      <div className="flex-grow flex items-center justify-center px-4 py-16">
        <div className="max-w-md w-full rounded-[2rem] bg-white/95 dark:bg-[#111629]/92 border border-slate-200/80 dark:border-white/10 p-10 text-center shadow-[0_24px_70px_-24px_rgba(15,23,42,0.12)]">
          <div className="w-16 h-16 mx-auto mb-5 rounded-2xl bg-slate-100 dark:bg-slate-800/80 text-slate-500 dark:text-slate-300 flex items-center justify-center">
            <SolarIcon name="lock" className="w-8 h-8" />
          </div>
          <h2 className="text-xl font-black text-slate-900 dark:text-white mb-2">ارائه در حال حاضر فعال نیست</h2>
          <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed mb-6">
            نمایش عمومی اسلایدها توسط مدیر رویداد موقتاً متوقف شده است. به‌محض شروع نشست، این صفحه به‌صورت خودکار فعال می‌شود.
          </p>
          <button
            type="button"
            onClick={() => navigate('home')}
            className="px-6 py-3 rounded-full bg-gradient-to-l from-[#e14974] to-[#f4824f] text-white text-sm font-bold cursor-pointer hover:opacity-95 transition-opacity"
          >
            بازگشت به صفحه اصلی
          </button>
        </div>
      </div>
    );
  }

  const safeIndex = Math.max(0, Math.min(Math.max(0, slides.length - 1), currentIndex));
  const activeSlide = slides[safeIndex];

  if (!activeSlide) {
    return (
      <div className="flex-grow flex items-center justify-center px-4 py-16">
        <div className="max-w-md w-full rounded-[2rem] bg-white/95 dark:bg-[#111629]/92 border border-slate-200/80 dark:border-white/10 p-10 text-center">
          <SolarIcon name="presentation" className="w-12 h-12 mx-auto mb-4 text-rose-500" />
          <h2 className="text-lg font-bold text-slate-900 dark:text-white mb-2">هنوز اسلایدی ثبت نشده است</h2>
          <p className="text-sm text-slate-500 dark:text-slate-400">از طریق پنل مدیریت می‌توانید اسلایدهای ارائه را اضافه کنید.</p>
        </div>
      </div>
    );
  }

  return (
    <div
      ref={wrapperRef}
      className={`flex-grow flex flex-col w-full ${
        isFullscreen ? 'bg-[#090d1a] h-screen p-3 justify-center' : 'px-3 sm:px-6 lg:px-8 py-4 sm:py-6'
      }`}
    >
      {/* Mobile portrait rotate prompt */}
      {isPortraitMobile && !dismissRotateHint && !rotatedLandscape && (
        <div className="max-w-7xl mx-auto w-full mb-3 rounded-2xl bg-[#12172b] text-white px-4 py-3 flex items-center justify-between gap-3 border border-white/10 shadow-lg">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#e14974] to-[#f4824f] flex items-center justify-center shrink-0">
              <SolarIcon name="rotate-phone" className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="text-xs font-bold leading-snug">برای نمایش بهتر اسلاید، صفحه را افقی کنید</div>
              <div className="text-[11px] text-slate-300 truncate">روی دکمه مقابل بزنید یا گوشی را بچرخانید</div>
            </div>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={handleRotateLandscape}
              className="px-3 py-2 rounded-xl bg-white text-[#12172b] text-xs font-black cursor-pointer whitespace-nowrap min-h-[38px]"
            >
              افقی کردن
            </button>
            <button
              type="button"
              onClick={() => setDismissRotateHint(true)}
              aria-label="بستن اعلان"
              className="p-2 rounded-xl text-slate-300 hover:bg-white/10 cursor-pointer"
            >
              <SolarIcon name="x" className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Top compact viewer bar (NO slide navigation buttons for viewers!) */}
      <div className={`max-w-[1440px] mx-auto w-full mb-3 flex flex-wrap items-center justify-between gap-2 ${rotatedLandscape ? 'hidden' : ''}`}>
        <div className="flex items-center gap-3 min-w-0">
          <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#be123c] dark:text-rose-300 whitespace-nowrap">
            <SolarIcon name="presentation" className="w-4 h-4" />
            <span>{deckTitle || settings?.presentation_title || 'ارائه کلیدی'}</span>
          </span>
          <span className="text-slate-300 dark:text-slate-600" aria-hidden="true">·</span>
          <span className="text-xs font-semibold text-slate-600 dark:text-slate-300 tabular-nums whitespace-nowrap">
            اسلاید {safeIndex + 1} از {slides.length}
          </span>
          <span className="hidden sm:inline text-slate-300 dark:text-slate-600" aria-hidden="true">·</span>
          <span className="hidden sm:inline text-xs text-slate-500 dark:text-slate-400 truncate max-w-[260px]">
            {activeSlide.chapter}
          </span>
        </div>

        {/* Public viewing utilities: Zoom, Rotate, Fullscreen */}
        <div className="flex items-center gap-1.5 shrink-0">
          <div className="flex items-center rounded-xl bg-white/90 dark:bg-[#13182a]/90 border border-slate-200/80 dark:border-white/10 p-0.5">
            <button
              type="button"
              onClick={handleZoomOut}
              disabled={zoom <= 1}
              aria-label="کوچک‌نمایی"
              className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/10 disabled:opacity-35 cursor-pointer disabled:cursor-not-allowed"
            >
              <SolarIcon name="zoom-out" className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={handleZoomReset}
              title="بازنشانی زوم"
              className="px-2 h-8 rounded-lg text-xs font-bold tabular-nums text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/10 cursor-pointer whitespace-nowrap"
            >
              {Math.round(zoom * 100)}%
            </button>
            <button
              type="button"
              onClick={handleZoomIn}
              disabled={zoom >= 3}
              aria-label="بزرگ‌نمایی"
              className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/10 disabled:opacity-35 cursor-pointer disabled:cursor-not-allowed"
            >
              <SolarIcon name="zoom-in" className="w-4 h-4" />
            </button>
          </div>

          <button
            type="button"
            onClick={handleRotateLandscape}
            title="نمایش افقی"
            className="h-9 px-3 rounded-xl bg-white/90 dark:bg-[#13182a]/90 border border-slate-200/80 dark:border-white/10 text-slate-800 dark:text-slate-200 hover:border-rose-300 dark:hover:border-rose-500/50 text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <SolarIcon name="rotate-phone" className="w-4 h-4 text-[#e14974] dark:text-rose-400" />
            <span className="hidden sm:inline">نمای افقی</span>
          </button>

          <button
            type="button"
            onClick={handleToggleFullscreen}
            title={isFullscreen ? 'خروج از تمام‌صفحه' : 'تمام‌صفحه'}
            className="h-9 px-3 rounded-xl bg-white/90 dark:bg-[#13182a]/90 border border-slate-200/80 dark:border-white/10 text-slate-800 dark:text-slate-200 hover:border-rose-300 dark:hover:border-rose-500/50 text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <SolarIcon name={isFullscreen ? 'minimize' : 'maximize'} className="w-4 h-4 text-[#e14974] dark:text-rose-400" />
            <span className="hidden sm:inline">{isFullscreen ? 'خروج' : 'تمام‌صفحه'}</span>
          </button>
        </div>
      </div>

      {/* Fixed 1920x1080 Presentation Canvas Stage */}
      <div
        className={
          rotatedLandscape
            ? 'fixed inset-0 z-[120] bg-[#080c19] flex items-center justify-center overflow-hidden'
            : `max-w-[1440px] mx-auto w-full flex-grow flex items-center justify-center`
        }
      >
        {/* In-app CSS 90° rotated landscape overlay controls (for iOS Safari fallback) */}
        {rotatedLandscape && (
          <div className="fixed top-3 inset-x-3 z-[130] flex items-center justify-between pointer-events-none">
            <div className="pointer-events-auto flex items-center gap-1.5 bg-[#12172b]/90 backdrop-blur-md border border-white/15 rounded-2xl p-1.5 text-white">
              <button
                type="button"
                onClick={handleZoomOut}
                className="w-9 h-9 rounded-xl flex items-center justify-center hover:bg-white/10 cursor-pointer"
                aria-label="کوچک‌نمایی"
              >
                <SolarIcon name="zoom-out" className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={handleZoomReset}
                className="px-2 h-9 rounded-xl text-xs font-bold tabular-nums hover:bg-white/10 cursor-pointer"
              >
                {Math.round(zoom * 100)}%
              </button>
              <button
                type="button"
                onClick={handleZoomIn}
                className="w-9 h-9 rounded-xl flex items-center justify-center hover:bg-white/10 cursor-pointer"
                aria-label="بزرگ‌نمایی"
              >
                <SolarIcon name="zoom-in" className="w-4 h-4" />
              </button>
            </div>
            <button
              type="button"
              onClick={handleRotateLandscape}
              className="pointer-events-auto flex items-center gap-1.5 px-3.5 h-11 rounded-2xl bg-[#e14974] text-white text-xs font-bold shadow-lg cursor-pointer"
            >
              <SolarIcon name="x" className="w-4 h-4" />
              <span>بستن نمای افقی</span>
            </button>
          </div>
        )}

        <div
          ref={stageRef}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          className={`relative overflow-hidden touch-none flex items-center justify-center ${
            rotatedLandscape
              ? 'shrink-0'
              : `w-full aspect-video max-h-[calc(100vh-190px)] rounded-2xl sm:rounded-[2rem] border border-slate-200/80 dark:border-white/10 shadow-[0_32px_90px_-30px_rgba(15,23,42,0.28)] dark:shadow-[0_36px_100px_-30px_rgba(0,0,0,0.85)] bg-[#0d1226]`
          } ${zoom > 1.01 ? 'cursor-grab active:cursor-grabbing' : ''}`}
          style={
            rotatedLandscape
              ? {
                  width: '100vh',
                  height: '100vw',
                  transform: 'rotate(90deg)',
                }
              : undefined
          }
        >
          <div
            style={{
              width: CANVAS_W,
              height: CANVAS_H,
              transform: `translate3d(${pan.x}px, ${pan.y}px, 0) scale(${effectiveScale})`,
              transformOrigin: 'center center',
              willChange: 'transform',
            }}
            className="shrink-0"
          >
            <PresentationSlideCanvas
              slide={activeSlide}
              allSlides={slides}
              slideIndex={safeIndex}
              direction={direction}
              isPresenter={isAdminLoggedIn}
              onJumpToSlide={(idx) => adminNavigate({ index: idx })}
              eventTitle={settings?.event_title || 'هفته ملی امنیت سایبری ۱۴۰۵'}
            />
          </div>
        </div>
      </div>

      {/* Rotate feedback notice */}
      {rotateFeedback && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-[140] px-4 py-2 rounded-full bg-[#12172b] text-white text-xs font-bold shadow-xl border border-white/15">
          {rotateFeedback}
        </div>
      )}

      {/* Audience subtle hint (zero navigation buttons!) */}
      {!isAdminLoggedIn && !rotatedLandscape && !isFullscreen && (
        <div className="max-w-[1440px] mx-auto w-full mt-3 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 px-1">
          <span>اسلایدها به‌صورت زنده و هم‌زمان توسط سخنران جابه‌جا می‌شوند.</span>
          <span className="hidden sm:inline">برای بزرگ‌نمایی از دو انگشت یا دکمه‌های زوم استفاده کنید.</span>
        </div>
      )}

      {/* Presenter-only Control Bar (rendered strictly when Admin is authenticated) */}
      {isAdminLoggedIn && !rotatedLandscape && (
        <div className="max-w-[1440px] mx-auto w-full mt-4 bg-white/95 dark:bg-[#13182a]/95 backdrop-blur-xl border border-slate-200/80 dark:border-white/10 rounded-2xl p-3 sm:p-4 shadow-[0_18px_50px_-24px_rgba(15,23,42,0.2)]">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={navBusy || safeIndex <= 0}
                onClick={() => adminNavigate({ direction: 'prev' })}
                className="h-11 px-4 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-900 dark:text-white text-sm font-bold flex items-center gap-2 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed transition-colors"
              >
                <SolarIcon name="chevron-right" className="w-4 h-4" />
                <span>اسلاید قبلی</span>
              </button>

              <button
                type="button"
                disabled={navBusy || safeIndex >= slides.length - 1}
                onClick={() => adminNavigate({ direction: 'next' })}
                className="h-11 px-5 rounded-xl bg-gradient-to-l from-[#e14974] via-[#f0606b] to-[#f4824f] text-white text-sm font-bold flex items-center gap-2 shadow-[0_10px_24px_-8px_rgba(240,96,107,0.55)] disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed transition-all"
              >
                <span>اسلاید بعدی</span>
                <SolarIcon name="chevron-left" className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={() => setShowJumpStrip((v) => !v)}
                className="h-11 px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-white/5 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <SolarIcon name="list" className="w-4 h-4" />
                <span className="hidden sm:inline">پرش سریع</span>
              </button>
            </div>

            <div className="flex items-center gap-3 text-xs text-slate-600 dark:text-slate-300">
              <span className="font-bold tabular-nums">
                {safeIndex + 1} / {slides.length}
              </span>
              <span className="hidden md:inline text-slate-400">·</span>
              <span className="hidden md:inline">کلیدهای جهت‌نما یا Space برای جابه‌جایی</span>
              <button
                type="button"
                onClick={() => navigate('admin')}
                className="h-9 px-3 rounded-xl bg-indigo-50 dark:bg-indigo-500/15 text-indigo-700 dark:text-indigo-200 hover:bg-indigo-100 dark:hover:bg-indigo-500/25 font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <SolarIcon name="edit" className="w-3.5 h-3.5" />
                <span>ویرایش اسلایدها</span>
              </button>
            </div>
          </div>

          {showJumpStrip && (
            <div className="mt-3 pt-3 border-t border-slate-200/80 dark:border-white/10 flex gap-2 overflow-x-auto pb-1">
              {slides.map((sl, idx) => {
                const isCur = idx === safeIndex;
                return (
                  <button
                    key={sl.id}
                    type="button"
                    onClick={() => adminNavigate({ index: idx })}
                    className={`shrink-0 px-3.5 py-2 rounded-xl text-start border transition-all cursor-pointer max-w-[200px] ${
                      isCur
                        ? 'bg-[#12172b] text-white border-[#e14974] shadow-md'
                        : 'bg-slate-50 dark:bg-slate-900/70 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700/80 hover:border-rose-300'
                    }`}
                  >
                    <div className="text-[11px] font-bold opacity-75 tabular-nums">اسلاید {idx + 1}</div>
                    <div className="text-xs font-bold truncate mt-0.5">{sl.title}</div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
