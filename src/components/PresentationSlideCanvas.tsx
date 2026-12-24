import React from 'react';
import { motion, AnimatePresence, useReducedMotion } from 'motion/react';
import {
  PresentationSlide,
  PresentationSlideItem,
  PRESENTATION_CHAPTERS,
  SlideAccent,
} from '../data/defaultSlides';
import { SolarIcon } from './SolarIcon';
import { safeImageUrl } from '../utils/safeUrl';

export const CANVAS_W = 1920;
export const CANVAS_H = 1080;

const ACCENT_MAP: Record<
  SlideAccent,
  {
    bg: string;
    softBg: string;
    darkSoftBg: string;
    text: string;
    darkText: string;
    border: string;
    bar: string;
    grad: string;
  }
> = {
  rose: {
    bg: 'bg-[#e14974]',
    softBg: 'bg-rose-50',
    darkSoftBg: 'bg-rose-500/15',
    text: 'text-[#be123c]',
    darkText: 'text-rose-300',
    border: 'border-rose-200/80',
    bar: 'bg-gradient-to-l from-[#e14974] to-[#f4824f]',
    grad: 'from-[#e14974] via-[#f0606b] to-[#f4824f]',
  },
  indigo: {
    bg: 'bg-[#3544a3]',
    softBg: 'bg-indigo-50',
    darkSoftBg: 'bg-indigo-500/18',
    text: 'text-[#28358a]',
    darkText: 'text-indigo-200',
    border: 'border-indigo-200/80',
    bar: 'bg-gradient-to-l from-[#28358a] to-[#5a6be0]',
    grad: 'from-[#28358a] to-[#4f62d6]',
  },
  amber: {
    bg: 'bg-[#d97706]',
    softBg: 'bg-amber-50',
    darkSoftBg: 'bg-amber-500/15',
    text: 'text-[#b45309]',
    darkText: 'text-amber-300',
    border: 'border-amber-200/80',
    bar: 'bg-gradient-to-l from-[#d97706] to-[#f4824f]',
    grad: 'from-[#d97706] to-[#f59e0b]',
  },
  emerald: {
    bg: 'bg-[#047857]',
    softBg: 'bg-emerald-50',
    darkSoftBg: 'bg-emerald-500/15',
    text: 'text-[#047857]',
    darkText: 'text-emerald-300',
    border: 'border-emerald-200/80',
    bar: 'bg-gradient-to-l from-[#047857] to-[#10b981]',
    grad: 'from-[#047857] to-[#10b981]',
  },
  slate: {
    bg: 'bg-slate-600',
    softBg: 'bg-slate-100',
    darkSoftBg: 'bg-white/10',
    text: 'text-slate-700',
    darkText: 'text-slate-200',
    border: 'border-slate-200',
    bar: 'bg-gradient-to-l from-slate-700 to-slate-500',
    grad: 'from-slate-700 to-slate-500',
  },
};

function getAccent(accent?: SlideAccent) {
  return ACCENT_MAP[accent || 'rose'] || ACCENT_MAP.rose;
}

interface PresentationSlideCanvasProps {
  slide: PresentationSlide;
  allSlides: PresentationSlide[];
  slideIndex: number;
  direction?: number;
  isPresenter?: boolean;
  onJumpToSlide?: (index: number) => void;
  eventTitle?: string;
}

export const PresentationSlideCanvas: React.FC<PresentationSlideCanvasProps> = ({
  slide,
  allSlides,
  slideIndex,
  direction = 1,
  isPresenter = false,
  onJumpToSlide,
  eventTitle = 'هفته ملی امنیت سایبری ۱۴۰۵',
}) => {
  const prefersReduced = useReducedMotion();
  const isDark = slide.theme === 'dark';
  const showChapterRail = slide.layout !== 'cover_bismillah' && slide.layout !== 'closing';
  const totalSlides = Math.max(1, allSlides.length);
  const progressPct = ((slideIndex + 1) / totalSlides) * 100;

  // Derive chapter list dynamically from actual slides (falls back to default chapters)
  const chapterMap = new Map<number, { index: number; title: string; firstSlideIndex: number; icon: string }>();
  allSlides.forEach((s, idx) => {
    if (!chapterMap.has(s.chapter_index)) {
      const def = PRESENTATION_CHAPTERS.find((c) => c.index === s.chapter_index);
      chapterMap.set(s.chapter_index, {
        index: s.chapter_index,
        title: s.chapter || def?.title || `فصل ${s.chapter_index}`,
        firstSlideIndex: idx,
        icon: def?.icon || s.icon || 'shield',
      });
    }
  });
  const chapters = Array.from(chapterMap.values()).sort((a, b) => a.index - b.index);

  const slideVariants = {
    enter: (dir: number) =>
      prefersReduced
        ? { opacity: 0 }
        : {
            opacity: 0,
            x: dir >= 0 ? -56 : 56,
            scale: 0.985,
            filter: 'blur(6px)',
          },
    center: {
      opacity: 1,
      x: 0,
      scale: 1,
      filter: 'blur(0px)',
    },
    exit: (dir: number) =>
      prefersReduced
        ? { opacity: 0 }
        : {
            opacity: 0,
            x: dir >= 0 ? 56 : -56,
            scale: 0.99,
            filter: 'blur(5px)',
          },
  };

  const renderSlideHeader = () => (
    <div className="mb-10 shrink-0">
      <div className="flex items-center justify-between gap-6 mb-4">
        <div className="flex items-center gap-4">
          {slide.kicker && (
            <span
              className={`text-[21px] font-semibold tracking-tight ${
                isDark ? 'text-rose-300' : 'text-[#be123c]'
              }`}
            >
              {slide.kicker}
            </span>
          )}
        </div>
        <div
          className={`flex items-center gap-3 text-[20px] tabular-nums font-semibold ${
            isDark ? 'text-slate-300' : 'text-slate-500'
          }`}
        >
          <span>{String(slideIndex + 1).padStart(2, '0')}</span>
          <span className="opacity-40">/</span>
          <span className="opacity-65">{String(totalSlides).padStart(2, '0')}</span>
        </div>
      </div>
      <div className="flex items-center gap-5">
        {slide.icon && (
          <div
            className={`w-[66px] h-[66px] rounded-[20px] flex items-center justify-center shrink-0 ${
              isDark
                ? 'bg-gradient-to-br from-rose-500/25 to-orange-400/20 text-rose-200 border border-white/10'
                : 'bg-gradient-to-br from-[#e14974]/12 to-[#f4824f]/15 text-[#e14974] border border-rose-200/70'
            }`}
          >
            <SolarIcon name={slide.icon} className="w-8 h-8" />
          </div>
        )}
        <div className="min-w-0">
          <h1
            className={`text-[48px] leading-[1.22] font-black tracking-tight [text-wrap:balance] ${
              isDark ? 'text-white' : 'text-[#12172b]'
            }`}
          >
            {slide.title}
          </h1>
          {slide.subtitle && (
            <p
              className={`mt-2.5 text-[24px] leading-[1.5] font-medium max-w-[1260px] ${
                isDark ? 'text-slate-300' : 'text-slate-600'
              }`}
            >
              {slide.subtitle}
            </p>
          )}
        </div>
      </div>
    </div>
  );

  const renderQuoteBanner = () => {
    if (!slide.quote) return null;
    return (
      <div
        className={`mt-auto pt-6 shrink-0 flex items-center gap-5 rounded-[22px] px-8 py-5 ${
          isDark
            ? 'bg-white/[0.06] border border-white/12 text-slate-100'
            : 'bg-[#12172b] text-white'
        }`}
      >
        <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-[#e14974] to-[#f4824f] flex items-center justify-center shrink-0 text-white">
          <SolarIcon name="sparkles" className="w-6 h-6" />
        </div>
        <p className="text-[24px] font-bold leading-[1.45] flex-1">{slide.quote}</p>
      </div>
    );
  };

  const renderFooter = () => (
    <div
      className={`mt-5 pt-4 border-t flex items-center justify-between text-[18px] shrink-0 ${
        isDark ? 'border-white/10 text-slate-400' : 'border-slate-200/90 text-slate-500'
      }`}
    >
      <span className="truncate max-w-[1100px]">{slide.footer_note || eventTitle}</span>
      <span className="font-semibold shrink-0">{eventTitle}</span>
    </div>
  );

  const renderImageFrame = (imgUrl: string, alt: string, className = '') => {
    const safeUrl = safeImageUrl(imgUrl);
    if (!safeUrl) {
      return (
        <div
          className={`flex flex-col items-center justify-center rounded-[28px] ${
            isDark
              ? 'bg-gradient-to-br from-indigo-950 via-[#191e3a] to-rose-950/70 border border-white/10 text-rose-200'
              : 'bg-gradient-to-br from-rose-50 via-white to-indigo-50 border border-slate-200/80 text-[#e14974]'
          } ${className}`}
        >
          <SolarIcon name={slide.icon || 'shield'} className="w-24 h-24 opacity-80 mb-4" />
          <span className="text-[24px] font-bold opacity-80">{slide.chapter}</span>
        </div>
      );
    }
    return (
      <div
        className={`relative overflow-hidden rounded-[28px] ${
          isDark ? 'border border-white/12 bg-[#0c1020]' : 'border border-slate-200/80 bg-white shadow-[0_24px_60px_-28px_rgba(18,23,43,0.28)]'
        } ${className}`}
      >
        <img
          src={safeUrl}
          alt={alt}
          referrerPolicy="no-referrer"
          className="w-full h-full object-cover"
          draggable={false}
        />
      </div>
    );
  };

  // ---------------- Layout Renderers ----------------

  const renderCoverBismillah = () => {
    const bgUrl = safeImageUrl(slide.image_url);
    return (
      <div className="relative w-full h-full bg-[#0d1226] text-white overflow-hidden flex flex-col justify-between p-[88px]">
        {bgUrl && (
          <img
            src={bgUrl}
            alt={slide.title}
            referrerPolicy="no-referrer"
            className="absolute inset-0 w-full h-full object-cover opacity-90"
            draggable={false}
          />
        )}
        <div
          className="absolute inset-0"
          style={{
            background:
              'linear-gradient(270deg, rgba(13,18,38,0.92) 0%, rgba(13,18,38,0.78) 54%, rgba(13,18,38,0.34) 100%)',
          }}
        />
        {/* Decorative crisp coral line accent */}
        <div className="relative z-10 flex items-center justify-between">
          <div className="flex items-center gap-4 text-[24px] font-semibold text-rose-200">
            <span className="w-12 h-[3px] rounded-full bg-gradient-to-l from-[#e14974] to-[#f4824f]" />
            <span>{slide.kicker || eventTitle}</span>
          </div>
          <div className="w-16 h-16 rounded-2xl bg-white/10 border border-white/15 backdrop-blur-md flex items-center justify-center text-rose-300">
            <SolarIcon name={slide.icon || 'shield'} className="w-9 h-9" />
          </div>
        </div>

        <div className="relative z-10 max-w-[1160px] my-auto">
          {slide.quote && (
            <div className="text-[40px] font-bold text-[#f7b267] mb-7 tracking-wide leading-relaxed">
              {slide.quote}
            </div>
          )}
          <h1 className="text-[76px] leading-[1.2] font-black text-white [text-wrap:balance] mb-7">
            {slide.title}
          </h1>
          {slide.subtitle && (
            <p className="text-[31px] leading-[1.6] text-slate-200 font-medium max-w-[1000px]">
              {slide.subtitle}
            </p>
          )}
        </div>

        <div className="relative z-10 flex items-end justify-between gap-8 pt-8 border-t border-white/15">
          <div className="flex items-center gap-14">
            {slide.items.slice(0, 4).map((item, idx) => (
              <div key={item.id} className="flex items-center gap-5">
                {idx > 0 && <div className="w-[1px] h-14 bg-white/20" />}
                <div>
                  <div className="text-[38px] font-black text-white tabular-nums leading-none mb-2">
                    {item.badge}
                  </div>
                  <div className="text-[20px] font-bold text-rose-200">{item.title}</div>
                  {item.description && (
                    <div className="text-[17px] text-slate-300/90 mt-0.5">{item.description}</div>
                  )}
                </div>
              </div>
            ))}
          </div>
          {slide.footer_note && (
            <p className="text-[20px] text-slate-300 max-w-[460px] text-left leading-relaxed">
              {slide.footer_note}
            </p>
          )}
        </div>
      </div>
    );
  };

  const renderTocGrid = () => (
    <div className="flex-1 flex flex-col min-h-0">
      {renderSlideHeader()}
      <div className="grid grid-cols-5 gap-6 my-auto">
        {slide.items.slice(0, 5).map((item, idx) => {
          const ac = getAccent(item.accent);
          const targetSlideIdx = allSlides.findIndex((s) => s.chapter_index === idx + 1 && s.layout !== 'cover_bismillah' && s.layout !== 'toc_grid');
          const clickable = isPresenter && targetSlideIdx >= 0 && onJumpToSlide;
          return (
            <button
              key={item.id}
              type="button"
              disabled={!clickable}
              onClick={() => clickable && onJumpToSlide(targetSlideIdx)}
              className={`group text-start flex flex-col h-[470px] rounded-[28px] overflow-hidden border transition-all ${
                isDark
                  ? 'bg-[#171d36] border-white/10 text-white'
                  : 'bg-white border-slate-200/80 text-[#12172b] shadow-[0_18px_46px_-26px_rgba(18,23,43,0.18)]'
              } ${clickable ? 'cursor-pointer hover:-translate-y-2 hover:shadow-xl' : 'cursor-default'}`}
            >
              <div className={`h-3 w-full ${ac.bar}`} />
              <div className="p-7 flex flex-col flex-1">
                <div className="flex items-center justify-between mb-8">
                  <span className={`text-[44px] font-black tabular-nums leading-none ${isDark ? ac.darkText : ac.text}`}>
                    {item.badge || String(idx + 1).padStart(2, '0')}
                  </span>
                  <div className={`w-14 h-14 rounded-2xl flex items-center justify-center ${isDark ? ac.darkSoftBg : ac.softBg} ${isDark ? ac.darkText : ac.text}`}>
                    <SolarIcon name={item.icon || 'shield'} className="w-7 h-7" />
                  </div>
                </div>
                <h3 className="text-[28px] font-black leading-[1.35] mb-4">{item.title}</h3>
                <p className={`text-[20px] leading-[1.6] ${isDark ? 'text-slate-300' : 'text-slate-600'}`}>
                  {item.description}
                </p>
                <div className="mt-auto pt-6 flex items-center justify-between text-[18px] font-semibold opacity-70">
                  <span>فصل {idx + 1}</span>
                  {clickable && (
                    <SolarIcon name="arrow-left" className="w-5 h-5 transition-transform group-hover:-translate-x-1" />
                  )}
                </div>
              </div>
            </button>
          );
        })}
      </div>
      {renderQuoteBanner()}
      {renderFooter()}
    </div>
  );

  const renderHeroSplit = () => (
    <div className="flex-1 flex flex-col min-h-0">
      {renderSlideHeader()}
      <div className="grid grid-cols-12 gap-8 flex-1 min-h-0 items-stretch my-2">
        <div className="col-span-5 flex flex-col min-h-0">
          {renderImageFrame(slide.image_url, slide.title, 'flex-1 min-h-0')}
        </div>
        <div className="col-span-7 grid grid-cols-2 gap-6 content-stretch">
          {slide.items.slice(0, 4).map((item, idx) => {
            const ac = getAccent(item.accent);
            return (
              <motion.div
                key={item.id}
                initial={prefersReduced ? undefined : { opacity: 0, y: 18 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.08 + idx * 0.06, duration: 0.38 }}
                className={`rounded-[26px] p-8 flex flex-col justify-between border ${
                  isDark
                    ? 'bg-white/[0.06] border-white/12 text-white'
                    : 'bg-white border-slate-200/80 text-[#12172b]'
                }`}
              >
                <div className="flex items-center justify-between mb-4">
                  <div className={`w-14 h-14 rounded-2xl flex items-center justify-center ${isDark ? ac.darkSoftBg : ac.softBg} ${isDark ? ac.darkText : ac.text}`}>
                    <SolarIcon name={item.icon || 'alert-circle'} className="w-7 h-7" />
                  </div>
                  <span className={`text-[32px] font-black tabular-nums ${isDark ? ac.darkText : ac.text}`}>
                    {item.badge || idx + 1}
                  </span>
                </div>
                <div>
                  <h3 className="text-[28px] font-black mb-2.5 leading-[1.3]">{item.title}</h3>
                  <p className={`text-[21px] leading-[1.58] ${isDark ? 'text-slate-300' : 'text-slate-600'}`}>
                    {item.description}
                  </p>
                </div>
              </motion.div>
            );
          })}
        </div>
      </div>
      {renderQuoteBanner()}
      {renderFooter()}
    </div>
  );

  const renderCompareSplit = () => {
    const rightItems = slide.items.filter((i) => i.group === 'right');
    const leftItems = slide.items.filter((i) => i.group !== 'right');
    const rightLabel = rightItems[0]?.badge || 'رویکرد سنتی';
    const leftLabel = leftItems[0]?.badge || 'نگاه درست امروز';
    const hasImage = Boolean(safeImageUrl(slide.image_url));

    return (
      <div className="flex-1 flex flex-col min-h-0">
        {renderSlideHeader()}
        <div className={`grid gap-7 flex-1 min-h-0 items-stretch ${hasImage ? 'grid-cols-12' : 'grid-cols-2'}`}>
          {/* Right group */}
          <div
            className={`${hasImage ? 'col-span-4' : ''} rounded-[28px] p-8 flex flex-col border ${
              isDark
                ? 'bg-white/[0.05] border-white/12'
                : 'bg-slate-100/85 border-slate-200/90'
            }`}
          >
            <div className="flex items-center justify-between pb-5 mb-6 border-b border-current/10">
              <h2 className={`text-[30px] font-black ${isDark ? 'text-rose-300' : 'text-slate-700'}`}>
                {rightLabel}
              </h2>
              <SolarIcon name={isDark ? 'alert-circle' : 'clock'} className={`w-8 h-8 ${isDark ? 'text-rose-300' : 'text-slate-500'}`} />
            </div>
            <div className="space-y-6 flex-1 flex flex-col justify-center">
              {rightItems.map((item) => (
                <div key={item.id} className="flex items-start gap-5">
                  <div className={`w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 ${isDark ? 'bg-rose-500/20 text-rose-200' : 'bg-white text-slate-600 border border-slate-200'}`}>
                    <SolarIcon name={item.icon || 'alert-circle'} className="w-6 h-6" />
                  </div>
                  <div>
                    <h3 className={`text-[25px] font-bold mb-1.5 ${isDark ? 'text-white' : 'text-slate-900'}`}>{item.title}</h3>
                    <p className={`text-[20px] leading-[1.55] ${isDark ? 'text-slate-300' : 'text-slate-600'}`}>{item.description}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {hasImage && (
            <div className="col-span-4 flex flex-col min-h-0">
              {renderImageFrame(slide.image_url, slide.title, 'flex-1 min-h-0')}
            </div>
          )}

          {/* Left group */}
          <div
            className={`${hasImage ? 'col-span-4' : ''} rounded-[28px] p-8 flex flex-col border ${
              isDark
                ? 'bg-gradient-to-br from-emerald-500/12 to-indigo-500/15 border-emerald-300/25'
                : 'bg-white border-rose-200/80 shadow-[0_20px_50px_-28px_rgba(225,73,116,0.28)]'
            }`}
          >
            <div className="flex items-center justify-between pb-5 mb-6 border-b border-current/10">
              <h2 className={`text-[30px] font-black ${isDark ? 'text-emerald-300' : 'text-[#be123c]'}`}>
                {leftLabel}
              </h2>
              <SolarIcon name="shield" className={`w-8 h-8 ${isDark ? 'text-emerald-300' : 'text-[#e14974]'}`} />
            </div>
            <div className="space-y-6 flex-1 flex flex-col justify-center">
              {leftItems.map((item) => {
                const ac = getAccent(item.accent);
                return (
                  <div key={item.id} className="flex items-start gap-5">
                    <div className={`w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 ${isDark ? ac.darkSoftBg : ac.softBg} ${isDark ? ac.darkText : ac.text}`}>
                      <SolarIcon name={item.icon || 'check-circle'} className="w-6 h-6" />
                    </div>
                    <div>
                      <h3 className={`text-[25px] font-bold mb-1.5 ${isDark ? 'text-white' : 'text-[#12172b]'}`}>{item.title}</h3>
                      <p className={`text-[20px] leading-[1.55] ${isDark ? 'text-slate-200' : 'text-slate-600'}`}>{item.description}</p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
        {renderQuoteBanner()}
        {renderFooter()}
      </div>
    );
  };

  const renderImagePillars = () => (
    <div className="flex-1 flex flex-col min-h-0">
      {renderSlideHeader()}
      <div className="grid grid-cols-12 gap-9 flex-1 min-h-0 items-stretch my-2">
        <div className="col-span-6 flex flex-col min-h-0">
          {renderImageFrame(slide.image_url, slide.title, 'flex-1 min-h-0')}
        </div>
        <div className="col-span-6 flex flex-col justify-center gap-6">
          {slide.items.slice(0, 4).map((item, idx) => {
            const ac = getAccent(item.accent);
            return (
              <motion.div
                key={item.id}
                initial={prefersReduced ? undefined : { opacity: 0, x: -20 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: 0.08 + idx * 0.07, duration: 0.36 }}
                className={`rounded-[26px] p-7 flex items-center gap-6 border ${
                  isDark
                    ? 'bg-white/[0.06] border-white/12 text-white'
                    : 'bg-white border-slate-200/80 text-[#12172b] shadow-[0_14px_34px_-22px_rgba(18,23,43,0.16)]'
                }`}
              >
                <div className={`w-[104px] h-[96px] rounded-[22px] shrink-0 flex flex-col items-center justify-center ${isDark ? ac.darkSoftBg : ac.softBg} ${isDark ? ac.darkText : ac.text}`}>
                  {item.badge && item.badge.length <= 5 ? (
                    <span className="text-[30px] font-black tabular-nums leading-none">{item.badge}</span>
                  ) : (
                    <SolarIcon name={item.icon || 'shield'} className="w-10 h-10" />
                  )}
                  {item.badge && item.badge.length > 5 && (
                    <span className="text-[14px] font-bold mt-1.5">{item.badge}</span>
                  )}
                </div>
                <div className="min-w-0">
                  <h3 className="text-[28px] font-black leading-[1.3] mb-2">{item.title}</h3>
                  <p className={`text-[21px] leading-[1.55] ${isDark ? 'text-slate-300' : 'text-slate-600'}`}>
                    {item.description}
                  </p>
                </div>
              </motion.div>
            );
          })}
        </div>
      </div>
      {renderQuoteBanner()}
      {renderFooter()}
    </div>
  );

  const renderStepsHorizontal = () => {
    const items = slide.items.slice(0, 4);
    return (
      <div className="flex-1 flex flex-col min-h-0">
        {renderSlideHeader()}
        <div className="flex items-stretch justify-between gap-5 my-auto">
          {items.map((item, idx) => {
            const ac = getAccent(item.accent);
            return (
              <React.Fragment key={item.id}>
                <motion.div
                  initial={prefersReduced ? undefined : { opacity: 0, y: 24 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.08 + idx * 0.09, duration: 0.4 }}
                  className={`flex-1 rounded-[30px] overflow-hidden border flex flex-col ${
                    isDark
                      ? 'bg-white/[0.06] border-white/12 text-white'
                      : 'bg-white border-slate-200/80 text-[#12172b] shadow-[0_20px_50px_-28px_rgba(18,23,43,0.2)]'
                  }`}
                >
                  <div className={`px-8 py-6 text-white bg-gradient-to-l ${ac.grad} flex items-center justify-between`}>
                    <span className="text-[22px] font-bold opacity-95">{item.badge || `گام ${idx + 1}`}</span>
                    <div className="w-12 h-12 rounded-2xl bg-white/20 flex items-center justify-center">
                      <SolarIcon name={item.icon || 'check-circle'} className="w-7 h-7 text-white" />
                    </div>
                  </div>
                  <div className="p-9 flex-1 flex flex-col justify-center">
                    <h3 className="text-[36px] font-black mb-5 leading-[1.28]">{item.title}</h3>
                    <p className={`text-[24px] leading-[1.65] ${isDark ? 'text-slate-200' : 'text-slate-600'}`}>
                      {item.description}
                    </p>
                  </div>
                </motion.div>
                {idx < items.length - 1 && (
                  <div className="flex items-center justify-center shrink-0">
                    <div
                      className={`w-14 h-14 rounded-full flex items-center justify-center ${
                        isDark ? 'bg-white/10 text-rose-300' : 'bg-[#12172b] text-white'
                      }`}
                    >
                      <SolarIcon name="chevron-left" className="w-8 h-8" />
                    </div>
                  </div>
                )}
              </React.Fragment>
            );
          })}
        </div>
        {renderQuoteBanner()}
        {renderFooter()}
      </div>
    );
  };

  const renderCardsGrid = () => {
    const count = slide.items.length;
    const colsClass = count <= 4 ? 'grid-cols-2' : 'grid-cols-3';
    return (
      <div className="flex-1 flex flex-col min-h-0">
        {renderSlideHeader()}
        <div className={`grid ${colsClass} gap-6 my-auto`}>
          {slide.items.slice(0, 6).map((item, idx) => {
            const ac = getAccent(item.accent);
            return (
              <motion.div
                key={item.id}
                initial={prefersReduced ? undefined : { opacity: 0, scale: 0.96 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ delay: 0.05 + idx * 0.05, duration: 0.34 }}
                className={`rounded-[26px] overflow-hidden border flex flex-col ${
                  isDark
                    ? 'bg-white/[0.06] border-white/12 text-white'
                    : 'bg-white border-slate-200/85 text-[#12172b] shadow-[0_14px_38px_-24px_rgba(18,23,43,0.18)]'
                }`}
              >
                <div className={`h-2.5 w-full ${ac.bar}`} />
                <div className={`${count <= 4 ? 'p-8' : 'p-7'} flex items-start gap-5 flex-1`}>
                  <div
                    className={`w-[72px] h-[72px] rounded-[20px] shrink-0 flex items-center justify-center text-white font-black text-[30px] tabular-nums bg-gradient-to-br ${ac.grad}`}
                  >
                    {item.badge || String.fromCharCode(65 + idx)}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2.5 mb-2">
                      <h3 className={`${count <= 4 ? 'text-[28px]' : 'text-[25px]'} font-black leading-[1.3]`}>
                        {item.title}
                      </h3>
                    </div>
                    <p className={`${count <= 4 ? 'text-[22px]' : 'text-[20px]'} leading-[1.58] ${isDark ? 'text-slate-300' : 'text-slate-600'}`}>
                      {item.description}
                    </p>
                  </div>
                </div>
              </motion.div>
            );
          })}
        </div>
        {renderQuoteBanner()}
        {renderFooter()}
      </div>
    );
  };

  const renderWaveTimeline = () => {
    const items = slide.items.slice(0, 6);
    // Exact coordinates along a clean smooth sine wave in a 1500 x 500 box (RTL order: right → left!)
    const nodePositions = [
      { x: 1360, y: 170, labelAbove: true },
      { x: 1120, y: 330, labelAbove: false },
      { x: 880, y: 170, labelAbove: true },
      { x: 640, y: 330, labelAbove: false },
      { x: 400, y: 170, labelAbove: true },
      { x: 160, y: 330, labelAbove: false },
    ];
    return (
      <div className="flex-1 flex flex-col min-h-0">
        {renderSlideHeader()}
        <div className="relative flex-1 min-h-0 flex items-center justify-center my-2">
          <svg
            viewBox="0 0 1520 520"
            className="w-full h-full max-h-[540px]"
            aria-hidden="true"
          >
            <defs>
              <linearGradient id="waveGrad" x1="100%" y1="0%" x2="0%" y2="0%">
                <stop offset="0%" stopColor="#e14974" />
                <stop offset="50%" stopColor="#3544a3" />
                <stop offset="100%" stopColor="#f4824f" />
              </linearGradient>
            </defs>
            {/* Wavy connecting path */}
            <path
              d="M 1460 170 C 1410 170, 1410 170, 1360 170 C 1240 170, 1240 330, 1120 330 C 1000 330, 1000 170, 880 170 C 760 170, 760 330, 640 330 C 520 330, 520 170, 400 170 C 280 170, 280 330, 160 330 C 110 330, 90 330, 60 330"
              fill="none"
              stroke="url(#waveGrad)"
              strokeWidth="12"
              strokeLinecap="round"
              opacity={isDark ? '0.85' : '0.92'}
            />
          </svg>

          {/* Overlaid HTML nodes positioned crisply relative to the 1520x520 SVG */}
          <div className="absolute inset-0 pointer-events-none flex items-center justify-center">
            <div className="relative w-full h-full max-h-[540px]">
              {items.map((item, idx) => {
                const pos = nodePositions[idx] || nodePositions[nodePositions.length - 1];
                const ac = getAccent(item.accent);
                const leftPct = (pos.x / 1520) * 100;
                const topPct = (pos.y / 520) * 100;
                return (
                  <div
                    key={item.id}
                    className="absolute -translate-x-1/2 -translate-y-1/2"
                    style={{ left: `${leftPct}%`, top: `${topPct}%` }}
                  >
                    <div
                      className={`w-[86px] h-[86px] rounded-full flex items-center justify-center text-white text-[30px] font-black tabular-nums bg-gradient-to-br ${ac.grad} ring-8 ${
                        isDark ? 'ring-[#0d1226]' : 'ring-[#fff7f2]'
                      } shadow-xl`}
                    >
                      {item.badge || String(idx + 1).padStart(2, '0')}
                    </div>

                    <div
                      className={`absolute left-1/2 -translate-x-1/2 w-[260px] text-center ${
                        pos.labelAbove ? 'bottom-[104px]' : 'top-[104px]'
                      }`}
                    >
                      <div
                        className={`rounded-[22px] p-4 border ${
                          isDark
                            ? 'bg-[#171d36]/95 border-white/12 text-white'
                            : 'bg-white/95 border-slate-200/90 text-[#12172b] shadow-[0_14px_30px_-18px_rgba(18,23,43,0.18)]'
                        }`}
                      >
                        <h3 className="text-[22px] font-black leading-[1.3] mb-1.5">{item.title}</h3>
                        <p className={`text-[17px] leading-[1.48] ${isDark ? 'text-slate-300' : 'text-slate-600'}`}>
                          {item.description}
                        </p>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
        {renderQuoteBanner()}
        {renderFooter()}
      </div>
    );
  };

  const renderHubSpoke = () => {
    const items = slide.items.slice(0, 5);
    // 5 clean balanced positions around center (760, 270) in a 1520x540 space
    const spokePositions = [
      { x: 760, y: 78 },
      { x: 1290, y: 205 },
      { x: 1180, y: 440 },
      { x: 340, y: 440 },
      { x: 230, y: 205 },
    ];
    return (
      <div className="flex-1 flex flex-col min-h-0">
        {renderSlideHeader()}
        <div className="relative flex-1 min-h-0 my-1">
          <svg viewBox="0 0 1520 540" className="w-full h-full" aria-hidden="true">
            {items.map((item, idx) => {
              const p = spokePositions[idx] || spokePositions[0];
              return (
                <line
                  key={item.id}
                  x1="760"
                  y1="275"
                  x2={p.x}
                  y2={p.y}
                  stroke={isDark ? 'rgba(255,255,255,0.22)' : 'rgba(53,68,163,0.25)'}
                  strokeWidth="4"
                  strokeDasharray="10 8"
                />
              );
            })}
            <circle
              cx="760"
              cy="275"
              r="142"
              fill="none"
              stroke={isDark ? 'rgba(240,96,107,0.22)' : 'rgba(225,73,116,0.18)'}
              strokeWidth="2"
            />
          </svg>

          {/* Center hub */}
          <div className="absolute left-1/2 top-[51%] -translate-x-1/2 -translate-y-1/2 w-[236px] h-[236px] rounded-full bg-gradient-to-br from-[#12172b] via-[#262f5a] to-[#e14974] text-white flex flex-col items-center justify-center text-center p-6 shadow-[0_24px_60px_-16px_rgba(225,73,116,0.5)] ring-8 ring-white/90 dark:ring-white/10">
            <SolarIcon name={slide.icon || 'shield'} className="w-12 h-12 mb-2 text-rose-200" />
            <div className="text-[24px] font-black leading-[1.3]">توسعه امن</div>
            <div className="text-[16px] text-rose-100 mt-1">همه بخش‌ها کنار هم</div>
          </div>

          {/* Spoke cards */}
          {items.map((item, idx) => {
            const p = spokePositions[idx] || spokePositions[0];
            const ac = getAccent(item.accent);
            return (
              <div
                key={item.id}
                className="absolute -translate-x-1/2 -translate-y-1/2 w-[370px]"
                style={{ left: `${(p.x / 1520) * 100}%`, top: `${(p.y / 540) * 100}%` }}
              >
                <div
                  className={`rounded-[24px] p-5 border flex items-center gap-4 ${
                    isDark
                      ? 'bg-[#171d36]/96 border-white/15 text-white'
                      : 'bg-white border-slate-200/90 text-[#12172b] shadow-[0_18px_40px_-24px_rgba(18,23,43,0.22)]'
                  }`}
                >
                  <div className={`w-14 h-14 rounded-2xl shrink-0 flex items-center justify-center text-white bg-gradient-to-br ${ac.grad}`}>
                    <SolarIcon name={item.icon || 'user'} className="w-7 h-7" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-[23px] font-black leading-[1.25] mb-1">{item.title}</div>
                    <div className={`text-[17px] leading-[1.45] ${isDark ? 'text-slate-300' : 'text-slate-600'}`}>
                      {item.description}
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
        {renderQuoteBanner()}
        {renderFooter()}
      </div>
    );
  };

  const renderQuoteSummary = () => (
    <div className="flex-1 flex flex-col min-h-0">
      {renderSlideHeader()}
      <div className="grid grid-cols-4 gap-6 mb-9">
        {slide.items.slice(0, 4).map((item, idx) => {
          const ac = getAccent(item.accent);
          return (
            <div
              key={item.id}
              className={`rounded-[26px] p-7 border flex flex-col ${
                isDark
                  ? 'bg-white/[0.06] border-white/12 text-white'
                  : 'bg-white border-slate-200/85 text-[#12172b] shadow-[0_14px_34px_-22px_rgba(18,23,43,0.16)]'
              }`}
            >
              <span className={`text-[44px] font-black tabular-nums leading-none mb-4 ${isDark ? ac.darkText : ac.text}`}>
                {item.badge || idx + 1}
              </span>
              <h3 className="text-[25px] font-black leading-[1.35] mb-3">{item.title}</h3>
              <p className={`text-[20px] leading-[1.58] ${isDark ? 'text-slate-300' : 'text-slate-600'}`}>
                {item.description}
              </p>
            </div>
          );
        })}
      </div>

      {/* Prominent centered closing question */}
      {slide.quote && (
        <div
          className={`my-auto rounded-[32px] px-14 py-12 text-center border-y-2 ${
            isDark
              ? 'bg-white/[0.06] border-rose-400/50 text-white'
              : 'bg-[#12172b] border-[#e14974] text-white shadow-[0_24px_60px_-28px_rgba(18,23,43,0.45)]'
          }`}
        >
          <div className="text-[20px] font-bold text-rose-300 mb-4">یک سوال مهم هنگام بازگشت به سازمان</div>
          <p className="text-[40px] leading-[1.45] font-black [text-wrap:balance] max-w-[1200px] mx-auto">
            «{slide.quote}»
          </p>
        </div>
      )}
      {renderFooter()}
    </div>
  );

  const renderClosing = () => {
    const bgUrl = safeImageUrl(slide.image_url);
    return (
      <div className="relative w-full h-full bg-[#0d1226] text-white overflow-hidden flex flex-col justify-between p-[92px]">
        {bgUrl && (
          <img
            src={bgUrl}
            alt={slide.title}
            referrerPolicy="no-referrer"
            className="absolute inset-0 w-full h-full object-cover opacity-85"
            draggable={false}
          />
        )}
        <div
          className="absolute inset-0"
          style={{
            background:
              'linear-gradient(270deg, rgba(13,18,38,0.92) 0%, rgba(13,18,38,0.78) 60%, rgba(13,18,38,0.42) 100%)',
          }}
        />
        <div className="relative z-10 flex items-center gap-4 text-[24px] font-semibold text-rose-200">
          <span className="w-12 h-[3px] rounded-full bg-gradient-to-l from-[#e14974] to-[#f4824f]" />
          <span>{slide.kicker || eventTitle}</span>
        </div>

        <div className="relative z-10 max-w-[1120px] my-auto">
          <h1 className="text-[80px] leading-[1.18] font-black text-white mb-6">{slide.title}</h1>
          {slide.subtitle && (
            <p className="text-[31px] leading-[1.6] text-slate-200 font-medium mb-10 max-w-[960px]">
              {slide.subtitle}
            </p>
          )}
          {slide.quote && (
            <div className="text-[36px] font-bold text-[#f7b267] mb-10">{slide.quote}</div>
          )}
          {slide.items.length > 0 && (
            <div className="grid grid-cols-2 gap-6 max-w-[960px]">
              {slide.items.slice(0, 2).map((item) => (
                <div
                  key={item.id}
                  className="rounded-[24px] bg-white/[0.08] border border-white/15 backdrop-blur-md p-7"
                >
                  <div className="text-[19px] font-bold text-rose-300 mb-2">{item.badge}</div>
                  <div className="text-[28px] font-black text-white mb-1.5">{item.title}</div>
                  <div className="text-[20px] text-slate-300 leading-relaxed">{item.description}</div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="relative z-10 pt-8 border-t border-white/15 flex items-center justify-between text-[22px] text-slate-300">
          <span>{slide.footer_note}</span>
          <span className="font-bold text-white">{eventTitle}</span>
        </div>
      </div>
    );
  };

  const renderContentByLayout = () => {
    switch (slide.layout) {
      case 'cover_bismillah':
        return renderCoverBismillah();
      case 'toc_grid':
        return renderTocGrid();
      case 'hero_split':
        return renderHeroSplit();
      case 'compare_split':
        return renderCompareSplit();
      case 'image_pillars':
        return renderImagePillars();
      case 'steps_horizontal':
        return renderStepsHorizontal();
      case 'cards_grid':
        return renderCardsGrid();
      case 'wave_timeline':
        return renderWaveTimeline();
      case 'hub_spoke':
        return renderHubSpoke();
      case 'quote_summary':
        return renderQuoteSummary();
      case 'closing':
        return renderClosing();
      default:
        return renderCardsGrid();
    }
  };

  return (
    <div
      dir="rtl"
      className="relative overflow-hidden select-none font-['Vazirmatn']"
      style={{ width: CANVAS_W, height: CANVAS_H }}
    >
      {/* Background surface */}
      <div
        className={`absolute inset-0 transition-colors duration-500 ${
          isDark
            ? 'bg-gradient-to-br from-[#0d1226] via-[#131830] to-[#1a1632]'
            : 'bg-gradient-to-br from-[#fdf5f7] via-[#fffaf5] to-[#f1f3ff]'
        }`}
      />

      <div className="relative z-10 w-full h-full flex">
        {/* Persistent RTL vertical Chapter Rail (matches reference template!) */}
        {showChapterRail && (
          <aside className="w-[276px] h-full shrink-0 bg-[#12172b] text-white flex flex-col justify-between py-10 px-6 border-l border-white/10">
            <div>
              <div className="flex items-center gap-3.5 pb-8 mb-8 border-b border-white/12">
                <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-[#e14974] to-[#f4824f] flex items-center justify-center shrink-0">
                  <SolarIcon name="shield" className="w-7 h-7 text-white" />
                </div>
                <div className="min-w-0">
                  <div className="text-[18px] font-black text-white leading-tight truncate">امنیت سایبری</div>
                  <div className="text-[14px] text-rose-200/90 mt-0.5 truncate">هفته ملی امنیت سایبری</div>
                </div>
              </div>

              <div className="text-[15px] font-semibold text-slate-400 mb-4 px-2">فصل‌های ارائه</div>
              <nav className="space-y-2.5" aria-label="فهرست فصل‌های اسلاید">
                {chapters.map((ch) => {
                  const isActive = ch.index === slide.chapter_index;
                  const canJump = isPresenter && onJumpToSlide;
                  return (
                    <button
                      key={ch.index}
                      type="button"
                      disabled={!canJump}
                      onClick={() => canJump && onJumpToSlide(ch.firstSlideIndex)}
                      className={`relative w-full text-start px-4 py-4 rounded-[18px] flex items-center gap-3.5 transition-colors ${
                        isActive ? 'text-white' : 'text-slate-300/80'
                      } ${canJump ? 'cursor-pointer hover:text-white' : 'cursor-default'}`}
                    >
                      {isActive && (
                        <motion.div
                          layoutId="rail-active-pill"
                          transition={{ type: 'spring', stiffness: 320, damping: 30 }}
                          className="absolute inset-0 rounded-[18px] bg-gradient-to-l from-[#e14974] via-[#f0606b] to-[#f4824f] shadow-[0_10px_28px_-8px_rgba(240,96,107,0.65)]"
                        />
                      )}
                      <span className="relative z-10 w-9 h-9 rounded-xl bg-white/12 flex items-center justify-center shrink-0">
                        <SolarIcon name={ch.icon} className="w-5 h-5" />
                      </span>
                      <span className="relative z-10 text-[18px] font-bold leading-snug">{ch.title}</span>
                    </button>
                  );
                })}
              </nav>
            </div>

            <div className="pt-6 border-t border-white/12">
              <div className="flex items-center justify-between text-[17px] text-slate-300 mb-3 tabular-nums">
                <span>پیشرفت ارائه</span>
                <span className="font-bold text-white">{Math.round(progressPct)}%</span>
              </div>
              <div className="w-full h-2.5 rounded-full bg-white/10 overflow-hidden">
                <motion.div
                  className="h-full rounded-full bg-gradient-to-l from-[#e14974] to-[#f4824f]"
                  initial={false}
                  animate={{ width: `${progressPct}%` }}
                  transition={{ type: 'spring', stiffness: 200, damping: 28 }}
                />
              </div>
            </div>
          </aside>
        )}

        {/* Main 1920-or-1644 content stage with smooth morphing transitions */}
        <div className="flex-1 h-full relative overflow-hidden">
          {/* Subtle top linear morph bar */}
          {showChapterRail && (
            <div className="absolute top-0 inset-x-0 h-[5px] bg-slate-200/40 dark:bg-white/5 z-20">
              <motion.div
                className="h-full bg-gradient-to-l from-[#e14974] via-[#f0606b] to-[#f4824f]"
                initial={false}
                animate={{ width: `${progressPct}%` }}
                transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
              />
            </div>
          )}

          <AnimatePresence mode="wait" custom={direction}>
            <motion.div
              key={slide.id}
              custom={direction}
              variants={slideVariants}
              initial="enter"
              animate="center"
              exit="exit"
              transition={{ duration: prefersReduced ? 0.15 : 0.44, ease: [0.16, 1, 0.3, 1] }}
              className={`w-full h-full flex flex-col ${
                showChapterRail ? 'px-[68px] pt-[56px] pb-[44px]' : ''
              }`}
            >
              {renderContentByLayout()}
            </motion.div>
          </AnimatePresence>
        </div>
      </div>
    </div>
  );
};
