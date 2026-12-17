import type { FullQuestion } from './content/builders.ts';
import type { ErrorTag, GradeResult, QuestionResponse } from './types.ts';

const sortVals = (a: string[]) => a.slice().sort();
const eqMulti = (a: string[], b: string[]) => {
  if (a.length !== b.length) return false;
  const x = sortVals(a);
  const y = sortVals(b);
  return x.every((v, i) => v === y[i]);
};

/** Nilai satu respons terhadap soalan penuh. Pure function – digunakan di server & ujian. */
export function gradeResponse(q: FullQuestion, r: QuestionResponse): GradeResult {
  if (r.type !== q.pub.type) return { correct: false, errorTag: 'unknown', wrongIds: [], explain: q.explain };
  switch (r.type) {
    case 'dnd':
      return gradeDnd(q, r.placements);
    case 'sequence':
      return gradeSeq(q, r.order);
    case 'match':
      return gradeMatch(q, r.pairs);
    case 'mcq': {
      const v = q.values[r.choice];
      if (v === undefined) return { correct: false, errorTag: 'unknown', wrongIds: [], explain: q.explain };
      const ok = v === q.answer;
      return { correct: ok, errorTag: ok ? null : q.optionErr?.[v] ?? 'unknown', wrongIds: ok ? [] : [r.choice], explain: q.explain };
    }
  }
}

function gradeDnd(q: FullQuestion, placements: Record<string, string[]>): GradeResult {
  const targets = q.pub.targets ?? [];
  const used = new Set<string>();
  const placed: Record<string, string[]> = {};
  for (const t of targets) {
    const ids = Array.isArray(placements[t.id]) ? placements[t.id] : [];
    if (ids.length > t.capacity) return { correct: false, errorTag: 'unknown', wrongIds: [t.id], explain: q.explain };
    const vals: string[] = [];
    for (const id of ids) {
      // token mesti wujud & tidak digunakan dua kali
      if (typeof id !== 'string' || !(id in q.values) || used.has(id)) {
        return { correct: false, errorTag: 'unknown', wrongIds: [t.id], explain: q.explain };
      }
      used.add(id);
      vals.push(q.values[id]);
    }
    placed[t.id] = vals;
  }
  const candidates = [q.expected ?? {}, ...(q.altExpected ?? [])];
  const unordered = new Set(q.unorderedBins ?? []);
  let best: string[] | null = null;
  for (const exp of candidates) {
    const wrong: string[] = [];
    for (const t of targets) {
      if (unordered.has(t.id)) continue;
      const e = exp[t.id] ?? [];
      if (!eqMulti(placed[t.id] ?? [], e)) wrong.push(t.id);
    }
    if (unordered.size) {
      const want = [...unordered].map((id) => sortVals(exp[id] ?? []).join(',')).sort();
      const got = [...unordered].map((id) => sortVals(placed[id] ?? []).join(',')).sort();
      if (want.join('|') !== got.join('|')) {
        // tandakan bekas yang kandungannya tidak sepadan dengan mana-mana jangkaan
        const pool = [...want];
        for (const id of unordered) {
          const key = sortVals(placed[id] ?? []).join(',');
          const i = pool.indexOf(key);
          if (i >= 0) pool.splice(i, 1);
          else wrong.push(id);
        }
      }
    }
    if (!wrong.length) return { correct: true, errorTag: null, wrongIds: [], explain: q.explain };
    if (!best || wrong.length < best.length) best = wrong;
  }
  const wrongIds = best ?? [];
  return { correct: false, errorTag: classifyDnd(q, wrongIds, placed), wrongIds, explain: q.explain };
}

function classifyDnd(q: FullQuestion, wrongIds: string[], placed: Record<string, string[]>): ErrorTag {
  // Bukti paling spesifik dahulu: nilai yang diletakkan.
  for (const id of wrongIds) {
    for (const v of placed[id] ?? []) {
      const tag = q.valueErr?.[v];
      if (tag) return tag;
    }
  }
  const empty = wrongIds.every((id) => !(placed[id] ?? []).length);
  if (empty) return 'unknown';
  const tags = wrongIds.map((id) => q.targetErr?.[id]).filter(Boolean) as ErrorTag[];
  if (tags.includes('wrong_operation')) return 'wrong_operation';
  return tags[0] ?? 'unknown';
}

function gradeSeq(q: FullQuestion, order: string[]): GradeResult {
  const items = q.pub.items ?? [];
  if (!Array.isArray(order) || order.length !== items.length || new Set(order).size !== order.length || order.some((id) => !(id in q.values))) {
    return { correct: false, errorTag: 'unknown', wrongIds: [], explain: q.explain };
  }
  const vals = order.map((id) => q.values[id]);
  const cands = [q.order ?? [], ...(q.altOrders ?? [])];
  for (const c of cands) if (c.length === vals.length && c.every((v, i) => v === vals[i])) {
    return { correct: true, errorTag: null, wrongIds: [], explain: q.explain };
  }
  const exp = q.order ?? [];
  const wrongIds = order.filter((id, i) => q.values[id] !== exp[i]);
  return { correct: false, errorTag: 'sequence_error', wrongIds, explain: q.explain };
}

function gradeMatch(q: FullQuestion, pairs: Record<string, string>): GradeResult {
  const left = q.pub.left ?? [];
  const wrongIds: string[] = [];
  const usedRight = new Set<string>();
  for (const l of left) {
    const rid = pairs?.[l.id];
    if (typeof rid !== 'string' || !(rid in q.values) || usedRight.has(rid)) {
      wrongIds.push(l.id);
      continue;
    }
    usedRight.add(rid);
    if (q.pairs?.[q.values[l.id]] !== q.values[rid]) wrongIds.push(l.id);
  }
  if (!wrongIds.length) return { correct: true, errorTag: null, wrongIds: [], explain: q.explain };
  const tag: ErrorTag = q.pub.kind === 'match_unit' ? 'unit_error' : q.pub.kind === 'match_model' ? 'model_mismatch' : 'wrong_operation';
  return { correct: false, errorTag: tag, wrongIds, explain: q.explain };
}

/** Bina respons yang betul (untuk ujian, pratonton admin & demo tunjuk jawapan). */
export function correctResponse(q: FullQuestion): QuestionResponse {
  const idsByVal = (vals: string[], exclude: Set<string>) =>
    vals.map((v) => {
      const id = Object.keys(q.values).find((k) => q.values[k] === v && !exclude.has(k));
      if (!id) throw new Error(`tiada token untuk ${v} dalam ${q.pub.id}`);
      exclude.add(id);
      return id;
    });
  switch (q.pub.type) {
    case 'dnd': {
      const used = new Set<string>();
      const placements: Record<string, string[]> = {};
      for (const t of q.pub.targets ?? []) placements[t.id] = idsByVal(q.expected?.[t.id] ?? [], used);
      return { type: 'dnd', placements };
    }
    case 'sequence': {
      const used = new Set<string>();
      return { type: 'sequence', order: idsByVal(q.order ?? [], used) };
    }
    case 'match': {
      const pairs: Record<string, string> = {};
      const rightIds = new Set((q.pub.right ?? []).map((t) => t.id));
      for (const l of q.pub.left ?? []) {
        const want = q.pairs?.[q.values[l.id]];
        const rid = [...rightIds].find((id) => q.values[id] === want);
        if (!rid) throw new Error('padanan tiada');
        pairs[l.id] = rid;
        rightIds.delete(rid);
      }
      return { type: 'match', pairs };
    }
    case 'mcq': {
      const id = (q.pub.options ?? []).find((o) => q.values[o.id] === q.answer)?.id;
      if (!id) throw new Error('pilihan betul tiada');
      return { type: 'mcq', choice: id };
    }
  }
}
