import { defineConfig } from '@playwright/test';

// End-to-end tests run the built app (npm run build) on port 3000.
// Set PW_CHANNEL=msedge or PW_CHANNEL=chrome to use an installed browser instead of
// Playwright's own Chromium (npx playwright install chromium).
export default defineConfig({
  testDir: 'e2e',
  timeout: 240_000,
  expect: { timeout: 10_000 },
  fullyParallel: false,
  workers: 1,
  reporter: [['list']],
  use: {
    baseURL: 'http://localhost:3000',
    viewport: { width: 1366, height: 768 },
    channel: process.env.PW_CHANNEL || undefined,
    colorScheme: 'light',
    locale: 'en-IN',
  },
  webServer: {
    command: 'node dist/server/index.mjs',
    url: 'http://localhost:3000/api/health',
    reuseExistingServer: true,
    env: { DATA_DIR: './data-e2e', DEMO_MODE: 'true' },
    timeout: 30_000,
  },
});
