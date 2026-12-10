// The live check on GitHub's servers (.github/workflows/live-check.yml) for scripts/ship.mjs.
// gh(args) resolves { status, stdout, stderr } like ship.mjs's ghAsync; tests pass a fake.
//
// A dropped connection to GitHub does not mean nothing happened: on v336 "workflow run" failed
// with "connection reset by peer" while GitHub had started the run (and it passed), so ship fell
// back to this computer's slow smoke test and reported a failure. So: after a failed start, look
// for the new run anyway; trust a run's own status, never one dropped `gh run watch`.

const sleep = (ms) => new Promise((res) => setTimeout(res, ms));

async function runIds(gh, tries = 3, wait = sleep) {
  for (let i = 0; i < tries; i++) {
    if (i) await wait(3000);
    const r = await gh(['run', 'list', '--workflow', 'live-check.yml', '--event', 'workflow_dispatch', '--limit', '5', '--json', 'databaseId']);
    try { if (r.status === 0) return JSON.parse(r.stdout).map((x) => x.databaseId); } catch { /* try again */ }
  }
  return null;
}

// Starts the check and finds its run. Resolves { id } or { id: null, why }.
export async function startLiveCheck(gh, { ref, polls = 20, pollMs = 3000, wait = sleep } = {}) {
  const before = await runIds(gh, 3, wait);
  if (!before) return { id: null, why: "couldn't use the gh CLI to list runs on GitHub" };
  let lastErr = '';
  for (let attempt = 0; attempt < 2; attempt++) {
    const start = await gh(['workflow', 'run', 'live-check.yml', '--ref', ref]);
    if (start.status !== 0) lastErr = (start.stderr || '').trim().split('\n')[0];
    // Look for the run even when the start failed: GitHub may have started it anyway.
    for (let i = 0; i < polls; i++) {
      await wait(pollMs);
      const id = ((await runIds(gh, 1, wait)) || []).find((x) => !before.includes(x));
      if (id) return { id };
    }
  }
  return { id: null, why: lastErr ? `couldn't start it (${lastErr})` : "it started but its run didn't appear" };
}

// Waits for run id to finish. Resolves true (passed), false (failed) or null (couldn't tell).
export async function liveCheckResult(gh, id, { maxRounds = 6, wait = sleep } = {}) {
  for (let round = 0; round < maxRounds; round++) {
    // The exit code of watch is not trusted: a dropped connection also ends it.
    await gh(['run', 'watch', String(id), '--interval', '20'], ['ignore', 'ignore', 'pipe']);
    for (let i = 0; i < 4; i++) {
      if (i) await wait(5000);
      const v = await gh(['run', 'view', String(id), '--json', 'status,conclusion']);
      let s = null;
      try { if (v.status === 0) s = JSON.parse(v.stdout); } catch { s = null; }
      if (!s) continue;
      if (s.status === 'completed') return s.conclusion === 'success';
      break;   // still running: watch again
    }
    await wait(5000);
  }
  return null;
}
