import React, { useState, useEffect, useMemo } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  PieChart,
  Pie,
  Cell,
  Legend,
} from 'recharts';
import { SolarIcon } from './SolarIcon';
import { api } from '../services/api';
import { ReportOverview, ReportQuestionSummary, ReportParticipantSummary } from '../types';
import { exportCsv, parseTableFile } from '../utils/spreadsheet';
import { formatWinnerBadge } from '../utils/winnerLabel';

interface AdminReportsTabProps {
  winnerRankLabel?: string;
  onNotice: (success: boolean, text: string) => void;
  requestConfirm: (cfg: {
    title: string;
    description: string;
    confirmLabel: string;
    tone?: 'danger' | 'warning' | 'primary' | 'success';
    icon?: string;
    action: () => Promise<void> | void;
  }) => void;
}

const cardClass =
  'bg-white/95 dark:bg-[#111629]/92 backdrop-blur-xl border border-white dark:border-white/10 rounded-[1.75rem] sm:rounded-[2rem] p-5 sm:p-7 shadow-[0_18px_50px_-24px_rgba(15,23,42,0.12)] dark:shadow-[0_22px_60px_-24px_rgba(0,0,0,0.7)] transition-colors';

const ChartTooltip = ({ active, payload, label }: any) => {
  if (!active || !Array.isArray(payload) || payload.length === 0) return null;
  return (
    <div
      dir="rtl"
      className="rounded-2xl bg-white/95 dark:bg-slate-900/95 border border-slate-200 dark:border-white/10 shadow-xl px-3.5 py-2.5 text-xs space-y-1"
    >
      {label && <div className="font-bold text-slate-900 dark:text-white mb-1">{label}</div>}
      {payload.map((entry: any, idx: number) => (
        <div key={idx} className="flex items-center justify-between gap-4 text-slate-700 dark:text-slate-200 tabular-nums">
          <span className="inline-flex items-center gap-1.5">
            <span
              className="w-2.5 h-2.5 rounded-full shrink-0"
              style={{ backgroundColor: entry.color || entry.payload?.fill || '#e14974' }}
            />
            <span>{entry.name}</span>
          </span>
          <strong className="font-black">{entry.value}</strong>
        </div>
      ))}
    </div>
  );
};

export const AdminReportsTab: React.FC<AdminReportsTabProps> = ({
  winnerRankLabel,
  onNotice,
  requestConfirm,
}) => {
  const [report, setReport] = useState<ReportOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [subView, setSubView] = useState<'questions' | 'participants'>('questions');
  const [expandedQuestionId, setExpandedQuestionId] = useState<number | null>(null);
  const [questionFilter, setQuestionFilter] = useState<'all' | 'correct' | 'wrong' | 'winner' | 'eligible'>('all');
  const [questionSearch, setQuestionSearch] = useState('');

  const [participantSearch, setParticipantSearch] = useState('');
  const [participantSort, setParticipantSort] = useState<'correct' | 'score' | 'answered' | 'name'>('correct');
  const [participantWinnerFilter, setParticipantWinnerFilter] = useState<'all' | 'winners' | 'non_winners'>('all');
  const [expandedParticipantId, setExpandedParticipantId] = useState<number | null>(null);

  const [importing, setImporting] = useState(false);

  const loadReport = async () => {
    setLoading(true);
    try {
      const data: ReportOverview = await api.getReportsOverview();
      setReport(data);
      if (data?.questions?.length > 0 && expandedQuestionId === null) {
        const firstWithAnswers = data.questions.find((q) => q.total_answered > 0);
        if (firstWithAnswers) setExpandedQuestionId(firstWithAnswers.id);
      }
    } catch {
      onNotice(false, 'خطا در بارگذاری گزارش و آمار مسابقه.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadReport();
  }, []);

  const questionChartData = useMemo(() => {
    if (!report) return [];
    return report.questions.map((q) => ({
      name: `سوال ${q.number}`,
      صحیح: q.correct_count,
      اشتباه: q.wrong_count,
      دقت: q.accuracy_percent,
    }));
  }, [report]);

  const accuracyPieData = useMemo(() => {
    if (!report) return [];
    return [
      { name: 'پاسخ صحیح', value: report.summary.total_correct, color: '#10b981' },
      { name: 'پاسخ اشتباه', value: report.summary.total_wrong, color: '#f43f5e' },
    ].filter((d) => d.value > 0);
  }, [report]);

  const orgChartData = useMemo(() => {
    if (!report) return [];
    return report.organizations.slice(0, 8).map((o) => ({
      name: o.name.length > 20 ? `${o.name.slice(0, 20)}…` : o.name,
      fullName: o.name,
      صحیح: o.total_correct,
      اشتباه: o.total_wrong,
      شرکت‌کننده: o.total_participants,
    }));
  }, [report]);

  const filteredParticipants = useMemo(() => {
    if (!report) return [];
    const q = participantSearch.trim().toLowerCase();
    return report.participants
      .filter((p) => {
        if (participantWinnerFilter === 'winners' && !p.has_won) return false;
        if (participantWinnerFilter === 'non_winners' && p.has_won) return false;
        if (!q) return true;
        return (
          `${p.first_name} ${p.last_name}`.toLowerCase().includes(q) ||
          (p.organization || '').toLowerCase().includes(q) ||
          (p.mobile || '').toLowerCase().includes(q) ||
          (p.national_id || '').toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        if (participantSort === 'score') return b.score - a.score || b.correct_count - a.correct_count;
        if (participantSort === 'answered') return b.total_answered - a.total_answered || b.correct_count - a.correct_count;
        if (participantSort === 'name') return `${a.last_name} ${a.first_name}`.localeCompare(`${b.last_name} ${b.first_name}`, 'fa');
        return b.correct_count - a.correct_count || b.score - a.score;
      });
  }, [report, participantSearch, participantSort, participantWinnerFilter]);

  const handleExportQuestionsSummary = () => {
    if (!report) return;
    const headers = [
      'شماره سوال',
      'متن سوال',
      'پاسخ صحیح',
      'تعداد کل پاسخ',
      'تعداد صحیح',
      'تعداد اشتباه',
      'درصد صحیح',
      'واجد شرایط قرعه‌کشی',
      'نام برنده',
      'موبایل برنده',
      'سازمان برنده',
      'برچسب برنده',
    ];
    const rows = report.questions.map((q) => [
      q.number,
      q.text,
      q.correct_answer,
      q.total_answered,
      q.correct_count,
      q.wrong_count,
      `${q.accuracy_percent}%`,
      q.eligible_count,
      q.winner ? `${q.winner.first_name} ${q.winner.last_name}` : '',
      q.winner?.mobile || '',
      q.winner?.organization || '',
      q.winner ? formatWinnerBadge(q.winner, winnerRankLabel) : '',
    ]);
    exportCsv(`cyber_report_questions_${new Date().toISOString().slice(0, 10)}.csv`, headers, rows);
    onNotice(true, 'فایل خلاصه سوالات با موفقیت دانلود شد.');
  };

  const handleExportFullAnswersLog = () => {
    if (!report) return;
    const headers = [
      'شماره سوال',
      'شناسه سوال',
      'متن سوال',
      'نام',
      'نام خانوادگی',
      'موبایل',
      'کد ملی',
      'سازمان',
      'پاسخ انتخاب‌شده',
      'وضعیت',
      'برنده این سوال',
      'زمان پاسخ',
    ];
    const rows: any[][] = [];
    for (const q of report.questions) {
      for (const r of q.respondents) {
        rows.push([
          q.number,
          q.id,
          q.text,
          r.first_name,
          r.last_name,
          r.mobile,
          r.national_id,
          r.organization,
          r.selected_answer,
          r.is_correct === 1 ? 'صحیح' : 'اشتباه',
          r.is_question_winner ? 'بله' : 'خیر',
          r.answered_at,
        ]);
      }
    }
    exportCsv(`cyber_report_full_answers_${new Date().toISOString().slice(0, 10)}.csv`, headers, rows);
    onNotice(true, 'فایل لاگ کامل پاسخ‌ها با موفقیت دانلود شد.');
  };

  const handleExportParticipantsSummary = () => {
    if (!report) return;
    const headers = [
      'نام',
      'نام خانوادگی',
      'موبایل',
      'کد ملی',
      'سازمان',
      'تعداد سوالات پاسخ‌داده‌شده',
      'پاسخ صحیح',
      'پاسخ اشتباه',
      'امتیاز',
      'درصد دقت',
      'برنده شده',
      'جوایز',
    ];
    const rows = report.participants.map((p) => [
      p.first_name,
      p.last_name,
      p.mobile,
      p.national_id,
      p.organization,
      p.total_answered,
      p.correct_count,
      p.wrong_count,
      p.score,
      `${p.accuracy_percent}%`,
      p.has_won ? 'بله' : 'خیر',
      p.won_prizes.join(' | '),
    ]);
    exportCsv(`cyber_report_participants_${new Date().toISOString().slice(0, 10)}.csv`, headers, rows);
    onNotice(true, 'فایل لیست کلی شرکت‌کنندگان با موفقیت دانلود شد.');
  };

  const handleExportSingleQuestion = (q: ReportQuestionSummary) => {
    const headers = [
      'نام',
      'نام خانوادگی',
      'موبایل',
      'کد ملی',
      'سازمان',
      'پاسخ انتخاب‌شده',
      'وضعیت',
      'برنده این سوال',
      'زمان پاسخ',
    ];
    const rows = q.respondents.map((r) => [
      r.first_name,
      r.last_name,
      r.mobile,
      r.national_id,
      r.organization,
      r.selected_answer,
      r.is_correct === 1 ? 'صحیح' : 'اشتباه',
      r.is_question_winner ? 'بله' : 'خیر',
      r.answered_at,
    ]);
    exportCsv(`cyber_question_${q.number}_respondents_${new Date().toISOString().slice(0, 10)}.csv`, headers, rows);
    onNotice(true, `لیست پاسخ‌دهندگان سوال ${q.number} دانلود شد.`);
  };

  const handleExportJson = () => {
    if (!report) return;
    const blob = new Blob([JSON.stringify(report, null, 2)], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `cyber_report_full_${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    onNotice(true, 'فایل JSON گزارش کامل با موفقیت دانلود شد.');
  };

  const handleImportAnswersFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const parsed = await parseTableFile(file);
      if (!parsed.length) {
        onNotice(false, 'فایل انتخاب‌شده خالی یا نامعتبر است.');
        return;
      }
      requestConfirm({
        title: `ایمپورت ${parsed.length} ردیف گزارش پاسخ`,
        description:
          'ردیف‌ها بر اساس شماره موبایل یا کد ملی شرکت‌کننده و شماره/شناسه/متن سوال تطبیق داده می‌شوند و امتیازها به‌صورت خودکار محاسبه خواهد شد.',
        confirmLabel: 'شروع ایمپورت',
        tone: 'primary',
        icon: 'upload',
        action: async () => {
          setImporting(true);
          try {
            const res = await api.importReportAnswers(parsed);
            const msg = `ایمپورت انجام شد: ${res.imported} پاسخ جدید، ${res.updated} بروزرسانی، ${res.skipped} رد شده.`;
            onNotice(res.imported > 0 || res.updated > 0, res.errors?.length ? `${msg} (${res.errors[0]})` : msg);
            await loadReport();
          } catch (err: any) {
            onNotice(false, err.response?.data?.error || 'خطا در ایمپورت گزارش پاسخ‌ها.');
          } finally {
            setImporting(false);
          }
        },
      });
    } catch {
      onNotice(false, 'خطا در خواندن فایل CSV / Excel.');
    }
  };

  if (loading && !report) {
    return (
      <div className={cardClass}>
        <div className="py-16 text-center text-sm text-slate-500 dark:text-slate-400">
          در حال آماده‌سازی گزارش، نمودارها و آمار سوالات...
        </div>
      </div>
    );
  }

  if (!report) {
    return (
      <div className={cardClass}>
        <div className="py-12 text-center space-y-3">
          <p className="text-sm text-slate-600 dark:text-slate-300">گزارشی برای نمایش در دسترس نیست.</p>
          <button
            type="button"
            onClick={() => void loadReport()}
            className="px-5 py-2 rounded-full bg-[#e14974] text-white text-xs font-bold cursor-pointer"
          >
            تلاش مجدد
          </button>
        </div>
      </div>
    );
  }

  const { summary } = report;

  return (
    <div className="space-y-6">
      {/* Header + Export / Import Toolbar */}
      <div className={cardClass}>
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <h3 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white flex items-center gap-2.5">
              <SolarIcon name="award" className="w-6 h-6 text-[#e14974] dark:text-rose-400" />
              <span>مرکز گزارش‌گیری، نمودارها و لاگ مسابقه</span>
            </h3>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
              بررسی کامل عملکرد هر سوال، لیست شرکت‌کنندگان، آمار سازمان‌ها و خروجی/ورودی فایل‌های اکسل و JSON
            </p>
          </div>
          <button
            type="button"
            onClick={() => void loadReport()}
            disabled={loading}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-full bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold transition-colors cursor-pointer disabled:opacity-50 self-start lg:self-auto"
          >
            <SolarIcon name="clock" className="w-4 h-4" />
            <span>{loading ? 'در حال بروزرسانی...' : 'بروزرسانی آمار'}</span>
          </button>
        </div>

        {/* Export / Import actions */}
        <div className="mt-5 pt-5 border-t border-slate-100 dark:border-white/5 flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={handleExportQuestionsSummary}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-emerald-500/12 hover:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border border-emerald-500/25 text-xs font-bold cursor-pointer transition-colors"
          >
            <SolarIcon name="download" className="w-4 h-4" />
            <span>خروجی CSV خلاصه سوالات</span>
          </button>
          <button
            type="button"
            onClick={handleExportFullAnswersLog}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-indigo-500/12 hover:bg-indigo-500/20 text-indigo-700 dark:text-indigo-300 border border-indigo-500/25 text-xs font-bold cursor-pointer transition-colors"
          >
            <SolarIcon name="download" className="w-4 h-4" />
            <span>خروجی CSV تمام پاسخ‌ها</span>
          </button>
          <button
            type="button"
            onClick={handleExportParticipantsSummary}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-rose-500/12 hover:bg-rose-500/20 text-[#e14974] dark:text-rose-300 border border-rose-500/25 text-xs font-bold cursor-pointer transition-colors"
          >
            <SolarIcon name="download" className="w-4 h-4" />
            <span>خروجی CSV شرکت‌کنندگان</span>
          </button>
          <button
            type="button"
            onClick={handleExportJson}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold cursor-pointer transition-colors"
          >
            <SolarIcon name="file-text" className="w-4 h-4" />
            <span>گزارش کامل JSON</span>
          </button>
          <label className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-amber-500/12 hover:bg-amber-500/20 text-amber-800 dark:text-amber-300 border border-amber-500/25 text-xs font-bold cursor-pointer transition-colors">
            <SolarIcon name="upload" className="w-4 h-4" />
            <span>{importing ? 'در حال ایمپورت...' : 'ایمپورت پاسخ‌ها (CSV/Excel)'}</span>
            <input
              type="file"
              accept=".csv,.xlsx,.xls"
              onChange={handleImportAnswersFile}
              disabled={importing}
              className="hidden"
            />
          </label>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 tabular-nums">
        <div className={`${cardClass} !p-5`}>
          <span className="text-xs text-slate-500 dark:text-slate-400 block mb-1">کل شرکت‌کنندگان در سوالات</span>
          <div className="text-2xl sm:text-3xl font-black text-slate-900 dark:text-white">{summary.total_participants}</div>
          <span className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 block">
            از {summary.total_registrants} ثبت‌نام ({summary.completion_rate}%)
          </span>
        </div>
        <div className={`${cardClass} !p-5`}>
          <span className="text-xs text-slate-500 dark:text-slate-400 block mb-1">کل پاسخ‌های ثبت‌شده</span>
          <div className="text-2xl sm:text-3xl font-black text-indigo-600 dark:text-indigo-400">{summary.total_answers}</div>
          <span className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 block">
            در {summary.total_questions} سوال مسابقه
          </span>
        </div>
        <div className={`${cardClass} !p-5`}>
          <span className="text-xs text-slate-500 dark:text-slate-400 block mb-1">درصد پاسخ صحیح</span>
          <div className="text-2xl sm:text-3xl font-black text-emerald-600 dark:text-emerald-400">
            {summary.accuracy_percent}%
          </div>
          <span className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 block">
            {summary.total_correct} صحیح · {summary.total_wrong} اشتباه
          </span>
        </div>
        <div className={`${cardClass} !p-5`}>
          <span className="text-xs text-slate-500 dark:text-slate-400 block mb-1">برندگان ثبت‌شده</span>
          <div className="text-2xl sm:text-3xl font-black text-[#e14974] dark:text-rose-400">{summary.total_winners}</div>
          <span className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 block">
            برچسب فعلی: {(winnerRankLabel || '').trim() || 'سوال'}
          </span>
        </div>
      </div>

      {/* Charts Grid */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-5">
        {/* Stacked bar chart: per-question correct vs wrong */}
        <div className={`${cardClass} xl:col-span-2`}>
          <div className="flex items-center justify-between gap-2 mb-4">
            <h4 className="text-sm sm:text-base font-black text-slate-900 dark:text-white">
              نمودار پاسخ‌های صحیح و اشتباه به تفکیک سوال
            </h4>
            <span className="text-[11px] text-slate-500 dark:text-slate-400">تعداد پاسخ</span>
          </div>
          {summary.total_answers === 0 ? (
            <div className="h-[260px] flex items-center justify-center text-sm text-slate-500 dark:text-slate-400 bg-slate-50/70 dark:bg-slate-950/40 rounded-2xl border border-dashed border-slate-200 dark:border-white/10">
              هنوز پاسخی برای ترسیم نمودار ثبت نشده است.
            </div>
          ) : (
            <div className="h-[270px] w-full" dir="ltr">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={questionChartData} margin={{ top: 8, right: 12, left: 0, bottom: 8 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.22)" />
                  <XAxis dataKey="name" tick={{ fill: '#64748b', fontSize: 11 }} />
                  <YAxis allowDecimals={false} tick={{ fill: '#64748b', fontSize: 11 }} />
                  <Tooltip content={<ChartTooltip />} />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                  <Bar dataKey="صحیح" stackId="a" fill="#10b981" radius={[0, 0, 0, 0]} />
                  <Bar dataKey="اشتباه" stackId="a" fill="#f43f5e" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        {/* Donut chart: overall correct vs wrong */}
        <div className={cardClass}>
          <h4 className="text-sm sm:text-base font-black text-slate-900 dark:text-white mb-4">
            نسبت کلی صحیح به اشتباه
          </h4>
          {accuracyPieData.length === 0 ? (
            <div className="h-[260px] flex items-center justify-center text-sm text-slate-500 dark:text-slate-400 bg-slate-50/70 dark:bg-slate-950/40 rounded-2xl border border-dashed border-slate-200 dark:border-white/10">
              داده‌ای ثبت نشده است.
            </div>
          ) : (
            <div className="h-[270px] w-full" dir="ltr">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={accuracyPieData}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="48%"
                    innerRadius={56}
                    outerRadius={88}
                    paddingAngle={4}
                  >
                    {accuracyPieData.map((entry, index) => (
                      <Cell key={index} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip content={<ChartTooltip />} />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                </PieChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </div>

      {/* Organization Participation Bar Chart */}
      {orgChartData.length > 0 && summary.total_answers > 0 && (
        <div className={cardClass}>
          <h4 className="text-sm sm:text-base font-black text-slate-900 dark:text-white mb-4">
            مشارکت و عملکرد سازمان‌های برتر (پاسخ صحیح / اشتباه)
          </h4>
          <div className="h-[260px] w-full" dir="ltr">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={orgChartData} margin={{ top: 8, right: 12, left: 0, bottom: 20 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.22)" />
                <XAxis dataKey="name" tick={{ fill: '#64748b', fontSize: 11 }} interval={0} />
                <YAxis allowDecimals={false} tick={{ fill: '#64748b', fontSize: 11 }} />
                <Tooltip content={<ChartTooltip />} />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Bar dataKey="صحیح" fill="#10b981" radius={[6, 6, 0, 0]} />
                <Bar dataKey="اشتباه" fill="#fb7185" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      {/* Sub-view Switcher: Per-Question vs Overall Participants */}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setSubView('questions')}
          className={`px-5 py-2.5 rounded-full text-sm font-bold transition-all cursor-pointer ${
            subView === 'questions'
              ? 'bg-gradient-to-l from-[#e14974] to-[#f4824f] text-white shadow-sm'
              : 'bg-white/90 dark:bg-[#111629]/90 border border-slate-200 dark:border-white/10 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
          }`}
        >
          آمار و پاسخ‌دهندگان به تفکیک سوال ({report.questions.length})
        </button>
        <button
          type="button"
          onClick={() => setSubView('participants')}
          className={`px-5 py-2.5 rounded-full text-sm font-bold transition-all cursor-pointer ${
            subView === 'participants'
              ? 'bg-gradient-to-l from-[#e14974] to-[#f4824f] text-white shadow-sm'
              : 'bg-white/90 dark:bg-[#111629]/90 border border-slate-200 dark:border-white/10 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
          }`}
        >
          لیست کلی شرکت‌کنندگان ({report.participants.length})
        </button>
      </div>

      {/* Sub-view 1: Per-Question Detailed Report */}
      {subView === 'questions' && (
        <div className="space-y-4">
          {report.questions.map((q) => {
            const isOpen = expandedQuestionId === q.id;
            const searchTerm = questionSearch.trim().toLowerCase();
            const filteredResp = isOpen
              ? q.respondents.filter((r) => {
                  if (questionFilter === 'correct' && r.is_correct !== 1) return false;
                  if (questionFilter === 'wrong' && r.is_correct !== 0) return false;
                  if (questionFilter === 'winner' && !r.is_question_winner) return false;
                  if (questionFilter === 'eligible' && !r.eligible) return false;
                  if (!searchTerm) return true;
                  return (
                    `${r.first_name} ${r.last_name}`.toLowerCase().includes(searchTerm) ||
                    (r.organization || '').toLowerCase().includes(searchTerm) ||
                    (r.mobile || '').toLowerCase().includes(searchTerm) ||
                    (r.selected_answer || '').toLowerCase().includes(searchTerm)
                  );
                })
              : [];

            return (
              <div key={q.id} className={`${cardClass} !p-5 sm:!p-6 space-y-4`}>
                <div
                  role="button"
                  tabIndex={0}
                  onClick={() => {
                    if (isOpen) {
                      setExpandedQuestionId(null);
                    } else {
                      setExpandedQuestionId(q.id);
                      setQuestionFilter('all');
                      setQuestionSearch('');
                    }
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setExpandedQuestionId(isOpen ? null : q.id);
                    }
                  }}
                  className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 cursor-pointer"
                >
                  <div className="space-y-1.5 min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="px-2.5 py-0.5 rounded-full bg-rose-500/12 text-[#e14974] dark:text-rose-400 font-black tabular-nums">
                        سوال {q.number}
                      </span>
                      {q.winner && (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 font-bold">
                          <SolarIcon name="trophy" className="w-3.5 h-3.5" />
                          <span>
                            برنده: {q.winner.first_name} {q.winner.last_name} ({formatWinnerBadge(q.winner, winnerRankLabel)})
                          </span>
                        </span>
                      )}
                      {!q.winner && q.total_answered > 0 && (
                        <span className="text-[11px] text-slate-500 dark:text-slate-400">بدون برنده ثبت‌شده</span>
                      )}
                    </div>
                    <h4 className="font-bold text-slate-900 dark:text-white text-sm sm:text-base leading-relaxed">
                      {q.text}
                    </h4>
                    <div className="text-xs text-slate-500 dark:text-slate-400">
                      پاسخ صحیح: <strong className="text-emerald-700 dark:text-emerald-400">{q.correct_answer}</strong>
                    </div>
                  </div>

                  {/* Quick inline counts */}
                  <div className="flex flex-wrap items-center gap-2 shrink-0 tabular-nums">
                    <div className="px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800/80 text-center min-w-[66px]">
                      <div className="text-[10px] text-slate-500 dark:text-slate-400">پاسخ</div>
                      <div className="text-sm font-black text-slate-900 dark:text-white">{q.total_answered}</div>
                    </div>
                    <div className="px-3 py-1.5 rounded-xl bg-emerald-500/10 text-center min-w-[66px]">
                      <div className="text-[10px] text-emerald-700 dark:text-emerald-400">صحیح</div>
                      <div className="text-sm font-black text-emerald-600 dark:text-emerald-400">{q.correct_count}</div>
                    </div>
                    <div className="px-3 py-1.5 rounded-xl bg-rose-500/10 text-center min-w-[66px]">
                      <div className="text-[10px] text-[#e14974] dark:text-rose-400">اشتباه</div>
                      <div className="text-sm font-black text-[#e14974] dark:text-rose-400">{q.wrong_count}</div>
                    </div>
                    <div className="px-3 py-1.5 rounded-xl bg-indigo-500/10 text-center min-w-[66px]">
                      <div className="text-[10px] text-indigo-700 dark:text-indigo-300">دقت</div>
                      <div className="text-sm font-black text-indigo-600 dark:text-indigo-400">{q.accuracy_percent}%</div>
                    </div>
                    <SolarIcon
                      name={isOpen ? 'chevron-left' : 'chevron-right'}
                      className={`w-5 h-5 text-slate-400 transition-transform ${isOpen ? '-rotate-90' : ''}`}
                    />
                  </div>
                </div>

                {/* Progress bar of correct vs wrong */}
                {q.total_answered > 0 && (
                  <div className="h-2 w-full rounded-full overflow-hidden bg-rose-500/20 flex">
                    <div
                      className="h-full bg-emerald-500 transition-all"
                      style={{ width: `${q.accuracy_percent}%` }}
                    />
                  </div>
                )}

                {/* Expanded respondents panel */}
                {isOpen && (
                  <div className="pt-4 border-t border-slate-100 dark:border-white/5 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap gap-1.5 text-[11px] font-bold">
                        {(
                          [
                            { id: 'all', label: `همه (${q.total_answered})` },
                            { id: 'correct', label: `صحیح (${q.correct_count})` },
                            { id: 'wrong', label: `اشتباه (${q.wrong_count})` },
                            { id: 'eligible', label: `واجد شرایط (${q.eligible_count})` },
                            { id: 'winner', label: `برنده (${q.winner ? 1 : 0})` },
                          ] as const
                        ).map((f) => (
                          <button
                            key={f.id}
                            type="button"
                            onClick={() => setQuestionFilter(f.id)}
                            className={`px-3 py-1 rounded-full transition-colors cursor-pointer tabular-nums ${
                              questionFilter === f.id
                                ? 'bg-[#e14974] text-white'
                                : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                            }`}
                          >
                            {f.label}
                          </button>
                        ))}
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <input
                          type="text"
                          value={questionSearch}
                          onChange={(e) => setQuestionSearch(e.target.value)}
                          placeholder="جستجوی نام، سازمان، موبایل..."
                          className="bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-700/80 rounded-full px-3.5 py-1.5 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-rose-400 w-52"
                        />
                        {q.total_answered > 0 && (
                          <button
                            type="button"
                            onClick={() => handleExportSingleQuestion(q)}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 text-[11px] font-bold cursor-pointer hover:bg-emerald-500/20"
                          >
                            <SolarIcon name="download" className="w-3.5 h-3.5" />
                            <span>CSV این سوال</span>
                          </button>
                        )}
                      </div>
                    </div>

                    {filteredResp.length === 0 ? (
                      <div className="py-6 text-center text-xs text-slate-500 dark:text-slate-400 bg-slate-50/70 dark:bg-slate-950/40 rounded-2xl border border-dashed border-slate-200 dark:border-white/10">
                        {q.total_answered === 0
                          ? 'هنوز هیچ شرکت‌کننده‌ای به این سوال پاسخ نداده است.'
                          : 'هیچ شرکت‌کننده‌ای با این فیلتر یافت نشد.'}
                      </div>
                    ) : (
                      <div className="overflow-x-auto rounded-2xl border border-slate-200/80 dark:border-white/10">
                        <table className="w-full text-xs text-start min-w-[680px]">
                          <thead className="bg-slate-50 dark:bg-slate-950/80 text-slate-500 dark:text-slate-400">
                            <tr>
                              <th className="py-2.5 px-3 text-start font-bold">نام و نام خانوادگی</th>
                              <th className="py-2.5 px-3 text-start font-bold">سازمان</th>
                              <th className="py-2.5 px-3 text-start font-bold">موبایل</th>
                              <th className="py-2.5 px-3 text-start font-bold">پاسخ انتخاب‌شده</th>
                              <th className="py-2.5 px-3 text-start font-bold">نتیجه</th>
                              <th className="py-2.5 px-3 text-start font-bold">زمان ثبت</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100 dark:divide-white/5 bg-white dark:bg-slate-900/40">
                            {filteredResp.map((r) => (
                              <tr key={`${q.id}-${r.session_id}`} className={r.is_question_winner ? 'bg-emerald-500/8' : ''}>
                                <td className="py-2.5 px-3 font-bold text-slate-900 dark:text-white whitespace-nowrap">
                                  <span>{r.first_name} {r.last_name}</span>
                                  {r.is_question_winner && (
                                    <span className="ms-1.5 inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full bg-amber-400/20 text-amber-700 dark:text-amber-300 text-[10px] font-bold">
                                      <SolarIcon name="trophy" className="w-3 h-3" />
                                      برنده سوال
                                    </span>
                                  )}
                                  {!r.is_question_winner && r.has_won && (
                                    <span className="ms-1.5 px-2 py-0.5 rounded-full bg-slate-200/80 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-[10px] font-semibold">
                                      برنده سوال دیگر
                                    </span>
                                  )}
                                </td>
                                <td className="py-2.5 px-3 text-slate-600 dark:text-slate-300">{r.organization || '—'}</td>
                                <td className="py-2.5 px-3 font-medium text-slate-700 dark:text-slate-200 tabular-nums" dir="ltr">
                                  {r.mobile}
                                </td>
                                <td className="py-2.5 px-3 text-slate-700 dark:text-slate-200 max-w-[220px] truncate">
                                  {r.selected_answer}
                                </td>
                                <td className="py-2.5 px-3 whitespace-nowrap">
                                  <span
                                    className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                                      r.is_correct === 1
                                        ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-400'
                                        : 'bg-rose-500/12 text-[#e14974] dark:text-rose-400'
                                    }`}
                                  >
                                    {r.is_correct === 1 ? 'صحیح' : 'اشتباه'}
                                  </span>
                                </td>
                                <td className="py-2.5 px-3 text-slate-500 dark:text-slate-400 tabular-nums whitespace-nowrap">
                                  {new Date(r.answered_at).toLocaleTimeString('fa-IR')}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Sub-view 2: Overall Participants List */}
      {subView === 'participants' && (
        <div className={cardClass}>
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 mb-5">
            <input
              type="text"
              value={participantSearch}
              onChange={(e) => setParticipantSearch(e.target.value)}
              placeholder="جستجوی نام، سازمان، شماره موبایل یا کد ملی..."
              className="bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-700/80 rounded-full px-4 py-2.5 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-rose-400 w-full md:w-80"
            />

            <div className="flex flex-wrap items-center gap-2 text-xs">
              {(
                [
                  { id: 'all', label: 'همه' },
                  { id: 'winners', label: 'فقط برندگان' },
                  { id: 'non_winners', label: 'غیـر برنده' },
                ] as const
              ).map((wf) => (
                <button
                  key={wf.id}
                  type="button"
                  onClick={() => setParticipantWinnerFilter(wf.id)}
                  className={`px-3 py-1.5 rounded-full font-bold cursor-pointer transition-colors ${
                    participantWinnerFilter === wf.id
                      ? 'bg-[#e14974] text-white'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {wf.label}
                </button>
              ))}

              <select
                value={participantSort}
                onChange={(e) => setParticipantSort(e.target.value as any)}
                className="bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-700/80 rounded-full px-3 py-1.5 text-xs font-bold text-slate-700 dark:text-slate-200 focus:outline-none"
              >
                <option value="correct">مرتب‌سازی: بیشترین پاسخ صحیح</option>
                <option value="score">مرتب‌سازی: بالاترین امتیاز</option>
                <option value="answered">مرتب‌سازی: بیشترین مشارکت</option>
                <option value="name">مرتب‌سازی: الفبا</option>
              </select>
            </div>
          </div>

          {filteredParticipants.length === 0 ? (
            <div className="py-12 text-center text-sm text-slate-500 dark:text-slate-400">
              شرکت‌کننده‌ای با این مشخصات یافت نشد.
            </div>
          ) : (
            <div className="space-y-2.5">
              {filteredParticipants.map((p: ReportParticipantSummary) => {
                const isOpen = expandedParticipantId === p.registrant_id;
                return (
                  <div
                    key={p.registrant_id}
                    className="rounded-2xl border border-slate-200/80 dark:border-white/10 bg-slate-50/70 dark:bg-slate-950/50 overflow-hidden"
                  >
                    <div
                      role="button"
                      tabIndex={0}
                      onClick={() => setExpandedParticipantId(isOpen ? null : p.registrant_id)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          setExpandedParticipantId(isOpen ? null : p.registrant_id);
                        }
                      }}
                      className="p-4 flex flex-wrap items-center justify-between gap-3 cursor-pointer hover:bg-slate-100/70 dark:hover:bg-slate-900/60 transition-colors"
                    >
                      <div className="min-w-0 space-y-0.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-bold text-slate-900 dark:text-white text-sm">
                            {p.first_name} {p.last_name}
                          </span>
                          {p.has_won && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-400/20 text-amber-700 dark:text-amber-300 text-[10px] font-bold">
                              <SolarIcon name="trophy" className="w-3 h-3" />
                              برنده
                            </span>
                          )}
                        </div>
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-slate-500 dark:text-slate-400">
                          <span className="tabular-nums font-medium" dir="ltr">{p.mobile}</span>
                          {p.organization && <span>{p.organization}</span>}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 tabular-nums text-xs">
                        <span className="px-2.5 py-1 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-white/10 font-bold text-slate-700 dark:text-slate-200">
                          پاسخ: {p.total_answered}
                        </span>
                        <span className="px-2.5 py-1 rounded-xl bg-emerald-500/12 font-bold text-emerald-700 dark:text-emerald-400">
                          صحیح: {p.correct_count}
                        </span>
                        <span className="px-2.5 py-1 rounded-xl bg-rose-500/12 font-bold text-[#e14974] dark:text-rose-400">
                          اشتباه: {p.wrong_count}
                        </span>
                        <span className="px-2.5 py-1 rounded-xl bg-indigo-500/12 font-bold text-indigo-700 dark:text-indigo-300">
                          امتیاز: {p.score} ({p.accuracy_percent}%)
                        </span>
                      </div>
                    </div>

                    {isOpen && (
                      <div className="px-4 pb-4 pt-2 border-t border-slate-200/70 dark:border-white/5 bg-white dark:bg-slate-900/50 space-y-2">
                        {p.won_prizes.length > 0 && (
                          <div className="text-xs text-amber-700 dark:text-amber-300 font-semibold pb-1">
                            جوایز برنده شده: {p.won_prizes.join('، ')}
                          </div>
                        )}
                        {p.answers.length === 0 ? (
                          <div className="text-xs text-slate-500 dark:text-slate-400 py-2">
                            وارد مسابقه شده اما هنوز پاسخی ثبت نکرده است.
                          </div>
                        ) : (
                          <div className="divide-y divide-slate-100 dark:divide-white/5">
                            {p.answers.map((a) => (
                              <div key={`${p.registrant_id}-${a.question_id}`} className="py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
                                <div className="min-w-0 space-y-0.5">
                                  <div className="font-bold text-slate-800 dark:text-slate-100">
                                    سوال {a.question_number}: <span className="font-normal">{a.question_text}</span>
                                  </div>
                                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                                    پاسخ داده: <strong className="text-slate-700 dark:text-slate-200">{a.selected_answer}</strong>
                                    {a.is_correct === 0 && a.correct_answer && (
                                      <span className="ms-2">
                                        (صحیح: <strong className="text-emerald-600 dark:text-emerald-400">{a.correct_answer}</strong>)
                                      </span>
                                    )}
                                  </div>
                                </div>
                                <span
                                  className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold shrink-0 ${
                                    a.is_correct === 1
                                      ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-400'
                                      : 'bg-rose-500/12 text-[#e14974] dark:text-rose-400'
                                  }`}
                                >
                                  {a.is_correct === 1 ? `صحیح (+${a.points})` : 'اشتباه'}
                                </span>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
