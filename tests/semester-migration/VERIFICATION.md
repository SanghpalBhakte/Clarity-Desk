# Clarity Desk · Browser and Firebase verification

14 December 2026 · Local prototype · Release remains on hold

The in-app browser ran Firebase JS SDK 10.8.0 with Auth and Firestore emulators on 127.0.0.1. Test accounts were anonymous and synthetic. The observations below are a manual record of browser panel assertions and browser measurements. Node results are summarized in the handoff. No production project, GitHub change or Today V2 change was involved.

## Findings fixed in this pass

- The first real sign-in restored the data but left Welcome blocking Today. The returning desk now removes the onboarding overlay and releases the underlying app. New students retain their original Welcome schedule. The first scheduling change broke the returning-student test, so the final guard runs inside the Welcome handler instead. Both paths were retested.
- The rollback test harness tried to reconnect a paused desk after reload. It now checks the preserved backup without attaching a writer. Undo from Today restored the prior empty local state. A reload kept sync paused and the original source unchanged.
- Tab could move past the confirmation buttons. Forward focus now cycles from Cancel to Continue semester and back. Escape cancelled the import without an active write.

## Observations by test

| Matrix | Browser and emulator evidence | Limits |
| --- | --- | --- |
| M01 | Empty account had no import or unintended writes. Fresh signed-out boot showed Welcome. | Normal setup beyond first screen was outside this pass. |
| M02–03 | A2, 35/46, three raw marks, three tasks, links and backup matched. Retry kept the same version. Identical content kept local file bytes and only a placeholder in Firestore. | Fixture uses a small embedded file. |
| M04 | Cancel preserved the original. A local-only pending assignment blocked migration. | Manual record-by-record resolution remains open. |
| M05–07 | 35/46 became 0/0 only after explicit rollover. The new desk reached 2/2. A legacy merge and clean restore retained 2/2. An inconsistent 37/48 summary was held without edits. | An internally consistent mixed record cannot be identified by totals alone. |
| M08–09 | Deadline changed from 14 to 20 November and Vault gained one web link. Repeating the check produced no write. A deleted task stayed deleted after a stale replay. | The older device was represented by real legacy document writes. Concurrent renames, large files and long-offline clients need physical-device testing. |
| M10 | A second authenticated demo account was denied access to the first account's document. | Cache-only, quota and denial simulations also ran in Node. Actual device storage exhaustion remains untested. |
| M11 | A competing transaction won before the first client committed. Winner and backup tokens agreed, no partial local installation. | Deterministic ordering using a second transaction, not a simultaneous pair of physical phones. |
| M12 | Injected a lost acknowledgment immediately after a real Firestore commit. Retry reused the same token and recovered 35/46. | Node separately exercised 36 storage cuts. No physical power loss. |
| M13 | Two demo Auth identities used the same local desk. B was blocked, B had no documents and the pending write reached A alone on return. | Two SDK auth instances tested the ownership boundary. A full account chooser flow remains untested. |
| M14 | Two tabs shared the same store. Stale marking and Undo left 0/0. A retired write was rejected and server marks remained zero. | Ordered actions, not all possible races. |
| M15 | IndexedDB persistence and memory-only mode both retained a second mark through reload. Server read showed one mark before retry, then two after acknowledgment. Fresh restore showed 2/2. | Controlled sender pause and network disable, not a device network outage. |
| M16 | Rollback restored the prior local image and remained paused on reload. Undo worked on Today. A newer version prevented rollback. | Server data intentionally retained. Backup compatibility also covered in Node. |
| M17 | App initialization, anonymous sign-in, 35/46 restore, refresh, sign-out and listener teardown observed. Signed-out status read paused. | Demo controls, no production providers or live Firebase. |
| M18 | 390 × 844 and 1366 × 768. Prompt widths fit, focus cycled, no horizontal overflow on restored Today. Expanded history showed A2, original baselines, dated marks, adjustments and 12-hour times. | Viewport emulation only. The existing ERP information dialog also appeared behind the archive during the history check. |

## Test identifiers

The browser runs used mig14first9, mig14rb9, mig14boot9, mig14disk9, mig14mem9, mig14fixa through mig14fixg, mig14mix2, mig14draft2, mig14same2, mig14blank3, mig14boot3, mig14finaldisk and mig14finalmemory. No real account identifiers or credentials are included. Earlier parallel sessions delayed responses. Closing completed sessions cleared the backlog. The final offline cases ran sequentially.

## Release decision

Keep this candidate local. Next verify genuinely simultaneous first sign-ins on two devices, actual offline restart and storage exhaustion, and older-client file and rename conflicts. An ambiguous desk remains separate for review. The existing demo rules establish account ownership, not immutable server-side retention. Production integration and shipping need separate approval.

## Data ownership

| Datasets | Owner after migration |
| --- | --- |
| Timetable and choice, attendance, baseline, live adjustments, mark subjects, hidden subjects | Active semester only. Group comes from profile batch, with userBatch retained locally. |
| Custom tasks, custom links, tombstones | Active copy with restricted inbound changes from legacy. Files remain local. |
| Assignment statuses, syllabus, holiday | Initial copy and active path only. No older-device academic updates. Existing rollover behavior retained. |
| Profile, target, aims, notification preferences, notice channels, theme, accent | Existing apply rules on import, then active path only. Device settings retain existing precedence. |
| Strip labels and user batch | Device and existing backup format. No synthetic replacement for unavailable source fields. |
| Semester | History on device and exported backups. Active identity and revision in the active document. |
| Attendance summary | Derived cloud display field, checked against reconstructed totals when present. |
| Migration owner and per-UID recovery image | Device only. Separate from the 23 backed-up datasets and cloud-only summary. |

## Remaining constraints

- The legacy path stays read-only for the new client. Updates are one-way. An older installation does not receive changes from the active desk.
- When both versions changed or a trustworthy baseline is missing, the prototype keeps copies separate. A detailed per-record conflict resolution experience is outstanding.
- A consistent but already mixed record can look like legitimate attendance. Do not auto-subtract marks. Confirm using a trusted earlier backup.
- Backups are protected by client checks and the original demo owner rules. Server-enforced immutability, retention and any production rules review remain separate decisions.
- Local storage recovery and Firestore commits cannot be one atomic operation. The retained images, transaction checks and restart paths reduce the risk. Physical-device, cross-tab and storage-exhaustion races still require independent verification.

## Second pass · Claude Code · 14 December 2026

Branch `codex/semester-migration`, PR head before this pass `25c6842`. `main` had not moved from the base `61572f0`, so there was no drift to reconcile. This environment has no browser, so the browser, mobile, accessibility and visual suites were judged by CI only. Emulator checks used the real Firebase JS SDK 10.8.0 (compat Firestore, modular Node Auth) against the Auth and Firestore emulators from Firebase CLI 15.35.0, in Node with memory cache. IndexedDB persistence was not exercised here.

### Fixed in this pass

| Fix | Before | After |
| --- | --- | --- |
| CI lint (`quick` job) | 2 errors: missing `cause` on the recovery-paused error, `enableSemesterCache` flagged unused (it is called by the harness) | `npm run lint` clean, all three Tests jobs green on `9f2459a` |
| M11 · device that loses a simultaneous first migration | `two-clients.mjs` S2: loser kept its own staged import and every later start returned review ("Review needed. Both desks were kept.") on an empty browser | Loser drops a stage that never landed (active and backup both belong to the winner, nothing installed locally) and joins: "Semester received" |
| M12 · lost acknowledgment, then a newer edit from the other device | S3: restarted device stayed pending forever, "Conflicting semester", never received the newer copy, although its write was already on the server | Active document keeps `landed`, the last 64 accepted tokens. A pending token found there is treated as delivered and the newer copy is received. B's newer edit is never overwritten |

### Two clients, one identity, real SDK (`tests/semester-migration/two-clients.mjs`)

| Case | Result |
| --- | --- |
| S1 both synced, both offline, each marks a different class, reconnect A then B | A accepted (server 3→4 marks). B refused without overwriting A, keeps its own mark locally and stays pending. **B never receives A's mark and never sends its own.** Only signal is one toast. Needs decision D2 |
| S2 both start migration offline, then at the same moment | Offline: both refuse ("client is offline"), nothing treated as empty. Online: one transaction wins, the other now converges. Legacy document unchanged |
| S3 kill after commit, before acknowledgment, other device edits on top | Fixed as above |
| S4 kill while offline with a pending mark, restart offline, reconnect | Pending survives restart, reaches the server exactly once (3→4) |

### Critical integration gap reproduced (`tests/semester-migration/ordinary-startup.mjs`)

Ordinary startup without the demo flag: legacy push writes `users/{uid}` before the restore. After restoring a backup that contains `semester`, `semesterLocal()` is true and every push stops (0 writes), with no transport to replace it and no message. Live backups do not contain `semester` today, so only a backup made by the prototype triggers it, but it must be closed before merge. Decision D1.

### Regression suite after the fixes

`npm run lint` clean · `npm test` 110/110 · `tests/verify_semester_local.mjs` 22/22 · `migration-test.mjs` 11 PASS lines, no failures · `run.mjs` 53 restore faults 0 anomalies, 27 first-sync interruptions · `restore-check.mjs` PASS · `lifecycle.cjs` (jsdom 27.4.0) PASS at 390 and 1366 · `two-clients.mjs` all pass.

### Not covered in this pass

Physical phones, real browser IndexedDB, blocked IndexedDB, storage exhaustion on a device, account change mid-transaction with the real SDK, M09 renames, large and unavailable attachments, expired deletion markers, and the ERP notice behind History (needs a browser). These stay open in the integration plan.

### D1 built · 14 December 2026

Decision: keep the semester path dormant outside the local demo. `semesterLocal()` is now true only with `CD_SEMESTER_LOCAL`, so stored semester state no longer stops account sync. In the live app a backup restores its records in place, as before this PR, and any past semesters it carries are kept on the device only (merged into existing ones). `ordinary-startup.mjs` checks this (9/9 pass, last check failed before the change) and now runs in `npm test`.

After the change: `npm run lint` clean · `npm test` 111/111 · `verify_semester_local.mjs` 22/22 · `migration-test.mjs` 11 PASS · `run.mjs` 53 faults 0 anomalies, 27 interruptions · `restore-check.mjs` PASS · `lifecycle.cjs` PASS at 390 and 1366 · `two-clients.mjs` 17/17 PASS.

Still open: the recovery error at startup (`recoverSemester` failure stops `app.js`) only reaches a device that already has a semester journal, which the live app no longer writes. Kept as is.

### D2 built · 14 December 2026

Decision: combine two devices' offline edits when they touch different classes or dates. Emulator transport only, behind the same demo guards.

| Case | Before | After |
| --- | --- | --- |
| S1 different classes, both offline | B refused, kept its mark locally forever, never got A's | B combines, server has both marks (3→5), A receives it with no conflict archive on either device |
| S5 same class, different marks | (new) | Server keeps A's mark, B keeps its own and stays pending for review |

`merge-copies.mjs` (11 checks at the time, in `npm test`) covers the merge rules: same date different classes, different dates, unmark plus mark, same class differently (conflict), same change on both (fine), timetable on both (conflict), group on both (conflict), timetable on one side with marks on the other (combine), tasks (record merge), assignment statuses on both (conflict), revision header never merged.

After the change: `npm run lint` clean · `npm test` 112/112 · `verify_semester_local.mjs` 22/22 · `migration-test.mjs` 11 PASS · `run.mjs` 53 faults 0 anomalies, 27 interruptions · `restore-check.mjs` PASS · `lifecycle.cjs` PASS at 390 and 1366 · `two-clients.mjs` S1 to S5 all pass.

### Review card for the same class marked twice ("Marked twice", picked 14 December 2026)

When the merge stops only on attendance cells both devices changed to different answers, the device keeps those cells in `cos_semester_review` (device only, `{term, items:[{date,key,mine,theirs,pick?}]}`, up to 200) and says "Two answers for one class · choose on Today". Today shows the row as "Two answers" with a half green, half red dot, the strip block gets the same dot, and a past date is named in the smart line. Tapping opens the class sheet with both answers, each tagged "This device" or "Your other device", plus the other two answers and "Decide later". Nothing is written to attendance until every item is picked. The picks then go through the same three-way merge and send as any combine ("Your choice is saved"), and the review is cleared when the semester is saved or received. A timetable, group or any other field changed on both devices is never offered here and stays a conflict. Live is unchanged: the review is only created by the emulator transport.

Differences from the mockup: marks carry no time or device name, so the tags say "This device" and "Your other device" with no times; the answers are the sheet's existing list rows, not a 2x2 grid.

| Scenario | Before | After |
|---|---|---|
| S5 same class, different marks | B kept its mark, "Conflicting semester", no way to settle | B offers both answers; the student picks "Didn't happen"; server and A both end with it, the review is gone |

`merge-copies.mjs` now has 16 checks: the review lists only the class marked twice, a pick of the other device keeps its mark and its subject, a third answer wins, a pick made for different answers does not apply, and a pick never settles a timetable changed on both.

After the change: `npm run lint` clean · `npm test` 112/112 · `verify_semester_local.mjs` 22/22 · `merge-copies.mjs` 16/16 · `migration-test.mjs` 11 PASS · `run.mjs` 53 faults 0 anomalies, 27 interruptions · `lifecycle.cjs` PASS at 390 and 1366 · `two-clients.mjs` S1 to S5 all pass (S5 now 7 checks).

### Gaps G1 to G6 built · 14 December 2026 (plan signed off as is)

Emulator only, projects `demo-clarity-verification` and `demo-clarity-live`. Nothing touched live Firebase; rules not deployed; no account switched on.

| Scenario | Before | After |
|---|---|---|
| 6 timetable or group changed on both | second phone stuck, stops receiving | "Changed on both devices" sheet; pick merges and syncs (S7) |
| 10, 11 older app version marks | ignored with no message | "Update your other phone…" once per change; old record untouched (S8) |
| 12 backup restored, switch on | untested | kept as a past semester, sync carries on, other phone unchanged (L7) |
| 13 Undo | paused for good | counts as switch-off; off and on again moves afresh, first backup kept (L5) |
| 16 two tabs | untested | a save sent by both tabs lands once, no conflict (S9) |
| 17 desk over 900 KB | retried forever | stops, tells the student, sends once it fits (S6) |
| 18 switch off | marks missing from the old record | written back once if nobody wrote there (L3, L6) |
| 19, 20 rules | self-settable switch | switch read-only, backup create-once, other accounts refused (`rules-test.mjs`) |

After the change: `npm run lint` clean · `npm test` 112/112 · `verify_semester_local.mjs` 23/23 · `merge-copies.mjs` 22/22 · `ordinary-startup.mjs` pass · `two-clients.mjs` S1 to S9 all pass · `live-switch.mjs` L1 to L7 all pass · `rules-test.mjs` 25/25 · `migration-test.mjs` 11 PASS · `run.mjs` 53 faults 0 anomalies, 27 interruptions · `lifecycle.cjs` PASS at 390 and 1366.

Not covered: Firestore's persistent offline cache (scenario 22, browser only), a real app version change with marks queued (21), physical phones, power loss. No screenshot of the new sheet: no browser in this container. A phone that pressed Undo after other phones built on the move stays on the old sync until the switch goes off and on.

### Laptop check (Sonu's Mac, Chromium, two 390 px phones)

`laptop-check.mjs` run 5: the "Changed on both devices" sheet opened from Today, the pick left both phones on the same room, and an older-version mark showed "Update your other phone…". It showed only on the phone that recorded the change first, because `legacyBridge.marks` was the only record of what had been seen. Decided: every open device warns. Each phone now keeps the marks it last saw in `cos_semester_marks_seen` (device-only, cleared on switch-off); S8 runs two phones and fails without the change.

After the change: `npm run lint` clean · `npm test` 112/112 · `verify_semester_local.mjs` 23/23 · `two-clients.mjs` S1 to S9 all pass · `live-switch.mjs` all pass · `rules-test.mjs` 25/25 · `migration-test.mjs` 11 PASS.

### The local semester test runs in `npm test` · 20 December 2026 (#668)

`verify_semester_local.mjs` (23 checks) only ran by hand, so a change could break it unseen. It is now in `tests/unit-tests.json`, and `verify_ci_jobs.mjs` fails if any `tests/verify_*.mjs` runs neither in `npm test` nor in a CI suite (the two photo kits stay manual, named in that check).
