# 1. App files can load from this site instead of jsDelivr

Date: 2026-11-29. Status: accepted (built; first real use not yet needed).

## Context

`index.html`, `404.html` and `sw.js` load `app.js`, `style.css`, `data.js` and the 8 lazy modules from jsDelivr pinned to a commit. Some student networks reach Firebase Hosting's CDN slowly, and jsDelivr (Cloudflare) is faster for them. jsDelivr reads the files from the public GitHub repo.

On 2026-11-29 GitHub flagged the account. The repo returned 404 to visitors, so jsDelivr could serve the commit already cached (the live v314) but not a new one. `npm run ship` stops when jsDelivr does not serve the new commit, so nothing could be released. The live app kept working.

The fallback that already existed (`onerror` loads `app.js?v=N` from this site) only covers a failed request in the page. The service worker precached only the jsDelivr copies, and its install fails when a core file fails. So in that state, installed phones would have stayed on the old version.

## Decision

`npm run ship -- --local-files` points the three pages at this site's copy (`scripts/app-files.mjs`), and a later plain `npm run ship` points them back at jsDelivr at the commit being deployed.
- **Spelling:** `app.js` and `style.css` are spelled `./f?v=N`, as `index.html` requests them. The other files are spelled bare (`./data.js`, `./scanners.js`, …), as `app.js` imports them, so `sw.js` precaches the exact URLs the browser asks for.
- **Cache bump:** a move either way bumps the cache version.
- **No jsDelivr check in local mode:** ship skips it.
- **Explicit choice:** ship never switches by itself. When the jsDelivr check fails, it suggests the flag.
  - Why: the move changes load speed for some students, so a person decides.
- **App shell:** `sw.js` `isCoreAsset` accepts the `?v=N` spellings, so a local-mode install still requires the app shell.
- **No HTTP cache for the files:** `firebase.json` sends `Cache-Control: no-cache` for `*.js` and `*.css` on both sites. Lazy modules have no `?v=` in local mode, so without it a new `app.js` could install next to a `scanners.js` up to an hour old from the browser's HTTP cache.

## Consequences

- **Speed:** in local mode, first loads and the first load after each update may be slower on networks that reach Firebase slowly. Repeat visits come from the service worker.
- **Downloads:** every first install and every update downloads from Firebase Hosting's free download allowance instead of jsDelivr.
- **Checks:** `tests/verify_app_files.mjs` checks the two rewrites on the real pages. `verify_hosting_files.mjs` and `verify_pwa_consistency.mjs` accept either mode.
- **Not yet used for real:** checked on 2026-11-29 with the pages in local mode (v315):
  - `npm test` and `test:pwa-smoke` (18/18) passed;
  - a browser run installed, opened offline, imported all 8 lazy modules offline with no jsDelivr requests, and picked up a v316 update.
- **Rollback:** Firebase Hosting's release history, or a plain `npm run ship`.
