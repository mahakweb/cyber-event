import React, { useEffect, useMemo, useRef, useState } from 'react';
import { api, socket } from '../services/api';
import { EventSettings, TimelineItem, TimelineStatePayload } from '../types';
import { SolarIcon } from '../components/SolarIcon';
import { safeExternalUrl } from '../utils/safeUrl';

interface TimelinePageProps {
  settings: EventSettings | null;
  navigate: (route: string) => void;
}

const INTERNAL_ROUTES = new Set(['home', 'competition', 'draw', 'presentation', 'ticket-search']);

const PERSIAN_DIGITS = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹'];
function toPersianNum(n: number | string): string {
  return String(n).replace(/\d/g, (d) => PERSIAN_DIGITS[Number(d)] || d);
}

/** Build a silky cubic bezier SVG path through an ordered array of points. */
function buildSmoothCurvePath(points: { x: number; y: number }[]): string {
  if (points.length === 0) return '';
  if (points.length === 1) return `M ${points[0].x} ${points[0].y}`;
  if (points.length === 2) {
    const midX = (points[0].x + points[1].x) / 2;
    return `M ${points[0].x} ${points[0].y} C ${midX} ${points[0].y}, ${midX} ${points[1].y}, ${points[1].x} ${points[1].y}`;
  }

  let d = `M ${points[0].x.toFixed(2)} ${points[0].y.toFixed(2)}`;
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[Math.max(0, i - 1)];
    const p1 = points[i];
    const p2 = points[i + 1];
    const p3 = points[Math.min(points.length - 1, i + 2)];

    const cp1x = p1.x + (p2.x - p0.x) / 6;
    const cp1y = p1.y + (p2.y - p0.y) / 6;
    const cp2x = p2.x - (p3.x - p1.x) / 6;
    const cp2y = p2.y - (p3.y - p1.y) / 6;

    d += ` C ${cp1x.toFixed(2)} ${cp1y.toFixed(2)}, ${cp2x.toFixed(2)} ${cp2y.toFixed(2)}, ${p2.x.toFixed(2)} ${p2.y.toFixed(2)}`;
  }
  return d;
}

export const TimelinePage: React.FC<TimelinePageProps> = ({ settings, navigate }) => {
  const [timeline, setTimeline] = useState<TimelineStatePayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [focusedIndex, setFocusedIndex] = useState<number>(0);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const lastAutoScrolledStepRef = useRef<number | null>(null);

  const loadTimeline = async () => {
    try {
      const data = await api.getTimeline();
      setTimeline(data);
    } catch (err) {
      console.error('Error loading timeline:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadTimeline();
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

  const items = timeline?.items || [];
  const currentIndex = timeline?.current_index ?? 0;
  const completedAll = timeline?.completed_all ?? false;
  const active = timeline ? timeline.active === 1 : (settings?.timeline_active ?? 1) === 1;
  const title = timeline?.title || settings?.timeline_title || 'سین جلسه و زمان‌بندی برنامه';
  const subtitle = timeline?.subtitle || settings?.timeline_subtitle || 'برنامه گام‌به‌گام رویداد هفته ملی امنیت سایبری';

  // Canvas geometry tuned for crisp mobile swiping and elegant desktop sweep
  const CANVAS_HEIGHT = 540;
  const WAVE_CENTER_Y = 270;
  const WAVE_AMP = 36;
  const STEP_GAP = 276;
  const EDGE_PAD = 152;
  const ANCHOR_OFFSET = 88;

  const layout = useMemo(() => {
    const count = items.length;
    const innerSpan = Math.max(1, count - 1) * STEP_GAP;
    const totalWidth = Math.max(820, innerSpan + EDGE_PAD * 2);

    // RTL flow inside a deterministic LTR SVG coordinate space:
    // Step 1 starts at the RIGHT anchor and flows smoothly leftward.
    const startX = count === 1 ? totalWidth / 2 + ANCHOR_OFFSET + 40 : totalWidth - EDGE_PAD + ANCHOR_OFFSET;
    const endX = count === 1 ? totalWidth / 2 - ANCHOR_OFFSET - 40 : EDGE_PAD - ANCHOR_OFFSET;

    const getWaveY = (t: number) => WAVE_CENTER_Y - Math.sin(t * Math.PI * 2 * Math.max(0.75, count / 6)) * WAVE_AMP;

    const startAnchor = { x: startX, y: WAVE_CENTER_Y + 6 };
    const endAnchor = { x: endX, y: WAVE_CENTER_Y - 6 };

    const nodes = items.map((item, idx) => {
      const x = count === 1 ? totalWidth / 2 : totalWidth - EDGE_PAD - idx * STEP_GAP;
      const t = count <= 1 ? 0.5 : (idx + 0.5) / count;
      const y = getWaveY(t);
      const isIconTop = idx % 2 === 0;
      const status: 'completed' | 'active' | 'upcoming' =
        completedAll || idx < currentIndex
          ? 'completed'
          : idx === currentIndex
            ? 'active'
            : 'upcoming';

      return { item, idx, x, y, isIconTop, status };
    });

    const fullPoints = [startAnchor, ...nodes.map((n) => ({ x: n.x, y: n.y })), endAnchor];
    const fullPath = buildSmoothCurvePath(fullPoints);

    // Progress ribbon runs from the start anchor through the active node (or end anchor when all done)
    let progressPoints: { x: number; y: number }[] = [];
    if (completedAll) {
      progressPoints = fullPoints;
    } else if (currentIndex >= 0 && nodes.length > 0) {
      const targetIdx = Math.min(currentIndex, nodes.length - 1);
      progressPoints = [startAnchor, ...nodes.slice(0, targetIdx + 1).map((n) => ({ x: n.x, y: n.y }))];
    }
    const progressPath = progressPoints.length >= 2 ? buildSmoothCurvePath(progressPoints) : '';

    return { totalWidth, startAnchor, endAnchor, nodes, fullPath, progressPath };
  }, [items, currentIndex, completedAll]);

  const updateScrollArrows = () => {
    const el = scrollRef.current;
    if (!el) return;
    setCanScrollLeft(el.scrollLeft > 12);
    setCanScrollRight(el.scrollLeft < el.scrollWidth - el.clientWidth - 12);
  };

  const scrollToStep = (idx: number, smooth = true) => {
    const el = scrollRef.current;
    if (!el || layout.nodes.length === 0) return;
    const clampedIdx = Math.max(0, Math.min(layout.nodes.length - 1, idx));
    const node = layout.nodes[clampedIdx];
    const targetLeft = Math.max(0, Math.min(el.scrollWidth - el.clientWidth, node.x - el.clientWidth / 2));
    el.scrollTo({ left: targetLeft, behavior: smooth ? 'smooth' : 'auto' });
    setFocusedIndex(clampedIdx);
  };

  useEffect(() => {
    if (!timeline || layout.nodes.length === 0) return;
    const targetIdx = completedAll
      ? layout.nodes.length - 1
      : currentIndex >= 0
        ? Math.min(currentIndex, layout.nodes.length - 1)
        : 0;

    if (lastAutoScrolledStepRef.current !== currentIndex) {
      const isInitial = lastAutoScrolledStepRef.current === null;
      lastAutoScrolledStepRef.current = currentIndex;
      requestAnimationFrame(() => {
        scrollToStep(targetIdx, !isInitial);
        updateScrollArrows();
      });
    }
  }, [timeline, layout.nodes.length, currentIndex, completedAll]);

  useEffect(() => {
    updateScrollArrows();
    const onResize = () => updateScrollArrows();
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, [layout.totalWidth]);

  const handleActionClick = (item: TimelineItem) => {
    const route = (item.action_route || '').trim();
    if (!route) return;
    if (INTERNAL_ROUTES.has(route)) {
      navigate(route);
      return;
    }
    const safeUrl = safeExternalUrl(route);
    if (safeUrl) {
      const a = document.createElement('a');
      a.href = safeUrl;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      a.click();
    }
  };

  const handleScrollBy = (delta: number) => {
    const el = scrollRef.current;
    if (!el) return;
    el.scrollBy({ left: delta, behavior: 'smooth' });
  };

  const completedCount = completedAll
    ? items.length
    : Math.max(0, Math.min(items.length, currentIndex));
  const progressPercent = items.length === 0
    ? 0
    : completedAll
      ? 100
      : currentIndex < 0
        ? 0
        : Math.round(((currentIndex + 0.5) / items.length) * 100);

  const statusSummary = items.length === 0
    ? 'برنامه‌ای ثبت نشده است'
    : completedAll
      ? `تمامی ${toPersianNum(items.length)} مرحله به پایان رسید`
      : currentIndex < 0
        ? 'در انتظار آغاز برنامه'
        : `مرحله ${toPersianNum(currentIndex + 1)} از ${toPersianNum(items.length)} · در حال برگزاری`;

  if (loading) {
    return (
      <div className="flex-grow flex items-center justify-center py-20" aria-busy="true">
        <div className="w-9 h-9 rounded-full border-2 border-rose-500/25 border-t-rose-500 animate-spin" />
      </div>
    );
  }

  if (!active) {
    return (
      <div className="flex-grow flex items-center justify-center px-4 py-16">
        <div className="max-w-md w-full bg-white/90 dark:bg-[#111629]/90 backdrop-blur-xl rounded-[2rem] border border-slate-200/80 dark:border-white/10 p-8 text-center shadow-[0_24px_60px_-28px_rgba(15,23,42,0.18)]">
          <div className="w-16 h-16 rounded-2xl bg-slate-100 dark:bg-slate-800/80 text-slate-500 dark:text-slate-400 flex items-center justify-center mx-auto mb-5">
            <SolarIcon name="calendar" className="w-8 h-8" />
          </div>
          <h2 className="text-xl font-black text-slate-900 dark:text-white mb-2">سین جلسه غیرفعال است</h2>
          <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
            برنامه زمان‌بندی رویداد در حال حاضر برای نمایش عمومی فعال نیست.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex-grow w-full max-w-[1440px] mx-auto px-3 sm:px-6 lg:px-8 pt-6 sm:pt-10 pb-12 flex flex-col gap-6 sm:gap-8">
      {/* Editorial Header & Live Progress Summary */}
      <section className="flex flex-col md:flex-row md:items-end justify-between gap-4 px-1 sm:px-2">
        <div className="space-y-2 max-w-2xl">
          <p className="text-xs sm:text-[13px] font-semibold text-[#e14974] dark:text-rose-400 tracking-wide">
            برنامه زمان‌بندی زنده رویداد
          </p>
          <h1 className="text-2xl sm:text-4xl font-black text-slate-900 dark:text-white leading-tight [text-wrap:balance]">
            {title}
          </h1>
          {subtitle && (
            <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300 leading-relaxed">
              {subtitle}
            </p>
          )}
        </div>

        {/* Clean Unboxed Status Readout + Subtle Bar */}
        <div className="w-full md:w-72 shrink-0 space-y-2">
          <div className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-300">
            <span className="font-semibold flex items-center gap-1.5">
              {!completedAll && currentIndex >= 0 && items.length > 0 && (
                <span className="w-2 h-2 rounded-full bg-rose-500 animate-pulse" aria-hidden="true" />
              )}
              <span>{statusSummary}</span>
            </span>
            <span className="font-bold text-slate-900 dark:text-white tabular-nums">
              {toPersianNum(completedCount)}/{toPersianNum(items.length)}
            </span>
          </div>
          <div className="h-2 rounded-full bg-slate-200/80 dark:bg-slate-800 overflow-hidden">
            <div
              className="h-full rounded-full bg-gradient-to-l from-[#1e3a8a] via-[#e14974] to-[#f4824f] transition-all duration-700"
              style={{ width: `${progressPercent}%` }}
            />
          </div>
        </div>
      </section>

      {/* Main Flowing S-Wave Canvas Card */}
      {items.length === 0 ? (
        <div className="bg-white/90 dark:bg-[#111629]/90 rounded-[2rem] border border-slate-200/80 dark:border-white/10 p-12 text-center">
          <div className="w-14 h-14 rounded-2xl bg-slate-100 dark:bg-slate-800 text-slate-500 mx-auto mb-4 flex items-center justify-center">
            <SolarIcon name="clock" className="w-7 h-7" />
          </div>
          <p className="text-base font-bold text-slate-800 dark:text-slate-100 mb-1">هنوز مرحله‌ای ثبت نشده است</p>
          <p className="text-sm text-slate-500 dark:text-slate-400">مراحل سین جلسه از طریق پنل مدیریت اضافه می‌شوند.</p>
        </div>
      ) : (
        <section className="relative bg-white/92 dark:bg-[#111629]/90 backdrop-blur-xl rounded-[2rem] sm:rounded-[2.5rem] border border-white dark:border-white/10 shadow-[0_24px_70px_-28px_rgba(15,23,42,0.16)] dark:shadow-[0_28px_80px_-28px_rgba(0,0,0,0.75)] overflow-hidden">
          {/* Subtle decorative corner ribbon inspired by the reference slide */}
          <div
            className="pointer-events-none absolute -top-10 -start-10 w-44 h-44 bg-gradient-to-br from-[#0f1c4d] via-[#1d4ed8]/85 to-transparent rotate-12 opacity-90 dark:opacity-50"
            style={{ clipPath: 'polygon(0 0, 100% 0, 0 100%)' }}
            aria-hidden="true"
          />

          {/* Compact Top Toolbar inside Card: Mobile hint + Scroll Arrows */}
          <div className="relative z-10 flex items-center justify-between gap-3 px-4 sm:px-7 pt-4 sm:pt-5">
            <div className="flex items-center gap-3 text-xs text-slate-500 dark:text-slate-400">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
                <span>انجام‌شده</span>
              </span>
              <span aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-1.5 font-semibold text-[#e14974] dark:text-rose-400">
                <span className="w-2.5 h-2.5 rounded-full bg-[#e14974]" />
                <span>مرحله فعلی</span>
              </span>
              <span aria-hidden="true" className="hidden sm:inline">·</span>
              <span className="hidden sm:inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-slate-300 dark:bg-slate-600" />
                <span>در انتظار</span>
              </span>
            </div>

            <div className="flex items-center gap-1.5" dir="ltr">
              <button
                type="button"
                onClick={() => handleScrollBy(-280)}
                disabled={!canScrollLeft}
                className="min-w-[44px] min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700/80 bg-white/90 dark:bg-slate-900/90 text-slate-700 dark:text-slate-200 flex items-center justify-center transition-all hover:border-rose-300 dark:hover:border-rose-500/50 disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer"
                aria-label="اسکرول به چپ"
                title="مراحل بعدی (چپ)"
              >
                <SolarIcon name="chevron-left" className="w-5 h-5" />
              </button>
              <button
                type="button"
                onClick={() => handleScrollBy(280)}
                disabled={!canScrollRight}
                className="min-w-[44px] min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700/80 bg-white/90 dark:bg-slate-900/90 text-slate-700 dark:text-slate-200 flex items-center justify-center transition-all hover:border-rose-300 dark:hover:border-rose-500/50 disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer"
                aria-label="اسکرول به راست"
                title="مراحل قبلی (راست)"
              >
                <SolarIcon name="chevron-right" className="w-5 h-5" />
              </button>
            </div>
          </div>

          {/* Horizontal Scrollable S-Wave Viewport (LTR coordinate space for crisp RTL flow) */}
          <div
            ref={scrollRef}
            onScroll={updateScrollArrows}
            dir="ltr"
            className="relative overflow-x-auto scroll-smooth pb-6 pt-2 px-2 sm:px-4 scrollbar-thin"
          >
            <div
              className="relative mx-auto select-none"
              style={{ width: `${layout.totalWidth}px`, height: `${CANVAS_HEIGHT}px` }}
            >
              {/* Continuous Flowing S-Wave SVG Ribbon */}
              <svg
                width={layout.totalWidth}
                height={CANVAS_HEIGHT}
                viewBox={`0 0 ${layout.totalWidth} ${CANVAS_HEIGHT}`}
                className="absolute inset-0 pointer-events-none"
                aria-hidden="true"
              >
                <defs>
                  <linearGradient id="cyberWaveProgress" x1="100%" y1="0%" x2="0%" y2="0%">
                    <stop offset="0%" stopColor="#0f1c4d" />
                    <stop offset="48%" stopColor="#2563eb" />
                    <stop offset="82%" stopColor="#e14974" />
                    <stop offset="100%" stopColor="#f4824f" />
                  </linearGradient>
                  <linearGradient id="cyberWaveIdle" x1="100%" y1="0%" x2="0%" y2="0%">
                    <stop offset="0%" stopColor="currentColor" stopOpacity="0.16" />
                    <stop offset="100%" stopColor="currentColor" stopOpacity="0.10" />
                  </linearGradient>
                  <filter id="activeNodeGlow" x="-60%" y="-60%" width="220%" height="220%">
                    <feDropShadow dx="0" dy="0" stdDeviation="6" floodColor="#e14974" floodOpacity="0.55" />
                  </filter>
                </defs>

                {/* Base inactive ribbon */}
                <path
                  d={layout.fullPath}
                  fill="none"
                  stroke="url(#cyberWaveIdle)"
                  className="text-slate-900 dark:text-slate-100"
                  strokeWidth={11}
                  strokeLinecap="round"
                />

                {/* Active / completed gradient ribbon */}
                {layout.progressPath && (
                  <path
                    d={layout.progressPath}
                    fill="none"
                    stroke="url(#cyberWaveProgress)"
                    strokeWidth={12}
                    strokeLinecap="round"
                  />
                )}

                {/* Vertical connector stems matching the reference schedule graphic */}
                {layout.nodes.map(({ item, x, y, isIconTop, status }) => {
                  const stemEndY = isIconTop ? y - 92 : y + 92;
                  const stemColor =
                    status === 'active'
                      ? '#e14974'
                      : status === 'completed'
                        ? '#10b981'
                        : '#94a3b8';
                  return (
                    <line
                      key={`stem-${item.id}`}
                      x1={x}
                      y1={y}
                      x2={x}
                      y2={stemEndY}
                      stroke={stemColor}
                      strokeWidth={status === 'active' ? 2.8 : 2}
                      strokeOpacity={status === 'upcoming' ? 0.55 : 0.9}
                    />
                  );
                })}

                {/* Start anchor circle (Right side for RTL Persian reading order) */}
                <circle
                  cx={layout.startAnchor.x}
                  cy={layout.startAnchor.y}
                  r={22}
                  className="fill-[#0c1640] dark:fill-blue-950 stroke-white dark:stroke-slate-800"
                  strokeWidth={4}
                />
                <text
                  x={layout.startAnchor.x}
                  y={layout.startAnchor.y + 4}
                  textAnchor="middle"
                  className="fill-white text-[10px] font-bold"
                >
                  شروع
                </text>

                {/* End anchor circle (Left side for RTL Persian reading order) */}
                <circle
                  cx={layout.endAnchor.x}
                  cy={layout.endAnchor.y}
                  r={22}
                  className={
                    completedAll
                      ? 'fill-emerald-500 stroke-white dark:stroke-slate-900'
                      : 'fill-[#3b82f6] dark:fill-indigo-500 stroke-white dark:stroke-slate-900'
                  }
                  strokeWidth={4}
                />
                <text
                  x={layout.endAnchor.x}
                  y={layout.endAnchor.y + 4}
                  textAnchor="middle"
                  className="fill-white text-[10px] font-bold"
                >
                  پایان
                </text>
              </svg>

              {/* Interactive Step Nodes, Alternating Icon Medallions & RTL Cards */}
              {layout.nodes.map(({ item, idx, x, y, isIconTop, status }) => {
                const isCompleted = status === 'completed';
                const isActive = status === 'active';
                const iconCenterY = isIconTop ? y - 122 : y + 122;
                const cardAnchorStyle: React.CSSProperties = isIconTop
                  ? { left: `${x}px`, top: `${y + 30}px`, width: '246px' }
                  : { left: `${x}px`, top: `${y - 30}px`, width: '246px', transform: 'translate(-50%, -100%)' };
                const safeExtUrl = !INTERNAL_ROUTES.has(item.action_route) ? safeExternalUrl(item.action_route) : '';
                const hasAction = Boolean(item.action_label?.trim() && (INTERNAL_ROUTES.has(item.action_route) && item.action_route || safeExtUrl));

                return (
                  <React.Fragment key={item.id}>
                    {/* Node directly on the S-wave */}
                    <button
                      type="button"
                      onClick={() => scrollToStep(idx)}
                      style={{ left: `${x}px`, top: `${y}px` }}
                      className={`absolute -translate-x-1/2 -translate-y-1/2 rounded-full flex items-center justify-center transition-all duration-300 cursor-pointer focus:outline-none focus-visible:ring-4 focus-visible:ring-rose-500/40 ${
                        isActive
                          ? 'w-10 h-10 bg-gradient-to-br from-[#e14974] to-[#f4824f] text-white ring-4 ring-rose-200 dark:ring-rose-500/35 shadow-[0_0_24px_rgba(225,73,116,0.6)] z-20'
                          : isCompleted
                            ? 'w-8 h-8 bg-emerald-500 text-white ring-4 ring-white dark:ring-[#111629] shadow-md z-10'
                            : 'w-6 h-6 bg-slate-300 dark:bg-slate-600 ring-4 ring-white dark:ring-[#111629] z-10'
                      }`}
                      aria-label={`مرحله ${toPersianNum(idx + 1)}: ${item.title}`}
                    >
                      {isCompleted && <SolarIcon name="check" className="w-4 h-4" />}
                      {isActive && (
                        <>
                          <span className="absolute inset-0 rounded-full bg-rose-400/50 animate-ping" aria-hidden="true" />
                          <span className="relative text-xs font-black tabular-nums">{toPersianNum(idx + 1)}</span>
                        </>
                      )}
                    </button>

                    {/* Alternating Circular Icon Medallion */}
                    <div
                      style={{ left: `${x}px`, top: `${iconCenterY}px` }}
                      className={`absolute -translate-x-1/2 -translate-y-1/2 w-[62px] h-[62px] rounded-full flex items-center justify-center transition-all duration-300 ${
                        isActive
                          ? 'bg-gradient-to-br from-[#e14974] via-[#f0606b] to-[#f4824f] text-white shadow-[0_14px_30px_-8px_rgba(225,73,116,0.65)] scale-110 ring-4 ring-rose-100 dark:ring-rose-500/25 z-20'
                          : isCompleted
                            ? 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-2 border-emerald-500 shadow-sm z-10'
                            : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-2 border-[#0f1c4d]/75 dark:border-slate-500 shadow-sm z-10'
                      }`}
                    >
                      <SolarIcon name={item.icon || 'clock'} className="w-7 h-7" />
                      {isCompleted && (
                        <span
                          className="absolute -bottom-1 -end-1 w-6 h-6 rounded-full bg-emerald-500 text-white border-2 border-white dark:border-[#111629] flex items-center justify-center shadow"
                          aria-label="تکمیل‌شده"
                        >
                          <SolarIcon name="check" className="w-3.5 h-3.5" />
                        </span>
                      )}
                    </div>

                    {/* Alternating RTL Step Content Card */}
                    <div
                      dir="rtl"
                      style={cardAnchorStyle}
                      className={`absolute ${isIconTop ? '-translate-x-1/2' : ''} rounded-2xl p-3.5 text-center transition-all duration-300 ${
                        isActive
                          ? 'bg-white dark:bg-[#19213e] border-2 border-[#e14974] dark:border-rose-400 shadow-[0_18px_40px_-14px_rgba(225,73,116,0.35)] z-20'
                          : isCompleted
                            ? 'bg-white/75 dark:bg-slate-900/55 border border-emerald-200/90 dark:border-emerald-500/30 z-10'
                            : 'bg-transparent border border-transparent z-10'
                      }`}
                    >
                      {/* Unboxed Metadata Row */}
                      <div className="flex items-center justify-center gap-1.5 text-[11px] mb-1">
                        <span className="font-bold tabular-nums text-slate-500 dark:text-slate-400">
                          {toPersianNum(String(idx + 1).padStart(2, '0'))}
                        </span>
                        {item.time_label && (
                          <>
                            <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">·</span>
                            <span
                              className={`font-semibold tabular-nums ${
                                isActive
                                  ? 'text-[#e14974] dark:text-rose-400'
                                  : isCompleted
                                    ? 'text-emerald-700 dark:text-emerald-400'
                                    : 'text-slate-500 dark:text-slate-400'
                              }`}
                            >
                              {item.time_label}
                            </span>
                          </>
                        )}
                        {isActive && (
                          <>
                            <span aria-hidden="true" className="text-rose-300 dark:text-rose-600">·</span>
                            <span className="font-extrabold text-[#e14974] dark:text-rose-400">
                              در حال اجرا
                            </span>
                          </>
                        )}
                        {isCompleted && (
                          <>
                            <span aria-hidden="true" className="text-emerald-300 dark:text-emerald-700">·</span>
                            <span className="font-bold text-emerald-600 dark:text-emerald-400">
                              انجام شد
                            </span>
                          </>
                        )}
                      </div>

                      <h3
                        className={`leading-snug mb-1 [text-wrap:balance] ${
                          isActive
                            ? 'text-[15px] font-black text-slate-900 dark:text-white'
                            : isCompleted
                              ? 'text-sm font-bold text-slate-800 dark:text-slate-200'
                              : 'text-sm font-bold text-slate-700 dark:text-slate-300'
                        }`}
                      >
                        {item.title}
                      </h3>

                      {item.description && (
                        <p className="text-[12px] text-slate-600 dark:text-slate-400 leading-relaxed line-clamp-3">
                          {item.description}
                        </p>
                      )}

                      {item.speaker && (
                        <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400 mt-1.5 truncate">
                          {item.speaker}
                        </p>
                      )}

                      {hasAction && (
                        <button
                          type="button"
                          onClick={() => handleActionClick(item)}
                          className={`mt-2.5 w-full min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-all cursor-pointer whitespace-nowrap ${
                            isActive
                              ? 'bg-gradient-to-l from-[#e14974] via-[#f0606b] to-[#f4824f] text-white shadow-[0_8px_20px_-6px_rgba(225,73,116,0.65)] hover:shadow-[0_12px_24px_-6px_rgba(225,73,116,0.8)] hover:-translate-y-0.5'
                              : isCompleted
                                ? 'bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30'
                                : 'bg-slate-100 hover:bg-slate-200/80 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 border border-slate-200 dark:border-slate-700'
                          }`}
                        >
                          <span>{item.action_label}</span>
                          <SolarIcon name="arrow-left" className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </React.Fragment>
                );
              })}
            </div>
          </div>

          {/* Mobile swipe hint */}
          <div className="sm:hidden text-center text-[11px] text-slate-500 dark:text-slate-400 pb-4 px-4">
            برای مشاهده سایر مراحل، به چپ یا راست اسکرول کنید
          </div>
        </section>
      )}

      {/* Thumb-Friendly Quick Jump Strip (Scrolls wave smoothly — read-only) */}
      {items.length > 0 && (
        <nav
          aria-label="پرش سریع به مراحل"
          className="flex overflow-x-auto gap-2 pb-1 px-1 scrollbar-none"
        >
          {items.map((item, idx) => {
            const isCompleted = completedAll || idx < currentIndex;
            const isActive = !completedAll && idx === currentIndex;
            const isFocused = focusedIndex === idx;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => scrollToStep(idx)}
                className={`min-h-[44px] px-4 rounded-xl text-xs whitespace-nowrap shrink-0 flex items-center gap-2 transition-all cursor-pointer border ${
                  isActive
                    ? 'bg-gradient-to-l from-[#e14974] to-[#f4824f] text-white border-transparent font-bold shadow-[0_8px_20px_-8px_rgba(225,73,116,0.65)]'
                    : isCompleted
                      ? 'bg-emerald-50/90 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-500/30 font-semibold'
                      : isFocused
                        ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white border-slate-300 dark:border-slate-600 font-semibold'
                        : 'bg-white/70 dark:bg-slate-900/60 text-slate-600 dark:text-slate-400 border-slate-200/80 dark:border-white/10 font-medium hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {isCompleted ? (
                  <SolarIcon name="check" className="w-3.5 h-3.5" />
                ) : (
                  <span className="tabular-nums font-bold">{toPersianNum(idx + 1)}</span>
                )}
                <span>{item.title}</span>
              </button>
            );
          })}
        </nav>
      )}
    </div>
  );
};
