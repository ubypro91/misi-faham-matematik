// Jana migrations/0002_seed_content.sql daripada enjin kandungan (sumber tunggal kebenaran).
import { writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { CURRICULUM, CONTENT_VERSION, WORLDS } from '../src/shared/config.ts';
import { allLevelSummaries, generateLevel } from '../src/shared/content/levels.ts';
import { REWARDS } from '../src/shared/rewards.ts';
import type { Grade } from '../src/shared/types.ts';

const q = (s: string | number | null) => (s === null ? 'NULL' : typeof s === 'number' ? String(s) : `'${s.replace(/'/g, "''")}'`);
const lines: string[] = ['-- DIJANA OLEH scripts/gen-seed.ts – jangan sunting secara manual'];
for (const g of [1, 2, 3, 4] as Grade[]) {
  const c = CURRICULUM.byGrade[g];
  lines.push(`INSERT INTO curriculum_versions (id, grade, effective_year, status) VALUES (${q(c.version)}, ${g}, ${c.effectiveYear}, 'belum_disahkan');`);
}
for (const w of WORLDS) lines.push(`INSERT INTO worlds (id, name, focus) VALUES (${w.id}, ${q(w.name)}, ${q(w.focus)});`);
let count = 0;
for (const g of [1, 2, 3, 4] as Grade[]) {
  const seen = new Set<string>();
  for (const l of allLevelSummaries(g)) {
    if (!seen.has(l.skillId)) {
      seen.add(l.skillId);
      lines.push(`INSERT INTO skills (id, grade, world_id, name, curriculum_version, curriculum_ref, status) VALUES (${q(l.skillId)}, ${g}, ${l.world}, ${q(l.skillName)}, ${q(CURRICULUM.byGrade[g].version)}, NULL, 'belum_disahkan');`);
    }
    lines.push(`INSERT INTO levels (key, grade, world_id, level, skill_id, is_checkpoint, track) VALUES (${q(l.key)}, ${g}, ${l.world}, ${l.level}, ${q(l.skillId)}, ${l.isCheckpoint ? 1 : 0}, ${q(l.track)});`);
    generateLevel(g, l.world, l.level).forEach((fq, i) => {
      const hash = createHash('sha256').update(JSON.stringify(fq)).digest('hex').slice(0, 16);
      lines.push(`INSERT INTO question_versions (id, content_version, level_key, idx, variant, type, kind, skill_id, content_hash, review_status) VALUES (${q(fq.pub.id)}, ${q(CONTENT_VERSION)}, ${q(l.key)}, ${i + 1}, 0, ${q(fq.pub.type)}, ${q(fq.pub.kind)}, ${q(l.skillId)}, ${q(hash)}, 'review');`);
      count++;
    });
  }
}
for (const r of REWARDS) lines.push(`INSERT INTO reward_catalog (id, kind, name, criteria, art, sort) VALUES (${q(r.id)}, ${q(r.kind)}, ${q(r.name)}, ${q(r.criteria)}, ${q(r.art)}, ${r.sort});`);
writeFileSync(new URL('../migrations/0002_seed_content.sql', import.meta.url), lines.join('\n') + '\n');
console.log(`seed kandungan: ${count} soalan teras, ${REWARDS.length} ganjaran`);
