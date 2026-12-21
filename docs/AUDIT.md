# Clarity Desk — Audit (CD-01, 2026-10-28, read-only; rechecked against the code 2026-12-16)

Tags: [Certain] seen in code, [Likely] strong inference, [Unverified] not measured.
Earlier UX/funnel audit (2026-10-27): `Claude outputs/AUDIT.md`. Not repeated here.

## 1. Notes review
`docs/notes/` does not exist, so no phone notes were reviewed. Copy them in and re-run step 2 of CD-01.
Closest existing material, checked against current code:

| Source | Issue | Still valid? | One-line fix or workaround |
|---|---|---|---|
| `Claude outputs/AUDIT.md` #7 | `showOnboardingStep2` never called | Fixed (29 Oct 2026) | Removed with the old step 2 profile form in the onboarding redesign |
| `Claude outputs/AUDIT.md` #6 | ~18 `alert()` / 15 `confirm()` dialogs | Partly: 6 `alert(` / 5 `confirm(` left (counted 2026-12-16) | Route through existing toast/modal |
| memory: slow-load follow-ups | app.js 1.1 MB raw | Yes, now 1.25 MB (2026-12-16) | Ask Desk, scanners and timetable OCR already moved to their own files; see #3 |
| memory: slow-load follow-ups | Unused FCM token write | Fixed 2026-10-28 | Removed with the SW handler, messaging script and GitHub job |
| memory: slow-load follow-ups | GitHub Pages copy and campusos site | Pages: off since 2026-11-09. campusos hosts: kept on purpose (old installs) | None |

## 2. Top 10 problems, ranked by impact

| # | Problem | Evidence | Fix direction | Protected area? |
|---|---|---|---|---|
| 1 | **FIXED (PR #153).** **Cross-device task edits can be ignored.** The sync change check compares `customTasks?.length` only, so an edit/rename/completion that keeps the count is treated as "no change" and never applied or rendered. [Likely] | `calculatePayloadHash`, `app.js:5512-5517` | Hash the tasks' ids + updated stamps (or the whole sanitized list) | Yes (sync) |
| 2 | **Most of the account in one Firestore document.** Tasks, timetable, attendance, vault links, syllabus all go in `users/{uid}`; vault files (`vaultFiles/`) and semester data (`semesterV1/`) have their own documents. Firestore caps a document at 1 MiB, and every change re-sends and re-reads the full document. **Partly handled:** the push size check warns at `PUSH_WARN_BYTES` (700 KB) and stops at `PUSH_FULL_BYTES` with a clear toast, and Settings shows the current size. Estimated heavy desk is ~460 KB (estimate, not measured). [Likely] | `pushLocalDataToCloud`, `pushGuard`, `syncSizeNote` in `app.js` | Watch real sizes in Settings; split large domains into subdocs only if they near 700 KB (needs migration) | Yes (`cos_*`, backup) |
| 3 | **`app.js` is ~25.6k lines / ~1.34 MB in one global scope** (measured 2026-12-21; 25.0k on 2026-12-16, 20.7k on 2026-11-23, after Ask Desk, scanners and timetable OCR moved out). More splits were measured on 2026-11-23 at ≈0.06 s gain and dropped. Slow parse on low-end phones, every edit risks side effects, duplicate helper names are easy (the two local `esc` copies were merged into `escAttr_cd` on 2026-11-03). | file size, `app.js` | Keep new features in their own lazy files (like `deadline-import.js`); don't split for speed alone | Yes (OCR) |
| 4 | **Full re-render on every change.** 85 `innerHTML` rebuilds (2026-12-16); a 50 ms de-dupe and draft capture exist to hide flicker rather than avoid it. | `renderPage` in `app.js` | Skip render when the visible data did not change; patch hot lists only | Navigation |
| 5 | **FIXED (2026-11-03).** **HTML built from strings plus 427 inline `onclick=`.** Safe only while every interpolation is hand-escaped; one missed `esc()` on user text (task title, vault label, imported WhatsApp text, synced cloud data) is stored XSS. [Unverified: no full audit of each template] | `app.js` | Audit templates that take user/cloud/imported text; one shared escaper | No |
| 6 | **FIXED (PR #153).** **Sync echo handling is fragile.** Dedupe relies on a hash that omits syllabus, notice channels, notification prefs and attendance target, so changes to those on another device may not be applied until something else changes. [Likely] | `app.js:5512-5530` vs payload at 5726-5745 | Include every synced field in the hash | Yes (sync) |
| 7 | **Two live hosts, one AI/push allow-list.** GitHub Pages is off since 2026-11-09. claritydesk.web.app and the older campusos address both stay, and data lives per address. | `ai-proxy/wrangler.toml`, `.firebaserc` | None now; every new allow-list must name both hosts | Offline-first |
| 8 | **FIXED.** **Dead/legacy code paths.** FCM path and `push-notifications.yml` removed 2026-10-28; `KEY_GEMINI_KEY` (unused) removed 2026-11-03; closed-app reminders come from `push-worker/`. | `app.js` | — | Push |
| 9 | **App files depend on a third-party CDN.** `index.html` loads `app.js` from jsDelivr pinned to a commit and only falls back to the local copy on error; a slow (not failed) jsDelivr is covered only by the SW's 3 s wait. [Unverified in the field] | `sw.js` fetch handler, jsDelivr links in `index.html` | Keep; check with `?timing` if first loads get slow again | SW |
| 10 | **Mostly handled.** **Test suite was source-text and eval based.** Now ~119 Node `verify_*` scripts plus 65 Playwright specs that drive the real app (tasks, attendance, scans, sync, semester), run in CI. | `package.json`, `tests/` | Every new spec joins a CI suite (`tests/verify_ci_jobs.mjs` checks) | No |

## 3. Not found (checked)
- Firestore rules: default deny, owner-only under `/users/{uid}/**`; `semesterSwitch/{uid}` is read-only to its owner (set by hand in the console). No gap found for the current collections.
- AI proxy: origin allow-list, per-user and per-IP rate limits, model allow-list. Looks sound.
- Push worker D1 holds no names/emails.
- Not measured: real bundle size per feature, Firestore read counts in production, Lighthouse.

## 4. Status
#1 and #6 fixed in PR #153 (the hash now covers the whole task list and every synced field). #5 fixed 2026-11-03: every template that showed task, subject, timetable or notice text raw now escapes it (`jsArg_cd` for inline handlers; also fixes subjects with an apostrophe breaking their buttons); locked by `tests/verify_escaping.mjs`. #8 fixed; #10 mostly handled. Open: #2, #3, #4, #7 (watch only), #9.
