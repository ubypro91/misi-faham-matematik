import { Hono } from 'hono';
import { z } from 'zod';
import { requireAdmin } from '../app.ts';
import { HttpError, audit, type AppEnv } from '../lib.ts';
import { questionFromId } from '../../shared/content/levels.ts';
import { correctResponse } from '../../shared/grading.ts';

/** Admin kandungan – peranan terasing & diaudit. Tiada data peribadi anak didedahkan. */
export const adminRoutes = new Hono<AppEnv>();

adminRoutes.get('/questions', async (c) => {
  requireAdmin(c);
  const grade = Number(c.req.query('grade') ?? 1);
  const world = Number(c.req.query('world') ?? 1);
  const level = Number(c.req.query('level') ?? 1);
  const key = `g${grade}-w${world}-l${level}`;
  const rows = await c.env.DB.prepare('SELECT * FROM question_versions WHERE level_key = ? ORDER BY idx, variant').bind(key).all<any>();
  return c.json({
    levelKey: key,
    questions: rows.results.map((r) => {
      const q = questionFromId(r.id);
      return { ...r, preview: q ? { pub: q.pub, answerText: q.answerText, hints: q.hints, explain: q.explain, solution: correctResponse(q) } : null };
    }),
  });
});

adminRoutes.patch('/questions/:id', async (c) => {
  const s = requireAdmin(c);
  const id = decodeURIComponent(c.req.param('id'));
  const body = z.object({ reviewStatus: z.enum(['draft', 'review', 'published']).optional(), disabled: z.boolean().optional() }).parse(await c.req.json());
  const row = await c.env.DB.prepare('SELECT * FROM question_versions WHERE id = ?').bind(id).first<any>();
  if (!row) throw new HttpError(404, 'tiada');
  const stmts = [c.env.DB.prepare('UPDATE question_versions SET review_status = COALESCE(?, review_status), disabled = COALESCE(?, disabled) WHERE id = ?')
    .bind(body.reviewStatus ?? null, body.disabled === undefined ? null : body.disabled ? 1 : 0, id)];
  if (body.disabled) {
    // Gantikan dengan varian baharu (draf) supaya level kekal 5 soalan; percubaan lama masih merujuk ID asal.
    const nextVariant = row.variant + 1;
    const newId = `${row.content_version}|${row.level_key}|q${row.idx}|v${nextVariant}`;
    const q = questionFromId(newId);
    if (q) stmts.push(c.env.DB.prepare('INSERT OR IGNORE INTO question_versions (id, content_version, level_key, idx, variant, type, kind, skill_id, content_hash, review_status, provenance) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, \'draft\', ?)')
      .bind(newId, row.content_version, row.level_key, row.idx, nextVariant, q.pub.type, q.pub.kind, row.skill_id, 'variant', `ganti:${id}`));
  }
  await c.env.DB.batch(stmts);
  await audit(c.env, s.accountId, 'question.update', id, body);
  return c.json({ ok: true });
});

adminRoutes.get('/stats', async (c) => {
  requireAdmin(c);
  // Agregat sahaja – tiada ID/nama anak.
  const byWorld = await c.env.DB.prepare(
    `SELECT substr(question_id, instr(question_id, '-w') + 2, 1) AS world, COUNT(*) AS n, SUM(correct) AS correct
     FROM answer_events WHERE try_no = 1 AND question_id LIKE '1.0.0|%' GROUP BY world`,
  ).all<any>();
  const counts = await c.env.DB.prepare("SELECT review_status, disabled, COUNT(*) AS n FROM question_versions GROUP BY review_status, disabled").all<any>();
  const tags = await c.env.DB.prepare('SELECT error_tag, COUNT(*) AS n FROM answer_events WHERE try_no = 1 AND correct = 0 GROUP BY error_tag').all<any>();
  return c.json({ byWorld: byWorld.results, questionStatus: counts.results, errorTags: tags.results });
});

adminRoutes.get('/audit', async (c) => {
  requireAdmin(c);
  const rows = await c.env.DB.prepare('SELECT action, target, meta_json, created_at FROM audit_events ORDER BY created_at DESC LIMIT 200').all<any>();
  return c.json({ events: rows.results });
});

adminRoutes.get('/export', async (c) => {
  requireAdmin(c);
  const rows = await c.env.DB.prepare('SELECT * FROM question_versions ORDER BY level_key, idx, variant').all<any>();
  const out = rows.results.map((r) => {
    const q = questionFromId(r.id);
    return { meta: r, question: q?.pub, answerText: q?.answerText, hints: q?.hints };
  });
  return new Response(JSON.stringify(out), { headers: { 'content-type': 'application/json', 'content-disposition': 'attachment; filename="kandungan.json"' } });
});
