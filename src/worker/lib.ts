import type { Context } from 'hono';

export interface Env {
  DB: D1Database;
  ASSETS?: Fetcher;
  ENVIRONMENT?: string; // 'development' | 'staging' | 'production'
  DEV_OTP_ECHO?: string; // '1' hanya untuk pembangunan setempat
  EMBED_ALLOWED_ORIGINS?: string; // senarai dipisah koma, cth. https://sekolah-saya.my
  APP_ORIGIN?: string;
  MAX_PROFILES?: string;
  TURNSTILE_SECRET?: string;
  TURNSTILE_SITE_KEY?: string;
  EMAIL_WEBHOOK_URL?: string;
  EMAIL_API_KEY?: string;
  EMAIL_FROM?: string; // cth. 'Misi Faham Matematik <onboarding@resend.dev>'
  /** Mod beta tertutup: e-mel dipisah koma yang dibenarkan log masuk. Jika ditetapkan, Turnstile tidak diwajibkan. */
  LOGIN_ALLOWLIST?: string;
  BRAND_NAME?: string;
}

export interface SessionInfo {
  tokenHash: string;
  accountId: string;
  kind: 'parent' | 'device';
  deviceId: string | null;
  elevated: boolean;
  role: 'parent' | 'admin';
  createdAt: number;
}

export type AppEnv = { Bindings: Env; Variables: { session: SessionInfo | null } };
export type Ctx = Context<AppEnv>;

export const now = () => Date.now();
export const isDev = (env: Env) => env.ENVIRONMENT === 'development';

export function randomToken(bytes = 32): string {
  const b = new Uint8Array(bytes);
  crypto.getRandomValues(b);
  return btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function newId(prefix: string): string {
  return `${prefix}_${randomToken(12)}`;
}

/** Kod mudah dibaca kanak-kanak/penjaga (tiada 0/O/1/I). */
export function randomCode(len = 8): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const b = new Uint8Array(len);
  crypto.getRandomValues(b);
  return Array.from(b, (x) => alphabet[x % alphabet.length]).join('');
}

export function randomDigits(len = 6): string {
  const b = new Uint32Array(len);
  crypto.getRandomValues(b);
  return Array.from(b, (x) => String(x % 10)).join('');
}

export async function sha256(s: string): Promise<string> {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return [...new Uint8Array(d)].map((x) => x.toString(16).padStart(2, '0')).join('');
}

const PBKDF2_ITER = 100_000;
export async function hashPin(pin: string, salt?: string): Promise<string> {
  const s = salt ?? randomToken(16);
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(pin), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: new TextEncoder().encode(s), iterations: PBKDF2_ITER }, key, 256);
  const hex = [...new Uint8Array(bits)].map((x) => x.toString(16).padStart(2, '0')).join('');
  return `pbkdf2$${PBKDF2_ITER}$${s}$${hex}`;
}

export async function verifyPin(pin: string, stored: string | null): Promise<boolean> {
  if (!stored) return false;
  const [, , salt, hex] = stored.split('$');
  const again = await hashPin(pin, salt);
  return timingSafeEqual(again.split('$')[3], hex);
}

export function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}

/** Zon waktu Asia/Kuala_Lumpur (UTC+8, tiada DST). */
export function klDate(ts: number): Date {
  return new Date(ts + 8 * 3600_000);
}
export function klDay(ts: number): string {
  return klDate(ts).toISOString().slice(0, 10);
}
export function klMonthKey(ts: number): string {
  return klDate(ts).toISOString().slice(0, 7);
}
/** Minggu ISO mengikut waktu KL, cth. 2026-W51. */
export function klWeekKey(ts: number): string {
  const d = klDate(ts);
  const day = (d.getUTCDay() + 6) % 7;
  const thursday = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - day + 3));
  const firstThursday = new Date(Date.UTC(thursday.getUTCFullYear(), 0, 4));
  const week = 1 + Math.round(((thursday.getTime() - firstThursday.getTime()) / 86400000 - 3 + ((firstThursday.getUTCDay() + 6) % 7)) / 7);
  return `${thursday.getUTCFullYear()}-W${String(week).padStart(2, '0')}`;
}

export async function rateLimit(env: Env, key: string, limit: number, windowSec: number): Promise<boolean> {
  const t = Math.floor(now() / 1000);
  const start = t - (t % windowSec);
  const row = await env.DB.prepare(
    `INSERT INTO rate_limits (key, window_start, count) VALUES (?1, ?2, 1)
     ON CONFLICT(key) DO UPDATE SET count = CASE WHEN window_start = ?2 THEN count + 1 ELSE 1 END, window_start = ?2
     RETURNING count`,
  ).bind(key, start).first<{ count: number }>();
  return (row?.count ?? 1) <= limit;
}

export async function audit(env: Env, actor: string | null, action: string, target: string | null, meta?: unknown): Promise<void> {
  await env.DB.prepare('INSERT INTO audit_events (id, actor_account_id, action, target, meta_json, created_at) VALUES (?, ?, ?, ?, ?, ?)')
    .bind(newId('au'), actor, action, target, meta ? JSON.stringify(meta) : null, now())
    .run();
}

export class HttpError extends Error {
  status: number;
  code: string;
  constructor(status: number, code: string, message?: string) {
    super(message ?? code);
    this.status = status;
    this.code = code;
  }
}

export function clientIp(c: Ctx): string {
  return c.req.header('cf-connecting-ip') ?? 'local';
}

export function embedOrigins(env: Env): string[] {
  return (env.EMBED_ALLOWED_ORIGINS ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter((s) => /^https?:\/\/[a-z0-9.-]+(:\d+)?$/i.test(s) && !s.includes('*'));
}

/** Senarai e-mel beta tertutup (huruf kecil). Kosong = tiada sekatan. */
export function loginAllowlist(env: Env): string[] {
  return (env.LOGIN_ALLOWLIST ?? '').split(',').map((s) => s.trim().toLowerCase()).filter((s) => s.includes('@'));
}
