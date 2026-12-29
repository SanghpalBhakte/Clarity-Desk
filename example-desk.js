// The example desk: the real app, filled in for Riya, a made-up student. Opened by "See an example
// day" at ./?example. index.html loads this file in its head, before the app reads the saved desk.
//
// Riya's desk lives in memory only. The page's localStorage and sessionStorage are swapped for
// throwaway copies, and saved files, reminders and every request to another site are shut off, so
// nothing here can reach the student's own desk, an account or the usage counts. If the swap
// fails, the example does not open.
//
// Everything about Riya is invented. Never copy a real timetable, name or mark into this file:
// tests/today-example-day.spec.ts compares it with data.js.
(function () {
  'use strict';
  const leave = (hash) => { location.href = './' + (hash || ''); };

  // ── Throwaway storage ───────────────────────────────────────
  const memory = (seed, fixed) => {
    const m = new Map(Object.entries(seed));
    const api = {
      getItem: (k) => (m.has(String(k)) ? m.get(String(k)) : null),
      setItem: (k, v) => { if (!fixed.includes(String(k))) m.set(String(k), String(v)); },
      removeItem: (k) => { if (!fixed.includes(String(k))) m.delete(String(k)); },
      clear: () => { for (const k of [...m.keys()]) api.removeItem(k); },
      key: (i) => [...m.keys()][i] ?? null
    };
    return new Proxy(api, {
      get: (t, k) => (k === 'length' ? m.size : k in t ? t[k] : m.get(k)),
      set: (t, k, v) => { t.setItem(k, v); return true; },
      deleteProperty: (t, k) => { t.removeItem(k); return true; },
      has: (t, k) => k in t || m.has(k),
      ownKeys: () => [...m.keys()],
      getOwnPropertyDescriptor: (t, k) => (m.has(k) ? { value: m.get(k), enumerable: true, configurable: true, writable: true } : undefined)
    });
  };
  const put = (on, name, value) => Object.defineProperty(on, name, { configurable: true, writable: false, value });

  try {
    // The look the student already chose is read, never written.
    const look = {};
    for (const k of ['cos_theme', 'cos_accent']) { const v = window.localStorage.getItem(k); if (v) look[k] = v; }

    // It is always Tuesday, 10:20 in the morning, so there is a class on whenever this is opened.
    const RealDate = Date, now = new RealDate(), then = new RealDate(now);
    then.setDate(now.getDate() + 2 - now.getDay()); then.setHours(10, 20, 0, 0);
    const shift = then - now, clock = () => RealDate.now() + shift;
    const desk = memory({ ...riya(then), ...look }, ['cos_usage', 'cos_cloud_signed_in']);
    const visit = memory({}, []);
    put(window, 'localStorage', desk); put(window, 'sessionStorage', visit);
    if (window.localStorage !== desk || window.sessionStorage !== visit) throw new Error('storage not swapped');
    window.Date = new Proxy(RealDate, {
      construct: (T, args, as) => Reflect.construct(T, args.length ? args : [clock()], as),
      apply: () => new RealDate(clock()).toString(),
      get: (T, k) => (k === 'now' ? clock : Reflect.get(T, k))
    });
  } catch (err) {
    console.warn('[Example] could not open safely:', err);
    window.stop(); leave();
    return;
  }

  // ── Shut off everything that leaves this page ───────────────
  const no = () => Promise.reject(new TypeError('Not in the example desk'));
  const realFetch = window.fetch;
  put(window, 'fetch', (what, how) => {
    const url = new URL(typeof what === 'string' || what instanceof URL ? what : what.url, location.href);
    const mine = url.origin === location.origin || url.hostname === 'cdn.jsdelivr.net' || /^(blob|data):$/.test(url.protocol);
    const reads = /^get$/i.test((how && how.method) || (what && what.method) || 'GET');
    return mine && reads ? realFetch.call(window, what, how) : no();
  });
  put(window, 'cdLoadFirebaseSdk', no); put(window, 'cdFirebaseFile', no);
  put(window, 'indexedDB', undefined);
  put(window, 'Notification', undefined);
  put(navigator, 'sendBeacon', () => true);
  put(navigator, 'share', undefined); put(navigator, 'setAppBadge', () => Promise.resolve()); put(navigator, 'clearAppBadge', () => Promise.resolve());
  for (const type of ['storage', 'beforeinstallprompt']) window.addEventListener(type, (e) => { e.stopImmediatePropagation(); e.preventDefault(); });
  window.cdExample = true;

  // ── Buttons that only make sense on a real desk ─────────────
  const HELD = /\b(loginWith|onboardingLogin|showEmailSignIn|exportData|confirmExecuteRestore|requestNotificationPermission|sendTestReminder|showReminderSheet|openFeedbackForm|shareTimetableLink|showSendTimetableSheet|waExportIcs|installBannerAction|triggerTimetableImport|setupScanTimetable|chooseSyllabusScanFile|showPhotoChoice)/;
  let back = 0;
  const held = () => {
    const say = document.querySelector('.exd-say');
    if (!say) return;
    say.innerHTML = '<b>Not in the example.</b> <span>Works on your own desk.</span>';
    document.querySelector('.exd').classList.add('exd-up');
    clearTimeout(back);
    back = setTimeout(rest, 3500);
  };
  const rest = () => {
    document.querySelector('.exd').classList.remove('exd-up');
    document.querySelector('.exd-say').innerHTML = '<b>Riya’s example desk.</b> <span>Nothing is saved.</span>';
  };
  window.addEventListener('click', (e) => {
    const el = e.target instanceof Element && e.target.closest('[onclick], input[type="file"]');
    if (!el || !(el.matches('input[type="file"]') || HELD.test(el.getAttribute('onclick')))) return;
    e.preventDefault(); e.stopImmediatePropagation(); held();
  }, true);
  // A photo picker or a download the app starts by itself.
  for (const [Kind, stop] of [[HTMLInputElement, (el) => el.type === 'file'], [HTMLAnchorElement, (el) => el.hasAttribute('download')]]) {
    const click = Kind.prototype.click;
    Kind.prototype.click = function () { if (stop(this)) held(); else click.call(this); };
  }

  // ── The line at the top ─────────────────────────────────────
  const CSS = `
    :root { --exd-h: calc(48px + env(safe-area-inset-top, 0px)); }
    body { padding-top: var(--exd-h); }
    .app-shell { min-height: calc(100vh - var(--exd-h)); }
    .exd { position: fixed; inset: 0 0 auto; z-index: 125; box-sizing: border-box; height: var(--exd-h); padding: env(safe-area-inset-top, 0px) 6px 0 16px; display: flex; align-items: center; gap: 4px; background: #1d2024; color: #f6f3ea; font: 500 .875rem/1.25 Lexend, system-ui, sans-serif; }
    .exd-up { z-index: 100000; }
    .exd-say { flex: 1; min-width: 0; margin: 0; } .exd-say b { font-weight: 600; } .exd-say span { display: inline-block; color: #c9c5b9; }
    .exd button { flex: none; min-height: 44px; min-width: 44px; padding: 0 10px; border: 0; background: none; color: inherit; font: inherit; cursor: pointer; }
    .exd-mine { font-weight: 600 !important; text-decoration: underline; text-underline-offset: 4px; text-decoration-thickness: 1.5px; }
    .exd button:focus-visible { outline: 2.5px solid #f6f3ea; outline-offset: -4px; border-radius: 10px; }
    html body .topbar, html body .c2-compact { top: var(--exd-h); }
    html body .c2-compact { height: 52px; padding-top: 0; }
    html body .sidebar { top: calc(16px + var(--exd-h)); }
    @media (max-width: 374px) { .exd { font-size: .8125rem; padding-left: 12px; } .exd-say span { display: block; } }`;
  document.addEventListener('DOMContentLoaded', () => {
    const bar = document.createElement('aside');
    bar.className = 'exd';
    bar.setAttribute('aria-label', 'Example desk');
    bar.innerHTML = `<style>${CSS}</style><p class="exd-say" role="status"></p><button type="button" class="exd-mine">Make it mine</button><button type="button" class="exd-close" aria-label="Close the example"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button>`;
    document.body.prepend(bar);
    rest();
    bar.querySelector('.exd-mine').onclick = () => leave('#add-timetable');
    bar.querySelector('.exd-close').onclick = () => leave();
  });

  // ── Riya, a made-up student ─────────────────────────────────
  function riya(today) {
    const J = JSON.stringify;
    const day = (n) => { const d = new Date(today); d.setDate(d.getDate() + n); return d; };
    const key = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    const on = (n) => key(day(n));
    const kind = (subject, code, room, type = 'lecture') => (time, end) => ({ subject, code, time, end, type, batches: [], room });
    const ds = kind('Data Structures', 'DS', 'FF-24'), maths = kind('Maths III', 'M3', 'SF-32'), os = kind('Operating Systems', 'OS', 'SF-32');
    const nets = kind('Computer Networks', 'CN', 'FF-24'), java = kind('Java Programming', 'JAVA', 'FF-26'), lab = kind('Database Lab', 'DBL', 'SF-31', 'lab');
    const week = {
      1: [maths('09:00', '10:00'), ds('10:00', '11:00'), nets('11:15', '12:15')],
      2: [ds('09:00', '10:00'), os('10:00', '11:00'), maths('11:15', '12:15'), lab('14:00', '16:00')],
      3: [nets('09:00', '10:00'), java('10:00', '11:00'), maths('11:15', '12:15')],
      4: [os('09:00', '10:00'), ds('10:00', '11:00'), java('11:15', '12:15')],
      5: [java('09:00', '10:00'), nets('10:00', '11:00'), os('11:15', '12:15')], 6: [], 0: []
    };
    // Counts typed in once for the first weeks, then four weeks of marks up to this morning's
    // first class. Missed: every nth class of a subject.
    const count = (subjectName, present, absent) => ({ subjectName, present, absent });
    const start = { DS: count('Data Structures', 14, 2), M3: count('Maths III', 11, 4), OS: count('Operating Systems', 13, 2), CN: count('Computer Networks', 14, 1), JAVA: count('Java Programming', 12, 3), DBL: count('Database Lab', 5, 0) };
    const everyNth = { M3: 3, DS: 6, OS: 6, CN: 9, JAVA: 7, DBL: 4 }, seen = {}, marks = {};
    for (let n = -28; n <= 0; n++) {
      const d = day(n);
      for (const c of week[d.getDay()]) {
        if (n === 0 && c.time > '09:00') continue;
        const nth = seen[c.code] = (seen[c.code] || 0) + 1;
        (marks[key(d)] = marks[key(d)] || {})[`${c.code}_${c.time.replace(':', '')}`] = nth % everyNth[c.code] === 2 ? 'skipped' : 'attended';
      }
    }
    const task = (id, subject, code, title, due, taskType = 'assignment', priority = 'medium') =>
      ({ id, subject, code, title, taskType, dueDate: on(due), description: '', priority, status: 'pending', isCustom: true, updatedAt: 1 });
    return {
      cos_onboarding_dismissed: 'true', cos_onboarding_done: '1', fabHintDismissed: '1',
      cos_usage: J({ optOut: true }), cos_cloud_signed_in: 'false',
      cos_notified_history: J({ onb_tt_day: on(-64) }), cos_att_v2_state: J({ mode: 'v2', decidedAt: day(-64).toISOString() }),
      cos_profile: J({ name: 'Riya', college: '', branch: 'CSE', year: 'SE', rollNo: '', batch: '', examDate: on(27), examLabel: 'Mid-Sem', studyMode: '' }),
      cos_custom_timetable: J(week), cos_timetable_choice: 'custom', cos_attendance_baseline: J(start), cos_attendance: J(marks),
      cos_custom_tasks: J([
        task('ex-1', 'Database Lab', 'DBL', 'Lab record', 1, 'assignment', 'high'),
        task('ex-2', 'Data Structures', 'DS', 'Trees quiz', 3, 'quiz'),
        task('ex-3', 'Maths III', 'M3', 'Tutorial sheet 5', 6),
        task('ex-4', 'Java Programming', 'JAVA', 'Mini project topic', 10)
      ]),
      cos_custom_links: J([
        { subject: 'Data Structures', code: 'DS', color: '#394B63', resources: [{ label: 'See how trees work', url: 'https://visualgo.net/en/bst', icon: 'eye' }] },
        { subject: 'Java Programming', code: 'JAVA', color: '#4E7A5D', resources: [{ label: 'Java basics', url: 'https://dev.java/learn/', icon: 'book-open' }] }
      ])
    };
  }
})();
