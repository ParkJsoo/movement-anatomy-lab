import { defineConfig, devices } from '@playwright/test';

// Separate software-rendered 3D checks; these are not hardware performance results.
// Servers are started explicitly and never replaced by the tests.
export default defineConfig({
  testDir: './anatomy-e2e', fullyParallel: false,
  // CI에서는 SwiftShader가 큰 화면 두 개를 동시에 그리며 CPU와 메모리를 다투지 않도록 한다.
  workers: process.env.CI ? 1 : undefined,
  use: {
    baseURL: process.env.WEB_URL ?? 'http://127.0.0.1:5173',
    trace: { mode: 'retain-on-failure', screenshots: !process.env.CI },
    launchOptions: { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] },
  },
  outputDir: '.cache/anatomy-results',
  projects: [
    { name: 'anatomy-chromium', use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 1050 } } },
    { name: 'anatomy-mobile', use: { ...devices['iPhone 13'], defaultBrowserType: 'chromium' } },
  ],
});
