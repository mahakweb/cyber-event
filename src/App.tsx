import React, { useState, useEffect } from 'react';
import { Navbar } from './components/Navbar';
import { HomeRegister } from './pages/HomeRegister';
import { TicketView } from './pages/TicketView';
import { CompetitionPage } from './pages/CompetitionPage';
import { DrawPage } from './pages/DrawPage';
import { AdminPanel } from './pages/AdminPanel';
import { api } from './services/api';
import { EventSettings } from './types';
import { Ticket, Shield } from 'lucide-react';

export default function App() {
  const [currentRoute, setCurrentRoute] = useState<string>('home');
  const [routeParam, setRouteParam] = useState<string | null>(null);
  const [settings, setSettings] = useState<EventSettings | null>(null);
  const [isAdminLoggedIn, setIsAdminLoggedIn] = useState<boolean>(false);
  const [searchTokenInput, setSearchTokenInput] = useState<string>('');

  // Theme state ('light', 'dark', 'system')
  const [theme, setTheme] = useState<'light' | 'dark' | 'system'>(() => {
    return (localStorage.getItem('cyber_theme') as any) || 'system';
  });

  useEffect(() => {
    api.getSettings()
      .then(setSettings)
      .catch(err => console.error('Error loading settings:', err));

    const savedToken = localStorage.getItem('cyber_admin_token');
    if (savedToken) {
      setIsAdminLoggedIn(true);
    }
  }, []);

  useEffect(() => {
    localStorage.setItem('cyber_theme', theme);
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else if (theme === 'light') {
      root.classList.remove('dark');
    } else {
      // system
      const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
      if (prefersDark) {
        root.classList.add('dark');
      } else {
        root.classList.remove('dark');
      }
    }
  }, [theme]);

  const navigate = (route: string, param?: string) => {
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
    localStorage.setItem('cyber_admin_token', token);
    setIsAdminLoggedIn(true);
  };

  const handleAdminLogout = () => {
    localStorage.removeItem('cyber_admin_token');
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
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col selection:bg-cyan-500 selection:text-white font-['Vazirmatn'] transition-colors">
      <Navbar
        currentRoute={currentRoute}
        navigate={navigate}
        settings={settings}
        isAdminLoggedIn={isAdminLoggedIn}
        theme={theme}
        setTheme={setTheme}
      />

      <main className="flex-grow">
        {currentRoute === 'home' && (
          <HomeRegister
            settings={settings}
            onRegistered={(token) => navigate(`ticket/${token}`)}
          />
        )}

        {currentRoute === 'ticket-search' && (
          <div className="max-w-md mx-auto px-4 py-20 text-center">
            <div className="w-16 h-16 bg-cyan-500/10 text-cyan-600 dark:text-cyan-400 rounded-full flex items-center justify-center mx-auto mb-6 border border-cyan-500/20">
              <Ticket className="w-8 h-8" />
            </div>
            <h2 className="text-2xl font-bold text-slate-900 dark:text-white mb-2">پیگیری بلیت دیجیتال</h2>
            <p className="text-slate-600 dark:text-slate-400 text-sm mb-8">
              کد پیگیری یا توکن اختصاصی بلیت خود را وارد کنید تا بلیت شما نمایش داده شود.
            </p>
            <form onSubmit={handleSearchTicketSubmit} className="space-y-4">
              <input
                type="text"
                value={searchTokenInput}
                onChange={(e) => setSearchTokenInput(e.target.value)}
                className="w-full bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded-xl px-4 py-3 text-slate-900 dark:text-white text-center text-sm focus:outline-none focus:border-cyan-500 transition-all"
                required
              />
              <button
                type="submit"
                className="w-full bg-cyan-600 hover:bg-cyan-500 text-white font-bold py-3.5 rounded-xl transition-all shadow-lg shadow-cyan-600/30 text-sm"
              >
                جستجوی بلیت
              </button>
            </form>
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

        {currentRoute === 'admin' && (
          <AdminPanel
            isAdminLoggedIn={isAdminLoggedIn}
            onAdminLoginSuccess={handleAdminLoginSuccess}
            onAdminLogout={handleAdminLogout}
            navigate={navigate}
          />
        )}
      </main>

      <footer className="bg-white dark:bg-slate-900/50 border-t border-slate-200 dark:border-slate-900 py-8 text-center text-xs text-slate-500 transition-colors">
        <div className="max-w-7xl mx-auto px-4 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center space-x-2 space-x-reverse">
            <Shield className="w-4 h-4 text-cyan-600 dark:text-cyan-400" />
            <span>سامانه جامع هفته امنیت سایبری - تمامی حقوق محفوظ است.</span>
          </div>
          <div>طراحی‌شده با معماری مدرن فرانت‌اند و Node.js + SQLite</div>
        </div>
      </footer>
    </div>
  );
}
