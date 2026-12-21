# Firebase compat investigation

**Keep 10.8.0 and the current persistence policy for this release.** Changing the SDK alone did not enable persistent Firestore caching. With persistence explicitly enabled, 13.5.1 upgraded IndexedDB in a way that prevented 10.8.0 from reopening the cache. This investigation changes no runtime files.

## What survived a closed tab

Measured with Playwright Chromium 159.0.8154.6, fresh contexts, the actual compat bundles, and a synthetic document. Firestore networking was disabled before the write. The probe checked for a local pending-write snapshot, closed the page, opened another in the same browser context, and read the document from cache only.

| SDK | App initialization | Explicit multi-tab persistence control |
| --- | --- | --- |
| 10.8.0 | Cache miss on reopen | Pending document present, IndexedDB schema 15 |
| 13.5.1 | Cache miss on reopen | Pending document present, IndexedDB schema 18 |

Both bundles exposed `firebase.firestore.persistentLocalCache` as undefined. The conditional in `initFirebase()` therefore skipped the modular cache setting. The control used the existing demo helper `enableSemesterCache()`. A pending write was present before closing in all four cases.

**Rollback failed.** A 10.8.0 pending write was readable after upgrading to 13.5.1 with explicit persistence. On returning to 10.8.0 the SDK reported incompatible persisted data and disabled persistence. The strict rollback test remains red for this candidate. This does not establish deletion of the original data. Do not clear a student's IndexedDB as a recovery step.

## What survived a service worker update

The update proxy served a new worker cache version. A fresh page opened offline with the sign-in startup flag set. A synthetic attendance mark in local storage survived all four trials. The browser's HTTP cache was disabled by Playwright routing. These trials isolate Cache Storage from incidental HTTP cache hits.

| Test-only loader configuration | SDK files carried forward | SDK available offline |
| --- | ---: | --- |
| Current loader, same SDK | 0 | No |
| Anonymous CORS control, same SDK | 3 | Yes, 10.8.0 |
| CORS control, new SDK URLs, no online visit to new version | 3 old files | No |
| CORS control, new SDK URLs fetched online before reopening | 3 old files, then 3 new files fetched | Yes, 13.5.1 |

The current cross-origin script requests lack a CORS mode. Opaque responses do not satisfy the worker's status-200 cache condition. The control set `crossOrigin = 'anonymous'` in the disposable test shell. The worker carries existing matching URLs and does not populate a new SDK path. A local mark surviving does not prove that Auth or Firestore started. Browser storage persistence requests also cannot populate either cache.

## Reproduce

Run from the repository root with the existing Playwright Chromium installation. The opt-in run downloads the three Google-hosted compat files per version, checks their SHA-256 values against the two manifests, then serves those bytes at the original URLs through browser routing. Only loopback traffic passes through. No real accounts, Firebase credentials, emulator writes or production data are needed.

```sh
node tests/verify_lazy_firebase.mjs
CD_COMPAT_PROBE=1 npx playwright test tests/sw-update.spec.ts --project=chromium-desktop -g 'Firebase compat probe'
```

The first command checks the two app shells, CI client SDK, browser demo, timeout fixture and three version-asserting emulator clients for drift. The Firebase CLI version is independent. The second command produced eight passing characterization cases and one failed rollback requirement. The characterization cases record current behavior, including cache misses. Normal PWA smoke tests do not download the candidate SDK or run the rollback experiment.

## Release decision

Evaluate SDK script caching on the current pin first. Keep any change to persistent Firestore data separate. Before enabling it, demonstrate safe rollback with pending writes, account isolation across sign-out, restricted storage fallback, and real device cold starts. This probe exercised page reopening in Chromium. It did not measure Safari, OS eviction, live authentication, or delivery after reconnect.

References: [Firebase offline data guide](https://firebase.google.com/docs/firestore/manage-data/enable-offline) and [Firebase JS release notes](https://firebase.google.com/support/release-notes/js).
