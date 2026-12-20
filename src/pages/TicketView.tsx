import React, { useEffect, useState } from 'react';
import { Shield, Printer, ArrowRight, Calendar, Clock, MapPin, CheckCircle2 } from 'lucide-react';
import { api } from '../services/api';
import { EventSettings, Registrant } from '../types';

interface TicketViewProps {
  token: string;
  navigate: (route: string) => void;
}

export const TicketView: React.FC<TicketViewProps> = ({ token, navigate }) => {
  const [ticketData, setTicketData] = useState<{ registrant: Registrant; settings: EventSettings; qrCode: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.getTicket(token)
      .then(res => {
        setTicketData(res);
        setLoading(false);
      })
      .catch(err => {
        setError(err.response?.data?.error || 'بلیت یافت نشد.');
        setLoading(false);
      });
  }, [token]);

  if (loading) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center text-slate-500 dark:text-slate-400">
        در حال بارگذاری بلیت دیجیتال...
      </div>
    );
  }

  if (error || !ticketData) {
    return (
      <div className="max-w-md mx-auto px-4 py-20 text-center">
        <div className="p-6 bg-red-500/10 border border-red-500/30 text-red-500 dark:text-red-400 rounded-2xl mb-6">
          {error || 'بلیت معتبر نیست.'}
        </div>
        <button
          onClick={() => navigate('home')}
          className="bg-slate-800 text-white px-6 py-3 rounded-xl hover:bg-slate-700 transition-all"
        >
          بازگشت به صفحه اصلی
        </button>
      </div>
    );
  }

  const { registrant, settings, qrCode } = ticketData;

  return (
    <div className="max-w-2xl mx-auto px-4 py-12 transition-colors">
      <button
        onClick={() => navigate('home')}
        className="flex items-center space-x-2 space-x-reverse text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white mb-6 text-sm transition-all"
      >
        <ArrowRight className="w-4 h-4" />
        <span>بازگشت به صفحه اصلی</span>
      </button>

      <div className="bg-white dark:bg-slate-900 border border-cyan-500/30 rounded-3xl p-8 shadow-2xl relative overflow-hidden transition-colors">
        <div className="absolute top-0 right-0 w-32 h-32 bg-cyan-500/10 rounded-full blur-2xl"></div>

        <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-6 mb-6">
          <div className="flex items-center space-x-3 space-x-reverse">
            <div className="w-12 h-12 bg-cyan-500/10 text-cyan-600 dark:text-cyan-400 rounded-2xl flex items-center justify-center border border-cyan-500/30">
              <Shield className="w-6 h-6" />
            </div>
            <div>
              <h2 className="text-xl font-bold text-slate-900 dark:text-white">{settings.event_title}</h2>
              <p className="text-xs text-cyan-600 dark:text-cyan-400 font-medium">بلیت دیجیتال رسمی ورود به رویداد</p>
            </div>
          </div>
          <div className="bg-emerald-500/10 border border-emerald-500/30 text-emerald-600 dark:text-emerald-400 px-3 py-1 rounded-full text-xs font-semibold flex items-center space-x-1 space-x-reverse">
            <CheckCircle2 className="w-3.5 h-3.5" />
            <span>معتبر و تاییدشده</span>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-center mb-8">
          <div className="text-center md:text-right space-y-4">
            <div>
              <span className="text-xs text-slate-500 dark:text-slate-400 block mb-1">نام شرکت‌کننده</span>
              <span className="text-lg font-bold text-slate-900 dark:text-white">{registrant.first_name} {registrant.last_name}</span>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <span className="text-xs text-slate-500 dark:text-slate-400 block mb-1">شماره موبایل</span>
                <span className="text-sm text-cyan-600 dark:text-cyan-400">{registrant.mobile}</span>
              </div>
              <div>
                <span className="text-xs text-slate-500 dark:text-slate-400 block mb-1">کد ملی</span>
                <span className="text-sm text-cyan-600 dark:text-cyan-400">{registrant.national_id}</span>
              </div>
            </div>
            <div className="pt-2 border-t border-slate-200 dark:border-slate-800">
              <span className="text-xs text-slate-500 dark:text-slate-400 block mb-1">کد پیگیری اختصاصی</span>
              <span className="text-xs bg-slate-100 dark:bg-slate-950 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 text-cyan-600 dark:text-cyan-300 inline-block">
                {registrant.token}
              </span>
            </div>
          </div>

          <div className="text-center bg-slate-50 dark:bg-slate-950 p-4 rounded-2xl border border-slate-200 dark:border-slate-800">
            <img src={qrCode} alt="Ticket QR Code" className="w-48 h-48 mx-auto rounded-xl" />
            <span className="text-[11px] text-slate-500 dark:text-slate-400 mt-2 block">اسکن جهت احراز هویت در ورودی</span>
          </div>
        </div>

        <div className="bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 space-y-3 mb-8 text-sm transition-colors">
          <div className="flex items-center space-x-3 space-x-reverse text-slate-700 dark:text-slate-300">
            <Calendar className="w-4 h-4 text-cyan-600 dark:text-cyan-400 flex-shrink-0" />
            <span>تاریخ برگزاری: <strong className="text-slate-900 dark:text-white">{settings.event_date}</strong></span>
          </div>
          <div className="flex items-center space-x-3 space-x-reverse text-slate-700 dark:text-slate-300">
            <Clock className="w-4 h-4 text-cyan-600 dark:text-cyan-400 flex-shrink-0" />
            <span>ساعت شروع و پایان: <strong className="text-slate-900 dark:text-white">{settings.start_time} الی {settings.end_time}</strong></span>
          </div>
          <div className="flex items-center space-x-3 space-x-reverse text-slate-700 dark:text-slate-300">
            <MapPin className="w-4 h-4 text-cyan-600 dark:text-cyan-400 flex-shrink-0" />
            <span>محل برگزاری: <strong className="text-slate-900 dark:text-white">{settings.venue} ({settings.address})</strong></span>
          </div>
        </div>

        <div className="flex justify-center">
          <button
            onClick={() => window.print()}
            className="flex items-center space-x-2 space-x-reverse bg-cyan-600 hover:bg-cyan-500 text-white px-8 py-3 rounded-xl font-medium transition-all shadow-lg shadow-cyan-600/30"
          >
            <Printer className="w-5 h-5" />
            <span>چاپ بلیت دیجیتال</span>
          </button>
        </div>
      </div>
    </div>
  );
};
