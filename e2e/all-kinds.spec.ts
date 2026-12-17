import { expect, test } from '@playwright/test';
import { adminApi, answer, noHorizontalOverflow, solutionsFor, trackConsole } from './helpers.ts';

/**
 * Memandu UI sebenar (ketik kad → ketik kotak; garis padanan; pilihan) untuk SETIAP jenis soalan
 * merentas 8 dunia dan 4 tahun (level demo 1–3), dan memastikan jawapan betul diterima pelayan.
 */
test('semua 13 jenis soalan boleh dijawab dengan betul melalui UI pada 360px', async ({ page }) => {
  test.setTimeout(600_000);
  const errors = trackConsole(page);
  const admin = await adminApi();
  await page.setViewportSize({ width: 360, height: 740 });
  const kinds = new Set<string>();
  const combos: [number, number, number][] = [];
  for (let w = 1; w <= 8; w++) for (let l = 1; l <= 3; l++) combos.push([1, w, l]);
  for (let g = 2; g <= 4; g++) for (let w = 1; w <= 8; w++) combos.push([g, w, 1 + ((g + w) % 3)]);
  for (const [g, w, l] of combos) {
    const sols = await solutionsFor(admin, g, w, l);
    const pubs = (await (await page.request.get(`/api/demo/level?grade=${g}&world=${w}&level=${l}`)).json()).questions;
    await page.goto(`/embed/game?tahun=${g}&dunia=${w}`);
    await page.locator('select').nth(2).selectOption(String(l));
    await page.getByRole('button', { name: 'Mula Demo' }).click();
    for (let i = 0; i < 5; i++) {
      const qid = (await page.locator('[data-qid]').getAttribute('data-qid'))!;
      kinds.add(pubs.find((q: any) => q.id === qid).kind);
      await answer(page, sols.get(qid));
      await page.getByRole('button', { name: 'Semak', exact: true }).click();
      await expect(page.getByRole('button', { name: i < 4 ? 'Seterusnya →' : 'Lihat keputusan 🎉' }), `${qid} sepatutnya diterima`).toBeVisible();
      if (i === 0) await noHorizontalOverflow(page);
      await page.getByRole('button', { name: i < 4 ? 'Seterusnya →' : 'Lihat keputusan 🎉' }).click();
    }
    await expect(page.getByLabel('Markah 5 daripada 5')).toBeVisible();
  }
  expect([...kinds].sort()).toEqual(['answer_dnd', 'ask', 'bar', 'match_model', 'match_op', 'match_unit', 'mcq_check', 'mcq_sentence', 'model_objects', 'roles', 'sentence_dnd', 'sentence_seq', 'steps_seq']);
  expect(errors).toEqual([]);
});
