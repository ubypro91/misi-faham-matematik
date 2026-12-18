import { Hono } from 'hono';
import { deleteCookie, setCookie } from 'hono/cookie';
import { z } from 'zod';
import { SESSION_COOKIE, requireSession } from '../app.ts';
import {
  HttpError, audit, clientIp, hashPin, isDev, loginAllowlist, newId, now, randomDigits, randomToken, rateLimit, sha256, verifyPin,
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

async function verifyTurnstile(env: Env, token: string | undefined, ip: string): Promise<boolean> {
  if (!env.TURNSTILE_SECRET) return env.ENVIRONMENT !== 'production'; // production wajib dikonfigurasi
  if (!token) return false;
  const body = new FormData();
  body.append('secret', env.TURNSTILE_SECRET);
  body.append('response', token);
  body.append('remoteip', ip);
  const r = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', { method: 'POST', body });
  const j = (await r.json()) as { success: boolean };
  return j.success === true;
}

async function sendOtpEmail(env: Env, email: string, code: string): Promise<boolean> {
  if (!env.EMAIL_WEBHOOK_URL) return false;
  const r = await fetch(env.EMAIL_WEBHOOK_URL, {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${env.EMAIL_API_KEY ?? ''}` },
    body: JSON.stringify({
      from: env.EMAIL_FROM ?? 'Misi Faham Matematik <onboarding@resend.dev>',
      to: email,
      subject: 'Kod log masuk Misi Faham Matematik',
      text: `Kod log masuk anda ialah ${code}. Kod ini tamat dalam 10 minit. Jika anda tidak meminta kod ini, abaikan emel ini.`,
    }),
  });
  return r.ok;
}

const emailSchema = z.string().trim().toLowerCase().email().max(200);

export const authRoutes = new Hono<AppEnv>();

authRoutes.post('/request', async (c) => {
  const body = z.object({ email: emailSchema, turnstileToken: z.string().max(4096).optional() }).parse(await c.req.json());
  const ip = clientIp(c);
  if (!(await rateLimit(c.env, `otp-ip:${ip}`, 10, 3600)) || !(await rateLimit(c.env, `otp-email:${body.email}`, 5, 3600))) {
    throw new HttpError(429, 'terlalu_kerap', 'Terlalu banyak permintaan. Cuba sebentar lagi.');
  }
  const allow = loginAllowlist(c.env);
  if (allow.length) {
    // Beta tertutup: hanya e-mel penguji yang disenaraikan boleh menerima kod (Turnstile tidak diwajibkan).
    if (!allow.includes(body.email)) throw new HttpError(403, 'akses_terhad');
  } else if (!(await verifyTurnstile(c.env, body.turnstileToken, ip))) {
    throw new HttpError(400, 'turnstile_gagal');
  }
  const code = randomDigits(6);
  await c.env.DB.prepare('INSERT INTO otp_codes (id, email, code_hash, expires_at) VALUES (?, ?, ?, ?)')
    .bind(newId('otp'), body.email, await sha256(`${body.email}:${code}`), now() + 10 * 60_000)
    .run();
  const sent = await sendOtpEmail(c.env, body.email, code);
  const echo = isDev(c.env) && c.env.DEV_OTP_ECHO === '1';
  if (!sent && !echo) {
    // Tiada penyedia emel dikonfigurasi: jangan dedahkan kod.
    throw new HttpError(503, 'emel_belum_dikonfigurasi');
  }
  return c.json({ ok: true, ...(echo ? { devCode: code } : {}) });
});

authRoutes.post('/verify', async (c) => {
  const body = z.object({ email: emailSchema, code: z.string().regex(/^\d{6}$/), consent: z.boolean().optional() }).parse(await c.req.json());
  if (!(await rateLimit(c.env, `verify:${body.email}`, 10, 900))) throw new HttpError(429, 'terlalu_kerap');
  const row = await c.env.DB.prepare(
    'SELECT id, code_hash, attempts FROM otp_codes WHERE email = ? AND used_at IS NULL AND expires_at > ? ORDER BY expires_at DESC LIMIT 1',
  ).bind(body.email, now()).first<{ id: string; code_hash: string; attempts: number }>();
  if (!row || row.attempts >= 5) throw new HttpError(400, 'kod_tidak_sah', 'Kod tidak sah atau telah tamat.');
  const ok = row.code_hash === (await sha256(`${body.email}:${body.code}`));
  if (!ok) {
    await c.env.DB.prepare('UPDATE otp_codes SET attempts = attempts + 1 WHERE id = ?').bind(row.id).run();
    throw new HttpError(400, 'kod_tidak_sah', 'Kod tidak sah atau telah tamat.');
  }
  let acc = await c.env.DB.prepare('SELECT id FROM accounts WHERE email = ? AND deleted_at IS NULL').bind(body.email).first<{ id: string }>();
  if (!acc && !body.consent) throw new HttpError(400, 'perlu_persetujuan', 'Sila bersetuju dengan notis privasi sebagai penjaga.');
  const used = await c.env.DB.prepare('UPDATE otp_codes SET used_at = ? WHERE id = ? AND used_at IS NULL').bind(now(), row.id).run();
  if (!used.meta.changes) throw new HttpError(400, 'kod_tidak_sah');
  let created = false;
  if (!acc) {
    const id = newId('acc');
    await c.env.DB.batch([
      c.env.DB.prepare('INSERT INTO accounts (id, email, consent_at) VALUES (?, ?, datetime(\'now\'))').bind(id, body.email),
      c.env.DB.prepare('INSERT INTO parent_settings (account_id, settings_json) VALUES (?, ?)').bind(id, JSON.stringify(defaultSettings())),
    ]);
    acc = { id };
    created = true;
  }
  const token = await createSession(c.env, acc.id, 'parent', null);
  setSessionCookie(c, token);
  await audit(c.env, acc.id, created ? 'account.create' : 'auth.login', acc.id);
  return c.json({ ok: true, created });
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
