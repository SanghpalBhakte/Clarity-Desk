// ==================================================================
// Clarity Desk: the phone's Back closes what is open
// ==================================================================
// app.js imports this file as it starts; sw.js precaches it. Which page Back goes to is in app.js
// ("Where Back goes"); this file is only about what is open on top of a page.
//   - Android: the browser asks us first through CloseWatcher, but only while something is open.
//     With nothing open, Back is the browser's own, so nobody can get stuck in the app.
//   - iPhone and older browsers have no CloseWatcher: there app.js calls closeTop() when Back has
//     already changed the page, and puts the page back.
// One press closes one thing, by pressing that sheet's own button: its × or the one marked data-back.
// A question with no harmless button (which copy of the desk to keep) stays open: Back never picks.
// ==================================================================

const WAY_OUT = '[data-back], .c2-x, .modal-close';
const TYPED = 'textarea, input:not([type]), input:is([type="text"], [type="search"], [type="url"], [type="email"], [type="number"])';

export function createAppBack({ ask, edited }) {
  const root = document.documentElement, panel = document.getElementById('cd-assistant-panel');
  const last = (selector) => [...document.querySelectorAll(selector)].pop();

  // The welcome is a screen, not a sheet: Back leaves it as before.
  const sheet = () => last('.modal-backdrop:not(#onboarding-backdrop)');
  // The rest, topmost first.
  const layers = [
    [() => document.body.classList.contains('c2-sheeted'), () => window.closeSheet()],
    [() => root.classList.contains('more-sheet-open'), () => window.closeMoreSheet()],
    [() => panel?.classList.contains('open'), () => window.closeAssistant()],
    [() => document.body.classList.contains('st-open'), () => window.closeSettingsSection()],
  ];

  function closeSheetOnTop(top) {
    const out = [...top.querySelectorAll(WAY_OUT)].find((b) => !b.disabled && b.getClientRects().length);
    if (!out) return;
    const review = top.id === 'tt-preview-backdrop', leaving = !review || out.getAttribute('aria-label') === 'Close';
    if (leaving && review) ask('Close this timetable without adding it?', 'Close', () => out.click(), 'Keep checking');
    else if (leaving && [...top.querySelectorAll(TYPED)].some((el) => !el.readOnly && edited(el))) ask('Close without saving what you typed?', 'Close', () => out.click(), 'Keep writing');
    else out.click();
  }

  // Closes the topmost open thing. False: nothing was open.
  function closeTop() {
    const dialog = last('dialog[open]'), top = sheet();
    if (dialog) dialog.close();
    else if (top) closeSheetOnTop(top);
    else {
      const open = layers.find(([isOpen]) => isOpen());
      if (!open) return false;
      open[1]();
    }
    return true;
  }

  // One watcher for everything: the browser may close several with a single press. Android only: on a
  // laptop it would answer Esc too, which every sheet already handles. (A <dialog> has its own.)
  const Watcher = /Android/i.test(navigator.userAgent) ? window.CloseWatcher : null;
  let watcher = null, esc = false;
  function watch() {
    const open = !!sheet() || layers.some(([isOpen]) => isOpen());
    if (!open) { watcher?.destroy(); watcher = null; }
    else if (!watcher) {
      watcher = new Watcher();
      watcher.onclose = () => { watcher = null; if (!esc) closeTop(); watch(); };
    }
  }
  if (Watcher) {
    // Esc on a keyboard joined to the phone: the sheet's own handler has already closed it.
    window.addEventListener('keydown', (e) => { if (e.key === 'Escape') { esc = true; setTimeout(() => { esc = false; }); } }, true);
    const changes = new MutationObserver(watch), look = { attributes: true, attributeFilter: ['class'] };
    changes.observe(document.body, { ...look, childList: true });
    changes.observe(root, look);
    if (panel) changes.observe(panel, look);
    watch();
  }
  return { closeTop };
}
