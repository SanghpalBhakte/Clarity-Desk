import { test, expect, devices, Page } from '@playwright/test';
import http from 'http';
import fs from 'fs';
import path from 'path';
import zlib from 'zlib';
import type { AddressInfo } from 'net';

// #498: the security policy, enforcing, blocks nothing a student uses.
// A small server serves the app the way Firebase Hosting does: the header rules from
// firebase.json (never copied here) and index.html / sw.js as they are, so app files come from
// jsDelivr at the pinned commit, like the live site. tests/serve.mjs can't do this: it points
// every jsDelivr link back at local files. Needs the network (jsDelivr, gstatic), as CI has.

const ROOT = path.resolve(__dirname, '..');
const hosting = JSON.parse(fs.readFileSync(path.join(ROOT, 'firebase.json'), 'utf8')).hosting;
const site = hosting.find((h: any) => h.target === 'claritydesk');
const MIME: Record<string, string> = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.webmanifest': 'application/manifest+json',
  '.png': 'image/png', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.woff2': 'font/woff2', '.webp': 'image/webp'
};

// Firebase Hosting globs as used in firebase.json: "**", an exact path, or "/@(a|b)".
function matches(source: string, p: string) {
  if (source === '**') return true;
  const alt = source.match(/^\/@\((.+)\)$/);
  if (alt) return alt[1].split('|').some((f) => p === `/${f}`);
  if (source.includes('*') || source.includes('@')) throw new Error(`csp-hosting: teach matches() the pattern ${source}`);
  return p === source;
}
function headersFor(p: string) {
  const out: Record<string, string> = {};
  for (const rule of site.headers) if (matches(rule.source, p)) for (const h of rule.headers) out[h.key] = h.value;
  return out;
}

let server: http.Server;
let base = '';
let nextVersion: ((text: string) => string) | null = null;   // set to hand out a next version of index.html and sw.js
const siteHits: string[] = [];   // core app files the browser took from this site instead of jsDelivr

test.beforeAll(async () => {
  server = http.createServer((req, res) => {
    let p = decodeURIComponent(req.url!.split('?')[0]);
    if (/^\/(app\.js|style\.css|data\.js)$/.test(p)) siteHits.push(p);
    let file = path.join(ROOT, p === '/' ? 'index.html' : p);
    if (!file.startsWith(ROOT) || !fs.existsSync(file) || !fs.statSync(file).isFile()) {
      // index.html asks for this dev-only file on localhost only: an empty script, as tests/serve.mjs does.
      if (p === '/firebase-config.local.js') { res.writeHead(200, { 'Content-Type': MIME['.js'], ...headersFor(p) }); res.end(''); return; }
      file = path.join(ROOT, 'index.html');   // the rewrite "**" -> /index.html
    }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream', ...headersFor(p) });
    if (nextVersion && /\/(sw\.js|index\.html)$/.test(file)) { res.end(nextVersion(fs.readFileSync(file, 'utf8'))); return; }
    fs.createReadStream(file).pipe(res);
  });
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
test.afterAll(() => { server?.close(); });

// Every report the browser makes about the policy: the page's event, plus console lines (they
// also cover workers).
async function watchPolicy(page: Page) {
  const seen: string[] = [];
  // Printed as they happen too, so a step that times out still shows what was blocked.
  page.on('console', (m) => { if (/Content Security Policy/i.test(m.text())) { seen.push(m.text()); console.log(`[policy] ${m.text()}`); } });
  await page.addInitScript(() => {
    document.addEventListener('securitypolicyviolation', (e) => {
      ((window as any).__csp ||= []).push(`${e.effectiveDirective} blocked ${e.blockedURI || '(inline)'}`);
    });
  });
  return async () => [...seen, ...(await page.evaluate(() => (window as any).__csp || []).catch(() => []))];
}

// A .zip with one stored (uncompressed) file: enough for the WhatsApp import.
function zipOne(name: string, text: string) {
  const data = Buffer.from(text, 'utf8');
  const crc = zlib.crc32(data);
  const n = Buffer.from(name);
  const local = Buffer.alloc(30); local.writeUInt32LE(0x04034b50, 0); local.writeUInt16LE(20, 4);
  local.writeUInt32LE(crc, 14); local.writeUInt32LE(data.length, 18); local.writeUInt32LE(data.length, 22); local.writeUInt16LE(n.length, 26);
  const central = Buffer.alloc(46); central.writeUInt32LE(0x02014b50, 0); central.writeUInt16LE(20, 4); central.writeUInt16LE(20, 6);
  central.writeUInt32LE(crc, 16); central.writeUInt32LE(data.length, 20); central.writeUInt32LE(data.length, 24); central.writeUInt16LE(n.length, 28);
  const end = Buffer.alloc(22); end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(1, 8); end.writeUInt16LE(1, 10);
  end.writeUInt32LE(central.length + n.length, 12); end.writeUInt32LE(local.length + n.length + data.length, 16);
  return Buffer.concat([local, n, data, central, n, end]);
}

test.describe.configure({ mode: 'serial' });
test.use({ serviceWorkers: 'allow' });

test('the enforcing policy blocks nothing a student uses, and app files still come from jsDelivr', async ({ page }) => {
  test.setTimeout(180_000);
  const violations = await watchPolicy(page);
  await page.addInitScript(() => {
    localStorage.setItem('cos_onboarding_dismissed', 'true');
    localStorage.setItem('cos_onboarding_done', '1');
    // A phone that uses sync: index.html loads the Firebase SDK at startup and the app starts
    // sign-in (Auth, Firestore) under the policy. No account signs in.
    localStorage.setItem('cos_cloud_signed_in', 'true');
  });

  // Today, then the service worker saves the jsDelivr copies.
  await page.goto(`${base}/`, { waitUntil: 'load' });
  await page.waitForFunction(() => typeof (window as any).navigate === 'function', null, { timeout: 30_000 });
  await page.evaluate(() => navigator.serviceWorker.ready);
  await expect.poll(() => page.evaluate(async () => {
    const names = await caches.keys();
    const urls = (await Promise.all(names.map(async (n) => (await (await caches.open(n)).keys()).map((r) => r.url)))).flat();
    return ['app.min.js', 'style.min.css', 'data.js'].every((f) => urls.some((u) => u.startsWith('https://cdn.jsdelivr.net/') && u.endsWith(`/${f}`)));
  }), { timeout: 30_000, message: 'the service worker should save the jsDelivr copies of app.js, style.css and data.js' }).toBe(true);

  // Firebase loaded and started; then Tasks, Vault, Settings.
  await page.waitForFunction(() => !!(window as any).firebase?.apps?.length, null, { timeout: 30_000 });
  for (const p of ['assignments', 'links', 'settings']) await page.evaluate((n) => (window as any).navigate(n), p);

  // AI scan: the request to the AI proxy is allowed (answered here, so nothing is sent).
  await page.context().route(/\.workers\.dev\//,(r) => r.fulfill({ status: 200, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: '{}' }));
  expect(await page.evaluate(async () => (await fetch(`${(window as any).CAMPUS_OS_AI_PROXY}/health`)).status)).toBe(200);

  // On-device scan: Tesseract, its worker and its WebAssembly, all from jsDelivr.
  const ocr = page.waitForEvent('console', { predicate: (m) => /OCR worker ready|Worker init failed/.test(m.text()), timeout: 120_000 });
  await page.evaluate(async () => {
    const c = document.createElement('canvas'); c.width = 1200; c.height = 600;
    const g = c.getContext('2d')!; g.fillStyle = '#fff'; g.fillRect(0, 0, 1200, 600); g.fillStyle = '#000'; g.font = '48px sans-serif';
    ['Subject  Attended  Total', 'Maths  20  24', 'Physics  18  22'].forEach((t, i) => g.fillText(t, 40, 120 + i * 120));
    const blob: Blob = await new Promise((r) => c.toBlob((b) => r(b!), 'image/png'));
    (window as any).handleAttendancePhotoUpload({ target: { files: [new File([blob], 'att.png', { type: 'image/png' })] } });
  });
  const anyway = page.locator('#scan-photo-anyway-btn');
  if (await anyway.isVisible({ timeout: 5000 }).catch(() => false)) await anyway.click();
  expect((await ocr).text(), 'the on-device scanner should start').toMatch(/OCR worker ready/);

  // WhatsApp import of a long chat .zip: JSZip, then the background scan.
  await page.evaluate(() => document.querySelectorAll('.modal-backdrop').forEach((b) => b.remove()));
  await page.evaluate(() => (window as any).showWhatsAppImport());
  const chat = Array.from({ length: 3200 }, (_, i) => `1/12/26, 10:${String(i % 60).padStart(2, '0')} - Rep: note ${i}`).join('\n')
    + '\n1/12/26, 11:00 - Rep: DBMS assignment due 12/12/26';
  await page.setInputFiles('#wa-file', { name: 'WhatsApp Chat.zip', mimeType: 'application/zip', buffer: zipOne('_chat.txt', chat) });
  await expect(page.locator('#wa-body')).not.toContainText('Reading chat', { timeout: 30_000 });
  await expect(page.locator('#wa-error')).toBeHidden();

  await page.waitForTimeout(1000);
  expect(await violations(), 'the security policy blocked something').toEqual([]);
  expect(siteHits, 'core app files loaded from the site fallback instead of jsDelivr').toEqual([]);
});

// On a phone, Firebase checks for a returning Google sign-in at startup and
// loads https://apis.google.com/js/api.js for it; a laptop does not, so the
// test above (laptop in test:pwa-smoke) never saw that request.
test('on a phone, the startup sign-in check is not blocked', async ({ browser }) => {
  test.setTimeout(120_000);
  const ctx = await browser.newContext({ ...devices['Pixel 7'], serviceWorkers: 'allow' });
  const page = await ctx.newPage();
  const violations = await watchPolicy(page);
  await page.addInitScript(() => {
    localStorage.setItem('cos_onboarding_dismissed', 'true');
    localStorage.setItem('cos_onboarding_done', '1');
    localStorage.setItem('cos_cloud_signed_in', 'true');
  });
  const gapi = page.waitForRequest((r) => r.url().startsWith('https://apis.google.com/js/api.js'), { timeout: 30_000 });
  await page.goto(`${base}/`, { waitUntil: 'load' });
  await page.waitForFunction(() => !!(window as any).firebase?.apps?.length, null, { timeout: 30_000 });
  await gapi;
  await page.waitForTimeout(2000);
  expect(await violations(), 'the security policy blocked something').toEqual([]);
  await ctx.close();
});

// The anonymous usage counts go to GoatCounter by sendBeacon, which follows connect-src.
// usageActive() is off under a test browser and app.js is a module, so send one the way
// sendUsagePath does, to the code set in app.js (answered here, so nothing is counted).
test('the anonymous usage count is not blocked', async ({ page }) => {
  const code = fs.readFileSync(path.join(ROOT, 'app.js'), 'utf8').match(/const GOATCOUNTER_CODE = '([^']*)'/)?.[1];
  test.skip(!code, 'usage counts are switched off (no GoatCounter code)');
  test.setTimeout(60_000);
  const violations = await watchPolicy(page);
  await page.addInitScript(() => {
    localStorage.setItem('cos_onboarding_dismissed', 'true');
    localStorage.setItem('cos_onboarding_done', '1');
  });
  await page.context().route(/\.goatcounter\.com\//, (r) => r.fulfill({ status: 200, body: '' }));
  await page.goto(`${base}/`, { waitUntil: 'load' });
  await page.waitForFunction(() => typeof (window as any).navigate === 'function', null, { timeout: 30_000 });
  expect(await page.evaluate((c) => navigator.sendBeacon(`https://${c}.goatcounter.com/count?e=true&p=csp_check`), code)).toBe(true);
  await page.waitForTimeout(1000);
  expect(await violations(), 'the security policy blocked the usage count').toEqual([]);
});

// A signed-out phone loads the Firebase SDK only when Sign in is tapped, so it goes
// through the service worker, whose fetches follow connect-src (sw.js gets the policy too).
// Opened at localhost: Firebase closes the window on an address that is not on the project's
// approved list, and 127.0.0.1 is not.
test('a signed-out phone can start Google sign-in once the service worker is in charge', async ({ browser }) => {
  test.setTimeout(120_000);
  const ctx = await browser.newContext({ ...devices['Pixel 7'], serviceWorkers: 'allow' });
  const page = await ctx.newPage();
  await page.addInitScript(() => {
    localStorage.setItem('cos_onboarding_dismissed', 'true');
    localStorage.setItem('cos_onboarding_done', '1');
  });
  await page.goto(`${base.replace('127.0.0.1', 'localhost')}/`, { waitUntil: 'load' });
  await page.waitForFunction(() => typeof (window as any).loginWithGoogle === 'function', null, { timeout: 30_000 });
  await page.waitForFunction(() => !!navigator.serviceWorker.controller, null, { timeout: 30_000 });
  expect(await page.evaluate(() => typeof (window as any).firebase), 'signed out, the SDK waits for the tap').toBe('undefined');
  const popup = ctx.waitForEvent('page', { timeout: 30_000 });
  const addressCheck = ctx.waitForEvent('response', { predicate: (r) => /identitytoolkit\.googleapis\.com\/v1\/projects\b/.test(r.url()), timeout: 30_000 });
  await page.evaluate(() => (window as any).loginWithGoogle());
  const signIn = await popup;
  await expect.poll(() => signIn.url(), { message: 'the Google sign-in window should open' }).toContain('/__/auth/handler');
  expect((await addressCheck).ok(), 'Firebase should get its list of approved addresses').toBe(true);
  await page.waitForTimeout(1000);
  expect(signIn.isClosed(), 'the Google sign-in window should stay open').toBe(false);
  await ctx.close();
});

// An update downloads only the app files that changed; the rest are copied from the version
// already here (sw.js FILE_IDS). Real files, real caches: verify_update_reuse.mjs has the odd cases.
test('an update downloads only the app file that changed, and the app opens on it', async ({ page }) => {
  test.setTimeout(120_000);
  await page.addInitScript(() => {
    localStorage.setItem('cos_onboarding_dismissed', 'true');
    localStorage.setItem('cos_onboarding_done', '1');
  });
  const saved = (v: string) => page.evaluate(async (name) => {
    if (!(await caches.keys()).includes(name)) return [];
    const c = await caches.open(name);
    return (await c.match('./app-files.json')) ? (await c.keys()).map((r) => r.url).filter((u) => u.includes('/Clarity-Desk@')).map((u) => u.split('/').pop()!) : [];
  }, v).catch(() => [] as string[]);
  const sw = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8');
  const version = sw.match(/clarity-desk-v\d+/)![0];
  // The next version points at another commit, as a real ship does (any pushed commit; files newer than it are skipped).
  const pin = sw.match(/Clarity-Desk@([0-9a-f]{40})/)![1], nextPin = 'ec111a76fbd36aeba9829b762c577722015a4393';
  const all = [...sw.matchAll(/^  'https:\/\/cdn\.jsdelivr\.net\/[^']+\/([^'/]+)',$/gm)].map((m) => m[1]);
  try {
    await page.goto(`${base}/`, { waitUntil: 'load' });
    await page.waitForFunction(() => !!navigator.serviceWorker.controller, null, { timeout: 30_000 });
    await expect.poll(() => saved(version), { timeout: 30_000 }).toContain('app.min.js');
    // A file added since the last ship is not at the pinned commit yet, so it has nothing to copy.
    const first = await saved(version);
    const notYet = all.filter((f) => !first.includes(f));
    const there = await Promise.all(all.map((f) => fetch(`https://cdn.jsdelivr.net/gh/SanghpalBhakte/Clarity-Desk@${nextPin}/${f}`, { method: 'HEAD' }).then((r) => r.ok)));
    const willSave = all.filter((f, i) => there[i] || first.includes(f));

    const asked: string[] = [], oldAsked: string[] = [];
    page.context().on('request', (r) => { if (r.serviceWorker() && r.url().includes('/Clarity-Desk@')) asked.push(r.url().split('/').pop()!); });
    nextVersion = (s) => s.split(pin).join(nextPin).replace(version, 'clarity-desk-v99999').replace(/('scanners\.js': ')[0-9a-f]{12}/, '$1cccccccccccc');
    await page.evaluate(() => navigator.serviceWorker.getRegistration().then((r) => r!.update()).then(() => 0));
    await expect.poll(() => saved('clarity-desk-v99999'), { timeout: 30_000 }).toHaveLength(willSave.length);
    expect([...new Set(asked)].sort()).toEqual(['scanners.js', ...notYet].sort());

    // It waits until the app asks it to take over (app-update.js).
    await expect.poll(() => page.evaluate(() => navigator.serviceWorker.getRegistration().then((r) => { r!.waiting?.postMessage({ type: 'skip-waiting' }); return !!r!.waiting; }))).toBe(true);
    // A copied app.js must look for its helper files at the new address, not at the one it was
    // first downloaded from: those are gone with the old cache, so it could not open offline.
    await expect.poll(() => page.evaluate(() => caches.keys()).catch(() => []), { timeout: 30_000 }).toEqual(['clarity-desk-v99999']);
    page.on('request', (r) => { if (r.url().includes(pin)) oldAsked.push(r.url().split('/').pop()!); });
    asked.length = 0;
    for (const offline of [false, true]) {
      await page.context().setOffline(offline);
      await page.reload({ waitUntil: 'load' });
      await page.waitForFunction(() => typeof (window as any).navigate === 'function', null, { timeout: 30_000 });
      await page.waitForTimeout(1500);   // the helpers app.js loads by itself after opening
      expect(oldAsked, `opened ${offline ? 'offline' : 'online'}: nothing from the old address`).toEqual([]);
    }
    expect(asked, 'opening the new version should not download them again').toEqual([]);
  } finally { nextVersion = null; }
});
