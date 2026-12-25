import 'dotenv/config';
import express, { Request, Response, NextFunction } from 'express';
import { createServer } from 'http';
import { Server } from 'socket.io';
import path from 'path';
import fs from 'fs';
import os from 'os';
import { fileURLToPath } from 'url';
import crypto from 'crypto';
import { execFile } from 'child_process';
import { promisify } from 'util';
import QRCode from 'qrcode';
const execFileAsync = promisify(execFile);
import {
  buildDefaultPresentationSlides,
  SLIDE_LAYOUT_OPTIONS,
  SLIDE_ICON_OPTIONS,
  type PresentationSlide,
  type PresentationSlideItem,
  type SlideLayout,
  type SlideAccent,
} from './src/data/defaultSlides.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Persistent atomic JSON store — zero native C++ build issues across containers & Ubuntu.
// Set DB_FILE in .env (e.g. DB_FILE=/var/lib/cyber-event/database.json) to store data outside the Git repo.
const DB_FILE = process.env.DB_FILE
  ? path.resolve(process.env.DB_FILE)
  : path.join(__dirname, 'data', 'database.json');

// Secret admin entry route slug — override via ADMIN_PATH in .env (never exposed via public APIs)
const normalizeRouteSlug = (raw: string): string =>
  '/' + String(raw || '').trim().replace(/^\/+|\/+$/g, '').toLowerCase();

const ADMIN_ROUTE_PATH = (() => {
  const normalized = normalizeRouteSlug(process.env.ADMIN_PATH || 'portal-7x92m');
  return normalized === '/' ? '/portal-7x92m' : normalized;
})();

// Optional server-managed admin credentials (via .env / Secrets panel)
const ENV_ADMIN_USERNAME = String(process.env.ADMIN_USERNAME || '').trim() || 'admin';
const ENV_ADMIN_PASSWORD = String(process.env.ADMIN_PASSWORD || '');

const sha256Hex = (value: string) => crypto.createHash('sha256').update(value).digest('hex');
const sha256Buf = (value: string) => crypto.createHash('sha256').update(value).digest();

function safeTimingEqualStrings(a: string, b: string): boolean {
  return crypto.timingSafeEqual(sha256Buf(a), sha256Buf(b));
}

// Salted scrypt password hashing (automatically upgrades legacy SHA-256 hashes on next login)
const SCRYPT_KEYLEN = 64;

function hashPassword(plain: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(plain, salt, SCRYPT_KEYLEN).toString('hex');
  return `scrypt$${salt}$${derived}`;
}

function verifyPassword(plain: string, storedHash: string): { valid: boolean; needsUpgrade: boolean } {
  if (typeof plain !== 'string' || typeof storedHash !== 'string' || !storedHash) {
    return { valid: false, needsUpgrade: false };
  }

  if (storedHash.startsWith('scrypt$')) {
    const parts = storedHash.split('$');
    if (parts.length !== 3) return { valid: false, needsUpgrade: false };
    const [, salt, hexKey] = parts;
    if (!salt || !hexKey) return { valid: false, needsUpgrade: false };
    try {
      const derived = crypto.scryptSync(plain, salt, SCRYPT_KEYLEN);
      const expected = Buffer.from(hexKey, 'hex');
      if (derived.length !== expected.length) return { valid: false, needsUpgrade: false };
      return { valid: crypto.timingSafeEqual(derived, expected), needsUpgrade: false };
    } catch {
      return { valid: false, needsUpgrade: false };
    }
  }

  // Legacy unsalted SHA-256 compatibility (smooth migration for existing Ubuntu databases)
  if (/^[a-f0-9]{64}$/i.test(storedHash)) {
    const candidate = sha256Hex(plain);
    const valid = safeTimingEqualStrings(candidate.toLowerCase(), storedHash.toLowerCase());
    return { valid, needsUpgrade: valid };
  }

  return { valid: false, needsUpgrade: false };
}

// Strip prototype pollution keys from untrusted JSON objects
const DANGEROUS_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

function sanitizePlainObject<T extends Record<string, any>>(input: any): Partial<T> {
  const out: Record<string, any> = {};
  if (!input || typeof input !== 'object' || Array.isArray(input)) return out as Partial<T>;
  for (const key of Object.keys(input)) {
    if (!DANGEROUS_KEYS.has(key)) {
      out[key] = input[key];
    }
  }
  return out as Partial<T>;
}

const SAFE_DATA_IMAGE_RE = /^data:image\/(?:png|jpeg|jpg|webp|gif);base64,[a-z0-9+/=]+$/i;

function sanitizeLogoUrl(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (trimmed.length > 4 * 1024 * 1024) return null;
  if (SAFE_DATA_IMAGE_RE.test(trimmed)) return trimmed;
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) return trimmed;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
  } catch {
    return null;
  }
  return null;
}

function sanitizeHttpUrl(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (trimmed.length > 2048) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
  } catch {
    return null;
  }
  return null;
}

function asTrimmedString(val: unknown, maxLen: number): string | null {
  if (typeof val !== 'string') return null;
  return val.trim().slice(0, maxLen);
}

function asClampedInt(val: unknown, min: number, max: number): number | null {
  const num = Number(val);
  if (!Number.isFinite(num)) return null;
  return Math.min(max, Math.max(min, Math.round(num)));
}

function asFlag(val: unknown): number | null {
  if (val === 0 || val === 1) return val;
  if (typeof val === 'boolean') return val ? 1 : 0;
  if (val === '0' || val === '1') return Number(val);
  return null;
}

function maskMobile(mobile: string): string {
  const safe = String(mobile || '').trim();
  if (safe.length < 8) return '***';
  // Hide exactly the 3 middle digits for 11-digit Iranian mobiles: 0912***6789
  return `${safe.slice(0, 4)}***${safe.slice(-4)}`;
}

function getQuestionNumberMap(): Map<number, number> {
  const ordered = [...store.questions].sort((a, b) => a.order_index - b.order_index || a.id - b.id);
  const map = new Map<number, number>();
  ordered.forEach((q, idx) => {
    map.set(q.id, idx + 1);
  });
  return map;
}

function getPublicSettings(): EventSettings {
  return {
    ...store.settings,
    winner_rank_label: (store.settings.winner_rank_label || '').trim() || 'سوال',
    show_nav_timeline: store.settings.show_nav_timeline ?? 1,
    nav_timeline_label: (store.settings.nav_timeline_label || '').trim() || 'سین جلسه',
    timeline_active: store.settings.timeline_active ?? 1,
    timeline_title: (store.settings.timeline_title || '').trim() || 'سین جلسه و زمان‌بندی برنامه',
    timeline_subtitle: (store.settings.timeline_subtitle || '').trim() || 'برنامه گام‌به‌گام رویداد هفته ملی امنیت سایبری',
    timeline_current_index: typeof store.settings.timeline_current_index === 'number' ? store.settings.timeline_current_index : 0,
    registration_open: store.settings.registration_open ?? 1,
    registration_closed_message: (store.settings.registration_closed_message || '').trim() || 'مهلت ثبت‌نام رویداد به پایان رسیده است.',
    current_question_winner: store.settings.current_question_winner
      ? {
          ...store.settings.current_question_winner,
          mobile: maskMobile(String(store.settings.current_question_winner.mobile || ''))
        }
      : null
  };
}

// Parse positive integer route params safely
function parsePositiveId(raw: string): number | null {
  if (!/^\d+$/.test(String(raw || ''))) return null;
  const id = Number(raw);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}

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
  ticket_search_placeholder: string;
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
  competition_mode: 'timed_quiz' | 'live_question_draw';
  quiz_duration_seconds: number;
  competition_started_at: string | null;
  competition_ends_at: string | null;
  passing_score_mode: 'percent' | 'points';
  min_passing_score: number;
  min_correct_count: number;
  prize_count: number;
  question_time_limit: number;
  allow_repeat_winners: number;
  allow_winners_to_answer: number;
  current_question_index: number;
  current_question_phase: 'waiting' | 'ready' | 'answering' | 'review' | 'drawing' | 'drawn' | 'finished';
  current_question_started_at: string | null;
  current_question_ends_at: string | null;
  current_question_winner: any | null;
  digit_animation_speed: number;
  winner_rank_label: string;
  show_nav_home: number;
  show_nav_competition: number;
  show_nav_draw: number;
  show_nav_ticket: number;
  show_nav_presentation: number;
  show_nav_timeline: number;
  nav_home_label: string;
  nav_competition_label: string;
  nav_draw_label: string;
  nav_ticket_label: string;
  nav_presentation_label: string;
  nav_timeline_label: string;
  timeline_active: number;
  timeline_title: string;
  timeline_subtitle: string;
  timeline_current_index: number;
  registration_open: number;
  registration_closed_message: string;
  presentation_title: string;
  presentation_subtitle: string;
  presentation_active: number;
  presentation_current_index: number;
  presentation_source: 'builtin' | 'file';
  presentation_file_url: string;
  presentation_file_name: string;
  presentation_file_type: '' | 'pdf' | 'pptx';
  presentation_file_pages: number;
  presentation_file_uploaded_at: string | null;
}

interface TimelineItem {
  id: number;
  title: string;
  description: string;
  time_label: string;
  speaker: string;
  icon: string;
  action_label: string;
  action_route: string;
  order_index: number;
}

const ALLOWED_HEADER_ICONS = new Set([
  'shield', 'award', 'trophy', 'sparkles', 'building', 'calendar',
  'ticket', 'gift', 'home', 'users', 'database', 'settings'
]);

const STRING_SETTING_LIMITS: Record<string, number> = {
  site_title: 160,
  event_title: 160,
  event_subtitle: 240,
  hero_badge_text: 80,
  hero_title: 160,
  event_description: 1200,
  event_date: 80,
  start_time: 20,
  end_time: 20,
  venue: 200,
  address: 300,
  register_form_title: 120,
  register_button_text: 80,
  ticket_search_title: 120,
  ticket_search_description: 400,
  ticket_search_placeholder: 120,
  ticket_search_button_text: 80,
  competition_title: 120,
  competition_description: 400,
  draw_badge_text: 80,
  draw_title: 120,
  draw_description: 400,
  nav_home_label: 40,
  nav_competition_label: 40,
  nav_draw_label: 40,
  nav_ticket_label: 40,
  nav_presentation_label: 40,
  nav_timeline_label: 40,
  timeline_title: 180,
  timeline_subtitle: 320,
  registration_closed_message: 320,
  presentation_title: 180,
  presentation_subtitle: 320,
};

function sanitizeSettingsPatch(raw: any): Partial<EventSettings> {
  const src = sanitizePlainObject<Record<string, any>>(raw);
  const patch: Partial<EventSettings> = {};

  for (const [key, maxLen] of Object.entries(STRING_SETTING_LIMITS)) {
    if (src[key] !== undefined && src[key] !== null) {
      const cleaned = asTrimmedString(src[key], maxLen);
      if (cleaned !== null) {
        (patch as any)[key] = cleaned;
      }
    }
  }

  if (src.header_icon !== undefined && typeof src.header_icon === 'string' && ALLOWED_HEADER_ICONS.has(src.header_icon)) {
    patch.header_icon = src.header_icon;
  }
  if (src.header_logo_url !== undefined) {
    const logo = sanitizeLogoUrl(src.header_logo_url);
    if (logo !== null) patch.header_logo_url = logo;
  }
  if (src.map_link !== undefined) {
    const mapUrl = sanitizeHttpUrl(src.map_link);
    if (mapUrl !== null) patch.map_link = mapUrl;
  }

  const flagKeys = [
    'competition_active', 'draw_active', 'presentation_active', 'timeline_active', 'registration_open',
    'allow_repeat_winners', 'allow_winners_to_answer',
    'show_nav_home', 'show_nav_competition', 'show_nav_draw', 'show_nav_ticket', 'show_nav_presentation', 'show_nav_timeline'
  ] as const;
  for (const fk of flagKeys) {
    if (src[fk] !== undefined) {
      const f = asFlag(src[fk]);
      if (f !== null) patch[fk] = f;
    }
  }
  if (src.timeline_current_index !== undefined) {
    const n = asClampedInt(src.timeline_current_index, -1, 500);
    if (n !== null) patch.timeline_current_index = n;
  }
  if (src.presentation_current_index !== undefined) {
    const n = asClampedInt(src.presentation_current_index, 0, 5000);
    if (n !== null) patch.presentation_current_index = n;
  }
  if (src.presentation_source === 'builtin' || src.presentation_source === 'file') {
    patch.presentation_source = src.presentation_source;
  }
  if (src.presentation_file_pages !== undefined) {
    const n = asClampedInt(src.presentation_file_pages, 0, 5000);
    if (n !== null) patch.presentation_file_pages = n;
  }

  if (src.competition_status === 'waiting' || src.competition_status === 'running' || src.competition_status === 'finished') {
    patch.competition_status = src.competition_status;
  }
  if (src.draw_status === 'waiting' || src.draw_status === 'running' || src.draw_status === 'finished') {
    patch.draw_status = src.draw_status;
  }
  if (src.competition_mode === 'timed_quiz' || src.competition_mode === 'live_question_draw') {
    patch.competition_mode = src.competition_mode;
  }
  if (src.passing_score_mode === 'percent' || src.passing_score_mode === 'points') {
    patch.passing_score_mode = src.passing_score_mode;
  }
  if (src.quiz_duration_seconds !== undefined) {
    const n = asClampedInt(src.quiz_duration_seconds, 10, 86400);
    if (n !== null) patch.quiz_duration_seconds = n;
  }
  if (src.question_time_limit !== undefined) {
    const n = asClampedInt(src.question_time_limit, 5, 600);
    if (n !== null) patch.question_time_limit = n;
  }
  if (src.min_passing_score !== undefined) {
    const n = asClampedInt(src.min_passing_score, 0, 10000);
    if (n !== null) patch.min_passing_score = n;
  }
  if (src.min_correct_count !== undefined) {
    const n = asClampedInt(src.min_correct_count, 0, 1000);
    if (n !== null) patch.min_correct_count = n;
  }
  if (src.prize_count !== undefined) {
    const n = asClampedInt(src.prize_count, 1, 1000);
    if (n !== null) patch.prize_count = n;
  }
  if (src.digit_animation_speed !== undefined) {
    const n = asClampedInt(src.digit_animation_speed, 200, 10000);
    if (n !== null) patch.digit_animation_speed = n;
  }
  if (src.winner_rank_label !== undefined) {
    const cleaned = asTrimmedString(src.winner_rank_label, 40);
    patch.winner_rank_label = cleaned || 'سوال';
  }

  return patch;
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
  checked_in_at?: string | null;
  checked_in_by?: string | null;
  checkin_source?: 'registered' | 'walkin' | null;
  is_fake?: number;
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
  access_token?: string;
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
  question_id?: number | null;
  question_text?: string | null;
  selected_answer?: string | null;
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
    ticket_search_placeholder: '',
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
    competition_mode: 'timed_quiz',
    quiz_duration_seconds: 300,
    competition_started_at: null,
    competition_ends_at: null,
    passing_score_mode: 'percent',
    min_passing_score: 30,
    min_correct_count: 0,
    prize_count: 5,
    question_time_limit: 30,
    allow_repeat_winners: 0,
    allow_winners_to_answer: 0,
    current_question_index: -1,
    current_question_phase: 'waiting',
    current_question_started_at: null,
    current_question_ends_at: null,
    current_question_winner: null,
    digit_animation_speed: 1500,
    winner_rank_label: 'سوال',
    show_nav_home: 1,
    show_nav_competition: 0,
    show_nav_draw: 0,
    show_nav_ticket: 1,
    show_nav_presentation: 1,
    show_nav_timeline: 1,
    nav_home_label: 'ثبت‌نام رویداد',
    nav_competition_label: 'مسابقه آنلاین',
    nav_draw_label: 'قرعه‌کشی زنده',
    nav_ticket_label: 'پیگیری بلیت',
    nav_presentation_label: 'ارائه کلیدی',
    nav_timeline_label: 'سین جلسه',
    timeline_active: 1,
    timeline_title: 'سین جلسه و زمان‌بندی برنامه',
    timeline_subtitle: 'برنامه گام‌به‌گام رویداد هفته ملی امنیت سایبری',
    timeline_current_index: 0,
    registration_open: 1,
    registration_closed_message: 'مهلت ثبت‌نام رویداد به پایان رسیده است.',
    presentation_title: 'امنیت سایبری در دستگاه‌های اجرایی',
    presentation_subtitle: 'نشست مدیران، کارشناسان فناوری اطلاعات و حراست — هفته ملی امنیت سایبری ۱۴۰۵',
    presentation_active: 1,
    presentation_current_index: 0,
    presentation_source: 'builtin',
    presentation_file_url: '',
    presentation_file_name: '',
    presentation_file_type: '',
    presentation_file_pages: 0,
    presentation_file_uploaded_at: null
  } as EventSettings,
  checkin_passcode_hash: '' as string,
  admin_users: [] as AdminUser[],
  registrants: [] as Registrant[],
  questions: [] as Question[],
  competition_sessions: [] as CompetitionSession[],
  competition_answers: [] as CompetitionAnswer[],
  winners: [] as Winner[],
  audit_logs: [] as AuditLog[],
  presentation_slides: [] as PresentationSlide[],
  timeline_items: [] as TimelineItem[]
};

const seq = {
  admin_users: 1,
  registrants: 1,
  questions: 1,
  competition_sessions: 1,
  competition_answers: 1,
  winners: 1,
  audit_logs: 1,
  presentation_slides: 1,
  timeline_items: 1
};

// In-memory hashed admin sessions (never written raw to disk)
const SESSION_TTL_MS = 12 * 60 * 60 * 1000;
const adminSessions = new Map<string, { username: string; createdAt: number; expiresAt: number }>();

function createAdminSession(username: string): string {
  const rawToken = crypto.randomBytes(32).toString('hex');
  const tokenHash = sha256Hex(rawToken);
  adminSessions.set(tokenHash, {
    username,
    createdAt: Date.now(),
    expiresAt: Date.now() + SESSION_TTL_MS
  });
  return rawToken;
}

function getAdminFromRequest(req: Request): { username: string; tokenHash: string } | null {
  const authHeader = req.headers.authorization;
  if (typeof authHeader !== 'string' || !authHeader.startsWith('Bearer ')) return null;
  const rawToken = authHeader.slice(7).trim();
  if (rawToken.length < 32 || rawToken.length > 256) return null;
  const tokenHash = sha256Hex(rawToken);
  const session = adminSessions.get(tokenHash);
  if (!session) return null;
  if (Date.now() > session.expiresAt) {
    adminSessions.delete(tokenHash);
    return null;
  }
  return { username: session.username, tokenHash };
}

function revokeAllAdminSessions() {
  adminSessions.clear();
}

// Cleanup expired sessions hourly
setInterval(() => {
  const now = Date.now();
  for (const [key, sess] of adminSessions.entries()) {
    if (now > sess.expiresAt) adminSessions.delete(key);
  }
  for (const [key, sess] of checkinSessions.entries()) {
    if (now > sess.expiresAt) checkinSessions.delete(key);
  }
}, 60 * 60 * 1000).unref?.();

// In-memory hashed receptionist/door check-in sessions
const checkinSessions = new Map<string, { label: string; createdAt: number; expiresAt: number }>();

function createCheckinSession(label: string): string {
  const rawToken = crypto.randomBytes(32).toString('hex');
  const tokenHash = sha256Hex(rawToken);
  checkinSessions.set(tokenHash, {
    label,
    createdAt: Date.now(),
    expiresAt: Date.now() + SESSION_TTL_MS
  });
  return rawToken;
}

function getCheckinOperatorFromRequest(req: Request): { role: 'admin' | 'checkin'; label: string; tokenHash: string } | null {
  const admin = getAdminFromRequest(req);
  if (admin) {
    return { role: 'admin', label: admin.username, tokenHash: admin.tokenHash };
  }
  const authHeader = req.headers.authorization;
  if (typeof authHeader !== 'string' || !authHeader.startsWith('Bearer ')) return null;
  const rawToken = authHeader.slice(7).trim();
  if (rawToken.length < 32 || rawToken.length > 256) return null;
  const tokenHash = sha256Hex(rawToken);
  const sess = checkinSessions.get(tokenHash);
  if (!sess) return null;
  if (Date.now() > sess.expiresAt) {
    checkinSessions.delete(tokenHash);
    return null;
  }
  return { role: 'checkin', label: sess.label, tokenHash };
}

function normalizeNumericDigits(raw: unknown): string {
  if (raw === null || raw === undefined) return '';
  return String(raw)
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 1776))
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 1632))
    .replace(/[\s\-()]/g, '')
    .trim();
}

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
  seq.presentation_slides = maxId(store.presentation_slides) + 1;
  seq.timeline_items = maxId(store.timeline_items) + 1;
}

const ALLOWED_TIMELINE_ICONS = new Set([
  'shield', 'ticket', 'trophy', 'gift', 'settings', 'home', 'monitor', 'users',
  'database', 'file-text', 'calendar', 'clock', 'map-pin', 'user', 'award',
  'sparkles', 'building', 'presentation', 'layers', 'lock', 'compass', 'target',
  'activity', 'book-open', 'cpu', 'network', 'list', 'check-circle', 'mic',
  'coffee', 'flag', 'play'
]);

const ALLOWED_TIMELINE_INTERNAL_ROUTES = new Set([
  '', 'home', 'competition', 'draw', 'presentation', 'ticket-search'
]);

function sanitizeTimelineActionRoute(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (ALLOWED_TIMELINE_INTERNAL_ROUTES.has(trimmed)) return trimmed;
  const safeExternal = sanitizeHttpUrl(trimmed);
  return safeExternal || '';
}

function sanitizeTimelineItemInput(raw: unknown, existing?: TimelineItem): Omit<TimelineItem, 'id'> {
  const src = sanitizePlainObject<Record<string, any>>(raw);
  const title = asTrimmedString(src.title, 120) ?? existing?.title ?? 'بخش جدید';
  const description = asTrimmedString(src.description, 420) ?? existing?.description ?? '';
  const time_label = asTrimmedString(src.time_label, 48) ?? existing?.time_label ?? '';
  const speaker = asTrimmedString(src.speaker, 100) ?? existing?.speaker ?? '';
  const rawIcon = typeof src.icon === 'string' ? src.icon.trim() : '';
  const icon = ALLOWED_TIMELINE_ICONS.has(rawIcon) ? rawIcon : (existing?.icon || 'clock');
  const action_label = asTrimmedString(src.action_label, 50) ?? existing?.action_label ?? '';
  const action_route = src.action_route !== undefined
    ? sanitizeTimelineActionRoute(src.action_route)
    : (existing?.action_route ?? '');
  const order_index = src.order_index !== undefined
    ? (asClampedInt(src.order_index, 1, 500) ?? existing?.order_index ?? store.timeline_items.length + 1)
    : (existing?.order_index ?? store.timeline_items.length + 1);

  return {
    title,
    description,
    time_label,
    speaker,
    icon,
    action_label: action_route ? action_label : '',
    action_route,
    order_index
  };
}

function buildDefaultTimelineItems(): TimelineItem[] {
  return [
    {
      id: 1,
      title: 'تلاوت قرآن کریم، سرود ملی و کلیپ فرمایشات رهبر شهید',
      description: 'آغاز رسمی همایش با تلاوت آیاتی از کلام‌الله مجید، پخش سرود ملی و کلیپ فرمایشات رهبر شهید',
      time_label: 'بخش ۱',
      speaker: 'آغاز رسمی مراسم',
      icon: 'book-open',
      action_label: '',
      action_route: '',
      order_index: 1
    },
    {
      id: 2,
      title: 'معرفی زیست‌بوم امنیت سایبری',
      description: 'آشنایی با اجزا، ظرفیت‌ها و ساختار زیست‌بوم امنیت سایبری',
      time_label: 'بخش ۲',
      speaker: 'دبیرخانه رویداد',
      icon: 'shield',
      action_label: '',
      action_route: '',
      order_index: 2
    },
    {
      id: 3,
      title: 'ارائه شرکت فناوری یک',
      description: 'معرفی راهکارها، تجربیات و دستاوردهای تخصصی شرکت فناوری اول',
      time_label: 'بخش ۳',
      speaker: 'شرکت فناوری یک',
      icon: 'presentation',
      action_label: 'مشاهده ارائه',
      action_route: 'presentation',
      order_index: 3
    },
    {
      id: 4,
      title: 'ارائه شرکت فناوری دو',
      description: 'تشریح خدمات نوین و فناوری‌های کاربردی در حوزه امنیت توسط شرکت فناوری دوم',
      time_label: 'بخش ۴',
      speaker: 'شرکت فناوری دو',
      icon: 'cpu',
      action_label: '',
      action_route: '',
      order_index: 4
    },
    {
      id: 5,
      title: 'شعرخوانی و سرود مناسبتی',
      description: 'اجرای بخش فرهنگی، شعرخوانی و سرود ویژه هفته ملی امنیت سایبری',
      time_label: 'بخش ۵',
      speaker: 'بخش فرهنگی مراسم',
      icon: 'mic',
      action_label: '',
      action_route: '',
      order_index: 5
    },
    {
      id: 6,
      title: 'سخنرانی ویژه',
      description: 'بیانات سخنران ویژه نشست پیرامون راهبردها و اولویت‌های امنیت سایبری',
      time_label: 'بخش ۶',
      speaker: 'سخنران ویژه',
      icon: 'award',
      action_label: '',
      action_route: '',
      order_index: 6
    },
    {
      id: 7,
      title: 'جمع‌بندی نهایی',
      description: 'مرور محورهای کلیدی نشست و جمع‌بندی نهایی برنامه‌ها',
      time_label: 'بخش ۷',
      speaker: 'هیئت برگزارکننده',
      icon: 'check-circle',
      action_label: '',
      action_route: '',
      order_index: 7
    },
    {
      id: 8,
      title: 'مسابقه آنلاین',
      description: 'برگزاری مسابقه جذاب و معرفی برگزیدگان',
      time_label: 'بخش ۸',
      speaker: 'ویژه تمامی حاضرین',
      icon: 'trophy',
      action_label: 'ورود به مسابقه',
      action_route: 'competition',
      order_index: 8
    }
  ];
}

function getSortedTimelineItems(): TimelineItem[] {
  return [...store.timeline_items].sort((a, b) => a.order_index - b.order_index || a.id - b.id);
}

function clampTimelineIndex(raw: number, total: number): number {
  if (!Number.isFinite(raw)) return 0;
  return Math.max(-1, Math.min(total, Math.round(raw)));
}

function getPublicTimelinePayload() {
  const items = getSortedTimelineItems();
  const rawIdx = typeof store.settings.timeline_current_index === 'number'
    ? store.settings.timeline_current_index
    : 0;
  const current_index = clampTimelineIndex(rawIdx, items.length);
  return {
    items,
    current_index,
    completed_all: items.length > 0 && current_index >= items.length,
    title: (store.settings.timeline_title || '').trim() || 'سین جلسه و زمان‌بندی برنامه',
    subtitle: (store.settings.timeline_subtitle || '').trim() || 'برنامه گام‌به‌گام رویداد هفته ملی امنیت سایبری',
    active: store.settings.timeline_active ?? 1,
    updated_at: Date.now()
  };
}

const ALLOWED_SLIDE_LAYOUTS = new Set<SlideLayout>(SLIDE_LAYOUT_OPTIONS.map((o) => o.value));
const ALLOWED_SLIDE_ICONS = new Set<string>([...SLIDE_ICON_OPTIONS, 'user', 'home', 'ticket', 'phone', 'credit-card', 'printer']);
const ALLOWED_SLIDE_ACCENTS = new Set<SlideAccent>(['rose', 'indigo', 'amber', 'emerald', 'slate']);
const ALLOWED_ITEM_GROUPS = new Set(['left', 'right', 'center', 'metric']);

function sanitizeSlideItems(rawItems: unknown): PresentationSlideItem[] {
  if (!Array.isArray(rawItems)) return [];
  const out: PresentationSlideItem[] = [];
  for (let i = 0; i < Math.min(rawItems.length, 16); i++) {
    const item = sanitizePlainObject<Record<string, any>>(rawItems[i]);
    const title = typeof item.title === 'string' ? item.title.trim().slice(0, 140) : '';
    if (!title) continue;
    const cleaned: PresentationSlideItem = {
      id: typeof item.id === 'string' && item.id.trim() ? item.id.trim().slice(0, 48) : `item_${Date.now()}_${i}`,
      title,
    };
    if (typeof item.badge === 'string' && item.badge.trim()) cleaned.badge = item.badge.trim().slice(0, 40);
    if (typeof item.description === 'string' && item.description.trim()) cleaned.description = item.description.trim().slice(0, 320);
    if (typeof item.icon === 'string' && ALLOWED_SLIDE_ICONS.has(item.icon)) cleaned.icon = item.icon;
    if (typeof item.group === 'string' && ALLOWED_ITEM_GROUPS.has(item.group)) cleaned.group = item.group as PresentationSlideItem['group'];
    if (typeof item.accent === 'string' && ALLOWED_SLIDE_ACCENTS.has(item.accent as SlideAccent)) cleaned.accent = item.accent as SlideAccent;
    out.push(cleaned);
  }
  return out;
}

function sanitizeSlideInput(raw: any, existing?: PresentationSlide): Omit<PresentationSlide, 'id'> {
  const src = sanitizePlainObject<Record<string, any>>(raw);
  const layoutCandidate = typeof src.layout === 'string' && ALLOWED_SLIDE_LAYOUTS.has(src.layout as SlideLayout)
    ? (src.layout as SlideLayout)
    : existing?.layout || 'cards_grid';
  const themeCandidate = src.theme === 'dark' || src.theme === 'light'
    ? src.theme
    : existing?.theme || 'light';
  const iconCandidate = typeof src.icon === 'string' && ALLOWED_SLIDE_ICONS.has(src.icon)
    ? src.icon
    : existing?.icon || 'shield';
  const imageUrlCandidate = src.image_url !== undefined
    ? (sanitizeLogoUrl(src.image_url) ?? existing?.image_url ?? '')
    : (existing?.image_url || '');
  const chapterIndex = src.chapter_index !== undefined
    ? (asClampedInt(src.chapter_index, 1, 10) ?? existing?.chapter_index ?? 1)
    : (existing?.chapter_index ?? 1);
  const orderIndex = src.order_index !== undefined
    ? (asClampedInt(src.order_index, 1, 500) ?? existing?.order_index ?? store.presentation_slides.length + 1)
    : (existing?.order_index ?? store.presentation_slides.length + 1);
  const activeFlag = src.active !== undefined
    ? (asFlag(src.active) ?? existing?.active ?? 1)
    : (existing?.active ?? 1);

  return {
    order_index: orderIndex,
    active: activeFlag,
    chapter: asTrimmedString(src.chapter, 80) ?? existing?.chapter ?? 'فصل اول',
    chapter_index: chapterIndex,
    layout: layoutCandidate,
    theme: themeCandidate,
    kicker: asTrimmedString(src.kicker, 120) ?? existing?.kicker ?? '',
    title: asTrimmedString(src.title, 200) ?? existing?.title ?? 'اسلاید جدید',
    subtitle: asTrimmedString(src.subtitle, 400) ?? existing?.subtitle ?? '',
    icon: iconCandidate,
    image_url: imageUrlCandidate,
    quote: asTrimmedString(src.quote, 360) ?? existing?.quote ?? '',
    footer_note: asTrimmedString(src.footer_note, 240) ?? existing?.footer_note ?? '',
    items: src.items !== undefined ? sanitizeSlideItems(src.items) : (existing?.items || []),
  };
}

function getSortedActiveSlides(): PresentationSlide[] {
  return [...store.presentation_slides]
    .filter((s) => s.active === 1)
    .sort((a, b) => a.order_index - b.order_index || a.id - b.id);
}

const PRESENTATION_UPLOAD_DIR = path.join(path.dirname(DB_FILE), 'presentation_uploads');
const SAFE_PDF_FILENAME_RE = /^[a-f0-9-]{36}\.pdf$/i;

function ensurePresentationUploadDir() {
  if (!fs.existsSync(PRESENTATION_UPLOAD_DIR)) {
    fs.mkdirSync(PRESENTATION_UPLOAD_DIR, { recursive: true });
  }
}

async function detectLibreOfficeBinary(): Promise<string | null> {
  for (const bin of ['libreoffice', 'soffice']) {
    try {
      await execFileAsync(bin, ['--version'], { timeout: 5000 });
      return bin;
    } catch {
      // try next candidate
    }
  }
  return null;
}

let cachedLibreOfficeBin: string | null | undefined = undefined;
async function getLibreOfficeBinary(): Promise<string | null> {
  if (cachedLibreOfficeBin === undefined) {
    cachedLibreOfficeBin = await detectLibreOfficeBinary();
  }
  return cachedLibreOfficeBin;
}

function estimatePdfPageCount(buf: Buffer): number {
  try {
    const latin = buf.toString('latin1');
    const matches = latin.match(/\/Type\s*\/Page(?![s\w])/g);
    if (matches && matches.length > 0) return Math.min(2000, matches.length);
  } catch {
    // ignore
  }
  return 1;
}

function sanitizeDisplayFilename(raw: string): string {
  const base = path.basename(String(raw || '')).replace(/[\u0000-\u001f<>:"/\\|?*]/g, '').trim();
  return (base || 'presentation.pdf').slice(0, 140);
}

function deletePresentationDiskFile(fileUrl: string) {
  if (!fileUrl) return;
  const basename = path.basename(fileUrl.split('?')[0]);
  if (!SAFE_PDF_FILENAME_RE.test(basename)) return;
  const fullPath = path.join(PRESENTATION_UPLOAD_DIR, basename);
  try {
    if (fs.existsSync(fullPath)) fs.unlinkSync(fullPath);
  } catch {
    // ignore cleanup error
  }
}

function getPresentationTotalCount(): number {
  if (store.settings.presentation_source === 'file' && store.settings.presentation_file_url) {
    return Math.max(0, Number(store.settings.presentation_file_pages) || 1);
  }
  return getSortedActiveSlides().length;
}

function clampPresentationIndex(idx: number): number {
  const total = getPresentationTotalCount();
  if (total === 0) return 0;
  return Math.max(0, Math.min(total - 1, Math.round(idx)));
}

function getPublicPresentationPayload() {
  const slides = getSortedActiveSlides();
  const source = store.settings.presentation_source === 'file' && store.settings.presentation_file_url ? 'file' : 'builtin';
  const current_index = clampPresentationIndex(store.settings.presentation_current_index);
  return {
    slides,
    current_index,
    active: store.settings.presentation_active,
    title: store.settings.presentation_title,
    subtitle: store.settings.presentation_subtitle,
    source,
    file_url: source === 'file' ? store.settings.presentation_file_url : '',
    file_name: store.settings.presentation_file_name || '',
    file_type: store.settings.presentation_file_type || '',
    file_pages: Number(store.settings.presentation_file_pages) || 0,
    file_uploaded_at: store.settings.presentation_file_uploaded_at || null,
  };
}

function buildBackupPayload() {
  return {
    version: 1,
    exported_at: nowIso(),
    seq: { ...seq },
    data: {
      settings: store.settings,
      checkin_passcode_hash: store.checkin_passcode_hash || '',
      admin_users: store.admin_users,
      registrants: store.registrants,
      questions: store.questions,
      competition_sessions: store.competition_sessions,
      competition_answers: store.competition_answers,
      winners: store.winners,
      audit_logs: store.audit_logs,
      presentation_slides: store.presentation_slides,
      timeline_items: store.timeline_items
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
    fs.writeFileSync(tmpFile, JSON.stringify(buildBackupPayload(), null, 2), { encoding: 'utf8', mode: 0o600 });
    fs.renameSync(tmpFile, DB_FILE);
  } catch (err) {
    console.error('Failed to persist database file:', err);
  }
}

function safeParseOptions(raw: any): string[] {
  if (Array.isArray(raw)) return raw.filter((v): v is string => typeof v === 'string');
  if (typeof raw === 'string') {
    try {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed.filter((v): v is string => typeof v === 'string') : [];
    } catch {
      return [];
    }
  }
  return [];
}

function applyImportedPayload(raw: any): {
  registrants: number;
  questions: number;
  sessions: number;
  winners: number;
  adminsChanged: boolean;
} {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new Error('فرمت فایل پشتیبان نامعتبر است.');
  }

  const rootObj = sanitizePlainObject<Record<string, any>>(raw);
  const src = rootObj.data && typeof rootObj.data === 'object' && !Array.isArray(rootObj.data)
    ? sanitizePlainObject<Record<string, any>>(rootObj.data)
    : rootObj;

  const hasRecognizedKey = [
    'settings',
    'admin_users',
    'registrants',
    'questions',
    'competition_sessions',
    'competition_answers',
    'winners',
    'audit_logs',
    'presentation_slides',
    'timeline_items'
  ].some((k) => k in src);

  if (!hasRecognizedKey) {
    throw new Error('فایل آپلودشده شامل هیچ‌یک از بخش‌های داده سامانه نیست.');
  }

  const ensureArray = (val: any, fieldName: string): any[] => {
    if (val === undefined || val === null) return [];
    if (!Array.isArray(val)) {
      throw new Error(`بخش ${fieldName} در فایل پشتیبان نامعتبر است.`);
    }
    return val.map((item) => sanitizePlainObject(item));
  };

  if (src.settings && typeof src.settings === 'object' && !Array.isArray(src.settings)) {
    const cleanPatch = sanitizeSettingsPatch(src.settings);
    store.settings = { ...store.settings, ...cleanPatch };
  }
  if (typeof src.checkin_passcode_hash === 'string') {
    store.checkin_passcode_hash = src.checkin_passcode_hash;
  }

  let adminsChanged = false;
  if (src.admin_users !== undefined) {
    const admins = ensureArray(src.admin_users, 'admin_users').filter(
      (u) => typeof u.username === 'string' && u.username.trim() && typeof u.password_hash === 'string' && u.password_hash.trim()
    ) as AdminUser[];
    if (admins.length > 0) {
      store.admin_users = admins;
      adminsChanged = true;
    }
  }
  if (src.registrants !== undefined) store.registrants = ensureArray(src.registrants, 'registrants') as Registrant[];
  if (src.questions !== undefined) store.questions = ensureArray(src.questions, 'questions') as Question[];
  if (src.competition_sessions !== undefined) store.competition_sessions = ensureArray(src.competition_sessions, 'competition_sessions') as CompetitionSession[];
  if (src.competition_answers !== undefined) store.competition_answers = ensureArray(src.competition_answers, 'competition_answers') as CompetitionAnswer[];
  if (src.winners !== undefined) store.winners = ensureArray(src.winners, 'winners') as Winner[];
  if (src.audit_logs !== undefined) store.audit_logs = ensureArray(src.audit_logs, 'audit_logs') as AuditLog[];
  if (src.presentation_slides !== undefined) {
    const slidesRaw = ensureArray(src.presentation_slides, 'presentation_slides');
    store.presentation_slides = slidesRaw.map((sl, idx) => ({
      id: typeof sl.id === 'number' && Number.isSafeInteger(sl.id) && sl.id > 0 ? sl.id : idx + 1,
      ...sanitizeSlideInput(sl),
    }));
  }
  if (src.timeline_items !== undefined) {
    const itemsRaw = ensureArray(src.timeline_items, 'timeline_items');
    store.timeline_items = itemsRaw.map((it, idx) => ({
      id: typeof it.id === 'number' && Number.isSafeInteger(it.id) && it.id > 0 ? it.id : idx + 1,
      ...sanitizeTimelineItemInput(it),
      order_index: typeof it.order_index === 'number' ? it.order_index : idx + 1,
    }));
  }

  recomputeSequences();
  persistStore();

  return {
    registrants: store.registrants.length,
    questions: store.questions.length,
    sessions: store.competition_sessions.length,
    winners: store.winners.length,
    adminsChanged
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
    action: String(action).slice(0, 80),
    details: details ? String(details).slice(0, 400) : null,
    timestamp: nowIso()
  });
  // Keep audit log bounded so JSON file cannot grow indefinitely
  if (store.audit_logs.length > 5000) {
    store.audit_logs = store.audit_logs.slice(-5000);
  }
  persistStore();
}

loadStoreFromDisk();

// Seed default admin account (salted scrypt hash; override via ADMIN_USERNAME / ADMIN_PASSWORD in .env)
if (ENV_ADMIN_PASSWORD.length === 0 && store.admin_users.length === 0) {
  store.admin_users.push({
    id: seq.admin_users++,
    username: 'admin',
    password_hash: hashPassword('admin123')
  });
  persistStore();
}

// Seed default 10 conference-grade cybersecurity questions (calibrated for ~50% IT officers & ~50% general attendees)
const DEFAULT_CYBER_QUESTIONS = [
  {
    text: 'اصل کلیدی در معماری امنیت «اعتماد صفر» (Zero Trust) چیست؟',
    type: 'multiple_choice',
    options: JSON.stringify([
      'هیچ کاربر یا دستگاهی، حتی در شبکه داخلی، به‌صورت پیش‌فرض قابل اعتماد نیست و باید پیوسته احراز هویت و مجوزسنجی شود',
      'تمام ترافیک شبکه داخلی بدون بررسی و تنها با تکیه بر فایروال مرزی مجاز شناخته می‌شود',
      'اتصال کاربران به سرورهای سازمانی صرفاً با استفاده از VPN از هرگونه احراز هویت دیگر بی‌نیاز می‌شود',
      'تمامی سرویس‌های سازمانی باید به‌صورت کامل از شبکه اینترنت و دسترسی‌های از راه دور قطع شوند'
    ]),
    correct_answer: 'هیچ کاربر یا دستگاهی، حتی در شبکه داخلی، به‌صورت پیش‌فرض قابل اعتماد نیست و باید پیوسته احراز هویت و مجوزسنجی شود',
    points: 10,
    time_limit: 30,
    order_index: 1
  },
  {
    text: 'در طرح تداوم کسب‌وکار (BCP)، تفاوت اصلی شاخص‌های RPO و RTO چیست؟',
    type: 'multiple_choice',
    options: JSON.stringify([
      'RPO حداکثر داده قابل‌قبول برای از دست رفتن بر حسب زمان است و RTO حداکثر زمان مجاز برای بازیابی سرویس',
      'RPO حداکثر زمان مجاز برای قطعی سیستم است و RTO حداکثر حجم داده قابل ذخیره‌سازی در بکاپ',
      'RPO مربوط به بازیابی سخت‌افزار شبکه و RTO مربوط به زمان کشف نفوذ در مرکز عملیات امنیت است',
      'هر دو شاخص دقیقاً یک مفهوم دارند و تنها برای تفکیک سرورهای داخلی و ابری استفاده می‌شوند'
    ]),
    correct_answer: 'RPO حداکثر داده قابل‌قبول برای از دست رفتن بر حسب زمان است و RTO حداکثر زمان مجاز برای بازیابی سرویس',
    points: 10,
    time_limit: 30,
    order_index: 2
  },
  {
    text: 'مؤثرترین راهکار برای اطمینان از غیرقابل‌تخریب بودن نسخه‌های پشتیبان در برابر باج‌افزارهای پیشرفته چیست؟',
    type: 'multiple_choice',
    options: JSON.stringify([
      'نگهداری حداقل یک نسخه پشتیبان تغییرناپذیر (Immutable) یا کاملاً ایزوله (Air-Gapped) با تست دوره‌ای بازیابی',
      'افزایش تعداد نسخه‌های پشتیبان روی همان سرور ذخیره‌سازی متصل به Active Directory',
      'فشرده‌سازی فایل‌های پشتیبان با رمز عبور بدون جداسازی شبکه و دسترسی‌های مدیریتی',
      'تکیه صرف بر همگام‌سازی لحظه‌ای دیسک‌ها (RAID-1) روی سرور اصلی'
    ]),
    correct_answer: 'نگهداری حداقل یک نسخه پشتیبان تغییرناپذیر (Immutable) یا کاملاً ایزوله (Air-Gapped) با تست دوره‌ای بازیابی',
    points: 10,
    time_limit: 30,
    order_index: 3
  },
  {
    text: 'مهاجمی که پس از نفوذ به یک سیستم کاربری عادی، برای رسیدن به سطح Domain Admin از اعتبارنامه‌های کش‌شده و ابزارهای کشف شبکه استفاده می‌کند، در کدام مرحله قرار دارد؟',
    type: 'multiple_choice',
    options: JSON.stringify([
      'حرکت جانبی و ارتقای سطح دسترسی (Lateral Movement & Privilege Escalation)',
      'شناسایی اولیه و جمع‌آوری اطلاعات عمومی (Passive Reconnaissance)',
      'حمله انکار سرویس توزیع‌شده (DDoS)',
      'تغییر ظاهر وب‌سایت (Defacement)'
    ]),
    correct_answer: 'حرکت جانبی و ارتقای سطح دسترسی (Lateral Movement & Privilege Escalation)',
    points: 10,
    time_limit: 30,
    order_index: 4
  },
  {
    text: 'در امنیت ایمیل سازمانی، ترکیب کدام استانداردها از جعل هویت دامنه فرستنده (Email Spoofing) در حملات فیشینگ جلوگیری می‌کند؟',
    type: 'multiple_choice',
    options: JSON.stringify([
      'SPF، DKIM و DMARC',
      'SNMP، SMTP و POP3',
      'ARP، DHCP و NAT',
      'TLS 1.0، Telnet و FTP'
    ]),
    correct_answer: 'SPF، DKIM و DMARC',
    points: 10,
    time_limit: 30,
    order_index: 5
  },
  {
    text: 'در مثلث امنیت اطلاعات (CIA Triad)، اگر مهاجم بدون خواندن داده‌های محرمانه یا قطع سرویس، مبلغ تراکنش‌ها را در پایگاه داده تغییر دهد، کدام اصل مستقیماً نقض شده است؟',
    type: 'multiple_choice',
    options: JSON.stringify([
      'یکپارچگی (Integrity)',
      'محرمانگی (Confidentiality)',
      'دسترس‌پذیری (Availability)',
      'تکرارپذیری (Redundancy)'
    ]),
    correct_answer: 'یکپارچگی (Integrity)',
    points: 10,
    time_limit: 30,
    order_index: 6
  },
  {
    text: 'منظور از آسیب‌پذیری «روز صفر» (Zero-Day) چیست؟',
    type: 'multiple_choice',
    options: JSON.stringify([
      'آسیب‌پذیری‌ای که پیش از انتشار اصلاحیه رسمی (Patch) توسط سازنده، کشف یا مورد سوءاستفاده قرار می‌گیرد',
      'آسیب‌پذیری‌ای که تنها در روز اول راه‌اندازی یک سرور جدید در شبکه ظاهر می‌شود',
      'حمله‌ای که دقیقاً در ساعت ۰۰:۰۰ بامداد به‌صورت خودکار روی سیستم‌ها اجرا می‌شود',
      'حفره امنیتی‌ای که امتیاز CVSS آن صفر است و هیچ ریسکی برای سازمان ندارد'
    ]),
    correct_answer: 'آسیب‌پذیری‌ای که پیش از انتشار اصلاحیه رسمی (Patch) توسط سازنده، کشف یا مورد سوءاستفاده قرار می‌گیرد',
    points: 10,
    time_limit: 30,
    order_index: 7
  },
  {
    text: 'کدام روش احراز هویت چندمرحله‌ای (MFA) بیشترین مقاومت را در برابر فیشینگ معکوس (AiTM) و خستگی اعلان (MFA Fatigue) دارد؟',
    type: 'multiple_choice',
    options: JSON.stringify([
      'کلید امنیتی سخت‌افزاری یا Passkey مبتنی بر استاندارد FIDO2 / WebAuthn',
      'ارسال رمز یک‌بار مصرف (OTP) از طریق پیامک',
      'ارسال اعلان تأیید ساده (Approve / Deny Push) روی موبایل',
      'استفاده از سوالات امنیتی ثابت مانند نام شهر محل تولد'
    ]),
    correct_answer: 'کلید امنیتی سخت‌افزاری یا Passkey مبتنی بر استاندارد FIDO2 / WebAuthn',
    points: 10,
    time_limit: 30,
    order_index: 8
  },
  {
    text: 'در مرکز عملیات امنیت (SOC)، نقش اصلی سامانه SIEM چیست؟',
    type: 'multiple_choice',
    options: JSON.stringify([
      'تجمیع، همبستگی (Correlation) و تحلیل رویدادها و لاگ‌های امنیتی برای شناسایی تهدیدات و تولید هشدار',
      'جایگزینی کامل فایروال و قطع فیزیکی کابل شبکه هنگام بروز خطا',
      'مدیریت مجوز نرم‌افزارهای اداری و کنترل حضور و غیاب کارکنان',
      'افزایش پهنای باند اینترنت سازمان و کش کردن صفحات وب'
    ]),
    correct_answer: 'تجمیع، همبستگی (Correlation) و تحلیل رویدادها و لاگ‌های امنیتی برای شناسایی تهدیدات و تولید هشدار',
    points: 10,
    time_limit: 30,
    order_index: 9
  },
  {
    text: 'امن‌ترین و استانداردترین روش در سمت برنامه برای جلوگیری از حمله تزریق SQL (SQL Injection) چیست؟',
    type: 'multiple_choice',
    options: JSON.stringify([
      'استفاده از کوئری‌های پارامتری (Parameterized Queries / Prepared Statements)',
      'پنهان کردن پیام‌های خطای دیتابیس بدون اصلاح نحوه ساخت کوئری',
      'تغییر نام جدول‌های پایگاه داده به نام‌های تصادفی و طولانی',
      'اضافه کردن بررسی‌های جاوااسکریپت صرفاً در مرورگر کاربر (Client-Side)'
    ]),
    correct_answer: 'استفاده از کوئری‌های پارامتری (Parameterized Queries / Prepared Statements)',
    points: 10,
    time_limit: 30,
    order_index: 10
  }
];

function seedDefaultCyberQuestions(reset = false) {
  if (reset) {
    store.questions = [];
    seq.questions = 1;
  }
  for (const q of DEFAULT_CYBER_QUESTIONS) {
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
  persistStore();
}

const isLegacyElementaryDefaults =
  store.questions.length === 10 &&
  store.questions.some((q) => q.options.includes('افزایش سرعت اینترنت')) &&
  store.questions.some((q) => q.options.includes('تغییر رنگ پس‌زمینه دسکتاپ'));

if (store.questions.length === 0) {
  seedDefaultCyberQuestions(false);
} else if (isLegacyElementaryDefaults) {
  seedDefaultCyberQuestions(true);
}

// Seed default 15-slide keynote presentation if none stored yet
if (store.presentation_slides.length === 0) {
  store.presentation_slides = buildDefaultPresentationSlides();
  seq.presentation_slides = store.presentation_slides.reduce((m, s) => Math.max(m, s.id), 0) + 1;
  persistStore();
}

// Seed default 6-step event timeline if none stored yet
if (store.timeline_items.length === 0) {
  store.timeline_items = buildDefaultTimelineItems();
  seq.timeline_items = store.timeline_items.reduce((m, t) => Math.max(m, t.id), 0) + 1;
  if (typeof store.settings.timeline_current_index !== 'number') {
    store.settings.timeline_current_index = 0;
  }
  persistStore();
}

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

// Iranian Mobile validation function (09xxxxxxxxx)
function isValidMobile(mobile: string): boolean {
  return /^09\d{9}$/.test(mobile);
}

// Allowed origins for Socket.io CORS (prevents wildcard cross-origin connections)
function isAllowedOrigin(origin: string | undefined): boolean {
  if (!origin) return true; // Same-origin / non-browser clients
  try {
    const parsed = new URL(origin);
    const host = parsed.hostname.toLowerCase();
    return (
      host === 'banicode.ir' ||
      host === 'www.banicode.ir' ||
      host.endsWith('.banicode.ir') ||
      host.endsWith('.run.app') ||
      host === 'localhost' ||
      host === '127.0.0.1'
    );
  } catch {
    return false;
  }
}

// Lightweight per-IP sliding window rate limiter
function createRateLimiter(options: { windowMs: number; max: number; message: string }) {
  const buckets = new Map<string, number[]>();

  setInterval(() => {
    const cutoff = Date.now() - options.windowMs;
    for (const [ip, timestamps] of buckets.entries()) {
      const kept = timestamps.filter((t) => t > cutoff);
      if (kept.length === 0) buckets.delete(ip);
      else buckets.set(ip, kept);
    }
  }, options.windowMs).unref?.();

  return (req: Request, res: Response, next: NextFunction) => {
    const ip = String(req.ip || req.socket.remoteAddress || 'unknown');
    const now = Date.now();
    const cutoff = now - options.windowMs;
    const recent = (buckets.get(ip) || []).filter((t) => t > cutoff);
    if (recent.length >= options.max) {
      res.setHeader('Retry-After', String(Math.ceil(options.windowMs / 1000)));
      return res.status(429).json({ error: options.message });
    }
    recent.push(now);
    buckets.set(ip, recent);
    next();
  };
}

const verifyPathLimiter = createRateLimiter({
  windowMs: 10 * 60 * 1000,
  max: 20,
  message: 'تعداد درخواست‌ها بیش از حد مجاز است. لطفاً کمی بعد دوباره تلاش کنید.'
});

const registerLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 25,
  message: 'تعداد درخواست‌های ثبت‌نام از این دستگاه بیش از حد مجاز است. لطفاً کمی بعد تلاش کنید.'
});

const competitionAuthLimiter = createRateLimiter({
  windowMs: 10 * 60 * 1000,
  max: 30,
  message: 'تعداد تلاش‌ها بیش از حد مجاز است. لطفاً چند دقیقه دیگر دوباره امتحان کنید.'
});

const ticketLimiter = createRateLimiter({
  windowMs: 10 * 60 * 1000,
  max: 60,
  message: 'تعداد درخواست‌ها بیش از حد مجاز است.'
});

interface AuthenticatedRequest extends Request {
  admin?: { username: string; tokenHash: string };
  checkinOperator?: { role: 'admin' | 'checkin'; label: string; tokenHash: string };
}

function requireAdmin(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  const admin = getAdminFromRequest(req);
  if (!admin) {
    return res.status(401).json({ error: 'برای دسترسی به این بخش باید با حساب مدیریت وارد شوید.' });
  }
  req.admin = admin;
  next();
}

function requireCheckinOrAdmin(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  const operator = getCheckinOperatorFromRequest(req);
  if (!operator) {
    return res.status(401).json({ error: 'برای دسترسی به بخش پذیرش باید با رمز پذیرش یا حساب مدیریت وارد شوید.' });
  }
  req.checkinOperator = operator;
  next();
}

function buildAttendanceSummary() {
  const total_registered = store.registrants.length;
  const presentRegs = store.registrants.filter((r) => r.present === 1);
  const present_count = presentRegs.length;
  const walkin_count = presentRegs.filter((r) => r.checkin_source === 'walkin').length;
  const pre_registered_present = present_count - walkin_count;
  const absent_count = Math.max(0, total_registered - present_count);

  const recent_checkins = [...presentRegs]
    .sort((a, b) => String(b.checked_in_at || b.registered_at || '').localeCompare(String(a.checked_in_at || a.registered_at || '')))
    .slice(0, 25)
    .map((r) => ({
      id: r.id,
      first_name: r.first_name,
      last_name: r.last_name,
      mobile: r.mobile,
      organization: r.organization,
      present: r.present,
      checked_in_at: r.checked_in_at || null,
      checked_in_by: r.checked_in_by || null,
      checkin_source: r.checkin_source || 'registered',
      registered_at: r.registered_at
    }));

  return {
    total_registered,
    present_count,
    pre_registered_present,
    walkin_count,
    absent_count,
    recent_checkins
  };
}

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);

const server = createServer(app);
const io = new Server(server, {
  cors: {
    origin: (origin, callback) => {
      if (isAllowedOrigin(origin)) callback(null, true);
      else callback(new Error('Origin not allowed'));
    },
    methods: ['GET', 'POST']
  }
});

// Safe baseline HTTP security headers (iframe-compatible for preview)
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('X-DNS-Prefetch-Control', 'off');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
  if (req.path.startsWith('/api/admin')) {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
    res.setHeader('Pragma', 'no-cache');
  }
  next();
});

app.use(express.json({ limit: '25mb' }));

// Handle malformed JSON cleanly without leaking stack traces
app.use((err: any, _req: Request, res: Response, next: NextFunction) => {
  if (err && err.type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'فرمت درخواست ارسالی معتبر نیست.' });
  }
  if (err && err.type === 'entity.too.large') {
    return res.status(413).json({ error: 'حجم داده‌های ارسالی بیش از حد مجاز است.' });
  }
  next(err);
});

// Server-authoritative competition runtime helpers & timers
let quizTimerHandle: NodeJS.Timeout | null = null;
let questionTimerHandle: NodeJS.Timeout | null = null;
let drawRollTimerHandle: NodeJS.Timeout | null = null;
let activeDrawRoll: { ends_at: string; duration_ms: number; target_mobile: string } | null = null;
let timedDrawRollHandle: NodeJS.Timeout | null = null;
let activeTimedDrawRoll: { ends_at: string; duration_ms: number; target_mobile: string } | null = null;
// Map session_id -> Set of connected socket IDs in competition
const connectedParticipants = new Map<number, Set<string>>();
const socketToSession = new Map<string, number>();

function clearCompetitionTimers() {
  if (quizTimerHandle) {
    clearTimeout(quizTimerHandle);
    quizTimerHandle = null;
  }
  if (questionTimerHandle) {
    clearTimeout(questionTimerHandle);
    questionTimerHandle = null;
  }
  if (drawRollTimerHandle) {
    clearTimeout(drawRollTimerHandle);
    drawRollTimerHandle = null;
  }
  if (timedDrawRollHandle) {
    clearTimeout(timedDrawRollHandle);
    timedDrawRollHandle = null;
  }
  activeDrawRoll = null;
  activeTimedDrawRoll = null;
}

function getActiveQuestions(): Question[] {
  return store.questions
    .filter((q) => q.active === 1)
    .sort((a, b) => a.order_index - b.order_index || a.id - b.id);
}

function getTotalPossibleScore(): number {
  return getActiveQuestions().reduce((sum, q) => sum + (Number(q.points) || 0), 0);
}

function getSessionScorePercent(score: number): number {
  const total = getTotalPossibleScore();
  if (total <= 0) return 0;
  return Math.min(100, Math.round((score / total) * 100));
}

function isSessionEligible(session: CompetitionSession): boolean {
  const minThreshold = Number(store.settings.min_passing_score ?? 0);
  const minCorrect = Number(store.settings.min_correct_count ?? 0);
  if (minCorrect > 0 && session.correct_count < minCorrect) {
    return false;
  }
  if (store.settings.passing_score_mode === 'points') {
    return session.score >= minThreshold;
  }
  // Percent mode (default): safely handle 0% threshold and 0 total points
  if (minThreshold <= 0) return true;
  const total = getTotalPossibleScore();
  if (total <= 0) return true;
  const pct = (session.score / total) * 100;
  return pct >= minThreshold;
}

function hasRegistrantWon(registrantId: number): boolean {
  return store.winners.some((w) => w.registrant_id === registrantId);
}

function getCurrentQuestionStats(questionId: number) {
  const answers = store.competition_answers.filter((a) => a.question_id === questionId);
  const totalAnswered = answers.length;
  const correctAnswers = answers.filter((a) => a.is_correct === 1);
  const wrongCount = totalAnswered - correctAnswers.length;
  const allowRepeat = store.settings.allow_repeat_winners === 1;
  const allowWinnersAnswer = store.settings.allow_winners_to_answer === 1;
  const eligibleCorrect = correctAnswers.filter((a) => {
    const s = store.competition_sessions.find((sess) => sess.id === a.session_id);
    if (!s) return false;
    return allowRepeat || !hasRegistrantWon(s.registrant_id);
  });

  const eligibleConnectedSids = [...connectedParticipants.keys()].filter((sid) => {
    if (allowWinnersAnswer) return true;
    const sess = store.competition_sessions.find((s) => s.id === sid);
    return sess ? !hasRegistrantWon(sess.registrant_id) : false;
  });
  const allOnlineAnswered =
    eligibleConnectedSids.length >= 1 &&
    eligibleConnectedSids.every((sid) => answers.some((a) => a.session_id === sid));

  return {
    total_answered: totalAnswered,
    correct_count: correctAnswers.length,
    wrong_count: wrongCount,
    eligible_count: eligibleCorrect.length,
    connected_count: connectedParticipants.size,
    eligible_connected_count: eligibleConnectedSids.length,
    all_online_answered: allOnlineAnswered
  };
}

function emitOnlineCount() {
  io.emit('online_count_updated', {
    online_count: connectedParticipants.size
  });
  const activeQuestions = getActiveQuestions();
  const curQ = activeQuestions[store.settings.current_question_index];
  if (store.settings.competition_mode === 'live_question_draw' && curQ) {
    io.emit('live_question_stats', {
      question_id: curQ.id,
      stats: getCurrentQuestionStats(curQ.id)
    });
  }
}

function buildLiveQuestionPayload(includeAnswer: boolean, revealFullMobile = false) {
  const activeQuestions = getActiveQuestions();
  const idx = store.settings.current_question_index;
  if (store.settings.competition_mode !== 'live_question_draw' || idx < 0 || idx >= activeQuestions.length) {
    return null;
  }
  const q = activeQuestions[idx];
  const stats = getCurrentQuestionStats(q.id);
  const phase = store.settings.current_question_phase;

  // Never expose winner identity/PII before the rolling wheel finishes
  const winnerPayload =
    phase !== 'drawing' && store.settings.current_question_winner
      ? {
          ...store.settings.current_question_winner,
          mobile: revealFullMobile
            ? String(store.settings.current_question_winner.mobile || '')
            : maskMobile(String(store.settings.current_question_winner.mobile || ''))
        }
      : null;

  // Always mask the 3 middle digits on the rolling wheel (even for presenter screen projection safety)
  const drawRollPayload =
    phase === 'drawing' && activeDrawRoll
      ? {
          ends_at: activeDrawRoll.ends_at,
          duration_ms: activeDrawRoll.duration_ms,
          target_mobile: maskMobile(activeDrawRoll.target_mobile)
        }
      : null;

  // In 'ready' waiting phase, NEVER leak upcoming question text/options to non-admin callers
  const hideQuestionContent = phase === 'ready' && !revealFullMobile;

  return {
    index: idx,
    total_questions: activeQuestions.length,
    phase,
    started_at: store.settings.current_question_started_at,
    ends_at: store.settings.current_question_ends_at,
    question: {
      id: q.id,
      text: hideQuestionContent ? '' : q.text,
      type: q.type,
      options: hideQuestionContent ? [] : safeParseOptions(q.options),
      points: q.points,
      time_limit: Number(q.time_limit || store.settings.question_time_limit || 30),
      order_index: q.order_index,
      ...(includeAnswer && !hideQuestionContent ? { correct_answer: q.correct_answer } : {})
    },
    stats,
    winner: winnerPayload,
    draw_roll: drawRollPayload
  };
}

function finishCompetitionNow(reason: string) {
  clearCompetitionTimers();
  store.settings.competition_status = 'finished';
  store.settings.competition_ends_at = new Date().toISOString();
  if (store.settings.competition_mode === 'live_question_draw') {
    store.settings.current_question_phase = 'finished';
    store.settings.current_question_ends_at = null;
  }

  for (const s of store.competition_sessions) {
    if (s.status === 'in_progress' || s.status === 'waiting') {
      s.status = 'finished';
      s.finished_at = nowIso();
    }
  }

  addAuditLog('FINISH_COMPETITION', reason);
  io.emit('competition_status_changed', {
    status: 'finished',
    mode: store.settings.competition_mode,
    server_now: new Date().toISOString()
  });
  io.emit('settings_updated', getPublicSettings());
}

function closeCurrentQuestionNow(triggeredBy: string) {
  if (questionTimerHandle) {
    clearTimeout(questionTimerHandle);
    questionTimerHandle = null;
  }

  const activeQuestions = getActiveQuestions();
  const idx = store.settings.current_question_index;
  if (store.settings.competition_mode !== 'live_question_draw' || idx < 0 || idx >= activeQuestions.length) {
    return { closed: false, error: 'سوال فعالی وجود ندارد.' };
  }
  if (store.settings.current_question_phase !== 'answering') {
    return { closed: false, alreadyClosed: true };
  }

  store.settings.current_question_phase = 'review';
  store.settings.current_question_ends_at = new Date().toISOString();
  store.settings.current_question_winner = null;
  persistStore();

  addAuditLog('CLOSE_LIVE_QUESTION', `پایان زمان سوال ${idx + 1} (${triggeredBy}) — آماده قرعه‌کشی`);
  const payload = buildLiveQuestionPayload(true, false);
  io.emit('live_question_state', { ...payload, server_now: new Date().toISOString() });
  io.emit('settings_updated', getPublicSettings());

  return { closed: true, live_question: buildLiveQuestionPayload(true, true) };
}

function finalizeCurrentDrawRoll(triggeredBy: string) {
  if (drawRollTimerHandle) {
    clearTimeout(drawRollTimerHandle);
    drawRollTimerHandle = null;
  }
  activeDrawRoll = null;

  const idx = store.settings.current_question_index;
  const winnerCard = store.settings.current_question_winner;
  store.settings.current_question_phase = 'drawn';
  persistStore();

  if (winnerCard) {
    addAuditLog(
      'DRAW_QUESTION_WINNER',
      `برنده سوال ${idx + 1}: ${winnerCard.first_name} ${winnerCard.last_name} (${triggeredBy})`
    );
  }

  const livePayload = buildLiveQuestionPayload(true, false);
  io.emit('live_question_state', { ...livePayload, server_now: new Date().toISOString() });
  if (winnerCard) {
    io.emit('winner_selected', {
      winner: {
        ...winnerCard,
        mobile: maskMobile(String(winnerCard.mobile || ''))
      },
      question_index: idx
    });
  }
  io.emit('settings_updated', getPublicSettings());
}

function drawCurrentQuestionNow(triggeredBy: string) {
  if (questionTimerHandle) {
    clearTimeout(questionTimerHandle);
    questionTimerHandle = null;
  }

  const activeQuestions = getActiveQuestions();
  const idx = store.settings.current_question_index;
  if (store.settings.competition_mode !== 'live_question_draw' || idx < 0 || idx >= activeQuestions.length) {
    return { winner: null, alreadyDrawn: false, error: 'سوال فعالی وجود ندارد.' };
  }
  if (store.settings.current_question_phase === 'drawing') {
    return { winner: null, alreadyDrawing: true, draw_roll: activeDrawRoll };
  }
  if (store.settings.current_question_phase === 'drawn') {
    return { winner: store.settings.current_question_winner, alreadyDrawn: true };
  }
  if (
    store.settings.current_question_phase !== 'answering' &&
    store.settings.current_question_phase !== 'review'
  ) {
    return { winner: null, error: 'در این مرحله امکان شروع قرعه‌کشی وجود ندارد.' };
  }

  const q = activeQuestions[idx];
  const allowRepeat = store.settings.allow_repeat_winners === 1;

  const eligibleAnswers = store.competition_answers
    .filter((a) => a.question_id === q.id && a.is_correct === 1)
    .map((a) => {
      const session = store.competition_sessions.find((s) => s.id === a.session_id);
      if (!session) return null;
      const registrant = store.registrants.find((r) => r.id === session.registrant_id);
      if (!registrant) return null;
      if (!allowRepeat && hasRegistrantWon(registrant.id)) return null;
      return {
        answer: a,
        registrant
      };
    })
    .filter((item): item is NonNullable<typeof item> => item !== null);

  if (store.settings.current_question_phase === 'answering') {
    store.settings.current_question_ends_at = new Date().toISOString();
  }

  if (eligibleAnswers.length === 0) {
    store.settings.current_question_phase = 'review';
    store.settings.current_question_winner = null;
    persistStore();
    addAuditLog('QUESTION_REVIEW_NO_WINNER', `قرعه‌کشی سوال ${idx + 1} بدون پاسخ‌دهنده صحیح واجد شرایط (${triggeredBy})`);
    const payload = buildLiveQuestionPayload(true, false);
    io.emit('live_question_state', { ...payload, server_now: new Date().toISOString() });
    io.emit('settings_updated', getPublicSettings());
    return { winner: null, alreadyDrawn: false, noEligible: true };
  }

  const randomIndex = crypto.randomInt(0, eligibleAnswers.length);
  const chosen = eligibleAnswers[randomIndex];
  const rankCount = store.winners.length + 1;
  const prizeTitle = `برنده سوال ${idx + 1} (جایزه شماره ${rankCount})`;
  const drawnAt = nowIso();

  store.winners.push({
    id: seq.winners++,
    registrant_id: chosen.registrant.id,
    rank: rankCount,
    drawn_at: drawnAt,
    prize_title: prizeTitle,
    question_id: q.id,
    question_text: q.text,
    selected_answer: chosen.answer.selected_answer
  });

  const winnerCard = {
    registrant_id: chosen.registrant.id,
    first_name: chosen.registrant.first_name,
    last_name: chosen.registrant.last_name,
    organization: chosen.registrant.organization || '',
    mobile: chosen.registrant.mobile,
    selected_answer: chosen.answer.selected_answer,
    question_id: q.id,
    question_text: q.text,
    rank: rankCount,
    prize_title: prizeTitle,
    drawn_at: drawnAt
  };

  // Start synchronized 11-digit rolling wheel across all clients before revealing winner PII
  // Note: settings.digit_animation_speed is stored in ms (default 1500, range 200..10000)
  const speedSettingMs = Number(store.settings.digit_animation_speed || 1500);
  const rollDurationMs = Math.max(2800, Math.min(5500, Math.round(speedSettingMs * 2.5)));
  const now = new Date();
  const rollEndsAt = new Date(now.getTime() + rollDurationMs).toISOString();

  store.settings.current_question_phase = 'drawing';
  store.settings.current_question_winner = winnerCard;
  activeDrawRoll = {
    ends_at: rollEndsAt,
    duration_ms: rollDurationMs,
    target_mobile: chosen.registrant.mobile
  };
  persistStore();

  const publicRoll = {
    ends_at: rollEndsAt,
    duration_ms: rollDurationMs,
    target_mobile: maskMobile(chosen.registrant.mobile)
  };
  const livePayload = buildLiveQuestionPayload(true, false);
  io.emit('live_question_state', { ...livePayload, server_now: now.toISOString() });
  io.emit('live_question_draw_roll', {
    question_index: idx,
    question_id: q.id,
    draw_roll: publicRoll,
    server_now: now.toISOString()
  });
  io.emit('settings_updated', getPublicSettings());

  drawRollTimerHandle = setTimeout(() => {
    finalizeCurrentDrawRoll(triggeredBy);
  }, rollDurationMs);

  return {
    winner: null,
    rolling: true,
    alreadyDrawn: false,
    draw_roll: publicRoll
  };
}

function prepareLiveQuestionAtIndex(idx: number) {
  if (questionTimerHandle) {
    clearTimeout(questionTimerHandle);
    questionTimerHandle = null;
  }
  if (drawRollTimerHandle) {
    clearTimeout(drawRollTimerHandle);
    drawRollTimerHandle = null;
  }
  activeDrawRoll = null;

  const activeQuestions = getActiveQuestions();
  if (idx < 0 || idx >= activeQuestions.length) {
    finishCompetitionNow('تمام سوالات مسابقه سوال‌به‌سوال به پایان رسید');
    return null;
  }

  store.settings.current_question_index = idx;
  store.settings.current_question_phase = 'ready';
  store.settings.current_question_started_at = null;
  store.settings.current_question_ends_at = null;
  store.settings.current_question_winner = null;
  persistStore();

  const publicPayload = buildLiveQuestionPayload(false, false);
  io.emit('live_question_state', { ...publicPayload, server_now: new Date().toISOString() });
  io.emit('settings_updated', getPublicSettings());
  return buildLiveQuestionPayload(true, true);
}

function startLiveQuestionAtIndex(idx: number) {
  if (questionTimerHandle) {
    clearTimeout(questionTimerHandle);
    questionTimerHandle = null;
  }
  if (drawRollTimerHandle) {
    clearTimeout(drawRollTimerHandle);
    drawRollTimerHandle = null;
  }
  activeDrawRoll = null;

  const activeQuestions = getActiveQuestions();
  if (idx < 0 || idx >= activeQuestions.length) {
    finishCompetitionNow('تمام سوالات مسابقه سوال‌به‌سوال به پایان رسید');
    return null;
  }
  const q = activeQuestions[idx];
  const durationSec = Math.max(5, Number(q.time_limit || store.settings.question_time_limit || 30));
  const startedAt = new Date();
  const endsAt = new Date(startedAt.getTime() + durationSec * 1000);

  store.settings.current_question_index = idx;
  store.settings.current_question_phase = 'answering';
  store.settings.current_question_started_at = startedAt.toISOString();
  store.settings.current_question_ends_at = endsAt.toISOString();
  store.settings.current_question_winner = null;
  persistStore();

  // When time runs out, transition to 'review' (waiting for admin to trigger draw wheel)
  questionTimerHandle = setTimeout(() => {
    closeCurrentQuestionNow('اتمام زمان سوال');
  }, durationSec * 1000);

  const publicPayload = buildLiveQuestionPayload(false, false);
  io.emit('live_question_state', { ...publicPayload, server_now: startedAt.toISOString() });
  io.emit('settings_updated', getPublicSettings());
  return buildLiveQuestionPayload(true, true);
}

function scheduleTimedQuizEnd(endsAtIso: string) {
  if (quizTimerHandle) {
    clearTimeout(quizTimerHandle);
    quizTimerHandle = null;
  }
  const msLeft = new Date(endsAtIso).getTime() - Date.now();
  if (msLeft <= 0) {
    finishCompetitionNow('زمان آزمون زمان‌دار به پایان رسید');
    return;
  }
  quizTimerHandle = setTimeout(() => {
    finishCompetitionNow('زمان آزمون زمان‌دار به‌صورت خودکار به پایان رسید');
  }, msLeft);
}

// Re-arm timers cleanly after a server restart while a competition is running
if (store.settings.competition_status === 'running') {
  if (store.settings.competition_mode === 'timed_quiz' && store.settings.competition_ends_at) {
    scheduleTimedQuizEnd(store.settings.competition_ends_at);
  } else if (store.settings.competition_mode === 'live_question_draw') {
    if (store.settings.current_question_phase === 'drawing') {
      finalizeCurrentDrawRoll('بازراه‌اندازی سرور در میانه چرخش گردونه');
    } else if (
      store.settings.current_question_phase === 'answering' &&
      store.settings.current_question_ends_at
    ) {
      const msLeft = new Date(store.settings.current_question_ends_at).getTime() - Date.now();
      if (msLeft <= 0) {
        closeCurrentQuestionNow('بازراه‌اندازی سرور پس از اتمام زمان سوال');
      } else {
        questionTimerHandle = setTimeout(() => closeCurrentQuestionNow('اتمام زمان سوال'), msLeft);
      }
    }
  }
}

// Socket.io connections
io.on('connection', (socket) => {
  socket.emit('online_count_updated', {
    online_count: connectedParticipants.size
  });

  socket.on('join_competition', (payload: { session_id?: number; session_token?: string }) => {
    const sid = Number(payload?.session_id);
    const token = typeof payload?.session_token === 'string' ? payload.session_token.trim() : '';
    if (!Number.isSafeInteger(sid) || !token) return;
    const sess = store.competition_sessions.find((s) => s.id === sid);
    if (!sess || !sess.access_token || !safeTimingEqualStrings(token, sess.access_token)) return;

    const prevSid = socketToSession.get(socket.id);
    if (prevSid !== undefined) {
      const prevSet = connectedParticipants.get(prevSid);
      prevSet?.delete(socket.id);
      if (prevSet && prevSet.size === 0) connectedParticipants.delete(prevSid);
    }

    socketToSession.set(socket.id, sid);
    if (!connectedParticipants.has(sid)) {
      connectedParticipants.set(sid, new Set());
    }
    connectedParticipants.get(sid)!.add(socket.id);

    emitOnlineCount();
  });

  socket.on('disconnect', () => {
    const sid = socketToSession.get(socket.id);
    if (sid !== undefined) {
      socketToSession.delete(socket.id);
      const set = connectedParticipants.get(sid);
      set?.delete(socket.id);
      if (set && set.size === 0) connectedParticipants.delete(sid);
      emitOnlineCount();
    }
  });
});

// REST API Routes

// Constant-time secret admin route check (rate-limited; never leaks ADMIN_PATH)
app.post('/api/admin/verify-path', verifyPathLimiter, (req, res) => {
  const rawPath = typeof req.body?.path === 'string' ? req.body.path : '';
  const candidate = normalizeRouteSlug(rawPath.slice(0, 128));
  const valid = safeTimingEqualStrings(candidate, ADMIN_ROUTE_PATH);
  res.json({ valid });
});

// Admin Login (scrypt verification + env override + legacy SHA-256 auto-upgrade)
app.post('/api/admin/login', (req, res) => {
  const username = typeof req.body?.username === 'string' ? req.body.username.trim().slice(0, 64) : '';
  const password = typeof req.body?.password === 'string' ? req.body.password.slice(0, 256) : '';

  if (!username || !password) {
    return res.status(400).json({ error: 'نام کاربری و رمز عبور الزامی است.' });
  }

  // Env-configured credentials always override stored fallback hashes
  if (ENV_ADMIN_PASSWORD.length > 0) {
    const userOk = safeTimingEqualStrings(username, ENV_ADMIN_USERNAME);
    const passOk = safeTimingEqualStrings(password, ENV_ADMIN_PASSWORD);
    if (userOk && passOk) {
      const sessionToken = createAdminSession(username);
      addAuditLog('ADMIN_LOGIN_SUCCESS', `ورود موفق ادمین (محیط سرور): ${username}`);
      return res.json({ success: true, token: sessionToken, username });
    }
    addAuditLog('ADMIN_LOGIN_FAIL', `تلاش ناموفق ورود برای نام کاربری: ${username}`);
    return res.status(401).json({ error: 'نام کاربری یا رمز عبور اشتباه است.' });
  }

  const admin = store.admin_users.find((u) => u.username === username);
  if (!admin) {
    // Perform dummy scrypt work to reduce user-enumeration timing signals
    crypto.scryptSync(password, '00000000000000000000000000000000', SCRYPT_KEYLEN);
    addAuditLog('ADMIN_LOGIN_FAIL', `تلاش ناموفق ورود برای نام کاربری: ${username}`);
    return res.status(401).json({ error: 'نام کاربری یا رمز عبور اشتباه است.' });
  }

  const result = verifyPassword(password, admin.password_hash);
  if (!result.valid) {
    addAuditLog('ADMIN_LOGIN_FAIL', `تلاش ناموفق ورود برای نام کاربری: ${username}`);
    return res.status(401).json({ error: 'نام کاربری یا رمز عبور اشتباه است.' });
  }

  // Seamlessly upgrade legacy SHA-256 hashes to salted scrypt
  if (result.needsUpgrade) {
    admin.password_hash = hashPassword(password);
    persistStore();
  }

  const sessionToken = createAdminSession(admin.username);
  addAuditLog('ADMIN_LOGIN_SUCCESS', `ورود موفق ادمین: ${admin.username}`);

  res.json({
    success: true,
    token: sessionToken,
    username: admin.username
  });
});

// Admin Logout
app.post('/api/admin/logout', requireAdmin, (req: AuthenticatedRequest, res) => {
  if (req.admin?.tokenHash) {
    adminSessions.delete(req.admin.tokenHash);
    addAuditLog('ADMIN_LOGOUT', `خروج ادمین: ${req.admin.username}`);
  }
  res.json({ success: true });
});

// Admin Password Change (authenticated, updates active admin user & revokes other sessions)
app.put('/api/admin/password', requireAdmin, (req: AuthenticatedRequest, res) => {
  if (ENV_ADMIN_PASSWORD.length > 0) {
    return res.status(400).json({ error: 'رمز مدیریت از طریق فایل .env سرور کنترل می‌شود. آن را از روی سرور تغییر دهید.' });
  }

  const currentPassword = typeof req.body?.current_password === 'string' ? req.body.current_password : '';
  const newPassword = typeof req.body?.new_password === 'string' ? req.body.new_password : '';

  if (!currentPassword || !newPassword) {
    return res.status(400).json({ error: 'رمز عبور فعلی و جدید الزامی است.' });
  }
  if (newPassword.length < 8 || newPassword.length > 128) {
    return res.status(400).json({ error: 'رمز عبور جدید باید بین ۸ تا ۱۲۸ کاراکتر باشد.' });
  }

  const admin = store.admin_users.find((u) => u.username === req.admin!.username);
  if (!admin) {
    return res.status(404).json({ error: 'کاربر ادمین یافت نشد.' });
  }

  const verification = verifyPassword(currentPassword, admin.password_hash);
  if (!verification.valid) {
    return res.status(400).json({ error: 'رمز عبور فعلی اشتباه است.' });
  }

  admin.password_hash = hashPassword(newPassword);
  revokeAllAdminSessions();
  const freshToken = createAdminSession(admin.username);
  addAuditLog('CHANGE_ADMIN_PASSWORD', `تغییر رمز عبور ادمین: ${admin.username}`);

  res.json({
    success: true,
    message: 'رمز عبور با موفقیت تغییر یافت.',
    token: freshToken
  });
});

// Get Settings (public)
app.get('/api/settings', (_req, res) => {
  res.json(getPublicSettings());
});

// Update Settings (Admin Protected)
app.put('/api/admin/settings', requireAdmin, (req: AuthenticatedRequest, res) => {
  if (req.body?.header_logo_url !== undefined && sanitizeLogoUrl(req.body.header_logo_url) === null) {
    return res.status(400).json({ error: 'آدرس یا فرمت تصویر لوگو نامعتبر است. فقط لینک http/https یا تصاویر PNG، JPG، WebP و GIF مجاز هستند.' });
  }
  if (req.body?.map_link !== undefined && sanitizeHttpUrl(req.body.map_link) === null) {
    return res.status(400).json({ error: 'لینک نقشه باید با http:// یا https:// شروع شود.' });
  }

  const cleanPatch = sanitizeSettingsPatch(req.body);
  store.settings = {
    ...store.settings,
    ...cleanPatch
  };

  addAuditLog('UPDATE_SETTINGS', `بروزرسانی تنظیمات توسط ${req.admin!.username}`);
  io.emit('settings_updated', getPublicSettings());
  io.emit('timeline_updated', getPublicTimelinePayload());
  if (store.settings.competition_mode === 'live_question_draw') {
    const activeQuestions = getActiveQuestions();
    const curQ = activeQuestions[store.settings.current_question_index];
    if (curQ) {
      io.emit('live_question_stats', {
        question_id: curQ.id,
        stats: getCurrentQuestionStats(curQ.id)
      });
    }
  }
  res.json({ success: true, settings: store.settings });
});

// Register User (public, rate-limited, strict input validation, no token leak on duplicate)
app.post('/api/register', registerLimiter, async (req, res) => {
  try {
    if ((store.settings.registration_open ?? 1) !== 1) {
      const closedMsg = (store.settings.registration_closed_message || '').trim() || 'مهلت ثبت‌نام رویداد به پایان رسیده است.';
      return res.status(403).json({ error: closedMsg });
    }

    const first_name = asTrimmedString(req.body?.first_name, 80);
    const last_name = asTrimmedString(req.body?.last_name, 80);
    const mobile = normalizeNumericDigits(req.body?.mobile).slice(0, 20);
    const national_id = normalizeNumericDigits(req.body?.national_id).slice(0, 20);
    const organization = asTrimmedString(req.body?.organization, 160);

    if (!first_name || !last_name || !mobile || !national_id || !organization) {
      return res.status(400).json({ error: 'لطفاً تمام فیلدهای ضروری را پر کنید.' });
    }

    if (!isValidMobile(mobile)) {
      return res.status(400).json({ error: 'شماره موبایل نامعتبر است (باید ۱۱ رقم و با 09 شروع شود).' });
    }

    if (!isValidNationalId(national_id)) {
      return res.status(400).json({ error: 'کد ملی نامعتبر است. لطفاً کد ملی ۱۰ رقمی صحیح وارد کنید.' });
    }

    // Check duplicate without leaking the existing registrant's private ticket token
    const existing = store.registrants.find((r) => r.mobile === mobile || r.national_id === national_id);
    if (existing) {
      if (existing.mobile === mobile) {
        return res.status(409).json({ error: 'این شماره موبایل قبلاً در سامانه ثبت‌نام کرده است. برای دریافت بلیت از کد پیگیری خود استفاده کنید.' });
      }
      return res.status(409).json({ error: 'این کد ملی قبلاً در سامانه ثبت‌نام کرده است. برای دریافت بلیت از کد پیگیری خود استفاده کنید.' });
    }

    // Generate unique cryptographically secure token for ticket & QR code
    const token = crypto.randomBytes(16).toString('hex');

    const registrant: Registrant = {
      id: seq.registrants++,
      first_name,
      last_name,
      mobile,
      national_id,
      organization,
      token,
      registered_at: nowIso(),
      present: 0
    };
    store.registrants.push(registrant);

    const qrDataUrl = await QRCode.toDataURL(token, { width: 300, margin: 2 });

    addAuditLog('REGISTER_USER', `ثبت‌نام کاربر جدید: ${registrant.first_name} ${registrant.last_name} - ${organization}`);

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
  } catch (err) {
    console.error('Registration error:', err);
    res.status(500).json({ error: 'خطای سرور در ثبت‌نام. لطفاً دوباره تلاش کنید.' });
  }
});

// Get Ticket details by unguessable hex token
app.get('/api/ticket/:token', ticketLimiter, async (req, res) => {
  try {
    const token = typeof req.params.token === 'string' ? req.params.token.trim() : '';
    if (!/^[a-f0-9]{16,64}$/i.test(token)) {
      return res.status(404).json({ error: 'بلیت مورد نظر یافت نشد.' });
    }

    const registrant = store.registrants.find((r) => safeTimingEqualStrings(r.token, token));
    if (!registrant) {
      return res.status(404).json({ error: 'بلیت مورد نظر یافت نشد.' });
    }

    const qrCode = await QRCode.toDataURL(token, { width: 300, margin: 2 });

    res.json({
      registrant,
      settings: store.settings,
      qrCode
    });
  } catch {
    res.status(500).json({ error: 'خطا در دریافت بلیت.' });
  }
});

// Admin Statistics Dashboard (Protected)
app.get('/api/admin/stats', requireAdmin, (_req, res) => {
  const totalRegistrants = store.registrants.length;
  const today = todayDate();
  const todayRegistrants = store.registrants.filter((r) => r.registered_at.slice(0, 10) === today).length;
  const totalParticipants = new Set(store.competition_sessions.map((s) => s.registrant_id)).size;
  const finishedParticipants = store.competition_sessions.filter((s) => s.status === 'finished').length;
  const presentCount = store.registrants.filter((r) => r.present === 1).length;

  const totalPossibleScore = getTotalPossibleScore();
  const eligibleCount = store.competition_sessions.filter((s) => {
    if (store.settings.competition_mode === 'timed_quiz' && s.status !== 'finished') return false;
    return isSessionEligible(s);
  }).length;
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
    .map((w) => {
      const r = store.registrants.find((reg) => reg.id === w.registrant_id);
      return {
        rank: w.rank,
        prize_title: w.prize_title,
        drawn_at: w.drawn_at,
        first_name: r?.first_name ?? '',
        last_name: r?.last_name ?? '',
        mobile: r?.mobile ?? '',
        organization: r?.organization ?? '',
        selected_answer: w.selected_answer ?? null
      };
    });

  const activeQuestions = getActiveQuestions();
  const currentLiveQuestion = buildLiveQuestionPayload(true, true);

  res.json({
    totalRegistrants,
    todayRegistrants,
    totalParticipants,
    finishedParticipants,
    presentCount,
    eligibleCount,
    winnerCount,
    onlineCount: connectedParticipants.size,
    totalPossibleScore,
    totalQuestions: activeQuestions.length,
    currentLiveQuestion,
    recentRegistrants,
    recentWinners
  });
});

// Admin Registrants List (Protected)
app.get('/api/admin/registrants', requireAdmin, (_req, res) => {
  const registrants = [...store.registrants].sort((a, b) => b.id - a.id);
  res.json(registrants);
});

// Helper: generate unique fake mobile (reserved 0900 prefix) that never collides with real registrants
function generateUniqueFakeMobile(): string {
  const existing = new Set(store.registrants.map((r) => normalizeMobileCanonical(r.mobile)));
  for (let attempt = 0; attempt < 200; attempt++) {
    const suffix = String(Math.floor(1000000 + Math.random() * 8999999));
    const candidate = `0900${suffix}`;
    if (!existing.has(candidate)) return candidate;
  }
  return `0900${String(Date.now()).slice(-7)}`;
}

// Helper: generate unique synthetic 10-digit fake national ID (passes mod-11 check, starts with 999)
function generateUniqueFakeNationalId(): string {
  const existing = new Set(store.registrants.map((r) => normalizeNationalIdCanonical(r.national_id)));
  for (let attempt = 0; attempt < 200; attempt++) {
    const base9 = `999${String(Math.floor(100000 + Math.random() * 899999))}`;
    const sum = base9.split('').reduce((acc, d, i) => acc + Number(d) * (10 - i), 0);
    const rem = sum % 11;
    const check = rem < 2 ? rem : 11 - rem;
    const candidate = `${base9}${check}`;
    if (!existing.has(candidate) && candidate !== '9999999999') return candidate;
  }
  return '';
}

// Create Fake / Test Registrants (Admin Protected — never affects real users)
app.post('/api/admin/registrants/fake', requireAdmin, (req: AuthenticatedRequest, res) => {
  const mode = req.body?.mode === 'bulk' ? 'bulk' : 'single';
  const presentFlag = asFlag(req.body?.present) === 1 ? 1 : 0;
  const nidModeRaw = req.body?.national_id_mode;
  const nationalIdMode: 'empty' | 'fake' | 'custom' =
    nidModeRaw === 'fake' || nidModeRaw === 'custom' ? nidModeRaw : 'empty';
  const orgDefault = asTrimmedString(req.body?.organization, 160) || 'اکانت تستی';
  const existingFakeCount = store.registrants.filter((r) => r.is_fake === 1).length;
  const now = nowIso();

  if (mode === 'bulk') {
    const count = Math.min(50, Math.max(1, parseInt(String(req.body?.count || '1'), 10) || 1));
    const firstBase = asTrimmedString(req.body?.first_name, 60) || 'کاربر';
    const lastBase = asTrimmedString(req.body?.last_name, 60) || 'تستی';
    const created: Registrant[] = [];

    for (let i = 0; i < count; i++) {
      const idxLabel = existingFakeCount + i + 1;
      const mobile = generateUniqueFakeMobile();
      const national_id = nationalIdMode === 'fake' ? generateUniqueFakeNationalId() : '';
      const reg: Registrant = {
        id: seq.registrants++,
        first_name: firstBase,
        last_name: `${lastBase} ${idxLabel}`,
        mobile,
        national_id,
        organization: orgDefault,
        token: crypto.randomBytes(16).toString('hex'),
        registered_at: now,
        present: presentFlag,
        checked_in_at: presentFlag === 1 ? now : null,
        checked_in_by: presentFlag === 1 ? req.admin!.username : null,
        checkin_source: presentFlag === 1 ? 'registered' : null,
        is_fake: 1
      };
      store.registrants.push(reg);
      created.push(reg);
    }

    addAuditLog(
      'CREATE_FAKE_REGISTRANT',
      `ایجاد ${created.length} کاربر تستی توسط ${req.admin!.username}`
    );
    io.emit('attendance_updated', buildAttendanceSummary());
    return res.status(201).json({ success: true, created_count: created.length, registrants: created });
  }

  // Single fake user
  const first_name = asTrimmedString(req.body?.first_name, 80) || 'کاربر';
  const last_name = asTrimmedString(req.body?.last_name, 80) || `تستی ${existingFakeCount + 1}`;
  const rawMobile = asTrimmedString(req.body?.mobile, 30);
  const mobile = rawMobile ? normalizeMobileCanonical(rawMobile) : generateUniqueFakeMobile();

  if (!isValidMobile(mobile)) {
    return res.status(400).json({ error: 'شماره موبایل واردشده نامعتبر است (مثال: 09001234567).' });
  }
  if (store.registrants.some((r) => normalizeMobileCanonical(r.mobile) === mobile)) {
    return res.status(409).json({ error: 'این شماره موبایل قبلاً در سامانه ثبت شده است و برای جلوگیری از تداخل مجاز نیست.' });
  }

  let national_id = '';
  if (nationalIdMode === 'fake') {
    national_id = generateUniqueFakeNationalId();
  } else if (nationalIdMode === 'custom') {
    const rawNid = asTrimmedString(req.body?.national_id, 20);
    if (rawNid) {
      national_id = normalizeNationalIdCanonical(rawNid);
      if (!/^\d{10}$/.test(national_id)) {
        return res.status(400).json({ error: 'کد ملی تستی باید ۱۰ رقم باشد (یا گزینه بدون کد ملی را انتخاب کنید).' });
      }
      if (store.registrants.some((r) => r.national_id && normalizeNationalIdCanonical(r.national_id) === national_id)) {
        return res.status(409).json({ error: 'این کد ملی قبلاً برای کاربر دیگری ثبت شده است.' });
      }
    }
  }

  const reg: Registrant = {
    id: seq.registrants++,
    first_name,
    last_name,
    mobile,
    national_id,
    organization: orgDefault,
    token: crypto.randomBytes(16).toString('hex'),
    registered_at: now,
    present: presentFlag,
    checked_in_at: presentFlag === 1 ? now : null,
    checked_in_by: presentFlag === 1 ? req.admin!.username : null,
    checkin_source: presentFlag === 1 ? 'registered' : null,
    is_fake: 1
  };
  store.registrants.push(reg);

  addAuditLog(
    'CREATE_FAKE_REGISTRANT',
    `ایجاد کاربر تستی: ${reg.first_name} ${reg.last_name} (${reg.mobile}) توسط ${req.admin!.username}`
  );
  io.emit('attendance_updated', buildAttendanceSummary());
  res.status(201).json({ success: true, created_count: 1, registrants: [reg], registrant: reg });
});

// Delete ALL Fake / Test Registrants Only (Protected — real users remain untouched)
app.delete('/api/admin/registrants/fake', requireAdmin, (req: AuthenticatedRequest, res) => {
  const fakeIds = new Set(store.registrants.filter((r) => r.is_fake === 1).map((r) => r.id));
  if (fakeIds.size === 0) {
    return res.json({ success: true, deleted: 0 });
  }

  store.registrants = store.registrants.filter((r) => r.is_fake !== 1);
  const removedSessionIds = new Set(
    store.competition_sessions.filter((s) => fakeIds.has(s.registrant_id)).map((s) => s.id)
  );
  store.competition_sessions = store.competition_sessions.filter((s) => !fakeIds.has(s.registrant_id));
  store.competition_answers = store.competition_answers.filter((a) => !removedSessionIds.has(a.session_id));
  store.winners = store.winners.filter((w) => !fakeIds.has(w.registrant_id));
  if (store.settings.current_question_winner && fakeIds.has(store.settings.current_question_winner.registrant_id)) {
    store.settings.current_question_winner = null;
  }
  for (const sid of removedSessionIds) connectedParticipants.delete(sid);

  addAuditLog(
    'DELETE_FAKE_REGISTRANTS',
    `حذف ${fakeIds.size} کاربر تستی توسط ${req.admin!.username} (کاربران واقعی دست‌نخورده باقی ماندند)`
  );
  io.emit('attendance_updated', buildAttendanceSummary());
  io.emit('settings_updated', getPublicSettings());
  res.json({ success: true, deleted: fakeIds.size });
});

// Delete Registrant (Protected)
app.delete('/api/admin/registrants/:id', requireAdmin, (req: AuthenticatedRequest, res) => {
  const id = parsePositiveId(req.params.id);
  if (!id) return res.status(400).json({ error: 'شناسه نامعتبر است.' });

  store.registrants = store.registrants.filter((r) => r.id !== id);
  const removedSessionIds = new Set(
    store.competition_sessions.filter((s) => s.registrant_id === id).map((s) => s.id)
  );
  store.competition_sessions = store.competition_sessions.filter((s) => s.registrant_id !== id);
  store.competition_answers = store.competition_answers.filter((a) => !removedSessionIds.has(a.session_id));
  store.winners = store.winners.filter((w) => w.registrant_id !== id);
  addAuditLog('DELETE_REGISTRANT', `حذف کاربر شماره ${id} توسط ${req.admin!.username}`);
  res.json({ success: true });
});

function parseIdList(raw: unknown): number[] | null {
  if (!Array.isArray(raw)) return null;
  const ids: number[] = [];
  for (const item of raw) {
    const n = Number(item);
    if (Number.isSafeInteger(n) && n > 0) ids.push(n);
  }
  return Array.from(new Set(ids));
}

// Bulk / All Delete Registrants (Protected, cascades sessions/answers/winners)
app.post('/api/admin/registrants/bulk-delete', requireAdmin, (req: AuthenticatedRequest, res) => {
  const deleteAll = req.body?.all === true;
  if (deleteAll) {
    const removed = store.registrants.length;
    store.registrants = [];
    store.competition_sessions = [];
    store.competition_answers = [];
    store.winners = [];
    store.settings.current_question_winner = null;
    connectedParticipants.clear();
    socketToSession.clear();
    addAuditLog('DELETE_REGISTRANTS_ALL', `حذف کلی ${removed} ثبت‌نام‌کننده توسط ${req.admin!.username}`);
    io.emit('settings_updated', getPublicSettings());
    return res.json({ success: true, deleted: removed });
  }

  const ids = parseIdList(req.body?.ids);
  if (!ids || ids.length === 0) {
    return res.status(400).json({ error: 'هیچ کاربری برای حذف انتخاب نشده است.' });
  }
  const idSet = new Set(ids);
  const before = store.registrants.length;
  store.registrants = store.registrants.filter((r) => !idSet.has(r.id));
  const deleted = before - store.registrants.length;

  const removedSessionIds = new Set(
    store.competition_sessions.filter((s) => idSet.has(s.registrant_id)).map((s) => s.id)
  );
  store.competition_sessions = store.competition_sessions.filter((s) => !idSet.has(s.registrant_id));
  store.competition_answers = store.competition_answers.filter((a) => !removedSessionIds.has(a.session_id));
  store.winners = store.winners.filter((w) => !idSet.has(w.registrant_id));
  if (store.settings.current_question_winner && idSet.has(store.settings.current_question_winner.registrant_id)) {
    store.settings.current_question_winner = null;
  }
  for (const sid of removedSessionIds) connectedParticipants.delete(sid);

  addAuditLog('DELETE_REGISTRANTS_BULK', `حذف انتخابی ${deleted} ثبت‌نام‌کننده توسط ${req.admin!.username}`);
  io.emit('settings_updated', getPublicSettings());
  res.json({ success: true, deleted });
});

// Toggle Present Status (Protected)
app.patch('/api/admin/registrants/:id/present', requireAdmin, (req: AuthenticatedRequest, res) => {
  const id = parsePositiveId(req.params.id);
  if (!id) return res.status(400).json({ error: 'شناسه نامعتبر است.' });

  const flag = asFlag(req.body?.present);
  const reg = store.registrants.find((r) => r.id === id);
  if (!reg) return res.status(404).json({ error: 'کاربر یافت نشد.' });

  const nextPresent = flag !== null ? flag : (reg.present === 1 ? 0 : 1);
  reg.present = nextPresent;
  if (nextPresent === 1) {
    reg.checked_in_at = reg.checked_in_at || nowIso();
    reg.checked_in_by = req.admin?.username || 'admin';
    reg.checkin_source = reg.checkin_source || 'registered';
  } else {
    reg.checked_in_at = null;
    reg.checked_in_by = null;
  }
  addAuditLog(
    nextPresent === 1 ? 'CHECKIN_PRESENT' : 'CHECKIN_UNDO',
    `${nextPresent === 1 ? 'ثبت حضور' : 'لغو حضور'}: ${reg.first_name} ${reg.last_name} (${reg.mobile}) توسط ${req.admin!.username}`
  );
  io.emit('attendance_updated', buildAttendanceSummary());
  res.json({ success: true, registrant: reg, summary: buildAttendanceSummary() });
});

// Questions Management (Admin Protected)
app.get('/api/admin/questions', requireAdmin, (_req, res) => {
  const questions = [...store.questions].sort((a, b) => a.order_index - b.order_index || a.id - b.id);
  const parsed = questions.map((q) => ({ ...q, options: safeParseOptions(q.options) }));
  res.json(parsed);
});

app.post('/api/admin/questions', requireAdmin, (req, res) => {
  const text = asTrimmedString(req.body?.text, 1000);
  const type = req.body?.type === 'true_false' ? 'true_false' : 'multiple_choice';
  const rawOptions = Array.isArray(req.body?.options)
    ? req.body.options.filter((o: any): o is string => typeof o === 'string').map((o: string) => o.trim().slice(0, 300)).filter(Boolean)
    : safeParseOptions(req.body?.options);
  const correct_answer = asTrimmedString(req.body?.correct_answer, 300);

  if (!text || rawOptions.length < 2 || !correct_answer) {
    return res.status(400).json({ error: 'متن سوال، گزینه‌ها و پاسخ صحیح الزامی است.' });
  }

  const newQuestion: Question = {
    id: seq.questions++,
    text,
    type,
    options: JSON.stringify(rawOptions.slice(0, 10)),
    correct_answer,
    points: asClampedInt(req.body?.points, 1, 1000) ?? 10,
    time_limit: asClampedInt(req.body?.time_limit, 5, 600) ?? 30,
    order_index: asClampedInt(req.body?.order_index, 0, 10000) ?? (store.questions.length + 1),
    active: req.body?.active !== undefined ? (asFlag(req.body.active) === 1 ? 1 : 0) : 1
  };
  store.questions.push(newQuestion);
  persistStore();

  res.json({ success: true, id: newQuestion.id });
});

// Bulk activate / deactivate questions for the competition (question bank selection)
app.post('/api/admin/questions/bulk-active', requireAdmin, (req: AuthenticatedRequest, res) => {
  const ids = parseIdList(req.body?.ids);
  const activeFlag = asFlag(req.body?.active);
  if (!ids || ids.length === 0 || activeFlag === null) {
    return res.status(400).json({ error: 'لیست سوالات یا وضعیت فعال‌سازی نامعتبر است.' });
  }
  const idSet = new Set(ids);
  let updated = 0;
  for (const q of store.questions) {
    if (idSet.has(q.id)) {
      q.active = activeFlag;
      updated++;
    }
  }
  addAuditLog(
    'BULK_TOGGLE_QUESTIONS',
    `${activeFlag === 1 ? 'فعال‌سازی' : 'انتقال به بانک'} ${updated} سوال توسط ${req.admin!.username}`
  );
  res.json({
    success: true,
    updated,
    active_count: store.questions.filter((q) => q.active === 1).length,
    total_count: store.questions.length
  });
});

// Randomly pick N questions from the bank to be active for the competition
app.post('/api/admin/questions/select-random', requireAdmin, (req: AuthenticatedRequest, res) => {
  const total = store.questions.length;
  if (total === 0) {
    return res.status(400).json({ error: 'هیچ سوالی در بانک سوالات موجود نیست.' });
  }
  const count = Math.min(total, Math.max(1, parseInt(String(req.body?.count || '10'), 10) || 10));
  const pool = [...store.questions];
  // Fisher-Yates shuffle
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  const chosenIds = new Set(pool.slice(0, count).map((q) => q.id));
  for (const q of store.questions) {
    q.active = chosenIds.has(q.id) ? 1 : 0;
  }
  addAuditLog(
    'SELECT_RANDOM_QUESTIONS',
    `انتخاب تصادفی ${count} سوال فعال از مجموع ${total} سوال بانک توسط ${req.admin!.username}`
  );
  res.json({
    success: true,
    active_count: chosenIds.size,
    total_count: total
  });
});

// Reset questions bank to the 10 curated conference-grade cybersecurity questions
app.post('/api/admin/questions/reset-default', requireAdmin, (req: AuthenticatedRequest, res) => {
  seedDefaultCyberQuestions(true);
  store.competition_answers = [];
  addAuditLog(
    'RESET_DEFAULT_QUESTIONS',
    `بارگذاری ۱۰ سوال استاندارد همایش امنیت سایبری توسط ${req.admin!.username}`
  );
  res.json({
    success: true,
    total_count: store.questions.length,
    active_count: store.questions.filter((q) => q.active === 1).length
  });
});

app.put('/api/admin/questions/:id', requireAdmin, (req, res) => {
  const id = parsePositiveId(req.params.id);
  if (!id) return res.status(400).json({ error: 'شناسه سوال نامعتبر است.' });

  const q = store.questions.find((item) => item.id === id);
  if (!q) return res.status(404).json({ error: 'سوال یافت نشد.' });

  const text = asTrimmedString(req.body?.text, 1000);
  if (text !== null && text.length > 0) q.text = text;
  if (req.body?.type === 'true_false' || req.body?.type === 'multiple_choice') q.type = req.body.type;
  if (req.body?.options !== undefined) {
    const opts = safeParseOptions(req.body.options).map((o) => o.trim().slice(0, 300)).filter(Boolean);
    if (opts.length >= 2) q.options = JSON.stringify(opts.slice(0, 10));
  }
  const correct = asTrimmedString(req.body?.correct_answer, 300);
  if (correct !== null && correct.length > 0) q.correct_answer = correct;
  if (req.body?.points !== undefined) {
    const pts = asClampedInt(req.body.points, 1, 1000);
    if (pts !== null) q.points = pts;
  }
  if (req.body?.time_limit !== undefined) {
    const tl = asClampedInt(req.body.time_limit, 5, 600);
    if (tl !== null) q.time_limit = tl;
  }
  if (req.body?.order_index !== undefined) {
    const oi = asClampedInt(req.body.order_index, 0, 10000);
    if (oi !== null) q.order_index = oi;
  }
  if (req.body?.active !== undefined) {
    const act = asFlag(req.body.active);
    if (act !== null) q.active = act;
  }

  persistStore();
  res.json({ success: true });
});

app.delete('/api/admin/questions/:id', requireAdmin, (req: AuthenticatedRequest, res) => {
  const id = parsePositiveId(req.params.id);
  if (!id) return res.status(400).json({ error: 'شناسه سوال نامعتبر است.' });

  store.questions = store.questions.filter((q) => q.id !== id);
  store.competition_answers = store.competition_answers.filter((a) => a.question_id !== id);
  addAuditLog('DELETE_QUESTION', `حذف سوال شماره ${id} توسط ${req.admin!.username}`);
  res.json({ success: true });
});

// Bulk / All Delete Questions (Protected)
app.post('/api/admin/questions/bulk-delete', requireAdmin, (req: AuthenticatedRequest, res) => {
  const deleteAll = req.body?.all === true;
  if (deleteAll) {
    const removed = store.questions.length;
    store.questions = [];
    store.competition_answers = [];
    addAuditLog('DELETE_QUESTIONS_ALL', `حذف کلی ${removed} سوال توسط ${req.admin!.username}`);
    return res.json({ success: true, deleted: removed });
  }

  const ids = parseIdList(req.body?.ids);
  if (!ids || ids.length === 0) {
    return res.status(400).json({ error: 'هیچ سوالی برای حذف انتخاب نشده است.' });
  }
  const idSet = new Set(ids);
  const before = store.questions.length;
  store.questions = store.questions.filter((q) => !idSet.has(q.id));
  store.competition_answers = store.competition_answers.filter((a) => !idSet.has(a.question_id));
  const deleted = before - store.questions.length;
  addAuditLog('DELETE_QUESTIONS_BULK', `حذف انتخابی ${deleted} سوال توسط ${req.admin!.username}`);
  res.json({ success: true, deleted });
});

// Competition Auth (issues a per-session access_token so sessions cannot be tampered with)
app.post('/api/competition/auth', competitionAuthLimiter, (req, res) => {
  const trimmed = asTrimmedString(req.body?.query, 64);
  if (!trimmed) {
    return res.status(400).json({ error: 'لطفاً شماره موبایل، کد ملی یا توکن بلیت را وارد کنید.' });
  }

  const registrant = store.registrants.find(
    (r) => r.mobile === trimmed || r.national_id === trimmed || r.token === trimmed
  );

  if (!registrant) {
    return res.status(404).json({ error: 'کاربری با این مشخصات یافت نشد. لطفاً ابتدا ثبت‌نام کنید.' });
  }

  let session = store.competition_sessions.find((s) => s.registrant_id === registrant.id);
  if (!session) {
    session = {
      id: seq.competition_sessions++,
      registrant_id: registrant.id,
      started_at: nowIso(),
      finished_at: null,
      score: 0,
      correct_count: 0,
      incorrect_count: 0,
      status: 'waiting',
      access_token: crypto.randomBytes(24).toString('hex')
    };
    store.competition_sessions.push(session);
    persistStore();
  } else if (!session.access_token) {
    session.access_token = crypto.randomBytes(24).toString('hex');
    persistStore();
  }

  res.json({
    success: true,
    registrant: {
      id: registrant.id,
      first_name: registrant.first_name,
      last_name: registrant.last_name,
      organization: registrant.organization
    },
    session: {
      id: session.id,
      registrant_id: session.registrant_id,
      started_at: session.started_at,
      finished_at: session.finished_at,
      score: session.score,
      correct_count: session.correct_count,
      incorrect_count: session.incorrect_count,
      status: session.status
    },
    session_token: session.access_token
  });
});

// Get Competition Status & Questions (never leaks correct_answer during answering)
app.get('/api/competition/status', (req, res) => {
  const activeQuestions = getActiveQuestions();
  const isAdmin = Boolean(getAdminFromRequest(req));

  const parsedQuestions = activeQuestions.map((q) => ({
    id: q.id,
    text: q.text,
    type: q.type,
    options: safeParseOptions(q.options),
    points: q.points,
    time_limit: q.time_limit,
    order_index: q.order_index
  }));

  // Optional: identify caller's own session to report whether they already won & their saved answer on the current live question
  const headerToken = typeof req.headers['x-session-token'] === 'string' ? req.headers['x-session-token'].trim() : '';
  const callerSession = headerToken
    ? store.competition_sessions.find((s) => s.access_token && safeTimingEqualStrings(headerToken, s.access_token))
    : undefined;
  const callerHasWon = callerSession ? hasRegistrantWon(callerSession.registrant_id) : false;

  const includeLiveAnswer =
    store.settings.current_question_phase === 'review' ||
    store.settings.current_question_phase === 'drawing' ||
    store.settings.current_question_phase === 'drawn' ||
    store.settings.current_question_phase === 'finished' ||
    isAdmin;

  const liveQuestion = buildLiveQuestionPayload(includeLiveAnswer, isAdmin);
  let myCurrentAnswer: string | null = null;
  if (callerSession && liveQuestion) {
    const found = store.competition_answers.find(
      (a) => a.session_id === callerSession.id && a.question_id === liveQuestion.question.id
    );
    myCurrentAnswer = found?.selected_answer ?? null;
  }

  // Mask winner mobile and hide winner identity while wheel is still spinning
  const hideWinnerInRoll = store.settings.current_question_phase === 'drawing';
  const safeSettings = {
    ...store.settings,
    current_question_winner:
      !hideWinnerInRoll && store.settings.current_question_winner
        ? {
            ...store.settings.current_question_winner,
            mobile: isAdmin
              ? store.settings.current_question_winner.mobile
              : maskMobile(String(store.settings.current_question_winner.mobile || ''))
          }
        : null
  };

  res.json({
    settings: safeSettings,
    server_now: new Date().toISOString(),
    online_count: connectedParticipants.size,
    total_possible_score: getTotalPossibleScore(),
    questions: parsedQuestions,
    live_question: liveQuestion,
    caller_has_won: callerHasWon,
    my_current_answer: myCurrentAnswer
  });
});

// Start Competition (Admin Protected) — supports BOTH Mode 1 (timed_quiz) and Mode 2 (live_question_draw)
app.post('/api/admin/competition/start', requireAdmin, (_req, res) => {
  clearCompetitionTimers();
  const activeQuestions = getActiveQuestions();
  if (activeQuestions.length === 0) {
    return res.status(400).json({ error: 'هیچ سوال فعالی وجود ندارد. ابتدا حداقل یک سوال اضافه کنید.' });
  }

  const now = new Date();
  store.settings.competition_status = 'running';
  store.settings.competition_active = 1;
  store.settings.competition_started_at = now.toISOString();

  if (store.settings.competition_mode === 'live_question_draw') {
    store.settings.competition_ends_at = null;
    addAuditLog('START_COMPETITION', 'مسابقه سوال‌به‌سوال زنده به حالت انتظار سوال ۱ منتقل شد');
    io.emit('competition_status_changed', {
      status: 'running',
      active: 1,
      mode: 'live_question_draw',
      server_now: now.toISOString()
    });
    const livePayload = prepareLiveQuestionAtIndex(0);
    return res.json({
      success: true,
      message: 'مسابقه وارد حالت انتظار سوال ۱ شد؛ هر زمان آماده بودید روی «نمایش و شروع سوال ۱» بزنید.',
      live_question: livePayload
    });
  }

  // Mode 1: timed_quiz with full server-synced countdown
  const durationSec = Math.max(10, Number(store.settings.quiz_duration_seconds || 300));
  const endsAt = new Date(now.getTime() + durationSec * 1000);
  store.settings.competition_ends_at = endsAt.toISOString();
  store.settings.current_question_index = -1;
  store.settings.current_question_phase = 'waiting';
  store.settings.current_question_started_at = null;
  store.settings.current_question_ends_at = null;
  store.settings.current_question_winner = null;
  addAuditLog('START_COMPETITION', `مسابقه زمان‌دار (${durationSec} ثانیه) توسط ادمین آغاز شد`);
  scheduleTimedQuizEnd(endsAt.toISOString());

  io.emit('competition_status_changed', {
    status: 'running',
    active: 1,
    mode: 'timed_quiz',
    started_at: store.settings.competition_started_at,
    ends_at: store.settings.competition_ends_at,
    server_now: now.toISOString()
  });
  io.emit('settings_updated', getPublicSettings());

  res.json({
    success: true,
    message: 'مسابقه زمان‌دار آغاز شد.',
    ends_at: store.settings.competition_ends_at
  });
});

// Prepare Question in 'ready' Waiting Room (Admin Protected — does NOT reveal question or start timer yet)
app.post('/api/admin/competition/prepare-question', requireAdmin, (req, res) => {
  if (store.settings.competition_mode !== 'live_question_draw') {
    return res.status(400).json({ error: 'حالت فعلی مسابقه «سوال‌به‌سوال» نیست.' });
  }
  const activeQuestions = getActiveQuestions();
  const requestedIdx =
    req.body?.index !== undefined && Number.isSafeInteger(Number(req.body.index))
      ? Number(req.body.index)
      : store.settings.current_question_index + 1;

  if (requestedIdx >= activeQuestions.length) {
    finishCompetitionNow('تمام سوالات مسابقه توسط ادمین به پایان رسید');
    return res.json({ success: true, finished: true, message: 'تمام سوالات تمام شد و مسابقه پایان یافت.' });
  }

  store.settings.competition_status = 'running';
  store.settings.competition_active = 1;
  const livePayload = prepareLiveQuestionAtIndex(Math.max(0, requestedIdx));
  addAuditLog('PREPARE_LIVE_QUESTION', `آماده‌سازی سوال ${Math.max(0, requestedIdx) + 1} در حالت انتظار`);
  res.json({ success: true, finished: false, live_question: livePayload });
});

// Launch the currently prepared 'ready' Question (reveals question & starts timer — Admin Protected)
app.post('/api/admin/competition/launch-question', requireAdmin, (_req, res) => {
  if (store.settings.competition_mode !== 'live_question_draw') {
    return res.status(400).json({ error: 'حالت فعلی مسابقه «سوال‌به‌سوال» نیست.' });
  }
  const activeQuestions = getActiveQuestions();
  const idx = store.settings.current_question_index >= 0 ? store.settings.current_question_index : 0;
  if (idx >= activeQuestions.length) {
    finishCompetitionNow('تمام سوالات مسابقه به پایان رسید');
    return res.json({ success: true, finished: true });
  }
  store.settings.competition_status = 'running';
  store.settings.competition_active = 1;
  const livePayload = startLiveQuestionAtIndex(idx);
  addAuditLog('LAUNCH_LIVE_QUESTION', `نمایش و شروع تایمر سوال ${idx + 1}`);
  res.json({ success: true, finished: false, live_question: livePayload });
});

// Advance to Next Question's 'ready' Waiting Screen in Mode 2 (Admin Protected)
app.post('/api/admin/competition/next-question', requireAdmin, (_req, res) => {
  if (store.settings.competition_mode !== 'live_question_draw') {
    return res.status(400).json({ error: 'حالت فعلی مسابقه «سوال‌به‌سوال» نیست.' });
  }
  const activeQuestions = getActiveQuestions();
  const nextIdx = store.settings.current_question_index + 1;
  if (nextIdx >= activeQuestions.length) {
    finishCompetitionNow('تمام سوالات مسابقه توسط ادمین به پایان رسید');
    return res.json({ success: true, finished: true, message: 'تمام سوالات تمام شد و مسابقه پایان یافت.' });
  }

  store.settings.competition_status = 'running';
  store.settings.competition_active = 1;
  const livePayload = prepareLiveQuestionAtIndex(nextIdx);
  addAuditLog('NEXT_LIVE_QUESTION', `رفتن به حالت انتظار سوال ${nextIdx + 1}`);
  res.json({ success: true, finished: false, live_question: livePayload });
});

// Get Full Respondents List for a Live Question (Admin Protected — correct & incorrect)
app.get('/api/admin/competition/question/:id/respondents', requireAdmin, (req, res) => {
  const questionId = parsePositiveId(req.params.id);
  if (!questionId) {
    return res.status(400).json({ error: 'شناسه سوال نامعتبر است.' });
  }
  const allowRepeat = store.settings.allow_repeat_winners === 1;
  const list = store.competition_answers
    .filter((a) => a.question_id === questionId)
    .map((a) => {
      const session = store.competition_sessions.find((s) => s.id === a.session_id);
      const reg = session ? store.registrants.find((r) => r.id === session.registrant_id) : undefined;
      if (!session || !reg) return null;
      const hasWon = hasRegistrantWon(reg.id);
      return {
        session_id: session.id,
        registrant_id: reg.id,
        first_name: reg.first_name,
        last_name: reg.last_name,
        mobile: reg.mobile,
        organization: reg.organization || '',
        selected_answer: a.selected_answer,
        is_correct: a.is_correct,
        has_won: hasWon,
        eligible: a.is_correct === 1 && (allowRepeat || !hasWon),
        answered_at: a.answered_at
      };
    })
    .filter((item): item is NonNullable<typeof item> => item !== null)
    .sort((a, b) => b.is_correct - a.is_correct || a.answered_at.localeCompare(b.answered_at));

  res.json({
    question_id: questionId,
    stats: getCurrentQuestionStats(questionId),
    respondents: list
  });
});

// Manually Close Current Question Timer & Enter Review Phase (Admin Protected)
app.post('/api/admin/competition/close-current', requireAdmin, (_req, res) => {
  if (store.settings.competition_mode !== 'live_question_draw') {
    return res.status(400).json({ error: 'این قابلیت مخصوص حالت «سوال‌به‌سوال» است.' });
  }
  const result = closeCurrentQuestionNow('پایان دستی زمان سوال توسط ادمین');
  if (result.error) {
    return res.status(400).json({ error: result.error });
  }
  res.json({
    success: true,
    closed: result.closed,
    alreadyClosed: Boolean(result.alreadyClosed),
    live_question: result.live_question || buildLiveQuestionPayload(true, true)
  });
});

// Trigger Synchronized Draw Wheel for Current Question (Admin Protected)
app.post('/api/admin/competition/draw-current', requireAdmin, (_req, res) => {
  if (store.settings.competition_mode !== 'live_question_draw') {
    return res.status(400).json({ error: 'این قابلیت مخصوص حالت «سوال‌به‌سوال» است.' });
  }
  const result = drawCurrentQuestionNow('اجرای قرعه‌کشی توسط ادمین');
  if (result.error) {
    return res.status(400).json({ error: result.error });
  }
  res.json({
    success: true,
    rolling: Boolean((result as any).rolling),
    alreadyDrawing: Boolean((result as any).alreadyDrawing),
    alreadyDrawn: Boolean((result as any).alreadyDrawn),
    noEligible: Boolean((result as any).noEligible),
    draw_roll: (result as any).draw_roll || null,
    winner: result.winner
  });
});

function recomputeSessionTotals(sessionIds: Set<number>) {
  const qPointsMap = new Map(store.questions.map((q) => [q.id, Number(q.points || 0)]));
  for (const sid of sessionIds) {
    const session = store.competition_sessions.find((s) => s.id === sid);
    if (!session) continue;
    const ansList = store.competition_answers.filter((a) => a.session_id === sid);
    session.correct_count = ansList.filter((a) => a.is_correct === 1).length;
    session.incorrect_count = ansList.filter((a) => a.is_correct === 0).length;
    session.score = ansList.reduce(
      (acc, a) => acc + (a.is_correct === 1 ? (qPointsMap.get(a.question_id) || 0) : 0),
      0
    );
  }
}

// Retry Current Live Question: clears answers for this question and returns to 'ready' waiting room (Admin Protected)
app.post('/api/admin/competition/retry-question', requireAdmin, (req: AuthenticatedRequest, res) => {
  if (store.settings.competition_mode !== 'live_question_draw') {
    return res.status(400).json({ error: 'این قابلیت فقط در حالت سوال‌به‌سوال فعال است.' });
  }
  if (store.settings.current_question_phase === 'drawing') {
    return res.status(409).json({ error: 'گردونه قرعه‌کشی در حال چرخش است، کمی صبر کنید.' });
  }
  const activeQuestions = getActiveQuestions();
  const idx = Number(store.settings.current_question_index);
  if (idx < 0 || idx >= activeQuestions.length) {
    return res.status(400).json({ error: 'سوال فعالی برای تکرار وجود ندارد.' });
  }
  const currentQ = activeQuestions[idx];
  const affectedSessions = new Set<number>();
  store.competition_answers = store.competition_answers.filter((a) => {
    if (a.question_id === currentQ.id) {
      affectedSessions.add(a.session_id);
      return false;
    }
    return true;
  });
  recomputeSessionTotals(affectedSessions);
  store.settings.current_question_winner = null;
  addAuditLog('RETRY_LIVE_QUESTION', `تکرار سوال شماره ${idx + 1} توسط ${req.admin!.username} (${affectedSessions.size} پاسخ قبلی پاک شد)`);
  const payload = prepareLiveQuestionAtIndex(idx);
  res.json({ success: true, cleared_answers: affectedSessions.size, live_question: payload });
});

// Swap Current Live Question with another active question and enter 'ready' waiting room (Admin Protected)
app.post('/api/admin/competition/swap-question', requireAdmin, (req: AuthenticatedRequest, res) => {
  if (store.settings.competition_mode !== 'live_question_draw') {
    return res.status(400).json({ error: 'این قابلیت فقط در حالت سوال‌به‌سوال فعال است.' });
  }
  if (store.settings.current_question_phase === 'drawing') {
    return res.status(409).json({ error: 'گردونه قرعه‌کشی در حال چرخش است، کمی صبر کنید.' });
  }
  const activeQuestions = getActiveQuestions();
  const idx = Number(store.settings.current_question_index);
  if (idx < 0 || idx >= activeQuestions.length) {
    return res.status(400).json({ error: 'سوال فعالی برای تعویض وجود ندارد.' });
  }
  const targetId = parsePositiveId(req.body?.target_question_id);
  const resetAnswers = req.body?.reset_answers !== false;
  if (!targetId) {
    return res.status(400).json({ error: 'شناسه سوال جایگزین نامعتبر است.' });
  }
  const currentQ = activeQuestions[idx];
  const targetQ = store.questions.find((q) => q.id === targetId && q.active === 1);
  if (!targetQ) {
    return res.status(404).json({ error: 'سوال جایگزین یافت نشد یا غیرفعال است.' });
  }
  if (targetQ.id === currentQ.id) {
    return res.status(400).json({ error: 'سوال جایگزین نمی‌تواند همان سوال فعلی باشد.' });
  }

  // Ensure deterministic distinct order_index values before swapping
  activeQuestions.forEach((q, i) => {
    q.order_index = i + 1;
  });
  const tmpOrder = currentQ.order_index;
  currentQ.order_index = targetQ.order_index;
  targetQ.order_index = tmpOrder;

  let clearedCount = 0;
  if (resetAnswers) {
    const affectedSessions = new Set<number>();
    store.competition_answers = store.competition_answers.filter((a) => {
      if (a.question_id === targetQ.id) {
        affectedSessions.add(a.session_id);
        return false;
      }
      return true;
    });
    clearedCount = affectedSessions.size;
    recomputeSessionTotals(affectedSessions);
  }

  store.settings.current_question_winner = null;
  persistStore();
  addAuditLog(
    'SWAP_LIVE_QUESTION',
    `تعویض سوال شماره ${idx + 1} با سوال شناسه ${targetQ.id} توسط ${req.admin!.username}`
  );
  const payload = prepareLiveQuestionAtIndex(idx);
  res.json({ success: true, cleared_answers: clearedCount, live_question: payload });
});

// Reset Competition State back to waiting (Admin Protected)
app.post('/api/admin/competition/reset', requireAdmin, (_req, res) => {
  clearCompetitionTimers();
  store.settings.competition_status = 'waiting';
  store.settings.competition_started_at = null;
  store.settings.competition_ends_at = null;
  store.settings.current_question_index = -1;
  store.settings.current_question_phase = 'waiting';
  store.settings.current_question_started_at = null;
  store.settings.current_question_ends_at = null;
  store.settings.current_question_winner = null;
  addAuditLog('RESET_COMPETITION', 'وضعیت مسابقه به حالت انتظار بازگردانده شد');
  io.emit('competition_status_changed', {
    status: 'waiting',
    active: store.settings.competition_active,
    mode: store.settings.competition_mode,
    server_now: new Date().toISOString()
  });
  io.emit('settings_updated', getPublicSettings());
  res.json({ success: true, message: 'وضعیت مسابقه به حالت انتظار بازگشت.' });
});

// Finish Competition (Admin Protected)
app.post('/api/admin/competition/finish', requireAdmin, (_req, res) => {
  finishCompetitionNow('مسابقه آنلاین توسط ادمین پایان یافت');
  res.json({ success: true, message: 'مسابقه پایان یافت.' });
});

function verifySessionOwnership(req: Request, session: CompetitionSession, bodyToken?: unknown): boolean {
  if (getAdminFromRequest(req)) return true;
  if (!session.access_token) return false;
  const headerToken = typeof req.headers['x-session-token'] === 'string' ? req.headers['x-session-token'].trim() : '';
  const candidate = (typeof bodyToken === 'string' && bodyToken.trim()) || headerToken;
  if (!candidate) return false;
  return safeTimingEqualStrings(candidate, session.access_token);
}

// Submit Answer (requires session_token ownership and active competition; handles Mode 1 & Mode 2 rules)
app.post('/api/competition/answer', (req, res) => {
  const sessionIdNum = Number(req.body?.session_id);
  const questionIdNum = Number(req.body?.question_id);
  const selectedAnswer = asTrimmedString(req.body?.selected_answer, 500);

  if (!Number.isSafeInteger(sessionIdNum) || !Number.isSafeInteger(questionIdNum) || selectedAnswer === null) {
    return res.status(400).json({ error: 'اطلاعات ناقص است.' });
  }

  if (store.settings.competition_status !== 'running') {
    return res.status(400).json({ error: 'در حال حاضر مسابقه فعال نیست.' });
  }

  const session = store.competition_sessions.find((s) => s.id === sessionIdNum);
  if (!session) {
    return res.status(404).json({ error: 'نشست مسابقه یافت نشد.' });
  }

  if (!verifySessionOwnership(req, session, req.body?.session_token)) {
    return res.status(403).json({ error: 'دسترسی غیرمجاز به نشست مسابقه.' });
  }

  if (store.settings.competition_mode === 'timed_quiz') {
    if (session.status === 'finished') {
      return res.status(400).json({ error: 'این نشست مسابقه پایان یافته است.' });
    }
    if (store.settings.competition_ends_at && Date.now() > new Date(store.settings.competition_ends_at).getTime()) {
      finishCompetitionNow('زمان آزمون زمان‌دار به پایان رسید');
      return res.status(400).json({ error: 'مهلت پاسخ‌گویی به پایان رسیده است.' });
    }
  } else {
    // Mode 2: live_question_draw
    const activeQuestions = getActiveQuestions();
    const curIdx = store.settings.current_question_index;
    const curQ = activeQuestions[curIdx];
    if (!curQ || curQ.id !== questionIdNum) {
      return res.status(400).json({ error: 'این سوال در حال حاضر فعال نیست.' });
    }
    if (store.settings.current_question_phase !== 'answering') {
      return res.status(400).json({ error: 'مهلت پاسخ به این سوال به پایان رسیده است.' });
    }
    if (store.settings.allow_winners_to_answer === 0 && hasRegistrantWon(session.registrant_id)) {
      return res.status(403).json({ error: 'شما قبلاً برنده شده‌اید و طبق تنظیمات مسابقه مجاز به پاسخ در این مرحله نیستید.' });
    }
  }

  const question = store.questions.find((q) => q.id === questionIdNum && q.active === 1);
  if (!question) {
    return res.status(404).json({ error: 'سؤال یافت نشد.' });
  }

  session.status = 'in_progress';
  const isCorrect = question.correct_answer.trim() === selectedAnswer ? 1 : 0;

  const existingAnswer = store.competition_answers.find(
    (a) => a.session_id === sessionIdNum && a.question_id === questionIdNum
  );
  if (existingAnswer) {
    existingAnswer.selected_answer = selectedAnswer;
    existingAnswer.is_correct = isCorrect;
    existingAnswer.answered_at = nowIso();
  } else {
    store.competition_answers.push({
      id: seq.competition_answers++,
      session_id: sessionIdNum,
      question_id: questionIdNum,
      selected_answer: selectedAnswer,
      is_correct: isCorrect,
      answered_at: nowIso()
    });
  }

  let score = 0;
  let correctCount = 0;
  let incorrectCount = 0;
  for (const a of store.competition_answers) {
    if (a.session_id === sessionIdNum) {
      const q = store.questions.find((item) => item.id === a.question_id);
      if (q) {
        if (a.is_correct === 1) {
          score += q.points;
          correctCount += 1;
        } else {
          incorrectCount += 1;
        }
      }
    }
  }

  session.score = score;
  session.correct_count = correctCount;
  session.incorrect_count = incorrectCount;
  persistStore();

  // In Mode 2, broadcast live answer stats ONLY — never auto-pick winner before timer ends or admin closes
  if (store.settings.competition_mode === 'live_question_draw') {
    const liveStats = getCurrentQuestionStats(questionIdNum);
    io.emit('live_question_stats', {
      question_id: questionIdNum,
      stats: liveStats
    });

    // Do NOT reveal correctness before the question ends
    return res.json({ success: true, saved: true });
  }

  res.json({
    success: true,
    saved: true,
    score
  });
});

// Finish User Session (requires session_token ownership)
app.post('/api/competition/submit-session', (req, res) => {
  const sessionIdNum = Number(req.body?.session_id);
  if (!Number.isSafeInteger(sessionIdNum)) {
    return res.status(400).json({ error: 'شناسه نشست نامعتبر است.' });
  }
  const session = store.competition_sessions.find((s) => s.id === sessionIdNum);
  if (!session) return res.status(404).json({ error: 'نشست یافت نشد.' });

  if (!verifySessionOwnership(req, session, req.body?.session_token)) {
    return res.status(403).json({ error: 'دسترسی غیرمجاز به نشست مسابقه.' });
  }

  session.status = 'finished';
  session.finished_at = nowIso();
  persistStore();

  res.json({
    success: true,
    session: {
      id: session.id,
      registrant_id: session.registrant_id,
      started_at: session.started_at,
      finished_at: session.finished_at,
      score: session.score,
      correct_count: session.correct_count,
      incorrect_count: session.incorrect_count,
      status: session.status
    }
  });
});

// Get Session Result & Answers Breakdown (requires session_token OR admin auth)
app.get('/api/competition/result/:sessionId', (req, res) => {
  const sessionIdNum = parsePositiveId(req.params.sessionId);
  if (!sessionIdNum) return res.status(400).json({ error: 'شناسه نشست نامعتبر است.' });

  const session = store.competition_sessions.find((s) => s.id === sessionIdNum);
  if (!session) return res.status(404).json({ error: 'نتیجه یافت نشد.' });

  const isAdmin = Boolean(getAdminFromRequest(req));
  if (!isAdmin && !verifySessionOwnership(req, session)) {
    return res.status(403).json({ error: 'دسترسی غیرمجاز به نتیجه این آزمون.' });
  }

  const reg = store.registrants.find((r) => r.id === session.registrant_id);
  const sessionWithUser = {
    id: session.id,
    registrant_id: session.registrant_id,
    started_at: session.started_at,
    finished_at: session.finished_at,
    score: session.score,
    correct_count: session.correct_count,
    incorrect_count: session.incorrect_count,
    status: session.status,
    first_name: reg?.first_name ?? '',
    last_name: reg?.last_name ?? '',
    mobile: isAdmin ? (reg?.mobile ?? '') : maskMobile(reg?.mobile ?? '')
  };

  const answers = store.competition_answers
    .filter((a) => a.session_id === sessionIdNum)
    .map((a) => {
      const q = store.questions.find((item) => item.id === a.question_id);
      return {
        ...a,
        question_text: q?.text ?? '',
        options: q ? safeParseOptions(q.options) : [],
        correct_answer: q?.correct_answer ?? '',
        points: q?.points ?? 0
      };
    });

  const totalQuestions = getActiveQuestions().length;
  const totalPossibleScore = getTotalPossibleScore();
  const scorePercent = getSessionScorePercent(session.score);
  const eligible = isSessionEligible(session);

  res.json({
    session: {
      ...sessionWithUser,
      score_percent: scorePercent,
      total_possible_score: totalPossibleScore,
      eligible
    },
    answers,
    totalQuestions,
    answeredCount: answers.length,
    totalPossibleScore,
    scorePercent,
    eligible
  });
});

// Admin Participants List (Protected)
app.get('/api/admin/participants', requireAdmin, (_req, res) => {
  const participants = store.competition_sessions
    .map((s) => {
      const r = store.registrants.find((reg) => reg.id === s.registrant_id);
      return {
        id: s.id,
        registrant_id: s.registrant_id,
        started_at: s.started_at,
        finished_at: s.finished_at,
        score: s.score,
        correct_count: s.correct_count,
        incorrect_count: s.incorrect_count,
        status: s.status,
        first_name: r?.first_name ?? '',
        last_name: r?.last_name ?? '',
        mobile: r?.mobile ?? '',
        national_id: r?.national_id ?? ''
      };
    })
    .sort((a, b) => b.score - a.score || a.id - b.id);
  res.json(participants);
});

// Delete Single Participant Session (Protected)
app.delete('/api/admin/participants/:id', requireAdmin, (req: AuthenticatedRequest, res) => {
  const id = parsePositiveId(req.params.id);
  if (!id) return res.status(400).json({ error: 'شناسه شرکت‌کننده نامعتبر است.' });

  const before = store.competition_sessions.length;
  store.competition_sessions = store.competition_sessions.filter((s) => s.id !== id);
  store.competition_answers = store.competition_answers.filter((a) => a.session_id !== id);
  connectedParticipants.delete(id);
  if (store.competition_sessions.length === before) {
    return res.status(404).json({ error: 'رکورد شرکت‌کننده یافت نشد.' });
  }
  addAuditLog('DELETE_PARTICIPANT', `حذف نتیجه مسابقه شماره ${id} توسط ${req.admin!.username}`);
  res.json({ success: true });
});

// Bulk / All Delete Participant Sessions (Protected)
app.post('/api/admin/participants/bulk-delete', requireAdmin, (req: AuthenticatedRequest, res) => {
  const deleteAll = req.body?.all === true;
  if (deleteAll) {
    const removed = store.competition_sessions.length;
    store.competition_sessions = [];
    store.competition_answers = [];
    connectedParticipants.clear();
    addAuditLog('DELETE_PARTICIPANTS_ALL', `حذف کلی ${removed} شرکت‌کننده مسابقه توسط ${req.admin!.username}`);
    return res.json({ success: true, deleted: removed });
  }

  const ids = parseIdList(req.body?.ids);
  if (!ids || ids.length === 0) {
    return res.status(400).json({ error: 'هیچ شرکت‌کننده‌ای برای حذف انتخاب نشده است.' });
  }
  const idSet = new Set(ids);
  const before = store.competition_sessions.length;
  store.competition_sessions = store.competition_sessions.filter((s) => !idSet.has(s.id));
  store.competition_answers = store.competition_answers.filter((a) => !idSet.has(a.session_id));
  for (const sid of idSet) connectedParticipants.delete(sid);
  const deleted = before - store.competition_sessions.length;
  addAuditLog('DELETE_PARTICIPANTS_BULK', `حذف انتخابی ${deleted} شرکت‌کننده مسابقه توسط ${req.admin!.username}`);
  res.json({ success: true, deleted });
});

// Lucky Draw APIs (Admin Protected)
app.post('/api/admin/draw/activate', requireAdmin, (req, res) => {
  const active = asFlag(req.body?.active);
  store.settings.draw_active = active !== null ? active : 0;
  persistStore();
  io.emit('draw_status_changed', { draw_active: store.settings.draw_active });
  res.json({ success: true });
});

app.get('/api/admin/draw/eligible', requireAdmin, (_req, res) => {
  const allowRepeat = store.settings.allow_repeat_winners === 1;

  const eligible = store.competition_sessions
    .filter((s) => isSessionEligible(s) && (allowRepeat || !hasRegistrantWon(s.registrant_id)))
    .map((s) => {
      const r = store.registrants.find((reg) => reg.id === s.registrant_id);
      return {
        score: s.score,
        score_percent: getSessionScorePercent(s.score),
        correct_count: s.correct_count,
        registrant_id: r?.id ?? s.registrant_id,
        first_name: r?.first_name ?? '',
        last_name: r?.last_name ?? '',
        organization: r?.organization ?? '',
        mobile: r?.mobile ?? ''
      };
    })
    .sort((a, b) => b.score - a.score);

  res.json(eligible);
});

app.get('/api/draw/status', (_req, res) => {
  res.json({
    active_roll: activeTimedDrawRoll
      ? {
          ends_at: activeTimedDrawRoll.ends_at,
          duration_ms: activeTimedDrawRoll.duration_ms,
          target_mobile: maskMobile(activeTimedDrawRoll.target_mobile)
        }
      : null,
    server_now: new Date().toISOString()
  });
});

app.post('/api/admin/draw/winner', requireAdmin, (_req, res) => {
  if (activeTimedDrawRoll || timedDrawRollHandle) {
    return res.status(409).json({ error: 'گردونه قرعه‌کشی در حال چرخش است، لطفاً کمی صبر کنید.' });
  }
  const allowRepeat = store.settings.allow_repeat_winners === 1;

  const eligible = store.competition_sessions
    .filter((s) => isSessionEligible(s) && (allowRepeat || !hasRegistrantWon(s.registrant_id)))
    .map((s) => {
      const r = store.registrants.find((reg) => reg.id === s.registrant_id);
      return r
        ? {
            score: s.score,
            score_percent: getSessionScorePercent(s.score),
            correct_count: s.correct_count,
            registrant_id: r.id,
            first_name: r.first_name,
            last_name: r.last_name,
            organization: r.organization || '',
            mobile: r.mobile
          }
        : null;
    })
    .filter((item): item is NonNullable<typeof item> => item !== null);

  if (eligible.length === 0) {
    return res.status(400).json({ error: 'هیچ فرد واجد شرایطی برای قرعه‌کشی باقی نمانده است.' });
  }

  const maxPrizes = Number(store.settings.prize_count || 0);
  if (maxPrizes > 0 && store.winners.length >= maxPrizes) {
    return res.status(400).json({ error: `سقف تعداد برندگان (${maxPrizes} نفر) تکمیل شده است.` });
  }

  const randomIndex = crypto.randomInt(0, eligible.length);
  const winner = eligible[randomIndex];
  const rankCount = store.winners.length + 1;
  const labelPrefix = (store.settings.winner_rank_label || '').trim() || 'جایزه';
  const prizeTitle = `برنده ${labelPrefix} ${rankCount}`;

  // Start synchronized 11-digit rolling wheel across all clients before revealing winner PII
  const speedSettingMs = Number(store.settings.digit_animation_speed || 1500);
  const rollDurationMs = Math.max(2800, Math.min(5500, Math.round(speedSettingMs * 2.5)));
  const now = new Date();
  const rollEndsAt = new Date(now.getTime() + rollDurationMs).toISOString();

  activeTimedDrawRoll = {
    ends_at: rollEndsAt,
    duration_ms: rollDurationMs,
    target_mobile: winner.mobile
  };

  const publicRoll = {
    ends_at: rollEndsAt,
    duration_ms: rollDurationMs,
    target_mobile: maskMobile(winner.mobile)
  };

  io.emit('draw_roll_started', {
    draw_roll: publicRoll,
    server_now: now.toISOString()
  });

  timedDrawRollHandle = setTimeout(() => {
    timedDrawRollHandle = null;
    activeTimedDrawRoll = null;

    const drawnAt = nowIso();
    store.winners.push({
      id: seq.winners++,
      registrant_id: winner.registrant_id,
      rank: rankCount,
      drawn_at: drawnAt,
      prize_title: prizeTitle
    });
    persistStore();

    addAuditLog('DRAW_WINNER', `انتخاب برنده: ${winner.first_name} ${winner.last_name} (${labelPrefix} ${rankCount})`);

    io.emit('winner_selected', {
      winner: {
        registrant_id: winner.registrant_id,
        first_name: winner.first_name,
        last_name: winner.last_name,
        organization: winner.organization,
        mobile: maskMobile(winner.mobile),
        rank: rankCount,
        prize_title: prizeTitle,
        drawn_at: drawnAt
      }
    });
    io.emit('settings_updated', getPublicSettings());
  }, rollDurationMs);

  res.json({
    success: true,
    rolling: true,
    draw_roll: publicRoll
  });
});

// Delete Single Winner (Protected, re-indexes remaining ranks)
app.delete('/api/admin/draw/winners/:id', requireAdmin, (req: AuthenticatedRequest, res) => {
  const id = parsePositiveId(req.params.id);
  if (!id) return res.status(400).json({ error: 'شناسه برنده نامعتبر است.' });

  const target = store.winners.find((w) => w.id === id);
  if (!target) return res.status(404).json({ error: 'برنده یافت نشد.' });

  store.winners = store.winners
    .filter((w) => w.id !== id)
    .sort((a, b) => a.rank - b.rank || a.id - b.id)
    .map((w, idx) => ({ ...w, rank: idx + 1 }));

  if (store.settings.current_question_winner?.registrant_id === target.registrant_id) {
    store.settings.current_question_winner = null;
  }
  addAuditLog('DELETE_WINNER', `حذف برنده شماره ${id} توسط ${req.admin!.username}`);
  io.emit('settings_updated', getPublicSettings());
  res.json({ success: true });
});

// Bulk / All Delete Winners (Protected)
app.post('/api/admin/draw/winners/bulk-delete', requireAdmin, (req: AuthenticatedRequest, res) => {
  const deleteAll = req.body?.all === true;
  if (deleteAll) {
    const removed = store.winners.length;
    store.winners = [];
    store.settings.current_question_winner = null;
    addAuditLog('DELETE_WINNERS_ALL', `حذف کلی ${removed} برنده توسط ${req.admin!.username}`);
    io.emit('settings_updated', getPublicSettings());
    return res.json({ success: true, deleted: removed });
  }

  const ids = parseIdList(req.body?.ids);
  if (!ids || ids.length === 0) {
    return res.status(400).json({ error: 'هیچ برنده‌ای برای حذف انتخاب نشده است.' });
  }
  const idSet = new Set(ids);
  const removedRegIds = new Set(store.winners.filter((w) => idSet.has(w.id)).map((w) => w.registrant_id));
  const before = store.winners.length;
  store.winners = store.winners
    .filter((w) => !idSet.has(w.id))
    .sort((a, b) => a.rank - b.rank || a.id - b.id)
    .map((w, idx) => ({ ...w, rank: idx + 1 }));
  const deleted = before - store.winners.length;

  if (store.settings.current_question_winner && removedRegIds.has(store.settings.current_question_winner.registrant_id)) {
    store.settings.current_question_winner = null;
  }
  addAuditLog('DELETE_WINNERS_BULK', `حذف انتخابی ${deleted} برنده توسط ${req.admin!.username}`);
  io.emit('settings_updated', getPublicSettings());
  res.json({ success: true, deleted });
});

// Public winners list (masks mobile numbers and omits national_id unless requester is an authenticated admin)
app.get('/api/draw/winners', (req, res) => {
  const isAdmin = Boolean(getAdminFromRequest(req));
  const qNumMap = getQuestionNumberMap();
  const winners = [...store.winners]
    .sort((a, b) => a.rank - b.rank)
    .map((w) => {
      const r = store.registrants.find((reg) => reg.id === w.registrant_id);
      const qNum = w.question_id ? (qNumMap.get(w.question_id) ?? null) : null;
      return {
        ...w,
        question_number: qNum,
        first_name: r?.first_name ?? '',
        last_name: r?.last_name ?? '',
        organization: r?.organization ?? '',
        mobile: isAdmin ? (r?.mobile ?? '') : maskMobile(r?.mobile ?? ''),
        ...(isAdmin ? { national_id: r?.national_id ?? '' } : {})
      };
    });
  res.json(winners);
});

const MAX_BULK_ROWS = 5000;

function normalizeIranDigitsServer(raw: unknown): string {
  return String(raw ?? '')
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660));
}

function normalizeImportDateServer(raw: unknown): string {
  const s = normalizeIranDigitsServer(raw).trim();
  if (!s) return nowIso();

  if (/^\d{4,5}(\.\d+)?$/.test(s)) {
    const serial = Number(s);
    if (serial > 30000 && serial < 70000) {
      const d = new Date(Math.round((serial - 25569) * 86400 * 1000));
      if (!Number.isNaN(d.getTime())) return d.toISOString();
    }
  }
  if (/^\d{4}-\d{2}-\d{2}T/.test(s)) {
    const d = new Date(s);
    if (!Number.isNaN(d.getTime())) return d.toISOString();
  }
  const ymd = s.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})(?:[ T](\d{1,2}):(\d{1,2})(?::(\d{1,2}))?)?/);
  if (ymd) {
    const [, y, mo, da, hh = '0', mm = '0', ss = '0'] = ymd;
    const d = new Date(Number(y), Number(mo) - 1, Number(da), Number(hh), Number(mm), Number(ss));
    if (!Number.isNaN(d.getTime())) return d.toISOString();
  }
  const slash = s.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})(?:[ T](\d{1,2}):(\d{1,2})(?::(\d{1,2}))?)?/);
  if (slash) {
    const [, aStr, bStr, yStr, hh = '0', mm = '0', ss = '0'] = slash;
    const a = Number(aStr);
    const b = Number(bStr);
    const month = a > 12 ? b : a;
    const day = a > 12 ? a : b;
    const d = new Date(Number(yStr), month - 1, day, Number(hh), Number(mm), Number(ss));
    if (!Number.isNaN(d.getTime())) return d.toISOString();
  }
  const parsed = Date.parse(s);
  if (!Number.isNaN(parsed)) return new Date(parsed).toISOString();
  return s;
}

function parsePresenceFlagServer(raw: unknown): number {
  if (typeof raw === 'number') return raw === 1 ? 1 : 0;
  if (typeof raw === 'boolean') return raw ? 1 : 0;
  const norm = normalizeIranDigitsServer(raw)
    .replace(/[\u200c\u200d\u200e\u200f]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
  if (['1', 'true', 'yes', 'حاضر', 'حاضر در سالن', 'فعال', 'بله', 'checked', 'present', 'ok'].includes(norm)) return 1;
  return 0;
}

function normalizeRegistrantImportRow(rawRow: any) {
  const r = sanitizePlainObject<Record<string, any>>(rawRow);
  const first_name = asTrimmedString(r.first_name, 80) || '';
  const last_name = asTrimmedString(r.last_name, 80) || '';
  const mobileRaw = normalizeIranDigitsServer(r.mobile).trim();
  const mobileExpanded = /^\d+(\.\d+)?e\+\d+$/i.test(mobileRaw)
    ? Math.round(Number(mobileRaw)).toFixed(0)
    : mobileRaw;
  const mobileDigits = mobileExpanded.replace(/\D/g, '');
  const mobile = /^9\d{9}$/.test(mobileDigits)
    ? `0${mobileDigits}`
    : /^989\d{9}$/.test(mobileDigits)
      ? `0${mobileDigits.slice(2)}`
      : /^00989\d{9}$/.test(mobileDigits)
        ? `0${mobileDigits.slice(4)}`
        : mobileDigits;

  const natRaw = normalizeIranDigitsServer(r.national_id).trim();
  const natExpanded = /^\d+(\.\d+)?e\+\d+$/i.test(natRaw)
    ? Math.round(Number(natRaw)).toFixed(0)
    : natRaw;
  const natDigits = natExpanded.replace(/\D/g, '');
  const national_id = natDigits.length > 0 && natDigits.length < 10 ? natDigits.padStart(10, '0') : natDigits;

  const organization = asTrimmedString(r.organization, 160) || '';
  const tokenRaw = asTrimmedString(r.token, 64) || '';
  const token = /^[a-f0-9]{16,64}$/i.test(tokenRaw) ? tokenRaw : '';
  const registered_at = normalizeImportDateServer(r.registered_at);
  const present = parsePresenceFlagServer(r.present);
  const source_id = asTrimmedString(r.source_id, 40) || '';

  return { source_id, first_name, last_name, mobile, national_id, organization, token, registered_at, present };
}

function findMatchingRegistrant(mobile: string, national_id: string): { existing: Registrant; match_by: 'mobile' | 'national_id' | 'both' } | null {
  const byMobile = store.registrants.find((item) => normalizeIranDigitsServer(item.mobile) === mobile);
  const byNat = national_id
    ? store.registrants.find((item) => normalizeIranDigitsServer(item.national_id) === national_id)
    : undefined;

  if (byMobile && byNat && byMobile.id === byNat.id) {
    return { existing: byMobile, match_by: 'both' };
  }
  if (byMobile) return { existing: byMobile, match_by: 'mobile' };
  if (byNat) return { existing: byNat, match_by: 'national_id' };
  return null;
}

// Preview Bulk Import Registrants & Detect Duplicates (Admin Protected)
app.post('/api/admin/registrants/import/preview', requireAdmin, (req: AuthenticatedRequest, res) => {
  const rows = Array.isArray(req.body?.rows) ? req.body.rows.slice(0, MAX_BULK_ROWS) : null;
  if (!rows || rows.length === 0) {
    return res.status(400).json({ error: 'هیچ ردیفی برای بررسی ارسال نشده است.' });
  }

  const new_rows: any[] = [];
  const duplicates: any[] = [];
  const in_file_duplicates: any[] = [];
  const invalid_rows: any[] = [];

  const seenMobiles = new Set<string>();
  const seenNids = new Set<string>();

  rows.forEach((rawRow: any, idx: number) => {
    const clean = normalizeRegistrantImportRow(rawRow);
    const row_key = String(idx);
    const row_number = idx + 2;

    if (!clean.first_name || !clean.last_name || !clean.mobile) {
      invalid_rows.push({
        row_key,
        row_number,
        incoming: clean,
        reason: 'نام، نام خانوادگی یا شماره موبایل ناقص است.'
      });
      return;
    }
    if (!isValidMobile(clean.mobile)) {
      invalid_rows.push({
        row_key,
        row_number,
        incoming: clean,
        reason: `شماره موبایل نامعتبر است (${clean.mobile}).`
      });
      return;
    }
    if (clean.national_id && !/^\d{10}$/.test(clean.national_id)) {
      invalid_rows.push({
        row_key,
        row_number,
        incoming: clean,
        reason: `کد ملی باید ۱۰ رقم باشد (مقدار فایل: ${clean.national_id}).`
      });
      return;
    }

    const match = findMatchingRegistrant(clean.mobile, clean.national_id);
    if (match) {
      const ex = match.existing;
      const differences: string[] = [];
      if (ex.first_name !== clean.first_name) differences.push('first_name');
      if (ex.last_name !== clean.last_name) differences.push('last_name');
      if (ex.mobile !== clean.mobile) differences.push('mobile');
      if ((ex.national_id || '') !== (clean.national_id || '')) differences.push('national_id');
      if ((ex.organization || '') !== (clean.organization || '')) differences.push('organization');
      if (ex.present !== clean.present) differences.push('present');

      duplicates.push({
        row_key,
        row_number,
        match_by: match.match_by,
        differences,
        existing: {
          id: ex.id,
          first_name: ex.first_name,
          last_name: ex.last_name,
          mobile: ex.mobile,
          national_id: ex.national_id,
          organization: ex.organization,
          token: ex.token,
          registered_at: ex.registered_at,
          present: ex.present
        },
        incoming: clean
      });
      return;
    }

    const dupInFile = seenMobiles.has(clean.mobile) || (clean.national_id !== '' && seenNids.has(clean.national_id));
    if (dupInFile) {
      in_file_duplicates.push({
        row_key,
        row_number,
        incoming: clean,
        reason: 'این موبایل یا کد ملی در ردیف قبلی همین فایل تکرار شده است.'
      });
      return;
    }

    seenMobiles.add(clean.mobile);
    if (clean.national_id) seenNids.add(clean.national_id);
    new_rows.push({
      row_key,
      row_number,
      incoming: clean
    });
  });

  res.json({
    success: true,
    total_rows: rows.length,
    new_rows,
    duplicates,
    in_file_duplicates,
    invalid_rows
  });
});

// Bulk Import Registrants — Incremental Merge with Auto IDs & Duplicate Resolution (Admin Protected)
app.post('/api/admin/registrants/import', requireAdmin, (req: AuthenticatedRequest, res) => {
  const rows = Array.isArray(req.body?.rows) ? req.body.rows.slice(0, MAX_BULK_ROWS) : null;
  if (!rows || rows.length === 0) {
    return res.status(400).json({ error: 'هیچ ردیفی برای ایمپورت ارسال نشده است.' });
  }

  const resolutionsRaw = sanitizePlainObject<Record<string, any>>(req.body?.resolutions || {});
  const defaultActionRaw = req.body?.default_duplicate_action;
  const defaultAction: 'keep_existing' | 'use_new' | 'smart_merge' =
    defaultActionRaw === 'keep_existing' || defaultActionRaw === 'use_new' || defaultActionRaw === 'smart_merge'
      ? defaultActionRaw
      : 'smart_merge';

  let added = 0;
  let updated = 0;
  let merged = 0;
  let kept_existing = 0;
  let skipped = 0;
  const errors: string[] = [];
  const seenMobilesInFile = new Set<string>();
  const seenNidsInFile = new Set<string>();
  const insertedThisBatchIds = new Set<number>();

  rows.forEach((rawRow: any, idx: number) => {
    const clean = normalizeRegistrantImportRow(rawRow);
    const row_key = String(idx);

    if (!clean.first_name || !clean.last_name || !clean.mobile) {
      skipped++;
      if (errors.length < 5) errors.push(`ردیف ${idx + 2}: نام، نام خانوادگی یا شماره موبایل ناقص است.`);
      return;
    }

    if (!isValidMobile(clean.mobile)) {
      skipped++;
      if (errors.length < 5) errors.push(`ردیف ${idx + 2}: شماره موبایل نامعتبر است (${clean.mobile}).`);
      return;
    }

    if (clean.national_id && !/^\d{10}$/.test(clean.national_id)) {
      skipped++;
      if (errors.length < 5) errors.push(`ردیف ${idx + 2}: کد ملی نامعتبر است.`);
      return;
    }

    const match = findMatchingRegistrant(clean.mobile, clean.national_id);
    if (match) {
      // Match came from an earlier row in this same upload -> treat as in-file duplicate (skip)
      if (insertedThisBatchIds.has(match.existing.id)) {
        skipped++;
        return;
      }

      const existing = match.existing;
      const chosenRaw = resolutionsRaw[row_key];
      const action: 'keep_existing' | 'use_new' | 'smart_merge' =
        chosenRaw === 'keep_existing' || chosenRaw === 'use_new' || chosenRaw === 'smart_merge'
          ? chosenRaw
          : defaultAction;

      if (action === 'keep_existing') {
        kept_existing++;
        return;
      }

      if (action === 'use_new') {
        existing.first_name = clean.first_name;
        existing.last_name = clean.last_name;
        existing.mobile = clean.mobile;
        if (clean.national_id) existing.national_id = clean.national_id;
        existing.organization = clean.organization;
        existing.registered_at = clean.registered_at || existing.registered_at;
        existing.present = clean.present;
        if (clean.present === 1 && !existing.checked_in_at) {
          existing.checked_in_at = clean.registered_at || nowIso();
          existing.checked_in_by = req.admin?.username || 'import';
          existing.checkin_source = existing.checkin_source || 'registered';
        }
        updated++;
        return;
      }

      // smart_merge: keep existing ID/token, fill missing info, preserve present=1 if either is 1
      if (!existing.first_name && clean.first_name) existing.first_name = clean.first_name;
      if (!existing.last_name && clean.last_name) existing.last_name = clean.last_name;
      if (!existing.organization && clean.organization) existing.organization = clean.organization;
      if (!existing.national_id && clean.national_id) existing.national_id = clean.national_id;
      if (clean.present === 1 && existing.present !== 1) {
        existing.present = 1;
        existing.checked_in_at = existing.checked_in_at || nowIso();
        existing.checked_in_by = req.admin?.username || 'import';
        existing.checkin_source = existing.checkin_source || 'registered';
      }
      merged++;
      return;
    }

    if (seenMobilesInFile.has(clean.mobile) || (clean.national_id !== '' && seenNidsInFile.has(clean.national_id))) {
      skipped++;
      return;
    }

    const uniqueToken = clean.token && !store.registrants.some((x) => x.token === clean.token)
      ? clean.token
      : crypto.randomBytes(16).toString('hex');

    const newId = seq.registrants++;
    store.registrants.push({
      id: newId,
      first_name: clean.first_name,
      last_name: clean.last_name,
      mobile: clean.mobile,
      national_id: clean.national_id || '',
      organization: clean.organization,
      token: uniqueToken,
      registered_at: clean.registered_at || nowIso(),
      present: clean.present,
      checked_in_at: clean.present === 1 ? (clean.registered_at || nowIso()) : null,
      checked_in_by: clean.present === 1 ? (req.admin?.username || 'import') : null,
      checkin_source: clean.present === 1 ? 'registered' : null
    });
    insertedThisBatchIds.add(newId);
    seenMobilesInFile.add(clean.mobile);
    if (clean.national_id) seenNidsInFile.add(clean.national_id);
    added++;
  });

  if (added > 0 || updated > 0 || merged > 0) {
    addAuditLog(
      'IMPORT_REGISTRANTS',
      `ایمپورت ثبت‌نام‌ها توسط ${req.admin!.username}: ${added} جدید، ${updated} جایگزین، ${merged} ادغام هوشمند، ${kept_existing} حفظ قبلی، ${skipped} رد شده`
    );
    io.emit('attendance_updated', buildAttendanceSummary());
  }

  res.json({ success: true, added, updated: updated + merged, replaced: updated, merged, kept_existing, skipped, errors });
});

// Bulk Import Questions (Admin Protected)
app.post('/api/admin/questions/import', requireAdmin, (req: AuthenticatedRequest, res) => {
  const rows = Array.isArray(req.body?.rows) ? req.body.rows.slice(0, MAX_BULK_ROWS) : null;
  if (!rows || rows.length === 0) {
    return res.status(400).json({ error: 'هیچ سوالی برای ایمپورت ارسال نشده است.' });
  }

  let added = 0;
  let updated = 0;
  let skipped = 0;
  const errors: string[] = [];

  rows.forEach((rawRow: any, idx: number) => {
    const r = sanitizePlainObject<Record<string, any>>(rawRow);
    const text = asTrimmedString(r.text, 1000);
    const type = r.type === 'true_false' ? 'true_false' : 'multiple_choice';
    const rawOpts = Array.isArray(r.options)
      ? r.options.filter((o: any): o is string => typeof o === 'string').map((o: string) => o.trim().slice(0, 300)).filter(Boolean)
      : safeParseOptions(r.options);
    const options = type === 'true_false' && rawOpts.length < 2 ? ['صحیح', 'غلط'] : rawOpts.slice(0, 10);
    const correct_answer = asTrimmedString(r.correct_answer, 300) || (options[0] || '');
    const points = asClampedInt(r.points, 1, 1000) ?? 10;
    const time_limit = asClampedInt(r.time_limit, 5, 600) ?? 30;
    const order_index = asClampedInt(r.order_index, 0, 10000) ?? (store.questions.length + 1);
    const active = asFlag(r.active) ?? 1;

    if (!text || options.length < 2 || !correct_answer) {
      skipped++;
      if (errors.length < 5) errors.push(`ردیف ${idx + 2}: متن سوال یا گزینه‌ها ناقص است.`);
      return;
    }

    const existing = store.questions.find((q) => q.text.trim() === text);
    if (existing) {
      existing.type = type;
      existing.options = JSON.stringify(options);
      existing.correct_answer = correct_answer;
      existing.points = points;
      existing.time_limit = time_limit;
      existing.order_index = order_index;
      existing.active = active;
      updated++;
      return;
    }

    store.questions.push({
      id: seq.questions++,
      text,
      type,
      options: JSON.stringify(options),
      correct_answer,
      points,
      time_limit,
      order_index,
      active
    });
    added++;
  });

  if (added > 0 || updated > 0) {
    addAuditLog(
      'IMPORT_QUESTIONS',
      `ایمپورت سوالات توسط ${req.admin!.username}: ${added} جدید، ${updated} بروزرسانی، ${skipped} رد شده`
    );
  }

  res.json({ success: true, added, updated, skipped, errors });
});

// Bulk Import Competition Participants / Scores (Admin Protected)
app.post('/api/admin/participants/import', requireAdmin, (req: AuthenticatedRequest, res) => {
  const rows = Array.isArray(req.body?.rows) ? req.body.rows.slice(0, MAX_BULK_ROWS) : null;
  if (!rows || rows.length === 0) {
    return res.status(400).json({ error: 'هیچ ردیفی برای ایمپورت ارسال نشده است.' });
  }

  let added = 0;
  let updated = 0;
  let skipped = 0;
  const errors: string[] = [];

  rows.forEach((rawRow: any, idx: number) => {
    const r = sanitizePlainObject<Record<string, any>>(rawRow);
    const mobileDigits = normalizeIranDigitsServer(r.mobile).replace(/\D/g, '');
    const mobile = /^9\d{9}$/.test(mobileDigits) ? `0${mobileDigits}` : mobileDigits;
    const natDigits = normalizeIranDigitsServer(r.national_id).replace(/\D/g, '');
    const national_id = natDigits.length > 0 && natDigits.length < 10 ? natDigits.padStart(10, '0') : natDigits;
    const regId = asClampedInt(r.registrant_id, 1, Number.MAX_SAFE_INTEGER);

    const registrant = store.registrants.find(
      (u) =>
        (mobile && u.mobile === mobile) ||
        (national_id && u.national_id === national_id) ||
        (regId !== null && u.id === regId)
    );

    if (!registrant) {
      skipped++;
      if (errors.length < 5) errors.push(`ردیف ${idx + 2}: ابتدا باید ثبت‌نام این کاربر (${mobile || national_id || 'نامشخص'}) ایمپورت شود.`);
      return;
    }

    const score = asClampedInt(r.score, 0, 100000) ?? 0;
    const correct_count = asClampedInt(r.correct_count, 0, 10000) ?? 0;
    const incorrect_count = asClampedInt(r.incorrect_count, 0, 10000) ?? 0;
    const status = r.status === 'finished' || r.status === 'in_progress' ? r.status : 'waiting';
    const started_at = asTrimmedString(r.started_at, 40) || nowIso();
    const finished_at = asTrimmedString(r.finished_at, 40) || (status === 'finished' ? nowIso() : null);

    const existing = store.competition_sessions.find((s) => s.registrant_id === registrant.id);
    if (existing) {
      existing.score = score;
      existing.correct_count = correct_count;
      existing.incorrect_count = incorrect_count;
      existing.status = status;
      if (finished_at) existing.finished_at = finished_at;
      if (!existing.access_token) existing.access_token = crypto.randomBytes(24).toString('hex');
      updated++;
      return;
    }

    store.competition_sessions.push({
      id: seq.competition_sessions++,
      registrant_id: registrant.id,
      started_at,
      finished_at,
      score,
      correct_count,
      incorrect_count,
      status,
      access_token: crypto.randomBytes(24).toString('hex')
    });
    added++;
  });

  if (added > 0 || updated > 0) {
    addAuditLog(
      'IMPORT_PARTICIPANTS',
      `ایمپورت شرکت‌کنندگان توسط ${req.admin!.username}: ${added} جدید، ${updated} بروزرسانی، ${skipped} رد شده`
    );
  }

  res.json({ success: true, added, updated, skipped, errors });
});

// Bulk Import Draw Winners (Admin Protected)
app.post('/api/admin/draw/winners/import', requireAdmin, (req: AuthenticatedRequest, res) => {
  const rows = Array.isArray(req.body?.rows) ? req.body.rows.slice(0, MAX_BULK_ROWS) : null;
  if (!rows || rows.length === 0) {
    return res.status(400).json({ error: 'هیچ برنده‌ای برای ایمپورت ارسال نشده است.' });
  }

  let added = 0;
  let skipped = 0;
  const errors: string[] = [];

  rows.forEach((rawRow: any, idx: number) => {
    const r = sanitizePlainObject<Record<string, any>>(rawRow);
    const mobileDigits = normalizeIranDigitsServer(r.mobile).replace(/\D/g, '');
    const mobile = /^9\d{9}$/.test(mobileDigits) ? `0${mobileDigits}` : mobileDigits;
    const natDigits = normalizeIranDigitsServer(r.national_id).replace(/\D/g, '');
    const national_id = natDigits.length > 0 && natDigits.length < 10 ? natDigits.padStart(10, '0') : natDigits;
    const regId = asClampedInt(r.registrant_id, 1, Number.MAX_SAFE_INTEGER);

    const registrant = store.registrants.find(
      (u) =>
        (mobile && u.mobile === mobile) ||
        (national_id && u.national_id === national_id) ||
        (regId !== null && u.id === regId)
    );

    if (!registrant) {
      skipped++;
      if (errors.length < 5) errors.push(`ردیف ${idx + 2}: کاربر (${mobile || national_id || 'نامشخص'}) در ثبت‌نام‌ها یافت نشد.`);
      return;
    }

    if (store.winners.some((w) => w.registrant_id === registrant.id)) {
      skipped++;
      return;
    }

    const rank = asClampedInt(r.rank, 1, 10000) ?? (store.winners.length + 1);
    const prize_title = asTrimmedString(r.prize_title, 200) || `برنده جایزه شماره ${rank} هفته امنیت سایبری`;
    const drawn_at = asTrimmedString(r.drawn_at, 40) || nowIso();

    store.winners.push({
      id: seq.winners++,
      registrant_id: registrant.id,
      rank,
      drawn_at,
      prize_title
    });
    added++;
  });

  if (added > 0) {
    addAuditLog(
      'IMPORT_WINNERS',
      `ایمپورت برندگان توسط ${req.admin!.username}: ${added} جدید، ${skipped} رد شده`
    );
  }

  res.json({ success: true, added, skipped, errors });
});

// Comprehensive Reports & Analytics API (Admin Protected)
app.get('/api/admin/reports/overview', requireAdmin, (_req, res) => {
  const allowRepeat = store.settings.allow_repeat_winners === 1;
  const orderedQuestions = [...store.questions].sort((a, b) => a.order_index - b.order_index || a.id - b.id);
  const qNumMap = new Map<number, number>();
  const qMap = new Map<number, Question>();
  orderedQuestions.forEach((q, idx) => {
    qNumMap.set(q.id, idx + 1);
    qMap.set(q.id, q);
  });

  const regMap = new Map<number, Registrant>();
  for (const r of store.registrants) {
    regMap.set(r.id, r);
  }

  const sessionMap = new Map<number, CompetitionSession>();
  for (const s of store.competition_sessions) {
    sessionMap.set(s.id, s);
  }

  const enrichedWinners = [...store.winners]
    .sort((a, b) => a.rank - b.rank)
    .map((w) => {
      const r = regMap.get(w.registrant_id);
      return {
        ...w,
        question_number: w.question_id ? (qNumMap.get(w.question_id) ?? null) : null,
        first_name: r?.first_name ?? '',
        last_name: r?.last_name ?? '',
        organization: r?.organization ?? '',
        mobile: r?.mobile ?? '',
        national_id: r?.national_id ?? ''
      };
    });

  const winnersByRegistrant = new Map<number, typeof enrichedWinners>();
  const winnerByQuestion = new Map<number, (typeof enrichedWinners)[number]>();
  for (const w of enrichedWinners) {
    const arr = winnersByRegistrant.get(w.registrant_id) || [];
    arr.push(w);
    winnersByRegistrant.set(w.registrant_id, arr);
    if (w.question_id && !winnerByQuestion.has(w.question_id)) {
      winnerByQuestion.set(w.question_id, w);
    }
  }

  let totalCorrectAll = 0;
  let totalWrongAll = 0;

  const questionSummaries = orderedQuestions.map((q, idx) => {
    const qNumber = idx + 1;
    const qWinner = winnerByQuestion.get(q.id) || null;
    const qAnswers = store.competition_answers.filter((a) => a.question_id === q.id);

    const respondents = qAnswers
      .map((a) => {
        const session = sessionMap.get(a.session_id);
        const reg = session ? regMap.get(session.registrant_id) : undefined;
        if (!session || !reg) return null;
        const hasWon = (winnersByRegistrant.get(reg.id)?.length || 0) > 0;
        const isQuestionWinner = Boolean(qWinner && qWinner.registrant_id === reg.id);
        return {
          session_id: session.id,
          registrant_id: reg.id,
          first_name: reg.first_name,
          last_name: reg.last_name,
          mobile: reg.mobile,
          national_id: reg.national_id,
          organization: reg.organization || '',
          selected_answer: a.selected_answer,
          is_correct: a.is_correct,
          has_won: hasWon,
          is_question_winner: isQuestionWinner,
          eligible: a.is_correct === 1 && (allowRepeat || !hasWon || isQuestionWinner),
          answered_at: a.answered_at
        };
      })
      .filter((item): item is NonNullable<typeof item> => item !== null)
      .sort(
        (a, b) =>
          Number(b.is_question_winner) - Number(a.is_question_winner) ||
          b.is_correct - a.is_correct ||
          a.answered_at.localeCompare(b.answered_at)
      );

    const totalAnswered = respondents.length;
    const correctCount = respondents.filter((r) => r.is_correct === 1).length;
    const wrongCount = totalAnswered - correctCount;
    const eligibleCount = respondents.filter((r) => r.is_correct === 1 && (allowRepeat || !r.has_won)).length;
    const accuracyPercent = totalAnswered > 0 ? Math.round((correctCount / totalAnswered) * 100) : 0;

    totalCorrectAll += correctCount;
    totalWrongAll += wrongCount;

    return {
      id: q.id,
      number: qNumber,
      text: q.text,
      type: q.type,
      options: safeParseOptions(q.options),
      correct_answer: q.correct_answer,
      points: q.points,
      time_limit: q.time_limit,
      active: q.active,
      total_answered: totalAnswered,
      correct_count: correctCount,
      wrong_count: wrongCount,
      accuracy_percent: accuracyPercent,
      eligible_count: eligibleCount,
      winner: qWinner,
      respondents
    };
  });

  // Aggregate unique participants who answered at least 1 question (or have a session)
  const answersBySession = new Map<number, CompetitionAnswer[]>();
  for (const a of store.competition_answers) {
    const arr = answersBySession.get(a.session_id) || [];
    arr.push(a);
    answersBySession.set(a.session_id, arr);
  }

  const participantsByReg = new Map<
    number,
    {
      registrant_id: number;
      session_id: number;
      first_name: string;
      last_name: string;
      mobile: string;
      national_id: string;
      organization: string;
      total_answered: number;
      correct_count: number;
      wrong_count: number;
      score: number;
      accuracy_percent: number;
      has_won: boolean;
      won_prizes: string[];
      status: string;
      answers: {
        question_id: number;
        question_number: number;
        question_text: string;
        selected_answer: string;
        correct_answer: string;
        is_correct: number;
        points: number;
        answered_at: string;
      }[];
    }
  >();

  for (const s of store.competition_sessions) {
    const reg = regMap.get(s.registrant_id);
    if (!reg) continue;
    const sAnswers = answersBySession.get(s.id) || [];
    const existing = participantsByReg.get(reg.id);
    const wonList = winnersByRegistrant.get(reg.id) || [];

    const mappedAnswers = sAnswers
      .map((a) => {
        const q = qMap.get(a.question_id);
        return {
          question_id: a.question_id,
          question_number: qNumMap.get(a.question_id) ?? 0,
          question_text: q?.text ?? `سوال #${a.question_id}`,
          selected_answer: a.selected_answer,
          correct_answer: q?.correct_answer ?? '',
          is_correct: a.is_correct,
          points: a.is_correct === 1 ? Number(q?.points || 0) : 0,
          answered_at: a.answered_at
        };
      })
      .sort((a, b) => a.question_number - b.question_number || a.answered_at.localeCompare(b.answered_at));

    if (!existing) {
      const totalAns = mappedAnswers.length;
      const correctC = mappedAnswers.filter((a) => a.is_correct === 1).length;
      const wrongC = totalAns - correctC;
      const score = mappedAnswers.reduce((acc, a) => acc + Number(a.points || 0), 0);
      participantsByReg.set(reg.id, {
        registrant_id: reg.id,
        session_id: s.id,
        first_name: reg.first_name,
        last_name: reg.last_name,
        mobile: reg.mobile,
        national_id: reg.national_id,
        organization: reg.organization || '',
        total_answered: totalAns,
        correct_count: correctC,
        wrong_count: wrongC,
        score,
        accuracy_percent: totalAns > 0 ? Math.round((correctC / totalAns) * 100) : 0,
        has_won: wonList.length > 0,
        won_prizes: wonList.map((w) => w.prize_title),
        status: s.status,
        answers: mappedAnswers
      });
    } else {
      // Merge multiple sessions for the same registrant cleanly (latest answer per question wins)
      const byQ = new Map(existing.answers.map((item) => [item.question_id, item]));
      for (const ma of mappedAnswers) {
        byQ.set(ma.question_id, ma);
      }
      const merged = [...byQ.values()].sort(
        (a, b) => a.question_number - b.question_number || a.answered_at.localeCompare(b.answered_at)
      );
      existing.answers = merged;
      existing.total_answered = merged.length;
      existing.correct_count = merged.filter((a) => a.is_correct === 1).length;
      existing.wrong_count = existing.total_answered - existing.correct_count;
      existing.score = merged.reduce((acc, a) => acc + Number(a.points || 0), 0);
      existing.accuracy_percent =
        existing.total_answered > 0 ? Math.round((existing.correct_count / existing.total_answered) * 100) : 0;
    }
  }

  const participants = [...participantsByReg.values()].sort(
    (a, b) =>
      b.correct_count - a.correct_count ||
      b.score - a.score ||
      b.total_answered - a.total_answered ||
      a.last_name.localeCompare(b.last_name, 'fa')
  );

  // Organization participation stats
  const orgMap = new Map<
    string,
    {
      name: string;
      total_registrants: number;
      total_participants: number;
      total_answers: number;
      total_correct: number;
      total_wrong: number;
    }
  >();

  for (const r of store.registrants) {
    const orgName = (r.organization || '').trim() || 'ثبت‌نام آزاد / بدون سازمان';
    const cur = orgMap.get(orgName) || {
      name: orgName,
      total_registrants: 0,
      total_participants: 0,
      total_answers: 0,
      total_correct: 0,
      total_wrong: 0
    };
    cur.total_registrants += 1;
    orgMap.set(orgName, cur);
  }
  for (const p of participants) {
    const orgName = (p.organization || '').trim() || 'ثبت‌نام آزاد / بدون سازمان';
    const cur = orgMap.get(orgName) || {
      name: orgName,
      total_registrants: 0,
      total_participants: 0,
      total_answers: 0,
      total_correct: 0,
      total_wrong: 0
    };
    if (p.total_answered > 0) cur.total_participants += 1;
    cur.total_answers += p.total_answered;
    cur.total_correct += p.correct_count;
    cur.total_wrong += p.wrong_count;
    orgMap.set(orgName, cur);
  }

  const organizations = [...orgMap.values()]
    .sort((a, b) => b.total_answers - a.total_answers || b.total_participants - a.total_participants || b.total_registrants - a.total_registrants)
    .slice(0, 12);

  const totalAnswersAll = totalCorrectAll + totalWrongAll;
  const activeParticipantCount = participants.filter((p) => p.total_answered > 0).length;

  res.json({
    summary: {
      total_registrants: store.registrants.length,
      total_participants: activeParticipantCount,
      total_answers: totalAnswersAll,
      total_correct: totalCorrectAll,
      total_wrong: totalWrongAll,
      accuracy_percent: totalAnswersAll > 0 ? Math.round((totalCorrectAll / totalAnswersAll) * 100) : 0,
      total_questions: orderedQuestions.length,
      total_winners: enrichedWinners.length,
      completion_rate:
        store.registrants.length > 0 ? Math.round((activeParticipantCount / store.registrants.length) * 100) : 0
    },
    questions: questionSummaries,
    participants,
    organizations,
    winners: enrichedWinners
  });
});

// Bulk Import Answer Report Rows (Admin Protected)
app.post('/api/admin/reports/import-answers', requireAdmin, (req: AuthenticatedRequest, res) => {
  const rows = Array.isArray(req.body?.rows) ? req.body.rows.slice(0, MAX_BULK_ROWS) : null;
  if (!rows || rows.length === 0) {
    return res.status(400).json({ error: 'هیچ ردیفی برای ایمپورت ارسال نشده است.' });
  }

  const orderedQuestions = [...store.questions].sort((a, b) => a.order_index - b.order_index || a.id - b.id);
  let imported = 0;
  let updated = 0;
  let skipped = 0;
  const errors: string[] = [];
  const touchedSessionIds = new Set<number>();

  rows.forEach((rawRow: any, idx: number) => {
    const r = rawRow && typeof rawRow === 'object' ? rawRow : {};
    const mobile = normalizeIranDigitsServer(r.mobile ?? r['شماره موبایل'] ?? r['موبایل'] ?? '').trim();
    const nationalId = normalizeIranDigitsServer(r.national_id ?? r['کد ملی'] ?? '').trim();
    const qIdRaw = asClampedInt(r.question_id ?? r['شناسه سوال'], 1, 1000000);
    const qNumRaw = asClampedInt(r.question_number ?? r['شماره سوال'] ?? r['سوال'], 1, 10000);
    const qTextRaw = asTrimmedString(r.question_text ?? r['متن سوال'] ?? '', 500);
    const selectedAnswer = asTrimmedString(r.selected_answer ?? r['پاسخ انتخاب‌شده'] ?? r['پاسخ'] ?? '', 500);
    const answeredAt = asTrimmedString(r.answered_at ?? r['زمان پاسخ'] ?? r['تاریخ'] ?? '', 60) || nowIso();

    const registrant = store.registrants.find(
      (u) => (mobile && u.mobile === mobile) || (nationalId && u.national_id === nationalId)
    );
    if (!registrant) {
      skipped++;
      if (errors.length < 6) {
        errors.push(`ردیف ${idx + 2}: شرکت‌کننده (${mobile || nationalId || 'نامشخص'}) یافت نشد.`);
      }
      return;
    }

    const question =
      (qIdRaw !== null ? store.questions.find((q) => q.id === qIdRaw) : undefined) ||
      (qNumRaw !== null ? orderedQuestions[qNumRaw - 1] : undefined) ||
      (qTextRaw ? store.questions.find((q) => q.text.trim() === qTextRaw) : undefined);

    if (!question) {
      skipped++;
      if (errors.length < 6) {
        errors.push(`ردیف ${idx + 2}: سوال (${qIdRaw ?? qNumRaw ?? (qTextRaw || 'نامشخص')}) یافت نشد.`);
      }
      return;
    }

    if (!selectedAnswer) {
      skipped++;
      if (errors.length < 6) {
        errors.push(`ردیف ${idx + 2}: متن پاسخ خالی است.`);
      }
      return;
    }

    let session = store.competition_sessions.find((s) => s.registrant_id === registrant.id);
    if (!session) {
      session = {
        id: seq.competition_sessions++,
        registrant_id: registrant.id,
        started_at: answeredAt,
        finished_at: answeredAt,
        score: 0,
        correct_count: 0,
        incorrect_count: 0,
        status: 'finished',
        access_token: crypto.randomBytes(24).toString('hex')
      };
      store.competition_sessions.push(session);
    }

    const isCorrect = selectedAnswer.trim() === question.correct_answer.trim() ? 1 : 0;

    const existingAns = store.competition_answers.find(
      (a) => a.session_id === session!.id && a.question_id === question.id
    );
    if (existingAns) {
      existingAns.selected_answer = selectedAnswer;
      existingAns.is_correct = isCorrect;
      existingAns.answered_at = answeredAt;
      updated++;
    } else {
      store.competition_answers.push({
        id: seq.competition_answers++,
        session_id: session.id,
        question_id: question.id,
        selected_answer: selectedAnswer,
        is_correct: isCorrect,
        answered_at: answeredAt
      });
      imported++;
    }
    touchedSessionIds.add(session.id);
  });

  // Recalculate scores & counts for affected sessions
  const qPointsMap = new Map(store.questions.map((q) => [q.id, Number(q.points || 0)]));
  for (const sid of touchedSessionIds) {
    const session = store.competition_sessions.find((s) => s.id === sid);
    if (!session) continue;
    const ansList = store.competition_answers.filter((a) => a.session_id === sid);
    session.correct_count = ansList.filter((a) => a.is_correct === 1).length;
    session.incorrect_count = ansList.filter((a) => a.is_correct === 0).length;
    session.score = ansList.reduce(
      (acc, a) => acc + (a.is_correct === 1 ? (qPointsMap.get(a.question_id) || 0) : 0),
      0
    );
  }

  if (imported > 0 || updated > 0) {
    persistStore();
    addAuditLog(
      'IMPORT_REPORT_ANSWERS',
      `ایمپورت گزارش پاسخ‌ها توسط ${req.admin!.username}: ${imported} جدید، ${updated} بروزرسانی، ${skipped} رد شده`
    );
  }

  res.json({ success: true, imported, updated, skipped, errors });
});

// Event Audit Logs API (Admin Protected)
app.get('/api/admin/logs', requireAdmin, (req, res) => {
  const q = typeof req.query.q === 'string' ? req.query.q.trim().toLowerCase() : '';
  const actionFilter = typeof req.query.action === 'string' ? req.query.action.trim() : '';
  const limitRaw = Number(req.query.limit || 200);
  const limit = Number.isFinite(limitRaw) ? Math.min(Math.max(1, Math.floor(limitRaw)), 1000) : 200;

  const actionsSet = new Set<string>();
  for (const entry of store.audit_logs) {
    if (entry.action) actionsSet.add(entry.action);
  }

  let filtered = [...store.audit_logs].reverse();
  if (actionFilter && actionFilter !== 'ALL') {
    filtered = filtered.filter((entry) => entry.action === actionFilter);
  }
  if (q) {
    filtered = filtered.filter((entry) => {
      const hay = `${entry.action || ''} ${entry.details || ''} ${entry.timestamp || ''}`.toLowerCase();
      return hay.includes(q);
    });
  }

  res.json({
    logs: filtered.slice(0, limit),
    total: store.audit_logs.length,
    filteredTotal: filtered.length,
    actions: Array.from(actionsSet).sort()
  });
});

app.delete('/api/admin/logs', requireAdmin, (req: AuthenticatedRequest, res) => {
  const previousCount = store.audit_logs.length;
  store.audit_logs = [];
  seq.audit_logs = 1;
  addAuditLog('CLEAR_LOGS', `پاک‌سازی ${previousCount} رکورد لاگ توسط ${req.admin!.username}`);
  res.json({ success: true, cleared: previousCount });
});

app.post('/api/admin/logs/bulk-delete', requireAdmin, (req: AuthenticatedRequest, res) => {
  if (req.body?.all === true) {
    const previousCount = store.audit_logs.length;
    store.audit_logs = [];
    seq.audit_logs = 1;
    addAuditLog('CLEAR_LOGS', `پاک‌سازی ${previousCount} رکورد لاگ توسط ${req.admin!.username}`);
    return res.json({ success: true, deleted: previousCount });
  }
  const ids = parseIdList(req.body?.ids);
  if (!ids || ids.length === 0) {
    return res.status(400).json({ error: 'هیچ لاگی برای حذف انتخاب نشده است.' });
  }
  const idSet = new Set(ids);
  const before = store.audit_logs.length;
  store.audit_logs = store.audit_logs.filter((l) => !idSet.has(l.id));
  const deleted = before - store.audit_logs.length;
  addAuditLog('DELETE_LOGS_BULK', `حذف انتخابی ${deleted} رکورد لاگ توسط ${req.admin!.username}`);
  res.json({ success: true, deleted });
});

// Database Backup Export API (Admin Protected)
app.get('/api/admin/backup', requireAdmin, (req: AuthenticatedRequest, res) => {
  const dateTag = todayDate();
  addAuditLog('EXPORT_BACKUP', `دریافت نسخه پشتیبان توسط ${req.admin!.username}`);
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="cyber_event_backup_${dateTag}.json"`);
  res.send(JSON.stringify(buildBackupPayload(), null, 2));
});

// Database Backup Import API (Admin Protected + prototype-pollution safe)
app.post('/api/admin/backup/import', requireAdmin, (req: AuthenticatedRequest, res) => {
  try {
    const counts = applyImportedPayload(req.body);
    if (counts.adminsChanged) {
      revokeAllAdminSessions();
    }
    addAuditLog(
      'IMPORT_BACKUP',
      `بازیابی نسخه پشتیبان توسط ${req.admin!.username}: ${counts.registrants} ثبت‌نام، ${counts.questions} سوال، ${counts.winners} برنده`
    );

    io.emit('settings_updated', getPublicSettings());
    io.emit('competition_status_changed', {
      status: store.settings.competition_status,
      active: store.settings.competition_active
    });
    io.emit('draw_status_changed', {
      draw_active: store.settings.draw_active
    });
    io.emit('presentation_updated', getPublicPresentationPayload());

    const refreshedToken = counts.adminsChanged ? createAdminSession(req.admin!.username) : undefined;

    res.json({
      success: true,
      message: 'فایل پشتیبان با موفقیت بازیابی و ذخیره شد.',
      counts: {
        registrants: counts.registrants,
        questions: counts.questions,
        sessions: counts.sessions,
        winners: counts.winners
      },
      token: refreshedToken
    });
  } catch (err: any) {
    res.status(400).json({
      error: err?.message || 'خطا در بازیابی فایل پشتیبان. لطفاً یک فایل JSON معتبر انتخاب کنید.'
    });
  }
});

// ======================== Presentation Slides & Live Presenter Sync ========================

// Public endpoint: active slides & authoritative live slide index (no admin mutation controls)
app.get('/api/presentation', (_req, res) => {
  res.json(getPublicPresentationPayload());
});

// Admin endpoint: all slides including hidden drafts + uploaded file metadata
app.get('/api/admin/presentation/slides', requireAdmin, async (_req, res) => {
  const slides = [...store.presentation_slides].sort((a, b) => a.order_index - b.order_index || a.id - b.id);
  const libreOfficeBin = await getLibreOfficeBinary();
  res.json({
    slides,
    current_index: clampPresentationIndex(store.settings.presentation_current_index),
    active: store.settings.presentation_active,
    show_nav_presentation: store.settings.show_nav_presentation,
    nav_presentation_label: store.settings.nav_presentation_label,
    title: store.settings.presentation_title,
    subtitle: store.settings.presentation_subtitle,
    source: store.settings.presentation_source || 'builtin',
    file_url: store.settings.presentation_file_url || '',
    file_name: store.settings.presentation_file_name || '',
    file_type: store.settings.presentation_file_type || '',
    file_pages: Number(store.settings.presentation_file_pages) || 0,
    file_uploaded_at: store.settings.presentation_file_uploaded_at || null,
    pptx_converter_available: Boolean(libreOfficeBin),
  });
});

// Serve pdfjs-dist static font/cmap/wasm/icc resources locally (offline-safe, zero CDN, zero Git bloat)
const pdfjsRootDir = path.resolve(__dirname, 'node_modules', 'pdfjs-dist');
if (fs.existsSync(pdfjsRootDir)) {
  const pdfjsStaticOpts = {
    maxAge: '7d',
    setHeaders: (res: Response, filePath: string) => {
      if (filePath.endsWith('.wasm')) {
        res.setHeader('Content-Type', 'application/wasm');
      }
      res.setHeader('X-Content-Type-Options', 'nosniff');
    },
  };
  for (const sub of ['cmaps', 'standard_fonts', 'wasm', 'iccs']) {
    const dir = path.join(pdfjsRootDir, sub);
    if (fs.existsSync(dir)) {
      app.use(`/pdfjs/${sub}`, express.static(dir, pdfjsStaticOpts));
    }
  }
}

// Public endpoint: stream active uploaded PDF safely (strict UUID filename, no traversal, nosniff)
app.get('/api/presentation/file/:filename', (req, res) => {
  const filename = String(req.params.filename || '');
  if (!SAFE_PDF_FILENAME_RE.test(filename)) {
    return res.status(400).json({ error: 'نام فایل نامعتبر است.' });
  }
  const activeBasename = path.basename(String(store.settings.presentation_file_url || '').split('?')[0]);
  if (activeBasename !== filename) {
    return res.status(404).json({ error: 'فایل یافت نشد.' });
  }
  const isAdmin = Boolean(getAdminFromRequest(req));
  if (store.settings.presentation_active !== 1 && !isAdmin) {
    return res.status(403).json({ error: 'ارائه در حال حاضر فعال نیست.' });
  }
  const fullPath = path.join(PRESENTATION_UPLOAD_DIR, filename);
  if (!fs.existsSync(fullPath)) {
    return res.status(404).json({ error: 'فایل ارائه روی سرور یافت نشد.' });
  }
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', 'inline; filename="presentation.pdf"');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control', 'public, max-age=3600');
  fs.createReadStream(fullPath).pipe(res);
});

// Admin endpoint: switch presentation source mode ('builtin' | 'file')
app.post('/api/admin/presentation/mode', requireAdmin, (req: AuthenticatedRequest, res) => {
  const source = req.body?.source;
  if (source !== 'builtin' && source !== 'file') {
    return res.status(400).json({ error: 'حالت نمایش نامعتبر است.' });
  }
  if (source === 'file' && !store.settings.presentation_file_url) {
    return res.status(400).json({ error: 'ابتدا یک فایل PDF یا پاورپوینت بارگذاری کنید.' });
  }
  store.settings.presentation_source = source;
  store.settings.presentation_current_index = 0;
  persistStore();
  addAuditLog('UPDATE_SETTINGS', `تغییر حالت ارائه به ${source === 'file' ? 'فایل آپلودشده' : 'اسلایدهای داخلی'} توسط ${req.admin!.username}`);
  const payload = getPublicPresentationPayload();
  io.emit('presentation_updated', payload);
  res.json({ success: true, ...payload });
});

// Admin endpoint: upload PDF or PPTX directly (raw binary body, magic-byte check, auto LibreOffice conversion for PPTX)
app.post(
  '/api/admin/presentation/upload',
  requireAdmin,
  express.raw({
    type: [
      'application/pdf',
      'application/vnd.openxmlformats-officedocument.presentationml.presentation',
      'application/octet-stream',
    ],
    limit: '60mb',
  }),
  async (req: AuthenticatedRequest, res) => {
    try {
      const buf = req.body;
      if (!Buffer.isBuffer(buf) || buf.length < 16) {
        return res.status(400).json({ error: 'فایل ارسال‌شده خالی یا نامعتبر است.' });
      }

      let decodedName = 'presentation.pdf';
      try {
        const rawHeader = String(req.headers['x-file-name'] || '');
        if (rawHeader) decodedName = decodeURIComponent(rawHeader);
      } catch {
        decodedName = String(req.headers['x-file-name'] || 'presentation.pdf');
      }
      const displayName = sanitizeDisplayFilename(decodedName);
      const ext = path.extname(displayName).toLowerCase();

      const isPdfMagic = buf.subarray(0, 5).toString('latin1') === '%PDF-';
      const isZipMagic = buf[0] === 0x50 && buf[1] === 0x4b && buf[2] === 0x03 && buf[3] === 0x04;

      ensurePresentationUploadDir();
      const fileId = crypto.randomUUID();
      let finalPdfName = `${fileId}.pdf`;
      let finalPdfPath = path.join(PRESENTATION_UPLOAD_DIR, finalPdfName);
      let fileType: 'pdf' | 'pptx' = 'pdf';

      if (ext === '.pdf' || isPdfMagic) {
        if (!isPdfMagic) {
          return res.status(400).json({ error: 'ساختار فایل PDF نامعتبر است.' });
        }
        fs.writeFileSync(finalPdfPath, buf);
        fileType = 'pdf';
      } else if (ext === '.pptx') {
        if (!isZipMagic) {
          return res.status(400).json({ error: 'ساختار فایل پاورپوینت (.pptx) نامعتبر است.' });
        }
        const libreOfficeBin = await getLibreOfficeBinary();
        if (!libreOfficeBin) {
          return res.status(422).json({
            error:
              'برای حفظ کامل رنگ‌ها، آیکون‌ها، چیدمان و فونت‌های فارسی پاورپوینت، در Microsoft PowerPoint از مسیر File → Save As → PDF خروجی بگیرید و همان PDF را بارگذاری کنید. برای تبدیل خودکار فایل .pptx روی سرور Ubuntu نیز می‌توانید دستور sudo apt install -y libreoffice fonts-noto-core fonts-dejavu را اجرا کنید.',
            code: 'LIBREOFFICE_MISSING',
          });
        }

        const tempPptxPath = path.join(PRESENTATION_UPLOAD_DIR, `${fileId}.pptx`);
        const loProfileDir = path.join(os.tmpdir(), `lo-profile-${fileId}`);
        fs.writeFileSync(tempPptxPath, buf);
        try {
          fs.mkdirSync(loProfileDir, { recursive: true });
          await execFileAsync(
            libreOfficeBin,
            [
              `-env:UserInstallation=file://${loProfileDir}`,
              '--headless',
              '--norestore',
              '--convert-to',
              'pdf:impress_pdf_Export',
              '--outdir',
              PRESENTATION_UPLOAD_DIR,
              tempPptxPath,
            ],
            {
              timeout: 90000,
              env: {
                ...process.env,
                HOME: loProfileDir,
                LC_ALL: process.env.LC_ALL || 'C.UTF-8',
              },
            }
          );
        } catch (convErr) {
          try { fs.unlinkSync(tempPptxPath); } catch { /* ignore */ }
          try { if (fs.existsSync(finalPdfPath)) fs.unlinkSync(finalPdfPath); } catch { /* ignore */ }
          console.error('PPTX conversion failed:', convErr);
          return res.status(500).json({ error: 'تبدیل فایل پاورپوینت به PDF با خطا مواجه شد. لطفاً در پاورپوینت خروجی PDF بگیرید و همان را آپلود کنید تا تمام رنگ‌ها، فونت‌ها و آیکون‌ها دقیقاً حفظ شوند.' });
        } finally {
          try { if (fs.existsSync(tempPptxPath)) fs.unlinkSync(tempPptxPath); } catch { /* ignore */ }
          try { fs.rmSync(loProfileDir, { recursive: true, force: true }); } catch { /* ignore */ }
        }

        if (!fs.existsSync(finalPdfPath)) {
          return res.status(500).json({ error: 'فایل خروجی تبدیل پاورپوینت ایجاد نشد.' });
        }
        fileType = 'pptx';
      } else {
        return res.status(400).json({ error: 'فقط فایل‌های PDF (.pdf) یا پاورپوینت (.pptx) پشتیبانی می‌شوند.' });
      }

      const pdfBuffer = fs.readFileSync(finalPdfPath);
      const estimatedPages = estimatePdfPageCount(pdfBuffer);

      // Remove previous uploaded deck safely
      if (store.settings.presentation_file_url) {
        deletePresentationDiskFile(store.settings.presentation_file_url);
      }

      store.settings.presentation_file_url = `/api/presentation/file/${finalPdfName}`;
      store.settings.presentation_file_name = displayName;
      store.settings.presentation_file_type = fileType;
      store.settings.presentation_file_pages = estimatedPages;
      store.settings.presentation_file_uploaded_at = nowIso();
      store.settings.presentation_source = 'file';
      store.settings.presentation_current_index = 0;
      persistStore();

      addAuditLog(
        'UPLOAD_PRESENTATION_FILE',
        `بارگذاری فایل ارائه (${displayName} - ${estimatedPages} صفحه) توسط ${req.admin!.username}`
      );
      const payload = getPublicPresentationPayload();
      io.emit('presentation_updated', payload);
      res.status(201).json({ success: true, ...payload });
    } catch (err: any) {
      console.error('Upload presentation error:', err);
      res.status(500).json({ error: err?.message || 'خطا در ذخیره فایل ارائه.' });
    }
  }
);

// Admin endpoint: store exact PDF page count reported by pdf.js on client
app.post('/api/admin/presentation/file/meta', requireAdmin, (req: AuthenticatedRequest, res) => {
  const pages = asClampedInt(req.body?.pages, 1, 2000);
  if (!pages) return res.status(400).json({ error: 'تعداد صفحات نامعتبر است.' });
  if (store.settings.presentation_file_pages !== pages) {
    store.settings.presentation_file_pages = pages;
    store.settings.presentation_current_index = clampPresentationIndex(store.settings.presentation_current_index);
    persistStore();
    io.emit('presentation_updated', getPublicPresentationPayload());
  }
  res.json({ success: true, file_pages: pages });
});

// Admin endpoint: delete uploaded presentation file and fall back to built-in slides
app.delete('/api/admin/presentation/file', requireAdmin, (req: AuthenticatedRequest, res) => {
  const prevName = store.settings.presentation_file_name || '';
  if (store.settings.presentation_file_url) {
    deletePresentationDiskFile(store.settings.presentation_file_url);
  }
  store.settings.presentation_file_url = '';
  store.settings.presentation_file_name = '';
  store.settings.presentation_file_type = '';
  store.settings.presentation_file_pages = 0;
  store.settings.presentation_file_uploaded_at = null;
  store.settings.presentation_source = 'builtin';
  store.settings.presentation_current_index = 0;
  persistStore();
  addAuditLog('DELETE_PRESENTATION_FILE', `حذف فایل ارائه (${prevName}) توسط ${req.admin!.username}`);
  const payload = getPublicPresentationPayload();
  io.emit('presentation_updated', payload);
  res.json({ success: true, ...payload });
});

// Admin endpoint: create slide
app.post('/api/admin/presentation/slides', requireAdmin, (req: AuthenticatedRequest, res) => {
  const sanitized = sanitizeSlideInput(req.body);
  if (!sanitized.title.trim()) {
    return res.status(400).json({ error: 'عنوان اسلاید الزامی است.' });
  }
  const maxOrder = store.presentation_slides.reduce((m, s) => Math.max(m, s.order_index), 0);
  const newSlide: PresentationSlide = {
    id: seq.presentation_slides++,
    ...sanitized,
    order_index: req.body?.order_index !== undefined ? sanitized.order_index : maxOrder + 1,
  };
  store.presentation_slides.push(newSlide);
  persistStore();
  addAuditLog('CREATE_SLIDE', `ایجاد اسلاید جدید: ${newSlide.title} توسط ${req.admin!.username}`);
  io.emit('presentation_updated', getPublicPresentationPayload());
  res.status(201).json({ success: true, slide: newSlide });
});

// Admin endpoint: update slide
app.put('/api/admin/presentation/slides/:id', requireAdmin, (req: AuthenticatedRequest, res) => {
  const id = parsePositiveId(req.params.id);
  if (!id) return res.status(400).json({ error: 'شناسه اسلاید نامعتبر است.' });
  const idx = store.presentation_slides.findIndex((s) => s.id === id);
  if (idx === -1) return res.status(404).json({ error: 'اسلاید مورد نظر یافت نشد.' });

  const updated: PresentationSlide = {
    id,
    ...sanitizeSlideInput(req.body, store.presentation_slides[idx]),
  };
  if (!updated.title.trim()) {
    return res.status(400).json({ error: 'عنوان اسلاید نمی‌تواند خالی باشد.' });
  }
  store.presentation_slides[idx] = updated;
  store.settings.presentation_current_index = clampPresentationIndex(store.settings.presentation_current_index);
  persistStore();
  addAuditLog('UPDATE_SLIDE', `ویرایش اسلاید #${id}: ${updated.title} توسط ${req.admin!.username}`);
  io.emit('presentation_updated', getPublicPresentationPayload());
  res.json({ success: true, slide: updated });
});

// Admin endpoint: reorder slides
app.post('/api/admin/presentation/slides/reorder', requireAdmin, (req: AuthenticatedRequest, res) => {
  const orderedIds = parseIdList(req.body?.ordered_ids);
  if (!orderedIds || orderedIds.length === 0) {
    return res.status(400).json({ error: 'ترتیب اسلایدها نامعتبر است.' });
  }
  const orderMap = new Map<number, number>();
  orderedIds.forEach((id, i) => orderMap.set(id, i + 1));

  let nextOrder = orderedIds.length + 1;
  store.presentation_slides.sort((a, b) => a.order_index - b.order_index || a.id - b.id);
  for (const slide of store.presentation_slides) {
    slide.order_index = orderMap.has(slide.id) ? orderMap.get(slide.id)! : nextOrder++;
  }
  store.presentation_slides.sort((a, b) => a.order_index - b.order_index || a.id - b.id);
  persistStore();
  addAuditLog('REORDER_SLIDES', `تغییر ترتیب اسلایدهای ارائه توسط ${req.admin!.username}`);
  io.emit('presentation_updated', getPublicPresentationPayload());
  res.json({ success: true, slides: store.presentation_slides });
});

// Admin endpoint: delete slide
app.delete('/api/admin/presentation/slides/:id', requireAdmin, (req: AuthenticatedRequest, res) => {
  const id = parsePositiveId(req.params.id);
  if (!id) return res.status(400).json({ error: 'شناسه اسلاید نامعتبر است.' });
  const target = store.presentation_slides.find((s) => s.id === id);
  if (!target) return res.status(404).json({ error: 'اسلاید مورد نظر یافت نشد.' });

  store.presentation_slides = store.presentation_slides
    .filter((s) => s.id !== id)
    .sort((a, b) => a.order_index - b.order_index || a.id - b.id)
    .map((s, idx) => ({ ...s, order_index: idx + 1 }));

  store.settings.presentation_current_index = clampPresentationIndex(store.settings.presentation_current_index);
  persistStore();
  addAuditLog('DELETE_SLIDE', `حذف اسلاید #${id}: ${target.title} توسط ${req.admin!.username}`);
  io.emit('presentation_updated', getPublicPresentationPayload());
  res.json({ success: true });
});

// Admin endpoint: reset deck back to the default 15 keynote slides
app.post('/api/admin/presentation/slides/reset-default', requireAdmin, (req: AuthenticatedRequest, res) => {
  store.presentation_slides = buildDefaultPresentationSlides();
  seq.presentation_slides = store.presentation_slides.reduce((m, s) => Math.max(m, s.id), 0) + 1;
  store.settings.presentation_current_index = 0;
  persistStore();
  addAuditLog('RESET_SLIDES', `بازنشانی اسلایدهای پیش‌فرض سخنرانی توسط ${req.admin!.username}`);
  io.emit('presentation_updated', getPublicPresentationPayload());
  res.json({ success: true, slides: store.presentation_slides, current_index: 0 });
});

// Admin endpoint: authoritative live slide/page navigation for BOTH built-in & uploaded PDF decks
app.post('/api/admin/presentation/navigate', requireAdmin, (req: AuthenticatedRequest, res) => {
  const isFileMode = store.settings.presentation_source === 'file' && Boolean(store.settings.presentation_file_url);
  const activeSlides = getSortedActiveSlides();
  const total = isFileMode ? Math.max(1, Number(store.settings.presentation_file_pages) || 1) : activeSlides.length;

  if (total === 0) {
    return res.status(400).json({ error: 'هیچ اسلاید فعالی برای نمایش وجود ندارد.' });
  }

  let nextIdx = clampPresentationIndex(store.settings.presentation_current_index);
  const direction = req.body?.direction;
  if (direction === 'next') nextIdx += 1;
  else if (direction === 'prev') nextIdx -= 1;
  else if (direction === 'first') nextIdx = 0;
  else if (direction === 'last') nextIdx = total - 1;
  else if (!isFileMode && req.body?.slide_id !== undefined) {
    const targetId = parsePositiveId(String(req.body.slide_id));
    const found = targetId ? activeSlides.findIndex((s) => s.id === targetId) : -1;
    if (found >= 0) nextIdx = found;
  } else if (req.body?.index !== undefined) {
    const num = Number(req.body.index);
    if (Number.isFinite(num)) nextIdx = num;
  }

  nextIdx = Math.max(0, Math.min(total - 1, Math.round(nextIdx)));
  store.settings.presentation_current_index = nextIdx;
  persistStore();

  const payload = {
    current_index: nextIdx,
    total,
    source: isFileMode ? 'file' : 'builtin',
    slide_id: !isFileMode ? (activeSlides[nextIdx]?.id ?? null) : null,
    updated_at: Date.now(),
  };
  io.emit('presentation_slide_changed', payload);
  res.json({ success: true, ...payload });
});

// ============================================================================
// Event Timeline / Program Schedule («سین جلسه») — Public Read & Admin Live Control
// ============================================================================

app.get('/api/timeline', (_req, res) => {
  res.json(getPublicTimelinePayload());
});

app.post('/api/admin/timeline/items', requireAdmin, (req: AuthenticatedRequest, res) => {
  const title = asTrimmedString(req.body?.title, 120);
  if (!title) {
    return res.status(400).json({ error: 'عنوان مرحله الزامی است.' });
  }
  const maxOrder = store.timeline_items.reduce((m, item) => Math.max(m, item.order_index), 0);
  const newItem: TimelineItem = {
    id: seq.timeline_items++,
    ...sanitizeTimelineItemInput({ ...req.body, title }),
    order_index: maxOrder + 1
  };
  store.timeline_items.push(newItem);
  persistStore();
  addAuditLog('CREATE_TIMELINE_ITEM', `افزودن مرحله «${newItem.title}» به سین جلسه توسط ${req.admin!.username}`);
  const payload = getPublicTimelinePayload();
  io.emit('timeline_updated', payload);
  res.status(201).json({ success: true, item: newItem, timeline: payload });
});

app.put('/api/admin/timeline/items/:id', requireAdmin, (req: AuthenticatedRequest, res) => {
  const id = parsePositiveId(req.params.id);
  if (!id) return res.status(400).json({ error: 'شناسه مرحله نامعتبر است.' });
  const idx = store.timeline_items.findIndex((it) => it.id === id);
  if (idx === -1) return res.status(404).json({ error: 'مرحله مورد نظر یافت نشد.' });

  const existing = store.timeline_items[idx];
  const nextTitle = req.body?.title !== undefined ? asTrimmedString(req.body.title, 120) : existing.title;
  if (!nextTitle) {
    return res.status(400).json({ error: 'عنوان مرحله نمی‌تواند خالی باشد.' });
  }

  const updated: TimelineItem = {
    id: existing.id,
    ...sanitizeTimelineItemInput({ ...req.body, title: nextTitle }, existing)
  };
  store.timeline_items[idx] = updated;
  persistStore();
  addAuditLog('UPDATE_TIMELINE_ITEM', `ویرایش مرحله «${updated.title}» در سین جلسه توسط ${req.admin!.username}`);
  const payload = getPublicTimelinePayload();
  io.emit('timeline_updated', payload);
  res.json({ success: true, item: updated, timeline: payload });
});

app.delete('/api/admin/timeline/items/:id', requireAdmin, (req: AuthenticatedRequest, res) => {
  const id = parsePositiveId(req.params.id);
  if (!id) return res.status(400).json({ error: 'شناسه مرحله نامعتبر است.' });
  const target = store.timeline_items.find((it) => it.id === id);
  if (!target) return res.status(404).json({ error: 'مرحله مورد نظر یافت نشد.' });

  store.timeline_items = store.timeline_items
    .filter((it) => it.id !== id)
    .sort((a, b) => a.order_index - b.order_index || a.id - b.id)
    .map((it, i) => ({ ...it, order_index: i + 1 }));

  store.settings.timeline_current_index = clampTimelineIndex(
    typeof store.settings.timeline_current_index === 'number' ? store.settings.timeline_current_index : 0,
    store.timeline_items.length
  );
  persistStore();
  addAuditLog('DELETE_TIMELINE_ITEM', `حذف مرحله «${target.title}» از سین جلسه توسط ${req.admin!.username}`);
  const payload = getPublicTimelinePayload();
  io.emit('timeline_updated', payload);
  io.emit('settings_updated', getPublicSettings());
  res.json({ success: true, timeline: payload });
});

app.post('/api/admin/timeline/reorder', requireAdmin, (req: AuthenticatedRequest, res) => {
  const orderedIds = Array.isArray(req.body?.ordered_ids)
    ? req.body.ordered_ids.map((v: any) => Number(v)).filter((n: number) => Number.isSafeInteger(n) && n > 0)
    : [];
  if (orderedIds.length === 0) {
    return res.status(400).json({ error: 'فهرست ترتیب مراحل نامعتبر است.' });
  }
  const rankMap = new Map<number, number>();
  orderedIds.forEach((id: number, idx: number) => {
    if (!rankMap.has(id)) rankMap.set(id, idx + 1);
  });
  let nextOrder = rankMap.size + 1;
  const sorted = getSortedTimelineItems().map((item) => ({
    ...item,
    order_index: rankMap.has(item.id) ? rankMap.get(item.id)! : nextOrder++
  })).sort((a, b) => a.order_index - b.order_index || a.id - b.id)
    .map((item, idx) => ({ ...item, order_index: idx + 1 }));

  store.timeline_items = sorted;
  persistStore();
  addAuditLog('REORDER_TIMELINE_ITEMS', `تغییر ترتیب مراحل سین جلسه توسط ${req.admin!.username}`);
  const payload = getPublicTimelinePayload();
  io.emit('timeline_updated', payload);
  res.json({ success: true, timeline: payload });
});

app.post('/api/admin/timeline/state', requireAdmin, (req: AuthenticatedRequest, res) => {
  const total = store.timeline_items.length;
  const rawIdx = Number(req.body?.current_index);
  if (!Number.isFinite(rawIdx)) {
    return res.status(400).json({ error: 'شاخص مرحله نامعتبر است.' });
  }
  const nextIndex = clampTimelineIndex(rawIdx, total);
  store.settings.timeline_current_index = nextIndex;
  persistStore();

  const sorted = getSortedTimelineItems();
  const label = nextIndex < 0
    ? 'شروع‌نشده (همه پیش‌رو)'
    : nextIndex >= sorted.length
      ? 'تکمیل همه مراحل'
      : `مرحله ${nextIndex + 1}: ${sorted[nextIndex].title}`;

  addAuditLog('SET_TIMELINE_STEP', `تغییر وضعیت سین جلسه به «${label}» توسط ${req.admin!.username}`);
  const payload = getPublicTimelinePayload();
  io.emit('timeline_updated', payload);
  io.emit('settings_updated', getPublicSettings());
  res.json({ success: true, timeline: payload });
});

app.post('/api/admin/timeline/reset', requireAdmin, (req: AuthenticatedRequest, res) => {
  store.timeline_items = buildDefaultTimelineItems();
  seq.timeline_items = store.timeline_items.reduce((m, t) => Math.max(m, t.id), 0) + 1;
  store.settings.timeline_current_index = 0;
  persistStore();
  addAuditLog('RESET_TIMELINE', `بازنشانی سین جلسه به حالت پیش‌فرض توسط ${req.admin!.username}`);
  const payload = getPublicTimelinePayload();
  io.emit('timeline_updated', payload);
  io.emit('settings_updated', getPublicSettings());
  res.json({ success: true, timeline: payload });
});

// ============================================================================
// Door Check-In Kiosk («پذیرش جلوی در») & Attendance Reporting
// ============================================================================

app.post('/api/checkin/login', (req, res) => {
  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  if (!password) {
    return res.status(400).json({ error: 'لطفاً رمز عبور پذیرش یا مدیر را وارد کنید.' });
  }

  // 1. Check dedicated receptionist passcode (if configured by admin)
  if (store.checkin_passcode_hash) {
    const check = verifyPassword(password, store.checkin_passcode_hash);
    if (check.valid) {
      const token = createCheckinSession('مسئول پذیرش');
      addAuditLog('CHECKIN_LOGIN_SUCCESS', 'ورود موفق مسئول پذیرش با رمز اختصاصی');
      return res.json({ success: true, token, role: 'checkin', label: 'مسئول پذیرش' });
    }
  }

  // 2. Fallback: allow valid admin user credentials to operate the door check-in kiosk
  const adminMatch = store.admin_users.find((u) => verifyPassword(password, u.password_hash).valid);
  if (adminMatch) {
    const token = createCheckinSession(adminMatch.username);
    addAuditLog('CHECKIN_LOGIN_SUCCESS', `ورود مدیر (${adminMatch.username}) به بخش پذیرش جلوی در`);
    return res.json({ success: true, token, role: 'admin', label: adminMatch.username });
  }

  addAuditLog('CHECKIN_LOGIN_FAIL', 'تلاش ناموفق ورود به صفحه پذیرش جلوی در');
  return res.status(401).json({ error: 'رمز عبور پذیرش اشتباه است.' });
});

app.post('/api/checkin/logout', (req, res) => {
  const authHeader = req.headers.authorization;
  if (typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
    const rawToken = authHeader.slice(7).trim();
    if (rawToken.length >= 32) {
      checkinSessions.delete(sha256Hex(rawToken));
    }
  }
  res.json({ success: true });
});

app.get('/api/checkin/session', requireCheckinOrAdmin, (req: AuthenticatedRequest, res) => {
  res.json({
    authenticated: true,
    role: req.checkinOperator!.role,
    label: req.checkinOperator!.label
  });
});

app.get('/api/checkin/summary', requireCheckinOrAdmin, (_req, res) => {
  res.json(buildAttendanceSummary());
});

function normalizeMobileCanonical(raw: unknown): string {
  const base = normalizeNumericDigits(raw);
  const expanded = /^\d+(\.\d+)?e\+\d+$/i.test(base)
    ? Math.round(Number(base)).toFixed(0)
    : base;
  const digits = expanded.replace(/\D/g, '');
  if (/^9\d{9}$/.test(digits)) return `0${digits}`;
  if (/^989\d{9}$/.test(digits)) return `0${digits.slice(2)}`;
  if (/^00989\d{9}$/.test(digits)) return `0${digits.slice(4)}`;
  return digits;
}

function normalizeNationalIdCanonical(raw: unknown): string {
  const base = normalizeNumericDigits(raw);
  const expanded = /^\d+(\.\d+)?e\+\d+$/i.test(base)
    ? Math.round(Number(base)).toFixed(0)
    : base;
  const digits = expanded.replace(/\D/g, '');
  if (digits.length > 0 && digits.length < 10) return digits.padStart(10, '0');
  return digits;
}

app.post('/api/checkin/lookup', requireCheckinOrAdmin, (req, res) => {
  const rawInput = req.body?.query ?? req.body?.mobile ?? '';
  const digits = normalizeNumericDigits(rawInput).replace(/\D/g, '');
  const canonicalMobile = normalizeMobileCanonical(rawInput);
  const canonicalNid = normalizeNationalIdCanonical(rawInput);
  const looksLikeMobile = isValidMobile(canonicalMobile);
  const looksLikeNid = digits.length >= 8 && digits.length <= 12;

  if (!looksLikeMobile && !looksLikeNid) {
    return res.status(400).json({ error: 'لطفاً شماره موبایل معتبر (با یا بدون صفر) یا کد ملی را وارد کنید.' });
  }

  let reg: Registrant | undefined;
  let matchedBy: 'mobile' | 'national_id' | null = null;

  if (looksLikeMobile) {
    reg = store.registrants.find((r) => normalizeMobileCanonical(r.mobile) === canonicalMobile);
    if (reg) matchedBy = 'mobile';
  }
  if (!reg && looksLikeNid) {
    reg = store.registrants.find((r) => {
      const dbNidDigits = normalizeNumericDigits(r.national_id).replace(/\D/g, '');
      if (!dbNidDigits) return false;
      return dbNidDigits === digits || normalizeNationalIdCanonical(dbNidDigits) === canonicalNid;
    });
    if (reg) matchedBy = 'national_id';
  }

  const detectedType: 'mobile' | 'national_id' = looksLikeMobile ? 'mobile' : 'national_id';

  if (!reg) {
    return res.json({
      found: false,
      query: digits,
      detected_type: detectedType,
      mobile: looksLikeMobile ? canonicalMobile : '',
      national_id: !looksLikeMobile && looksLikeNid ? canonicalNid : ''
    });
  }

  return res.json({
    found: true,
    query: digits,
    matched_by: matchedBy,
    detected_type: detectedType,
    mobile: normalizeMobileCanonical(reg.mobile),
    national_id: normalizeNationalIdCanonical(reg.national_id),
    registrant: {
      id: reg.id,
      first_name: reg.first_name,
      last_name: reg.last_name,
      mobile: reg.mobile,
      national_id: reg.national_id || '',
      organization: reg.organization,
      present: reg.present,
      checked_in_at: reg.checked_in_at || null,
      checked_in_by: reg.checked_in_by || null,
      checkin_source: reg.checkin_source || (reg.present === 1 ? 'registered' : null),
      registered_at: reg.registered_at
    }
  });
});

app.post('/api/checkin/mark', requireCheckinOrAdmin, (req: AuthenticatedRequest, res) => {
  const id = parsePositiveId(String(req.body?.registrant_id || ''));
  if (!id) return res.status(400).json({ error: 'شناسه شرکت‌کننده نامعتبر است.' });
  const reg = store.registrants.find((r) => r.id === id);
  if (!reg) return res.status(404).json({ error: 'فرد مورد نظر در سامانه یافت نشد.' });

  const markPresent = req.body?.present === undefined ? true : asFlag(req.body?.present) === 1;
  reg.present = markPresent ? 1 : 0;
  if (markPresent) {
    reg.checked_in_at = reg.checked_in_at || nowIso();
    reg.checked_in_by = req.checkinOperator!.label;
    reg.checkin_source = reg.checkin_source || 'registered';
  } else {
    reg.checked_in_at = null;
    reg.checked_in_by = null;
  }

  addAuditLog(
    markPresent ? 'CHECKIN_PRESENT' : 'CHECKIN_UNDO',
    `${markPresent ? 'ثبت حضور جلوی در' : 'لغو حضور'}: ${reg.first_name} ${reg.last_name} (${reg.mobile}) توسط ${req.checkinOperator!.label}`
  );
  const summary = buildAttendanceSummary();
  io.emit('attendance_updated', summary);

  res.json({
    success: true,
    registrant: {
      id: reg.id,
      first_name: reg.first_name,
      last_name: reg.last_name,
      mobile: reg.mobile,
      national_id: reg.national_id || '',
      organization: reg.organization,
      present: reg.present,
      checked_in_at: reg.checked_in_at || null,
      checked_in_by: reg.checked_in_by || null,
      checkin_source: reg.checkin_source || 'registered',
      registered_at: reg.registered_at
    },
    summary
  });
});

app.post('/api/checkin/register-and-checkin', requireCheckinOrAdmin, async (req: AuthenticatedRequest, res) => {
  try {
    const first_name = asTrimmedString(req.body?.first_name, 80);
    const last_name = asTrimmedString(req.body?.last_name, 80);
    const mobile = normalizeMobileCanonical(req.body?.mobile).slice(0, 20);
    const national_id = normalizeNationalIdCanonical(req.body?.national_id).slice(0, 20);
    const organization = asTrimmedString(req.body?.organization, 160);

    if (!first_name || !last_name || !mobile || !national_id || !organization) {
      return res.status(400).json({ error: 'لطفاً تمام فیلدها را کامل پر کنید.' });
    }
    if (!isValidMobile(mobile)) {
      return res.status(400).json({ error: 'شماره موبایل نامعتبر است (۱۱ رقم و با 09 شروع شود).' });
    }
    if (!isValidNationalId(national_id)) {
      return res.status(400).json({ error: 'کد ملی نامعتبر است. لطفاً کد ملی ۱۰ رقمی صحیح وارد کنید.' });
    }

    const existing = store.registrants.find(
      (r) =>
        normalizeMobileCanonical(r.mobile) === mobile ||
        normalizeNationalIdCanonical(r.national_id) === national_id
    );
    if (existing) {
      return res.status(409).json({
        error: normalizeMobileCanonical(existing.mobile) === mobile
          ? 'این شماره موبایل قبلاً ثبت‌نام شده است.'
          : 'این کد ملی قبلاً با شماره دیگری ثبت‌نام شده است.',
        existing: {
          id: existing.id,
          first_name: existing.first_name,
          last_name: existing.last_name,
          mobile: existing.mobile,
          national_id: existing.national_id || '',
          organization: existing.organization,
          present: existing.present,
          checked_in_at: existing.checked_in_at || null
        }
      });
    }

    const now = nowIso();
    const token = crypto.randomBytes(16).toString('hex');
    const registrant: Registrant = {
      id: seq.registrants++,
      first_name,
      last_name,
      mobile,
      national_id,
      organization,
      token,
      registered_at: now,
      present: 1,
      checked_in_at: now,
      checked_in_by: req.checkinOperator!.label,
      checkin_source: 'walkin'
    };
    store.registrants.push(registrant);

    const qrDataUrl = await QRCode.toDataURL(token, { width: 300, margin: 2 });
    addAuditLog(
      'CHECKIN_WALKIN_REGISTER',
      `ثبت‌نام حضوری و ثبت ورود جلوی در: ${registrant.first_name} ${registrant.last_name} (${registrant.mobile}) - ${organization} توسط ${req.checkinOperator!.label}`
    );

    const summary = buildAttendanceSummary();
    io.emit('user_registered', {
      registrantId: registrant.id,
      first_name: registrant.first_name,
      last_name: registrant.last_name
    });
    io.emit('attendance_updated', summary);

    res.status(201).json({
      success: true,
      registrant: {
        id: registrant.id,
        first_name: registrant.first_name,
        last_name: registrant.last_name,
        mobile: registrant.mobile,
        national_id: registrant.national_id || '',
        organization: registrant.organization,
        present: registrant.present,
        checked_in_at: registrant.checked_in_at,
        checked_in_by: registrant.checked_in_by,
        checkin_source: registrant.checkin_source,
        registered_at: registrant.registered_at
      },
      qrCode: qrDataUrl,
      summary
    });
  } catch (err) {
    console.error('Walk-in registration error:', err);
    res.status(500).json({ error: 'خطا در ثبت‌نام و ثبت حضور.' });
  }
});

// Admin Attendance Dashboard & Receptionist Passcode Management
app.get('/api/admin/attendance', requireAdmin, (_req, res) => {
  const summary = buildAttendanceSummary();
  const present_list = [...store.registrants]
    .filter((r) => r.present === 1)
    .sort((a, b) => String(b.checked_in_at || b.registered_at || '').localeCompare(String(a.checked_in_at || a.registered_at || '')))
    .map((r) => ({
      id: r.id,
      first_name: r.first_name,
      last_name: r.last_name,
      mobile: r.mobile,
      national_id: r.national_id,
      organization: r.organization,
      present: r.present,
      registered_at: r.registered_at,
      checked_in_at: r.checked_in_at || null,
      checked_in_by: r.checked_in_by || null,
      checkin_source: r.checkin_source || 'registered'
    }));

  const absent_list = [...store.registrants]
    .filter((r) => r.present !== 1)
    .sort((a, b) => String(b.registered_at || '').localeCompare(String(a.registered_at || '')))
    .map((r) => ({
      id: r.id,
      first_name: r.first_name,
      last_name: r.last_name,
      mobile: r.mobile,
      national_id: r.national_id,
      organization: r.organization,
      present: r.present,
      registered_at: r.registered_at,
      checked_in_at: null,
      checked_in_by: null,
      checkin_source: null
    }));

  res.json({
    summary: {
      total_registered: summary.total_registered,
      present_count: summary.present_count,
      pre_registered_present: summary.pre_registered_present,
      walkin_count: summary.walkin_count,
      absent_count: summary.absent_count
    },
    present_list,
    absent_list,
    has_checkin_passcode: Boolean(store.checkin_passcode_hash)
  });
});

app.post('/api/admin/checkin/passcode', requireAdmin, (req: AuthenticatedRequest, res) => {
  const rawPasscode = typeof req.body?.passcode === 'string' ? req.body.passcode.trim() : '';
  if (rawPasscode === '') {
    store.checkin_passcode_hash = '';
    checkinSessions.clear();
    addAuditLog('UPDATE_CHECKIN_PASSCODE', `حذف رمز اختصاصی مسئول پذیرش توسط ${req.admin!.username}`);
    return res.json({ success: true, has_checkin_passcode: false });
  }
  if (rawPasscode.length < 4 || rawPasscode.length > 64) {
    return res.status(400).json({ error: 'رمز اختصاصی پذیرش باید بین ۴ تا ۶۴ کاراکتر باشد.' });
  }
  store.checkin_passcode_hash = hashPassword(rawPasscode);
  checkinSessions.clear();
  addAuditLog('UPDATE_CHECKIN_PASSCODE', `تنظیم/تغییر رمز اختصاصی مسئول پذیرش توسط ${req.admin!.username}`);
  res.json({ success: true, has_checkin_passcode: true });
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
      app.get('*', (_req, res) => {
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

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
