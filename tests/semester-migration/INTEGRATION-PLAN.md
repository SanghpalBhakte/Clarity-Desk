# Semester migration · production integration plan

Draft for Sanghpal's sign-off · 14 December 2026 · Nothing here is built for production yet.

## Goal

Existing students keep their current semester when they move to the new semester sync, can start a new semester on purpose, and can always get their old desk back. Nothing changes for anyone until each step below is approved.

## Where it stands

The prototype works end to end on the emulator and all repository suites pass. The live app keeps its current restore and sync behaviour (D1, built). Today the new transport only runs on the demo origin with the demo project.

## Decisions needed

**D1 · Live app before the new sync ships. Decided 14 December 2026: keep it dormant. Built in this PR.** A backup containing `semester` currently switches a live device onto the semester path, which has no live transport, so account sync stops with no message.
- Recommended: keep the semester path dormant in the live app. `semesterLocal()` is true only with the demo flag. Such a backup restores the records and keeps the archive on the device, and account sync carries on as today.
- Alternative: refuse such backups in the live app with a short message.

**D2 · Two devices edit while offline (S1). Decided 14 December 2026: combine edits to different classes. Built in this PR for the emulator transport.** Before this, the second device kept its change on the device indefinitely and showed one toast. Now each device keeps the copy it last agreed with the server on (`cos_semester_shared`, device only) and does a three-way merge cell by cell for attendance and mark subjects, and per class for manual adjustments and starting counts. Tasks, links and delete markers go to their existing record-by-record merge. The same class changed differently, a timetable or group changed on both, or any other field changed on both stays a conflict, kept on that device for review. Storage cost: up to one extra copy of the desk on each device. The same class marked differently is settled on a review card on Today ("Marked twice", picked 14 December 2026; `cos_semester_review`, device only); the other conflicts still have no card.
- Recommended: merge automatically when the edits touch different records (different class or date marks, different tasks). Keep both and show one review card only when the same record changed on both.
- Alternatives: a review card for every conflict, or last writer wins (loses marks, not recommended).

**D3 · Immutable backup.** Production rules allow the owner to overwrite `semesterV1/legacyOriginal`. Recommended rule: create once, never update or delete. This is a Firestore rules deploy and needs separate approval.

**D4 · Retention.** How long to keep `legacyOriginal` and the per-account recovery image on the device. Suggested: until the end of the following semester.

**D5 · Ending legacy compatibility.** Older app versions keep writing `users/{uid}`. The bridge only takes their task and Vault link changes. Suggested: keep the bridge for one semester, show "Update your other device" when an older write arrives, then retire it.

## Rollout, each step stops for approval

1. Done: D1 is built, so the merged code is dormant in the live app. `ordinary-startup.mjs` now runs in `npm test`.
2. D2 is built for the emulator. Build the review card for same-class conflicts and a live transport behind a per-account switch that is off by default. Test authenticated startup, authorization and rollback against the emulator with the production rules file.
3. Rules change for D3, tested on the emulator. Deploy only on approval.
4. Ship with `npm run ship` (bumps the service worker cache and the jsDelivr pin; `sw.js`, `index.html`, `manifest.json` and `firestore.rules` are unchanged in this PR). Check `sw-update` and the live smoke run.
5. Switch on for Sanghpal's own account, then a few classmates, then everyone.
   - Phones that never used an account stay off in this ship. A later ship turns them on after the own-account test, together with a fix so a backup restored onto an empty phone restores directly instead of landing in Past semesters.
   - Deploy the rules first (`firebase deploy --only firestore:rules`), so accounts can read `semesterSwitch/all`. Until then they read it as off.
   - Own account: `semesterSwitch/{uid}` `{on: true}`. Everyone: `semesterSwitch/all` `{on: true}`. An account's own switch always wins over `all`.

**Rollback:** turn the switch off (`semesterSwitch/all` `{on: false}` for everyone, or one account's own switch). Devices return to legacy sync, the active document and the original backup stay on the server, and Undo still restores the device's earlier desk.

## Active document (`users/{uid}/semesterV1/active`)

`{schema:1, token, term, copy, landed}`. `landed` (added in this pass) lists up to 64 earlier accepted tokens, newest first, so a device whose acknowledgment was lost can tell its write already arrived. Document `docs/ARCHITECTURE.md` when step 2 lands.

## Evidence by matrix ID

| ID | Evidence | Open |
| --- | --- | --- |
| M01 | Browser pass 1 (VERIFICATION.md) | Full first setup |
| M02–M03 | Browser pass 1, `migration-test.mjs` | |
| M04 | Browser pass 1 | Record-by-record resolution (D2) |
| M05–M08 | Browser pass 1, `migration-test.mjs` | Consistent mixed records cannot be detected by totals |
| M09 | Node tombstone replay | Renames, large and unavailable files |
| M10 | `two-clients.mjs` S2 offline start, Node quota and denial | Device storage exhaustion, blocked IndexedDB |
| M11 | `two-clients.mjs` S1 (combine), S2, S5 (same class kept for review), `merge-copies.mjs` | Physical phones, review card UI |
| M12 | `two-clients.mjs` S3 and S4, 36 Node cuts, fixed in pass 2 | Physical power loss |
| M13 | Browser pass 1 | Account chooser flow, change mid-transaction with real SDK |
| M14–M16 | Browser pass 1, Node | |
| M17 | Browser pass 1, `lifecycle.cjs` | Live providers |
| M18 | Browser pass 1 | ERP notice shows behind History |
| Gap | Closed by D1, `ordinary-startup.mjs` passes in `npm test` | |

## Go / no-go

Merge: D1 is built and the live app restores and syncs as before, so the remaining merge question is only Sanghpal's review and the laptop browser pass. No-go for live rollout until the same-class review card, D3 and step 2 are done and the open device tests pass.

## Live sync gaps found 14 December 2026 (signed off as is, all built)

Built on PR 636 and tested on the emulator only. No account is switched on and the rules are not deployed.

- **G1 built.** A timetable, group or other setting changed on both devices goes into `cos_semester_review.fields` and Today points to a "Changed on both devices" sheet: "This device" or "Your other device", each with a one-line summary. The pick goes through the same three-way merge (`two-clients.mjs` S7, `merge-copies.mjs`).
- **G2 built.** An older app version's marks in `users/{uid}` are left there and never copied; the new phone says "Update your other phone. Marks made there aren't syncing." once per change. Its tasks and links still arrive (S8).
- **G3 built.** `semesterSwitch/{uid}`, owner read only, no app writes; `legacyOriginal` create once (D3). Tested with the real rules file (`rules-test.mjs`, 25 checks). Deploy needs approval.
- **G4 built.** Switch-off retires the active record and writes the desk back to `users/{uid}` once, only when nobody wrote there since the move (`live-switch.mjs` L3, L6).
- **G5 built.** Undo counts as switch-off for that phone; turning the switch off and on again starts a fresh move that keeps the first backup (L5).
- **G6 built.** A desk over 900 KB stops retrying, says so, and sends once it fits (S6).
- Scenario 12 (backup restored with the switch on): L7. Scenario 16 (two tabs): S9.
- Still untested: the live Firestore offline cache (22, Node cannot run it), a real app update with marks queued (21: the queue survives reloads, S3 and M15, but not a real version change), physical phones and power loss.
