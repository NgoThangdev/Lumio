import { defineConfig } from '@playwright/test';
import { fileURLToPath } from 'node:url';
import { LOCAL_WEB_ORIGIN } from './e2e/global-setup';
import { testDatabaseUrl } from './e2e/test-db';

const databaseUrl = testDatabaseUrl();
const repoRoot = fileURLToPath(new URL('../../', import.meta.url));

export default defineConfig({
  testDir: './e2e',
  globalSetup: './e2e/global-setup.ts',
  workers: 1,
  fullyParallel: false,
  retries: 0,
  webServer: [
    {
      command: 'npm run start -w @lumio/api',
      cwd: repoRoot,
      env: { PORT: '3100', DATABASE_URL: databaseUrl },
      url: 'http://127.0.0.1:3100/api/ready',
      reuseExistingServer: false,
      timeout: 120_000,
    },
    {
      command:
        'npm run dev -w @lumio/web -- --host 127.0.0.1 --port 5174 --strictPort',
      cwd: repoRoot,
      env: { LUMIO_API_PROXY_TARGET: 'http://127.0.0.1:3100' },
      url: LOCAL_WEB_ORIGIN,
      reuseExistingServer: false,
      timeout: 120_000,
    },
  ],
  use: {
    baseURL: LOCAL_WEB_ORIGIN,
    locale: 'en-US',
  },
  projects: [
    {
      name: 'mobile-chrome',
      use: {
        browserName: 'chromium',
        channel: 'chrome',
        viewport: { width: 390, height: 844 },
        isMobile: true,
        hasTouch: true,
      },
    },
  ],
});
