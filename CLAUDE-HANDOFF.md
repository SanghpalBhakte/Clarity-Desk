# Claude Code handoff · Clarity Desk migration

Continue [draft PR #636](https://github.com/SanghpalBhakte/Clarity-Desk/pull/636) on `codex/semester-migration`. Base `61572f08dfb3fba11d025c39d3ff9925f399f7bf`. Tested source checkpoint `f5f5f15ccdd0df465be9a53787b376e0d2fc49d4`. This file follows that commit. The PR already contains the cumulative work. Do not reapply earlier ZIP patches.

**Release is on hold.** Sanghpal approved the prototype and this draft checkpoint. Keep work isolated. No main changes, merges, live accounts, production Firebase access, rule changes or deployments without separate explicit approval. Do not enable auto-merge. Keep Today V2, design work and unrelated cleanup separate.

## First session

1. Inspect repository instructions and PR checks. Use a fresh worktree. Preserve any existing checkout and uncommitted work. Compare the PR head with the checkpoint and current main. Report drift before integration. Do not reset, force-push or refresh snapshots as a shortcut.
2. Read [observations and limits](tests/semester-migration/VERIFICATION.md) and [acceptance cases](tests/semester-migration/TEST-MATRIX.md). The evidence file describes the local testing phase before the PR. Confirm the baseline below. Fix reproducible regressions individually and record before and after evidence.
3. Start with two independently stored clients using one synthetic emulator identity. The highest-priority remaining question is what happens when both migrate or edit while offline. Show a short integration PRD and get sign-off before introducing a production transport or changing the recovery model.

```bash
git fetch origin
git worktree add --detach ../clarity-pr636 origin/codex/semester-migration
cd ../clarity-pr636
git status --short
git log -2 --oneline
git diff --stat origin/main...HEAD
npm ci
npm run lint
npm test
node tests/verify_semester_local.mjs
```

Use a free worktree path. The detached worktree is for inspection and local verification. Keep any authorized follow-up commits on the PR branch. Never push to main. Check the actual package scripts before running further commands. The added suites are separate from the 110-file test list.

## Reproduce the isolated tests

Node 24.21.0, Java 21, Firebase CLI 15.35.0 and Firebase JS compat 10.8.0 were used. From the repository root in Bash or Git Bash, prepare a disposable directory. On Windows PowerShell use `$demo = node tests/semester-migration/prepare.mjs` and `Push-Location $demo` for the same Node checks.

```bash
demo="$(node tests/semester-migration/prepare.mjs)"
(
  cd "$demo" || exit 1
  node migration-test.mjs
  node run.mjs
  node diagnostics/restore-check.mjs Clarity-Desk-Local-Sample.json
  node --check sdk/check.js
)
bash tests/semester-migration/demo.sh
```

The optional simulated interface check is `node lifecycle.cjs` inside the prepared directory with jsdom 27.4.0 available. It is not a browser test. The launcher creates a separate temp copy, downloads only the three pinned SDK files, checks SHA-256 and starts the demo host. It requires curl and shasum. Use macOS Terminal or a compatible Bash environment. Never start Firebase from the repository root with a production project. The host is restricted to 127.0.0.1:4199, Auth 19099 and Firestore 18080, project `demo-clarity-verification`. The existing page is a harness. Normal repository HTML can load CDN-pinned production code and is unsuitable for these checks.

- Use a **new lowercase alphanumeric run ID** for each case, for example http://127.0.0.1:4199/?run=claude636a . Only reuse an ID for the same account scenario. Close completed tabs to avoid connection contention. Do not use real credentials.
- On a clean run choose First setup, Seed legacy only, Review, Cancel, Review again and Continue semester. Check 35/46, A2, three tasks, exact marks and preserved files. Then New term, Older device and Stale task replay. Verify 2/2, deadline 14 to 20 November, one new link, no duplicate or restored deletion. Repeat with `&memory=1`.
- On separate legacy-only runs use Interrupted acknowledgment, Competing device, Identical desk or Unsent assignment. Mixed summary needs a blank run. Account switch and Rollback each need a completed import. Reload after rollback and verify sync stays paused.
- For app startup, seed only, then open the same URL with `&boot=1`. Verify the confirmation, keyboard focus, Escape, Undo, refresh, sign-out, History and Inspect at 390×844 and 1366×768. Check Welcome on a separate empty boot. Demo controls and CSP limit other app interactions.
- For offline regression use Seed and sync, Offline edit, Server while paused, reload, Reconnect, Old device merge and Read as blank desk. Verify one server mark before retry and two afterward in both cache modes. Open a second tab on the same run. Prepare undo in B, Next semester in A, Use old open class and Invoke stale undo in B, Late write conflict and Inspect in A. Both tabs and server must stay at 0/0.

## What must survive

- An upgrade continues the same semester. Only an explicit new semester clears active attendance and archives the previous term locally. Same-term timetable edits preserve marks. Keep General plus own-group filtering, subject normalization, attendance math, 12-hour time, OCR, backups, offline use and navigation unchanged.
- In app.js inspect termStart, recoverSemester, termTransaction, reviewMigration, installMigration, rollbackMigration, sharedDelta, reconcileLegacy, startMigrationSession, receiveSemester, sendSemester, subscribeUserCloudData and DESK_DATASETS. Preserve user-scoped delivery, pending edits and backup format.
- The new client reads the legacy users/{uid} document. Its semesterV1 children are active, legacyOriginal and legacyBridge. Import rechecks source, destination and owner. Undo restores local state and pauses delivery only when versions match. No remote rewind. Shared updates are inbound tasks and Vault links only. Retain the older source and both conflict alternatives. Do not infer mixed attendance solely from totals.
- **Critical integration gap** — semesterLocal() also recognizes persisted semester state. Legacy pushes then stop, while the new transport requires a demo origin and flag. Test restoring a semester backup in ordinary startup before enabling any rollout. Do not remove the emulator guards to make this appear solved.

## Remaining release gates

1. Inspect current CI and reproduce failures. Run existing browser, mobile, accessibility, sync, onboarding, PWA and visual suites in isolation. Review diffs and keep approved visuals. The earlier 110/110 original files, 22 semester groups, 17 stress cases, 36 migration cuts, 53 restore faults and 27 first-sync interruptions are local results, not a blanket CI pass.
2. Test genuine overlapping writers, lost acknowledgment after a newer server edit, an offline restart with the app killed, disk exhaustion, blocked IndexedDB and account changes mid-transaction. Prior tests controlled timing, paused the sender and used two demo auth instances. Verify exact IDs, records, tokens and queue ownership.
3. Exercise missing baselines, expired deletion markers, renames, concurrent task edits, large attachments and unavailable files. Keep ambiguous desks separate. Decide with the owner how to resolve conflicts, how long to retain backups and how to end legacy compatibility. Verify the existing ERP notice does not conflict with History.
4. Before production integration, design and emulator-test authenticated startup, authorization, immutable backup protection, safe enablement and rollback. Review service worker and CDN versioning without running shipment scripts. Deliver a precise changed-file list, evidence by matrix ID, unresolved risks and go/no-go decision to Sanghpal. Stop for explicit shipping approval.
