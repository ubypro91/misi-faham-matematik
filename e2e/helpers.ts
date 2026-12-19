import { expect, request, type APIRequestContext, type Page } from '@playwright/test';

export const BASE = 'http://127.0.0.1:8788';

/** Log masuk melalui UI dengan e-mel + PIN (akaun benih pembangunan, PIN 1234). */
export async function uiLogin(page: Page, email: string, pin = '1234') {
  await page.goto('/login');
  await page.getByLabel('E-mel ibu bapa / penjaga').fill(email);
  await page.getByLabel('PIN penjaga').fill(pin);
  await page.getByRole('button', { name: 'Log masuk', exact: true }).click();
  await expect(page).toHaveURL(/\/profiles$/);
}

/** Daftar akaun baharu melalui pautan pembelian (/mula?kod=…; kod pembangunan DEV-MFM). */
export async function uiRegister(page: Page, email: string, pin = '1234') {
  await page.goto('/mula?kod=DEV-MFM');
  await expect(page.getByLabel('Kod akses')).toHaveValue('DEV-MFM');
  await page.getByLabel('E-mel ibu bapa / penjaga').fill(email);
  await page.getByLabel(/Cipta PIN penjaga/).fill(pin);
  await page.getByLabel('Taip semula PIN').fill(pin);
  await page.getByRole('checkbox').check();
  await page.getByRole('button', { name: 'Daftar & mula' }).click();
  await expect(page).toHaveURL(/\/profiles$/);
}

/** Konteks API admin (berasingan) untuk mendapatkan kunci jawapan bagi memandu ujian main penuh. */
export async function adminApi(): Promise<APIRequestContext> {
  const ctx = await request.newContext({ baseURL: BASE, extraHTTPHeaders: { origin: BASE } });
  expect((await ctx.post('/api/auth/login', { data: { email: 'admin@contoh.test', pin: '1234' } })).ok()).toBeTruthy();
  return ctx;
}

export async function solutionsFor(admin: APIRequestContext, grade: number, world: number, level: number) {
  const d = await (await admin.get(`/api/admin/questions?grade=${grade}&world=${world}&level=${level}`)).json();
  const map = new Map<string, any>();
  for (const q of d.questions) if (q.preview) map.set(q.id, q.preview.solution);
  return map;
}

/** Jawab soalan semasa menggunakan ketik (tap-to-place) – laluan yang sama dengan pengguna skrin sentuh/papan kekunci. */
export async function answer(page: Page, sol: any) {
  if (sol.type === 'mcq') {
    await page.locator(`[data-option-id="${sol.choice}"]`).click();
  } else if (sol.type === 'match') {
    for (const [l, r] of Object.entries(sol.pairs)) {
      await page.locator(`[data-m="L-${l}"]`).click();
      await page.locator(`[data-m="R-${r}"]`).click();
    }
  } else {
    const placements: Record<string, string[]> = sol.type === 'sequence' ? Object.fromEntries(sol.order.map((id: string, i: number) => [`p${i}`, [id]])) : sol.placements;
    for (const [target, toks] of Object.entries(placements)) {
      for (const tok of toks) {
        await page.locator(`[data-token-id="${tok}"]`).first().click();
        await page.locator(`[data-target-id="${target}"]`).click();
      }
    }
  }
}

export async function playLevelCorrectly(page: Page, sols: Map<string, any>) {
  for (let i = 0; i < 5; i++) {
    const qid = await page.locator('[data-qid]').getAttribute('data-qid');
    const sol = sols.get(qid!);
    expect(sol, `penyelesaian untuk ${qid}`).toBeTruthy();
    await answer(page, sol);
    await page.getByRole('button', { name: 'Semak', exact: true }).click();
    const next = page.getByRole('button', { name: i < 4 ? 'Seterusnya →' : 'Lihat keputusan 🎉' });
    await next.click();
  }
}

export function trackConsole(page: Page) {
  const errors: string[] = [];
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  page.on('pageerror', (e) => errors.push(String(e)));
  return errors;
}

export async function noHorizontalOverflow(page: Page) {
  const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(over, 'limpahan mendatar').toBeLessThanOrEqual(1);
}
