import React, { useState, useEffect } from 'react';
import { Shield, Settings, Users, Trophy, Gift, Database, FileText, Trash2, Plus, Edit, LogOut, Download, AlertCircle, CheckCircle2 } from 'lucide-react';
import { api, socket } from '../services/api';
import { EventSettings, Registrant, Question, CompetitionSession, Winner } from '../types';
import * as XLSX from 'xlsx';
import axios from 'axios';

interface AdminPanelProps {
  isAdminLoggedIn: boolean;
  onAdminLoginSuccess: (token: string) => void;
  onAdminLogout: () => void;
  navigate: (route: string) => void;
}

export const AdminPanel: React.FC<AdminPanelProps> = ({ isAdminLoggedIn, onAdminLoginSuccess, onAdminLogout, navigate }) => {
  const [activeTab, setActiveTab] = useState<'dashboard' | 'registrants' | 'settings' | 'questions' | 'participants' | 'draw' | 'backup'>('dashboard');
  
  const [username, setUsername] = useState('admin');
  const [password, setPassword] = useState('');
  const [loginError, setLoginError] = useState<string | null>(null);

  const [stats, setStats] = useState<any>(null);
  const [registrants, setRegistrants] = useState<Registrant[]>([]);
  const [settings, setSettings] = useState<EventSettings | null>(null);
  const [questions, setQuestions] = useState<Question[]>([]);
  const [participants, setParticipants] = useState<CompetitionSession[]>([]);
  const [winners, setWinners] = useState<Winner[]>([]);

  // Password change states
  const [currentPass, setCurrentPass] = useState('');
  const [newPass, setNewPass] = useState('');
  const [passMsg, setPassMsg] = useState<{ success: boolean; text: string } | null>(null);

  // Question Form Modal
  const [showQuestionModal, setShowQuestionModal] = useState(false);
  const [editingQuestion, setEditingQuestion] = useState<Question | null>(null);
  const [qText, setQText] = useState('');
  const [qType, setQType] = useState<'multiple_choice' | 'true_false'>('multiple_choice');
  const [qOptions, setQOptions] = useState<string[]>(['', '', '', '']);
  const [correctIndex, setCorrectIndex] = useState<number>(0);
  const [qPoints, setQPoints] = useState(10);
  const [qTime, setQTime] = useState(30);

  const [selectedParticipantResult, setSelectedParticipantResult] = useState<any>(null);
  const [showParticipantModal, setShowParticipantModal] = useState(false);

  const viewParticipantDetails = async (sessionId: number) => {
    try {
      const res = await api.getSessionResult(sessionId);
      setSelectedParticipantResult(res);
      setShowParticipantModal(true);
    } catch (err) {
      alert('خطا در دریافت جزئیات پاسخ‌های شرکت‌کننده.');
    }
  };

  useEffect(() => {
    if (isAdminLoggedIn) {
      loadAdminData();
    }

    socket.on('competition_status_changed', () => {
      loadAdminData();
    });

    socket.on('draw_status_changed', () => {
      loadAdminData();
    });

    return () => {
      socket.off('competition_status_changed');
      socket.off('draw_status_changed');
    };
  }, [isAdminLoggedIn, activeTab]);

  const loadAdminData = async () => {
    try {
      const st = await api.getSettings();
      setSettings(st);

      if (activeTab === 'dashboard') {
        const s = await api.getAdminStats();
        setStats(s);
      } else if (activeTab === 'registrants') {
        const regs = await api.getRegistrants();
        setRegistrants(regs);
      } else if (activeTab === 'questions') {
        const qs = await api.getQuestions();
        setQuestions(qs);
      } else if (activeTab === 'participants') {
        const parts = await api.getParticipants();
        setParticipants(parts);
      } else if (activeTab === 'draw') {
        const ws = await api.getWinners();
        setWinners(ws);
      }
    } catch (err) {
      console.error('Error loading admin data:', err);
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError(null);
    try {
      const res = await api.adminLogin({ username, password });
      if (res.success) {
        onAdminLoginSuccess(res.token);
      }
    } catch (err: any) {
      setLoginError(err.response?.data?.error || 'نام کاربری یا رمز عبور اشتباه است.');
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!settings) return;
    try {
      await api.updateSettings(settings, 'token');
      alert('تنظیمات با موفقیت ذخیره شد.');
    } catch (err) {
      alert('خطا در ذخیره تنظیمات.');
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPassMsg(null);
    try {
      const res = await axios.put('/api/admin/password', { current_password: currentPass, new_password: newPass });
      if (res.data.success) {
        setPassMsg({ success: true, text: 'رمز عبور با موفقیت تغییر یافت.' });
        setCurrentPass('');
        setNewPass('');
      }
    } catch (err: any) {
      setPassMsg({ success: false, text: err.response?.data?.error || 'خطا در تغییر رمز عبور.' });
    }
  };

  const handleDeleteRegistrant = async (id: number) => {
    if (confirm('آیا از حذف این کاربر اطمینان دارید؟')) {
      await api.deleteRegistrant(id);
      loadAdminData();
    }
  };

  const handleTogglePresent = async (id: number, current: number) => {
    await api.togglePresent(id, current !== 1);
    loadAdminData();
  };

  const handleExportExcel = () => {
    const worksheet = XLSX.utils.json_to_sheet(registrants);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Registrants');
    XLSX.writeFile(workbook, 'cyber_event_registrants.xlsx');
  };

  const handleSaveQuestion = async (e: React.FormEvent) => {
    e.preventDefault();
    const opts = qType === 'true_false' ? ['صحیح', 'غلط'] : qOptions;
    const correctAns = opts[correctIndex] || opts[0];

    const data = {
      id: editingQuestion?.id,
      text: qText,
      type: qType,
      options: opts,
      correct_answer: correctAns,
      points: qPoints,
      time_limit: qTime,
      order_index: editingQuestion?.order_index || questions.length + 1
    };

    await api.saveQuestion(data, !!editingQuestion);
    setShowQuestionModal(false);
    setEditingQuestion(null);
    loadAdminData();
  };

  const openEditQuestion = (q: Question) => {
    setEditingQuestion(q);
    setQText(q.text);
    setQType(q.type);
    const opts = q.options || ['', '', '', ''];
    setQOptions(opts);
    const cIdx = opts.indexOf(q.correct_answer || '');
    setCorrectIndex(cIdx >= 0 ? cIdx : 0);
    setQPoints(q.points);
    setQTime(q.time_limit);
    setShowQuestionModal(true);
  };

  const openNewQuestion = () => {
    setEditingQuestion(null);
    setQText('');
    setQType('multiple_choice');
    setQOptions(['', '', '', '']);
    setCorrectIndex(0);
    setQPoints(10);
    setQTime(30);
    setShowQuestionModal(true);
  };

  const handleDeleteQuestion = async (id: number) => {
    if (confirm('آیا از حذف این سوال اطمینان دارید؟')) {
      await api.deleteQuestion(id);
      loadAdminData();
    }
  };

  const handleStartCompetition = async () => {
    if (confirm('آیا مسابقه آنلاین آغاز شود؟')) {
      try {
        const res = await api.startCompetition();
        if (res.success) {
          alert('مسابقه آنلاین با موفقیت آغاز شد.');
          loadAdminData();
        }
      } catch (err: any) {
        alert(err.response?.data?.error || 'خطا در شروع مسابقه.');
      }
    }
  };

  const handleFinishCompetition = async () => {
    if (confirm('آیا مسابقه آنلاین پایان یابد؟')) {
      try {
        const res = await api.finishCompetition();
        if (res.success) {
          alert('مسابقه آنلاین با موفقیت پایان یافت.');
          loadAdminData();
        }
      } catch (err: any) {
        alert(err.response?.data?.error || 'خطا در پایان مسابقه.');
      }
    }
  };

  if (!isAdminLoggedIn) {
    return (
      <div className="max-w-md mx-auto px-4 py-20">
        <div className="bg-slate-900 border border-slate-800 rounded-3xl p-8 shadow-2xl">
          <div className="w-16 h-16 bg-blue-500/10 text-blue-400 rounded-full flex items-center justify-center mx-auto mb-6 border border-blue-500/20">
            <Shield className="w-8 h-8" />
          </div>
          <h2 className="text-2xl font-bold text-white text-center mb-2">ورود به پنل مدیریت</h2>
          <p className="text-slate-400 text-sm text-center mb-8">لطفاً رمز عبور ادمین را وارد کنید.</p>

          {loginError && (
            <div className="mb-6 p-4 rounded-xl bg-red-500/10 border border-red-500/30 text-red-400 text-sm flex items-center space-x-2 space-x-reverse">
              <AlertCircle className="w-5 h-5 flex-shrink-0" />
              <span>{loginError}</span>
            </div>
          )}

          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-slate-300 mb-2">رمز عبور</label>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-3 text-white text-sm focus:outline-none focus:border-blue-500"
                required
              />
            </div>
            <button
              type="submit"
              className="w-full bg-blue-600 hover:bg-blue-500 text-white font-bold py-3.5 rounded-xl transition-all shadow-lg shadow-blue-600/30"
            >
              ورود به مدیریت
            </button>
          </form>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 py-8">
      <div className="flex flex-col md:flex-row items-start md:items-center justify-between bg-slate-900 border border-slate-800 rounded-3xl p-6 mb-8 gap-4 shadow-xl">
        <div className="flex items-center space-x-3 space-x-reverse">
          <div className="w-12 h-12 bg-blue-600 text-white rounded-2xl flex items-center justify-center shadow-lg shadow-blue-600/30">
            <Shield className="w-6 h-6" />
          </div>
          <div>
            <h2 className="text-xl font-bold text-white">پنل مدیریت جامع رویداد</h2>
            <p className="text-xs text-blue-400">مدیریت کامل ثبت‌نام‌ها، مسابقه و قرعه‌کشی زنده</p>
          </div>
        </div>
        <button
          onClick={onAdminLogout}
          className="flex items-center space-x-2 space-x-reverse bg-slate-800 hover:bg-red-500/10 hover:text-red-400 hover:border-red-500/30 text-slate-300 border border-slate-700 px-4 py-2 rounded-xl text-sm font-medium transition-all"
        >
          <LogOut className="w-4 h-4" />
          <span>خروج از پنل</span>
        </button>
      </div>

      <div className="flex overflow-x-auto space-x-2 space-x-reverse bg-slate-900 border border-slate-800 p-2 rounded-2xl mb-8">
        {[
          { id: 'dashboard', label: 'داشبورد', icon: Shield },
          { id: 'registrants', label: 'ثبت‌نام‌ها', icon: Users },
          { id: 'questions', label: 'سوالات مسابقه', icon: FileText },
          { id: 'participants', label: 'شرکت‌کنندگان', icon: Trophy },
          { id: 'draw', label: 'قرعه‌کشی', icon: Gift },
          { id: 'settings', label: 'تنظیمات رویداد', icon: Settings },
          { id: 'backup', label: 'پشتیبان‌گیری', icon: Database },
        ].map((tab) => {
          const Icon = tab.icon;
          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id as any)}
              className={`flex items-center space-x-2 space-x-reverse px-4 py-2.5 rounded-xl text-sm font-medium whitespace-nowrap transition-all ${
                activeTab === tab.id
                  ? 'bg-blue-600 text-white shadow-lg shadow-blue-600/30'
                  : 'text-slate-300 hover:bg-slate-800 hover:text-white'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {activeTab === 'dashboard' && stats && (
        <div className="space-y-8">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-xl">
              <span className="text-xs text-slate-400 block mb-2">کل ثبت‌نام‌ها</span>
              <span className="text-3xl font-extrabold text-white">{stats.totalRegistrants}</span>
            </div>
            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-xl">
              <span className="text-xs text-slate-400 block mb-2">ثبت‌نام امروز</span>
              <span className="text-3xl font-extrabold text-cyan-400">{stats.todayRegistrants}</span>
            </div>
            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-xl">
              <span className="text-xs text-slate-400 block mb-2">شرکت‌کنندگان مسابقه</span>
              <span className="text-3xl font-extrabold text-amber-400">{stats.totalParticipants}</span>
            </div>
            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-xl">
              <span className="text-xs text-slate-400 block mb-2">واجد شرایط قرعه‌کشی</span>
              <span className="text-3xl font-extrabold text-pink-400">{stats.eligibleCount}</span>
            </div>
          </div>

          <div className="bg-slate-900 border border-slate-800 rounded-3xl p-6 shadow-xl">
            <h3 className="text-lg font-bold text-white mb-4">کنترل زنده مسابقه و قرعه‌کشی</h3>
            <div className="flex flex-wrap gap-4 items-center">
              <div className="text-sm text-slate-300 ml-4">
                وضعیت فعلی مسابقه: <strong className="text-cyan-400">{settings?.competition_status === 'running' ? 'در حال برگزاری' : settings?.competition_status === 'finished' ? 'پایان یافته' : 'در حال انتظار'}</strong>
              </div>
              <button
                onClick={handleStartCompetition}
                className="bg-emerald-600 hover:bg-emerald-500 text-white px-6 py-3 rounded-xl font-medium text-sm transition-all shadow-lg shadow-emerald-600/30"
              >
                شروع مسابقه آنلاین
              </button>
              <button
                onClick={handleFinishCompetition}
                className="bg-red-600 hover:bg-red-500 text-white px-6 py-3 rounded-xl font-medium text-sm transition-all shadow-lg shadow-red-600/30"
              >
                پایان مسابقه آنلاین
              </button>
            </div>
          </div>
        </div>
      )}

      {activeTab === 'registrants' && (
        <div className="bg-slate-900 border border-slate-800 rounded-3xl p-6 shadow-xl">
          <div className="flex flex-col sm:flex-row items-center justify-between gap-4 mb-6">
            <h3 className="text-xl font-bold text-white">مدیریت ثبت‌نام‌کنندگان ({registrants.length})</h3>
            <button
              onClick={handleExportExcel}
              className="flex items-center space-x-2 space-x-reverse bg-emerald-600 hover:bg-emerald-500 text-white px-4 py-2.5 rounded-xl text-sm font-medium transition-all shadow-lg shadow-emerald-600/30"
            >
              <Download className="w-4 h-4" />
              <span>خروجی اکسل (Excel)</span>
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-right text-sm">
              <thead className="bg-slate-950 text-slate-400 border-b border-slate-800">
                <tr>
                  <th className="p-4">نام و نام خانوادگی</th>
                  <th className="p-4">شماره موبایل</th>
                  <th className="p-4">کد ملی</th>
                  <th className="p-4">کد پیگیری</th>
                  <th className="p-4">وضعیت حضور</th>
                  <th className="p-4">عملیات</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800">
                {registrants.map((reg) => (
                  <tr key={reg.id} className="hover:bg-slate-800/50 transition-all">
                    <td className="p-4 font-bold text-white">{reg.first_name} {reg.last_name}</td>
                    <td className="p-4 text-cyan-400">{reg.mobile}</td>
                    <td className="p-4 text-slate-300">{reg.national_id}</td>
                    <td className="p-4 text-xs text-slate-400">{reg.token.substring(0, 10)}...</td>
                    <td className="p-4">
                      <button
                        onClick={() => handleTogglePresent(reg.id, reg.present)}
                        className={`px-3 py-1 rounded-full text-xs font-semibold ${
                          reg.present === 1 ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/30' : 'bg-slate-800 text-slate-400'
                        }`}
                      >
                        {reg.present === 1 ? 'حاضر' : 'غایب'}
                      </button>
                    </td>
                    <td className="p-4 flex items-center space-x-2 space-x-reverse">
                      <button
                        onClick={() => handleDeleteRegistrant(reg.id)}
                        className="p-2 bg-red-500/10 hover:bg-red-500/20 text-red-400 rounded-xl transition-all"
                        title="حذف"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {activeTab === 'questions' && (
        <div className="bg-slate-900 border border-slate-800 rounded-3xl p-6 shadow-xl">
          <div className="flex items-center justify-between mb-6">
            <h3 className="text-xl font-bold text-white">مدیریت سوالات مسابقه ({questions.length})</h3>
            <button
              onClick={openNewQuestion}
              className="flex items-center space-x-2 space-x-reverse bg-blue-600 hover:bg-blue-500 text-white px-4 py-2.5 rounded-xl text-sm font-medium transition-all shadow-lg shadow-blue-600/30"
            >
              <Plus className="w-4 h-4" />
              <span>افزودن سوال جدید</span>
            </button>
          </div>

          <div className="space-y-4">
            {questions.map((q, idx) => (
              <div key={q.id} className="bg-slate-950 border border-slate-800 p-6 rounded-2xl flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
                <div>
                  <span className="text-xs text-blue-400 font-bold block mb-1">سوال #{idx + 1} ({q.type === 'true_false' ? 'بله / خیر' : 'چهارگزینه‌ای'} - امتیاز: {q.points})</span>
                  <h4 className="text-white font-bold text-base mb-3">{q.text}</h4>
                  <div className="flex flex-wrap gap-2">
                    {Array.isArray(q.options) && q.options.map((opt, oIdx) => (
                      <span key={oIdx} className={`text-xs px-3 py-1 rounded-xl border ${
                        opt === q.correct_answer ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-400 font-bold' : 'bg-slate-900 border-slate-800 text-slate-300'
                      }`}>
                        {opt}
                      </span>
                    ))}
                  </div>
                </div>
                <div className="flex items-center space-x-2 space-x-reverse">
                  <button onClick={() => openEditQuestion(q)} className="p-2 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-xl">
                    <Edit className="w-4 h-4 text-cyan-400" />
                  </button>
                  <button onClick={() => handleDeleteQuestion(q.id)} className="p-2 bg-red-500/10 hover:bg-red-500/20 text-red-400 rounded-xl">
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>

          {showQuestionModal && (
            <div className="fixed inset-0 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4 z-50">
              <div className="bg-slate-900 border border-slate-800 rounded-3xl p-8 max-w-lg w-full shadow-2xl">
                <h3 className="text-xl font-bold text-white mb-6">{editingQuestion ? 'ویرایش سوال' : 'افزودن سوال جدید'}</h3>
                <form onSubmit={handleSaveQuestion} className="space-y-4">
                  <div>
                    <label className="block text-sm font-medium text-slate-300 mb-2">نوع سوال</label>
                    <select
                      value={qType}
                      onChange={(e) => {
                        const t = e.target.value as any;
                        setQType(t);
                        if (t === 'true_false') {
                          setCorrectIndex(0);
                        }
                      }}
                      className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-3 text-white text-sm focus:outline-none focus:border-blue-500"
                    >
                      <option value="multiple_choice">چهارگزینه‌ای</option>
                      <option value="true_false">بله / خیر (صحیح / غلط)</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-slate-300 mb-2">متن سوال</label>
                    <textarea
                      value={qText}
                      onChange={(e) => setQText(e.target.value)}
                      className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-3 text-white text-sm focus:outline-none focus:border-blue-500"
                      rows={3}
                      required
                    />
                  </div>

                  {qType === 'multiple_choice' ? (
                    <div>
                      <label className="block text-sm font-medium text-slate-300 mb-2">گزینه‌ها (۴ گزینه)</label>
                      {qOptions.map((opt, oIdx) => (
                        <input
                          key={oIdx}
                          type="text"
                          value={opt}
                          onChange={(e) => {
                            const newOpts = [...qOptions];
                            newOpts[oIdx] = e.target.value;
                            setQOptions(newOpts);
                          }}
                          className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-2 text-white text-sm mb-2 focus:outline-none focus:border-blue-500"
                          required
                        />
                      ))}

                      <label className="block text-sm font-medium text-slate-300 mt-4 mb-2">انتخاب پاسخ درست</label>
                      <select
                        value={correctIndex}
                        onChange={(e) => setCorrectIndex(Number(e.target.value))}
                        className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-3 text-white text-sm focus:outline-none focus:border-blue-500"
                      >
                        {qOptions.map((opt, oIdx) => (
                          <option key={oIdx} value={oIdx}>
                            گزینه {oIdx + 1}: {opt || `گزینه ${oIdx + 1}`}
                          </option>
                        ))}
                      </select>
                    </div>
                  ) : (
                    <div>
                      <label className="block text-sm font-medium text-slate-300 mb-2">انتخاب پاسخ درست</label>
                      <select
                        value={correctIndex}
                        onChange={(e) => setCorrectIndex(Number(e.target.value))}
                        className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-3 text-white text-sm focus:outline-none focus:border-blue-500"
                      >
                        <option value={0}>صحیح</option>
                        <option value={1}>غلط</option>
                      </select>
                    </div>
                  )}

                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="block text-sm font-medium text-slate-300 mb-2">امتیاز</label>
                      <input
                        type="number"
                        value={qPoints}
                        onChange={(e) => setQPoints(Number(e.target.value))}
                        className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-3 text-white text-sm focus:outline-none focus:border-blue-500"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-slate-300 mb-2">زمان (ثانیه)</label>
                      <input
                        type="number"
                        value={qTime}
                        onChange={(e) => setQTime(Number(e.target.value))}
                        className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-3 text-white text-sm focus:outline-none focus:border-blue-500"
                      />
                    </div>
                  </div>

                  <div className="flex justify-end space-x-3 space-x-reverse pt-4">
                    <button
                      type="button"
                      onClick={() => setShowQuestionModal(false)}
                      className="px-6 py-2.5 bg-slate-800 text-slate-300 rounded-xl text-sm"
                    >
                      انصراف
                    </button>
                    <button
                      type="submit"
                      className="px-6 py-2.5 bg-blue-600 text-white rounded-xl text-sm font-medium shadow-lg shadow-blue-600/30"
                    >
                      ذخیره سوال
                    </button>
                  </div>
                </form>
              </div>
            </div>
          )}
        </div>
      )}

      {activeTab === 'participants' && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 shadow-xl transition-colors">
          <h3 className="text-xl font-bold text-slate-900 dark:text-white mb-6">نتایج و شرکت‌کنندگان مسابقه ({participants.length}) - جهت مشاهده جزئیات پاسخ‌ها روی هر شخص کلیک کنید</h3>
          <div className="overflow-x-auto">
            <table className="w-full text-right text-sm">
              <thead className="bg-slate-100 dark:bg-slate-950 text-slate-600 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
                <tr>
                  <th className="p-4">نام و نام خانوادگی</th>
                  <th className="p-4">شماره موبایل</th>
                  <th className="p-4">امتیاز</th>
                  <th className="p-4">پاسخ صحیح</th>
                  <th className="p-4">وضعیت</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {participants.map((p) => (
                  <tr key={p.id} onClick={() => viewParticipantDetails(p.id)} className="hover:bg-slate-50 dark:hover:bg-slate-800/50 cursor-pointer transition-all">
                    <td className="p-4 font-bold text-slate-900 dark:text-white">{p.first_name} {p.last_name}</td>
                    <td className="p-4 text-cyan-600 dark:text-cyan-400">{p.mobile}</td>
                    <td className="p-4 font-bold text-amber-600 dark:text-amber-400">{p.score}</td>
                    <td className="p-4 text-emerald-600 dark:text-emerald-400">{p.correct_count}</td>
                    <td className="p-4">
                      <span className={`px-3 py-1 rounded-full text-xs font-semibold ${
                        p.status === 'finished' ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30' : p.status === 'in_progress' ? 'bg-amber-500/10 text-amber-600 dark:text-amber-400' : 'bg-slate-500/10 text-slate-500 dark:text-slate-400'
                      }`}>
                        {p.status === 'finished' ? 'پایان‌یافته' : p.status === 'in_progress' ? 'در حال آزمون' : 'در انتظار'}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {showParticipantModal && selectedParticipantResult && (
            <div className="fixed inset-0 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4 z-50">
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 sm:p-8 max-w-2xl w-full shadow-2xl max-h-[90vh] overflow-y-auto">
                <div className="flex justify-between items-center border-b border-slate-200 dark:border-slate-800 pb-4 mb-6">
                  <div>
                    <h3 className="text-xl font-bold text-slate-900 dark:text-white">
                      جزئیات پاسخ‌های {selectedParticipantResult.session.first_name} {selectedParticipantResult.session.last_name}
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                      امتیاز کل: <strong className="text-cyan-600 dark:text-cyan-400">{selectedParticipantResult.session.score}</strong> | پاسخ‌های صحیح: <strong className="text-emerald-600 dark:text-emerald-400">{selectedParticipantResult.session.correct_count}</strong>
                    </p>
                  </div>
                  <button
                    onClick={() => setShowParticipantModal(false)}
                    className="p-2 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 rounded-xl"
                  >
                    ✕
                  </button>
                </div>

                <div className="space-y-4">
                  {selectedParticipantResult.answers.map((ans: any, idx: number) => (
                    <div key={ans.id} className={`p-4 rounded-2xl border ${
                      ans.is_correct === 1 ? 'bg-emerald-500/5 border-emerald-500/30' : 'bg-red-500/5 border-red-500/30'
                    }`}>
                      <div className="flex justify-between items-start mb-2">
                        <span className="text-xs font-bold text-slate-500 dark:text-slate-400">سوال #{idx + 1}</span>
                        <span className={`text-xs px-2.5 py-0.5 rounded-full font-semibold ${
                          ans.is_correct === 1 ? 'bg-emerald-500/20 text-emerald-600 dark:text-emerald-400' : 'bg-red-500/20 text-red-600 dark:text-red-400'
                        }`}>
                          {ans.is_correct === 1 ? 'صحیح (+ ' + ans.points + ' امتیاز)' : 'اشتباه (۰ امتیاز)'}
                        </span>
                      </div>
                      <h4 className="font-bold text-slate-900 dark:text-white text-sm mb-3">{ans.question_text}</h4>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                        <div className="p-2.5 rounded-xl bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                          <span className="text-slate-500 block mb-0.5">پاسخ کاربر:</span>
                          <span className={ans.is_correct === 1 ? 'text-emerald-600 dark:text-emerald-400 font-bold' : 'text-red-600 dark:text-red-400 font-bold'}>
                            {ans.selected_answer || 'بدون پاسخ'}
                          </span>
                        </div>
                        <div className="p-2.5 rounded-xl bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                          <span className="text-slate-500 block mb-0.5">پاسخ صحیح:</span>
                          <span className="text-emerald-600 dark:text-emerald-400 font-bold">{ans.correct_answer}</span>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>

                <div className="mt-6 flex justify-end">
                  <button
                    onClick={() => setShowParticipantModal(false)}
                    className="px-6 py-2.5 bg-slate-800 text-white rounded-xl text-sm"
                  >
                    بستن
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {activeTab === 'draw' && (
        <div className="bg-slate-900 border border-slate-800 rounded-3xl p-6 shadow-xl space-y-6">
          <div className="flex items-center justify-between">
            <h3 className="text-xl font-bold text-white">مدیریت قرعه‌کشی و برندگان ({winners.length})</h3>
            <button
              onClick={async () => {
                await api.activateDraw(!settings?.draw_active);
                loadAdminData();
              }}
              className={`px-6 py-2.5 rounded-xl text-sm font-bold transition-all ${
                settings?.draw_active === 1 ? 'bg-emerald-600 text-white' : 'bg-slate-800 text-slate-300'
              }`}
            >
              {settings?.draw_active === 1 ? 'قرعه‌کشی فعال است' : 'فعال‌سازی قرعه‌کشی'}
            </button>
          </div>

          <div className="space-y-3">
            {winners.map((w) => (
              <div key={w.id} className="bg-slate-950 border border-slate-800 p-4 rounded-2xl flex items-center justify-between">
                <div>
                  <span className="text-xs text-pink-400 font-bold">رتبه #{w.rank}</span>
                  <h4 className="text-white font-bold">{w.first_name} {w.last_name}</h4>
                  <span className="text-xs text-cyan-400">{w.mobile}</span>
                </div>
                <div className="text-xs text-slate-400">
                  {w.prize_title}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {activeTab === 'settings' && settings && (
        <div className="space-y-8 max-w-2xl">
          <div className="bg-slate-900 border border-slate-800 rounded-3xl p-6 shadow-xl">
            <h3 className="text-xl font-bold text-white mb-6">تنظیمات اصلی رویداد</h3>
            <form onSubmit={handleSaveSettings} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-slate-300 mb-2">عنوان رویداد</label>
                <input
                  type="text"
                  value={settings.event_title}
                  onChange={(e) => setSettings({ ...settings, event_title: e.target.value })}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-3 text-white text-sm focus:outline-none focus:border-blue-500"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-300 mb-2">زیرعنوان</label>
                <input
                  type="text"
                  value={settings.event_subtitle}
                  onChange={(e) => setSettings({ ...settings, event_subtitle: e.target.value })}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-3 text-white text-sm focus:outline-none focus:border-blue-500"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-300 mb-2">محل برگزاری</label>
                <input
                  type="text"
                  value={settings.venue}
                  onChange={(e) => setSettings({ ...settings, venue: e.target.value })}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-3 text-white text-sm focus:outline-none focus:border-blue-500"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-2">حداقل امتیاز قبولی قرعه‌کشی</label>
                <input
                  type="number"
                  value={settings.min_passing_score}
                  onChange={(e) => setSettings({ ...settings, min_passing_score: Number(e.target.value) })}
                  className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-800 rounded-xl px-4 py-3 text-slate-900 dark:text-white text-sm focus:outline-none focus:border-blue-500"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-2">تعداد برندگان قرعه‌کشی</label>
                <input
                  type="number"
                  value={settings.prize_count}
                  onChange={(e) => setSettings({ ...settings, prize_count: Number(e.target.value) })}
                  className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-800 rounded-xl px-4 py-3 text-slate-900 dark:text-white text-sm focus:outline-none focus:border-blue-500"
                />
              </div>
              <button
                type="submit"
                className="bg-blue-600 hover:bg-blue-500 text-white font-bold px-8 py-3 rounded-xl shadow-lg shadow-blue-600/30 text-sm transition-all"
              >
                ذخیره تنظیمات
              </button>
            </form>
          </div>

          {/* Change Password Form */}
          <div className="bg-slate-900 border border-slate-800 rounded-3xl p-6 shadow-xl">
            <h3 className="text-xl font-bold text-white mb-6">تغییر رمز عبور مدیریت</h3>
            {passMsg && (
              <div className={`mb-4 p-4 rounded-xl text-sm flex items-center space-x-2 space-x-reverse ${
                passMsg.success ? 'bg-emerald-500/10 border border-emerald-500/30 text-emerald-400' : 'bg-red-500/10 border border-red-500/30 text-red-400'
              }`}>
                {passMsg.success ? <CheckCircle2 className="w-5 h-5 flex-shrink-0" /> : <AlertCircle className="w-5 h-5 flex-shrink-0" />}
                <span>{passMsg.text}</span>
              </div>
            )}
            <form onSubmit={handleChangePassword} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-slate-300 mb-2">رمز عبور فعلی</label>
                <input
                  type="password"
                  value={currentPass}
                  onChange={(e) => setCurrentPass(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-3 text-white text-sm focus:outline-none focus:border-blue-500"
                  required
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-300 mb-2">رمز عبور جدید</label>
                <input
                  type="password"
                  value={newPass}
                  onChange={(e) => setNewPass(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-3 text-white text-sm focus:outline-none focus:border-blue-500"
                  required
                />
              </div>
              <button
                type="submit"
                className="bg-purple-600 hover:bg-purple-500 text-white font-bold px-8 py-3 rounded-xl shadow-lg shadow-purple-600/30 text-sm transition-all"
              >
                تغییر رمز عبور
              </button>
            </form>
          </div>
        </div>
      )}

      {activeTab === 'backup' && (
        <div className="bg-slate-900 border border-slate-800 rounded-3xl p-8 shadow-xl text-center max-w-lg mx-auto">
          <div className="w-16 h-16 bg-blue-500/10 text-blue-400 rounded-full flex items-center justify-center mx-auto mb-6 border border-blue-500/20">
            <Database className="w-8 h-8" />
          </div>
          <h3 className="text-2xl font-bold text-white mb-2">پشتیبان‌گیری از دیتابیس SQLite</h3>
          <p className="text-slate-400 text-sm mb-8">
            می‌توانید نسخه پشتیبان کامل از دیتابیس سامانه را دانلود کنید.
          </p>
          <a
            href="/api/admin/backup"
            download
            className="inline-flex items-center space-x-2 space-x-reverse bg-blue-600 hover:bg-blue-500 text-white font-bold px-8 py-3.5 rounded-xl shadow-lg shadow-blue-600/30 transition-all text-sm"
          >
            <Download className="w-5 h-5" />
            <span>دانلود فایل پشتیبان دیتابیس (.sqlite)</span>
          </a>
        </div>
      )}
    </div>
  );
};
