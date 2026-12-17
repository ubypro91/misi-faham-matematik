import { defineConfig, devices } from '@playwright/test';

const BASE = 'http://127.0.0.1:8788';

export default defineConfig({
  testDir: 'e2e',
  fullyParallel: false,
  workers: 1,
  timeout: 90_000,
  expect: { timeout: 10_000 },
  reporter: [['list']],
  use: { baseURL: BASE, trace: 'off', screenshot: 'only-on-failure' },
  // Hanya Chromium tersedia dalam persekitaran ini (WebKit/Safari belum diuji – lihat docs/test-report.md).
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'], launchOptions: { executablePath: process.env.PW_CHROMIUM ?? '/opt/pw-browsers/chromium' } } }],
  webServer: { command: 'bash scripts/e2e-server.sh', url: `${BASE}/api/health`, reuseExistingServer: false, timeout: 180_000 },
});
