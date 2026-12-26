import { test, expect, Browser, Page } from '@playwright/test';
// @ts-ignore -- plain .mjs fixture shared with node tests
import { MESSY_DESK, MESSY_FLAGS, MESSY_AT } from './messy-desk.mjs';

// ==================================================================
// Messages in the open tab (tab-answer.js). The first half guards the nav bar
// itself: every tab opens on the first tap, whatever the bar is saying.
// Spec: docs/superpowers/specs/2026-12-25-tab-answers-design.md
// ==================================================================

type Bar = Page & { errs: string[] };
const TABS = [['dashboard', 'Today'], ['timetable', 'Timetable'], ['subjects', 'Subjects'], ['assignments', 'Tasks']];
const THEMES: Record<string, string> = { terracotta: 'Highlighter', rose: 'Old Campus', lavender: 'Campus Sunset', apricot: 'Lo-fi' };
const w = (page: Page) => page.viewportSize()!.width;

async function open(browser: Browser, o: any = {}): Promise<Bar> {
  const width = o.w || 393, phone = width < 768;
  const c = await browser.newContext({ viewport: { width, height: o.h || (phone ? 852 : 800) }, hasTouch: phone, isMobile: phone, timezoneId: 'Asia/Kolkata', serviceWorkers: o.sw ? 'allow' : 'block', reducedMotion: o.reduce ? 'reduce' : 'no-preference' });
  const p = await c.newPage() as Bar;
  p.setDefaultTimeout(8000); p.errs = []; p.on('pageerror', (e) => p.errs.push(e.message));
  if (o.blocked) await p.route('**/tab-answer.js', (r) => r.abort());
  await p.clock.install({ time: new Date(MESSY_AT) });
  await p.addInitScript(([d, f, t, a]: any) => {
    const w = window as any;
    w.__buzz = [];
    Object.defineProperty(navigator, 'vibrate', { configurable: true, value: (ms: any) => { w.__buzz.push(ms); return true; } });
    if (sessionStorage.getItem('seeded')) return;
    sessionStorage.setItem('seeded', '1');
    for (const x of [d, f]) for (const [k, v] of Object.entries(x)) localStorage.setItem(k, typeof v === 'string' ? v : JSON.stringify(v));
    localStorage.setItem('cos_theme', t); localStorage.setItem('cos_accent', a);
  }, [MESSY_DESK, MESSY_FLAGS, o.dark ? 'midnight-ink' : 'paper-slate', o.accent || 'rose']);
  await p.goto('/', { waitUntil: 'load' });
  if (!o.blocked) await p.waitForFunction(() => !!(window as any).tabAnswer);
  await p.clock.runFor(1500);
  // From here only tick() and runFor() move time. Left running, a slow computer's own seconds ended
  // messages early (CI, 2026-12-26).
  await p.clock.pauseAt(await p.evaluate(() => Date.now() + 5000));
  // An iPhone's scroll bar floats over the page. On Linux, Safari's engine gives it 6 px, which moves the tabs.
  if (browser.browserType().name() === 'webkit') await p.addStyleTag({ content: '::-webkit-scrollbar{display:none}' });
  if (o.root) await p.addStyleTag({ content: `html{font-size:${o.root}px!important}` });
  // Start-up messages (a countdown card) are not what these tests are about.
  await p.evaluate(() => { const s = (window as any).toastState; s.ordinaryQueue = []; if (s.visible) (window as any).closeToast(s.visible, true); document.querySelectorAll('.celebrate-card').forEach((e) => e.remove()); });
  return p;
}
// Moves the clock, then ends every short animation, so checks see the settled bar without waiting for it.
const tick = async (p: Page, ms: number) => {
  await p.clock.runFor(ms);
  for (let i = 0; i < 2; i++) {
    await p.waitForTimeout(25);
    await p.evaluate(() => document.getAnimations().forEach((a) => { if (Number(a.effect?.getComputedTiming().endTime) < 2000) try { a.finish(); } catch (_) { /* endless one */ } }));
  }
};
const st = (p: Page) => p.evaluate(() => { const e = document.querySelector('.cd-say') as HTMLElement | null; return { phase: e?.dataset.phase || '', t: e?.dataset.t || '' }; });
const clear = (p: Page) => p.evaluate(() => { const s = (window as any).toastState; s.ordinaryQueue = []; if (s.visible) (window as any).closeToast(s.visible, true); });
const send = (p: Page, tab: any, msg = 'Test message', action = true) => p.evaluate(([t, m, a]: any) => {
  const w = window as any; w.__acted = 0;
  w.showToast(m, 'done', { tab: t, key: 'done:test', action: a ? { label: 'Undo', fn: () => { w.__acted++; } } : null });
}, [tab, msg, action]);
const TALK: any = { say: { say: 'DEMP 69.7%', short: 'Now 69.7%' }, win: { say: 'Overall 75.1%', short: 'Now 75.1%', win: 'Back above 75%' } };
const AT: any = { say: 700, win: 2500, do: 4100 };
// Shows a message and stops in one of its three parts: the words, the whole bar, or the held Undo.
const phase = async (p: Page, k: string) => { await clear(p); await send(p, TALK[k] || TALK.say); await tick(p, AT[k]); expect((await st(p)).phase, k).toBe(k); };
const acted = (p: Page) => p.evaluate(() => (window as any).__acted);
const bar = (p: Page) => p.evaluate(() => {
  const v = [...document.querySelectorAll('.bottom-nav-item')] as HTMLElement[], r = (e: Element) => e.getBoundingClientRect(), n = r(document.querySelector('.bottom-nav')!), s = document.querySelector('.cd-say');
  const near = (x: number) => Math.round(x * 2) / 2;
  let cut = false;
  if (s) { const g = document.createRange(); g.selectNodeContents(s.querySelector('.w')!); const b = g.getBoundingClientRect(), q = r(s); cut = b.left < q.left + 5 || b.right > q.right - 5; }
  return {
    active: v.filter((e) => e.classList.contains('active')).map((e) => e.dataset.nav || 'more'),
    page: (document.querySelector('.section-page.active') as HTMLElement)?.dataset.page,
    xs: v.map((e) => near(r(e).left)), ws: v.map((e) => near(r(e).width)),
    inside: v.every((e) => r(e).left >= n.left - 0.5 && r(e).right <= n.right + 0.5),
    overlap: v.some((e, i) => i > 0 && r(e).left < r(v[i - 1]).right - 0.5),
    cover: s ? v.filter((e) => !e.classList.contains('active') && r(e).left + 12 < r(s).right && r(s).left < r(e).right - 12).map((e) => e.dataset.nav || 'more') : [],
    cut,
  };
});
const tap = async (p: Page, key: string) => { const b = (await p.locator(`.bottom-nav-item[data-nav="${key}"]`).boundingBox())!; await p.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2); };
const fine = async (p: Bar) => { expect(p.errs).toEqual([]); await p.context().close(); };
const healthy = (n: any, where: string) => { expect(n.active.length, where).toBe(1); expect(n.inside, `${where}: tabs inside the bar`).toBe(true); expect(n.overlap, `${where}: tabs overlap`).toBe(false); expect(n.cut, `${where}: words cut`).toBe(false); };
const onPhone = () => test.info().project.name !== 'chromium-desktop';   // Android size, and Safari's engine at iPhone size
const phoneOnly = () => test.skip(!onPhone(), 'the bottom bar is phone size');
const laptopOnly = () => test.skip(test.info().project.name !== 'chromium-desktop', 'the side menu is laptop size; run once');
const box = (p: Page) => p.locator('#toast-container .toast.toast-show:not(.celebrate-card)');

test.describe('the nav bar keeps working', () => {
  for (const [accent, name] of Object.entries(THEMES)) for (const dark of [false, true]) test(`readable in ${name} ${dark ? 'dark' : 'light'}`, async ({ browser }) => {
    phoneOnly();
    const p = await open(browser, { accent, dark });
    for (const k of ['say', 'win', 'do']) {
      await phase(p, k); healthy(await bar(p), k);
      const c = await p.evaluate(() => {
        const cv = document.createElement('canvas').getContext('2d', { willReadFrequently: true })!;
        const L = (col: string) => { cv.clearRect(0, 0, 1, 1); cv.fillStyle = col; cv.fillRect(0, 0, 1, 1); const [r, g, b] = [...cv.getImageData(0, 0, 1, 1).data].slice(0, 3).map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
        const R = (a: string, b: string) => { const x = L(a), y = L(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
        const e = document.querySelector('.cd-say')!, s = getComputedStyle(e), g = e.querySelector('.g');
        return Math.min(R(s.color, s.backgroundColor), g ? R(s.color, getComputedStyle(g).backgroundColor) : 99);
      });
      expect(c, k).toBeGreaterThanOrEqual(4.5);
    }
    await fine(p);
  });

  for (const width of [320, 344, 360, 393, 430, 600, 767]) test(`every tab opens on the first tap at ${width}`, async ({ browser }) => {
    phoneOnly(); test.setTimeout(120_000);
    const p = await open(browser, { w: width });
    for (const k of ['say', 'win', 'do']) for (const [from] of TABS) for (const [to] of TABS) {
      if (from === to) continue;
      const where = `${k} ${from} to ${to}`;
      await clear(p); await p.evaluate((x) => (window as any).navigateTo(x), from); await phase(p, k);
      const n = await bar(p); healthy(n, where); if (k !== 'win') expect(n.cover, where).toEqual([]);
      await tap(p, to); await tick(p, 60);
      const m = await bar(p); expect(m.page, where).toBe(to); expect(m.active, where).toEqual([to]); healthy(m, where);
      expect(await acted(p), `${where} must not undo`).toBe(0);
    }
    await fine(p);
  });

  test('the bar is exactly the same afterwards', async ({ browser }) => {
    phoneOnly();
    const p = await open(browser);
    for (const [t] of TABS) { await p.evaluate((x) => (window as any).navigateTo(x), t); await tick(p, 500); const before = await bar(p); await send(p, TALK.say); await tick(p, 700); await tick(p, 12000); expect(await bar(p), t).toEqual(before); await expect(p.locator('.cd-say')).toHaveCount(0); }
    await fine(p);
  });

  test('a tap while it talks goes to the tab, and never undoes', async ({ browser }) => {
    phoneOnly();
    const p = await open(browser); await phase(p, 'say'); await tap(p, 'dashboard'); await tick(p, 50);
    expect(await acted(p)).toBe(0); expect((await st(p)).phase).toBe('say'); await fine(p);
  });

  test('a double tap on a tab never undoes', async ({ browser }) => {
    phoneOnly();
    const p = await open(browser); await phase(p, 'do'); await tap(p, 'timetable'); await p.clock.runFor(100); await p.waitForTimeout(100); await tap(p, 'timetable'); await tick(p, 50);
    expect(await acted(p)).toBe(0); expect((await bar(p)).page).toBe('timetable'); await fine(p);
  });

  test('a tap as Undo arrives is ignored, the next one works', async ({ browser }) => {
    phoneOnly();
    const p = await open(browser); await clear(p);
    await send(p, TALK.say); await tick(p, 3950); await p.clock.runFor(100); await tap(p, 'dashboard'); expect(await acted(p)).toBe(0);
    await tick(p, 500); await p.locator('.cd-say').tap(); expect(await acted(p)).toBe(1); await tick(p, 200); expect((await st(p)).phase).toBe(''); await fine(p);
  });

  test('More opens in every part, and the message moves out of the way', async ({ browser }) => {
    phoneOnly();
    const p = await open(browser);
    for (const k of ['say', 'win', 'do']) {
      await phase(p, k); const b = (await p.locator('#bnav-more').boundingBox())!; await p.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2); await tick(p, 500);
      expect(await p.getAttribute('#bnav-more', 'aria-expanded'), k).toBe('true'); expect((await st(p)).phase, k).toBe('');
      await p.evaluate(() => (window as any).closeMoreSheet()); await tick(p, 500); healthy(await bar(p), `More, ${k}`);
    }
    await fine(p);
  });

  test('pages without a tab of their own', async ({ browser }) => {
    phoneOnly();
    const p = await open(browser);
    for (const g of ['settings', 'vault', 'calendar', 'summary']) {
      await clear(p); await p.evaluate((x) => (window as any).navigateTo(x), g); await tick(p, 200); await send(p, TALK.say); await tick(p, 700);
      if ((await st(p)).phase) { const m = await bar(p); healthy(m, g); expect(m.cover, g).toEqual([]); } else await expect(box(p)).toBeVisible();
      await tap(p, 'dashboard'); await tick(p, 60); expect((await bar(p)).page).toBe('dashboard');
    }
    await fine(p);
  });

  test('turning the phone, and growing to laptop size', async ({ browser }) => {
    phoneOnly();
    const p = await open(browser); await phase(p, 'do');
    // The browser tells the page about its new size a moment later: wait until the message has moved.
    const sits = (where: string) => expect(p.locator(`${where} .cd-say[data-phase="do"]`)).toBeVisible();
    await p.setViewportSize({ width: 700, height: 393 }); await tick(p, 100); await sits('.bottom-nav'); healthy(await bar(p), 'turned');
    await p.setViewportSize({ width: 1280, height: 800 }); await tick(p, 100); await sits('.sidebar');
    await p.setViewportSize({ width: 393, height: 852 }); await tick(p, 100); await sits('.bottom-nav'); healthy(await bar(p), 'back');
    await tap(p, 'subjects'); await tick(p, 50); expect((await bar(p)).page).toBe('subjects'); await fine(p);
  });

  for (const root of [20, 24]) test(`large text, ${root}px`, async ({ browser }) => {
    phoneOnly();
    const p = await open(browser, { w: 360, root }), before = await bar(p);
    for (const k of ['say', 'win', 'do']) {
      await clear(p); await send(p, TALK[k] || TALK.say); await tick(p, AT[k]);
      if ((await st(p)).phase) { const n = await bar(p); expect(n.cut, k).toBe(false); if (k !== 'win') expect(n.cover, k).toEqual([]); if (before.inside) expect(n.inside, k).toBe(true); } else await expect(box(p), k).toBeVisible();
    }
    await fine(p);
  });

  test('a long name uses the short words, a long message uses the box', async ({ browser, browserName }) => {
    phoneOnly();
    // Safari's letters are a little wider: at 320 even the short words go to the box. No current iPhone is under 375.
    const p = await open(browser, { w: browserName === 'webkit' ? 340 : 320 });
    await send(p, { say: 'Universal Human Values 100.0%', short: 'Now 100.0%' }); await tick(p, 700); expect((await st(p)).t).toBe('Now 100.0%'); healthy(await bar(p), 'long name');
    await clear(p); await send(p, { say: 'Your phone’s storage is full' }, 'Your phone’s storage is full'); await tick(p, 700); expect((await st(p)).phase).toBe(''); await expect(box(p)).toContainText('storage is full'); await fine(p);
  });

  test('a tab change glides, and the page is not laid out again for every frame of it', async ({ browser }) => {
    phoneOnly();
    const p = await open(browser), rest = async () => { const m = await bar(p); return { xs: m.xs, ws: m.ws, active: m.active }; }, today = await rest();
    await p.evaluate(() => { const o = Element.prototype.animate; Element.prototype.animate = function (...a: any) { const x = o.apply(this, a); x.pause(); return x; }; });
    await tap(p, 'assignments');
    const moving = await p.evaluate(() => document.getAnimations().filter((a: any) => a.effect.target.closest('.bottom-nav')).map((a: any) => a.transitionProperty || Object.keys(a.effect.getKeyframes()[0]).filter((k) => !/offset|easing|composite/i.test(k)).join()));
    expect(moving).toContain('clipPath'); expect(moving.filter((k) => !/^(transform|opacity|clipPath|color)$/.test(k)), 'only things that need no layout').toEqual([]);
    expect(await p.locator('.cd-pill').count()).toBe(1);
    // Changing your mind half-way: the last tab wins, one pill, and nothing is left behind.
    await tap(p, 'subjects'); await tap(p, 'dashboard'); expect(await p.locator('.cd-pill').count()).toBe(1);
    await tick(p, 400); await expect(p.locator('.cd-pill')).toHaveCount(0); expect(await p.locator('.bottom-nav.cd-glide').count()).toBe(0); expect(await rest()).toEqual(today); await fine(p);
  });

  // The icons slide, the touch areas do not: a second tap straight away must never open the neighbour.
  test('while the bar moves, every tab can already be tapped where it will rest', async ({ browser }) => {
    phoneOnly();
    const p = await open(browser, { w: 360 });
    await p.evaluate(() => { const o = Element.prototype.animate; Element.prototype.animate = function (...a: any) { const x = o.apply(this, a); x.pause(); return x; }; });
    const wrong = (where: string) => p.evaluate((at) => ([...document.querySelectorAll('.bottom-nav-item')] as HTMLElement[]).flatMap((e) => {
      const n = e.closest('.bottom-nav') as HTMLElement, b = n.getBoundingClientRect(), hit = document.elementFromPoint(b.left + n.clientLeft + e.offsetLeft + e.offsetWidth / 2, b.top + b.height / 2);
      return hit?.closest('.bottom-nav-item, .cd-say') === e || hit?.closest('.cd-say') ? [] : [`${at}: ${e.dataset.nav || 'more'}`];
    }), where);
    for (const [from] of TABS) for (const [to] of TABS) if (from !== to) { await tap(p, from); await tick(p, 400); await tap(p, to); expect(await wrong(`${from} to ${to}`)).toEqual([]); await tick(p, 400); }
    await send(p, TALK.say); await p.clock.runFor(700); expect((await st(p)).phase).toBe('say'); expect(await wrong('a message arrives')).toEqual([]);
    await tick(p, 10); await clear(p); expect(await wrong('a message leaves')).toEqual([]); await fine(p);
  });

  test('reduced motion: a tab change is instant', async ({ browser }) => {
    phoneOnly();
    const p = await open(browser, { reduce: true }); await tap(p, 'subjects'); expect(await p.locator('.cd-pill').count()).toBe(0); expect((await bar(p)).active).toEqual(['subjects']); await fine(p);
  });

  // A quick thumb: random tabs, messages, waits and More, 160 ms between taps.
  for (const seed of [1, 2, 3, 4, 5, 6]) test(`a fast thumb never misses, ${seed}`, async ({ browser }) => {
    phoneOnly(); test.setTimeout(90_000);
    const p = await open(browser, { w: [320, 360, 393][seed % 3], dark: seed % 2 === 0 });
    let r = seed * 7919; const missed: string[] = []; const rnd = (n: number) => (r = (r * 48271) % 2147483647) % n;
    for (let i = 0; i < 60; i++) {
      const a = rnd(6), t = TABS[rnd(4)][0], k = rnd(3), d = rnd(5000);
      if (a < 3) { await p.waitForTimeout(160); await tap(p, t); await p.clock.runFor(d % 500); if ((await bar(p)).page !== t) missed.push(`${i}:${t}`); }
      else if (a === 3) { await clear(p); await send(p, [TALK.say, TALK.win, { say: 'Done', sayUntil: 1000 }][k]); }
      else if (a === 4) await p.clock.runFor(d);
      else { await p.evaluate(() => (window as any).toggleMoreSheet()); await p.clock.runFor(300); await p.evaluate(() => (window as any).closeMoreSheet()); await p.waitForTimeout(160); }
    }
    expect(missed).toEqual([]); await clear(p); await tick(p, 500); expect((await st(p)).phase).toBe(''); healthy(await bar(p), 'afterwards'); await fine(p);
  });

  for (const [width, dark] of [[1280, false], [1280, true], [1440, false], [820, false]] as [number, boolean][]) test(`side menu at ${width} ${dark ? 'dark' : 'light'}`, async ({ browser }) => {
    laptopOnly();
    const p = await open(browser, { w: width, dark });
    const hidden = () => p.evaluate(() => [...document.querySelectorAll('.sidebar .nav-item[data-nav] span')].filter((s) => getComputedStyle(s).visibility === 'hidden').map((s) => s.textContent!.trim()));
    await send(p, TALK.say); await tick(p, 700);
    const shown = !!(await st(p)).phase;
    expect(shown).toBe(width > 820);   // folded to icons at 820: the box takes it
    expect(await hidden()).toEqual(shown ? ['Today'] : []);
    if (!shown) await expect(box(p)).toBeVisible();
    await clear(p); await tick(p, 100); expect(await hidden(), 'the name comes back').toEqual([]);
    await send(p, TALK.say); await tick(p, 700);
    for (const [t] of TABS) { await p.locator(`.sidebar .nav-item[data-nav="${t}"]`).first().click(); await tick(p, 40); expect(await p.evaluate(() => (document.querySelector('.section-page.active') as HTMLElement).dataset.page)).toBe(t); }
    expect(await acted(p)).toBe(0); await fine(p);
  });
});

test.describe('when the tab cannot, the box does', () => {
  test('with the file blocked, tabs work and the box appears', async ({ browser }, info) => {
    const p = await open(browser, { blocked: true, w: onPhone() ? 393 : 1280 });
    await send(p, TALK.say, 'Marked Present'); await tick(p, 700); await expect(box(p)).toContainText('Marked Present');
    for (const [t] of TABS) { if (w(p) < 768) await tap(p, t); else await p.locator(`.sidebar .nav-item[data-nav="${t}"]`).first().click(); await tick(p, 40); expect((await bar(p)).page).toBe(t); }
    await fine(p);
  });

  test('offline, the file comes from the saved copy', async ({ browser }) => {
    phoneOnly();
    const p = await open(browser, { sw: true });
    await p.evaluate(() => navigator.serviceWorker.ready.then(() => true));
    await expect.poll(() => p.evaluate(async () => !!navigator.serviceWorker.controller && !!(await caches.match(new URL('tab-answer.js', location.href).href)))).toBe(true);
    await p.context().setOffline(true); await p.reload({ waitUntil: 'load' });
    await p.waitForFunction(() => !!(window as any).tabAnswer); await p.context().setOffline(false); await p.context().close();
  });

  test('a sheet opening moves Undo to the box with its time left', async ({ browser }) => {
    phoneOnly();
    const p = await open(browser); await clear(p); await send(p, TALK.say); await tick(p, 6000);
    await p.evaluate(() => (window as any).openMoreSheet()); await tick(p, 200);
    expect((await st(p)).phase).toBe(''); await expect(box(p).locator('.toast-action')).toHaveText('Undo');
    await tick(p, 5000); await expect(box(p)).toHaveCount(1); await tick(p, 1200); await expect(box(p)).toHaveCount(0); await fine(p);
  });

  test('typing moves it to the box, and a message while typing starts there', async ({ browser }) => {
    phoneOnly();
    const p = await open(browser), field = p.locator('#page-dashboard input:visible, #page-dashboard textarea:visible').first();
    await phase(p, 'say'); await field.focus(); await tick(p, 50); expect((await st(p)).phase).toBe(''); await expect(box(p)).toBeVisible();
    await clear(p); await send(p, TALK.say); await tick(p, 700); await expect(box(p)).toBeVisible(); await fine(p);
  });

  test('if drawing breaks, the box takes over and the bar still works', async ({ browser }) => {
    phoneOnly();
    const p = await open(browser); await clear(p);
    await p.evaluate(() => { CanvasRenderingContext2D.prototype.measureText = () => { throw new Error('test'); }; });
    await send(p, TALK.say, 'Marked Present'); await tick(p, 700); await expect(box(p)).toContainText('Marked Present'); expect((await st(p)).phase).toBe('');
    for (const [t] of TABS) { await tap(p, t); await tick(p, 30); expect((await bar(p)).page).toBe(t); }
    await fine(p);
  });

  test('a failure takes over, then Undo comes back to the tab with its time left', async ({ browser }) => {
    phoneOnly();
    const p = await open(browser); await clear(p); await send(p, TALK.say); await tick(p, 6000);
    await p.evaluate(() => (window as any).showToast('Couldn’t sync', 'fail')); await tick(p, 100); expect((await st(p)).phase).toBe(''); await expect(box(p)).toContainText('Couldn’t sync');
    await tick(p, 20000); await p.getByRole('button', { name: 'Dismiss notification' }).click(); await tick(p, 100);
    expect((await st(p)).phase).toBe('do'); await tick(p, 5000); expect((await st(p)).phase).toBe('do'); await tick(p, 1200); expect((await st(p)).phase).toBe(''); await fine(p);
  });
});

test.describe('fair to everyone', () => {
  test('keyboard focus on Undo pauses it, and focus is not lost', async ({ browser }, info) => {
    const p = await open(browser, { w: onPhone() ? 393 : 1280 }); await clear(p); await send(p, TALK.say); await tick(p, 5000);
    await p.locator('.cd-say').focus(); await tick(p, 20000); expect((await st(p)).phase).toBe('do');
    await p.evaluate(() => (document.activeElement as HTMLElement).blur()); await tick(p, 6500); expect((await st(p)).phase).toBe('do'); await tick(p, 700); expect((await st(p)).phase).toBe('');
    await send(p, TALK.say); await tick(p, 4600); await p.locator('.cd-say').focus(); await p.keyboard.press('Enter'); await tick(p, 50);
    expect(await acted(p)).toBe(1); expect(await p.evaluate(() => document.activeElement!.classList.contains('active'))).toBe(true); await fine(p);
  });

  test('a hidden app pauses it', async ({ browser }) => {
    phoneOnly();
    const p = await open(browser); await clear(p); await send(p, TALK.say); await tick(p, 5000);
    const hide = (h: boolean) => p.evaluate((x) => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => x }); document.dispatchEvent(new Event('visibilitychange')); }, h);
    await hide(true); await tick(p, 60000); await hide(false); await tick(p, 6500); expect((await st(p)).phase).toBe('do'); await tick(p, 700); expect((await st(p)).phase).toBe(''); await fine(p);
  });

  test('announced once, and the drawing stays quiet until there is something to press', async ({ browser }) => {
    phoneOnly();
    const p = await open(browser); await clear(p);
    await p.evaluate(() => { const w = window as any; w.__heard = []; new MutationObserver(() => w.__heard.push(document.getElementById('cd-announce')!.textContent)).observe(document.getElementById('cd-announce')!, { childList: true, characterData: true, subtree: true }); });
    await send(p, TALK.say, 'DEMP, Present, 69.7%'); await tick(p, 700); await expect(p.locator('.cd-say')).toHaveAttribute('aria-hidden', 'true');
    await tick(p, 3500); await expect(p.locator('.cd-say')).not.toHaveAttribute('aria-hidden', 'true'); await expect(p.locator('.cd-say')).toHaveAttribute('aria-label', 'Undo: DEMP, Present, 69.7%');
    await tick(p, 9000); expect(await p.evaluate(() => (window as any).__heard)).toEqual(['DEMP, Present, 69.7%']); await fine(p);
  });

  test('reduced motion: every part shows at once and nothing moves', async ({ browser }) => {
    phoneOnly();
    const p = await open(browser, { reduce: true }); await clear(p); await send(p, { ...TALK.win, from: 74.6, to: 75.1 }); await p.clock.runFor(20);
    expect((await st(p)).phase).toBe('say');
    for (const k of ['say', 'win', 'do']) { await phase(p, k); healthy(await bar(p), k); expect(await p.evaluate(() => document.getAnimations().filter((a) => (a.effect as KeyframeEffect)?.target?.closest('.bottom-nav')).length), k).toBe(0); }
    await fine(p);
  });
});

test.describe('marks and tasks', () => {
  const att = (p: Page) => p.evaluate(() => localStorage.getItem('cos_attendance'));
  const mark = (p: Page, how = 'attended') => p.locator(`.c2-card [data-c2-mark="${how}"], .c2-now [data-c2-mark="${how}"]`).first().tap();
  const heard = (p: Page) => p.evaluate(() => document.getElementById('cd-announce')!.textContent);
  const setMark = (p: Page, key: string, status = 'attended') => p.evaluate(([k, s]) => { const w = window as any; const d = new Date(); const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; w.setAttendance(iso, k, s); }, [key, status]);

  test('Present: the short name and the new number, then Undo puts the desk back', async ({ browser }) => {
    phoneOnly();
    const p = await open(browser), before = await att(p);
    await mark(p); await tick(p, 700); expect((await st(p)).t).toBe('DEMP 69.7%'); expect(await att(p)).not.toBe(before);
    expect(await heard(p)).not.toContain('EC303'); await expect(box(p)).toHaveCount(0);
    await tick(p, 3500); await tick(p, 400); await p.locator('.cd-say').tap(); await tick(p, 300);
    expect(JSON.parse((await att(p))!)).toEqual(JSON.parse(before!)); expect((await st(p)).phase).toBe(''); await fine(p);
  });

  test('Absent goes down and looks the same: no red', async ({ browser }) => {
    phoneOnly();
    const p = await open(browser), look = () => p.evaluate(() => { const s = getComputedStyle(document.querySelector('.cd-say')!); return [s.color, s.backgroundColor]; });
    await mark(p); await tick(p, 700); const present = await look(); await tick(p, 3900); await p.locator('.cd-say').tap(); await tick(p, 300);
    await mark(p, 'skipped'); await tick(p, 700); expect((await st(p)).t).toBe('DEMP 66.6%'); expect(await look()).toEqual(present); await fine(p);
  });

  // A changed desk: set some keys and start again.
  const reopen = async (p: Page, set: Record<string, any>) => { await p.evaluate((o) => { for (const [k, v] of Object.entries(o)) localStorage.setItem(k, JSON.stringify(v)); }, set); await p.reload({ waitUntil: 'load' }); await p.waitForFunction(() => !!(window as any).tabAnswer); await p.clock.runFor(1500); await clear(p); };

  test('one mark builds the subject list a few times, not once for every class in the week', async ({ browser }) => {
    const p = await open(browser);
    // Every build of the list reads the hidden subjects once. Counted, not timed, so a slow computer cannot fail it.
    const reads = await p.evaluate(() => {
      const get = Storage.prototype.getItem; let n = 0;
      Storage.prototype.getItem = function (k: string) { if (k === 'cos_hidden_subjects') n++; return get.call(this, k); };
      try { (document.querySelector('#page-dashboard .c2-pill[data-c2-mark="attended"]') as HTMLElement).click(); } finally { Storage.prototype.getItem = get; }
      return n;
    });
    expect(await p.evaluate(() => JSON.parse(localStorage.getItem('cos_attendance')!)['2026-11-24'].EC303_1000)).toBe('attended');
    expect(reads).toBeGreaterThan(0); expect(reads).toBeLessThanOrEqual(12); await fine(p);   // was 57: once more for each of the week's 45 classes
  });

  test('during a break it says Present; a first mark ever has nothing to roll from', async ({ browser }) => {
    phoneOnly();
    const p = await open(browser);
    await reopen(p, { cos_holiday: { on: true, since: '2026-11-20', until: null } });
    await setMark(p, 'EC303_1000'); await tick(p, 700); expect((await st(p)).t).toBe('Present');
    await reopen(p, { cos_holiday: null, cos_attendance_baseline: {}, cos_attendance: {} });
    await setMark(p, 'EC303_1000'); await tick(p, 700); expect((await st(p)).t).toBe('DEMP 100.0%'); await fine(p);
  });

  test('"Didn’t happen" says so, and clearing a mark says so', async ({ browser }) => {
    phoneOnly();
    const p = await open(browser);
    await setMark(p, 'EC303_1000', 'cancelled'); await tick(p, 700); expect((await st(p)).t).toBe("Didn't happen");
    await setMark(p, 'EC303_1000', 'cancelled'); await tick(p, 700); expect((await st(p)).t).toBe('Mark cleared'); await tick(p, 3000); expect((await st(p)).phase).toBe(''); await fine(p);
  });

  test('a mark already in the ERP scan keeps the box, which says why nothing moved', async ({ browser }) => {
    phoneOnly();
    const p = await open(browser);
    await reopen(p, { cos_attendance_baseline: { EC303: { subjectName: 'Digital Electronics and Microprocessors', subjectCode: 'EC303', present: 22, absent: 10, leave: 0, notEntered: 0, totalSessions: 60, upTo: '2026-11-24', updatedAt: '2026-11-24T04:48:00.000Z' } } });
    await setMark(p, 'EC303_1000'); await tick(p, 700); await expect(box(p)).toContainText('Already in your ERP figures'); await expect(box(p)).not.toContainText('EC303'); await fine(p);
  });

  test('five quick marks: the newest shows at once, and Undo takes back only that one', async ({ browser }) => {
    phoneOnly();
    const p = await open(browser), all = ['UniversalHumanValues_0800', 'EC303_1000', 'CS304_1115', 'MA301_1215', 'MGM51OEL115_1600'];
    for (const k of all) { await setMark(p, k); await p.clock.runFor(250); }
    const saved = JSON.parse((await att(p))!); await tick(p, 5000); expect((await st(p)).phase).toBe('do'); await p.locator('.cd-say').tap(); await tick(p, 300);
    const left = JSON.parse((await att(p))!), day = Object.keys(saved).find((d) => all[0] in saved[d])!;
    expect(Object.keys(saved[day]).filter((k) => !(k in (left[day] || {})))).toEqual([all[all.length - 1]]);
    await tick(p, 500); expect((await st(p)).phase, 'no queue behind it').toBe(''); await fine(p);
  });

  test('a plain message gives way to a mark; a box holding Undo does not', async ({ browser }) => {
    phoneOnly();
    const p = await open(browser), plain = (action: boolean) => p.evaluate((a) => (window as any).showToast('Attendance saved', 'done', a ? { action: { label: 'Undo', fn: () => {} } } : {}), action);
    await plain(false); await setMark(p, 'EC303_1000'); await tick(p, 700); expect((await st(p)).t).toBe('DEMP 69.7%'); await expect(box(p)).toHaveCount(0);
    await clear(p); await plain(true); await setMark(p, 'CS304_1115'); await tick(p, 700); await expect(box(p)).toContainText('Attendance saved'); await clear(p); await fine(p);
  });

  test('a finished task says Done, and Undo brings it back', async ({ browser }) => {
    phoneOnly();
    const p = await open(browser), done = () => p.evaluate(() => JSON.parse(localStorage.getItem('cos_custom_tasks')!).filter((t: any) => t.status === 'pending').length);
    const n = await done(); await p.locator('#page-dashboard').getByRole('checkbox', { name: /^Mark done/ }).or(p.locator('#page-dashboard').getByRole('button', { name: /^Mark done/ })).first().tap(); await tick(p, 500);
    expect((await st(p)).t).toBe('Done'); expect(await done()).toBe(n - 1); await tick(p, 3000); await tick(p, 400); await p.locator('.cd-say').tap(); await tick(p, 300); expect(await done()).toBe(n); await fine(p);
  });

  test('Undo still works after changing tab', async ({ browser }) => {
    phoneOnly();
    const p = await open(browser), before = await att(p); await mark(p); await tick(p, 4600); await tap(p, 'subjects'); await tick(p, 600);
    await p.locator('.cd-say').tap(); await tick(p, 300); expect(JSON.parse((await att(p))!)).toEqual(JSON.parse(before!)); expect((await bar(p)).page).toBe('subjects'); await fine(p);
  });
});

test.describe('the feel', () => {
  const buzz = (p: Page) => p.evaluate(() => (window as any).__buzz);
  const mark = (p: Page, how = 'attended') => p.locator(`.c2-card [data-c2-mark="${how}"]`).first().tap();
  // The digit each rolling column is showing right now.
  const digits = (p: Page) => p.evaluate(() => [...document.querySelectorAll('.cd-say .roll')].map((c) => { const b = c.getBoundingClientRect(), mid = b.top + b.height / 2; return [...c.querySelectorAll('i')].find((i) => { const q = i.getBoundingClientRect(); return q.top <= mid && mid < q.bottom; })?.textContent; }).join(''));

  test('the digits roll from the old number and land on the new one', async ({ browser }) => {
    phoneOnly();
    const p = await open(browser); await clear(p);
    // The roll is a browser animation, which the clock does not hold: keep each one, and step it by hand.
    await p.evaluate(() => { const w = window as any, animate = Element.prototype.animate; w.__rolls = []; Element.prototype.animate = function (...a: any) { const x = animate.apply(this, a); if (this.closest('.roll')) { x.pause(); w.__rolls.push(x); } return x; }; });
    const rollTo = (part: number) => p.evaluate((n) => (window as any).__rolls.forEach((a: Animation) => { if (n === 1) a.finish(); else a.currentTime = Number(a.effect!.getComputedTiming().endTime) * n; }), part);
    await send(p, { say: 'DEMP 69.7%', from: 68.8, to: 69.7 }); await p.clock.runFor(610);
    expect((await st(p)).t).toBe('DEMP 69.7%'); expect(await digits(p), 'the places that change, before they move').toBe('88');
    await rollTo(0.6); expect(await digits(p)).not.toBe('88'); await rollTo(1); expect(await digits(p)).toBe('97');
    expect(await p.locator('.cd-say .w').evaluate((e) => getComputedStyle(e).fontVariantNumeric)).toContain('tabular-nums');
    await clear(p); await send(p, { say: 'DEMP 66.6%', from: 68.8, to: 66.6 }); await p.clock.runFor(610); await rollTo(1); expect(await digits(p)).toBe('66'); await fine(p);
  });

  test('buzz: a light one on the tap, a firmer one when the number lands; Absent has no landing', async ({ browser }) => {
    phoneOnly();
    const p = await open(browser); await p.evaluate(() => { (window as any).__buzz = []; });
    await mark(p); await tick(p, 700); expect(await buzz(p)).toEqual([8]); await tick(p, 2000); expect(await buzz(p)).toEqual([8, 12]);
    await tick(p, 2000); await p.locator('.cd-say').tap(); await tick(p, 300); await p.evaluate(() => { (window as any).__buzz = []; });
    await mark(p, 'skipped'); await tick(p, 5000); expect(await buzz(p)).toEqual([8]); await fine(p);
  });

  test('the first three say Tap to undo, then just Undo', async ({ browser }) => {
    phoneOnly();
    const p = await open(browser), seen: string[] = [];
    for (let i = 0; i < 4; i++) { await clear(p); await send(p, TALK.say); await tick(p, 4600); seen.push((await st(p)).t); healthy(await bar(p), `hint ${i}`); }
    expect(seen).toEqual(['Tap to undo', 'Tap to undo', 'Tap to undo', 'Undo']); await fine(p);
  });

  test('a finished task draws a tick beside Done', async ({ browser }) => {
    phoneOnly();
    const p = await open(browser); await clear(p); await send(p, { say: 'Done', tick: true }); await tick(p, 700);
    await expect(p.locator('.cd-say svg')).toHaveCount(1); healthy(await bar(p), 'tick'); await tick(p, 4000); await expect(p.locator('.cd-say svg')).toHaveCount(0); await fine(p);
  });

  test('the card changes from the finger outwards and leaves nothing behind', async ({ browser }) => {
    phoneOnly();
    const p = await open(browser), before = await p.locator('#page-dashboard .c2-card').count(); await mark(p);
    await expect(p.locator('.cd-was')).toHaveCount(1); await expect(p.locator('.cd-was')).toHaveAttribute('aria-hidden', 'true');
    await expect(p.locator('#page-dashboard .c2-card'), 'only one class card, even now').toHaveCount(before);
    expect(await p.locator('.cd-was [data-c2-mark], .cd-was [id], .cd-was[data-row]').count()).toBe(0);
    await tick(p, 800); await expect(p.locator('.cd-was')).toHaveCount(0); await expect(p.locator('#page-dashboard .c2-card')).toHaveCount(before); await fine(p);
  });

  test('Change works while the card is still changing', async ({ browser }) => {
    phoneOnly();
    const p = await open(browser); await mark(p); await p.waitForTimeout(100);
    const b = (await p.locator('.c2-card').getByRole('button', { name: /change/i }).first().boundingBox())!; await p.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2);
    await expect(p.locator('body')).toHaveClass(/c2-sheeted/); await fine(p);
  });

  test('reduced motion: the card changes at once and the number does not roll', async ({ browser }) => {
    phoneOnly();
    const p = await open(browser, { reduce: true }); await mark(p); await p.clock.runFor(30);
    await expect(p.locator('.cd-was')).toHaveCount(0); expect(await p.locator('.cd-say .roll').count()).toBe(0); expect((await st(p)).t).toBe('DEMP 69.7%'); await fine(p);
  });
});

// The held tab only says "Undo", so it must always mean the newest thing the student did.
test.describe('Undo is always the newest thing done', () => {
  const task = (p: Page, id: string) => p.evaluate((x) => (window as any).state.customTasks.find((t: any) => t.id === x), id);
  const att = (p: Page) => p.evaluate(() => localStorage.getItem('cos_attendance') || '{}');
  const mark = (p: Page, key: string) => p.evaluate((k) => { const d = new Date(); (window as any).setAttendance(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`, k, 'attended'); }, key);
  const late = (p: Page) => p.evaluate(() => { const w = window as any; w.state.customTasks.push({ id: 'late1', title: 'Lab record', status: 'pending', isCustom: true, dueDate: '2026-11-22' }); w.navigateTo('dashboard'); });

  test('a moved task after a mark: Undo moves the task back and keeps the mark', async ({ browser }) => {
    phoneOnly();
    const p = await open(browser); await late(p); await mark(p, 'EC303_1000'); const marked = await att(p); await tick(p, 5000); expect((await st(p)).phase).toBe('do');
    await p.evaluate(() => (window as any).resolveTask('late1', { dueDate: '2026-11-25' })); await tick(p, 500);
    expect((await st(p)).phase, 'the older Undo is gone').toBe(''); await expect(box(p)).toContainText('moved to'); await box(p).locator('.toast-action').tap(); await tick(p, 300);
    expect((await task(p, 'late1')).dueDate).toBe('2026-11-22'); expect(await att(p)).toBe(marked); await fine(p);
  });

  test('the last task leaves no Undo from the task before it', async ({ browser }) => {
    phoneOnly();
    const p = await open(browser);
    await p.evaluate(() => { const w = window as any; w.state.assignments.forEach((t: any) => { t.status = 'submitted'; }); w.state.customTasks = ['a', 'b'].map((id) => ({ id, title: `Task ${id}`, status: 'pending', isCustom: true, dueDate: '2026-11-25' })); w.toggleAssignment('a'); });
    await tick(p, 4000); expect((await st(p)).phase).toBe('do'); await p.evaluate(() => (window as any).toggleAssignment('b')); await tick(p, 600);
    expect((await st(p)).phase).toBe(''); expect(await p.locator('.toast-action').count()).toBe(0); expect((await task(p, 'a')).status).toBe('submitted'); await fine(p);
  });

  test('after a failure steps in, only the newest mark comes back', async ({ browser }) => {
    phoneOnly();
    const p = await open(browser); await mark(p, 'EC303_1000'); await tick(p, 5000);
    await p.evaluate(() => (window as any).showToast('Couldn’t make the backup file', 'fail', { key: 'fail:x' })); await tick(p, 300); await mark(p, 'CS304_1115'); await tick(p, 300);
    await p.evaluate(() => (window as any).dismissToast('fail:x')); await tick(p, 300);
    expect(await p.evaluate(() => { const s = (window as any).toastState; return [s.visible.key.split(':').pop(), s.ordinaryQueue.length]; })).toEqual(['CS304_1115', 0]); await fine(p);
  });

  test('marked from its sheet: the newest class is answered at once', async ({ browser }) => {
    phoneOnly();
    const p = await open(browser); await p.clock.fastForward(2 * 3600_000); await tick(p, 500); await clear(p); await mark(p, 'EC303_1000'); await tick(p, 5000);
    const row = p.locator('.c2-row[data-row="CS304_1115"] .c2-face'); if (!(await row.isVisible())) { await p.locator('.c2-list-toggle').first().tap(); await tick(p, 300); }
    await row.tap(); await tick(p, 500); await expect(box(p), 'the older Undo moved to the box').toContainText('Present');
    await p.locator('.c2-sheet [data-c2-mark="attended"]').tap(); await tick(p, 900);
    expect((await st(p)).t).toMatch(/^COA /); await expect(box(p)).toHaveCount(0); expect(await p.evaluate(() => (window as any).toastState.ordinaryQueue.length)).toBe(0); await fine(p);
  });

  test('the same task again, with words that do not fit the tab: nothing is left on the bar', async ({ browser }) => {
    phoneOnly();
    const p = await open(browser); await late(p); await p.evaluate(() => { const w = window as any; w.toggleAssignment('late1'); w.toggleAssignment('late1'); }); await tick(p, 5000); expect((await st(p)).phase).toBe('do');
    await p.evaluate(() => (window as any).resolveTask('late1', { dueDate: '2026-11-25' })); await tick(p, 500);
    await expect(p.locator('.cd-say')).toHaveCount(0); await expect(p.locator('.bottom-nav.cd-on')).toHaveCount(0); await expect(box(p)).toContainText('moved to'); await fine(p);
  });

  test('a tap that lands as Undo arrives does not hold it there', async ({ browser }) => {
    phoneOnly();
    const p = await open(browser); await clear(p); await send(p, TALK.say); await tick(p, 3500);
    const b = (await p.locator('.bottom-nav-item.active').boundingBox())!; await p.clock.runFor(600); expect((await st(p)).phase).toBe('do');
    await p.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2); expect(await acted(p)).toBe(0); expect(await p.evaluate(() => document.activeElement!.className)).toBe('cd-say');
    await tick(p, 9000); expect((await st(p)).phase).toBe(''); await fine(p);
  });

  test('a message that arrives as the last one finishes fading stays', async ({ browser }) => {
    phoneOnly();
    const p = await open(browser); await clear(p); await send(p, TALK.say); await tick(p, 700); expect((await st(p)).phase).toBe('say');
    await p.evaluate(([say]: any) => {
      const w = window as any, el = document.querySelector('.cd-say')!;
      w.closeToast(w.toastState.visible, true);
      el.getAnimations().forEach((a) => a.finish());   // faded out: its "finished" event is on the way
      w.showToast('Next message', 'done', { tab: say, key: 'done:next', action: { label: 'Undo', fn: () => {} } });
    }, [TALK.win]);
    await tick(p, 300);
    expect(await p.evaluate(() => [document.querySelectorAll('.bottom-nav.cd-on').length, document.querySelectorAll('.cd-say').length])).toEqual([1, 1]);
    expect((await st(p)).t).toBe('Overall 75.1%'); await fine(p);
  });

  test('keyboard on Undo, then a sheet opens: Undo moves to the box and still leaves in time', async ({ browser }) => {
    laptopOnly();
    const p = await open(browser, { w: 1280 }); await clear(p); await send(p, TALK.say); await tick(p, 5000); await p.keyboard.press('Shift'); await p.locator('.cd-say').focus(); await tick(p, 500);
    expect(await p.evaluate(() => [...(window as any).toastState.visible.pauses])).toEqual(['focus']);
    await p.keyboard.press('n'); await tick(p, 500); await expect(p.locator('.modal-backdrop')).toHaveCount(1); await expect(box(p)).toHaveCount(1);
    expect(await p.evaluate(() => [...(window as any).toastState.visible.pauses])).toEqual([]); await tick(p, 12000); await expect(box(p)).toHaveCount(0); await fine(p);
  });
});

// New version, offline and back: they arrive unasked, so they wait their turn and give way.
test.describe('news', () => {
  const version = (p: Page) => p.evaluate(() => (window as any).showUpdateAvailableBanner());
  const net = (p: Page, how: 'online' | 'offline') => p.evaluate((e) => { window.dispatchEvent(new Event(e)); }, how);
  const more = (p: Page) => p.locator('#bnav-more');
  const dot = (p: Page) => p.locator('#bnav-more .bnav-dot');
  // Reloading would end the test: note the ask instead.
  const noReload = (p: Page) => p.evaluate(() => { const w = window as any; w.__reg = 0; Object.defineProperty(navigator, 'serviceWorker', { configurable: true, value: { controller: {}, addEventListener: () => {}, getRegistration: () => { w.__reg++; return new Promise(() => {}); } } }); });
  const asked = (p: Page) => p.evaluate(() => (window as any).__reg);
  const mark = (p: Page) => p.evaluate(() => { const d = new Date(); (window as any).setAttendance(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`, 'EC303_1000', 'attended'); });

  test('New version, then Switch, on phone and laptop', async ({ browser }) => {
    const p = await open(browser, { w: onPhone() ? 393 : 1280 }); await clear(p); await noReload(p); await version(p); await tick(p, 100);
    expect(await st(p)).toEqual({ phase: 'say', t: 'New version' }); await tick(p, 4000); expect(await st(p)).toEqual({ phase: 'do', t: 'Switch' });
    await expect(p.locator('.cd-say')).toHaveAttribute('aria-label', 'Switch: New version ready'); await p.clock.runFor(400);
    await p.locator('.cd-say').click(); await tick(p, 100); expect(await asked(p)).toBe(1); expect((await st(p)).phase).toBe(''); await fine(p);
  });

  test('missed: a dot on More, and a row that switches; asked again, nothing repeats', async ({ browser }) => {
    phoneOnly();
    const p = await open(browser); await clear(p); await noReload(p); await expect(more(p)).toHaveAccessibleName('More'); await expect(dot(p)).toBeHidden();
    const tasks = await p.locator('[data-nav="assignments"] .bnav-dot').first().isVisible();
    await version(p); await tick(p, 14500); expect((await st(p)).phase).toBe('');
    await expect(dot(p)).toBeVisible(); await expect(more(p)).toHaveAccessibleName('More, needs a look'); expect(await p.locator('[data-nav="assignments"] .bnav-dot').first().isVisible()).toBe(tasks);
    await version(p); await tick(p, 100); expect((await st(p)).phase).toBe(''); await expect(p.locator('#more-version')).toHaveCount(1);
    await more(p).tap(); await tick(p, 400); await expect(p.locator('#more-version')).toContainText('New version'); await p.locator('#more-version').tap(); expect(await asked(p)).toBe(1); await fine(p);
  });

  test('it waits for Undo to finish, and never takes it away', async ({ browser }) => {
    phoneOnly();
    const p = await open(browser); await clear(p); await send(p, TALK.say); await tick(p, 5000);
    await net(p, 'offline'); await version(p); await tick(p, 6500); expect((await st(p)).t).toMatch(/undo/i);
    await tick(p, 700); expect((await st(p)).t).toBe('New version'); await fine(p);
  });

  test('an ordinary message goes before waiting news, and only the newest news waits', async ({ browser }) => {
    phoneOnly();
    const p = await open(browser); await clear(p); await send(p, null, 'Holds the box'); await version(p); await net(p, 'offline'); await p.evaluate(() => (window as any).showToast('Copied', 'note'));
    expect(await p.evaluate(() => (window as any).toastState.ordinaryQueue.map((x: any) => x.msg))).toEqual(['You’re offline', 'Copied']);
    await tick(p, 7100); await tick(p, 300); await expect(box(p)).toContainText('Copied'); await tick(p, 4500); await tick(p, 300); expect((await st(p)).t).toBe('Offline');
    await tick(p, 3100); expect(await p.evaluate(() => { const s = (window as any).toastState; return [s.visible, s.ordinaryQueue.length]; })).toEqual([null, 0]); await expect(dot(p)).toBeVisible(); await fine(p);
  });

  test('a mark during Switch is answered at once and saved; the dot stays', async ({ browser }) => {
    phoneOnly();
    const p = await open(browser); await clear(p); await version(p); await tick(p, 5000); expect((await st(p)).t).toBe('Switch');
    await mark(p); await tick(p, 200); expect((await st(p)).t).toMatch(/%$/); expect(await p.evaluate(() => localStorage.getItem('cos_attendance'))).toContain('EC303_1000');
    await expect(dot(p)).toBeVisible(); await tick(p, 13000); expect((await st(p)).phase, 'it does not come back').toBe(''); await fine(p);
  });

  test('a full line of waiting Undos keeps them all; the news steps out and the dot stays', async ({ browser }) => {
    phoneOnly();
    const p = await open(browser); await clear(p);
    await p.evaluate(() => { const w = window as any; w.showToast('Couldn’t make the backup file', 'fail', { key: 'fail:x' }); for (const n of ['One', 'Two']) w.showToast(n, 'done', { key: `done:${n}`, action: { label: 'Undo', fn: () => {} } }); });
    await version(p); expect(await p.evaluate(() => (window as any).toastState.ordinaryQueue.map((x: any) => x.msg))).toEqual(['One', 'Two']);
    await expect(dot(p)).toBeVisible(); await expect(p.locator('#more-version')).toHaveCount(1); await fine(p);
  });

  test('Offline, then Online: short, then the tab name', async ({ browser }) => {
    const p = await open(browser, { w: onPhone() ? 393 : 1280 }); await clear(p);
    for (const [how, say] of [['offline', 'Offline'], ['online', 'Online']] as const) { await net(p, how); await tick(p, 100); expect((await st(p)).t).toBe(say); await expect(box(p)).toHaveCount(0); }
    await tick(p, 3100); expect((await st(p)).phase).toBe(''); await fine(p);
  });

  test('with a sheet open or while typing it uses the box; the row is still there', async ({ browser }) => {
    phoneOnly();
    const p = await open(browser); await clear(p); await noReload(p); await p.evaluate(() => (window as any).openMoreSheet()); await version(p); await tick(p, 200);
    expect((await st(p)).phase).toBe(''); await expect(box(p)).toContainText('New version ready'); await expect(p.locator('#more-version')).toBeVisible();
    await box(p).locator('.toast-action').tap(); expect(await asked(p)).toBe(1); await fine(p);
  });

  test('with the file blocked, the box shows it and Switch works', async ({ browser }) => {
    const p = await open(browser, { blocked: true, w: onPhone() ? 393 : 1280 }); await noReload(p); await version(p); await tick(p, 200);
    await expect(box(p)).toContainText('New version ready'); await box(p).locator('.toast-action').click(); expect(await asked(p)).toBe(1); await fine(p);
  });

  test('a hidden app: it waits to be seen', async ({ browser }) => {
    phoneOnly();
    const p = await open(browser); await clear(p);
    const hide = (h: boolean) => p.evaluate((x) => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => x }); document.dispatchEvent(new Event('visibilitychange')); }, h);
    await hide(true); await version(p); await tick(p, 60000); await hide(false); await tick(p, 200); expect((await st(p)).t).toBe('New version'); await fine(p);
  });

  test('the words fit at every size and Theme, and nothing moves with reduced motion', async ({ browser }) => {
    phoneOnly();
    for (const o of [{ w: 320 }, { w: 360, root: 24 }, { w: 393, accent: 'apricot', dark: true }, { w: 393, accent: 'terracotta', reduce: true }]) {
      const p = await open(browser, o); await clear(p); await version(p); await tick(p, 200);
      if ((await st(p)).phase) { healthy(await bar(p), JSON.stringify(o)); await tick(p, 4200); healthy(await bar(p), JSON.stringify(o)); } else await expect(box(p)).toContainText('New version ready');
      await fine(p);
    }
  });
});
