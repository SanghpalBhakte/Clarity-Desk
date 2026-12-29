// ==================================================================
// Clarity Desk: "Skip a day?", the calendar behind Today's line
// ==================================================================
// app.js imports this the first time the line is tapped; sw.js precaches it, so it works offline.
// It draws inside the shared class sheet. Every number comes from app.js (skipDayData, skipDayCost,
// skipDayMustGo), the same calculation as the line, so the two cannot disagree.
// It only reads: the crossed-off days live in `off` and are gone when the sheet is opened again.
// Names, task titles and typed words are escaped before they are shown.
// Typed days cross days off; anything else is answered by desk-assistant.js, right here.
// ==================================================================

export function createSkipDay(deps) {
  const {
    DAY_NAMES, DAY_SHORT, MONTH_NAMES, allTasks, closeSheet, escAttr_cd, escHtml_cd, formatDisplayTime, icons, loadClarityAssistant,
    showBaselineModal, skipDayCost, skipDayData, skipDayKeys, skipDayMustGo, skipDayWalk
  } = deps;

  let off = new Set(), told = '', drawn = '', data = null, asked = 0;
  const reset = () => { off = new Set(); told = ''; drawn = ''; asked++; const f = document.querySelector('#c2-sheet .sk'); if (f) f.remove(); };

  const pct = (a, h) => (h ? Math.floor((a * 100) / h) : 0);
  const list = (a) => (a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')} and ${a[a.length - 1]}`);
  const dm = (d) => `${d.date.getDate()} ${MONTH_NAMES[d.date.getMonth()]}`;
  const wd = (d) => DAY_SHORT[d.date.getDay()];
  const dayOf = (x) => data.days.find(d => d.dateStr === x.key.slice(0, 10));
  // "Thu", or "Thu 7 Jan" when the picked days have more than one Thursday.
  const label = (d, among) => (among.filter(o => o.date.getDay() === d.date.getDay()).length > 1 ? `${wd(d)} ${dm(d)}` : wd(d));
  const row = (cls, name, line, side) => `<li${cls ? ` class="${cls}"` : ''}><span><b>${escHtml_cd(name)}</b><small>${escHtml_cd(line)}</small></span><span>${side}</span></li>`;

  function cell(d, columns) {
    const n = d.date.getDate(), today = d.dateStr === data.today;
    if (!d.classes.length) {
      const word = d.off && !d.past ? 'Break' : '';
      return `<div class="sk-d none${today ? ' today' : ''}"><b>${n}</b>${word ? `<small>${word}</small>` : ''}</div>`;
    }
    const gone = off.has(d.dateStr), cost = skipDayCost(data, off, d.dateStr), one = cost[0];
    const name = (c, key) => (c.id === 'overall' ? 'Overall' : data.subjects[c.id][key]);
    const word = gone ? '' : !one ? 'OK' : one.why === 'unknown' ? 'No counts' : `${name(one, 'short')}${cost.length > 1 ? ` +${cost.length - 1}` : ''}`;
    const low = cost.filter(c => c.why === 'under').map(c => name(c, 'name')), blank = cost.filter(c => c.why === 'unknown').map(c => name(c, 'name'));
    const say = gone ? 'Crossed off.' : !one ? 'Safe to miss.' : [low.length ? `${list(low)} would be under target.` : '', blank.length ? `No attendance saved for ${list(blank)}.` : ''].filter(Boolean).join(' ');
    return `<button type="button" class="sk-d${today ? ' today' : ''}${gone ? ' gone' : !one ? ' ok' : low.length ? ' no' : ''}" data-day="${d.dateStr}" aria-pressed="${gone}" aria-label="${escAttr_cd(`${today ? 'Today, ' : ''}${DAY_NAMES[d.date.getDay()]} ${dm(d)}, ${d.classes.length} class${d.classes.length === 1 ? '' : 'es'}. ${say}`)}"><b>${n}</b>${gone
      ? '<svg viewBox="0 0 60 24" preserveAspectRatio="none" aria-hidden="true"><path d="M3 3C20 9 38 15 57 21"/><path d="M56 3C42 8 20 15 4 21"/></svg>' : `<small>${escHtml_cd(word)}</small>`}</button>`;
  }

  // The answer in words, and the rows under the calendar.
  function answer() {
    const subs = Object.values(data.subjects), open = data.days.filter(d => d.classes.length), picked = open.filter(d => off.has(d.dateStr));
    if (!open.length) return { big: 'No classes to miss', sub: 'Nothing is left on your timetable in these three weeks.', rows: '' };
    if (!subs.some(s => s.held)) return { lead: 'One thing first', big: 'Add your counts', sub: 'Copy them once from your college portal. Then every day here says if you can miss it.', rows: '<button type="button" class="c2-opt" data-counts>Add attendance</button>' };
    if (!picked.length) {
      const next = open.find(d => d.dateStr > data.today && !skipDayCost(data, new Set(), d.dateStr).length);
      const low = Object.keys(data.subjects).filter(id => data.subjects[id].held && data.subjects[id].attended * 100 < data.subjects[id].target * data.subjects[id].held);
      const rows = low.map(id => {
        const s = data.subjects[id]; let a = s.attended, h = s.held, back = null;
        for (const d of open) { for (const x of d.classes) if (x.id === id) { a++; h++; } if (a * 100 >= s.target * h) { back = d; break; } }
        return row('go', s.name, back ? `Back at ${s.target}% on ${wd(back)} ${dm(back)} if you go to all` : `Not back at ${s.target}% in these three weeks`, `<em class="low">${pct(s.attended, s.held)}%</em>`);
      }).join('');
      return { lead: next ? 'Next safe day to miss' : 'These three weeks', big: next ? `${wd(next)} ${dm(next)}` : 'No safe day yet', sub: next ? 'Tap the days you want off.' : 'Go to everything for now.',
        rows: rows ? `<ul class="sk-rows">${rows}</ul>` : '<p class="sk-note">A name on a day means that subject would drop under your target.</p>' };
    }
    const missed = skipDayKeys(data, off), walk = skipDayWalk(data, missed), go = skipDayMustGo(data, off), n = picked.length;
    const blank = Object.keys(walk.subjects).filter(id => walk.subjects[id].missed.length && !data.subjects[id].held);
    const targets = new Set([...subs.map(s => s.target), data.overall.target]), at = targets.size === 1 ? `${data.overall.target}% or more` : 'its target';
    const lead = n === 1 ? `${DAY_NAMES[picked[0].date.getDay()]} ${dm(picked[0])} off` : n < 4 ? `${list(picked.map(d => label(d, picked)))} off` : `${n} days off`;
    const names = [...new Set(go.map(x => x.id))];
    // Already low and not met on these days: missing them doesn't hurt it, but it isn't fine either.
    const low = Object.keys(walk.subjects).filter(id => { const s = walk.subjects[id]; return data.subjects[id].held && !s.missed.length && s.attended * 100 < data.subjects[id].target * s.held; });
    const still = !low.length ? '' : low.length === 1 ? ` ${data.subjects[low[0]].name} is still under ${data.subjects[low[0]].target}%.` : ` ${low.length} other subjects are still low.`;
    let big, sub;
    if (!go.length) {
      big = blank.length ? 'Not sure yet' : n === 1 ? 'Yes, you can miss it' : 'Yes, you can miss them';
      sub = blank.length ? `No attendance saved for ${list(blank.map(id => data.subjects[id].name))}.` : `Every subject you miss stays at ${at}.${still}`;
    } else if (go.length === missed.size) { big = 'No, go in'; sub = n === 1 ? 'You need every class that day.' : 'You need every class on those days.'; }
    else {
      big = go.length === 1 ? `Go to ${data.subjects[go[0].id].short} on ${label(dayOf(go[0]), picked)}` : names.length === 1 ? `Go to ${go.length} ${data.subjects[names[0]].short} classes` : `Go to ${go.length} classes`;
      sub = blank.length ? `No attendance saved for ${list(blank.map(id => data.subjects[id].name))}, so check that first.` : 'You can miss the rest.';
    }
    const days = (xs) => list([...new Set(xs.map(x => label(dayOf(x), picked)))]);
    const ids = Object.keys(walk.subjects).filter(id => walk.subjects[id].missed.length).sort((a, b) => names.includes(b) - names.includes(a) || pct(walk.subjects[a].attended, walk.subjects[a].held) - pct(walk.subjects[b].attended, walk.subjects[b].held));
    const rows = ids.map(id => {
      const s = data.subjects[id], w = walk.subjects[id], g = go.filter(x => x.id === id);
      const line = g.length === 1 ? `Go ${days(g)}, ${formatDisplayTime(g[0].c.time)}${g[0].c.room ? `, ${g[0].c.room}` : ''}` : g.length ? `Go ${days(g)}${g.length > new Set(g.map(x => x.key.slice(0, 10))).size ? `, ${g.length} classes` : ''}` : `Miss ${days(w.missed)}`;
      return row(g.length ? 'go' : '', s.name, line, s.held ? `${pct(s.attended, s.held)}% → <em${w.under ? ' class="low"' : ''}>${pct(w.attended, w.held)}%</em>` : 'No counts');
    }).join('');
    const due = allTasks().filter(t => t.status === 'pending' && !t.noDeadline && off.has(t.dueDate)).map(t => row('', t.title, t.subject || 'Task', `Due ${label(data.days.find(d => d.dateStr === t.dueDate), picked)}`)).join('');
    return { lead, big, sub, rows: `<ul class="sk-rows">${rows}${due}</ul><p class="sk-note">% if you miss everything on ${n === 1 ? 'that day' : 'those days'} and go to the rest.</p>` };
  }

  function parts() {
    data = skipDayData();
    const can = new Set(data.days.filter(d => d.classes.length).map(d => d.dateStr));
    off = new Set([...off].filter(d => can.has(d)));   // midnight, or a class just marked
    const cols = [1, 2, 3, 4, 5, 6, 0].filter(w => (w > 0 && w < 6) || data.days.some(d => d.date.getDay() === w && d.classes.length));
    const a = answer();
    return {
      say: `${a.lead ? `<p class="c2-wb-lead">${escHtml_cd(a.lead)}</p>` : ''}<p class="c2-wb-big">${escHtml_cd(a.big)}</p><p class="c2-wb-lead">${escHtml_cd(a.sub)}</p>`,
      cal: `<div class="sk-wk" aria-hidden="true">${cols.map(w => `<span>${DAY_SHORT[w]}</span>`).join('')}</div><div class="sk-days">${data.days.filter(d => cols.includes(d.date.getDay())).map(d => cell(d)).join('')}</div>`,
      cols: cols.length,
      more: (off.size ? '<button type="button" class="sk-clear" data-clear>Clear days</button>' : '')
        + (told ? `<div class="sk-told cd-msg-bot"><div class="cd-bubble">${told}</div></div>` : a.rows)
        + (data.unmarked ? `<p class="sk-note">${data.unmarked} class${data.unmarked === 1 ? '' : 'es'} this week ${data.unmarked === 1 ? "isn't" : "aren't"} marked yet, so a % here may be a little off.</p>` : '')
    };
  }

  // The first draw may throw: app.js then opens Quick check. Later ones (each minute, each tap) keep what is on screen.
  function paint(sheet) {
    let root = sheet.querySelector('.sk'), p;
    try { p = parts(); } catch (e) { if (!root) throw e; console.warn('Skip a day:', e); return; }
    if (!root) {
      sheet.innerHTML = `<div class="c2-grab" aria-hidden="true"></div><button type="button" class="c2-x" data-c2-close aria-label="Close">${icons.x()}</button>
        <div class="sk"><h3 id="c2-sheet-title">Skip a day?</h3><div class="sk-say" aria-live="polite"></div><div class="sk-cal"></div><div class="sk-more"></div>
        <form class="sk-ask"><input type="text" aria-label="Type days or a question" placeholder="Thu and Fri, or what's due" autocomplete="off" maxlength="120"><button>Ask</button></form></div>`;
      root = sheet.querySelector('.sk');
      root.addEventListener('click', tap);
      root.querySelector('form').addEventListener('submit', (e) => { e.preventDefault(); const i = root.querySelector('input'), q = i.value.trim(); if (q) { i.value = ''; i.blur(); ask(q); } });
    }
    const now = JSON.stringify(p);
    if (now === drawn) return;
    drawn = now;
    const had = root.contains(document.activeElement) ? document.activeElement.dataset.day : '';
    root.style.setProperty('--sk-cols', p.cols);
    root.querySelector('.sk-say').innerHTML = p.say;
    root.querySelector('.sk-cal').innerHTML = p.cal;
    root.querySelector('.sk-more').innerHTML = p.more;
    if (had) root.querySelector(`[data-day="${had}"]`)?.focus({ preventScroll: true });
  }
  const repaint = () => { const sheet = document.getElementById('c2-sheet'); if (sheet && sheet.querySelector('.sk')) paint(sheet); };

  function tap(e) {
    const day = e.target.closest('[data-day]');
    if (day) { const d = day.dataset.day; if (!off.delete(d)) off.add(d); told = ''; asked++; repaint(); return; }
    if (e.target.closest('[data-clear]')) { off = new Set(); told = ''; asked++; repaint(); document.querySelector('#c2-sheet .sk-d[data-day]')?.focus({ preventScroll: true }); return; }
    if (e.target.closest('[data-counts]')) { closeSheet(true); showBaselineModal(null, 'manual'); }
  }

  // The dates a question names, inside these three weeks: "thu and fri", "monday to wednesday", "31 dec", "tomorrow", "next week", "3 days".
  function daysIn(text) {
    const ahead = data.days.filter(d => !d.past), out = new Set(), add = (d) => { if (d) out.add(d.dateStr); };
    const names = '(sun(?:day)?|mon(?:day)?|tue(?:s(?:day)?)?|wed(?:nesday)?|thu(?:r(?:s(?:day)?)?)?|fri(?:day)?|sat(?:urday)?)';
    // A day name is the next one after today; with "next week", the one in that week.
    const monday = ahead.find(d => d.date.getDay() === 1 && d.dateStr > data.today), inNext = /\bnext week\b/.test(text) && monday;
    const next = (w, from) => ahead.find(d => d.date.getDay() === w && (from || inNext ? d.dateStr >= (from || monday.dateStr) : d.dateStr > data.today));
    const w = (s) => DAY_NAMES.findIndex(n => n.toLowerCase().startsWith(s.slice(0, 3)));
    let rest = text.replace(new RegExp(`\\b${names}\\s*(?:to|till|until|through|-)\\s*${names}\\b`, 'g'), (_, a, b) => {
      const from = next(w(a)), to = from && next(w(b), from.dateStr);
      if (to) ahead.filter(d => d.dateStr >= from.dateStr && d.dateStr <= to.dateStr).forEach(add);
      return ' ';
    });
    rest = rest.replace(new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)?\\s+(${MONTH_NAMES.join('|')})[a-z]*\\b`, 'gi'), (_, n, m) => {
      add(ahead.find(d => d.date.getDate() === +n && MONTH_NAMES[d.date.getMonth()].toLowerCase() === m.toLowerCase())); return ' ';
    });
    let first = null;
    rest = rest.replace(new RegExp(`\\b${names}\\b`, 'g'), (_, a) => { const d = next(w(a)); first = first || d; add(d); return ' '; });
    if (/\btoday\b/.test(rest)) add(first = ahead.find(d => d.dateStr === data.today));
    if (/\b(tomorrow|tmrw|tmr|tmw)\b/.test(rest)) add(first = ahead.find(d => d.dateStr > data.today));
    if (inNext && !out.size) data.days.filter(d => d.dateStr >= monday.dateStr).slice(0, 7).forEach(add);
    if (/\bthis week\b/.test(rest) && !out.size) ahead.filter(d => !monday || d.dateStr < monday.dateStr).forEach(add);
    const some = rest.match(/\b(\d{1,2}|two|three|four|five) days?\b/);
    if (some) {
      const n = +some[1] || { two: 2, three: 3, four: 4, five: 5 }[some[1]], from = first || ahead.find(d => d.dateStr > data.today);
      if (from) ahead.filter(d => d.dateStr >= from.dateStr && d.classes.length).slice(0, n).forEach(add);
    }
    rest = rest.replace(/\b(today|tomorrow|tmrw|tmr|tmw|next|this|week|\d{1,2}|two|three|four|five|days?|and|or|on|for|to|from|the|please|both)\b|[^a-z]/g, ' ').trim();
    return { days: [...out], only: !rest };
  }

  async function ask(q) {
    const turn = ++asked, text = q.toLowerCase();
    const show = (html) => { if (turn !== asked) return; told = html; repaint(); document.querySelector('#c2-sheet .sk-told')?.scrollIntoView({ block: 'nearest' }); };
    const away = /\b(skip|miss|bunk|leave|off|home|away|trip|absent|travel\w*|holiday|not (?:coming|going))\b/.test(text) && !/^\s*(when|what|which|how)\b/.test(text);
    const { days, only } = daysIn(text);
    let desk = null;
    try { desk = await loadClarityAssistant(); } catch (_) { /* days still work without it */ }
    if (turn !== asked) return;
    const subject = desk ? desk.understand(q).subject : null;
    if ((away || only) && !subject && days.length) {
      const can = new Set(data.days.filter(d => d.classes.length).map(d => d.dateStr)), yes = days.filter(d => can.has(d));
      if (!yes.length) { show('No classes then, so nothing to miss.'); return; }
      off = new Set(yes); told = ''; repaint();
      document.getElementById('c2-sheet')?.scrollTo({ top: 0 });
      return;
    }
    show(desk ? desk.respond(q) : 'That answer could not load. Check your connection and try again.');
  }

  // A button in an answer that opens a page or a form closes the sheet first, or the form would open behind it.
  document.addEventListener('click', (e) => {
    const b = e.target && e.target.closest ? e.target.closest('#c2-sheet .sk-told button, #c2-sheet .sk-told a') : null;
    const does = b ? b.getAttribute('onclick') || '' : '';
    if (does && !does.includes('sendAssistantMessage')) closeSheet(true);
  }, true);

  return { paint, ask, reset };
}
