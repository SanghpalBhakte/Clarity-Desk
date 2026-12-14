# Migration verification matrix
All cases below are future acceptance tests. The previous SDK pass alone does not establish them.

| ID | Fixture or action | Required evidence |
| --- | --- | --- |
| M01 | New user, no document on either path | Normal first setup, no migration or unintended writes |
| M02 | Legacy only, empty browser, valid 35/46 | Same 35/46 and group A2, identical dated marks, tasks and links, legacy source unchanged |
| M03 | Identical local and root data, repeat twice | No duplicates, one migration outcome, stable IDs |
| M04 | Local offline edits plus a different root | Review before combining, Cancel and Undo preserve originals |
| M05 | Current 2/2, old root 35/46, older client merges again | Current 2/2 after fresh sign-in. No 37/48 |
| M06 | Already mixed 37/48, inconsistent IDs or partial maps | Quarantine or review. No automatic reset or guessed correction |
| M07 | New semester with the same subjects | Explicit choice, empty current marks, one recoverable archive, first Present 1/1 |
| M08 | Legacy client edits a deadline and adds a Vault link | Reconcile approved fields once. Do not import old marks or stale class IDs |
| M09 | Deletes, renamed items, simultaneous edits and attachments | No resurrected duplicates. Preserve newer changes and available files. Report conflicts |
| M10 | Offline, cache miss, permission denied, no storage | Never treat a failed read as an empty account. No partial migration |
| M11 | Two devices start migration simultaneously | One accepted version. Second client re-reads and preserves edits |
| M12 | Crash before commit, after acknowledgment, before local marker | Resume safely after each cut. Verify source, backup and destination independently |
| M13 | Switch from A to B during pending delivery, then back | No leakage, no cross-account replay. Use the same browser profile and storage namespace |
| M14 | Old tab marks, undoes or pushes a delayed write after rollover | Active remains 0/0 locally and remotely. Verify both tabs |
| M15 | Offline mark, reload and reconnect, persistent and memory cache | Confirm server one before retry, then two, empty queue after acknowledgment |
| M16 | Old backup, new backup, rollback after a newer edit | Retain history and recent edits. No stale overwrite |
| M17 | Normal app boot, signed-out use, sign-in, refresh, sign-out | Verify the actual lifecycle against demo services. Do not infer it from the isolated harness |
| M18 | Phone 390×844 and desktop 1366×768 | Confirm keyboard trap, cancellation, readable history and no overflow. Measure the inner frame |

For each record the fixture, before and after counts, IDs, tombstones, user-visible effects, local/remote version and unresolved risk. Compare actual records, not totals alone. Never include personal data, real tokens or production records in evidence.
