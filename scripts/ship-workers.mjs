// scripts/ship-workers.mjs -- which Cloudflare Workers `npm run ship` deploys.
//
// Changes reach main through merged PRs, so "uncommitted files" can't tell a worker
// changed (that check missed #596's push-worker change). Instead ship deploys each
// worker with `--message "git <sha>"` and next time compares that commit with HEAD.
// Cloudflare is the record of what runs, so there's no state file to keep in step.
// A worker with no such message (deployed by hand) is deployed once to record one.
// Tested by tests/verify_ship_workers.mjs.

export const WORKERS = [
  { dir: 'ai-proxy', name: 'AI proxy' },
  { dir: 'push-worker', name: 'push worker' },
  { dir: 'workers/feedback', name: 'feedback worker' },
];

const SHA_RE = /\bgit ([0-9a-f]{40})\b/;

// deployments: parsed `wrangler deployments list --json` (oldest first). Secret
// changes add deployments with no message, so take the newest one ship made.
export function deployedSha(deployments) {
  for (const d of [...(deployments || [])].reverse()) {
    const m = String(d?.annotations?.['workers/message'] || '').match(SHA_RE);
    if (m) return m[1];
  }
  return null;
}

// changedSince(sha) -> files under the worker's folder that differ from HEAD, or
// null if this clone doesn't have that commit. Returns why it needs a deploy, or null.
export function deployReason(sha, changedSince) {
  if (!sha) return 'no deploy by ship recorded on Cloudflare yet';
  const files = changedSince(sha);
  if (files === null) return `the deployed commit ${sha.slice(0, 7)} is not in this clone`;
  const real = files.filter((f) => !f.endsWith('.md'));
  return real.length ? `changed since ${sha.slice(0, 7)}: ${real.join(', ')}` : null;
}

export const deployMessage = (sha) => `git ${sha}`;
