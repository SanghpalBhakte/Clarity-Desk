// PreToolUse hook for Bash. Refuses two command shapes that defeat the sandbox
// exclusions in .claude/settings.local.json (`gh *`, `npx playwright *`, `npm run test*`)
// and waste calls: a leading `cd` into the folder the shell is already in, and a
// gh / Playwright / test command that is multi-line, piped, or chained with other commands
// (the exclusion stops matching: gh fails with "x509: OSStatus -26276", Chromium crashes).
// Exit 2 blocks the call and shows stderr to the agent. Tested by tests/verify_bash_guard.mjs.
import fs from 'fs';
import path from 'path';

let input;
try {
  input = JSON.parse(fs.readFileSync(0, 'utf8'));
} catch {
  process.exit(0);
}
const cmd = String(input?.tool_input?.command || '').trim();
const cwd = input?.cwd ? path.resolve(input.cwd) : process.cwd();

const cd = cmd.match(/^cd\s+(?:"([^"]+)"|'([^']+)'|(\S+))\s*(?:;|&&|\n|$)/);
if (cd) {
  const target = path.resolve(cwd, cd[1] || cd[2] || cd[3]);
  if (target === cwd) {
    console.error('The shell is already in this folder: drop the leading `cd` and start with the tool itself. A `cd` prefix also stops the gh / npx playwright / npm run test* sandbox exclusions from matching.');
    process.exit(2);
  }
}

// The exclusions match only a command that IS the tool: first word, one line, no pipe, nothing
// chained before or after. Quoted text is blanked first so `--title "a | b"` is fine.
// The body file sits in test-results/ (git-ignored): gh runs outside the sandbox, where
// $TMPDIR is a different folder, so a body written to $TMPDIR is not found.
const bare = cmd.replace(/"(?:[^"\\]|\\.)*"|'[^']*'/g, '""');
const TOOL = String.raw`(?:gh\s|npx\s+playwright\s|npm\s+run\s+test)`;
const first = new RegExp('^' + TOOL).test(bare);
const later = new RegExp(String.raw`(?:&&|\|\|?|;|\n)\s*` + TOOL).test(bare);
if (later || (first && (cmd.includes('\n') || /\||;|&&/.test(bare)))) {
  console.error('Run gh / npx playwright / npm run test* as the whole command: first word, one line, no pipe, nothing chained with && or ;. Otherwise the sandbox exclusion does not match (gh fails with x509: OSStatus -26276; Chromium crashes at launch). Playwright: use --reporter=line instead of | tail. For a PR or issue body, write test-results/pr-body.md with the Write tool and pass --body-file test-results/pr-body.md.');
  process.exit(2);
}
