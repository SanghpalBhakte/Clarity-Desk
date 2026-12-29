const CACHE_NAME = 'clarity-desk-v375';
// How long a page/script request waits for the network before the saved
// copy is used (only when a saved copy exists).
const NETWORK_WAIT_MS = 3000;
// After one request to this site had to fall back to its saved copy, the
// requests that follow it (app.js, then data.js) use their saved copies
// straight away for this long instead of each waiting NETWORK_WAIT_MS in
// turn. Only this site's own answers count: gstatic can be fast while the
// path to this site's CDN is not.
const SLOW_NETWORK_MS = 30000;
let slowUntil = 0;
// URLs are spelled exactly as index.html requests them (with ?v=N, or the
// jsDelivr copy pinned to the deployed commit), so the install step and the
// page share one download. scripts/ship.mjs bumps ?v=N and sets the commit.
// desk-assistant.js, scanners.js, timetable-ocr.js, whatsapp-import.js (with its parser deadline-import.js), syllabus-ui.js, vault-ui.js, welcome-tour.js, start-link.js (the reel start screen), tab-answer.js (messages in the open tab), app-update.js (a new version replacing this one), app-back.js (Back closes what is open), skip-day.js (which days can be missed) and dev-notes.js are precached so Ask Desk, the photo
// scans and the first-run tour work offline even though app.js imports them lazily. deadline-import-worker.js (long chats only; the
// main thread is the fallback) and vendor/jszip.min.js (.zip exports) are cached on first use instead.
const PRECACHE_ASSETS = [
  './',
  './index.html',
  'https://cdn.jsdelivr.net/gh/SanghpalBhakte/Clarity-Desk@bc4d62d08831535a90ee3aa2894f84f615a2ba84/app.min.js',
  'https://cdn.jsdelivr.net/gh/SanghpalBhakte/Clarity-Desk@bc4d62d08831535a90ee3aa2894f84f615a2ba84/style.min.css',
  'firebase-config.js?v=375',
  'example-desk.js?v=375',
  'https://cdn.jsdelivr.net/gh/SanghpalBhakte/Clarity-Desk@bc4d62d08831535a90ee3aa2894f84f615a2ba84/data.js',
  'https://cdn.jsdelivr.net/gh/SanghpalBhakte/Clarity-Desk@bc4d62d08831535a90ee3aa2894f84f615a2ba84/desk-assistant.js',
  'https://cdn.jsdelivr.net/gh/SanghpalBhakte/Clarity-Desk@bc4d62d08831535a90ee3aa2894f84f615a2ba84/scanners.js',
  'https://cdn.jsdelivr.net/gh/SanghpalBhakte/Clarity-Desk@bc4d62d08831535a90ee3aa2894f84f615a2ba84/timetable-ocr.js',
  'https://cdn.jsdelivr.net/gh/SanghpalBhakte/Clarity-Desk@bc4d62d08831535a90ee3aa2894f84f615a2ba84/whatsapp-import.js',
  'https://cdn.jsdelivr.net/gh/SanghpalBhakte/Clarity-Desk@bc4d62d08831535a90ee3aa2894f84f615a2ba84/syllabus-ui.js',
  'https://cdn.jsdelivr.net/gh/SanghpalBhakte/Clarity-Desk@bc4d62d08831535a90ee3aa2894f84f615a2ba84/vault-ui.js',
  'https://cdn.jsdelivr.net/gh/SanghpalBhakte/Clarity-Desk@bc4d62d08831535a90ee3aa2894f84f615a2ba84/deadline-import.js',
  'https://cdn.jsdelivr.net/gh/SanghpalBhakte/Clarity-Desk@bc4d62d08831535a90ee3aa2894f84f615a2ba84/welcome-tour.js',
  'https://cdn.jsdelivr.net/gh/SanghpalBhakte/Clarity-Desk@bc4d62d08831535a90ee3aa2894f84f615a2ba84/start-link.js',
  'https://cdn.jsdelivr.net/gh/SanghpalBhakte/Clarity-Desk@bc4d62d08831535a90ee3aa2894f84f615a2ba84/tab-answer.js',
  'https://cdn.jsdelivr.net/gh/SanghpalBhakte/Clarity-Desk@bc4d62d08831535a90ee3aa2894f84f615a2ba84/app-update.js',
  'https://cdn.jsdelivr.net/gh/SanghpalBhakte/Clarity-Desk@bc4d62d08831535a90ee3aa2894f84f615a2ba84/app-back.js',
  'https://cdn.jsdelivr.net/gh/SanghpalBhakte/Clarity-Desk@bc4d62d08831535a90ee3aa2894f84f615a2ba84/skip-day.js',
  'https://cdn.jsdelivr.net/gh/SanghpalBhakte/Clarity-Desk@bc4d62d08831535a90ee3aa2894f84f615a2ba84/dev-notes.js',
  './manifest.json',
  'favicon.ico?v=375',
  'favicon.svg?v=375',
  'favicon-32.png?v=375',
  'favicon-16.png?v=375',
  'apple-touch-icon.png?v=375',
  './icon-192.png',
  './icon-192-maskable.png',
  './icon-512.png',
  './icon-512-maskable.png',
  './badge-96.png',
  'fonts/lexend.woff2'
];

// The id of each app file on jsDelivr, written by scripts/ship.mjs. An update copies the files whose
// id did not change from the version already on this phone and downloads only the rest. The note
// saved in each cache says which ids it holds. No note, no match or a missing file: download.
const FILE_IDS = {
  'app.js': '3b352c1e22b1',
  'style.css': '12ae6708041e',
  'data.js': '5b60947a0f85',
  'desk-assistant.js': '627bd976400d',
  'scanners.js': 'cd6c580608f2',
  'timetable-ocr.js': 'bbc3c7c4806c',
  'whatsapp-import.js': 'fdd3c007f749',
  'syllabus-ui.js': '81443104a37f',
  'vault-ui.js': 'da0328156d1b',
  'deadline-import.js': 'b01d58cdc3ab',
  'welcome-tour.js': '1a848468ee49',
  'start-link.js': 'd3119a0c82b9',
  'tab-answer.js': '3f5e6a258360',
  'app-update.js': 'd381b7e8d94c',
  'app-back.js': '7210bd399279',
  'skip-day.js': '46b5d331e565',
  'dev-notes.js': '0e204f8e9aca'
};
const FILES_NOTE = './app-files.json';
// The app file a jsDelivr address stands for (app.min.js is app.js), or '' for any other address.
const pinnedFile = (u) => {
  const m = /^https:\/\/cdn\.jsdelivr\.net\/gh\/SanghpalBhakte\/Clarity-Desk@[0-9a-f]{40}\/([\w-]+)(?:\.min)?\.(js|css)$/.exec(u);
  return m ? `${m[1]}.${m[2]}` : '';
};
const unchangedCopies = async () => {
  const have = new Map();
  for (const name of (await caches.keys()).filter((k) => k !== CACHE_NAME)) {
    try {
      const note = await caches.match(FILES_NOTE, { cacheName: name });
      for (const [file, old] of Object.entries(note ? await note.json() : {})) {
        if (FILE_IDS[file] && old.id === FILE_IDS[file]) have.set(file, { url: old.url, cacheName: name });
      }
    } catch (_) { /* unreadable note: download everything */ }
  }
  return have;
};
const saveAsset = async (cache, asset, have) => {
  const from = have.get(pinnedFile(asset));
  const copy = from && await caches.match(from.url, { cacheName: from.cacheName }).catch(() => null);
  if (!copy) return cache.add(asset);
  // A new Response, because a saved one remembers the address it came from: the browser would look
  // for app.js's helper files (./data.js ...) there, at the old commit. This one takes the new address.
  return cache.put(asset, new Response(await copy.blob(), { headers: { 'Content-Type': copy.headers.get('Content-Type') || '' } }));
};
const filesNote = () => new Response(JSON.stringify(Object.fromEntries(
  PRECACHE_ASSETS.filter((a) => FILE_IDS[pinnedFile(a)]).map((a) => [pinnedFile(a), { id: FILE_IDS[pinnedFile(a)], url: a }]))));

// The app shell must be saved, or this version does not install (the old one
// keeps working offline and the browser tries again later); a half-saved
// version would delete the old copy and fail to open offline. Everything else
// is best effort and also saved on first use.
// The status-bar badge is core too: a version that installs without it shows a
// generic icon on every reminder until the next version, since nothing else
// ever asks for it (Android loads it straight from the network).
const isCoreAsset = (a) => a === './index.html' || a === './badge-96.png' || /\/(app|data)(\.min)?\.js$|\/style(\.min)?\.css$/.test(a);
self.addEventListener('install', (e) => {
  e.waitUntil(
    Promise.all([caches.open(CACHE_NAME), unchangedCopies()]).then(([cache, have]) => Promise.all([
      Promise.all(PRECACHE_ASSETS.filter(isCoreAsset).map((asset) => saveAsset(cache, asset, have))),
      Promise.allSettled(PRECACHE_ASSETS.filter((a) => !isCoreAsset(a)).map((asset) => saveAsset(cache, asset, have))),
      Promise.resolve().then(() => cache.put(FILES_NOTE, filesNote())).catch(() => {})   // without it the next update downloads everything
    ]))
  );
  // No skipWaiting() here: taking over deletes the old version's saved files (activate), and a page that is
  // still open may need one it has not used yet (Ask Desk, a photo scan) with no network. The new version
  // waits until the app asks (app-update.js) or every window is closed.
});

// The Firebase SDK is saved on first use (only phones that use sync load it),
// not precached. Carry it into the new cache before the old ones go, so a
// signed-in phone still syncs from its offline copy after an update.
const isFirebaseSdk = (url) => url.startsWith('https://www.gstatic.com/firebasejs/');
async function carryFirebaseSdk(oldKeys) {
  const fresh = await caches.open(CACHE_NAME);
  for (const k of oldKeys) {
    const old = await caches.open(k);
    for (const req of await old.keys()) {
      if (isFirebaseSdk(req.url) && !(await fresh.match(req))) {
        const res = await old.match(req);
        if (res) await fresh.put(req, res);
      }
    }
  }
}
self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then(async (keys) => {
      const old = keys.filter((k) => k !== CACHE_NAME);
      await carryFirebaseSdk(old).catch(() => {});
      await Promise.all(old.map((k) => caches.delete(k)));
    })
  );
  self.clients.claim();
});

// ── Android share target (manifest.json share_target) ─────────
// WhatsApp "Export chat" -> Clarity Desk posts the chat file here. It is
// kept in this worker's memory only (never the Cache API or any storage),
// handed to the page once via postMessage, then dropped. If the worker is
// restarted in between, the page just opens the normal "Add chat" step.
let pendingShare = null;
const SHARE_TTL_MS = 5 * 60 * 1000;

async function receiveShare(request) {
  pendingShare = null;
  try {
    const form = await request.formData();
    const file = form.get('chat');
    const text = form.get('text');
    pendingShare = {
      file: file && typeof file === 'object' && file.size ? file : null,
      text: typeof text === 'string' ? text : '',
      at: Date.now()
    };
  } catch (_) { pendingShare = null; }
  return Response.redirect(new URL('./index.html?share=whatsapp#assignments', self.registration.scope).href, 303);
}

self.addEventListener('message', (e) => {
  // Which version is this? (app-update.js compares it with the open page.)
  if (e.data && e.data.type === 'version') {
    if (e.ports && e.ports[0]) e.ports[0].postMessage(Number(CACHE_NAME.replace(/\D/g, '')));
    return;
  }
  // The app is ready for the new version (app-update.js), or was already on it.
  if (e.data && e.data.type === 'skip-waiting') {
    e.waitUntil(self.skipWaiting());
    return;
  }
  if (!e.data || e.data.type !== 'wa-share-get' || !e.ports || !e.ports[0]) return;
  const share = pendingShare && Date.now() - pendingShare.at < SHARE_TTL_MS ? pendingShare : null;
  pendingShare = null;
  e.ports[0].postMessage(share ? { file: share.file, text: share.text } : null);
});

self.addEventListener('fetch', (e) => {
  if (e.request.method === 'POST' && new URL(e.request.url).pathname.endsWith('/share-target')) {
    e.respondWith(receiveShare(e.request));
    return;
  }
  if (e.request.method !== 'GET') return;

  const url = new URL(e.request.url);

  // Skip Firebase Firestore / Auth / Gemini / Groq API traffic from SW caching
  if (url.hostname.includes('googleapis.com') || url.hostname.includes('firebase') || url.hostname.includes('groq.com')) {
    return;
  }
  // Firebase's reserved pages on this site (/__/auth/handler for Google
  // sign-in on claritydesk.web.app, /__/firebase/init.json) must always come
  // from the network: a cached app shell there would break sign-in.
  if (url.origin === self.location.origin && url.pathname.startsWith('/__/')) {
    return;
  }

  // A jsDelivr address names one commit, so what it holds never changes: the saved copy is always
  // right, and asking the network first would only cost data and time. With no copy and no
  // network the page gets an error and loads this site's own file instead (index.html).
  if (pinnedFile(e.request.url)) {
    const answer = caches.match(e.request).then(async (hit) => {
      if (hit) return { res: hit };
      const res = await fetch(e.request);
      if (res.status !== 200) return { res };
      const copy = res.clone();   // before the page starts reading it
      return { res, saved: caches.open(CACHE_NAME).then((cache) => cache.put(e.request, copy)) };
    });
    e.waitUntil(answer.then((a) => a.saved).catch(() => {}));
    e.respondWith(answer.then((a) => a.res).catch(() => Response.error()));
    return;
  }

  // Network-First for Navigation and JS files to prevent stale cache lock.
  // A slow network never fails, so after NETWORK_WAIT_MS the saved copy is
  // used instead; the network answer still lands in the cache for next time.
  if (e.request.mode === 'navigate' || url.pathname.endsWith('.js') || url.pathname.endsWith('.css')) {
    let saved = Promise.resolve();
    const network = fetch(e.request)
      .then((response) => {
        if (response && response.status === 200) {
          const clone = response.clone();
          saved = caches.open(CACHE_NAME).then((cache) => cache.put(e.request, clone));
        }
        return response;
      });
    // caches.match() returns a Promise (always truthy), so each fallback
    // must be awaited in turn. ignoreSearch lets a first-visit precached
    // "app.js" answer the page's "app.js?v=N" request; the cache is
    // per-version, so it is the same build.
    const fromCache = async () => {
      const cached = (await caches.match(e.request)) || (await caches.match(e.request, { ignoreSearch: true }));
      if (cached) return cached;
      if (e.request.mode === 'navigate') {
        return (await caches.match('./index.html')) || (await caches.match('index.html')) || (await caches.match('./')) || null;
      }
      return null;
    };
    // Keep the worker alive until the late network answer is saved too.
    e.waitUntil(network.then(() => saved).catch(() => {}));
    e.respondWith(new Promise((resolve) => {
      let done = false;
      const finish = (res) => { if (!done && res) { done = true; resolve(res); } };
      const ownSite = url.origin === self.location.origin;
      const wait = ownSite && Date.now() < slowUntil ? 0 : NETWORK_WAIT_MS;
      const timer = setTimeout(() => fromCache().then((res) => {
        if (res && !done && ownSite) slowUntil = Date.now() + SLOW_NETWORK_MS;
        finish(res);
      }), wait);
      network
        .then((res) => { if (!done && ownSite && res.ok) slowUntil = 0; clearTimeout(timer); finish(res); })
        .catch(async () => { clearTimeout(timer); finish((await fromCache()) || Response.error()); });
    }));
    return;
  }

  // Stale-While-Revalidate for other static assets
  e.respondWith(
    caches.match(e.request).then((cachedResponse) => {
      const fetchPromise = fetch(e.request)
        .then((networkResponse) => {
          if (networkResponse && networkResponse.status === 200 && networkResponse.type === 'basic') {
            const clone = networkResponse.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(e.request, clone));
          }
          return networkResponse;
        })
        .catch(() => cachedResponse);

      return cachedResponse || fetchPromise;
    })
  );
});

// ── Notification Click & Web Push Handlers ──────────────────────
const NOTIF_DEFAULT_ICON = './icon-192.png';
const NOTIF_DEFAULT_BADGE = './badge-96.png'; // monochrome transparent PNG for Android status bar

// Android downloads the badge each time a notification shows. After days away
// (or on a sleeping, offline phone) that download can fail and the status bar
// gets a generic icon, so hand it over from the cache as a data: URL. If the
// cache lost it, fetch it once now and keep it for the next reminder.
// Same helper in app.js (notifBadgeUrl).
const notifBadgeFromNetwork = () => fetch(NOTIF_DEFAULT_BADGE).then((res) => {
  if (!res || !res.ok) return null;
  return caches.open(CACHE_NAME).then((c) => c.put(NOTIF_DEFAULT_BADGE, res.clone())).catch(() => {}).then(() => res);
});
const notifBadgeUrl = () => {
  return Promise.resolve()
    .then(() => caches.match(NOTIF_DEFAULT_BADGE))
    .then((res) => res || notifBadgeFromNetwork())
    .then((res) => res ? res.arrayBuffer() : null)
    .then((buf) => {
      if (!buf || !buf.byteLength) return NOTIF_DEFAULT_BADGE;
      const bytes = new Uint8Array(buf);
      let bin = '';
      for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
      return 'data:image/png;base64,' + btoa(bin);
    })
    .catch(() => NOTIF_DEFAULT_BADGE);
};

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const targetUrl = event.notification.data?.url || './#dashboard';
  const absoluteTarget = new URL(targetUrl, self.location.origin).href;

  event.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
      // Find an existing app window and navigate it to the right screen
      for (const client of clientList) {
        if (client.url.startsWith(self.location.origin) && 'focus' in client) {
          return client.focus().then(() => {
            if ('navigate' in client) {
              return client.navigate(absoluteTarget);
            }
          });
        }
      }
      // No existing window — open a new one
      if (clients.openWindow) {
        return clients.openWindow(absoluteTarget);
      }
    })
  );
});

self.addEventListener('push', (event) => {
  // Old Firebase (FCM) pushes wrap everything in a top-level "data" object.
  // Nothing sends those any more; skip them so a stray one can't show an empty
  // notification. push-worker/ reminders are flat and always reach the code below.
  if (event.data) {
    try {
      const peek = event.data.json();
      if (peek && typeof peek === 'object' && peek.data && typeof peek.data === 'object') return;
    } catch (_) { /* not JSON — handle as legacy/plain push below */ }
  }
  let data = { title: 'Clarity Desk', body: 'You have a new update.' };
  if (event.data) {
    try { data = event.data.json(); } catch(err) { data.body = event.data.text() || data.body; }
  }
  const title = data.title || 'Clarity Desk';
  const body  = data.body  || 'Tap to open the app.';
  const tag   = data.tag   || 'cd-push-default';
  // Closed-app reminders (push-worker/) send a flat { title, body, tag, url }.
  const url   = (typeof data.url === 'string' && data.url) || (data.data && data.data.url) || './#dashboard';
  event.waitUntil(
    // The same reminder can also come from the open app or the older push
    // job under the same tag. If it is already showing, replace it quietly
    // instead of buzzing twice. (Always show: a silent push is not allowed.)
    Promise.all([
      self.registration.getNotifications({ tag }).catch(() => []),
      data.badge ? data.badge : notifBadgeUrl()
    ]).then(([shown, badge]) =>
      self.registration.showNotification(title, {
        body,
        icon:      data.icon  || NOTIF_DEFAULT_ICON,
        badge,
        tag,
        renotify:  shown.length === 0,
        data:      { url }
      })
    )
  );
});
