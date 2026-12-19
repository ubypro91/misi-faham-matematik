import { expect, test } from '@playwright/test';
import { adminApi, noHorizontalOverflow, playLevelCorrectly, solutionsFor, trackConsole, uiLogin, uiRegister } from './helpers.ts';

test.describe.configure({ mode: 'serial' });

test('pembeli baharu: pautan /mula?kod= → daftar e-mel + PIN → terus ke profil (tiada e-mel dihantar)', async ({ page }) => {
  const errors = trackConsole(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await uiRegister(page, `pembeli-${Date.now()}@contoh.test`, '2580');
  await expect(page.getByRole('heading', { name: 'Siapa yang nak belajar hari ini?' })).toBeVisible();
  await noHorizontalOverflow(page);
  expect(errors).toEqual([]);
});

test('ibu bapa: log masuk → pilih profil → main level 1 penuh → bintang & level 2 dibuka → laporan', async ({ page }) => {
  const errors = trackConsole(page);
  const admin = await adminApi();
  const sols = await solutionsFor(admin, 1, 1, 1);
  await page.setViewportSize({ width: 390, height: 844 });
  await uiLogin(page, 'parent@contoh.test');
  await expect(page.getByRole('heading', { name: 'Siapa yang nak belajar hari ini?' })).toBeVisible();
  await page.getByRole('button', { name: /^Aina, Tahun 1/ }).click();
  await expect(page).toHaveURL(/\/play/);
  await expect(page.getByRole('button', { name: /Level 2.*berkunci/ })).toBeVisible();
  await noHorizontalOverflow(page);
  // Nod semasa berdenyut (animasi) – buka dengan papan kekunci, laluan yang sah untuk pengguna.
  await page.getByRole('button', { name: /Level 1: dibuka/ }).focus();
  await page.keyboard.press('Enter');
  await page.getByRole('button', { name: 'Mula Misi!' }).click();
  await playLevelCorrectly(page, sols);
  await expect(page.getByLabel('Markah 5 daripada 5')).toBeVisible();
  await expect(page.getByLabel('3 bintang')).toBeVisible();
  await page.getByRole('button', { name: 'Kembali ke Peta' }).click();
  await expect(page.getByRole('button', { name: /Level 1: selesai, 3 bintang/ })).toBeVisible();
  await expect(page.getByRole('button', { name: /Level 2: dibuka/ })).toBeVisible();

  // Koleksi menunjukkan sticker pertama
  await page.getByRole('link', { name: /Koleksi/ }).click();
  await expect(page.getByRole('heading', { name: /Koleksi/ })).toBeVisible();

  // Ruang ibu bapa (sesi dikunci semula selepas 15 minit; di sini masih dinaikkan selepas log masuk)
  await page.goto('/parent');
  await expect(page.getByRole('heading', { name: 'Ruang Ibu Bapa' })).toBeVisible();
  await page.getByRole('button', { name: 'Lihat laporan' }).first().click();
  await expect(page.getByText('Soalan dijawab')).toBeVisible();
  await expect(page.locator('.kpi').first()).toContainText('5');
  await noHorizontalOverflow(page);
  expect(errors).toEqual([]);
});

test('pairing peranti: pautan + kod → kelulusan ibu bapa → peranti anak tidak boleh buka ruang ibu bapa', async ({ browser }) => {
  const parentCtx = await browser.newContext();
  const parent = await parentCtx.newPage();
  await uiLogin(parent, 'parent@contoh.test');
  await parent.goto('/parent');
  await parent.getByRole('tab', { name: 'Peranti' }).click();
  await parent.getByRole('button', { name: 'Jana pautan + kod' }).click();
  const link = await parent.getByLabel('Pautan sambungan').inputValue();
  const code = (await parent.getByTestId('pair-code').textContent())!.trim();
  expect(link).toMatch(/\/pair#t=/);
  expect(link).not.toContain(code);

  const tabletCtx = await browser.newContext({ hasTouch: true, viewport: { width: 768, height: 1024 } });
  const tablet = await tabletCtx.newPage();
  await tablet.goto(link);
  await tablet.getByLabel('Kod 8 aksara').fill(code);
  await tablet.getByLabel('Nama peranti').fill('Tablet ruang tamu');
  await tablet.getByRole('button', { name: 'Sambung' }).click();
  await expect(tablet.getByText('Menunggu pengesahan ibu bapa')).toBeVisible();

  await expect(parent.getByText('“Tablet ruang tamu”')).toBeVisible({ timeout: 15_000 });
  await parent.getByRole('button', { name: 'Benarkan' }).click();

  await expect(tablet).toHaveURL(/\/profiles$/, { timeout: 15_000 });
  await expect(tablet.getByRole('button', { name: /^Aina/ })).toBeVisible();
  // Peranti anak: ruang ibu bapa disekat
  await tablet.goto('/parent');
  await expect(tablet).toHaveURL(/\/profiles$/);
  const r = await tablet.request.get('/api/parent/overview');
  expect(r.status()).toBe(403);

  // Ketik (touch) untuk bermain
  await tablet.getByRole('button', { name: /^Ravi/ }).tap();
  await expect(tablet).toHaveURL(/\/play/);

  // Batal akses peranti → sesi peranti tamat
  await parent.getByRole('button', { name: 'Batal akses' }).click();
  await expect.poll(async () => (await tablet.request.get('/api/auth/me')).json().then((m) => m.authenticated)).toBe(false);
  await parentCtx.close();
  await tabletCtx.close();
});

test('reduced motion & papan kekunci: pilih profil dan buka peta tanpa tetikus', async ({ browser }) => {
  const ctx = await browser.newContext({ reducedMotion: 'reduce' });
  const page = await ctx.newPage();
  const errors = trackConsole(page);
  await uiLogin(page, 'parent@contoh.test');
  const card = page.getByRole('button', { name: /^Ravi/ });
  await card.focus();
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/\/play/);
  const node = page.getByRole('button', { name: /Level 1: dibuka/ });
  await node.focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('button', { name: 'Mula Misi!' })).toBeFocused();
  expect(errors).toEqual([]);
  await ctx.close();
});
