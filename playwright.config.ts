import process from 'node:process';

import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: 'list',
  use: {
    trace: 'on-first-retry',
  },
  webServer: [
    {
      command:
        'npm --workspace @hapa/battle-mrank run preview -- --host 127.0.0.1 --port 5173 --strictPort',
      url: 'http://127.0.0.1:5173',
      reuseExistingServer: !process.env.CI,
    },
    {
      command:
        'npm --workspace @hapa/mimis-garden run preview -- --host 127.0.0.1 --port 5174 --strictPort',
      url: 'http://127.0.0.1:5174',
      reuseExistingServer: !process.env.CI,
    },
  ],
  projects: [
    {
      name: 'battle-mrank',
      testMatch: /battle-mrank\.smoke\.spec\.ts/,
      use: {
        browserName: 'chromium',
        baseURL: 'http://127.0.0.1:5173',
      },
    },
    {
      name: 'mimis-garden',
      testMatch: /mimis-garden\.smoke\.spec\.ts/,
      use: {
        browserName: 'chromium',
        baseURL: 'http://127.0.0.1:5174',
      },
    },
  ],
});
