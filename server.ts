import 'dotenv/config';
import express from 'express';
import { createServer } from 'http';
import { Server } from 'socket.io';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import crypto from 'crypto';
import QRCode from 'qrcode';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Persistent atomic JSON store — zero native C++ build issues across containers & Ubuntu.
// Set DB_FILE in .env (e.g. DB_FILE=/var/lib/cyber-event/database.json) to store data outside the Git repo.
const DB_FILE = process.env.DB_FILE
  ? path.resolve(process.env.DB_FILE)
  : path.join(__dirname, 'data', 'database.json');

interface EventSettings {
  id: number;
  site_title: string;
  header_icon: string;
  header_logo_url: string;
  event_title: string;
  event_subtitle: string;
  hero_badge_text: string;
  hero_title: string;
  event_description: string;
  event_date: string;
  start_time: string;
  end_time: string;
  venue: string;
  address: string;
  map_link: string;
  register_form_title: string;
  register_button_text: string;
  ticket_search_title: string;
  ticket_search_description: string;
  ticket_search_button_text: string;
  competition_title: string;
  competition_description: string;
  draw_badge_text: string;
  draw_title: string;
  draw_description: string;
  competition_active: number;
  draw_active: number;
  competition_status: string;
  draw_status: string;
  min_passing_score: number;
  min_correct_count: number;
  prize_count: number;
  digit_animation_speed: number;
  show_nav_home: number;
  show_nav_competition: number;
  show_nav_draw: number;
  show_nav_ticket: number;
  nav_home_label: string;
  nav_competition_label: string;
  nav_draw_label: string;
  nav_ticket_label: string;
}

interface AdminUser {
  id: number;
  username: string;
  password_hash: string;
}

interface Registrant {
  id: number;
  first_name: string;
  last_name: string;
  mobile: string;
  national_id: string;
  organization: string;
  token: string;
  registered_at: string;
  present: number;
}

interface Question {
  id: number;
  text: string;
  type: string;
  options: string; // JSON array string
  correct_answer: string;
  points: number;
  time_limit: number;
  order_index: number;
  active: number;
}

interface CompetitionSession {
  id: number;
  registrant_id: number;
  started_at: string;
  finished_at: string | null;
  score: number;
  correct_count: number;
  incorrect_count: number;
  status: string;
}

interface CompetitionAnswer {
  id: number;
  session_id: number;
  question_id: number;
  selected_answer: string;
  is_correct: number;
  answered_at: string;
}

interface Winner {
  id: number;
  registrant_id: number;
  rank: number;
  drawn_at: string;
  prize_title: string;
}

interface AuditLog {
  id: number;
  action: string;
  details: string | null;
  timestamp: string;
}

const nowIso = () => new Date().toISOString().replace('T', ' ').slice(0, 19);
const todayDate = () => new Date().toISOString().slice(0, 10);

const store = {
  settings: {
    id: 1,
    site_title: 'هفته امنیت سایبری - سامانه ثبت‌نام و مسابقه آنلاین',
    header_icon: 'shield',
    header_logo_url: '',
    event_title: 'هفته امنیت سایبری ۱۴۰۵',
    event_subtitle: 'سامانه جامع ثبت‌نام، مسابقه و قرعه‌کشی زنده',
    hero_badge_text: 'رویداد ملی سالانه',
    hero_title: 'هفته امنیت سایبری ۱۴۰۵',
    event_description: 'به رویداد بزرگ هفته امنیت سایبری خوش آمدید. با شرکت در مسابقه و قرعه‌کشی، جوایز ارزنده ببرید.',
    event_date: '۱۵ لغایت ۲۱ آذر ۱۴۰۵',
    start_time: '09:00',
    end_time: '17:00',
    venue: 'سالن همایش‌های بین‌المللی برج میلاد',
    address: 'تهران، بزرگراه شیخ فضل‌الله نوری',
    map_link: '',
    register_form_title: 'فرم ثبت‌نام در رویداد',
    register_button_text: 'تکمیل ثبت‌نام و دریافت بلیت',
    ticket_search_title: 'پیگیری بلیت دیجیتال',
    ticket_search_description: 'کد پیگیری یا توکن اختصاصی بلیت خود را وارد کنید تا بلیت شما نمایش داده شود.',
    ticket_search_button_text: 'جستجوی بلیت',
    competition_title: 'ورود به مسابقه آنلاین',
    competition_description: 'برای شرکت در مسابقه امنیت سایبری، شماره موبایل یا کد ملی ثبت‌نامی خود را وارد کنید.',
    draw_badge_text: 'قرعه‌کشی زنده و جوایز ویژه',
    draw_title: 'گردونه دیجیتال انتخاب برندگان',
    draw_description: 'برندگان از میان شرکت‌کنندگانی که حد نصاب امتیاز مسابقه را کسب کرده‌اند به‌صورت کاملاً تصادفی انتخاب می‌شوند.',
    competition_active: 0,
    draw_active: 0,
    competition_status: 'waiting',
    draw_status: 'waiting',
    min_passing_score: 60,
    min_correct_count: 3,
    prize_count: 5,
    digit_animation_speed: 1500,
    show_nav_home: 1,
    show_nav_competition: 0,
    show_nav_draw: 0,
    show_nav_ticket: 1,
    nav_home_label: 'ثبت‌نام رویداد',
    nav_competition_label: 'مسابقه آنلاین',
    nav_draw_label: 'قرعه‌کشی زنده',
    nav_ticket_label: 'پیگیری بلیت'
  } as EventSettings,
  admin_users: [] as AdminUser[],
  registrants: [] as Registrant[],
  questions: [] as Question[],
  competition_sessions: [] as CompetitionSession[],
  competition_answers: [] as CompetitionAnswer[],
  winners: [] as Winner[],
  audit_logs: [] as AuditLog[]
};

const seq = {
  admin_users: 1,
  registrants: 1,
  questions: 1,
  competition_sessions: 1,
  competition_answers: 1,
  winners: 1,
  audit_logs: 1
};

function recomputeSequences() {
  const maxId = (arr: { id?: number }[]) =>
    arr.reduce((m, item) => (typeof item?.id === 'number' && item.id > m ? item.id : m), 0);

  seq.admin_users = maxId(store.admin_users) + 1;
  seq.registrants = maxId(store.registrants) + 1;
  seq.questions = maxId(store.questions) + 1;
  seq.competition_sessions = maxId(store.competition_sessions) + 1;
  seq.competition_answers = maxId(store.competition_answers) + 1;
  seq.winners = maxId(store.winners) + 1;
  seq.audit_logs = maxId(store.audit_logs) + 1;
}

function buildBackupPayload() {
  return {
    version: 1,
    exported_at: nowIso(),
    seq: { ...seq },
    data: {
      settings: store.settings,
      admin_users: store.admin_users,
      registrants: store.registrants,
      questions: store.questions,
      competition_sessions: store.competition_sessions,
      competition_answers: store.competition_answers,
      winners: store.winners,
      audit_logs: store.audit_logs
    }
  };
}

function persistStore() {
  try {
    const dir = path.dirname(DB_FILE);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    const tmpFile = `${DB_FILE}.tmp`;
    fs.writeFileSync(tmpFile, JSON.stringify(buildBackupPayload(), null, 2), 'utf8');
    fs.renameSync(tmpFile, DB_FILE);
  } catch (err) {
    console.error('Failed to persist database file:', err);
  }
}

function applyImportedPayload(raw: any): {
  registrants: number;
  questions: number;
  sessions: number;
  winners: number;
} {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new Error('فرمت فایل پشتیبان نامعتبر است.');
  }

  // Support both wrapped { version, data: { ... } } and legacy flat { settings, registrants, ... }
  const src = raw.data && typeof raw.data === 'object' && !Array.isArray(raw.data) ? raw.data : raw;

  const hasRecognizedKey = [
    'settings',
    'admin_users',
    'registrants',
    'questions',
    'competition_sessions',
    'competition_answers',
    'winners',
    'audit_logs'
  ].some((k) => k in src);

  if (!hasRecognizedKey) {
    throw new Error('فایل آپلودشده شامل هیچ‌یک از بخش‌های داده سامانه نیست.');
  }

  const ensureArray = (val: any, fieldName: string): any[] => {
    if (val === undefined || val === null) return [];
    if (!Array.isArray(val)) {
      throw new Error(`بخش ${fieldName} در فایل پشتیبان نامعتبر است.`);
    }
    return val;
  };

  if (src.settings && typeof src.settings === 'object' && !Array.isArray(src.settings)) {
    store.settings = { ...store.settings, ...src.settings };
  }
  if (src.admin_users !== undefined) {
    const admins = ensureArray(src.admin_users, 'admin_users');
    if (admins.length > 0) {
      store.admin_users = admins;
    }
  }
  if (src.registrants !== undefined) store.registrants = ensureArray(src.registrants, 'registrants');
  if (src.questions !== undefined) store.questions = ensureArray(src.questions, 'questions');
  if (src.competition_sessions !== undefined) store.competition_sessions = ensureArray(src.competition_sessions, 'competition_sessions');
  if (src.competition_answers !== undefined) store.competition_answers = ensureArray(src.competition_answers, 'competition_answers');
  if (src.winners !== undefined) store.winners = ensureArray(src.winners, 'winners');
  if (src.audit_logs !== undefined) store.audit_logs = ensureArray(src.audit_logs, 'audit_logs');

  recomputeSequences();
  persistStore();

  return {
    registrants: store.registrants.length,
    questions: store.questions.length,
    sessions: store.competition_sessions.length,
    winners: store.winners.length
  };
}

function loadStoreFromDisk(): boolean {
  try {
    if (!fs.existsSync(DB_FILE)) return false;
    const rawText = fs.readFileSync(DB_FILE, 'utf8');
    if (!rawText.trim()) return false;
    const parsed = JSON.parse(rawText);
    applyImportedPayload(parsed);
    console.log(`Loaded persistent database from ${DB_FILE}`);
    return true;
  } catch (err) {
    console.error(`Failed to load database from ${DB_FILE}:`, err);
    return false;
  }
}

function addAuditLog(action: string, details: string | null = null) {
  store.audit_logs.push({
    id: seq.audit_logs++,
    action,
    details,
    timestamp: nowIso()
  });
  persistStore();
}

loadStoreFromDisk();

// Seed Admin user (username: admin, password: admin123 -> SHA-256 hash)
if (store.admin_users.length === 0) {
  const hash = crypto.createHash('sha256').update('admin123').digest('hex');
  store.admin_users.push({
    id: seq.admin_users++,
    username: 'admin',
    password_hash: hash
  });
}

// Seed default questions
if (store.questions.length === 0) {
  const defaultQuestions = [
    {
      text: 'کدام‌یک از روش‌های زیر نمونه بارز مهندسی اجتماعی (Social Engineering) محسوب می‌شود؟',
      type: 'multiple_choice',
      options: JSON.stringify([
        'ارسال ایمیل جعلی با ظاهر سازمان معتبر برای سرقت رمز عبور (فیشینگ)',
        'نفوذ به پورت‌های باز سرور با اسکنر آسیب‌پذیری',
        'استفاده از آنتی‌ویروس آپدیت‌نشده',
        'تنظیم نادرست فایروال'
      ]),
      correct_answer: 'ارسال ایمیل جعلی با ظاهر سازمان معتبر برای سرقت رمز عبور (فیشینگ)',
      points: 10,
      time_limit: 45,
      order_index: 1
    },
    {
      text: 'استفاده از احراز هویت چندمرحله‌ای (MFA) چقدر در جلوگیری از نفوذهای غیرمجاز موثر است؟',
      type: 'true_false',
      options: JSON.stringify(['صحیح', 'غلط']),
      correct_answer: 'صحیح',
      points: 10,
      time_limit: 30,
      order_index: 2
    },
    {
      text: 'وظیفه اصلی یک سامانه دیواره آتش (Firewall) در شبکه چیست؟',
      type: 'multiple_choice',
      options: JSON.stringify([
        'افزایش سرعت اینترنت',
        'کنترل ترافیک ورودی و خروجی بر اساس قوانین امنیتی مشخص',
        'رمزنگاری تمام فایل‌های هارد دیسک',
        'تولید خودکار کدهای امن'
      ]),
      correct_answer: 'کنترل ترافیک ورودی و خروجی بر اساس قوانین امنیتی مشخص',
      points: 10,
      time_limit: 40,
      order_index: 3
    },
    {
      text: 'رمزنگاری سرتاسری (End-to-End Encryption) چه مزیتی دارد؟',
      type: 'multiple_choice',
      options: JSON.stringify([
        'داده‌ها فقط توسط فرستنده و گیرنده نهایی قابل رمزگشایی هستند و ارائه‌دهنده سرویس نیز نمی‌تواند آن‌ها را بخواند',
        'باعث حذف کامل ویروس‌ها از سیستم می‌شود',
        'سرعت دانلود فایل‌ها را دو برابر می‌کند',
        'نیاز به کلمه عبور را کاملاً از بین می‌برد'
      ]),
      correct_answer: 'داده‌ها فقط توسط فرستنده و گیرنده نهایی قابل رمزگشایی هستند و ارائه‌دهنده سرویس نیز نمی‌تواند آن‌ها را بخواند',
      points: 10,
      time_limit: 45,
      order_index: 4
    },
    {
      text: 'حمله باج‌افزار (Ransomware) معمولاً چگونه عمل می‌کند؟',
      type: 'multiple_choice',
      options: JSON.stringify([
        'فایل‌های سیستم را رمزگذاری کرده و برای بازگشایی آن‌ها درخواست باج مالی می‌کند',
        'سرور را با درخواست‌های زیاد از کار می‌اندازد (DDoS)',
        'اطلاعات کارت بانکی را از کیبورد می‌دزدد',
        'صفحه نمایش را خاموش می‌کند'
      ]),
      correct_answer: 'فایل‌های سیستم را رمزگذاری کرده و برای بازگشایی آن‌ها درخواست باج مالی می‌کند',
      points: 10,
      time_limit: 40,
      order_index: 5
    }
  ];

  for (const q of defaultQuestions) {
    store.questions.push({
      id: seq.questions++,
      text: q.text,
      type: q.type,
      options: q.options,
      correct_answer: q.correct_answer,
      points: q.points,
      time_limit: q.time_limit,
      order_index: q.order_index,
      active: 1
    });
  }
}

// Ensure initial seeded state is written to disk on first run
if (!fs.existsSync(DB_FILE)) {
  persistStore();
}

// Iranian National ID validation function
function isValidNationalId(nationalId: string): boolean {
  if (!/^\d{10}$/.test(nationalId)) return false;
  if (/^(\d)\1{9}$/.test(nationalId)) return false;

  const check = parseInt(nationalId[9], 10);
  let sum = 0;
  for (let i = 0; i < 9; i++) {
    sum += parseInt(nationalId[i], 10) * (10 - i);
  }
  const remainder = sum % 11;
  return (remainder < 2 && check === remainder) || (remainder >= 2 && check === 11 - remainder);
}

// Iranian Mobile validation function (09xxxxxxxx)
function isValidMobile(mobile: string): boolean {
  return /^09\d{9}$/.test(mobile);
}

const app = express();
const server = createServer(app);
const io = new Server(server, {
  cors: { origin: '*' }
});

app.use(express.json({ limit: '25mb' }));

// Socket.io connections
io.on('connection', (socket) => {
  console.log('Client connected:', socket.id);

  socket.on('disconnect', () => {
    console.log('Client disconnected:', socket.id);
  });
});

// REST API Routes

// Get Settings
app.get('/api/settings', (req, res) => {
  res.json(store.settings);
});

// Update Settings (Admin)
app.put('/api/admin/settings', (req, res) => {
  const {
    site_title, header_icon, header_logo_url,
    event_title, event_subtitle, hero_badge_text, hero_title, event_description, event_date,
    start_time, end_time, venue, address, map_link,
    register_form_title, register_button_text,
    ticket_search_title, ticket_search_description, ticket_search_button_text,
    competition_title, competition_description,
    draw_badge_text, draw_title, draw_description,
    competition_active, draw_active, min_passing_score, min_correct_count, prize_count, digit_animation_speed,
    show_nav_home, show_nav_competition, show_nav_draw, show_nav_ticket,
    nav_home_label, nav_competition_label, nav_draw_label, nav_ticket_label
  } = req.body;

  const coalesce = <T,>(nextVal: T | null | undefined, prevVal: T): T =>
    nextVal !== undefined && nextVal !== null ? nextVal : prevVal;

  store.settings = {
    ...store.settings,
    site_title: coalesce(site_title, store.settings.site_title),
    header_icon: coalesce(header_icon, store.settings.header_icon),
    header_logo_url: coalesce(header_logo_url, store.settings.header_logo_url),
    event_title: coalesce(event_title, store.settings.event_title),
    event_subtitle: coalesce(event_subtitle, store.settings.event_subtitle),
    hero_badge_text: coalesce(hero_badge_text, store.settings.hero_badge_text),
    hero_title: coalesce(hero_title, store.settings.hero_title),
    event_description: coalesce(event_description, store.settings.event_description),
    event_date: coalesce(event_date, store.settings.event_date),
    start_time: coalesce(start_time, store.settings.start_time),
    end_time: coalesce(end_time, store.settings.end_time),
    venue: coalesce(venue, store.settings.venue),
    address: coalesce(address, store.settings.address),
    map_link: coalesce(map_link, store.settings.map_link),
    register_form_title: coalesce(register_form_title, store.settings.register_form_title),
    register_button_text: coalesce(register_button_text, store.settings.register_button_text),
    ticket_search_title: coalesce(ticket_search_title, store.settings.ticket_search_title),
    ticket_search_description: coalesce(ticket_search_description, store.settings.ticket_search_description),
    ticket_search_button_text: coalesce(ticket_search_button_text, store.settings.ticket_search_button_text),
    competition_title: coalesce(competition_title, store.settings.competition_title),
    competition_description: coalesce(competition_description, store.settings.competition_description),
    draw_badge_text: coalesce(draw_badge_text, store.settings.draw_badge_text),
    draw_title: coalesce(draw_title, store.settings.draw_title),
    draw_description: coalesce(draw_description, store.settings.draw_description),
    competition_active: coalesce(competition_active, store.settings.competition_active),
    draw_active: coalesce(draw_active, store.settings.draw_active),
    min_passing_score: coalesce(min_passing_score, store.settings.min_passing_score),
    min_correct_count: coalesce(min_correct_count, store.settings.min_correct_count),
    prize_count: coalesce(prize_count, store.settings.prize_count),
    digit_animation_speed: coalesce(digit_animation_speed, store.settings.digit_animation_speed),
    show_nav_home: coalesce(show_nav_home, store.settings.show_nav_home),
    show_nav_competition: coalesce(show_nav_competition, store.settings.show_nav_competition),
    show_nav_draw: coalesce(show_nav_draw, store.settings.show_nav_draw),
    show_nav_ticket: coalesce(show_nav_ticket, store.settings.show_nav_ticket),
    nav_home_label: coalesce(nav_home_label, store.settings.nav_home_label),
    nav_competition_label: coalesce(nav_competition_label, store.settings.nav_competition_label),
    nav_draw_label: coalesce(nav_draw_label, store.settings.nav_draw_label),
    nav_ticket_label: coalesce(nav_ticket_label, store.settings.nav_ticket_label)
  };

  persistStore();
  io.emit('settings_updated', store.settings);
  res.json({ success: true, settings: store.settings });
});

// Register User
app.post('/api/register', async (req, res) => {
  try {
    let { first_name, last_name, mobile, national_id, organization } = req.body;

    if (!first_name || !last_name || !mobile || !national_id || !organization || !String(organization).trim()) {
      return res.status(400).json({ error: 'لطفاً تمام فیلدهای ضروری را پر کنید.' });
    }

    mobile = String(mobile).trim();
    national_id = String(national_id).trim();
    organization = String(organization).trim();

    if (!isValidMobile(mobile)) {
      return res.status(400).json({ error: 'شماره موبایل نامعتبر است (باید ۱۱ رقم و با 09 شروع شود).' });
    }

    if (!isValidNationalId(national_id)) {
      return res.status(400).json({ error: 'کد ملی نامعتبر است. لطفاً کد ملی ۱۰ رقمی صحیح وارد کنید.' });
    }

    // Check duplicate mobile or national_id
    const existing = store.registrants.find(r => r.mobile === mobile || r.national_id === national_id);
    if (existing) {
      if (existing.mobile === mobile) {
        return res.status(400).json({ error: 'این شماره موبایل قبلاً در سامانه ثبت‌نام کرده است.', token: existing.token });
      }
      if (existing.national_id === national_id) {
        return res.status(400).json({ error: 'این کد ملی قبلاً در سامانه ثبت‌نام کرده است.', token: existing.token });
      }
    }

    // Generate unique secure token for ticket & QR code
    const token = crypto.randomBytes(16).toString('hex');

    const registrant: Registrant = {
      id: seq.registrants++,
      first_name: String(first_name).trim(),
      last_name: String(last_name).trim(),
      mobile,
      national_id,
      organization,
      token,
      registered_at: nowIso(),
      present: 0
    };
    store.registrants.push(registrant);

    // Generate QR Code data URL
    const qrDataUrl = await QRCode.toDataURL(token, { width: 300, margin: 2 });

    addAuditLog('REGISTER_USER', `ثبت‌نام کاربر جدید: ${registrant.first_name} ${registrant.last_name} - ${organization} (${mobile})`);

    io.emit('user_registered', {
      registrantId: registrant.id,
      first_name: registrant.first_name,
      last_name: registrant.last_name
    });

    res.json({
      success: true,
      message: 'ثبت‌نام با موفقیت انجام شد.',
      registrant,
      qrCode: qrDataUrl
    });
  } catch (err: any) {
    console.error('Registration error:', err);
    res.status(500).json({ error: 'خطای سرور در ثبت‌نام. لطفاً دوباره تلاش کنید.' });
  }
});

// Get Ticket details by token
app.get('/api/ticket/:token', async (req, res) => {
  try {
    const { token } = req.params;
    const registrant = store.registrants.find(r => r.token === token);

    if (!registrant) {
      return res.status(404).json({ error: 'بلیت مورد نظر یافت نشد.' });
    }

    const qrCode = await QRCode.toDataURL(token, { width: 300, margin: 2 });

    res.json({
      registrant,
      settings: store.settings,
      qrCode
    });
  } catch (err) {
    res.status(500).json({ error: 'خطا در دریافت بلیت.' });
  }
});

// Admin Login
app.post('/api/admin/login', (req, res) => {
  const { username, password } = req.body;
  if (!username || !password) {
    return res.status(400).json({ error: 'نام کاربری و رمز عبور الزامی است.' });
  }

  const admin = store.admin_users.find(u => u.username === username);
  if (!admin) {
    return res.status(401).json({ error: 'نام کاربری یا رمز عبور اشتباه است.' });
  }

  const hash = crypto.createHash('sha256').update(password).digest('hex');
  if (hash !== admin.password_hash) {
    addAuditLog('ADMIN_LOGIN_FAIL', `تلاش ناموفق ورود برای نام کاربری: ${username}`);
    return res.status(401).json({ error: 'نام کاربری یا رمز عبور اشتباه است.' });
  }

  const sessionToken = crypto.randomBytes(32).toString('hex');
  addAuditLog('ADMIN_LOGIN_SUCCESS', `ورود موفق ادمین: ${username}`);

  res.json({
    success: true,
    token: sessionToken,
    username: admin.username
  });
});

// Admin Password Change
app.put('/api/admin/password', (req, res) => {
  const { current_password, new_password } = req.body;
  if (!current_password || !new_password) {
    return res.status(400).json({ error: 'رمز عبور فعلی و جدید الزامی است.' });
  }

  const admin = store.admin_users.find(u => u.username === 'admin');
  if (!admin) {
    return res.status(404).json({ error: 'کاربر ادمین یافت نشد.' });
  }

  const currentHash = crypto.createHash('sha256').update(current_password).digest('hex');
  if (currentHash !== admin.password_hash) {
    return res.status(400).json({ error: 'رمز عبور فعلی اشتباه است.' });
  }

  admin.password_hash = crypto.createHash('sha256').update(new_password).digest('hex');
  addAuditLog('CHANGE_ADMIN_PASSWORD', 'تغییر رمز عبور ادمین');

  res.json({ success: true, message: 'رمز عبور با موفقیت تغییر یافت.' });
});

// Admin Statistics Dashboard
app.get('/api/admin/stats', (req, res) => {
  const totalRegistrants = store.registrants.length;
  const today = todayDate();
  const todayRegistrants = store.registrants.filter(r => r.registered_at.slice(0, 10) === today).length;
  const totalParticipants = new Set(store.competition_sessions.map(s => s.registrant_id)).size;
  const finishedParticipants = store.competition_sessions.filter(s => s.status === 'finished').length;
  const presentCount = store.registrants.filter(r => r.present === 1).length;

  const minScore = store.settings.min_passing_score || 60;
  const eligibleCount = store.competition_sessions.filter(s => s.status === 'finished' && s.score >= minScore).length;

  const winnerCount = store.winners.length;

  const recentRegistrants = [...store.registrants]
    .sort((a, b) => b.id - a.id)
    .slice(0, 5)
    .map(({ first_name, last_name, mobile, organization, registered_at }) => ({
      first_name, last_name, mobile, organization, registered_at
    }));

  const recentWinners = [...store.winners]
    .sort((a, b) => b.id - a.id)
    .slice(0, 5)
    .map(w => {
      const r = store.registrants.find(reg => reg.id === w.registrant_id);
      return {
        rank: w.rank,
        prize_title: w.prize_title,
        drawn_at: w.drawn_at,
        first_name: r?.first_name ?? '',
        last_name: r?.last_name ?? '',
        mobile: r?.mobile ?? ''
      };
    });

  res.json({
    totalRegistrants,
    todayRegistrants,
    totalParticipants,
    finishedParticipants,
    presentCount,
    eligibleCount,
    winnerCount,
    recentRegistrants,
    recentWinners
  });
});

// Admin Registrants List
app.get('/api/admin/registrants', (req, res) => {
  const registrants = [...store.registrants].sort((a, b) => b.id - a.id);
  res.json(registrants);
});

// Delete Registrant
app.delete('/api/admin/registrants/:id', (req, res) => {
  const id = Number(req.params.id);
  store.registrants = store.registrants.filter(r => r.id !== id);
  const removedSessionIds = new Set(
    store.competition_sessions.filter(s => s.registrant_id === id).map(s => s.id)
  );
  store.competition_sessions = store.competition_sessions.filter(s => s.registrant_id !== id);
  store.competition_answers = store.competition_answers.filter(a => !removedSessionIds.has(a.session_id));
  store.winners = store.winners.filter(w => w.registrant_id !== id);
  addAuditLog('DELETE_REGISTRANT', `حذف کاربر شماره ${req.params.id}`);
  res.json({ success: true });
});

// Toggle Present Status
app.patch('/api/admin/registrants/:id/present', (req, res) => {
  const id = Number(req.params.id);
  const { present } = req.body;
  const reg = store.registrants.find(r => r.id === id);
  if (reg) {
    reg.present = present ? 1 : 0;
    persistStore();
  }
  res.json({ success: true });
});

// Questions Management (Admin)
app.get('/api/admin/questions', (req, res) => {
  const questions = [...store.questions].sort((a, b) => a.order_index - b.order_index || a.id - b.id);
  const parsed = questions.map(q => {
    let parsedOpts: any[] = [];
    try {
      parsedOpts = typeof q.options === 'string' ? JSON.parse(q.options) : (q.options || []);
    } catch {
      parsedOpts = [];
    }
    return { ...q, options: parsedOpts };
  });
  res.json(parsed);
});

app.post('/api/admin/questions', (req, res) => {
  const { text, type, options, correct_answer, points, time_limit, order_index } = req.body;
  const optionsStr = typeof options === 'string' ? options : JSON.stringify(options || []);
  const newQuestion: Question = {
    id: seq.questions++,
    text,
    type: type || 'multiple_choice',
    options: optionsStr,
    correct_answer,
    points: points || 10,
    time_limit: time_limit || 30,
    order_index: order_index || 0,
    active: 1
  };
  store.questions.push(newQuestion);
  persistStore();

  res.json({ success: true, id: newQuestion.id });
});

app.put('/api/admin/questions/:id', (req, res) => {
  const id = Number(req.params.id);
  const { text, type, options, correct_answer, points, time_limit, order_index, active } = req.body;
  const q = store.questions.find(item => item.id === id);
  if (q) {
    const coalesce = <T,>(nextVal: T | null | undefined, prevVal: T): T =>
      nextVal !== undefined && nextVal !== null ? nextVal : prevVal;
    const optionsStr = options !== undefined ? (typeof options === 'string' ? options : JSON.stringify(options)) : null;

    q.text = coalesce(text, q.text);
    q.type = coalesce(type, q.type);
    q.options = coalesce(optionsStr, q.options);
    q.correct_answer = coalesce(correct_answer, q.correct_answer);
    q.points = coalesce(points, q.points);
    q.time_limit = coalesce(time_limit, q.time_limit);
    q.order_index = coalesce(order_index, q.order_index);
    q.active = coalesce(active, q.active);
    persistStore();
  }

  res.json({ success: true });
});

app.delete('/api/admin/questions/:id', (req, res) => {
  const id = Number(req.params.id);
  store.questions = store.questions.filter(q => q.id !== id);
  store.competition_answers = store.competition_answers.filter(a => a.question_id !== id);
  persistStore();
  res.json({ success: true });
});

// Competition Auth (User enters mobile or national ID or token)
app.post('/api/competition/auth', (req, res) => {
  const { query } = req.body;
  if (!query) {
    return res.status(400).json({ error: 'لطفاً شماره موبایل، کد ملی یا توکن بلیت را وارد کنید.' });
  }

  const trimmed = String(query).trim();
  const registrant = store.registrants.find(
    r => r.mobile === trimmed || r.national_id === trimmed || r.token === trimmed
  );

  if (!registrant) {
    return res.status(404).json({ error: 'کاربری با این مشخصات یافت نشد. لطفاً ابتدا ثبت‌نام کنید.' });
  }

  let session = store.competition_sessions.find(s => s.registrant_id === registrant.id);
  if (!session) {
    session = {
      id: seq.competition_sessions++,
      registrant_id: registrant.id,
      started_at: nowIso(),
      finished_at: null,
      score: 0,
      correct_count: 0,
      incorrect_count: 0,
      status: 'waiting'
    };
    store.competition_sessions.push(session);
    persistStore();
  }

  res.json({
    success: true,
    registrant,
    session
  });
});

// Get Competition Status & Questions
app.get('/api/competition/status', (req, res) => {
  const activeQuestions = store.questions
    .filter(q => q.active === 1)
    .sort((a, b) => a.order_index - b.order_index);

  const parsedQuestions = activeQuestions.map(q => ({
    id: q.id,
    text: q.text,
    type: q.type,
    options: JSON.parse(q.options),
    points: q.points,
    time_limit: q.time_limit,
    order_index: q.order_index
  }));

  res.json({
    settings: store.settings,
    questions: parsedQuestions
  });
});

// Start Competition (Admin)
app.post('/api/admin/competition/start', (req, res) => {
  store.settings.competition_status = 'running';
  store.settings.competition_active = 1;
  addAuditLog('START_COMPETITION', 'مسابقه آنلاین توسط ادمین آغاز شد');

  io.emit('competition_status_changed', { status: 'running', active: 1 });
  res.json({ success: true, message: 'مسابقه آغاز شد.' });
});

// Finish Competition (Admin)
app.post('/api/admin/competition/finish', (req, res) => {
  store.settings.competition_status = 'finished';

  for (const s of store.competition_sessions) {
    if (s.status === 'in_progress') {
      s.status = 'finished';
      s.finished_at = nowIso();
    }
  }

  addAuditLog('FINISH_COMPETITION', 'مسابقه آنلاین پایان یافت');

  io.emit('competition_status_changed', { status: 'finished' });
  res.json({ success: true, message: 'مسابقه پایان یافت.' });
});

// Submit Answer
app.post('/api/competition/answer', (req, res) => {
  const { session_id, question_id, selected_answer } = req.body;
  if (!session_id || !question_id || selected_answer === undefined) {
    return res.status(400).json({ error: 'اطلاعات ناقص است.' });
  }

  const sessionIdNum = Number(session_id);
  const questionIdNum = Number(question_id);

  const session = store.competition_sessions.find(s => s.id === sessionIdNum);
  if (!session || session.status === 'finished') {
    return res.status(400).json({ error: 'این نشست مسابقه پایان یافته است.' });
  }

  const question = store.questions.find(q => q.id === questionIdNum);
  if (!question) {
    return res.status(404).json({ error: 'سؤال یافت نشد.' });
  }

  const isCorrect = question.correct_answer.trim() === String(selected_answer).trim() ? 1 : 0;

  const existingAnswer = store.competition_answers.find(
    a => a.session_id === sessionIdNum && a.question_id === questionIdNum
  );
  if (existingAnswer) {
    existingAnswer.selected_answer = String(selected_answer);
    existingAnswer.is_correct = isCorrect;
  } else {
    store.competition_answers.push({
      id: seq.competition_answers++,
      session_id: sessionIdNum,
      question_id: questionIdNum,
      selected_answer: String(selected_answer),
      is_correct: isCorrect,
      answered_at: nowIso()
    });
  }

  // Recalculate session score & correct count
  let score = 0;
  let correctCount = 0;
  for (const a of store.competition_answers) {
    if (a.session_id === sessionIdNum) {
      const q = store.questions.find(item => item.id === a.question_id);
      if (q && a.is_correct === 1) {
        score += q.points;
        correctCount += 1;
      }
    }
  }

  session.score = score;
  session.correct_count = correctCount;
  persistStore();

  res.json({
    success: true,
    isCorrect: isCorrect === 1,
    score
  });
});

// Finish User Session
app.post('/api/competition/submit-session', (req, res) => {
  const sessionIdNum = Number(req.body.session_id);
  const session = store.competition_sessions.find(s => s.id === sessionIdNum);
  if (!session) return res.status(404).json({ error: 'نشست یافت نشد.' });

  session.status = 'finished';
  session.finished_at = nowIso();
  persistStore();

  res.json({ success: true, session });
});

// Get Session Result & Answers Breakdown
app.get('/api/competition/result/:sessionId', (req, res) => {
  const sessionIdNum = Number(req.params.sessionId);
  const session = store.competition_sessions.find(s => s.id === sessionIdNum);
  if (!session) return res.status(404).json({ error: 'نتیجه یافت نشد.' });

  const reg = store.registrants.find(r => r.id === session.registrant_id);
  const sessionWithUser = {
    ...session,
    first_name: reg?.first_name ?? '',
    last_name: reg?.last_name ?? '',
    mobile: reg?.mobile ?? ''
  };

  const answers = store.competition_answers
    .filter(a => a.session_id === sessionIdNum)
    .map(a => {
      const q = store.questions.find(item => item.id === a.question_id);
      return {
        ...a,
        question_text: q?.text ?? '',
        options: q ? JSON.parse(q.options) : [],
        correct_answer: q?.correct_answer ?? '',
        points: q?.points ?? 0
      };
    });

  const totalQuestions = store.questions.filter(q => q.active === 1).length;

  res.json({
    session: sessionWithUser,
    answers,
    totalQuestions
  });
});

// Admin Participants List
app.get('/api/admin/participants', (req, res) => {
  const participants = store.competition_sessions
    .map(s => {
      const r = store.registrants.find(reg => reg.id === s.registrant_id);
      return {
        ...s,
        first_name: r?.first_name ?? '',
        last_name: r?.last_name ?? '',
        mobile: r?.mobile ?? '',
        national_id: r?.national_id ?? ''
      };
    })
    .sort((a, b) => b.score - a.score || a.id - b.id);
  res.json(participants);
});

// Lucky Draw APIs
app.post('/api/admin/draw/activate', (req, res) => {
  const { active } = req.body;
  store.settings.draw_active = active ? 1 : 0;
  persistStore();
  io.emit('draw_status_changed', { draw_active: store.settings.draw_active });
  res.json({ success: true });
});

// Get Eligible Participants for Lucky Draw
app.get('/api/admin/draw/eligible', (req, res) => {
  const minScore = store.settings.min_passing_score || 60;
  const winnerIds = new Set(store.winners.map(w => w.registrant_id));

  const eligible = store.competition_sessions
    .filter(s => s.score >= minScore && !winnerIds.has(s.registrant_id))
    .map(s => {
      const r = store.registrants.find(reg => reg.id === s.registrant_id);
      return {
        score: s.score,
        correct_count: s.correct_count,
        registrant_id: r?.id ?? s.registrant_id,
        first_name: r?.first_name ?? '',
        last_name: r?.last_name ?? '',
        mobile: r?.mobile ?? ''
      };
    })
    .sort((a, b) => b.score - a.score);

  res.json(eligible);
});

// Draw Next Winner (Secure server-side random selection with 11-digit mobile wheel)
app.post('/api/admin/draw/winner', (req, res) => {
  const minScore = store.settings.min_passing_score || 0;
  const winnerIds = new Set(store.winners.map(w => w.registrant_id));

  const eligible = store.competition_sessions
    .filter(s => s.score >= minScore && !winnerIds.has(s.registrant_id))
    .map(s => {
      const r = store.registrants.find(reg => reg.id === s.registrant_id);
      return r
        ? {
            score: s.score,
            registrant_id: r.id,
            first_name: r.first_name,
            last_name: r.last_name,
            mobile: r.mobile
          }
        : null;
    })
    .filter((item): item is NonNullable<typeof item> => item !== null);

  if (eligible.length === 0) {
    return res.status(400).json({ error: 'هیچ فرد واجد شرایطی برای قرعه‌کشی باقی نمانده است.' });
  }

  // Cryptographically secure random index selection
  const randomIndex = crypto.randomInt(0, eligible.length);
  const winner = eligible[randomIndex];

  const rankCount = store.winners.length + 1;
  const prizeTitle = `برنده جایزه شماره ${rankCount} هفته امنیت سایبری`;

  store.winners.push({
    id: seq.winners++,
    registrant_id: winner.registrant_id,
    rank: rankCount,
    drawn_at: nowIso(),
    prize_title: prizeTitle
  });

  addAuditLog('DRAW_WINNER', `انتخاب برنده: ${winner.first_name} ${winner.last_name} (${winner.mobile}) - رتبه ${rankCount}`);

  io.emit('winner_selected', {
    winner: {
      registrant_id: winner.registrant_id,
      first_name: winner.first_name,
      last_name: winner.last_name,
      mobile: winner.mobile,
      rank: rankCount,
      prize_title: prizeTitle
    }
  });

  res.json({
    success: true,
    winner: {
      ...winner,
      rank: rankCount,
      prize_title: prizeTitle
    }
  });
});

app.get('/api/draw/winners', (req, res) => {
  const winners = [...store.winners]
    .sort((a, b) => a.rank - b.rank)
    .map(w => {
      const r = store.registrants.find(reg => reg.id === w.registrant_id);
      return {
        ...w,
        first_name: r?.first_name ?? '',
        last_name: r?.last_name ?? '',
        mobile: r?.mobile ?? ''
      };
    });
  res.json(winners);
});

// Database Backup Export API
app.get('/api/admin/backup', (req, res) => {
  const dateTag = todayDate();
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="cyber_event_backup_${dateTag}.json"`);
  res.send(JSON.stringify(buildBackupPayload(), null, 2));
});

// Database Backup Import API (accepts wrapped or legacy flat JSON backups)
app.post('/api/admin/backup/import', (req, res) => {
  try {
    const counts = applyImportedPayload(req.body);
    addAuditLog(
      'IMPORT_BACKUP',
      `بازیابی نسخه پشتیبان: ${counts.registrants} ثبت‌نام، ${counts.questions} سوال، ${counts.winners} برنده`
    );

    io.emit('settings_updated', store.settings);
    io.emit('competition_status_changed', {
      status: store.settings.competition_status,
      active: store.settings.competition_active
    });
    io.emit('draw_status_changed', {
      draw_active: store.settings.draw_active
    });

    res.json({
      success: true,
      message: 'فایل پشتیبان با موفقیت بازیابی و ذخیره شد.',
      counts
    });
  } catch (err: any) {
    res.status(400).json({
      error: err?.message || 'خطا در بازیابی فایل پشتیبان. لطفاً یک فایل JSON معتبر انتخاب کنید.'
    });
  }
});

// Vite Middleware Integration for Development / Production
async function startServer() {
  const isProduction = process.env.NODE_ENV === 'production';

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa'
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distPath)) {
      app.use(express.static(distPath));
      app.get('*', (req, res) => {
        res.sendFile(path.join(distPath, 'index.html'));
      });
    }
  }

  const PORT = Number(process.env.PORT) || 3000;
  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on http://0.0.0.0:${PORT}`);
    console.log(`Persistent DB file: ${DB_FILE}`);
  });
}

startServer().catch(err => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
