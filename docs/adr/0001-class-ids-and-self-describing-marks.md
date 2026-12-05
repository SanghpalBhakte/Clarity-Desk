# 0001. Class ids for new marks; old marks keep their keys

Date: 2026-12-05 · Status: accepted · Ticket: #537 (next: #542)

## Context

A **Mark** is stored as `cos_attendance[date][key]`, and the key was built from the class itself: code and start time (or the name, without a code), e.g. `QA101_1000`. So:

- After a **Replace** (Optics QA101 at 10 AM deleted, Economics QA101 at 10 AM added), Economics showed Optics's mark.
- Two codeless classes at the same time (saved with code `SUB`) shared one mark.

Several other parts read that key's text, not only the timetable:
- Subject counts (`getSubjectAttendanceV1`) match the key's code at the start.
- Declutter rewrites the part before the last `_` and keeps the time part.
- The v2 builder reads the time after the last `_`.

## Decision

- **Ids:** each timetable entry can carry a permanent id, `cid`.
  - Add creates one (`newClassId`). Edit keeps it.
  - A scan save keeps it only for an entry whose day, start time, subject and code all match an existing one (`carryClassIds`). Otherwise the entry is new.
- **Mark keys:** a class with an id is marked under the same code and time + `i<cid>`, e.g. `QA101_1000ik3f9a2` (`attendanceKeyFor`).
  - The key still starts with the code and keeps the time right after the last `_`, so subject counts, Declutter and the slot reader keep working. The slot reader now accepts the `i<cid>` tail.
- **Older classes:** an entry saved before ids has no `cid` and keeps its old key. Nothing is migrated.

## Why not migrate every class and mark

A full migration would have to rewrite existing marks in `cos_attendance`.
- Backups taken before the change, and the cloud copy on other devices, would then hold keys the app no longer reads. Every restore or sync would need the same rewrite, and an ambiguous old mark can't be split correctly.
- Leaving old marks alone keeps backup, restore and sync byte-compatible. The id is one optional field inside `cos_custom_timetable`, which backup and sync already carry as a whole.

## Consequences

- Classes saved before ids keep sharing a mark in the cases where they did before: two codeless classes at one time, or an old class replaced through Edit instead of delete-and-add. Only classes added from now on are separate.
- Changing a class's code or start time with Edit still changes its key, as before (the id does not hide that).
- Re-scanning an unchanged timetable keeps its marks. A slot whose subject or code changed starts unmarked.
- #542 builds on this so a mark can name its subject itself.
