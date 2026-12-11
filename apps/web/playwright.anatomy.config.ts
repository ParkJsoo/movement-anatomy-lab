import { defineConfig, devices } from '@playwright/test';

// Separate software-rendered 3D checks; these are not hardware performance results.
// Servers are started explicitly and never replaced by the tests.
export default defineConfig({
  testDir: './anatomy-e2e', fullyParallel: false,
  use: {
    baseURL: process.env.WEB_URL ?? 'http://127.0.0.1:5173', trace: 'retain-on-failure',
    launchOptions: { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] },
  },
  outputDir: '.cache/anatomy-results',
  projects: [
    { name: 'anatomy-chromium', use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 1050 } } },
    { name: 'anatomy-mobile', use: { ...devices['iPhone 13'], defaultBrowserType: 'chromium' } },
  ],
});
