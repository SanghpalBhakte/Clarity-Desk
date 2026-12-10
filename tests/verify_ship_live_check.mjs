// Ship's live check on GitHub (scripts/ship-live-check.mjs) with a fake gh: a dropped connection
// must not be read as "nothing happened" (v336: the start failed with "connection reset" while
// GitHub had started the run, and it passed). Nothing here calls gh.
import { startLiveCheck, liveCheckResult } from '../scripts/ship-live-check.mjs';

let fails = 0;
const check = (name, ok, msg) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok ? '' : `: ${msg}`}`); if (!ok) fails++; };
const noWait = async () => {};
const ok = (stdout = '') => ({ status: 0, stdout, stderr: '' });
const reset = { status: 1, stdout: '', stderr: 'Post "https://api.github.com/...": read: connection reset by peer' };

// A fake GitHub: runs listed so far, what "workflow run" does, and the run's status by view call.
function fakeGh({ startFails = 0, startsAnyway = true, listFails = 0, views = [], appearAfter = 1 } = {}) {
  const runs = [100, 99];
  let starts = 0, lists = 0, listCalls = 0, viewCalls = 0, pendingRun = null;
  const calls = [];
  const gh = async (a) => {
    calls.push(a.slice(0, 2).join(' '));
    if (a[0] === 'run' && a[1] === 'list') {
      listCalls++;
      if (lists++ < listFails) return reset;
      if (pendingRun && listCalls >= pendingRun.at) { runs.unshift(pendingRun.id); pendingRun = null; }
      return ok(JSON.stringify(runs.map((databaseId) => ({ databaseId }))));
    }
    if (a[0] === 'workflow' && a[1] === 'run') {
      starts++;
      const failed = starts <= startFails;
      if (!failed || startsAnyway) pendingRun = pendingRun || { id: 200 + starts, at: listCalls + appearAfter };
      return failed ? reset : ok();
    }
    if (a[0] === 'run' && a[1] === 'watch') return reset;   // watch always "drops": its exit code is ignored
    if (a[0] === 'run' && a[1] === 'view') { const v = views[Math.min(viewCalls++, views.length - 1)]; return v === 'fail' ? reset : ok(JSON.stringify(v)); }
    return reset;
  };
  return { gh, calls, get starts() { return starts; } };
}

{
  const f = fakeGh();
  const r = await startLiveCheck(f.gh, { ref: 'main', wait: noWait });
  check('a normal start finds the new run', r.id === 201 && f.starts === 1, JSON.stringify(r));
}
{
  const f = fakeGh({ startFails: 1, startsAnyway: true });
  const r = await startLiveCheck(f.gh, { ref: 'main', wait: noWait });
  check('v336: start "fails" with connection reset but GitHub started it -> its run is found, no second start', r.id === 201 && f.starts === 1, `${JSON.stringify(r)} starts=${f.starts}`);
}
{
  const f = fakeGh({ startFails: 1, startsAnyway: false });
  const r = await startLiveCheck(f.gh, { ref: 'main', polls: 3, wait: noWait });
  check('start really failed once -> started again and that run is found', r.id === 202 && f.starts === 2, `${JSON.stringify(r)} starts=${f.starts}`);
}
{
  const f = fakeGh({ startFails: 5, startsAnyway: false });
  const r = await startLiveCheck(f.gh, { ref: 'main', polls: 2, wait: noWait });
  check('start fails twice -> no run, says why, stops after two tries', r.id === null && /connection reset/.test(r.why) && f.starts === 2, `${JSON.stringify(r)} starts=${f.starts}`);
}
{
  const f = fakeGh({ listFails: 2 });
  const r = await startLiveCheck(f.gh, { ref: 'main', wait: noWait });
  check('listing runs drops twice -> tried again, still finds the run', r.id === 201, JSON.stringify(r));
}
{
  const f = fakeGh({ listFails: 9 });
  const r = await startLiveCheck(f.gh, { ref: 'main', wait: noWait });
  check('gh cannot list runs at all -> no run, nothing started', r.id === null && f.starts === 0, `${JSON.stringify(r)} starts=${f.starts}`);
}

// Results: watch "drops" every time; only the run's own status counts.
{
  const f = fakeGh({ views: [{ status: 'completed', conclusion: 'success' }] });
  check('watch drops, run completed with success -> passed', (await liveCheckResult(f.gh, 201, { wait: noWait })) === true, 'not true');
}
{
  const f = fakeGh({ views: [{ status: 'completed', conclusion: 'failure' }] });
  check('run completed with failure -> failed', (await liveCheckResult(f.gh, 201, { wait: noWait })) === false, 'not false');
}
{
  const f = fakeGh({ views: [{ status: 'in_progress', conclusion: '' }, { status: 'completed', conclusion: 'success' }] });
  check('watch drops while the run is still going -> watches again, then passed', (await liveCheckResult(f.gh, 201, { wait: noWait })) === true, 'not true');
}
{
  const f = fakeGh({ views: ['fail', 'fail', { status: 'completed', conclusion: 'success' }] });
  check('reading the run drops twice -> read again, passed', (await liveCheckResult(f.gh, 201, { wait: noWait })) === true, 'not true');
}
{
  const f = fakeGh({ views: ['fail'] });
  check('the run can never be read -> no result (ship runs the whole test here)', (await liveCheckResult(f.gh, 201, { maxRounds: 2, wait: noWait })) === null, 'not null');
}

if (fails) process.exit(1);
