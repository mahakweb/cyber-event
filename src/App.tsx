import React, { useState, useEffect } from 'react';
import { Navbar } from './components/Navbar';
import { HomeRegister } from './pages/HomeRegister';
import { TicketView } from './pages/TicketView';
import { CompetitionPage } from './pages/CompetitionPage';
import { DrawPage } from './pages/DrawPage';
import { PresentationPage } from './pages/PresentationPage';
import { TimelinePage } from './pages/TimelinePage';
import { CheckinPage } from './pages/CheckinPage';
import { AdminPanel } from './pages/AdminPanel';
import { api, socket, setAdminAuthToken, setAdminUnauthorizedHandler } from './services/api';
import { EventSettings } from './types';
import { SolarIcon } from './components/SolarIcon';

function parsePublicRouteFromPath(pathname: string): { route: string; param: string | null; isUnknown: boolean } {
  const clean = pathname.replace(/\/+$/, '') || '/';
  if (clean === '/' || clean === '/home') return { route: 'home', param: null, isUnknown: false };
  if (clean === '/competition') return { route: 'competition', param: null, isUnknown: false };
  if (clean === '/draw') return { route: 'draw', param: null, isUnknown: false };
  if (clean === '/presentation') return { route: 'presentation', param: null, isUnknown: false };
  if (clean === '/timeline') return { route: 'timeline', param: null, isUnknown: false };
  if (clean === '/checkin') return { route: 'checkin', param: null, isUnknown: false };
  if (clean === '/ticket-search') return { route: 'ticket-search', param: null, isUnknown: false };
  if (clean.startsWith('/ticket/')) {
    const tokenPart = clean.slice('/ticket/'.length).split('/')[0];
    if (tokenPart) return { route: 'ticket-view', param: tokenPart, isUnknown: false };
  }
  return { route: 'home', param: null, isUnknown: true };
}

function routeToPath(route: string, param?: string): string {
  if (route === 'home') return '/';
  if (route.startsWith('ticket/')) return `/${route}`;
  if (route === 'ticket-view' && param) return `/ticket/${param}`;
  return `/${route}`;
}

export default function App() {
  const initialRoute = parsePublicRouteFromPath(window.location.pathname);
  const [currentRoute, setCurrentRoute] = useState<string>(initialRoute.route);
  const [routeParam, setRouteParam] = useState<string | null>(initialRoute.param);
  const [checkingSecretRoute, setCheckingSecretRoute] = useState<boolean>(initialRoute.isUnknown);
  const [settings, setSettings] = useState<EventSettings | null>(null);
  const [isAdminLoggedIn, setIsAdminLoggedIn] = useState<boolean>(false);
  const [searchTokenInput, setSearchTokenInput] = useState<string>('');

  // Theme state ('light', 'dark', 'system')
  const [theme, setTheme] = useState<'light' | 'dark' | 'system'>(() => {
    return (localStorage.getItem('cyber_theme') as any) || 'system';
  });

  const resolveRoute = async (pathname: string) => {
    const parsed = parsePublicRouteFromPath(pathname);
    if (!parsed.isUnknown) {
      setCurrentRoute(parsed.route);
      setRouteParam(parsed.param);
      setCheckingSecretRoute(false);
      return;
    }

    setCheckingSecretRoute(true);
    try {
      const res = await fetch('/api/admin/verify-path', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ path: pathname })
      });
      const data = await res.json();
      if (data?.valid) {
        setCurrentRoute('admin');
        setRouteParam(null);
      } else {
        setCurrentRoute('home');
        setRouteParam(null);
      }
    } catch {
      setCurrentRoute('home');
      setRouteParam(null);
    } finally {
      setCheckingSecretRoute(false);
    }
  };

  useEffect(() => {
    api.getSettings()
      .then(setSettings)
      .catch(err => console.error('Error loading settings:', err));

    setAdminUnauthorizedHandler(() => {
      setAdminAuthToken(null);
      setIsAdminLoggedIn(false);
    });

    if (initialRoute.isUnknown) {
      resolveRoute(window.location.pathname);
    }

    const handleSettingsUpdated = (updated: EventSettings) => {
      setSettings(updated);
    };
    const handlePopState = () => {
      resolveRoute(window.location.pathname);
    };

    socket.on('settings_updated', handleSettingsUpdated);
    window.addEventListener('popstate', handlePopState);
    return () => {
      setAdminUnauthorizedHandler(null);
      socket.off('settings_updated', handleSettingsUpdated);
      window.removeEventListener('popstate', handlePopState);
    };
  }, []);

  useEffect(() => {
    localStorage.setItem('cyber_theme', theme);
    const root = document.documentElement;
    const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');

    const applyTheme = () => {
      const isDark = theme === 'dark' || (theme === 'system' && mediaQuery.matches);
      root.classList.toggle('dark', isDark);
      root.style.colorScheme = isDark ? 'dark' : 'light';
    };

    applyTheme();
    if (theme === 'system') {
      mediaQuery.addEventListener('change', applyTheme);
      return () => mediaQuery.removeEventListener('change', applyTheme);
    }
  }, [theme]);

  useEffect(() => {
    if (settings?.site_title) {
      document.title = settings.site_title;
    }
  }, [settings?.site_title]);

  const navigate = (route: string, param?: string) => {
    if (route === 'admin') {
      setCurrentRoute('admin');
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    const nextPath = routeToPath(route, param);
    if (window.location.pathname !== nextPath) {
      window.history.pushState({}, '', nextPath);
    }

    if (route.startsWith('ticket/')) {
      const tokenPart = route.split('/')[1];
      setCurrentRoute('ticket-view');
      setRouteParam(tokenPart);
    } else {
      setCurrentRoute(route);
      if (param) setRouteParam(param);
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleAdminLoginSuccess = (token: string) => {
    setAdminAuthToken(token);
    setIsAdminLoggedIn(true);
  };

  const handleAdminLogout = () => {
    void api.adminLogout();
    setAdminAuthToken(null);
    setIsAdminLoggedIn(false);
    navigate('home');
  };

  const handleSearchTicketSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (searchTokenInput.trim()) {
      navigate(`ticket/${searchTokenInput.trim()}`);
    }
  };

  return (
    <div className="min-h-screen flex flex-col font-['Vazirmatn'] transition-colors relative overflow-x-clip bg-gradient-to-br from-[#fdf2f5] via-[#fff7ef] to-[#eef1ff] dark:from-[#0a0e1a] dark:via-[#111328] dark:to-[#0c101d] text-slate-900 dark:text-slate-100 selection:bg-rose-500 selection:text-white print:bg-white">
      {/* Subtle decorative ambient aura across all pages */}
      <div className="pointer-events-none fixed inset-0 -z-0 overflow-hidden print:hidden" aria-hidden="true">
        <div className="absolute -top-24 -end-24 w-[420px] h-[420px] rounded-full bg-rose-200/45 dark:bg-rose-600/15 blur-3xl" />
        <div className="absolute -bottom-32 -start-24 w-[460px] h-[460px] rounded-full bg-indigo-200/45 dark:bg-indigo-600/15 blur-3xl" />
        <div className="absolute top-1/3 start-1/3 w-[340px] h-[340px] rounded-full bg-amber-100/50 dark:bg-amber-500/8 blur-3xl" />
      </div>

      <Navbar
        currentRoute={currentRoute}
        navigate={navigate}
        settings={settings}
        isAdminLoggedIn={isAdminLoggedIn}
        theme={theme}
        setTheme={setTheme}
      />

      <main className="flex-grow relative flex flex-col">
        {checkingSecretRoute ? (
          <div className="flex-grow flex items-center justify-center py-20" aria-busy="true">
            <div className="w-8 h-8 rounded-full border-2 border-rose-500/25 border-t-rose-500 animate-spin" />
          </div>
        ) : (
          <>
            {currentRoute === 'home' && (
              <HomeRegister
                settings={settings}
                onRegistered={(token) => navigate(`ticket/${token}`)}
              />
            )}

            {currentRoute === 'ticket-search' && (
              <div className="flex-grow flex items-center justify-center px-3 sm:px-6 py-10 sm:py-16">
                <div className="w-full max-w-md bg-white/95 dark:bg-[#111629]/92 backdrop-blur-xl rounded-[2rem] sm:rounded-[2.5rem] border border-white dark:border-white/10 shadow-[0_24px_70px_-24px_rgba(15,23,42,0.12)] dark:shadow-[0_28px_80px_-24px_rgba(0,0,0,0.75)] p-7 sm:p-10 text-center transition-colors">
                  <div className="w-16 h-16 bg-gradient-to-br from-rose-500/15 to-orange-400/15 text-[#e14974] dark:text-rose-400 rounded-2xl flex items-center justify-center mx-auto mb-6">
                    <SolarIcon name="ticket" className="w-8 h-8" />
                  </div>
                  {settings?.ticket_search_title?.trim() && (
                    <h2 className="text-2xl font-black text-slate-900 dark:text-white mb-2.5 [text-wrap:balance]">
                      {settings.ticket_search_title.trim()}
                    </h2>
                  )}
                  {settings?.ticket_search_description?.trim() && (
                    <p className="text-slate-600 dark:text-slate-300 text-sm mb-8 leading-relaxed">
                      {settings.ticket_search_description.trim()}
                    </p>
                  )}
                  <form onSubmit={handleSearchTicketSubmit} className="space-y-4">
                    <input
                      type="text"
                      value={searchTokenInput}
                      onChange={(e) => setSearchTokenInput(e.target.value)}
                      placeholder={settings?.ticket_search_placeholder?.trim() || undefined}
                      className="w-full bg-slate-50/90 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-700/80 rounded-2xl px-4 py-3.5 text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 text-center text-sm tabular-nums focus:outline-none focus:border-rose-400 focus:ring-4 focus:ring-rose-500/10 transition-all"
                      required
                    />
                    <button
                      type="submit"
                      className="w-full bg-gradient-to-l from-[#e14974] via-[#f0606b] to-[#f4824f] text-white font-bold py-3.5 rounded-full transition-all shadow-[0_12px_28px_-8px_rgba(240,96,107,0.58)] hover:shadow-[0_16px_36px_-8px_rgba(240,96,107,0.75)] hover:-translate-y-0.5 active:translate-y-0 text-sm cursor-pointer min-h-[48px]"
                    >
                      {settings?.ticket_search_button_text?.trim() || 'جستجوی بلیت'}
                    </button>
                  </form>
                </div>
              </div>
            )}

            {currentRoute === 'ticket-view' && routeParam && (
              <TicketView token={routeParam} navigate={navigate} />
            )}

            {currentRoute === 'competition' && (
              <CompetitionPage navigate={navigate} />
            )}

            {currentRoute === 'draw' && (
              <DrawPage navigate={navigate} isAdminLoggedIn={isAdminLoggedIn} />
            )}

            {currentRoute === 'presentation' && (
              <PresentationPage
                settings={settings}
                isAdminLoggedIn={isAdminLoggedIn}
                navigate={navigate}
              />
            )}

            {currentRoute === 'timeline' && (
              <TimelinePage
                settings={settings}
                navigate={navigate}
              />
            )}

            {currentRoute === 'checkin' && (
              <CheckinPage
                isAdminLoggedIn={isAdminLoggedIn}
                navigate={navigate}
              />
            )}

            {currentRoute === 'admin' && (
              <AdminPanel
                isAdminLoggedIn={isAdminLoggedIn}
                onAdminLoginSuccess={handleAdminLoginSuccess}
                onAdminLogout={handleAdminLogout}
                navigate={navigate}
              />
            )}
          </>
        )}
      </main>
    </div>
  );
}
