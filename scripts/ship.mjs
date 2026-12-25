#!/usr/bin/env node
// scripts/ship.mjs -- test, commit, push and deploy in one command.
//
//   npm run ship                    asks for a commit message, then does everything
//   npm run ship:check              shows what would happen; changes nothing
//   node scripts/ship.mjs "Msg"     same as ship, message given up front
//   node scripts/ship.mjs --skip-tests   emergencies only
//
// Order: bump the cache version if app files changed and it wasn't bumped
// (changed = uncommitted, or different from what the live site serves, e.g.
// merged through a pull request; if the site can't be reached, committed
// after the commit that set the current version) -> npm test -> commit -> Dev Notes (npm run devnotes, own "chore:" commit)
// -> (started once both sites serve the new files, alongside the local smoke test) the same check from GitHub's servers via
// .github/workflows/live-check.yml, whose result decides when this
// computer's network can't reach the site quickly
// -> point index.html/404.html/sw.js at the jsDelivr copy of HEAD's app files
// (own "chore:" commit, only if they changed) -> push -> check jsDelivr serves
// exactly those files -> firebase deploy of Hosting, not firestore.rules: it only warns when those changed (+ each Cloudflare Worker whose folder changed since
// the commit it was last deployed from: scripts/ship-workers.mjs) -> wait until each
// of SITES serves the new index.html and sw.js -> live smoke test (the 4 boot checks here while GitHub runs npm run test:smoke; the whole test here only if GitHub gives no result; against
// each of SITES, output also in .ship-smoke.log; a failure warns in red and exits 1,
// but the deploy stays live -- nothing is rolled back). Stops at the
// first failure. Never resets, cleans or force-pushes. "Claude outputs/" is
// never committed. The commit message becomes a Dev Note in the app unless it
// starts with chore:, test:, wip: or bump.

import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import readline from 'node:readline/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { WORKERS, deployedSha, deployReason, deployMessage } from './ship-workers.mjs';
import { startLiveCheck, liveCheckResult } from './ship-live-check.mjs';
import { livePin, rulesWarning } from './ship-rules.mjs';
import { MIN_FILES, minName, fullName, badMinCopy } from './ship-min.mjs';
import { withFileIds, withoutPins, wrongIds } from './ship-files.mjs';

process.chdir(path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'));
const args = process.argv.slice(2);
const DRY = args.includes('--dry-run');
const SKIP_TESTS = args.includes('--skip-tests');
let message = args.filter((a) => !a.startsWith('--')).join(' ').trim();
const EXCLUDE = ['Claude outputs'].map((p) => `:(exclude)${p}`);
const SITE = 'https://claritydesk.web.app';
// Both Hosting sites (targets "app" and "claritydesk" in .firebaserc) get the same deploy;
// each one is smoke-tested. SITE stays the one the live version check reads.
const SITES = [SITE, 'https://campusos-83365.web.app'];
// app.js, style.css and data.js load from jsDelivr (Cloudflare) pinned to a git
// commit, with this site as the fallback; desk-assistant.js, scanners.js, timetable-ocr.js, whatsapp-import.js, syllabus-ui.js, vault-ui.js, deadline-import.js, welcome-tour.js, start-link.js, tab-answer.js and dev-notes.js come along
// through app.js's import(). See index.html.
const CDN = 'https://cdn.jsdelivr.net/gh/SanghpalBhakte/Clarity-Desk@';
const CDN_RE = /https:\/\/cdn\.jsdelivr\.net\/gh\/SanghpalBhakte\/Clarity-Desk@([0-9a-f]{40})\//g;
const CDN_FILES = ['app.js', 'style.css', 'data.js', 'desk-assistant.js', 'scanners.js', 'timetable-ocr.js', 'whatsapp-import.js', 'syllabus-ui.js', 'vault-ui.js', 'deadline-import.js', 'welcome-tour.js', 'start-link.js', 'tab-answer.js', 'dev-notes.js'];
const CDN_PAGES = ['index.html', '404.html', 'sw.js'];

const step = (s) => console.log(`\n▶ ${s}`);
const fail = (s) => { console.error(`\n✗ ${s}`); process.exit(1); };
function run(cmd, cmdArgs, { shell = false, capture = false, cwd } = {}) {
  // app.js is over spawnSync's 1 MB default output limit (git show in checkCdn).
  const r = spawnSync(cmd, cmdArgs, { cwd, shell, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, stdio: capture ? ['ignore', 'pipe', 'pipe'] : 'inherit' });
  if (r.error) fail(`Could not start ${cmd}: ${r.error.message}`);
  return r;
}
// npm / firebase / npx are .cmd files on Windows, so they go through the shell
// as one command line (passing an args array with shell:true is deprecated).
const sh = (line, cwd) => run(line, [], { shell: true, cwd });
function git(...a) {
  const r = run('git', a, { capture: true });
  if (r.status !== 0) fail(`git ${a.join(' ')} failed:\n${r.stderr}`);
  return r.stdout;
}

// The one jsDelivr commit index.html, 404.html and sw.js load the app from.
function cdnCommit() {
  const shas = new Set(CDN_PAGES.flatMap((f) => [...fs.readFileSync(f, 'utf8').matchAll(CDN_RE)].map((m) => m[1])));
  if (shas.size !== 1) fail(`index.html, 404.html and sw.js must load the app from one jsDelivr commit (found ${shas.size}).`);
  return [...shas][0];
}
const blobId = (sha, f) => git('rev-parse', `${sha}:${f}`).trim();
// True when the app files at `sha` are the same as at HEAD.
const sameAppFiles = (sha) => run('git', ['cat-file', '-e', `${sha}^{commit}`], { capture: true }).status === 0
  && run('git', ['diff', '--quiet', sha, 'HEAD', '--', ...CDN_FILES], { capture: true }).status === 0;

// jsDelivr must serve exactly the committed files before the pages that use
// them go live. It reads them from GitHub, so this runs after the push.
// All files are checked at once; each still gets 3 tries. app.js and style.css go to phones as
// jsDelivr's smaller copies, which have no committed file to compare with: ship-min.mjs checks them.
async function tryCdn(sha, name, wrong) {
  let why = '';
  for (let i = 0; i < 3; i++) {
    try {
      const r = await fetch(`${CDN}${sha}/${name}`, { signal: AbortSignal.timeout(30000) });
      why = r.ok ? wrong(await r.text()) : `HTTP ${r.status}`;
      if (!why) return '';
    } catch (err) { why = err.message; }
    await new Promise((res) => setTimeout(res, 5000));
  }
  return `${name} (${why})`;
}
async function checkCdn(sha) {
  const bad = await Promise.all(CDN_FILES.map(async (f) => {
    const want = git('show', `${sha}:${f}`);
    const tries = [tryCdn(sha, f, (got) => (got === want ? '' : 'content differs'))];
    if (MIN_FILES.includes(f)) tries.push(tryCdn(sha, minName(f), (got) => badMinCopy(f, sha, want, got)));
    return (await Promise.all(tries)).filter(Boolean).join(', ');
  }));
  const failed = bad.filter(Boolean);
  if (failed.length) fail(`jsDelivr does not serve ${failed.join(', ')} for commit ${sha.slice(0, 7)}.\n` +
    '  The commit is pushed but NOT deployed; the live site is unchanged. Run npm run ship again in a few minutes.');
}

// Runs .github/workflows/live-check.yml (smoke test of both sites) on GitHub's
// servers and waits for it. true = passed, false = failed, null = couldn't
// run it here (no gh CLI / not logged in / no run found): fall back to the
// local smoke result. Every gh call is async, so it runs alongside the local
// smoke test without stalling that test's output.
function ghAsync(a, stdio = ['ignore', 'pipe', 'pipe']) {
  return new Promise((resolve) => {
    const child = spawn('gh', a, { stdio });
    let stdout = '', stderr = '';
    child.stdout?.on('data', (d) => { stdout += d; });
    child.stderr?.on('data', (d) => { stderr += d; });
    child.on('close', (status) => resolve({ status, stdout, stderr }));
    child.on('error', (err) => resolve({ status: null, stdout, stderr: err.message }));
  });
}
// Printed again with the verdict: the line above it scrolls away under the local smoke output.
// Starting it and reading its result live in ship-live-check.mjs (tested with a fake gh).
let remoteRunUrl = '';

// dev-notes.js must still load, with a non-empty DEV_UPDATES list.
async function devNotesLoad() {
  const tmp = path.join(os.tmpdir(), `clarity-notes-${process.pid}.mjs`);
  fs.copyFileSync('dev-notes.js', tmp);
  try { const m = await import(pathToFileURL(tmp).href); return Array.isArray(m.DEV_UPDATES) && m.DEV_UPDATES.length > 0; }
  catch { return false; }
  finally { fs.rmSync(tmp, { force: true }); }
}

// ── What's changed ────────────────────────────────────────────────────
const branch = git('branch', '--show-current').trim();
if (!branch) fail('Not on a branch (detached HEAD). Check out main first.');

const changes = [];
const entries = git('status', '--porcelain', '-z', '--untracked-files=all', '--', '.', ...EXCLUDE).split('\0');
for (let i = 0; i < entries.length; i++) {
  const e = entries[i];
  if (!e) continue;
  changes.push({ code: e.slice(0, 2), file: e.slice(3) });
  if (/[RC]/.test(e[0])) i++;            // renames carry the old path as a second entry
}

// ── Cache version (sw.js + ?v= in index.html / 404.html) ──────────────
const swSrc = fs.readFileSync('sw.js', 'utf8');
const verOf = (src) => Number((src.match(/clarity-desk-v(\d+)/) || [])[1]);
const cur = verOf(swSrc);
const head = verOf(git('show', 'HEAD:sw.js'));
if (!cur) fail("Couldn't find the cache version (clarity-desk-vN) in sw.js.");
for (const f of ['index.html', '404.html', 'sw.js']) {
  const bad = [...fs.readFileSync(f, 'utf8').matchAll(/\?v=(\d+)/g)].filter((m) => Number(m[1]) !== cur);
  if (bad.length) fail(`${f} has ?v=${bad[0][1]} but sw.js is v${cur}. Make them match before shipping.`);
}
const cdnFrom = cdnCommit();
const runtime = new Set(['404.html', ...[...(swSrc.match(/PRECACHE_ASSETS\s*=\s*\[([\s\S]*?)\]/) || [, ''])[1]
  .matchAll(/'([^']*)'/g)].map((m) => m[1].replace(/^\.\//, '').replace(new RegExp(CDN_RE.source), '').replace(/\?v=\d+$/, '')).filter(Boolean).map(fullName)]);
const appChanged = changes.some((c) => runtime.has(c.file));

// Changes merged through a pull request are already committed, so the check
// above misses them. Compare with what the live site serves instead: same
// version number but different app files means phones would keep the old
// cached copy. Unreachable site: fall back to committedSinceBump() below.
async function liveCheck() {
  const get = async (f) => {
    const r = await fetch(`${SITE}/${f}`, { cache: 'no-store', signal: AbortSignal.timeout(15000) });
    if (!r.ok) throw new Error(`${f}: HTTP ${r.status}`);
    return Buffer.from(await r.arrayBuffer());
  };
  try {
    const liveVer = verOf((await get('sw.js')).toString('utf8'));
    if (!liveVer) throw new Error('no version in the live sw.js');
    if (liveVer !== cur) return { liveVer, differs: [] };
    const files = [...new Set([...runtime].map((f) => f || 'index.html'))].filter((f) => fs.existsSync(f));
    const differs = [];
    for (const f of files) if (!(await get(f)).equals(fs.readFileSync(f))) differs.push(f);
    return { liveVer, differs };
  } catch (err) {
    const cause = err.cause ? ` / ${err.cause.code || err.cause.message}` : '';
    console.warn(`\x1b[33m! Couldn't compare with the live site (${err.message}${cause}). Checking git history instead.\x1b[0m`);
    return null;
  }
}

// Fallback when the live site can't be reached: app files committed after the
// commit that set the current version in sw.js have not been shipped under a
// new version yet. Ship's own "chore: update Dev Notes" commits are skipped:
// they are deployed in the same run as the version they follow. So are its
// "chore: load the app files from jsDelivr at <sha>" commits, but only when
// the jsDelivr commit is the only thing they change (v330's made the fallback
// ask for a needless bump). If that
// commit can't be found, stop rather than guess -- a missed bump leaves
// phones on the old cached app.
function committedSinceBump() {
  // A shallow clone's oldest commit looks like it added everything.
  const shallow = git('rev-parse', '--is-shallow-repository').trim() === 'true';
  const anchor = shallow ? '' : git('log', '-1', '--format=%H', `-Sclarity-desk-v${cur}`, '--', 'sw.js').trim();
  if (!anchor) {
    fail(`Couldn't reach the live site, and couldn't find the commit that set v${cur} in sw.js, so it's unclear whether the cache version needs a bump.\n` +
      '  Nothing was changed. Run npm run ship again once the live site is reachable.');
  }
  const files = new Set();
  const log = git('log', '--format=%x00%H %s', '--name-only', `${anchor}..HEAD`, '--', ...runtime);
  for (const chunk of log.split('\0').filter(Boolean)) {
    const [first, ...names] = chunk.split('\n').map((l) => l.trim());
    const [sha, ...rest] = first.split(' ');
    const subject = rest.join(' ');
    if (subject === 'chore: update Dev Notes') continue;
    if (/^chore: load the app files from jsDelivr at [0-9a-f]{7,40}$/.test(subject) && onlyMovesCdn(sha)) continue;
    names.filter(Boolean).forEach((f) => files.add(f));
  }
  return [...files];
}
// True when commit `sha` changes nothing but the jsDelivr commit (and sw.js FILE_IDS) in the files it touches.
function onlyMovesCdn(sha) {
  const touched = git('diff-tree', '--no-commit-id', '--name-only', '-r', `${sha}^`, sha).split('\n').filter(Boolean);
  const unpin = (rev, f) => {
    const r = run('git', ['show', `${rev}:${f}`], { capture: true });
    return r.status === 0 ? withoutPins(r.stdout) : null;
  };
  return touched.length > 0 && touched.every((f) => {
    const before = unpin(`${sha}^`, f);
    return before !== null && before === unpin(sha, f);
  });
}

const live = await liveCheck();
const liveStale = !!live && live.liveVer === cur && live.differs.length > 0;
const committed = !live && cur === head ? committedSinceBump() : [];
const needsBump = (appChanged && cur === head) || liveStale || committed.length > 0;
const ver = needsBump ? cur + 1 : cur;
// A bump with nothing else to commit still needs its own commit.
const bumpOnly = needsBump && !changes.length;
// Cloudflare Workers: compare the commit each one was last deployed from with HEAD
// (scripts/ship-workers.mjs). Without a Cloudflare login, hosting still ships and
// the workers are named at the end.
let workersUnchecked = '';
const workerDeploys = [];
for (const w of WORKERS) {
  if (workersUnchecked) break;
  const r = run(`npx --yes wrangler@latest deployments list --json --config ${w.dir}/wrangler.toml`, [], { shell: true, capture: true });
  if (r.status !== 0) {
    workersUnchecked = /login|auth|token/i.test(r.stderr + r.stdout) ? 'the Cloudflare login has expired' : 'Cloudflare could not be reached';
    break;
  }
  let list;
  try { list = JSON.parse(r.stdout.slice(r.stdout.indexOf('['))); } catch { workersUnchecked = 'Cloudflare sent a list ship could not read'; break; }
  const reason = deployReason(deployedSha(list), (sha) => {
    if (run('git', ['cat-file', '-e', `${sha}^{commit}`], { capture: true }).status !== 0) return null;
    return git('diff', '--name-only', sha, 'HEAD', '--', w.dir).split('\n').filter(Boolean);
  });
  if (reason) workerDeploys.push({ ...w, reason });
}
const workersNote = `Workers not checked: ${workersUnchecked}. Run \`npx wrangler@latest login\`, then \`npm run ship\` again to deploy any that changed.`;
// firestore.rules is deployed by hand: compare with the commit the live page loads the app from
// (the local pin if the site can't be reached).
async function rulesBase() {
  try {
    const r = await fetch(`${SITE}/index.html`, { cache: 'no-store', signal: AbortSignal.timeout(15000) });
    return (r.ok && livePin(await r.text())) || cdnFrom;
  } catch { return cdnFrom; }
}
const rulesFrom = await rulesBase();
// Exit 0 = same, 1 = changed, anything else = git couldn't compare. Includes uncommitted edits.
const rulesDiff = run('git', ['diff', '--quiet', rulesFrom, '--', 'firestore.rules'], { capture: true }).status;
const rulesNote = rulesWarning(rulesFrom, rulesDiff === 0 ? false : rulesDiff === 1 ? true : null);

// ── Plan ──────────────────────────────────────────────────────────────
console.log(`Branch: ${branch}`);
if (changes.length) {
  console.log(`Files to commit (${changes.length}):`);
  changes.forEach((c) => console.log(`  ${c.code} ${c.file}`));
} else {
  console.log('Nothing new to commit: will push and deploy what is already committed.');
}
const bumpWhy = appChanged && cur === head ? 'app files changed'
  : liveStale ? `the live site is v${cur} but ${live.differs.join(', ')} ${live.differs.length === 1 ? 'differs' : 'differ'} from it`
  : `${committed.join(', ')} changed in commits after v${cur} was set`;
console.log(`Cache version: ${needsBump ? `v${cur} -> v${ver} (${bumpWhy})` : `v${ver}${cur !== head ? ' (already bumped)' : ''}`}`);
if (bumpOnly) console.log(`The bump gets its own commit: "chore: bump the cache version to v${ver}".`);
if (workersUnchecked) console.log(`\x1b[33m! ${workersNote}\x1b[0m`);
workerDeploys.forEach((w) => console.log(`Deploy the ${w.name} (${w.dir}/): ${w.reason}.`));
if (!workersUnchecked && !workerDeploys.length) console.log('Workers: all three match what Cloudflare runs.');
if (rulesNote) console.log(`\x1b[33m! ${rulesNote}\x1b[0m`);
console.log(`jsDelivr copy: commit ${cdnFrom.slice(0, 7)}${!changes.length && sameAppFiles(cdnFrom) ? ' (same app files as HEAD, stays)' : ' (moves to the commit being deployed if app files changed)'}.`);
console.log(`After deploy: live smoke test against ${SITES.join(' and ')}: the whole test (npm run test:smoke) on GitHub's servers (live-check.yml), which decides; the 4 boot checks from here meanwhile (the whole test here only if GitHub gives no result).`);
if (DRY) {
  console.log('\nDev Notes (commits so far; this commit is added too unless it starts with chore:/test:):');
  sh('node scripts/generate-devnotes.mjs --dry-run');
  console.log('\nDry run: nothing was changed.');
  process.exit(0);
}

if (changes.length && !message) {
  console.log('\nThe message becomes a Dev Note in the app. Start it with "chore:" to leave it out.');
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  message = (await rl.question('\nCommit message (Enter to cancel): ')).trim();
  rl.close();
  if (!message) { console.log('Cancelled. Nothing was changed.'); process.exit(0); }
}
// No "(vN)" on the message: each Dev Note already shows its date, and the
// cache number stays internal (sw.js, ?v=, feedback reports).

// ── Ship ──────────────────────────────────────────────────────────────
if (needsBump) {
  step(`Bumping cache version v${cur} -> v${ver}`);
  for (const f of ['index.html', '404.html']) fs.writeFileSync(f, fs.readFileSync(f, 'utf8').split(`?v=${cur}`).join(`?v=${ver}`));
  fs.writeFileSync('sw.js', swSrc.replace(`clarity-desk-v${cur}`, `clarity-desk-v${ver}`).split(`?v=${cur}`).join(`?v=${ver}`));
}

if (!SKIP_TESTS) {
  step('Running npm test');
  if (sh('npm test').status !== 0) fail('Tests failed. Nothing was committed, pushed or deployed.');
}

if (bumpOnly) message = `chore: bump the cache version to v${ver}`;
if (changes.length || bumpOnly) {
  step(`Committing: ${message}`);
  git('add', '-A', '--', '.');
  if (run('git', ['commit', '-m', message]).status !== 0) fail('Commit failed. Nothing was pushed or deployed.');
}

step('Updating Dev Notes');
if (sh('node scripts/generate-devnotes.mjs').status !== 0) fail('Dev Notes update failed. Nothing was pushed or deployed.');
const NOTES = ['dev-notes.js', '.devnotes-state.json'];
const notesChanged = git('diff', '--name-only', '--', ...NOTES).split('\n').filter(Boolean);
if (notesChanged.includes('dev-notes.js')) {
  if (!(await devNotesLoad())) {
    git('checkout', '--', ...NOTES);      // undo only what the generator just wrote
    fail('The Dev Notes update broke dev-notes.js, so it was undone. Nothing was pushed or deployed.');
  }
  git('add', '--', ...NOTES);
  if (run('git', ['commit', '-m', 'chore: update Dev Notes']).status !== 0) fail('Dev Notes commit failed. Nothing was pushed or deployed.');
} else if (notesChanged.length) {
  // No new notes (only chore:/test: commits): keep the committed state file,
  // so the tool's own "chore: update Dev Notes" commits never need a commit.
  git('checkout', '--', '.devnotes-state.json');
}

step('Pointing the app at its jsDelivr copy');
let cdnSha = cdnCommit();
if (sameAppFiles(cdnSha)) {
  console.log(`Unchanged: commit ${cdnSha.slice(0, 7)} has the same app files.`);
} else {
  const headSha = git('rev-parse', 'HEAD').trim();
  for (const f of CDN_PAGES) fs.writeFileSync(f, fs.readFileSync(f, 'utf8').split(cdnSha).join(headSha));
  fs.writeFileSync('sw.js', withFileIds(fs.readFileSync('sw.js', 'utf8'), Object.fromEntries(CDN_FILES.map((f) => [f, blobId(headSha, f).slice(0, 12)]))));
  git('add', '--', ...CDN_PAGES);
  if (run('git', ['commit', '-m', `chore: load the app files from jsDelivr at ${headSha.slice(0, 7)}`]).status !== 0) {
    fail('Commit failed. Nothing was pushed or deployed.');
  }
  cdnSha = headSha;
}
// Phones keep a file whose id did not change, so a wrong id would leave students on an old one.
const badIds = wrongIds(fs.readFileSync('sw.js', 'utf8'), CDN_FILES, (f) => blobId(cdnSha, f));
if (badIds.length) fail(`sw.js FILE_IDS is wrong for ${badIds.join(', ')} at commit ${cdnSha.slice(0, 7)}. Nothing was pushed or deployed.`);

step(`Pushing to origin/${branch}`);
if (run('git', ['push']).status !== 0) {
  fail('Push failed. Nothing was deployed. Your commit is saved locally: fix the push, then run npm run ship again.');
}

step(`Checking the jsDelivr copy at ${cdnSha.slice(0, 7)}`);
await checkCdn(cdnSha);

step('Deploying hosting');
if (sh('firebase deploy --only hosting').status !== 0) fail('Firebase deploy failed. Code is committed and pushed.');

const deployedFrom = git('rev-parse', 'HEAD').trim();
for (const w of workerDeploys) {
  step(`Deploying the ${w.name}`);
  if (sh(`npx --yes wrangler@latest deploy --message "${deployMessage(deployedFrom)}"`, w.dir).status !== 0) {
    fail(`${w.name} deploy failed. Hosting is live.`);
  }
}

// Firebase Hosting can serve the old files for a few minutes after a deploy, and a smoke test
// then checks the old version (v314: 11 false failures on one site). Wait until the site serves
// exactly the index.html and sw.js just deployed. true = live, false = still old after 5 minutes.
async function waitForLive(site) {
  const want = ['index.html', 'sw.js'].map((f) => [f, fs.readFileSync(f)]);
  for (let i = 0; i < 30; i++) {
    try {
      let same = true;
      for (const [f, local] of want) {
        const r = await fetch(`${site}/${f}`, { cache: 'no-store', signal: AbortSignal.timeout(15000) });
        if (!r.ok || !Buffer.from(await r.arrayBuffer()).equals(local)) { same = false; break; }
      }
      if (same) return true;
    } catch { /* not reachable this time: try again */ }
    await new Promise((res) => setTimeout(res, 10000));
  }
  return false;
}

// Runs the smoke test against one site: output goes to the screen and to SMOKE_LOG (gitignored as
// *.log), so the failures can still be read after the screen has scrolled past them.
const SMOKE_LOG = '.ship-smoke.log';   // a dotfile: Firebase never publishes it (**/.* in firebase.json)
fs.writeFileSync(SMOKE_LOG, `npm run ship v${ver}, ${new Date().toISOString()}\n`);
// While GitHub's check runs the whole smoke test (59 checks, ~2 minutes a site there), this
// computer runs only the 4 boot checks: the polish checks took 14+ minutes a site from here and
// timed out (v336). The whole test runs here only when GitHub's check can't give a result.
const SMOKE_FULL = 'npm run test:smoke';
const SMOKE_BOOT = 'npx playwright test tests/post-deploy-smoke.spec.ts --project=chromium-desktop';
function smoke(site, cmd = SMOKE_FULL) {
  fs.appendFileSync(SMOKE_LOG, `\n=== ${site} (${cmd === SMOKE_BOOT ? 'boot checks' : 'whole smoke test'}) ===\n`);
  return new Promise((resolve) => {
    // SMOKE_BASE_URL is read by playwright.config.ts; works the same on Windows.
    const child = spawn(cmd, { shell: true, env: { ...process.env, SMOKE_BASE_URL: site }, stdio: ['ignore', 'pipe', 'pipe'] });
    let out = '';
    const tee = (from, to) => from.on('data', (d) => { to.write(d); out += d; fs.appendFileSync(SMOKE_LOG, d); });
    tee(child.stdout, process.stdout);
    tee(child.stderr, process.stderr);
    child.on('close', (code) => resolve({ ok: code === 0, out }));
    child.on('error', (err) => resolve({ ok: false, out: err.message }));
  });
}
// Network trouble, as opposed to a check that ran and found something wrong.
const NETWORK_FAILURE = /net::ERR_|page\.goto: Timeout|Test timeout of \d+ms exceeded/;

const smokeFailed = [];
let realFailures = false;
step(`Waiting for ${SITES.join(' and ')} to serve v${ver}`);
const liveNow = await Promise.all(SITES.map(waitForLive));
SITES.forEach((site, i) => { if (!liveNow[i]) console.warn(`\x1b[33m! ${site} still serves older files after 5 minutes. Testing it anyway.\x1b[0m`); });
// GitHub's check needs nothing from this computer's smoke test, so it starts
// now (both sites serve the new files) and runs while the local test runs.
// The local test still runs one site at a time, as before.
step("Starting the live smoke test on GitHub's servers (live-check.yml)");
const started = await startLiveCheck(ghAsync, { ref: branch });
let remote = Promise.resolve(null);
if (started.id) {
  remoteRunUrl = `https://github.com/SanghpalBhakte/Clarity-Desk/actions/runs/${started.id}`;
  console.log(`GitHub's check is running: ${remoteRunUrl} (about 5 minutes)`);
  remote = liveCheckResult(ghAsync, started.id);
} else {
  console.warn(`\x1b[33m! GitHub's check: ${started.why}. Running the whole smoke test from this computer instead.\x1b[0m`);
}
const runLocal = async (cmd) => {
  for (const site of SITES) {
    step(`Live smoke test against ${site}${cmd === SMOKE_BOOT ? ' (boot checks; GitHub runs the rest)' : ''}`);
    const r = await smoke(site, cmd);
    if (!r.ok) { if (!smokeFailed.includes(site)) smokeFailed.push(site); if (!NETWORK_FAILURE.test(r.out)) realFailures = true; }
  }
};
await runLocal(started.id ? SMOKE_BOOT : SMOKE_FULL);
step("Waiting for the live smoke test on GitHub's servers");
const remoteOk = await remote;
if (started.id && remoteOk === null) {
  console.warn("\x1b[33m! Couldn't read the result of GitHub's check. Running the whole smoke test from this computer instead.\x1b[0m");
  await runLocal(SMOKE_FULL);
}
if (remoteRunUrl) console.log(`GitHub's check ${remoteOk === null ? 'gave no result' : remoteOk ? 'passed' : 'FAILED'}: ${remoteRunUrl}`);
if (remoteOk === false) {
  console.error(`\n\x1b[31m✗ v${ver} is LIVE, but the live smoke test FAILED on GitHub's servers.\n` +
    '  Nothing was rolled back. Open the site and check it now; the run log is linked above and in the "Live site check failing" issue.\x1b[0m');
  process.exit(1);
}
if (smokeFailed.length && remoteOk !== true) {
  console.error(`\n\x1b[31m✗ v${ver} is LIVE, but the live smoke test FAILED on ${smokeFailed.join(' and ')}.\n` +
    `  Nothing was rolled back. Open the site and check it now, then read the failures in ${SMOKE_LOG}.\n` +
    '  If Playwright could not start a browser, run: npx playwright install chromium\x1b[0m');
  process.exit(1);
}
if (smokeFailed.length && realFailures) {
  console.warn(`\n\x1b[33m! The smoke test from this computer FAILED checks on ${smokeFailed.join(' and ')} (not timeouts), but passed on GitHub's servers.\n` +
    `  Read the failures in ${SMOKE_LOG}, then run it again: SMOKE_BASE_URL=<site> npm run test:smoke\x1b[0m`);
} else if (smokeFailed.length) {
  console.warn(`\n\x1b[33m! The smoke test from this computer timed out on ${smokeFailed.join(' and ')}, but it passed on GitHub's servers for both sites.\n` +
    `  The site works; this computer's network reaches Firebase Hosting slowly. Details: ${SMOKE_LOG}.\x1b[0m`);
}

console.log(`\n✓ Shipped v${ver}: ${SITES.join(' and ')}`);
if (rulesNote) console.warn(`\x1b[33m! ${rulesNote}\x1b[0m`);
if (workersUnchecked) console.warn(`\x1b[33m! ${workersNote}\x1b[0m`);
