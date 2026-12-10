# ERP figures merge per subject on sync

Step 2 of the plan for the risks left after #621. Approved 2026-12-10.

## Problem
`cos_attendance_baseline` synced whole: after the 60 s guard a cloud copy replaced this phone's map, and on the server the last phone to push won. A phone with older figures could undo a newer scan on another phone.

## Decisions
1. Removals are recorded in one place: `saveAttendanceBaselines` compares old and new and leaves `attB|<storageKey>` for each removed subject (Clear, Tidy, subject delete, Undo of a first save). Saving the subject again lifts it.
2. A cloud copy merges per subject through `mergeRecords`: later `updatedAt` wins (missing = 0, tie = cloud); a tombstone newer than the figures removes them.
3. When this phone keeps newer figures than the cloud copy (or ones it lacks), it pushes once, as holiday mode does.
4. Restore from a backup and "Use my account's copy" at sign-in still write the map whole. Restored figures keep their own dates, so a newer subject in the account comes back on the next sync.
5. Marks and +1 taps are unchanged (whole, 60 s guard): their own spec later (Step 3).

## Known limit
Firestore `set(merge: true)` deep-merges nested maps, so an app version from before this change that pushes an older record field by field can overwrite fields of a newer one. Phones on this version are not affected among themselves.

## Tests
`tests/verify_sync_two_devices.mjs`: newer figures survive an older phone pushing last; subjects saved on different phones both survive; a cleared subject stays cleared (tombstone); an unstamped record loses either way round; saving again lifts the tombstone.
