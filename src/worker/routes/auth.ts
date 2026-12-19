import { Hono } from 'hono';
import { deleteCookie, setCookie } from 'hono/cookie';
import { z } from 'zod';
import { SESSION_COOKIE, requireSession } from '../app.ts';
import {
  HttpError, audit, clientIp, hashPin, isDev, newId, now, randomToken, rateLimit, sha256, timingSafeEqual, verifyPin,
  type AppEnv, type Ctx, type Env,
} from '../lib.ts';

export const SESSION_TTL = 30 * 24 * 3600_000;
export const ELEVATE_TTL = 15 * 60_000;

export function setSessionCookie(c: Ctx, token: string) {
  setCookie(c, SESSION_COOKIE, token, {
    httpOnly: true,
    secure: !isDev(c.env),
    sameSite: 'Lax',
    path: '/',
    maxAge: SESSION_TTL / 1000,
  });
}

export async function createSession(env: Env, accountId: string, kind: 'parent' | 'device', deviceId: string | null): Promise<string> {
  const token = randomToken(32);
  const t = now();
  await env.DB.prepare('INSERT INTO parent_sessions (token_hash, account_id, kind, device_id, created_at, expires_at) VALUES (?, ?, ?, ?, ?, ?)')
    .bind(await sha256(token), accountId, kind, deviceId, t, t + SESSION_TTL)
    .run();
  return token;
}

/**
 * Kod akses pembelian (rahsia ACCESS_CODE, dipisah koma untuk membenarkan lebih satu kod semasa pertukaran).
 * Pembeli mendapatkannya melalui pautan produk Sellhiz (…/mula?kod=XXXX). Pembangunan setempat tanpa rahsia: 'DEV-MFM'.
 */
function accessCodes(env: Env): string[] {
  const raw = env.ACCESS_CODE ?? (isDev(env) ? 'DEV-MFM' : '');
  return raw.split(',').map((s) => normCode(s)).filter((s) => s.length >= 4);
}
function normCode(s: string): string {
  return s.trim().toUpperCase().replace(/\s+/g, '');
}
async function accessCodeValid(env: Env, input: string): Promise<boolean> {
  const h = await sha256(`akses:${normCode(input)}`);
  let ok = false;
  for (const c of accessCodes(env)) if (timingSafeEqual(h, await sha256(`akses:${c}`))) ok = true;
  return ok;
}

const emailSchema = z.string().trim().toLowerCase().email().max(200);
const pinSchema = z.string().regex(/^\d{4,6}$/);

export const authRoutes = new Hono<AppEnv>();

async function elevate(env: Env, token: string) {
  await env.DB.prepare('UPDATE parent_sessions SET elevated_until = ? WHERE token_hash = ?').bind(now() + ELEVATE_TTL, await sha256(token)).run();
}

/** Akaun baharu: kod akses (dari pembelian Sellhiz) + e-mel (sebagai nama pengguna; tiada e-mel dihantar) + PIN penjaga. */
authRoutes.post('/register', async (c) => {
  const body = z.object({
    accessCode: z.string().trim().min(1).max(64),
    email: emailSchema,
    pin: pinSchema,
    consent: z.boolean(),
  }).parse(await c.req.json());
  const ip = clientIp(c);
  if (!(await rateLimit(c.env, `reg-ip:${ip}`, 10, 3600))) throw new HttpError(429, 'terlalu_kerap', 'Terlalu banyak cubaan. Cuba sebentar lagi.');
  if (!accessCodes(c.env).length) throw new HttpError(503, 'kod_akses_belum_dikonfigurasi');
  if (!(await accessCodeValid(c.env, body.accessCode))) throw new HttpError(400, 'kod_akses_salah');
  if (!body.consent) throw new HttpError(400, 'perlu_persetujuan', 'Sila bersetuju dengan notis privasi sebagai penjaga.');
  const exists = await c.env.DB.prepare('SELECT id FROM accounts WHERE email = ?').bind(body.email).first<{ id: string }>();
  if (exists) throw new HttpError(409, 'akaun_wujud');
  const id = newId('acc');
  await c.env.DB.batch([
    c.env.DB.prepare('INSERT INTO accounts (id, email, pin_hash, consent_at) VALUES (?, ?, ?, datetime(\'now\'))').bind(id, body.email, await hashPin(body.pin)),
    c.env.DB.prepare('INSERT INTO parent_settings (account_id, settings_json) VALUES (?, ?)').bind(id, JSON.stringify(defaultSettings())),
  ]);
  const token = await createSession(c.env, id, 'parent', null);
  await elevate(c.env, token);
  setSessionCookie(c, token);
  await audit(c.env, id, 'account.create', id);
  return c.json({ ok: true, created: true });
});

/** Log masuk semula di mana-mana peranti: e-mel + PIN penjaga. Mesej ralat generik (tidak dedahkan sama ada akaun wujud). */
authRoutes.post('/login', async (c) => {
  const body = z.object({ email: emailSchema, pin: pinSchema }).parse(await c.req.json());
  const ip = clientIp(c);
  if (!(await rateLimit(c.env, `login-ip:${ip}`, 30, 900)) || !(await rateLimit(c.env, `login:${body.email}`, 8, 900))) {
    throw new HttpError(429, 'terlalu_kerap', 'Terlalu banyak cubaan. Tunggu 15 minit.');
  }
  const acc = await c.env.DB.prepare('SELECT id, pin_hash FROM accounts WHERE email = ? AND deleted_at IS NULL').bind(body.email).first<{ id: string; pin_hash: string | null }>();
  if (!acc?.pin_hash || !(await verifyPin(body.pin, acc.pin_hash))) throw new HttpError(400, 'log_masuk_gagal');
  const token = await createSession(c.env, acc.id, 'parent', null);
  await elevate(c.env, token);
  setSessionCookie(c, token);
  await audit(c.env, acc.id, 'auth.login', acc.id);
  return c.json({ ok: true });
});

export function defaultSettings() {
  return { leaderboardEnabled: false, dailyLimitMin: 0, breakReminderMin: 20, familyRanking: true };
}

authRoutes.post('/logout', async (c) => {
  const s = c.get('session');
  if (s) await c.env.DB.prepare('DELETE FROM parent_sessions WHERE token_hash = ?').bind(s.tokenHash).run();
  deleteCookie(c, SESSION_COOKIE, { path: '/' });
  return c.json({ ok: true });
});

authRoutes.get('/me', async (c) => {
  const s = c.get('session');
  if (!s) return c.json({ authenticated: false });
  const acc = await c.env.DB.prepare('SELECT email, pin_hash FROM accounts WHERE id = ?').bind(s.accountId).first<{ email: string; pin_hash: string | null }>();
  let deviceName: string | null = null;
  if (s.deviceId) deviceName = (await c.env.DB.prepare('SELECT name FROM devices WHERE id = ?').bind(s.deviceId).first<{ name: string }>())?.name ?? null;
  const email = acc?.email ?? '';
  return c.json({
    authenticated: true,
    kind: s.kind,
    role: s.kind === 'parent' ? s.role : 'child',
    elevated: s.elevated,
    hasPin: !!acc?.pin_hash,
    // e-mel ditopeng; profil anak tidak melihat e-mel penuh
    emailMasked: email.replace(/^(.).*(@.*)$/, '$1***$2'),
    deviceName,
  });
});

/** Parent gate: tetapkan PIN (kali pertama, sejurus selepas log masuk) atau sahkan PIN untuk 15 minit. */
authRoutes.post('/pin', async (c) => {
  const s = requireSession(c);
  if (s.kind !== 'parent') throw new HttpError(403, 'bukan_penjaga');
  const { pin } = z.object({ pin: z.string().regex(/^\d{4,6}$/) }).parse(await c.req.json());
  if (!(await rateLimit(c.env, `pin:${s.accountId}`, 8, 900))) throw new HttpError(429, 'terlalu_kerap', 'Terlalu banyak cubaan PIN. Tunggu 15 minit.');
  const acc = await c.env.DB.prepare('SELECT pin_hash FROM accounts WHERE id = ?').bind(s.accountId).first<{ pin_hash: string | null }>();
  if (!acc?.pin_hash) {
    if (now() - s.createdAt > 15 * 60_000) throw new HttpError(403, 'log_masuk_semula', 'Log masuk semula untuk menetapkan PIN.');
    await c.env.DB.prepare('UPDATE accounts SET pin_hash = ? WHERE id = ?').bind(await hashPin(pin), s.accountId).run();
    await audit(c.env, s.accountId, 'pin.set', s.accountId);
  } else if (!(await verifyPin(pin, acc.pin_hash))) {
    throw new HttpError(400, 'pin_salah', 'PIN tidak betul.');
  }
  await c.env.DB.prepare('UPDATE parent_sessions SET elevated_until = ? WHERE token_hash = ?').bind(now() + ELEVATE_TTL, s.tokenHash).run();
  return c.json({ ok: true, elevatedForMs: ELEVATE_TTL });
});

authRoutes.post('/lock', async (c) => {
  const s = requireSession(c);
  await c.env.DB.prepare('UPDATE parent_sessions SET elevated_until = 0 WHERE token_hash = ?').bind(s.tokenHash).run();
  return c.json({ ok: true });
});
