import express from 'express';
import { createServer } from 'http';
import { Server } from 'socket.io';
import Database from 'better-sqlite3';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import crypto from 'crypto';
import QRCode from 'qrcode';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Ensure data directory exists
const dataDir = path.join(__dirname, 'data');
if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}

const dbPath = path.join(dataDir, 'event.sqlite');
const db = new Database(dbPath);

// Enable WAL mode & foreign keys
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

// Initialize Database Tables
db.exec(`
  CREATE TABLE IF NOT EXISTS settings (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    event_title TEXT DEFAULT 'هفته امنیت سایبری ۱۴۰۵',
    event_subtitle TEXT DEFAULT 'سامانه جامع ثبت‌نام، مسابقه و قرعه‌کشی زنده',
    event_description TEXT DEFAULT 'به رویداد بزرگ هفته امنیت سایبری خوش آمدید. با شرکت در مسابقه و قرعه‌کشی، جوایز ارزنده ببرید.',
    event_date TEXT DEFAULT '۱۵ لغرف ۲۱ آذر ۱۴۰۵',
    start_time TEXT DEFAULT '09:00',
    end_time TEXT DEFAULT '17:00',
    venue TEXT DEFAULT 'سالن همایش‌های بین‌المللی برج میلاد',
    address TEXT DEFAULT 'تهران، بزرگراه شیخ فضل‌الله نوری',
    map_link TEXT DEFAULT '',
    competition_active INTEGER DEFAULT 0,
    draw_active INTEGER DEFAULT 0,
    competition_status TEXT DEFAULT 'waiting', -- waiting, running, finished
    draw_status TEXT DEFAULT 'waiting', -- waiting, running, finished
    min_passing_score INTEGER DEFAULT 60,
    min_correct_count INTEGER DEFAULT 3,
    prize_count INTEGER DEFAULT 5,
    digit_animation_speed INTEGER DEFAULT 1500
  );

  INSERT OR IGNORE INTO settings (id) VALUES (1);

  CREATE TABLE IF NOT EXISTS admin_users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT UNIQUE NOT NULL,
    password_hash TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS registrants (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    first_name TEXT NOT NULL,
    last_name TEXT NOT NULL,
    mobile TEXT UNIQUE NOT NULL,
    national_id TEXT UNIQUE NOT NULL,
    token TEXT UNIQUE NOT NULL,
    registered_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    present INTEGER DEFAULT 0
  );

  CREATE TABLE IF NOT EXISTS questions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    text TEXT NOT NULL,
    type TEXT DEFAULT 'multiple_choice', -- multiple_choice, true_false
    options TEXT NOT NULL, -- JSON array of strings
    correct_answer TEXT NOT NULL,
    points INTEGER DEFAULT 10,
    time_limit INTEGER DEFAULT 30, -- seconds
    order_index INTEGER DEFAULT 0,
    active INTEGER DEFAULT 1
  );

  CREATE TABLE IF NOT EXISTS competition_sessions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    registrant_id INTEGER NOT NULL,
    started_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    finished_at DATETIME,
    score INTEGER DEFAULT 0,
    correct_count INTEGER DEFAULT 0,
    incorrect_count INTEGER DEFAULT 0,
    status TEXT DEFAULT 'in_progress', -- in_progress, finished
    FOREIGN KEY (registrant_id) REFERENCES registrants(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS competition_answers (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    session_id INTEGER NOT NULL,
    question_id INTEGER NOT NULL,
    selected_answer TEXT NOT NULL,
    is_correct INTEGER DEFAULT 0,
    answered_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (session_id) REFERENCES competition_sessions(id) ON DELETE CASCADE,
    FOREIGN KEY (question_id) REFERENCES questions(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS winners (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    registrant_id INTEGER NOT NULL,
    rank INTEGER NOT NULL,
    drawn_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    prize_title TEXT DEFAULT 'جایزه ویژه هفته امنیت سایبری',
    FOREIGN KEY (registrant_id) REFERENCES registrants(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS audit_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    action TEXT NOT NULL,
    details TEXT,
    timestamp DATETIME DEFAULT CURRENT_TIMESTAMP
  );
`);

// Seed Admin user if none exists (username: admin, password: admin123 -> SHA-256 hash)
const adminCount = db.prepare('SELECT COUNT(*) as count FROM admin_users').get() as { count: number };
if (adminCount.count === 0) {
  const hash = crypto.createHash('sha256').update('admin123').digest('hex');
  db.prepare('INSERT INTO admin_users (username, password_hash) VALUES (?, ?)').run('admin', hash);
}

// Seed default questions if none exist
const questionCount = db.prepare('SELECT COUNT(*) as count FROM questions').get() as { count: number };
if (questionCount.count === 0) {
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

  const insertQ = db.prepare(`
    INSERT INTO questions (text, type, options, correct_answer, points, time_limit, order_index)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);

  for (const q of defaultQuestions) {
    insertQ.run(q.text, q.type, q.options, q.correct_answer, q.points, q.time_limit, q.order_index);
  }
}

// Iranian National ID validation function
function isValidNationalId(nationalId: string): boolean {
  if (!/^\d{10}$/.test(nationalId)) return false;
  // Check for repeated digits like 0000000000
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

app.use(express.json());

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
  const settings = db.prepare('SELECT * FROM settings WHERE id = 1').get();
  res.json(settings);
});

// Update Settings (Admin)
app.put('/api/admin/settings', (req, res) => {
  const {
    event_title, event_subtitle, event_description, event_date,
    start_time, end_time, venue, address, map_link,
    competition_active, draw_active, min_passing_score, min_correct_count, prize_count, digit_animation_speed
  } = req.body;

  db.prepare(`
    UPDATE settings SET
      event_title = COALESCE(?, event_title),
      event_subtitle = COALESCE(?, event_subtitle),
      event_description = COALESCE(?, event_description),
      event_date = COALESCE(?, event_date),
      start_time = COALESCE(?, start_time),
      end_time = COALESCE(?, end_time),
      venue = COALESCE(?, venue),
      address = COALESCE(?, address),
      map_link = COALESCE(?, map_link),
      competition_active = COALESCE(?, competition_active),
      draw_active = COALESCE(?, draw_active),
      min_passing_score = COALESCE(?, min_passing_score),
      min_correct_count = COALESCE(?, min_correct_count),
      prize_count = COALESCE(?, prize_count),
      digit_animation_speed = COALESCE(?, digit_animation_speed)
    WHERE id = 1
  `).run(
    event_title, event_subtitle, event_description, event_date,
    start_time, end_time, venue, address, map_link,
    competition_active, draw_active, min_passing_score, min_correct_count, prize_count, digit_animation_speed
  );

  const updated = db.prepare('SELECT * FROM settings WHERE id = 1').get();
  io.emit('settings_updated', updated);
  res.json({ success: true, settings: updated });
});

// Register User
app.post('/api/register', async (req, res) => {
  try {
    let { first_name, last_name, mobile, national_id } = req.body;

    if (!first_name || !last_name || !mobile || !national_id) {
      return res.status(400).json({ error: 'لطفاً تمام فیلدهای ضروری را پر کنید.' });
    }

    mobile = mobile.trim();
    national_id = national_id.trim();

    if (!isValidMobile(mobile)) {
      return res.status(400).json({ error: 'شماره موبایل نامعتبر است (باید ۱۱ رقم و با 09 شروع شود).' });
    }

    if (!isValidNationalId(national_id)) {
      return res.status(400).json({ error: 'کد ملی نامعتبر است. لطفاً کد ملی ۱۰ رقمی صحیح وارد کنید.' });
    }

    // Check duplicate mobile or national_id
    const existing = db.prepare('SELECT * FROM registrants WHERE mobile = ? OR national_id = ?').get(mobile, national_id) as any;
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

    const info = db.prepare(`
      INSERT INTO registrants (first_name, last_name, mobile, national_id, token)
      VALUES (?, ?, ?, ?, ?)
    `).run(first_name.trim(), last_name.trim(), mobile, national_id, token);

    const registrantId = info.lastInsertRowid;
    const registrant = db.prepare('SELECT * FROM registrants WHERE id = ?').get(registrantId);

    // Generate QR Code data URL
    const qrDataUrl = await QRCode.toDataURL(token, { width: 300, margin: 2 });

    db.prepare('INSERT INTO audit_logs (action, details) VALUES (?, ?)').run('REGISTER_USER', `ثبت‌نام کاربر جدید: ${first_name} ${last_name} (${mobile})`);

    io.emit('user_registered', { registrantId, first_name, last_name });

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
    const registrant = db.prepare('SELECT * FROM registrants WHERE token = ?').get(token) as any;

    if (!registrant) {
      return res.status(404).json({ error: 'بلیت مورد نظر یافت نشد.' });
    }

    const settings = db.prepare('SELECT * FROM settings WHERE id = 1').get();
    const qrCode = await QRCode.toDataURL(token, { width: 300, margin: 2 });

    res.json({
      registrant,
      settings,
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

  const admin = db.prepare('SELECT * FROM admin_users WHERE username = ?').get(username) as any;
  if (!admin) {
    return res.status(401).json({ error: 'نام کاربری یا رمز عبور اشتباه است.' });
  }

  const hash = crypto.createHash('sha256').update(password).digest('hex');
  if (hash !== admin.password_hash) {
    db.prepare('INSERT INTO audit_logs (action, details) VALUES (?, ?)').run('ADMIN_LOGIN_FAIL', `تلاش ناموفق ورود برای نام کاربری: ${username}`);
    return res.status(401).json({ error: 'نام کاربری یا رمز عبور اشتباه است.' });
  }

  const sessionToken = crypto.randomBytes(32).toString('hex');
  db.prepare('INSERT INTO audit_logs (action, details) VALUES (?, ?)').run('ADMIN_LOGIN_SUCCESS', `ورود موفق ادمین: ${username}`);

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

  const admin = db.prepare('SELECT * FROM admin_users WHERE username = ?').get('admin') as any;
  const currentHash = crypto.createHash('sha256').update(current_password).digest('hex');
  if (currentHash !== admin.password_hash) {
    return res.status(400).json({ error: 'رمز عبور فعلی اشتباه است.' });
  }

  const newHash = crypto.createHash('sha256').update(new_password).digest('hex');
  db.prepare('UPDATE admin_users SET password_hash = ? WHERE username = ?').run(newHash, 'admin');
  db.prepare('INSERT INTO audit_logs (action, details) VALUES (?, ?)').run('CHANGE_ADMIN_PASSWORD', 'تغییر رمز عبور ادمین');

  res.json({ success: true, message: 'رمز عبور با موفقیت تغییر یافت.' });
});

// Admin Statistics Dashboard
app.get('/api/admin/stats', (req, res) => {
  const totalRegistrants = (db.prepare('SELECT COUNT(*) as c FROM registrants').get() as any).c;
  const todayRegistrants = (db.prepare("SELECT COUNT(*) as c FROM registrants WHERE date(registered_at) = date('now')").get() as any).c;
  const totalParticipants = (db.prepare('SELECT COUNT(DISTINCT registrant_id) as c FROM competition_sessions').get() as any).c;
  const finishedParticipants = (db.prepare("SELECT COUNT(*) as c FROM competition_sessions WHERE status = 'finished'").get() as any).c;
  const presentCount = (db.prepare('SELECT COUNT(*) as c FROM registrants WHERE present = 1').get() as any).c;

  const settings = db.prepare('SELECT * FROM settings WHERE id = 1').get() as any;
  const minScore = settings.min_passing_score || 60;
  const eligibleCount = (db.prepare('SELECT COUNT(*) as c FROM competition_sessions WHERE status = ? AND score >= ?').get('finished', minScore) as any).c;

  const winnerCount = (db.prepare('SELECT COUNT(*) as c FROM winners').get() as any).c;

  const recentRegistrants = db.prepare('SELECT first_name, last_name, mobile, registered_at FROM registrants ORDER BY id DESC LIMIT 5').all();
  const recentWinners = db.prepare(`
    SELECT w.rank, w.prize_title, w.drawn_at, r.first_name, r.last_name, r.mobile
    FROM winners w JOIN registrants r ON w.registrant_id = r.id ORDER BY w.id DESC LIMIT 5
  `).all();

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
  const registrants = db.prepare('SELECT * FROM registrants ORDER BY id DESC').all();
  res.json(registrants);
});

// Delete Registrant
app.delete('/api/admin/registrants/:id', (req, res) => {
  const { id } = req.params;
  db.prepare('DELETE FROM registrants WHERE id = ?').run(id);
  db.prepare('INSERT INTO audit_logs (action, details) VALUES (?, ?)').run('DELETE_REGISTRANT', `حذف کاربر شماره ${id}`);
  res.json({ success: true });
});

// Toggle Present Status
app.patch('/api/admin/registrants/:id/present', (req, res) => {
  const { id } = req.params;
  const { present } = req.body;
  db.prepare('UPDATE registrants SET present = ? WHERE id = ?').run(present ? 1 : 0, id);
  res.json({ success: true });
});

// Questions Management (Admin)
app.get('/api/admin/questions', (req, res) => {
  const questions = db.prepare('SELECT * FROM questions ORDER BY order_index ASC, id ASC').all() as any[];
  const parsed = questions.map(q => {
    let parsedOpts = [];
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
  const info = db.prepare(`
    INSERT INTO questions (text, type, options, correct_answer, points, time_limit, order_index)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(text, type || 'multiple_choice', optionsStr, correct_answer, points || 10, time_limit || 30, order_index || 0);

  res.json({ success: true, id: info.lastInsertRowid });
});

app.put('/api/admin/questions/:id', (req, res) => {
  const { id } = req.params;
  const { text, type, options, correct_answer, points, time_limit, order_index, active } = req.body;
  const optionsStr = options !== undefined ? (typeof options === 'string' ? options : JSON.stringify(options)) : null;
  db.prepare(`
    UPDATE questions SET
      text = COALESCE(?, text),
      type = COALESCE(?, type),
      options = COALESCE(?, options),
      correct_answer = COALESCE(?, correct_answer),
      points = COALESCE(?, points),
      time_limit = COALESCE(?, time_limit),
      order_index = COALESCE(?, order_index),
      active = COALESCE(?, active)
    WHERE id = ?
  `).run(text, type, optionsStr, correct_answer, points, time_limit, order_index, active, id);

  res.json({ success: true });
});

app.delete('/api/admin/questions/:id', (req, res) => {
  const { id } = req.params;
  db.prepare('DELETE FROM questions WHERE id = ?').run(id);
  res.json({ success: true });
});

// Competition Auth (User enters mobile or national ID or token)
app.post('/api/competition/auth', (req, res) => {
  const { query } = req.body; // mobile or national_id or token
  if (!query) {
    return res.status(400).json({ error: 'لطفاً شماره موبایل، کد ملی یا توکن بلیت را وارد کنید.' });
  }

  const registrant = db.prepare(`
    SELECT * FROM registrants WHERE mobile = ? OR national_id = ? OR token = ?
  `).get(query.trim(), query.trim(), query.trim()) as any;

  if (!registrant) {
    return res.status(404).json({ error: 'کاربری با این مشخصات یافت نشد. لطفاً ابتدا ثبت‌نام کنید.' });
  }

  // Check if competition is active
  const settings = db.prepare('SELECT * FROM settings WHERE id = 1') as any;

  // Find or create session
  let session = db.prepare('SELECT * FROM competition_sessions WHERE registrant_id = ?').get(registrant.id) as any;
  if (!session) {
    const info = db.prepare("INSERT INTO competition_sessions (registrant_id, status) VALUES (?, 'waiting')").run(registrant.id);
    session = db.prepare('SELECT * FROM competition_sessions WHERE id = ?').get(info.lastInsertRowid);
  }

  res.json({
    success: true,
    registrant,
    session
  });
});

// Get Competition Status & Questions
app.get('/api/competition/status', (req, res) => {
  const settings = db.prepare('SELECT * FROM settings WHERE id = 1').get() as any;
  const questions = db.prepare('SELECT id, text, type, options, points, time_limit, order_index FROM questions WHERE active = 1 ORDER BY order_index ASC').all();

  // Parse options JSON
  const parsedQuestions = questions.map((q: any) => ({
    ...q,
    options: JSON.parse(q.options)
  }));

  res.json({
    settings,
    questions: parsedQuestions
  });
});

// Start Competition (Admin)
app.post('/api/admin/competition/start', (req, res) => {
  db.prepare("UPDATE settings SET competition_status = 'running', competition_active = 1 WHERE id = 1").run();
  db.prepare('INSERT INTO audit_logs (action, details) VALUES (?, ?)').run('START_COMPETITION', 'مسابقه آنلاین توسط ادمین آغاز شد');

  io.emit('competition_status_changed', { status: 'running', active: 1 });
  res.json({ success: true, message: 'مسابقه آغاز شد.' });
});

// Finish Competition (Admin)
app.post('/api/admin/competition/finish', (req, res) => {
  db.prepare("UPDATE settings SET competition_status = 'finished' WHERE id = 1").run();

  // Finalize all active sessions
  db.prepare("UPDATE competition_sessions SET status = 'finished', finished_at = CURRENT_TIMESTAMP WHERE status = 'in_progress'").run();

  db.prepare('INSERT INTO audit_logs (action, details) VALUES (?, ?)').run('FINISH_COMPETITION', 'مسابقه آنلاین پایان یافت');

  io.emit('competition_status_changed', { status: 'finished' });
  res.json({ success: true, message: 'مسابقه پایان یافت.' });
});

// Submit Answer
app.post('/api/competition/answer', (req, res) => {
  const { session_id, question_id, selected_answer } = req.body;
  if (!session_id || !question_id || selected_answer === undefined) {
    return res.status(400).json({ error: 'اطلاعات ناقص است.' });
  }

  const session = db.prepare('SELECT * FROM competition_sessions WHERE id = ?').get(session_id) as any;
  if (!session || session.status === 'finished') {
    return res.status(400).json({ error: 'این نشست مسابقه پایان یافته است.' });
  }

  const question = db.prepare('SELECT * FROM questions WHERE id = ?').get(question_id) as any;
  if (!question) {
    return res.status(404).json({ error: 'سؤال یافت نشد.' });
  }

  const isCorrect = question.correct_answer.trim() === selected_answer.trim() ? 1 : 0;

  // Upsert answer
  const existingAnswer = db.prepare('SELECT id FROM competition_answers WHERE session_id = ? AND question_id = ?').get(session_id, question_id) as any;
  if (existingAnswer) {
    db.prepare('UPDATE competition_answers SET selected_answer = ?, is_correct = ? WHERE id = ?').run(selected_answer, isCorrect, existingAnswer.id);
  } else {
    db.prepare(`
      INSERT INTO competition_answers (session_id, question_id, selected_answer, is_correct)
      VALUES (?, ?, ?, ?)
    `).run(session_id, question_id, selected_answer, isCorrect);
  }

  // Recalculate session score & correct count
  const stats = db.prepare(`
    SELECT 
      SUM(CASE WHEN ca.is_correct = 1 THEN q.points ELSE 0 END) as total_score,
      SUM(ca.is_correct) as correct_cnt,
      COUNT(ca.id) as answered_cnt
    FROM competition_answers ca
    JOIN questions q ON ca.question_id = q.id
    WHERE ca.session_id = ?
  `).get(session_id) as any;

  const score = stats.total_score || 0;
  const correctCount = stats.correct_cnt || 0;

  db.prepare(`
    UPDATE competition_sessions SET score = ?, correct_count = ? WHERE id = ?
  `).run(score, correctCount, session_id);

  res.json({
    success: true,
    isCorrect: isCorrect === 1,
    score
  });
});

// Finish User Session
app.post('/api/competition/submit-session', (req, res) => {
  const { session_id } = req.body;
  const session = db.prepare('SELECT * FROM competition_sessions WHERE id = ?').get(session_id) as any;
  if (!session) return res.status(404).json({ error: 'نشست یافت نشد.' });

  db.prepare("UPDATE competition_sessions SET status = 'finished', finished_at = CURRENT_TIMESTAMP WHERE id = ?").run(session_id);

  const updatedSession = db.prepare('SELECT * FROM competition_sessions WHERE id = ?').get(session_id);
  res.json({ success: true, session: updatedSession });
});

// Get Session Result & Answers Breakdown
app.get('/api/competition/result/:sessionId', (req, res) => {
  const { sessionId } = req.params;
  const session = db.prepare(`
    SELECT s.*, r.first_name, r.last_name, r.mobile
    FROM competition_sessions s
    JOIN registrants r ON s.registrant_id = r.id
    WHERE s.id = ?
  `).get(sessionId) as any;

  if (!session) return res.status(404).json({ error: 'نتیجه یافت نشد.' });

  const answers = db.prepare(`
    SELECT ca.*, q.text as question_text, q.options, q.correct_answer, q.points
    FROM competition_answers ca
    JOIN questions q ON ca.question_id = q.id
    WHERE ca.session_id = ?
  `).all(sessionId).map((a: any) => ({
    ...a,
    options: JSON.parse(a.options)
  }));

  const totalQuestions = (db.prepare('SELECT COUNT(*) as c FROM questions WHERE active = 1').get() as any).c;

  res.json({
    session,
    answers,
    totalQuestions
  });
});

// Admin Participants List
app.get('/api/admin/participants', (req, res) => {
  const participants = db.prepare(`
    SELECT s.*, r.first_name, r.last_name, r.mobile, r.national_id
    FROM competition_sessions s
    JOIN registrants r ON s.registrant_id = r.id
    ORDER BY s.score DESC, s.id ASC
  `).all();
  res.json(participants);
});

// Lucky Draw APIs
app.post('/api/admin/draw/activate', (req, res) => {
  const { active } = req.body;
  db.prepare('UPDATE settings SET draw_active = ? WHERE id = 1').run(active ? 1 : 0);
  io.emit('draw_status_changed', { draw_active: active ? 1 : 0 });
  res.json({ success: true });
});

// Get Eligible Participants for Lucky Draw
app.get('/api/admin/draw/eligible', (req, res) => {
  const settings = db.prepare('SELECT * FROM settings WHERE id = 1') as any;
  const minScore = settings.min_passing_score || 60;

  const eligible = db.prepare(`
    SELECT s.score, s.correct_count, r.id as registrant_id, r.first_name, r.last_name, r.mobile
    FROM competition_sessions s
    JOIN registrants r ON s.registrant_id = r.id
    WHERE s.score >= ? 
      AND r.id NOT IN (SELECT registrant_id FROM winners)
    ORDER BY s.score DESC
  `).all(minScore);

  res.json(eligible);
});

// Draw Next Winner (Secure server-side random selection with 11-digit mobile wheel)
app.post('/api/admin/draw/winner', (req, res) => {
  const settings = db.prepare('SELECT * FROM settings WHERE id = 1') as any;
  const minScore = settings.min_passing_score || 0;

  // Get eligible participants not yet won
  const eligible = db.prepare(`
    SELECT s.score, r.id as registrant_id, r.first_name, r.last_name, r.mobile
    FROM competition_sessions s
    JOIN registrants r ON s.registrant_id = r.id
    WHERE s.score >= ?
      AND r.id NOT IN (SELECT registrant_id FROM winners)
  `).all(minScore) as any[];

  if (eligible.length === 0) {
    return res.status(400).json({ error: 'هیچ فرد واجد شرایطی برای قرعه‌کشی باقی نمانده است.' });
  }

  // Cryptographically secure random index selection
  const randomIndex = crypto.randomInt(0, eligible.length);
  const winner = eligible[randomIndex];

  // Get current winner rank
  const rankCount = (db.prepare('SELECT COUNT(*) as c FROM winners').get() as any).c + 1;
  const prizeTitle = `برنده جایزه شماره ${rankCount} هفته امنیت سایبری`;

  db.prepare(`
    INSERT INTO winners (registrant_id, rank, prize_title)
    VALUES (?, ?, ?)
  `).run(winner.registrant_id, rankCount, prizeTitle);

  db.prepare('INSERT INTO audit_logs (action, details) VALUES (?, ?)').run('DRAW_WINNER', `انتخاب برنده: ${winner.first_name} ${winner.last_name} (${winner.mobile}) - رتبه ${rankCount}`);

  // Broadcast winner & mobile number digits for animated wheel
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
  const winners = db.prepare(`
    SELECT w.*, r.first_name, r.last_name, r.mobile
    FROM winners w
    JOIN registrants r ON w.registrant_id = r.id
    ORDER BY w.rank ASC
  `).all();
  res.json(winners);
});

// Database Backup API
app.get('/api/admin/backup', (req, res) => {
  if (fs.existsSync(dbPath)) {
    res.download(dbPath, 'cyber_event_backup.sqlite');
  } else {
    res.status(404).json({ error: 'فایل دیتابیس یافت نشد.' });
  }
});

// Vite Middleware Integration for Development / Production
const isProduction = process.env.NODE_ENV === 'production';

if (!isProduction) {
  import('vite').then(async ({ createServer: createViteServer }) => {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa'
    });
    app.use(vite.middlewares);
  });
} else {
  const distPath = path.resolve(__dirname, 'dist');
  if (fs.existsSync(distPath)) {
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }
}

const PORT = 3000;
server.listen(PORT, '0.0.0.0', () => {
  console.log(`Server running on http://0.0.0.0:${PORT}`);
});
