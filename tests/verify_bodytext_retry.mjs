import fs from 'fs';
import { fileURLToPath } from 'url';
import path from 'path';
import { withTimetableOcr } from './lazy-modules.mjs';
const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));

// Mock browser environment (same pattern as verify_ocr_header_robustness.mjs),
// plus lightweight Image/canvas/Tesseract-worker mocks so the new
// low-confidence cell-region retry (Stage C) can be exercised end-to-end
// without a real browser or real OCR.
const appSrc = fs.readFileSync(`${ROOT}/app.js`, 'utf8');

const localStorageData = {};
globalThis.localStorage = {
  getItem: (k) => localStorageData[k] !== undefined ? localStorageData[k] : null,
  setItem: (k, v) => { localStorageData[k] = String(v); },
  removeItem: (k) => { delete localStorageData[k]; },
  clear: () => { Object.keys(localStorageData).forEach(k => delete localStorageData[k]); }
};

globalThis.requestAnimationFrame = (cb) => setTimeout(cb, 0);
globalThis.cancelAnimationFrame = (id) => clearTimeout(id);
globalThis.window = globalThis;

class FakeImage {
  set src(v) {
    this._src = v;
    this.width = 1600;
    this.height = 1174;
    if (this.onload) this.onload();
  }
  get src() { return this._src; }
}
globalThis.Image = FakeImage;

function makeFakeCanvas() {
  return {
    _width: 1, _height: 1,
    get width() { return this._width; },
    set width(v) { this._width = v; },
    get height() { return this._height; },
    set height(v) { this._height = v; },
    getContext: () => ({
      imageSmoothingEnabled: true,
      imageSmoothingQuality: 'high',
      drawImage: () => {},
      getImageData: (x, y, w, h) => ({ data: new Uint8ClampedArray(Math.max(1, w) * Math.max(1, h) * 4).fill(180) }),
      putImageData: () => {},
      save: () => {},
      restore: () => {},
      translate: () => {},
      rotate: () => {},
      fillRect: () => {}
    }),
    toDataURL: (mime) => `data:${mime || 'image/png'};base64,FAKE`
  };
}

globalThis.document = {
  getElementById: (id) => ({
    id, style: {}, classList: { add: () => {}, remove: () => {} },
    appendChild: () => {}, remove: () => {}, focus: () => {}, value: '', textContent: '',
    querySelector: () => null
  }),
  querySelector: () => null,
  querySelectorAll: () => [],
  addEventListener: () => {},
  removeEventListener: () => {},
  createElement: (tag) => tag === 'canvas' ? makeFakeCanvas() : {
    tagName: tag, style: {}, classList: { add: () => {}, remove: () => {} },
    appendChild: () => {}, remove: () => {}, addEventListener: () => {}, removeEventListener: () => {}
  },
  body: { appendChild: () => {} }
};

let codeToRun = appSrc.replace(/import\s+\{[^}]*\}\s+from\s+['"][^'"]*['"];?/g, `
  const STUDENT = { name: 'Test Student', batch: 'A1', roll: '101' };
  const TIMETABLE = { 1: [], 2: [], 3: [], 4: [], 5: [], 6: [], 0: [] };
  const EMPTY_TIMETABLE = { 1: [], 2: [], 3: [], 4: [], 5: [], 6: [], 0: [] };
  const ASSIGNMENTS = [];
  const NOTICES = [];
  const QUICK_LINKS = [];
`);

const sandboxCode = `
  ${withTimetableOcr(codeToRun)}

  return {
    reconstructTimetable2DGrid,
    extractTimetableFromImage,
    AIService
  };
`;

function createSandbox() {
  return new Function(sandboxCode)();
}

let passed = 0;
let total = 0;
const errors = [];

function check(name, testFn) {
  total++;
  const res = testFn();
  return Promise.resolve(res).then(
    (r) => {
      if (r === true || r === undefined) {
        console.log(`✓ [PASS] ${name}`);
        passed++;
      } else {
        console.error(`✗ [FAIL] ${name}: ${r}`);
        errors.push({ name, error: r });
      }
    },
    (e) => {
      console.error(`✗ [ERROR] ${name}: ${e.stack || e}`);
      errors.push({ name, error: e.message });
    }
  );
}

function w(text, x0, y0, x1, y1, conf = 90) {
  return { text, bbox: { x0, y0, x1, y1 }, confidence: conf };
}

console.log('==================================================================');
console.log('🏆 VERIFICATION: BODY-TEXT LOW-CONFIDENCE CELL RETRY (Stage C)');
console.log('==================================================================\n');

async function main() {

await check('1. A cell whose OCR words are mostly low-confidence is flagged in lowConfidenceClusters', () => {
  const mod = createSandbox();
  const ocrData = {
    words: [
      w('Thu', 20, 100, 60, 130, 95), w('10:00 - 11:00', 150, 30, 280, 60, 95),
      w('Pashilii', 150, 100, 210, 120, 20), w('Roce', 215, 100, 250, 120, 15),
      w('SDJ', 255, 100, 280, 120, 10), w('ss', 285, 100, 300, 120, 25)
    ]
  };
  const res = mod.reconstructTimetable2DGrid(ocrData, []);
  if (!res.lowConfidenceClusters || res.lowConfidenceClusters.length !== 1) {
    return `expected exactly 1 flagged cluster, got ${JSON.stringify(res.lowConfidenceClusters)}`;
  }
  const region = res.lowConfidenceClusters[0];
  if (region.day !== 'Thu') return `expected flagged region day 'Thu', got '${region.day}'`;
  if (!(region.bbox.x0 <= 150 && region.bbox.x1 >= 300)) return `flagged bbox doesn't cover the cell's words: ${JSON.stringify(region.bbox)}`;
  return true;
});

await check('2. A confidently-recognized cell is NOT flagged', () => {
  const mod = createSandbox();
  const ocrData = {
    words: [
      { text: 'Thursday', bbox: { x0: 20, y0: 100, x1: 90, y1: 130 }, confidence: 95 },
      { text: '10:00 - 11:00', bbox: { x0: 150, y0: 30, x1: 250, y1: 60 }, confidence: 95 },
      { text: 'Deep', bbox: { x0: 150, y0: 100, x1: 190, y1: 120 }, confidence: 90 },
      { text: 'Learning', bbox: { x0: 195, y0: 100, x1: 260, y1: 120 }, confidence: 90 },
      { text: 'Prof.', bbox: { x0: 150, y0: 125, x1: 180, y1: 140 }, confidence: 90 },
      { text: 'Verma', bbox: { x0: 185, y0: 125, x1: 235, y1: 140 }, confidence: 90 }
    ]
  };
  const res = mod.reconstructTimetable2DGrid(ocrData, []);
  if (!res.lowConfidenceClusters || res.lowConfidenceClusters.length !== 0) {
    return `expected no flagged clusters, got ${JSON.stringify(res.lowConfidenceClusters)}`;
  }
  return true;
});

await check('3. Orchestration: a flagged cell region is retried and the recovered, confident text replaces the garbled one', async () => {
  const mod = createSandbox();
  let recognizeCalls = 0;
  const paramCalls = [];
  globalThis.Tesseract = {
    createWorker: async () => ({
      setParameters: async (p) => { paramCalls.push(p); },
      recognize: async () => {
        recognizeCalls++;
        if (recognizeCalls === 1) {
          // First pass: clean day + 2 valid time-range tokens (so Stage
          // A's header retry does NOT trigger -- isolates this test to
          // the new Stage C body-cell retry), plus one badly garbled,
          // low-confidence body cell.
          return {
            data: {
              words: [
                w('Mon', 20, 100, 60, 130, 95),
                w('10:00 - 11:00', 150, 30, 280, 60, 95),
                w('11:00 - 12:00', 300, 30, 430, 60, 95),
                w('Pashilii', 300, 100, 350, 120, 20), w('Roce', 355, 100, 390, 120, 15),
                w('SDJ', 393, 100, 415, 120, 10), w('ss', 418, 100, 435, 120, 25)
              ],
              text: 'Mon 10:00 - 11:00 11:00 - 12:00 Pashilii Roce SDJ ss'
            }
          };
        }
        // Second pass: targeted cell-region retry. Coordinates are in
        // the crop's own upscaled space; reOcrCellRegion remaps them back
        // to roughly (310,100)-(420,120) in full-image space, landing in
        // the same time column as the words being replaced.
        return {
          data: {
            words: [
              { text: 'Web', bbox: { x0: 32, y0: 12, x1: 132, y1: 52 }, confidence: 92 },
              { text: 'Development', bbox: { x0: 142, y0: 12, x1: 252, y1: 52 }, confidence: 90 }
            ],
            text: 'Web Development'
          }
        };
      },
      terminate: async () => {}
    })
  };
  const result = await mod.extractTimetableFromImage('ZmFrZQ==', 'image/png');

  if (recognizeCalls !== 2) return `expected exactly 2 recognize() calls (1 first pass + 1 cell retry), got ${recognizeCalls}`;
  if (JSON.stringify(paramCalls) !== JSON.stringify([{ tessedit_pageseg_mode: '6' }, { tessedit_pageseg_mode: '6' }])) {
    return `expected PSM set to 6 then reset to Tesseract.js's default (6), got ${JSON.stringify(paramCalls)}`;
  }
  const row = (result.schedule || []).find(r => r.subject === 'Web Development');
  if (!row) return `expected a recovered 'Web Development' row, got subjects: ${JSON.stringify((result.schedule || []).map(r => r.subject))}`;
  return true;
});

await check('4. Orchestration: a crop retry failure degrades safely (no crash, first-pass result kept)', async () => {
  const mod = createSandbox();
  let recognizeCalls = 0;
  const paramCalls = [];
  globalThis.Tesseract = {
    createWorker: async () => ({
      setParameters: async (p) => { paramCalls.push(p); },
      recognize: async () => {
        recognizeCalls++;
        if (recognizeCalls === 1) {
          return {
            data: {
              words: [
                w('Mon', 20, 100, 60, 130, 95),
                w('10:00 - 11:00', 150, 30, 280, 60, 95),
                w('11:00 - 12:00', 300, 30, 430, 60, 95),
                w('Pashilii', 300, 100, 350, 120, 20), w('Roce', 355, 100, 390, 120, 15)
              ],
              text: 'Mon 10:00 - 11:00 11:00 - 12:00 Pashilii Roce'
            }
          };
        }
        throw new Error('simulated cell-region crop OCR failure');
      },
      terminate: async () => {}
    })
  };
  const result = await mod.extractTimetableFromImage('ZmFrZQ==', 'image/png');
  if (recognizeCalls !== 2) return `expected the retry to still be attempted, got ${recognizeCalls} recognize() calls`;
  if (!result || typeof result.schedule === 'undefined') return `expected a graceful result object, got ${JSON.stringify(result)}`;
  return true;
});

await check('5. Orchestration: a retry that would produce fewer rows is rejected, original result kept', async () => {
  const mod = createSandbox();
  let recognizeCalls = 0;
  globalThis.Tesseract = {
    createWorker: async () => ({
      setParameters: async () => {},
      recognize: async () => {
        recognizeCalls++;
        if (recognizeCalls === 1) {
          return {
            data: {
              words: [
                w('Mon', 20, 100, 60, 130, 95),
                w('10:00 - 11:00', 150, 30, 280, 60, 95),
                w('11:00 - 12:00', 450, 30, 580, 60, 95),
                // Clean cell in column 1 (kept as-is throughout)
                w('Database', 160, 100, 220, 120, 90), w('Systems', 225, 100, 280, 120, 90),
                // Garbled, low-confidence cell in column 2, well separated
                // from column 1 so they cluster independently (flagged for retry)
                w('Pashilii', 450, 100, 500, 120, 20), w('Roce', 505, 100, 540, 120, 15),
                w('SDJ', 543, 100, 565, 120, 10), w('ss', 568, 100, 585, 120, 25)
              ],
              text: 'Mon 10:00 - 11:00 11:00 - 12:00 Database Systems Pashilii Roce SDJ ss'
            }
          };
        }
        // Retry recovers a word that lands far outside every time column,
        // so it fails span computation and the row is dropped entirely --
        // a strictly worse outcome than keeping the original garbled row.
        return {
          data: {
            words: [{ text: 'Stray', bbox: { x0: 4000, y0: 4000, x1: 4100, y1: 4040 }, confidence: 92 }],
            text: 'Stray'
          }
        };
      },
      terminate: async () => {}
    })
  };
  const result = await mod.extractTimetableFromImage('ZmFrZQ==', 'image/png');
  if (!result.schedule || result.schedule.length !== 2) {
    return `expected the original 2-row result to be kept (retry rejected as worse), got ${result.schedule?.length}: ${JSON.stringify(result.schedule?.map(r => r.subject))}`;
  }
  return true;
});

// First pass with one garbled, low-confidence cell (triggers the Stage C
// cell retry) and a result too small to pass the confidence gate, so the
// pipeline goes on to the vision AI. Used by 6 and 7.
function visionFirstPass() {
  return {
    data: {
      words: [
        w('Mon', 20, 100, 60, 130, 95),
        w('10:00 - 11:00', 150, 30, 280, 60, 95),
        w('11:00 - 12:00', 300, 30, 430, 60, 95),
        w('Pashilii', 300, 100, 350, 120, 20), w('Roce', 355, 100, 390, 120, 15),
        w('SDJ', 393, 100, 415, 120, 10), w('ss', 418, 100, 435, 120, 25)
      ],
      text: 'Mon 10:00 - 11:00 11:00 - 12:00 Pashilii Roce SDJ ss'
    }
  };
}

await check('6. Vision AI starts while the on-device retries still run, with the same prompt, and its answer is used', async () => {
  const mod = createSandbox();
  globalThis.CAMPUS_OS_AI_PROXY = 'https://proxy.test';
  let markVisionStarted;
  const visionStarted = new Promise(r => { markVisionStarted = r; });
  let stageCSawVision = null;
  let promptSeen = '';
  let recognizeCalls = 0;
  mod.AIService.extractStructuredFromImage = async (b64, mime, prompt, onStep) => {
    promptSeen = prompt;
    markVisionStarted();
    onStep('Gemini');
    return {
      periods: [{ n: 1, start: '10:00 AM', end: '11:00 AM' }, { n: 2, start: '11:00 AM', end: '12:00 PM' }],
      schedule: [{ day: 'Mon', periods: [2], entries: [{ subject: 'Deep Learning', code: 'DL', teacher: '', room: '', batch: '', type: 'lecture', isUncertain: false }] }]
    };
  };
  mod.AIService.generateContentFromText = async () => { throw new Error('text repair must not run when vision answered'); };
  globalThis.Tesseract = {
    createWorker: async () => ({
      setParameters: async () => {},
      recognize: async () => {
        recognizeCalls++;
        if (recognizeCalls === 1) return visionFirstPass();
        // Stage C cell retry: waits (up to 2 s) for the vision call. Before
        // this change the vision call only started after Stage C finished.
        stageCSawVision = await Promise.race([
          visionStarted.then(() => true),
          new Promise(r => setTimeout(() => r(false), 2000))
        ]);
        return { data: { words: [], text: '' } };
      },
      terminate: async () => {}
    })
  };
  try {
    const result = await mod.extractTimetableFromImage('ZmFrZQ==', 'image/png', 'online');
    if (recognizeCalls < 2) return `expected the Stage C retry to run, got ${recognizeCalls} recognize() calls`;
    if (stageCSawVision !== true) return 'expected the vision call to start before the Stage C retry finished';
    if (!promptSeen.includes('Rough OCR text') || !promptSeen.includes('Pashilii Roce SDJ ss')) return 'expected the first-pass OCR text in the vision prompt, as before';
    if (result.confidence !== 88) return `expected the vision answer (confidence 88), got ${result.confidence}`;
    const row = (result.schedule || []).find(r => r.subject === 'Deep Learning');
    if (!row || row.day !== 'Mon' || row.time !== '11:00' || row.end !== '12:00') return `expected Deep Learning Mon 11:00-12:00, got ${JSON.stringify(result.schedule)}`;
    if (result.needsReview) return `a Gemini read must not ask to check every row, got needsReview ${result.needsReview}`;
    return true;
  } finally {
    delete globalThis.CAMPUS_OS_AI_PROXY;
  }
});

await check('7. A vision failure during the on-device retries is not an unhandled error and still falls back to text repair', async () => {
  const mod = createSandbox();
  globalThis.CAMPUS_OS_AI_PROXY = 'https://proxy.test';
  let unhandled = null;
  const onUnhandled = (e) => { unhandled = e; };
  process.on('unhandledRejection', onUnhandled);
  let textRepairCalled = false;
  let recognizeCalls = 0;
  mod.AIService.extractStructuredFromImage = async () => { throw new Error('every vision provider failed'); };
  mod.AIService.generateContentFromText = async () => { textRepairCalled = true; return { schedule: [] }; };
  globalThis.Tesseract = {
    createWorker: async () => ({
      setParameters: async () => {},
      recognize: async () => {
        recognizeCalls++;
        if (recognizeCalls === 1) return visionFirstPass();
        // Let the rejected vision promise settle while Stage C is still running.
        await new Promise(r => setTimeout(r, 50));
        return { data: { words: [], text: '' } };
      },
      terminate: async () => {}
    })
  };
  try {
    const result = await mod.extractTimetableFromImage('ZmFrZQ==', 'image/png', 'online');
    await new Promise(r => setTimeout(r, 20));
    if (unhandled) return `unhandled rejection: ${unhandled.message || unhandled}`;
    if (!textRepairCalled) return 'expected the text-only repair to run after the vision failure, as before';
    if (!result.needsReview) return `expected the on-device result flagged needsReview, got ${JSON.stringify(result)}`;
    return true;
  } finally {
    process.off('unhandledRejection', onUnhandled);
    delete globalThis.CAMPUS_OS_AI_PROXY;
  }
});

// Three clean day rows x two clean time columns = 6 rows on 3 days, enough to
// pass the phone's own confidence gate. `second` moves the second column.
function confidentFirstPass(second = '11:00 - 12:00') {
  const words = [w('10:00 - 11:00', 150, 30, 280, 60, 95), w(second, 450, 30, 580, 60, 95)];
  [['Mon', 100, 'Database', 'Systems', 'Operating', 'Systems'],
   ['Tue', 200, 'Computer', 'Networks', 'Machine', 'Learning'],
   ['Wed', 300, 'Data', 'Structures', 'Software', 'Engineering']].forEach(([d, y, a1, a2, b1, b2]) => {
    words.push(w(d, 20, y, 60, y + 30, 95),
      w(a1, 160, y, 220, y + 20, 92), w(a2, 225, y, 280, y + 20, 92),
      w(b1, 460, y, 520, y + 20, 92), w(b2, 525, y, 585, y + 20, 92));
  });
  return { data: { words, text: words.map(x => x.text).join(' ') } };
}

// Runs one scan with a faked phone read (`recognize`, a function or one fixed
// answer) and a faked online reader. `vision`: { by, schedule } or null (every
// provider failed); `text`: what the text-only repair returns.
async function scan({ recognize, vision = null, text = [], mode = 'online', offline = false }) {
  const mod = createSandbox();
  const sent = { vision: 0, text: 0 };
  let reads = 0;
  globalThis.CAMPUS_OS_AI_PROXY = 'https://proxy.test';
  const nav = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  Object.defineProperty(globalThis, 'navigator', { value: { onLine: !offline }, configurable: true, writable: true });
  mod.AIService.extractStructuredFromImage = async (b64, mime, prompt, onStep) => {
    sent.vision++;
    if (!vision) throw new Error('every vision provider failed');
    onStep(vision.by);
    return { schedule: vision.schedule, periods: vision.periods };
  };
  mod.AIService.generateContentFromText = async () => { sent.text++; return { schedule: text }; };
  globalThis.Tesseract = {
    createWorker: async () => ({
      setParameters: async () => {},
      recognize: async () => { reads++; return typeof recognize === 'function' ? recognize(reads) : recognize; },
      terminate: async () => {}
    })
  };
  try {
    const result = await mod.extractTimetableFromImage('ZmFrZQ==', 'image/png', mode);
    return { result, sent, reads, names: (result.schedule || []).map(r => `${r.day} ${r.time} ${r.subject}`) };
  } finally {
    delete globalThis.CAMPUS_OS_AI_PROXY;
    if (nav) Object.defineProperty(globalThis, 'navigator', nav); else delete globalThis.navigator;
  }
}
const ONLINE_ROW = { day: 'Thu', time: '14:00', end: '15:00', subject: 'Deep Learning', type: 'lecture' };
const isOnlineRow = (names) => names.length === 1 && names[0] === 'Thu 14:00 Deep Learning';

// Replaces "already confident sends no AI request" (2026-12-25): a confident
// phone read of a clear timetable was half missing with wrong times, so the
// phone no longer decides whether Read online reads online.
await check('8. Read online asks the online reader even when the phone read looks confident, and uses Gemini\'s answer', async () => {
  const { result, sent, names } = await scan({ recognize: confidentFirstPass(), vision: { by: 'Gemini', schedule: [ONLINE_ROW] } });
  if (sent.vision !== 1) return `expected exactly one online read, got ${sent.vision}`;
  if (!isOnlineRow(names)) return `expected the online answer, got ${JSON.stringify(names)}`;
  if (result.needsReview) return `a Gemini read must not ask to check every row, got ${result.needsReview}`;
  return true;
});

await check('9. A timetable read by a backup AI (not Gemini) asks the student to check every row', async () => {
  const results = [];
  for (const provider of ['Groq', 'Workers AI', 'OpenRouter']) {
    const mod = createSandbox();
    globalThis.CAMPUS_OS_AI_PROXY = 'https://proxy.test';
    mod.AIService.extractStructuredFromImage = async (b64, mime, prompt, onStep) => {
      onStep(provider);
      return { schedule: [{ day: 'Mon', time: '10:00', end: '11:00', subject: 'Deep Learning', type: 'lecture' }] };
    };
    let firstPass = true;
    globalThis.Tesseract = {
      createWorker: async () => ({
        setParameters: async () => {},
        recognize: async () => (firstPass ? (firstPass = false, visionFirstPass()) : { data: { words: [], text: '' } }),
        terminate: async () => {}
      })
    };
    try {
      const result = await mod.extractTimetableFromImage('ZmFrZQ==', 'image/png', 'online');
      if (result.confidence !== 88) return `${provider}: expected the vision answer, got confidence ${result.confidence}`;
      results.push(`${provider}=${result.needsReview}`);
    } finally {
      delete globalThis.CAMPUS_OS_AI_PROXY;
    }
  }
  return results.every(r => r.endsWith('=backup-ai')) ? true : results.join(', ');
});

await check('10. A backup AI answered: a good phone read is used instead, and every row still needs a check', async () => {
  const { result, sent, names } = await scan({ recognize: confidentFirstPass(), vision: { by: 'Groq', schedule: [ONLINE_ROW] } });
  if (sent.vision !== 1) return `expected one online read, got ${sent.vision}`;
  if (names.length !== 6 || !names.includes('Mon 10:00 Database Systems')) return `expected the six phone rows, got ${JSON.stringify(names)}`;
  return result.needsReview === true ? true : `expected needsReview true, got ${result.needsReview}`;
});

await check('11. A backup AI answered and the phone read has two classes at once: the backup is used, and every row needs a check', async () => {
  const { result, names } = await scan({ recognize: confidentFirstPass('10:30 - 11:30'), vision: { by: 'Groq', schedule: [ONLINE_ROW] } });
  if (!isOnlineRow(names)) return `expected the backup answer, got ${JSON.stringify(names)}`;
  return result.needsReview === 'backup-ai' ? true : `expected needsReview 'backup-ai', got ${result.needsReview}`;
});

await check('12. Nothing answered online: a good phone read is used and every row needs a check', async () => {
  const { result, sent, names } = await scan({ recognize: confidentFirstPass(), text: [ONLINE_ROW] });
  if (sent.vision !== 1) return `expected the online reader to be asked, got ${sent.vision}`;
  if (names.length !== 6) return `expected the six phone rows, got ${JSON.stringify(names)}`;
  return result.needsReview === true ? true : `expected needsReview true, got ${result.needsReview}`;
});

await check('13. Nothing answered online and the phone read is poor: rows repaired from its text ask for a check of every row', async () => {
  const { result, sent, names } = await scan({ recognize: (n) => (n === 1 ? visionFirstPass() : { data: { words: [], text: '' } }), text: [ONLINE_ROW] });
  if (sent.text !== 1) return `expected one text repair, got ${sent.text}`;
  if (!isOnlineRow(names)) return `expected the repaired rows, got ${JSON.stringify(names)}`;
  return result.needsReview ? true : 'expected needsReview, got none';
});

await check('14. Offline: Read online sends nothing, uses the phone read and asks to check every row', async () => {
  const { result, sent, names } = await scan({ recognize: confidentFirstPass(), vision: { by: 'Gemini', schedule: [ONLINE_ROW] }, offline: true });
  if (sent.vision || sent.text) return `expected nothing sent, got ${JSON.stringify(sent)}`;
  if (names.length !== 6) return `expected the six phone rows, got ${JSON.stringify(names)}`;
  return result.needsReview === true ? true : `expected needsReview true, got ${result.needsReview}`;
});

await check('15. Read on this phone sends nothing, for a good read and a poor one', async () => {
  for (const [name, recognize] of [['good', confidentFirstPass()], ['poor', (n) => (n === 1 ? visionFirstPass() : { data: { words: [], text: '' } })]]) {
    const { result, sent } = await scan({ recognize, vision: { by: 'Gemini', schedule: [ONLINE_ROW] }, text: [ONLINE_ROW], mode: 'device' });
    if (sent.vision || sent.text) return `${name} read: expected nothing sent, got ${JSON.stringify(sent)}`;
    if (result.needsReview !== 'device') return `${name} read: expected needsReview 'device', got ${result.needsReview}`;
  }
  return true;
});

await check('16. Once Gemini has answered, the phone stops re-reading unclear cells', async () => {
  // Two unclear cells: the answer arrives while the first is being re-read.
  const first = visionFirstPass();
  first.data.words.push(w('Tue', 20, 200, 60, 230, 95), w('Qwrt', 300, 200, 350, 220, 20), w('Zxcv', 355, 200, 390, 220, 15));
  const { reads, names } = await scan({
    recognize: async (n) => {
      if (n === 1) return first;
      await new Promise(r => setTimeout(r, 50));
      return { data: { words: [], text: '' } };
    },
    vision: { by: 'Gemini', schedule: [ONLINE_ROW] }
  });
  if (!isOnlineRow(names)) return `expected the online answer, got ${JSON.stringify(names)}`;
  return reads === 2 ? true : `expected the first pass and one cell, got ${reads} reads`;
});

// A 4-day x 2-period table drawn as pixels: the lines findRuledCells needs and
// a block of ink per cell. The cells are read in the order they are drawn.
function drawnTable(lines = 5) {
  const W = 1600, H = 1174, px = new Uint8ClampedArray(W * H * 4).fill(255);
  const dark = (x0, y0, x1, y1) => { for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const i = (y * W + x) * 4; px[i] = px[i + 1] = px[i + 2] = 0; } };
  const xs = [100, 400, 900, 1400], tall = 750 / lines, ys = Array.from({ length: lines + 1 }, (_, i) => Math.round(100 + i * tall));
  xs.forEach(x => dark(x, 100, x + 3, 850));
  ys.forEach(y => dark(100, y, 1400, y + 3));
  for (let r = 0; r < lines; r++) for (let c = 0; c < 3; c++) dark(xs[c] + 100, ys[r] + Math.round(tall * 0.4), xs[c] + 110, ys[r] + Math.round(tall * 0.4) + 10);
  return px;
}
const DRAWN_CELLS = ['DAY', '10:00 - 11:00', '11:00 - 12:00',
  'MON', 'Database Systems', 'Operating Systems', 'TUE', 'Computer Networks', 'Machine Learning',
  'WED', 'Data Structures', 'Software Engineering', 'THU', 'Operating Systems', 'Database Systems'];

async function scanDrawnTable(opts) {
  const px = drawnTable(opts.cells ? opts.cells.length / 3 : 5);
  const create = globalThis.document.createElement;
  globalThis.document.createElement = (tag) => {
    const el = create(tag);
    if (tag !== 'canvas') return el;
    const ctx = el.getContext('2d');
    const plain = ctx.getImageData;
    ctx.getImageData = (x, y, cw, ch) => (cw === 1600 && ch === 1174 ? { data: px.slice() } : plain(x, y, cw, ch));
    el.getContext = () => ctx;
    return el;
  };
  let cell = 0, tries = 0;
  // A box read with doubt (under 80) is tried three times before the next one.
  const readBox = () => {
    const box = { words: [], text: (opts.cells || DRAWN_CELLS)[cell] || '', confidence: opts.sure ? opts.sure(cell) : 95 };
    if (box.confidence >= 80 || ++tries === 3) { cell++; tries = 0; }
    return { data: box };
  };
  try {
    return await scan({
      ...opts,
      // The whole page reads badly; a cell on its own reads well.
      recognize: (n) => (opts.onRead?.(n), n === 1 ? { data: { words: opts.firstWords || [], text: '' } } : readBox())
    });
  } finally {
    globalThis.document.createElement = create;
  }
}

await check('17. Nothing answered online: the phone falls back to reading the table by its lines, as Read on this phone does', async () => {
  const phone = await scanDrawnTable({ mode: 'device' });
  if (phone.names.length !== 8) return `the drawn table should give 8 classes on this phone, got ${JSON.stringify(phone.names)}`;
  for (const offline of [false, true]) {
    const { result, names } = await scanDrawnTable({ offline });
    if (JSON.stringify(names) !== JSON.stringify(phone.names)) return `${offline ? 'offline' : 'online reader down'}: expected the same 8 classes, got ${JSON.stringify(names)}`;
    if (result.needsReview !== true) return `expected needsReview true, got ${result.needsReview}`;
  }
  return true;
});

await check('18. Offline, a phone read with two classes at once loses to the table read by its lines', async () => {
  const { names } = await scanDrawnTable({ offline: true, firstWords: confidentFirstPass('10:30 - 11:30').data.words });
  return names.length === 8 && names.includes('Thu 10:00 Operating Systems') ? true : `expected the 8 classes read by the lines, got ${JSON.stringify(names)}`;
});

await check('19. Gemini read it but the table lines could not check the times: the review says so; with no table lines it does not', async () => {
  // Three class columns in the answer, two in the drawn table.
  const vision = { by: 'Gemini', periods: [1, 2, 3].map(n => ({ n, start: `${n}:00 PM`, end: `${n + 1}:00 PM` })),
    schedule: ['Mon', 'Tue', 'Wed', 'Thu'].map(day => ({ day, periods: [3], entries: [{ subject: 'Deep Learning', code: 'DL' }] })) };
  const lines = await scanDrawnTable({ vision }), none = await scan({ recognize: confidentFirstPass(), vision });
  if (lines.names.length !== 4 || none.names.length !== 4) return `expected Gemini's 4 classes both times, got ${JSON.stringify([lines.names, none.names])}`;
  if (lines.result.needsReview !== 'lines') return `expected needsReview 'lines', got ${lines.result.needsReview}`;
  return none.result.needsReview ? `no ruled lines, nothing to warn about, got ${none.result.needsReview}` : true;
});

await check('20. Read on this phone: a day name and a time it could not read come from their neighbours, and those rows say Check', async () => {
  const cells = DRAWN_CELLS.map(t => (t === 'TUE' ? 'T%' : t === '11:00 - 12:00' ? '1l:OO' : t));
  const { result, sent, names } = await scanDrawnTable({ mode: 'device', cells });
  if (sent.vision || sent.text) return `nothing may be sent, got ${JSON.stringify(sent)}`;
  if (names.length !== 8 || !names.includes('Tue 10:00 Computer Networks') || !names.includes('Wed 11:00 Software Engineering')) return `expected all 8 classes, got ${JSON.stringify(names)}`;
  const wrong = result.schedule.filter(r => r.isUncertain !== (r.day === 'Tue' || r.time === '11:00'));
  if (wrong.length) return `only Tuesday and the 11:00 classes were worked out, got ${JSON.stringify(result.schedule.map(r => [r.day, r.time, r.isUncertain]))}`;
  return result.needsReview === 'device' && !result.schedule.some(r => 'filled' in r) ? true : `got ${JSON.stringify(result)}`;
});

await check('21. Read on this phone: a first read with two classes at once also loses to the table read by its lines', async () => {
  const { names, sent } = await scanDrawnTable({ mode: 'device', firstWords: confidentFirstPass('10:30 - 11:30').data.words });
  if (sent.vision || sent.text) return `nothing may be sent, got ${JSON.stringify(sent)}`;
  return names.length === 8 && names.includes('Thu 10:00 Operating Systems') ? true : `expected the 8 classes read by the lines, got ${JSON.stringify(names)}`;
});

// The first days of the clear first read: too little to pass the phone's own check.
const firstDays = (days, second) => confidentFirstPass(second).data.words.filter(x => x.bbox.y0 < 100 * (days + 1));
// The drawn table with only some boxes readable (the rest come back empty).
const onlyCells = (...keep) => DRAWN_CELLS.map((t, i) => (i < 3 || i % 3 === 0 || keep.includes(i) ? t : ''));
const LINES_3_DAYS = onlyCells(4, 7, 10), LINES_2_DAYS = onlyCells(4, 5, 7, 8);
const FROM_LINES = ['Mon 10:00 Database Systems', 'Tue 10:00 Computer Networks', 'Wed 10:00 Data Structures'];
const same = (names, want) => JSON.stringify([...names].sort()) === JSON.stringify([...want].sort());
const allCheck = (result) => result.schedule.every(r => r.isUncertain) && !result.schedule.some(r => 'filled' in r);

await check('22. Neither read is good: the lines read is used when the first read only looks surer because its classes clash, and every row says Check', async () => {
  const { result, names, sent } = await scanDrawnTable({ mode: 'device', cells: LINES_3_DAYS, firstWords: firstDays(2, '10:30 - 11:30') });
  if (sent.vision || sent.text) return `nothing may be sent, got ${JSON.stringify(sent)}`;
  if (!same(names, FROM_LINES)) return `expected the three classes read by the lines, got ${JSON.stringify(names)}`;
  return allCheck(result) && result.needsReview === 'device' ? true : `every row should say Check, got ${JSON.stringify(result)}`;
});

await check('23. Neither read is good and the lines cover two days only: the first read stays, and every row says Check', async () => {
  // Room numbers with no subject on Wednesday do not make it a day with classes.
  for (const cells of [LINES_2_DAYS, LINES_2_DAYS.map((t, i) => (i === 10 ? 'W101 A107' : t))]) {
    const { result, names } = await scanDrawnTable({ mode: 'device', cells, firstWords: firstDays(1) });
    if (!same(names, ['Mon 10:00 Database Systems', 'Mon 11:00 Operating Systems'])) return `expected the first read's two classes, got ${JSON.stringify(names)}`;
    if (!allCheck(result)) return `every row should say Check, got ${JSON.stringify(result.schedule)}`;
  }
  return true;
});

await check('24. Neither read is good and the first has more classes that do not clash: it stays, and every row says Check', async () => {
  const { result, names } = await scanDrawnTable({ mode: 'device', cells: LINES_3_DAYS, firstWords: firstDays(2) });
  if (names.length !== 4 || !names.includes('Tue 11:00 Machine Learning')) return `expected the first read's four classes, got ${JSON.stringify(names)}`;
  return allCheck(result) ? true : `every row should say Check, got ${JSON.stringify(result.schedule)}`;
});

await check('25. A good read is not marked: neither the first read nor the lines read', async () => {
  const first = await scan({ mode: 'device', recognize: confidentFirstPass() }), lines = await scanDrawnTable({ mode: 'device' });
  if (first.names.length !== 6 || lines.names.length !== 8) return `expected 6 and 8 classes, got ${JSON.stringify([first.names, lines.names])}`;
  const marked = [...first.result.schedule, ...lines.result.schedule].filter(r => r.isUncertain);
  return marked.length ? `no row should say Check, got ${JSON.stringify(marked)}` : true;
});

await check('26. Read online: a poor phone read never goes before a backup AI, and is what is left when nothing answers', async () => {
  const poor = { cells: LINES_3_DAYS, firstWords: firstDays(2, '10:30 - 11:30') };
  const backup = await scanDrawnTable({ ...poor, vision: { by: 'Groq', schedule: [ONLINE_ROW] } });
  if (!isOnlineRow(backup.names) || backup.result.needsReview !== 'backup-ai') return `expected the backup answer, got ${JSON.stringify([backup.names, backup.result.needsReview])}`;
  for (const offline of [false, true]) {
    const { result, names } = await scanDrawnTable({ ...poor, offline });
    if (!same(names, FROM_LINES)) return `${offline ? 'offline' : 'no answer'}: expected the lines read, got ${JSON.stringify(names)}`;
    if (!allCheck(result) || result.needsReview !== true) return `${offline ? 'offline' : 'no answer'}: every row should say Check, got ${JSON.stringify(result)}`;
  }
  return true;
});

await check('27. Cancel while the table is read box by box: no more boxes are read', async () => {
  const find = globalThis.document.getElementById;
  let reads = 0;
  globalThis.document.getElementById = (id) => (id === 'tt-loading-backdrop' && reads >= 4 ? null : find(id));
  try {
    const scanned = await scanDrawnTable({ mode: 'device', onRead: (n) => { reads = n; } });
    return scanned.reads === 4 ? true : `expected the read to stop after 4, got ${scanned.reads}`;
  } finally {
    globalThis.document.getElementById = find;
  }
});

// ── Why a poor read came out poor (phoneReadProblem, tests/verify_unread_photo.mjs) ──
// A soft photo: only the first class of each day is read with little doubt.
const SOFT = (cell) => (cell % 3 === 1 && cell > 3 ? 95 : 40);
await check('28. Read on this phone: a table it was mostly unsure of says so, and the few rows are not offered', async () => {
  const { result, sent } = await scanDrawnTable({ mode: 'device', cells: LINES_2_DAYS, sure: () => 40, firstWords: firstDays(1) });
  if (sent.vision || sent.text) return `nothing may be sent, got ${JSON.stringify(sent)}`;
  return result.problem === 'unreadable' && result.schedule.length === 0 && result.needsReview === 'device' ? true : `got ${JSON.stringify(result)}`;
});

await check('29. A soft photo that still gave most of a week offers its rows, every one marked Check', async () => {
  const { result, names } = await scanDrawnTable({ mode: 'device', sure: SOFT });
  return result.problem === 'unreadable' && names.length === 8 && allCheck(result) ? true : `got ${JSON.stringify(result)}`;
});

await check('30. Days across the top: says so, and offers no rows, because they were read the wrong way round', async () => {
  const cells = ['MONDAY', 'TUESDAY', 'WEDNESDAY', ...Array.from({ length: 12 }, (_, i) => ['Maths', 'Physics', 'Optics'][i % 3])];
  const { result } = await scanDrawnTable({ mode: 'device', cells, firstWords: confidentFirstPass('10:30 - 11:30').data.words });
  return result.problem === 'across' && result.schedule.length === 0 ? true : `got ${JSON.stringify(result)}`;
});

await check('31. Two class tables on one page: says so even when the reader was sure of every box, and offers no mix of both', async () => {
  const table = (a, b) => ['DAY', '10:00 - 11:00', '11:00 - 12:00', ...['MON', 'TUE', 'WED', 'THU'].flatMap(d => [d, a, b])];
  const { result } = await scanDrawnTable({ mode: 'device', cells: [...table('Algebra', 'Optics'), ...table('Ceramics', 'Robotics')] });
  return result.problem === 'shared' && result.schedule.length === 0 ? true : `got ${JSON.stringify(result)}`;
});

await check('32. A good read has no problem, from the first read or from the lines, also with a day name or time worked out', async () => {
  const first = await scan({ mode: 'device', recognize: confidentFirstPass() }), lines = await scanDrawnTable({ mode: 'device' });
  const worked = await scanDrawnTable({ mode: 'device', cells: DRAWN_CELLS.map(t => (t === 'TUE' ? 'T%' : t)) });
  const all = [first, lines, worked].map(r => [r.result.problem, r.names.length]);
  return JSON.stringify(all) === '[["",6],["",8],["",8]]' ? true : `got ${JSON.stringify(all)}`;
});

await check('33. A first read that was sure but has two classes at once is not called blurry when only the boxes read badly', async () => {
  const { result, names } = await scanDrawnTable({ mode: 'device', sure: () => 40, firstWords: confidentFirstPass('10:30 - 11:30').data.words });
  return result.problem === '' && names.length === 6 ? true : `got ${JSON.stringify([result.problem, names])}`;
});

await check('35. No table lines found: a garbled week is unreadable, a clear one and a short one are not', async () => {
  // Four columns, so a garbled page still has six rows with a name in them.
  const times = ['10:00 - 11:00', '11:00 - 12:00', '13:00 - 14:00', '14:00 - 15:00'], names = ['Database', 'Networks', 'Learning', 'Structures'];
  const page = (days, garbled) => {
    const words = times.map((t, c) => w(t, 150 + c * 300, 30, 280 + c * 300, 60, 95));
    ['Mon', 'Tue', 'Wed'].slice(0, days).forEach((d, r) => {
      const y = 100 * (r + 1);
      words.push(w(d, 20, y, 60, y + 30, 95));
      names.forEach((n, c) => words.push(w(garbled && c % 2 ? 'B212A' : n, 160 + c * 300, y, 270 + c * 300, y + 20, 92)));
    });
    return scan({ mode: 'device', recognize: async n => ({ data: { words: n === 1 ? words : [], text: '' } }) });
  };
  const got = [];
  for (const args of [[3, true], [3, false], [1, false]]) { const r = await page(...args); got.push([r.result.problem, r.names.length]); }
  return JSON.stringify(got) === '[["unreadable",12],["",12],["",4]]' ? true : `got ${JSON.stringify(got)}`;
});

await check('34. Read online never blames the photo: when nothing answers, the phone\'s rows are shown as before', async () => {
  for (const offline of [false, true]) {
    const { result, names } = await scanDrawnTable({ offline, sure: SOFT });
    if ('problem' in result || names.length !== 8 || result.needsReview !== true) return `${offline ? 'offline' : 'no answer'}: got ${JSON.stringify(result)}`;
  }
  return true;
});

console.log('\n========================================');
console.log(`TOTAL SCENARIOS CHECKED: ${total}`);
console.log(`PASSED: ${passed}`);
console.log(`FAILED: ${errors.length}`);
console.log('========================================');

if (errors.length > 0) {
  process.exit(1);
} else {
  console.log('🏆 ALL BODY-TEXT RETRY TESTS PASSED! 🚀\n');
}

}

main();
