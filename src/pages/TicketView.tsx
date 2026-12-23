import React, { useEffect, useState, useRef } from 'react';
import { SolarIcon } from '../components/SolarIcon';
import { api } from '../services/api';
import { EventSettings, Registrant } from '../types';
import { safeImageUrl } from '../utils/safeUrl';
import { printTicketElement, usePrintableTicket } from '../utils/printTicket';

interface TicketViewProps {
  token: string;
  navigate: (route: string) => void;
}

export const TicketView: React.FC<TicketViewProps> = ({ token, navigate }) => {
  const [ticketData, setTicketData] = useState<{ registrant: Registrant; settings: EventSettings; qrCode: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const ticketPrintRef = useRef<HTMLElement | null>(null);
  usePrintableTicket(ticketPrintRef, Boolean(ticketData));

  useEffect(() => {
    setLoading(true);
    setError(null);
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
      <div className="flex-grow flex items-center justify-center px-4 py-16">
        <div className="bg-white/90 dark:bg-[#111629]/90 backdrop-blur-xl rounded-[2rem] border border-white dark:border-white/10 px-8 py-10 text-center shadow-lg">
          <div className="w-10 h-10 rounded-full border-2 border-rose-500/20 border-t-[#e14974] animate-spin mx-auto mb-4" />
          <p className="text-sm text-slate-600 dark:text-slate-300">در حال بارگذاری بلیت دیجیتال...</p>
        </div>
      </div>
    );
  }

  if (error || !ticketData) {
    return (
      <div className="flex-grow flex items-center justify-center px-4 py-16">
        <div className="max-w-md w-full bg-white/95 dark:bg-[#111629]/92 backdrop-blur-xl rounded-[2rem] border border-white dark:border-white/10 p-8 text-center shadow-[0_24px_70px_-24px_rgba(15,23,42,0.12)] dark:shadow-[0_28px_80px_-24px_rgba(0,0,0,0.75)]">
          <div className="w-14 h-14 bg-red-500/10 text-red-500 dark:text-red-400 rounded-2xl flex items-center justify-center mx-auto mb-5">
            <SolarIcon name="alert-circle" className="w-7 h-7" />
          </div>
          <p className="text-slate-800 dark:text-slate-100 font-semibold text-sm mb-6 leading-relaxed">
            {error || 'بلیت معتبر نیست.'}
          </p>
          <button
            type="button"
            onClick={() => navigate('home')}
            className="inline-flex items-center justify-center gap-2 bg-gradient-to-l from-[#e14974] via-[#f0606b] to-[#f4824f] text-white font-bold px-8 py-3 rounded-full shadow-[0_12px_28px_-8px_rgba(240,96,107,0.55)] text-sm cursor-pointer transition-all hover:-translate-y-0.5"
          >
            <SolarIcon name="arrow-right" className="w-4 h-4 rtl:rotate-0 ltr:rotate-180" />
            <span>بازگشت به صفحه اصلی</span>
          </button>
        </div>
      </div>
    );
  }

  const { registrant, settings, qrCode } = ticketData;
  const eventDate = settings.event_date?.trim() || '';
  const startTime = settings.start_time?.trim() || '';
  const endTime = settings.end_time?.trim() || '';
  const timeText = startTime && endTime
    ? `${startTime} الی ${endTime}`
    : startTime || endTime || '';
  const venue = settings.venue?.trim() || '';
  const address = settings.address?.trim() || '';
  const placeText = venue && address ? `${venue} (${address})` : venue || address || '';
  const hasDetails = Boolean(eventDate || timeText || placeText);

  return (
    <div className="max-w-3xl w-full mx-auto px-3 sm:px-6 py-6 sm:py-12 transition-colors">
      <button
        type="button"
        onClick={() => navigate('home')}
        className="inline-flex items-center gap-2 text-slate-600 dark:text-slate-300 hover:text-[#e14974] dark:hover:text-rose-400 mb-5 text-sm font-medium transition-colors cursor-pointer print:hidden"
      >
        <SolarIcon name="arrow-right" className="w-4 h-4 rtl:rotate-0 ltr:rotate-180" />
        <span>بازگشت به صفحه اصلی</span>
      </button>

      {/* Boarding-Pass Inspired Digital Event Ticket */}
      <article
        ref={ticketPrintRef}
        className="printable-ticket bg-white/95 dark:bg-[#111629]/92 backdrop-blur-xl rounded-[2rem] sm:rounded-[2.5rem] border border-white dark:border-white/10 shadow-[0_24px_70px_-24px_rgba(15,23,42,0.14)] dark:shadow-[0_28px_80px_-24px_rgba(0,0,0,0.75)] overflow-hidden transition-colors"
      >
        {/* Top Coral Accent Ribbon */}
        <div className="h-1.5 w-full bg-gradient-to-l from-[#e14974] via-[#f0606b] to-[#f4824f]" />

        <div className="p-6 sm:p-10">
          {/* Header */}
          <div className="flex flex-wrap items-center justify-between gap-4 pb-6 mb-6 border-b border-dashed border-slate-200 dark:border-slate-700/80">
            <div className="flex items-center gap-3.5 min-w-0">
              <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-rose-500/15 to-orange-400/15 text-[#e14974] dark:text-rose-400 flex items-center justify-center shrink-0 overflow-hidden">
                {safeImageUrl(settings.header_logo_url) ? (
                  <img
                    src={safeImageUrl(settings.header_logo_url)}
                    alt={settings.event_title?.trim() || 'لوگو'}
                    referrerPolicy="no-referrer"
                    className="ticket-logo-img w-full h-full object-contain p-1 bg-white/95 dark:bg-slate-900/80"
                  />
                ) : (
                  <SolarIcon name={settings.header_icon || 'shield'} className="w-6 h-6" />
                )}
              </div>
              <div className="min-w-0">
                {settings.event_title?.trim() && (
                  <h2 className="text-lg sm:text-xl font-black text-slate-900 dark:text-white truncate">
                    {settings.event_title.trim()}
                  </h2>
                )}
                <p className="text-xs text-slate-500 dark:text-slate-400 font-medium">
                  بلیت دیجیتال رسمی ورود به رویداد
                </p>
              </div>
            </div>

            <div className="inline-flex items-center gap-1.5 text-emerald-600 dark:text-emerald-400 text-xs font-bold shrink-0">
              <SolarIcon name="check-circle" className="w-4 h-4" />
              <span>معتبر و تاییدشده</span>
            </div>
          </div>

          {/* Main Ticket Body */}
          <div className="ticket-print-body-grid grid grid-cols-1 md:grid-cols-12 gap-8 items-center mb-8">
            <div className="md:col-span-7 space-y-5 text-center md:text-start">
              <div>
                <span className="text-xs text-slate-500 dark:text-slate-400 block mb-1">
                  نام شرکت‌کننده
                </span>
                <span className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white">
                  {registrant.first_name} {registrant.last_name}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-4 pt-4 border-t border-slate-100 dark:border-white/5">
                <div>
                  <span className="text-xs text-slate-500 dark:text-slate-400 block mb-1">
                    شماره موبایل
                  </span>
                  <span className="text-sm font-semibold text-[#e14974] dark:text-rose-400 tabular-nums">
                    {registrant.mobile}
                  </span>
                </div>
                <div>
                  <span className="text-xs text-slate-500 dark:text-slate-400 block mb-1">
                    کد ملی
                  </span>
                  <span className="text-sm font-semibold text-slate-800 dark:text-slate-200 tabular-nums">
                    {registrant.national_id}
                  </span>
                </div>
              </div>

              <div className="pt-4 border-t border-slate-100 dark:border-white/5">
                <span className="text-xs text-slate-500 dark:text-slate-400 block mb-1">
                  سازمان / دستگاه
                </span>
                <span className="text-sm font-semibold text-slate-900 dark:text-white">
                  {registrant.organization}
                </span>
              </div>

              <div className="pt-4 border-t border-slate-100 dark:border-white/5">
                <span className="text-xs text-slate-500 dark:text-slate-400 block mb-1.5">
                  کد پیگیری اختصاصی
                </span>
                <span className="text-xs sm:text-sm font-mono font-bold text-slate-800 dark:text-slate-100 tabular-nums tracking-wider select-all">
                  {registrant.token}
                </span>
              </div>
            </div>

            <div className="md:col-span-5 flex flex-col items-center justify-center">
              <div className="bg-white dark:bg-slate-950 p-4 rounded-3xl border border-slate-200/80 dark:border-white/10 shadow-sm">
                <img
                  src={qrCode}
                  alt="کد QR بلیت دیجیتال"
                  className="w-44 h-44 sm:w-48 sm:h-48 mx-auto rounded-2xl"
                />
              </div>
              <span className="text-[11px] text-slate-500 dark:text-slate-400 mt-3 text-center">
                اسکن جهت احراز هویت در ورودی
              </span>
            </div>
          </div>

          {/* Optional Event Details */}
          {hasDetails && (
            <div className="ticket-print-meta-grid border-t border-dashed border-slate-200 dark:border-slate-700/80 pt-6 mb-8 grid grid-cols-1 sm:grid-cols-3 gap-4 text-sm">
              {eventDate && (
                <div className="flex items-start gap-2.5 text-slate-700 dark:text-slate-300">
                  <SolarIcon name="calendar" className="w-4 h-4 text-[#e14974] dark:text-rose-400 mt-0.5" />
                  <div>
                    <span className="block text-[11px] text-slate-500 dark:text-slate-400">تاریخ</span>
                    <strong className="font-semibold text-slate-900 dark:text-white tabular-nums">{eventDate}</strong>
                  </div>
                </div>
              )}
              {timeText && (
                <div className="flex items-start gap-2.5 text-slate-700 dark:text-slate-300">
                  <SolarIcon name="clock" className="w-4 h-4 text-[#e14974] dark:text-rose-400 mt-0.5" />
                  <div>
                    <span className="block text-[11px] text-slate-500 dark:text-slate-400">زمان</span>
                    <strong className="font-semibold text-slate-900 dark:text-white tabular-nums">{timeText}</strong>
                  </div>
                </div>
              )}
              {placeText && (
                <div className="flex items-start gap-2.5 text-slate-700 dark:text-slate-300">
                  <SolarIcon name="map-pin" className="w-4 h-4 text-[#e14974] dark:text-rose-400 mt-0.5" />
                  <div>
                    <span className="block text-[11px] text-slate-500 dark:text-slate-400">مکان</span>
                    <strong className="font-semibold text-slate-900 dark:text-white">{placeText}</strong>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Print Action */}
          <div className="flex justify-center print:hidden">
            <button
              type="button"
              onClick={() => printTicketElement(ticketPrintRef.current)}
              className="inline-flex items-center justify-center gap-2.5 bg-gradient-to-l from-[#e14974] via-[#f0606b] to-[#f4824f] text-white font-bold px-9 py-3.5 rounded-full transition-all shadow-[0_12px_30px_-8px_rgba(240,96,107,0.58)] hover:shadow-[0_16px_38px_-8px_rgba(240,96,107,0.75)] hover:-translate-y-0.5 text-sm cursor-pointer min-h-[48px]"
            >
              <SolarIcon name="printer" className="w-5 h-5" />
              <span>چاپ بلیت دیجیتال</span>
            </button>
          </div>
        </div>
      </article>
    </div>
  );
};
