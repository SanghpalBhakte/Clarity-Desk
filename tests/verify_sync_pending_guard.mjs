// A cleared timetable must not come back: while a local change is still waiting to reach
// the cloud, only a confirmed server copy can apply cloud fields
// this phone has not changed (syncBase); the two-device behaviour is checked in
// verify_sync_timetable_clear.mjs.
import fs from 'fs';
import { fileURLToPath } from 'url';
import path from 'path';
const src = fs.readFileSync(path.join(path.dirname(path.dirname(fileURLToPath(import.meta.url))), 'app.js'), 'utf8');
let failed = 0;
const check = (name, ok) => { console.log(`${ok ? '✓' : '✗'} ${name}`); if (!ok) failed++; };
const guards = src.split('{ pending: cloudApplyPending(uid) });').length - 1;
const helper = /const cloudApplyPending = \(uid\) => cloudApplyDeferred\(\) \|\|/.test(src);
check('ignore cache and pending echoes, then apply confirmed fields with the pending guard',
  guards === 1 && helper && /if \(doc.metadata\?\.fromCache [^}]*recoveringSync = true;[^}]*return;\s*\}\s*if \(doc.metadata\?\.hasPendingWrites\) return;/.test(src));
check('a pending apply keeps the whole fields this phone changed',
  /keepLocalWhole = uid && \(pending \|\| [^\n]*\? locallyChangedWholeFields\(uid\) : null;/.test(src)
  && /if \(keepLocal && d\.whole && keepLocal\.has\(d\.cloud\)\) return;/.test(src));
check('syncToCloud records the owner and time', /function syncToCloud[^]*?localPushPendingAt = Date.now\(\);[^]*?localPushOwner = \{ uid: currentUser.uid, gen: syncAuthGen \}/.test(src));
check('only a confirmed push clears the flag', /function onCloudPushOk[^]*?!latestPush\(sent\)\) return;[^]*?localPushPendingAt = 0;/.test(src)
  && /if \(ackedPush !== lastPushed\) return;[^]*?localPushPendingAt = 0;/.test(src));
check('both background paths flush before teardown', src.includes("window.addEventListener?.('pagehide', flushSyncOnBackground)") &&
  /document\.hidden\) \{[^]*?flushSyncOnBackground\(\);\s*if \(cloudUnsubscribe\)/.test(src));
check('the flag expires so a stuck push cannot block the cloud for good', src.includes('< 60000'));
console.log(`FAILED: ${failed}`);
process.exit(failed ? 1 : 0);
