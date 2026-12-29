import type { Page } from '@playwright/test';

// The first screen is the corridor (start-link.js). The old welcome is its safety net and holds
// Log in, so its specs open it straight away instead of waiting for the corridor to fail.
export const oldWelcomeFirst = ({ page }: { page: Page }) => page.addInitScript(() => {
  Object.defineProperty(window, 'showWelcome', { configurable: true, get: () => (window as any).showOnboardingModal, set: () => {} });
});
