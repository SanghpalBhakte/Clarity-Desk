// Messages in the open tab: the tab grows, says one short thing, holds one action, then
// goes back to its name. Loaded after start-up (init in app.js; precached by sw.js).
// app.js keeps the queue, the clock, the announcements and Undo. This file only draws, and
// hands a message back (toBox) when the tab cannot show it.
// Spec: docs/superpowers/specs/2026-12-25-tab-answers-design.md
//
// What must stay true, so a message can never break the nav bar:
// - the tabs, their onclick and navigate() are never changed; this is one extra element;
// - it lets every tap through unless it holds an action;
// - with no message there is no element and no class: the bar is exactly the plain bar.

const CSS = `
.cd-say{position:absolute;z-index:3;border:0;margin:0;padding:0;border-radius:99px;overflow:hidden;font-family:inherit;font-weight:600;background:var(--c2-on-bg);color:var(--c2-on-ink);pointer-events:none;-webkit-tap-highlight-color:transparent;touch-action:manipulation;transition:left .38s var(--ease-calm),width .38s var(--ease-calm),top .38s var(--ease-calm),height .38s var(--ease-calm),background-color .3s,color .3s}
.cd-say[data-phase=do]{pointer-events:auto;cursor:pointer;font-weight:700}
.cd-say:focus-visible{outline:3px solid var(--c2-ring);outline-offset:2px}
.cd-say[data-phase=win]{background:var(--c2-ok);color:#fff}
[data-theme="midnight-ink"] .cd-say[data-phase=win]{color:#111214}
.cd-say .g{position:absolute;inset:0;transform:scaleX(0);transform-origin:0 0;background:color-mix(in srgb,var(--c2-on-bg) 76%,var(--c2-on-ink))}
.cd-say .w{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;white-space:pre;font-variant-numeric:tabular-nums}
.cd-say .w svg{width:1em;height:1em;margin-right:.35em;fill:none;stroke:currentColor;stroke-width:2.6;stroke-linecap:round;stroke-linejoin:round;stroke-dasharray:1}
.cd-say .n{line-height:1.3}
.cd-say .roll{display:inline-block;height:1.3em;overflow:hidden;vertical-align:top;-webkit-mask:linear-gradient(transparent,#000 14%,#000 86%,transparent);mask:linear-gradient(transparent,#000 14%,#000 86%,transparent)}
.cd-say .roll span,.cd-say .roll i{display:block;font-style:normal}
.cd-say .roll span{padding-top:.15em}
.cd-say .roll i{height:1em;line-height:1}
.cd-say[data-phase=do]:active .w{transform:scale(.95)}
.cd-was{position:absolute!important;z-index:2;margin:0!important;overflow:hidden;pointer-events:none!important}
.bottom-nav.cd-on .bottom-nav-item.active{min-width:var(--cd-w)!important;flex-shrink:0!important}
.bottom-nav .cd-pill{position:absolute;inset:0;z-index:-1;background:var(--c2-on-bg);pointer-events:none}
.bottom-nav.cd-glide .bottom-nav-item.active{background:none!important}
.bottom-nav .bottom-nav-item>*{pointer-events:none}
.bottom-nav.cd-big .bottom-nav-item:not(.active){opacity:.4}
.sidebar .cd-lab{visibility:hidden!important}
.sidebar .cd-say{background:transparent;color:var(--c2-ink);border-radius:8px;transform-origin:0 50%}
.sidebar .cd-say[data-phase=win]{background:transparent;color:var(--c2-ok)}
.sidebar .cd-say .w{justify-content:flex-start}
.sidebar .cd-say .g{display:none}
@media(prefers-reduced-motion:reduce){.cd-say{transition:none}}`;

const CALM = 'cubic-bezier(.16,1,.3,1)';
const ROLL = 1100;     // how long the digits take to reach the new number
const TICK = '<svg viewBox="0 0 20 20" aria-hidden="true"><path pathLength="1" d="M4 10.8l4.2 4.2L16.5 5.5"/></svg>';

// When each part shows, in ms after the tap. The first 600 ms belong to the page's own reply
// (tab.lead changes that). Then the words, the whole bar for a rare win, and the held action.
export function timeline(tab, hasAction) {
  const at = tab.lead ?? 600;
  const steps = [{ phase: 'say', at, until: tab.win ? at + 1800 : tab.sayUntil ?? 4000 }];
  const add = (phase, ms) => { const from = steps[steps.length - 1].until; steps.push({ phase, at: from, until: from + ms }); };
  if (tab.win) add('win', 3400);
  if (hasAction) add('do', tab.hold ?? 8000);
  return { steps, total: steps[steps.length - 1].until };
}

// The digits each place passes through on the way from one number to the next.
export function digitSteps(from, to) {
  const was = from.padStart(to.length).slice(-to.length), up = parseFloat(to) > parseFloat(from);
  return [...to].map((c, i) => {
    const old = was[i].trim();
    if (c === '.' || old === c) return [c];
    if (!/\d/.test(old)) return ['', c];
    const list = [old];
    while (list[list.length - 1] !== c) list.push(String((+list[list.length - 1] + (up ? 1 : 9)) % 10));
    return list;
  });
}

export function createTabAnswer({ toBox, run, pause, resume, haptic }) {
  const nav = document.querySelector('.bottom-nav'), side = document.querySelector('.sidebar');
  const css = document.createElement('style');
  css.textContent = CSS;
  document.head.append(css);
  const el = document.createElement('button');
  el.type = 'button';
  el.className = 'cd-say';
  const pen = document.createElement('canvas').getContext('2d');
  let cur = null, steps = [], step = null, tab = null, timer = 0, guard = 0, shade = null, leaving = null, landing = 0, hints = 0, touch = null;

  const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const seen = (e) => !!e && e.getClientRects().length > 0 && getComputedStyle(e).visibility !== 'hidden';
  const host = () => (seen(nav) ? nav : seen(side) ? side : null);
  const openTab = (h) => { const a = h && h.querySelector('.active'); return seen(a) ? a : null; };
  const nameOf = (a) => [...a.querySelectorAll('span')].find((s) => (seen(s) || s.classList.contains('cd-lab')) && s.textContent.trim());
  // A sheet, the welcome, or typing on a touch screen: the bar is covered or not being looked at.
  const busy = () => !!document.querySelector('.modal-backdrop, #onboarding-backdrop, html.more-sheet-open, body.c2-sheeted, body.st-open')
    || (matchMedia('(pointer: coarse)').matches && !!document.activeElement && document.activeElement.matches('input, textarea, [contenteditable]:not([contenteditable="false"])'));

  // The words that go with a part, and the biggest size that fits them. null: they do not fit.
  // The first three times on a touch screen the held action says how: "Tap to undo".
  const hint = () => (cur.hint ? 'Tap to undo' : '');
  const words = (part) => (part === 'do' ? [hint(), cur.action.label] : part === 'win' ? [cur.tab.win] : [cur.tab.say, cur.tab.short]).filter(Boolean);
  function fit(h, part) {
    const css2 = (e) => getComputedStyle(e), rem = parseFloat(css2(document.documentElement).fontSize) / 16;
    // The other tabs at rest, never as they are mid-shrink after a tab change.
    const others = h === nav ? [...nav.querySelectorAll('.bottom-nav-item:not(.active)')].reduce((sum, e) => {
      const c = css2(e);
      return sum + Math.max(parseFloat(c.minWidth) || 0, parseFloat(c.paddingLeft) + parseFloat(c.paddingRight) + (parseFloat(c.columnGap) || 0) + 20);
    }, 0) : 0;
    const max = h !== nav ? 170 : part === 'win' ? nav.clientWidth : nav.clientWidth - 14 - others;
    for (const text of words(part)) {
      for (let size = (part === 'do' ? 14 : 18) * rem; size >= 14 * rem - 0.01; size -= 0.5) {
        pen.font = `${part === 'do' ? 700 : 600} ${size}px ${css2(nav).fontFamily}`;
        const w = Math.ceil(pen.measureText(text).width + (part === 'say' && cur.tab.tick ? size * 1.35 : 0)) + (size > 16 ? 34 : 24);
        if (w <= max) return { text, size, w: part === 'win' ? max : Math.max(w, part === 'do' ? Math.min(100, max) : 0) };
      }
    }
    return null;
  }

  // A tab tap: the dark pill travels from the old tab to the new one and the icons slide into place.
  // Only transform, opacity and clip-path move, so the page never waits for the bar. While it
  // travels the pill is a layer of its own; at rest the bar is plain CSS again.
  let tapped = null, pill = null;
  // What is inside a tab slides; the tab itself is at its new place at once, so a second tap never
  // opens the neighbour. spot: where a tab is seen right now, also half-way through a slide.
  const spot = (e) => e.offsetLeft + new DOMMatrixReadOnly(getComputedStyle(e.querySelector('svg')).transform).m41;
  const slide = (e, d, o) => { if (Math.abs(d) > 0.5) for (const c of e.children) c.animate([{ transform: `translateX(${d}px)` }, { transform: 'none' }], o); };
  const cutTo = (e, left) => `inset(${e.offsetTop}px ${nav.clientWidth - left - e.offsetWidth}px ${nav.clientHeight - e.offsetTop - e.offsetHeight}px ${left}px round ${e.offsetHeight / 2}px)`;
  const tabs = () => [...nav.querySelectorAll('.bottom-nav-item')];
  function settled() { if (pill) pill.remove(); pill = null; nav.classList.remove('cd-glide'); }
  nav.addEventListener('click', safe((e) => {
    const a = e.target.closest('.bottom-nav-item') && openTab(nav);
    tapped = !a || still() || !seen(nav) ? null : { a, at: tabs().map(spot), clip: pill ? getComputedStyle(pill).clipPath : cutTo(a, spot(a)) };
  }), true);
  nav.addEventListener('click', safe(() => {
    const f = tapped, a = openTab(nav);
    tapped = null;
    if (!f || !a || a === f.a) return;
    settled();
    if (cur) return;   // the message moves with the tab, and slides the others itself
    const o = { duration: 280, easing: 'cubic-bezier(.32,.72,0,1)' };
    tabs().forEach((e, i) => slide(e, f.at[i] - e.offsetLeft, o));
    // The word and the red dot belong to the pill's far end, so they fade in as it arrives.
    for (const c of [nameOf(a), a.querySelector('.bnav-dot')]) if (c) c.animate([{ opacity: 0 }, { opacity: 1 }], o);
    const p = pill = document.createElement('i');
    p.className = 'cd-pill';
    p.setAttribute('aria-hidden', 'true');
    nav.append(p);
    nav.classList.add('cd-glide');
    p.animate([{ clipPath: f.clip }, { clipPath: cutTo(a, a.offsetLeft) }], { ...o, fill: 'forwards' }).onfinish = () => { if (pill === p) settled(); };
  }));

  // Changes the bar, then slides the other tabs from where they were.
  function settle(change) {
    const items = tabs(), was = tapped ? tapped.at : items.map(spot);
    change();
    if (still()) return;
    items.forEach((e, i) => { if (!e.classList.contains('active')) slide(e, was[i] - e.offsetLeft, { duration: 200, easing: CALM }); });
  }
  const at = (left, top, width, height) => Object.assign(el.style, { left: `${left}px`, top: `${top}px`, width: `${width}px`, height: `${height}px` });
  const uncover = () => document.querySelectorAll('.cd-lab').forEach((e) => e.classList.remove('cd-lab'));

  // Draws one part over the open tab. false: there is no room for it.
  function draw(part) {
    const h = host(), a = openTab(h), k = a && fit(h, part);
    if (!k) return false;
    if (leaving) { leaving.cancel(); leaving = null; }
    if (h === nav) {
      if (el.parentNode !== nav) {   // starts as the tab itself, then grows
        at(a.offsetLeft, a.offsetTop, a.offsetWidth, a.offsetHeight);
        nav.append(el);
        void el.offsetWidth;
      }
      settle(() => {
        nav.classList.add('cd-on');
        nav.classList.toggle('cd-big', part !== 'do');
        nav.style.setProperty('--cd-w', `${part === 'win' ? a.offsetWidth : k.w}px`);
      });
      if (part === 'win') at(0, 0, nav.clientWidth, nav.clientHeight);
      else if (part === 'say') at(a.offsetLeft - 5, -5, a.offsetWidth + 5, nav.clientHeight + 10);
      else at(a.offsetLeft, a.offsetTop, a.offsetWidth, a.offsetHeight);
    } else {
      const name = nameOf(a);
      if (!name || name.offsetWidth < 20) return false;   // folded to icons
      const s = side.getBoundingClientRect(), r = a.getBoundingClientRect(), l = name.getBoundingClientRect();
      if (s.right - l.left < k.w) return false;
      uncover();
      name.classList.add('cd-lab');
      at(l.left - s.left + side.scrollLeft, r.top - s.top + side.scrollTop, r.right - l.left - 24, r.height);
      if (el.parentNode !== side) side.append(el);
    }
    const fresh = el.dataset.t !== k.text || el.dataset.phase !== part;
    el.dataset.phase = part;
    el.dataset.t = k.text;
    el.style.fontSize = `${k.size}px`;
    if (part === 'do') {
      el.tabIndex = 0;
      el.removeAttribute('aria-hidden');
      el.setAttribute('aria-label', `${cur.action.label}: ${cur.item ? `${cur.item} ` : ''}${cur.msg}`);
    } else {   // already read out by the announcer
      el.tabIndex = -1;
      el.setAttribute('aria-hidden', 'true');
      if (document.activeElement === el) a.focus({ preventScroll: true });   // Retry became "Syncing…"
    }
    if (fresh) write(k.text, part);
    tab = a;
    return true;
  }
  function write(text, part) {
    clearTimeout(landing);
    const w = document.createElement('span'), move = !still(), { from, to, tick, up } = cur.tab;
    w.className = 'w';
    const rolls = part === 'say' && move && from != null && to != null ? roll(w, text, from.toFixed(1), to.toFixed(1)) : [];
    if (!rolls.length) w.textContent = text;
    if (part === 'say' && tick) w.insertAdjacentHTML('afterbegin', TICK);
    el.replaceChildren(w);
    shade = null;
    if (!move) return;
    w.animate([{ transform: 'translateY(14px)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 300, easing: CALM });
    rolls.forEach((e) => e.animate([{ transform: 'none' }, { transform: e.style.transform }], { duration: ROLL, easing: 'cubic-bezier(.3,0,.1,1)' }));
    const line = w.querySelector('path');
    if (line) line.animate([{ strokeDashoffset: 1 }, { strokeDashoffset: 0 }], { duration: 320, delay: 140, easing: 'ease-out', fill: 'backwards' });
    if (part === 'say' && up) landing = setTimeout(land, ROLL);
  }
  // One clipped column for each digit that changes. The exact words stay in data-t.
  function roll(w, text, from, to) {
    const i = text.lastIndexOf(to), n = document.createElement('span'), cols = [];
    if (i < 0) return cols;
    n.className = 'n';
    n.append(text.slice(0, i));
    for (const list of digitSteps(from, to)) {
      if (list.length === 1) { n.append(list[0]); continue; }
      const box = document.createElement('span'), col = document.createElement('span');
      box.className = 'roll';
      list.forEach((d) => { const e = document.createElement('i'); e.textContent = d; col.append(e); });
      col.style.transform = `translateY(${1 - list.length}em)`;
      box.append(col);
      n.append(box);
      cols.push(col);
    }
    n.append(text.slice(i + to.length));
    if (cols.length) w.append(n);
    return cols;
  }
  // The number arrives: one small swell and one short buzz.
  function land() {
    if (!el.isConnected || !step || step.phase !== 'say') return;
    el.animate([{ transform: 'none' }, { transform: 'scale(1.05)' }, { transform: 'none' }], { duration: 260, easing: 'ease-in-out' });
    if (haptic) haptic(12);
  }

  const elapsed = (t) => t.duration - (t.timer ? t.remaining - (Date.now() - t.startedAt) : t.remaining);

  // Shows the part this moment belongs to. The message's own clock (app.js) decides, so a
  // pause, a hidden app or a step aside can never leave the two out of step.
  function sync(t) {
    if (!cur || cur !== t) return;
    clearTimeout(timer);
    const e = elapsed(t), now = steps.find((s) => e < s.until - 1) || steps[steps.length - 1];
    if (now !== step && e >= now.at - 1) {
      step = now;
      if (now.phase === 'do' && t.hint === undefined && t.action.label === 'Undo' && host() === nav && matchMedia('(pointer: coarse)').matches) t.hint = hints++ < 3;
      if (!draw(now.phase)) { giveUp(); return; }
      if (now.phase === 'do') guard = performance.now() + 350;
    }
    if (step && step.phase === 'do') fillShade(e);
    if (!t.pauses.size) timer = setTimeout(safe(() => sync(t)), Math.max(1, (e < now.at - 1 ? now.at : now.until) - e));
  }
  // The shade is the time left to undo.
  function fillShade(e) {
    if (still()) return;
    if (!shade) {
      const g = document.createElement('span');
      g.className = 'g';
      el.prepend(g);
      shade = g.animate([{ transform: 'scaleX(0)' }, { transform: 'scaleX(1)' }], { duration: step.until - step.at, fill: 'both' });
    }
    shade.currentTime = Math.max(0, e - step.at);
    if (cur.pauses.size) shade.pause(); else shade.play();
  }

  function show(t) {
    if (cur && cur !== t) end();
    if (!t.tab || busy()) return false;
    const h = host(), a = openTab(h);
    cur = t;
    if (!a || !fit(h, 'say') || (h === side && !((nameOf(a) || {}).offsetWidth >= 20))) { end(); return false; }
    // Already talking, or nothing moves on this phone: no need to wait for the page first.
    const line = timeline(el.isConnected || still() ? { ...t.tab, lead: 0 } : t.tab, !!t.action);
    steps = line.steps;
    step = null;
    t.tabTotal = line.total;
    watch();
    return true;
  }

  function end() {
    clearTimeout(timer);
    clearTimeout(landing);
    cur = step = tab = null;
    watcher.disconnect();
    if (!el.isConnected) return;
    const hadFocus = document.activeElement === el;
    delete el.dataset.phase;
    delete el.dataset.t;
    settle(() => { nav.classList.remove('cd-on', 'cd-big'); nav.style.removeProperty('--cd-w'); });
    uncover();
    if (hadFocus) { const a = openTab(host()); if (a) a.focus({ preventScroll: true }); }
    if (still() || el.parentNode === side) { el.remove(); return; }
    // Only the fade still running may remove it: "finished" can arrive after the next message is drawn.
    const bye = leaving = el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 160, easing: 'ease-out' });
    bye.onfinish = () => { if (leaving !== bye) return; leaving = null; el.remove(); };
  }
  function giveUp() { const t = cur; end(); if (t) toBox(t); }

  // Follows the open tab. Never watches the classes set here: that loop froze the first trial.
  function look() {
    if (!cur) return;
    if (busy()) { giveUp(); return; }
    if (step && openTab(host()) !== tab) again();
  }
  function again() {
    if (!cur || !step) return;
    if (busy() || !draw(step.phase)) { giveUp(); return; }
    guard = performance.now() + 450;
  }
  const watcher = new MutationObserver(safe(look));
  function watch() {
    watcher.disconnect();
    [nav, side].forEach((n) => n && watcher.observe(n, { subtree: true, attributes: true, attributeFilter: ['aria-current'] }));
    watcher.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
    watcher.observe(document.body, { attributes: true, attributeFilter: ['class'], childList: true });
  }

  // Redraws the page once. If the finger was on Today's card, the old card stays on top for a
  // moment with a hole growing from the finger. The real card is never touched, so it works at once.
  function spread(render) {
    let old = null;
    const at0 = touch;
    touch = null;
    try {
      if (at0 && at0.card && at0.card.isConnected && performance.now() - at0.t < 1000 && !still()) old = at0.card.cloneNode(true);
    } catch (_) { old = null; }
    render();
    if (!old) return;
    try {
      const card = document.querySelector('#page-dashboard .c2-card');
      if (!card || !card.offsetParent) return;
      const b = card.getBoundingClientRect(), x = at0.x - b.left, y = at0.y - b.top, w = b.width, h = b.height;
      if (x < 0 || y < 0 || x > w || y > h) return;
      for (const e of [old, ...old.querySelectorAll('*')]) {
        for (const a of [...e.attributes]) if (/^(id|onclick|data-|aria-)/.test(a.name)) e.removeAttribute(a.name);
      }
      // Its own name, so nothing that looks for the class card can find the copy.
      old.className = old.matches('.c2-now, .c2-eve') ? 'cd-was cd-was-now' : 'cd-was';
      old.inert = true;
      old.setAttribute('aria-hidden', 'true');
      Object.assign(old.style, { left: `${card.offsetLeft}px`, top: `${card.offsetTop}px`, width: `${w}px`, height: `${h}px` });
      const hole = (r) => `path(evenodd, "M0 0H${w}V${h}H0Z M${x - r} ${y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0Z")`;
      card.parentNode.append(old);
      const go = old.animate([{ clipPath: hole(1) }, { clipPath: hole(Math.ceil(Math.hypot(Math.max(x, w - x), Math.max(y, h - y)))) }], { duration: 620, easing: 'cubic-bezier(.4,.2,.4,1)', fill: 'forwards' });
      go.onfinish = go.oncancel = () => old.remove();
    } catch (_) { old.remove(); }
  }

  // Anything unexpected in here: the message goes to the box and the bar is left plain.
  function safe(fn, otherwise) {
    return (...args) => {
      try { return fn(...args); } catch (err) {
        console.warn('[Messages] using the box instead:', err);
        const t = cur;
        try { end(); } catch (_) { cur = null; el.remove(); }
        if (t && t.inTab) toBox(t);
        return otherwise;
      }
    };
  }

  document.addEventListener('pointerdown', (e) => {
    touch = { x: e.clientX, y: e.clientY, t: performance.now(), card: e.target.closest && e.target.closest('#page-dashboard .c2-card') };
  }, { capture: true, passive: true });
  el.addEventListener('click', safe((e) => {
    e.stopPropagation();
    if (cur && step && step.phase === 'do' && performance.now() >= guard) run(cur);
  }));
  // Keyboard focus holds the message; the focus a tap leaves behind does not.
  el.addEventListener('focusin', () => { if (cur && el.matches(':focus-visible')) pause(cur, 'focus'); });
  el.addEventListener('focusout', () => { if (cur) resume(cur, 'focus'); });
  window.addEventListener('resize', safe(again));
  document.addEventListener('focusin', safe(look));

  return { show: safe(show, false), hide: safe((t) => { if (cur === t) end(); }), sync: safe(sync), spread };
}
