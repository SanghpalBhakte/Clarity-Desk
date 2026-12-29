import { defineConfig, devices } from '@playwright/test';
import { localPort } from './tests/helpers/port.cjs';

// Each .claude/worktrees/<name> folder gets its own port (tests/helpers/port.cjs). The main folder and CI keep 4173.
const PORT = localPort();
process.env.PORT = PORT; // the web server (tests/serve.mjs) and tests/global-setup.ts read it
// Students are in India, GitHub's computers run on UTC: a test that passed here failed there (#717).
// TZ covers the test code (its own `new Date()`), timezoneId below covers the page.
process.env.TZ = 'Asia/Kolkata';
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
    timezoneId: 'Asia/Kolkata',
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
    },
    // Safari's engine, for students on an iPhone (npm run test:iphone). A short list: the full
    // suite takes ~25 min here. Service workers are off because in WebKit page.route does not see
    // requests that pass through one, so a faked feedback or photo request would go out for real;
    // iphone-offline.spec.ts turns them back on and uses its own server.
    {
      name: 'webkit-iphone',
      testMatch: /\/(iphone-offline|tab-answers|mobile-layout|core-flows|scan-review|first-visit|more-sheet-focus|c2-shell|settings-home|phone-back)\.spec\.ts$/,
      // Laptop and Android widths: Chrome's runs cover those.
      grepInvert: /(1024|1279|1280|1440|1920) ?px|1280x800|at 1280:|laptop sidebar:|laptop: no top bar|Laptop table|200% zoom|side menu at|first tap at (344|360|600|767)/,
      use: { ...devices['iPhone 15'], serviceWorkers: 'block' }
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
