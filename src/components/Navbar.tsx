import React from 'react';
import { EventSettings } from '../types';
import { SolarIcon } from './SolarIcon';

interface NavbarProps {
  currentRoute: string;
  navigate: (route: string) => void;
  settings: EventSettings | null;
  isAdminLoggedIn: boolean;
  theme: 'light' | 'dark' | 'system';
  setTheme: (theme: 'light' | 'dark' | 'system') => void;
}

export const Navbar: React.FC<NavbarProps> = ({ currentRoute, navigate, settings, isAdminLoggedIn, theme, setTheme }) => {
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

  return (
    <header className="bg-white/90 dark:bg-slate-900/90 backdrop-blur-md border-b border-slate-200 dark:border-slate-800 sticky top-0 z-50 transition-colors">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-20">
          {/* Logo & Title */}
          <div className="flex items-center space-x-3 space-x-reverse cursor-pointer" onClick={() => navigate('home')}>
            <div className="w-11 h-11 sm:w-12 sm:h-12 bg-gradient-to-tr from-cyan-500 to-blue-600 rounded-2xl flex items-center justify-center shadow-lg shadow-cyan-500/20 text-white flex-shrink-0">
              <SolarIcon name="shield" className="w-6 h-6 sm:w-7 sm:h-7" />
            </div>
            <div className="min-w-0">
              <h1 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white tracking-wide truncate">
                {settings?.event_title || 'هفته امنیت سایبری'}
              </h1>
              <p className="text-[11px] sm:text-xs text-cyan-600 dark:text-cyan-400 font-medium truncate">
                {settings?.event_subtitle || 'سامانه جامع رویداد و مسابقه'}
              </p>
            </div>
          </div>

          {/* Navigation Links - Desktop & Tablet */}
          <nav className="hidden lg:flex items-center space-x-1 space-x-reverse">
            <button
              onClick={() => navigate('home')}
              className={`flex items-center space-x-2 space-x-reverse px-4 py-2 rounded-xl text-sm font-medium transition-all ${
                currentRoute === 'home'
                  ? 'bg-cyan-500/10 text-cyan-600 dark:text-cyan-400 border border-cyan-500/30 shadow-inner'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <SolarIcon name="home" className="w-4 h-4" />
              <span>ثبت‌نام رویداد</span>
            </button>

            {(settings?.competition_active === 1 || isAdminLoggedIn) && (
              <button
                onClick={() => navigate('competition')}
                className={`flex items-center space-x-2 space-x-reverse px-4 py-2 rounded-xl text-sm font-medium transition-all ${
                  currentRoute.startsWith('competition')
                    ? 'bg-cyan-500/10 text-cyan-600 dark:text-cyan-400 border border-cyan-500/30 shadow-inner'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <SolarIcon name="trophy" className="w-4 h-4 text-amber-500 dark:text-amber-400" />
                <span>مسابقه آنلاین</span>
                {settings?.competition_status === 'running' && (
                  <span className="w-2 h-2 rounded-full bg-emerald-500 animate-ping"></span>
                )}
              </button>
            )}

            {(settings?.draw_active === 1 || isAdminLoggedIn) && (
              <button
                onClick={() => navigate('draw')}
                className={`flex items-center space-x-2 space-x-reverse px-4 py-2 rounded-xl text-sm font-medium transition-all ${
                  currentRoute === 'draw'
                    ? 'bg-cyan-500/10 text-cyan-600 dark:text-cyan-400 border border-cyan-500/30 shadow-inner'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <SolarIcon name="gift" className="w-4 h-4 text-pink-500 dark:text-pink-400" />
                <span>قرعه‌کشی زنده</span>
              </button>
            )}

            <button
              onClick={() => navigate('ticket-search')}
              className={`flex items-center space-x-2 space-x-reverse px-4 py-2 rounded-xl text-sm font-medium transition-all ${
                currentRoute === 'ticket-search'
                  ? 'bg-cyan-500/10 text-cyan-600 dark:text-cyan-400 border border-cyan-500/30 shadow-inner'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <SolarIcon name="ticket" className="w-4 h-4 text-cyan-600 dark:text-cyan-400" />
              <span>پیگیری بلیت</span>
            </button>
          </nav>

          {/* Theme Toggle Cycle Button & Admin Button */}
          <div className="flex items-center space-x-2 sm:space-x-3 space-x-reverse">
            <button
              onClick={handleCycleTheme}
              className="flex items-center space-x-1.5 space-x-reverse bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 px-3 py-2 rounded-xl text-xs sm:text-sm font-medium transition-all shadow-sm"
              title="تغییر تم (روشن / تاریک / سیستم)"
            >
              <SolarIcon name={getThemeIcon()} className="w-4 h-4 text-cyan-600 dark:text-cyan-400" />
              <span className="hidden sm:inline">تم: {getThemeLabel()}</span>
            </button>

            <button
              onClick={() => navigate('admin')}
              className={`flex items-center space-x-1.5 sm:space-x-2 space-x-reverse px-3 sm:px-4 py-2 rounded-xl text-xs sm:text-sm font-medium border transition-all ${
                currentRoute.startsWith('admin')
                  ? 'bg-blue-600 text-white border-blue-500 shadow-lg shadow-blue-600/30'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-200 dark:hover:bg-slate-700 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <SolarIcon name="settings" className="w-4 h-4" />
              <span className="hidden sm:inline">پنل مدیریت</span>
            </button>
          </div>
        </div>

        {/* Mobile Navigation bar */}
        <div className="flex lg:hidden overflow-x-auto space-x-1 space-x-reverse py-2.5 border-t border-slate-200 dark:border-slate-800 scrollbar-none">
          <button
            onClick={() => navigate('home')}
            className={`flex items-center space-x-1.5 space-x-reverse px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap ${
              currentRoute === 'home' ? 'bg-cyan-500/10 text-cyan-600 dark:text-cyan-400 font-bold' : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            <SolarIcon name="home" className="w-3.5 h-3.5" />
            <span>ثبت‌نام</span>
          </button>
          {(settings?.competition_active === 1 || isAdminLoggedIn) && (
            <button
              onClick={() => navigate('competition')}
              className={`flex items-center space-x-1.5 space-x-reverse px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap ${
                currentRoute.startsWith('competition') ? 'bg-cyan-500/10 text-cyan-600 dark:text-cyan-400 font-bold' : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              <SolarIcon name="trophy" className="w-3.5 h-3.5" />
              <span>مسابقه</span>
            </button>
          )}
          {(settings?.draw_active === 1 || isAdminLoggedIn) && (
            <button
              onClick={() => navigate('draw')}
              className={`flex items-center space-x-1.5 space-x-reverse px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap ${
                currentRoute === 'draw' ? 'bg-cyan-500/10 text-cyan-600 dark:text-cyan-400 font-bold' : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              <SolarIcon name="gift" className="w-3.5 h-3.5" />
              <span>قرعه‌کشی</span>
            </button>
          )}
          <button
            onClick={() => navigate('ticket-search')}
            className={`flex items-center space-x-1.5 space-x-reverse px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap ${
              currentRoute === 'ticket-search' ? 'bg-cyan-500/10 text-cyan-600 dark:text-cyan-400 font-bold' : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            <SolarIcon name="ticket" className="w-3.5 h-3.5" />
            <span>بلیت</span>
          </button>
        </div>
      </div>
    </header>
  );
};
