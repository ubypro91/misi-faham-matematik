import { Hono } from 'hono';
import { deleteCookie } from 'hono/cookie';
import { z } from 'zod';
import { SESSION_COOKIE, requireParent, requireProfile } from '../app.ts';
import { HttpError, audit, klDay, newId, now, randomCode, randomToken, sha256, type AppEnv, type Env } from '../lib.ts';
import { WORLDS, parseLevelKey } from '../../shared/config.ts';
import { AREA_LABEL, STATUS_LABEL, type MasteryStatus } from '../../shared/mastery.ts';
import type { SkillArea } from '../../shared/types.ts';
import { defaultSettings } from './auth.ts';
import { certificatePdf, reportPdf } from '../pdf.ts';

export const parentRoutes = new Hono<AppEnv>();

const AREA_WORLD: Record<SkillArea, number> = { comprehension: 1, data_selection: 2, operation: 3, model: 4, computation: 5, unit: 7, checking: 8 };
const HOME_TIPS: Record<SkillArea, string> = {
  comprehension: 'Semasa membeli-belah, minta anak ulang dengan ayat sendiri apa yang ditanya sebelum mengira.',
  data_selection: 'Baca resit atau label harga bersama; tanya nombor mana yang penting untuk soalan.',
  operation: "Bincang: adakah kuantiti bertambah, berkurang, dibanding atau dikongsi? Ingat 'lebih' tidak semestinya tambah.",
  model: 'Gunakan butang, sudu atau kertas untuk melukis bar model cerita harian.',
  computation: 'Main kira cepat dengan objek sebenar, kemudian semak dengan operasi songsang.',
  unit: 'Ukur barang di rumah (cm, kg, liter) dan sebut unitnya dengan jelas.',
  checking: 'Selepas menjawab, tanya: adakah jawapan ini masuk akal? Bagaimana kita boleh semak?',
};
const ERROR_LABEL: Record<string, string> = {
  wrong_operation: 'Memilih operasi', irrelevant_data: 'Mengasingkan maklumat tidak relevan', quantity_role: 'Memahami peranan kuantiti',
  model_mismatch: 'Membina model', arithmetic_error: 'Pengiraan', unit_error: 'Unit', sequence_error: 'Turutan langkah', unknown: 'Lain-lain',
};

async function getSettings(env: Env, accountId: string) {
  const r = await env.DB.prepare('SELECT settings_json FROM parent_settings WHERE account_id = ?').bind(accountId).first<{ settings_json: string }>();
  return { ...defaultSettings(), ...JSON.parse(r?.settings_json ?? '{}') };
}

parentRoutes.get('/overview', async (c) => {
  const s = requireParent(c);
  const rows = await c.env.DB.prepare(
    `SELECT p.id, p.nickname, p.grade, p.avatar, p.leaderboard_opt_in, p.rank_name,
       COALESCE((SELECT SUM(best_stars) FROM level_progress WHERE profile_id = p.id),0) AS stars,
       COALESCE((SELECT COUNT(*) FROM level_progress WHERE profile_id = p.id AND passed = 1),0) AS levels_passed,
       (SELECT MAX(started_at) FROM attempts WHERE profile_id = p.id) AS last_active
     FROM child_profiles p WHERE p.account_id = ? AND p.deleted_at IS NULL ORDER BY p.created_at`,
  ).bind(s.accountId).all<any>();
  return c.json({ children: rows.results, settings: await getSettings(c.env, s.accountId) });
});

parentRoutes.get('/report/:pid', async (c) => {
  requireParent(c);
  const p = await requireProfile(c, c.req.param('pid'));
  const days = c.req.query('days') === '30' ? 30 : 7;
  const world = Number(c.req.query('world') ?? 0);
  return c.json(await buildReport(c.env, p, days, world >= 1 && world <= 8 ? world : 0));
});

export async function buildReport(env: Env, p: { id: string; nickname: string; grade: number }, days: number, world: number) {
  const t = now();
  const since = t - days * 86400_000;
  const worldFilter = world ? ` AND (question_id LIKE '%-w${world}-l%' OR question_id LIKE 'p|_|${world}|%')` : '';
  const evs = await env.DB.prepare(`SELECT question_id, try_no, correct, hint_level, error_tag, areas, active_ms, created_at FROM answer_events WHERE profile_id = ? AND created_at >= ?${worldFilter} ORDER BY created_at`)
    .bind(p.id, since).all<any>();
  const first = evs.results.filter((e) => e.try_no === 1);
  const activeMs = evs.results.reduce((n, e) => n + (e.active_ms ?? 0), 0);
  const independent = first.filter((e) => e.correct && !e.hint_level).length;
  // carta harian
  const chart: { day: string; questions: number; firstTryCorrect: number; activeMin: number }[] = [];
  for (let i = days - 1; i >= 0; i--) {
    const day = klDay(t - i * 86400_000);
    const list = evs.results.filter((e) => klDay(e.created_at) === day);
    chart.push({ day, questions: list.filter((e) => e.try_no === 1).length, firstTryCorrect: list.filter((e) => e.try_no === 1 && e.correct).length, activeMin: Math.round(list.reduce((n, e) => n + (e.active_ms ?? 0), 0) / 60000) });
  }
  // perbandingan separuh tempoh (saiz sampel dipaparkan)
  const mid = since + (t - since) / 2;
  const half = (a: number, b: number) => {
    const l = first.filter((e) => e.created_at >= a && e.created_at < b);
    return { n: l.length, pct: l.length ? Math.round((l.filter((e) => e.correct).length / l.length) * 100) : null };
  };
  const compare = { earlier: half(since, mid), later: half(mid, t + 1) };
  // mengikut bidang kemahiran
  const mastery = await env.DB.prepare('SELECT area, status, independent_items, total_items, sessions FROM skill_mastery WHERE profile_id = ?').bind(p.id).all<any>();
  const areaStats = (Object.keys(AREA_LABEL) as SkillArea[]).map((area) => {
    const list = first.filter((e) => JSON.parse(e.areas).includes(area));
    const m = mastery.results.find((x) => x.area === area);
    const status: MasteryStatus = m?.status ?? 'belum_dinilai';
    return {
      area, label: AREA_LABEL[area], status, statusLabel: STATUS_LABEL[status],
      periodItems: list.length, periodIndependent: list.filter((e) => e.correct && !e.hint_level).length,
      allTimeItems: m?.total_items ?? 0, allTimeIndependent: m?.independent_items ?? 0, sessions: m?.sessions ?? 0,
    };
  });
  const review = await env.DB.prepare('SELECT error_tag, misses, due_at FROM review_queue WHERE profile_id = ? ORDER BY misses DESC').bind(p.id).all<any>();
  const insights: string[] = [];
  for (const a of areaStats) {
    if (a.periodItems >= 5) {
      const w = WORLDS[AREA_WORLD[a.area] - 1];
      const pct = a.periodIndependent / a.periodItems;
      if (pct < 0.7) insights.push(`Dalam ${a.periodItems} soalan "${a.label.toLowerCase()}", ${a.periodIndependent} betul tanpa bantuan. Cuba latihan ${w.name}.`);
      else insights.push(`Dalam ${a.periodItems} soalan "${a.label.toLowerCase()}", ${a.periodIndependent} betul tanpa bantuan. Teruskan!`);
    }
  }
  if (!first.length) insights.push(`Belum ada aktiviti dalam ${days} hari terakhir.`);
  const weak = areaStats.filter((a) => a.status === 'perlu_latihan' || (a.periodItems >= 5 && a.periodIndependent / a.periodItems < 0.7));
  const history = await env.DB.prepare("SELECT mode, level_key, result_json, finished_at FROM attempts WHERE profile_id = ? AND finished_at IS NOT NULL ORDER BY finished_at DESC LIMIT 20").bind(p.id).all<any>();
  const progress = await env.DB.prepare('SELECT level_key, best_stars, passed FROM level_progress WHERE profile_id = ?').bind(p.id).all<any>();
  const certs = await env.DB.prepare('SELECT id, kind, scope, serial, issued_at FROM certificates WHERE profile_id = ? ORDER BY issued_at').bind(p.id).all<any>();
  const worldProgress = WORLDS.map((w) => {
    const list = progress.results.filter((r) => parseLevelKey(r.level_key)?.world === w.id && parseLevelKey(r.level_key)?.grade === p.grade);
    return { world: w.id, name: w.name, passed: list.filter((r) => r.passed).length, stars: list.reduce((n, r) => n + r.best_stars, 0) };
  });
  return {
    child: { id: p.id, nickname: p.nickname, grade: p.grade },
    period: { days, world, from: klDay(since), to: klDay(t), timezone: 'Asia/Kuala_Lumpur' },
    summary: {
      questions: first.length,
      firstTryCorrect: first.filter((e) => e.correct).length,
      independent,
      firstTryPct: first.length ? Math.round((first.filter((e) => e.correct).length / first.length) * 100) : null,
      activeMin: Math.round(activeMs / 60000),
      levelsPassed: progress.results.filter((r) => r.passed).length,
      uniqueStars: progress.results.reduce((n, r) => n + r.best_stars, 0),
    },
    chart,
    compare,
    areas: areaStats,
    needsPractice: [
      ...weak.map((a) => ({ label: a.label, world: WORLDS[AREA_WORLD[a.area] - 1].name, tip: HOME_TIPS[a.area] })),
      ...review.results.filter((r) => !weak.some((w) => ERROR_LABEL[r.error_tag] === w.label)).slice(0, 3).map((r) => ({ label: ERROR_LABEL[r.error_tag] ?? r.error_tag, world: null, tip: null })),
    ],
    homeTips: (weak.length ? weak : areaStats.slice(0, 2)).map((a) => HOME_TIPS[a.area]),
    insights,
    worldProgress,
    history: history.results.map((h) => {
      const r = JSON.parse(h.result_json ?? '{}');
      return { mode: h.mode, levelKey: h.level_key, score: r.score, total: r.total, stars: r.stars ?? null, finishedAt: h.finished_at };
    }),
    certificates: certs.results,
    caveat: 'Skor dalam permainan menunjukkan latihan dalam aplikasi ini sahaja dan bukan bukti peningkatan markah sekolah. Status penguasaan ialah definisi produk, bukan standard rasmi KPM.',
  };
}

parentRoutes.get('/report/:pid/pdf', async (c) => {
  requireParent(c);
  const p = await requireProfile(c, c.req.param('pid'));
  const days = c.req.query('days') === '30' ? 30 : 7;
  const report = await buildReport(c.env, p, days, 0);
  const bytes = await reportPdf(report);
  return new Response(bytes as unknown as BodyInit, { headers: { 'content-type': 'application/pdf', 'content-disposition': `attachment; filename="laporan-${klDay(now())}.pdf"`, 'cache-control': 'no-store' } });
});

parentRoutes.get('/settings', async (c) => {
  const s = requireParent(c);
  return c.json(await getSettings(c.env, s.accountId));
});

parentRoutes.put('/settings', async (c) => {
  const s = requireParent(c);
  const body = z.object({
    leaderboardEnabled: z.boolean(), dailyLimitMin: z.number().int().min(0).max(240), breakReminderMin: z.number().int().min(0).max(120), familyRanking: z.boolean(),
  }).parse(await c.req.json());
  await c.env.DB.prepare('INSERT INTO parent_settings (account_id, settings_json, updated_at) VALUES (?, ?, datetime(\'now\')) ON CONFLICT(account_id) DO UPDATE SET settings_json = excluded.settings_json, updated_at = excluded.updated_at')
    .bind(s.accountId, JSON.stringify(body)).run();
  await audit(c.env, s.accountId, 'settings.update', s.accountId, body);
  return c.json({ ok: true });
});

// ------------------------------------------------------------------ Peranti & pairing

parentRoutes.get('/devices', async (c) => {
  const s = requireParent(c);
  const rows = await c.env.DB.prepare('SELECT id, name, profile_scope_json, created_at, last_seen_at, revoked_at FROM devices WHERE account_id = ? ORDER BY created_at DESC').bind(s.accountId).all<any>();
  const pend = await c.env.DB.prepare("SELECT id, status, device_name, expires_at FROM pairing_tokens WHERE account_id = ? AND status IN ('open','pending','approved') AND expires_at > ?").bind(s.accountId, now() - 10 * 60_000).all<any>();
  return c.json({ devices: rows.results.map((d) => ({ ...d, profileIds: JSON.parse(d.profile_scope_json) })), pairings: pend.results });
});

parentRoutes.post('/pairing', async (c) => {
  const s = requireParent(c);
  const { profileIds } = z.object({ profileIds: z.array(z.string()).min(1).max(10) }).parse(await c.req.json());
  for (const id of profileIds) await requireProfile(c, id);
  const code = randomCode(8);
  const linkToken = randomToken(32);
  const id = newId('pt');
  const expiresAt = now() + 10 * 60_000;
  await c.env.DB.prepare('INSERT INTO pairing_tokens (id, account_id, code_hash, link_hash, profile_scope_json, expires_at, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
    .bind(id, s.accountId, await sha256(`code:${code}`), await sha256(linkToken), JSON.stringify(profileIds), expiresAt, now()).run();
  await audit(c.env, s.accountId, 'pairing.create', id);
  const origin = c.env.APP_ORIGIN ?? new URL(c.req.url).origin;
  return c.json({ id, code, link: `${origin}/pair#t=${linkToken}`, expiresAt });
});

parentRoutes.get('/pairing/:id', async (c) => {
  const s = requireParent(c);
  const r = await c.env.DB.prepare('SELECT id, status, device_name, expires_at FROM pairing_tokens WHERE id = ? AND account_id = ?').bind(c.req.param('id'), s.accountId).first<any>();
  if (!r) throw new HttpError(404, 'tiada');
  return c.json(r);
});

parentRoutes.post('/pairing/:id/decision', async (c) => {
  const s = requireParent(c);
  const { approve } = z.object({ approve: z.boolean() }).parse(await c.req.json());
  const r = await c.env.DB.prepare("UPDATE pairing_tokens SET status = ? WHERE id = ? AND account_id = ? AND status = 'pending'")
    .bind(approve ? 'approved' : 'rejected', c.req.param('id'), s.accountId).run();
  if (!r.meta.changes) throw new HttpError(400, 'tiada_permintaan');
  await audit(c.env, s.accountId, approve ? 'pairing.approve' : 'pairing.reject', c.req.param('id'));
  return c.json({ ok: true });
});

parentRoutes.delete('/devices/:id', async (c) => {
  const s = requireParent(c);
  const id = c.req.param('id');
  const r = await c.env.DB.prepare("UPDATE devices SET revoked_at = datetime('now') WHERE id = ? AND account_id = ? AND revoked_at IS NULL").bind(id, s.accountId).run();
  if (!r.meta.changes) throw new HttpError(404, 'tiada');
  await c.env.DB.prepare('DELETE FROM parent_sessions WHERE device_id = ?').bind(id).run();
  await audit(c.env, s.accountId, 'device.revoke', id);
  return c.json({ ok: true });
});

// ------------------------------------------------------------------ Sijil

parentRoutes.get('/certificates', async (c) => {
  const s = requireParent(c);
  const rows = await c.env.DB.prepare('SELECT ce.id, ce.kind, ce.scope, ce.serial, ce.issued_at, cp.nickname FROM certificates ce JOIN child_profiles cp ON cp.id = ce.profile_id WHERE cp.account_id = ? ORDER BY ce.issued_at DESC').bind(s.accountId).all<any>();
  return c.json({ certificates: rows.results });
});

parentRoutes.get('/certificates/:id/pdf', async (c) => {
  const s = requireParent(c);
  const row = await c.env.DB.prepare('SELECT ce.*, cp.nickname, cp.grade FROM certificates ce JOIN child_profiles cp ON cp.id = ce.profile_id WHERE ce.id = ? AND cp.account_id = ?').bind(c.req.param('id'), s.accountId).first<any>();
  if (!row) throw new HttpError(404, 'tiada');
  const nameOverride = c.req.query('name');
  const displayName = nameOverride && /^[\p{L} '.-]{1,40}$/u.test(nameOverride) ? nameOverride : row.nickname;
  const m = /^g(\d)-w(\d)$/.exec(row.scope);
  const bytes = await certificatePdf({
    name: displayName,
    grade: row.grade,
    title: row.kind === 'champion' ? 'Juara Laluan Tahun ' + row.grade : `Tamat ${WORLDS[Number(m?.[2] ?? 1) - 1].name}`,
    date: klDay(row.issued_at),
    serial: row.serial,
  });
  return new Response(bytes as unknown as BodyInit, { headers: { 'content-type': 'application/pdf', 'content-disposition': `attachment; filename="sijil-${row.serial}.pdf"`, 'cache-control': 'no-store' } });
});

// ------------------------------------------------------------------ Eksport & padam data (PDPA)

parentRoutes.get('/export', async (c) => {
  const s = requireParent(c);
  const DB = c.env.DB;
  const acc = await DB.prepare('SELECT email, created_at, consent_at FROM accounts WHERE id = ?').bind(s.accountId).first();
  const profiles = await DB.prepare('SELECT id, nickname, grade, avatar, created_at FROM child_profiles WHERE account_id = ?').bind(s.accountId).all<any>();
  const pids = profiles.results.map((p) => p.id);
  const q = async (sql: string) => (pids.length ? (await DB.prepare(sql.replace('IN (?)', `IN (${pids.map(() => '?').join(',')})`)).bind(...pids).all()).results : []);
  const data = {
    exportedAt: new Date().toISOString(),
    account: acc,
    settings: await getSettings(c.env, s.accountId),
    profiles: profiles.results,
    levelProgress: await q('SELECT * FROM level_progress WHERE profile_id IN (?)'),
    attempts: await q('SELECT id, profile_id, mode, level_key, started_at, finished_at, result_json FROM attempts WHERE profile_id IN (?)'),
    answers: await q('SELECT profile_id, question_id, try_no, correct, error_tag, hint_level, created_at FROM answer_events WHERE profile_id IN (?)'),
    rewards: await q('SELECT profile_id, reward_id, granted_at FROM reward_grants WHERE profile_id IN (?)'),
    certificates: await q('SELECT profile_id, kind, scope, serial, issued_at FROM certificates WHERE profile_id IN (?)'),
  };
  await audit(c.env, s.accountId, 'account.export', s.accountId);
  return new Response(JSON.stringify(data, null, 2), { headers: { 'content-type': 'application/json', 'content-disposition': 'attachment; filename="misi-faham-data.json"' } });
});

parentRoutes.post('/delete-account', async (c) => {
  const s = requireParent(c);
  const { confirm } = z.object({ confirm: z.literal('PADAM') }).parse(await c.req.json());
  void confirm;
  await c.env.DB.prepare('DELETE FROM accounts WHERE id = ?').bind(s.accountId).run();
  await audit(c.env, null, 'account.delete', `hash:${(await sha256(s.accountId)).slice(0, 12)}`);
  deleteCookie(c, SESSION_COOKIE, { path: '/' });
  return c.json({ ok: true });
});
