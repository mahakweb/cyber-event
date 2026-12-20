import React, { useState } from 'react';
import { SolarIcon } from '../components/SolarIcon';
import { api } from '../services/api';
import { EventSettings, Registrant } from '../types';

interface HomeRegisterProps {
  settings: EventSettings | null;
  onRegistered: (token: string) => void;
}

export const HomeRegister: React.FC<HomeRegisterProps> = ({ settings, onRegistered }) => {
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [mobile, setMobile] = useState('');
  const [nationalId, setNationalId] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successData, setSuccessData] = useState<{ registrant: Registrant; qrCode: string } | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!firstName.trim() || !lastName.trim() || !mobile.trim() || !nationalId.trim()) {
      setError('لطفاً تمام فیلدهای فرم را با دقت پر کنید.');
      return;
    }

    setLoading(true);
    try {
      const res = await api.registerUser({
        first_name: firstName,
        last_name: lastName,
        mobile,
        national_id: nationalId
      });

      if (res.success) {
        setSuccessData({
          registrant: res.registrant,
          qrCode: res.qrCode
        });
      }
    } catch (err: any) {
      setError(err.response?.data?.error || 'خطا در ثبت‌نام. لطفاً دوباره تلاش کنید.');
    } finally {
      setLoading(false);
    }
  };

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="max-w-5xl mx-auto px-4 py-12 transition-colors">
      {/* Hero Banner Section */}
      <div className="text-center mb-12">
        <div className="inline-flex items-center space-x-2 space-x-reverse px-4 py-1.5 rounded-full bg-cyan-500/10 text-cyan-600 dark:text-cyan-400 border border-cyan-500/30 text-sm font-semibold mb-6">
          <SolarIcon name="shield" className="w-4 h-4" />
          <span>رویداد ملی سالانه</span>
        </div>
        <h1 className="text-4xl md:text-5xl font-extrabold text-slate-900 dark:text-white mb-4 tracking-tight">
          {settings?.event_title || 'هفته امنیت سایبری ۱۴۰۵'}
        </h1>
        <p className="text-lg text-slate-600 dark:text-slate-300 max-w-2xl mx-auto mb-8 leading-relaxed">
          {settings?.event_description || 'به رویداد بزرگ هفته امنیت سایبری خوش آمدید. برای شرکت در مسابقه آنلاین و قرعه‌کشی زنده، فرم زیر را تکمیل کنید.'}
        </p>

        {/* Event Details Chips */}
        <div className="flex flex-wrap justify-center gap-4 text-sm text-slate-700 dark:text-slate-300">
          <div className="flex items-center space-x-2 space-x-reverse bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 px-4 py-2 rounded-xl shadow-sm">
            <SolarIcon name="calendar" className="w-4 h-4 text-cyan-600 dark:text-cyan-400" />
            <span>{settings?.event_date || '۱۵ لغایت ۲۱ آذر ۱۴۰۵'}</span>
          </div>
          <div className="flex items-center space-x-2 space-x-reverse bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 px-4 py-2 rounded-xl shadow-sm">
            <SolarIcon name="clock" className="w-4 h-4 text-cyan-600 dark:text-cyan-400" />
            <span>ساعت {settings?.start_time || '09:00'} الی {settings?.end_time || '17:00'}</span>
          </div>
          <div className="flex items-center space-x-2 space-x-reverse bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 px-4 py-2 rounded-xl shadow-sm">
            <SolarIcon name="map-pin" className="w-4 h-4 text-cyan-600 dark:text-cyan-400" />
            <span>{settings?.venue || 'برج میلاد تهران'}</span>
          </div>
        </div>
      </div>

      {successData ? (
        /* Success Ticket View */
        <div className="bg-white dark:bg-slate-900 border border-emerald-500/30 rounded-3xl p-8 shadow-2xl max-w-xl mx-auto text-center">
          <div className="w-16 h-16 bg-emerald-500/10 text-emerald-500 dark:text-emerald-400 rounded-full flex items-center justify-center mx-auto mb-6 border border-emerald-500/20">
            <SolarIcon name="check-circle" className="w-10 h-10" />
          </div>
          <h2 className="text-2xl font-bold text-slate-900 dark:text-white mb-2">ثبت‌نام شما با موفقیت انجام شد!</h2>
          <p className="text-slate-600 dark:text-slate-300 text-sm mb-8">
            کارت ورود و بلیت دیجیتال شما صادر شد. لطفاً QR Code زیر را ذخیره یا یادداشت کنید.
          </p>

          <div className="bg-slate-50 dark:bg-slate-950 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 mb-8 inline-block shadow-inner">
            <img src={successData.qrCode} alt="Digital Ticket QR" className="w-56 h-56 mx-auto rounded-xl" />
            <div className="mt-4 text-xs text-cyan-600 dark:text-cyan-400 tracking-wider">
              کد پیگیری: {successData.registrant.token}
            </div>
          </div>

          <div className="bg-slate-100 dark:bg-slate-800/50 rounded-2xl p-4 text-right mb-8 space-y-2 text-sm">
            <div className="flex justify-between">
              <span className="text-slate-500 dark:text-slate-400">نام و نام خانوادگی:</span>
              <span className="font-bold text-slate-900 dark:text-white">{successData.registrant.first_name} {successData.registrant.last_name}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500 dark:text-slate-400">شماره موبایل:</span>
              <span className="text-cyan-600 dark:text-cyan-400">{successData.registrant.mobile}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500 dark:text-slate-400">کد ملی:</span>
              <span className="text-cyan-600 dark:text-cyan-400">{successData.registrant.national_id}</span>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row gap-4 justify-center">
            <button
              onClick={handlePrint}
              className="flex items-center justify-center space-x-2 space-x-reverse bg-cyan-600 hover:bg-cyan-500 text-white font-medium px-6 py-3 rounded-xl transition-all shadow-lg shadow-cyan-600/30"
            >
              <SolarIcon name="printer" className="w-5 h-5" />
              <span>چاپ بلیت</span>
            </button>
            <button
              onClick={() => onRegistered(successData.registrant.token)}
              className="flex items-center justify-center space-x-2 space-x-reverse bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-750 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 font-medium px-6 py-3 rounded-xl transition-all"
            >
              <span>مشاهده کامل بلیت</span>
            </button>
          </div>
        </div>
      ) : (
        /* Registration Form */
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-8 shadow-2xl max-w-xl mx-auto">
          <h3 className="text-xl font-bold text-slate-900 dark:text-white mb-6 flex items-center space-x-2 space-x-reverse">
            <SolarIcon name="user" className="w-5 h-5 text-cyan-600 dark:text-cyan-400" />
            <span>فرم ثبت‌نام در رویداد</span>
          </h3>

          {error && (
            <div className="mb-6 p-4 rounded-xl bg-red-500/10 border border-red-500/30 text-red-500 dark:text-red-400 flex items-center space-x-3 space-x-reverse text-sm">
              <SolarIcon name="alert-circle" className="w-5 h-5 flex-shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-2">نام</label>
                <input
                  type="text"
                  value={firstName}
                  onChange={(e) => setFirstName(e.target.value)}
                  className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-800 rounded-xl px-4 py-3 text-slate-900 dark:text-white focus:outline-none focus:border-cyan-500 transition-all text-sm"
                  required
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-2">نام خانوادگی</label>
                <input
                  type="text"
                  value={lastName}
                  onChange={(e) => setLastName(e.target.value)}
                  className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-800 rounded-xl px-4 py-3 text-slate-900 dark:text-white focus:outline-none focus:border-cyan-500 transition-all text-sm"
                  required
                />
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-2 flex items-center space-x-1.5 space-x-reverse">
                <SolarIcon name="phone" className="w-4 h-4 text-cyan-600 dark:text-cyan-400" />
                <span>شماره موبایل (۱۱ رقم)</span>
              </label>
              <input
                type="text"
                value={mobile}
                onChange={(e) => setMobile(e.target.value)}
                maxLength={11}
                className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-800 rounded-xl px-4 py-3 text-slate-900 dark:text-white focus:outline-none focus:border-cyan-500 transition-all text-sm"
                required
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-2 flex items-center space-x-1.5 space-x-reverse">
                <SolarIcon name="credit-card" className="w-4 h-4 text-cyan-600 dark:text-cyan-400" />
                <span>کد ملی (۱۰ رقم)</span>
              </label>
              <input
                type="text"
                value={nationalId}
                onChange={(e) => setNationalId(e.target.value)}
                maxLength={10}
                className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-800 rounded-xl px-4 py-3 text-slate-900 dark:text-white focus:outline-none focus:border-cyan-500 transition-all text-sm"
                required
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full bg-gradient-to-r from-cyan-600 to-blue-600 hover:from-cyan-500 hover:to-blue-500 text-white font-bold py-3.5 rounded-xl transition-all shadow-lg shadow-cyan-600/30 disabled:opacity-50 flex items-center justify-center space-x-2 space-x-reverse"
            >
              {loading ? (
                <span>در حال پردازش و ثبت‌نام...</span>
              ) : (
                <span>تکمیل ثبت‌نام و دریافت بلیت</span>
              )}
            </button>
          </form>
        </div>
      )}
    </div>
  );
};
