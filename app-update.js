// ==================================================================
// Clarity Desk: how a new version replaces the open one
// ==================================================================
// app.js imports this file as it starts and hands over what it needs in `deps`; sw.js precaches it.
// A new version downloads in the background and then waits (sw.js no longer takes over by itself),
// because taking over deletes the files the open page may still need with no network. It takes over:
//   - when the student comes back after AWAY_MS and nothing is in the middle of anything (busy),
//   - when they tap "Update" (the row in More, above Settings in the sidebar, or in Settings),
//   - when every window of the app is closed (the browser does that one), or
//   - quietly, when the page that opened is already the new version.
// The page reloads once and comes back to the same place (keepPlace / restorePlace).
// ==================================================================

const AWAY_MS = 5 * 60 * 1000;            // away this long: check again, and update if one is ready
const CHECK_MS = 30 * 60 * 1000;          // a window left open and in view checks this often
const DAY_MS = 24 * 60 * 60 * 1000;       // still waiting after this: one message; "Updated" also leaves then
const STUCK_MS = 4000;                    // the old version can be held by a request with no answer
const CALM_MS = 3000;                     // after start-up, or until an open sheet is closed
const PLACE_MS = 2 * 60 * 1000;           // a place older than this belongs to a reload that never came back
const PLACE_KEY = 'cos_update_place';     // sessionStorage: this window only, gone when it closes
const STATE_KEY = 'cos_update_state';

const ICON = (size) => `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12a9 9 0 1 1-2.6-6.4L21 8"/><path d="M21 3v5h-5"/></svg>`;

const read = (key) => { try { return JSON.parse(sessionStorage.getItem(key) || 'null'); } catch { return null; } };
const write = (key, value) => { try { sessionStorage.setItem(key, JSON.stringify(value)); return true; } catch { return false; } };

// Which version a worker is. null: no answer (a version from before it could say).
const versionOf = (worker) => new Promise((resolve) => {
  const line = new MessageChannel(), timer = setTimeout(() => resolve(null), 5000);
  line.port1.onmessage = (e) => { clearTimeout(timer); resolve(Number(e.data) || null); };
  try { worker.postMessage({ type: 'version' }, [line.port2]); } catch { clearTimeout(timer); resolve(null); }
});

export function createAppUpdate(deps) {
  const sw = navigator.serviceWorker;
  const mine = Number((document.querySelector('script[src*="firebase-config.js?v="]')?.getAttribute('src') || '').split('v=')[1]) || 0;
  let reg;                  // undefined until the browser answers; null: this browser can't update
  let ready = false;        // a newer version than this page is on the phone
  let updating = '';        // 'tap' or 'quiet' while the new version takes over
  let check = '';           // '', 'asking', 'getting', 'ok', 'offline', 'slow', 'broken'
  let checkedAt = 0;
  let hiddenAt = 0;
  let leaving = false;      // the page is on its way somewhere else (a tapped reminder)
  // from: the version of the page it is about; since: when a newer one began to wait; told: the one message
  // was shown; updated: when this version took over.
  let state = read(STATE_KEY) || {};
  const remember = (next) => { state = next; write(STATE_KEY, state); };

  // ── The row and the Settings line ───────────────────────────────
  const justUpdated = () => !ready && state.updated && Date.now() - state.updated < DAY_MS;
  function rowWords() {
    if (updating === 'tap') return ['Updating…', ''];
    if (ready) return ['New version', 'Update'];
    return justUpdated() ? ['Updated', 'What’s new', 'done'] : null;
  }
  function drawRow(id, where, make) {
    const words = rowWords();
    let row = document.getElementById(id);
    if (!words) { row?.remove(); return; }
    if (!row) {
      if (!where) return;
      row = make();
      row.id = id;
      row.addEventListener('click', act);
    }
    const [what, does, done] = words, name = does ? `${what}: ${does}` : what;
    if (row.dataset.tip === name) return;
    row.dataset.tip = name;
    row.setAttribute('aria-label', name);
    row.toggleAttribute('data-done', !!done);
    row.innerHTML = id === 'more-version'
      ? `${ICON(20)}<span>${what}</span>${does ? `<b>${does}</b>` : ''}`
      : `${ICON(16)}<span class="nav-label">${what}</span>${does ? `<b class="nav-label">${does}</b>` : ''}${ready && does ? '<span class="nav-alert-dot"></span>' : ''}`;
  }
  function paint() {
    const slots = document.getElementById('more-sheet-slots'), settings = document.getElementById('sidebar-settings');
    drawRow('more-version', slots, () => { const b = document.createElement('button'); b.type = 'button'; slots.prepend(b); return b; });
    drawRow('side-version', settings, () => {
      const d = document.createElement('div');
      d.className = 'nav-item';
      d.setAttribute('role', 'button');
      d.tabIndex = 0;
      settings.before(d);
      return d;
    });
    const line = document.getElementById('st-version');
    if (line) { line.style.display = ''; line.innerHTML = lineHTML(); }
    deps.dot();
  }
  const shippedOn = () => {
    const day = document.querySelector('meta[name="cd-version-date"]')?.content || '';
    return /^\d{4}-\d\d-\d\d$/.test(day) ? new Date(`${day}T00:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }).replace('Sept', 'Sep') : '';
  };
  const checkedWhen = () => (Date.now() - checkedAt < 60000 ? 'Checked just now.' : `Checked at ${deps.timeLabel(checkedAt)}.`);
  function lineWords() {
    const day = shippedOn(), yours = day ? ` Yours is from ${day}.` : '';
    if (updating === 'tap') return ['Updating…', 'Your desk stays as it is.', ''];
    if (ready) return ['New version ready', 'Takes a second. Your desk stays as it is.', 'Update'];
    if (reg === null) return ['Your version', day ? `From ${day}. This browser can’t check for a new one here.` : 'This browser can’t check for a new one here.', ''];
    if (check === 'getting') return ['Getting the new version…', 'You can keep using the app.', ''];
    if (check === 'offline') return ['Couldn’t check for a new version', `You’re offline.${yours}`, 'Try again'];
    if (check === 'slow') return ['Couldn’t check for a new version', `The network is too slow right now.${yours}`, 'Try again'];
    if (check === 'broken') return ['Couldn’t get the new version', `The download stopped.${yours}`, 'Try again'];
    if (check === 'ok') return ['You’re on the latest version', `${day ? `Updated ${day}. ` : ''}${checkedWhen()}`, 'Check'];
    return ['Checking for a new version…', day ? `Yours is from ${day}.` : '', ''];
  }
  function lineHTML() {
    const [title, sub, does] = lineWords();
    return `<span>${title}${sub ? `<small>${sub}</small>` : ''}</span>${does ? `<b>${does}</b>` : ''}`;
  }
  // One tap, wherever the row or the line is: it does what it says.
  function act() {
    if (updating) return;
    if (ready) { update('tap'); return; }
    if (justUpdated()) openNews();
  }
  function lineTap() {
    if (updating || check === 'asking' || check === 'getting') return;
    if (ready) { update('tap'); return; }
    look(true).then(() => deps.announce(lineWords().slice(0, 2).join('. ')));
  }
  function openNews() {
    remember({});
    paint();
    deps.openNews();
  }

  // ── Is there a newer one? ───────────────────────────────────────
  function found() {
    if (!ready) { ready = true; if (state.from !== mine || !state.since) remember({ from: mine, since: Date.now() }); }
    paint();
  }
  // What is on the phone now: waiting, or already in charge because another window updated.
  async function takeStock() {
    if (!reg || !sw.controller) return;            // a first visit: nothing to replace
    const next = reg.waiting;
    if (!next) { if ((await versionOf(sw.controller)) > mine) found(); return; }
    const v = await versionOf(next);
    if (next !== reg.waiting) return;              // it moved on meanwhile; that change calls this again
    if (v === null || v > mine) { found(); return; }
    letIn(next);                                   // this page is already that version
  }
  // Lets it take over without a reload, at a calm moment: a file the page is loading just then can fail,
  // and the old version holds a chat shared from WhatsApp in memory until the import screen has read it.
  async function letIn(next) {
    await deps.shareRead();
    do await new Promise((go) => { setTimeout(go, CALM_MS); }); while (busy() && next === reg.waiting);
    if (next === reg.waiting && !updating) next.postMessage({ type: 'skip-waiting' });
  }
  // Follows a download to its end: true when it is saved.
  const follow = (worker) => new Promise((resolve) => {
    const seen = () => {
      if (worker.state === 'installing') return;
      worker.removeEventListener('statechange', seen);
      resolve(worker.state !== 'redundant');
    };
    worker.addEventListener('statechange', seen);
    seen();
  });
  const followed = new WeakMap();
  function download(worker) {
    if (!followed.has(worker)) followed.set(worker, follow(worker).then(async (ok) => { if (ok) await takeStock(); return ok; }));
    return followed.get(worker);
  }
  let looking = null;
  function look(byHand = false) {
    if (!reg) return Promise.resolve();
    if (looking) return looking;
    check = 'asking';
    if (byHand) paint();
    looking = (async () => {
      try {
        await deps.withTimeout(reg.update(), 20000, 'update check');
        if (reg.installing) {
          check = 'getting';
          paint();
          check = (await download(reg.installing)) ? 'ok' : 'broken';
        } else { await takeStock(); check = 'ok'; }
      } catch {
        // A file that didn't arrive can also end up here: the browser gives up on the whole update.
        check = navigator.onLine === false ? 'offline' : 'slow';
      }
      checkedAt = Date.now();
      looking = null;
      paint();
    })();
    return looking;
  }

  // ── Updating ────────────────────────────────────────────────────
  const shown = (el) => el.getAttribute('aria-hidden') !== 'true' && el.getClientRects().length > 0;
  // Something a reload would interrupt. Only the app's own update asks; a tap on Update is a yes.
  const sheets = () => [...document.querySelectorAll('.modal-backdrop, [aria-modal="true"], dialog[open], #tour-root, #cd-assistant-panel')].filter(shown);
  const busy = () => deps.busy() || sheets().length > 0;
  let openAtTap = [];
  const keepPlace = () => write(PLACE_KEY, { ...deps.place(), at: Date.now(), from: mine, tapped: updating === 'tap', day: new Date().toDateString() });

  function reload() {
    if (leaving) { stay(); return; }   // if that page never opens, the row works again
    if (updating === 'quiet' && (busy() || !keepPlace())) { stay(); return; }   // it became busy meanwhile
    if (updating === 'tap' && sheets().some((s) => !openAtTap.includes(s))) { stay(); return; }   // opened while it was stuck
    if (updating === 'tap') keepPlace();
    window.removeEventListener('beforeunload', onLeave);
    window.location.reload();
  }
  const onLeave = () => { leaving = true; };
  function stay() {
    updating = '';
    leaving = false;
    window.removeEventListener('beforeunload', onLeave);
    try { sessionStorage.removeItem(PLACE_KEY); } catch { /* nothing kept */ }
    paint();
  }
  // The old version can stay in charge while one of its requests has no answer, and would then answer the
  // reload with its own old page. Put the new version's page in its place: its files are saved already.
  async function openFromWaiting(worker) {
    const name = `clarity-desk-v${await versionOf(worker)}`, names = await caches.keys();
    const html = names.includes(name) && await caches.match('./index.html', { cacheName: name });
    if (!html) return;
    for (const old of names.filter((n) => /^clarity-desk-v\d+$/.test(n) && n !== name)) {
      const cache = await caches.open(old);
      await Promise.all(['./', './index.html'].map((page) => cache.put(page, html.clone())));
    }
  }
  function update(how) {
    if (updating) return;
    updating = how;
    openAtTap = sheets();
    paint();
    if (how === 'tap') deps.announce('Updating…');
    const next = reg?.waiting;
    if (!next) { reload(); return; }               // another window already let it take over
    const takenOver = new Promise((resolve) => { sw.addEventListener('controllerchange', () => resolve(true), { once: true }); });
    window.addEventListener('beforeunload', onLeave);
    next.postMessage({ type: 'skip-waiting' });
    deps.withTimeout(takenOver, STUCK_MS, 'new version').then(reload, async () => {
      if (how === 'quiet') { stay(); return; }
      try { await deps.withTimeout(openFromWaiting(next), 6000, 'new version'); } catch { /* reload anyway */ }
      reload();
    });
  }

  // ── Back from the reload ────────────────────────────────────────
  function restorePlace() {
    const was = read(PLACE_KEY);
    try { sessionStorage.removeItem(PLACE_KEY); } catch { /* nothing kept */ }
    if (!was || Date.now() - was.at > PLACE_MS) return;
    try { deps.restore(was, was.day === new Date().toDateString()); } catch (e) { console.warn('[Update] place not restored:', e); }
    scrollBack(was.y);
    if (!(mine > was.from)) {
      if (was.tapped) deps.message('Couldn’t update yet', 'fail', { key: 'fail:version', sticky: false, detail: 'Your desk is fine. Try again in a minute.' });
      return;
    }
    remember({ updated: Date.now() });
    if (!was.tapped) return;
    // On a laptop the row that was tapped answers; a phone and the folded sidebar have no room for it.
    const label = document.getElementById('sidebar-settings')?.querySelector('.nav-label');
    if (label && label.getClientRects().length) { deps.announce('Updated'); return; }
    deps.message('Updated', 'done', { key: 'note:version', tab: { say: 'Updated', tick: true, lead: 0, sayUntil: 2500, hold: 6000 }, action: { label: 'What’s new', fn: openNews } });
  }
  // Parts of a page can arrive a moment later, so try again until it fits or the student moves.
  function scrollBack(y) {
    if (!(y > 0)) return;
    let moved = false;
    const stop = () => { moved = true; };
    ['wheel', 'touchstart', 'keydown', 'pointerdown'].forEach((e) => window.addEventListener(e, stop, { once: true, passive: true }));
    const go = () => { if (!moved && Math.abs(window.scrollY - y) > 1) window.scrollTo({ top: y, left: 0, behavior: 'instant' }); };
    go();
    [60, 250, 700].forEach((ms) => setTimeout(go, ms));
  }

  function remind() {
    if (!ready || updating || state.told || Date.now() - state.since < DAY_MS || document.hidden || document.getElementById('onboarding-backdrop')) return;
    remember({ ...state, told: true });
    deps.message('New version ready', 'note', { key: 'note:version', news: true, detail: 'Takes a second. Your desk stays as it is.', action: { label: 'Update', fn: () => update('tap') } });
  }
  function cameBack() {
    const away = hiddenAt ? Date.now() - hiddenAt : 0;
    hiddenAt = 0;
    if (ready && !updating && away >= AWAY_MS && !busy()) { update('quiet'); return; }
    if (Date.now() - checkedAt >= AWAY_MS) look();
    remind();
    paint();
  }

  async function start(registration) {
    restorePlace();
    paint();
    document.addEventListener('visibilitychange', () => { if (document.hidden) hiddenAt = Date.now(); else cameBack(); });
    window.addEventListener('focus', () => { if (checkedAt && Date.now() - checkedAt >= AWAY_MS) look(); });
    setInterval(() => { if (document.hidden) return; remind(); if (checkedAt && Date.now() - checkedAt >= CHECK_MS) look(); }, 60000);
    try { reg = await registration; } catch { reg = null; }
    if (!reg) { paint(); return; }
    reg.addEventListener('updatefound', () => { if (reg.installing) download(reg.installing); });
    sw.addEventListener('controllerchange', () => { if (!updating) takeStock(); });
    if (reg.installing) download(reg.installing);  // it was already on its way when this page opened
    await takeStock();
    look();
  }

  return { start, paint, act, lineTap, lineHTML, get ready() { return ready; } };
}
