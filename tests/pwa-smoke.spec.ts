import { test, expect } from '@playwright/test';

// Laptop: the button sits in the top bar. Phone shell: it moves into the large-title row.
const ASK_DESK_BTN = '.topbar #assistant-toggle-btn, [data-testid="topbar"] #assistant-toggle-btn, #c2-title-actions #assistant-toggle-btn';

test.describe('Clarity Desk PWA Smoke Suite', () => {
  test('1. Manifest presence, linkage, and valid schema', async ({ page, request }) => {
    await page.goto('/', { waitUntil: 'domcontentloaded' });

    // Verify manifest link tag in DOM
    const manifestLink = page.locator('link[rel="manifest"]');
    await expect(manifestLink).toHaveCount(1);
    const href = await manifestLink.getAttribute('href');
    expect(href).toBeTruthy();

    // Fetch and parse manifest.json
    const res = await request.get(href || 'manifest.json');
    expect(res.status(), 'manifest.json must return HTTP 200').toBe(200);

    const manifest = await res.json();
    expect(manifest.name).toBe('Clarity Desk');
    expect(manifest.short_name).toBe('Clarity Desk');
    expect(manifest.display).toBe('standalone');
    expect(manifest.start_url).toBeTruthy();
    expect(manifest.theme_color).toMatch(/^#[0-9a-fA-F]{6}$/);
    expect(manifest.background_color).toMatch(/^#[0-9a-fA-F]{6}$/);

    // Verify icons array has valid entries
    expect(Array.isArray(manifest.icons)).toBe(true);
    expect(manifest.icons.length).toBeGreaterThanOrEqual(2);

    // Verify key icon assets are reachable
    for (const icon of manifest.icons.slice(0, 3)) {
      const iconRes = await request.get(icon.src);
      expect(iconRes.status(), `Icon asset ${icon.src} must be reachable`).toBe(200);
    }

    // Long-press shortcuts: each opens a real page and keeps the app's own scope
    expect(manifest.shortcuts.map((x: any) => x.url)).toEqual(['./index.html#dashboard', './index.html#assignments', './index.html#timetable']);
    for (const sc of manifest.shortcuts) {
      expect(sc.name).toBeTruthy();
      expect((await request.get(sc.icons[0].src)).status()).toBe(200);
    }
  });

  test('1c. Install screenshots: a narrow and a wide one, and the app identity is unchanged', async ({ page, request }) => {
    await page.goto('/', { waitUntil: 'domcontentloaded' });
    const href = await page.locator('link[rel="manifest"]').getAttribute('href');
    const manifest = await (await request.get(href || 'manifest.json')).json();
    // These three decide which installed app the phone updates: never changed.
    expect(manifest.id).toBe('/clarity-desk');
    expect(manifest.start_url).toBe('./index.html');
    expect(manifest.scope).toBe('.');
    const shots = manifest.screenshots || [];
    for (const [form, size] of [['narrow', '1080x1920'], ['wide', '1920x1080']]) {
      const one = shots.filter((x: any) => x.form_factor === form);
      expect(one, `one ${form} screenshot`).toHaveLength(1);
      expect(one[0].sizes).toBe(size);
      expect(one[0].type).toBe('image/png');
      expect(one[0].label).toBeTruthy();
      const res = await request.get(one[0].src);
      expect(res.status(), `${one[0].src} must be reachable`).toBe(200);
      expect(res.headers()['content-type']).toContain('image/png');
    }
  });

  test('1b. A shortcut opens its page', async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('cos_onboarding_done', 'true'));
    await page.goto('/index.html#timetable', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('#page-timetable')).toHaveClass(/active/);
  });

  test('2. Service worker registers, activates, and controls page', async ({ page }) => {
    await page.goto('/', { waitUntil: 'domcontentloaded' });

    // Wait for Service Worker registration & activation
    const swStatus = await page.evaluate(async () => {
      if (!('serviceWorker' in navigator)) return { supported: false };
      try {
        const reg = await navigator.serviceWorker.ready;
        const worker = reg.active;
        // `.ready` resolves as soon as a worker becomes `active`, which can
        // happen right as it enters "activating" -- wait for the actual
        // "activated" state (or the statechange event) instead of sampling
        // state at that instant, to avoid a race against the real signal.
        if (worker && worker.state !== 'activated') {
          await new Promise((resolve) => {
            const onChange = () => {
              if (worker.state === 'activated') {
                worker.removeEventListener('statechange', onChange);
                resolve(undefined);
              }
            };
            worker.addEventListener('statechange', onChange);
          });
        }
        return {
          supported: true,
          active: !!reg.active,
          state: reg.active?.state || 'none'
        };
      } catch (err) {
        return { supported: true, error: String(err) };
      }
    });

    expect(swStatus.supported, 'Service worker must be supported in browser').toBe(true);
    expect(swStatus.active, 'Service worker must be active').toBe(true);
    expect(swStatus.state).toBe('activated');

    // Reload page and confirm service worker controls the client
    await page.reload({ waitUntil: 'domcontentloaded' });
    const isControlled = await page.evaluate(() => !!navigator.serviceWorker.controller);
    expect(isControlled, 'Service worker must control the page after reload').toBe(true);
  });

  test('3. Offline shell resilience', async ({ context, page }) => {
    // Initial online load to ensure precache settlement
    await page.goto('/', { waitUntil: 'domcontentloaded' });

    await page.evaluate(async () => {
      if ('serviceWorker' in navigator) {
        await navigator.serviceWorker.ready;
      }
    });

    // Simulate browser offline condition
    await context.setOffline(true);

    try {
      // Reload under offline state
      await page.reload({ waitUntil: 'domcontentloaded' });

      // Verify app shell and essential UI components render offline
      const topbar = page.locator(ASK_DESK_BTN);
      await expect(topbar.first()).toBeVisible({ timeout: 5000 });

      const mainContent = page.locator('.app-shell, main, #app');
      await expect(mainContent.first()).toBeVisible();

      // Verify page is not a browser network error screen
      const title = await page.title();
      expect(title).toContain('Clarity Desk');
    } finally {
      // Always restore online state
      await context.setOffline(false);
    }
  });

  test('4. Update safety and cache version verification', async ({ page }) => {
    await page.goto('/', { waitUntil: 'domcontentloaded' });

    const cacheAudit = await page.evaluate(async () => {
      if (!('caches' in window)) return { supported: false, keys: [] };
      if ('serviceWorker' in navigator) {
        // The versioned cache is created during the SW's install handler and
        // pruned to one entry during its activate handler -- both must have
        // actually run before caches.keys() reflects the final state.
        // Checking right after navigation races that work; wait for the
        // real "activated" signal instead, same as the registration test.
        const reg = await navigator.serviceWorker.ready;
        const worker = reg.active;
        if (worker && worker.state !== 'activated') {
          await new Promise((resolve) => {
            const onChange = () => {
              if (worker.state === 'activated') {
                worker.removeEventListener('statechange', onChange);
                resolve(undefined);
              }
            };
            worker.addEventListener('statechange', onChange);
          });
        }
      }
      const keys = await caches.keys();
      return { supported: true, keys };
    });

    expect(cacheAudit.supported).toBe(true);
    // Cache version must match repository naming convention (clarity-desk-v*)
    const versionedCaches = cacheAudit.keys.filter((k: string) => k.startsWith('clarity-desk-v'));
    expect(versionedCaches.length, 'At least one versioned Clarity Desk cache must exist').toBeGreaterThanOrEqual(1);

    // Confirm no multi-version cache collision
    expect(versionedCaches.length, 'Only the latest active cache version should remain after activation').toBe(1);
  });

  test('5. Installed app opens from the saved copy when the network stalls', async ({ context, page }) => {
    // Install and let the precache settle, then reload so the worker controls the page.
    await page.goto('/', { waitUntil: 'domcontentloaded' });
    await page.evaluate(async () => {
      const reg = await navigator.serviceWorker.ready;
      const w = reg.active;
      if (w && w.state !== 'activated') {
        await new Promise((r) => w.addEventListener('statechange', () => w.state === 'activated' && r(undefined)));
      }
    });
    await page.reload({ waitUntil: 'domcontentloaded' });
    expect(await page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);

    // A slow network that never fails: same-origin requests hang (the
    // worker's own fetches included), like the stalled path to the CDN.
    // firebase-config.local.js is a localhost-only dev file, never cached.
    const origin = new URL(page.url()).origin;
    await context.route((url) => url.origin === origin && !url.pathname.endsWith('.local.js'), () => { /* never answer */ });
    try {
      const t0 = Date.now();
      await page.reload({ waitUntil: 'commit' });
      await expect(page.locator(ASK_DESK_BTN).first()).toBeVisible({ timeout: 15000 });
      // The shell HTML lays out before app.js runs; wait for the app itself.
      await page.waitForFunction(() => typeof (window as any).setTheme === 'function', null, { timeout: 15000 });
      const ms = Date.now() - t0;
      console.log(`Stalled network: app started after ${ms} ms`);
      // One NETWORK_WAIT_MS (3 s) for the page; app.js, style.css and data.js
      // then use their saved copies at once (slow mode), not 3 s each.
      expect(ms, 'the app should start about 3 s after the page is opened').toBeLessThan(5000);
    } finally {
      await context.unrouteAll({ behavior: 'ignoreErrors' });
    }

    // Normal network again: the worker fetches fresh files from the network
    // (and saves them), so the next open uses the new copy.
    const fresh: string[] = [];
    context.on('requestfinished', (req) => {
      // By file name at any address: the site's own copy locally, jsDelivr's on the live site (#498).
      if (req.serviceWorker() && new URL(req.url()).pathname.endsWith('/app.js')) fresh.push(req.url());
    });
    await page.reload({ waitUntil: 'domcontentloaded' });
    await expect(page.locator(ASK_DESK_BTN).first()).toBeVisible();
    await expect.poll(() => fresh.length, { message: 'the worker should fetch app.js from the network' }).toBeGreaterThan(0);
  });
});

test('Lexend is self-hosted, in use, and precached for offline', async ({ page, request }) => {
  expect((await request.get('/fonts/lexend.woff2')).status()).toBe(200);
  await page.goto('/');
  await page.waitForFunction(() => typeof (window as any).navigate === 'function');
  await page.evaluate(() => document.fonts.load("400 16px Lexend"));
  expect(await page.evaluate(() => document.fonts.check("400 16px Lexend"))).toBe(true);
  expect(await page.evaluate(() => getComputedStyle(document.body).fontFamily)).toContain('Lexend');
  const cached = await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
    for (const k of await caches.keys()) if (await (await caches.open(k)).match('fonts/lexend.woff2')) return true;
    return false;
  });
  expect(cached).toBe(true);
});

test.describe('Installed desk storage', () => {
  for (const mode of ['tab', 'already granted', 'grant', 'deny', 'rejected', 'unsupported', 'pending', 'no query', 'query failed']) {
    test(mode, async ({ page }) => {
      const errors: string[] = [];
      page.on('pageerror', e => errors.push(e.message));
      await page.addInitScript(mode => {
        const calls: string[] = (window as any).__storageCalls = [];
        if (mode === 'grant') {
          const media = window.matchMedia.bind(window);
          window.matchMedia = query => media(query === '(display-mode: standalone)' ? 'all' : query);
        } else Object.defineProperty(navigator, 'standalone', { value: mode !== 'tab' });
        const storage = {
          persisted: mode === 'no query' ? undefined : async () => {
            calls.push('check');
            if (mode === 'query failed') throw Error('storage restricted');
            return mode === 'already granted';
          },
          persist: async () => {
            calls.push(performance.getEntriesByName('cd-app-ready').length ? 'request' : 'early');
            if (mode === 'pending') return new Promise(() => {});
            if (mode === 'rejected') throw Error('storage restricted');
            return mode !== 'deny';
          }
        };
        Object.defineProperty(navigator, 'storage', { value: mode === 'unsupported' ? undefined : storage });
        localStorage.setItem('cos_onboarding_done', '1');
        localStorage.setItem('cos_onboarding_dismissed', 'true');
      }, mode);
      await page.goto('/', { waitUntil: 'domcontentloaded' });
      await page.waitForFunction(() => performance.getEntriesByName('cd-app-ready').length > 0);
      const calls = await page.evaluate(async () => {
        await new Promise(resolve => setTimeout(resolve, 0));
        (window as any).navigate('settings');
        return (window as any).__storageCalls;
      });
      await expect(page.locator('#settings-sync-text')).toBeAttached();
      expect(calls).toEqual(mode === 'tab' || mode === 'unsupported' ? [] :
        mode === 'already granted' || mode === 'query failed' ? ['check'] : mode === 'no query' ? ['request'] : ['check', 'request']);
      if (mode === 'tab' || mode === 'pending') {
        await page.evaluate(() => {
          (window as any).navigate('links');
          (window as any).openAddResourceForSubject('Audit Subject', 'AUD');
        });
        await page.fill('#lsm-code', 'AUD');
        await page.getByRole('button', { name: 'Save Vault' }).click();
        await page.evaluate(() => {
          if (!document.getElementById('lrm-file-input')) (window as any).openAddResourceForSubject('Audit Subject', 'AUD');
          (window as any).setResourceInputMode('file');
        });
        await page.setInputFiles('#lrm-file-input', { name: 'notes.txt', mimeType: 'text/plain', buffer: Buffer.from('notes') });
        await page.fill('#lrm-label', 'Persistence test notes');
        await page.getByRole('dialog', { name: 'Add Vault Material' }).locator('.btn-primary').last().click();
        await page.waitForFunction(() => localStorage.getItem('cos_custom_links')?.includes('Persistence test notes'));
        expect(await page.evaluate(() => (window as any).__storageCalls)).toEqual(['check', 'request']);
      }
      expect(errors).toEqual([]);
    });
  }
});
