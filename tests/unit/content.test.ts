import { describe, expect, it } from 'vitest';
import { allLevelSummaries, generateLevel, placementIds, practiceSet, questionFromId } from '../../src/shared/content/levels.ts';
import { correctResponse, gradeResponse } from '../../src/shared/grading.ts';
import type { FullQuestion } from '../../src/shared/content/builders.ts';
import type { Grade } from '../../src/shared/types.ts';

const GRADES: Grade[] = [1, 2, 3, 4];

function checkQuestion(q: FullQuestion) {
  const p = q.pub;
  expect(p.story.length, p.id).toBeGreaterThan(10);
  expect(p.instruction.length, p.id).toBeGreaterThan(5);
  expect(JSON.stringify(p)).not.toMatch(/\bundefined\b|\bNaN\b|lorem|\bnull\b/);
  // jawapan tidak bocor dalam soalan awam
  expect(JSON.stringify(p)).not.toContain('"value"');
  // jawapan betul dinilai betul
  const r = correctResponse(q);
  const g = gradeResponse(q, r);
  expect(g.correct, `${p.id} ${p.kind}`).toBe(true);
  // tiada nombor negatif dalam token
  for (const t of [...(p.tokens ?? []), ...(p.items ?? []), ...(p.options ?? [])]) {
    expect(t.label, p.id).not.toMatch(/^-\d|RM-/);
  }
  if (p.type === 'dnd') {
    // setiap sasaran boleh diisi; ada token mencukupi
    const need = (p.targets ?? []).reduce((n, t) => n + (q.expected?.[t.id]?.length ?? 0), 0);
    expect(p.tokens!.length, p.id).toBeGreaterThanOrEqual(need);
  }
  if (p.type === 'match') {
    expect(p.left!.length).toBe(3);
    expect(new Set(p.right!.map((t) => q.values[t.id])).size, p.id).toBe(3);
  }
  if (p.type === 'mcq') expect(new Set(p.options!.map((o) => q.values[o.id])).size).toBe(p.options!.length);
}

describe('bank soalan teras', () => {
  it('menjana 4 laluan x 8 dunia x 10 level x 5 soalan = 1600 soalan sah', () => {
    const counts: Record<string, number> = { dnd: 0, sequence: 0, match: 0, mcq: 0 };
    const ids = new Set<string>();
    for (const g of GRADES) {
      const levels = allLevelSummaries(g);
      expect(levels).toHaveLength(80);
      for (const l of levels) {
        const qs = generateLevel(g, l.world, l.level);
        expect(qs).toHaveLength(5);
        for (const q of qs) {
          checkQuestion(q);
          counts[q.pub.type]++;
          ids.add(q.pub.id);
        }
      }
    }
    expect(ids.size).toBe(1600);
    const pct = (k: string) => Math.round((counts[k] / 1600) * 100);
    // sasaran 65/15/15/5 (fallback dalaman boleh mengubah sedikit)
    expect(pct('dnd')).toBeGreaterThanOrEqual(60);
    expect(pct('sequence')).toBeGreaterThanOrEqual(10);
    expect(pct('match')).toBeGreaterThanOrEqual(12);
    expect(pct('mcq')).toBeLessThanOrEqual(8);
    console.log('nisbah jenis', counts);
  });

  it('deterministik: ID yang sama menghasilkan soalan yang sama', () => {
    const a = generateLevel(3, 5, 7);
    const b = a.map((q) => questionFromId(q.pub.id)!);
    expect(JSON.stringify(b.map((q) => q.pub))).toBe(JSON.stringify(a.map((q) => q.pub)));
  });

  it('varian (soalan dinyahaktif diganti) adalah soalan berbeza tetapi sah', () => {
    const base = generateLevel(2, 3, 4)[0];
    const v = generateLevel(2, 3, 4, { 1: 1 })[0];
    expect(v.pub.id).not.toBe(base.pub.id);
    checkQuestion(v);
  });

  it('jawapan salah dikesan dengan errorTag', () => {
    let tagged = 0;
    for (const g of GRADES) for (let w = 1; w <= 8; w++) {
      for (const q of generateLevel(g, w, 5)) {
        if (q.pub.type !== 'dnd') continue;
        // letak token pertama yang salah di setiap sasaran
        const r = correctResponse(q);
        if (r.type !== 'dnd') continue;
        const tgt = q.pub.targets![q.pub.targets!.length - 1];
        const usedIds = new Set(Object.values(r.placements).flat());
        const spare = q.pub.tokens!.find((t) => !usedIds.has(t.id) && q.values[t.id] !== q.expected?.[tgt.id]?.[0]);
        if (!spare) continue;
        r.placements[tgt.id] = [spare.id];
        const res = gradeResponse(q, r);
        if (!res.correct) {
          tagged++;
          expect(res.errorTag).toBeTruthy();
        }
      }
    }
    expect(tagged).toBeGreaterThan(20);
  });

  it('menolak respons cacat (token rekaan, guna dua kali, lebih kapasiti)', () => {
    const q = generateLevel(1, 3, 3).find((x) => x.pub.type === 'dnd')!;
    const t = q.pub.targets![0];
    expect(gradeResponse(q, { type: 'dnd', placements: { [t.id]: ['palsu'] } }).correct).toBe(false);
    const tok = q.pub.tokens![0].id;
    expect(gradeResponse(q, { type: 'dnd', placements: { [t.id]: [tok], [q.pub.targets![1]?.id ?? 'x']: [tok] } }).correct).toBe(false);
    expect(gradeResponse(q, { type: 'mcq', choice: 'x' }).correct).toBe(false);
  });
});

describe('penjana berparameter – banyak seed', () => {
  it('latihan & placement sah untuk 200 seed', () => {
    for (let s = 0; s < 200; s++) {
      const g = GRADES[s % 4];
      const modes = ['mistakes', 'skill', 'mixed'] as const;
      const tags = ['wrong_operation', 'irrelevant_data', 'quantity_role', 'model_mismatch', 'arithmetic_error', 'unit_error', 'sequence_error'] as const;
      const ids = practiceSet(g, modes[s % 3], { seed: `seed${s}`, errorTag: tags[s % tags.length], world: (s % 8) + 1 });
      expect(ids).toHaveLength(5);
      for (const id of ids) checkQuestion(questionFromId(id)!);
    }
    for (const g of GRADES) for (const id of placementIds(g)) checkQuestion(questionFromId(id)!);
  });

  it('julat nombor mengikut tahap (Tahun 1 <= 20 untuk tambah/tolak)', () => {
    for (let l = 1; l <= 10; l++) for (const w of [1, 2, 3, 5]) {
      for (const q of generateLevel(1, w, l)) {
        const nums = (q.pub.story.match(/\d+/g) ?? []).map(Number);
        for (const n of nums) expect(n, q.pub.story).toBeLessThanOrEqual(20);
      }
    }
  });

  it('menolak ID tidak sah', () => {
    for (const bad of ['', 'x', '1.0.0|g9-w1-l1|q1', '1.0.0|g1-w1-l1|q9', 'p|5|1|1|ask|s', 'p|1|1|1|hack|s', 'pl|1|99']) {
      expect(questionFromId(bad)).toBeNull();
    }
  });
});
