import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: '.',
  outputDir: 'test-results',
  fullyParallel: true,
  workers: 4,
  timeout: 45_000,
  expect: { timeout: 5_000 },
  reporter: 'line',
  // Plugins belong to the whole app, so those tests must not run beside the others.
  projects: [
    { name: 'app', testIgnore: 'plugins.spec.ts' },
    { name: 'plugins', testMatch: 'plugins.spec.ts', dependencies: ['app'] },
  ],
  use: {
    baseURL: process.env.CRESCODE_URL ?? 'http://127.0.0.1:8091',
    viewport: { width: 1440, height: 900 },
    launchOptions: { executablePath: process.env.CHROMIUM ?? '/usr/bin/chromium' },
  },
});
