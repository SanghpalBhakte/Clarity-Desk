# Timetable link: one scan per Class (2026-12-10)

Status: **approved and built** (see "As built" at the end) · Decided in a grilling session on 2026-12-10 · ADR: `docs/adr/0002-timetable-link-not-class-directory.md`

## Why

Every photo read online uses one shared Gemini key, and Google's free tier allows only a fixed number of
requests per model per day for the whole project. Every student in a **Class** has the same timetable,
yet each one scans it. That uses the daily allowance quickly and pushes later scans onto weaker backup
readers. If one student scans and the rest open a **Timetable link**, a class of 60 uses 1 request
instead of 60. (PR #611 already handles the per-minute limit; this spec is about the daily one.)

## Decisions

| # | Question | Decision |
|---|---|---|
| 1 | How the timetable travels | A **Timetable link**: the timetable is inside the link after `#tt=`. No server, no Firestore rules change, no sign-in. |
| 2 | What's in it | Timetable entries only: day, `time`, `end`, `subject`, `code`, `type`, `room`, `teacher`, `batches`. No marks, no name, no `cid`, no attendance. |
| 3 | Opening it | The same review screen and save path as a scan (`showTimetablePreviewModal` → `confirmSaveExtractedTimetable`, with `carryClassIds`). Nothing is written before Save. |
| 4 | Sending from | "Send to your class" on the Timetable page. Nothing on Today. |
| 5 | Prompt after a scan | The saved toast after a **photo-scan** save gets a "Send to your class" action. No new card. |
| 6 | Pasting | The "Paste a class group message" screen recognises a Timetable link in pasted text and opens the review (needed on iPhone, where Safari and the home-screen app keep separate storage). |
| 7 | Add timetable sheet | One quiet line in `showAddTimetableChoice`: "A classmate sent a link? Paste it" → the paste screen. |
| 8 | Date | The link carries the day it was made; the review says "Shared on 3 Dec". |
| 9 | Name | **Timetable link** (GLOSSARY). The button reads "Send to your class". |
| 10 | Usage counts | Two anonymous events added to `USAGE_EVENTS`: `timetable_link_sent`, `timetable_link_opened`. No timetable content, and they respect the opt-out. |
| 11 | Lab groups | See "Lab groups" below. |

## Lab groups (the one real trap)

A saved timetable often holds **only the sender's group's labs**: a scan save keeps just the picked
group (`toSave = pendingExtractedSchedule.filter(shouldKeepClassForUserBatch…)`), and Tidy my subjects
(Declutter) deletes other groups' labs. A link built from it would give other groups no labs, with no warning.

- **From the post-scan toast:** the link is built from the full reviewed read (`pendingExtractedSchedule`,
  every group, with the sender's corrections), captured before the review closes. This is complete.
- **From the Timetable page:** the link is built from the saved timetable. It lists the lab groups it
  holds labs for (`g`).
- **On opening:** the review works as after a scan. It lists the groups found, pre-selects the
  receiver's saved lab group, and Save keeps General classes plus that group's labs and stores the group.
  If the receiver's group (saved or picked) is not in `g`, while `g` is not empty, the review shows one line:
  "This link has labs for B1 only. Add your group's labs after saving, or ask someone in your group for their link."
- A link with no labs at all (`g` empty) shows no warning.
- The filter itself is unchanged (`shouldKeepClassForUserBatch`: ignores case, and a class marked "B" counts for B1/B2).

Later, only if the counts show many incomplete links being opened: keep a full class copy in a new key (ADR 0002, "Later").

## The link

`https://claritydesk.web.app/#tt=<payload>`

- **Payload:** `base64url(deflate-raw(JSON))`, through the browser's `CompressionStream('deflate-raw')`
  (no new dependency). JSON: `{ v: 1, d: "2026-12-10", g: ["B1"], t: { "1": [[time, end, subject, code, type, room, teacher, batches], …], … } }`
  (arrays, not objects, to keep it short). A full 54-entry week measured **850–1,100 characters**.
- **After `#`:** never sent to the server or written to hosting logs. `navigate()` already sends an
  unknown hash to Today, so an **older app version** opening the link just shows Today and imports nothing.
- **Reading it:** at start-up, before routing, `#tt=` is read and the address bar is set back to `#timetable` with
  `history.replaceState`, so a refresh or the back button doesn't open the review again. Then the review opens.
- **Checks (receive side):** `v` must be 1; at most 200 entries and 7 days; text fields cut to the
  same lengths manual entry allows; times through `normalizeTimetableTime`; `type` one of the known
  types; `batches` at most 8 short tags. Anything that fails is a toast ("This timetable link is broken or
  incomplete. Ask for it again."), never a save. All text is escaped like any scan row.
- **Sending:** `navigator.share({ title, text, url })` where it exists (phones); otherwise copy the link
  and toast "Link copied". The message text: "Our timetable for Clarity Desk. Open this to add it without scanning."
- **Received entries get no `cid`:** `carryClassIds` keeps existing ids (and marks) where day, time,
  subject and code match (ADR 0001), and the save makes new ids for the rest.

## Not changing

No new `cos_*` key, no `DESK_DATASETS` row, no Firestore rules, no Worker. Today is unchanged
(POLISH). Attendance maths, the parsers, backup/restore and sync are untouched: a saved link goes through
the same `saveTimetable` as a scan.

## Edge cases

- The receiver already has a timetable: the review replaces it on Save, as a re-scan does; matching classes keep their marks.
- A link from last semester: "Shared on <date>" in the review; the student decides.
- A link opened offline: works when the app is cached, since nothing needs the network.
- A self-study student opens a link: the review opens; Save adds the timetable as a scan would.
- Sender's unreviewed rows: from the toast, other groups' rows were read but may not have been looked at.
  Their owners review them on opening, the same as any scan.

## Tests

- Unit (`tests/verify_timetable_link.mjs`, in `unit-tests.json`): encode→decode round-trip; `cid`, marks and
  name never in the payload; the caps (201 entries, long text, bad times, `v: 2`, junk base64) are refused; `g` lists
  only groups that have labs; the paste-text finder picks the link out of a WhatsApp message.
- Playwright (in a CI suite, per `verify_ci_jobs.mjs`): open `/#tt=…` → review with "Shared on" → Save →
  Timetable shows the classes, address bar is `#timetable`; the same through the paste screen; a B2
  receiver opening a B1-only link sees the warning line; the post-scan toast shows the action.
- Visual: the Add timetable sheet line and the review warning line (Linux screenshots via the workflow).

## Docs in the same PR as the code

GLOSSARY (**Timetable link**, added with this spec), ADR 0002 (added with this spec), ARCHITECTURE (the
`#tt=` start-up step, the paste finder, the two events), Settings → Privacy text if it lists events by name.

## As built (differences from the plan above)

- **Address after opening:** the `#tt=` part is removed and nothing else added, so Today shows behind the review (not `#timetable`).
- **Welcome:** a link skips the first-run welcome on that visit only. Cancelling the review saves nothing, so the welcome comes back on the next open.
- **Sending:** "Send to your class" opens a small sheet with the link already made, with Send (phone share sheet) and Copy link. The share sheet only opens straight from a tap, and making the link is async. The sheet is also where the sender sees "It has labs for B1 only". If the clipboard is blocked, the link shows in a box to copy by hand.
- **Pasting:** the paste box opens the review as soon as a link is pasted (no "Find deadlines" tap), and its placeholder mentions timetable links. The empty Timetable page has the same quiet "A classmate sent a link? Paste it" line as the Add timetable sheet.
- **Times:** a link's times must be 24-hour `HH:MM` (how timetables are saved), because the lenient OCR time reader would turn junk into a class.
- **Names:** the review cleans subject names the same way it does for a scan, so a receiver can see a slightly different name ("DS Lab" → "Data Structures Lab"). Groups, rooms, codes and times arrive as sent.
- Privacy text lists no events by name, so it is unchanged.
- **Chat exports:** text counts as a Timetable link only when it is about one message (at most ~600 characters besides the link), so a whole class chat export that contains a link still goes to deadline finding.
