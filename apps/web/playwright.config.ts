import { defineConfig } from '@playwright/test';
import { LOCAL_WEB_ORIGIN } from './e2e/global-setup';

export default defineConfig({
  testDir: './e2e',
  globalSetup: './e2e/global-setup.ts',
  workers: 1,
  fullyParallel: false,
  retries: 0,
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
