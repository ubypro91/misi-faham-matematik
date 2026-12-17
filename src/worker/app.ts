import { Hono } from 'hono';
import { getCookie } from 'hono/cookie';
import { ZodError } from 'zod';
import { HttpError, embedOrigins, isDev, now, sha256, type AppEnv, type Ctx, type Env, type SessionInfo } from './lib.ts';
import { authRoutes } from './routes/auth.ts';
import { playRoutes } from './routes/play.ts';
import { parentRoutes } from './routes/parent.ts';
import { adminRoutes } from './routes/admin.ts';
import { demoRoutes } from './routes/demo.ts';
import { pairRoutes } from './routes/pair.ts';

export const SESSION_COOKIE = 'mfm_s';

export async function loadSession(env: Env, token: string | undefined): Promise<SessionInfo | null> {
  if (!token || token.length < 20 || token.length > 100) return null;
  const tokenHash = await sha256(token);
  const row = await env.DB.prepare(
    `SELECT s.token_hash, s.account_id, s.kind, s.device_id, s.expires_at, s.elevated_until, s.created_at, a.role, d.revoked_at
     FROM parent_sessions s JOIN accounts a ON a.id = s.account_id AND a.deleted_at IS NULL
     LEFT JOIN devices d ON d.id = s.device_id
     WHERE s.token_hash = ?`,
  ).bind(tokenHash).first<{ token_hash: string; account_id: string; kind: 'parent' | 'device'; device_id: string | null; expires_at: number; elevated_until: number; created_at: number; role: 'parent' | 'admin'; revoked_at: string | null }>();
  if (!row || row.expires_at < now()) return null;
  if (row.kind === 'device' && (!row.device_id || row.revoked_at)) return null;
  return {
    tokenHash,
    accountId: row.account_id,
    kind: row.kind,
    deviceId: row.device_id,
    elevated: row.kind === 'parent' && row.elevated_until > now(),
    role: row.role,
    createdAt: row.created_at,
  };
}

export function requireSession(c: Ctx): SessionInfo {
  const s = c.get('session');
  if (!s) throw new HttpError(401, 'perlu_log_masuk', 'Sila log masuk.');
  return s;
}

/** Kawasan penjaga: sesi penjaga + PIN (parent gate) dalam 15 minit terakhir. Sesi peranti anak tidak boleh. */
export function requireParent(c: Ctx): SessionInfo {
  const s = requireSession(c);
  if (s.kind !== 'parent') throw new HttpError(403, 'bukan_penjaga', 'Kawasan penjaga sahaja.');
  if (!s.elevated) throw new HttpError(403, 'perlu_pin', 'Masukkan PIN penjaga.');
  return s;
}

export function requireAdmin(c: Ctx): SessionInfo {
  const s = requireParent(c);
  if (s.role !== 'admin') throw new HttpError(403, 'bukan_admin');
  return s;
}

/** Pastikan profil milik akaun sesi & dalam skop peranti. */
export async function requireProfile(c: Ctx, profileId: string): Promise<{ id: string; grade: 1 | 2 | 3 | 4; nickname: string; account_id: string; leaderboard_opt_in: number; rank_name: string; avatar: string; settings_json: string; placement_json: string | null }> {
  const s = requireSession(c);
  const row = await c.env.DB.prepare('SELECT * FROM child_profiles WHERE id = ? AND account_id = ? AND deleted_at IS NULL').bind(profileId, s.accountId).first<any>();
  if (!row) throw new HttpError(404, 'profil_tiada');
  if (s.kind === 'device') {
    const d = await c.env.DB.prepare('SELECT profile_scope_json FROM devices WHERE id = ?').bind(s.deviceId).first<{ profile_scope_json: string }>();
    const scope: string[] = JSON.parse(d?.profile_scope_json ?? '[]');
    if (!scope.includes(profileId)) throw new HttpError(404, 'profil_tiada');
  }
  return row;
}

export function createApp() {
  const app = new Hono<AppEnv>().basePath('/api');

  app.use('*', async (c, next) => {
    // CSRF: permintaan mengubah keadaan mesti JSON & dari origin yang sama.
    const m = c.req.method;
    if (m !== 'GET' && m !== 'HEAD' && m !== 'OPTIONS') {
      const origin = c.req.header('origin');
      const self = new URL(c.req.url).origin;
      const allowed = [self, c.env.APP_ORIGIN].filter(Boolean);
      if (!origin || !allowed.includes(origin)) return c.json({ error: 'origin_ditolak' }, 403);
      const ct = c.req.header('content-type') ?? '';
      const hasBody = m !== 'DELETE' || Number(c.req.header('content-length') ?? 0) > 0;
      if (hasBody && !ct.startsWith('application/json')) return c.json({ error: 'perlu_json' }, 415);
    }
    c.set('session', await loadSession(c.env, getCookie(c, SESSION_COOKIE)));
    await next();
    c.header('Cache-Control', 'no-store');
  });

  app.get('/health', (c) => c.json({ ok: true, time: now() }));
  app.get('/config', (c) =>
    c.json({
      embedOrigins: embedOrigins(c.env),
      maxProfiles: Number(c.env.MAX_PROFILES ?? 5),
      turnstileSiteKey: c.env.TURNSTILE_SITE_KEY ?? null,
      dev: isDev(c.env),
      brand: c.env.BRAND_NAME ?? 'Misi Faham Matematik',
    }),
  );

  app.route('/auth', authRoutes);
  app.route('/pair', pairRoutes);
  app.route('/', playRoutes);
  app.route('/parent', parentRoutes);
  app.route('/admin', adminRoutes);
  app.route('/demo', demoRoutes);

  app.notFound((c) => c.json({ error: 'tiada' }, 404));
  app.onError((err, c) => {
    if (err instanceof HttpError) return c.json({ error: err.code, message: err.message }, err.status as 400);
    if (err instanceof ZodError) return c.json({ error: 'input_tidak_sah', issues: err.issues.map((i) => i.path.join('.')) }, 400);
    if (err instanceof SyntaxError) return c.json({ error: 'json_tidak_sah' }, 400);
    console.error('ralat', err instanceof Error ? err.message : 'unknown');
    return c.json({ error: 'ralat_server' }, 500);
  });
  return app;
}
