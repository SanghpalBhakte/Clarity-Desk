// First-run tours. Loaded only when a student taps Tour the full app or Tour
// Today (import() in app.js; precached by sw.js so it works offline).
// They dim the real page and light up one real thing at a time, with a short
// bubble: Tour the full app walks the tabs (phone) or sidebar (laptop); Tour
// Today walks Today itself, with two small display-only demos. Nothing
// here reads or writes stored data; the name comes in from app.js and is set
// with textContent.

const APP_STOPS = [
  { targets: ['.bottom-nav-item[data-nav="dashboard"]', '#sidebar-dashboard'],
    title: (n) => (n ? `Okay ${n}, this is Today` : 'This is Today'),
    text: "Your next class and anything due soon. Open the app and it's right here." },
  { targets: ['.bottom-nav-item[data-nav="timetable"]', '#sidebar-timetable'],
    title: () => 'Your timetable',
    text: 'Your whole week of classes. Tap a class to say if you went.' },
  { targets: ['.bottom-nav-item[data-nav="subjects"]', '#sidebar-subjects'],
    title: () => 'Subjects',
    text: 'Every subject gets its own page for notes, links and files.' },
  { targets: ['.bottom-nav-item[data-nav="assignments"]', '#sidebar-assignments'],
    title: () => 'Tasks',
    text: 'Homework, assignments, exams. Just type "lab report Friday" and it\'s saved.' },
  { targets: ['#bnav-more', '#sidebar-calendar'],
    title: () => 'Everything else',
    text: (onSidebar) => (onSidebar
      ? 'Calendar, study vault and settings are all in this sidebar.'
      : 'Calendar, study vault, settings and backups live in here.') },
  { targets: ['.c2-empty'], last: true,
    title: (n) => (n ? `That's the tour, ${n}!` : "That's the tour!"),
    text: 'Add your timetable now, or choose Later to start with a deadline.' }
];
// Tour Today: Today on a new desk. A target "a+b" lights both at once.
const reduced = () => window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
const TODAY_STOPS = [
  { targets: ['.c2-empty-strip'],
    title: () => 'Your day, at a glance',
    text: "Add a timetable and your classes line up here: what's on now and what's next.",
    // Pretend classes slide into the empty strip (inside the spotlight, never the page).
    enter: (spot) => {
      const g = document.createElement('div');
      g.className = 'tour-ghosts';
      g.setAttribute('aria-hidden', 'true');
      for (const t of ['9:00 AM English', '11:00 AM Maths', '2:00 PM Lab']) {
        const c = document.createElement('span'); c.className = 'tour-ghost'; c.textContent = t; g.appendChild(c);
      }
      spot.appendChild(g);
      return () => g.remove();
    } },
  { targets: ['.c2-empty .c2-rows'],
    title: () => 'Two ways to start',
    text: 'Add your timetable or type one deadline. You can add attendance later.' },
  { targets: ['.today-qa'],
    title: () => 'Just type what\'s due',
    text: "Write it the way you'd say it. Clarity Desk finds the day before you save.",
    // Types an example so the day it finds flips in, then clears it. Never added.
    enter: (spot, [box]) => {
      const input = box.querySelector('#quick-add-input');
      const read = () => window.todayReadDue && window.todayReadDue(input);
      if (!input) return () => {};
      const text = 'Assignment due Friday';
      let n = 0, timer = 0;
      if (reduced()) { input.value = text; read(); }
      else {
        timer = setTimeout(function step() {
          input.value = text.slice(0, ++n); read();
          if (n < text.length) timer = setTimeout(step, 55);
        }, 350);
      }
      return () => { clearTimeout(timer); input.value = ''; read(); };
    } },
  { targets: ['[aria-label="Open Quick check"]'],
    title: () => 'Quick check',
    text: 'Ask things like "Can I skip tomorrow?" It answers from your own timetable, attendance and tasks.' },
  // Only once there is attendance: a stop with nothing to point at is left out.
  { targets: ['.c2-att-btn'],
    title: () => 'Skip a day?',
    text: 'This names the next day you can miss. Tap it to see the next three weeks.' },
  // Sidebar first: the phone bar is fixed, so it counts as on screen on laptops too.
  { targets: ['#sidebar-timetable+#sidebar-assignments', '.bottom-nav'],
    title: () => 'Everything else',
    text: (onSidebar) => (onSidebar
      ? 'Timetable, Subjects and Tasks. Calendar, Vault and Settings are further down.'
      : 'Timetable, Subjects and Tasks. Calendar, Vault and Settings are in More.') },
  { targets: ['.c2-empty .c2-face'], last: true,
    title: () => "That's Today",
    text: 'Add your timetable now, or choose Later to start with a deadline.' }
];
const PAD = 6;
const EDGE = 12;

const visible = (sel) => [...document.querySelectorAll(sel)].find(el => el.offsetParent !== null || getComputedStyle(el).position === 'fixed');
// "a+b": every part must be on screen; the spotlight covers them all.
const resolve = (sel) => { const parts = sel.split('+').map(visible); return parts.every(Boolean) ? parts : null; };
const rectOf = (els) => {
  const rs = els.map(el => el.getBoundingClientRect());
  const left = Math.min(...rs.map(r => r.left)), top = Math.min(...rs.map(r => r.top));
  const right = Math.max(...rs.map(r => r.right)), bottom = Math.max(...rs.map(r => r.bottom));
  return { left, top, right, bottom, width: right - left, height: bottom - top };
};

export function startTour({ name = '', track = () => {}, onDone = () => {}, kind = 'app' } = {}) {
  const STOPS = kind === 'today' ? TODAY_STOPS : APP_STOPS;
  const tag = kind === 'today' ? 'today-' : '';
  document.getElementById('tour-root')?.remove();
  const before = document.activeElement;
  const root = document.createElement('div');
  root.id = 'tour-root';
  root.innerHTML = `
    <div class="tour-block"></div>
    <div class="tour-spot" aria-hidden="true"></div>
    <div class="tour-bubble" role="dialog" aria-modal="true" aria-labelledby="tour-title" aria-describedby="tour-text">
      <div class="tour-count"></div>
      <div class="tour-title" id="tour-title"></div>
      <div class="tour-text" id="tour-text"></div>
      <div class="tour-actions">
        <button type="button" class="tour-skip"></button>
        <button type="button" class="btn btn-sm btn-primary tour-next"></button>
      </div>
    </div>`;
  document.body.appendChild(root);
  const spot = root.querySelector('.tour-spot');
  const bubble = root.querySelector('.tour-bubble');
  const els = {
    count: root.querySelector('.tour-count'), title: root.querySelector('.tour-title'), text: root.querySelector('.tour-text'),
    skip: root.querySelector('.tour-skip'), next: root.querySelector('.tour-next')
  };

  let i = -1, target = null, frame = 0, last = '', undo = null;
  const leave = () => { if (undo) { undo(); undo = null; } };
  // Number only the stops this screen has, so the count never skips.
  const counted = STOPS.filter(s => !s.last && s.targets.some(resolve));

  const place = () => {
    // A re-render can swap the element out; find it again and keep going.
    if (target && !target.every(el => el.isConnected)) target = resolve(spot.dataset.target);
    if (!target) { frame = requestAnimationFrame(place); return; }
    const r = rectOf(target);
    const key = `${r.left},${r.top},${r.width},${r.height},${innerWidth},${innerHeight}`;
    if (key !== last) {
      last = key;
      Object.assign(spot.style, { left: `${r.left - PAD}px`, top: `${r.top - PAD}px`, width: `${r.width + PAD * 2}px`, height: `${r.height + PAD * 2}px` });
      const bw = bubble.offsetWidth, bh = bubble.offsetHeight, vw = innerWidth, vh = innerHeight;
      let left, top;
      if (r.width < vw / 3 && r.right + PAD + 16 + bw <= vw - EDGE && r.height < vh / 3 && r.left < vw / 3) {
        left = r.right + PAD + 16; top = r.top + r.height / 2 - bh / 2; // beside the sidebar
      } else {
        left = r.left + r.width / 2 - bw / 2;
        top = r.top - PAD - 14 - bh >= EDGE ? r.top - PAD - 14 - bh : r.bottom + PAD + 14;
      }
      bubble.style.left = `${Math.min(Math.max(EDGE, left), vw - bw - EDGE)}px`;
      bubble.style.top = `${Math.min(Math.max(EDGE, top), vh - bh - EDGE)}px`;
    }
    frame = requestAnimationFrame(place);
  };

  const end = (how) => {
    cancelAnimationFrame(frame);
    leave();
    document.removeEventListener('keydown', onKey, true);
    root.remove();
    // Hand focus back to where it was, or to the page, never to nothing.
    const back = before && before.isConnected && before !== document.body ? before : document.querySelector('.c2-empty .c2-face, main, #app');
    if (back) { if (!back.hasAttribute('tabindex') && !/^(BUTTON|A|INPUT|SELECT|TEXTAREA)$/.test(back.tagName)) back.setAttribute('tabindex', '-1'); back.focus(); }
    track(how === 'skip' ? 'tour_skipped' : 'tour_done');
    onDone(how);
  };

  const show = (to, dir = 1) => {
    for (let j = to; j >= 0 && j < STOPS.length; j += dir) {
      const stop = STOPS[j];
      const sel = stop.targets.find(resolve);
      if (!sel) continue;
      leave();
      i = j; target = resolve(sel); last = '';
      if (stop.last || kind === 'today') target[0].scrollIntoView({ block: 'center', behavior: reduced() ? 'auto' : 'smooth' });
      spot.dataset.target = sel;
      els.count.textContent = stop.last ? '' : `${counted.indexOf(stop) + 1} of ${counted.length}`;
      els.title.textContent = stop.title(name);
      els.text.textContent = typeof stop.text === 'function' ? stop.text(sel.startsWith('#sidebar')) : stop.text;
      els.skip.textContent = stop.last ? 'Later' : 'Skip tour';
      els.next.textContent = stop.last ? "Let's do it" : 'Next';
      track('tour_step', tag + String(j + 1));
      bubble.classList.remove('is-step'); void bubble.offsetWidth; bubble.classList.add('is-step');
      cancelAnimationFrame(frame); place();
      if (stop.enter) undo = stop.enter(spot, target);
      els.next.focus();
      return true;
    }
    return false;
  };

  const next = () => {
    if (STOPS[i] && STOPS[i].last) { end('done'); window.showAddTimetableChoice && window.showAddTimetableChoice(); return; }
    if (!show(i + 1)) end('done');
  };
  const onKey = (e) => {
    if (e.key === 'Tab') {
      // aria-modal: keep focus on the bubble's two buttons.
      e.preventDefault();
      (document.activeElement === els.next ? els.skip : els.next).focus();
    } else if (e.key === 'Escape') { e.preventDefault(); end('skip'); }
    else if (e.key === 'ArrowRight') { e.preventDefault(); next(); }
    else if (e.key === 'ArrowLeft') { e.preventDefault(); show(i - 1, -1); }
  };

  els.next.addEventListener('click', next);
  els.skip.addEventListener('click', () => end(STOPS[i] && STOPS[i].last ? 'done' : 'skip'));
  document.addEventListener('keydown', onKey, true);
  if (!show(0)) end('done');
}
