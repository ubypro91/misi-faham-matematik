import { Hono } from 'hono';
import { z } from 'zod';
import { HttpError, clientIp, rateLimit, type AppEnv } from '../lib.ts';
import { generateLevel, questionFromId } from '../../shared/content/levels.ts';
import { correctResponse, gradeResponse } from '../../shared/grading.ts';
import { parseLevelKey } from '../../shared/config.ts';
import type { QuestionResponse } from '../../shared/types.ts';

/**
 * Demo awam tanpa akaun (untuk embed). Tiada data disimpan. Jawapan kekal di server.
 * Hanya level 1–3 setiap dunia.
 */
export const demoRoutes = new Hono<AppEnv>();

const DEMO_MAX_LEVEL = 3;

function demoQuestion(id: string) {
  const lk = parseLevelKey(id.split('|')[1] ?? '');
  if (!lk || lk.level > DEMO_MAX_LEVEL || id.startsWith('p|') || id.startsWith('pl|')) throw new HttpError(400, 'bukan_demo');
  const q = questionFromId(id);
  if (!q) throw new HttpError(400, 'soalan_tiada');
  return q;
}

demoRoutes.get('/level', (c) => {
  const grade = Number(c.req.query('grade') ?? 1);
  const world = Number(c.req.query('world') ?? 1);
  const level = Number(c.req.query('level') ?? 1);
  if (![1, 2, 3, 4].includes(grade) || world < 1 || world > 8 || level < 1 || level > DEMO_MAX_LEVEL) throw new HttpError(400, 'bukan_demo');
  return c.json({ questions: generateLevel(grade as 1, world, level).map((q) => q.pub) });
});

demoRoutes.post('/check', async (c) => {
  if (!(await rateLimit(c.env, `demo:${clientIp(c)}`, 600, 3600))) throw new HttpError(429, 'terlalu_kerap');
  const body = z.object({ questionId: z.string().max(80), tryNo: z.number().int().min(1).max(2), response: z.any() }).parse(await c.req.json());
  const q = demoQuestion(body.questionId);
  const g = gradeResponse(q, body.response as QuestionResponse);
  const done = g.correct || body.tryNo === 2;
  return c.json({ ...g, done, ...(done && !g.correct ? { answerText: q.answerText, worked: q.hints[2], solution: correctResponse(q) } : {}) });
});

demoRoutes.post('/hint', async (c) => {
  const body = z.object({ questionId: z.string().max(80), level: z.number().int().min(1).max(3) }).parse(await c.req.json());
  const q = demoQuestion(body.questionId);
  return c.json({ level: body.level, text: q.hints[body.level - 1], reveals: body.level === 3 });
});
