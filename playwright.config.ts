import { defineConfig, devices } from '@playwright/test';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const isolated = process.env.CHAOS_E2E_ISOLATED === '1';
const webUrl = isolated ? 'http://localhost:3100' : 'http://localhost:3000';
const serverUrl = isolated ? 'http://localhost:4100' : 'http://localhost:4000';
export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 240000,
  expect: { timeout: 15000 },
  fullyParallel: false,
  workers: 1,
  reporter: 'list',
  use: {
    baseURL: webUrl,
    trace: { mode: 'retain-on-failure', screenshots: false, snapshots: false },
    screenshot: 'only-on-failure',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: [
    {
      command: 'npm run dev -w @chaos/server',
      url: `${serverUrl}/health`,
      reuseExistingServer: !isolated && !process.env.CI,
      ...(isolated && { env: {
        PORT: '4100', WEB_ORIGIN: webUrl, MONGODB_URI: '',
        DATA_DIR: mkdtempSync(join(tmpdir(), 'chaos-e2e-')),
      } }),
      timeout: 30000,
    },
    {
      command: isolated ? 'npm run dev -w @chaos/web -- --port 3100' : 'npm run dev -w @chaos/web',
      url: webUrl,
      reuseExistingServer: !isolated && !process.env.CI,
      ...(isolated && { env: { CHAOS_E2E_ISOLATED: '1', NEXT_PUBLIC_SERVER_URL: serverUrl } }),
      timeout: 60000,
    },
  ],
});
