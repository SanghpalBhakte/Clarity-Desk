// ==================================================================
// Clarity Desk: Dev Notes (what changed in each update)
// ==================================================================
// app.js imports this file the first time Dev Notes is opened (callDevNotes);
// sw.js precaches it, so it opens offline too. The app.js helpers it uses
// arrive in `deps`. The list is at the end; scripts/ship.mjs checks that this
// file still loads after adding to it, so nothing here runs on import.
// ==================================================================

export function createDevNotes(deps) {
  const { escHtml_cd, formatDate, icons, wireBackdropClickClose } = deps;

  let _devNotesFilter = 'week';

  // Older notes end in the internal cache number, e.g. "(v194)". The card
  // already shows the date, so the label is left out when shown (the list
  // below is not rewritten).
  function devNoteText(s) {
    return String(s || '').replace(/\s*\(v\d+\)\s*$/, '');
  }

  function getFilteredDevUpdates(filter) {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');
    const todayStr = `${y}-${m}-${d}`;

    if (filter === 'today') {
      return DEV_UPDATES.filter(u => u.date === todayStr);
    }

    if (filter === 'week') {
      const weekAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
      const wy = weekAgo.getFullYear();
      const wm = String(weekAgo.getMonth() + 1).padStart(2, '0');
      const wd = String(weekAgo.getDate()).padStart(2, '0');
      const weekAgoStr = `${wy}-${wm}-${wd}`;
      return DEV_UPDATES.filter(u => u.date >= weekAgoStr);
    }

    if (filter === 'month') {
      const monthAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
      const my = monthAgo.getFullYear();
      const mm = String(monthAgo.getMonth() + 1).padStart(2, '0');
      const md = String(monthAgo.getDate()).padStart(2, '0');
      const monthAgoStr = `${my}-${mm}-${md}`;
      return DEV_UPDATES.filter(u => u.date >= monthAgoStr);
    }

    return DEV_UPDATES;
  }

  function renderDevNotesEntriesHtml(filter) {
    const entries = getFilteredDevUpdates(filter);
    if (!entries.length) {
      return `
        <div class="empty-state-card" style="padding:28px 16px;margin:10px 0">
          <span class="empty-state-icon">${icons.clock()}</span>
          <div class="empty-state-title">No Updates for Selected Filter</div>
          <div class="empty-state-desc">No release notes found for this time range. You can switch to <strong>This Week</strong> or <strong>Recent</strong> to view recent improvements.</div>
          <div style="display:flex;gap:8px;justify-content:center;margin-top:12px">
            <button class="btn btn-sm btn-primary" onclick="setDevNotesFilter('week')">View This Week</button>
            <button class="btn btn-sm btn-secondary" onclick="setDevNotesFilter('all')">View Recent</button>
          </div>
        </div>
      `;
    }

    return entries.map(item => `
      <div class="dev-update-card" style="border-left-color: ${item.tagColor};">
        <div class="dev-update-header">
          <div class="dev-update-title">${escHtml_cd(devNoteText(item.title))}</div>
          <div class="dev-update-meta">
            <span class="dev-update-tag" style="background: color-mix(in srgb, ${item.tagColor} 14%, transparent); color: ${item.tagColor}; border: 1px solid color-mix(in srgb, ${item.tagColor} 30%, transparent);">${item.tag}</span>
            <span class="dev-update-date">${formatDate(item.date)}</span>
          </div>
        </div>
        <div class="dev-update-summary">${escHtml_cd(devNoteText(item.summary))}</div>
        <ul class="dev-update-list">
          ${item.points.map(pt => `<li>${escHtml_cd(pt)}</li>`).join('')}
        </ul>
      </div>
    `).join('');
  }

  function setDevNotesFilter(newFilter) {
    if (!newFilter) newFilter = 'week';
    _devNotesFilter = newFilter;

    const backdrop = document.getElementById('dev-notes-modal-backdrop');
    if (!backdrop) {
      showDevNotesModal(newFilter);
      return;
    }

    // Smoothly update active pill state without remounting the dialog
    const filterBar = backdrop.querySelector('.dev-notes-filter-bar');
    if (filterBar) {
      filterBar.querySelectorAll('.dev-filter-pill').forEach(btn => {
        const pillFilter = btn.getAttribute('data-filter');
        if (pillFilter === newFilter) {
          btn.classList.add('active');
          btn.setAttribute('aria-selected', 'true');
        } else {
          btn.classList.remove('active');
          btn.setAttribute('aria-selected', 'false');
        }
      });
    }

    const bodyEl = backdrop.querySelector('.dev-notes-body');
    if (!bodyEl) return;

    // Gentle, calm in-place transition without screen flash
    bodyEl.classList.remove('fade-in');
    bodyEl.classList.add('switching');

    setTimeout(() => {
      bodyEl.innerHTML = renderDevNotesEntriesHtml(newFilter);
      bodyEl.scrollTop = 0;
      bodyEl.classList.remove('switching');
      bodyEl.classList.add('fade-in');
    }, 90);
  }

  function showDevNotesModal(filter = null) {
    if (filter) _devNotesFilter = filter;

    const existingBackdrop = document.getElementById('dev-notes-modal-backdrop');
    if (existingBackdrop) {
      setDevNotesFilter(_devNotesFilter);
      return;
    }

    const entriesHtml = renderDevNotesEntriesHtml(_devNotesFilter);

    const backdrop = document.createElement('div');
    backdrop.className = 'modal-backdrop';
    backdrop.id = 'dev-notes-modal-backdrop';
    backdrop.innerHTML = `
      <div class="modal dev-notes-dialog" onclick="event.stopPropagation()">
        <div class="dev-notes-header">
          <div style="display:flex;align-items:center;gap:10px">
            <span style="font-size:var(--text-xl)">🛠️</span>
            <div>
              <div class="modal-title" style="font-size:var(--text-lg);line-height:1.2">Dev Notes &amp; System Updates</div>
              <div style="font-size:var(--text-sm);color:var(--text-muted);margin-top:2px">Recent fixes, desk features &amp; engineering improvements</div>
            </div>
          </div>
          <button class="modal-close" onclick="document.getElementById('dev-notes-modal-backdrop')?.remove()" title="Close (Esc)" aria-label="Close modal">${icons.x()}</button>
        </div>

        <!-- Time Filter Tabs (Pinned Bar) -->
        <div class="dev-notes-filter-bar" role="tablist" aria-label="Filter updates by time">
          <button class="dev-filter-pill ${_devNotesFilter === 'today' ? 'active' : ''}" data-filter="today" role="tab" aria-selected="${_devNotesFilter === 'today'}" onclick="setDevNotesFilter('today')">
            Today
          </button>
          <button class="dev-filter-pill ${_devNotesFilter === 'week' ? 'active' : ''}" data-filter="week" role="tab" aria-selected="${_devNotesFilter === 'week'}" onclick="setDevNotesFilter('week')">
            This Week
          </button>
          <button class="dev-filter-pill ${_devNotesFilter === 'month' ? 'active' : ''}" data-filter="month" role="tab" aria-selected="${_devNotesFilter === 'month'}" onclick="setDevNotesFilter('month')">
            This Month
          </button>
          <button class="dev-filter-pill ${_devNotesFilter === 'all' ? 'active' : ''}" data-filter="all" role="tab" aria-selected="${_devNotesFilter === 'all'}" onclick="setDevNotesFilter('all')">
            Recent
          </button>
        </div>

        <div class="dev-notes-body fade-in">
          ${entriesHtml}
        </div>

        <div class="dev-notes-footer">
          <div style="font-size:var(--text-sm);color:var(--text-muted)">
            <div>Clarity Desk Engine · Local-first</div>
            <a class="dev-notes-older" href="https://github.com/SanghpalBhakte/Clarity-Desk/commits/main" target="_blank" rel="noopener">Older updates on GitHub</a>
          </div>
          <button class="btn-primary" onclick="document.getElementById('dev-notes-modal-backdrop')?.remove()" style="padding:6px 18px;font-size:var(--text-base)">Done</button>
        </div>
      </div>
    `;
    wireBackdropClickClose(backdrop);
    document.body.appendChild(backdrop);
  }

  return { showDevNotesModal, setDevNotesFilter };
}

// `npm run devnotes` (scripts/generate-devnotes.mjs) adds real entries from
// git commit history, newest first, and drops those older than 31 days (never
// below 20). Older changes are on GitHub.
export const DEV_UPDATES = [
  {
    id: "u657",
    date: "2026-12-29",
    title: "Marks made right after opening the app now reach your other devices",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "A mark made before sync had connected was saved on that device only and never sent.",
    points: [
      "It now waits and is sent once sync connects, and marks left behind earlier are found and sent too. The sync line in Settings no longer stays on \"Syncing…\" after everything is synced, and a dropped connection comes back by itself."
    ]
  },
  {
    id: "u656",
    date: "2026-12-29",
    title: "Sharing the Clarity Desk link now shows a sunny college corridor",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Sharing the Clarity Desk link now shows a sunny college corridor",
    points: [

    ]
  },
  {
    id: "u655",
    date: "2026-12-29",
    title: "Make it mine never opens behind the first screen",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Make it mine never opens behind the first screen",
    points: [

    ]
  },
  {
    id: "u654",
    date: "2026-12-29",
    title: "See an example day opens a filled desk you can try",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "The button on the empty Today, and the last door of the first screen, open the real app filled in for Riya, a made-up student.",
    points: [
      "It lives in memory only: nothing is saved, sent or counted."
    ]
  },
  {
    id: "u653",
    date: "2026-12-29",
    title: "Example rooms read like real ones: FF-24, SF-31",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Example rooms read like real ones: FF-24, SF-31",
    points: [

    ]
  },
  {
    id: "u652",
    date: "2026-12-29",
    title: "A new first screen: walk three doors and see what your desk can answer",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "New students see an example day first and are asked for a timetable last.",
    points: [
      "Today's empty desk asks once, and See an example day brings the doors back."
    ]
  },
  {
    id: "u651",
    date: "2026-12-29",
    title: "Words typed on any page are still there after an update",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "A half-typed task on Today or Tasks, an Ask Desk question and a Vault search now come back after the app updates, even if another page was open.",
    points: [
      "Updating no longer gets stuck while Settings is open, and a form opened during a slow update is never wiped."
    ]
  },
  {
    id: "u650",
    date: "2026-12-29",
    title: "New versions arrive quietly and keep your place",
    category: "Feature",
    tag: "Feature",
    tagColor: "var(--accent)",
    summary: "The app now updates itself when you come back after a few minutes, and opens on the same page with your typed words still there.",
    points: [
      "It never does this while something is open or a photo is being read. If a new version is waiting, More and the side menu show one row, \"New version · Update\", and Settings can check for one. The pop-up message that ignored taps is gone."
    ]
  },
  {
    id: "u649",
    date: "2026-12-29",
    title: "Tasks, typed tasks, Ask Desk and Vault pick the right subject when two share a code",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Fixes #620.",
    points: [

    ]
  },
  {
    id: "u648",
    date: "2026-12-29",
    title: "Clean up desk no longer merges two subjects that share a code",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "It merges by name only: a spelling variant, a short form or a one-letter typo with the same number.",
    points: [
      "Maths II and Maths III stay two subjects. Part of #620."
    ]
  },
  {
    id: "u647",
    date: "2026-12-29",
    title: "Two subjects with the same code keep their own percentage, links, line and +1 taps",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Classes typed without a code all got the code SUB, so one subject could answer for another.",
    points: [
      "A subject is now found by its name; the code is only a hint. Part of #620."
    ]
  },
  {
    id: "u646",
    date: "2026-12-29",
    title: "A class typed without a code is called by its name, not \"SUB\"",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Messages, Today, the class picker, the vault and the edit form treat the filler code \"SUB\" as no code.",
    points: [
      "It stays saved, because it is part of the keys of marks already made.",
      "Anonymous counts now leave one at a time, 600 ms apart. GoatCounter refuses more than 4 a second from one network and browser, and the app cannot see it, so counts sent together (a reel link, back online) were lost."
    ]
  },
  {
    id: "u645",
    date: "2026-12-29",
    title: "Anonymous counts now show where new students get stuck, never which class or what mark",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "A new student's first steps are each counted once: started setup, first class marked, first task saved, reminders on, back after a week, opened from the home screen.",
    points: [
      "Classmates on one Wi-Fi are no longer merged into one. The off switch in Settings stops all of it. `npm run usage` prints the steps for the owner."
    ]
  },
  {
    id: "u644",
    date: "2026-12-28",
    title: "Clarify my role in design and manual testing and credit Claude Code for implementation",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Clarify my role in design and manual testing and credit Claude Code for implementation",
    points: [

    ]
  },
  {
    id: "u643",
    date: "2026-12-28",
    title: "Document how cancelled and rescheduled class notices are tested",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Document how cancelled and rescheduled class notices are tested",
    points: [

    ]
  },
  {
    id: "u642",
    date: "2026-12-27",
    title: "At the weekend, Today has one line that marks the week's classes and says how many you can miss",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "At the weekend, Today has one line that marks the week's classes and says how many you can miss",
    points: [

    ]
  },
  {
    id: "u641",
    date: "2026-12-26",
    title: "Subjects on a laptop: the chosen subject stays inside its own row, and switching is smoother",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Subjects on a laptop: the chosen subject stays inside its own row, and switching is smoother",
    points: [

    ]
  },
  {
    id: "u640",
    date: "2026-12-26",
    title: "Read online keeps the name printed on your timetable instead of guessing a longer one, and asks you to check a lab that looks cut short",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Read online keeps the name printed on your timetable instead of guessing a longer one, and asks you to check a lab that looks cut short",
    points: [

    ]
  },
  {
    id: "u639",
    date: "2026-12-26",
    title: "fix: A new version message never pushes a waiting Undo out of line",
    category: "Fix",
    tag: "Fix",
    tagColor: "var(--red)",
    summary: "fix: A new version message never pushes a waiting Undo out of line",
    points: [

    ]
  },
  {
    id: "u638",
    date: "2026-12-26",
    title: "New versions, sync problems and offline now show in the nav bar",
    category: "Feature",
    tag: "Feature",
    tagColor: "var(--accent)",
    summary: "The open tab says \"New version\" with Switch, \"Not synced\" with Retry, \"Offline\" and \"Online\".",
    points: [
      "More keeps a dot, and a \"New version\" row, until it is sorted. A mark or an Undo always comes first."
    ]
  },
  {
    id: "u637",
    date: "2026-12-26",
    title: "fix: A new message in the nav bar no longer vanishes as the last one fades out",
    category: "Fix",
    tag: "Fix",
    tagColor: "var(--red)",
    summary: "fix: A new message in the nav bar no longer vanishes as the last one fades out",
    points: [

    ]
  },
  {
    id: "u636",
    date: "2026-12-26",
    title: "fix: An open Settings page can never lock the app or cover a message",
    category: "Fix",
    tag: "Fix",
    tagColor: "var(--red)",
    summary: "Leaving while Today asks for a date, a class sheet or Past semesters over a section, and install or update offers under one.",
    points: [
      "Moving the attendance line onto a subject's own line no longer clears it."
    ]
  },
  {
    id: "u635",
    date: "2026-12-26",
    title: "Reminders, attendance line and Themes are quicker to change in Settings",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "On a laptop, Settings shows the list and the open page side by side.",
    points: [

    ]
  },
  {
    id: "u634",
    date: "2026-12-26",
    title: "Settings opens as one short list, and each row opens its own page",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Settings opens as one short list, and each row opens its own page",
    points: [

    ]
  },
  {
    id: "u633",
    date: "2026-12-26",
    title: "fix: Changing one setting can never clear another",
    category: "Fix",
    tag: "Fix",
    tagColor: "var(--red)",
    summary: "fix: Changing one setting can never clear another",
    points: [

    ]
  },
  {
    id: "u632",
    date: "2026-12-26",
    title: "Marking a class on Today is quicker: less of a freeze after you tap Present or Absent",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Today worked out the whole subject list again for every class in the week, 57 times for one tap.",
    points: [
      "Now it does it once for that loop."
    ]
  },
  {
    id: "u631",
    date: "2026-12-26",
    title: "A timetable photo with only things like NCC in it still lets you open the list and count them",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "A timetable photo with only things like NCC in it still lets you open the list and count them",
    points: [

    ]
  },
  {
    id: "u630",
    date: "2026-12-26",
    title: "Picking your lab group says \"Lab\" once: \"OS Lab, today\" instead of \"OS Lab, Lab today\"",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Picking your lab group says \"Lab\" once: \"OS Lab, today\" instead of \"OS Lab, Lab today\"",
    points: [

    ]
  },
  {
    id: "u629",
    date: "2026-12-26",
    title: "The tab you tap opens even when you tap again while the bar is still moving",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "The tab you tap opens even when you tap again while the bar is still moving",
    points: [

    ]
  },
  {
    id: "u628",
    date: "2026-12-26",
    title: "Timetable photos: see your week drawn out and answer one question at a time",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "After a scan you see your week as a picture.",
    points: [
      "Anything the phone wasn't sure of is outlined, and it asks about one class at a time, next to that part of your photo. If it can't read the photo, it says why."
    ]
  },
  {
    id: "u627",
    date: "2026-12-26",
    title: "Changing tabs is smoother: the dark pill glides to the tab you tap, and pages open with less waiting",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Changing tabs is smoother: the dark pill glides to the tab you tap, and pages open with less waiting",
    points: [

    ]
  },
  {
    id: "u626",
    date: "2026-12-26",
    title: "Timetable photos: a weak photo shows more of your week, with every class marked Check",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "When neither of the phone's two reads is good, the app kept the first one, even when the other had found most of the week.",
    points: [
      "It now shows the better of the two, and every row says Check, so a wrong class never looks certain."
    ]
  },
  {
    id: "u625",
    date: "2026-12-26",
    title: "Opening the app with no network no longer leaves a hidden error behind",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "The check for a new version could fail with no network, and nothing handled that.",
    points: [
      "The saved app opened fine and still does.",
      "Tests now also run in Safari's engine at iPhone size on every PR."
    ]
  },
  {
    id: "u624",
    date: "2026-12-25",
    title: "If the app breaks on your phone, we now get an anonymous count of where",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "It never includes what was on your screen, and the usage counts switch in Settings turns it off.",
    points: [

    ]
  },
  {
    id: "u623",
    date: "2026-12-25",
    title: "The app starts with less to download: Dev Notes load when you open them",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "They are saved in advance, so they still open offline.",
    points: [

    ]
  },
  {
    id: "u622",
    date: "2026-12-25",
    title: "An updated app always opens with its new files, offline too",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "An updated app always opens with its new files, offline too",
    points: [

    ]
  },
  {
    id: "u621",
    date: "2026-12-25",
    title: "Timetable photos: a lab group on a line of its own is not taken for a room",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "In a table of labs \"B1\" stays the lab group.",
    points: [
      "Where it could be a room or a lab group, the class says \"Check\" instead of \"Ready\"."
    ]
  },
  {
    id: "u620",
    date: "2026-12-25",
    title: "Updates download only what changed",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Files that stayed the same are kept from the version already on your phone.",
    points: [

    ]
  },
  {
    id: "u619",
    date: "2026-12-25",
    title: "The app and its updates download faster",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Phones get smaller copies of the two biggest files, with the full files as the backup.",
    points: [

    ]
  },
  {
    id: "u618",
    date: "2026-12-25",
    title: "Timetable photos: two labs that ran together on one line stay two labs",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Also keeps a subject code printed before its lab group, and a class printed on four short lines is no longer taken for a break.",
    points: [

    ]
  },
  {
    id: "u617",
    date: "2026-12-25",
    title: "Timetable photos: a doubtful class name no longer risks losing a good read",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Names the reader had to work out say \"Check\" in the review, but do not count as a badly read photo.",
    points: [

    ]
  },
  {
    id: "u616",
    date: "2026-12-25",
    title: "\"All caught up\" always shows when you finish your last task",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "\"All caught up\" always shows when you finish your last task",
    points: [

    ]
  },
  {
    id: "u615",
    date: "2026-12-25",
    title: "Timetable photos: lab boxes with several lab groups become separate classes",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "One printed box often holds a class per lab group, each with its own room and teacher.",
    points: [
      "The phone's reader used to glue them into one long name. It now reads each one, keeps rooms and teachers out of the names, puts misread Roman numerals right, and marks anything it is unsure of \"Check\"."
    ]
  },
  {
    id: "u614",
    date: "2026-12-25",
    title: "Undo in the nav bar always takes back the newest thing you did",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Undo in the nav bar always takes back the newest thing you did",
    points: [

    ]
  },
  {
    id: "u613",
    date: "2026-12-25",
    title: "The number rolls to its new value when you mark a class",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "The number rolls to its new value when you mark a class",
    points: [

    ]
  },
  {
    id: "u612",
    date: "2026-12-25",
    title: "Marking a class or finishing a task now answers in the nav bar",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Marking a class or finishing a task now answers in the nav bar",
    points: [

    ]
  },
  {
    id: "u611",
    date: "2026-12-25",
    title: "Read on this phone keeps a day split for lab groups as one day",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Read on this phone keeps a day split for lab groups as one day",
    points: [

    ]
  },
  {
    id: "u610",
    date: "2026-12-25",
    title: "Read on this phone is not fooled by a date in the title, and keeps the usual gap between classes",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Read on this phone is not fooled by a date in the title, and keeps the usual gap between classes",
    points: [

    ]
  },
  {
    id: "u609",
    date: "2026-12-25",
    title: "Read on this phone finds more classes and puts them at the right time",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "When the phone cannot read a day name or a time, it works it out from the ones around it and marks those classes Check.",
    points: [
      "A first read that puts two classes at the same time is now read again from the table's lines."
    ]
  },
  {
    id: "u608",
    date: "2026-12-25",
    title: "A lab group no longer picks up another group's extra hour",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "A lab group no longer picks up another group's extra hour",
    points: [

    ]
  },
  {
    id: "u607",
    date: "2026-12-25",
    title: "A class is no longer added twice, and a shadow on the page is never cut off",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "A class is no longer added twice, and a shadow on the page is never cut off",
    points: [

    ]
  },
  {
    id: "u606",
    date: "2026-12-25",
    title: "Read online gets two-hour classes right on tilted and shiny photos",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "The app now checks the online answer against your timetable's printed lines and only changes a class's length when the printed days or times prove it.",
    points: [
      "When the lines are too hard to see, the review tells you to check class times."
    ]
  },
  {
    id: "u605",
    date: "2026-12-25",
    title: "Read online now always reads your timetable photo online, and classes that clash say Check",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "A phone read that looked good used to be saved without asking the online reader, even when it was wrong.",
    points: [
      "If the online reader can't answer, the phone's read is used and every row asks for a check. Two different classes at the same time are marked Check; nothing is removed and Save still works."
    ]
  },
  {
    id: "u604",
    date: "2026-12-25",
    title: "Links from our reels open a college corridor where the doors become your own rooms",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Walk through an example day, then use a photo of your timetable.",
    points: [
      "Once you save it, the boards turn over to your own classes. On the welcome screen, the photo button now says \"Keep a notice photo open while I type\"."
    ]
  },
  {
    id: "u603",
    date: "2026-12-25",
    title: "On a day with no classes left, Today says your next class, not today's classes",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "On a day with no classes left, Today says your next class, not today's classes",
    points: [

    ]
  },
  {
    id: "u602",
    date: "2026-12-25",
    title: "Today keeps what you type next while a deadline is being added",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Text typed after pressing Add stays in the box, and \"15th at 5 PM\" is read as a day and time.",
    points: [

    ]
  },
  {
    id: "u601",
    date: "2026-12-24",
    title: "Deadlines you type keep the day and time you wrote",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Today's add box saved \"Monday 4 January at 5 PM\" as the coming Monday with no time, and the welcome and Tasks boxes dropped the time beside a weekday and date.",
    points: [
      "All three now use one reader. Today asks for the day when the text can mean two days or the day has passed, instead of guessing."
    ]
  },
  {
    id: "u600",
    date: "2026-12-23",
    title: "Today leads with one card you can turn over: your class on the front, your attendance on the back",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Swipe it or tap Turn over.",
    points: [
      "Today asks about one missed mark at a time, the rest of the day folds into one line on a phone, and late work is said calmly, without red warning signs. A new short name shows on Today at once."
    ]
  },
  {
    id: "u599",
    date: "2026-12-23",
    title: "Two classes at the same time in an older timetable each open and edit as themselves",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Two classes at the same time in an older timetable each open and edit as themselves",
    points: [

    ]
  },
  {
    id: "u598",
    date: "2026-12-23",
    title: "Timetable shows your day drawn to time, and Today's add box grows as you type",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "A class is as tall as it is long, so a 2-hour lab looks like 2 hours.",
    points: [
      "Free time, the class on now and how much of it is left show at a glance, and each day tab carries a small picture of its day. Tap a class to mark it, edit it or see if you can skip it."
    ]
  },
  {
    id: "u597",
    date: "2026-12-23",
    title: "One 2-hour lab shows as one lab on Today, not \"2 labs\"",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "The day strip counted saved entries, so one lab saved for two groups said \"2 labs\", and so did two lectures at the same time.",
    points: [
      "A photo scan also joins a lab it read as two halves, even if one half is missing its room or teacher, and marks it for you to check."
    ]
  },
  {
    id: "u596",
    date: "2026-12-23",
    title: "Timetable shows clearly what is marked, Today names late tasks, and the Tasks box grows as you type",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Timetable shows clearly what is marked, Today names late tasks, and the Tasks box grows as you type",
    points: [

    ]
  },
  {
    id: "u595",
    date: "2026-12-22",
    title: "Timetable still opens when a saved class has no name",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Timetable still opens when a saved class has no name",
    points: [

    ]
  },
  {
    id: "u594",
    date: "2026-12-22",
    title: "Timetable opens on today, and shows a task under its class on the day it is due",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Looking at another day no longer sticks: come back to Timetable and it is on today again.",
    points: [
      "Back still returns to the day you were on. Tap the task line to open the task."
    ]
  },
  {
    id: "u593",
    date: "2026-12-22",
    title: "A held card only comes back if what it says is still true",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "A held card only comes back if what it says is still true",
    points: [

    ]
  },
  {
    id: "u592",
    date: "2026-12-22",
    title: "A countdown card no longer pushes a message over a sheet's title",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "When a card and a message were both showing over an open sheet, neither edge of the screen had room.",
    points: [
      "The card now waits and returns after the message, unless what it says is no longer true."
    ]
  },
  {
    id: "u591",
    date: "2026-12-22",
    title: "Dev Notes keep recent updates, with older ones on GitHub",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Keep the last 31 days of notes, never fewer than 20, so the file every first visit downloads stops growing.",
    points: [

    ]
  },
  {
    id: "u590",
    date: "2026-12-22",
    title: "The later reminder offer waits while a class sheet is open, and the install card stays away for that visit",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "The later reminder offer waits while a class sheet is open, and the install card stays away for that visit",
    points: [

    ]
  },
  {
    id: "u589",
    date: "2026-12-22",
    title: "The class link review knows a lab group you saved earlier, and never saves a timetable with only breaks",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "The class link review knows a lab group you saved earlier, and never saves a timetable with only breaks",
    points: [

    ]
  },
  {
    id: "u588",
    date: "2026-12-22",
    title: "A timetable link in your class group now shows its own card, so classmates can see what it is before they tap",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "A timetable link in your class group now shows its own card, so classmates can see what it is before they tap",
    points: [

    ]
  },
  {
    id: "u587",
    date: "2026-12-22",
    title: "Got your timetable from a classmate's link? Today now opens with nothing on top of it",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "The offer to turn on reminders waits for a later day that still has a class to come.",
    points: [

    ]
  },
  {
    id: "u586",
    date: "2026-12-22",
    title: "The class link review no longer offers Not sure to a phone that already has a lab group",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "The class link review no longer offers Not sure to a phone that already has a lab group",
    points: [

    ]
  },
  {
    id: "u585",
    date: "2026-12-22",
    title: "The class link review names any class it will not count, and never shows a class as live during a holiday",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "The class link review names any class it will not count, and never shows a class as live during a holiday",
    points: [

    ]
  },
  {
    id: "u584",
    date: "2026-12-22",
    title: "A classmate's timetable link now asks one thing, your lab group, then shows your next day before you add it",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Inside Instagram, Open in Chrome comes first so the timetable is not lost.",
    points: [
      "A subject named C++ is no longer shortened to \"2 labs\"."
    ]
  },
  {
    id: "u583",
    date: "2026-12-22",
    title: "Opened a classmate's timetable link inside Instagram? Open in Chrome and Copy link now bring the timetable with you",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Opened a classmate's timetable link inside Instagram? Open in Chrome and Copy link now bring the timetable with you",
    points: [

    ]
  },
  {
    id: "u582",
    date: "2026-12-21",
    title: "Protect offline edits when storage fills before sync",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Protect offline edits when storage fills before sync",
    points: [

    ]
  },
  {
    id: "u581",
    date: "2026-12-21",
    title: "Restore account ownership on Undo and protect edits before the first sync",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Restore account ownership on Undo and protect edits before the first sync",
    points: [

    ]
  },
  {
    id: "u580",
    date: "2026-12-21",
    title: "Keep newer account details at startup and resume sync after semester recovery",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Keep newer account details at startup and resume sync after semester recovery",
    points: [

    ]
  },
  {
    id: "u579",
    date: "2026-12-21",
    title: "Keep edits safe through interrupted downloads and wait for sign-in Undo to close",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Keep edits safe through interrupted downloads and wait for sign-in Undo to close",
    points: [

    ]
  },
  {
    id: "u578",
    date: "2026-12-21",
    title: "Keep sync failures visible until the account responds again",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Keep sync failures visible until the account responds again",
    points: [

    ]
  },
  {
    id: "u577",
    date: "2026-12-21",
    title: "Ignore old Vault download errors after switching accounts",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Ignore old Vault download errors after switching accounts",
    points: [

    ]
  },
  {
    id: "u576",
    date: "2026-12-21",
    title: "Keep this desk with its account when storage fills up",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Keep this desk with its account when storage fills up",
    points: [

    ]
  },
  {
    id: "u575",
    date: "2026-12-21",
    title: "Ask the browser to keep installed desks available offline",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Ask the browser to keep installed desks available offline",
    points: [

    ]
  },
  {
    id: "u574",
    date: "2026-12-21",
    title: "Keep a partially downloaded desk with its original account",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Keep a partially downloaded desk with its original account",
    points: [

    ]
  },
  {
    id: "u573",
    date: "2026-12-21",
    title: "Keep attendance edits and failed downloads safe when saves overlap",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Keep attendance edits and failed downloads safe when saves overlap",
    points: [

    ]
  },
  {
    id: "u572",
    date: "2026-12-21",
    title: "Keep cached data and colour changes from replacing newer schoolwork",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Keep cached data and colour changes from replacing newer schoolwork",
    points: [

    ]
  },
  {
    id: "u571",
    date: "2026-12-21",
    title: "Reconcile changes received during Undo and reconnect before sending",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Reconcile changes received during Undo and reconnect before sending",
    points: [

    ]
  },
  {
    id: "u570",
    date: "2026-12-21",
    title: "Keep unsent changes visible until every write is confirmed",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Keep unsent changes visible until every write is confirmed",
    points: [

    ]
  },
  {
    id: "u569",
    date: "2026-12-21",
    title: "Check the account copy before sending offline changes",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Check the account copy before sending offline changes",
    points: [

    ]
  },
  {
    id: "u568",
    date: "2026-12-21",
    title: "Keep this device’s desk separate when accounts change",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Keep this device’s desk separate when accounts change",
    points: [

    ]
  },
  {
    id: "u567",
    date: "2026-12-21",
    title: "Keep chosen dates when late tasks stay open or two actions are undone",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Keep chosen dates when late tasks stay open or two actions are undone",
    points: [

    ]
  },
  {
    id: "u566",
    date: "2026-12-21",
    title: "Keep the due date visible beside long subject names",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Keep the due date visible beside long subject names",
    points: [

    ]
  },
  {
    id: "u565",
    date: "2026-12-21",
    title: "Keep later task edits when undoing a move and clarify shared reminders",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Keep later task edits when undoing a move and clarify shared reminders",
    points: [

    ]
  },
  {
    id: "u564",
    date: "2026-12-21",
    title: "Move late tasks to tomorrow, pick due dates faster and quiet Calm reminders",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Move late tasks to tomorrow, pick due dates faster and quiet Calm reminders",
    points: [

    ]
  },
  {
    id: "u563",
    date: "2026-12-21",
    title: "Show waiting cards after class even if you leave Today",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Show waiting cards after class even if you leave Today",
    points: [

    ]
  },
  {
    id: "u562",
    date: "2026-12-21",
    title: "Wait until you return to Today if class ends in the background",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Wait until you return to Today if class ends in the background",
    points: [

    ]
  },
  {
    id: "u561",
    date: "2026-12-21",
    title: "Keep unseen countdowns after a reload and skip outdated celebrations",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Keep unseen countdowns after a reload and skip outdated celebrations",
    points: [

    ]
  },
  {
    id: "u560",
    date: "2026-12-21",
    title: "Keep Today clear until you mark your class or it ends",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Keep Today clear until you mark your class or it ends",
    points: [

    ]
  },
  {
    id: "u559",
    date: "2026-12-21",
    title: "Keep the Vault viewer's whole × tappable on a phone",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "The full-screen Vault viewer cut off part of the bigger close button at the screen edge, leaving about 36 px to tap; now all 44 px fit.",
    points: [

    ]
  },
  {
    id: "u558",
    date: "2026-12-21",
    title: "Make the × that closes a sheet easier to tap on a phone",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Every sheet's close button now has a 44 px tap area round its icon, which stays on the sheet's top-right edge.",
    points: [
      "Part of #684"
    ]
  },
  {
    id: "u557",
    date: "2026-12-20",
    title: "An old Backup keeps the Lab group you set, even before you add any classes",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "An old Backup keeps the Lab group you set, even before you add any classes",
    points: [

    ]
  },
  {
    id: "u556",
    date: "2026-12-20",
    title: "A Backup that says \"no break\" or \"no aim\" turns them off when you restore your entire desk",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "A Backup that says \"no break\" or \"no aim\" turns them off when you restore your entire desk",
    points: [

    ]
  },
  {
    id: "u555",
    date: "2026-12-20",
    title: "Restore entire desk keeps the delete markers of tasks removed on this phone, and old Backups never change your Lab group",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Task and Vault delete markers stay, as at a New semester, so a task deleted here doesn't come back from your account after a restore.",
    points: [
      "A Backup from before 22 September keeps the Lab group of the desk in use, even when its profile has none."
    ]
  },
  {
    id: "u554",
    date: "2026-12-20",
    title: "Old Backups restore with New semester on, and Restore entire desk keeps the settings a Backup doesn't hold",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Backups from before 22 September (no timetable or attendance) now restore and leave this semester alone.",
    points: [
      "\"Restore entire desk\" brings a semester's timetable, Lab group and attendance back together, and keeps aims, holiday, hidden subjects and strip labels when the Backup lacks them.",
      "Closes #675, closes #679. Part of #680."
    ]
  },
  {
    id: "u553",
    date: "2026-12-20",
    title: "A break inside your own lab is caught before saving, whatever the tag's case",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Refs #674",
    points: [

    ]
  },
  {
    id: "u552",
    date: "2026-12-20",
    title: "Backups now say which format they are, and every format still restores",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "A new Backup file carries a format number.",
    points: [
      "Files without one, and files from newer versions, restore as before: nothing is refused for its format. Recorded in ADR 0004.",
      "Closes #673"
    ]
  },
  {
    id: "u551",
    date: "2026-12-20",
    title: "Labs tagged in small letters now show for their own Lab group",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "A lab the online reader tagged as b2 was hidden from B2 students and left out when the timetable was saved, and a lab tagged \"B2, C2\" in one piece also showed for B1.",
    points: [
      "Tags are now read one by one, in capitals.",
      "Closes #670 Closes #674"
    ]
  },
  {
    id: "u550",
    date: "2026-12-19",
    title: "Your first deadline keeps its time, asks when a date is unclear, and comes back after a refresh",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Your first deadline keeps its time, asks when a date is unclear, and comes back after a refresh",
    points: [
      "\"Lab report Friday at 5 PM\" fills in Due time; ranges and unsure times stay in the title.",
      "A missing or two-way date (like 04/05) is left blank with both choices shown; pick one or Ongoing.",
      "An unfinished first deadline survives a refresh in the same tab, and is never saved or synced.",
      "The first review shows title, date, time and Ongoing; subject, first step and more sit behind one line.",
      "Welcome reads \"Task or deadline\", with Example day one tap away and both tours under More options.",
      "Empty Today starts with Add timetable and Add a deadline; attendance and the example stay as links.",
      "The install card waits for three opens and a saved dated task or class."
    ]
  },
  {
    id: "u549",
    date: "2026-12-19",
    title: "Keep the fallback page in sync and clean scanner lint",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Keep the fallback page in sync and clean scanner lint",
    points: [

    ]
  },
  {
    id: "u548",
    date: "2026-12-19",
    title: "Highlighter's sheets, fields and buttons lose the old green tint, Lo-fi light's text and cards match its plum, and muted text follows each Theme",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Highlighter's sheets, fields and buttons lose the old green tint, Lo-fi light's text and cards match its plum, and muted text follows each Theme",
    points: [

    ]
  },
  {
    id: "u547",
    date: "2026-12-18",
    title: "Attendance words always match the percentage shown, so 75% never says 'above 75%'",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Attendance words always match the percentage shown, so 75% never says 'above 75%'",
    points: [

    ]
  },
  {
    id: "u546",
    date: "2026-12-18",
    title: "Present and safe keep one green in every Theme, as the design rules say",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Present and safe keep one green in every Theme, as the design rules say",
    points: [

    ]
  },
  {
    id: "u545",
    date: "2026-12-18",
    title: "A class marked while it is still on keeps a clear present dot or missed ring on Today's strip",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "A class marked while it is still on keeps a clear present dot or missed ring on Today's strip",
    points: [

    ]
  },
  {
    id: "u544",
    date: "2026-12-18",
    title: "Subjects and 'Can I skip this?' no longer say 'on the line' when you are above 75% with no class to spare",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Subjects and 'Can I skip this?' no longer say 'on the line' when you are above 75% with no class to spare",
    points: [

    ]
  },
  {
    id: "u543",
    date: "2026-12-18",
    title: "Red 'at risk' attendance figures are a shade deeper, so they stay readable on a selected row on a laptop",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Red 'at risk' attendance figures are a shade deeper, so they stay readable on a selected row on a laptop",
    points: [

    ]
  },
  {
    id: "u542",
    date: "2026-12-18",
    title: "Attendance above 75% with no class to spare now says so, instead of 'right on 75%'",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Attendance above 75% with no class to spare now says so, instead of 'right on 75%'",
    points: [

    ]
  },
  {
    id: "u541",
    date: "2026-12-18",
    title: "Lo-fi: the dotted 'now' line on Today's strip runs behind the classes, not through their names",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Lo-fi: the dotted 'now' line on Today's strip runs behind the classes, not through their names",
    points: [

    ]
  },
  {
    id: "u540",
    date: "2026-12-18",
    title: "Today's strip and attendance colours follow your Theme, and a missed class shows as a ring, not just red",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Today's strip and attendance colours follow your Theme, and a missed class shows as a ring, not just red",
    points: [

    ]
  },
  {
    id: "u539",
    date: "2026-12-18",
    title: "Highlighter: Save, Add and the + button use the theme's charcoal, not the old green",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Highlighter: Save, Add and the + button use the theme's charcoal, not the old green",
    points: [

    ]
  },
  {
    id: "u538",
    date: "2026-12-18",
    title: "Lo-fi light: the page and text now take the theme's lavender-grey and plum, not teal",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Lo-fi light: the page and text now take the theme's lavender-grey and plum, not teal",
    points: [

    ]
  },
  {
    id: "u537",
    date: "2026-12-18",
    title: "Highlighter dark: the class on now in Today's day strip is easier to read",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Highlighter dark: the class on now in Today's day strip is easier to read",
    points: [

    ]
  },
  {
    id: "u536",
    date: "2026-12-18",
    title: "The phone's top bar shows the new Theme colours from the first moment the app opens",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "The phone's top bar shows the new Theme colours from the first moment the app opens",
    points: [

    ]
  },
  {
    id: "u535",
    date: "2026-12-18",
    title: "Lo-fi: the class you're in, today's date and your name now glow lavender instead of amber",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Lo-fi: the class you're in, today's date and your name now glow lavender instead of amber",
    points: [

    ]
  },
  {
    id: "u534",
    date: "2026-12-18",
    title: "Campus Sunset and Lo-fi in Dark: Settings, forms and the welcome screen now match their Theme (navy and plum instead of teal-grey)",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Campus Sunset and Lo-fi in Dark: Settings, forms and the welcome screen now match their Theme (navy and plum instead of teal-grey)",
    points: [

    ]
  },
  {
    id: "u533",
    date: "2026-12-18",
    title: "Fresher colours for three Themes: Campus Sunset is now blue and pink, Lo-fi is plum and lavender, and Old Campus has a warmer brick red",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Fresher colours for three Themes: Campus Sunset is now blue and pink, Lo-fi is plum and lavender, and Old Campus has a warmer brick red",
    points: [
      "Campus Sunset: Wada 314 (Deep Lyons Blue + Eosine Pink), so it no longer looks like a blue Highlighter.",
      "Lo-fi: Wada 307 (Cotinga Purple + Grayish Lavender). In Dark, buttons take a soft violet so lavender only marks \"now\".",
      "Old Campus: Wada 124 (Pale Burnt Lake + Olive Yellow), including the welcome screen button.",
      "Dark pages lean toward each Theme's own colour; Highlighter stays neutral.",
      "Ticks in sheets and focus rings on light pages use a deeper shade of each accent so they are easy to see (3:1). This also fixes Highlighter and Lo-fi, which were below that before.",
      "Settings swatches show the new colours."
    ]
  },
  {
    id: "u532",
    date: "2026-12-17",
    title: "Deadline import: \"hasn't been cancelled\" or \"isn't cancelled\" no longer unticks the earlier deadline",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Deadline import: \"hasn't been cancelled\" or \"isn't cancelled\" no longer unticks the earlier deadline",
    points: [

    ]
  },
  {
    id: "u531",
    date: "2026-12-17",
    title: "Deadline import: only the teacher's own matching cancellation calls off an earlier deadline, and bullet notes under one deadline stay one row",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Deadline import: only the teacher's own matching cancellation calls off an earlier deadline, and bullet notes under one deadline stay one row",
    points: [
      "A cancellation must come from the same sender, be about the same kind of deadline (a quiz is not a lab exam), and not be a question or \"not cancelled\".",
      "Same-day lists split only when each item names a different subject, or a \"Submissions:\" heading lists bare names.",
      "\"from 5 pm on 20 Dec to 8 pm on 22 Dec\" reads 22 Dec, 8 pm.",
      "Timetable review: the scan's doubt about a break is kept apart from class rows, so switching a doubtful class to Off and back still asks for a check."
    ]
  },
  {
    id: "u530",
    date: "2026-12-17",
    title: "Deadline import: a cancelled or re-timed deadline no longer stays ticked, and scan breaks the photo reader was unsure of ask for a check",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Deadline import: a cancelled or re-timed deadline no longer stays ticked, and scan breaks the photo reader was unsure of ask for a check",
    points: [
      "A later \"cancelled\" message unticks the earlier matching quiz or submission too.",
      "A new time on the same day ticks only the new time (\"Moved to 3:00 PM\").",
      "\"Check which deadline moved\" starts unticked.",
      "\"DBMS assignment extended\" with assignments 1 and 2 earlier marks both \"May have moved\".",
      "\"from 20 Dec at 5 pm to 22 Dec at 8 pm\" reads 8 pm; \"05:30\" stays morning.",
      "Numbered lists of submissions on the same day become separate rows.",
      "\"from Monday to Tuesday\", \"from 20.12 to 22.12\", \"preponed\" and a pasted \"(extended till …)\" line read correctly.",
      "Timetable review: a break the scan was unsure of shows Check instead of \"Nothing flagged\"."
    ]
  },
  {
    id: "u529",
    date: "2026-12-17",
    title: "Keep the right deadlines ticked when a teacher extends twice",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "A second extension now also marks the first one as moved, so only the latest date starts ticked.",
    points: [
      "\"Kal ke liye\" is read as tomorrow again, a changed time is kept when you swap the day, and a \"DBMS\" extension no longer flags an unrelated Computer Networks deadline."
    ]
  },
  {
    id: "u528",
    date: "2026-12-17",
    title: "Match \"CN\" to \"Computer Networks\" when a deadline moves",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "When a teacher moves a deadline using a short name and the first message used the full name, the app now uses your subjects to link them.",
    points: [
      "If it still cannot tell which deadline moved, the new message says \"Check which deadline moved\" and the ones it could mean start unticked."
    ]
  },
  {
    id: "u527",
    date: "2026-12-17",
    title: "Flag deadlines the app is not sure about instead of guessing silently",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "\"next Friday\", \"kal\" and \"parso\" can mean two days: the likelier one is shown with \"Check the day\" and a one-tap button for the other, and the row starts unticked.",
    points: [
      "\"Submit by 21.12\" is now read as 21 December. A moved deadline is only linked when the subject clearly matches, and the message that moved it is shown. When a message like \"Assignment extended to Monday\" names no subject and more than one deadline could be meant, each says \"May have moved\" and starts unticked."
    ]
  },
  {
    id: "u526",
    date: "2026-12-17",
    title: "Spot moved and cancelled deadlines when reading class messages",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "When a later message moves a deadline, the old row now says \"Moved to\" the new day and starts unticked; a cancelled test or submission says \"Cancelled\" and starts unticked too.",
    points: [
      "\"EOD\" and \"by midnight\" mean 11:59 pm, polls are skipped, and a list of deadlines in one message gives one row each. More date styles are read (21-Dec-2026, 2026-12-21, Tues, Thurs, \"22 tarikh\", 23:59, \"till 6 today\"), and page, unit and section numbers are no longer mistaken for dates."
    ]
  },
  {
    id: "u525",
    date: "2026-12-17",
    title: "Read moved and multi-day deadlines from class messages correctly",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "\"Extended from 18 Dec to 22 Dec\" and \"postponed from 19/12 to 23/12\" now give the new date.",
    points: [
      "\"12-14 Jan\" exams are found and start on the 12th. \"On 15th Dec\" stays in December, \"due in 2 days\" is read, and the \"This message was edited\" note no longer ends up in task titles."
    ]
  },
  {
    id: "u524",
    date: "2026-12-17",
    title: "Timetable photo review shows an unreadable time as plain text",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "If a scan returned a time it could not read, the review put that text straight into the page.",
    points: [
      "It is now always shown as plain text."
    ]
  },
  {
    id: "u523",
    date: "2026-12-17",
    title: "Today suggests catch-up work and scan review flags joined subject names",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Free periods on Today suggest the nearest task you can do then, and tasks due today show their time.",
    points: [
      "Pasted submission messages can offer a shorter title only when the rest is just the deadline. Timetable photo review flags possibly joined subject names, including ones read on the phone, and \"Name looks right\" confirms the name without clearing other scan doubts."
    ]
  },
  {
    id: "u522",
    date: "2026-12-16",
    title: "A nearly full device can still choose a desk, and startup problems say what they are",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "A nearly full device can still choose a desk, and startup problems say what they are",
    points: [

    ]
  },
  {
    id: "u521",
    date: "2026-12-16",
    title: "Choosing a desk is safe even if the device shuts down halfway",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "If the app is closed by a crash or power loss in the middle of choosing a desk, it comes back as it was and offers the choice again.",
    points: [
      "A failed choice now says \"Nothing changed. Try again.\", and a device too full to finish restoring says so instead of showing an app that does not respond."
    ]
  },
  {
    id: "u520",
    date: "2026-12-16",
    title: "Choosing your account's desk always keeps this device's desk for Undo",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Choosing your account's desk always keeps this device's desk for Undo",
    points: [

    ]
  },
  {
    id: "u519",
    date: "2026-12-16",
    title: "Undo right after choosing your account's desk works even while a send waits",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Undo right after choosing your account's desk works even while a send waits",
    points: [

    ]
  },
  {
    id: "u518",
    date: "2026-12-16",
    title: "A sync that waits for storage space now retries on its own",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "A sync that waits for storage space now retries on its own",
    points: [

    ]
  },
  {
    id: "u517",
    date: "2026-12-16",
    title: "Choosing your account's desk still sends tasks only this device has",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Choosing your account's desk still sends tasks only this device has",
    points: [

    ]
  },
  {
    id: "u516",
    date: "2026-12-16",
    title: "Signing in on a new device and choosing a desk no longer gets stuck",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "When a device signs in for the first time and its desk differs from your account's, choosing a desk also answers the sign-in question.",
    points: [
      "A safety copy of the device as it was is kept first, and tasks from both sides stay."
    ]
  },
  {
    id: "u515",
    date: "2026-12-16",
    title: "A failed desk choice can always be finished safely after a reload",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "If putting things back after a failed desk choice runs out of space, the earlier copy is kept in the recovery record and restored when the app next starts.",
    points: [
      "A desk choice also waits until you answer the first sign-in question."
    ]
  },
  {
    id: "u514",
    date: "2026-12-16",
    title: "Choosing a desk offers Undo only when it can undo, and shows merged tasks",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Undo after choosing a desk now appears only when there is an earlier desk to go back to, and a task or link the choice removed is offered back with the usual \"Undo last merge\" note.",
    points: [

    ]
  },
  {
    id: "u513",
    date: "2026-12-16",
    title: "A device that lost track of its last sync now gets the desk choice",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Within one semester, a device that could not save what it last agreed with your account no longer waits forever: it offers the desk choice, and taking your account's desk replaces its scans exactly instead of mixing them.",
    points: [

    ]
  },
  {
    id: "u512",
    date: "2026-12-16",
    title: "\"This device\" now always keeps this device's settings too",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Choosing this device's desk sends its settings even when the timetable and attendance on both sides already match, and a desk choice that fails on a nearly full device restores everything safely.",
    points: [

    ]
  },
  {
    id: "u511",
    date: "2026-12-16",
    title: "If choosing a desk fails part way, everything goes back as it was",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "A desk choice that fails part way, for example because the device is full, now puts back your timetable, attendance, tasks and links exactly as they were, and offers the choice again.",
    points: [

    ]
  },
  {
    id: "u510",
    date: "2026-12-16",
    title: "A full device waits instead of sending an incomplete task list",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "When a device cannot save an update because it is full, it now waits and sends nothing until there is room, so your account's tasks stay safe.",
    points: [
      "If choosing your account's desk fails for lack of space, nothing changes and the choice stays on screen to try again."
    ]
  },
  {
    id: "u509",
    date: "2026-12-16",
    title: "A device that runs out of space never overwrites your other devices' tasks",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "When saving an update from your account fails because the device is full, it is no longer treated as synced: the next update tries again, and changes made meanwhile merge instead of replacing your account's tasks.",
    points: [
      "A deleted task or link can no longer come back because its delete note failed to save."
    ]
  },
  {
    id: "u508",
    date: "2026-12-16",
    title: "Switching desks on a full phone never loses or overwrites tasks",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "If your device runs out of space while choosing a desk, it no longer sends an incomplete task list over your account's, and a switch that fails puts your tasks and links back exactly as they were.",
    points: [

    ]
  },
  {
    id: "u507",
    date: "2026-12-16",
    title: "Choosing this device's desk keeps tasks your other devices added",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "\"This device\" now merges your account's tasks and links in before it sends, so a task added on your phone is not lost.",
    points: [
      "If your device runs out of space while switching, nothing it has not sent yet is dropped."
    ]
  },
  {
    id: "u506",
    date: "2026-12-16",
    title: "Choosing your account's desk keeps tasks and links added on either device",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "When a device stuck on unsent changes takes your account's desk, tasks and links merge as they do for any update, and anything it never sent goes out once.",
    points: [
      "A change that reached your account just before a new semester began no longer leaves the device waiting forever."
    ]
  },
  {
    id: "u505",
    date: "2026-12-16",
    title: "A device stuck on \"Still syncing\" can now choose your account's desk",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "A device that made changes on an old desk, after your phone started a new semester, could never send them, and \"Choose one desk\" kept saying \"Still syncing\".",
    points: [
      "It now asks you to choose, and either choice works: \"Your account\" keeps this device's desk (with those changes) in Past semesters, and \"This device\" sends it to your other devices. Taking your account's desk no longer writes anything to your account."
    ]
  },
  {
    id: "u504",
    date: "2026-12-16",
    title: "A laptop joining a new semester resets its attendance in two more cases",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "When the sign-in question was open as the new semester arrived, or the laptop still had an old \"waiting to sync\" mark, it kept last term's scans or attendance after joining.",
    points: [
      "Both now reset to the new semester. A laptop's old timetable is not added to Past semesters when only the timetable changed; it stays in the backup taken when the account moved."
    ]
  },
  {
    id: "u503",
    date: "2026-12-16",
    title: "Clearer \"Choose one desk\" sheet and calmer message swipes",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "The \"Choose one desk\" sheet now also names mark subjects only one side has, and a full phone says \"No space to switch. Nothing changed.\"",
    points: [
      "Swiping a message away uses the app's own speed and curve."
    ]
  },
  {
    id: "u502",
    date: "2026-12-16",
    title: "Earlier weeks: keyboard focus starts on Close, and on narrow tablets a message beside the sheet stays fully on screen",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Earlier weeks: keyboard focus starts on Close, and on narrow tablets a message beside the sheet stays fully on screen",
    points: [

    ]
  },
  {
    id: "u501",
    date: "2026-12-16",
    title: "Subject page: Earlier weeks shows each past week's count and names the classes you missed",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "A quiet \"Earlier weeks\" link under a subject's This week strip opens a sheet: one line per past week (\"2 of 4\"), with only missed classes and waiting ODs named by day and time.",
    points: [
      "Labs are counted on their own. Weeks your ERP figures already include are left out, with one line saying so. It only reads your marks; nothing is saved or changed.",
      "A countdown or other message no longer covers an open sheet: on a phone it moves above it, on a laptop it sits beside the panel."
    ]
  },
  {
    id: "u500",
    date: "2026-12-16",
    title: "This week names the right weekday for a task due later in the week, even across a clock change",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "This week names the right weekday for a task due later in the week, even across a clock change",
    points: [

    ]
  },
  {
    id: "u499",
    date: "2026-12-16",
    title: "Only a new semester or a chosen desk resets scans on another device",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Old scans and mark subjects are now replaced only when a device takes another semester or a desk chosen on another device.",
    points: [
      "Within one semester they still combine as before, so nothing changes for students on the old sync. The \"Choose one desk\" sheet now names the first four subjects and \"and N more\" instead of listing every subject."
    ]
  },
  {
    id: "u498",
    date: "2026-12-16",
    title: "This week page: the next deadline or exam leads, and nothing repeats Today; Today's late line is quieter",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "The Daily Briefing page is now This week: the next thing due or the exams first, then what's due, days to exams and the week's classes, in one column.",
    points: [
      "Overall attendance, subjects at risk and Late stay on Today. Today's Late line shows just the count and Look through."
    ]
  },
  {
    id: "u497",
    date: "2026-12-16",
    title: "Messages can be swiped away and keep their time under a finger or mouse",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Swipe a message left or right to close it, a failure too.",
    points: [
      "A short drag springs back. A message no longer stops its countdown when the mouse is over it or a finger rests on it; keyboard focus still holds it. A message shown while a sheet is opening no longer ends up over the sheet's main button."
    ]
  },
  {
    id: "u496",
    date: "2026-12-16",
    title: "A laptop stuck on last semester can now catch up with your phone",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "When a device's desk is already in your account (every mark, scan and count it has is in the account's semester or the backup taken at the move), it now joins with no question, and a new semester started on another device resets its attendance, scans and mark subjects too.",
    points: [
      "When the two desks really differ, Today and Settings show one line: \"This device and your account have different desks. Choose one.\" It opens a sheet with both sides (subjects, marks, last mark, what only that side has). The one you pick is used on every device; the other goes to Past semesters, and Undo brings it back. Past semesters entries from another device get a \"Use this copy\" button. The dead-end \"Review required\" and \"Older device conflict\" messages are gone; an older app version writing marks now shows \"A device is on an old version. Open it and refresh.\" once.",
      "For the owner: cdSemesterDiff() in the console lists what differs, read-only."
    ]
  },
  {
    id: "u495",
    date: "2026-12-15",
    title: "Today's overall attendance line shows a whole number like Subjects and Briefing; on a laptop it shows once, as the exact ERP figure",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Today's overall attendance line shows a whole number like Subjects and Briefing; on a laptop it shows once, as the exact ERP figure",
    points: [

    ]
  },
  {
    id: "u494",
    date: "2026-12-15",
    title: "The 7-days-to-exams note no longer covers the Present button on Today",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "The 7-days-to-exams note no longer covers the Present button on Today",
    points: [

    ]
  },
  {
    id: "u493",
    date: "2026-12-15",
    title: "Past-semester copies on a stuck device are kept unless they are exact duplicates",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Past-semester copies on a stuck device are kept unless they are exact duplicates",
    points: [

    ]
  },
  {
    id: "u492",
    date: "2026-12-15",
    title: "A laptop or phone stuck before the last update now joins the new semester sync",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "A laptop or phone stuck before the last update now joins the new semester sync",
    points: [

    ]
  },
  {
    id: "u491",
    date: "2026-12-15",
    title: "A change made while a device is joining the new semester sync is never overwritten",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "A change made while a device is joining the new semester sync is never overwritten",
    points: [

    ]
  },
  {
    id: "u490",
    date: "2026-12-15",
    title: "A second phone or laptop now picks up the new semester sync instead of keeping its old timetable",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "When one device had already moved to the new sync, another device that still had a timetable and marks refused the account's copy and kept its own.",
    points: [
      "It now joins when its records match the account's last old copy, and a device stuck from an earlier try is cleaned up on its next start. A device with different records is still never overwritten."
    ]
  },
  {
    id: "u489",
    date: "2026-12-15",
    title: "Undo after a new semester never brings a deleted task back, and catch-up sends kept marks",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Undo is refused once anything it would put back changed, including a task deleted since.",
    points: [
      "During the catch-up before the new sync, a phone that kept marks the account lacks now sends them, so the move can finish."
    ]
  },
  {
    id: "u488",
    date: "2026-12-15",
    title: "Removed old marks stay out of Settings if another phone brings them back",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Takes back the sign-in change from the last commit: it could drop marks whose earlier send never reached the account.",
    points: [
      "Instead, marks you removed stay hidden on that phone if another phone's older copy restores them. They never count either way."
    ]
  },
  {
    id: "u487",
    date: "2026-12-15",
    title: "Marks removed on one phone stay removed when another phone signs back in",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "A phone that keeps its own attendance on sign-in, because it holds a mark the account never got, now also drops the marks your other phone deleted since the last sync, unless they were changed on this phone.",
    points: [

    ]
  },
  {
    id: "u486",
    date: "2026-12-15",
    title: "Safer sign-in after switching accounts, and Undo no longer erases newer marks",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "A change waiting for one account is no longer sent into it when the phone last synced with a different account.",
    points: [
      "Undo after starting a new semester is refused once something changed since, so a mark made meanwhile is never wiped. Removing the only old marks on a desk also removes them from the account."
    ]
  },
  {
    id: "u485",
    date: "2026-12-15",
    title: "Old marks in Settings fold to one line, and can be removed or hidden",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "The list of marks that match no subject now sits behind one line, \"3 old marks aren't counted · Review\".",
    points: [
      "Inside, \"Remove all\" deletes them for good (they never counted, so no percentage changes) with Undo, and \"Hide from Settings\" takes the line away on this device until a new one appears."
    ]
  },
  {
    id: "u484",
    date: "2026-12-15",
    title: "Marks made while signed out are no longer replaced when you sign back in",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "A change made while signed out now waits for the account this phone last synced with, so signing back in keeps it and sends it, instead of taking the account's older copy.",
    points: [

    ]
  },
  {
    id: "u483",
    date: "2026-12-15",
    title: "A phone that differs from your account no longer stops syncing when the new semester sync is switched on",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Before moving, the phone now does one normal sync round: it takes the account's newer changes, sends its own (also marks made while signed out), and moves once both match.",
    points: [
      "If it still can't move, it keeps syncing the old way and tries again next time, with no question."
    ]
  },
  {
    id: "u482",
    date: "2026-12-15",
    title: "Undo after starting a new semester, and move last semester's marks from Settings",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Undo after starting a new semester, and move last semester's marks from Settings",
    points: [
      "\"New semester started\" now has Undo, so a wrong pick can be taken back.",
      "Settings: under old marks that need a subject, \"From last semester?\" moves marks and ERP scans from before the day this semester started into Past semesters. Manual adjustments stay. Undo puts them back.",
      "A backup restored onto an empty phone now simply becomes the desk.",
      "Only where the new semester flow is switched on."
    ]
  },
  {
    id: "u481",
    date: "2026-12-15",
    title: "Keep the semester question off for phones that never signed in, for now",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Only accounts switched on from the console get the question in this step, so every first use can be turned off without a new version.",
    points: [
      "Phones that never signed in get it in a later update, after a day of testing on a real account."
    ]
  },
  {
    id: "u480",
    date: "2026-12-14",
    title: "Update three browser checks for the semester question",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "A fresh test page is a phone that never signed in, so it now asks \"What are you saving?\" before replacing a timetable with marks, and a restored backup first lands in Past semesters.",
    points: [
      "The checks pick \"Changes for this semester\" and \"Restore entire desk\" where those now show."
    ]
  },
  {
    id: "u479",
    date: "2026-12-14",
    title: "Turn the new semester question on for everyone",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Phones that never signed in now get the \"What are you saving?\" question when a new timetable is saved over old marks, so last semester's marks move to Past semesters instead of cluttering Settings.",
    points: [
      "Accounts get it through one console switch for everyone (semesterSwitch/all); an account's own switch still wins, and turning it off sends phones back to the old sync with every mark.",
      "The app reads both switches at once, so starting up waits for one round trip."
    ]
  },
  {
    id: "u478",
    date: "2026-12-14",
    title: "Today's way back card uses the same text sizes as the rest of Today",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Today's way back card uses the same text sizes as the rest of Today",
    points: [

    ]
  },
  {
    id: "u477",
    date: "2026-12-14",
    title: "Today shows the classes that get you back to 75%, with dates, in place of the ring",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "When a lecture is under 75%, the class card on Today now lists your next classes for that subject and the day you are back above 75% if you go to them.",
    points: [
      "Tap it to see your next 10 classes, the percent after each one, and what skipping any of them would cost. Nothing you try there is saved."
    ]
  },
  {
    id: "u476",
    date: "2026-12-14",
    title: "Card reader: split names glued to \"and\"; kits can set their own floors",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "OCR glued \"Digital Electronicsand\" next to the % pill on real JUNO screenshots.",
    points: [
      "The kit test now reads an optional floors.json from the kit, so a kit with real answers fails on a regression instead of passing at 0%."
    ]
  },
  {
    id: "u475",
    date: "2026-12-14",
    title: "Every open phone now shows the update-your-other-phone notice, not just the first one",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Every open phone now shows the update-your-other-phone notice, not just the first one",
    points: [

    ]
  },
  {
    id: "u474",
    date: "2026-12-14",
    title: "Card reader: a class total read as \"l9\" still counts",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Card reader: a class total read as \"l9\" still counts",
    points: [

    ]
  },
  {
    id: "u473",
    date: "2026-12-14",
    title: "Card reader: read JUNO cards from real phone OCR",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Tesseract on real screenshots drops the \"P: 18\" chip and reads only \"A: l 19 classes\", swaps O and 0 in course codes, and leaves stray lines from the card icons.",
    points: [
      "Present now comes from the class total when P is missing, l/I/| read as 1, and 11-character JUNO codes get each character put back in its letter or digit slot."
    ]
  },
  {
    id: "u472",
    date: "2026-12-14",
    title: "Kit test: --dump-ocr shows what Tesseract read from each image",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Kit test: --dump-ocr shows what Tesseract read from each image",
    points: [

    ]
  },
  {
    id: "u471",
    date: "2026-12-14",
    title: "Tell students to update their other phone when an older app version there makes marks",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Marks made by an older version are left where they are and never copied into the new sync.",
    points: [
      "Tasks and links from it still arrive as before."
    ]
  },
  {
    id: "u470",
    date: "2026-12-14",
    title: "Let students choose which device's timetable or settings to keep when both changed",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "When the timetable, group, counts or another setting changed differently on two devices while offline, Today now says so and a sheet offers this device's version or the other device's.",
    points: [
      "Only the parts changed on both follow the choice; every other change from both devices is kept."
    ]
  },
  {
    id: "u469",
    date: "2026-12-14",
    title: "Let each account's new sync be switched on and off safely, keeping every mark",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "The new semester sync stays off unless this account is switched on.",
    points: [
      "Switching it off hands the newest desk back to the old record once, or asks which copy to keep when a phone still has unsent marks. Undo keeps a phone on the old sync. The first backup of the old record can be made once and never changed."
    ]
  },
  {
    id: "u468",
    date: "2026-12-14",
    title: "Attendance scan reads JUNO's new course cards",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "JUNO's app now shows each course as a card instead of a table.",
    points: [
      "Scanned on the phone, every course came out named \"classes\" and the \"attend the next N classes\" line turned into a fake course. The scan now reads each card's name, code and counts, and skips a card cut off at the top of the screenshot."
    ]
  },
  {
    id: "u467",
    date: "2026-12-14",
    title: "Stop retrying sync when the desk is too big for the cloud, and send again once it fits",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Stop retrying sync when the desk is too big for the cloud, and send again once it fits",
    points: [

    ]
  },
  {
    id: "u466",
    date: "2026-12-14",
    title: "Let students pick the right answer when two devices mark the same class differently",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "When the same class was marked differently on two devices while offline, Today now shows it as \"Two answers\" and the class sheet lets the student keep one of them, or a different answer.",
    points: [
      "The pick then syncs like any other combined change. Only on the local test setup for now; nothing changes for students yet."
    ]
  },
  {
    id: "u465",
    date: "2026-12-14",
    title: "Combine two devices' offline attendance when they marked different classes",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Each device keeps the copy it last agreed with the server on and does a three-way merge per class and date.",
    points: [
      "The same class changed differently on both, or a timetable or group changed on both, still stays on the device for review. Emulator transport only."
    ]
  },
  {
    id: "u464",
    date: "2026-12-14",
    title: "Keep the semester path dormant in the live app so a restored backup never stops account sync",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "semesterLocal() is now true only in the local demo.",
    points: [
      "Outside it a backup restores in place exactly as before this PR, and any past semesters it carries stay on the device. ordinary-startup.mjs covers this and runs in npm test."
    ]
  },
  {
    id: "u463",
    date: "2026-12-14",
    title: "Second device joins the semester after a simultaneous first sync, and a device whose save already landed stops showing a false conflict",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "The device that loses a simultaneous first migration now drops its staged import (it never landed) and receives the winner's semester.",
    points: [
      "The active document keeps the last 64 accepted tokens in 'landed', so a device whose acknowledgment was lost sees its write already arrived and takes the newer copy instead of staying pending. Emulator-only path; live app unchanged."
    ]
  },
  {
    id: "u462",
    date: "2026-12-14",
    title: "Document draft PR #636 verification, reproduction and remaining release gates for Claude Code",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Document draft PR #636 verification, reproduction and remaining release gates for Claude Code",
    points: [

    ]
  },
  {
    id: "u461",
    date: "2026-12-14",
    title: "Checkpoint semester rollover, recoverable migration and emulator-only compatibility tests",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Checkpoint semester rollover, recoverable migration and emulator-only compatibility tests",
    points: [

    ]
  },
  {
    id: "u460",
    date: "2026-12-13",
    title: "Keep flash-lite-latest as main, add Gemini 3.5 Flash-Lite as first fallback",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Full-pipeline kit run with 3.5 first passed 3/4, the live chain passed 4/4, so accuracy is a wash and the live main model stays.",
    points: [
      "3.5 adds its own free reads as the first fallback. The kit now counts a full subject name from the sample's legend (e.g. Engineering Chemistry D1) as that subject's code, and the test kit README no longer lists Mistral as free."
    ]
  },
  {
    id: "u459",
    date: "2026-12-13",
    title: "Take Mistral out: its API is no longer free",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "A new free Mistral account's key answers every chat and OCR call with 'You need a subscription to access this API' (seen on the owner's kit run, 2026-12-13).",
    points: [
      "The PR keeps Gemini 3.5 Flash-Lite as the main model, the 'served by' and 'why' kit lines, and the local-proxy kit fix."
    ]
  },
  {
    id: "u458",
    date: "2026-12-13",
    title: "Kit: reach a local wrangler dev proxy through the page's own address",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Chromium's Local Network Access blocks the kit page (served as the real site) from calling http://localhost, so every Mistral call failed with 'Failed to fetch'.",
    points: [
      "Local proxy calls now go same-origin to /__localproxy and are forwarded from Node. The why: line skips legs turned off by --provider so it shows the real error."
    ]
  },
  {
    id: "u457",
    date: "2026-12-13",
    title: "Add a script that scores Gemini 3.5 and Mistral on the owner's PC",
    category: "Feature",
    tag: "Feature",
    tagColor: "var(--accent)",
    summary: "score-scanners.ps1 runs the full kit on the live proxy, then asks for a Mistral key (hidden input, saved only to ai-proxy/.dev.vars), starts wrangler dev and scores both Mistral legs into scanner-scores.txt.",
    points: [

    ]
  },
  {
    id: "u456",
    date: "2026-12-13",
    title: "Make Gemini 3.5 Flash-Lite the main scan model",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Kit with Gemini alone on 2026-12-13: 3.5 passed 4/4 (sample-03 85%), flash-lite-latest passed 3/4 (sample-03 73%, failed).",
    points: [
      "Same speed or faster. flash-lite-latest becomes the first fallback."
    ]
  },
  {
    id: "u455",
    date: "2026-12-13",
    title: "Add Mistral and Gemini 3.5 Flash-Lite as scoreable scan options (off the live path)",
    category: "Feature",
    tag: "Feature",
    tagColor: "var(--accent)",
    summary: "Mistral vision and Mistral OCR legs route through the AI proxy (new /v1/mistral and /v1/mistral-ocr, allow-listed by MISTRAL_MODELS) and stay out of the scan rotation until MISTRAL_IN_ROTATION is turned on.",
    points: [
      "Gemini 3.5 Flash-Lite leads the fallback list; the kit now prints which model actually served a Gemini alias and why an AI leg failed."
    ]
  },
  {
    id: "u454",
    date: "2026-12-13",
    title: "Timetable photos: read again any class the AI skipped, and straighten tilted grids first",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "After the AI reads a timetable photo, the app now looks for boxes that have writing in them but got no class from the AI.",
    points: [
      "Those boxes are cut out of the photo and read again together in one small extra AI call, which only happens when something was skipped. The table lines are also straightened before they are measured, so photos tilted a couple of degrees either way get their long classes fixed too."
    ]
  },
  {
    id: "u453",
    date: "2026-12-12",
    title: "Let the printed table lines set how long each class runs on a photo",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "The AI often read a lab or elective that spans several hours as only its first hour.",
    points: [
      "After the AI reads a photo, the app now finds the ruled boxes in the picture and stretches each class to the full box it was written in. It only ever lengthens a class, and if the table's lines don't line up clearly it leaves the AI's reading untouched."
    ]
  },
  {
    id: "u452",
    date: "2026-12-12",
    title: "Fix classes that cover several hours on a timetable photo being read as one hour",
    category: "Fix",
    tag: "Fix",
    tagColor: "var(--red)",
    summary: "The AI now also writes, for every day, what covers each hour column.",
    points: [
      "When the same cell shows up under several columns in a row, the app stretches that class over all of them, and joins a lab block it read as two separate hours. It never adds a class the AI didn't read."
    ]
  },
  {
    id: "u451",
    date: "2026-12-12",
    title: "Help the AI read tilted timetable photos: follow the grid lines, list every batch in a lab cell, and give long cells their full span",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Also lets the test kit accept the full subject names from the legend on sample-07, so a correct name is no longer scored as a miss.",
    points: [

    ]
  },
  {
    id: "u450",
    date: "2026-12-12",
    title: "Take Gemma 4 31B back out of the photo reading list: it took over 45 seconds and never answered",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Take Gemma 4 31B back out of the photo reading list: it took over 45 seconds and never answered",
    points: [

    ]
  },
  {
    id: "u449",
    date: "2026-12-12",
    title: "Keep timetable photo scans working after the flash allowance runs out",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Each Gemini flash model allows about 20 free requests a day, shared by every student through the one proxy key, so scans dropped to weaker readers after a few dozen a day.",
    points: [
      "Gemma 4 (free on the Gemini API, much larger daily allowance, reads images) now comes right after the two flash-lite models. Gemma requests leave out JSON mode, which Gemma rejects, and thought parts are skipped when reading the answer.",
      "The photo sent to the AI is capped at 1600px on its long side (the on-device reader keeps 2000px), which cuts image tokens for camera photos and leaves WhatsApp photos unchanged.",
      "Adds the Dec 2026 SY-AIDS phone photo (sample-07) to the timetable test kit, with three batches per lab cell."
    ]
  },
  {
    id: "u448",
    date: "2026-12-12",
    title: "Calmer motion: every animation uses the same few speeds, and hints stop moving after a few turns",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Calmer motion: every animation uses the same few speeds, and hints stop moving after a few turns",
    points: [
      "One set of motion speeds (fast, normal, slow) and one easing curve, written into the polish rules",
      "Buttons and chips animate only what changes on a tap, so older phones stay smooth",
      "The \"Slide me sideways\" hint, the holiday picture and the onboarding arrow move a few times, then rest",
      "Two unused \"now\" pulses removed",
      "The style check now blocks \"transition: all\" and new loose animation speeds"
    ]
  },
  {
    id: "u447",
    date: "2026-12-12",
    title: "Fix small spelling slips when a timetable is read on the phone",
    category: "Fix",
    tag: "Fix",
    tagColor: "var(--red)",
    summary: "Fix small spelling slips when a timetable is read on the phone",
    points: [

    ]
  },
  {
    id: "u446",
    date: "2026-12-12",
    title: "Read on this phone now reads MDM correctly",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Read on this phone now reads MDM correctly",
    points: [

    ]
  },
  {
    id: "u445",
    date: "2026-12-12",
    title: "Keep subject numbers, and only take subject names from the list under the timetable",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Keep subject numbers, and only take subject names from the list under the timetable",
    points: [

    ]
  },
  {
    id: "u444",
    date: "2026-12-12",
    title: "Stop reading the table as soon as the scan is cancelled",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Stop reading the table as soon as the scan is cancelled",
    points: [

    ]
  },
  {
    id: "u443",
    date: "2026-12-12",
    title: "Read on this phone now handles timetables drawn as a table with lines",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Read on this phone now handles timetables drawn as a table with lines",
    points: [

    ]
  },
  {
    id: "u442",
    date: "2026-12-11",
    title: "A timetable scan no longer adds a break inside a class, and saving a scan over your timetable first shows what changes",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "A timetable scan no longer adds a break inside a class, and saving a scan over your timetable first shows what changes",
    points: [

    ]
  },
  {
    id: "u441",
    date: "2026-12-11",
    title: "Marking a lab shows the lab's own attendance, not the lecture's, and Today says how many classes bring your count to 75%",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Marking a lab shows the lab's own attendance, not the lecture's, and Today says how many classes bring your count to 75%",
    points: [

    ]
  },
  {
    id: "u440",
    date: "2026-12-11",
    title: "Deadlines pasted from a message keep their PM time: \"at 5:00 PM\" no longer saves as 5:00 AM, and a task can have an optional due time you can change or clear",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Deadlines pasted from a message keep their PM time: \"at 5:00 PM\" no longer saves as 5:00 AM, and a task can have an optional due time you can change or clear",
    points: [

    ]
  },
  {
    id: "u439",
    date: "2026-12-11",
    title: "Reminders keep the Clarity Desk C in the phone's top bar: the app now always keeps a saved copy of that small icon, and fetches it again if the copy went missing",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Reminders keep the Clarity Desk C in the phone's top bar: the app now always keeps a saved copy of that small icon, and fetches it again if the copy went missing",
    points: [

    ]
  },
  {
    id: "u438",
    date: "2026-12-10",
    title: "ERP figures saved on one phone are no longer replaced by older figures from another phone",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "When your phones sync, each subject's ERP figures now keep whichever were saved last, and a subject you cleared stays cleared.",
    points: [
      "Before, the whole set of figures from the phone that synced last replaced the others."
    ]
  },
  {
    id: "u437",
    date: "2026-12-10",
    title: "Saving ERP figures for a lab no longer clears the +1 taps on its theory class, and you can undo a save",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Taps are cleared only when the attendance numbers count them for the subject whose figures were saved, so a theory and its lab (or two subjects) that share a course code keep their own taps.",
    points: [
      "The toast after an ERP scan or Portal counts save now has Undo, which puts back the figures it replaced and the taps it cleared."
    ]
  },
  {
    id: "u436",
    date: "2026-12-10",
    title: "Typed Portal counts no longer count your +1 taps twice or lose your semester total",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "ERP figures are now saved in one place (planErpFigures / saveErpFigures / clearErpFigures in app.js).",
    points: [
      "The ERP scan, Portal counts and Clear go through it. Portal counts now clear the +1 / Missed taps the typed counts already include, and keep the planned Total Sessions when that box is left blank, as a scan does. Typed counts still save without the \"looks older\" step."
    ]
  },
  {
    id: "u435",
    date: "2026-12-10",
    title: "Ask Desk's \"attend N more\" now counts Not Entered classes, so it matches Subjects and your ERP",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Attendance guidance (safe skips, classes to attend, \"Can I skip this?\") now comes from getSubjectAttendance / getOverallAttendance, worked out once on the ERP numbers.",
    points: [
      "Today, Briefing, Ask Desk and the skip sheet read it instead of adding up the counts again. Ask Desk's at-risk list had left out Not Entered and waiting OD classes and used the overall target instead of the subject's own."
    ]
  },
  {
    id: "u434",
    date: "2026-12-10",
    title: "Settings on a small phone: jumping to a section keeps the tabs around it in view",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "At 320 px, tapping Data slid the section tabs to their very end, so Look sat on a hard left edge and nothing showed that Profile and Classes were still there.",
    points: [
      "The tab you jump to now sits in the middle, and the edge with hidden tabs fades so it reads as \"more this way\".",
      "Part of #578."
    ]
  },
  {
    id: "u433",
    date: "2026-12-10",
    title: "Send your timetable to your class with one link, so only one person has to scan it",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "One student scans the class timetable, taps \"Send to your class\" and shares the link in the class group.",
    points: [
      "Classmates open it and get the same check-before- saving screen as a scan, without scanning. The link holds only the classes (no attendance, no name), and it says when a classmate's lab group isn't in it. A link can also be pasted into \"Paste a message or circular\"."
    ]
  },
  {
    id: "u432",
    date: "2026-12-10",
    title: "Photo scans wait a few seconds and try the best reader again when many students scan at once",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "When Gemini says it is busy for the next few seconds (its per-minute limit), the scan now waits the time Google asks for (up to 20 s) and asks the same model once more, instead of moving on to a backup reader that reads timetables and attendance less well.",
    points: [
      "Daily limits are not retried."
    ]
  },
  {
    id: "u431",
    date: "2026-12-10",
    title: "Measure how fast the app loads on real phones (can be turned off with Share anonymous usage counts)",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Measure how fast the app loads on real phones (can be turned off with Share anonymous usage counts)",
    points: [

    ]
  },
  {
    id: "u430",
    date: "2026-12-09",
    title: "Changes made right after a page is drawn now always show",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "A tick, a mark or a delete made within 50 ms of the page being drawn could be skipped, leaving the old screen up (for example \"2 Late\" after ticking a task).",
    points: [
      "That draw now runs as the 50 ms ends instead."
    ]
  },
  {
    id: "u429",
    date: "2026-12-09",
    title: "Tapping a subject right after Subjects opens now opens that subject",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "The page skipped a second draw within 50 ms to avoid double taps, but it treated the Subjects list and one subject's page as the same thing, so a quick tap left the list on screen.",
    points: [
      "Fixes the flaky Subject Hub ring test (#603)."
    ]
  },
  {
    id: "u428",
    date: "2026-12-09",
    title: "Signed-in phones no longer sometimes open signed out with sync off",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "When the app started while the sign-in code was still downloading, it gave up on sign-in for that visit (firebase.auth is not a function) and only tried again after going offline and back online.",
    points: [
      "It now waits for the whole download."
    ]
  },
  {
    id: "u427",
    date: "2026-12-09",
    title: "Tapping Refresh on \"New version ready\" now always switches to the new version",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Chrome could leave a downloaded update waiting if the page was reloading while it installed, and Refresh only reloaded the page, so it changed nothing until the app was fully closed.",
    points: [
      "Refresh and every app start now ask a waiting version to take over (sw.js answers a 'skip-waiting' message). First visits are untouched. The update test no longer fails when a reload is cut short, and two new tests hold a version waiting and check that Refresh and the next start both bring it in (#598)."
    ]
  },
  {
    id: "u426",
    date: "2026-12-08",
    title: "Messages that pop up as a sheet opens no longer cover its title, and the old-timetable list fits small phones without a second scroll",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Messages that pop up as a sheet opens no longer cover its title, and the old-timetable list fits small phones without a second scroll",
    points: [

    ]
  },
  {
    id: "u425",
    date: "2026-12-08",
    title: "The \"From your old timetable\" list no longer squashes subjects on top of each other after you clear or change your timetable",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "The \"From your old timetable\" list no longer squashes subjects on top of each other after you clear or change your timetable",
    points: [

    ]
  },
  {
    id: "u424",
    date: "2026-12-08",
    title: "The evening lamp stays under sheets and pop-ups so their colours stay true, and red and green labels keep their contrast under it",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "The evening lamp stays under sheets and pop-ups so their colours stay true, and red and green labels keep their contrast under it",
    points: [

    ]
  },
  {
    id: "u423",
    date: "2026-12-08",
    title: "In the evening, Today is lit like a desk under a lamp across the whole screen, not just behind the heading",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "In the evening, Today is lit like a desk under a lamp across the whole screen, not just behind the heading",
    points: [

    ]
  },
  {
    id: "u422",
    date: "2026-12-07",
    title: "A calmer, friendlier first screen, and a short tour of Today",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "A calmer, friendlier first screen, and a short tour of Today",
    points: [
      "The welcome opens with the Clarity Desk logo drawing itself, today's day and time, and \"What's due next?\". Type a deadline and it shows the day it found before you review it.",
      "\"Look around first\" now walks you through Today, and \"Log in\" sits at the top. Timetable has its own row, and the rest is under \"More setup options\".",
      "On Today, the add field shows the day your task will be saved for while you type, and evenings get a soft warm corner.",
      "Clearer examples (\"Assignment due Friday\") and wording that fits Indian colleges."
    ]
  },
  {
    id: "u421",
    date: "2026-12-06",
    title: "Portal counts: typing counts for one of two subjects with the same code no longer overwrites the other",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "When a class was replaced by a new course with the same code, Portal counts couldn't tell the two subjects apart: saving one overwrote the other's figures and Clear removed them.",
    points: [
      "Each subject now keeps its own, and the subject page opens Portal counts on that subject."
    ]
  },
  {
    id: "u420",
    date: "2026-12-06",
    title: "Attendance scans: an unclear photo read on your phone asks you to retake instead of offering Save",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "When reading on your phone couldn't make out any subject or count, the review still looked routine and offered to save.",
    points: [
      "Now it says the photo didn't read clearly and offers Retake, Read this photo online (just this photo; your setting stays) or Enter manually. The save button now reads \"Save counts\"."
    ]
  },
  {
    id: "u419",
    date: "2026-12-06",
    title: "The install card no longer covers the More menu or an open window",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "The \"Install Clarity Desk\" card sat on top of the More menu, so tapping Settings hit the card instead.",
    points: [
      "Now it steps aside while More or a window is open and comes back when it closes; once you tap \"Not now\" it stays away."
    ]
  },
  {
    id: "u418",
    date: "2026-12-06",
    title: "Attendance scans: a course code two subjects share no longer puts counts on the wrong one",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "When a class was replaced by a new course with the same code, a scanned ERP row went to whichever subject came first.",
    points: [
      "Now the exact name decides; if it can't, the row asks you to pick a subject before saving, and each subject keeps its own saved figures."
    ]
  },
  {
    id: "u417",
    date: "2026-12-06",
    title: "On the narrowest phones (320 px) the bottom bar's tabs fit too, and a too-wide label now shortens instead of pushing a tab out",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "On the narrowest phones (320 px) the bottom bar's tabs fit too, and a too-wide label now shortens instead of pushing a tab out",
    points: [

    ]
  },
  {
    id: "u416",
    date: "2026-12-06",
    title: "On narrower phones (360-389 px) the bottom bar's tabs stay inside the bar when Timetable is open",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "The open tab shows its label and Timetable is the longest, so with the wider spacing the five tabs needed ~335 px in a 314 px bar: More stuck out past the bar (359 px on a Mac, 365 px on Linux, past a 360 px screen).",
    points: [
      "The tighter spacing already used below 360 px now applies up to 389 px. New test: every tab stays inside the bar at 320/360/375/412 px with each tab open. mobile-layout.spec.ts now runs in test:sync-flows. Fixes #573."
    ]
  },
  {
    id: "u415",
    date: "2026-12-06",
    title: "The one-time 'what changed' sheet names Not Entered as the reason when that is what moved a subject",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "The one-time 'what changed' sheet names Not Entered as the reason when that is what moved a subject",
    points: [

    ]
  },
  {
    id: "u414",
    date: "2026-12-06",
    title: "Classes marked Not Entered now count until your teacher marks them, so each subject's % matches the ERP",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "The ERP's Total Count is Present + Absent + Not Entered, and its % is Present / Total Count (real ERP: 19 P, 5 A, 1 NE = 19/25 = 76.00).",
    points: [
      "The app left Not Entered out and showed 79.17. Fixed in the subject and overall maths, the scan review row, and the Portal counts form. Tests: the v167 rule (6/7) corrected to 6/8; the real-ERP rows stored Absent as Total - Present (6), corrected to the ERP's 5; older-scans, figures-up-to, class-ids and one-attendance-maths now run in CI (test:sync-flows). Owner decision 6 Dec 2026, #559."
    ]
  },
  {
    id: "u413",
    date: "2026-12-06",
    title: "Google sign-in works again on phones that were signed out",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Since v323 the security policy also covered the service worker, and its list of allowed fetch hosts left out where the sign-in library comes from, so a signed-out phone could not start sign-in.",
    points: [
      "connect-src now lists www.gstatic.com, apis.google.com and static.cloudflareinsights.com, which script-src already allowed. New test: a signed-out phone with the worker in charge opens the Google sign-in window."
    ]
  },
  {
    id: "u412",
    date: "2026-12-06",
    title: "A subject you delete stays deleted on your other devices",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Deleting a subject (or tidying away old ones) now reaches your other signed-in devices too, so it no longer comes back there as \"At risk\" and lowers your overall attendance.",
    points: [

    ]
  },
  {
    id: "u411",
    date: "2026-12-06",
    title: "Tidying duplicate subjects keeps the classes you already marked in the right subject",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "When \"Declutter my desk\" merges a short-named copy of a subject (like \"Disc Math\") into the real one, the classes you had already marked now count in that subject instead of on a leftover card.",
    points: [
      "Bringing back the earlier setup puts them back as they were."
    ]
  },
  {
    id: "u410",
    date: "2026-12-06",
    title: "Timetable scan review fits every screen: no sideways scrolling, no cut-off times or names",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "On a laptop the review table scrolled sideways at every width and cut off the day, times, subject and faculty.",
    points: [
      "From 1280 px the sheet now widens and each column is sized to fit its content, with the subject taking the rest. Below 1280 px (tablets, small or zoomed laptops) it uses the same day-by-day list as phones. What gets read and saved is unchanged."
    ]
  },
  {
    id: "u409",
    date: "2026-12-06",
    title: "Check a scanned timetable on a phone: classes grouped by day, tap one to fix it",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "On a phone the scan review was a wide table you had to scroll sideways.",
    points: [
      "Now each day lists its classes in two short lines (time, name, Ready or Check); tap a class to edit it with full-size fields. Rows that need a check open by themselves, and Cancel / Confirm stay in view above the keyboard. Laptops keep the table. What gets read and saved is unchanged.",
      "Also adds a scan-review screen and --phones to ui:shots.",
      "Closes #539"
    ]
  },
  {
    id: "u408",
    date: "2026-12-06",
    title: "An older ERP screenshot no longer overwrites newer numbers: subjects that look older are shown side by side with what you saved, and you choose",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "An older ERP screenshot no longer overwrites newer numbers: subjects that look older are shown side by side with what you saved, and you choose",
    points: [

    ]
  },
  {
    id: "u407",
    date: "2026-12-06",
    title: "Every phone now works out attendance the way your college ERP does; a phone still on the old numbers shows what changed, once",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Closes #558",
    points: [

    ]
  },
  {
    id: "u406",
    date: "2026-12-05",
    title: "Counts typed in the morning no longer hide the classes you mark later that day",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Counts typed in the morning no longer hide the classes you mark later that day",
    points: [

    ]
  },
  {
    id: "u405",
    date: "2026-12-05",
    title: "Each ERP scan and Portal counts now say which day their numbers go up to, so classes you mark after that day add on top instead of disappearing",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Closes #536",
    points: [

    ]
  },
  {
    id: "u404",
    date: "2026-12-05",
    title: "Signing in with Google on a phone keeps working under the new security policy",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Signing in with Google on a phone keeps working under the new security policy",
    points: [

    ]
  },
  {
    id: "u403",
    date: "2026-12-05",
    title: "After you replace a class, the old subject keeps the classes you marked for it, and the new subject starts at nothing",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Each mark now also remembers which subject it was for, so Subjects, the Subject Hub and the Weekly Review count it for that subject even after the timetable changes.",
    points: [
      "Marks you made before count exactly as they did."
    ]
  },
  {
    id: "u402",
    date: "2026-12-05",
    title: "A class that replaces another in the same time slot starts unmarked, and two classes at the same time keep their own marks",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Each class you add gets its own id, kept when you edit it, so a mark stays with that class.",
    points: [
      "Marks you made before stay exactly as they were. Re-scanning an unchanged timetable keeps today's marks."
    ]
  },
  {
    id: "u401",
    date: "2026-12-05",
    title: "Timetable and syllabus photos follow your photo choice: read on this phone sends nothing online, and you still get a preview to check",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Your first timetable or syllabus photo asks how it should be read (same choice as the attendance photo, kept on this device).",
    points: [
      "Read on this phone never sends the photo or the text read from it; syllabus photos are now read on the phone too. A PDF syllabus needs Read online."
    ]
  },
  {
    id: "u400",
    date: "2026-12-05",
    title: "A class that ends before it starts can no longer be saved, and the timetable save message counts classes, not breaks",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Add class, Edit class and the timetable scan preview show an inline error for an end time at or before the start time.",
    points: [
      "The scan preview and its save message say \"4 classes and 2 breaks\" instead of counting breaks as classes, and no longer claim \"All rows read clearly\". Log files are kept out of the published site."
    ]
  },
  {
    id: "u399",
    date: "2026-12-05",
    title: "Before your first attendance photo scan, you choose how it is read: on this phone (nothing is sent), online (more accurate, the photo is sent), or type the numbers yourself",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "The choice is remembered on this device and can be changed in Settings → About → Privacy.",
    points: [
      "Offline, an online choice reads the photo on the phone and says so."
    ]
  },
  {
    id: "u398",
    date: "2026-12-05",
    title: "The attendance photo picker now says your photo is sent online to read the numbers, and asks for a screenshot instead of a PDF",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "The attendance photo picker now says your photo is sent online to read the numbers, and asks for a screenshot instead of a PDF",
    points: [

    ]
  },
  {
    id: "u397",
    date: "2026-12-05",
    title: "The site's security policy is now switched on: the browser refuses scripts and styles from unknown sites and framing by other sites",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Closes #498",
    points: [

    ]
  },
  {
    id: "u396",
    date: "2026-12-05",
    title: "On a laptop the save badge says \"this computer\" from the start",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "On a laptop the save badge says \"this computer\" from the start",
    points: [

    ]
  },
  {
    id: "u395",
    date: "2026-12-05",
    title: "Laptop: Daily Briefing in the sidebar, and the app says \"this computer\" instead of \"this phone\"",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Laptop: Daily Briefing in the sidebar, and the app says \"this computer\" instead of \"this phone\"",
    points: [

    ]
  },
  {
    id: "u394",
    date: "2026-12-05",
    title: "Ticking a task that is more than two weeks late no longer deletes it at once, so Undo works",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Done tasks are tidied away 14 days after the day you marked them done, not 14 days after their due date.",
    points: [
      "Before, marking an old Late task done removed it straight away, Undo said it was removed, and the Weekly Review could not count it."
    ]
  },
  {
    id: "u393",
    date: "2026-12-05",
    title: "Settings tabs fade at the edge on phones, and the 75% marker on a subject ring shows only while you are below it",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "On a phone the Settings tabs scroll sideways; the tab cut off at the edge now fades out instead of looking clipped, and the last tab still shows in full when you scroll to the end.",
    points: [
      "In a subject's page, the small marker for your attendance line was easy to mistake for a scratch on a full ring, so it now shows only while you are below your line."
    ]
  },
  {
    id: "u392",
    date: "2026-12-05",
    title: "Typing \"CN quiz tomorrow\" in Tasks now fills the title as \"CN quiz\"",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "The date you type still goes into Due Date, and the form still opens so you can check it before saving.",
    points: [
      "Words like \"tomorrow\", \"on 13 Nov\" or \"by Friday\" no longer stay in the title."
    ]
  },
  {
    id: "u391",
    date: "2026-12-05",
    title: "On a laptop, the Install card waits for Today instead of covering the Tasks and Subjects panel",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "On a laptop, the Install card waits for Today instead of covering the Tasks and Subjects panel",
    points: [

    ]
  },
  {
    id: "u390",
    date: "2026-12-05",
    title: "Tidier forms and fewer overlaps: short placeholders, one-line attendance labels, toasts above the Add Task button",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Tidier forms and fewer overlaps: short placeholders, one-line attendance labels, toasts above the Add Task button",
    points: [
      "Placeholders in Settings, Add class and Quick check are short enough to show in full on a phone.",
      "In the attendance counts form, \"Leave\" and \"Not entered\" fit on one line like Present and Absent; \"optional\" moves into the box.",
      "On a laptop, toasts sit above the Add Task button instead of on it.",
      "The \"Danger zone\" tab in Settings is red in every Theme.",
      "The red dot on the open Tasks tab no longer touches the word \"Tasks\"."
    ]
  },
  {
    id: "u389",
    date: "2026-12-05",
    title: "Weekly Review counts what you finished this week, and two deadlines in one message both show up",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Weekly Review counts what you finished this week, and two deadlines in one message both show up",
    points: [
      "The Weekly Review counts a task on the day you mark it Done, not on its due date, and shows this week next to your overall attendance.",
      "A class you already marked shows your mark, not \"Can I skip this?\".",
      "A pasted message with two dated sentences gives two deadlines, each with its own type.",
      "The class and task sheets have a close button; the sidebar icons have names for screen readers; an empty \"Add deadline\" on the welcome screen says what to type."
    ]
  },
  {
    id: "u388",
    date: "2026-12-03",
    title: "Clearing your timetable now sticks on every device, and you can hide the old subjects too",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "A timetable cleared on one device could come back if your other device had its own change waiting to sync (a tick, a mark, a new task), or if it was closed before that change was sent.",
    points: [
      "That device now takes the clear and only keeps the things it changed itself. After clearing, a sheet offers to hide the subjects the old timetable added; attendance and vault files are kept."
    ]
  },
  {
    id: "u387",
    date: "2026-12-03",
    title: "Today: more room at the edges, and rows that line up",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Today: more room at the edges, and rows that line up",
    points: [
      "Side gutter 20 on phones (16 on a 320px phone), as docs/POLISH.md says; it was 12.",
      "Sections and the smart line 32 apart; rows 58 tall with 8px padding.",
      "Task circles start on the gutter; due dates end on the same edge as \"All tasks\".",
      "\"3 Late\" sits on the same baseline as the rest of its line.",
      "A class name a fraction of a pixel too wide now switches to its short name instead of showing \"…\"."
    ]
  },
  {
    id: "u386",
    date: "2026-12-03",
    title: "Ask Desk is now called Quick check, and says plainly that it looks things up in your own classes, tasks and attendance on this phone. Task reminders now start with \"Pick it up\"",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Ask Desk is now called Quick check, and says plainly that it looks things up in your own classes, tasks and attendance on this phone. Task reminders now start with \"Pick it up\"",
    points: [

    ]
  },
  {
    id: "u385",
    date: "2026-12-03",
    title: "Subjects now shows \"Last ERP scan: N days ago\" with a Scan again button when your ERP numbers are 2+ weeks old and you have marked classes since",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Subjects now shows \"Last ERP scan: N days ago\" with a Scan again button when your ERP numbers are 2+ weeks old and you have marked classes since",
    points: [

    ]
  },
  {
    id: "u384",
    date: "2026-12-03",
    title: "The morning notification is now called Daily Briefing, the same name as its page and its Settings time, and the holiday one is Holiday Briefing",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "The morning notification is now called Daily Briefing, the same name as its page and its Settings time, and the holiday one is Holiday Briefing",
    points: [

    ]
  },
  {
    id: "u383",
    date: "2026-12-02",
    title: "On exam breaks and days with no timetable, Today sits beside the sidebar on wide screens, and the laptop date shows the day number",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "On exam breaks and days with no timetable, Today sits beside the sidebar on wide screens, and the laptop date shows the day number",
    points: [

    ]
  },
  {
    id: "u382",
    date: "2026-12-01",
    title: "Make the exam break screen easier to read",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Make the exam break screen easier to read",
    points: [

    ]
  },
  {
    id: "u381",
    date: "2026-12-02",
    title: "New look for Settings → Look, a highlighter-tip marker for Highlighter, no lines on Old Campus titles, and new students start on Highlighter",
    category: "Feature",
    tag: "Feature",
    tagColor: "var(--accent)",
    summary: "Look lists each Theme with a small colour swatch and a tick, then one Light / Dark / Auto switch.",
    points: [
      "Highlighter marks now with a see-through marker nib instead of the round dot. Old Campus loses its notebook and margin lines on Today. Anyone with a saved Theme keeps it. Lint now skips .claude/ (other sessions' worktrees)."
    ]
  },
  {
    id: "u380",
    date: "2026-12-02",
    title: "Reminders now always show the Clarity Desk C in the phone's top bar, not a generic square, even after days away or on a slow network",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Reminders now always show the Clarity Desk C in the phone's top bar, not a generic square, even after days away or on a slow network",
    points: [

    ]
  },
  {
    id: "u379",
    date: "2026-12-02",
    title: "Scanning a timetable now lets you pick a photo or screenshot from your gallery, not only take a new one",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Scanning a timetable now lets you pick a photo or screenshot from your gallery, not only take a new one",
    points: [

    ]
  },
  {
    id: "u378",
    date: "2026-11-29",
    title: "New here? The welcome now opens as soon as the app is ready, about 0.4 s sooner, without a blank Today showing first",
    category: "Feature",
    tag: "Feature",
    tagColor: "var(--accent)",
    summary: "New here? The welcome now opens as soon as the app is ready, about 0.4 s sooner, without a blank Today showing first",
    points: [

    ]
  },
  {
    id: "u377",
    date: "2026-11-29",
    title: "Holiday Briefing on a laptop stays a readable 720 px wide instead of stretching across the screen",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Holiday Briefing on a laptop stays a readable 720 px wide instead of stretching across the screen",
    points: [

    ]
  },
  {
    id: "u376",
    date: "2026-11-28",
    title: "Daily Briefing on a laptop: your numbers on the left, the rest of the day beside them, three columns on a big screen",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Daily Briefing on a laptop: your numbers on the left, the rest of the day beside them, three columns on a big screen",
    points: [

    ]
  },
  {
    id: "u375",
    date: "2026-11-28",
    title: "Settings on a laptop: a small picture of your Today sits beside the form and shows the Theme you pick",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Closes #479",
    points: [

    ]
  },
  {
    id: "u374",
    date: "2026-11-28",
    title: "Subjects on a laptop: the subject you open now sits beside the list",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Closes #478",
    points: [

    ]
  },
  {
    id: "u373",
    date: "2026-11-28",
    title: "Tasks on a laptop: the task you open now sits beside the list, with Done and Move",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Closes #477",
    points: [

    ]
  },
  {
    id: "u372",
    date: "2026-11-28",
    title: "Settings and Daily Briefing are calmer: short labels, and the Briefing as a column of numbers",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Settings: field names are short (\"Roll no.\", \"College\", \"Branch\", \"Year\", \"Batch\"), the \"01\" to \"06\" numbers are gone, and the per-subject aim list shows short subject names instead of course codes.",
    points: [
      "Text sizes follow the same scale as the rest of the app. Backup and restore work as before.",
      "Daily Briefing: under the headline, one number and one line per fact: Overall %, subjects at risk, Late (with Look through), due this week, goals, and days to your exam. Then the rest of today, one line per class with short names, and the week chart.",
      "Closes #463"
    ]
  },
  {
    id: "u371",
    date: "2026-11-28",
    title: "Subjects is calmer: your % first, At risk then Safe, one line of status",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "Subjects now opens with \"76% overall · 5 at risk\".",
    points: [
      "Subjects under your aim are listed first under At risk, then Safe. Each row shows the percentage first, the name (a short name when the full one doesn't fit), and one status like \"At risk · need 8\" or \"Safe · can miss 3\". Tap a subject for its ring, exact percentage, tasks and notes. \"Manage\" is now a quiet \"Edit\" with the same options. Your attendance numbers are unchanged.",
      "Closes #462"
    ]
  },
  {
    id: "u370",
    date: "2026-11-28",
    title: "Tasks is calmer: \"12 to do · 3 Late\", one date per task, short subject names",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "The top of Tasks now says how many are left and how many are late, instead of a sentence.",
    points: [
      "Each task is two lines: the tick, the title on one line, then the subject and one date in words (Today, Tomorrow, Fri, 2 Dec, or \"3 days late\"). The separate day column is gone. Subjects without a code now show their short name (UHV) in the filter and on rows. A task's note shows when you open the row. Text sizes follow the same scale as Today.",
      "Closes #461"
    ]
  },
  {
    id: "u369",
    date: "2026-11-28",
    title: "Today is calmer: one line per thing, late work in one line, names that never wrap",
    category: "Update",
    tag: "Update",
    tagColor: "var(--blue)",
    summary: "The big title always fits on one line (on a small phone it says Today, with \"Morning, Name\" above it).",
    points: [
      "A subject under your aim is now the line under the title instead of a separate box. Long class names switch to their short name instead of wrapping. Every late task sits in one line, \"3 Late · oldest 104 days · Look through\", above Due. The class card shows the time left at the top. On a phone the big attendance box is gone: the \"Overall 76% · can miss 3\" line under the strip says it. Text sizes follow one scale everywhere.",
      "Closes #460"
    ]
  }
];
