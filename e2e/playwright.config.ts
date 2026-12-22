import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: '.',
  outputDir: 'test-results',
  fullyParallel: true,
  workers: 4,
  timeout: 45_000,
  expect: { timeout: 5_000 },
  reporter: 'line',
  globalSetup: './setup.ts',
  // Plugins and the password belong to the whole app, so those tests must not run beside the others.
  projects: [
    { name: 'app', testIgnore: ['plugins.spec.ts', 'auth.spec.ts'] },
    { name: 'plugins', testMatch: 'plugins.spec.ts', dependencies: ['app'] },
    { name: 'auth', testMatch: 'auth.spec.ts', dependencies: ['plugins'] },
  ],
  use: {
    baseURL: process.env.CRESCODE_URL ?? 'http://127.0.0.1:8091',
    viewport: { width: 1440, height: 900 },
    launchOptions: { executablePath: process.env.CHROMIUM ?? '/usr/bin/chromium' },
  },
});
