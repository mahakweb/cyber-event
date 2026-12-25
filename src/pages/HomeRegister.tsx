import React, { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { SolarIcon } from '../components/SolarIcon';
import { api } from '../services/api';
import { EventSettings, Registrant } from '../types';
import { safeImageUrl } from '../utils/safeUrl';
import { printTicketElement, usePrintableTicket } from '../utils/printTicket';
import heroLightImg from '../assets/images/hero_cyber_boy_light_1797800058561.jpg';
import heroDarkImg from '../assets/images/hero_cyber_boy_dark_1797800058924.jpg';

interface HomeRegisterProps {
  settings: EventSettings | null;
  onRegistered: (token: string) => void;
}

export const HomeRegister: React.FC<HomeRegisterProps> = ({ settings, onRegistered }) => {
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [mobile, setMobile] = useState('');
  const [nationalId, setNationalId] = useState('');
  const [organization, setOrganization] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successData, setSuccessData] = useState<{ registrant: Registrant; qrCode: string } | null>(null);

  // Bottom sheet state (mounted + closing for smooth exit animation)
  const [isSheetMounted, setIsSheetMounted] = useState(false);
  const [isSheetClosing, setIsSheetClosing] = useState(false);
  const closeTimerRef = useRef<number | null>(null);

  // Subtle mobile drag-to-close gesture state
  const touchStartYRef = useRef<number | null>(null);
  const [dragOffsetY, setDragOffsetY] = useState(0);

  // Isolated print target for issued ticket QR card
  const ticketPrintRef = useRef<HTMLDivElement | null>(null);
  usePrintableTicket(ticketPrintRef, Boolean(successData && isSheetMounted));

  const openSheet = () => {
    if (closeTimerRef.current) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
    setDragOffsetY(0);
    setIsSheetClosing(false);
    setIsSheetMounted(true);
  };

  const closeSheet = () => {
    if (!isSheetMounted || isSheetClosing) return;
    setIsSheetClosing(true);
    closeTimerRef.current = window.setTimeout(() => {
      setIsSheetMounted(false);
      setIsSheetClosing(false);
      setDragOffsetY(0);
    }, 210);
  };

  useEffect(() => {
    return () => {
      if (closeTimerRef.current) window.clearTimeout(closeTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (!isSheetMounted) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeSheet();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isSheetMounted, isSheetClosing]);

  const handleTouchStart = (e: React.TouchEvent) => {
    touchStartYRef.current = e.touches[0].clientY;
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (touchStartYRef.current === null) return;
    const delta = e.touches[0].clientY - touchStartYRef.current;
    if (delta > 0) {
      setDragOffsetY(delta);
    }
  };

  const handleTouchEnd = () => {
    if (dragOffsetY > 90) {
      closeSheet();
    } else {
      setDragOffsetY(0);
    }
    touchStartYRef.current = null;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!firstName.trim() || !lastName.trim() || !mobile.trim() || !nationalId.trim() || !organization.trim()) {
      setError('لطفاً تمام فیلدهای فرم را با دقت پر کنید.');
      return;
    }

    setLoading(true);
    try {
      const res = await api.registerUser({
        first_name: firstName,
        last_name: lastName,
        mobile,
        national_id: nationalId,
        organization: organization.trim()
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
    printTicketElement(ticketPrintRef.current);
  };

  const handleResetAndClose = () => {
    setSuccessData(null);
    setFirstName('');
    setLastName('');
    setMobile('');
    setNationalId('');
    setOrganization('');
    setError(null);
    closeSheet();
  };

  const heroBadge = settings?.hero_badge_text?.trim() || '';
  const heroTitle = settings?.hero_title?.trim() || '';
  const heroDesc = settings?.event_description?.trim() || '';
  const eventDate = settings?.event_date?.trim() || '';
  const startTime = settings?.start_time?.trim() || '';
  const endTime = settings?.end_time?.trim() || '';
  const timeText = startTime && endTime
    ? `ساعت ${startTime} الی ${endTime}`
    : (startTime || endTime)
      ? `ساعت ${startTime || endTime}`
      : '';
  const venue = settings?.venue?.trim() || '';
  const metaParts = [
    eventDate ? { icon: 'calendar', text: eventDate } : null,
    timeText ? { icon: 'clock', text: timeText } : null,
    venue ? { icon: 'map-pin', text: venue } : null,
  ].filter(Boolean) as { icon: string; text: string }[];

  const registerBtnLabel = settings?.register_button_text?.trim() || 'ثبت‌نام در رویداد';
  const formHeading = settings?.register_form_title?.trim() || '';
  const registrationOpen = (settings?.registration_open ?? 1) === 1;
  const registrationClosedMessage = settings?.registration_closed_message?.trim() || 'مهلت ثبت‌نام رویداد به پایان رسیده است.';

  useEffect(() => {
    if (!registrationOpen && isSheetMounted && !successData) {
      closeSheet();
    }
  }, [registrationOpen]);

  return (
    <div className="flex-grow flex items-center justify-center px-3 sm:px-6 lg:px-8 py-4 sm:py-8 lg:py-10">
      {/* Main Elevated Hero Canvas (inspired by clean airy editorial reference) */}
      <section className="w-full max-w-7xl mx-auto bg-white/95 dark:bg-[#111629]/92 backdrop-blur-xl rounded-[2rem] sm:rounded-[2.5rem] border border-white dark:border-white/10 shadow-[0_24px_70px_-24px_rgba(15,23,42,0.12)] dark:shadow-[0_28px_80px_-24px_rgba(0,0,0,0.75)] overflow-hidden transition-colors">
        <div className="grid grid-cols-1 lg:grid-cols-12 items-center gap-8 sm:gap-10 lg:gap-12 p-6 sm:p-10 md:p-12 lg:p-14 xl:p-16">
          {/* Copy & Primary CTA Column (Start / Right in RTL) */}
          <div className="lg:col-span-5 flex flex-col items-center lg:items-start text-center lg:text-start order-1">
            {heroBadge && (
              <div className="inline-flex items-center gap-2 text-xs sm:text-sm font-semibold text-[#e14974] dark:text-rose-400 mb-4 sm:mb-5">
                {safeImageUrl(settings?.header_logo_url) ? (
                  <img
                    src={safeImageUrl(settings?.header_logo_url)}
                    alt=""
                    referrerPolicy="no-referrer"
                    className="w-4 h-4 object-contain"
                  />
                ) : (
                  <SolarIcon name={settings?.header_icon || 'shield'} className="w-4 h-4" />
                )}
                <span>{heroBadge}</span>
              </div>
            )}

            {heroTitle && (
              <h1 className="text-[clamp(2rem,4.4vw,3.6rem)] font-black text-slate-900 dark:text-white leading-[1.22] tracking-tight [text-wrap:balance] mb-5 sm:mb-6">
                {heroTitle}
              </h1>
            )}

            {heroDesc && (
              <p className="text-[15px] sm:text-base text-slate-600 dark:text-slate-300 leading-[1.9] max-w-md mb-8 sm:mb-10">
                {heroDesc}
              </p>
            )}

            {/* Primary CTA Button — Or Closed Registration Notice */}
            <div className="flex flex-wrap items-center justify-center lg:justify-start gap-4">
              {registrationOpen || successData ? (
                <button
                  type="button"
                  onClick={openSheet}
                  className="group inline-flex items-center justify-center gap-3 px-9 sm:px-11 py-4 rounded-full bg-gradient-to-l from-[#e14974] via-[#f0606b] to-[#f4824f] text-white font-bold text-sm sm:text-base shadow-[0_14px_34px_-8px_rgba(240,96,107,0.62)] hover:shadow-[0_18px_42px_-8px_rgba(240,96,107,0.78)] hover:-translate-y-0.5 active:translate-y-0 transition-all duration-200 cursor-pointer whitespace-nowrap min-h-[52px] focus:outline-none focus-visible:ring-4 focus-visible:ring-rose-500/30"
                >
                  <span>{successData ? 'مشاهده بلیت صادرشده' : registerBtnLabel}</span>
                  <SolarIcon
                    name={successData ? 'ticket' : 'arrow-left'}
                    className="w-5 h-5 transition-transform duration-200 group-hover:-translate-x-1"
                  />
                </button>
              ) : (
                <div className="inline-flex items-center gap-2.5 px-5 py-3.5 rounded-2xl bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-white/10 text-slate-700 dark:text-slate-200 text-sm font-semibold">
                  <SolarIcon name="lock" className="w-4 h-4 text-slate-500 dark:text-slate-400 shrink-0" />
                  <span>{registrationClosedMessage}</span>
                </div>
              )}
            </div>

            {/* Quiet Unboxed Event Metadata (Zero-Pill Discipline) */}
            {metaParts.length > 0 && (
              <div className="mt-8 sm:mt-10 pt-6 border-t border-slate-200/80 dark:border-white/10 w-full flex flex-wrap items-center justify-center lg:justify-start gap-x-4 gap-y-2.5 text-xs sm:text-[13px] text-slate-600 dark:text-slate-400">
                {metaParts.map((part, idx) => (
                  <React.Fragment key={part.icon}>
                    {idx > 0 && (
                      <span aria-hidden="true" className="text-slate-300 dark:text-slate-700 hidden sm:inline">
                        ·
                      </span>
                    )}
                    <span className="inline-flex items-center gap-1.5 font-medium tabular-nums">
                      <SolarIcon name={part.icon} className="w-4 h-4 text-[#e14974] dark:text-rose-400" />
                      <span>{part.text}</span>
                    </span>
                  </React.Fragment>
                ))}
              </div>
            )}
          </div>

          {/* Hero Visual Column (End / Left in RTL) */}
          <div className="lg:col-span-7 order-2 flex items-center justify-center">
            <div className="relative w-full max-w-[660px]">
              {/* Soft Pastel Glow Halo Behind Illustration */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -inset-3 sm:-inset-5 rounded-[2.5rem] sm:rounded-[3rem] bg-gradient-to-tr from-rose-200/50 via-amber-100/45 to-indigo-200/50 dark:from-rose-500/15 dark:via-orange-400/10 dark:to-indigo-500/20 blur-2xl opacity-80"
              />

              {/* Rounded Organic Frame Hosting Dual-Theme Editorial 3D Hero Art */}
              <div className="relative rounded-[1.75rem] sm:rounded-[2.5rem] lg:rounded-[2.75rem] overflow-hidden aspect-[4/3] bg-gradient-to-br from-[#fcebf0] via-[#fff3ea] to-[#edf0ff] dark:from-[#0f1424] dark:via-[#14192e] dark:to-[#101526] shadow-[0_22px_60px_-24px_rgba(240,96,107,0.28)] dark:shadow-[0_26px_65px_-24px_rgba(0,0,0,0.75)] border border-white/80 dark:border-white/10 animate-hero-float">
                {/* Light Mode Illustration */}
                <img
                  src={heroLightImg}
                  alt={heroTitle || 'تصویر هفته امنیت سایبری'}
                  referrerPolicy="no-referrer"
                  className="block dark:hidden w-full h-full object-cover select-none"
                />
                {/* Dark Mode Illustration */}
                <img
                  src={heroDarkImg}
                  alt={heroTitle || 'تصویر هفته امنیت سایبری'}
                  referrerPolicy="no-referrer"
                  className="hidden dark:block w-full h-full object-cover select-none"
                />
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Responsive Floating Rounded Bottom Sheet Modal for Registration (portaled above Navbar) */}
      {isSheetMounted && createPortal(
        <div
          className="fixed inset-0 z-[100] flex items-end justify-center p-0 sm:p-4 font-['Vazirmatn']"
          role="dialog"
          aria-modal="true"
          aria-label={formHeading || registerBtnLabel}
        >
          {/* Blurred Backdrop */}
          <div
            onClick={closeSheet}
            className={`fixed inset-0 bg-slate-950/45 dark:bg-black/65 backdrop-blur-sm ${
              isSheetClosing ? 'animate-backdrop-out' : 'animate-backdrop-in'
            }`}
          />

          {/* Floating Inset Rounded Bottom Sheet (NOT full-width on mobile, all 4 corners rounded!) */}
          <div
            style={dragOffsetY > 0 ? { transform: `translate3d(0, ${dragOffsetY}px, 0)` } : undefined}
            className={`relative z-10 w-[calc(100%-2rem)] max-w-[400px] sm:max-w-[480px] md:max-w-[520px] mb-4 sm:mb-6 bg-white dark:bg-[#13182a] border border-slate-200/80 dark:border-white/10 rounded-[2rem] sm:rounded-[2.25rem] shadow-[0_28px_80px_-16px_rgba(15,23,42,0.35)] dark:shadow-[0_32px_90px_-16px_rgba(0,0,0,0.85)] max-h-[88dvh] flex flex-col overflow-hidden ${
              isSheetClosing ? 'animate-sheet-out' : dragOffsetY > 0 ? '' : 'animate-sheet-in'
            }`}
          >
            {/* Drag Handle & Sheet Header */}
            <div
              onTouchStart={handleTouchStart}
              onTouchMove={handleTouchMove}
              onTouchEnd={handleTouchEnd}
              className="shrink-0 px-6 sm:px-7 pt-3 pb-3 border-b border-slate-100 dark:border-white/5 touch-none select-none"
            >
              <div className="w-11 h-1.5 rounded-full bg-slate-200 dark:bg-slate-700 mx-auto mb-3.5" />
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-rose-500/15 to-orange-400/15 text-[#e14974] dark:text-rose-400 flex items-center justify-center shrink-0">
                    <SolarIcon name={successData ? 'check-circle' : 'user'} className="w-5 h-5" />
                  </div>
                  <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white truncate">
                    {successData
                      ? 'ثبت‌نام با موفقیت انجام شد'
                      : formHeading || registerBtnLabel}
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={closeSheet}
                  aria-label="بستن"
                  className="w-9 h-9 rounded-full bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-500 dark:text-slate-300 flex items-center justify-center transition-colors shrink-0 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-rose-500/40"
                >
                  <SolarIcon name="x" className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Scrollable Body */}
            <div className="overflow-y-auto px-6 sm:px-7 py-5 sm:py-6">
              {successData ? (
                /* Success Ticket View inside Bottom Sheet */
                <div className="text-center">
                  <p className="text-slate-600 dark:text-slate-300 text-xs sm:text-sm mb-5 leading-relaxed">
                    کارت ورود و بلیت دیجیتال شما صادر شد. لطفاً کد QR زیر را ذخیره یا چاپ کنید.
                  </p>

                  <div
                    ref={ticketPrintRef}
                    className="printable-ticket bg-white dark:bg-slate-950 rounded-3xl border border-slate-200/90 dark:border-slate-800 overflow-hidden mb-6 text-center"
                  >
                    <div className="h-1.5 w-full bg-gradient-to-l from-[#e14974] via-[#f0606b] to-[#f4824f]" />
                    <div className="p-5 sm:p-6">
                      {/* Header shown on ticket card & print */}
                      <div className="flex items-center justify-center gap-2.5 pb-4 mb-4 border-b border-dashed border-slate-200 dark:border-slate-700/80">
                        <div className="w-10 h-10 rounded-xl bg-rose-500/10 text-[#e14974] dark:text-rose-400 flex items-center justify-center shrink-0 overflow-hidden">
                          {safeImageUrl(settings?.header_logo_url) ? (
                            <img
                              src={safeImageUrl(settings?.header_logo_url)}
                              alt={settings?.event_title?.trim() || 'لوگو'}
                              referrerPolicy="no-referrer"
                              className="ticket-logo-img w-full h-full object-contain p-1 bg-white"
                            />
                          ) : (
                            <SolarIcon name={settings?.header_icon || 'shield'} className="w-5 h-5" />
                          )}
                        </div>
                        <div className="text-start min-w-0">
                          {settings?.event_title?.trim() && (
                            <div className="text-sm sm:text-base font-black text-slate-900 dark:text-white truncate">
                              {settings.event_title.trim()}
                            </div>
                          )}
                          <div className="text-[11px] text-slate-500 dark:text-slate-400">
                            بلیت دیجیتال رسمی ورود به رویداد
                          </div>
                        </div>
                      </div>

                      <div className="bg-slate-50 dark:bg-slate-900/70 p-3.5 rounded-2xl border border-slate-200/80 dark:border-slate-800 mb-4 inline-block">
                        <img
                          src={successData.qrCode}
                          alt="QR بلیت دیجیتال"
                          className="w-40 h-40 sm:w-44 sm:h-44 mx-auto rounded-xl"
                        />
                        <div className="mt-2.5 text-[11px] sm:text-xs text-[#e14974] dark:text-rose-400 font-bold tabular-nums tracking-wider select-all">
                          کد پیگیری: {successData.registrant.token}
                        </div>
                      </div>

                      <div className="bg-slate-50 dark:bg-slate-900/70 border border-slate-200/70 dark:border-white/5 rounded-2xl p-4 text-start space-y-2 text-xs sm:text-sm">
                        <div className="flex justify-between gap-3">
                          <span className="text-slate-500 dark:text-slate-400">نام و نام خانوادگی:</span>
                          <span className="font-bold text-slate-900 dark:text-white">
                            {successData.registrant.first_name} {successData.registrant.last_name}
                          </span>
                        </div>
                        <div className="flex justify-between gap-3">
                          <span className="text-slate-500 dark:text-slate-400">شماره موبایل:</span>
                          <span className="text-[#e14974] dark:text-rose-400 font-semibold tabular-nums" dir="ltr">
                            {successData.registrant.mobile}
                          </span>
                        </div>
                        <div className="flex justify-between gap-3">
                          <span className="text-slate-500 dark:text-slate-400">کد ملی:</span>
                          <span className="text-slate-800 dark:text-slate-200 font-medium tabular-nums" dir="ltr">
                            {successData.registrant.national_id}
                          </span>
                        </div>
                        <div className="flex justify-between gap-3">
                          <span className="text-slate-500 dark:text-slate-400">سازمان / دستگاه:</span>
                          <span className="font-medium text-slate-900 dark:text-white">
                            {successData.registrant.organization}
                          </span>
                        </div>
                      </div>

                      {metaParts.length > 0 && (
                        <div className="mt-4 pt-3.5 border-t border-dashed border-slate-200 dark:border-slate-700/80 flex flex-wrap items-center justify-center gap-x-4 gap-y-1.5 text-[11px] text-slate-600 dark:text-slate-400">
                          {metaParts.map((part) => (
                            <span key={part.icon} className="inline-flex items-center gap-1 tabular-nums">
                              <SolarIcon name={part.icon} className="w-3.5 h-3.5 text-[#e14974] dark:text-rose-400" />
                              <span>{part.text}</span>
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-col sm:flex-row gap-3">
                    <button
                      type="button"
                      onClick={handlePrint}
                      className="flex-1 flex items-center justify-center gap-2 bg-gradient-to-l from-[#e14974] via-[#f0606b] to-[#f4824f] text-white font-bold px-5 py-3 rounded-full transition-all shadow-[0_10px_24px_-8px_rgba(240,96,107,0.55)] text-sm cursor-pointer"
                    >
                      <SolarIcon name="printer" className="w-4 h-4" />
                      <span>چاپ بلیت</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const token = successData.registrant.token;
                        closeSheet();
                        onRegistered(token);
                      }}
                      className="flex-1 flex items-center justify-center gap-2 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 font-semibold px-5 py-3 rounded-full transition-colors text-sm cursor-pointer"
                    >
                      <span>مشاهده کامل بلیت</span>
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={handleResetAndClose}
                    className="mt-4 text-xs text-slate-500 dark:text-slate-400 hover:text-[#e14974] dark:hover:text-rose-400 transition-colors cursor-pointer"
                  >
                    بستن و ثبت‌نام نفر جدید
                  </button>
                </div>
              ) : (
                /* Registration Form inside Bottom Sheet */
                <form onSubmit={handleSubmit} className="space-y-4">
                  {error && (
                    <div className="p-3.5 rounded-2xl bg-red-500/10 border border-red-500/25 text-red-600 dark:text-red-400 flex items-center gap-2.5 text-xs sm:text-sm">
                      <SolarIcon name="alert-circle" className="w-5 h-5 shrink-0" />
                      <span>{error}</span>
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div>
                      <label className="block text-xs sm:text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                        نام
                      </label>
                      <input
                        type="text"
                        value={firstName}
                        onChange={(e) => setFirstName(e.target.value)}
                        className="w-full bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-700/80 rounded-2xl px-4 py-3 text-slate-900 dark:text-white focus:outline-none focus:border-rose-400 focus:ring-4 focus:ring-rose-500/10 transition-all text-sm"
                        required
                      />
                    </div>
                    <div>
                      <label className="block text-xs sm:text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                        نام خانوادگی
                      </label>
                      <input
                        type="text"
                        value={lastName}
                        onChange={(e) => setLastName(e.target.value)}
                        className="w-full bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-700/80 rounded-2xl px-4 py-3 text-slate-900 dark:text-white focus:outline-none focus:border-rose-400 focus:ring-4 focus:ring-rose-500/10 transition-all text-sm"
                        required
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div>
                      <label className="text-xs sm:text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5 flex items-center gap-1.5">
                        <SolarIcon name="phone" className="w-4 h-4 text-[#e14974] dark:text-rose-400" />
                        <span>شماره موبایل (۱۱ رقم)</span>
                      </label>
                      <input
                        type="tel"
                        inputMode="numeric"
                        value={mobile}
                        onChange={(e) => setMobile(e.target.value)}
                        maxLength={11}
                        className="w-full bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-700/80 rounded-2xl px-4 py-3 text-slate-900 dark:text-white focus:outline-none focus:border-rose-400 focus:ring-4 focus:ring-rose-500/10 transition-all text-sm tabular-nums"
                        required
                      />
                    </div>

                    <div>
                      <label className="text-xs sm:text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5 flex items-center gap-1.5">
                        <SolarIcon name="credit-card" className="w-4 h-4 text-[#e14974] dark:text-rose-400" />
                        <span>کد ملی (۱۰ رقم)</span>
                      </label>
                      <input
                        type="text"
                        inputMode="numeric"
                        value={nationalId}
                        onChange={(e) => setNationalId(e.target.value)}
                        maxLength={10}
                        className="w-full bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-700/80 rounded-2xl px-4 py-3 text-slate-900 dark:text-white focus:outline-none focus:border-rose-400 focus:ring-4 focus:ring-rose-500/10 transition-all text-sm tabular-nums"
                        required
                      />
                    </div>
                  </div>

                  <div>
                    <label className="text-xs sm:text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5 flex items-center gap-1.5">
                      <SolarIcon name="building" className="w-4 h-4 text-[#e14974] dark:text-rose-400" />
                      <span>سازمان / دستگاه</span>
                    </label>
                    <input
                      type="text"
                      value={organization}
                      onChange={(e) => setOrganization(e.target.value)}
                      placeholder="نام سازمان یا دستگاه اجرایی"
                      className="w-full bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-700/80 rounded-2xl px-4 py-3 text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:border-rose-400 focus:ring-4 focus:ring-rose-500/10 transition-all text-sm"
                      required
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full mt-2 bg-gradient-to-l from-[#e14974] via-[#f0606b] to-[#f4824f] text-white font-bold py-3.5 rounded-full transition-all shadow-[0_12px_30px_-8px_rgba(240,96,107,0.6)] hover:shadow-[0_16px_36px_-8px_rgba(240,96,107,0.75)] disabled:opacity-50 flex items-center justify-center gap-2 text-sm sm:text-base cursor-pointer min-h-[48px]"
                  >
                    {loading ? (
                      <span>در حال پردازش و ثبت‌نام...</span>
                    ) : (
                      <span>{registerBtnLabel}</span>
                    )}
                  </button>
                </form>
              )}
            </div>
          </div>
        </div>,
        document.body
      )}
    </div>
  );
};
