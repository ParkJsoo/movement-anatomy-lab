import { defineConfig, devices } from '@playwright/test';

// The API and web servers must be started explicitly; tests never replace a running server.
export default defineConfig({
  testDir: './e2e', fullyParallel: false,
  use: { baseURL: process.env.WEB_URL ?? 'http://127.0.0.1:5173', trace: 'retain-on-failure' },
  outputDir: '.cache/playwright-results',
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
    { name: 'mobile', use: { ...devices['iPhone 13'], defaultBrowserType: 'chromium' } },
    { name: 'webkit-mobile', use: { ...devices['iPhone 13'] } },
    { name: 'firefox', use: { ...devices['Desktop Firefox'] } },
  ],
});
