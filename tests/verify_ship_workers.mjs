// scripts/ship-workers.mjs (retro 2026-12-09): ship used to deploy a worker only when its
// files were uncommitted, so a change merged through a PR (#596, push-worker) never went
// live. These check which deployment ship reads and when it decides to deploy.
import { WORKERS, deployedSha, deployReason, deployMessage } from '../scripts/ship-workers.mjs';

let fails = 0;
const check = (name, ok, msg) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok ? '' : `: ${msg}`}`); if (!ok) fails++; };

const A = 'a'.repeat(40);
const B = 'b'.repeat(40);
const dep = (message) => ({ annotations: message ? { 'workers/message': message } : { 'workers/triggered_by': 'secret' } });

check('covers all three worker folders', WORKERS.map((w) => w.dir).join() === 'ai-proxy,push-worker,workers/feedback', WORKERS.map((w) => w.dir).join());
check('reads the sha back from its own message', deployedSha([dep(deployMessage(A))]) === A, deployedSha([dep(deployMessage(A))]));
check('newest ship deploy wins (list is oldest first)', deployedSha([dep(deployMessage(A)), dep(deployMessage(B))]) === B, 'took the older one');
check('a later secret change does not hide it', deployedSha([dep(deployMessage(A)), dep(null)]) === A, 'lost the sha');
check('a hand deploy has no sha', deployedSha([dep('Automatic deployment on upload.')]) === null, 'found one');
check('empty or missing list', deployedSha([]) === null && deployedSha(undefined) === null, 'not null');

const none = () => [];
check('no recorded sha: deploy', !!deployReason(null, none), 'skipped');
check('unknown commit: deploy', /not in this clone/.test(deployReason(A, () => null)), deployReason(A, () => null));
check('nothing changed: skip', deployReason(A, none) === null, deployReason(A, none));
check('README-only change: skip', deployReason(A, () => ['push-worker/README.md']) === null, 'deployed for a README');
const r = deployReason(A, () => ['push-worker/wrangler.toml', 'push-worker/README.md']);
check('code change: deploy and name the file', /wrangler\.toml/.test(r) && !/README/.test(r), r);

if (fails) process.exit(1);
console.log('Ship worker checks passed.');
