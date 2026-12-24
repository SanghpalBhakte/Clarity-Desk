// ==================================================================
// Clarity Desk: WhatsApp deadline import (pure parser, no DOM)
// ==================================================================
// Reads an exported or copied WhatsApp chat and finds exams, submissions,
// presentations and lecture changes. Everything runs on the device: the
// raw chat is never stored, uploaded or logged. Only the rows the student
// ticks in the review list become tasks (see app.js, WhatsApp import).
//
// Ported from the standalone prototype parser; the matching logic is the
// same, only split into named helpers. Tests: tests/verify_deadline_import.mjs
// ==================================================================

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const DAYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
const DAY_MS = 864e5;

// System lines and media placeholders carry no deadlines.
const EDITED = /\s*<this message was edited>/gi;
const SKIP = /(<media omitted>|this message was deleted|messages and calls are end-to-end encrypted|created group|added you|joined using this group|left$|changed the (?:subject|group)|image omitted|document omitted|null$)/i;

// Order matters: the first kind whose pattern matches wins.
const KINDS = [
  ['exam', /\b(?:exams?(?!\s+(?:forms?|fees?|registration))|tests?|unit test|ut[- ]?\d|vivas?|quiz(?:zes)?|internals?|mid[- ]?sem|end[- ]?sem|practical exam|oral)\b/i],
  ['pres', /\b(?:presentations?|ppts?|seminars?|ca[- ]?\d\b.*\b(?:present|talk))/i],
  ['lec', /\b(?:extra (?:lecture|lec|class|practical|lab)s?|(?:lecture|lec|class|lab|practical)s? (?:is |are |will be )?(?:shifted|cancell?ed|rescheduled|postponed|preponed)|no (?:lecture|lec|class)s?|holiday|timetable|time table|guest lecture|workshop|session)\b/i],
  ['sub', /\b(?:submit|submissions?|submitted|deadlines?|due|last date|assignments?|journals?|write[- ]?ups?|records?|reports?|practical file|lab file|upload)\b/i],
  ['oth', /\b(?:ca[- ]?\d|fees?|form|registration|meeting|compulsory|mandatory)\b/i],
];

// ── Message header ────────────────────────────────────────────
// Every WhatsApp layout:
//   Android export:   20/10/26, 9:15 pm - Name: msg
//   iPhone export:    [20/10/26, 9:15:32 PM] Name: msg
//   Web/Desktop copy: [9:15 pm, 20/10/2026] Name: msg
//   24-hour:          20/10/2026 21:15 - Name: msg
// \s also covers the narrow no-break space (U+202F) before am/pm.
const H_DATE = '(\\d{1,2})[\\/.-](\\d{1,2})[\\/.-](\\d{2,4})';
const H_TIME = '(\\d{1,2})[:.](\\d{2})(?:[:.]\\d{2})?\\s*([ap]\\.?\\s?m\\.?)?';
const PREFIX = new RegExp(`^[\\u200e\\u200f\\s]*\\[?\\s*(?:${H_DATE},?\\s+${H_TIME}|${H_TIME},?\\s+${H_DATE})\\s*\\]?\\s*(?:[-\\u2013:]\\s*)?([\\s\\S]*)$`, 'i');

function parseHeader(line) {
  const m = line.match(PREFIX);
  if (!m) return null;
  let a, b, y, h, mi, ap;
  if (m[1] !== undefined) [a, b, y, h, mi, ap] = [m[1], m[2], m[3], m[4], m[5], m[6]];
  else [h, mi, ap, a, b, y] = [m[7], m[8], m[9], m[10], m[11], m[12]];
  const rest = m[13] || '';
  const nm = rest.match(/^([^:\n]{1,60}?):\s?([\s\S]*)$/);
  return {
    a: +a, b: +b, y: +y, h: +h, mi: +mi, ap,
    who: nm ? nm[1].replace(/[\u200e\u200f~]/g, '').trim() : '',
    text: nm ? nm[2] : rest,
    system: !nm,
  };
}

// Splits a chat into messages. Lines without a header belong to the
// message above them. DD/MM unless the headers prove MM/DD.
export function splitMessages(raw) {
  const lines = String(raw || '').replace(/\r/g, '').split('\n');
  const heads = lines.map(parseHeader);
  const found = heads.filter(Boolean);
  const monthFirst = found.some(h => h.b > 12) && !found.some(h => h.a > 12);
  const msgs = [];
  let cur = null;
  lines.forEach((line, i) => {
    const h = heads[i];
    if (h) {
      let y = h.y; if (y < 100) y += 2000;
      let H = h.h;
      if (h.ap) {
        const pm = /p/i.test(h.ap);
        if (pm && H < 12) H += 12;
        if (!pm && H === 12) H = 0;
      }
      const sent = monthFirst ? new Date(y, h.a - 1, h.b, H, h.mi) : new Date(y, h.b - 1, h.a, H, h.mi);
      cur = { sent, who: h.who, text: h.system ? '' : h.text };
      msgs.push(cur);
    } else if (cur) {
      cur.text += '\n' + line;
    } else if (line.trim()) {
      cur = { sent: null, who: '', text: line };
      msgs.push(cur);
    }
  });
  // Exports add "<This message was edited>" to edited messages.
  msgs.forEach(m => { m.text = m.text.replace(EDITED, ''); });
  if (!found.length) return { msgs: splitPlain(raw), dayFirst: true, recognised: 0, plain: true };
  return { msgs, dayFirst: !monthFirst, recognised: found.length, plain: false };
}

// A circular or message pasted without WhatsApp timestamps. Paragraphs (blank
// line between) are one message each; a paragraph whose lines each carry their
// own date (a list of deadlines) is split line by line.
function splitPlain(raw) {
  const msgs = [];
  String(raw || '').replace(/\r/g, '').split(/\n\s*\n/).forEach(par => {
    splitDatedLines(par, true).forEach(({ text, hint }) => msgs.push({ sent: null, who: '', text, hint }));
  });
  return msgs;
}

// A list with one deadline per line ("Submissions:\n1. DBMS - 21/12\n2. OS -
// 23/12") is one row per line; the undated heading lines are kept as a hint
// for the type. Pasted text splits on 2+ dated lines; a chat message when they
// give 2+ different days or are a list (listedItems); "due 21/12 … late after 21/12" stays one.
const LIST_MARK = /^(?:\d{1,2}[.)]|[-*\u2022\u25aa\u25cf])\s+/;
// Same-day list items are separate deadlines only when every dated line is an
// item and each names a different subject in capitals ("1. DBMS - 21/12"), or a
// heading names the deadline ("Submissions:") and the items name none of their own.
function listedItems(lines, dates) {
  const items = lines.filter((l, i) => dates[i]);
  if (items.length < 2 || !items.every(l => LIST_MARK.test(l))) return false;
  const names = items.map(l => [...subjectAcronyms(l)].sort().join(','));
  if (names.every(Boolean) && new Set(names).size === names.length) return true;
  const kindOf = (l) => KINDS.some(([, re]) => re.test(l));
  return lines.some((l, i) => !dates[i] && kindOf(l)) && !items.some(kindOf);
}
function splitDatedLines(text, plain = false) {
  let lines = String(text).split('\n').map(l => l.trim()).filter(Boolean);
  // "due 20/12\n(extended till 24/12)" is one deadline that moved: keep it whole.
  if (lines.length < 2 || (!plain && RE_CHANGE.test(String(text).toLowerCase()))) return lines.length ? [{ text: lines.join('\n'), hint: '' }] : [];
  // Pasted text: a change line naming nothing of its own stays with the line above.
  if (plain) lines = lines.reduce((acc, l) => {
    if (acc.length && RE_CHANGE.test(l.toLowerCase()) && !KINDS.some(([, re]) => re.test(l)) && !namesSubject(l)) acc[acc.length - 1] += ' ' + l;
    else acc.push(l);
    return acc;
  }, []);
  if (lines.length < 2) return [{ text: lines.join('\n'), hint: '' }];
  const dates = lines.map(l => findDate(findTimes(l).masked, new Date(), true, plain));
  const dated = dates.filter(Boolean);
  const split = plain ? dated.length >= 2 : new Set(dated.map(d => d.getTime())).size >= 2 || listedItems(lines, dates);
  if (!split) return [{ text: lines.join('\n'), hint: '' }];
  const hint = lines.filter((l, i) => !dates[i]).join(' ');
  return lines.map(l => ({ text: l.replace(LIST_MARK, ''), hint }));
}

// "DBMS assignment by Dec 15. Also OS viva on Monday." is two deadlines: a
// message splits into sentences when two or more carry their own date.
// A sentence with no date stays with the one before it ("Prof. A. Sharma").
function splitDatedSentences(text) {
  const parts = text.split(/(?<=[.!?])\s+(?=[A-Z])/);
  if (parts.length < 2) return [text];
  const hasDate = (s) => !!findDate(findTimes(s).masked, new Date(), true, true);
  const groups = [];
  parts.forEach(p => { if (hasDate(p) || !groups.length) groups.push(p); else groups[groups.length - 1] += ' ' + p; });
  return groups.length >= 2 && groups.every(hasDate) ? groups : [text];
}

function addDays(d, n) { const x = new Date(d); x.setDate(x.getDate() + n); return x; }
function atMidnight(d) { const x = new Date(d); x.setHours(0, 0, 0, 0); return x; }

// ── Times ─────────────────────────────────────────────────────
// Times are found and blanked out first, so "10 to 12" or "10-12" can
// never be read as a date.
const AP = '(a\\.?\\s?m\\.?|p\\.?\\s?m\\.?)';
const HHMM = '(\\d{1,2})(?:[:.](\\d{2}))?';
const RANGE = new RegExp(`\\b${HHMM}\\s*${AP}?\\s*(?:-|\\u2013|to|till|until|se)\\s*${HHMM}\\s*${AP}?(?:\\s*(?:hrs|hours|o'?clock|baje))?`, 'gi');
// "at 5:00 PM": the at/by form keeps a written am/pm too (it matches first).
const SINGLE = new RegExp(`\\b${HHMM}\\s*${AP}|\\b(?:at|by|before|till|until|@)\\s*(\\d{1,2})[:.](\\d{2})\\b(?:\\s*${AP})?|\\b(\\d{1,2})\\s*(?:o'?clock|baje)|\\b([01]?\\d|2[0-3]):([0-5]\\d)\\b|\\b(?:at|by|before|till|until)\\s+(\\d{1,2})\\s+(?=today|tonight|tomorrow|tmrw|tmr|sharp)`, 'gi');
const DATE_AFTER = new RegExp(`^\\s*(?:st|nd|rd|th)?\\s*(?:of\\s+)?(?:${MONTHS.join('|')})`);
const RE_DOT_DATE = /\b\d{1,2}[.-]\d{1,2}\b/;
const OTHER_DATE_WORD =new RegExp(`\\b(?:${MONTHS.join('|')})|\\d{1,2}\\/\\d{1,2}|\\b(?:${DAYS.join('|')})|tomorrow|tmrw|today`);

// College hours: a bare 1 to 6 means afternoon, 7 to 12 stays as is.
function hourGuess(h, ap, college = true) {
  if (ap) {
    const pm = /p/i.test(ap);
    if (pm && h < 12) return h + 12;
    if (!pm && h === 12) return 0;
    return h;
  }
  if (h > 12) return h;
  if (college && h >= 1 && h <= 6) return h + 12;
  return h;
}

// Returns { start: [h, m] | null, end: [h, m] | null, masked } where
// masked is the lower-cased text with every time span blanked out.
export function findTimes(text) {
  const t = String(text).toLowerCase();
  const spans = [];
  let start = null, end = null, m;
  const times = []; // every time read, with where it was written
  const hasOtherDate = OTHER_DATE_WORD.test(t);
  const changed = RE_CHANGE.test(t);
  RANGE.lastIndex = 0;
  while ((m = RANGE.exec(t))) {
    const [all, h1, m1, ap1, h2, m2, ap2] = m;
    const a = +h1, b = +h2;
    if (a > 24 || b > 24) continue;
    // Part of a date, not a time: "19/12 to 23/12" or "12-14 Jan".
    const after = t.slice(m.index + all.length);
    if (t[m.index - 1] === '/' || /^\/\d/.test(after) || DATE_AFTER.test(after)) continue;
    // "extended from 20.12 to 22.12": two days, not 20:12 to 22:12.
    if (changed && !ap1 && !ap2 && /^\d{1,2}\.\d{2}\s*(?:-|\u2013|to|till|until)\s*\d{1,2}\.\d{2}$/.test(all) && +m1 >= 1 && +m1 <= 12 && +m2 >= 1 && +m2 <= 12) continue;
    const ctxBefore = t.slice(Math.max(0, m.index - 12), m.index);
    const sepWord = /\b(to|till|until|se)\b/.test(all);
    const shortSpan = a <= 12 && b <= 12 && a < b && b - a <= 4;
    const timey = ap1 || ap2 || m1 || m2 || sepWord || (shortSpan && hasOtherDate)
      || /(from|between|time|timing|at|@|slot|lecture|lec|class|lab)\s*$/.test(ctxBefore)
      || /hrs|hours|clock|baje/.test(all);
    // "21-10" style with a valid month is a date unless the context says time
    if (!timey) continue;
    spans.push([m.index, m.index + all.length]);
    let e = hourGuess(b, ap2);
    let s = hourGuess(a, ap1 || (ap2 && a <= b ? ap2 : null));
    if (!ap1 && !ap2 && a > b && a <= 12 && s < 12) e = b + 12 <= 23 ? b + 12 : b; // "11 to 1" is 11 am to 1 pm
    if (s > e && !ap1) s = a; // "10-12 pm": start is morning
    times.push({ idx: m.index, start: [s, +(m1 || 0)], end: [e, +(m2 || 0)] });
    if (start === null) { start = [s, +(m1 || 0)]; end = [e, +(m2 || 0)]; }
  }
  SINGLE.lastIndex = 0;
  while ((m = SINGLE.exec(t))) {
    const idx = m.index;
    if (spans.some(([a, b]) => idx >= a && idx < b)) continue;
    if (m[4] !== undefined && !m[6]) {
      const h = +m[4], mi = +m[5];
      if (h > 23) continue; // "by 25.12" is never a time: the date reader takes it
      // "by 21.12" with no other date in the text names a day, not 21:12
      // (read as a time, the row would have no date and be lost).
      const rest = t.slice(0, idx) + ' ' + t.slice(idx + m[0].length);
      if (/^(?:by|before|till|until)\s*\d{1,2}\.\d{2}$/.test(m[0]) && h >= 1 && mi >= 1 && mi <= 12 && !OTHER_DATE_WORD.test(rest) && !RE_DOT_DATE.test(rest)) continue;
    }
    spans.push([idx, idx + m[0].length]);
    let s = null;
    if (m[1] !== undefined) s = [hourGuess(+m[1], m[3]), +(m[2] || 0)];
    else if (m[4] !== undefined) s = [m[6] ? hourGuess(+m[4], m[6]) : +m[4], +m[5]];
    else if (m[7] !== undefined) s = [hourGuess(+m[7], null), 0];
    else if (m[8] !== undefined) s = [/^0\d$/.test(m[8]) ? +m[8] : hourGuess(+m[8], null), +m[9]];  // 23:59; "05:30" is written 24-hour
    else if (+m[10] <= 23) s = [/^\s*tonight/.test(t.slice(idx + m[0].length)) && +m[10] < 12 ? +m[10] + 12 : hourGuess(+m[10], null), 0]; // till 6 today
    if (s) { times.push({ idx, start: s, end: null }); if (start === null) start = s; }
  }
  times.sort((a, b) => a.idx - b.idx);
  // "by EOD", "by midnight": the end of that day; "by noon": midday.
  if (start === null) {
    if (/\b(?:eod|end of (?:the )?day|midnight)\b/.test(t)) start = [23, 59];
    else if (/\bnoon\b/.test(t)) start = [12, 0];
  }
  let masked = t;
  for (const [a, b] of spans) masked = masked.slice(0, a) + ' '.repeat(b - a) + masked.slice(b);
  return { start, end, masked, times };
}

// ── Dates ─────────────────────────────────────────────────────
const MON = MONTHS.join('|');
const RE_NUMERIC = /\b(\d{1,2})[/.-](\d{1,2})(?:[/.-](\d{2,4}))?\b/g;                                           // 21/10, 21-10-2026
const RE_DAY_MONTH = new RegExp(`\\b(\\d{1,2})\\s*(?:st|nd|rd|th)?[\\s-]*(?:of\\s+)?(${MON})[a-z]*\\.?(?:,?[\\s-]*(\\d{4}))?`, 'g'); // 21st Oct, 21-Dec-2026
const RE_ISO = /\b(\d{4})-(\d{1,2})-(\d{1,2})\b/g;                                                              // 2026-12-21
const RE_MONTH_DAY = new RegExp(`\\b(${MON})[a-z]*\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?\\b(?:,?\\s*(\\d{4}))?`, 'g');      // Oct 21st
const RE_ORDINAL = new RegExp(`\\b(?:on|by|till|before|dated?)\\s+(\\d{1,2})(?:st|nd|rd|th)\\b(?!\\s*(?:of\\s+)?(?:${MON}))`, 'g'); // on 21st (not "on 15th Dec")
const RE_DAY_RANGE = new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)?\\s*(?:-|\\u2013|to|till|and|&)\\s*(\\d{1,2})(?:st|nd|rd|th)?\\s*(?:of\\s+)?(${MON})[a-z]*\\.?(?:,?\\s*(\\d{4}))?`, 'g'); // 12-14 Jan: the first day
const RE_KAL = /\b(kal|parso|parson)\b/;
const RE_FUTURE_HI = /\b(?:tak|hai|hain|hoga|hogi|honge|hoge|karna|karni|karne|lana|lani|lane|dena|deni|dene|jama|submit|rakhna|rakhni|rakhne|aana|aani)\b/;
const RE_PAST_HI = /\b(?:tha|thi|thhe|hua|hui|hue|gaya|gayi|gaye|kiya|kia|kiye|liya)\b/;
const RE_IN_DAYS = /\b(?:in|within)\s+(\d{1,2}|two|three|four|five|six|seven)\s+days?\b/;                         // in 2 days
const NUM_WORDS = { two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7 };
// A message that moves a deadline: the date after "to", "till" or "now" is the new one.
const RE_CHANGE = /\b(?:extend|postpon|reschedul|shift|prepon|moved|changed|revised)/;
const RE_WEEKDAY = new RegExp(`\\b(${DAYS.join('|')})(?:day|nesday|rsday|urday|sday|rs|s)?\\b`);  // also Tues, Thurs
const RE_TARIKH = /\b(\d{1,2})(?:st|nd|rd|th)?\s+(?:tarikh|tareekh|tarik)\b/g;                                   // 22 tarikh
// 2-3 pages, unit 1-3, section 3.2: numbers, not dates.
const NUM_BEFORE = /\b(?:units?|chapters?|ch|chap|sections?|sec|pages?|pg|pp|version|ver|v|q|questions?|qs|experiments?|exp|modules?|mod|weeks?|topics?|room|no|marks|out of)\.?\s*$/;
const NUM_AFTER = /^\s*(?:pages?|pgs?|marks|hours?|hrs|mins?|minutes|questions|qs|students|members|times)\b/;
// Relative to the day the message was sent, not to today.
const RELATIVE = [
  [/\bday after (?:tomorrow|tmrw|tmr)\b/, 2],
  [/\b(?:tomorrow|tmrw|tmr|tomm?orow|2mrw|tmw)\b/, 1],
  [/\b(?:today|tonight|by eod|aaj)\b/, 0],
];

// A written date (21/10, 21-10-2026, 21 Oct, Oct 21), not just a weekday or
// "tomorrow". Pasted text with no deadline word needs one to become a row.
// 3-5 or 2.5 without a year is a range or a number, not a date.
const CLEAR_DATE = new RegExp(`\\b\\d{1,2}\\/\\d{1,2}\\b|\\b\\d{1,2}[.-]\\d{1,2}[.-]\\d{2,4}\\b|\\b\\d{1,2}\\s*(?:st|nd|rd|th)?\\s*(?:of\\s+)?(?:${MON})|\\b(?:${MON})[a-z]*\\.?\\s+\\d{1,2}\\b`);

// Every date-looking piece is a candidate; the best-scored one wins.
// swapImpossible (pasted text only): 11/30 can only be MM/DD, so read it that way.
export function findDate(masked, base, dayFirst = true, swapImpossible = false) {
  const hit = findDateMatch(masked, base, dayFirst, swapImpossible);
  return hit ? hit.date : null;
}

// The same read as findDate, plus where it was written: spans [start, end]
// of every piece that means the chosen day ("Wednesday 21st Oct" gives two).
export function findDateMatch(masked, base, dayFirst = true, swapImpossible = false) {
  const cands = [];
  let m;
  const year = (y) => { if (!y) return null; y = +y; return y < 100 ? y + 2000 : y; };
  const make = (y, mo, d, score, idx, explicitYear, len) => {
    if (mo < 0 || mo > 11 || d < 1 || d > 31) return;
    const dt = new Date(y ?? base.getFullYear(), mo, d);
    if (dt.getDate() !== d) return;
    if (!explicitYear && dt < addDays(atMidnight(base), -45)) dt.setFullYear(dt.getFullYear() + 1);
    cands.push({ date: dt, score, idx, len });
  };

  RE_NUMERIC.lastIndex = 0;
  while ((m = RE_NUMERIC.exec(masked))) {
    const a = +m[1], b = +m[2];
    if (masked[m.index - 1] === '-' && /\d/.test(masked[m.index - 2] || '')) continue; // inside 2026-12-21
    if (!m[3] && (NUM_BEFORE.test(masked.slice(Math.max(0, m.index - 20), m.index)) || NUM_AFTER.test(masked.slice(m.index + m[0].length, m.index + m[0].length + 20)))) continue;
    let [dd, mm] = dayFirst ? [a, b] : [b, a];
    if (swapImpossible && dayFirst && b > 12 && a <= 12) [dd, mm] = [b, a];
    make(year(m[3]), mm - 1, dd, m[3] ? 5 : 3, m.index, !!m[3], m[0].length);
  }
  RE_DAY_MONTH.lastIndex = 0;
  while ((m = RE_DAY_MONTH.exec(masked))) make(year(m[3]), MONTHS.indexOf(m[2]), +m[1], 6, m.index, !!m[3], m[0].length);
  RE_MONTH_DAY.lastIndex = 0;
  while ((m = RE_MONTH_DAY.exec(masked))) make(year(m[3]), MONTHS.indexOf(m[1]), +m[2], 6, m.index, !!m[3], m[0].length);
  RE_ISO.lastIndex = 0;
  while ((m = RE_ISO.exec(masked))) make(+m[1], +m[2] - 1, +m[3], 6, m.index, true, m[0].length);
  RE_DAY_RANGE.lastIndex = 0;
  while ((m = RE_DAY_RANGE.exec(masked))) {
    const d1 = +m[1], d2 = +m[2];
    if (d1 < d2 && d2 - d1 <= 15) make(year(m[4]), MONTHS.indexOf(m[3]), d1, 7, m.index, !!m[4], m[0].length);
  }
  for (const re of [RE_ORDINAL, RE_TARIKH]) {
  re.lastIndex = 0;
  while ((m = re.exec(masked))) {
    const d = +m[1];
    let dt = new Date(base.getFullYear(), base.getMonth(), d);
    if (dt < atMidnight(base)) dt = new Date(base.getFullYear(), base.getMonth() + 1, d);
    cands.push({ date: dt, score: 3, idx: m.index, len: m[0].length });
  }
  }
  for (const [re, n] of RELATIVE) {
    if ((m = masked.match(re))) { cands.push({ date: addDays(atMidnight(base), n), score: 4, idx: m.index, len: m[0].length }); break; }
  }
  // Hinglish kal (tomorrow or yesterday) and parso (in two days or two days
  // ago): read only when the words around say future, never when they say past.
  // The other day is kept as alt so the review can offer a one-tap swap.
  if ((m = masked.match(RE_KAL)) && RE_FUTURE_HI.test(masked) && !RE_PAST_HI.test(masked)) {
    const n = /^kal$/.test(m[1]) ? 1 : 2;
    cands.push({ date: addDays(atMidnight(base), n), alt: addDays(atMidnight(base), -n), score: 4, idx: m.index, len: m[0].length });
  }
  if ((m = masked.match(RE_IN_DAYS))) {
    cands.push({ date: addDays(atMidnight(base), NUM_WORDS[m[1]] || +m[1]), score: 4, idx: m.index, len: m[0].length });
  }
  const changed = RE_CHANGE.test(masked);
  // "extended from Monday to Tuesday": the day after "to" is the new one.
  const toDay = changed && masked.match(new RegExp(`\\b(?:to|till|until|upto|now)\\s+(?=${RE_WEEKDAY.source})`));
  const wm = toDay ? masked.slice(toDay.index + toDay[0].length).match(RE_WEEKDAY) : masked.match(RE_WEEKDAY);
  if (toDay && wm) wm.index += toDay.index + toDay[0].length;
  const wd = wm ? DAYS.indexOf(wm[1]) : -1;
  if (wd >= 0) {
    let diff = (wd - base.getDay() + 7) % 7;
    if (diff === 0 && !/\btoday\b/.test(masked)) diff = 7;
    const c = { date: addDays(atMidnight(base), diff), score: 2, idx: wm.index, len: wm[0].length, fromWeekday: true };
    // "next Friday" within the coming week: that Friday or the one after.
    if (diff <= 6 && /\bnext\s*$/.test(masked.slice(Math.max(0, wm.index - 8), wm.index))) c.alt = addDays(c.date, 7);
    cands.push(c);
  }
  if (!cands.length) return null;

  const b0 = atMidnight(base);
  for (const c of cands) {
    const before = masked.slice(Math.max(0, c.idx - 12), c.idx);
    // "extended from 18 Dec to 22 Dec", "to 8 pm on 22 Dec" (the time is blanked out)
    if (changed && /\b(?:to|till|until|upto|now)\s*(?:(?:on|by)\s+)?$/.test(masked.slice(Math.max(0, c.idx - 24), c.idx))) c.score += 3;
    if (/\bnot\s*$/.test(before)) c.score -= 4;                                   // "on 23/12 not 22/12"
    if (wd >= 0 && !c.fromWeekday && c.date.getDay() === wd) c.score += 6; // "Wednesday 21st" must agree
    const days = (c.date - b0) / DAY_MS;
    if (days < -1) c.score -= 5;   // notices are about the future
    if (days > 150) c.score -= 3;  // probably not a date at all
  }
  cands.sort((x, y) => y.score - x.score || x.idx - y.idx);
  const best = cands[0].date;
  const spans = cands.filter(c => c.date.getTime() === best.getTime()).map(c => [c.idx, c.idx + c.len]);
  // alt: only when no written date agrees with the chosen day.
  const agreed = cands.some(c => c !== cands[0] && c.date.getTime() === best.getTime());
  const alt = cands[0].alt && !agreed ? new Date(cands[0].alt) : null;
  return { date: new Date(best), spans, alt };
}

// "CN quiz tomorrow" -> "CN quiz": the title without the date that was read
// into Due Date (and an "on", "by" or "due" just before it). spans come from
// findDateMatch on findTimes(text).masked, which keeps text's length.
export function titleWithoutDate(text, spans) {
  let s = String(text);
  if (!spans || !spans.length || findTimes(s).masked.length !== s.length) return s;
  [...spans].sort((a, b) => b[0] - a[0]).forEach(([a, b]) => {
    const before = s.slice(0, a).replace(/(?:\s*\b(?:(?:is\s+)?due|on|by|before|till|until|this|next|coming)\b)+\s*$/i, '');
    s = before + ' ' + s.slice(b);
  });
  const out = s.replace(/\s+/g, ' ').replace(/^[\s,.:;-]+|[\s,.:;-]+$/g, '').trim();
  return out || String(text).trim();
}

// ── One typed deadline ────────────────────────────────────────
// The welcome, the Tasks box and Today's box all read a typed line here, so
// they never disagree about its day. Returns { date, time, title, question }:
//   date      the day found, or null
//   time      'HH:MM' when one clear clock time sits beside the day, else ''
//   title     the text without that day and time
//   question  set when the text can mean two days ("4 May or 5 Apr 2030?"): ask, don't guess
// Ranges, guessed hours and times elsewhere in the text stay in the title.
const TYPED_CLOCK = /^(?:(?:at|by|before|till|until|@)\s*)?(?:(?:0?[1-9]|1[0-2])(?:[:.][0-5]\d)?\s*[ap]\.?\s?m\b\.?|(?:[01]\d|2[0-3]):[0-5]\d\b)/i;
const TYPED_JOIN = /^[\s,]*(?:(?:at|by|on|due|before|till|until|@)[\s,]+)*$/i; // only joining words between two pieces

export function readTypedDeadline(text, now = new Date()) {
  text = String(text);
  const nothing = { date: null, time: '', title: text, question: '' };
  const { masked, times } = findTimes(text);
  if (masked.length !== text.length) return nothing;
  const beside = (a, b) => TYPED_JOIN.test(a[1] <= b[0] ? text.slice(a[1], b[0]) : text.slice(b[1], a[0]));
  const hit = findDateMatch(masked, now);
  let date, spans, question = '';
  if (hit) {
    let alt = hit.alt;
    ({ date, spans } = hit);
    const written = masked.slice(...spans[0]);
    // Day/month order only matters for a numeric date that no weekday confirms.
    if (spans.length === 1 && /^\d{1,2}[/.-]\d{1,2}(?:[/.-]\d{2,4})?$/.test(written)) {
      const other = findDateMatch(masked, now, false);
      if (other && other.spans.some(([a, b]) => a === spans[0][0] && b === spans[0][1])) alt = other.date;
    }
    const wd = masked.match(RE_WEEKDAY);
    const wdSpan = wd && [wd.index, wd.index + wd[0].length];
    if (wd && spans.length === 1 && spans[0][0] === wd.index) {
      if (/\bnext week\b/.test(masked)) alt = addDays(date, 7);
    } else if (wd && !spans.some(([a]) => a === wd.index) && spans.some(s => beside(s, wdSpan))) {
      // "Monday 4 January": one day written twice, unless the two disagree.
      if (DAYS.indexOf(wd[1]) === date.getDay()) spans = [...spans, wdSpan];
      else question = `${date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })} is not a ${new Date(2026, 1, 1 + DAYS.indexOf(wd[1])).toLocaleDateString('en-GB', { weekday: 'long' })}.`;
    }
    if (!question && alt && +alt !== +date) {
      const sameYear = alt.getFullYear() === date.getFullYear();
      const label = d => d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: sameYear ? undefined : 'numeric' });
      question = `${label(date)} or ${label(alt)}${sameYear ? ' ' + alt.getFullYear() : ''}?`;
    }
  } else {
    // "15th" counts only at the end or just before a time, so "2nd assignment" is never a date.
    const m = masked.match(/\bnext week\b/) || masked.match(/\b(\d{1,2})(?:st|nd|rd|th)(?=[\s,.]*(?:(?:at|by|before|till|until|@)[\s,.]*)?$)/);
    if (!m) return nothing;
    const today = atMidnight(now);
    if (!m[1]) date = addDays(today, 7);
    else {
      date = new Date(today.getFullYear(), today.getMonth(), +m[1]);
      if (date < today) date = new Date(today.getFullYear(), today.getMonth() + 1, +m[1]);
      if (date.getDate() !== +m[1]) return nothing; // no 31st in that month
    }
    spans = [[m.index, m.index + m[0].length]];
  }
  let time = '';
  if (times.length === 1 && !times[0].end) {
    const clock = text.slice(times[0].idx).match(TYPED_CLOCK);
    if (clock) {
      const from = times[0].idx - (text.slice(0, times[0].idx).match(/(?:\b(?:at|by|before|till|until)\s+|@\s*)$/i) || [''])[0].length;
      const span = [from, times[0].idx + clock[0].length];
      if (spans.some(s => beside(s, span))) {
        time = times[0].start.map(pad2).join(':');
        spans = [...spans, span];
      }
    }
  }
  // Pieces side by side leave the title together, with the words that joined them.
  const cut = [];
  for (const s of [...spans].sort((a, b) => a[0] - b[0])) {
    const last = cut[cut.length - 1];
    if (last && beside(last, s)) last[1] = Math.max(last[1], s[1]); else cut.push([...s]);
  }
  return { date, time, title: titleWithoutDate(text, cut), question };
}

// ── Titles ────────────────────────────────────────────────────
const GREETING = /^(?:dear\s+(?:all|students|everyone|class)|hello(?:\s+(?:all|everyone|students))?|hi(?:\s+all)?|good\s+(?:morning|afternoon|evening)(?:\s+(?:all|everyone|students))?|attention(?:\s+(?:all|students))?|important|imp|notice|reminder|update|note|all students)\b[\s,:!.\-*]*/i;

export function shortTitle(text) {
  let s = String(text).replace(/https?:\/\/\S+/g, '').replace(/\s+/g, ' ').trim();
  for (let i = 0; i < 3; i++) s = s.replace(GREETING, '').replace(/^[*_~\s]+/, '');
  const cut = s.search(/[.!?\n](\s|$)/);
  if (cut > 20) s = s.slice(0, cut);
  return s.length > 80 ? s.slice(0, 77).replace(/\s\S*$/, '') + '…' : s;
}

// ── Study links ───────────────────────────────────────────────
// Drive, Docs, Classroom, YouTube, PDFs and other links shared in the
// chat, for the Subject Hubs review list. Same privacy rule as deadlines:
// nothing here is stored; only the links the student ticks are saved.
const URL_RE = /https?:\/\/[^\s<>"'‎‏]+/gi;
// Not study material: group invites, chat links, status, maps, short pay links.
const LINK_SKIP = /^(?:chat\.whatsapp\.com|wa\.me|api\.whatsapp\.com|whatsapp\.com|maps\.app\.goo\.gl|goo\.gl\/maps|(?:www\.)?google\.[a-z.]+\/maps|maps\.google\.|paytm\.|phon\.pe|gpay\.)/i;

export function cleanUrl(raw) {
  let u = String(raw || '').replace(/[)\].,!?;:*_~]+$/, '');
  try {
    const x = new URL(u);
    [...x.searchParams.keys()].forEach(k => { if (/^utm_|^fbclid$|^si$/i.test(k)) x.searchParams.delete(k); });
    u = x.toString();
  } catch (_) { return ''; }
  return u;
}

export function linkKind(url) {
  const u = url.toLowerCase();
  if (/drive\.google\.com\/(?:drive\/)?folders|drive\.google\.com\/file|drive\.google\.com\/open|dropbox\.com|onedrive|1drv\.ms|sharepoint\.com/.test(u)) return 'drive';
  if (/docs\.google\.com|notion\.so|forms\.gle/.test(u)) return 'doc';
  if (/classroom\.google\.com/.test(u)) return 'classroom';
  if (/youtube\.com|youtu\.be|vimeo\.com/.test(u)) return 'video';
  if (/\.pdf(?:$|[?#])/.test(u)) return 'pdf';
  if (/github\.com|gitlab\.com|replit\.com|codepen\.io/.test(u)) return 'code';
  return 'other';
}

function linkDomain(url) {
  try { return new URL(url).hostname.replace(/^www\./, ''); } catch (_) { return ''; }
}

function linksFromMessages(msgs) {
  const byUrl = new Map();
  for (const msg of msgs) {
    const text = String(msg.text || '');
    const found = text.match(URL_RE);
    if (!found) continue;
    const context = text.replace(URL_RE, ' ').replace(/\s+/g, ' ').trim().slice(0, 120);
    for (const raw of found) {
      const url = cleanUrl(raw);
      if (!url) continue;
      const host = url.replace(/^https?:\/\//i, '');
      if (LINK_SKIP.test(host)) continue;
      const domain = linkDomain(url);
      const title = shortTitle(context) || domain;
      byUrl.set(url, { url, kind: linkKind(url), domain, title, context, who: msg.who, sent: msg.sent });
    }
  }
  const links = [...byUrl.values()].sort((a, b) => (b.sent || 0) - (a.sent || 0));
  links.forEach((l, i) => { l.id = `wl-${i}`; });
  return links;
}

export function extractLinks(raw) {
  return linksFromMessages(splitMessages(raw).msgs);
}

// ── Main entry ────────────────────────────────────────────────
// Returns { items, stats }. items: DeadlineCandidate[] sorted by date:
//   { id, kind: 'exam'|'sub'|'pres'|'lec'|'oth', date: Date, end: Date|null,
//     hasTime, title, text, who, sent: Date|null, unsure?: true }
// unsure: pasted text with a date but no deadline word; starts unticked.
// movedTo: a later message moved this deadline to that date; starts unticked.
// cancelled: an exam, submission or presentation the message (or a later one
// about the same subject and day) calls off; starts unticked.
// movedBy: the message that moved it (or may have). mayHaveMoved: a change
// message named no subject and more than one earlier row fits; starts unticked.
// dayCheck + altDate: "next Friday", "kal", "parso" can mean two days; the
// likelier one is date, the other altDate; starts unticked. None of these
// fields reach the saved task (candidateToTaskFields).
// stats: { messages, recognised, plain, ignored, first, last } for the review header.
// ignored: messages with no deadline in them ("ok", "thanks", media...).
export function scanChat(raw, now = new Date()) {
  const { msgs, dayFirst, recognised, plain } = splitMessages(raw);
  const out = [];
  msgs.forEach((msg, order) => {
    if (/^poll:/i.test(msg.text.trim())) return; // a WhatsApp poll: votes, not deadlines
    const parts = plain ? [{ text: msg.text, hint: msg.hint || '' }] : splitDatedLines(msg.text);
    for (const part of parts) for (const text of splitDatedSentences(part.text.trim())) {
    if (!text || SKIP.test(text)) continue;
    const kind = (KINDS.find(([, re]) => re.test(text)) || KINDS.find(([, re]) => part.hint && re.test(part.hint)) || [])[0];
    if (!kind && !plain) continue;
    const base = msg.sent || now;
    const found = findTimes(text);
    const { masked, times } = found;
    let { start, end } = found;
    // A pasted circular may give a date with no deadline word: offer it as an
    // unticked Notice so the student decides.
    if (!kind && !CLEAR_DATE.test(masked)) continue;
    const hit = findDateMatch(masked, base, dayFirst, plain);
    if (!hit) continue;
    const date = hit.date;
    // "extended from 20 Dec at 5 pm to 22 Dec at 8 pm" or "from 5 pm on 20 Dec
    // to 8 pm on 22 Dec": the time on the new date's side of "to" goes with it.
    if (times.length > 1 && RE_CHANGE.test(masked)) {
      const from = Math.min(...hit.spans.map(([a]) => a));
      let cut = from;
      for (const b of masked.matchAll(/\b(?:to|till|until|upto|now)\b/g)) if (b.index < from) cut = b.index;
      const next = times.find(x => x.idx >= cut);
      if (next) ({ start, end } = next);
    }
    let endDate = null;
    if (start) {
      date.setHours(start[0], start[1], 0, 0);
      if (end) {
        endDate = new Date(date);
        endDate.setHours(end[0], end[1], 0, 0);
        if (endDate <= date) endDate = null;
      }
    }
    const item = {
      kind: kind || 'oth', date, end: endDate, hasTime: !!start,
      text: text.replace(/https?:\/\/\S+/g, '[link]').replace(/\s+/g, ' '),
      title: shortTitle(text), who: msg.who, sent: msg.sent,
    };
    if (!kind) item.unsure = true;
    // A day that can mean two dates: the likelier one, the other kept for a one-tap swap.
    if (hit.alt) {
      item.altDate = hit.alt;
      if (start) item.altDate.setHours(start[0], start[1], 0, 0);
      item.dayCheck = true;
    }
    // "Tomorrow's test is cancelled": shown, but starts unticked.
    if (/^(?:exam|sub|pres)$/.test(item.kind) && /\b(?:cancell?ed|called off|withdrawn|will not be (?:held|conducted))\b/.test(masked)) item.cancelled = true;
    out.push({ item, order, change: RE_CHANGE.test(masked) });
  } });
  markMoved(out);
  // Teachers repeat reminders: keep the latest message per day + kind + similar title.
  const seen = new Map();
  for (const { item: d } of out) seen.set(`${d.kind}|${d.date.toDateString()}|${d.title.slice(0, 20).toLowerCase()}`, d);
  const items = [...seen.values()].sort((a, b) => a.date - b.date);
  items.forEach((d, i) => { d.id = `wa-${d.date.getTime()}-${i}`; });
  const sentDates = msgs.map(m => m.sent).filter(Boolean);
  return {
    items,
    links: linksFromMessages(msgs),
    stats: { messages: msgs.length, recognised, plain, ignored: Math.max(0, msgs.length - out.length), first: sentDates[0] || null, last: sentDates[sentDates.length - 1] || null },
  };
}

// ── Moved deadlines ───────────────────────────────────────────
// "DBMS assignment 3 deadline extended to 24/12" after "DBMS assignment 3
// due 20/12": the earlier row gets movedTo (the new date) so the review
// list starts it unticked. Same kind, an earlier message, a shared subject
// word, and no different number ("assignment 2" is not "assignment 3").
const NOT_SUBJECT = new Set(`
  exam exams test tests unit quiz viva internal internals oral practical practicals sem mid end presentation presentations ppt ppts seminar seminars
  lecture lectures lec class classes lab labs session extra guest workshop holiday timetable time table
  submit submission submitted submissions deadline deadlines due last date dates assignment assignments journal journals record records report reports file files
  write ups upload form forms fees registration meeting compulsory mandatory
  extended extend extension postponed postpone rescheduled reschedule shifted shift preponed prepone moved changed revised new old
  the and for from with this that will has have been are was were not now till until upto before after all your our please kindly also dear students everyone hello note notice reminder update important
  today tomorrow tonight day days week next coming
  kal parso hai tak karna karni hoga hogi ko eod midnight noon link sir mam maam
  ${MONTHS.join(' ')} january february march april june july august september october november december
  mon tue wed thu fri sat sun monday tuesday wednesday thursday friday saturday sunday
`.split(/\s+/).filter(Boolean));
function subjectWords(text) {
  return new Set(String(text).toLowerCase().match(/[a-z]{2,}/g)?.filter(w => !NOT_SUBJECT.has(w) && (w.length >= 3 || /^(?:os|cn|ai|ml|ds|se|dl|ip)$/.test(w))) || []);
}
// Short names written in capitals (DBMS, CN, OS): the strongest sign of a subject.
const NOT_ACRONYM = new Set(['am', 'pm', 'eod', 'ok', 'pdf', 'imp', 'ca', 'ut', 'all', 'note', 'pls', 'asap']);
function subjectAcronyms(text) {
  return new Set((String(text).match(/\b[A-Z][A-Z&]{1,5}\b/g) || []).map(w => w.toLowerCase()).filter(w => !NOT_SUBJECT.has(w) && !NOT_ACRONYM.has(w)));
}
function itemNumbers(text) {
  return new Set([...String(text).toLowerCase().matchAll(/\b(?:assignment|assign|unit test|ut|experiment|exp|practical|journal|quiz|test|ca|tutorial|lab|no\.?)\s*[-#]?\s*(\d{1,2})\b(?![/.-]\d)/g)].map(m => m[1]));
}
// Strong evidence only: a shared short name in capitals, two shared subject
// words, or every subject word of the change message found in the old row.
// "Computer Networks" moving does not move "Computer Graphics".
function sameSubject(newText, oldText) {
  const na = subjectAcronyms(newText), oa = subjectAcronyms(oldText);
  if ([...na].some(w => oa.has(w))) return true;
  const nw = subjectWords(newText), ow = subjectWords(oldText);
  const shared = [...nw].filter(w => ow.has(w)).length;
  return shared >= 2 || (nw.size > 0 && shared === nw.size);
}
// "CN" can stand for "Computer Networks", "DBMS" for "Database Management
// Systems" (letters start consecutive words or continue inside one), but "DBMS"
// cannot stand for "Computer Networks lab journal". Either side may be short.
function abbreviates(acr, words) {
  const go = (ai, wi, ci) => {
    if (ai === acr.length) return true;
    if (wi + 1 < words.length && words[wi + 1][0] === acr[ai] && go(ai + 1, wi + 1, 1)) return true;
    const w = words[wi];
    for (let k = ci; k < w.length; k++) if (w[k] === acr[ai] && go(ai + 1, wi, k + 1)) return true;
    return false;
  };
  return words.some((w, s) => w[0] === acr[0] && go(1, s, 1));
}
function couldBeShortFor(a, b) {
  const words = (t) => (String(t).toLowerCase().match(/[a-z]+/g) || []).filter(w => w.length >= 3 && !NOT_SUBJECT.has(w)).slice(0, 40);
  const wa = words(a), wb = words(b);
  return [...subjectAcronyms(a)].some(x => abbreviates(x, wb)) || [...subjectAcronyms(b)].some(x => abbreviates(x, wa));
}
// No different number: "assignment 2" is not "assignment 3"; an unnumbered one fits either.
const numbersCompatible = (a, b) => { const x = itemNumbers(a), y = itemNumbers(b); return !(x.size && y.size && ![...x].some(n => y.has(n))); };
const namesSubject = (t) => subjectWords(t).size > 0 || subjectAcronyms(t).size > 0;
const sameDay = (a, b) => atMidnight(a).getTime() === atMidnight(b).getTime();
// The word for what is due ("quiz", "lab exam" → "exam"): a quiz is not an exam.
const deadlineWord = (t) => (String(t).toLowerCase().match(/\b(quiz|test|viva|exam|mid[- ]?sem|end[- ]?sem|internal|oral|practical|assignment|journal|report|record|write[- ]?up|presentation|ppt|seminar|submission)/) || [])[1] || '';
const numberKey = (t) => [...itemNumbers(t)].sort().join(',');
function markMoved(out) {
  // "DBMS quiz on 21/12 cancelled" after "DBMS quiz on 21/12": the earlier row
  // is called off too. Same sender, kind, deadline word and day, an earlier
  // message, the same subject (strong evidence only), no different number or time.
  // A question ("is it cancelled?") or "not / hasn't been / isn't cancelled" calls nothing off.
  for (const n of out.filter(o => o.item.cancelled)) {
    const t = n.item.text;
    if (!namesSubject(t) || /\?|(?:\bnot|n['’]t|\bnever)\s+(?:(?:been|be|being)\s+)?(?:cancell?ed|called off)/i.test(t) || !deadlineWord(t)) continue;
    for (const o of out) {
      if (o === n || o.order >= n.order || o.item.cancelled || o.item.kind !== n.item.kind) continue;
      if (n.item.sent && o.item.who !== n.item.who) continue;
      if (!sameDay(o.item.date, n.item.date) || deadlineWord(o.item.text) !== deadlineWord(t)) continue;
      if (o.item.hasTime && n.item.hasTime && o.item.date.getTime() !== n.item.date.getTime()) continue;
      if (numbersCompatible(t, o.item.text) && sameSubject(t, o.item.text)) o.item.cancelled = true;
    }
  }
  for (const n of out.filter(o => o.change)) {
    const named = namesSubject(n.item.text);
    const nums = itemNumbers(n.item.text);
    const before = out.filter(o => o !== n && (!o.change || o.item.date < n.item.date) && o.order < n.order && o.item.kind === n.item.kind
      && numbersCompatible(n.item.text, o.item.text));
    const earlier = before.filter(o => !sameDay(o.item.date, n.item.date));
    // "moved to 21/12 at 15:00" after "due 21/12 at 13:00": a new time the same day.
    const retimed = before.filter(o => sameDay(o.item.date, n.item.date) && o.item.hasTime && n.item.hasTime
      && o.item.date.getTime() !== n.item.date.getTime());
    const movedBy = String(n.item.text).slice(0, 300);
    if (named) {
      const hits = [...earlier, ...retimed].filter(o => sameSubject(n.item.text, o.item.text));
      const hit = hits.length > 0;
      // "DBMS assignment extended" with "assignment 1" and "assignment 2" earlier:
      // the subject does not say which one moved.
      const unsure = !nums.size && new Set(hits.map(o => numberKey(o.item.text)).filter(Boolean)).size >= 2;
      for (const o of hits) Object.assign(o.item, unsure ? { mayHaveMoved: new Date(n.item.date), movedBy } : { movedTo: new Date(n.item.date), movedBy });
      // "CN assignment extended" after "Computer Networks assignment due": no
      // shared word. Keep the earlier rows from the same sender so the review
      // can decide with the student's subject list (resolveMoves).
      if (!hit) n.item.linkCands = earlier.filter(o => (!n.item.sent || o.item.who === n.item.who) && couldBeShortFor(n.item.text, o.item.text)).map(o => o.item);
      continue;
    }
    // "Assignment extended to Monday": no subject named. One earlier row from
    // the same sender (any earlier row in pasted text) is the one that moved;
    // with several, each is flagged so the student decides.
    // A move goes to a later day, unless it says preponed (an earlier one).
    const earlierDay = /\bprepon/.test(String(n.item.text).toLowerCase());
    const from = earlier.filter(o => (n.item.sent ? o.item.who === n.item.who : true)
      && (earlierDay ? o.item.date > n.item.date : o.item.date < n.item.date));
    if (from.length === 1) Object.assign(from[0].item, { movedTo: new Date(n.item.date), movedBy });
    else for (const o of from) Object.assign(o.item, { mayHaveMoved: new Date(n.item.date), movedBy });
  }
}

// Runs in the review screen with the student's subjects. guess(text) gives a
// subject name, or 'General' when the text names none it knows.
//  - A move between two different known subjects is dropped.
//  - A change message that matched nothing moves the earlier rows of its own
//    known subject. Otherwise it is flagged changeCheck ("Check which deadline
//    moved") and the rows it could mean say "May have moved" (start unticked).
export function resolveMoves(items, guess) {
  const inList = new Set(items);
  for (const c of items) {
    if (!c.movedBy || !(c.movedTo || c.mayHaveMoved)) continue;
    const a = guess(c.text), b = guess(c.movedBy);
    if (a !== 'General' && b !== 'General' && a !== b) { delete c.movedTo; delete c.mayHaveMoved; delete c.movedBy; }
  }
  for (const n of items) {
    const cands = (n.linkCands || []).filter(o => inList.has(o) && !o.movedTo);
    delete n.linkCands;
    if (!cands.length) continue;
    const movedBy = String(n.text).slice(0, 300);
    const s = guess(n.text);
    const same = s === 'General' ? [] : cands.filter(o => guess(o.text) === s);
    if (same.length) { same.forEach(o => Object.assign(o, { movedTo: new Date(n.date), movedBy })); continue; }
    n.changeCheck = true;
    cands.filter(o => s === 'General' || guess(o.text) === 'General')
      .forEach(o => { if (!o.mayHaveMoved) Object.assign(o, { mayHaveMoved: new Date(n.date), movedBy }); });
  }
  return items;
}

export function extractDeadlines(raw, now = new Date()) {
  return scanChat(raw, now).items;
}

// ── Task mapping ──────────────────────────────────────────────
// Maps a reviewed candidate to the fields saveCustomTasks()/sanitizeTask()
// keep. startTime/endTime are 'HH:MM' and only set when the message had a time.
const KIND_TO_TASK_TYPE = { exam: 'exam', sub: 'assignment', pres: 'project', lec: 'general', oth: 'general' };
const pad2 = (n) => String(n).padStart(2, '0');
export const ymd = (d) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
export const hhmm = (d) => `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;

export function candidateToTaskFields(c) {
  const fields = {
    title: String(c.title || '').slice(0, 150),
    taskType: KIND_TO_TASK_TYPE[c.kind] || 'general',
    dueDate: ymd(c.date),
    description: String(c.text || '').slice(0, 300),
    source: 'whatsapp',
  };
  if (c.hasTime) {
    fields.startTime = hhmm(c.date);
    if (c.end) fields.endTime = hhmm(c.end);
  }
  return fields;
}

// ── Calendar export (.ics) ────────────────────────────────────
// India has no DST, so a fixed +05:30 VTIMEZONE is exact.
function icsEscape(s) {
  return String(s).replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
}
// RFC 5545: lines longer than 75 octets are folded with CRLF + space.
function icsFold(line) {
  const bytes = new TextEncoder().encode(line);
  if (bytes.length <= 75) return line;
  const parts = [];
  let cur = '', curLen = 0;
  for (const ch of line) {
    const len = new TextEncoder().encode(ch).length;
    if (curLen + len > (parts.length ? 74 : 75)) { parts.push(cur); cur = ''; curLen = 0; }
    cur += ch; curLen += len;
  }
  parts.push(cur);
  return parts.join('\r\n ');
}
const icsLocal = (d) => `${ymd(d).replace(/-/g, '')}T${pad2(d.getHours())}${pad2(d.getMinutes())}00`;

export function buildIcs(candidates, now = new Date()) {
  const stamp = now.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
  const lines = [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Clarity Desk//WhatsApp import//EN', 'CALSCALE:GREGORIAN',
    'BEGIN:VTIMEZONE', 'TZID:Asia/Kolkata',
    'BEGIN:STANDARD', 'DTSTART:19700101T000000', 'TZOFFSETFROM:+0530', 'TZOFFSETTO:+0530', 'TZNAME:IST', 'END:STANDARD',
    'END:VTIMEZONE',
  ];
  candidates.forEach((c, i) => {
    lines.push('BEGIN:VEVENT', `UID:${c.id || `wa-${i}`}-${stamp}@clarity-desk`, `DTSTAMP:${stamp}`);
    if (c.hasTime) {
      const end = c.end || new Date(c.date.getTime() + 60 * 60 * 1000);
      lines.push(`DTSTART;TZID=Asia/Kolkata:${icsLocal(c.date)}`, `DTEND;TZID=Asia/Kolkata:${icsLocal(end)}`);
    } else {
      const next = addDays(atMidnight(c.date), 1);
      lines.push(`DTSTART;VALUE=DATE:${ymd(c.date).replace(/-/g, '')}`, `DTEND;VALUE=DATE:${ymd(next).replace(/-/g, '')}`);
    }
    lines.push(`SUMMARY:${icsEscape(c.title)}`);
    if (c.text) lines.push(`DESCRIPTION:${icsEscape(String(c.text).slice(0, 300))}`);
    lines.push('END:VEVENT');
  });
  lines.push('END:VCALENDAR');
  return lines.map(icsFold).join('\r\n') + '\r\n';
}
