import { defineConfig, devices } from '@playwright/test';

// Each .claude/worktrees/<name> folder gets its own port (4200-4999, from its name), so sessions
// running side by side never share a test server. The main folder and CI keep 4173.
function folderPort(): string {
  const m = /[\\/]\.claude[\\/]worktrees[\\/]([^\\/]+)/.exec(__dirname);
  if (!m) return '4173';
  let h = 0;
  for (const c of m[1]) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return String(4200 + (h % 800));
}
const PORT = process.env.PORT || folderPort();
process.env.PORT = PORT; // the web server (tests/serve.mjs) and tests/global-setup.ts read it
const TARGET_URL = process.env.SMOKE_BASE_URL || process.env.CLARITY_BASE_URL;
const BASE_URL = TARGET_URL || `http://127.0.0.1:${PORT}`;

export default defineConfig({
  testDir: './tests',
  testMatch: /.*\.spec\.ts$/,
  globalSetup: './tests/global-setup.ts',
  timeout: 60_000,
  expect: {
    timeout: 10_000,
    toHaveScreenshot: {
      animations: 'disabled',
      caret: 'hide',
      scale: 'css'
    }
  },
  // Screenshots are compared on Linux only (*-linux.png, checked by CI). Elsewhere the pixel
  // comparisons are skipped and every other check in the same tests still runs. Refresh them with
  // the "Refresh Linux screenshots" workflow: gh workflow run visual-snapshots.yml --ref <branch>
  ignoreSnapshots: process.platform !== 'linux',
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: 1,
  reporter: [
    [process.env.CI ? 'list' : 'line'],
    ['html', { open: 'never', outputFolder: 'playwright-report' }]
  ],
  use: {
    baseURL: BASE_URL,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    video: 'retain-on-failure',
    ignoreHTTPSErrors: true,
    viewport: { width: 1440, height: 980 }
  },
  projects: [
    {
      name: 'chromium-desktop',
      use: { ...devices['Desktop Chrome'] }
    },
    {
      name: 'chromium-mobile',
      use: { ...devices['Pixel 7'] }
    }
  ],
  webServer: TARGET_URL
    ? undefined
    : {
        command: process.env.PLAYWRIGHT_WEB_SERVER_COMMAND || 'node tests/serve.mjs',
        url: BASE_URL,
        reuseExistingServer: !process.env.CI,
        timeout: 120_000
      }
});
