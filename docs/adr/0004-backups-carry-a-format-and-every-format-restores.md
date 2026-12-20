# 0004. Backups carry a format number, and every format restores

Date: 2026-12-20 · Status: accepted · Ticket: #673 (spec #667; groundwork #672); amended for #675, #679 (spec #680)

## Context

For a student who is not signed in, a **Backup** is the only copy of their desk outside **This phone**. Until now the file did not say which version wrote it. Restore checked only that it was a JSON object, and the tests covered only the current shape.

Since the first release the app has written 12 different sets of fields. Some values changed shape too: tasks gained `taskType`, Theme names changed, and ERP scans changed shape (the September files have no **Figures up to**). On the New semester path, files from before 22 September used to be refused (#675).

## Decision

- **Number:** `exportData` writes `backupFormat` (now 1) in the file, and nowhere on the phone.
- **Reading it:** nothing reads the number yet: every format restores the same way.
  - The first restore that needs it (to convert an old shape) treats a file without it as format 0, which covers every Backup made before this change.
  - It treats a value that is not a whole number as 0 too.
  - `tests/verify_backup_format.mjs` already restores such files, so that reader cannot start refusing them.
- **Restore takes every format.** Each `DESK_DATASETS` row restores only its own field and keeps its own guard. So:
  - in the live app, an older file changes nothing it does not carry.
  - on the New semester path (amended 2026-12-20, #675, #679):
    - a file with no timetable and no attendance (before 22 September) restores as in the live app. It leaves this semester's records and Lab group alone and adds nothing to **Past semesters**.
    - "Restore entire desk" brings a semester's records (timetable, Lab group, attendance, mark subjects) back as one set. Parts the file lacks come back empty, and this phone's set is kept in Past semesters as "Before restore". Desk settings the file lacks (aims, holiday, hidden subjects, strip labels) keep this phone's value.
    - a file that names a semester but has no records is refused: the app never wrote one.
  - a newer file brings back what this app knows and stores nothing for the rest
- **Restore never refuses a file for its format.** It turns down only a file that cannot be read:
  - not a JSON object
  - a semester it cannot read
  - on the New semester path, a semester with incomplete attendance or no records at all (a file with neither a semester nor records restores, see above)
- **Raise the number only when a field changes shape,** and add a fixture of the new shape to `tests/fixtures/backups/`. A restore that needs to convert an old shape reads the number to decide.

## Options not taken

- **Refuse unknown or newer formats.** This would protect against misreading a newer file, but a student holding their only copy would be shut out of all of it, even the parts this app reads correctly. Rows already ignore fields they do not know, so there is little to misread.
- **Restore with a warning ("this Backup is from a newer version").** The student cannot act on it except by updating, which the service worker already does, and it would add a message to a calm screen.
- **No number, as before.** This works today, but a later shape change would have to guess the format from which fields are present. Twelve field sets show how quickly that becomes fragile.

## Consequences

- `tests/verify_old_backups_restore.mjs` restores every fixture on an empty phone, in the live app and on the New semester path. It checks every **Mark**, each dataset, and **Your count**.
- `tests/verify_backup_format.mjs` checks:
  - the number is in the file and not on the phone
  - a newer file stores nothing for an unknown dataset
  - odd numbers still restore
- The saved Backup output (`tests/golden/desk-saved-outputs.json`) gained exactly one line, `"backupFormat": 1`. The cloud copy, the change check and the sign-in safety copy are unchanged.
- Older app versions ignore the field, so a new Backup still restores on a phone that has not updated.
