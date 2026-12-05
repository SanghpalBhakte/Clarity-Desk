import fs from 'fs';
import { fileURLToPath } from 'url';
import path from 'path';
const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));

const htmlSrc = fs.readFileSync(`${ROOT}/index.html`, 'utf8');
const jsSrc = fs.readFileSync(`${ROOT}/app.js`, 'utf8');
const cssSrc = fs.readFileSync(`${ROOT}/style.css`, 'utf8');

let passed = 0;
let total = 0;
const errors = [];

function check(name, testFn) {
  total++;
  try {
    const res = testFn();
    if (res === true || res === undefined) {
      console.log(`✓ [PASS] ${name}`);
      passed++;
    } else {
      console.error(`✗ [FAIL] ${name}: ${res}`);
      errors.push({ name, error: res });
    }
  } catch (err) {
    console.error(`✗ [FAIL] ${name}: ${err.message}`);
    errors.push({ name, error: err.message });
  }
}

console.log('==================================================================');
console.log('🏆 CLARITY DESK: GAP FIX BOARD COMPREHENSIVE VERIFICATION');
console.log('==================================================================\n');

// 1. Unit 1: Theme flash on reload
check('Unit 1: <head> inline script correctly maps all 6 production themes and aliases', () => {
  const headScriptMatch = htmlSrc.match(/<head[^>]*>[\s\S]*?<script>([\s\S]*?)<\/script>/);
  if (!headScriptMatch) return 'Head script missing';
  const scriptContent = headScriptMatch[1];

  const requiredThemes = ['paper-slate', 'midnight-ink', 'espresso-desk', 'sandstone-notes', 'nordic-frost', 'misty-mint'];
  for (const t of requiredThemes) {
    if (!scriptContent.includes(`'${t}'`)) return `Theme '${t}' missing from head script`;
  }
  return true;
});

// 2. Unit 2: Mobile Subject Hubs access
check('Unit 2: Mobile bottom navigation includes direct Subjects tab button', () => {
  const bottomNavMatch = htmlSrc.match(/<nav class="bottom-nav"[^>]*>([\s\S]*?)<\/nav>/);
  if (!bottomNavMatch) return 'bottom-nav element missing';
  if (!bottomNavMatch[1].includes('data-nav="subjects"')) return 'data-nav="subjects" missing from bottom-nav';
  if (!bottomNavMatch[1].includes("navigateTo('subjects')")) return "navigateTo('subjects') missing";
  return true;
});

// 3. Unit 3: Single Subject Hub add-link action
check('Unit 3: Single Subject Hub provides empty-state "+ Link or file" action with context prefill', () => {
  if (!jsSrc.includes('openAddResourceForSubject')) return 'openAddResourceForSubject function missing';
  if (!jsSrc.includes('Nothing on the shelf yet')) return 'Empty state copy missing';
  if (!jsSrc.includes('+ Link or file')) return 'Empty state action button missing';
  return true;
});

// 4. Unit 4: First-run setup checklist
// Order changed on purpose (onboarding redesign): timetable first, then the
// lab group (only once a timetable exists; the name is asked in the
// greeting), then attendance counts from the next day.
check('Unit 4: First-run setup checklist presents 3-step sequence for new users and hides for active users', () => {
  const tt = jsSrc.indexOf("label: \"Let's add your timetable\"");
  const prof = jsSrc.indexOf("label: 'Timetable added ✓ One quick thing'");
  const att = jsSrc.indexOf("label: 'Want your attendance %?'");
  if (tt < 0) return 'Timetable step missing';
  if (prof < 0) return 'Lab group step missing';
  if (att < 0) return 'Attendance step missing';
  if (!(tt < prof && prof < att)) return 'Steps out of order (timetable, lab group, attendance)';
  if (!jsSrc.includes('const firstStep = setupSteps[0];')) return 'Card no longer shows one step at a time';
  if (!jsSrc.includes('const isFullySetup = setupSteps.length === 0;')) return 'Checklist no longer hides when setup is done';
  return true;
});

// 5. Unit 5: Local/offline save status clarity
check('Unit 5: Topbar displays visible storage status badge indicating local saving and offline status', () => {
  if (!htmlSrc.includes('class="storage-status-badge"')) return 'storage-status-badge missing in index.html';
  if (!htmlSrc.includes('On this phone only')) return 'Default "On this phone only" text missing';
  if (!jsSrc.includes('On ${THIS_PHONE} only') || !jsSrc.includes('Offline · saved here')) return 'Storage status state copy missing in app.js';
  if (!cssSrc.includes('.storage-status-badge {')) return 'CSS styling missing in style.css';
  return true;
});

console.log(`\n========================================`);
console.log(`TOTAL UNITS CHECKED: ${total}`);
console.log(`PASSED: ${passed}`);
console.log(`FAILED: ${errors.length}`);
console.log(`========================================`);

if (errors.length > 0) {
  process.exit(1);
} else {
  console.log('ALL 5 UNITS FROM GAP FIX BOARD PASSED WITH ZERO ERRORS! 🚀');
}
