import { Hono } from 'hono';
import { z } from 'zod';
import { requireParent, requireProfile, requireSession } from '../app.ts';
import { HttpError, audit, klDay, klMonthKey, klWeekKey, newId, now, randomToken, type AppEnv, type Env } from '../lib.ts';
import { LEVELS_PER_WORLD, MAX_PROFILES_DEFAULT, UNLOCK_MIN_SCORE, WORLDS, levelKey, parseLevelKey, starsFor } from '../../shared/config.ts';
import { levelSummary, placementIds, practiceSet, questionFromId } from '../../shared/content/levels.ts';
import { correctResponse, gradeResponse } from '../../shared/grading.ts';
import { computeMastery, REVIEW_INTERVALS, type MasteryEvent } from '../../shared/mastery.ts';
import { REWARDS, STAR_ACCESSORIES } from '../../shared/rewards.ts';
import type { ErrorTag, Grade, QuestionResponse, SkillArea } from '../../shared/types.ts';

export const playRoutes = new Hono<AppEnv>();

const AVATARS = ['arnab', 'kucing', 'penyu', 'burung', 'gajah', 'harimau', 'rusa', 'ikan'] as const;
const RANK_ADJ = ['Bijak', 'Ceria', 'Berani', 'Tekun', 'Pantas', 'Cerdik', 'Gigih', 'Riang'];
const RANK_NOUN = ['Kancil', 'Penyu', 'Kenyalang', 'Harimau', 'Rusa', 'Merbah', 'Tapir', 'Pelanduk'];

const responseSchema: z.ZodType<QuestionResponse> = z.union([
  z.object({ type: z.literal('dnd'), placements: z.record(z.string().max(40), z.array(z.string().max(40)).max(40)) }),
  z.object({ type: z.literal('sequence'), order: z.array(z.string().max(40)).max(20) }),
  z.object({ type: z.literal('match'), pairs: z.record(z.string().max(40), z.string().max(40)) }),
  z.object({ type: z.literal('mcq'), choice: z.string().max(40) }),
]);

// ------------------------------------------------------------------ Profil

playRoutes.get('/profiles', async (c) => {
  const s = requireSession(c);
  const rows = await c.env.DB.prepare(
    `SELECT p.id, p.nickname, p.grade, p.avatar, p.settings_json, p.placement_json,
            COALESCE((SELECT SUM(best_stars) FROM level_progress lp WHERE lp.profile_id = p.id), 0) AS stars
     FROM child_profiles p WHERE p.account_id = ? AND p.deleted_at IS NULL ORDER BY p.created_at`,
  ).bind(s.accountId).all<any>();
  let list = rows.results;
  if (s.kind === 'device') {
    const d = await c.env.DB.prepare('SELECT profile_scope_json FROM devices WHERE id = ?').bind(s.deviceId).first<{ profile_scope_json: string }>();
    const scope: string[] = JSON.parse(d?.profile_scope_json ?? '[]');
    list = list.filter((p) => scope.includes(p.id));
  }
  return c.json({
    profiles: list.map((p) => ({ id: p.id, nickname: p.nickname, grade: p.grade, avatar: p.avatar, stars: p.stars, settings: JSON.parse(p.settings_json), placementDone: !!p.placement_json })),
    maxProfiles: Number(c.env.MAX_PROFILES ?? MAX_PROFILES_DEFAULT),
    canManage: s.kind === 'parent',
  });
});

const profileInput = z.object({
  nickname: z.string().trim().min(1).max(20).regex(/^[\p{L}\p{N} '.-]+$/u),
  grade: z.number().int().min(1).max(4),
  avatar: z.enum(AVATARS),
});

playRoutes.post('/profiles', async (c) => {
  const s = requireParent(c);
  const body = profileInput.parse(await c.req.json());
  const count = await c.env.DB.prepare('SELECT COUNT(*) AS n FROM child_profiles WHERE account_id = ? AND deleted_at IS NULL').bind(s.accountId).first<{ n: number }>();
  if ((count?.n ?? 0) >= Number(c.env.MAX_PROFILES ?? MAX_PROFILES_DEFAULT)) throw new HttpError(400, 'had_profil', 'Bilangan profil maksimum dicapai.');
  const id = newId('pr');
  const r = crypto.getRandomValues(new Uint8Array(3));
  const rankName = `${RANK_NOUN[r[0] % 8]} ${RANK_ADJ[r[1] % 8]} ${100 + (r[2] % 900)}`;
  await c.env.DB.prepare('INSERT INTO child_profiles (id, account_id, nickname, grade, avatar, rank_name, settings_json) VALUES (?, ?, ?, ?, ?, ?, ?)')
    .bind(id, s.accountId, body.nickname, body.grade, body.avatar, rankName, JSON.stringify({ sound: true, effects: true, voice: true }))
    .run();
  await audit(c.env, s.accountId, 'profile.create', id);
  return c.json({ id });
});

playRoutes.patch('/profiles/:id', async (c) => {
  const s = requireParent(c);
  const p = await requireProfile(c, c.req.param('id'));
  const body = profileInput.partial().extend({ leaderboardOptIn: z.boolean().optional() }).parse(await c.req.json());
  await c.env.DB.prepare('UPDATE child_profiles SET nickname = COALESCE(?, nickname), grade = COALESCE(?, grade), avatar = COALESCE(?, avatar), leaderboard_opt_in = COALESCE(?, leaderboard_opt_in) WHERE id = ?')
    .bind(body.nickname ?? null, body.grade ?? null, body.avatar ?? null, body.leaderboardOptIn === undefined ? null : body.leaderboardOptIn ? 1 : 0, p.id)
    .run();
  await audit(c.env, s.accountId, 'profile.update', p.id, Object.keys(body));
  return c.json({ ok: true });
});

playRoutes.delete('/profiles/:id', async (c) => {
  const s = requireParent(c);
  const p = await requireProfile(c, c.req.param('id'));
  // Padam sebenar (cascade) – data anak tidak disimpan selepas dipadam.
  await c.env.DB.prepare('DELETE FROM child_profiles WHERE id = ?').bind(p.id).run();
  await audit(c.env, s.accountId, 'profile.delete', p.id);
  return c.json({ ok: true });
});

/** Tetapan yang anak boleh ubah sendiri (audio, efek, avatar). */
playRoutes.patch('/profiles/:id/child-settings', async (c) => {
  const p = await requireProfile(c, c.req.param('id'));
  const body = z.object({ sound: z.boolean().optional(), effects: z.boolean().optional(), voice: z.boolean().optional(), avatar: z.enum(AVATARS).optional() }).parse(await c.req.json());
  const cur = JSON.parse(p.settings_json || '{}');
  const { avatar, ...rest } = body;
  await c.env.DB.prepare('UPDATE child_profiles SET settings_json = ?, avatar = COALESCE(?, avatar) WHERE id = ?').bind(JSON.stringify({ ...cur, ...rest }), avatar ?? null, p.id).run();
  return c.json({ ok: true });
});

// ------------------------------------------------------------------ Peta

interface ProgressRow { level_key: string; best_score: number; best_stars: number; passed: number; completions: number }

export async function progressMap(env: Env, profileId: string): Promise<Map<string, ProgressRow>> {
  const rows = await env.DB.prepare('SELECT level_key, best_score, best_stars, passed, completions FROM level_progress WHERE profile_id = ?').bind(profileId).all<ProgressRow>();
  return new Map(rows.results.map((r) => [r.level_key, r]));
}

export function isUnlocked(grade: Grade, world: number, level: number, prog: Map<string, ProgressRow>): boolean {
  if (level === 1) return true;
  return !!prog.get(levelKey(grade, world, level - 1))?.passed;
}

playRoutes.get('/profiles/:id/map', async (c) => {
  const p = await requireProfile(c, c.req.param('id'));
  const grade = p.grade;
  const prog = await progressMap(c.env, p.id);
  const xp = await c.env.DB.prepare('SELECT COALESCE(SUM(amount),0) AS xp FROM xp_ledger WHERE profile_id = ?').bind(p.id).first<{ xp: number }>();
  const stickers = await c.env.DB.prepare('SELECT COUNT(*) AS n FROM reward_grants WHERE profile_id = ?').bind(p.id).first<{ n: number }>();
  const accRows = await c.env.DB.prepare("SELECT reward_id FROM reward_grants WHERE profile_id = ? AND reward_id LIKE 'acc-%'").bind(p.id).all<{ reward_id: string }>();
  const accessories = accRows.results.map((r) => REWARDS.find((x) => x.id === r.reward_id)?.art).filter(Boolean);
  const due = await c.env.DB.prepare('SELECT COUNT(*) AS n FROM review_queue WHERE profile_id = ? AND due_at <= ?').bind(p.id, now()).first<{ n: number }>();
  const placement = p.placement_json ? JSON.parse(p.placement_json) : null;
  const dayStart = Date.parse(`${klDay(now())}T00:00:00+08:00`);
  const today = await c.env.DB.prepare('SELECT COALESCE(SUM(active_ms),0) AS ms FROM answer_events WHERE profile_id = ? AND created_at >= ?').bind(p.id, dayStart).first<{ ms: number }>();
  const fam = await c.env.DB.prepare('SELECT settings_json FROM parent_settings WHERE account_id = ?').bind(p.account_id).first<{ settings_json: string }>();
  const famSettings = JSON.parse(fam?.settings_json ?? '{}');
  let totalStars = 0;
  const worlds = WORLDS.map((w) => {
    let current: string | null = null;
    const levels = Array.from({ length: LEVELS_PER_WORLD }, (_, i) => {
      const l = i + 1;
      const sum = levelSummary(grade, w.id, l);
      const pr = prog.get(sum.key);
      const stars = pr?.best_stars ?? 0;
      totalStars += stars;
      const unlocked = isUnlocked(grade, w.id, l, prog);
      let status: 'locked' | 'unlocked' | 'current' | 'completed' | 'mastered' = 'locked';
      if (pr?.passed) status = stars === 3 ? 'mastered' : 'completed';
      else if (unlocked) {
        status = current ? 'unlocked' : 'current';
        current = current ?? sum.key;
      }
      return { key: sum.key, level: l, status, stars, bestScore: pr?.best_score ?? null, isCheckpoint: sum.isCheckpoint, skillName: sum.skillName, track: sum.track };
    });
    return { ...w, levels, passed: levels.filter((x) => x.status === 'completed' || x.status === 'mastered').length };
  });
  return c.json({
    profile: { id: p.id, nickname: p.nickname, grade, avatar: p.avatar, settings: JSON.parse(p.settings_json || '{}'), accessories },
    worlds,
    totals: { stars: totalStars, xp: xp?.xp ?? 0, stickers: stickers?.n ?? 0, reviewDue: due?.n ?? 0, todayActiveMin: Math.round((today?.ms ?? 0) / 60000) },
    family: { dailyLimitMin: Number(famSettings.dailyLimitMin ?? 0), breakReminderMin: Number(famSettings.breakReminderMin ?? 20), leaderboardEnabled: !!famSettings.leaderboardEnabled, familyRanking: famSettings.familyRanking !== false },
    placement,
  });
});

playRoutes.get('/profiles/:id/collection', async (c) => {
  const p = await requireProfile(c, c.req.param('id'));
  const owned = await c.env.DB.prepare('SELECT reward_id, granted_at FROM reward_grants WHERE profile_id = ?').bind(p.id).all<{ reward_id: string; granted_at: number }>();
  const map = new Map(owned.results.map((r) => [r.reward_id, r.granted_at]));
  const certs = await c.env.DB.prepare('SELECT kind, scope, issued_at FROM certificates WHERE profile_id = ?').bind(p.id).all<any>();
  return c.json({
    rewards: REWARDS.map((r) => ({ ...r, owned: map.has(r.id), grantedAt: map.get(r.id) ?? null })),
    certificates: certs.results,
  });
});

// ------------------------------------------------------------------ Percubaan

async function levelQuestionIds(env: Env, key: string): Promise<string[]> {
  const rows = await env.DB.prepare('SELECT id, idx, variant FROM question_versions WHERE level_key = ? AND disabled = 0 ORDER BY idx, variant').bind(key).all<{ id: string; idx: number; variant: number }>();
  const lk = parseLevelKey(key)!;
  const out: string[] = [];
  for (let i = 1; i <= 5; i++) {
    const r = rows.results.find((x) => x.idx === i);
    out.push(r ? r.id : `1.0.0|${levelKey(lk.grade, lk.world, lk.level)}|q${i}`);
  }
  return out;
}

async function createAttempt(env: Env, profileId: string, deviceId: string | null, mode: 'level' | 'practice' | 'placement', ids: string[], clientAttemptId: string, levelK: string | null, meta: unknown) {
  const existing = await env.DB.prepare('SELECT id, question_ids_json, finished_at FROM attempts WHERE profile_id = ? AND client_attempt_id = ?').bind(profileId, clientAttemptId).first<{ id: string; question_ids_json: string; finished_at: number | null }>();
  if (existing) return { attemptId: existing.id, ids: JSON.parse(existing.question_ids_json) as string[], finished: !!existing.finished_at };
  const id = newId('at');
  await env.DB.prepare('INSERT INTO attempts (id, profile_id, mode, level_key, practice_meta, question_ids_json, device_id, client_attempt_id, started_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)')
    .bind(id, profileId, mode, levelK, meta ? JSON.stringify(meta) : null, JSON.stringify(ids), deviceId, clientAttemptId, now())
    .run();
  return { attemptId: id, ids, finished: false };
}

function publicQuestions(ids: string[]) {
  return ids.map((id) => {
    const q = questionFromId(id);
    if (!q) throw new HttpError(500, 'soalan_rosak');
    return q.pub;
  });
}

const clientAttemptIdSchema = z.string().regex(/^[A-Za-z0-9_-]{8,64}$/);

playRoutes.post('/profiles/:id/attempts', async (c) => {
  const s = requireSession(c);
  const p = await requireProfile(c, c.req.param('id'));
  const body = z.object({ levelKey: z.string(), clientAttemptId: clientAttemptIdSchema }).parse(await c.req.json());
  const lk = parseLevelKey(body.levelKey);
  if (!lk || lk.grade !== p.grade) throw new HttpError(400, 'level_tidak_sah');
  const prog = await progressMap(c.env, p.id);
  if (!isUnlocked(lk.grade, lk.world, lk.level, prog)) throw new HttpError(403, 'level_berkunci', 'Level ini belum dibuka.');
  const ids = await levelQuestionIds(c.env, body.levelKey);
  const a = await createAttempt(c.env, p.id, s.deviceId, 'level', ids, body.clientAttemptId, body.levelKey, null);
  return c.json({ attemptId: a.attemptId, finished: a.finished, level: levelSummary(lk.grade, lk.world, lk.level), questions: publicQuestions(a.ids) });
});

playRoutes.post('/profiles/:id/practice', async (c) => {
  const s = requireSession(c);
  const p = await requireProfile(c, c.req.param('id'));
  const body = z.object({ mode: z.enum(['mistakes', 'skill', 'mixed']), world: z.number().int().min(1).max(8).optional(), clientAttemptId: clientAttemptIdSchema }).parse(await c.req.json());
  let errorTag: ErrorTag | undefined;
  if (body.mode === 'mistakes') {
    const r = await c.env.DB.prepare('SELECT error_tag FROM review_queue WHERE profile_id = ? ORDER BY (due_at <= ?) DESC, misses DESC, due_at LIMIT 1').bind(p.id, now()).first<{ error_tag: ErrorTag }>();
    if (!r) throw new HttpError(404, 'tiada_kesalahan', 'Tiada kesalahan untuk dilatih. Hebat!');
    errorTag = r.error_tag;
  }
  const prog = await progressMap(c.env, p.id);
  const maxLevel = Math.max(2, ...[...prog.values()].filter((x) => x.passed).map((x) => parseLevelKey(x.level_key)!.level + 1));
  const ids = practiceSet(p.grade, body.mode, { errorTag, world: body.world, seed: randomToken(6), maxLevel: Math.min(9, maxLevel) });
  const a = await createAttempt(c.env, p.id, s.deviceId, 'practice', ids, body.clientAttemptId, null, { mode: body.mode, errorTag, world: body.world });
  return c.json({ attemptId: a.attemptId, finished: a.finished, practice: { mode: body.mode, errorTag }, questions: publicQuestions(a.ids) });
});

playRoutes.post('/profiles/:id/placement', async (c) => {
  const s = requireSession(c);
  const p = await requireProfile(c, c.req.param('id'));
  const body = z.object({ clientAttemptId: clientAttemptIdSchema }).parse(await c.req.json());
  const a = await createAttempt(c.env, p.id, s.deviceId, 'placement', placementIds(p.grade), body.clientAttemptId, null, null);
  return c.json({ attemptId: a.attemptId, finished: a.finished, questions: publicQuestions(a.ids) });
});

playRoutes.post('/profiles/:id/placement/skip', async (c) => {
  const p = await requireProfile(c, c.req.param('id'));
  await c.env.DB.prepare('UPDATE child_profiles SET placement_json = ? WHERE id = ? AND placement_json IS NULL').bind(JSON.stringify({ skipped: true, recommendedWorld: 1, at: now() }), p.id).run();
  return c.json({ ok: true });
});

interface AttemptRow { id: string; profile_id: string; mode: 'level' | 'practice' | 'placement'; level_key: string | null; practice_meta: string | null; question_ids_json: string; finished_at: number | null; result_json: string | null; started_at: number }

async function loadAttempt(c: Parameters<typeof requireProfile>[0], attemptId: string): Promise<AttemptRow & { grade: Grade }> {
  const a = await c.env.DB.prepare('SELECT * FROM attempts WHERE id = ?').bind(attemptId).first<AttemptRow>();
  if (!a) throw new HttpError(404, 'percubaan_tiada');
  const p = await requireProfile(c, a.profile_id); // semakan pemilikan + skop
  return { ...a, grade: p.grade };
}

playRoutes.post('/attempts/:aid/hint', async (c) => {
  const a = await loadAttempt(c, c.req.param('aid'));
  const { qIndex, level } = z.object({ qIndex: z.number().int().min(0).max(9), level: z.number().int().min(1).max(3) }).parse(await c.req.json());
  const ids: string[] = JSON.parse(a.question_ids_json);
  if (qIndex >= ids.length) throw new HttpError(400, 'indeks_tidak_sah');
  if (a.finished_at) throw new HttpError(409, 'sudah_tamat');
  if (level > 1) {
    const prev = await c.env.DB.prepare('SELECT 1 FROM hint_events WHERE attempt_id = ? AND q_index = ? AND level = ?').bind(a.id, qIndex, level - 1).first();
    if (!prev) throw new HttpError(400, 'petunjuk_berperingkat', 'Lihat petunjuk sebelumnya dahulu.');
  }
  await c.env.DB.prepare('INSERT OR IGNORE INTO hint_events (attempt_id, q_index, level, created_at) VALUES (?, ?, ?, ?)').bind(a.id, qIndex, level, now()).run();
  const q = questionFromId(ids[qIndex])!;
  return c.json({ level, text: q.hints[level - 1], reveals: level === 3 });
});

playRoutes.post('/attempts/:aid/answer', async (c) => {
  const a = await loadAttempt(c, c.req.param('aid'));
  const body = z.object({ qIndex: z.number().int().min(0).max(9), tryNo: z.union([z.literal(1), z.literal(2)]), response: responseSchema, activeMs: z.number().int().min(0).max(3_600_000).optional() }).parse(await c.req.json());
  const ids: string[] = JSON.parse(a.question_ids_json);
  if (body.qIndex >= ids.length) throw new HttpError(400, 'indeks_tidak_sah');
  const q = questionFromId(ids[body.qIndex])!;
  const existing = await c.env.DB.prepare('SELECT correct, error_tag, response_json FROM answer_events WHERE attempt_id = ? AND q_index = ? AND try_no = ?').bind(a.id, body.qIndex, body.tryNo).first<{ correct: number; error_tag: string | null; response_json: string }>();
  const build = (correct: boolean, errorTag: string | null, wrongIds: string[]) => {
    const done = correct || body.tryNo === 2;
    return {
      correct,
      errorTag,
      wrongIds,
      explain: q.explain,
      done,
      ...(done && !correct ? { answerText: q.answerText, worked: q.hints[2], solution: correctResponse(q) } : {}),
    };
  };
  if (existing) {
    // idempotent: permintaan berulang memulangkan keputusan asal
    const g = gradeResponse(q, JSON.parse(existing.response_json));
    return c.json({ ...build(!!existing.correct, existing.error_tag, g.wrongIds), replay: true });
  }
  if (a.finished_at) throw new HttpError(409, 'sudah_tamat');
  if (body.tryNo === 2) {
    const first = await c.env.DB.prepare('SELECT correct FROM answer_events WHERE attempt_id = ? AND q_index = ? AND try_no = 1').bind(a.id, body.qIndex).first<{ correct: number }>();
    if (!first || first.correct) throw new HttpError(400, 'cubaan_tidak_sah');
  }
  const hint = await c.env.DB.prepare('SELECT MAX(level) AS lv FROM hint_events WHERE attempt_id = ? AND q_index = ?').bind(a.id, body.qIndex).first<{ lv: number | null }>();
  const g = gradeResponse(q, body.response);
  const lk = a.level_key ? parseLevelKey(a.level_key) : null;
  const meta = a.practice_meta ? JSON.parse(a.practice_meta) : null;
  const transfer = (lk && lk.level >= 9) || a.mode === 'placement' || meta?.mode === 'mixed';
  const t = now();
  const ins = await c.env.DB.prepare(
    `INSERT OR IGNORE INTO answer_events (id, attempt_id, profile_id, question_id, q_index, try_no, correct, error_tag, hint_level, skill_id, areas, is_transfer, response_json, active_ms, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).bind(newId('ev'), a.id, a.profile_id, ids[body.qIndex], body.qIndex, body.tryNo, g.correct ? 1 : 0, g.errorTag, hint?.lv ?? 0, q.pub.skillId, JSON.stringify(q.pub.areas), transfer ? 1 : 0, JSON.stringify(body.response), Math.min(body.activeMs ?? 0, 300_000), t).run();
  if (!ins.meta.changes) {
    const again = await c.env.DB.prepare('SELECT correct, error_tag FROM answer_events WHERE attempt_id = ? AND q_index = ? AND try_no = ?').bind(a.id, body.qIndex, body.tryNo).first<{ correct: number; error_tag: string | null }>();
    return c.json({ ...build(!!again?.correct, again?.error_tag ?? null, g.wrongIds), replay: true });
  }
  return c.json(build(g.correct, g.errorTag, g.wrongIds));
});

playRoutes.post('/attempts/:aid/finish', async (c) => {
  const a = await loadAttempt(c, c.req.param('aid'));
  if (a.finished_at && a.result_json) return c.json({ ...JSON.parse(a.result_json), replay: true });
  const result = await finalizeAttempt(c.env, a);
  return c.json(result);
});

// ------------------------------------------------------------------ Finalisasi (idempotent)

export async function finalizeAttempt(env: Env, a: AttemptRow & { grade: Grade }) {
  const DB = env.DB;
  const ids: string[] = JSON.parse(a.question_ids_json);
  const evs = await DB.prepare('SELECT q_index, try_no, correct, error_tag, hint_level, active_ms FROM answer_events WHERE attempt_id = ?').bind(a.id).all<{ q_index: number; try_no: number; correct: number; error_tag: ErrorTag | null; hint_level: number; active_ms: number }>();
  const hints = await DB.prepare('SELECT q_index, MAX(level) AS lv FROM hint_events WHERE attempt_id = ? GROUP BY q_index').bind(a.id).all<{ q_index: number; lv: number }>();
  const hintMax = new Map(hints.results.map((h) => [h.q_index, h.lv]));
  let score = 0;
  let hintedCorrect = 0;
  let corrected = 0;
  let anyReveal = false;
  const wrongTags: ErrorTag[] = [];
  let activeMs = 0;
  for (let i = 0; i < ids.length; i++) {
    const t1 = evs.results.find((e) => e.q_index === i && e.try_no === 1);
    const t2 = evs.results.find((e) => e.q_index === i && e.try_no === 2);
    if (!t1 || (!t1.correct && !t2)) throw new HttpError(400, 'belum_selesai', 'Jawab semua soalan dahulu.');
    activeMs += t1.active_ms + (t2?.active_ms ?? 0);
    const revealedBeforeFirst = t1.hint_level >= 3;
    if (hintMax.get(i) === 3) anyReveal = true;
    if (t1.correct && !revealedBeforeFirst) {
      score++;
      if (t1.hint_level > 0) hintedCorrect++;
    } else {
      if (t2?.correct) corrected++;
      if (t1.error_tag && t1.error_tag !== 'unknown') wrongTags.push(t1.error_tag);
    }
  }
  const total = ids.length;
  const t = now();
  const stmts: D1PreparedStatement[] = [];
  const newRewards: { id: string; name: string; kind: string; art: string; criteria: string }[] = [];
  let xpGained = 0;
  const lk = a.level_key ? parseLevelKey(a.level_key) : null;
  const meta = a.practice_meta ? JSON.parse(a.practice_meta) : null;
  const result: Record<string, unknown> = { mode: a.mode, score, total, firstTryPct: Math.round((score / total) * 100), hintedCorrect, corrected, activeMs };

  const xpOwned = new Set((await DB.prepare('SELECT source_key FROM xp_ledger WHERE profile_id = ?').bind(a.profile_id).all<{ source_key: string }>()).results.map((r) => r.source_key));
  const addXp = (key: string, amount: number) => {
    stmts.push(DB.prepare('INSERT OR IGNORE INTO xp_ledger (profile_id, source_key, amount, created_at) VALUES (?, ?, ?, ?)').bind(a.profile_id, key, amount, t));
    if (!xpOwned.has(key)) xpGained += amount;
    xpOwned.add(key);
  };
  const owned = new Set((await DB.prepare('SELECT reward_id FROM reward_grants WHERE profile_id = ?').bind(a.profile_id).all<{ reward_id: string }>()).results.map((r) => r.reward_id));
  const grant = (rewardId: string, sourceKey: string) => {
    if (owned.has(rewardId)) return;
    const def = REWARDS.find((r) => r.id === rewardId);
    if (!def) return;
    owned.add(rewardId);
    stmts.push(DB.prepare('INSERT OR IGNORE INTO reward_grants (id, profile_id, reward_id, source_key, granted_at) VALUES (?, ?, ?, ?, ?)').bind(newId('rg'), a.profile_id, rewardId, sourceKey, t));
    newRewards.push({ id: def.id, name: def.name, kind: def.kind, art: def.art, criteria: def.criteria });
  };

  if (a.mode === 'level' && lk && a.level_key) {
    const stars = starsFor(score);
    const passed = score >= UNLOCK_MIN_SCORE;
    const prev = await DB.prepare('SELECT best_score, best_stars, passed, first_completed_at FROM level_progress WHERE profile_id = ? AND level_key = ?').bind(a.profile_id, a.level_key).first<{ best_score: number; best_stars: number; passed: number; first_completed_at: number | null }>();
    const prevStars = prev?.best_stars ?? 0;
    const firstCompletion = !prev?.first_completed_at;
    stmts.push(DB.prepare(
      `INSERT INTO level_progress (profile_id, level_key, best_score, best_stars, completions, passed, first_completed_at, last_played_at)
       VALUES (?1, ?2, ?3, ?4, 1, ?5, ?6, ?6)
       ON CONFLICT(profile_id, level_key) DO UPDATE SET
         best_score = MAX(best_score, ?3), best_stars = MAX(best_stars, ?4), passed = MAX(passed, ?5),
         completions = (SELECT COUNT(*) FROM attempts WHERE profile_id = ?1 AND level_key = ?2 AND finished_at IS NOT NULL),
         first_completed_at = COALESCE(first_completed_at, ?6), last_played_at = ?6`,
    ).bind(a.profile_id, a.level_key, score, stars, passed ? 1 : 0, t));
    addXp(`lvl:${a.level_key}:complete`, 30);
    for (let s = 1; s <= stars; s++) addXp(`lvl:${a.level_key}:star${s}`, 20);
    // ranking: hanya bintang unik baharu
    for (let s = prevStars + 1; s <= stars; s++) {
      stmts.push(DB.prepare('INSERT OR IGNORE INTO leaderboard_events (profile_id, source_key, grade, stars, week_key, month_key, created_at) VALUES (?, ?, ?, 1, ?, ?, ?)')
        .bind(a.profile_id, `lvl:${a.level_key}:star${s}`, a.grade, klWeekKey(t), klMonthKey(t), t));
    }
    if (firstCompletion) {
      const next = REWARDS.filter((r) => r.id.startsWith('st-') && !owned.has(r.id)).sort((x, y) => x.sort - y.sort)[0];
      if (next) grant(next.id, `first:${a.level_key}`);
    }
    if (score === total && !anyReveal) grant(`perfect-w${lk.world}`, `perfect:w${lk.world}`);
    if (lk.level === LEVELS_PER_WORLD && passed) grant(`trophy-w${lk.world}`, `trophy:w${lk.world}`);
    if (stars === 0) grant('usaha', 'usaha');
    const totalStarsRow = await DB.prepare('SELECT COALESCE(SUM(best_stars),0) AS s FROM level_progress WHERE profile_id = ? AND level_key != ?').bind(a.profile_id, a.level_key).first<{ s: number }>();
    const totalStars = (totalStarsRow?.s ?? 0) + Math.max(prevStars, stars);
    for (const [need, id] of STAR_ACCESSORIES) if (totalStars >= need) grant(id, `acc:${id}`);
    // sijil dunia
    const prog = await progressMap(env, a.profile_id);
    prog.set(a.level_key, { level_key: a.level_key, best_score: Math.max(prev?.best_score ?? 0, score), best_stars: Math.max(prevStars, stars), passed: passed || prev?.passed ? 1 : 0, completions: 1 });
    const worldDone = (w: number) => Array.from({ length: LEVELS_PER_WORLD }, (_, i) => prog.get(levelKey(a.grade, w, i + 1))?.passed).every(Boolean);
    const certs: string[] = [];
    if (worldDone(lk.world)) {
      stmts.push(DB.prepare('INSERT OR IGNORE INTO certificates (id, profile_id, kind, scope, serial, issued_at) VALUES (?, ?, ?, ?, ?, ?)')
        .bind(newId('ce'), a.profile_id, 'world', `g${a.grade}-w${lk.world}`, `MFM-${klDay(t).replace(/-/g, '')}-${randomToken(5).toUpperCase().replace(/[-_]/g, 'X')}`, t));
      certs.push(`g${a.grade}-w${lk.world}`);
      if (WORLDS.every((w) => worldDone(w.id))) {
        stmts.push(DB.prepare('INSERT OR IGNORE INTO certificates (id, profile_id, kind, scope, serial, issued_at) VALUES (?, ?, ?, ?, ?, ?)')
          .bind(newId('ce'), a.profile_id, 'champion', `g${a.grade}`, `MFM-J-${klDay(t).replace(/-/g, '')}-${randomToken(5).toUpperCase().replace(/[-_]/g, 'X')}`, t));
        certs.push(`g${a.grade}`);
      }
    }
    const nextKey = lk.level < LEVELS_PER_WORLD ? levelKey(lk.grade, lk.world, lk.level + 1) : null;
    Object.assign(result, {
      levelKey: a.level_key,
      skillName: levelSummary(lk.grade, lk.world, lk.level).skillName,
      stars,
      previousBestStars: prevStars,
      bestStars: Math.max(prevStars, stars),
      passed,
      unlockedNext: passed && !prev?.passed && nextKey ? nextKey : null,
      worldCertificate: certs.length ? certs : null,
    });
  } else if (a.mode === 'practice') {
    const today = klDay(t);
    const doneToday = await DB.prepare("SELECT COUNT(*) AS n FROM xp_ledger WHERE profile_id = ? AND source_key LIKE ?").bind(a.profile_id, `practice:${today}:%`).first<{ n: number }>();
    if ((doneToday?.n ?? 0) < 5) addXp(`practice:${today}:${a.id}`, 5 * score);
    // Ulang kaji berjarak bagi tag yang dilatih
    if (meta?.errorTag) {
      const rq = await DB.prepare('SELECT interval_idx FROM review_queue WHERE profile_id = ? AND error_tag = ?').bind(a.profile_id, meta.errorTag).first<{ interval_idx: number }>();
      if (rq) {
        const good = score >= 4;
        const idx = good ? Math.min(rq.interval_idx + 1, REVIEW_INTERVALS.length) : 0;
        if (good && idx >= REVIEW_INTERVALS.length) {
          stmts.push(DB.prepare('DELETE FROM review_queue WHERE profile_id = ? AND error_tag = ?').bind(a.profile_id, meta.errorTag));
        } else {
          stmts.push(DB.prepare('UPDATE review_queue SET interval_idx = ?, due_at = ?, updated_at = ? WHERE profile_id = ? AND error_tag = ?')
            .bind(idx, t + REVIEW_INTERVALS[Math.min(idx, REVIEW_INTERVALS.length - 1)] * 86400_000, t, a.profile_id, meta.errorTag));
        }
      }
    }
    Object.assign(result, { practice: meta });
  } else if (a.mode === 'placement') {
    const byWorld: Record<number, boolean> = {};
    for (let i = 0; i < ids.length; i++) {
      const t1 = evs.results.find((e) => e.q_index === i && e.try_no === 1);
      byWorld[(i % 8) + 1] = (byWorld[(i % 8) + 1] ?? true) && !!t1?.correct;
    }
    const recommendedWorld = WORLDS.find((w) => !byWorld[w.id])?.id ?? 8;
    const placement = { score, total, recommendedWorld, at: t, note: 'Cadangan permulaan sahaja – bukan peperiksaan atau diagnosis.' };
    stmts.push(DB.prepare('UPDATE child_profiles SET placement_json = ? WHERE id = ?').bind(JSON.stringify(placement), a.profile_id));
    Object.assign(result, { placement });
  }

  // Baris gilir ulang kaji daripada kesalahan percubaan pertama (bukti interaksi sahaja)
  if (a.mode !== 'placement') {
    for (const tag of new Set(wrongTags)) {
      stmts.push(DB.prepare(
        `INSERT INTO review_queue (profile_id, error_tag, skill_id, due_at, interval_idx, misses, updated_at) VALUES (?1, ?2, ?3, ?4, 0, 1, ?5)
         ON CONFLICT(profile_id, error_tag) DO UPDATE SET misses = misses + 1, interval_idx = 0, due_at = MIN(due_at, ?4), updated_at = ?5`,
      ).bind(a.profile_id, tag, a.level_key ?? 'latihan', t + REVIEW_INTERVALS[0] * 86400_000, t));
    }
  }

  // Konsisten: 3 hari berbeza
  const days = await DB.prepare("SELECT DISTINCT date((finished_at + 28800000) / 1000, 'unixepoch') AS d FROM attempts WHERE profile_id = ? AND finished_at IS NOT NULL").bind(a.profile_id).all<{ d: string }>();
  const daySet = new Set(days.results.map((r) => r.d));
  daySet.add(klDay(t));
  if (daySet.size >= 3) grant('konsisten', 'konsisten');

  const topTag = wrongTags[0] ?? null;
  Object.assign(result, {
    xpGained,
    rewards: newRewards,
    reviewSuggestion: topTag ? { errorTag: topTag } : null,
    finishedAt: t,
  });
  const fin = await DB.prepare('UPDATE attempts SET finished_at = ?, active_ms = ?, result_json = ? WHERE id = ? AND finished_at IS NULL').bind(t, activeMs, JSON.stringify(result), a.id).run();
  if (!fin.meta.changes) {
    // percubaan serentak sudah memuktamadkan: pulangkan keputusan tersimpan, jangan beri ganjaran lagi
    const row = await DB.prepare('SELECT result_json FROM attempts WHERE id = ?').bind(a.id).first<{ result_json: string }>();
    return { ...JSON.parse(row!.result_json), replay: true };
  }
  if (stmts.length) await DB.batch(stmts);
  await updateMastery(env, a.profile_id);
  return result;
}

export async function updateMastery(env: Env, profileId: string) {
  const evs = await env.DB.prepare('SELECT question_id, areas, correct, hint_level, is_transfer, created_at FROM answer_events WHERE profile_id = ? AND try_no = 1 ORDER BY created_at DESC LIMIT 400').bind(profileId).all<any>();
  const list: MasteryEvent[] = evs.results.reverse().map((e) => ({ questionId: e.question_id, areas: JSON.parse(e.areas) as SkillArea[], correct: !!e.correct, hinted: e.hint_level > 0, day: klDay(e.created_at), transfer: !!e.is_transfer }));
  const m = computeMastery(list);
  const t = now();
  await env.DB.batch(m.map((x) => env.DB.prepare(
    `INSERT INTO skill_mastery (profile_id, area, status, first_try_correct, independent_items, total_items, sessions, updated_at) VALUES (?1, ?2, ?3, ?4, ?4, ?5, ?6, ?7)
     ON CONFLICT(profile_id, area) DO UPDATE SET status = ?3, first_try_correct = ?4, independent_items = ?4, total_items = ?5, sessions = ?6, updated_at = ?7`,
  ).bind(profileId, x.area, x.status, x.independentCorrect, x.items, x.sessions, t)));
  return m;
}

// ------------------------------------------------------------------ Ulang kaji & ranking

playRoutes.get('/profiles/:id/review', async (c) => {
  const p = await requireProfile(c, c.req.param('id'));
  const rows = await c.env.DB.prepare('SELECT error_tag, due_at, misses, interval_idx FROM review_queue WHERE profile_id = ? ORDER BY due_at').bind(p.id).all<any>();
  return c.json({ items: rows.results.map((r) => ({ ...r, due: r.due_at <= now() })) });
});

function rankRows<T extends { score: number }>(rows: T[]): (T & { rank: number })[] {
  const sorted = rows.slice().sort((a, b) => b.score - a.score);
  let rank = 0;
  let prev = -1;
  return sorted.map((r, i) => {
    if (r.score !== prev) rank = i + 1;
    prev = r.score;
    return { ...r, rank };
  });
}

playRoutes.get('/profiles/:id/leaderboard', async (c) => {
  const p = await requireProfile(c, c.req.param('id'));
  const period = c.req.query('period') === 'month' ? 'month' : 'week';
  const settingsRow = await c.env.DB.prepare('SELECT settings_json FROM parent_settings WHERE account_id = ?').bind(p.account_id).first<{ settings_json: string }>();
  const settings = JSON.parse(settingsRow?.settings_json ?? '{}');
  const t = now();
  const key = period === 'week' ? klWeekKey(t) : klMonthKey(t);
  const col = period === 'week' ? 'week_key' : 'month_key';
  let family: unknown[] = [];
  if (settings.familyRanking !== false) {
    const fam = await c.env.DB.prepare(
      `SELECT cp.id, cp.nickname, cp.avatar, cp.grade, COALESCE(SUM(le.stars),0) AS score FROM child_profiles cp
       LEFT JOIN leaderboard_events le ON le.profile_id = cp.id AND le.${col} = ? WHERE cp.account_id = ? AND cp.deleted_at IS NULL GROUP BY cp.id`,
    ).bind(key, p.account_id).all<any>();
    family = rankRows(fam.results).map((r) => ({ nickname: r.nickname, avatar: r.avatar, grade: r.grade, score: r.score, rank: r.rank, me: r.id === p.id }));
  }
  let community: unknown[] | null = null;
  if (settings.leaderboardEnabled && p.leaderboard_opt_in) {
    const rows = await c.env.DB.prepare(
      `SELECT le.profile_id, cp.rank_name, cp.avatar, SUM(le.stars) AS score FROM leaderboard_events le
       JOIN child_profiles cp ON cp.id = le.profile_id AND cp.leaderboard_opt_in = 1 AND cp.deleted_at IS NULL
       JOIN parent_settings ps ON ps.account_id = cp.account_id AND json_extract(ps.settings_json, '$.leaderboardEnabled') = 1
       WHERE le.grade = ? AND le.${col} = ? GROUP BY le.profile_id ORDER BY score DESC LIMIT 50`,
    ).bind(p.grade, key).all<any>();
    community = rankRows(rows.results).map((r) => ({ name: r.rank_name, avatar: r.avatar, score: r.score, rank: r.rank, me: r.profile_id === p.id }));
  }
  return c.json({ period, key, family, community, communityEnabled: community !== null, timezone: 'Asia/Kuala_Lumpur' });
});
