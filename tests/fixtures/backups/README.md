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
| 2026-12-14-f5f5f15 | semester; ERP scans carry **Figures up to** (since a897eda, 2026-12-05) |
| 2026-12-20-c26ed35 | backupFormat 1 (ADR 0004). Made by the real export: a New semester with one **Past semester**, an ERP scan and one Mark |

Values follow the shapes of their time, read from that commit's code:
- Tasks before October have no `taskType` or `updatedAt`.
- Theme is `dark` before 17 September.
- Marks use the old `code_time` keys (ADR 0001).
- ERP scans have the September shape (`subjectCode`, `present`, `absent`, `leave`, `notEntered`, `totalSessions`, `updatedAt`). From 2026-12-14 they add `figuresUpTo`.

**Your count**, worked out by hand (newest ERP scan plus the Marks after its **Figures up to** day, or after the scan's own date when it has none):

- **Up to 17 Sep:** no attendance, so 0/0.
- **22 Sep and 20 Oct:** Marks only (DS attended twice, OS skipped once), so 2/3.
- **From 23 Oct:** scan DS 18 present, 4 absent, up to 20 Sep. DS is 20/24 and OS 0/1, so 20/25 in all.
- **20 Dec:** scan DS 5 present, 1 absent, up to 9 Nov, plus DS attended on 10 Nov, so 6/7. The earlier Marks are in **Past semesters**.

All names, ids and dates are made up. Never regenerate or edit a file here once it is on main: each is the record of a shape a student may still hold. When the Backup fields change, add a new file.
