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
