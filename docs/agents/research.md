# Product & UX Research

How to gather only high-signal, code-grounded findings for a product or UX question (for example: ADHD/accessibility ergonomics, onboarding friction, notifications, retention, or feature design).

## Process

1. **Read the repo baseline first.**
   Check `docs/POLISH.md`, `docs/ARCHITECTURE.md` (relevant section only), and `docs/AUDIT.md` before searching the web. Record what the app already does so you never recommend something already built.

2. **Search Reddit and GitHub in parallel.**
   Use targeted queries, not generic blog sweeps:
   - **Reddit (`domain: reddit.com`)**: look for real user pain, abandonment triggers, and what actually stuck. Query the relevant community (e.g. `r/ADHD`, `r/adhd_college`, `r/webdev`, `r/PWA`) with outcome terms (`"stop using"`, `"abandoned"`, `"actually works"`, `"feels off"`, `"hurts experience"`).
   - **GitHub (`domain: github.com`)**: look for open-source checklists, specs, issue threads, and discussions from comparable offline-first/student/calm apps (e.g. `calm-ux-checklist`, `audhd-ui-guide`, `super-productivity`).
   - Run a second narrow pass only if the first leaves a concrete gap (e.g. gestures, notification blindness, student-specific workflows).

3. **Filter for signal.**
   Keep only findings that pass all three:
   - Backed by repeated user reports on Reddit or a concrete guideline/discussion on GitHub.
   - Missing or partially broken in Clarity Desk today (verified against actual code).
   - Small and safe enough to fit `docs/POLISH.md` and `CLAUDE.md` (no bloat, no paid services, no breaking protected systems).
   Move common-sounding traps that backfire into a short **What not to add** list.

4. **Ground every recommendation in code.**
   Use targeted `grep` / line-range reads in `app.js` (never load the whole file). Cite exact `file:line` references for each gap so the next step is a surgical change, not a rewrite.

5. **Decide built-in vs. toggle.**
   Default to built-in improvements when every user benefits (*curb-cut effect*). Recommend a toggle only for real personal trade-offs (e.g. notification volume, ultra-minimal focus view), and name it by what it does rather than who it is for.

## Output shape

- **Already covered** (brief list from repo docs/code so nothing is repeated)
- **Real gaps** (ranked; each with source signal, exact `file:line` evidence, and smallest fit)
- **What not to add** (traps that hurt users or fight `docs/POLISH.md`)
- **One narrowing question** to pick the highest-pain item before coding

If the user asks to hand off to Codex or another agent, output a copy-paste markdown block containing: goal, exact `file:line` targets, explicit out-of-scope rules, verification commands from `CLAUDE.md`, and the reporting format.
