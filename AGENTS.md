# Clarity Desk: instructions for Codex and other agents

Read `CLAUDE.md` before any task and follow it. It is the single source of rules for this repo: working rules, protected systems, data safety, verification commands, git safety and the reporting format. Don't copy its rules here; keep one copy.

Parts of `CLAUDE.md` name Claude-only tools (skills, `EnterWorktree`, the Cowork VM). Skip those; every other rule applies to you as written.

When running `codex review`: treat any change touching a protected system listed in `CLAUDE.md` as high risk, and report every finding with confidence and severity.
