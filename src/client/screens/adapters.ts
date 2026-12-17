import { api } from '../api.ts';
import type { FinishResult, PlayAdapter, AnswerResult } from '../game/LevelPlayer.tsx';
import type { PublicQuestion, QuestionResponse } from '../../shared/types.ts';

/** Penyesuai server: setiap jawapan disegerakkan serta-merta; permintaan idempotent dicuba semula. */
export function serverAdapter(attemptId: string): PlayAdapter {
  return {
    answer: (i, tryNo, response, activeMs) => api<AnswerResult>(`/api/attempts/${attemptId}/answer`, { body: { qIndex: i, tryNo, response, activeMs }, retry: true }),
    hint: (i, level) => api(`/api/attempts/${attemptId}/hint`, { body: { qIndex: i, level }, retry: true }),
    finish: () => api<FinishResult>(`/api/attempts/${attemptId}/finish`, { body: {}, retry: true }),
  };
}

/** Penyesuai demo: tiada akaun, tiada storan; gred tetap di server. */
export function demoAdapter(questions: PublicQuestion[]): PlayAdapter {
  const first: boolean[] = [];
  return {
    async answer(i, tryNo, response: QuestionResponse) {
      const r = await api<AnswerResult>('/api/demo/check', { body: { questionId: questions[i].id, tryNo, response } });
      if (tryNo === 1) first[i] = r.correct;
      return r;
    },
    hint: (i, level) => api('/api/demo/hint', { body: { questionId: questions[i].id, level } }),
    async finish() {
      const score = first.filter(Boolean).length;
      return { score, total: questions.length, firstTryPct: Math.round((score / questions.length) * 100) };
    },
  };
}
