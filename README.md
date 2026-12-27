# Clarity Desk

A small web app I made for my own college week. It keeps classes, deadlines and attendance on one screen, works offline, and installs on your phone like an app.

**Try it:** https://claritydesk.web.app (no account needed)

<img src="screenshot-phone.png" alt="Clarity Desk on a phone" width="280">

## Why I made it

My timetable came as a photo in the class WhatsApp group, deadlines got lost in chats, and checking attendance meant waiting for the college ERP to work. I wanted one place for all of it.

## What it does

- A Today screen with your classes and what's due
- Add your timetable from a photo, check it, then share it with your class
- Pull deadlines out of pasted WhatsApp class messages, and check them before they're saved
- Track attendance (still being reworked)
- Works offline. Sign-in is optional and only syncs your data.

## When the class group changes its mind

If a teacher posts a quiz and then cancels it, neither message should add a task. If the teacher says it hasn’t been cancelled, the original quiz should stay selected. [That one needed a second pass.](https://github.com/SanghpalBhakte/Clarity-Desk/commit/805c1622dd46de0c9c75844835ada91692cb410b)

[See the browser tests for cancellations, time changes and offline imports](tests/paste-circular.spec.ts).

## How it's built

Plain JavaScript with no build step, Firebase (optional, for sync), a service worker for offline use, small Cloudflare Workers for feedback and reminders, and Playwright tests.

I decide how Clarity Desk should work, design the screens and try out changes myself. Claude Code writes the application code and automated tests. That’s why you’ll see Claude listed as a co-author on commits.

## Run it locally

```
npm install
npm run serve
```

Then open http://127.0.0.1:4173.

## Feedback

Something broken? Use "Tell me what breaks" in the app's Settings.
