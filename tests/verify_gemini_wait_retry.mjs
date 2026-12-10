// AIService._generateContent: when Gemini says "too many requests this
// minute" and tells us how long to wait (RetryInfo retryDelay, at most 20 s),
// the app waits and asks the SAME model again instead of falling through to
// a weaker backup reader. Daily limits, the proxy's own skips and the proxy's
// per-student limiter are not retried.
import fs from 'fs';
import { fileURLToPath } from 'url';
import path from 'path';
const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const appSrc = fs.readFileSync(`${ROOT}/app.js`, 'utf8');

const store = {};
globalThis.localStorage = {
  getItem: (k) => (k in store ? store[k] : null),
  setItem: (k, v) => { store[k] = String(v); },
  removeItem: (k) => { delete store[k]; },
  clear: () => { for (const k of Object.keys(store)) delete store[k]; }
};
globalThis.requestAnimationFrame = (cb) => setTimeout(cb, 0);
globalThis.cancelAnimationFrame = (id) => clearTimeout(id);
globalThis.window = globalThis;
const el = () => ({
  style: {}, classList: { add() {}, remove() {}, toggle() {}, contains: () => false },
  appendChild() {}, remove() {}, focus() {}, addEventListener() {}, removeEventListener() {},
  setAttribute() {}, querySelector: () => null, querySelectorAll: () => [], value: '', textContent: ''
});
globalThis.document = {
  readyState: 'loading', getElementById: el, querySelector: () => null, querySelectorAll: () => [],
  addEventListener() {}, removeEventListener() {}, createElement: el,
  body: el(), documentElement: el()
};

const code = appSrc.replace(/import\s+\{[^}]*\}\s+from\s+['"][^'"]*['"];?/g, `
  const STUDENT = { name: 'T', batch: 'A1', roll: '1' };
  const TIMETABLE = { 1: [], 2: [], 3: [], 4: [], 5: [], 6: [], 0: [] };
  const EMPTY_TIMETABLE = TIMETABLE;
  const ASSIGNMENTS = []; const NOTICES = []; const QUICK_LINKS = [];
`);
const { AIService } = new Function(`${code}\n return { AIService };`)();

const MODEL = 'gemini-flash-lite-latest';
const ok = () => new Response(JSON.stringify({
  candidates: [{ finishReason: 'STOP', content: { parts: [{ text: '{"schedule":[{"a":1}]}' }] } }]
}), { status: 200, headers: { 'Content-Type': 'application/json' } });
const geminiLimit = (quotaId, delay) => new Response(JSON.stringify({ error: {
  code: 429, status: 'RESOURCE_EXHAUSTED', message: 'You exceeded your current quota.',
  details: [
    { '@type': 'type.googleapis.com/google.rpc.QuotaFailure', violations: [{ quotaId }] },
    ...(delay ? [{ '@type': 'type.googleapis.com/google.rpc.RetryInfo', retryDelay: delay }] : [])
  ]
} }), { status: 429, headers: { 'Content-Type': 'application/json' } });
const perMinute = (delay = '7s') => geminiLimit('GenerateRequestsPerMinutePerProjectPerModel-FreeTier', delay);

let passed = 0, failed = 0;
async function check(name, responses, expect) {
  const queue = [...responses];
  let calls = 0;
  const waits = [];
  globalThis.fetch = async () => { calls++; return queue.shift()(); };
  AIService._sleep = async (ms) => { waits.push(ms); };
  AIService._cooldowns = {};
  let result = null, error = null;
  try {
    result = await AIService._generateContent({ url: 'https://proxy.test/v1/gemini/x', headers: {} }, {}, MODEL);
  } catch (err) { error = err; }
  const problems = expect({ calls, waits, result, error, cooling: AIService._isCooling(`gemini:${MODEL}`) });
  if (problems) { failed++; console.error(`FAIL ${name}: ${problems}`); }
  else { passed++; console.log(`ok   ${name}`); }
}

await check('per-minute 429 waits the asked time and retries the same model', [() => perMinute('7s'), ok],
  ({ calls, waits, result, cooling }) =>
    calls !== 2 ? `expected 2 calls, got ${calls}`
    : waits.join() !== '7000' ? `expected one 7000 ms wait, got [${waits}]`
    : !result?.schedule?.length ? 'expected the retried answer'
    : cooling ? 'model should not stay cooled down after the retry answered' : '');

await check('fractional retryDelay is read', [() => perMinute('3.2s'), ok],
  ({ waits }) => waits.join() !== '3200' ? `expected 3200 ms, got [${waits}]` : '');

await check('only one retry: a second per-minute 429 gives up', [() => perMinute('2s'), () => perMinute('2s')],
  ({ calls, error }) => calls !== 2 ? `expected 2 calls, got ${calls}` : !error ? 'expected an error' : '');

await check('per-day 429 is not retried', [() => geminiLimit('GenerateRequestsPerDayPerProjectPerModel-FreeTier', '30s'), ok],
  ({ calls, waits, error }) => calls !== 1 || waits.length ? `expected 1 call and no wait, got ${calls} / [${waits}]` : !error ? 'expected an error' : '');

await check('a wait longer than 20 s is not worth it', [() => perMinute('45s'), ok],
  ({ calls, error }) => calls !== 1 ? `expected 1 call, got ${calls}` : !error ? 'expected an error' : '');

await check('a 429 the proxy answered itself (daily limit known) is not retried', [
  () => new Response(JSON.stringify({ error: { code: 429, status: 'RESOURCE_EXHAUSTED', message: 'used its free requests for today' } }),
    { status: 429, headers: { 'Content-Type': 'application/json', 'X-Proxy-Skipped': 'daily-limit' } }), ok],
  ({ calls }) => calls !== 1 ? `expected 1 call, got ${calls}` : '');

await check("the proxy's own per-student limit (Retry-After 60, no RetryInfo) is not retried", [
  () => new Response(JSON.stringify({ error: { message: 'Too many AI requests right now. Wait a minute and try again.' } }),
    { status: 429, headers: { 'Content-Type': 'application/json', 'Retry-After': '60' } }), ok],
  ({ calls }) => calls !== 1 ? `expected 1 call, got ${calls}` : '');

console.log(`\n${passed}/${passed + failed} passed`);
if (failed) process.exit(1);
