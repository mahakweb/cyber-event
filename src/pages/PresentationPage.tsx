import React, { useState, useEffect, useRef, useCallback } from 'react';
import { api, socket } from '../services/api';
import { EventSettings } from '../types';
import { PresentationSlide } from '../data/defaultSlides';
import {
  PresentationSlideCanvas,
  CANVAS_W,
  CANVAS_H,
} from '../components/PresentationSlideCanvas';
import { PdfSlideViewer } from '../components/PdfSlideViewer';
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
  const [source, setSource] = useState<'builtin' | 'file'>('builtin');
  const [fileUrl, setFileUrl] = useState<string>('');
  const [fileName, setFileName] = useState<string>('');
  const [filePages, setFilePages] = useState<number>(0);
  const [currentIndex, setCurrentIndex] = useState<number>(0);
  const [direction, setDirection] = useState<number>(1);
  const [isActive, setIsActive] = useState<number>(1);
  const [deckTitle, setDeckTitle] = useState<string>('');
  const [loading, setLoading] = useState<boolean>(true);
  const [navBusy, setNavBusy] = useState<boolean>(false);
  const [showJumpStrip, setShowJumpStrip] = useState<boolean>(false);
  const filePagesRef = useRef<number>(0);
  filePagesRef.current = filePages;

  // Fullscreen / landscape / tap-to-toggle overlay controls
  const wrapperRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const [viewport, setViewport] = useState<{ w: number; h: number }>({
    w: typeof window !== 'undefined' ? window.innerWidth : 1280,
    h: typeof window !== 'undefined' ? window.innerHeight : 720,
  });
  const [inlineStageSize, setInlineStageSize] = useState<{ w: number; h: number }>({ w: 1280, h: 720 });
  const [zoom, setZoom] = useState<number>(1);
  const [pan, setPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);
  const [rotatedLandscape, setRotatedLandscape] = useState<boolean>(false);
  const [isPortraitMobile, setIsPortraitMobile] = useState<boolean>(false);
  const [isLandscapeMobile, setIsLandscapeMobile] = useState<boolean>(false);
  const [dismissRotateHint, setDismissRotateHint] = useState<boolean>(false);
  const [controlsVisible, setControlsVisible] = useState<boolean>(false);
  const [showTapHint, setShowTapHint] = useState<boolean>(false);

  // Pointer drag, pinch zoom, and tap detection
  const dragRef = useRef<{
    active: boolean;
    startX: number;
    startY: number;
    origX: number;
    origY: number;
    moved: boolean;
  }>({
    active: false,
    startX: 0,
    startY: 0,
    origX: 0,
    origY: 0,
    moved: false,
  });
  const pointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const pinchStartRef = useRef<{ dist: number; zoom: number } | null>(null);
  const tapHintTimerRef = useRef<number | null>(null);

  // Full immersive edge-to-edge mode whenever user enters fullscreen, rotates mobile physically to landscape, or uses forced rotated landscape
  const immersiveMode = isFullscreen || rotatedLandscape || isLandscapeMobile;

  const flashTapHint = useCallback(() => {
    setShowTapHint(true);
    if (tapHintTimerRef.current) window.clearTimeout(tapHintTimerRef.current);
    tapHintTimerRef.current = window.setTimeout(() => {
      setShowTapHint(false);
    }, 2400);
  }, []);

  useEffect(() => {
    return () => {
      if (tapHintTimerRef.current) window.clearTimeout(tapHintTimerRef.current);
    };
  }, []);

  const loadPresentation = useCallback(async () => {
    try {
      const data = await api.getPresentation();
      setSlides(Array.isArray(data.slides) ? data.slides : []);
      setSource(data.source === 'file' ? 'file' : 'builtin');
      setFileUrl(typeof data.file_url === 'string' ? data.file_url : '');
      setFileName(typeof data.file_name === 'string' ? data.file_name : '');
      setFilePages(typeof data.file_pages === 'number' ? data.file_pages : 0);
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
      source?: 'builtin' | 'file';
      file_url?: string;
      file_name?: string;
      file_pages?: number;
    }) => {
      if (Array.isArray(payload?.slides)) setSlides(payload.slides);
      if (payload?.source === 'file' || payload?.source === 'builtin') setSource(payload.source);
      if (typeof payload?.file_url === 'string') setFileUrl(payload.file_url);
      if (typeof payload?.file_name === 'string') setFileName(payload.file_name);
      if (typeof payload?.file_pages === 'number') setFilePages(payload.file_pages);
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

  // Monitor viewport dimensions & orientation accurately (including dynamic mobile address bar via visualViewport)
  useEffect(() => {
    const updateViewport = () => {
      const w = window.visualViewport?.width || window.innerWidth;
      const h = window.visualViewport?.height || window.innerHeight;
      setViewport({ w, h });
      const portrait = h > w && w < 900;
      // Short landscape viewport = phone rotated horizontally
      const landscapePhone = w > h && h <= 560 && w <= 1100;
      setIsPortraitMobile(portrait);
      setIsLandscapeMobile(landscapePhone);
      if (!portrait && rotatedLandscape) {
        setRotatedLandscape(false);
      }
    };
    updateViewport();
    window.addEventListener('resize', updateViewport);
    window.addEventListener('orientationchange', updateViewport);
    window.visualViewport?.addEventListener('resize', updateViewport);
    return () => {
      window.removeEventListener('resize', updateViewport);
      window.removeEventListener('orientationchange', updateViewport);
      window.visualViewport?.removeEventListener('resize', updateViewport);
    };
  }, [rotatedLandscape]);

  // Briefly show tap hint when entering immersive mode and hide overlay controls by default
  useEffect(() => {
    if (immersiveMode) {
      setControlsVisible(false);
      setShowJumpStrip(false);
      flashTapHint();
    } else {
      setShowTapHint(false);
    }
  }, [immersiveMode, flashTapHint]);

  // Lock body scroll in immersive mode so mobile bounce/scroll cannot shrink or shift the slide
  useEffect(() => {
    if (!immersiveMode) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [immersiveMode]);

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

  // Preload all built-in slide images once so mobile transitions never flash blank or pop in late
  useEffect(() => {
    const urls = slides
      .map((s) => s.image_url)
      .filter((u): u is string => typeof u === 'string' && u.trim().length > 0);
    const unique = Array.from(new Set(urls));
    unique.forEach((url) => {
      const img = new Image();
      img.decoding = 'async';
      img.src = url;
    });
  }, [slides]);

  // Measure actual rendered stage container in all non-CSS-rotated modes for pixel-exact scaling
  useEffect(() => {
    if (rotatedLandscape) return;
    const el = stageRef.current;
    if (!el) return;
    const updateSize = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setInlineStageSize((prev) =>
          Math.abs(prev.w - rect.width) > 0.5 || Math.abs(prev.h - rect.height) > 0.5
            ? { w: rect.width, h: rect.height }
            : prev
        );
      }
    };
    updateSize();
    const ro = new ResizeObserver(updateSize);
    ro.observe(el);
    return () => ro.disconnect();
  }, [rotatedLandscape, immersiveMode, loading, slides.length, source, fileUrl]);

  // Ensure stageRef can never hold stale programmatic scroll offset on any mobile browser
  useEffect(() => {
    const el = stageRef.current;
    if (el) {
      el.scrollTop = 0;
      el.scrollLeft = 0;
    }
  }, [currentIndex, immersiveMode, rotatedLandscape]);

  useEffect(() => {
    if (zoom <= 1.01) {
      setPan({ x: 0, y: 0 });
    }
  }, [zoom]);

  const isFileMode = source === 'file' && Boolean(fileUrl);
  const totalCount = isFileMode ? Math.max(1, filePages) : slides.length;

  const handlePdfLoaded = useCallback(
    (numPages: number) => {
      if (numPages > 0 && numPages !== filePagesRef.current) {
        setFilePages(numPages);
        if (isAdminLoggedIn) {
          api.updatePresentationFileMeta(numPages).catch(() => {});
        }
      }
    },
    [isAdminLoggedIn]
  );

  const adminNavigate = useCallback(
    async (payload: { index?: number; direction?: 'next' | 'prev' | 'first' | 'last'; slide_id?: number }) => {
      if (!isAdminLoggedIn || navBusy || totalCount === 0) return;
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
    [isAdminLoggedIn, navBusy, totalCount]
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

  // Exact canvas scaling — always matches real stage dimensions so slide stays dead-center at 16:9!
  const availableW = rotatedLandscape ? viewport.h : inlineStageSize.w > 0 ? inlineStageSize.w : viewport.w;
  const availableH = rotatedLandscape ? viewport.w : inlineStageSize.h > 0 ? inlineStageSize.h : viewport.h;
  const fitScale = Math.min(availableW / CANVAS_W, availableH / CANVAS_H);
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
      // ignore if browser disallows fullscreen
    }
  };

  const handleRotateLandscape = async () => {
    if (rotatedLandscape) {
      setRotatedLandscape(false);
      setZoom(1);
      setPan({ x: 0, y: 0 });
      if (document.fullscreenElement) {
        try {
          await document.exitFullscreen();
        } catch {
          // ignore
        }
      }
      return;
    }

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
    }
  };

  const handleExitImmersive = async () => {
    setControlsVisible(false);
    setShowJumpStrip(false);
    setZoom(1);
    setPan({ x: 0, y: 0 });
    if (rotatedLandscape) {
      setRotatedLandscape(false);
    }
    if (document.fullscreenElement) {
      try {
        await document.exitFullscreen();
      } catch {
        // ignore
      }
    }
  };

  // Pointer drag, pinch zoom, AND clean tap-to-toggle detection
  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement)?.closest('[data-controls-overlay="true"], button, a')) return;
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointersRef.current.size === 2) {
      const pts = Array.from(pointersRef.current.values()) as { x: number; y: number }[];
      const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      pinchStartRef.current = { dist, zoom };
      dragRef.current.active = false;
      dragRef.current.moved = true;
    } else if (pointersRef.current.size === 1) {
      dragRef.current = {
        active: true,
        startX: e.clientX,
        startY: e.clientY,
        origX: pan.x,
        origY: pan.y,
        moved: false,
      };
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
      dragRef.current.moved = true;
    } else if (dragRef.current.active) {
      const dx = e.clientX - dragRef.current.startX;
      const dy = e.clientY - dragRef.current.startY;
      if (Math.hypot(dx, dy) > 6) {
        dragRef.current.moved = true;
      }
      if (zoom > 1.01) {
        if (rotatedLandscape) {
          setPan({ x: dragRef.current.origX + dy, y: dragRef.current.origY - dx });
        } else {
          setPan({ x: dragRef.current.origX + dx, y: dragRef.current.origY + dy });
        }
      }
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const wasSingleTap =
      pointersRef.current.size === 1 && dragRef.current.active && !dragRef.current.moved;
    pointersRef.current.delete(e.pointerId);
    if (pointersRef.current.size < 2) pinchStartRef.current = null;
    dragRef.current.active = false;

    if (wasSingleTap) {
      setShowTapHint(false);
      setControlsVisible((v) => !v);
    }
  };

  if (loading) {
    return (
      <div className="flex-grow flex flex-col items-center justify-center py-24 gap-4">
        <div className="w-10 h-10 rounded-full border-2 border-rose-500/25 border-t-rose-500 animate-spin" />
        <p className="text-sm font-medium text-slate-600 dark:text-slate-300">در حال بارگذاری اسلایدها...</p>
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
            نمایش عمومی اسلایدها فعلاً متوقف شده است. به محض شروع نشست، این صفحه خودکار فعال می‌شود.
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

  const safeIndex = Math.max(0, Math.min(Math.max(0, totalCount - 1), currentIndex));
  const activeSlide = !isFileMode ? slides[safeIndex] : undefined;
  const displayTitle = isFileMode
    ? (fileName || deckTitle || settings?.presentation_title || 'فایل ارائه')
    : (activeSlide?.title || deckTitle || settings?.presentation_title || 'ارائه کلیدی');
  const displaySubLabel = isFileMode
    ? (fileName ? `فایل ارائه · ${fileName}` : 'فایل ارائه آپلودشده')
    : (activeSlide?.chapter || '');

  if (!isFileMode && !activeSlide) {
    return (
      <div className="flex-grow flex items-center justify-center px-4 py-16">
        <div className="max-w-md w-full rounded-[2rem] bg-white/95 dark:bg-[#111629]/92 border border-slate-200/80 dark:border-white/10 p-10 text-center">
          <SolarIcon name="presentation" className="w-12 h-12 mx-auto mb-4 text-rose-500" />
          <h2 className="text-lg font-bold text-slate-900 dark:text-white mb-2">هنوز اسلایدی ثبت نشده است</h2>
          <p className="text-sm text-slate-500 dark:text-slate-400">از پنل مدیریت می‌توانید اسلایدها یا فایل PDF/پاورپوینت را اضافه کنید.</p>
        </div>
      </div>
    );
  }

  // Reusable floating overlay controls rendered ON TOP of the slide (never pushes layout!)
  const renderFloatingOverlay = () => (
    <div
      data-controls-overlay="true"
      className={`absolute inset-x-0 top-0 bottom-0 pointer-events-none z-[135] transition-opacity duration-250 ${
        controlsVisible ? 'opacity-100' : 'opacity-0'
      }`}
      aria-hidden={!controlsVisible}
    >
      {/* Top translucent gradient scrim for effortless legibility */}
      <div
        className={`absolute inset-x-0 top-0 pt-2.5 px-3 sm:px-5 pb-5 bg-gradient-to-b from-black/75 via-black/38 to-transparent flex items-center justify-between gap-2 ${
          controlsVisible ? 'pointer-events-auto' : 'pointer-events-none'
        }`}
      >
        <div className="flex items-center gap-2 min-w-0 text-white">
          <span
            dir="ltr"
            className="text-xs font-bold tabular-nums px-2.5 py-1 rounded-lg bg-white/15 backdrop-blur-md border border-white/15 shrink-0"
          >
            {safeIndex + 1} / {totalCount}
          </span>
          <span className="text-xs sm:text-sm font-bold truncate max-w-[46vw] sm:max-w-[420px]">
            {displayTitle}
          </span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {/* Zoom controls */}
          <div className="flex items-center rounded-xl bg-black/45 backdrop-blur-md border border-white/15 shadow-lg p-0.5 text-white">
            <button
              type="button"
              onClick={handleZoomOut}
              disabled={zoom <= 1}
              aria-label="کوچک‌نمایی"
              className="w-8 h-8 rounded-lg flex items-center justify-center hover:bg-white/15 disabled:opacity-35 cursor-pointer"
            >
              <SolarIcon name="zoom-out" className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={handleZoomReset}
              className="px-2 h-8 rounded-lg text-[11px] font-bold tabular-nums hover:bg-white/15 cursor-pointer"
            >
              {Math.round(zoom * 100)}%
            </button>
            <button
              type="button"
              onClick={handleZoomIn}
              disabled={zoom >= 3}
              aria-label="بزرگ‌نمایی"
              className="w-8 h-8 rounded-lg flex items-center justify-center hover:bg-white/15 disabled:opacity-35 cursor-pointer"
            >
              <SolarIcon name="zoom-in" className="w-4 h-4" />
            </button>
          </div>

          <button
            type="button"
            onClick={handleRotateLandscape}
            aria-label="نمای افقی"
            className="w-9 h-9 rounded-xl bg-black/45 backdrop-blur-md border border-white/15 shadow-lg text-white flex items-center justify-center hover:bg-white/15 cursor-pointer"
          >
            <SolarIcon name="rotate-phone" className="w-4 h-4" />
          </button>

          {immersiveMode ? (
            <button
              type="button"
              onClick={handleExitImmersive}
              aria-label="بستن تمام‌صفحه"
              className="h-9 px-3 rounded-xl bg-[#e14974] text-white text-xs font-bold shadow-lg flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <SolarIcon name="minimize" className="w-4 h-4" />
              <span>خروج</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={handleToggleFullscreen}
              aria-label="تمام‌صفحه"
              className="w-9 h-9 rounded-xl bg-black/45 backdrop-blur-md border border-white/15 shadow-lg text-white flex items-center justify-center hover:bg-white/15 cursor-pointer"
            >
              <SolarIcon name="maximize" className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Bottom floating overlay (Admin presenter controls ONLY when logged in) */}
      {isAdminLoggedIn && (
        <div
          className={`absolute inset-x-0 bottom-0 pt-5 pb-2.5 px-3 sm:px-5 bg-gradient-to-t from-black/80 via-black/42 to-transparent flex flex-col gap-2 ${
            controlsVisible ? 'pointer-events-auto' : 'pointer-events-none'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={navBusy || safeIndex <= 0}
                onClick={() => adminNavigate({ direction: 'prev' })}
                className="h-10 px-3.5 rounded-xl bg-white/15 hover:bg-white/25 backdrop-blur-md border border-white/15 text-white text-xs font-bold flex items-center gap-1.5 disabled:opacity-35 cursor-pointer"
              >
                <SolarIcon name="chevron-right" className="w-4 h-4" />
                <span>قبلی</span>
              </button>
              <button
                type="button"
                disabled={navBusy || safeIndex >= totalCount - 1}
                onClick={() => adminNavigate({ direction: 'next' })}
                className="h-10 px-4 rounded-xl bg-gradient-to-l from-[#e14974] to-[#f4824f] text-white text-xs font-bold flex items-center gap-1.5 shadow-lg disabled:opacity-35 cursor-pointer"
              >
                <span>بعدی</span>
                <SolarIcon name="chevron-left" className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setShowJumpStrip((v) => !v)}
                className="h-10 px-3 rounded-xl bg-white/15 hover:bg-white/25 backdrop-blur-md border border-white/15 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <SolarIcon name="list" className="w-4 h-4" />
                <span className="hidden sm:inline">پرش سریع</span>
              </button>
            </div>
            <button
              type="button"
              onClick={() => navigate('admin')}
              className="h-9 px-3 rounded-xl bg-white/15 hover:bg-white/25 backdrop-blur-md border border-white/15 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <SolarIcon name="edit" className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{isFileMode ? 'مدیریت فایل ارائه' : 'ویرایش اسلایدها'}</span>
            </button>
          </div>
          {showJumpStrip && (
            <div className="flex gap-1.5 overflow-x-auto pb-1 scrollbar-none">
              {isFileMode
                ? Array.from({ length: totalCount }).map((_, idx) => (
                    <button
                      key={`pdf-jump-${idx}`}
                      type="button"
                      onClick={() => adminNavigate({ index: idx })}
                      className={`shrink-0 px-3 py-1.5 rounded-lg text-[11px] font-bold border tabular-nums cursor-pointer whitespace-nowrap ${
                        idx === safeIndex
                          ? 'bg-[#e14974] text-white border-[#e14974]'
                          : 'bg-black/55 text-slate-200 border-white/15'
                      }`}
                    >
                      صفحه {idx + 1}
                    </button>
                  ))
                : slides.map((sl, idx) => (
                    <button
                      key={sl.id}
                      type="button"
                      onClick={() => adminNavigate({ index: idx })}
                      className={`shrink-0 px-3 py-1.5 rounded-lg text-[11px] font-bold border cursor-pointer whitespace-nowrap ${
                        idx === safeIndex
                          ? 'bg-[#e14974] text-white border-[#e14974]'
                          : 'bg-black/55 text-slate-200 border-white/15'
                      }`}
                    >
                      {idx + 1}. {sl.chapter}
                    </button>
                  ))}
            </div>
          )}
        </div>
      )}
    </div>
  );

  return (
    <div
      ref={wrapperRef}
      className={
        immersiveMode
          ? 'fixed inset-0 z-[120] w-screen h-[100dvh] bg-[#080c19] overflow-hidden flex items-center justify-center p-0 m-0'
          : 'flex-grow flex flex-col w-full px-1.5 sm:px-6 lg:px-8 py-3 sm:py-6'
      }
    >
      {/* Inline compact header info ONLY on normal desktop/tablet view (hidden on portrait mobile & immersive mode!) */}
      {!immersiveMode && !isPortraitMobile && (
        <div className="max-w-[1440px] mx-auto w-full mb-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-bold text-[#be123c] dark:text-rose-300 truncate">
              <SolarIcon name="presentation" className="w-4 h-4 shrink-0" />
              <span className="truncate">{deckTitle || settings?.presentation_title || 'ارائه کلیدی'}</span>
            </span>
            <span className="text-slate-300 dark:text-slate-600" aria-hidden="true">·</span>
            <span className="text-xs font-semibold text-slate-600 dark:text-slate-300 tabular-nums whitespace-nowrap">
              {isFileMode ? `صفحه ${safeIndex + 1} از ${totalCount}` : `اسلاید ${safeIndex + 1} از ${totalCount}`}
            </span>
            <span className="text-slate-300 dark:text-slate-600" aria-hidden="true">·</span>
            <span className="text-xs text-slate-500 dark:text-slate-400 truncate max-w-[240px]">
              {displaySubLabel}
            </span>
          </div>
          <button
            type="button"
            onClick={() => setControlsVisible((v) => !v)}
            className="text-xs font-semibold text-slate-600 dark:text-slate-300 hover:text-[#e14974] dark:hover:text-rose-300 whitespace-nowrap cursor-pointer"
          >
            {controlsVisible ? 'مخفی کردن کنترل‌ها' : 'نمایش کنترل‌ها (یا کلیک روی اسلاید)'}
          </button>
        </div>
      )}

      {/* Fixed 1920x1080 Presentation Stage */}
      <div
        className={
          immersiveMode
            ? 'relative w-full h-full flex items-center justify-center overflow-hidden'
            : 'max-w-[1440px] mx-auto w-full flex flex-col items-center justify-center'
        }
      >
        <div
          ref={stageRef}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          className={`relative overflow-clip touch-none select-none bg-[#0d1226] ${
            immersiveMode
              ? 'w-full h-full rounded-none border-0 shadow-none'
              : 'w-full aspect-video max-h-[calc(100dvh-160px)] rounded-xl sm:rounded-[1.75rem] border border-slate-200/80 dark:border-white/10 shadow-[0_28px_80px_-28px_rgba(15,23,42,0.3)] dark:shadow-[0_32px_90px_-28px_rgba(0,0,0,0.85)]'
          } ${zoom > 1.01 ? 'cursor-grab active:cursor-grabbing' : 'cursor-pointer'}`}
          style={
            rotatedLandscape
              ? {
                  position: 'fixed',
                  top: '50%',
                  left: '50%',
                  width: `${viewport.h}px`,
                  height: `${viewport.w}px`,
                  transform: 'translate(-50%, -50%) rotate(90deg)',
                }
              : undefined
          }
        >
          {/* Render either uploaded PDF/PPTX slide canvas OR built-in 1920x1080 interactive canvas */}
          {isFileMode ? (
            <div
              style={{
                position: 'absolute',
                inset: 0,
                transform: `translate3d(${pan.x}px, ${pan.y}px, 0) scale(${zoom})`,
                transformOrigin: 'center center',
                willChange: zoom > 1.01 ? 'transform' : undefined,
              }}
              className="w-full h-full flex items-center justify-center"
            >
              <PdfSlideViewer
                fileUrl={fileUrl}
                pageIndex={safeIndex}
                onDocumentLoaded={handlePdfLoaded}
              />
            </div>
          ) : (
            <div
              style={{
                position: 'absolute',
                left: '50%',
                top: '50%',
                width: CANVAS_W,
                height: CANVAS_H,
                transform: `translate(-50%, -50%) translate3d(${pan.x}px, ${pan.y}px, 0) scale(${effectiveScale})`,
                transformOrigin: 'center center',
                willChange: zoom > 1.01 ? 'transform' : undefined,
              }}
            >
              {activeSlide && (
                <PresentationSlideCanvas
                  slide={activeSlide}
                  allSlides={slides}
                  slideIndex={safeIndex}
                  direction={direction}
                  isPresenter={isAdminLoggedIn}
                  onJumpToSlide={(idx) => adminNavigate({ index: idx })}
                  eventTitle={settings?.event_title || 'هفته ملی امنیت سایبری ۱۴۰۵'}
                />
              )}
            </div>
          )}

          {/* Floating shadow overlay controls inside the slide frame (NEVER shifts layout!) */}
          {renderFloatingOverlay()}

          {/* Brief micro-hint on entering immersive mode */}
          {showTapHint && !controlsVisible && (
            <div className="absolute bottom-4 left-1/2 -translate-x-1/2 z-[140] px-4 py-2 rounded-full bg-black/70 backdrop-blur-md text-white text-xs font-medium shadow-xl border border-white/15 pointer-events-none whitespace-nowrap">
              برای نمایش یا مخفی کردن کنترل‌ها روی صفحه بزنید
            </div>
          )}
        </div>
      </div>

      {/* Compact Portrait Mobile Meta & Landscape Action BELOW the slide (so the slide stays big at the top!) */}
      {!immersiveMode && isPortraitMobile && (
        <div className="w-full px-1.5 mt-3 space-y-2.5">
          <div className="flex items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-300 px-1">
            <span className="font-bold truncate">{displaySubLabel}</span>
            <span className="tabular-nums font-bold shrink-0">
              {isFileMode ? `صفحه ${safeIndex + 1} از ${totalCount}` : `اسلاید ${safeIndex + 1} از ${totalCount}`}
            </span>
          </div>

          {!dismissRotateHint && (
            <div className="w-full rounded-2xl bg-[#12172b] text-white px-3.5 py-2.5 flex items-center justify-between gap-2.5 border border-white/10 shadow-md">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#e14974] to-[#f4824f] flex items-center justify-center shrink-0">
                  <SolarIcon name="rotate-phone" className="w-4 h-4" />
                </div>
                <span className="text-xs font-bold leading-snug">برای نمایش تمام‌صفحه، گوشی را افقی کنید</span>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={handleRotateLandscape}
                  className="px-3 py-1.5 rounded-xl bg-white text-[#12172b] text-xs font-black cursor-pointer whitespace-nowrap"
                >
                  افقی
                </button>
                <button
                  type="button"
                  onClick={() => setDismissRotateHint(true)}
                  aria-label="بستن"
                  className="p-1.5 rounded-lg text-slate-300 hover:bg-white/10 cursor-pointer"
                >
                  <SolarIcon name="x" className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}

          <p className="text-[11px] text-center text-slate-500 dark:text-slate-400">
            برای نمایش ابزارها و زوم، روی اسلاید بزنید.
          </p>
        </div>
      )}

      {/* Subtle desktop hint below stage (no clutter!) */}
      {!immersiveMode && !isPortraitMobile && (
        <div className="max-w-[1440px] mx-auto w-full mt-3 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 px-1">
          <span>
            {isAdminLoggedIn
              ? 'کلیدهای جهت‌نما یا Space برای جابه‌جایی اسلایدها · کلیک روی اسلاید برای نمایش ابزارها'
              : 'اسلایدها به‌صورت زنده توسط سخنران جابه‌جا می‌شوند · برای نمایش کنترل‌ها روی اسلاید بزنید'}
          </span>
          <button
            type="button"
            onClick={handleToggleFullscreen}
            className="text-xs font-semibold text-[#be123c] dark:text-rose-300 hover:underline cursor-pointer whitespace-nowrap"
          >
            نمایش تمام‌صفحه
          </button>
        </div>
      )}
    </div>
  );
};
