// Laptop check for PR 636: drives the demo in two browser windows (two phones on one
// account) and saves screenshots. Local demo only: run demo.sh first, in another Terminal.
//   npm ci && npx playwright install chromium     (first time only)
//   node tests/semester-migration/laptop-check.mjs
// Screenshots and log.txt go to ~/Desktop/clarity-laptop-check.
import {chromium} from 'playwright';
import {mkdirSync, writeFileSync, appendFileSync} from 'node:fs';
import {homedir} from 'node:os';
import {join} from 'node:path';
import {loadApp} from '../app-loader.mjs';
import {SAMPLE_DESK} from '../sample-desk.mjs';

const HOST = 'http://127.0.0.1:4199';
const out = join(homedir(), 'Desktop', 'clarity-laptop-check');
mkdirSync(out, {recursive: true});
const logFile = join(out, 'log.txt');
writeFileSync(logFile, '');
const log = (...a) => { const line = a.join(' '); console.log(line); appendFileSync(logFile, line + '\n'); };
const sleep = ms => new Promise(r => setTimeout(r, ms));
// The demo buttons sit over the bottom of a phone-sized window, so app buttons are pressed directly.
const press = loc => loc.dispatchEvent('click');
let shot = 0;
const snap = async (page, name) => {
  const file = `${String(++shot).padStart(2, '0')}-${name}.png`;
  await page.screenshot({path: join(out, file)});
  log('screenshot', file);
};

try { await fetch(HOST + '/'); }
catch { console.error('The demo is not running. Start it first: bash tests/semester-migration/demo.sh'); process.exit(1); }

// A fresh account each run, so earlier tries on the demo don't get in the way.
const email = `student${Date.now()}@demo.test`, pass = 'demo-pass-123';
const legacy = JSON.parse(JSON.stringify(loadApp(['deskCloudCopy'], {store: SAMPLE_DESK}).deskCloudCopy()));
const browser = await chromium.launch({headless: false, slowMo: 60});
const phone = async (name) => {
  const context = await browser.newContext({viewport: {width: 390, height: 844}, bypassCSP: true});
  // Keeps every pop-up text this phone shows, so the log can list them.
  await context.addInitScript(() => {
    window.__toasts = [];
    setInterval(() => {
      const t = document.getElementById('toast-container')?.textContent.trim();
      if (t && window.__toasts[window.__toasts.length - 1] !== t) window.__toasts.push(t);
    }, 250);
  });
  const page = await context.newPage();
  page.on('pageerror', e => log(name, 'page error:', e.message));
  await page.goto(`${HOST}/?run=${name}&boot=1`);
  await page.getByRole('button', {name: 'Inspect'}).waitFor({timeout: 30000});
  return {name, context, page};
};
const status = async (p) => {
  await p.page.getByRole('button', {name: 'Inspect'}).click();
  const text = await p.page.getByRole('button', {name: 'Inspect'}).locator('xpath=..').locator('span').last().textContent();
  log(p.name, 'status:', text);
  return text || '';
};
// Answers "Continue this semester?" if the app asks.
const continueIfAsked = async (p) => {
  const ok = p.page.getByRole('button', {name: 'Continue semester'});
  for (let i = 0; i < 20; i++) {
    if (await ok.isVisible().catch(() => false)) { await snap(p.page, `${p.name}-continue-semester`); await press(ok); log(p.name, 'answered Continue semester'); return; }
    await sleep(500);
  }
};
const waitConnected = async (p) => {
  for (let i = 0; i < 20; i++) { if ((await status(p)).includes('connected')) return true; await sleep(1500); }
  log(p.name, 'did not connect'); return false;
};
const signIn = (p, create) => p.page.evaluate(async ({email, pass, create}) => {
  const a = window.cdLocalApp.auth();
  if (create) await a.createUserWithEmailAndPassword(email, pass); else await a.signInWithEmailAndPassword(email, pass);
  return a.currentUser.uid;
}, {email, pass, create});
const room = async (p, value) => {
  await p.page.evaluate(() => window.showTimetableEntryModal(1, 0));
  const input = p.page.locator('#tte-room');
  await input.waitFor({timeout: 10000});
  if (value === null) {
    const v = await input.inputValue();
    await press(p.page.locator('#tt-entry-modal-backdrop button', {hasText: 'Cancel'}));
    return v;
  }
  await input.fill(value);
  await press(p.page.getByRole('button', {name: 'Save Class'}));
  log(p.name, 'Monday first class room set to', value);
};
const today = (p) => p.page.evaluate(() => window.navigateTo('dashboard'));

try {
  // The old app version's record, as a student who used the older app would have it.
  const A = await phone('phonea');
  await A.page.evaluate(async ({email, pass, legacy}) => {
    const s = window.firebase.initializeApp({projectId: 'demo-clarity-verification', apiKey: 'demo-local', appId: '1:123:web:456'}, 'seeder');
    s.auth().useEmulator('http://127.0.0.1:19099', {disableWarnings: true});
    s.firestore().useEmulator('127.0.0.1', 18080);
    const u = (await s.auth().createUserWithEmailAndPassword(email, pass)).user;
    await s.firestore().collection('users').doc(u.uid).set(legacy);
    await s.auth().signOut(); await s.delete();
  }, {email, pass, legacy});
  log('old record written for', email);

  // Phone A signs in and moves to semester sync.
  await signIn(A, false);
  await continueIfAsked(A);
  await waitConnected(A);
  await today(A); await sleep(1000); await snap(A.page, 'phonea-today');

  // Phone B, the student's second phone.
  const B = await phone('phoneb');
  await signIn(B, false);
  await continueIfAsked(B);
  await waitConnected(B);
  await today(B); await sleep(1000); await snap(B.page, 'phoneb-today');

  // G1: both offline, each gives the same class a different room.
  await A.context.setOffline(true); await B.context.setOffline(true);
  await sleep(1500);
  await room(A, 'LT-1'); await room(B, 'LT-2');
  await snap(B.page, 'phoneb-offline-edited');
  await A.context.setOffline(false); await sleep(6000); await status(A);
  await B.context.setOffline(false);
  for (let i = 0; i < 4; i++) { await sleep(1200); await snap(B.page, 'phoneb-back-online'); }
  await today(B); await sleep(1500); await snap(B.page, 'phoneb-today-after-clash');

  const line = B.page.locator('[data-key="review-field:customTimetable"]');
  if (await line.isVisible().catch(() => false)) {
    await press(line); log('phoneb opened the choice from Today');
  } else {
    log('phoneb: no Today line for the timetable; opening the sheet directly');
    await B.page.evaluate(() => window.openClassSheet('review-field:customTimetable'));
  }
  await sleep(1200); await snap(B.page, 'phoneb-changed-on-both-devices');
  const theirs = B.page.locator('[data-c2-side="theirs"]');
  if (await theirs.isVisible().catch(() => false)) {
    await press(theirs); log('phoneb picked Your other device'); await sleep(1000); await snap(B.page, 'phoneb-after-pick');
  } else log('phoneb: the sheet did not show the two versions');
  await sleep(6000);
  log('room on phone A:', await room(A, null), '· room on phone B:', await room(B, null), '(both should be LT-1)');

  // G2: an older app version on another phone makes a mark.
  await today(A); await sleep(800);
  await A.page.getByRole('button', {name: 'Old app mark'}).click();
  // Move the pointer off the toast area: a toast under the pointer stays up, and later ones wait behind it.
  await A.page.mouse.move(195, 120);
  log('phonea demo note:', await A.page.getByRole('button', {name: 'Inspect'}).locator('xpath=..').locator('span').last().textContent());
  let seen = false;
  for (let i = 0; i < 25 && !seen; i++) {
    await sleep(1000);
    seen = await A.page.getByText('Update your other phone', {exact: false}).isVisible().catch(() => false);
    if (seen || i % 5 === 0) await snap(A.page, 'phonea-old-app-notice');
  }
  log(seen ? 'phonea showed the update notice' : 'phonea: no update notice within 25 seconds');
  for (const p of [A, B]) log(p.name, 'pop-ups shown:', JSON.stringify(await p.page.evaluate(() => window.__toasts.slice(-12))));
  await A.page.getByRole('button', {name: 'Diag'}).click();
  await sleep(4000);
  log('phonea', await A.page.getByRole('button', {name: 'Inspect'}).locator('xpath=..').locator('span').last().textContent());
  await status(A); await status(B);
} catch (e) {
  log('Stopped:', e.message);
} finally {
  log('Done. Send everything in', out);
  await sleep(2000);
  await browser.close();
}
