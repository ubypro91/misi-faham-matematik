/** Menjana docs/curriculum-map.csv. Kod SK/SP SENGAJA dibiarkan kosong sehingga disahkan dengan dokumen rasmi. */
import { writeFileSync } from 'node:fs';
import { CURRICULUM, GRADE_CONFIG, WORLDS } from '../src/shared/config.ts';
import { levelKinds, levelSummary, structuresFor } from '../src/shared/content/levels.ts';
import type { Grade } from '../src/shared/types.ts';

const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
const rows = [['level_key', 'tahun', 'dunia', 'nama_dunia', 'level', 'kemahiran_produk', 'trek', 'jenis_soalan', 'struktur_cerita', 'julat_nombor_produk', 'dokumen_rujukan', 'kod_SK', 'kod_SP', 'status_semakan', 'catatan']];
for (const g of [1, 2, 3, 4] as Grade[]) {
  const gc = GRADE_CONFIG[g];
  for (const w of WORLDS) {
    for (let l = 1; l <= 10; l++) {
      const s = levelSummary(g, w.id, l);
      rows.push([
        s.key, String(g), String(w.id), w.name, String(l), s.skillName, s.track, levelKinds(w.id, l).join(' '),
        structuresFor(g, w.id, l).join(' '),
        `tambah/tolak ≤${l <= 5 ? gc.addSubMax[0] : gc.addSubMax[1]}${gc.mulDiv ? `; darab/bahagi sifir ${gc.tables.join('/')}` : ''}`,
        CURRICULUM.byGrade[g].version, '', '', 'belum_disahkan',
        'Julat & topik ialah andaian produk; perlu dipadankan dengan DSKP/KP rasmi oleh guru/pakar sebelum dituntut sebagai selari.',
      ]);
    }
  }
}
writeFileSync('docs/curriculum-map.csv', rows.map((r) => r.map(esc).join(',')).join('\n') + '\n');
console.log(`docs/curriculum-map.csv: ${rows.length - 1} baris`);
