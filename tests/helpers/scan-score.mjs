// How good is a timetable scan, as the student sees it in the review?
// Stricter than the kit's class-by-hour score: a room stuck in the name is "untidy",
// not right, and a wrong row that says "Ready" is counted on its own, because a wrong
// class that looks certain is worse than a missing one.
// rows: { day, time, end, subject, batches, type, status: 'Ready' | 'Check' | 'Off' }

const DAY = { Mon: 'monday', Tue: 'tuesday', Wed: 'wednesday', Thu: 'thursday', Fri: 'friday', Sat: 'saturday' };
const plain = (s) => String(s || '').toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]/g, '');
const noLab = (s) => plain(s).replace(/(lab|laboratory|tut|tutorial)$/, '');
// "ED & Workshop" loses its last word in the review's clean-up: the right class, an untidy name.
const noWorkshop = (s) => noLab(s).replace(/workshop$/, '').replace(/and$/, '');

function minutes(t) {
  const m = String(t || '').match(/^\s*(\d{1,2}):(\d{2})\s*(AM|PM)?/i);
  if (!m) return null;
  const half = (m[3] || '').toUpperCase();
  return (half ? (+m[1] % 12) + (half === 'PM' ? 12 : 0) : +m[1]) * 60 + +m[2];
}

// The app's own full names for the codes in samples 01-03, whose answer files list codes only.
const APP_NAMES = {
  DEMP: ['Digital Electronics and Microprocessors', 'Digital Electronics and Microprocessor'],
  DE: ['Digital Electronics and Microprocessors', 'Digital Electronics'],
  DS: ['Data Structures', 'Data Structure'],
  DSA: ['Data Structures and Algorithms'],
  'WEB DEV.': ['Web Development', 'Web Dev'],
  PBST: ['Probability and Statistics'],
  BMFA: ['Business Management and Financial Accounting'],
  COI: ['Constitution of India'],
  'OE-1': ['Open Elective 1'],
  'OE-2': ['Open Elective 2'],
  MDM: ['Multi Disciplinary Minor']
};

export function scoreScan(expected, rows) {
  const periods = expected.periods.filter(p => p.type === 'class')
    .map(p => ({ n: p.period, start: minutes(p.start), end: minutes(p.end) }));
  const legend = Object.fromEntries((expected.subject_legend || []).map(l => [l.abbr, l.subject]));
  const names = {};
  const classes = [];   // one per printed class: its periods, and what was found for each hour
  for (const [day, slots] of Object.entries(expected.grid)) {
    for (const slot of slots || []) {
      const at = periods.filter(p => slot.periods.includes(p.n));
      if (!at.length) continue;
      for (const e of slot.entries) {
        const code = e.subject_abbr;
        names[code] ||= [...new Set([code, legend[code], ...(APP_NAMES[code] || []), ...(expected.aliases?.[code] || [])]
          .filter(Boolean).flatMap(n => [plain(n), noLab(n)]))].filter(n => n.length > 1);
        const groups = e.batch ? [e.batch] : String(e.raw_text || '').match(/\b[A-Z][1-4]\b/g) || [];
        classes.push({ day, at, code, groups, found: at.map(() => ''), groupsRight: false });
      }
    }
  }

  const isName = (code, text) => names[code].includes(plain(text)) || names[code].includes(noLab(text));
  // Whole words only: "EM VAS" holds EM, "System" does not.
  const holdsName = (code, text) => {
    if (/workshop$/i.test(code) && noWorkshop(text) === noWorkshop(code)) return true;
    const words = String(text).split(/[^A-Za-z0-9&.-]+/).filter(Boolean);
    for (let i = 0; i < words.length; i++) {
      for (let j = i + 1; j <= Math.min(words.length, i + 7); j++) {
        if (names[code].includes(plain(words.slice(i, j).join('')))) return true;
      }
    }
    return names[code].some(n => n.length >= 8 && plain(text).includes(n));
  };

  const claims = [];
  const judge = (r) => {
    const start = minutes(r.time), end = minutes(r.end);
    const covers = periods.filter(p => Math.min(end, p.end) - Math.max(start, p.start) >= 0.5 * (p.end - p.start));
    const onGrid = covers.length > 0 && start === covers[0].start && end === covers[covers.length - 1].end;
    const here = classes.filter(c => c.day === DAY[r.day] && covers.some(p => c.at.includes(p)));
    const codes = [...new Set(here.map(c => c.code))];
    const clean = codes.filter(c => isName(c, r.subject));
    const inside = codes.filter(c => holdsName(c, r.subject));
    const sharedBox = covers.some(p => here.filter(c => c.at.includes(p)).length > 1);
    const longName = String(r.subject).split(/\s+/).length > 4;
    const timed = (code, good) => {
      if (!onGrid || !covers.every(p => here.some(c => c.code === code && c.at.includes(p)))) return 'wrong time';
      return here.some(c => c.code === code && c.at.some(p => !covers.includes(p))) ? 'too short' : good;
    };
    const verdict = clean.length ? timed(clean[0], 'right')
      : inside.length > 1 || (inside.length && sharedBox && longName && /\d/.test(String(r.subject).replace(/\([^)]*\)/g, ''))) ? 'joined'
      : inside.length ? timed(inside[0], 'untidy')
      : Object.keys(names).some(c => isName(c, r.subject) || holdsName(c, r.subject)) ? (here.length ? 'wrong class' : 'wrong time')
      : !here.length ? 'extra' : sharedBox && longName ? 'joined' : 'wrong name';
    const code = clean[0] || inside[0];
    if (code && ['right', 'untidy', 'too short', 'wrong time'].includes(verdict)) claims.push({ here: here.filter(c => c.code === code), covers, verdict, batches: r.batches || [] });
    return { ...r, verdict };
  };

  const judged = rows.filter(r => r.code !== 'REC' && !/^(recess|break|lunch)$/i.test(r.subject)).map(judge);
  // Rows take their hours: first those naming exactly a class's lab groups, then the rest.
  const sameGroups = (c, batches) => c.groups.length === batches.length && c.groups.every(g => batches.includes(g));
  for (const exact of [true, false]) {
    for (const claim of claims) {
      claim.covers = claim.covers.filter(p => {
        const c = claim.here.find(x => x.at.includes(p) && !x.found[x.at.indexOf(p)] && (!exact || sameGroups(x, claim.batches)));
        if (!c) return true;
        c.found[c.at.indexOf(p)] = claim.verdict;
        if (claim.verdict === 'right') c.groupsRight = sameGroups(c, claim.batches);
        return false;
      });
    }
  }
  const hoursOf = (v) => classes.reduce((sum, c) => sum + c.found.filter(f => f === v).length, 0);
  const count = (test) => judged.filter(test).length;
  const wrong = (r) => r.verdict !== 'right' && r.verdict !== 'untidy';
  const grouped = classes.filter(c => c.groups.length && c.found[0] === 'right');
  return {
    hours: classes.reduce((sum, c) => sum + c.at.length, 0),
    right: hoursOf('right'),
    untidy: hoursOf('untidy'),
    wrongReady: count(r => wrong(r) && r.status === 'Ready'),
    wrongMarked: count(r => wrong(r) && r.status !== 'Ready'),
    untidyReady: count(r => r.verdict === 'untidy' && r.status === 'Ready'),
    rightMarked: count(r => r.verdict === 'right' && r.status === 'Check'),
    groups: { right: grouped.filter(c => c.groupsRight).length, of: grouped.length },
    rows: judged
  };
}
