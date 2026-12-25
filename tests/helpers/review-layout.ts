import type { Page } from '@playwright/test';

// The timetable review, measured: nothing past the sheet's edges, no cut text, no class drawn over
// another, one left edge per column, buttons at least 44 px tall. [] when it is all fine.
export const layoutFaults = (page: Page) => page.evaluate(async () => {
  await document.fonts.ready;
  const m = document.querySelector('#tt-preview-backdrop .modal') as HTMLElement, box = m.getBoundingClientRect(), cs = getComputedStyle(m), bad = new Set<string>();
  const left = box.left + parseFloat(cs.paddingLeft), right = box.right - parseFloat(cs.paddingRight);
  const seen = (sel: string) => [...m.querySelectorAll<HTMLElement>(sel)].filter((e) => e.checkVisibility() && !e.closest('.sr-only') && e.getBoundingClientRect().width > 1);
  const text = (e: Element) => { const r = document.createRange(); r.selectNodeContents(e); return r.getBoundingClientRect(); };
  const name = (e: Element) => (e.textContent || (e as HTMLInputElement).value || e.className).trim().slice(0, 30);
  if (m.scrollWidth > m.clientWidth) bad.add('the sheet scrolls sideways');
  if (box.left < -0.5 || box.right > innerWidth + 0.5) bad.add('the sheet is wider than the screen');
  seen('h2,h3,p,b,small,time,span,button,label,input,select,canvas').filter((e) => !e.closest('.c2-x')).forEach((e) => {
    const r = e.getBoundingClientRect();
    if (r.right > right + 1 || r.left < left - 1) bad.add(`outside the sheet: ${name(e)}`);
  });
  seen('.ttp-wk-b b,.ttp-wk-b small,.ttp-wk-none,.ttp-wk-days span,.ttp-ck b,.ttp-ck small,.ttp-yn button,.ttp-q h3,h2,.c2-nm b,.c2-nm small,.btn-primary,.ttp-link-quiet').forEach((e) => {
    const t = text(e), r = (e.closest('.ttp-wk-b') || e).getBoundingClientRect();
    if (t.width > r.width + 0.5 || t.height > r.height + 2) bad.add(`cut: ${name(e)} ${Math.round(t.width)}x${Math.round(t.height)} in ${Math.round(r.width)}x${Math.round(r.height)}`);
  });
  seen('input').forEach((e) => { if (e.scrollWidth > e.clientWidth + 1) bad.add(`cut field: ${name(e)}`); });
  const blocks = seen('.ttp-wk-b').map((e) => [e, e.getBoundingClientRect()] as const);
  blocks.forEach(([a, p], i) => blocks.slice(i + 1).forEach(([b, q]) => {
    if (p.left < q.right - 0.5 && q.left < p.right - 0.5 && p.top < q.bottom - 0.5 && q.top < p.bottom - 0.5) bad.add(`overlap: ${name(a)} and ${name(b)}`);
  }));
  const times = seen('.ttp-wk-times time').map((e) => e.getBoundingClientRect()), body = m.querySelector('.ttp-wk-body')?.getBoundingClientRect();
  if (body && times.some((t) => t.right > body.left)) bad.add('a time touches the week');
  times.sort((a, b) => a.top - b.top).forEach((t, i) => { if (i && t.top < times[i - 1].bottom - 0.5) bad.add('two times touch'); });
  const wk = m.querySelector('.ttp-two .ttp-wk')?.getBoundingClientRect(), beside = (e: Element) => !!wk && e.getBoundingClientRect().left >= wk.right - 1;
  const edges = (side: boolean) => new Set(seen('h2,h3,.ttp-note,.ttp-wk,.ttp-ck,.c2-rows,.ttp-piece,.ttp-say,.ttp-fix,.ttp-link-pick,.btn-primary')
    .filter((e) => beside(e) === side).map((e) => Math.round(e.getBoundingClientRect().left)));
  [true, false].forEach((side) => { const at = edges(side); if (at.size > 1) bad.add(`left edges ${[...at]}`); });
  seen('button:not(.ttp-wk-b),summary,select,input:not([type=radio])').forEach((e) => { const h = e.getBoundingClientRect().height; if (h < 43.5) bad.add(`small tap: ${name(e)} ${Math.round(h)}`); });
  return [...bad];
});
