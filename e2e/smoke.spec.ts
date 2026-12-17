import { expect, test } from '@playwright/test';
import { answer, adminApi, noHorizontalOverflow, solutionsFor, trackConsole } from './helpers.ts';

const WIDTHS = [320, 375, 768, 1024, 1440];

test.describe('Laman awam & keselamatan', () => {
  for (const w of WIDTHS) {
    test(`landing responsif @${w}px tanpa ralat konsol`, async ({ page }) => {
      const errors = trackConsole(page);
      await page.setViewportSize({ width: w, height: 800 });
      await page.goto('/');
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
      await expect(page.getByText(/Bukan Sekadar Pandai Mengira/)).toBeVisible();
      await noHorizontalOverflow(page);
      expect(errors).toEqual([]);
    });
  }

  test('pengepala keselamatan: CSP, frame-ancestors none di luar embed, allowlist di embed', async ({ request }) => {
    const home = await request.get('/');
    expect(home.headers()['content-security-policy']).toContain("frame-ancestors 'none'");
    expect(home.headers()['x-frame-options']).toBe('DENY');
    const embed = await request.get('/embed/game');
    const csp = embed.headers()['content-security-policy'];
    expect(csp).toContain('frame-ancestors');
    expect(csp).not.toMatch(/frame-ancestors[^;]*\*/);
    expect(embed.headers()['x-frame-options']).toBeUndefined();
  });

  test('halaman ibu bapa tanpa log masuk dialih ke /login', async ({ page }) => {
    await page.goto('/parent');
    await expect(page).toHaveURL(/\/login$/);
  });
});

test.describe('Embed demo', () => {
  test('main 1 level demo dalam iframe pada 375px, tiada data disimpan', async ({ page }) => {
    const errors = trackConsole(page);
    const admin = await adminApi();
    const sols = await solutionsFor(admin, 1, 1, 1);
    await page.setViewportSize({ width: 375, height: 760 });
    await page.goto('/embed/game');
    await expect(page.getByText(/kemajuan tidak disimpan/i)).toBeVisible();
    await expect(page.getByRole('link', { name: 'Buka Game Penuh' })).toBeVisible();
    await page.getByRole('button', { name: 'Mula Demo' }).click();
    for (let i = 0; i < 5; i++) {
      const qid = await page.locator('[data-qid]').getAttribute('data-qid');
      await answer(page, sols.get(qid!));
      await noHorizontalOverflow(page);
      await page.getByRole('button', { name: 'Semak', exact: true }).click();
      await page.getByRole('button', { name: i < 4 ? 'Seterusnya →' : 'Lihat keputusan 🎉' }).click();
    }
    await expect(page.getByLabel('Markah 5 daripada 5')).toBeVisible();
    await page.getByRole('button', { name: 'Main lagi' }).click();
    expect(errors).toEqual([]);
  });

  test('jawapan salah: percubaan kedua, kemudian penyelesaian ditunjukkan', async ({ page }) => {
    await page.goto('/embed/game');
    await page.getByRole('button', { name: 'Mula Demo' }).click();
    const admin = await adminApi();
    const sols = await solutionsFor(admin, 1, 1, 1);
    const qid = (await page.locator('[data-qid]').getAttribute('data-qid'))!;
    const sol = sols.get(qid);
    // Bina jawapan salah yang lengkap
    if (sol.type === 'dnd') {
      const keys = Object.keys(sol.placements);
      if (keys.length >= 2 && sol.placements[keys[0]].join() !== sol.placements[keys[1]].join()) {
        await answer(page, { type: 'dnd', placements: { ...sol.placements, [keys[0]]: sol.placements[keys[1]], [keys[1]]: sol.placements[keys[0]] } });
      } else {
        const used = new Set(Object.values(sol.placements).flat() as string[]);
        const all = await page.locator('[data-token-id]').evaluateAll((els) => els.map((e) => e.getAttribute('data-token-id')!));
        const spare = all.filter((id) => !used.has(id));
        const wrong: Record<string, string[]> = {};
        for (const k of keys) wrong[k] = sol.placements[k].map(() => spare.shift()!);
        await answer(page, { type: 'dnd', placements: wrong });
      }
    } else if (sol.type === 'sequence') {
      await answer(page, { type: 'sequence', order: [...sol.order].reverse() });
    } else if (sol.type === 'mcq') {
      const ids = await page.locator('[data-option-id]').evaluateAll((els) => els.map((e) => e.getAttribute('data-option-id')!));
      await answer(page, { type: 'mcq', choice: ids.find((i) => i !== sol.choice) });
    } else {
      const ls = Object.keys(sol.pairs);
      await answer(page, { type: 'match', pairs: { ...sol.pairs, [ls[0]]: sol.pairs[ls[1]], [ls[1]]: sol.pairs[ls[0]] } });
    }
    await page.getByRole('button', { name: 'Semak', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Semak semula', exact: true })).toBeVisible();
    // Percubaan kedua juga salah → jawapan & penyelesaian ditunjukkan, boleh teruskan
    await page.getByRole('button', { name: 'Semak semula', exact: true }).click();
    await expect(page.getByText('Jawapan yang betul:')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Seterusnya →' })).toBeVisible();
  });
});
