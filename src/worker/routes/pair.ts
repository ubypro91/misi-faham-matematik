import { Hono } from 'hono';
import { z } from 'zod';
import { HttpError, audit, clientIp, newId, now, randomToken, rateLimit, sha256, timingSafeEqual, type AppEnv } from '../lib.ts';
import { createSession, setSessionCookie } from './auth.ts';

/**
 * Sambung peranti: link rawak (token dalam #fragment, tidak dihantar sebagai referrer/log) + kod 8 aksara
 * → penjaga sahkan pada peranti asal → sesi peranti kanak-kanak (skop profil terhad, tiada akses penjaga).
 */
export const pairRoutes = new Hono<AppEnv>();

const PENDING_GRACE = 10 * 60_000;

pairRoutes.post('/claim', async (c) => {
  const body = z.object({
    linkToken: z.string().min(20).max(100),
    code: z.string().trim().toUpperCase().regex(/^[A-Z0-9]{8}$/),
    deviceName: z.string().trim().min(1).max(40).regex(/^[\p{L}\p{N} '._-]+$/u),
  }).parse(await c.req.json());
  if (!(await rateLimit(c.env, `pair:${clientIp(c)}`, 10, 900))) throw new HttpError(429, 'terlalu_kerap');
  const row = await c.env.DB.prepare('SELECT id, account_id, code_hash, status, expires_at FROM pairing_tokens WHERE link_hash = ?')
    .bind(await sha256(body.linkToken)).first<{ id: string; account_id: string; code_hash: string; status: string; expires_at: number }>();
  // Mesej generik – tidak dedahkan sama ada link wujud
  const fail = () => new HttpError(400, 'pautan_tidak_sah', 'Pautan atau kod tidak sah, atau telah tamat.');
  if (!row || row.status !== 'open' || row.expires_at < now()) throw fail();
  if (!timingSafeEqual(row.code_hash, await sha256(`code:${body.code}`))) throw fail();
  const claimToken = randomToken(32);
  const upd = await c.env.DB.prepare("UPDATE pairing_tokens SET status = 'pending', claim_hash = ?, device_name = ? WHERE id = ? AND status = 'open'")
    .bind(await sha256(claimToken), body.deviceName, row.id).run();
  if (!upd.meta.changes) throw fail();
  await audit(c.env, row.account_id, 'pairing.claim', row.id, { deviceName: body.deviceName });
  return c.json({ claimToken, status: 'pending' });
});

pairRoutes.post('/complete', async (c) => {
  const { claimToken } = z.object({ claimToken: z.string().min(20).max(100) }).parse(await c.req.json());
  if (!(await rateLimit(c.env, `pairc:${clientIp(c)}`, 120, 900))) throw new HttpError(429, 'terlalu_kerap');
  const row = await c.env.DB.prepare('SELECT * FROM pairing_tokens WHERE claim_hash = ?').bind(await sha256(claimToken)).first<any>();
  if (!row || row.expires_at + PENDING_GRACE < now()) throw new HttpError(400, 'pautan_tidak_sah');
  if (row.status === 'pending') return c.json({ status: 'pending' });
  if (row.status === 'rejected') throw new HttpError(403, 'ditolak', 'Penjaga menolak sambungan ini.');
  if (row.status !== 'approved') throw new HttpError(400, 'pautan_tidak_sah');
  const deviceId = newId('dv');
  // Guna sekali: status → consumed, hash dibuang supaya token tidak boleh digunakan semula
  const consume = await c.env.DB.prepare("UPDATE pairing_tokens SET status = 'consumed', code_hash = 'x:' || id, link_hash = 'y:' || id, claim_hash = NULL WHERE id = ? AND status = 'approved'").bind(row.id).run();
  if (!consume.meta.changes) throw new HttpError(400, 'pautan_tidak_sah');
  await c.env.DB.prepare('INSERT INTO devices (id, account_id, name, profile_scope_json, last_seen_at) VALUES (?, ?, ?, ?, datetime(\'now\'))')
    .bind(deviceId, row.account_id, row.device_name ?? 'Peranti', row.profile_scope_json).run();
  const token = await createSession(c.env, row.account_id, 'device', deviceId);
  setSessionCookie(c, token);
  await audit(c.env, row.account_id, 'device.paired', deviceId);
  return c.json({ status: 'connected' });
});
