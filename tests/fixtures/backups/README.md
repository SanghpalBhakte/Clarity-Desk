# Old Backup files

One **Backup** file for every set of fields the app has ever written, read by `tests/verify_old_backups_restore.mjs` (#672). Each file is named `<date>-<commit>.json`: the first commit whose `exportData` (later the `DESK_DATASETS` table) wrote exactly those fields.

| File | Fields it adds |
|---|---|
| 2026-07-21-413d682 | profile, customTasks, assignmentStatuses, theme (first release) |
| 2026-07-30-fbed304 | notificationPrefs |
| 2026-08-08-2834ee4 | noticeChannels |
| 2026-09-17-315ae86 | accent |
| 2026-09-22-2aa12a1 | customTimetable, timetableChoice, customLinks, attendance, attendanceBaseline, attendanceLive, hiddenSubjects, userBatch, attTarget |
| 2026-10-20-80d7756 | syllabus |
| 2026-10-23-2fe9c67 | holiday |
| 2026-10-31-49e7227 | tombstones |
| 2026-11-05-590b871 | aims |
| 2026-11-20-4a868ef | stripLabels |
| 2026-12-05-4f2628d | markSubjects |
| 2026-12-14-f5f5f15 | semester |

Values follow the shapes of their time, read from that commit's code:
- Tasks before October have no `taskType` or `updatedAt`.
- Theme is `dark` before 17 September.
- Marks use the old `code_time` keys (ADR 0001).
- ERP scans have the September shape (`subjectCode`, `present`, `absent`, `leave`, `notEntered`, `totalSessions`, `updatedAt`) with no **Figures up to**.

The files before 23 October carry no ERP scan, so **Your count** is the marks alone: 2 of 3 classes attended.

All names, ids and dates are made up. Never regenerate or edit a file here: each is the record of a shape a student may still hold. When the Backup fields change, add a new file.
