import React from 'react';
import { EventSettings } from '../types';
import { SolarIcon } from './SolarIcon';
import { safeImageUrl } from '../utils/safeUrl';

interface NavbarProps {
  currentRoute: string;
  navigate: (route: string) => void;
  settings: EventSettings | null;
  isAdminLoggedIn: boolean;
  theme: 'light' | 'dark' | 'system';
  setTheme: (theme: 'light' | 'dark' | 'system') => void;
}

export const Navbar: React.FC<NavbarProps> = ({ currentRoute, navigate, settings, theme, setTheme }) => {
  const showHome = settings ? settings.show_nav_home === 1 : true;
  const showCompetition = settings ? settings.show_nav_competition === 1 : false;
  const showDraw = settings ? settings.show_nav_draw === 1 : false;
  const showTicket = settings ? settings.show_nav_ticket === 1 : true;
  const showPresentation = settings ? settings.show_nav_presentation === 1 : true;
  const showTimeline = settings ? (settings.show_nav_timeline ?? 1) === 1 : true;

  // Hide the entire header if no navigation links are enabled by the admin
  if (!settings || (!showHome && !showCompetition && !showDraw && !showTicket && !showPresentation && !showTimeline)) {
    return null;
  }

  const headerTitle = settings.event_title?.trim() || '';
  const headerSubtitle = settings.event_subtitle?.trim() || '';
  const hasHeaderText = Boolean(headerTitle || headerSubtitle);

  const handleCycleTheme = () => {
    if (theme === 'light') {
      setTheme('dark');
    } else if (theme === 'dark') {
      setTheme('system');
    } else {
      setTheme('light');
    }
  };

  const getThemeIcon = () => {
    if (theme === 'light') return 'sun';
    if (theme === 'dark') return 'moon';
    return 'monitor';
  };

  const getThemeLabel = () => {
    if (theme === 'light') return 'روشن';
    if (theme === 'dark') return 'تاریک';
    return 'سیستم';
  };

  const navItems = [
    showHome && {
      key: 'home',
      label: settings.nav_home_label?.trim() || 'ثبت‌نام رویداد',
      active: currentRoute === 'home',
      onClick: () => navigate('home'),
      isLive: false,
    },
    showCompetition && {
      key: 'competition',
      label: settings.nav_competition_label?.trim() || 'مسابقه آنلاین',
      active: currentRoute.startsWith('competition'),
      onClick: () => navigate('competition'),
      isLive: settings.competition_status === 'running',
    },
    showDraw && {
      key: 'draw',
      label: settings.nav_draw_label?.trim() || 'قرعه‌کشی زنده',
      active: currentRoute === 'draw',
      onClick: () => navigate('draw'),
      isLive: false,
    },
    showPresentation && {
      key: 'presentation',
      label: settings.nav_presentation_label?.trim() || 'ارائه کلیدی',
      active: currentRoute === 'presentation',
      onClick: () => navigate('presentation'),
      isLive: false,
    },
    showTimeline && {
      key: 'timeline',
      label: settings.nav_timeline_label?.trim() || 'سین جلسه',
      active: currentRoute === 'timeline',
      onClick: () => navigate('timeline'),
      isLive: (settings.timeline_active ?? 1) === 1 && (settings.timeline_current_index ?? 0) >= 0,
    },
    showTicket && {
      key: 'ticket-search',
      label: settings.nav_ticket_label?.trim() || 'پیگیری بلیت',
      active: currentRoute === 'ticket-search',
      onClick: () => navigate('ticket-search'),
      isLive: false,
    },
  ].filter(Boolean) as {
    key: string;
    label: string;
    active: boolean;
    onClick: () => void;
    isLive: boolean;
  }[];

  return (
    <header className="sticky top-0 z-40 w-full px-3 sm:px-6 lg:px-8 pt-3 sm:pt-4 pointer-events-none">
      <div className="max-w-7xl mx-auto pointer-events-auto bg-white/85 dark:bg-[#13182a]/85 backdrop-blur-xl border border-white/80 dark:border-white/10 shadow-[0_10px_36px_-18px_rgba(15,23,42,0.14)] dark:shadow-[0_12px_40px_-18px_rgba(0,0,0,0.65)] rounded-2xl sm:rounded-[1.35rem] transition-colors">
        <div className="flex items-center justify-between h-14 sm:h-[68px] px-4 sm:px-6 gap-4 sm:gap-8">
          {/* Brand Zone */}
          <button
            type="button"
            onClick={() => navigate('home')}
            className="flex items-center gap-2.5 sm:gap-3 cursor-pointer min-w-0 text-start focus:outline-none focus-visible:ring-2 focus-visible:ring-rose-500/40 rounded-xl"
          >
            <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl flex items-center justify-center text-rose-500 dark:text-rose-400 shrink-0 overflow-hidden bg-rose-500/10 dark:bg-rose-500/15">
              {safeImageUrl(settings.header_logo_url) ? (
                <img
                  src={safeImageUrl(settings.header_logo_url)}
                  alt={headerTitle || 'لوگو'}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-contain p-1 bg-white/95 dark:bg-slate-900/80"
                />
              ) : (
                <SolarIcon name={settings.header_icon || 'shield'} className="w-5 h-5" />
              )}
            </div>
            {hasHeaderText && (
              <div className="min-w-0">
                {headerTitle && (
                  <span className="block text-sm sm:text-[15px] font-bold text-slate-900 dark:text-white tracking-tight truncate">
                    {headerTitle}
                  </span>
                )}
                {headerSubtitle && (
                  <span className="block text-[11px] text-slate-500 dark:text-slate-400 font-medium truncate">
                    {headerSubtitle}
                  </span>
                )}
              </div>
            )}
          </button>

          {/* Center Navigation Links (Clean Editorial Typography) */}
          <nav className="hidden lg:flex items-center gap-7" aria-label="منوی اصلی">
            {navItems.map((item) => (
              <button
                key={item.key}
                type="button"
                onClick={item.onClick}
                className={`relative py-2 text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer flex items-center gap-2 focus:outline-none focus-visible:ring-2 focus-visible:ring-rose-500/40 rounded-lg ${
                  item.active
                    ? 'text-[#e14974] dark:text-rose-400 font-bold'
                    : 'text-slate-700 dark:text-slate-300 hover:text-[#e14974] dark:hover:text-rose-300'
                }`}
              >
                <span>{item.label}</span>
                {item.isLive && (
                  <span className="w-2 h-2 rounded-full bg-emerald-500 animate-ping" aria-label="در حال اجرا" />
                )}
                {item.active && (
                  <span className="absolute inset-x-1 -bottom-0.5 h-[2px] rounded-full bg-gradient-to-l from-[#e14974] to-[#f4824f]" />
                )}
              </button>
            ))}
          </nav>

          {/* End Zone: Clean Theme Cycle Button (Admin panel stays on separate /admin route) */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleCycleTheme}
              className="flex items-center justify-center gap-2 bg-white dark:bg-slate-900/90 border border-slate-200 dark:border-slate-700/80 hover:border-rose-300 dark:hover:border-rose-500/50 text-slate-800 dark:text-slate-200 px-3 sm:px-4 h-9 sm:h-10 rounded-xl text-xs sm:text-sm font-medium transition-all cursor-pointer whitespace-nowrap shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-rose-500/40"
              title="تغییر تم (روشن / تاریک / سیستم)"
              aria-label={`تغییر تم - حالت فعلی: ${getThemeLabel()}`}
            >
              <SolarIcon name={getThemeIcon()} className="w-4 h-4 text-[#e14974] dark:text-rose-400" />
              <span className="hidden sm:inline">{getThemeLabel()}</span>
            </button>
          </div>
        </div>

        {/* Compact Mobile Navigation Strip */}
        <nav
          className="flex lg:hidden overflow-x-auto gap-4 px-4 py-2 border-t border-slate-200/70 dark:border-white/5 scrollbar-none"
          aria-label="منوی موبایل"
        >
          {navItems.map((item) => (
            <button
              key={item.key}
              type="button"
              onClick={item.onClick}
              className={`relative py-1 text-xs whitespace-nowrap shrink-0 flex items-center gap-1.5 transition-colors cursor-pointer ${
                item.active
                  ? 'text-[#e14974] dark:text-rose-400 font-bold'
                  : 'text-slate-600 dark:text-slate-400 font-medium'
              }`}
            >
              <span>{item.label}</span>
              {item.isLive && (
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-ping" aria-label="در حال اجرا" />
              )}
              {item.active && (
                <span className="absolute inset-x-0 -bottom-2 h-[2px] rounded-full bg-gradient-to-l from-[#e14974] to-[#f4824f]" />
              )}
            </button>
          ))}
        </nav>
      </div>
    </header>
  );
};
