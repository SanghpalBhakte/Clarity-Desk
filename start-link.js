// The first screen of a new student (deps.welcome), and the start screen a reel link opens
// (/?ref=reel#start=photo). Loaded only for those (showStartLink in app.js; precached by sw.js).
// The welcome shows before it asks: three doors, each answering a question students have, and
// only the last one offers to add a timetable. A reel link asks for the photo at once.
// A sunny college corridor: the boards over the doors show an example day, and a tap
// walks to the next one. The photo picker, its checks and the review are the app's own
// and open on top of this screen, so Cancel comes back here. Once a timetable is saved,
// by any route, the boards turn over to the student's own rooms.
// Nothing here reads or writes stored data: app.js passes in what it needs (deps).

const EXAMPLE = [
  { sign: 'FF-24', under: 'Data Structures', say: 'Data Structures.\nThis door, 12 minutes.', hour: 9.8 },
  { sign: 'SF-32', under: 'Maths III', say: 'Then Maths, at 11.', hour: 11.2 },
  { sign: 'SF-31', under: 'Database Lab', say: 'Database Lab after lunch, 2 PM.', hour: 14 },
  { sign: 'CANTEEN', under: '', say: 'That’s the whole day. Chai?', hour: 16.9 }
];

// The welcome's doors: q is what a student asks, say is what the app answers.
const ASKED = [
  { sign: 'FF-24', under: 'Data Structures', q: 'Which room is next?', say: 'FF-24. In 12 minutes.', hour: 9.8 },
  { sign: 'SF-31', under: 'Database Lab', q: 'Can I skip this one?', say: 'Yes. You can miss 3.', hour: 14 },
  { sign: 'CANTEEN', under: '', q: 'What’s due?', say: 'Lab record, tomorrow.', hour: 16.9 }
];

// The student's own day as doors. classes = [{ time, start (minutes), room, subject, short }].
export function ownDoors(dayName, classes) {
  let roomAsked = false;
  const doors = classes.map((c, i) => {
    const at = c.time.replace(':00 ', ' ');
    let say = i ? `Then ${c.short}, at ${at}.` : `Your ${dayName}. First door, ${at}.`;
    if (!c.room && !i) say = `Your ${dayName} starts with ${c.short}, ${at}.`;
    // Said once: many timetables have no rooms at all.
    else if (!c.room && !roomAsked) { say = `No room for ${c.short} yet. Add it any time.`; roomAsked = true; }
    return { sign: c.room || c.subject, under: c.room ? c.subject : '', say, hour: Math.min(17, Math.max(8, c.start / 60)) };
  });
  return [...doors, { sign: 'CANTEEN', under: '', say: `That’s your whole ${dayName}. Chai?`, hour: 16.9 }];
}

// The next day with a class still to come: today, or the first day after it. One door per start time.
function nextDay(deps) {
  const now = deps.today();
  for (let i = 0; i <= 7; i++) {
    const day = (now.day + i) % 7;
    const classes = deps.classesOn(day).sort((a, b) => a.start - b.start).filter((c, n, all) => !n || c.start !== all[n - 1].start);
    if (classes.length && (i || classes.some((c) => c.end > now.minutes))) return ownDoors(deps.dayNames[day], classes);
  }
  return null;
}

const CSS = `
#onboarding-backdrop.sl{z-index:190;display:flex;flex-direction:column;align-items:stretch;justify-content:flex-start;padding:0;overflow:hidden auto;background:var(--bg);color:var(--text-primary);backdrop-filter:none;-webkit-backdrop-filter:none}
.sl-top{position:absolute;inset:0 0 auto;z-index:1;display:flex;align-items:center;gap:8px;padding:max(14px,env(safe-area-inset-top)) 24px 0;color:#1d2024;font-weight:600;font-size:var(--text-md)}
.sl-top svg{display:block}
.sl button,.sl a{font-family:inherit}
.sl-login,.sl-alt button{min-height:44px;padding:0;border:0;background:none;color:inherit;font-size:14px;font-weight:500;cursor:pointer}
.sl-login{margin-left:auto}
.sl-hall{position:relative;flex:1 0 240px;overflow:hidden;cursor:pointer;-webkit-tap-highlight-color:transparent}
.sl-hall canvas{position:absolute;inset:0;width:100%;height:100%;display:block}
.sl-walk{position:absolute;right:16px;bottom:16px;min-height:44px;padding:0 18px;border:0;border-radius:99px;background:#fff;color:#1d2024;font-weight:600;font-size:14px;cursor:pointer;box-shadow:0 8px 18px -8px rgba(0,0,0,.5)}
.sl-panel{flex:none;width:100%;max-width:480px;margin:0 auto;padding:20px 24px max(14px,env(safe-area-inset-bottom));box-sizing:border-box}
.sl-panel h1{display:flex;align-items:flex-start;margin:0 0 18px;min-height:2.28em;font-family:inherit;font-weight:600;font-size:clamp(26px,7.8vw,32px);line-height:1.14;letter-spacing:-.025em;text-wrap:balance;white-space:pre-line;overflow-wrap:anywhere;color:inherit}
.sl-q{margin:0 0 4px;font-size:16px;line-height:1.4;color:var(--text-secondary)}
.sl-panel.sl-asks h1{min-height:1.14em;font-size:clamp(24px,7.8vw,32px)}
@media (max-width:699px) and (max-height:640px){.sl-top{padding-bottom:10px;background:linear-gradient(#fdf3dc 45%,#fdf3dc00)}}
.sl-sub{text-wrap:balance;margin:-8px 0 18px;font-size:16px;line-height:1.4;color:var(--text-secondary)}
.sl-go.btn-primary{display:flex;align-items:center;justify-content:center;width:100%;min-height:56px;border-radius:18px;box-sizing:border-box;font-size:17px;font-weight:600;text-decoration:none}
.sl-alt{display:flex;justify-content:space-between;gap:16px;margin-top:2px}
.sl-foot{margin:0;font-size:12px;line-height:1.4;color:var(--text-secondary)}
.sl :is(button,a):focus-visible{outline:2.5px solid currentColor;outline-offset:3px;border-radius:10px}
.sl-top .sl-login:focus-visible{outline-offset:-4px}
.sl [hidden]{display:none!important}
@media (min-width:700px){
  #onboarding-backdrop.sl{flex-direction:row}
  .sl-top{padding-inline:28px 40px}
  .sl-login{color:var(--text-primary)}
  .sl-hall{flex:1.5 1 0;min-height:100%}
  .sl-panel{flex:1 1 0;max-width:none;margin:auto 0;padding:64px 40px 32px}
  .sl-panel>*{max-width:420px}
  .sl-panel h1,.sl-panel.sl-asks h1{font-size:clamp(28px,3vw,42px)}
}`;

// ── The corridor ──────────────────────────────────────────────
// Metres, with the eye at (0, EYE, cam) looking down +z. One bay holds one door on the
// left and one opening between two pillars on the right.
const BAY = 5, LEFT = -1.5, RIGHT = 2.2, TOP = 3.3, EYE = 1.55, FAR = 31, NEAR = 0.45;
const OPENING = [[0.55, 0.92], [0.55, 2.82], [BAY, 2.82], [BAY, 0.92]]; // [along the bay, height]
const INK = {
  upper: '#f1e6c6', lower: '#a03a2c', line: '#6d241b', ceiling: '#f3eedd', beam: '#e6dcc0', beamUnder: '#cfc3a2',
  pillar: '#8a2f25', parapet: '#9c382b', cap: '#d8cba6', joint: '#6f7b75', door: '#41607a', doorDark: '#2f4a61', board: '#1f3f98',
  floor: ['#8d9a92', '#97a39a', '#838f89', '#9ba79f'], leaves: ['#3f6b3a', '#5a8a45', '#79a552'], pot: ['#3f7a3c', '#5c9a49', '#2f6435']
};
const noise = (n) => { const v = Math.sin(n * 127.1 + 31.7) * 43758.5453; return v - Math.floor(v); };
const mix = (a, b, t) => a + (b - a) * t;
const calm = () => !!window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;

// The left wall of one bay, painted flat once and then mapped on column by column.
function paintWall() {
  const k = 150, c = document.createElement('canvas');
  c.width = BAY * k; c.height = Math.round(TOP * k);
  const g = c.getContext('2d');
  const box = (x, y, w, h, fill) => { g.fillStyle = fill; g.fillRect(x * k, (TOP - y - h) * k, w * k, h * k); };
  box(0, 0, BAY, TOP, INK.upper); box(0, 0, BAY, 1.25, INK.lower);
  box(0, 1.25, BAY, 0.05, INK.line); box(0, 0, BAY, 0.13, INK.line);
  for (let i = 0; i < 26; i++) { // scuffs from years of bags
    g.fillStyle = i % 3 ? 'rgba(0,0,0,.04)' : 'rgba(255,255,255,.08)';
    g.fillRect(noise(i + 9) * c.width, (TOP - noise(i + 40) * 1.2) * k, 20 + noise(i) * 90, 3 + noise(i + 3) * 9);
  }
  // Door: frame, two leaves, slatted vent above.
  box(0.16, 0, 1.34, 2.72, '#efe9da'); box(0.24, 0, 1.18, 2.12, INK.door); box(0.82, 0, 0.02, 2.12, INK.doorDark);
  for (const x of [0.32, 0.92]) for (const [y, h] of [[0.18, 0.72], [1.04, 0.92]]) { box(x, y, 0.42, h, INK.doorDark); box(x + 0.03, y + 0.03, 0.36, h - 0.06, INK.door); }
  box(0.7, 1, 0.07, 0.16, '#c9a24a'); box(0.24, 2.2, 1.18, 0.44, '#33424b');
  for (let i = 0; i < 5; i++) box(0.24, 2.24 + i * 0.085, 1.18, 0.03, '#efe9da');
  // Notice board with papers.
  box(2.3, 1.42, 1.75, 1.02, '#5a3a24'); box(2.37, 1.49, 1.61, 0.88, '#2d6150');
  for (const [x, y, w, h, tilt] of [[2.45, 1.86, 0.32, 0.42, -3], [2.85, 1.62, 0.46, 0.6, 2], [3.4, 1.8, 0.3, 0.45, -2], [3.4, 1.54, 0.44, 0.2, 3]]) {
    g.save(); g.translate((x + w / 2) * k, (TOP - y - h / 2) * k); g.rotate(tilt / 57);
    g.fillStyle = '#f7f4ea'; g.fillRect(-w * k / 2, -h * k / 2, w * k, h * k);
    g.fillStyle = '#8d8f8c';
    for (let i = 1; i < h * 12 - 1; i++) g.fillRect(-w * k * 0.38, -h * k / 2 + i * 12, w * k * (0.5 + noise(i + x) * 0.26), 2);
    g.restore();
  }
  return c;
}

// Text for a board: the biggest size that fits, on two lines when one would be tiny.
function fitSign(g, text, width, big) {
  const wide = (t) => { g.font = `700 100px Lexend, sans-serif`; return g.measureText(t).width / 100; };
  const one = Math.min(big, width / wide(text));
  const words = text.split(/\s+/);
  if (one > big * 0.62 || words.length < 2) return { lines: [text], size: one };
  let best = null;
  for (let i = 1; i < words.length; i++) {
    const lines = [words.slice(0, i).join(' '), words.slice(i).join(' ')];
    const size = Math.min(big * 0.6, width / Math.max(wide(lines[0]), wide(lines[1])));
    if (!best || size > best.size) best = { lines, size };
  }
  return best.size > one ? best : { lines: [text], size: one };
}

function createCorridor(canvas, days) {
  const g = canvas.getContext('2d'), wall = paintWall();
  let doors = days, W = 0, H = 0, dpr = 1, focal = 0, cx = 0, horizon = 0;
  let cam = 0, hour = doors[0].hour, turn = 1, spin = 0, frame = 0, sharp = 2;

  const project = (x, y, z) => { const s = focal / (z - cam); return [cx + x * s, horizon - (y - EYE) * s]; };
  // Cut a shape to just in front of the eye, then draw it.
  const shape = (points, fill) => {
    const near = cam + NEAR, out = [];
    points.forEach((p, i) => {
      const q = points[(i + 1) % points.length], a = p[2] >= near, b = q[2] >= near;
      if (a) out.push(p);
      if (a !== b) { const t = (near - p[2]) / (q[2] - p[2]); out.push([mix(p[0], q[0], t), mix(p[1], q[1], t), near]); }
    });
    if (out.length < 3) return false;
    g.beginPath();
    out.forEach((p, i) => { const s = project(...p); if (i) g.lineTo(...s); else g.moveTo(...s); });
    g.closePath(); g.fillStyle = fill; g.fill();
    return true;
  };
  const along = (x, z0, z1, y0, y1, fill) => shape([[x, y0, z0], [x, y1, z0], [x, y1, z1], [x, y0, z1]], fill);
  const across = (z, x0, x1, y0, y1, fill) => shape([[x0, y0, z], [x0, y1, z], [x1, y1, z], [x1, y0, z]], fill);
  const evening = (from) => Math.max(0, (hour - from) / 3.4);

  function outside() {
    const x0 = project(RIGHT, 0, cam + FAR)[0] - 30, late = hour > 14.9, px = H / 544;
    const sky = g.createLinearGradient(0, 0, 0, horizon);
    sky.addColorStop(0, late ? '#f3c58f' : '#bfe0ea'); sky.addColorStop(1, late ? '#fbe3b4' : '#eef6ee');
    g.fillStyle = sky; g.fillRect(x0, 0, W - x0, H);
    g.fillStyle = '#c9b889'; g.fillRect(x0, horizon, W - x0, H - horizon);
    for (let i = 0; i < 120; i++) { // trees across the ground
      const u = noise(i), r = (9 + noise(i + 90) * 20) * px;
      g.fillStyle = INK.leaves[i % 3]; g.beginPath();
      g.ellipse(x0 + u * (W - x0 + 20) - ((cam * 7) % 40), horizon - H * 0.03 - noise(i + 200) * H * 0.27 * (0.5 + u * 0.7), r, r * 0.74, 0, 0, 7); g.fill();
    }
    for (let i = 0; i < 46; i++) { // gulmohar flowers
      g.fillStyle = i % 2 ? '#d8432b' : '#e8663c'; g.beginPath();
      g.arc(x0 + noise(i + 300) * (W - x0), horizon - H * 0.1 - noise(i + 400) * H * 0.2, (2 + noise(i) * 3) * px, 0, 7); g.fill();
    }
  }

  function floor() {
    shape([[LEFT, 0, cam + NEAR], [RIGHT, 0, cam + NEAR], [RIGHT, 0, cam + FAR], [LEFT, 0, cam + FAR]], INK.floor[0]);
    const t = 0.74, z0 = Math.floor(cam / t) * t;
    for (let i = 18; i >= 0; i--) for (let j = 0; j < 5; j++) {
      const z = z0 + i * t, x = LEFT + j * t, x1 = Math.min(RIGHT, x + t);
      if (!shape([[x, 0, z], [x1, 0, z], [x1, 0, z + t], [x, 0, z + t]], INK.floor[Math.floor(noise(Math.round(z / t) * 7 + j) * 4)])) continue;
      g.strokeStyle = INK.joint; g.lineWidth = Math.min(1.4, 5 / Math.max(1, z - cam)); g.stroke();
    }
  }

  // Sunlight: every point of an opening slides down the sun's own direction to the
  // floor, and up the wall when it reaches that far. The class time moves the sun.
  function sunlight(onFloor) {
    const noon = (hour - 12.4) / 4.6, slope = 0.62 + Math.abs(noon) * 0.95, drift = -noon * 1.25, late = evening(13.5);
    const light = `rgba(255,${Math.round(mix(243, 196, late))},${Math.round(mix(206, 118, late))},${onFloor ? 0.66 : 0.5})`;
    const reach = (RIGHT - LEFT) / slope, first = Math.floor(cam / BAY) - 1;
    for (let b = first + 7; b >= first; b--) {
      const z0 = b * BAY - 1.1, edge = [];
      OPENING.forEach(([d, y], i) => {
        const q = OPENING[(i + 1) % OPENING.length];
        for (let s = 0; s < 6; s++) edge.push([mix(y, q[1], s / 6), z0 + mix(d, q[0], s / 6)]);
      });
      if (onFloor) {
        shape(edge.map(([y, z]) => { const x = RIGHT - y * slope; return x >= LEFT ? [x, 0, z + y * drift] : [LEFT, 0, z + reach * drift]; }), light);
      } else {
        const lit = edge.map(([y, z]) => [LEFT, Math.max(0, y - reach), z + reach * drift]);
        if (lit.some((p) => p[1] > 0)) shape(lit, light);
      }
    }
  }

  function leftWall() {
    const end = cx + LEFT * focal / FAR, step = 1 / dpr;
    for (let sx = 0; sx < end; sx += step) {
      const dz = LEFT * focal / (sx + step / 2 - cx), s = focal / dz, u = (((cam + dz) % BAY) + BAY) % BAY;
      g.drawImage(wall, Math.min(wall.width - 1, u / BAY * wall.width), 0, 1, wall.height, sx, horizon - (TOP - EYE) * s, step * 1.5, TOP * s);
    }
  }

  function openSide() {
    const first = Math.floor(cam / BAY) - 1;
    for (let b = first + 7; b >= first; b--) {
      const z = b * BAY - 1.1;
      OPENING.forEach(([d, y], i) => {
        const [d1, y1] = OPENING[(i + 1) % OPENING.length];
        shape([[RIGHT, y, z + d], [RIGHT + 0.5, y, z + d], [RIGHT + 0.5, y1, z + d1], [RIGHT, y1, z + d1]], y === y1 && y < 1 ? INK.cap : INK.pillar);
      });
      along(RIGHT, z, z + BAY, 2.82, TOP, INK.beam); along(RIGHT, z, z + BAY, 0, 0.92, INK.parapet);
      along(RIGHT, z, z + BAY, 0.86, 0.92, INK.cap); along(RIGHT, z, z + 0.55, 0, 2.82, INK.pillar);
      g.globalAlpha = Math.min(1, Math.max(0, z - cam - 2));   // fades overhead, so it never cuts across the logo
      across(z, LEFT, RIGHT, 3.02, TOP, INK.beam);
      shape([[LEFT, 3.02, z], [RIGHT, 3.02, z], [RIGHT, 3.02, z + 0.28], [LEFT, 3.02, z + 0.28]], INK.beamUnder);
      g.globalAlpha = 1;
      fan(z + 2.6); board(b - 1, z + 1.1); plant(z + 2.9, b);
      if (b === 2) dog(0.72, z - 1.55);
    }
  }

  function fan(z) {
    const d = z - cam; if (d < 1.2 || d > 24) return;
    const s = focal / d, [x, y] = project(0.35, 2.72, z), [, top] = project(0.35, TOP, z);
    g.strokeStyle = '#4c4a45'; g.lineWidth = 0.035 * s; g.beginPath(); g.moveTo(x, top); g.lineTo(x, y); g.stroke();
    g.fillStyle = '#7a5136';
    for (let i = 0; i < 3; i++) {
      const a = spin + i * 2.094 + z, c = Math.cos(a) * 0.62 * s, q = Math.sin(a) * 0.2;
      g.beginPath(); g.moveTo(x - q * 0.05 * s, y - 0.03 * s); g.lineTo(x + c - 0.02 * s, y + q * 0.62 * s - 0.04 * s);
      g.lineTo(x + c + 0.02 * s, y + q * 0.62 * s + 0.05 * s); g.lineTo(x + q * 0.05 * s, y + 0.05 * s); g.fill();
    }
    g.fillStyle = '#4c4a45'; g.beginPath(); g.ellipse(x, y, 0.11 * s, 0.07 * s, 0, 0, 7); g.fill();
  }

  // The blue board that sticks out over a door. turn 0 to 1 flips the boards one after another.
  function board(n, z) {
    const d = z - cam; if (n < 0 || n >= doors.length || d < 0.8) return;
    const s = focal / d, [x, y] = project(LEFT, 2.92, z), w = 1.12 * s, h = 0.6 * s, left = x + w * 0.045;
    const open = Math.max(0.02, Math.abs(1 - 2 * Math.min(1, Math.max(0, turn * 2.2 - n * 0.3))));
    g.save(); g.translate(0, y + h / 2); g.scale(1, open); g.translate(0, -y - h / 2); g.globalAlpha = Math.min(1, d - 0.8);
    g.fillStyle = '#2b2f33'; g.fillRect(x, y + h * 0.12, w * 0.06, h * 0.08); g.fillRect(x, y + h * 0.8, w * 0.06, h * 0.08);
    g.fillStyle = 'rgba(0,0,0,.2)'; g.fillRect(left + 0.03 * s, y + 0.05 * s, w, h);
    g.fillStyle = INK.board; g.fillRect(left, y, w, h);
    g.strokeStyle = '#fff'; g.lineWidth = Math.max(0.6, 0.014 * s); g.strokeRect(left + 0.04 * s, y + 0.04 * s, w - 0.08 * s, h - 0.08 * s);
    g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle';
    const { sign, under } = doors[n], big = fitSign(g, sign, w * 0.82, (under ? 0.3 : 0.34) * s);
    if (under && big.lines.length > 1) big.size = Math.min(big.size, 0.145 * s);
    const mid = y + h * (!under ? 0.52 : big.lines.length > 1 ? 0.35 : 0.41);
    g.font = `700 ${big.size}px Lexend, sans-serif`;
    big.lines.forEach((t, i) => g.fillText(t, left + w / 2, mid + (i - (big.lines.length - 1) / 2) * big.size * 1.08));
    if (under) {
      const small = fitSign(g, under, w * 0.84, 0.105 * s);
      g.font = `600 ${small.size}px Lexend, sans-serif`;
      small.lines.forEach((t, i) => g.fillText(t, left + w / 2, y + h * 0.77 + (i - (small.lines.length - 1) / 2) * small.size * 1.1));
    }
    g.restore();
  }

  // The dog every college has, asleep.
  function dog(x, z) {
    const d = z - cam; if (d < 1.1) return;
    const s = focal / d * 0.95;
    g.save(); g.translate(...project(x, 0, z)); g.scale(s, s);
    const blob = (a, b, rx, ry, tilt, fill) => { g.fillStyle = fill; g.beginPath(); g.ellipse(a, b, rx, ry, tilt, 0, 7); g.fill(); };
    blob(0, 0, 0.47, 0.07, 0, 'rgba(0,0,0,.24)'); blob(0.03, -0.15, 0.4, 0.17, 0, '#b97a43'); blob(0.24, -0.17, 0.2, 0.17, 0.3, '#c4864c'); blob(0.06, -0.2, 0.28, 0.1, -0.05, '#cb9058');
    g.strokeStyle = '#b0713c'; g.lineWidth = 0.065; g.lineCap = 'round'; g.beginPath(); g.moveTo(0.4, -0.08); g.quadraticCurveTo(0.3, 0.03, 0.02, -0.005); g.stroke();
    blob(-0.1, -0.03, 0.2, 0.04, 0.05, '#c4864c'); blob(-0.3, -0.12, 0.145, 0.105, 0.25, '#c98c53'); blob(-0.41, -0.075, 0.085, 0.055, 0.35, '#ead2ad'); blob(-0.475, -0.07, 0.024, 0.02, 0, '#2a1d16');
    g.fillStyle = '#8a5229'; g.beginPath(); g.moveTo(-0.27, -0.2); g.quadraticCurveTo(-0.2, -0.27, -0.15, -0.13); g.quadraticCurveTo(-0.2, -0.08, -0.27, -0.2); g.fill();
    g.strokeStyle = '#3a2417'; g.lineWidth = 0.014; g.beginPath(); g.arc(-0.345, -0.135, 0.03, 0.3, 2.6); g.stroke();
    g.restore();
  }

  function plant(z, b) {
    const d = z - cam; if (d < 1.2 || d > 20) return;
    g.save(); g.translate(...project(RIGHT + 0.16, 0.92, z)); g.scale(focal / d, focal / d);
    for (let i = 0; i < 15; i++) {
      const long = 0.24 + noise(i * 3 + b) * 0.24;
      g.fillStyle = INK.pot[i % 3]; g.save(); g.translate(0, -0.2); g.rotate(-1.18 + i * 0.17 + noise(i + b) * 0.1);
      g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(0.07, -long * 0.55, 0, -long); g.quadraticCurveTo(-0.07, -long * 0.55, 0, 0); g.fill(); g.restore();
    }
    g.fillStyle = '#b5562f'; g.beginPath(); g.moveTo(-0.14, -0.22); g.lineTo(0.14, -0.22); g.lineTo(0.1, 0); g.lineTo(-0.1, 0); g.fill();
    g.fillStyle = '#cb6a3d'; g.fillRect(-0.16, -0.26, 0.32, 0.07); g.restore();
  }

  // Warm haze at the far end, the evening tint, and a light top edge for the logo.
  function air() {
    const late = evening(13.5), glow = g.createRadialGradient(cx, horizon, 0, cx, horizon, H * 0.3);
    glow.addColorStop(0, `rgba(255,${Math.round(240 - late * 40)},${Math.round(205 - late * 70)},.56)`); glow.addColorStop(1, 'rgba(255,240,210,0)');
    g.fillStyle = glow; g.fillRect(0, 0, W, H);
    if (late > 0) { g.globalCompositeOperation = 'multiply'; g.fillStyle = `rgba(255,206,150,${late * 0.62})`; g.fillRect(0, 0, W, H); g.globalCompositeOperation = 'source-over'; }
    const top = g.createLinearGradient(0, 0, 0, H * 0.17);
    top.addColorStop(0, 'rgba(255,250,236,.86)'); top.addColorStop(1, 'rgba(255,250,236,0)');
    g.fillStyle = top; g.fillRect(0, 0, W, H * 0.17);
  }

  function draw() {
    if (!W) return;
    g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
    outside();
    shape([[LEFT, TOP, cam + NEAR], [RIGHT, TOP, cam + NEAR], [RIGHT, TOP, cam + FAR], [LEFT, TOP, cam + FAR]], INK.ceiling);
    across(cam + FAR - 0.5, LEFT, RIGHT, 0, TOP, '#fff3d3');
    floor(); sunlight(true); leftWall(); sunlight(false); openSide(); air();
  }

  function resize() {
    const r = canvas.parentElement.getBoundingClientRect(); if (!r.width || !r.height) return;
    W = r.width; H = r.height; dpr = Math.min(sharp, window.devicePixelRatio || 1);
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    // The nearest board hangs 2.62 m ahead: on a tall, narrow phone step back until all of it shows.
    focal = Math.min(H * 0.735, (W * 0.6 - 10) * 2.62 / -LEFT); cx = Math.min(W * 0.6, focal * 0.6);
    horizon = Math.max(H * 0.53, 56 + focal * (2.92 - EYE) / 2.62);   // on a short screen the first board stays under the logo
    draw();
  }

  // Runs step(0..1) over ms. A phone that can't keep up draws the next walk less sharply.
  function play(ms, step, done) {
    cancelAnimationFrame(frame);
    const from = performance.now(); let frames = 0;
    const tick = (now) => {
      const t = ms ? Math.min(1, Math.max(0, (now - from) / ms)) : 1;
      frames++; step(t); draw();
      if (t < 1) { frame = requestAnimationFrame(tick); return; }
      if (ms && sharp > 1.25 && frames < ms / 30) { sharp = 1.25; resize(); }
      if (done) done();
    };
    frame = requestAnimationFrame(tick);
  }

  const stop = (n) => n * BAY + BAY - 2.62;
  function walkTo(n) {
    const z0 = cam, z1 = stop(n), h0 = hour, h1 = doors[n].hour;
    play(calm() ? 0 : z1 < z0 ? 900 : 1900, (t) => {
      const e = t < 0.5 ? 2 * t * t : 1 - (2 - 2 * t) ** 2 / 2;
      cam = mix(z0, z1, e); hour = mix(h0, h1, e); spin += 0.16 * (1 - t * 0.8);
    });
  }
  // The boards turn over, one after another, to the new day.
  function turnOver(next) {
    const before = doors;
    cam = stop(0); hour = next[0].hour;
    play(calm() ? 0 : 1500, (t) => { turn = t; doors = t < 0.24 ? before : next; spin += 0.05; });
  }

  const watch = new ResizeObserver(resize);
  watch.observe(canvas.parentElement);
  cam = stop(0) - (calm() ? 0 : 1.6);
  if (document.fonts && document.fonts.load) document.fonts.load('700 20px Lexend').then(draw, () => {});
  return { walkTo, turnOver, close() { cancelAnimationFrame(frame); watch.disconnect(); } };
}

// ── The screen ────────────────────────────────────────────────
// root = the empty #onboarding-backdrop app.js has already put up.
export function openStartLink(root, deps) {
  const app = deps.inApp;   // null, or { name, android, url } inside Instagram and the like
  root.className = 'modal-backdrop sl';
  root.setAttribute('role', 'dialog'); root.setAttribute('aria-modal', 'true'); root.setAttribute('aria-label', 'Welcome to Clarity Desk');
  // In the address while this is open: a refresh, or a phone that dropped the page while
  // the camera was open, comes back here, and the link into Chrome carries it.
  if (!deps.welcome) setHash('#start=photo');
  root.innerHTML = `<style>${CSS}</style>
    <div class="sl-top">${deps.logo}<span>Clarity Desk</span><button type="button" class="sl-login" data-do="login">Log in</button></div>
    <div class="sl-hall"><canvas aria-hidden="true"></canvas><button type="button" class="sl-walk"></button></div>
    <div class="sl-panel"><div class="sl-say" aria-live="polite"><p class="sl-q" hidden></p><h1></h1></div><div class="sl-acts"></div></div>`;
  const $ = (s) => root.querySelector(s);
  const heading = $('h1'), question = $('.sl-q'), acts = $('.sl-acts'), walk = $('.sl-walk'), hall = $('.sl-hall');
  const asks = !!deps.welcome;
  let doors = asks ? ASKED : EXAMPLE, at = 0, own = false, walked = false, still = false, checking = 0;
  const corridor = createCorridor($('canvas'), doors);

  function setHash(hash) {
    try { history.replaceState(history.state, '', location.pathname + location.search + hash); } catch (e) { /* the screen works without it */ }
  }
  function say() {
    heading.textContent = doors[at].say;
    question.hidden = !doors[at].q; question.textContent = doors[at].q || '';
    if (asks && !own) { showAsked(); return; }
    walk.textContent = at === doors.length - 1 ? 'Start the day again' : 'Walk to the next';
  }
  function goTo(n) { at = n; say(); corridor.walkTo(n); }

  const alt = (name, label) => `<button type="button" data-do="${name}">${label}</button>`;
  const go = (name, label) => `<button type="button" class="btn-primary sl-go" data-do="${name}">${label}</button>`;
  const foot = `<p class="sl-foot">Free, no account.${deps.counting ? ' Anonymous usage counts can be turned off in Settings.' : ''}</p>`;
  // The welcome: one main button, and the way into the app from the first door.
  const showAsked = () => {
    const last = at === doors.length - 1, had = acts.contains(document.activeElement);
    walk.hidden = true; $('.sl-panel').classList.add('sl-asks');
    acts.innerHTML = `<p class="sl-sub">Your timetable, attendance and deadlines in one place.</p>
      ${last ? go('add', 'Make it my day') : go('next', 'Next door')}
      <div class="sl-alt">${alt('open', 'Open the app')}${last ? alt('example', 'See an example day') : alt('add', 'Add mine')}</div>
      <p class="sl-foot">An example day. Free, no login.${deps.counting ? ' Anonymous usage counts can be turned off in Settings.' : ''}</p>`;
    if (had) $('.sl-go').focus({ preventScroll: true });
  };
  const showStart = () => {
    if (asks) { goTo(0); return; }
    walk.hidden = false;
    acts.innerHTML = `${go('photo', 'Use my timetable photo')}<div class="sl-alt">${alt('type', 'Type it in')}${alt('task', 'Just add a deadline')}</div>${foot}`;
    goTo(0);
  };
  // Instagram's own browser can forget everything, so the way out comes before any work.
  const showInApp = () => {
    walk.hidden = still = true;
    corridor.walkTo(0);
    heading.textContent = `Open this in ${app.android ? 'Chrome' : 'Safari'} first.`;
    acts.innerHTML = `<p class="sl-sub">${app.name || 'This app'} can forget your desk when it closes.${app.android ? '' : ' Copy the link and paste it in Safari.'}</p>
      ${app.android ? '<a class="btn-primary sl-go" data-do="chrome">Open in Chrome</a>' : go('copy', 'Copy link')}
      <div class="sl-alt">${alt('stay', `Stay ${app.name ? `in ${app.name}` : 'here'}`)}</div>`;
    if (app.android) $('.sl-go').href = app.url();
  };
  const showOwn = () => {
    const mine = nextDay(deps);
    if (!mine) { deps.openDesk(); return; }   // only breaks were saved: nothing to put on a door
    own = true; still = false; at = 0; doors = mine;
    $('.sl-panel').classList.remove('sl-asks');
    corridor.turnOver(doors); say();
    walk.hidden = false; $('.sl-login')?.remove();
    acts.innerHTML = go('open', 'Open my desk');
    $('.sl-go').focus({ preventScroll: true });
  };

  const actions = {
    login: deps.login, task: deps.deadline, open: deps.openDesk, type: deps.typeItIn, photo: deps.photo, copy: deps.copyLink, add: deps.add, example: deps.example,
    stay: () => { still = false; deps.stay(); showStart(); }, chrome: () => {}
  };
  root.addEventListener('click', (e) => {
    const name = e.target.closest('[data-do]')?.dataset.do;
    if (name && name !== 'next') { if (name !== 'open' || !own) deps.track('start_choice', name); actions[name](); return; }
    if (!name && (!e.target.closest('.sl-hall') || still)) return;
    if (!own && !walked) { walked = true; deps.track('start_choice', 'walk'); }
    goTo((at + 1) % doors.length);
  });
  hall.addEventListener('pointerdown', (e) => { if (e.target.closest('button')) return; e.preventDefault(); }); // no text selection on quick taps

  // The app's own sheets open on top. While one is up this screen is inert; when the last
  // one closes, a saved timetable turns the boards over. Typing one class at a time
  // belongs on the Timetable page, so that sheet closes this screen.
  function look() {
    if (!root.isConnected) { finish(); return; }
    if (document.getElementById('tt-entry-modal-backdrop')) { deps.toTimetable(); return; }
    const sheet = document.querySelector('.modal-backdrop:not(#onboarding-backdrop), dialog[open]');
    const back = root.inert && !sheet;
    root.inert = !!sheet;
    if (back && document.activeElement === document.body) $('.sl-go')?.focus({ preventScroll: true });
    if (!sheet && !own && deps.hasTimetable()) showOwn();
  }
  const watch = new MutationObserver(() => { clearTimeout(checking); checking = setTimeout(look, root.isConnected ? 60 : 0); });
  const onKey = (e) => { if (e.key === 'Escape' && !root.inert && !document.querySelector('.modal-backdrop:not(#onboarding-backdrop)')) { e.preventDefault(); deps.openDesk(); } };
  function finish() {
    watch.disconnect(); corridor.close(); document.removeEventListener('keydown', onKey);
    if (location.hash === '#start=photo') setHash('#dashboard');
  }
  watch.observe(document.body, { childList: true });
  document.addEventListener('keydown', onKey);

  if (app) showInApp(); else showStart();
  deps.track('start_shown', app ? 'inapp' : asks ? 'welcome' : 'browser');
}
