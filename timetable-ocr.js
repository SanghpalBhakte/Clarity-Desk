// ==================================================================
// Clarity Desk: timetable photo reader (OCR parsers)
// ==================================================================
// Moved out of app.js so first load downloads and parses less. app.js
// imports this file the first time a timetable photo is scanned
// (loadTimetableOcr) and precaches it in sw.js, so scanning works offline
// exactly as before. It also draws the scan review's screens (reviewScreens,
// at the end); app.js keeps the rows, what needs a check and the saving.
// The file picker, the loading and error screens, Vision AI (AIService), the
// Tesseract loader and subject normalization stay in app.js; the helpers read
// here arrive in `deps` (timetableOcrDeps() in app.js).
// Tests: tests/lazy-modules.mjs loads this for the app.js test sandbox.
// ==================================================================

export function createTimetableOcr(deps) {
  const {
    AIService, c2NameHTML, classRowGroups, classRowsOverlap, cleanupTimetableDomain,
    escAttr_cd, escHtml_cd, formatDisplayTime, getSubjectList, getTesseractWorker,
    groupWordsIntoLines, isBreakEntry, levenshteinDistance, mapRawOcrWordsForDetection,
    normalizeSubjectIdentity, normalizeTimetableTime, parseFacultyLegend,
    parseSubjectAbbreviationLegend, reencodeDataUrl, semesterQuestion,
    standardizeTimetableDay, subjectShortName, TIMETABLE_JUNK_TOKENS, timeToMinutes,
    updateTimetableLoadingModal
  } = deps;

// A scanned "Physics Laboratory" or "Physics Practicals" is a lab like "Physics
// Lab". Only here: normalizeSubjectIdentity also tidies saved attendance, where
// reading those words as "lab" would move old records.
const normalizeScannedSubject = (text, ...rest) => normalizeSubjectIdentity(
  typeof text === 'string' ? text.replace(/\b(?:labs|laborator(?:y|ies)|practicals)\b/gi, 'Lab') : text, ...rest);

// ── Auto-Deskew (Rotation Correction) ──────────────────────────
// Detects small handheld-photo tilt via a projection-profile angle
// search: for each candidate angle, rotate a cheap downscaled copy of
// the photo and score how sharply text rows separate (variance of
// per-row ink density across the rotated image). The angle that produces
// the highest variance is the one where horizontal table/text lines are
// best aligned to the horizontal axis -- the standard "projection
// profile" deskew method. Bounded to +/-12 degrees: this corrects
// ordinary camera tilt, not gross 90/180-degree misorientation (already
// handled by the browser's own EXIF-orientation handling on image
// decode, well before this ever runs).
function detectSkewAngle(sourceCanvas) {
  const SEARCH_W = 320;
  const scale = Math.min(1, SEARCH_W / sourceCanvas.width);
  const searchW = Math.max(40, Math.round(sourceCanvas.width * scale));
  const searchH = Math.max(40, Math.round(sourceCanvas.height * scale));

  const smallCanvas = document.createElement('canvas');
  smallCanvas.width = searchW;
  smallCanvas.height = searchH;
  const sctx = smallCanvas.getContext('2d');
  sctx.drawImage(sourceCanvas, 0, 0, searchW, searchH);
  const { data } = sctx.getImageData(0, 0, searchW, searchH);
  smallCanvas.width = 1;
  smallCanvas.height = 1;

  // Scored on the coordinates of "ink" pixels only, projected at each
  // candidate angle -- NOT by rotating the image itself. The previous
  // version rotated the downscaled image onto a white-filled canvas and
  // scored row-darkness variance over the whole rotated canvas; on a real
  // scan the paper is light grey, not white, so the white corner triangles
  // that grow with every degree of rotation (and the canvas itself growing)
  // added fake variance that rose monotonically with |angle|. Verified on
  // the real SY-AIDS test-kit scan (tilted ~1deg): it returned the edge of
  // the search range (12deg) and the whole page went to Tesseract rotated
  // ~13deg, so day rows ran diagonally across each other -- the root cause
  // of garbled text, missing day labels, and one day's classes being filed
  // under another. Rotating a fixed set of points has no fill and no
  // changing canvas size, so nothing but real text/rule alignment affects
  // the score.
  //
  // Ink = pixels far from the dominant (median) background luminance in
  // either direction, so dark-on-light scans and light-on-dark screenshots
  // both work (skew detection runs before the auto-invert step).
  const lum = new Uint8Array(searchW * searchH);
  const hist = new Uint32Array(256);
  for (let i = 0, j = 0; j < lum.length; i += 4, j++) {
    const l = Math.round(0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2]);
    lum[j] = l;
    hist[l]++;
  }
  let acc = 0, bg = 0;
  for (let v = 0; v < 256; v++) { acc += hist[v]; if (acc >= lum.length / 2) { bg = v; break; } }

  const xs = [], ys = [];
  const cx = searchW / 2, cy = searchH / 2;
  for (let y = 0; y < searchH; y++) {
    for (let x = 0; x < searchW; x++) {
      if (Math.abs(lum[y * searchW + x] - bg) > 60) { xs.push(x - cx); ys.push(y - cy); }
    }
  }
  if (xs.length < 50) return 0;

  const diag = Math.ceil(Math.hypot(searchW, searchH));
  const bins = new Float64Array(diag * 2 + 2);
  // Same convention as rotateCanvasByAngle (canvas ctx.rotate): a point's
  // row after rotating by `rad` is y' = x*sin(rad) + y*cos(rad).
  const scoreAt = (angleDeg) => {
    const rad = angleDeg * Math.PI / 180;
    const s = Math.sin(rad), c = Math.cos(rad);
    bins.fill(0);
    for (let k = 0; k < xs.length; k++) {
      bins[Math.round(xs[k] * s + ys[k] * c) + diag]++;
    }
    let energy = 0;
    for (let b = 0; b < bins.length; b++) energy += bins[b] * bins[b];
    return energy;
  };

  const straightScore = scoreAt(0);
  let bestAngle = 0;
  let bestScore = straightScore;
  for (let angleDeg = -12; angleDeg <= 12; angleDeg += 0.5) {
    const score = scoreAt(angleDeg);
    if (score > bestScore) { bestScore = score; bestAngle = angleDeg; }
  }
  // Refine to 0.1deg around the coarse winner.
  const coarse = bestAngle;
  for (let angleDeg = coarse - 0.4; angleDeg <= coarse + 0.4 + 1e-9; angleDeg += 0.1) {
    const a = Math.round(angleDeg * 10) / 10;
    const score = scoreAt(a);
    if (score > bestScore) { bestScore = score; bestAngle = a; }
  }

  // Never rotate an already-straight page on a marginal difference: the
  // chosen angle must beat "no rotation" by a real margin.
  if (bestScore < straightScore * 1.03) return 0;
  return bestAngle;
}

// Rotates a full-resolution canvas by the given angle (degrees) around
// its own center, returning a NEW canvas sized to fit the fully-rotated
// content against a white background (so no corner content is clipped
// and the added corners read as blank page, not noise, to the margin-trim
// step that runs later). A near-zero angle is a no-op -- returns the
// same canvas unchanged -- so the common case of an already-square photo
// pays no extra resample cost.
function rotateCanvasByAngle(sourceCanvas, angleDeg) {
  if (Math.abs(angleDeg) < 0.3) return sourceCanvas;

  const rad = angleDeg * Math.PI / 180;
  const w = sourceCanvas.width;
  const h = sourceCanvas.height;
  const absCos = Math.abs(Math.cos(rad));
  const absSin = Math.abs(Math.sin(rad));
  const newW = Math.max(1, Math.round(w * absCos + h * absSin));
  const newH = Math.max(1, Math.round(w * absSin + h * absCos));

  const out = document.createElement('canvas');
  out.width = newW;
  out.height = newH;
  const ctx = out.getContext('2d');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, newW, newH);
  ctx.translate(newW / 2, newH / 2);
  ctx.rotate(rad);
  ctx.drawImage(sourceCanvas, -w / 2, -h / 2);

  return out;
}

// Threshold for the dark-dominant auto-invert decision in
// preprocessImageForOCR -- pulled out as a pure, named function so it's
// independently testable without a canvas/DOM. Ported from PR #33
// (claude/gifted-feynman-s1s33y): handles light-text-on-dark screenshots
// (e.g. a Notion-exported timetable) that the existing dark-text-on-light-
// tuned contrast stretch below was never tuned for.
function isDarkDominantForInvert(meanGrayValue) {
  return meanGrayValue < 100;
}

// A light page shown on a dark screen (a photo opened in a chat app or the
// gallery): where the page is, so the dark part around it is left out. Left
// in, it makes the whole photo look like a dark screenshot and get inverted,
// and the table's lines are lost. A light picture comes back whole.
function lightPageArea(img) {
  const whole = { x: 0, y: 0, w: img.width, h: img.height };
  const k = Math.min(1, 400 / Math.max(img.width, img.height));
  const w = Math.max(1, Math.round(img.width * k)), h = Math.max(1, Math.round(img.height * k));
  const small = document.createElement('canvas');
  small.width = w;
  small.height = h;
  const ctx = small.getContext('2d');
  ctx.drawImage(img, 0, 0, w, h);
  const rgba = ctx.getImageData(0, 0, w, h).data;
  const gray = i => 0.299 * rgba[i * 4] + 0.587 * rgba[i * 4 + 1] + 0.114 * rgba[i * 4 + 2];
  let sum = 0;
  for (let i = 0; i < w * h; i++) sum += gray(i);
  if (!isDarkDominantForInvert(sum / (w * h))) return whole;
  // The longest stretch of rows, then of columns, that are mostly light.
  const longest = (n, lightShare) => {
    let best = [0, 0], from = -1;
    for (let i = 0; i <= n; i++) {
      if (i < n && lightShare(i) > 0.5) { if (from < 0) from = i; continue; }
      if (from >= 0 && i - from > best[1] - best[0]) best = [from, i];
      from = -1;
    }
    return best;
  };
  const LIGHT = 90;
  const [y0, y1] = longest(h, y => { let n = 0; for (let x = 0; x < w; x++) if (gray(y * w + x) > LIGHT) n++; return n / w; });
  const [x0, x1] = longest(w, x => { let n = 0; for (let y = y0; y < y1; y++) if (gray(y * w + x) > LIGHT) n++; return n / Math.max(1, y1 - y0); });
  if (y1 - y0 <= h * 0.15 || x1 - x0 <= w * 0.5) return whole;   // a dark screenshot, not a page on one
  // What is cut off must be a screen, nearly black: a shadow is part of the page.
  let left = 0, black = 0;
  for (let i = 0; i < w * h; i++) {
    const x = i % w, y = (i - x) / w;
    if (x >= x0 && x < x1 && y >= y0 && y < y1) continue;
    left++;
    if (gray(i) < 45) black++;
  }
  if (black < left * 0.7) return whole;
  return { x: Math.round(x0 / k), y: Math.round(y0 / k), w: Math.round((x1 - x0) / k), h: Math.round((y1 - y0) / k) };
}

// `report.page` gets the photo as it was taken, turned and cropped the same way:
// what the review shows, so a class's place on one is its place on the other.
function preprocessImageForOCR(base64Data, mimeType, report = null) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      let canvas = document.createElement('canvas');
      let ctx = canvas.getContext('2d');
      
      const area = lightPageArea(img);
      let width = area.w;
      let height = area.h;

      // 1. Target upscaling: upscale narrow/low-res photos for crisp OCR character recognition
      const TARGET_MIN_WIDTH = 1400;
      if (width < TARGET_MIN_WIDTH) {
        const scale = Math.min(2.0, TARGET_MIN_WIDTH / width);
        width = Math.round(width * scale);
        height = Math.round(height * scale);
      }

      // Cap at reasonable max to keep memory low and local OCR fast
      const MAX_DIM = 2000;
      if (width > MAX_DIM || height > MAX_DIM) {
        const ratio = Math.min(MAX_DIM / width, MAX_DIM / height);
        width = Math.round(width * ratio);
        height = Math.round(height * ratio);
      }

      canvas.width = width;
      canvas.height = height;
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(img, area.x, area.y, area.w, area.h, 0, 0, width, height);

      // 1b. Auto-deskew: correct small handheld-photo rotation before any
      // further processing, so both the margin-trim step below (which
      // assumes roughly horizontal table lines) and Tesseract itself see
      // an upright table. Scored on a cheap downscaled copy, applied once
      // to the full-resolution canvas.
      const skewAngle = detectSkewAngle(canvas);
      if (Math.abs(skewAngle) >= 0.3) {
        const rotated = rotateCanvasByAngle(canvas, skewAngle);
        if (rotated !== canvas) {
          canvas.width = 1;
          canvas.height = 1;
          canvas = rotated;
          ctx = canvas.getContext('2d');
          width = canvas.width;
          height = canvas.height;
        }
      }

      // 2. Grayscale & contrast enhancement with dynamic range expansion & soft S-curve
      const imageData = ctx.getImageData(0, 0, width, height);
      const data = imageData.data;
      // The pixels, not a second canvas: Safari can put off copying a canvas until after this one is grey.
      const asTaken = report && ctx.getImageData(0, 0, width, height);

      const grayValues = new Uint8ClampedArray(data.length / 4);
      for (let i = 0, j = 0; i < data.length; i += 4, j++) {
        grayValues[j] = Math.round(0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2]);
      }

      let minL = 255, maxL = 0;
      for (let j = 0; j < grayValues.length; j++) {
        if (grayValues[j] < minL) minL = grayValues[j];
        if (grayValues[j] > maxL) maxL = grayValues[j];
      }

      // 2a. Auto-invert dark-dominant images (e.g. dark-theme screenshots
      // with light text) so the light-text-on-dark case binarizes the same
      // way the light-background/dark-text case is tuned for below. A real
      // photo of a paper timetable is background-dominant (mostly light
      // pixels even under shadow), so this only fires on genuinely
      // dark-dominant images. Ported from PR #33.
      let sumGrayForInvert = 0;
      for (let j = 0; j < grayValues.length; j++) sumGrayForInvert += grayValues[j];
      const meanGrayForInvert = sumGrayForInvert / grayValues.length;
      if (isDarkDominantForInvert(meanGrayForInvert)) {
        minL = 255;
        maxL = 0;
        for (let j = 0; j < grayValues.length; j++) {
          grayValues[j] = 255 - grayValues[j];
          if (grayValues[j] < minL) minL = grayValues[j];
          if (grayValues[j] > maxL) maxL = grayValues[j];
        }
      }

      const range = Math.max(1, maxL - minL);
      for (let i = 0, j = 0; i < data.length; i += 4, j++) {
        const normalized = Math.min(255, Math.max(0, Math.round(((grayValues[j] - minL) / range) * 255)));
        // Soft S-curve boost to keep font edges anti-aliased while whitening light backgrounds
        const boosted = normalized < 130
          ? Math.round(Math.pow(normalized / 130, 1.35) * 115)
          : Math.min(255, Math.round(115 + Math.pow((normalized - 130) / 125, 0.75) * 140));
        data[i] = boosted;
        data[i + 1] = boosted;
        data[i + 2] = boosted;
      }

      // 2b. Local (tile-based) contrast normalization, blended with the
      // global S-curve above. A single global min/max stretch assumes
      // uniform lighting across the whole photo -- a real photographed
      // page commonly has a shadow across half the sheet or a glare
      // patch, which one curve can't equalize. Each tile is renormalized
      // against its OWN local min/max (from `grayValues`, captured before
      // the S-curve above overwrote `data`) and blended 50/50 with the
      // global result already written -- a full replacement risks
      // amplifying flat, near-blank tiles (pure background/margin) into
      // visible noise, so the global curve stays as a floor.
      const TILE = 48;
      const tilesX = Math.ceil(width / TILE);
      const tilesY = Math.ceil(height / TILE);
      const tileMin = new Float32Array(tilesX * tilesY).fill(255);
      const tileMax = new Float32Array(tilesX * tilesY).fill(0);
      for (let y = 0; y < height; y++) {
        const ty = Math.min(tilesY - 1, Math.floor(y / TILE));
        const rowBase = y * width;
        for (let x = 0; x < width; x++) {
          const tx = Math.min(tilesX - 1, Math.floor(x / TILE));
          const idx = ty * tilesX + tx;
          const g = grayValues[rowBase + x];
          if (g < tileMin[idx]) tileMin[idx] = g;
          if (g > tileMax[idx]) tileMax[idx] = g;
        }
      }
      for (let y = 0; y < height; y++) {
        const ty = Math.min(tilesY - 1, Math.floor(y / TILE));
        const rowBase = y * width;
        for (let x = 0; x < width; x++) {
          const tx = Math.min(tilesX - 1, Math.floor(x / TILE));
          const idx = ty * tilesX + tx;
          const localMin = tileMin[idx];
          const localMax = tileMax[idx];
          const localRange = localMax - localMin;
          // Skip near-flat tiles (pure background/margin) -- normalizing
          // them would only amplify sensor noise into visible speckling.
          if (localRange < 18) continue;
          const g = grayValues[rowBase + x];
          const localNorm = Math.min(255, Math.max(0, ((g - localMin) / localRange) * 255));
          const i = (rowBase + x) * 4;
          const blended = Math.round((data[i] + localNorm) / 2);
          data[i] = blended;
          data[i + 1] = blended;
          data[i + 2] = blended;
        }
      }

      // 2c. Light unsharp-mask sharpening to recover edge crispness lost
      // to smartphone camera softness/motion blur (and to the smoothing
      // upscale draw above). Deliberately mild -- a fast 3x3 box-blur
      // estimate rather than a true Gaussian, amount capped at 0.4 --
      // since OCR accuracy suffers more from over-sharpened halo
      // artifacts than from mild residual softness.
      const sharpenSrc = new Uint8ClampedArray(data.length);
      sharpenSrc.set(data);
      const SHARPEN_AMOUNT = 0.4;
      for (let y = 1; y < height - 1; y++) {
        for (let x = 1; x < width - 1; x++) {
          const i = (y * width + x) * 4;
          let sum = 0;
          for (let dy = -1; dy <= 1; dy++) {
            const rowOffset = (y + dy) * width;
            for (let dx = -1; dx <= 1; dx++) {
              sum += sharpenSrc[(rowOffset + (x + dx)) * 4];
            }
          }
          const blurVal = sum / 9;
          const orig = sharpenSrc[i];
          const sharpened = Math.min(255, Math.max(0, orig + (orig - blurVal) * SHARPEN_AMOUNT));
          data[i] = sharpened;
          data[i + 1] = sharpened;
          data[i + 2] = sharpened;
        }
      }

      ctx.putImageData(imageData, 0, 0);

      // 3. Margin & noise trimming (with safe 24px padding to prevent header clipping)
      let top = 0, bottom = height - 1, left = 0, right = width - 1;
      const darkPixelThreshold = 100;

      for (let y = 0; y < height; y++) {
        let darks = 0;
        for (let x = 0; x < width; x++) {
          if (data[(y * width + x) * 4] < darkPixelThreshold) darks++;
        }
        if (darks > width * 0.015) { top = y; break; }
      }

      for (let y = height - 1; y >= top; y--) {
        let darks = 0;
        for (let x = 0; x < width; x++) {
          if (data[(y * width + x) * 4] < darkPixelThreshold) darks++;
        }
        if (darks > width * 0.015) { bottom = y; break; }
      }

      for (let x = 0; x < width; x++) {
        let darks = 0;
        for (let y = top; y <= bottom; y++) {
          if (data[(y * width + x) * 4] < darkPixelThreshold) darks++;
        }
        if (darks > (bottom - top) * 0.015) { left = x; break; }
      }

      for (let x = width - 1; x >= left; x--) {
        let darks = 0;
        for (let y = top; y <= bottom; y++) {
          if (data[(y * width + x) * 4] < darkPixelThreshold) darks++;
        }
        if (darks > (bottom - top) * 0.015) { right = x; break; }
      }

      const pad = 24;
      top = Math.max(0, top - pad);
      bottom = Math.min(height - 1, bottom + pad);
      left = Math.max(0, left - pad);
      right = Math.min(width - 1, right + pad);

      const trimW = Math.max(10, right - left + 1);
      const trimH = Math.max(10, bottom - top + 1);

      const trimmedCanvas = document.createElement('canvas');
      trimmedCanvas.width = trimW;
      trimmedCanvas.height = trimH;
      const trimmedCtx = trimmedCanvas.getContext('2d');
      trimmedCtx.drawImage(canvas, left, top, trimW, trimH, 0, 0, trimW, trimH);

      // Always lossless PNG, never the upload's own format. This used to be
      // toDataURL(mimeType, 0.92): for a JPEG upload -- every phone photo
      // and WhatsApp image -- the freshly sharpened, contrast-boosted page
      // was re-compressed as a lossy JPEG right before Tesseract read it,
      // smearing thin strokes into ringing artifacts. Verified on the real
      // SY-AIDS test-kit scan: the same preprocessed pixels read the time
      // header cleanly as PNG ("12:45PM | 1:45PM |Rece| 3:00PM") but as
      // garbage after the JPEG round-trip ("rzasem | tase | soar]"),
      // dropping three period start times and shifting every column after
      // them. The cell re-OCR crops below already use PNG for this reason.
      // The vision-AI upload re-encodes this back to the original format
      // (see reencodeDataUrl), so its payload is unchanged.
      const resultDataUrl = trimmedCanvas.toDataURL('image/png');
      if (report) {
        trimmedCtx.putImageData(asTaken, -left, -top);
        report.page = trimmedCanvas.toDataURL('image/jpeg', 0.85);
      }

      // Free buffers immediately to avoid memory leaks
      canvas.width = 1;
      canvas.height = 1;
      trimmedCanvas.width = 1;
      trimmedCanvas.height = 1;

      resolve(resultDataUrl);
    };
    img.onerror = () => reject(new Error("Failed to load image for timetable preprocessing"));
    img.src = `data:${mimeType};base64,${base64Data}`;
  });
}

function bboxOfWords(wordsArr) {
  return {
    x0: Math.min(...wordsArr.map(w => w.bbox.x0)),
    x1: Math.max(...wordsArr.map(w => w.bbox.x1)),
    y0: Math.min(...wordsArr.map(w => w.bbox.y0)),
    y1: Math.max(...wordsArr.map(w => w.bbox.y1))
  };
}

// Splits one physical text line into horizontal segments wherever the gap
// between consecutive words exceeds gapPx. Used only when the time axis
// runs horizontally (Layout A), to separate genuinely distinct side-by-side
// cells that share one day-row's Y-band without breaking apart a single
// label's own normal word spacing.
function splitLineByXGap(line, gapPx) {
  const sorted = [...line].sort((a, b) => a.bbox.x0 - b.bbox.x0);
  const segments = [];
  let current = [sorted[0]];
  for (let i = 1; i < sorted.length; i++) {
    const prev = sorted[i - 1];
    const w = sorted[i];
    const gap = w.bbox.x0 - prev.bbox.x1;
    if (gap > gapPx) {
      segments.push(current);
      current = [w];
    } else {
      current.push(w);
    }
  }
  segments.push(current);
  return segments;
}

function axisOverlapFraction(bboxA, bboxB, axis) {
  const aMin = axis === 'x' ? bboxA.x0 : bboxA.y0;
  const aMax = axis === 'x' ? bboxA.x1 : bboxA.y1;
  const bMin = axis === 'x' ? bboxB.x0 : bboxB.y0;
  const bMax = axis === 'x' ? bboxB.x1 : bboxB.y1;
  const overlap = Math.max(0, Math.min(aMax, bMax) - Math.max(aMin, bMin));
  const narrower = Math.min(aMax - aMin, bMax - bMin);
  if (narrower <= 0) return 0;
  return overlap / narrower;
}

// Merges a flat list of word-segments into cell clusters by testing overlap
// on the given axis between each pair's combined bbox extent. Used by
// Layout A to re-stitch a single label's stacked subject/teacher/room lines
// (or a spanned cell's own wrapped text) back into one cluster after the
// per-line X-gap split above.
function mergeSegmentsByAxisOverlap(segments, axis, overlapFrac) {
  const items = segments.map(s => ({ words: s, bbox: bboxOfWords(s) }));
  const used = new Array(items.length).fill(false);
  const merged = [];

  for (let i = 0; i < items.length; i++) {
    if (used[i]) continue;
    const group = [items[i]];
    used[i] = true;
    let changed = true;
    while (changed) {
      changed = false;
      for (let j = 0; j < items.length; j++) {
        if (used[j]) continue;
        const overlapsAny = group.some(g => axisOverlapFraction(g.bbox, items[j].bbox, axis) >= overlapFrac);
        if (overlapsAny) {
          group.push(items[j]);
          used[j] = true;
          changed = true;
        }
      }
    }
    const allWords = group.flatMap(g => g.words);
    merged.push({ words: allWords, bbox: bboxOfWords(allWords) });
  }
  return merged;
}

// Merges consecutive physical text lines into one cell cluster when the
// vertical gap between them is small (stacked lines of one session). Used
// when the time axis runs vertically (Layout B): a day-band there is
// already a narrow column, so distinct cells are separated by vertical
// proximity rather than by any horizontal gap.
function mergeLinesByYGap(lines, gapPx) {
  const clusters = [];
  let current = null;
  for (const line of lines) {
    const bbox = bboxOfWords(line);
    if (current && (bbox.y0 - current.bbox.y1) <= gapPx) {
      current.words.push(...line);
      current.bbox = bboxOfWords(current.words);
    } else {
      current = { words: [...line], bbox };
      clusters.push(current);
    }
  }
  return clusters;
}

// Determines which time intervals a cluster's bbox spans on the given axis.
// An interval counts as "covered" when the overlap between the cluster's
// extent and that interval is at least overlapFrac of the interval's own
// width/height -- this is what lets one merged cell correctly claim 2
// adjacent time columns/rows instead of being force-assigned to whichever
// one its center point happens to fall in. A weak-but-passing overlap on
// any covered interval is flagged borderline for human review.
function computeIntervalSpan(clusterBBox, intervals, axis, overlapFrac = 0.35) {
  const cMin = axis === 'x' ? clusterBBox.x0 : clusterBBox.y0;
  const cMax = axis === 'x' ? clusterBBox.x1 : clusterBBox.y1;
  const clusterSize = cMax - cMin;
  const covered = [];
  intervals.forEach((iv, idx) => {
    const ivMin = axis === 'x' ? iv.minX : iv.minY;
    const ivMax = axis === 'x' ? iv.maxX : iv.maxY;
    const overlap = Math.max(0, Math.min(cMax, ivMax) - Math.max(cMin, ivMin));
    const ivSize = ivMax - ivMin;
    const ivFrac = ivSize > 0 ? overlap / ivSize : 0;
    const clusterFrac = clusterSize > 0 ? overlap / clusterSize : 0;
    // An interval counts as covered if the overlap is a substantial share of
    // EITHER the interval's own width/height (catches a cell that spans
    // multiple columns/rows) OR the cluster's own extent (catches a short,
    // narrow label -- e.g. a bare 2-letter abbreviation -- sitting inside
    // one much wider column, which would otherwise never clear an
    // interval-relative threshold). Coverage via the interval-relative
    // share is the stronger signal; when neither measure is confident the
    // interval is flagged as weak evidence for the caller.
    if (ivFrac >= overlapFrac || clusterFrac >= overlapFrac) {
      covered.push({ idx, iv, ivFrac, clusterFrac, weak: ivFrac < 0.5 && clusterFrac < 0.5 });
    }
  });
  if (covered.length === 0) return null;
  covered.sort((a, b) => a.idx - b.idx);
  const borderline = covered.some(c => c.weak);
  return {
    startIdx: covered[0].idx,
    endIdx: covered[covered.length - 1].idx,
    startInterval: covered[0].iv,
    endInterval: covered[covered.length - 1].iv,
    durationInSlots: covered[covered.length - 1].idx - covered[0].idx + 1,
    borderline
  };
}

// Conservative pre-normalization split for a clustered cell's raw text: only
// splits on a '+' that looks like a real parallel-session separator (real
// production timetable data in this codebase already uses "+" to join
// grouped multi-batch lab cells, e.g. "DS-AI-A2 (VJM) + WEB DEV.-AI-C2
// (MKP)"). Requires 2-4 fragments, each with a real minimum of readable
// text, and refuses to partially split -- an ambiguous or over-long split
// falls back to the original single-string behavior unchanged, leaving the
// caller to flag it uncertain instead.
function splitMultiSessionCellText(rawText) {
  if (!rawText || typeof rawText !== 'string') return { fragments: [rawText || ''], wasSplit: false };
  if (rawText.indexOf('+') === -1) return { fragments: [rawText], wasSplit: false };

  const MAX_FRAGMENTS = 4;
  const MIN_FRAGMENT_CHARS = 3;

  const trimmed = rawText.split(/\s*\+\s*/).map(p => p.trim());

  if (trimmed.length < 2 || trimmed.length > MAX_FRAGMENTS) {
    return { fragments: [rawText], wasSplit: false };
  }
  if (trimmed.some(f => f.replace(/[^a-zA-Z0-9]/g, '').length < MIN_FRAGMENT_CHARS)) {
    return { fragments: [rawText], wasSplit: false };
  }
  return { fragments: trimmed, wasSplit: true };
}

// Fallback split for a clustered cell with NO literal '+' separator. Real
// timetable data can show two distinct parallel sessions stacked as two
// physical lines within one cell with no connecting character at all --
// but splitting on line count alone is unsafe, since a single subject's
// own label commonly wraps across two lines too. This only splits when
// each line, run independently through the exact same subject-matching
// used everywhere else in this file, resolves to its own confident
// (non-residue) canonical subject, and the two resolved subjects differ.
// Any weaker signal declines the split and returns wasSplit:false, the
// same refuse-if-ambiguous behavior as splitMultiSessionCellText's '+'
// path. Callers must flag a resulting split uncertain -- unlike an
// explicit '+' separator, this is inferred from ambiguous input.
function trySplitByIndependentLines(clusterWords, existingSubjects) {
  if (!clusterWords || clusterWords.length === 0) return { fragments: null, wasSplit: false };

  const lines = groupWordsIntoLines(clusterWords);
  // Originally capped at exactly 2 lines; generalized to up to 4 after real
  // evidence showed a genuinely-independent 3-subject stacked cell (three
  // distinct classes crammed into one merged multi-hour cell) on a real
  // photo. Capped at 4 to keep this a targeted heuristic, not an open-ended
  // one -- more stacked lines than that is far more likely to be OCR line
  // fragmentation noise than a real 4+-subject cell.
  if (lines.length < 2 || lines.length > 4) return { fragments: null, wasSplit: false };

  const lineTexts = lines.map(line =>
    [...line].sort((a, b) => a.bbox.x0 - b.bbox.x0).map(w => w.text).join(' ').trim()
  );
  if (lineTexts.some(t => t.replace(/[^a-zA-Z0-9]/g, '').length < 3)) {
    return { fragments: null, wasSplit: false };
  }

  const norms = lineTexts.map(t => normalizeScannedSubject(t, existingSubjects));
  // 'General Subject' is normalizeSubjectIdentity's own explicit fallback
  // sentinel for "nothing meaningful resolved" (e.g. a line that's entirely
  // a teacher name, like "Prof. Rao") -- it must never count as a real,
  // confidently-distinct subject, or a lone teacher-name line would look
  // like a second session and trigger a false split.
  const allConfident = norms.every(n => n.canonicalName && n.canonicalName !== 'General Subject' && !looksLikeUnresolvedCodeResidue(n.canonicalName));
  const uniqueNames = new Set(norms.map(n => n.canonicalName.toLowerCase()));
  const allDistinct = allConfident && uniqueNames.size === norms.length;

  if (!allConfident || !allDistinct) return { fragments: null, wasSplit: false };
  return { fragments: lineTexts, wasSplit: true };
}

// A canonical name that never resolved past raw codes/branch-qualifiers
// (e.g. an unresolved "DS-AI", or a bare "AI") is a real, observed failure
// mode found against this codebase's own reference timetable data ("AI"
// aliases to the real subject "Artificial Intelligence" in
// CANONICAL_SUBJECT_MAP, but also appears as a branch qualifier inside
// codes like "DS-AI-A2") -- flag it for review instead of silently trusting
// a guess either way.
function looksLikeUnresolvedCodeResidue(canonicalName) {
  if (!canonicalName) return true;
  const trimmed = canonicalName.trim();
  return /^[A-Z0-9]+([\s-]+[A-Z0-9]+)*$/.test(trimmed);
}

// True when two words' vertical centers are close enough to plausibly be on
// the same physical text line -- scaled to each word's own bbox height
// rather than a fixed pixel guess. Guards detectDayAndTimeTokens's
// pairText/tripText lookahead against fusing the trailing word of one
// header line with the leading word of the NEXT line into a bogus token
// (real risk on a tightly-packed multi-row header, e.g. a period's start
// time on one line and its end time directly below it -- Tesseract's word
// array need not be grouped by line, so words[i+1] is not guaranteed to be
// on the same line as words[i]).
function wordsOnSameLine(a, b) {
  const heightA = (a.bbox?.y1 ?? a.cy) - (a.bbox?.y0 ?? a.cy);
  const heightB = (b.bbox?.y1 ?? b.cy) - (b.bbox?.y0 ?? b.cy);
  const tolerance = Math.max(8, Math.max(heightA, heightB) * 0.7);
  return Math.abs(a.cy - b.cy) < tolerance;
}

// ── OCR Header-Band Robustness Helpers (Stage A) ─────────────────
// Pure extraction of the day/time-token detection loop that
// reconstructTimetable2DGrid already used inline. Identical behavior --
// operates on whatever already-mapped `words` array the caller passes in,
// so reference-equality against that same array (used later for
// headerWordSet exclusion) is preserved when called from
// reconstructTimetable2DGrid itself.
function detectDayAndTimeTokens(words) {
  const dayTokens = [];
  const timeTokens = [];

  for (let i = 0; i < words.length; i++) {
    const w = words[i];
    const cleanWord = w.text.toLowerCase().replace(/[^a-z]/g, '');
    const stdDay = standardizeTimetableDay(cleanWord);
    if (stdDay && (cleanWord.length >= 3 || ['mon','tue','wed','thu','fri','sat'].includes(cleanWord))) {
      dayTokens.push({ word: w, stdDay, cx: w.cx, cy: w.cy });
      continue;
    }

    // Check single word or multi-word window for time range
    const timeWin1 = normalizeTimetableTime(w.text);
    if (timeWin1.isValid) {
      // A number that's already valid alone (e.g. "10:00") still commonly
      // has its own trailing "AM"/"PM" as a SEPARATE OCR word right after
      // it. If left dangling here, that bare meridiem word would fall
      // through to the NEXT loop iteration and could wrongly pair forward
      // with an unrelated neighboring column's number instead (real risk on
      // a tightly-packed multi-column header row: "10:00" "AM" "11:00" "AM"
      // side by side, where "AM" belongs to "10:00", not to "11:00").
      // Consume it now as this token's own meridiem suffix whenever it's
      // genuinely just "am"/"pm" on the same line, so nothing is left for
      // a later column to accidentally absorb.
      let token = { words: [w], timeNorm: timeWin1, cx: w.cx, cy: w.cy };
      if (i < words.length - 1 && wordsOnSameLine(w, words[i+1]) && /^(am|pm)$/i.test(words[i+1].text.trim())) {
        const paired = normalizeTimetableTime(`${w.text} ${words[i+1].text}`);
        if (paired.isValid) {
          token = {
            words: [w, words[i+1]],
            timeNorm: paired,
            cx: (w.cx + words[i+1].cx) / 2,
            cy: (w.cy + words[i+1].cy) / 2
          };
          i++;
        }
      }
      timeTokens.push(token);
    } else if (i < words.length - 1 && wordsOnSameLine(w, words[i+1])) {
      const pairText = `${w.text} ${words[i+1].text}`;
      const timeWin2 = normalizeTimetableTime(pairText);
      if (timeWin2.isValid) {
        const cx = (w.cx + words[i+1].cx) / 2;
        const cy = (w.cy + words[i+1].cy) / 2;
        timeTokens.push({ words: [w, words[i+1]], timeNorm: timeWin2, cx, cy });
        i++;
      } else if (i < words.length - 2 && wordsOnSameLine(w, words[i+2])) {
        const tripText = `${w.text} ${words[i+1].text} ${words[i+2].text}`;
        const timeWin3 = normalizeTimetableTime(tripText);
        if (timeWin3.isValid) {
          const cx = (w.cx + words[i+2].cx) / 2;
          const cy = (w.cy + words[i+2].cy) / 2;
          timeTokens.push({ words: [w, words[i+1], words[i+2]], timeNorm: timeWin3, cx, cy });
          i += 2;
        }
      }
    }
  }

  return { dayTokens, timeTokens };
}

// Real printed timetables commonly split a single period's start and end
// time across two separate physical header rows/lines instead of one
// "10:00 - 11:00" range on a single line (real evidence: an MGM University-
// style grid printing "10:00 AM" then "11:00 AM" as two stacked rows under
// the same period-number column). detectDayAndTimeTokens's single-timestamp
// branch treats EACH of those independently, synthesizing its own
// default-duration end time for both -- so a 6-period timetable like that
// produces ~12 bogus, overlapping "columns" instead of 6 real ones, which
// then corrupts every downstream cell-to-time-slot mapping.
//
// This merges pairs of such not-yet-a-real-range tokens (isRangeMatch ===
// false) that sit in the same column/row of the header (close together on
// the axis perpendicular to `primaryAxis`) but on two different header
// lines (spread apart along `primaryAxis`) into one token carrying the
// EARLIER one's start time and the LATER one's start time as the real end
// -- not either token's own synthesized default. Already-valid range
// tokens (isRangeMatch === true, e.g. a clean single-line "10:00 - 11:00")
// are never touched. `primaryAxis` is 'y' for Layout A (times spread
// horizontally as columns, so a split pair is stacked vertically) and 'x'
// for Layout B (times spread vertically as rows, so a split pair sits
// side-by-side horizontally).
function mergeSplitHeaderTimeTokens(timeTokens, primaryAxis) {
  if (!timeTokens || timeTokens.length < 2) return timeTokens || [];

  const primaryOf = (t) => primaryAxis === 'y' ? t.cy : t.cx;
  const crossOf = (t) => primaryAxis === 'y' ? t.cx : t.cy;
  const tokenExtent = (t) => {
    const vals = t.words.flatMap(w => primaryAxis === 'y' ? [w.bbox.y0, w.bbox.y1] : [w.bbox.x0, w.bbox.x1]);
    return Math.max(...vals) - Math.min(...vals);
  };

  const candidates = timeTokens.filter(t => t.timeNorm && t.timeNorm.isRangeMatch === false);
  if (candidates.length < 2) return timeTokens;

  const medianExtent = candidates
    .map(tokenExtent)
    .sort((a, b) => a - b)[Math.floor(candidates.length / 2)] || 20;

  const used = new Set();
  const merged = [];

  for (let i = 0; i < timeTokens.length; i++) {
    if (used.has(i)) continue;
    const a = timeTokens[i];
    if (!a.timeNorm || a.timeNorm.isRangeMatch !== false) { merged.push(a); continue; }

    let bestJ = -1, bestPrimaryGap = Infinity;
    for (let j = 0; j < timeTokens.length; j++) {
      if (j === i || used.has(j)) continue;
      const b = timeTokens[j];
      if (!b.timeNorm || b.timeNorm.isRangeMatch !== false) continue;
      const crossGap = Math.abs(crossOf(a) - crossOf(b));
      const primaryGap = Math.abs(primaryOf(a) - primaryOf(b));
      // Same column/row (tight cross-axis alignment), different header
      // line (a real but small gap along the primary axis) -- both scaled
      // to this header's own text size rather than a fixed pixel guess.
      if (crossGap < medianExtent * 1.5 && primaryGap > 0 && primaryGap < medianExtent * 4) {
        if (primaryGap < bestPrimaryGap) { bestPrimaryGap = primaryGap; bestJ = j; }
      }
    }

    if (bestJ !== -1) {
      const b = timeTokens[bestJ];
      const [earlier, later] = primaryOf(a) <= primaryOf(b) ? [a, b] : [b, a];
      merged.push({
        words: [...earlier.words, ...later.words],
        timeNorm: { time: earlier.timeNorm.time, end: later.timeNorm.time, isValid: true, isRangeMatch: true },
        cx: (earlier.cx + later.cx) / 2,
        cy: (earlier.cy + later.cy) / 2
      });
      used.add(i);
      used.add(bestJ);
    } else {
      merged.push(a);
      used.add(i);
    }
  }

  return merged;
}

// Crops the header band (day/time label row) out of the already-
// preprocessed image, using the topmost detected day token as the lower
// bound, upscales it, and runs one additional, isolated OCR pass over
// just that crop with PSM 6 (uniform block) -- restoring the worker's
// default PSM afterward no matter what happens. Returns recovered word
// entries (raw Tesseract shape) remapped into full-image coordinates, for
// the caller to merge onto the first pass's word list. Does not touch or
// depend on reconstructTimetable2DGrid in any way.
async function reOcrHeaderBandForTimeTokens(preprocessedDataUrl, worker, dayTokens) {
  if (!dayTokens || dayTokens.length === 0) return [];

  const topmostY0 = Math.min(...dayTokens.map(d => d.word.bbox.y0 ?? d.word.bbox?.y0 ?? Infinity));
  if (!isFinite(topmostY0)) return [];

  const cropSlackPx = 6;
  const cropBottomY = Math.round(topmostY0 + cropSlackPx);
  if (cropBottomY < 20) return [];

  const img = await new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("Failed to load preprocessed image for header-band re-OCR"));
    image.src = preprocessedDataUrl;
  });

  const clampedBottom = Math.min(img.height, cropBottomY);
  const scale = 3;
  const canvas = document.createElement('canvas');
  canvas.width = img.width * scale;
  canvas.height = clampedBottom * scale;
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, 0, 0, img.width, clampedBottom, 0, 0, canvas.width, canvas.height);
  const cropDataUrl = canvas.toDataURL('image/png', 0.92);
  canvas.width = 1;
  canvas.height = 1;

  let cropResult;
  try {
    await worker.setParameters({ tessedit_pageseg_mode: '6' });
    cropResult = await worker.recognize(cropDataUrl);
  } finally {
    // Always restore the default segmentation mode so nothing leaks into
    // later scans, even if the crop recognize() call above threw.
    // Tesseract.js's own default is '6' (SINGLE_BLOCK), not native
    // Tesseract's '3' -- verified: an untouched worker's output is
    // byte-identical to PSM 6 on the test-kit scans. Restoring '3' left the
    // shared, cached worker in a different, worse mode for every later scan
    // in the session (re-scans, attendance scans): on the SY-AIDS scan PSM 3
    // found 4 time labels vs 12 at PSM 6.
    await worker.setParameters({ tessedit_pageseg_mode: '6' });
  }

  const cropWords = mapRawOcrWordsForDetection(cropResult?.data?.words);
  const { timeTokens: cropTimeTokens } = detectDayAndTimeTokens(cropWords);

  // Re-express each recovered token as ONE clean, self-contained range
  // string (e.g. "10:00 - 11:00"), not its raw constituent word(s). This
  // matters: detectDayAndTimeTokens's windowing checks a word's own text
  // first and only looks ahead at neighbors if that fails. A clean,
  // already-valid single token always matches on that first check and
  // never triggers a lookahead into whatever real word ends up next to
  // it once merged -- so it can't get accidentally absorbed into (or
  // accidentally absorb) unrelated neighboring content the way raw,
  // fragment-level words could.
  const recovered = [];
  cropTimeTokens.forEach(t => {
    const x0 = Math.min(...t.words.map(cw => cw.bbox.x0)) / scale;
    const y0 = Math.min(...t.words.map(cw => cw.bbox.y0)) / scale;
    const x1 = Math.max(...t.words.map(cw => cw.bbox.x1)) / scale;
    const y1 = Math.max(...t.words.map(cw => cw.bbox.y1)) / scale;
    const avgConf = t.words.reduce((sum, cw) => sum + cw.conf, 0) / t.words.length;
    recovered.push({
      text: `${t.timeNorm.time} - ${t.timeNorm.end}`,
      bbox: { x0, y0, x1, y1 },
      confidence: avgConf
    });
  });
  return recovered;
}

// True when a word's own center point falls inside a region's bbox --
// used to remove exactly the original (low-confidence) words a targeted
// cell re-OCR is about to replace, without relying on object identity
// (the reconstructor maps OCR words into its own new objects, so
// reference equality against the raw ocrResult.data.words array doesn't
// hold).
function isBboxInsideRegion(wordBbox, regionBbox) {
  if (!wordBbox || !regionBbox) return false;
  const cx = (wordBbox.x0 + wordBbox.x1) / 2;
  const cy = (wordBbox.y0 + wordBbox.y1) / 2;
  return cx >= regionBbox.x0 && cx <= regionBbox.x1 && cy >= regionBbox.y0 && cy <= regionBbox.y1;
}

// Generic targeted re-OCR of an arbitrary, already-known cell region.
// Unlike a naive whole-row or whole-line crop, the region here always
// comes from the real 2D grid clustering itself (reconstructTimetable2DGrid's
// own cluster.bbox), so it's already properly bounded to ONE cell and
// never spans multiple side-by-side columns -- empirically, cropping
// across column borders badly confuses OCR (border strokes read as
// garbage text, columns' text interleaved), while a single cell-sized
// crop upscaled 2x with PSM 6 (uniform block) reliably recovers dense,
// multi-line body text that a whole-image single pass garbles. Always
// restores the worker's default PSM afterward even if recognize() itself
// throws. Returns recovered words remapped into full-image coordinates.
async function reOcrCellRegion(preprocessedDataUrl, worker, bboxFullImage) {
  const PAD = 6;
  const SCALE = 2;

  const img = await new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("Failed to load preprocessed image for cell re-OCR"));
    image.src = preprocessedDataUrl;
  });

  const x0 = Math.max(0, Math.floor(bboxFullImage.x0 - PAD));
  const y0 = Math.max(0, Math.floor(bboxFullImage.y0 - PAD));
  const x1 = Math.min(img.width, Math.ceil(bboxFullImage.x1 + PAD));
  const y1 = Math.min(img.height, Math.ceil(bboxFullImage.y1 + PAD));
  const cropW = x1 - x0;
  const cropH = y1 - y0;
  if (cropW < 10 || cropH < 10) return [];

  const canvas = document.createElement('canvas');
  canvas.width = cropW * SCALE;
  canvas.height = cropH * SCALE;
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, x0, y0, cropW, cropH, 0, 0, canvas.width, canvas.height);
  const cropDataUrl = canvas.toDataURL('image/png', 0.92);
  canvas.width = 1;
  canvas.height = 1;

  let cropResult;
  try {
    await worker.setParameters({ tessedit_pageseg_mode: '6' });
    cropResult = await worker.recognize(cropDataUrl);
  } finally {
    // Always restore the default segmentation mode so nothing leaks into
    // later scans, even if the crop recognize() call above threw.
    // Tesseract.js's own default is '6' (SINGLE_BLOCK), not native
    // Tesseract's '3' -- verified: an untouched worker's output is
    // byte-identical to PSM 6 on the test-kit scans. Restoring '3' left the
    // shared, cached worker in a different, worse mode for every later scan
    // in the session (re-scans, attendance scans): on the SY-AIDS scan PSM 3
    // found 4 time labels vs 12 at PSM 6.
    await worker.setParameters({ tessedit_pageseg_mode: '6' });
  }

  return (cropResult?.data?.words || [])
    .map(w => ({
      text: w.text,
      bbox: {
        x0: (w.bbox.x0 / SCALE) + x0,
        y0: (w.bbox.y0 / SCALE) + y0,
        x1: (w.bbox.x1 / SCALE) + x0,
        y1: (w.bbox.y1 / SCALE) + y0
      },
      confidence: w.confidence
    }))
    .filter(w => (w.text || '').trim().length > 0);
}

// A real printed timetable sometimes has one cell visually merged across
// two (or more) consecutive period columns -- e.g. a single "Community
// Engagement" block spanning periods 3 and 4 with no divider inside it.
// When that merged cell's text is unusually dense (several batch codes and
// a teacher code crammed together), the column-splitting heuristics above
// can occasionally cut it into two side-by-side clusters instead of
// recognizing it as one span, and each half independently resolves through
// the SAME normalization step -- so a single real class can come out as
// two adjacent rows that agree on subject/teacher/room/batches but each
// only cover one period. This collapses exactly that shape back into one
// row per day, spanning the full contiguous time range, rather than
// leaving a real class duplicated across periods. It never touches rows
// that differ in subject, teacher, room, type, or batches -- including two
// genuinely separate classes that happen to share a subject name but have
// a different teacher/room -- so it only ever removes a duplicate, never a
// real distinct class.
// A lab (by type or name, never by length) also joins when a half is only
// missing its teacher or room: the detail is filled in and the row is marked
// to check in the review. If two first halves could fit, nothing is guessed.
function mergeAdjacentDuplicatePeriods(schedule) {
  if (!schedule || schedule.length < 2) return schedule || [];

  const norm = s => (s || '').trim().toLowerCase();
  const batchKey = item => (item.batches || []).slice().sort().join(',');
  const isLab = item => item.type === 'lab' || /\b(labs?|laborator(y|ies)|practicals?)\b/i.test(item.subject || '');
  const sameClass = (a, b) => norm(a.subject) === norm(b.subject) && batchKey(a) === batchKey(b);
  const sameCell = (a, b) => sameClass(a, b) && norm(a.teacher) === norm(b.teacher) && norm(a.room) === norm(b.room)
    && (a.type || 'lecture') === (b.type || 'lecture');
  const agree = (x, y) => !norm(x) || !norm(y) || norm(x) === norm(y);
  const bothPieces = (a, b) => ({ x0: Math.min(a.x0, b.x0), y0: Math.min(a.y0, b.y0), x1: Math.max(a.x1, b.x1), y1: Math.max(a.y1, b.y1) });
  const sameLab = (a, b) => sameClass(a, b) && isLab(a) && isLab(b) && agree(a.teacher, b.teacher) && agree(a.room, b.room);

  const dayOrder = [];
  const byDay = new Map();
  schedule.forEach(item => {
    if (!byDay.has(item.day)) { byDay.set(item.day, []); dayOrder.push(item.day); }
    byDay.get(item.day).push(item);
  });

  const merged = [];
  dayOrder.forEach(day => {
    const items = byDay.get(day).slice().sort((a, b) => timeToMinutes(a.time) - timeToMinutes(b.time));
    // Each row is compared with every class ending as it starts, not just the
    // row before it: two groups' labs at the same time sit between each other.
    const rows = [];
    items.forEach(item => {
      const before = rows.map((r, i) => i).filter(i => rows[i].end === item.time);
      let at = before.find(i => sameCell(rows[i], item));
      const exact = at !== undefined;
      if (!exact) {
        const labs = before.filter(i => sameLab(rows[i], item));
        if (labs.length === 1) at = labs[0];
      }
      if (at === undefined) { rows.push(item); return; }
      const curr = rows[at];
      rows[at] = {
        ...curr,
        ...(exact ? {} : { teacher: curr.teacher || item.teacher, room: curr.room || item.room, type: 'lab' }),
        end: item.end,
        endSlot: item.endSlot !== undefined ? item.endSlot : curr.endSlot,
        isUncertain: !!(curr.isUncertain || item.isUncertain || !exact),
        subjectInferred: !!(curr.subjectInferred || item.subjectInferred),
        ...(curr.filled || item.filled ? { filled: true } : {}),
        ...(curr.photo || item.photo ? { photo: bothPieces(curr.photo || item.photo, item.photo || curr.photo) } : {})
      };
    });
    merged.push(...rows);
  });
  return merged;
}

// ── Table-Aware 2D Grid Reconstructor ────────────────────────────
function reconstructTimetable2DGrid(ocrData, existingSubjects = [], facultyLegend = {}, subjectLegend = {}) {
  if (!ocrData || !ocrData.words || ocrData.words.length === 0) {
    return { schedule: [], confidence: 0, ambiguous: true };
  }

  let words = ocrData.words.map(w => ({
    text: (w.text || '').trim(),
    bbox: w.bbox || { x0: 0, y0: 0, x1: 0, y1: 0 },
    conf: w.confidence || 0,
    cx: ((w.bbox?.x0 || 0) + (w.bbox?.x1 || 0)) / 2,
    cy: ((w.bbox?.y0 || 0) + (w.bbox?.y1 || 0)) / 2
  })).filter(w => w.text.length > 0);

  // Guard against footer/legend-table content (e.g. a "Subject /
  // Abbrivation / Lab / Hall No." or "Name of the faculty" key printed
  // below the grid) bleeding into whichever day happens to sit physically
  // last. Real evidence: on a compact layout, such a table can sit close
  // enough beneath the grid that its header row falls inside the last
  // day's otherwise-unbounded lower band (which only extends a fixed
  // +70px past that day's own row), fabricating a "row" out of words that
  // are actually legend/footer text. This only ever removes words when at
  // least one distinctive legend-header marker is legible in the OCR
  // output, and never touches anything above it.
  const LEGEND_BOUNDARY_MARKERS = ['abbrivat', 'abbreviat', 'facultyname', 'subjectname', 'nameofthefacult', 'nameoffacult'];
  let legendBoundaryY = Infinity;
  words.forEach(w => {
    const cleanW = w.text.toLowerCase().replace(/[^a-z]/g, '');
    if (cleanW.length >= 6 && LEGEND_BOUNDARY_MARKERS.some(m => cleanW.includes(m))) {
      legendBoundaryY = Math.min(legendBoundaryY, w.bbox.y0);
    }
  });
  // Also catch the marker when it's spread across separate words on one
  // line (e.g. "Name of the facul[ty]", OCR-truncated on a real photo) --
  // the per-word check above only matches a single fused token, but a
  // less-compact layout OCRs each word of the legend header separately.
  const legendGuardLines = groupWordsIntoLines(words);
  legendGuardLines.forEach(line => {
    const sorted = [...line].sort((a, b) => a.bbox.x0 - b.bbox.x0);
    const cleanWords = sorted.map(w => w.text.toLowerCase().replace(/[^a-z]/g, ''));
    const nameIdx = cleanWords.findIndex((cw, i) => cw === 'name' && cleanWords.slice(i + 1, i + 4).some(w2 => w2.length >= 4 && w2.startsWith('facu')));
    if (nameIdx !== -1) {
      legendBoundaryY = Math.min(legendBoundaryY, sorted[nameIdx].bbox.y0);
    }
  });
  if (isFinite(legendBoundaryY)) {
    words = words.filter(w => w.cy < legendBoundaryY);
  }

  // 1. Identify Day Tokens and Time Tokens with coordinates
  const tokenDetection = detectDayAndTimeTokens(words);
  let { timeTokens } = tokenDetection;

  // De-duplicate and confidence-gate day tokens before anything below uses
  // them. detectDayAndTimeTokens matches ANY word in the whole photo that
  // reads as a day abbreviation, with no requirement that it actually sits
  // in the header row/column -- so a garbled body-cell word (a room code,
  // a teacher's initials, anything OCR misreads as e.g. "Tue" under
  // real-world lighting/glare/skew) is indistinguishable from a genuine
  // header label at this point. Left unfiltered, that spurious extra token
  // gets its own day-band interval below and either splits a real day's
  // row/column in two or pulls a neighboring day's content under the wrong
  // label -- this is the "Tuesday shows Monday's classes plus random other
  // classes" bug. A genuinely printed day header should read with
  // reasonable confidence (40 is the same floor Stage D above already
  // trusts for a recovered day label), and a real timetable prints each
  // day exactly once, so keeping only the single highest-confidence
  // candidate per weekday removes both a stray low-confidence misread and
  // a rarer same-day double-read, without needing to know the grid's
  // orientation yet.
  const bestDayTokenByDay = new Map();
  tokenDetection.dayTokens.forEach(t => {
    if ((t.word.conf || 0) <= 40) return;
    const existing = bestDayTokenByDay.get(t.stdDay);
    if (!existing || (t.word.conf || 0) > (existing.word.conf || 0)) {
      bestDayTokenByDay.set(t.stdDay, t);
    }
  });
  const dayTokens = Array.from(bestDayTokenByDay.values());

  // 2. Detect Orientation:
  // Layout A: Rows = Days (stacked vertically), Columns = Times (spread horizontally)
  // Layout B: Rows = Times (stacked vertically), Columns = Days (spread horizontally)
  const dayXSpread = dayTokens.length > 1 ? Math.max(...dayTokens.map(d => d.cx)) - Math.min(...dayTokens.map(d => d.cx)) : 0;
  const dayYSpread = dayTokens.length > 1 ? Math.max(...dayTokens.map(d => d.cy)) - Math.min(...dayTokens.map(d => d.cy)) : 0;
  const timeXSpread = timeTokens.length > 1 ? Math.max(...timeTokens.map(t => t.cx)) - Math.min(...timeTokens.map(t => t.cx)) : 0;
  const timeYSpread = timeTokens.length > 1 ? Math.max(...timeTokens.map(t => t.cy)) - Math.min(...timeTokens.map(t => t.cy)) : 0;

  let isLayoutA = true;
  let isLayoutB = false;

  if (dayXSpread > dayYSpread * 1.5 && timeYSpread >= timeXSpread) {
    isLayoutA = false;
    isLayoutB = true;
  } else if (dayYSpread >= dayXSpread) {
    isLayoutA = true;
    isLayoutB = false;
  }

  const schedule = [];
  const lowConfidenceClusters = [];
  // Below this average per-cluster OCR confidence, a cell is more likely
  // garbled than genuinely simple -- flagged for a later targeted re-OCR
  // retry (see reOcrCellRegion / extractTimetableFromImage) rather than
  // silently trusted or silently dropped.
  const CELL_RETRY_CONFIDENCE_THRESHOLD = 55;

  if (isLayoutA && dayTokens.length >= 1 && timeTokens.length >= 1) {
    // Layout A: Days are row headers along left, Times are column headers along top
    dayTokens.sort((a, b) => a.cy - b.cy);
    timeTokens = mergeSplitHeaderTimeTokens(timeTokens, 'y');
    timeTokens.sort((a, b) => a.cx - b.cx);

    const dayIntervals = [];
    for (let i = 0; i < dayTokens.length; i++) {
      const curr = dayTokens[i];
      const prevY = i > 0 ? (dayTokens[i - 1].cy + curr.cy) / 2 : curr.cy - 40;
      const nextY = i < dayTokens.length - 1 ? (curr.cy + dayTokens[i + 1].cy) / 2 : curr.cy + 70;
      dayIntervals.push({ day: curr.stdDay, minY: prevY, maxY: nextY });
    }

    const timeIntervals = [];
    for (let i = 0; i < timeTokens.length; i++) {
      const curr = timeTokens[i];
      const prevX = i > 0 ? (timeTokens[i - 1].cx + curr.cx) / 2 : curr.cx - 60;
      const nextX = i < timeTokens.length - 1 ? (curr.cx + timeTokens[i + 1].cx) / 2 : curr.cx + 90;
      timeIntervals.push({ timeNorm: curr.timeNorm, minX: prevX, maxX: nextX });
    }

    const headerWordSet = new Set([...dayTokens.map(d => d.word), ...timeTokens.flatMap(t => t.words)]);

    // Narrowest column width sizes the horizontal gap threshold that
    // separates genuinely distinct side-by-side cells from a single
    // label's own word spacing -- scales with the actual scanned table
    // instead of a fixed pixel guess. Uses the MINIMUM (not median/average)
    // column width deliberately: a real timetable's Recess columns make
    // period-to-period spacing uneven across one header row (adjacent
    // periods sit close together; a period separated from its neighbor by
    // a Recess column sits much farther apart), so a median/average width
    // gets pulled up by those wider Recess-adjacent gaps and ends up too
    // generous for the genuinely-adjacent, no-recess-between-them columns
    // -- letting two short, centered labels like "DEMP" and "DS" in
    // neighboring narrow columns wrongly merge into one cell.
    const colWidthsA = timeIntervals.map(t => t.maxX - t.minX).filter(w => w > 0);
    const narrowestColWidthA = colWidthsA.length ? Math.min(...colWidthsA) : 80;
    const xGapThresholdA = Math.max(18, narrowestColWidthA * 0.55);

    dayIntervals.forEach(dInt => {
      const dayBandWords = words.filter(w => {
        if (headerWordSet.has(w)) return false;
        return w.cy >= dInt.minY && w.cy < dInt.maxY;
      });
      if (dayBandWords.length === 0) return;

      // 1. Group into physical text lines (orientation-independent).
      const linesA = groupWordsIntoLines(dayBandWords);
      // 2. Split each line into horizontal segments on a real gap.
      const segmentsA = linesA.flatMap(line => splitLineByXGap(line, xGapThresholdA));
      // 3. Merge segments across lines into full cell clusters when their
      //    X-ranges substantially overlap.
      const clustersA = mergeSegmentsByAxisOverlap(segmentsA, 'x', 0.4);

      clustersA.forEach(cluster => {
        const cellWords = [...cluster.words].sort((a, b) => a.bbox.y0 === b.bbox.y0 ? a.bbox.x0 - b.bbox.x0 : a.bbox.y0 - b.bbox.y0);
        const cellRaw = cellWords.map(w => w.text).join(' ');
        if (cellRaw.length < 2 || /^(break|lunch|recess|tea|interval)$/i.test(cellRaw.trim())) return;

        const avgConfA = cellWords.reduce((sum, w) => sum + w.conf, 0) / cellWords.length;
        if (avgConfA < CELL_RETRY_CONFIDENCE_THRESHOLD) {
          lowConfidenceClusters.push({ day: dInt.day, bbox: cluster.bbox });
        }

        const span = computeIntervalSpan(cluster.bbox, timeIntervals, 'x', 0.35);
        if (!span) return;

        const { fragments: plusFragments, wasSplit: plusWasSplit } = splitMultiSessionCellText(cellRaw);
        let fragments = plusFragments;
        let lineSplitFallback = false;
        if (!plusWasSplit && !cellRaw.includes('+')) {
          const lineSplit = trySplitByIndependentLines(cluster.words, existingSubjects);
          if (lineSplit.wasSplit) {
            fragments = lineSplit.fragments;
            lineSplitFallback = true;
          }
        }
        const guardrailDeclinedSplit = cellRaw.includes('+') && !plusWasSplit;

        fragments.forEach(fragmentText => {
          const norm = normalizeScannedSubject(fragmentText, existingSubjects, null, facultyLegend, subjectLegend);
          if (!norm.canonicalName || TIMETABLE_JUNK_TOKENS.has(norm.canonicalName.toLowerCase())) return;

          const isUncertainRow = !norm.canonicalName
            || span.borderline
            || guardrailDeclinedSplit
            || lineSplitFallback
            || looksLikeUnresolvedCodeResidue(norm.canonicalName)
            // A fuzzy match means the raw OCR text didn't cleanly resolve to
            // any known subject and normalizeSubjectIdentity substituted the
            // closest EXISTING subject name it could find instead -- a real
            // college timetable's dense, multi-batch cells (e.g. "Community
            // Engagement- AI-A2,B2,C2,D2(SDJ)") are exactly the kind of text
            // that garbles under real-world OCR, and a garbled fragment can
            // land closest to a totally unrelated existing subject. That
            // guess was previously trusted at the same confidence as a clean
            // exact match, so a wrong substitution could sail straight into
            // the saved timetable unflagged. Now it's always surfaced in the
            // preview modal for the student to confirm or fix before saving.
            || !!norm.fuzzyMatchApplied;

          schedule.push({
            day: dInt.day,
            time: span.startInterval.timeNorm.time,
            end: span.endInterval.timeNorm.end,
            startSlot: span.startIdx,
            endSlot: span.endIdx,
            durationInSlots: span.durationInSlots,
            subject: norm.canonicalName,
            // Raw cell text, for the review's joined-name check only; the review never saves it.
            scanText: fragmentText,
            photo: cluster.bbox,
            code: norm.canonicalCode,
            room: norm.room,
            teacher: norm.teacher,
            type: norm.classType,
            batches: norm.batches,
            isUncertain: isUncertainRow,
            subjectInferred: !!(norm.resolvedFromScanLegend || norm.digitConfusionCorrected)
          });
        });
      });
    });
  } else if (isLayoutB && dayTokens.length >= 1 && timeTokens.length >= 1) {
    // Layout B: Days are column headers along top, Times are row headers along left
    dayTokens.sort((a, b) => a.cx - b.cx);
    timeTokens = mergeSplitHeaderTimeTokens(timeTokens, 'x');
    timeTokens.sort((a, b) => a.cy - b.cy);

    const dayIntervals = [];
    for (let i = 0; i < dayTokens.length; i++) {
      const curr = dayTokens[i];
      const prevX = i > 0 ? (dayTokens[i - 1].cx + curr.cx) / 2 : curr.cx - 60;
      const nextX = i < dayTokens.length - 1 ? (curr.cx + dayTokens[i + 1].cx) / 2 : curr.cx + 90;
      dayIntervals.push({ day: curr.stdDay, minX: prevX, maxX: nextX });
    }

    const timeIntervals = [];
    for (let i = 0; i < timeTokens.length; i++) {
      const curr = timeTokens[i];
      const prevY = i > 0 ? (timeTokens[i - 1].cy + curr.cy) / 2 : curr.cy - 40;
      const nextY = i < timeTokens.length - 1 ? (curr.cy + timeTokens[i + 1].cy) / 2 : curr.cy + 70;
      timeIntervals.push({ timeNorm: curr.timeNorm, minY: prevY, maxY: nextY });
    }

    const headerWordSet = new Set([...dayTokens.map(d => d.word), ...timeTokens.flatMap(t => t.words)]);

    // Narrowest row height sizes the vertical gap threshold that separates
    // genuinely distinct stacked cells from one session's own stacked
    // subject/teacher/room lines. Uses the MINIMUM (not median) row height
    // for the same reason as Layout A's xGapThresholdA above: a Recess row
    // makes period-to-period spacing uneven, so a median gets pulled up by
    // the wider Recess-adjacent gaps and becomes too generous for
    // genuinely-adjacent rows.
    const rowHeightsB = timeIntervals.map(t => t.maxY - t.minY).filter(h => h > 0);
    const narrowestRowHeightB = rowHeightsB.length ? Math.min(...rowHeightsB) : 60;
    const yGapThresholdB = Math.max(14, narrowestRowHeightB * 0.5);

    dayIntervals.forEach(dInt => {
      const dayBandWords = words.filter(w => {
        if (headerWordSet.has(w)) return false;
        return w.cx >= dInt.minX && w.cx < dInt.maxX;
      });
      if (dayBandWords.length === 0) return;

      // Physical text lines (same orientation-independent grouping as
      // Layout A above). In this orientation the day-band is already a
      // narrow column, so distinct cells are separated vertically, not
      // horizontally: merge consecutive lines into one cluster when the
      // gap between them is small, start a new cluster otherwise.
      const linesB = groupWordsIntoLines(dayBandWords);
      const clustersB = mergeLinesByYGap(linesB, yGapThresholdB);

      clustersB.forEach(cluster => {
        const cellWords = [...cluster.words].sort((a, b) => a.bbox.y0 === b.bbox.y0 ? a.bbox.x0 - b.bbox.x0 : a.bbox.y0 - b.bbox.y0);
        const cellRaw = cellWords.map(w => w.text).join(' ');
        if (cellRaw.length < 2 || /^(break|lunch|recess|tea|interval)$/i.test(cellRaw.trim())) return;

        const avgConfB = cellWords.reduce((sum, w) => sum + w.conf, 0) / cellWords.length;
        if (avgConfB < CELL_RETRY_CONFIDENCE_THRESHOLD) {
          lowConfidenceClusters.push({ day: dInt.day, bbox: cluster.bbox });
        }

        const span = computeIntervalSpan(cluster.bbox, timeIntervals, 'y', 0.35);
        if (!span) return;

        const { fragments: plusFragments, wasSplit: plusWasSplit } = splitMultiSessionCellText(cellRaw);
        let fragments = plusFragments;
        let lineSplitFallback = false;
        if (!plusWasSplit && !cellRaw.includes('+')) {
          const lineSplit = trySplitByIndependentLines(cluster.words, existingSubjects);
          if (lineSplit.wasSplit) {
            fragments = lineSplit.fragments;
            lineSplitFallback = true;
          }
        }
        const guardrailDeclinedSplit = cellRaw.includes('+') && !plusWasSplit;

        fragments.forEach(fragmentText => {
          const norm = normalizeScannedSubject(fragmentText, existingSubjects, null, facultyLegend, subjectLegend);
          if (!norm.canonicalName || TIMETABLE_JUNK_TOKENS.has(norm.canonicalName.toLowerCase())) return;

          const isUncertainRow = !norm.canonicalName
            || span.borderline
            || guardrailDeclinedSplit
            || lineSplitFallback
            || looksLikeUnresolvedCodeResidue(norm.canonicalName)
            // A fuzzy match means the raw OCR text didn't cleanly resolve to
            // any known subject and normalizeSubjectIdentity substituted the
            // closest EXISTING subject name it could find instead -- a real
            // college timetable's dense, multi-batch cells (e.g. "Community
            // Engagement- AI-A2,B2,C2,D2(SDJ)") are exactly the kind of text
            // that garbles under real-world OCR, and a garbled fragment can
            // land closest to a totally unrelated existing subject. That
            // guess was previously trusted at the same confidence as a clean
            // exact match, so a wrong substitution could sail straight into
            // the saved timetable unflagged. Now it's always surfaced in the
            // preview modal for the student to confirm or fix before saving.
            || !!norm.fuzzyMatchApplied;

          schedule.push({
            day: dInt.day,
            time: span.startInterval.timeNorm.time,
            end: span.endInterval.timeNorm.end,
            startSlot: span.startIdx,
            endSlot: span.endIdx,
            durationInSlots: span.durationInSlots,
            subject: norm.canonicalName,
            // Raw cell text, for the review's joined-name check only; the review never saves it.
            scanText: fragmentText,
            photo: cluster.bbox,
            code: norm.canonicalCode,
            room: norm.room,
            teacher: norm.teacher,
            type: norm.classType,
            batches: norm.batches,
            isUncertain: isUncertainRow,
            subjectInferred: !!(norm.resolvedFromScanLegend || norm.digitConfusionCorrected)
          });
        });
      });
    });
  }

  const dedupedSchedule = mergeAdjacentDuplicatePeriods(schedule);
  const confidence = Math.min(98, 75 + dedupedSchedule.length * 5);
  return { schedule: dedupedSchedule, confidence, ambiguous: dedupedSchedule.length === 0, lowConfidenceClusters };
}

// ── Multi-Strategy Timetable Parser (2D Grid + Geometric Rows + Text Stream) ───
function parseTimetableFromGrid(ocrData, existingSubjects = [], facultyLegend = {}, subjectLegend = {}) {
  if (!ocrData || !ocrData.words || ocrData.words.length === 0) {
    if (ocrData?.text) {
      const textFallback = parseTimetableFromTextStream(ocrData.text, existingSubjects);
      return { schedule: textFallback, confidence: textFallback.length ? 60 : 0, ambiguous: textFallback.length === 0 };
    }
    return { schedule: [], confidence: 0, ambiguous: true };
  }

  // Strategy 1: Table-Aware 2D Grid Reconstructor (Layout A & Layout B)
  try {
    const gridResult = reconstructTimetable2DGrid(ocrData, existingSubjects, facultyLegend, subjectLegend);
    if (gridResult.schedule && gridResult.schedule.length > 0) {
      return gridResult;
    }
  } catch (err) {
    console.warn("[TimetableParser] 2D grid reconstructor error, falling back to visual line clusterer:", err);
  }

  // Strategy 2: Visual Line / Card Clusterer (for list/card-based schedules)
  const words = ocrData.words.map(w => ({
    text: (w.text || '').trim(),
    bbox: w.bbox || { x0: 0, y0: 0, x1: 0, y1: 0 },
    conf: w.confidence || 0,
    cx: ((w.bbox?.x0 || 0) + (w.bbox?.x1 || 0)) / 2,
    cy: ((w.bbox?.y0 || 0) + (w.bbox?.y1 || 0)) / 2
  })).filter(w => w.text.length > 0);

  words.sort((a, b) => a.bbox.y0 - b.bbox.y0);
  const visualLines = [];
  for (const word of words) {
    let added = false;
    for (const line of visualLines) {
      const avgY0 = line.reduce((sum, w) => sum + w.bbox.y0, 0) / line.length;
      const avgY1 = line.reduce((sum, w) => sum + w.bbox.y1, 0) / line.length;
      const wordH = word.bbox.y1 - word.bbox.y0;
      const overlap = Math.max(0, Math.min(word.bbox.y1, avgY1) - Math.max(word.bbox.y0, avgY0));
      if (wordH > 0 && (overlap / wordH) > 0.42) {
        line.push(word);
        added = true;
        break;
      }
    }
    if (!added) visualLines.push([word]);
  }
  visualLines.forEach(l => l.sort((a, b) => a.bbox.x0 - b.bbox.x0));

  const dayNames = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
  const schedule = [];
  let currentDay = '';
  let foundCount = 0;

  for (const line of visualLines) {
    const lineStr = line.map(w => w.text).join(' ');
    const firstWord = (line[0]?.text || '').toLowerCase().replace(/[^a-z]/g, '');
    const matchedDay = dayNames.find(d => firstWord === d || firstWord.startsWith(d) || lineStr.toLowerCase().startsWith(d));

    if (matchedDay) {
      currentDay = standardizeTimetableDay(matchedDay);
    }

    const timeNorm = normalizeTimetableTime(lineStr);
    if (timeNorm.isValid) {
      let lineDay = currentDay;
      if (matchedDay) lineDay = standardizeTimetableDay(matchedDay);
      if (!lineDay) lineDay = 'Mon';

      const cell = cleanupTimetableDomain(lineStr, existingSubjects);
      if (!cell.isOff && cell.subject) {
        schedule.push({
          day: lineDay,
          time: timeNorm.time,
          end: timeNorm.end,
          subject: cell.subject,
          code: cell.code || '',
          room: cell.room || '',
          teacher: cell.teacher || '',
          type: cell.type || 'lecture',
          batches: cell.batches || [],
          isUncertain: cell.isUncertain
        });
        foundCount++;
      }
    }
  }

  // Strategy 3: Text stream linear extractor fallback
  if (schedule.length === 0 && ocrData.text) {
    const streamSchedule = parseTimetableFromTextStream(ocrData.text, existingSubjects);
    if (streamSchedule.length > 0) {
      return {
        schedule: streamSchedule,
        confidence: Math.min(90, 35 + streamSchedule.length * 10),
        ambiguous: false
      };
    }
  }

  const confidence = Math.min(95, 30 + foundCount * 12);
  return {
    schedule,
    confidence,
    ambiguous: schedule.length === 0 || confidence < 40
  };
}

// ── Text-Stream / Linear Schedule Extractor ────────────────────
function parseTimetableFromTextStream(rawText, existingSubjects = []) {
  if (!rawText || typeof rawText !== 'string') return [];
  const lines = rawText.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
  const schedule = [];

  let currentDay = '';
  const dayRegex = /\b(Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Mon|Tue|Wed|Thu|Fri|Sat)\b/i;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const dayMatch = line.match(dayRegex);

    if (dayMatch && (line.length < 25 || /^(?:day|daily|schedule)?\s*[:\-\s]*[A-Za-z]+\s*$/i.test(line))) {
      currentDay = standardizeTimetableDay(dayMatch[1]);
      continue;
    }

    const timeNorm = normalizeTimetableTime(line);
    if (timeNorm.isValid) {
      let lineDay = currentDay;
      if (dayMatch) {
        lineDay = standardizeTimetableDay(dayMatch[1]);
      }
      if (!lineDay) lineDay = 'Mon';

      const cellInfo = cleanupTimetableDomain(line, existingSubjects);
      if (cellInfo.isOff) continue;

      if (cellInfo.subject) {
        schedule.push({
          day: lineDay,
          time: timeNorm.time,
          end: timeNorm.end,
          subject: cellInfo.subject,
          code: cellInfo.code || '',
          room: cellInfo.room || '',
          teacher: cellInfo.teacher || '',
          type: cellInfo.type || 'lecture',
          batches: cellInfo.batches || [],
          isUncertain: cellInfo.isUncertain
        });
      }
    }
  }
  return schedule;
}

// True when an on-device (Tesseract) timetable row is evidently misread.
// Measured on scanner-practice-kit samples 07 and 11: rows like "c", "R R",
// "General Subject", "6102CR 6201LA CT 6103CR" (only room codes), a whole
// day's cells glued into one 25-word row, and classes at 00:10 all reached
// review unflagged. Short real codes ("DT", "OS", "MA", "OE-1") pass.
// ── Ruled-table reader ─────────────────────────────────────────
// Tesseract skips much of the text inside a ruled table, and guessing a
// merged cell's length from where its text sits lands it in the wrong
// periods. When the table is drawn with lines, the lines ARE the answer:
// find the cells they enclose, read each cell on its own, and let a cell
// cover every period column it spans. Fallback only, see bestPhoneRead in
// extractTimetableFromImage.

// The boxes enclosed by the long horizontal and vertical lines of a
// greyscale image (one byte per pixel). A merged cell comes out as one box.
function findRuledCells(gray, W, H) {
  // Dark = clearly darker than its neighbourhood, so uneven light is fine.
  const sum = new Float64Array((W + 1) * (H + 1));
  for (let y = 0; y < H; y++) {
    let run = 0;
    for (let x = 0; x < W; x++) {
      run += gray[y * W + x];
      sum[(y + 1) * (W + 1) + x + 1] = sum[y * (W + 1) + x + 1] + run;
    }
  }
  const R = 15;
  const dark = new Uint8Array(W * H);
  for (let y = 0; y < H; y++) {
    const y0 = Math.max(0, y - R), y1 = Math.min(H, y + R + 1);
    for (let x = 0; x < W; x++) {
      const x0 = Math.max(0, x - R), x1 = Math.min(W, x + R + 1);
      const total = sum[y1 * (W + 1) + x1] - sum[y0 * (W + 1) + x1] - sum[y1 * (W + 1) + x0] + sum[y0 * (W + 1) + x0];
      if (gray[y * W + x] < total / ((x1 - x0) * (y1 - y0)) - 20) dark[y * W + x] = 1;
    }
  }

  // Keep only long dark runs (ruling lines, not letters), allowing 1px of
  // drift for a slightly tilted photo, then thicken them to close gaps. Two
  // long runs up to 20px apart are one line with a faint or shiny spot in it.
  const BRIDGE = 20;
  const line = new Uint8Array(W * H);
  const keep = (len, outer, stride, inner, minRun) => {
    const starts = new Uint8Array(W * H), ends = [];
    for (let a = 1; a < outer - 1; a++) {
      let run = 0;
      for (let b = 0; b <= len; b++) {
        const i = a * stride + b * inner;
        if (b < len && (dark[i] || dark[i - stride] || dark[i + stride])) { run++; continue; }
        if (run >= minRun) {
          for (let k = b - run; k < b; k++) {
            const j = a * stride + k * inner;
            line[j] = line[j - stride] = line[j + stride] = 1;
          }
          starts[a * stride + (b - run) * inner] = 1;
          ends.push([a, b]);
        }
        run = 0;
      }
    }
    ends.forEach(([a, b]) => {
      for (let gap = 0; gap <= BRIDGE && b + gap < len; gap++) for (let d = -5; d <= 5; d++) {
        if (a + d < 1 || a + d >= outer - 1 || !starts[(a + d) * stride + (b + gap) * inner]) continue;
        for (let k = b - 1; k <= b + gap; k++) for (let q = Math.min(a, a + d); q <= Math.max(a, a + d); q++) line[q * stride + k * inner] = 1;
        return;
      }
    });
  };
  keep(W, H, W, 1, Math.max(50, Math.round(W * 0.04)));
  keep(H, W, 1, W, Math.max(36, Math.round(H * 0.032)));

  const seen = new Uint8Array(W * H);
  const stack = new Int32Array(W * H);
  const cells = [];
  for (let start = 0; start < W * H; start++) {
    if (line[start] || seen[start]) continue;
    let top = 0, area = 0, x0 = W, y0 = H, x1 = 0, y1 = 0;
    stack[top++] = start;
    seen[start] = 1;
    while (top) {
      const i = stack[--top];
      const x = i % W, y = (i - x) / W;
      area++;
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
      if (x > 0 && !line[i - 1] && !seen[i - 1]) { seen[i - 1] = 1; stack[top++] = i - 1; }
      if (x < W - 1 && !line[i + 1] && !seen[i + 1]) { seen[i + 1] = 1; stack[top++] = i + 1; }
      if (y > 0 && !line[i - W] && !seen[i - W]) { seen[i - W] = 1; stack[top++] = i - W; }
      if (y < H - 1 && !line[i + W] && !seen[i + W]) { seen[i + W] = 1; stack[top++] = i + W; }
    }
    const w = x1 - x0 + 1, h = y1 - y0 + 1;
    // Cells are boxes: drop slivers, the page outside the table and ragged shapes.
    const touchesEdge = x0 === 0 || y0 === 0 || x1 === W - 1 || y1 === H - 1;
    if (touchesEdge || w < 25 || h < 18 || area < w * h * 0.6) continue;
    // Where the writing sits: a wide cell with a short word in the middle
    // reads far better cropped to the word than as a mostly empty box.
    let ink = 0;
    const text = { x0: x1, y0: y1, x1: x0, y1: y0 };
    for (let y = y0 + 3; y <= y1 - 3; y++) {
      for (let x = x0 + 3; x <= x1 - 3; x++) {
        const i = y * W + x;
        // A lone dark pixel is paper grain, not writing.
        if (!dark[i] || line[i] || !(dark[i - 1] || dark[i + 1]) || !(dark[i - W] || dark[i + W])) continue;
        ink++;
        if (x < text.x0) text.x0 = x;
        if (x > text.x1) text.x1 = x;
        if (y < text.y0) text.y0 = y;
        if (y > text.y1) text.y1 = y;
      }
    }
    cells.push({ x0, y0, x1, y1, hasInk: ink > 25, text: '', ink: text });
  }
  return cells;
}

const RULED_TIME_PATTERN = /\b(\d{1,2})\s*[:.]\s*(\d{2})\s*([AaPp]\.?[Mm]\.?)?/g;
const RULED_BATCH_PATTERN = /([A-Za-z0-9][A-Za-z0-9 .&/]*?)\s*[-–—]\s*(?:A[Il1]\s*[-–—]\s*)?([A-D][1-4])\s*[([{]\s*([A-Z0-9]{2,5})\s*[)\]}]/g;

// The classes written in one cell: "SUB - A2 (XYZ)" once per lab group, or
// a subject with the teacher's initials after or under it.
function parseRuledCellText(text, facultyLegend = {}) {
  const flat = String(text || '').replace(/[|[\]_]+/g, ' ').replace(/\s+/g, ' ').trim();
  const batched = [...flat.matchAll(RULED_BATCH_PATTERN)]
    // A short lowercase scrap in front is a misread border, not the subject.
    .map(m => ({ subject: m[1].trim().replace(/^(?:[a-z]{1,3}\s+)+/, ''), batch: m[2], teacher: m[3] }));
  if (batched.length) {
    // More group tags than classes read: something in this cell was missed.
    const missed = (flat.match(/\b[A-D][1-4]\b/g) || []).length > batched.length;
    return missed ? batched.map(e => ({ ...e, guessed: true })) : batched;
  }
  const tokens = flat
    .replace(/\s*-\s*(?=\d\b)/g, '-')
    .replace(/\b(?:LECTURE|LECT|LEC)\b\.?/gi, ' ')
    .split(' ')
    .map(t => t.replace(/^[^A-Za-z0-9(]+|[^A-Za-z0-9)+]+$/g, ''))
    // A short number after the name is part of it ("Open Elective 1").
    .filter((t, i) => /[A-Za-z]/.test(t) || (i > 0 && /^\d{1,2}$/.test(t)))
    .map(t => (/^A[l1]$/.test(t) ? 'AI' : t));
  if (!tokens.length || /^(break|lunch|recess|tea|interval)/i.test(tokens[0])) return [];
  while (tokens.length > 1 && /^[A-Za-z|]$/.test(tokens[tokens.length - 1])) tokens.pop();
  const last = tokens[tokens.length - 1].toUpperCase();
  const hasTeacher = tokens.length >= 2 && (!!facultyLegend[last] || /^[A-Z]{3}$/.test(tokens[tokens.length - 1]) || /^[A-Z][a-z]?[A-Z]$/.test(tokens[tokens.length - 1]));
  if (hasTeacher) tokens.pop();
  return [{ subject: tokens.join(' '), batch: '', teacher: hasTeacher ? last : '' }];
}

// ── One printed box, several classes ─────────────────────────
// parseRuledCellText knows "SUB - A2 (XYZ)". Many colleges print one line per
// lab group instead: name, group, room and teacher, in any order after the name.
//   Maths II D1 W101 AB
//   Physics D2 A107 CD
// "WS" is how a workshop is printed where the others have a room.
const RULED_ROOM = /^(?:(?:[A-Z]{1,3}-?)?\d{3,4}[A-Z]{0,2}|[A-Z]{2}-\d{2,3}|(?:CR|LH|LT|TR|LAB)-\d|WS)$/;
const RULED_INITIALS = /^[A-Z][A-Za-z]?[A-Z]{1,2}$/;
const RULED_KIND = /^(?:lab|laboratory|practical|pract|pr|tutorial|tut|lecture|lect|lec|theory|th)$/i;
const RULED_LAB = /^(?:labs?|laboratory|practicals?|pract|pr|tutorials?|tut)\.?$/i;
const RULED_TAG = /^[A-Z][1-9]$/;
const RULED_STAFF = /^(?:[A-Z]{2,4}(?:[/,&+ ]+[A-Z]{2,4})*|[A-Z][a-z]+ [A-Z]\.?|(?:[A-Z]\. ?)+[A-Z][a-z]+)$/;   // inside brackets
const RULED_CODE = /^[A-Z]{2,4}-?\d{3}[A-Z]?$/;
const RULED_TITLE = /^(?:Dr|Prof|Mr|Mrs|Ms|Adv|Er)\.?$/;
const ruledLines = text => String(text || '').split('\n')
  .map(l => l.replace(/[|_[\]{}]+/g, ' ').replace(/\s+/g, ' ').trim()).filter(l => /[A-Za-z0-9]/.test(l));
const ruledWord = w => w.replace(/^[^A-Za-z0-9]+|[^A-Za-z0-9+.]+$/g, '').replace(/(\d)\.$/, '$1');

// How this table is printed, learned from all its boxes:
// - groupLetters: A-D are always lab groups; another letter is one when two
//   boxes list several of its numbers.
// - tagRooms: most boxes are no lab and have "C4" on a line of its own, so it is a
//   room; it could still be a lab group, so those classes say Check.
// - roomLetters: "L1" printed beside a lab group ("B1 L1") is a room.
// - roomLine / teacherLine: what the classes usually have under their name.
function learnCellShape(cells) {
  const boxes = cells.map(c => ruledLines(c.text));
  const seen = {}, beside = {};
  boxes.forEach(lines => {
    const tags = lines.map(l => l.split(/[ ,/&]+/).map(ruledWord).filter(w => RULED_TAG.test(w)));
    tags.filter(l => l.some(t => /[A-D]/.test(t))).flat().filter(t => !/[A-D]/.test(t)).forEach(t => { beside[t[0]] = (beside[t[0]] || 0) + 1; });
    new Set(tags.flat().map(t => t[0])).forEach(k => {
      const its = tags.map(l => l.filter(t => t[0] === k)).filter(l => l.length);
      if (its.length > 1 && new Set(its.flat()).size > 1) seen[k] = (seen[k] || 0) + 1;
    });
  });
  const single = boxes.filter(l => l.length >= 2 && l.length <= 3 && /[A-Za-z]{2}/.test(l[0]) && !/\d\s*[:.]\s*\d\d/.test(l.join(' ')));
  const usual = (least, test, of = single) => of.length >= 5 && of.filter(test).length >= of.length * least;
  return {
    groupLetters: Object.keys(seen).filter(k => seen[k] > 1 && !(beside[k] > 1)),
    roomLetters: Object.keys(beside).filter(k => beside[k] > 1),
    tagRooms: usual(0.6, l => !l.some(x => x.split(' ').some(w => RULED_LAB.test(ruledWord(w)))) && l.slice(1).some(x => RULED_TAG.test(ruledWord(x)))),
    roomLine: usual(0.3, l => l.slice(1).some(x => x.split(' ').some(w => RULED_ROOM.test(ruledWord(w))))),
    teacherLine: usual(0.4, l => /^[A-Z]{2,4}$/.test(ruledWord(l[1])), single.filter(l => l.length === 2))
  };
}

// The words of one class -> its name, groups, rooms and teacher. `mixed`: name
// words came back after the room or group, so two classes may be run together.
function ruledClassOf(words, isGroup, isRoom, named = false) {
  const c = { name: [], groups: [], rooms: [], teacher: '', mixed: false };
  const rest = words.slice(1).map(ruledWord);
  // "CS301" on top is the subject's code when its room, or only a group and a teacher, follows.
  const roomFirst = words.length > 1 && isRoom(ruledWord(words[0]));
  const codeFirst = roomFirst && /^(?!(?:CR|LH|LT|TR|LAB)-?\d)[A-Z]{2,}-?\d/.test(ruledWord(words[0]))
    && (rest.some(isRoom) || rest.every(w => RULED_INITIALS.test(w) || isGroup(w)));
  let titled = 0;
  words.forEach((raw, i) => {
    const w = ruledWord(raw), inside = (raw.match(/^\((.+?)\)?$/) || [])[1] || '';
    const after = named || (c.name.length > 0 && (codeFirst || c.groups.length > 0 || c.rooms.length > 0));
    // "Dr. A. Rao": every word up to the group, the room or a bracket.
    // A second title without "&", or a long tail, is another class run together.
    if (i && !c.teacher && RULED_TITLE.test(raw)) { c.teacher = raw; titled = 1; return; }
    if (titled && (w || raw === '&') && !inside && !isGroup(w) && !isRoom(w)) {
      const second = RULED_TITLE.test(raw), joined = /[&,/]$/.test(words[i - 1]);
      titled = second && joined ? 1 : titled + 1;
      if ((second && !joined) || titled > 5) c.mixed = true;
      c.teacher += ` ${raw}`;
      return;
    }
    titled = 0;
    if (inside && !RULED_KIND.test(inside) && RULED_STAFF.test(inside)) {
      if (c.teacher && c.teacher !== inside) c.mixed = true;
      c.teacher ||= inside;
    }
    else if (inside) c.name.push(raw);
    else if (!w) { if (/^[&/]$/.test(raw) && c.name.length && !after) c.name.push(raw); }
    else if (i === 0 && codeFirst) c.name.push(w);
    else if (isGroup(w)) {
      if (c.groups.length && (c.rooms.length || c.teacher)) c.mixed = true;   // "B1 W101 B2 W102"
      c.groups.push(w);
    }
    else if (isRoom(w)) c.rooms.push(w);
    else if (/^(?:room|rm|hall|venue)\.?$/i.test(w) && isRoom(rest[i] || '')) return;
    else if (/^(?:batch|group|grp|gr)\.?$/i.test(w) && isGroup(rest[i] || '')) return;
    else if (RULED_KIND.test(w)) c.name.push(w);
    // "W101 DBMS Lab": what stands before "Lab" is a subject.
    else if (after && RULED_INITIALS.test(w) && !RULED_KIND.test(rest[i] || '')) {
      if (c.teacher && c.teacher !== w) c.mixed = true;
      c.teacher ||= w;
    }
    else {
      if (after && (c.groups.length || c.rooms.length)) c.mixed = true;
      c.name.push(/^A[l1]$/.test(w) ? 'AI' : w);
    }
  });
  while (/^[&/]$/.test(c.name[c.name.length - 1])) c.name.pop();
  // "W101 B1 AB": is AB the subject or the teacher?
  if (roomFirst && !codeFirst && c.name.length === 1 && RULED_INITIALS.test(c.name[0])) c.mixed = true;
  // "CSE-301 CSE-302" is two subjects' codes, not a code and a room.
  if (codeFirst && c.rooms.some(r => r.replace(/[^A-Z].*/, '') === c.name[0].replace(/[^A-Z].*/, ''))) c.mixed = true;
  return c;
}

// "DSA B1 W101 AB OS B2 W102 CD": the line break between two lab groups was lost.
// A new class starts at a name whose own group comes next, or at the next group
// when the groups stand first.
function splitRunOnLine(line, isGroup, isRoom) {
  const parts = [[]];
  line.forEach((raw, i) => {
    const now = parts[parts.length - 1], w = ruledWord(raw), c = ruledClassOf(now, isGroup, isRoom);
    const full = c.name.length && c.groups.length && (c.rooms.length || c.teacher);
    const next = line.slice(i + 1).map(ruledWord).find(x => isGroup(x) || isRoom(x));
    const starts = isGroup(w) ? isGroup(ruledWord(now[0] || ''))
      : /^[A-Za-z]{2}/.test(raw) && !isRoom(w) && !RULED_KIND.test(w) && !RULED_TITLE.test(raw) && !RULED_TITLE.test(c.teacher.split(' ')[0])
        && (c.teacher || !RULED_INITIALS.test(w)) && !!next && isGroup(next);
    if (full && starts) parts.push([raw]);
    else now.push(raw);
  });
  return parts;
}

// A break's name written downwards: "L U N C H", one or two letters a line.
function isDownwardBreak(lines) {
  if (lines.length < 3) return false;
  if (lines.length > 3 && lines.filter(l => l.length === 1).length >= lines.length * 0.7) return true;
  const word = lines.join('').toLowerCase().replace(/[^a-z]/g, '');
  return ['lunch', 'recess', 'break', 'lunchbreak', 'shortbreak', 'teabreak'].some(b => levenshteinDistance(word, b) <= b.length / 4);
}

// Every class in one box, in the shape parseRuledCellText gives, plus the room.
// Several groups of one class are "B1, B2". `doubt`: read well enough, but what it
// means was worked out, so the review says Check.
function splitRuledCell(text, facultyLegend = {}, shape = learnCellShape([])) {
  text = String(text || '').replace(/([A-Za-z]{2})\s+-\s+(?=(?:I{1,3}|IV|V)\b)/g, '$1-');   // "Maths - II"
  const lines = ruledLines(text);
  if (isDownwardBreak(lines)) return [];
  // "SUB-C2,D2 (XYZ)" is one class: the older parser reads it by its first group.
  const lists = {};
  const known = parseRuledCellText(text.replace(/\b([A-D][1-4])(?:\s*[,/&]\s*[A-D][1-4]\b)+/g, (all, first) => {
    lists[first] = all.match(/[A-D][1-4]/g).join(', ');
    return first;
  }), facultyLegend);
  if (!known.length || known[0].batch) return known.map(e => ({ ...e, batch: lists[e.batch] || e.batch }));

  const isGroup = w => !shape.tagRooms && (/^[A-D][1-4]$/.test(w) || (RULED_TAG.test(w) && shape.groupLetters.includes(w[0])));
  const isRoom = w => RULED_ROOM.test(w) || (RULED_TAG.test(w) && (shape.tagRooms || shape.roomLetters.includes(w[0])));
  // "CS 301": a code when the room is printed elsewhere, else it could be either.
  const code = lines[0].match(/^([A-Z]{2,3}) (?=\d{3}(?:\s|$))/);
  const isCode = code && (shape.roomLine || lines.join(' ').slice(code[0].length + 3).split(' ').some(w => isRoom(ruledWord(w))));
  if (isCode) lines[0] = lines[0].replace(' ', '\u00a0');
  const printed = lines.map(l => l
    .replace(/\(([^()]{1,15})\)?/g, (_, inside) => ` (${inside.replace(/\s+/g, '\u00a0')}) `)   // "(Asha K)" is one word
    .replace(/([A-Za-z0-9])[:;]/g, '$1 ')
    .replace(/([A-Za-z]{2})-([A-Z][1-9])(?![A-Za-z0-9])/g, '$1 $2')
    .replace(/([A-Z][1-9])\s*[,/]\s*(?=[A-Z][1-9]\b)/g, '$1 ')   // "B1/B2"
    .replace(/(^|\s)([A-Z][1-9])(?=[A-Z]{1,2}\d{2,3}\b)/g, '$1$2 ')   // "A1A110"
    .replace(/(^|\s)([A-Z][1-9] [A-Z]) (?=\d{3,4}[A-Z]{0,2}\b)/g, '$1$2')   // "C3 W 104"
    .replace(/\b([A-Z]\d{3}) ([A-D])(?=\s|$)/g, '$1$2')   // "D214 A"
    .replace(/(^|\s)([A-Z])[IilO](\d{2})\b/g, (_, gap, block, n) => `${gap}${block}1${n}`)   // "Wi01"
    .split(' ').filter(Boolean).map(w => w.replace(/\u00a0/g, ' ')));
  const runOn = new Set();
  const words = printed.flatMap(l => {
    const parts = splitRunOnLine(l, isGroup, isRoom);
    if (parts.length > 1) parts.forEach(p => runOn.add(p));
    return parts;
  });
  const tagged = words.map(l => l.some(w => isGroup(ruledWord(w))));
  const taken = new Set(words.flat().map(ruledWord).filter(isGroup));
  const letters = new Set([...taken].map(g => g[0]));
  // "Bl" on a line with no group, beside lines tagged B2 and B3, is B1.
  words.forEach((line, i) => {
    if (tagged[i]) return;
    for (let k = line.length - 1; k >= 0; k--) {
      const m = ruledWord(line[k]).match(/^([A-Z])([IlLZ])$/), group = m && m[1] + (m[2] === 'Z' ? 2 : 1);
      if (!group || !letters.has(m[1]) || taken.has(group)) continue;
      line[k] = group;
      taken.add(group);
      tagged[i] = true;
      return;
    }
  });
  const entry = (c, doubt) => ({
    subject: c.name.join(' '), batch: c.groups.join(', '), teacher: c.teacher, room: c.rooms.join(', '),
    ...(doubt || c.mixed || (shape.tagRooms && c.rooms.some(w => /^[A-D][1-4]$/.test(w))) ? { doubt: true } : {})
  });

  if (tagged.filter(Boolean).length > 1) {
    // "DSA Lab" once, with only groups, rooms and initials on the lines under it.
    const heading = tagged[0] || words[0].some(w => isRoom(ruledWord(w))) ? null : ruledClassOf(words[0], isGroup, isRoom);
    const shared = heading && words.slice(1).every(l => l.every(w => !ruledWord(w) || isGroup(ruledWord(w)) || isRoom(ruledWord(w)) || RULED_INITIALS.test(ruledWord(w))));
    const parts = [], doubts = [];
    words.forEach((line, i) => {
      if (shared && !i) return;
      const above = parts[parts.length - 1], own = ruledClassOf(line, isGroup, isRoom, shared);
      const aboveIs = above && ruledClassOf(above, isGroup, isRoom, shared);
      if (tagged[i] || !above || (own.name.length && (own.rooms.length || own.teacher) && (aboveIs.rooms.length || aboveIs.teacher))) { parts.push([...line]); doubts.push(runOn.has(line)); }
      else above.push(...line);
    });
    return parts.map((l, i) => ({ ...ruledClassOf(l, isGroup, isRoom, shared), ...(shared ? { name: heading.name } : {}), unsure: doubts[i] }))
      .filter(c => c.name.length).map(c => entry(c, c.unsure || !c.groups.length));
  }

  // One short word under a subject's code, in a table that prints teachers there.
  const under = lines.slice(1).join(' ').split(' ').map(ruledWord).filter(Boolean), second = under[0] || '';
  const name = lines.length > 1 ? ruledClassOf(words[0], isGroup, isRoom).name.join(' ') : '';
  if (shape.teacherLine && !shape.roomLine && lines.length === 2 && under.length === 1
    && /^[A-Z]{2,6}$/.test(name) && /^[A-Za-z0-9]{2,4}$/.test(second) && !/^[A-Z]+$/.test(second)) {
    const teacher = facultyLegend[second.toUpperCase()] ? second.toUpperCase() : '';
    return [{ subject: name, batch: '', teacher, room: '', ...(teacher ? {} : { doubt: true }) }];
  }

  const flat = words.flat(), rooms = flat.filter(w => isRoom(ruledWord(w))).length;
  if (rooms > 1) {
    // Electives in one box: another name starts after a room.
    const parts = [[]];
    flat.forEach(w => {
      const now = parts[parts.length - 1], t = ruledWord(w);
      const starts = /[A-Za-z]{3}/.test(t) && !isRoom(t) && !RULED_INITIALS.test(t) && !RULED_KIND.test(t) && !/^(?:and|room|hall)$/i.test(t);
      if (starts && now.some((x, i) => i && isRoom(ruledWord(x)))) parts.push([w]);
      else now.push(w);
    });
    if (parts.length > 1) return parts.map(l => entry(ruledClassOf(l, isGroup, isRoom), true)).filter(e => e.subject);
  }
  const c = ruledClassOf(flat, isGroup, isRoom);
  if (c.groups.length || c.rooms.length || c.teacher) {
    // Only a room was read, or a group with nothing beside it to show it is one ("Unit B2").
    if (!c.name.length) return known.map(e => (RULED_CODE.test(e.subject) ? e : { ...e, doubt: true }));
    return [entry(c, (code && !isCode) || (c.groups.length > 0 && !c.rooms.length && !c.teacher))];
  }

  // The room was not read clearly, but the other boxes show one belongs here.
  if (shape.roomLine && second.length > 1 && second.length <= 6 && under.length <= 2) {
    const digits = second.replace(/[Iil|]/g, '1').replace(/[oO]/g, '0').replace(/[^0-9]/g, '').length;
    const teacher = RULED_INITIALS.test(under[1] || '') ? under[1] : '';
    if (digits > 1 || teacher) return [{ subject: name, batch: '', teacher, room: '', ...(digits > 1 ? {} : { doubt: true }) }];
  }
  return known;
}

// Is a second class, a group or a room still inside this name? A number may be
// part of it ("OE-1", "Maths 3"), and a subject's code may stand in front.
function nameLooksJoined(name) {
  const words = String(name || '').replace(/^([A-Z]{2,3}) (?=\d{3}(?:\s|$))/, '$1-').split(/\s+/).filter(Boolean);
  return words.length > 7 || words.some((w, i) => (i ? /[A-Za-z]\d|\d{2}/.test(w) && !/^[A-Z]{2,5}-?\d$/.test(w) : words.length > 1 && /^\d{3}/.test(w)));
}

// The same subject is printed many times a week, so one table shows how its own
// small print was misread. Everything changed here is marked for checking.
function tidyRuledNames(schedule) {
  const entries = schedule.flatMap(c => c.entries);
  // "Maths ll", "Maths Ill", "Maths lI": a stroke is lost more often than one is
  // added, so an unclear numeral takes the longest reading. Nobody prints "Maths 11";
  // "Elective 1" is left alone, and "IT" is a numeral only beside a clear "II".
  const numerals = {};
  entries.forEach(e => {
    const m = e.subject.match(/^(.*[A-Za-z]{2}.*?[\s-])([IilL1!T]{1,4})$/);
    if (m) (numerals[m[1].toLowerCase()] ||= []).push({ e, name: m[1], strokes: m[2] });
  });
  Object.values(numerals).forEach(all => {
    const list = all.some(x => /^I+$/.test(x.strokes)) ? all : all.filter(x => !x.strokes.includes('T'));
    if (list.every(x => /^I+$/.test(x.strokes)) || list.every(x => x.strokes === '1')) return;
    const strokes = Math.min(3, Math.max(...list.map(x => x.strokes.length)));
    const best = strokes === 1 && list.some(x => x.strokes === '1') ? '1' : 'I'.repeat(strokes);
    list.forEach(x => {
      if (!/^I+$/.test(x.strokes)) x.e.subject = x.name + best;
      x.e.doubt = true;
    });
  });
  // "COl": a small l at the end of capitals is an I.
  const printed = new Set(entries.map(e => e.subject));
  entries.forEach(e => {
    if (!/^[A-Z]{2,}l$/.test(e.subject)) return;
    e.subject = e.subject.slice(0, -1) + 'I';
    if (!printed.has(e.subject)) e.doubt = true;
  });
  // "Chemlstry" once beside "Chemistry" six times. Only look-alike letters may
  // differ (thin strokes, round ones), and never the number or letter at the end:
  // "Organic" and "Inorganic Chemistry" are two subjects.
  const plain = s => s.toLowerCase().replace(/[^a-z0-9]/g, ''), count = {};
  entries.forEach(e => { const n = count[plain(e.subject)] ||= { times: 0, name: e.subject }; n.times++; });
  const shapeOf = s => s.replace(/[il1tjfr]/g, '').replace(/[aceou0]/g, 'o') + '|' + s.replace(/\D/g, '');
  const ending = s => (s.match(/(?:I+|IV|V|\d+|[\s-][A-Za-z0-9]{1,3})$/) || [''])[0];
  entries.forEach(e => {
    const own = plain(e.subject);
    if (own.length < 6) return;
    const common = Object.entries(count).filter(([k, n]) => k !== own && n.times >= count[own].times * 2
      && levenshteinDistance(k, own) <= (own.length >= 9 ? 2 : 1) && shapeOf(k) === shapeOf(own) && ending(n.name) === ending(e.subject))
      .sort((a, b) => b[1].times - a[1].times)[0];
    if (common) { e.subject = common[1].name; e.doubt = true; }
  });
}

function ruledDayOf(cell) {
  const word = (cell.text || '').replace(/[^A-Za-z]/g, '');
  return word.length >= 3 && word.length <= 10 ? standardizeTimetableDay(word.toLowerCase()) : '';
}

// The legend tables under the grid are ruled too: "full subject name |
// code" and "initials | Prof. name" sit in neighbouring cells. Only below
// the last day row: two classes side by side are not a legend.
function readRuledLegends(cells) {
  const subjects = {}, faculty = {};
  const gridBottom = Math.max(...cells.filter(ruledDayOf).map(c => c.y1), -Infinity);
  if (gridBottom === -Infinity) return { subjects, faculty };
  const below = cells.filter(c => c.y0 > gridBottom);
  below.forEach(right => {
    const left = below.filter(c => c !== right && c.x1 < right.x0 && right.x0 - c.x1 < 20
      && Math.abs((c.y0 + c.y1) - (right.y0 + right.y1)) / 2 < (right.y1 - right.y0) * 0.5)[0];
    if (!left) return;
    const a = (left.text || '').replace(/\s+/g, ' ').replace(/^[^A-Za-z]+|[^A-Za-z0-9+.)]+$/g, '');
    const b = (right.text || '').replace(/\s+/g, ' ').trim();
    if (/^[A-Z]{2,6}$/.test(b.replace(/[^A-Za-z0-9]/g, '')) && a.includes(' ') && a.length >= 8 && a.length <= 60) {
      // "Obiject": the hook of a j is often read as an extra i.
      subjects[b.replace(/[^A-Za-z0-9]/g, '')] = a.replace(/\b([Oo]b|[Ss]ub)ij/g, '$1j');
    } else if (/^[A-Z]{2,4}$/.test(a) && /^(?:Prof|Dr|Mr|Mrs|Ms)\b/i.test(b)) {
      faculty[a] = b.replace(/[^A-Za-z)]+$/, '');   // border scraps after a name
    }
  });
  return { subjects, faculty };
}

// Cells with their text -> the header's periods and each day's cells, in the
// shape expandGridCellsToScheduleRows takes. null when this isn't a days-
// down, periods-across table.
function layoutRuledTimetable(cells, facultyLegend = {}) {
  const shape = learnCellShape(cells);
  const midX = c => (c.x0 + c.x1) / 2, midY = c => (c.y0 + c.y1) / 2;
  const found = cells.map(c => ({ cell: c, day: ruledDayOf(c) })).filter(d => d.day);
  // The day labels share one column.
  const column = found.map(d => found.filter(o => Math.abs(midX(o.cell) - midX(d.cell)) < 40))
    .sort((a, b) => b.length - a.length)[0] || [];
  if (column.length < 3) return null;
  const headerBottom = Math.min(...column.map(d => d.cell.y0));
  const dayRight = Math.max(...column.map(d => d.cell.x1));

  const columns = [];
  cells.filter(c => midY(c) < headerBottom && c.x0 > dayRight - 10)
    .sort((a, b) => midY(a) - midY(b))
    .forEach(c => {
      const times = [...(c.text || '').matchAll(RULED_TIME_PATTERN)]
        .map(m => `${m[1]}:${m[2]}${m[3] ? ' ' + m[3].replace(/\./g, '').toUpperCase() : ''}`);
      if (!times.length) return;
      let col = columns.find(k => midX(c) >= k.x0 && midX(c) <= k.x1);
      if (!col) columns.push(col = { x0: c.x0, x1: c.x1, times: [] });
      col.times.push(...times);
    });
  if (columns.length < 2) return null;
  columns.sort((a, b) => a.x0 - b.x0);
  const periods = columns.map((k, i) => ({ n: i + 1, start: k.times[0], end: k.times.length > 1 ? k.times[k.times.length - 1] : '' }));

  const schedule = [];
  cells.filter(c => c.x0 > dayRight - 10 && midY(c) > headerBottom && c.text).forEach(c => {
    const row = column.filter(d => midY(c) >= d.cell.y0 - 6 && midY(c) <= d.cell.y1 + 6)
      .sort((a, b) => Math.abs(midY(a.cell) - midY(c)) - Math.abs(midY(b.cell) - midY(c)))[0];
    if (!row) return;
    const covered = columns.map((k, i) => (midX(k) > c.x0 && midX(k) < c.x1 ? i + 1 : 0)).filter(Boolean);
    const entries = covered.length ? splitRuledCell(c.text, facultyLegend, shape) : [];
    if (entries.length) schedule.push({ day: row.day, periods: covered, entries, confidence: c.confidence, photo: c.ink });
  });
  return { periods, schedule };
}

// ── The printed lines decide how long each class is ───────────
// The AI reads the words; it often puts a merged cell (MDM over 3-6 PM) in
// just the column under its text, or splits a lab block into two one-hour
// cells. Here every ruled box is laid out as rows and columns, each way the
// AI's answer could sit on them is scored, and the clear winner sets the
// spans. Nothing changes without proof that the winner is right: the printed
// day names, or break columns exactly where the printed times leave a gap.
const RULED_DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const dayNumber = d => RULED_DAYS.indexOf(d);
const boxMidX = c => (c.x0 + c.x1) / 2, boxMidY = c => (c.y0 + c.y1) / 2;

// Straightens a tilted or angled table by its own boxes: neighbours in a row
// must be level and boxes above each other must line up. Each returned box
// keeps the original as .photo.
function straightenBoxes(boxes) {
  const maxX = Math.max(...boxes.map(c => c.x1)), maxY = Math.max(...boxes.map(c => c.y1));
  // Least squares for 3 unknowns, dropping the worst pairs twice.
  const solve = (pairs, terms, value) => {
    let use = pairs, p = [0, 0, 0];
    const error = ([a, b]) => { const fa = terms(a), fb = terms(b); return Math.abs(value(a) - value(b) + p.reduce((s, k, i) => s + k * (fa[i] - fb[i]), 0)); };
    for (let pass = 0; pass < 3; pass++) {
      const A = [[1e-4, 0, 0, 0], [0, 1e-4, 0, 0], [0, 0, 1e-4, 0]];
      use.forEach(([a, b]) => {
        const fb = terms(b), d = terms(a).map((v, i) => v - fb[i]), t = value(b) - value(a);
        for (let i = 0; i < 3; i++) { for (let j = 0; j < 3; j++) A[i][j] += d[i] * d[j]; A[i][3] += d[i] * t; }
      });
      for (let i = 0; i < 3; i++) for (let r = 0; r < 3; r++) if (r !== i) { const k = A[r][i] / A[i][i]; for (let j = 0; j < 4; j++) A[r][j] -= k * A[i][j]; }
      p = A.map((row, i) => row[3] / row[i]);
      const errors = use.map(error).sort((x, y) => x - y), limit = Math.max(2, 2.5 * errors[errors.length >> 1]);
      use = pairs.filter(q => error(q) <= limit);
    }
    return p;
  };
  const beside = [], above = [];
  boxes.forEach(a => boxes.forEach(b => {
    const ha = a.y1 - a.y0, wa = a.x1 - a.x0;
    if (b.x0 > a.x0 && Math.abs(b.x0 - a.x1) < 20 && Math.abs(ha - (b.y1 - b.y0)) < 0.2 * ha && Math.abs(boxMidY(a) - boxMidY(b)) < 0.5 * ha) beside.push([a, b]);
    if (b.y0 > a.y0 && Math.abs(b.y0 - a.y1) < 20 && Math.abs(wa - (b.x1 - b.x0)) < 0.12 * wa && Math.abs(boxMidX(a) - boxMidX(b)) < 0.3 * wa) above.push([a, b]);
  }));
  // On a steep table a box also touches the row below its neighbour: keep the closest one.
  const closest = (pairs, mid) => pairs.filter(([a, b]) => !pairs.some(([c, d]) => (c === a) !== (d === b)
    && Math.abs(mid(c) - mid(d)) < Math.abs(mid(a) - mid(b)) - 1));
  const level = closest(beside, boxMidY), upright = closest(above, boxMidX);
  if (level.length < 8 || upright.length < 8) return boxes;
  const across = c => { const x = boxMidX(c) / maxX, y = boxMidY(c) / maxY; return [x, x * y, x * x]; };
  const down = c => { const x = boxMidX(c) / maxX, y = boxMidY(c) / maxY; return [y, x * y, y * y]; };
  const v = solve(level, across, boxMidY), u = solve(upright, down, boxMidX);
  return boxes.map(c => {
    const my = boxMidY(c) / maxY, dy = across(c).reduce((s, t, i) => s + t * v[i], 0);
    const x = at => at + u[0] * my + u[1] * (at / maxX) * my + u[2] * my * my;
    return { ...c, x0: x(c.x0), x1: x(c.x1), y0: c.y0 + dy, y1: c.y1 + dy, photo: c };
  });
}

// Box edges clustered into the table's lines, each weighted by how much of
// it the boxes show. axis 'x' = upright lines, 'y' = level ones.
function clusterLines(boxes, axis, tolerance) {
  const [lo, hi, a, b] = axis === 'x' ? ['x0', 'x1', 'y0', 'y1'] : ['y0', 'y1', 'x0', 'x1'];
  const lines = [];
  boxes.flatMap(c => [[c[lo], c[b] - c[a]], [c[hi], c[b] - c[a]]]).sort((p, q) => p[0] - q[0]).forEach(([at, weight]) => {
    const l = lines[lines.length - 1];
    if (l && at - l.last < tolerance && at - l.first < tolerance * 2.2) { l.sum += at * weight; l.weight += weight; l.last = at; l.n++; }
    else lines.push({ sum: at * weight, weight, first: at, last: at, n: 1 });
  });
  return lines.map(l => ({ at: l.sum / l.weight, weight: l.weight, n: l.n }));
}
const bandsBetween = (lines, min) => lines.slice(0, -1).map((l, i) => [l.at, lines[i + 1].at]).filter(b => b[1] - b[0] > min);
// The bands a box covers more than 60% of.
const bandsCovered = (lo, hi, bands) => bands.map((b, i) => (Math.min(hi, b[1]) - Math.max(lo, b[0]) > (b[1] - b[0]) * 0.6 ? i : -1)).filter(i => i >= 0);

// Glare can hide part of a divider, and two classes then come out as one box.
// The longest dark upright stretch near x, as a share of the box's height:
// at most 0.6 where the box really is one, 1.0 where a divider was hidden.
const DIVIDER_SHARE = 0.8;
function dividerShare(box, x, lum) {
  const top = Math.round(box.y0) + 6, height = Math.round(box.y1) - 6 - top;
  let best = 0;
  for (let px = Math.round(x) - 10; px <= Math.round(x) + 10; px++) {
    for (let i = 0, run = 0, gap = 0; i < height; i++) {
      const y = top + i, darkest = Math.min(lum(px - 1, y), lum(px, y), lum(px + 1, y));
      if ((lum(px - 7, y) + lum(px + 7, y)) / 2 - darkest > 18) { run++; gap = 0; } else if (++gap > 2) run = 0;
      if (run > best) best = run;
    }
  }
  return best / Math.max(1, height);
}
// Left and right ends of the writing in a box (stray specks ignored), or null.
function writingSpan(box, lum) {
  const x0 = Math.round(box.x0) + 6, x1 = Math.round(box.x1) - 6, counts = [];
  let total = 0;
  for (let x = x0; x < x1; x++) {
    let n = 0;
    for (let y = Math.round(box.y0) + 6; y < box.y1 - 6; y++) if (lum(x, y) < 110) n++;
    counts.push(n);
    total += n;
  }
  if (total < 25) return null;
  let sum = 0, left = null, right = x1;
  counts.forEach((n, i) => { sum += n; if (left === null && sum > total * 0.03) left = x0 + i; if (sum < total * 0.97) right = x0 + i; });
  return [left, right];
}
// Cuts a box at a column line when the divider still shows there, or when all
// its writing sits on one side: a real merged class is written in the middle.
function splitAtDividers(boxes, columnLines, lum) {
  return boxes.flatMap(b => {
    const inner = columnLines.filter(x => x > b.x0 + 25 && x < b.x1 - 25);
    if (!inner.length || !b.hasInk) return [b];
    const whole = b.photo || b, span = writingSpan(whole, lum), parts = [b];
    inner.forEach(x => {
      const px = whole.x0 + (x - b.x0) / (b.x1 - b.x0) * (whole.x1 - whole.x0);
      const oneSide = span && (span[1] < px + 3 || span[0] > px - 3)
        && Math.abs((span[0] + span[1]) / 2 - boxMidX(whole)) > 0.12 * (whole.x1 - whole.x0);
      if (!oneSide && dividerShare(whole, px, lum) < DIVIDER_SHARE) return;
      const p = parts.pop(), pp = p.photo || p;
      parts.push({ ...p, x1: x, photo: { ...pp, x1: px }, hasInk: !span || span[0] < px - 8 },
        { ...p, x0: x, photo: { ...pp, x0: px }, hasInk: !span || span[1] > px + 8 });
    });
    return parts;
  });
}

// The lab groups an entry names, in its batch or in its name: "EC-D1", "Chemistry (D1)".
const labGroupsOf = e => {
  const groups = text => String(text || '').toUpperCase().match(/\b[A-D]\d\b/g) || [];
  return e ? [groups(e.batch), groups(e.code), groups(e.subject)].find(g => g.length) || [] : [];
};
const entryName = e => String((e && (e.code || e.subject)) || '').toLowerCase().replace(/[^a-z0-9]/g, '');
const entryKey = e => `${entryName(e)}|${String((e && e.batch) || '').toLowerCase()}`;
const cellPeriods = c => (c && Array.isArray(c.periods) ? c.periods : []).map(x => parseInt(x, 10)).filter(Number.isFinite);
const cellEntries = c => (c && Array.isArray(c.entries) ? c.entries : []);
const cellName = c => cellEntries(c).map(entryName).sort().join('+');
const markCheck = c => ({ ...c, entries: cellEntries(c).map(e => ({ ...e, isUncertain: true })) });

// The class numbers after which the printed times leave a break, or null when
// some times are missing.
function breaksInTimes(periods) {
  const minutes = t => {
    const m = String(t || '').match(/(\d{1,2})[:.](\d{2})\s*([AP])?/i);
    return m ? (+m[1] % 12) * 60 + +m[2] : null;
  };
  const times = periods.map(p => [minutes(p.start), minutes(p.end)]);
  if (times.some(t => t[0] === null || t[1] === null)) return null;
  return times.slice(0, -1).map((t, i) => ((times[i + 1][0] - t[1] + 720) % 720 >= 5 ? i + 1 : 0)).filter(Boolean);
}

const pickAny = (list, k) => (k === 0 ? [[]] : list.flatMap((x, i) => pickAny(list.slice(i + 1), k - 1).map(rest => [x, ...rest])));

// Every way the AI's answer could sit on the table: which row is its first
// day, which column holds the day names, which columns are breaks. Returns
// the best, or null when it is poor or another fits nearly as well.
function fitTableToLines(aiPeriods, aiCells, boxes) {
  const periods = aiPeriods.filter(p => Number.isFinite(parseInt(p && p.n, 10))), count = periods.length;
  const known = [...new Set(aiCells.map(c => dayNumber(c && c.day)).filter(d => d >= 0))].sort((a, b) => a - b);
  if (!count || !known.length) return null;
  const firstDay = known[0], dayRows = known[known.length - 1] - firstDay + 1;
  const flat = straightenBoxes(boxes);
  const levels = clusterLines(flat, 'y', 9), longest = Math.max(...levels.map(l => l.weight));
  const rows = bandsBetween(levels.filter(l => l.weight >= longest * 0.3), 14);
  const breaks = breaksInTimes(periods);
  const fits = [];
  for (let top = 1; top + dayRows <= rows.length; top++) {
    // Only the day rows and up to three header rows: the legend below has its own columns.
    const from = rows[Math.max(0, top - 3)][0], to = rows[top + dayRows - 1][1];
    let here = flat.filter(b => boxMidY(b) > from && boxMidY(b) < to);
    const uprights = clusterLines(here, 'x', 14).filter(l => l.n >= 2 && l.weight >= 50), cols = bandsBetween(uprights, 20);
    if (boxes.lum) here = splitAtDividers(here, uprights.map(l => l.at), boxes.lum);
    const at = new Map(), covers = new Map();
    here.forEach(b => {
      const c = bandsCovered(b.x0, b.x1, cols), r = bandsCovered(b.y0, b.y1, rows);
      covers.set(b, { c, r });
      r.forEach(i => c.forEach(j => at.set(`${i}|${j}`, b)));
    });
    for (let label = 0; label < Math.min(3, cols.length); label++) {
      for (let end = label + count; end < cols.length && end <= label + count + 3; end++) {
        const used = Array.from({ length: end - label }, (_, i) => label + 1 + i);
        for (const breakCols of pickAny(used.slice(1, -1), used.length - count)) fits.push(scoreFit(top, label, used, breakCols, cols, at, covers));
      }
    }
  }
  fits.sort((a, b) => b.score - a.score);
  const best = fits[0], rival = best && fits.find(f => f.key !== best.key);
  if (!best || best.score < 0.7 || (rival && best.score - rival.score < 0.03)) return null;
  return { ...best, rows, flat, firstDay, dayRows };

  function scoreFit(top, label, used, breakCols, cols, at, covers) {
    const classCols = used.filter(c => !breakCols.includes(c)), periodOf = new Map(classCols.map((c, i) => [c, i + 1]));
    const boxOf = c => at.get(`${top + dayNumber(c.day) - firstDay}|${classCols[Math.min(...cellPeriods(c)) - 1]}`);
    const inBox = new Map();
    aiCells.forEach(c => { const b = boxOf(c); if (b) inBox.set(b, (inBox.get(b) || []).concat(c)); });
    let score = 0, max = 0;
    // Different subjects in one box: normal for lab groups (each names its own), else this fit is wrong there.
    const clash = new Set();
    inBox.forEach((cells, b) => {
      if (new Set(cells.map(cellName)).size < 2) return;
      const groups = cells.flatMap(cellEntries).map(labGroupsOf);
      if (groups.every(g => g.length) && new Set(groups.flat()).size === groups.flat().length) return;
      clash.add(b);
      score -= 1.5;
    });
    const placed = new Map(), widened = new Set(), out = [];
    aiCells.forEach(cell => {
      const nums = cellPeriods(cell), b = boxOf(cell), cover = b && covers.get(b);
      max++;
      if (!b || !b.hasInk || cover.r.length > 1) { if (b) score -= 0.5; out.push(cell); return; }
      const span = cover.c.map(c => periodOf.get(c)).filter(Boolean), inside = nums.every(n => span.includes(n));
      score += inside ? 1 : nums.length > 1 ? 0.3 : 0;
      const mates = inBox.get(b);
      const taken = aiCells.some(o => !mates.includes(o) && o.day === cell.day && cellName(o) !== cellName(cell) && cellPeriods(o).some(n => span.includes(n)));
      // Only ever widen a class to its own box; never shrink it or grow over another.
      if (span.length < 2 || !inside || taken || clash.has(b)) {
        if (!placed.has(b)) placed.set(b, cell);
        out.push(clash.has(b) ? markCheck(cell) : cell);
        return;
      }
      const have = placed.get(b);
      // Only a widened copy takes in another group; a cell kept as the AI read it is left alone.
      if (have && !widened.has(have)) { out.push(cell); return; }
      if (have) { cellEntries(cell).forEach(e => { if (!have.entries.some(q => entryKey(q) === entryKey(e))) have.entries.push(e); }); return; }
      const wide = { ...cell, periods: span, entries: cellEntries(cell).slice() };
      placed.set(b, wide);
      widened.add(wide);
      out.push(wide);
    });
    // Written boxes no class landed in: the AI skipped them. Read again later.
    const missed = [], seen = new Set();
    for (let i = 0; i < dayRows; i++) for (const c of classCols) {
      const b = at.get(`${top + i}|${c}`);
      if (!b || !b.hasInk || seen.has(b)) continue;
      seen.add(b);
      if (known.includes(firstDay + i)) { max += 0.5; if (placed.has(b)) score += 0.5; }
      if (placed.has(b)) continue;
      const { c: over, r: down } = covers.get(b), span = over.map(k => periodOf.get(k)).filter(Boolean);
      // A box over two rows has lost a line. Over two days nobody can say whose
      // class it holds; joined to the header, the AI may have read it already.
      if (down.filter(k => k >= top).length > 1) continue;
      if (down.length > 1 && aiCells.some(o => dayNumber(o.day) === firstDay + i && cellPeriods(o).some(n => span.includes(n)))) continue;
      missed.push({ day: firstDay + i, periods: span, box: b.photo || b });
    }
    // A class column has its own written header box; a break column is written
    // in every row or in none, is narrow, and sits where the times leave a gap.
    const headed = classCols.filter(c => { const b = at.get(`${top - 1}|${c}`); return b && b.hasInk && covers.get(b).c.length === 1; }).length;
    score += 2 * headed / classCols.length;
    max += 2;
    breakCols.forEach(c => {
      const inks = [];
      for (let r = top; r < top + dayRows; r++) { const b = at.get(`${r}|${c}`); if (b && covers.get(b).c.length === 1) inks.push(b.hasInk); }
      if (new Set(inks).size > 1) score -= 0.7;
      if (inks.length < dayRows * 0.5) score -= 0.7;
    });
    const width = list => list.reduce((t, c) => t + cols[c][1] - cols[c][0], 0) / list.length;
    if (breakCols.length) score -= Math.max(0, width(breakCols) / width(classCols) - 0.6) * 0.8;
    const after = breakCols.map(c => classCols.filter(k => k < c).length);
    if (breaks) {
      score -= after.filter(a => !breaks.includes(a)).length * 1.5 + (new Set(after).size < after.length ? 1.5 : 0)
        + breaks.filter(b => !after.includes(b)).length * (after.length ? 0.7 : 0.35);
    }
    return {
      top, label, cols, classCols, out, missed, score: score / max,
      breaksMatch: !!breaks && breaks.length > 0 && after.length === breaks.length && after.every(a => breaks.includes(a)),
      key: top + JSON.stringify(out.map(c => [c.day, c.periods]).sort())
    };
  }
}

// The day a word names, allowing for a misread letter or two; '' if unsure.
function printedDayOf(text) {
  const word = String(text || '').toLowerCase().replace(/[^a-z]/g, '');
  if (word.length < 3) return '';
  const distance = (a, b) => {
    let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
    for (let i = 1; i <= a.length; i++) {
      const row = [i];
      for (let j = 1; j <= b.length; j++) row[j] = Math.min(prev[j] + 1, row[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = row;
    }
    return prev[b.length];
  };
  const ranked = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday']
    .map((d, i) => [Math.min(distance(word, d), word.length <= 5 ? distance(word, d.slice(0, 3)) + (word.length > 3 ? 1 : 0) : 9), i])
    .sort((a, b) => a[0] - b[0]);
  return ranked[0][0] <= (word.length <= 4 ? 0 : 2) && ranked[0][0] < ranked[1][0] ? RULED_DAYS[ranked[0][1]] : '';
}

// Reads the day name printed beside each row of the fitted table, on the
// phone. Returns [{ day, row }] for the rows it could read.
async function readPrintedDays(boxes, fit) {
  if (!boxes.canvas) return [];
  const [left, right] = fit.cols[fit.label], original = b => b.photo || b;
  const inColumn = b => boxMidX(b) > left && boxMidX(b) < right;
  const column = fit.flat.filter(b => inColumn(b) && b.x1 - b.x0 < (right - left) * 1.3 && boxMidY(b) > fit.rows[fit.top][0] - 200).map(original);
  if (!column.length) return [];
  const usual = side => column.map(b => b[side]).sort((p, q) => p - q)[column.length >> 1];
  const worker = await getTesseractWorker(), found = [];
  const crop = document.createElement('canvas'), ctx = crop.getContext('2d');
  for (let row = Math.max(1, fit.top - 2); row < Math.min(fit.rows.length, fit.top + fit.dayRows + 2); row++) {
    const [y0, y1] = fit.rows[row];
    const inRow = fit.flat.filter(b => boxMidY(b) > y0 && boxMidY(b) < y1 && b.y1 - b.y0 < (y1 - y0) * 1.4).sort((p, q) => p.x0 - q.x0);
    // The day's own box, cropped to its writing; if its lines were lost, the usual place beside a box in that row.
    const own = inRow.find(inColumn), next = own || inRow[0];
    if (!next) continue;
    const b = original(next), ink = own && b.ink && b.ink.x1 > b.ink.x0 ? b.ink : null;
    let at = ink ? { x0: ink.x0 - 4, x1: ink.x1 + 4, y0: ink.y0 - 4, y1: ink.y1 + 4 }
      : { x0: (own ? b.x0 : usual('x0')) + 4, x1: (own ? b.x1 : usual('x1')) - 4, y0: b.y0 + 4, y1: b.y1 - 4 };
    if (fit.turned) at = { x0: at.y0, x1: at.y1, y0: at.x0, y1: at.x1 };
    const w = at.x1 - at.x0, h = at.y1 - at.y0;
    if (w < 15 || h < 8) continue;
    for (const zoom of [2, 3]) {
      crop.width = w * zoom + 40;
      crop.height = h * zoom + 40;
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, crop.width, crop.height);
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(boxes.canvas, at.x0, at.y0, w, h, 20, 20, w * zoom, h * zoom);
      const day = printedDayOf((await worker.recognize(crop.toDataURL('image/png'))).data.text);
      if (day) { found.push({ day, row }); break; }
    }
  }
  return found;
}

// The same table on its side, for timetables with the days across the top.
function turnBoxes(boxes) {
  const turn = c => ({ ...c, x0: c.y0, x1: c.y1, y0: c.x0, y1: c.x1, ink: c.ink && { x0: c.ink.y0, x1: c.ink.y1, y0: c.ink.x0, y1: c.ink.x1 } });
  const out = boxes.map(turn);
  if (boxes.lum) out.lum = (x, y) => boxes.lum(y, x);
  return out;
}

// The AI's cells with their spans set by the printed lines, or the AI's own
// cells when the lines are unclear or nothing proves the fit. report gets
// .missed (written boxes the AI skipped: { day, periods, box }) and
// .linesUnclear (a ruled table whose class lengths could not be checked).
async function fitAiCellsToRuledGrid(aiPeriods, aiCells, boxes, report = {}, readDays = readPrintedDays) {
  try {
    if (!Array.isArray(boxes) || boxes.filter(b => b.hasInk).length < 12) return aiCells;
    const cells = aiCells.filter(c => c && dayNumber(c.day) >= 0 && cellPeriods(c).length), rest = aiCells.filter(c => !cells.includes(c));
    const upright = fitTableToLines(aiPeriods, cells, boxes), side = fitTableToLines(aiPeriods, cells, turnBoxes(boxes));
    const fit = side && (!upright || side.score > upright.score) ? { ...side, turned: true } : upright;
    if (!fit) { report.linesUnclear = true; return aiCells; }

    const names = await Promise.resolve(readDays(boxes, fit)).catch(() => []);
    // The row Monday is (or would be) on, from two or more names that agree.
    const votes = {};
    names.forEach(n => { const r = n.row - dayNumber(n.day); votes[r] = (votes[r] || 0) + 1; });
    const [first, second] = Object.entries(votes).sort((a, b) => b[1] - a[1]);
    const monday = first && first[1] >= 2 && (!second || first[1] > second[1] * 2) ? +first[0] : null;
    const proven = monday !== null || (fit.breaksMatch && names.every(n => n.row - dayNumber(n.day) === fit.top - fit.firstDay));
    const shift = monday === null ? 0 : fit.top - monday - fit.firstDay;
    if (!proven || Math.abs(shift) > 2 || fit.out.some(c => !RULED_DAYS[dayNumber(c.day) + shift])) {
      report.linesUnclear = JSON.stringify(fit.out) !== JSON.stringify(cells);
      return aiCells;
    }

    report.missed = fit.missed.map(m => ({ day: RULED_DAYS[m.day + shift], periods: m.periods, box: m.box }));
    // A named row outside the ones the AI gave: a whole day it skipped.
    names.filter(n => monday !== null && n.row === monday + dayNumber(n.day) && (n.row < fit.top || n.row >= fit.top + fit.dayRows)).forEach(n => {
      const [y0, y1] = fit.rows[n.row];
      fit.flat.filter(b => b.hasInk && boxMidY(b) > y0 && boxMidY(b) < y1 && b.y1 - b.y0 < (y1 - y0) * 1.4).forEach(b => {
        const periods = fit.classCols.map((c, i) => { const mid = (fit.cols[c][0] + fit.cols[c][1]) / 2; return mid > b.x0 && mid < b.x1 ? i + 1 : 0; }).filter(Boolean);
        if (periods.length) report.missed.push({ day: n.day, periods, box: b.photo || b });
      });
    });
    // The second look cuts the boxes out of the photo, so give them its way up.
    if (fit.turned) report.missed.forEach(m => { const { x0, x1, y0, y1 } = m.box; m.box = { x0: y0, x1: y1, y0: x0, y1: x1 }; });
    else report.missed.forEach(m => { const { x0, x1, y0, y1 } = m.box; m.box = { x0, x1, y0, y1 }; });
    // Names that move every class to another day are worth a look by the student.
    return (shift ? fit.out.map(c => markCheck({ ...c, day: RULED_DAYS[dayNumber(c.day) + shift] })) : fit.out).concat(rest);
  } catch (e) {
    console.warn('[ExtractionPipeline] Line repair skipped:', e.message);
    return aiCells;
  }
}

// "9:00 AM", "9.00", "0900" as minutes. Classes start on a multiple of five
// minutes, so anything else is a misread. Without AM or PM, 1-6 is afternoon
// and 13-23 is a 24-hour clock.
function classMinutes(hour, minute, half) {
  const h = +hour, m = +minute;
  if (h < 1 || h > (half ? 12 : 23) || m > 59 || m % 5) return null;
  if (h > 12) return h * 60 + m;
  const afternoon = half ? /^p/i.test(half) : h < 7 || h === 12;
  return (h % 12 + (afternoon ? 12 : 0)) * 60 + m;
}

// The start and end of each class column, from the header boxes. What the
// phone could not read is worked out from the next column and the usual class
// length and gap. Returns [{ from, to, read }] without the break columns, or
// null.
function columnTimes(cols, headerBoxes) {
  const list = cols.map(([x0, x1]) => ({ x0, x1, words: '', times: [], digits: false, from: null, to: null }));
  headerBoxes.forEach(b => {
    // A box over several columns is the title: its date is not a class time.
    const over = list.filter(c => boxMidX(c) > b.x0 && boxMidX(c) < b.x1), col = over[0];
    if (over.length !== 1) return;
    col.words += ` ${b.text || ''}`;
    // A class number printed beside the time ("1 10:00") is not part of it.
    const at = [...(b.text || '').matchAll(/\b(\d{1,2})(?:\s*[:.,]\s*|\s*(?!\d\d\s*[:.,]))(\d{2})(?!\d)\s*([AaPp]\.?[Mm]?)?/g)]
      .map(m => classMinutes(m[1], m[2], m[3])).filter(t => t !== null);
    col.digits = col.digits || /\d/.test(b.text || '');
    if (at.length) col.times.push({ y: boxMidY(b), at });
  });
  // Start and end in one box, or the start in an upper line and the end in a lower one.
  const ys = list.flatMap(c => c.times.filter(t => t.at.length === 1).map(t => t.y));
  const high = Math.min(...ys), low = Math.max(...ys), twoLines = low - high > 15;
  const widths = cols.map(c => c[1] - c[0]).sort((a, b) => a - b), usual = widths[widths.length >> 1];
  list.forEach(c => {
    c.isBreak = /rec|break|lunch/i.test(c.words) || (!c.digits && c.x1 - c.x0 < usual * 0.7);
    c.times.forEach(({ y, at }) => {
      if (at.length > 1) { c.from ??= at[0]; c.to ??= at[1]; }
      else if (twoLines && y > (high + low) / 2) c.to ??= at[0];
      else c.from ??= at[0];
    });
    if (c.from !== null && c.to !== null && c.to <= c.from) c.from = c.to = null;
    c.read = c.from !== null && c.to !== null;
  });
  const lengths = [], steps = [], gaps = [];
  list.forEach((c, i) => {
    const next = list[i + 1];
    if (c.read) lengths.push(c.to - c.from);
    if (!next || c.isBreak || next.isBreak) return;
    if (c.from !== null && next.from !== null) steps.push(next.from - c.from);
    if (c.to !== null && next.to !== null) steps.push(next.to - c.to);
    if (c.to !== null && next.from !== null) gaps.push(next.from - c.to);
  });
  const usualOf = (all, least, most) => {
    const fair = all.filter(n => n >= least && n <= most), times = n => fair.filter(m => m === n).length;
    return [...fair].sort((a, b) => times(b) - times(a))[0];
  };
  // From one class to the next: the gap between them, then the class itself.
  const gap = usualOf(gaps, 0, 15) || 0, step = usualOf(steps, 30, 120);
  const length = usualOf(lengths, 30, 120) || (step && step - gap);
  if (!length) return null;
  // Each pass can reach one column further from a time that was read.
  list.forEach(() => list.forEach((c, i) => {
    if (c.isBreak) return;
    const prev = list[i - 1], next = list[i + 1];
    if (c.from === null) c.from = c.to !== null ? c.to - length : prev && !prev.isBreak && prev.to !== null ? prev.to + gap : null;
    if (c.to === null) c.to = c.from !== null ? c.from + length : next && !next.isBreak && next.from !== null ? next.from - gap : null;
  }));
  const classes = list.filter(c => !c.isBreak);
  const inOrder = classes.every((c, i) => c.from !== null && c.to !== null && (!i || c.from >= classes[i - 1].to));
  return classes.length >= 2 && inOrder ? classes : null;
}

// Read on this phone: the whole table laid out from its lines, so a day name
// or a time the phone could not read is worked out from its neighbours. Needs
// two day names or more, all agreeing, and enough times to know the class length. Cells
// that rest on something worked out carry .filled. null = use the plain layout.
function layoutRuledByLines(cells, facultyLegend = {}) {
  const flat = straightenBoxes(cells), levels = clusterLines(flat, 'y', 9), longest = Math.max(...levels.map(l => l.weight));
  const middle = list => list.slice().sort((a, b) => a - b)[list.length >> 1];
  const tall = b => b.y1 - b.y0;
  const sameColumn = (a, b) => Math.abs(boxMidX(a) - boxMidX(b)) < 15 && Math.abs((a.x1 - a.x0) - (b.x1 - b.x0)) < 25;
  const words = flat.map(b => ({ b, day: RULED_DAYS.findIndex(d => ruledDayOf(b).toLowerCase().startsWith(d.toLowerCase())) })).filter(n => n.day >= 0);
  // The day column is the one with the most day names.
  const named = words.map(n => words.filter(m => sameColumn(n.b, m.b))).sort((a, b) => b.length - a.length)[0] || [];
  if (named.length < 2) return null;
  const dayHeight = middle(named.map(n => tall(n.b)));
  const isLabel = b => named.some(n => sameColumn(n.b, b));
  const oneDayTall = b => Math.abs(tall(b) - dayHeight) < dayHeight * 0.4;
  let rows = bandsBetween(levels.filter(l => l.weight >= longest * 0.3), 14);
  // A day split into lines of lab groups has one name beside them all: one row.
  // A taller box with no day read in it may be two days, so it stays split.
  flat.filter(b => isLabel(b) && (named.some(n => n.b === b) || oneDayTall(b))).forEach(b => {
    const over = bandsCovered(b.y0, b.y1, rows), from = over[0], to = over[over.length - 1];
    if (over.length > 1) rows = [...rows.slice(0, from), [rows[from][0], rows[to][1]], ...rows.slice(to + 1)];
  });
  // A band much thinner than a day is one line seen twice.
  rows = rows.filter(r => r[1] - r[0] >= dayHeight * 0.35);
  const rowOf = b => rows.findIndex(r => boxMidY(b) > r[0] && boxMidY(b) < r[1]);
  // The row Monday is (or would be) on. Every name read must agree on it.
  const placed = named.filter(n => rowOf(n.b) >= 0), labels = placed.map(n => n.b), read = new Set(placed.map(n => n.day));
  if (read.size < 2 || new Set(placed.map(n => rowOf(n.b) - n.day)).size > 1) return null;
  const monday = rowOf(labels[0]) - placed[0].day;
  if (monday < 1) return null;
  let last = Math.max(...read);
  // Days after the last name read: the same box again, one row down.
  while (last < 5 && flat.some(b => rowOf(b) === monday + last + 1 && isLabel(b) && b.hasInk && oneDayTall(b))) last++;

  const top = rows[monday][0], bottom = rows[monday + last][1], right = Math.max(...labels.map(b => b.x1));
  const here = flat.filter(b => boxMidY(b) > rows[Math.max(0, monday - 3)][0] && boxMidY(b) < bottom);
  const cols = bandsBetween(clusterLines(here, 'x', 14).filter(l => l.n >= 2 && l.weight >= 50), 20).filter(c => (c[0] + c[1]) / 2 > right);
  const classes = cols.length ? columnTimes(cols, here.filter(b => boxMidY(b) < top && b.x0 > right - 10)) : null;
  if (!classes) return null;
  const clock = m => `${(Math.floor(m / 60) + 11) % 12 + 1}:${String(m % 60).padStart(2, '0')} ${m >= 720 ? 'PM' : 'AM'}`;
  const schedule = [], shape = learnCellShape(cells);
  here.filter(b => boxMidY(b) > top && b.x0 > right - 10 && b.text).forEach(b => {
    const day = rowOf(b) - monday, periods = classes.map((c, i) => (boxMidX(c) > b.x0 && boxMidX(c) < b.x1 ? i + 1 : 0)).filter(Boolean);
    const entries = day >= 0 && periods.length ? splitRuledCell(b.text, facultyLegend, shape) : [];
    if (!entries.length) return;
    const filled = !read.has(day) || periods.some(n => !classes[n - 1].read);
    schedule.push({ day: standardizeTimetableDay(RULED_DAYS[day].toLowerCase()), periods, entries, confidence: b.confidence, filled, photo: b.ink });
  });
  return { periods: classes.map((c, i) => ({ n: i + 1, start: clock(c.from), end: clock(c.to) })), schedule };
}

// How far the ruling lines still lean after the app's own straightening
// (which works on a 320 px thumbnail and can leave a degree or two): the
// angle, in the same convention as detectSkewAngle, at which dark pixels
// line up into the sharpest horizontal rows. Searched within +/-4 degrees;
// 0 for a page with too little ink to tell.
function estimateRuledSkew(gray, W, H) {
  const hist = new Uint32Array(256);
  for (let i = 0; i < gray.length; i += 7) hist[gray[i]]++;
  let total = 0, acc = 0, bg = 255;
  for (let v = 0; v < 256; v++) total += hist[v];
  for (let v = 0; v < 256; v++) { acc += hist[v]; if (acc >= total / 2) { bg = v; break; } }
  // Every row, every third pixel (offset per row): sampling every other row
  // would make 0 degrees score twice as high as any other angle.
  const xs = [], ys = [];
  for (let y = 0; y < H; y++) {
    for (let x = (y * 7) % 3; x < W; x += 3) {
      if (gray[y * W + x] < bg - 50) { xs.push(x - W / 2); ys.push(y - H / 2); }
    }
  }
  if (xs.length < 200) return 0;
  const diag = Math.ceil(Math.hypot(W, H));
  const bins = new Float64Array(diag * 2 + 2);
  const score = deg => {
    const r = deg * Math.PI / 180, s = Math.sin(r), c = Math.cos(r);
    bins.fill(0);
    for (let k = 0; k < xs.length; k++) bins[Math.round(xs[k] * s + ys[k] * c) + diag]++;
    let e = 0;
    for (let b = 0; b < bins.length; b++) e += bins[b] * bins[b];
    return e;
  };
  let best = 0, bestScore = score(0);
  for (let t = -40; t <= 40; t++) {
    const s = score(t / 10);
    if (s > bestScore) { bestScore = s; best = t / 10; }
  }
  return best;
}

// Ruled boxes for the photo the AI is reading (no OCR, just the lines).
// The returned array also carries .canvas (the straightened picture the
// boxes are measured on), so a box can be cut out of it later, and .lum
// (its brightness at x, y), to look for a divider the glare half hid.
async function findRuledCellsInDataUrl(dataUrl) {
  const img = await new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('Failed to load image for the line finder'));
    image.src = dataUrl;
  });
  // The line finder and fitAiCellsToRuledGrid's distances are tuned on
  // photos about 1600 px across, so bigger photos are scaled down to that.
  const scale = Math.min(1, 1600 / Math.max(img.width, img.height));
  const W = Math.round(img.width * scale), H = Math.round(img.height * scale);
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, 0, 0, W, H);
  const grayOf = () => {
    const rgba = ctx.getImageData(0, 0, W, H).data;
    const g = new Uint8Array(W * H);
    for (let i = 0; i < W * H; i++) g[i] = rgba[i * 4];
    return g;
  };
  let gray = grayOf();
  // A grid still leaning more than ~1.5 degrees breaks into slivers in the
  // line finder, so straighten what is left first.
  const angle = estimateRuledSkew(gray, W, H);
  if (Math.abs(angle) >= 0.3) {
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, W, H);
    ctx.save();
    ctx.translate(W / 2, H / 2);
    ctx.rotate(angle * Math.PI / 180);
    ctx.drawImage(img, -W / 2, -H / 2, W, H);
    ctx.restore();
    gray = grayOf();
  }
  const boxes = findRuledCells(gray, W, H);
  boxes.canvas = canvas;
  boxes.lum = (x, y) => (x < 0 || y < 0 || x >= W || y >= H ? 255 : gray[y * W + x]);
  return boxes;
}

// Reads again, in one small AI call, the written boxes the AI skipped on
// its first look: each box is cut out of the straightened photo, numbered,
// and stacked into one strip. Returns grid cells ({ day, periods, entries })
// for the boxes that hold a class; [] if anything goes wrong.
const MISSED_CELLS_MAX = 6;
async function readMissedCells(canvas, missed) {
  if (!canvas || !Array.isArray(missed) || !missed.length || missed.length > MISSED_CELLS_MAX) return [];
  const ZOOM = 2, LABEL = 60, GAP = 24;
  const crops = missed.map(m => ({ m, w: Math.round((m.box.x1 - m.box.x0) * ZOOM), h: Math.round((m.box.y1 - m.box.y0) * ZOOM) }));
  const strip = document.createElement('canvas');
  strip.width = LABEL + Math.max(...crops.map(c => c.w));
  strip.height = crops.reduce((a, c) => a + c.h + GAP, GAP);
  const sctx = strip.getContext('2d');
  sctx.fillStyle = '#fff';
  sctx.fillRect(0, 0, strip.width, strip.height);
  sctx.imageSmoothingQuality = 'high';
  sctx.fillStyle = '#000';
  sctx.font = 'bold 32px sans-serif';
  sctx.textBaseline = 'middle';
  let y = GAP;
  crops.forEach((c, i) => {
    sctx.fillText(String(i + 1), 12, y + c.h / 2);
    sctx.drawImage(canvas, c.m.box.x0, c.m.box.y0, c.m.box.x1 - c.m.box.x0, c.m.box.y1 - c.m.box.y0, LABEL, y, c.w, c.h);
    y += c.h + GAP;
  });
  const dataUrl = strip.toDataURL('image/jpeg', 0.9);
  strip.width = 1;
  strip.height = 1;
  const prompt = `This picture shows ${missed.length} cells cut out of one college timetable, numbered 1 to ${missed.length} on the left. Read each cell. Return ONLY this JSON, with exactly one object per number, in order:
{ "schedule": [ { "cell": 1, "entries": [ { "subject": "", "code": "", "teacher": "", "room": "", "batch": "", "type": "lecture", "isUncertain": false } ] } ] }
A cell listing several classes (different batches, e.g. "OOP-A2 APP-B2") gets one entry per class. "code" is the short subject code as written; words like LECT. or LAB are not part of it; "type" is "lab" for a batch class or one marked LAB, otherwise "lecture". A cell that is blank or only says recess, break or lunch gets "entries": [].`;
  try {
    const result = await AIService.extractStructuredFromImage(dataUrl.split(',')[1], 'image/jpeg', prompt);
    const out = [];
    (result && Array.isArray(result.schedule) ? result.schedule : []).forEach((r, i) => {
      const n = parseInt(r && r.cell, 10);
      const m = missed[Number.isFinite(n) && n >= 1 && n <= missed.length ? n - 1 : i];
      const entries = (r && Array.isArray(r.entries) ? r.entries : []).filter(e => e && (e.code || e.subject)
        && !/^(recess|break|lunch|tea|interval)\b/i.test(String(e.subject || e.code)));
      if (m && entries.length && !out.some(o => o.m === m)) out.push({ m, cell: { day: m.day, periods: m.periods.slice(), entries } });
    });
    return out.map(o => o.cell);
  } catch (e) {
    console.warn('[ExtractionPipeline] Second look at skipped cells failed:', e.message || e);
    return [];
  }
}

// Reads a ruled timetable cell by cell. Returns review rows, or [] when the
// photo has no usable ruled grid.
async function readRuledTimetable(preprocessedDataUrl, worker, existingSubjects = [], facultyLegend = {}, subjectLegend = {}, report = {}) {
  const img = await new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('Failed to load preprocessed image for the ruled-table read'));
    image.src = preprocessedDataUrl;
  });
  const W = img.width, H = img.height;
  const page = document.createElement('canvas');
  page.width = W;
  page.height = H;
  const ctx = page.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(img, 0, 0);
  const rgba = ctx.getImageData(0, 0, W, H).data;
  const gray = new Uint8Array(W * H);
  for (let i = 0; i < W * H; i++) gray[i] = rgba[i * 4];
  const cells = findRuledCells(gray, W, H);
  const inked = cells.filter(c => c.hasInk);
  // Fewer than this is not a timetable grid; many more would take minutes.
  if (inked.length < 12 || inked.length > 250) return [];

  const MARGIN = 20;
  const crop = document.createElement('canvas');
  const cropCtx = crop.getContext('2d');
  for (let i = 0; i < inked.length; i++) {
    const c = inked[i];
    updateTimetableLoadingModal(`Reading the table cell by cell (${i + 1} of ${inked.length})...`);
    // Cancel takes the loading screen down (and late updates don't bring it
    // back): stop reading rather than finish a scan nobody is waiting for.
    if (!document.getElementById('tt-loading-backdrop')) return [];
    const left = Math.max(c.x0 + 2, c.ink.x0 - 4), top = Math.max(c.y0 + 2, c.ink.y0 - 4);
    const w = Math.min(c.x1 - 1, c.ink.x1 + 5) - left, h = Math.min(c.y1 - 1, c.ink.y1 + 5) - top;
    if (w < 4 || h < 4) continue;
    // Small print often reads right only when larger: an unsure cell gets
    // two more tries and keeps the surest.
    for (const scale of [2, 3, 4]) {
      crop.width = w * scale + MARGIN * 2;
      crop.height = h * scale + MARGIN * 2;
      cropCtx.fillStyle = '#fff';
      cropCtx.fillRect(0, 0, crop.width, crop.height);
      cropCtx.imageSmoothingQuality = 'high';
      cropCtx.drawImage(page, left, top, w, h, MARGIN, MARGIN, w * scale, h * scale);
      // One line of small print reads better when the reader is told it is one line.
      const oneLine = h < 34 && scale > 2;
      if (oneLine) await worker.setParameters({ tessedit_pageseg_mode: '7' });
      const { data } = await worker.recognize(crop.toDataURL('image/png')).finally(() => oneLine && worker.setParameters({ tessedit_pageseg_mode: '6' }));
      if (!c.confidence || data.confidence > c.confidence) {
        c.text = (data.text || '').trim();
        c.confidence = data.confidence || 0;
      }
      if (c.confidence >= 80) break;
    }
  }

  report.boxes = inked;
  return rowsFromRuledCells(inked, existingSubjects, facultyLegend, subjectLegend);
}

// Why a read on this phone came out poor, so the student hears what would help:
//   'across'      the days run across the top
//   'shared'      several classes on one sheet, each named again under every day
//   'unreadable'  the reader was unsure of most of the table
//   ''            none of these, or no table lines to judge by
// The layout goes first: a closer photo of it would not help. On the twelve kit
// pictures the middle box was 31 and 53 of 100 sure on the two unreadable ones
// and 76 or more on the rest.
function phoneReadProblem(cells) {
  const boxes = (cells || []).filter(c => c.hasInk);
  if (!boxes.length) return '';
  const days = boxes.filter(ruledDayOf);
  const inRowWith = a => new Set(days.filter(b => Math.abs(boxMidY(a) - boxMidY(b)) < (a.y1 - a.y0) / 2).map(ruledDayOf)).size;
  if (days.some(a => inRowWith(a) >= 3)) return 'across';

  // Three or more names that come round in the same order: departments under every
  // day (three times or more), or the day names again for a second table. Lab groups
  // and breaks do it on one class's own sheet; rotating labs change order.
  const label = c => {
    const word = (c.text || '').toLowerCase().replace(/[^a-z0-9]/g, '').replace(/^(?:batch|group|grp)/, '');
    return /^[a-z]{2}/.test(word) && !/^(?:break|lunch|recess|tea|interval)/.test(word) ? word : '';
  };
  const comesRound = a => {
    const column = boxes.filter(b => Math.abs(boxMidX(a) - boxMidX(b)) < 15 && Math.abs((a.x1 - a.x0) - (b.x1 - b.x0)) < 25)
      .sort((p, q) => p.y0 - q.y0).map(label).filter(Boolean);
    const times = new Map();
    column.forEach(w => times.set(w, (times.get(w) || 0) + 1));
    const names = [...times.keys()].filter(w => times.get(w) >= (ruledDayOf({ text: w }) ? 2 : 3));
    const order = column.map(w => names.indexOf(w)).filter(i => i >= 0);
    return names.length >= 3 && order.filter((n, i) => i && n <= order[i - 1]).length < Math.max(...names.map(w => times.get(w)));
  };
  if (boxes.some(comesRound)) return 'shared';

  return middleSure(boxes) < 60 ? 'unreadable' : '';
}

// The part of the photo that shows why: the row of day names, the corner with the
// departments, or the middle of the table. As wide a strip as the screen draws.
function problemSpot(problem, boxes) {
  const inside = boxes.filter(b => b.hasInk), low = (list, key) => Math.min(...list.map(b => b[key]));
  const wide = problem === 'unreadable' ? 480 : 760, tall = wide / 3.2;
  const x0 = problem === 'unreadable' ? (low(inside, 'x0') + Math.max(...inside.map(b => b.x1)) - wide) / 2 : low(inside, 'x0') - 4;
  const y0 = problem === 'unreadable' ? (low(inside, 'y0') + Math.max(...inside.map(b => b.y1)) - tall) / 2
    : low(problem === 'across' ? inside.filter(ruledDayOf) : inside, 'y0') - 6;
  return { x0, y0, x1: x0 + wide, y1: y0 + tall };
}

// How sure the reader was of the middle box, out of 100.
function middleSure(boxes) {
  const sure = (boxes || []).map(c => c.confidence || 0).sort((a, b) => a - b);
  return sure[sure.length >> 1] ?? 0;
}

// The table's boxes, with their text, as the review's rows.
function rowsFromRuledCells(cells, existingSubjects, facultyLegend, subjectLegend) {
  const legends = readRuledLegends(cells);
  const faculty = { ...facultyLegend, ...legends.faculty };
  // The whole-page read gets long subject names right more often.
  const subjects = { ...legends.subjects, ...subjectLegend };
  const layout = layoutRuledByLines(cells, faculty) || layoutRuledTimetable(cells, faculty);
  if (!layout) return [];
  tidyRuledNames(layout.schedule);

  // MDM is a standard course heading that no legend lists (read as "mom").
  const codes = [...new Set(['MDM', ...Object.keys(subjects), ...layout.schedule.flatMap(c => c.entries.map(e => e.subject))])]
    .filter(code => /^[A-Z]{2,5}$/.test(code));
  layout.schedule.forEach(cell => {
    cell.entries = cell.entries.map(e => {
      // "oor" beside other cells reading "OOP": lowercase marks a misread.
      const near = /^[A-Za-z]{3,5}$/.test(e.subject) && /[a-z]/.test(e.subject)
        ? codes.filter(code => code.length === e.subject.length
          && [...code].filter((ch, i) => ch !== e.subject[i].toUpperCase()).length <= 1)
        : [];
      if (near.length === 1) e = { ...e, subject: near[0], guessed: true };
      const norm = normalizeScannedSubject(e.subject, existingSubjects, e.batch ? 'lab' : null, faculty, subjects);
      // Initials one letter off the only close name in the staff list ("SNG" for "SDG").
      const staff = !e.teacher || faculty[e.teacher] ? [] : Object.keys(faculty)
        .filter(k => k.length === e.teacher.length && [...k].filter((ch, i) => ch !== e.teacher[i]).length === 1);
      if (staff.length === 1) e = { ...e, teacher: staff[0] };
      return {
        subject: norm.canonicalName,
        code: norm.canonicalCode || (/^[A-Z][A-Z0-9-]{1,5}$/.test(e.subject) ? e.subject : ''),
        teacher: faculty[e.teacher] || (RULED_TITLE.test((e.teacher || '').split(' ')[0]) ? e.teacher : e.teacher ? `Prof. ${e.teacher}` : norm.teacher),
        room: e.room || norm.room,
        type: norm.classType,
        batches: e.batch ? e.batch.split(', ') : norm.batches,
        isUncertain: !!e.guessed || !!norm.fuzzyMatchApplied || cell.confidence < 70,
        // Says Check in the review, without counting against how well the photo was read.
        ...(cell.filled || e.doubt || nameLooksJoined(e.subject)
          || (!RULED_CODE.test(e.subject) && looksLikeJunkTimetableRow({ subject: norm.canonicalName })) ? { filled: true } : {})
      };
    });
  });
  return mergeAdjacentDuplicatePeriods(expandGridCellsToScheduleRows(layout.periods, layout.schedule));
}

// The on-device result's confidence gate (see extractTimetableFromImage):
// at least 6 rows, under 40% flagged uncertain or junk, on 3+ days.
function deterministicPassesConfidenceGate(schedule) {
  const rows = schedule || [];
  if (rows.length < 6) return false;
  const uncertainRatio = rows.filter(r => r.isUncertain || looksLikeJunkTimetableRow(r)).length / rows.length;
  return uncertainRatio < 0.4 && new Set(rows.map(r => r.day)).size >= 3;
}

function looksLikeJunkTimetableRow(row) {
  const subject = String(row?.subject || '').trim();
  if (!subject || /^general subject$/i.test(subject)) return true;
  const hm = String(row.time || '').match(/^(\d{1,2}):(\d{2})/);
  if (hm && Number(hm[1]) < 6) return true;                                 // no classes between midnight and 6 AM
  const tokens = subject.split(/[\s,/|]+/).filter(Boolean);
  if (tokens.length > 8) return true;                                       // several cells glued together
  // Room / batch codes: 6102CR, W101, A1043, B212A, B1 (not OE-1 or EM-I).
  const isCode = t => /^(?:[A-Za-z]{0,3}\d{2,}[A-Za-z]{0,3}|[A-Za-z]\d)$/.test(t);
  const words = tokens.filter(t => !isCode(t) && /[A-Za-z]/.test(t));
  const codes = tokens.filter(isCode).length;
  if (words.join('').replace(/[^A-Za-z]/g, '').length < 2) return true;     // "c", "T1", nothing but codes
  if (codes >= 2 && codes > words.length) return true;                      // mostly room numbers
  if (words.length >= 2 && words.every(w => w.replace(/[^A-Za-z]/g, '').length === 1)) return true; // "R R"
  return false;
}

// Two different classes at overlapping times on one day, when either has no Lab
// group: one of them was read wrong. Returns those rows. The review screen
// marks them "Check"; nothing is removed. Labs for B1 and B2 side by side are
// normal, and a break inside a class has its own check (previewBreakOverlaps).
function classClashes(rows) {
  return new Set((rows || []).filter(r => clashesWith(r, rows).length));
}

// The classes one row clashes with.
function clashesWith(row, rows) {
  const isClass = r => !isBreakEntry(r) && String(r.subject || '').trim();
  const name = r => String(r.subject).toLowerCase().replace(/\s+/g, ' ').trim();
  const forEveryone = r => !classRowGroups(r).length;
  return isClass(row) ? rows.filter(r => r !== row && isClass(r) && name(r) !== name(row)
    && (forEveryone(row) || forEveryone(r)) && classRowsOverlap(row, r)) : [];
}

// The online reader's answer as review rows ([] when it holds nothing usable).
// report.linesUnclear is set when the table's lines could not check the times.
async function visionAnswerToRows(visionResult, preprocessedDataUrl, onSecondLook, report = {}) {
  if (!visionResult || !Array.isArray(visionResult.schedule) || !visionResult.schedule.length) return [];
  // Grid-cell response (the requested format) -> rows with times from
  // the header; a model that ignored it and returned flat rows is
  // still accepted exactly as before.
  const isGridCells = Array.isArray(visionResult.periods)
    && visionResult.schedule.some(c => c && Array.isArray(c.periods) && Array.isArray(c.entries));
  let gridCells = visionResult.schedule;
  if (isGridCells) {
    try {
      const boxes = await findRuledCellsInDataUrl(preprocessedDataUrl);
      gridCells = await fitAiCellsToRuledGrid(visionResult.periods, gridCells, boxes, report);
      // Written boxes the AI skipped get one more, small look.
      if (report.missed && report.missed.length) {
        onSecondLook();
        gridCells = gridCells.concat(await readMissedCells(boxes.canvas, report.missed));
      }
    } catch (e) {
      console.warn('[ExtractionPipeline] Line finder skipped:', e.message);
    }
  }
  const visionRows = isGridCells
    ? expandGridCellsToScheduleRows(visionResult.periods, gridCells, visionResult.columns, true)
    : visionResult.schedule;
  // Same back-to-back duplicate merge the on-device grid path already
  // applies (v156) -- e.g. two printed PBST periods become one 2-hour
  // block. Previously only the on-device path got this, so it never
  // reached AI-path scans, which is what real scans use.
  return mergeAdjacentDuplicatePeriods(sanitizeAiScheduleRows(visionRows));
}

// readMode: only 'online' sends the photo (or the text read from it) to the
// online reader; anything else keeps it on the phone and flags the result
// 'device' so the preview asks for every row to be checked.
// 'online' always asks the online reader: a phone read can look confident and
// still be wrong (a clear 24-class table gave 12, at wrong times, 2026-12-25).
//   Gemini answered      -> its rows
//   a backup AI answered -> the phone's rows if they are good, else the backup's
//   nothing usable       -> the phone's best rows (or its text, repaired)
//   offline              -> the phone's best rows; nothing is sent
// Every line but the first asks the student to check every row.
async function extractTimetableFromImage(base64Data, mimeType, readMode = 'device') {
  const existingSubjects = getSubjectList();

  updateTimetableLoadingModal("Preprocessing timetable image (adaptive contrast, scaling)...");
  const shown = {};
  const preprocessedDataUrl = await preprocessImageForOCR(base64Data, mimeType, readMode === 'device' ? shown : null);
  
  updateTimetableLoadingModal("Scanning timetable text with local OCR...");
  const worker = await getTesseractWorker();
  const ocrResult = await worker.recognize(preprocessedDataUrl);

  // Diagnostic-only: surfaces exactly what Tesseract itself read off this
  // image, before any grid/parsing logic touches it -- the single fastest
  // way to tell "OCR read the photo badly" apart from "OCR read it fine but
  // parsing/mapping mangled it after". Cheap, console-only, no UI/behavior
  // impact; safe to leave in permanently the way the existing
  // [TesseractWorker]/[TimetableUpload] logs already are.
  console.log('[TimetableOCR] Raw Tesseract text:\n' + (ocrResult.data?.text || '(empty)'));
  console.log('[TimetableOCR] Raw word list (text @ confidence):',
    (ocrResult.data?.words || []).map(w => `"${w.text}"@${Math.round(w.confidence)}`).join('  '));

  // Parsed once, up front, from the first pass's own word list: many real
  // timetables print a "Name of the faculty" legend below the grid mapping
  // short initials (e.g. "VAK") used inside cells to the actual faculty
  // member's full name. See parseFacultyLegend's own comment for the
  // detection/parsing details -- this is deliberately independent of
  // Stage A/C/D's retries below, since the legend's physical position
  // never depends on how the grid itself gets recovered.
  const facultyLegend = parseFacultyLegend(ocrResult.data?.words);
  const subjectLegend = parseSubjectAbbreviationLegend(ocrResult.data?.words);

  // AI structured repair fallback (only if user has configured an API key
  // for at least one vision/text provider)
  const readOnline = readMode === 'online';
  const hasGroqKey = readOnline && AIService.hasProvider('groq');
  const hasGeminiKey = readOnline && AIService.hasProvider('gemini');
  const hasOpenRouterKey = readOnline && AIService.hasProvider('openrouter');

  // Legends were already parsed from this same image by the Tesseract pass
  // above (facultyLegend/subjectLegend) -- hand them to the AI as a hint
  // instead of making it re-derive every abbreviation from pixels alone.
  // Deliberately phrased as "may be incomplete" since this first-pass OCR
  // read can itself be wrong; the model should verify against the photo,
  // not trust it blindly.
  const legendHint = (subjectLegend?.length || facultyLegend?.length)
    ? `\n\nA prior OCR pass already read a legend from this same image (may be incomplete or contain misreads -- verify against the photo, don't trust it blindly):\nSubject abbreviations: ${JSON.stringify(subjectLegend || [])}\nFaculty codes: ${JSON.stringify(facultyLegend || [])}`
    : '';

  // The vision call's image and prompt depend only on this first pass
  // (preprocessedDataUrl, ocrResult text, the legends above), none of which
  // Stages A-D below change (they only touch ocrResult.data.words). So it
  // can start here and run while those on-device retries do, instead of
  // after them: same request, same answer, sooner.
  let visionStepName = null;
  let visionStepVisible = false;
  let geminiAnswered = false;
  const offline = typeof navigator !== 'undefined' && navigator.onLine === false;
  const canAskOnline = !offline && (hasGeminiKey || hasGroqKey || hasOpenRouterKey);
  const startVisionRead = () => {
    const request = (async () => {
      // The vision call asks for the GRID (which header columns each cell
      // covers), not clock times per row: the app computes times itself from
      // the printed header (expandGridCellsToScheduleRows). Measured on the
      // real SY-AIDS test-kit scan with the same model: the flat "time/end per
      // row" format read every cell correctly but cut most two-period merged
      // cells (MDM 3-5, the 10-12 lab blocks) to their first hour -- 74%
      // recall -- because the model had to derive each merged cell's end
      // time itself. The text-only repair path below keeps the flat format.
      const visionPrompt = VISION_GRID_INSTRUCTION + legendHint + `

The attached image is a photo of the same college timetable the OCR text below was read from. Use the image as the primary source of truth -- the OCR text is only a rough, possibly-garbled hint of what it contains, since it came from a classical OCR engine that may have misread skewed, poorly-lit, or handwritten text.

Rough OCR text (may be inaccurate):
${ocrResult.data.text || ''}`;
      // Reuse the already-preprocessed image (deskewed, contrast-enhanced,
      // capped at 2000px -- see preprocessImageForOCR above) instead of the
      // raw camera upload. Phone photos are routinely 3-8MB before this;
      // that full-size file was being base64-uploaded, unmodified, to every
      // vision provider on every scan. Smaller payload = faster network
      // transfer + faster model-side image processing, with no accuracy
      // loss since it's the exact same image Tesseract itself already reads.
      // Capped at 1600px on the long side for the upload only (Tesseract
      // keeps 2000px): a WhatsApp photo is already 1600px, so it loses
      // nothing, while a full camera photo costs fewer image tokens. Groq's
      // free tier allows 8,000 tokens a minute, so a 2000px photo plus the
      // answer left room for about one scan a minute there.
      const visionDataUrl = await reencodeDataUrl(preprocessedDataUrl, mimeType, 0.9, VISION_UPLOAD_MAX_DIM);
      const preprocessedBase64 = visionDataUrl.split(',')[1];
      // Provider names only reach the loading screen once the scan is actually
      // waiting on the AI, so they don't overwrite the on-device stage messages.
      const answer = await AIService.extractStructuredFromImage(preprocessedBase64, mimeType, visionPrompt, name => {
        visionStepName = name;
        if (visionStepVisible) updateTimetableLoadingModal(`Reading the photo with AI (${name})...`);
      });
      const report = {};
      const schedule = await visionAnswerToRows(answer, preprocessedDataUrl, () => {
        if (visionStepVisible) updateTimetableLoadingModal('Taking a second look at a few cells...');
      }, report);
      if (!schedule.length) return null;
      const backup = !!visionStepName && visionStepName !== 'Gemini';
      geminiAnswered = !backup;
      return { schedule, backup, linesUnclear: !!report.linesUnclear };
    })();
    return request.catch(err => {
      console.warn('[ExtractionPipeline] Vision AI read failed on every configured provider:', err);
      return null;
    });
  };
  // Always asked, however good the phone's read looks (see readMode above).
  // Stages A-D below run while it is on its way, so a failed online read costs
  // no extra wait, and stop once Gemini has answered: their result is only a
  // fallback here.
  const visionRead = canAskOnline ? startVisionRead() : null;

  // Stage A: if the first pass found day labels but essentially no usable
  // time-range tokens, retry OCR on just the header band (cropped +
  // upscaled) before handing off to the deterministic parser. Only
  // triggers on an already-failing first pass, so a normal/clean scan is
  // completely unaffected.
  try {
    const firstPassWords = mapRawOcrWordsForDetection(ocrResult.data?.words);
    const { dayTokens: firstPassDayTokens, timeTokens: firstPassTimeTokens } = detectDayAndTimeTokens(firstPassWords);
    if (!geminiAnswered && firstPassDayTokens.length >= 1 && firstPassTimeTokens.length <= 1) {
      updateTimetableLoadingModal("Re-scanning header row for class times...");
      const recoveredWords = await reOcrHeaderBandForTimeTokens(preprocessedDataUrl, worker, firstPassDayTokens);
      if (recoveredWords.length > 0) {
        // Prepended, not appended: a clean recovered token never looks
        // ahead past itself once it self-validates (see note above), so
        // placing it before the rest of the words means nothing already
        // in the array can accidentally window-match into it either.
        ocrResult.data.words = [...recoveredWords, ...(ocrResult.data.words || [])];
      }
    }
  } catch (err) {
    console.warn("[TimetableParser] Header-band retry OCR failed, continuing with first-pass data:", err);
  }

  // Stage D: if at least two day labels were found but the topmost one
  // isn't Monday and no Monday token exists anywhere yet, a leading row
  // may have been swallowed entirely -- this happens on real photos where
  // Monday's row sits with no visual gap against the header band above it.
  // A full-width crop of that band (like Stage A's) drags in the whole
  // multi-column numeric header table alongside the lone day label and
  // confuses PSM 6 into producing nothing usable there (verified
  // empirically); cropping just the day-label column's own width for an
  // estimated one-row-height band above the topmost known day avoids that
  // and reliably recovers the label. Requires >=2 day tokens so a row
  // spacing can be estimated; degrades to a no-op otherwise.
  //
  // Generalized from "missing Monday only": the first pass can drop ANY
  // day label, not just a leading one. Verified on the real SY-AIDS
  // test-kit scan: PSM 6 read WEDNESD/THURSDAY/FRIDAY/SATURDAY but dropped
  // both MONDAY and TUESDAY (each sits vertically centred between two
  // lines of cell text), so the old one-row band above Wednesday only ever
  // saw TUESDAY -- which it ignored for not being Monday -- and both rows'
  // classes were lost. Now the whole day-label column is re-read, spanning
  // as many rows above the topmost / below the bottommost known day as
  // weekdays could be missing there, and every weekday not already found is
  // added back, subject to the same >40 confidence bar plus a weekday-order
  // check against the days already found (so a stray substring match in
  // the wrong place can't be adopted).
  try {
    const WEEK = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    const postHeaderWords = mapRawOcrWordsForDetection(ocrResult.data?.words);
    const { dayTokens: postHeaderDayTokens } = detectDayAndTimeTokens(postHeaderWords);
    const known = new Map();
    postHeaderDayTokens.forEach(d => {
      const prev = known.get(d.stdDay);
      if (!prev || (d.word.conf || 0) > (prev.word.conf || 0)) known.set(d.stdDay, d);
    });
    // Only days missing BEFORE the last day found (leading or middle gaps)
    // trigger this. A missing trailing day (e.g. Saturday on a Mon-Fri
    // timetable) is ambiguous and never guessed at, so a normal scan pays
    // no extra OCR pass.
    const bottomIdx = Math.max(...[...known.keys()].map(d => WEEK.indexOf(d)));
    const missingDays = WEEK.filter((d, i) => !known.has(d) && i < bottomIdx);
    if (!geminiAnswered && known.size >= 2 && missingDays.length > 0) {
      const sortedDays = [...known.values()].sort((a, b) => a.cy - b.cy);
      const ySpread = sortedDays[sortedDays.length - 1].cy - sortedDays[0].cy;
      const xSpread = Math.max(...sortedDays.map(d => d.cx)) - Math.min(...sortedDays.map(d => d.cx));
      const gaps = sortedDays.slice(1).map((d, i) => d.cy - sortedDays[i].cy).filter(g => g > 10);
      const rowSpacing = gaps.length ? Math.min(...gaps) : 0;
      // Days stacked vertically (Layout A) only -- same effective condition
      // the old version had via its rowSpacing > 10 guard.
      if (rowSpacing > 10 && ySpread > xSpread) {
        const topmost = sortedDays[0];
        const bottommost = sortedDays[sortedDays.length - 1];
        const rowsAbove = Math.max(0, WEEK.indexOf(topmost.stdDay));
        const dayLabelWidth = Math.max(...sortedDays.map(d => d.word.bbox.x1));
        const candidateBbox = {
          x0: 0,
          y0: Math.max(0, topmost.word.bbox.y0 - rowsAbove * rowSpacing - 20),
          x1: dayLabelWidth + 40,
          y1: bottommost.word.bbox.y1 + 20
        };
        if (candidateBbox.y1 > candidateBbox.y0) {
          updateTimetableLoadingModal("Re-scanning the day column for missing day rows...");
          // A full-page sparse-text (PSM 11) pass, filtered to the day-label
          // column window below -- NOT a cropped re-OCR. Verified on the
          // real SY-AIDS scan: a crop of that column, at any bounds or PSM,
          // read only "SATURDAY" (the boxed cells read as non-text once
          // isolated and upscaled), while the full-page PSM 11 pass read all
          // six labels at their true positions (MONDAY@96, TUESDAY@96...).
          let sparseWords = [];
          try {
            await worker.setParameters({ tessedit_pageseg_mode: '11' });
            const sparse = await worker.recognize(preprocessedDataUrl);
            sparseWords = sparse?.data?.words || [];
          } finally {
            await worker.setParameters({ tessedit_pageseg_mode: '6' });
          }
          const recoveredDayWords = sparseWords
            .map(w => ({ text: w.text, bbox: w.bbox, confidence: w.confidence }))
            .filter(w => w.bbox && isBboxInsideRegion(w.bbox, candidateBbox));
          const bestRecovered = new Map();
          recoveredDayWords.forEach(w => {
            const cleanWord = (w.text || '').toLowerCase().replace(/[^a-z]/g, '');
            const std = cleanWord.length >= 3 ? standardizeTimetableDay(cleanWord) : '';
            if (!std || !missingDays.includes(std) || (w.confidence || 0) <= 40) return;
            const cy = ((w.bbox?.y0 || 0) + (w.bbox?.y1 || 0)) / 2;
            const orderOk = [...known.values()].every(k => {
              const ki = WEEK.indexOf(k.stdDay), si = WEEK.indexOf(std);
              return ki < si ? k.cy < cy : k.cy > cy;
            });
            if (!orderOk) return;
            const prev = bestRecovered.get(std);
            if (!prev || (w.confidence || 0) > (prev.confidence || 0)) bestRecovered.set(std, w);
          });
          if (bestRecovered.size > 0) {
            // Prepended for the same reason Stage A prepends recovered
            // time tokens: a clean, self-validating recovered word
            // should never be at risk of an unrelated neighbor's
            // lookahead window absorbing it.
            ocrResult.data.words = [...bestRecovered.values(), ...(ocrResult.data.words || [])];
          }
        }
      }
    }
  } catch (err) {
    console.warn("[TimetableParser] Day-column retry OCR failed, continuing with prior data:", err);
  }

  updateTimetableLoadingModal("Reconstructing schedule rows and matching subjects...");
  let deterministicResult;
  try {
    deterministicResult = parseTimetableFromGrid(ocrResult.data, existingSubjects, facultyLegend, subjectLegend);
  } catch (err) {
    console.error("[TimetableParser] Error in grid parser, falling back to text stream:", err);
    try {
      const streamFallback = parseTimetableFromTextStream(ocrResult.data?.text || '', existingSubjects);
      deterministicResult = { schedule: streamFallback, confidence: streamFallback.length ? 50 : 0, ambiguous: streamFallback.length === 0 };
    } catch {
      deterministicResult = { schedule: [], confidence: 0, ambiguous: true };
    }
  }

  // Stage C: the 2D grid reconstructor flags any cell cluster whose OCR
  // confidence was too low to trust (dense multi-line body cells can hit
  // the same kind of OCR breakdown Stage A fixed for header numerals).
  // Each flagged region is already properly bounded to ONE cell by the
  // real clustering (never spans multiple side-by-side columns the way a
  // naive whole-row crop would), so a targeted crop + upscale + isolated
  // OCR pass can retry just that region safely. Only runs when something
  // was actually flagged, so a clean scan pays no extra cost, and the
  // retry result is only adopted if it doesn't produce fewer rows than
  // the first pass already found.
  if (deterministicResult?.lowConfidenceClusters?.length > 0) {
    try {
      updateTimetableLoadingModal("Re-scanning unclear cells for better accuracy...");
      let improvedWords = ocrResult.data.words || [];
      for (const region of deterministicResult.lowConfidenceClusters) {
        if (geminiAnswered) break;
        const recovered = await reOcrCellRegion(preprocessedDataUrl, worker, region.bbox);
        if (recovered.length > 0) {
          improvedWords = improvedWords.filter(w => !isBboxInsideRegion(w.bbox, region.bbox));
          improvedWords = [...improvedWords, ...recovered];
        }
      }
      const retryResult = parseTimetableFromGrid({ ...ocrResult.data, words: improvedWords }, existingSubjects, facultyLegend, subjectLegend);
      if ((retryResult?.schedule?.length || 0) >= (deterministicResult.schedule?.length || 0)) {
        deterministicResult = retryResult;
      }
    } catch (err) {
      console.warn("[TimetableParser] Cell-region retry OCR failed, continuing with prior result:", err);
    }
  }

  // Flag rows the on-device read clearly got wrong, BEFORE the confidence
  // gate below, so junk can't make a bad read look confident, and the review
  // screen highlights it. Flags only, never drops.
  (deterministicResult?.schedule || []).forEach(row => {
    if (!row.isUncertain && looksLikeJunkTimetableRow(row)) row.isUncertain = true;
  });

  // What deterministicPassesConfidenceGate means by a good read: non-empty,
  // not mostly flagged uncertain, AND covering a plausible chunk of a real
  // week. It picks between the phone's own readers and, when Gemini did not
  // answer, between the phone and a backup AI. It never skips the online read.
  //
  // Its distinct-day and row-count floors exist because per-row
  // uncertainty alone let a badly under-extracted result masquerade as
  // "confident": if the grid parser recovered only 2 rows out of a full
  // week and neither happened to be individually flagged, uncertainRatio
  // was 0/2 = 0, which passed the old < 0.4 check and returned those 2 rows
  // immediately -- AI extraction never even ran. That's the root cause a
  // real-device test surfaced as "0-2 entries from a full weekly
  // timetable" even though the vision fallback below already existed. A
  // week with real classes realistically has entries on 3+ days and more
  // than a handful of rows; anything less is itself a strong signal the
  // grid reconstruction missed most of the photo, regardless of whether
  // Tesseract felt confident about the few rows it did produce.
  // The phone's best rows. When the read above is poor or puts two classes at
  // once, try the table's own lines: used if that passes the same gate and finds
  // more classes. When neither read is good, the better of the two is shown and
  // every row says Check: a poor read must never look certain.
  let goodByLines = false;
  const byLines = {};
  const isNamedClass = r => r.type !== 'off' && !looksLikeJunkTimetableRow(r);
  const bestPhoneRead = async () => {
    const own = deterministicResult.schedule;
    const confident = deterministicPassesConfidenceGate(own);
    let shaky = own;
    if (!confident || classClashes(own).size) {
      try {
        const ruled = await readRuledTimetable(preprocessedDataUrl, worker, existingSubjects, facultyLegend, subjectLegend, byLines);
        const named = rows => (rows || []).filter(isNamedClass);
        const classes = rows => named(rows).filter(r => !r.isUncertain);
        if (deterministicPassesConfidenceGate(ruled) && classes(ruled).length > classes(own).length) {
          // Judged on how well it was read first; then a day or time worked out
          // from its neighbours says Check.
          const schedule = ruled.map(({ filled, ...row }) => ({ ...row, isUncertain: row.isUncertain || !!filled }));
          goodByLines = true;
          return { schedule, confidence: 70 };
        }
        // A wrong read can feel surer than a right one, but it puts classes on
        // top of each other: those don't count here.
        const believable = rows => { const clashing = classClashes(rows); return classes(rows).filter(r => !clashing.has(r)).length; };
        if (new Set(named(ruled).map(r => r.day)).size >= 3 && believable(ruled) > believable(own)) shaky = ruled;
      } catch (err) {
        console.warn('[TimetableParser] Ruled-table read failed, keeping the earlier result:', err);
      }
    }
    if (confident) return { schedule: own, confidence: Math.max(70, deterministicResult.confidence) };
    return { ...deterministicResult, schedule: (shaky || []).map(({ filled, ...row }) => ({ ...row, isUncertain: true })) };
  };

  const isGoodRead = read => (goodByLines || deterministicPassesConfidenceGate(read.schedule)) && !classClashes(read.schedule).size;

  if (!readOnline) {
    const read = await bestPhoneRead();
    const boxes = byLines.boxes || [];
    let problem = isGoodRead(read) ? '' : phoneReadProblem(boxes);
    const enough = rows => { const classes = (rows || []).filter(isNamedClass); return classes.length >= 6 && new Set(classes.map(r => r.day)).size >= 3; };
    if (deterministicPassesConfidenceGate(read.schedule)) {
      // The first read was sure of its rows; only the box-by-box one struggled.
      if (problem === 'unreadable') problem = '';
    } else if (!boxes.length && enough(read.schedule)) {
      problem = 'unreadable';   // no table lines, and most of a full week read with doubt
    }
    console.log(`[TimetableOCR] Boxes read: ${boxes.length}, how sure (middle box): ${Math.round(middleSure(boxes))}, problem: ${problem || 'none'}`);
    // With a problem the app says so before any review. The rows are only worth
    // offering when they make up some of one class's week.
    const useful = !problem || (problem === 'unreadable' && enough(read.schedule));
    return { ...read, schedule: useful ? read.schedule : [], problem, needsReview: 'device',
      page: shown.page, spot: problem && boxes.length ? problemSpot(problem, boxes) : null };
  }

  let online = null;
  if (visionRead) {
    visionStepVisible = true;
    updateTimetableLoadingModal(visionStepName ? `Reading the photo with AI (${visionStepName})...` : 'Reading the photo with AI...');
    online = await visionRead;
  }
  if (online && !online.backup) return { schedule: online.schedule, confidence: 88, needsReview: online.linesUnclear && 'lines' };

  // Gemini did not read this photo, so whatever is used below asks for every
  // row to be checked. A backup AI misreads timetables far more often (kit:
  // 7-11% of classes found vs 66-98%), so a good phone read goes first.
  const phone = await bestPhoneRead();
  if (isGoodRead(phone) || !canAskOnline) return { ...phone, needsReview: true };
  if (online) return { schedule: online.schedule, confidence: 88, needsReview: 'backup-ai' };

  updateTimetableLoadingModal("Refining ambiguous timetable entries with AI...");
  const schemaInstruction = `Extract all weekly college class timetable entries from this raw OCR text.
Return JSON matching this exact structure:
{
  "schedule": [
    {
      "day": "Mon" | "Tue" | "Wed" | "Thu" | "Fri" | "Sat",
      "time": "10:00",
      "end": "11:00",
      "subject": "Data Structures",
      "code": "DS",
      "room": "LT-2",
      "teacher": "Prof. Name",
      "type": "lecture" | "lab" | "project",
      "isUncertain": false
    }
  ]
}

Rules:
1. Day must be one of: Mon, Tue, Wed, Thu, Fri, Sat.
2. time and end must be 24-hour HH:MM format (e.g. 09:00, 10:30, 14:00).
3. Do not invent fake subjects or rooms if not present in text.
4. If an entry is ambiguous, mark isUncertain: true.
5. Merged cells: if one cell visually spans multiple consecutive periods (e.g.
   a single "OE-1" block covering periods 3 and 4), emit ONE row whose time
   is period 3's start and whose end is period 4's end -- do not duplicate
   the same subject into two separate rows for the two periods.
6. Stacked cells: if one time slot lists multiple different classes together
   (e.g. different batches sharing the same period, printed as separate
   lines in the same box), emit ONE row PER entry, all sharing that same
   day/time/end, differentiated by subject/code/teacher/room. Never merge
   them into a single row or drop all but one.
7. Legend expansion: if a subject/faculty legend is provided below, use it to
   expand abbreviations in the grid to their full names in "subject", and
   keep the short form in "code". Abbreviations sometimes appear in the grid
   in a slightly different form than the legend lists them (e.g. grid says
   "WEB DEV." while the legend lists "WD") -- match them by meaning, not
   exact string equality.
8. Inferred times: many timetables print only a period number or a shared
   duration label (e.g. "Lectures = 40 Min.") instead of a start/end time on
   every row. When that happens, compute each period's time from whatever IS
   printed -- an anchor time on one row, the stated duration, a recess
   position -- and fill time/end normally. Computing a time this way is NOT
   by itself a reason to set isUncertain: true; isUncertain is for when the
   subject, day, or which period a cell belongs to is genuinely unclear from
   the image, not for a time you derived rather than read verbatim.

This is an EXAMPLE of the clean formatting style to aim for (a DIFFERENT college's timetable -- copy the STYLE and STRUCTURE below, never this content, into whatever subjects/rooms/teachers this specific photo actually shows):
{ "day": "Mon", "time": "10:00", "end": "11:00", "subject": "Data Structures (DS)", "code": "DS", "room": "SF-31", "teacher": "Prof. VJM", "type": "lecture", "isUncertain": false }
{ "day": "Mon", "time": "12:00", "end": "12:45", "subject": "Recess", "code": "REC", "room": "—", "teacher": "—", "type": "off", "isUncertain": false }
{ "day": "Tue", "time": "10:00", "end": "12:00", "subject": "Web Development Lab", "code": "WEB DEV", "room": "FF-40", "teacher": "Prof. MKP", "type": "lab", "isUncertain": false }
Notice: full subject name with its short code in parentheses, "Prof. <initials>" for teacher when the photo only gives initials, "—" (em dash) for an unlisted room/teacher, and breaks/recess given their own row with type "off" rather than skipped.`;

  try {
    const rawOcrText = ocrResult.data.text;
    const aiResult = await AIService.generateContentFromText(rawOcrText, schemaInstruction + legendHint);
    if (aiResult && Array.isArray(aiResult.schedule) && aiResult.schedule.length > 0) {
      const sanitized = mergeAdjacentDuplicatePeriods(sanitizeAiScheduleRows(aiResult.schedule));
      // Repaired from the phone's text by an AI that never saw the photo.
      if (sanitized.length > 0) {
        return { schedule: sanitized, confidence: 85, needsReview: 'backup-ai' };
      }
    }
    return { ...phone, needsReview: true };
  } catch (err) {
    console.warn("[ExtractionPipeline] AI Repair failed:", err);
    return { ...phone, needsReview: true };
  }
}

// Shared sanitizer for AI-returned schedule rows (both the vision path and
// the text-only repair path), extracted so the two never drift apart.
// Rejects hallucinated rows with no subject, and re-runs each time value
// through the same normalizeTimetableTime used everywhere else so an AI
// model's own time formatting quirks don't bypass the app's own validation.
function sanitizeAiScheduleRows(rawRows) {
  return (rawRows || []).map(item => {
    const timeNorm = normalizeTimetableTime(`${item.time || '10:00'} - ${item.end || '11:00'}`);
    return {
      day: standardizeTimetableDay(item.day) || 'Mon',
      time: timeNorm.time || item.time || '10:00',
      end: timeNorm.end || item.end || '11:00',
      subject: (item.subject || '').trim(),
      code: (item.code || '').trim(),
      room: (item.room || '').trim(),
      teacher: (item.teacher || '').trim(),
      type: item.type || 'lecture',
      isUncertain: !!item.isUncertain || !item.subject
    };
  }).filter(r => r.subject.length > 0);
}

// Vision-AI prompt: asks for the table's structure (which header columns
// each cell spans) instead of per-row clock times. See the comment at the
// vision call in extractTimetableFromImage for the measured reason.
// `schedule` holds CELLS so AIService.extractStructuredFromImage's existing
// "non-empty schedule" acceptance check works unchanged.
const VISION_UPLOAD_MAX_DIM = 1600;

const VISION_GRID_INSTRUCTION = `Read the weekly college class timetable in the attached image and return its GRID STRUCTURE as JSON matching exactly:
{
  "periods": [ { "n": 1, "start": "10:00 AM", "end": "11:00 AM" } ],
  "schedule": [
    { "day": "Mon", "periods": [1], "entries": [
      { "subject": "Data Structures", "code": "DS", "teacher": "Prof. VJM", "room": "", "batch": "", "type": "lecture", "isUncertain": false }
    ] }
  ],
  "columns": { "Mon": { "1": "", "2": "AI VJL", "3": "OOP-A2 APP-B2 BDAV-C2", "4": "OOP-A2 APP-B2 BDAV-C2" } }
}

Rules:
1. "periods" = the CLASS columns of the header, numbered 1, 2, 3... from left to right (use the column numbers printed in the header when there are any), each with its start and end time exactly as printed. Do NOT include recess/break/lunch columns and do not give them a number.
2. "schedule" = one object per non-empty class cell, for every day row, left to right. "day" is one of Mon, Tue, Wed, Thu, Fri, Sat.
3. "periods" on a cell = EVERY class-column number that cell covers. A cell merged across two or more columns (no vertical line between them) lists all of them, e.g. [3, 4] or [5, 6]; a single-column cell lists one number. Look at the column borders of every cell, especially lab blocks, cells in the last columns of the day, and cells directly after a recess column. A cell that runs from after a recess to the right edge of the table covers EVERY column up to the edge (e.g. [5, 6, 7]), even when its text is centred over just one of them.
4. A cell listing several classes (different batches sharing the slot) gets one entry per class, all in that one cell object. Lab cells often hold THREE or more classes spread over two lines, sometimes two on the first line and one on the second: return every one, and count the batch codes (A2, B2, C2...) to check none is missing.
5. Skip empty cells and recess/break cells entirely.
6. "subject": the full subject name, expanded from the legend table when the grid uses an abbreviation (match by meaning -- the grid may write "WEB DEV." where the legend says "WD"). "code": the short form as printed. "batch": the batch/division exactly as printed in the cell (e.g. "AI-B2" or "A2,B2,C2,D2"), or "" if none. "teacher": "Prof. <initials>" when only initials are printed, or "". "room": the room printed in that cell, or "".
7. "type": "lab" for labs/practicals, "project" for projects/community work, otherwise "lecture".
8. Never invent subjects, rooms or teachers that are not in the image. Set "isUncertain": true only when a cell's subject, day or column span is genuinely unclear.
9. If the header prints only period numbers or a shared duration instead of times, compute each period's start/end from what IS printed.
10. The image is often a phone photo that is tilted, curved or shot at an angle, so a row can sit higher on one side of the picture than the other. Decide each cell's day and columns by following the printed grid lines from the day label and from the header, never by where the text sits on the photo. Before answering, re-check every cell in the columns after each recess against the header numbers and the row borders.
11. Words like "LECT.", "LECTURE", "LAB" or "PR" next to a code describe the class type; they are not part of the subject or code.
12. "columns" is a check you fill in AFTER "schedule": for every day row, go through EVERY class column number from the header, one by one, and write the text of the cell that covers that column (short codes are enough), or "" when that column is empty on that day. A cell merged across several columns gets the SAME text, written identically, under each column it covers; two separate cells next to each other get their own text. Decide this from the vertical lines in that row, not from where the text is centred.

Example of the shape only (a DIFFERENT college -- never copy this content):
{ "periods": [ { "n": 1, "start": "9:00 AM", "end": "10:00 AM" }, { "n": 2, "start": "10:00 AM", "end": "11:00 AM" }, { "n": 3, "start": "11:15 AM", "end": "12:15 PM" }, { "n": 4, "start": "12:15 PM", "end": "1:15 PM" } ],
  "schedule": [
    { "day": "Mon", "periods": [1], "entries": [ { "subject": "Operating Systems", "code": "OS", "teacher": "Prof. RKS", "room": "", "batch": "", "type": "lecture", "isUncertain": false } ] },
    { "day": "Mon", "periods": [3, 4], "entries": [
      { "subject": "Computer Networks Lab", "code": "CN", "teacher": "Prof. ABM", "room": "L-2", "batch": "B1", "type": "lab", "isUncertain": false },
      { "subject": "Operating Systems Lab", "code": "OS", "teacher": "Prof. RKS", "room": "L-3", "batch": "B2", "type": "lab", "isUncertain": false } ] }
  ] }`;

// Uses the per-day "columns" check from the vision answer (see rule 12 of
// VISION_GRID_INSTRUCTION) to fix the commonest photo misread: a cell merged
// over several columns returned for only the column under its text (MDM over
// 3-6 PM read as 4-5 PM), or one lab block split into two one-hour cells.
// Consecutive columns with the same text, with no break between them, form one
// span; the cells on that day that sit inside it and whose code appears in
// that text are merged and stretched to the whole span. Nothing is added that
// the cells themselves don't hold, so a bad check can't invent a class.
function applyColumnCheck(header, cells, columns) {
  const norm = (x) => String(x || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  const contiguous = (a, b) => a && b && b.n === a.n + 1
    && Math.abs(timeToMinutes(b.time) - timeToMinutes(a.end)) < 5;
  const out = (cells || []).slice();
  Object.entries(columns).forEach(([day, row]) => {
    if (!row || typeof row !== 'object') return;
    const textAt = (p, i) => norm(Array.isArray(row) ? row[i] : (row[p.n] ?? row[String(p.n)]));
    const spans = [];
    header.forEach((p, i) => {
      const t = textAt(p, i);
      const last = spans[spans.length - 1];
      // Same text, or one a shortened form of the other ("MDM" / "MDM LECT.").
      const same = last && (last.text === t || (t.length >= 2 && last.text.length >= 2
        && (last.text.includes(t) || t.includes(last.text))));
      if (t && same && contiguous(header[i - 1], p)) { last.nums.push(p.n); if (t.length > last.text.length) last.text = t; }
      else if (t) spans.push({ text: t, nums: [p.n] });
    });
    spans.filter(sp => sp.nums.length > 1).forEach(sp => {
      const inSpan = out.filter(c => c && c.day === day && Array.isArray(c.periods) && Array.isArray(c.entries)
        && c.periods.length && c.periods.every(n => sp.nums.includes(parseInt(n, 10)))
        && c.entries.some(e => e && [e.code, e.subject].some(x => {
          const k = norm(String(x || '').split(/[\s(-]/)[0]);
          return k.length >= 2 && sp.text.includes(k);
        })));
      if (!inSpan.length) return;
      const seen = new Set();
      const entries = [];
      inSpan.forEach(c => c.entries.forEach(e => {
        const k = `${norm(e && (e.code || e.subject))}|${norm(e && e.batch)}`;
        if (e && !seen.has(k)) { seen.add(k); entries.push(e); }
      }));
      const merged = { ...inSpan[0], periods: sp.nums.slice(), entries };
      inSpan.forEach(c => out.splice(out.indexOf(c), 1));
      out.push(merged);
    });
  });
  return out;
}

// The online reader is asked for full names, so it fills one in even when the
// sheet prints none ("Cont. India" became "Constitution of India"). When a word
// of the printed short name does not start any word of the full name, the full
// name is a guess and the printed one is used. Initials (FoPS, MDM) can't be
// compared this way and keep their full name.
function printedOrFullName(e) {
  const full = String(e.subject || '').trim(), code = String(e.code || '').trim();
  const words = code.match(/[A-Za-z]+/g) || [];
  if (!full || words.length < 2 || !/[a-z]{3}/.test(code)) return full || code;
  const fullWords = full.toLowerCase().match(/[a-z]+/g) || [];
  const fits = w => !/^[A-Za-z][a-z]{2,}$/.test(w) || /^(lab|lect|tut|prac|theory)/i.test(w)
    || fullWords.some(x => x.startsWith(w.toLowerCase().replace(/s$|(?<=g)g$/, '')));   // Maths, Stats, Engg
  return words.every(fits) ? full : code;
}

// The online reader sometimes cuts a two-hour lab to its first hour. When most
// labs on the sheet cover several periods, a shorter one-period lab says Check.
// Its time is not changed. A tutorial is often one period, so it is left alone.
function doubtShortLabs(rows, header) {
  const labs = rows.filter(r => r.type === 'lab' && !/\btut/i.test(`${r.subject} ${r.code}`));
  const length = r => timeToMinutes(r.end) - timeToMinutes(r.time);
  const long = labs.filter(r => header.filter(p => timeToMinutes(p.time) < timeToMinutes(r.end)
    && timeToMinutes(p.end) > timeToMinutes(r.time)).length > 1);
  if (long.length * 2 <= labs.length) return;
  const usual = Math.min(...long.map(length));
  labs.forEach(r => { if (!long.includes(r) && length(r) < usual) r.isUncertain = true; });
}

// Converts the grid-cell vision response into the flat rows the rest of the
// app uses. Each cell's time is derived from the header: start of its first
// covered period, end of its last -- so a merged cell always gets its full
// span. Recess rows are added for gaps between consecutive header periods
// that fall inside a day's classes (the flat format used to return these as
// rows too). The batch is appended in brackets so the existing batch filter
// (extractBatchTags) picks it up exactly as it does for on-device scans.
// `online` is set for the online reader's cells only: its names and lab lengths
// are checked, which the phone's own table reading does not need.
function expandGridCellsToScheduleRows(periodsHeader, cells, columns, online = false) {
  const header = (periodsHeader || [])
    .map(p => {
      const n = parseInt(p && p.n, 10);
      const t = normalizeTimetableTime(`${(p && p.start) || ''} - ${(p && p.end) || ''}`);
      return { n, time: t.isValid ? t.time : '', end: t.isValid && t.isRangeMatch ? t.end : '' };
    })
    .filter(p => Number.isFinite(p.n) && p.time)
    .sort((a, b) => a.n - b.n);
  header.forEach((p, i) => {
    if (!p.end) p.end = header[i + 1] ? header[i + 1].time : '';
  });
  const byNum = new Map(header.filter(p => p.end).map(p => [p.n, p]));
  if (byNum.size === 0) return [];
  if (columns && typeof columns === 'object') cells = applyColumnCheck(header, cells, columns);

  let rows = [];
  const dayBounds = new Map();
  (cells || []).forEach(cell => {
    const nums = (Array.isArray(cell && cell.periods) ? cell.periods : [])
      .map(x => parseInt(x, 10))
      .filter(x => byNum.has(x));
    if (!nums.length || !Array.isArray(cell.entries)) return;
    const first = byNum.get(Math.min(...nums));
    const last = byNum.get(Math.max(...nums));
    cell.entries.forEach(e => {
      if (!e || !(e.subject || e.code)) return;
      const batch = (e.batch || '').trim();
      rows.push({
        day: cell.day,
        time: first.time,
        end: last.end,
        subject: `${online ? printedOrFullName(e) : (e.subject || e.code || '').trim()}${batch ? ` (${batch})` : ''}`,
        code: e.code || '',
        room: e.room || '',
        teacher: e.teacher || '',
        type: e.type || 'lecture',
        ...(e.batches && e.batches.length ? { batches: e.batches } : {}),
        isUncertain: !!e.isUncertain,
        ...(e.filled ? { filled: true } : {}),
        ...(cell.photo ? { photo: cell.photo } : {})
      });
    });
    const b = dayBounds.get(cell.day) || { start: Infinity, end: -Infinity };
    b.start = Math.min(b.start, timeToMinutes(first.time));
    b.end = Math.max(b.end, timeToMinutes(last.end));
    dayBounds.set(cell.day, b);
  });

  if (online) {
    rows = mergeAdjacentDuplicatePeriods(rows);   // two halves of one lab are not two short labs
    doubtShortLabs(rows, [...byNum.values()]);
  }

  const gaps = [];
  for (let i = 0; i + 1 < header.length; i++) {
    if (header[i].end && timeToMinutes(header[i + 1].time) - timeToMinutes(header[i].end) >= 5) {
      gaps.push({ time: header[i].end, end: header[i + 1].time });
    }
  }
  // A gap that a class on that day runs through is not a break on that day
  // (Fri 9:30-10:30 covers the 10:00-10:15 gap between other days' periods).
  const busy = (day, g) => rows.some(r => r.day === day
    && timeToMinutes(r.time) < timeToMinutes(g.end) && timeToMinutes(g.time) < timeToMinutes(r.end));
  dayBounds.forEach((b, day) => {
    gaps.forEach(g => {
      if (timeToMinutes(g.time) >= b.start && timeToMinutes(g.end) <= b.end && !busy(day, g)) {
        rows.push({ day, time: g.time, end: g.end, subject: 'Recess', code: 'REC', room: '—', teacher: '—', type: 'off', isUncertain: false });
      }
    });
  });
  return rows;
}

// ── The review: "Is this your week?" ──────────────────────────
// Screens only. app.js keeps the rows, the checks and the saving, and passes in
// what each screen needs. docs/superpowers/specs/2026-12-26-photo-review-design.md
const WEEK_DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const WEEK_DAY_NAMES = { Mon: 'Monday', Tue: 'Tuesday', Wed: 'Wednesday', Thu: 'Thursday', Fri: 'Friday', Sat: 'Saturday', Sun: 'Sunday' };

// A class's names for its narrow column, best first (c2FitNames picks one that fits).
function weekNames(row) {
  const short = String(subjectShortName(row.subject, row.code) || '').trim();
  if (!short) return ['?'];
  const words = short.split(/\s+/);
  return [...new Set([short, words.length > 1 ? words.map(w => w[0]).join('') : short.slice(0, 4), short.slice(0, 3)])];
}

// Where everything sits in the drawing, in hours from the first class. Breaks stay
// out unless they need a check. null when no row has a time that can be drawn.
function weekShape(rows, needsCheck = () => false) {
  const hour = t => timeToMinutes(t) / 60;
  const timed = r => [r.time, r.end].every(t => /^\d{1,2}:\d{2}$/.test(t || '')) && hour(r.end) > hour(r.time);
  const classes = rows.filter(r => !isBreakEntry(r));
  // Breaks are drawn only when asked about, and only when there is room for the word.
  const early = (a, b) => hour(a.time) - hour(b.time), doubted = rows.filter(r => timed(r) && isBreakEntry(r) && needsCheck(r)).sort(early);
  const shown = rows.filter(r => timed(r) && (!isBreakEntry(r) || (doubted.includes(r) && hour(r.end) - hour(r.time) >= 0.5))).sort(early);
  if (!shown.length) return null;
  // Runs of classes that overlap or touch by less than `slack`, earliest first.
  const runs = (list, slack) => list.reduce((out, r) => {
    const last = out[out.length - 1];
    if (last && hour(r.time) < last.to + slack) { last.rows.push(r); last.to = Math.max(last.to, hour(r.end)); }
    else out.push({ from: hour(r.time), to: hour(r.end), rows: [r] });
    return out;
  }, []);
  const start = hour(shown[0].time), end = Math.max(...shown.map(r => hour(r.end))), hours = end - start;
  const fit = Math.min(1, 8 / hours);
  const block = ({ from, to, rows: at }) => {
    const [first] = at, asks = at.filter(needsCheck), one = new Set(at.map(r => weekNames(r)[0])).size === 1, labs = at.every(r => r.type === 'lab');
    const names = isBreakEntry(first) ? ['Break'] : one ? weekNames(first)
      : labs ? [`${at.length} labs`] : [`${weekNames(first)[0]} +${at.length - 1}`, `${at.length} here`];
    return { from: from - start, to: to - start, rows: at, names, sub: one && labs && (to - from) * fit >= 1.5 ? 'Lab' : '', asks, ask: !!asks.length };
  };
  const days = WEEK_DAYS.filter((d, i) => i < 5 || classes.some(r => r.day === d)).map(d => {
    const here = shown.filter(r => r.day === d);
    const blocks = runs(here.filter(r => !isBreakEntry(r)), 0).map(block);
    doubted.filter(r => r.day === d).forEach(r => {
      // A break inside a class would cover its name, so that class asks for it.
      const [own] = runs([r], 0).map(block), over = blocks.find(b => b.from < own.to && own.from < b.to);
      if (over) { over.asks.push(r); over.ask = true; } else if (shown.includes(r)) blocks.push(own);
    });
    return { day: d, none: !classes.some(r => r.day === d), blocks: blocks.sort((a, b) => a.from - b.from) };
  });

  // Times at the side: the start, the end, each start after a gap the whole week
  // shares, then a class start inside any stretch longer than three hours.
  const room = 0.6 / fit, marks = [start, end];
  const add = t => marks.every(m => Math.abs(m - t) >= room) && marks.push(t);
  runs(shown.filter(r => !isBreakEntry(r)), 0.01).forEach(run => add(run.from));
  for (let i = 1; i < marks.sort((a, b) => a - b).length; i++) {
    const [a, b] = [marks[i - 1], marks[i]], middle = (a + b) / 2;
    const inside = shown.map(r => hour(r.time)).filter(t => t - a >= room && b - t >= room).sort((p, q) => Math.abs(p - middle) - Math.abs(q - middle));
    if (b - a > 3 && inside.length) { marks.push(inside[0]); i = 0; }
  }
  const label = t => {
    const minutes = Math.round(t * 60), said = formatDisplayTime(`${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`);
    return minutes % 60 ? said.replace(/ [AP]M$/, '') : said.replace(':00', '');
  };
  return { days, hours, fit, short: Math.max(0.5, Math.min(...classes.filter(timed).map(r => hour(r.end) - hour(r.time)), 1)),
    marks: marks.map(t => ({ at: t - start, label: label(t) })) };
}

// The words and pieces every screen shares.
const phoneWords = THIS => THIS.replace('this', 'This');
const dayName = day => WEEK_DAY_NAMES[day] || day;
// "3:00 to 6:00 PM", "11:00 AM to 1:00 PM"; a time that can't be read stays as it was.
function timeSpan(row) {
  const [from, to] = [row.time, row.end].map(t => formatDisplayTime(t || ''));
  const half = / [AP]M$/.exec(to);
  return `${half && from.endsWith(half[0]) ? from.slice(0, -3) : from} to ${to}`;
}
const actsHtml = (main, quiet = '') => `<div class="ttp-link-acts">${main}${quiet}</div>`;
const mainButton = (label, call, id = '') => `<button type="button" class="btn-primary"${id && ` id="${id}"`} onclick="${call}">${label}</button>`;
const quietButton = (label, call, id = '') => `<button type="button" class="ttp-link-quiet"${id && ` id="${id}"`} onclick="${call}">${label}</button>`;

// A piece of the student's own photo. Drawn by drawPhotoPieces once it is on the page.
const pieceHtml = (page, box, label) => page && box ? `<canvas class="ttp-piece" role="img" aria-label="${label}" data-box="${[box.x0, box.y0, box.x1, box.y1].map(Math.round)}"></canvas>` : '';
// The photo is kept only with the open sheet: closing it lets the photo go.
const openPhotos = new WeakMap();
// Where the writing sits in a piece `w` by `h` (grey pixels, 0 to 255): a word at one
// end of a wide cell is shown close up, without a table line at the other end or a
// speck above it.
function writingIn(gray, w, h) {
  const sorted = gray.slice().sort(), darkest = sorted[0], paper = sorted[Math.floor(sorted.length * 0.8)];
  const whole = { x0: 0, x1: w, y0: 0, y1: h }, isInk = (x, y) => gray[y * w + x] < (paper + darkest) / 2;
  if (paper - darkest < 30) return whole;
  const parts = [];
  for (let x = 0; x < w; x++) {
    let ink = 0;
    for (let y = 0; y < h; y++) if (isInk(x, y)) ink++;
    if (ink < 2) continue;
    const last = parts[parts.length - 1];
    if (last && x - last.x1 <= h * 1.5) { last.x1 = x + 1; last.ink += ink; } else parts.push({ x0: x, x1: x + 1, ink });
  }
  const most = Math.max(0, ...parts.map(p => p.ink)), words = parts.filter(p => p.ink >= most * 0.2 && p.x1 - p.x0 > h * 0.2);
  if (!words.length) return whole;
  const x0 = words[0].x0, x1 = words[words.length - 1].x1;
  const lines = Array.from({ length: h }, (_, y) => { let ink = 0; for (let x = x0; x < x1; x++) if (isInk(x, y)) ink++; return ink; });
  const least = Math.max(...lines) * 0.1, inked = lines.map(n => n > least);
  return { x0, x1, y0: inked.indexOf(true), y1: inked.lastIndexOf(true) + 1 };
}

function drawPhotoPieces(sheet, page) {
  const canvases = [...sheet.querySelectorAll('canvas.ttp-piece')];
  if (!page || !canvases.length) return;
  if (!openPhotos.has(sheet)) openPhotos.set(sheet, new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = reject;
    image.src = page;
  }));
  openPhotos.get(sheet).then(image => canvases.filter(c => c.isConnected).forEach(canvas => {
    const [x0, y0, x1, y1] = canvas.dataset.box.split(',').map(Number), sharp = window.devicePixelRatio || 1;
    const W = canvas.width = Math.round(canvas.clientWidth * sharp), H = canvas.height = Math.round(canvas.clientHeight * sharp);
    const ctx = canvas.getContext('2d');
    ctx.imageSmoothingQuality = 'high';
    if (canvas.closest('.ttp-cant')) { ctx.drawImage(image, x0, y0, x1 - x0, y1 - y0, 0, 0, W, H); return; }
    // Only this class, with a little air, on its own paper colour: the boxes around it stay out.
    const AIR = 4, left = Math.max(0, Math.floor(x0) - AIR), top = Math.max(0, Math.floor(y0) - AIR);
    const w = Math.min(image.width, Math.ceil(x1) + AIR) - left, h = Math.min(image.height, Math.ceil(y1) + AIR) - top;
    const cut = document.createElement('canvas');
    [cut.width, cut.height] = [w, h];
    const read = cut.getContext('2d', { willReadFrequently: true });
    read.drawImage(image, left, top, w, h, 0, 0, w, h);
    const px = read.getImageData(0, 0, w, h).data, gray = new Uint8ClampedArray(w * h);
    for (let i = 0; i < gray.length; i++) gray[i] = 0.299 * px[i * 4] + 0.587 * px[i * 4 + 1] + 0.114 * px[i * 4 + 2];
    const middle = gray.indexOf(gray.slice().sort()[Math.floor(gray.length * 0.7)]) * 4;
    ctx.fillStyle = `rgb(${px[middle]} ${px[middle + 1]} ${px[middle + 2]})`;
    ctx.fillRect(0, 0, W, H);
    const at = writingIn(gray, w, h), x = Math.max(0, at.x0 - AIR), y = Math.max(0, at.y0 - AIR);
    const wide = Math.min(w, at.x1 + AIR) - x, tall = Math.min(h, at.y1 + AIR) - y, edge = tall * 0.2;
    const size = Math.min(W / (wide + edge), H / (tall + edge), 2.5 * sharp);
    ctx.drawImage(cut, x, y, wide, tall, (W - wide * size) / 2, (H - tall * size) / 2, wide * size, tall * size);
  })).catch(() => canvases.forEach(c => c.remove()));   // the check still works without it
}

function weekHtml(v) {
  const week = weekShape(v.rows, v.needsCheck);
  if (!week) return '';
  const block = (day, b) => {
    const all = b.rows.map(r => r.subject || 'no name yet');
    const said = `${dayName(day)}, ${timeSpan({ time: b.rows[0].time, end: b.rows.reduce((a, r) => (timeToMinutes(r.end) > timeToMinutes(a) ? r.end : a), b.rows[0].end) })}, ${all.length > 1 ? `${all.length} classes: ${all.join(', ')}` : all[0]}${b.ask ? ', needs a check' : ''}`;
    const [best, ...shorter] = b.names;
    const look = [b.ask && 'ask', v.check && b.asks.includes(v.check.row) && 'cur', b.rows.includes(v.settled) && 'just'].filter(Boolean).join(' ');
    return `<button type="button" class="ttp-wk-b ${look}" style="--y:${b.from};--h:${b.to - b.from}" aria-label="${escAttr_cd(said)}" onclick="${all.length > 1 ? `openReviewDay('${day}')` : `openReviewClass(${v.indexOf(b.rows[0])})`}">${
      best ? `<b${shorter.length ? ` data-full="${escAttr_cd(best)}" data-short="${escAttr_cd(JSON.stringify(shorter))}"` : ''}>${escHtml_cd(best)}</b>` : ''}${b.sub ? `<small>${b.sub}</small>` : ''}</button>`;
  };
  return `<div class="ttp-wk" role="group" aria-label="Your week" style="--n:${week.days.length};--hours:${week.hours};--fit:${week.fit};--short:${week.short}">
    <div class="ttp-wk-days">${week.days.map(d => `<span${d.none ? ' class="none"' : ''}>${d.day}</span>`).join('')}</div>
    <div class="ttp-wk-times" aria-hidden="true">${week.marks.map(m => `<time style="--y:${m.at}">${m.label}</time>`).join('')}</div>
    <div class="ttp-wk-body">${week.marks.map(m => `<i style="--y:${m.at}"></i>`).join('')}${week.days.map(d => `<div>${d.none ? '<div class="ttp-wk-none">None<br>found</div>' : ''}${d.blocks.map(b => block(d.day, b)).join('')}</div>`).join('')}</div>
  </div>`;
}

// One doubtful class: what the scan thinks it is, that piece of the photo, and the
// two answers. "Yes" is offered only when the class can be saved as it is.
function checkHtml(v) {
  if (!v.check) return '';
  const { row, kind, at, of, same } = v.check, idx = v.indexOf(row);
  const fix = field => `openReviewClass(${idx}${field ? `, '${field}'` : ''})`, remove = ['Remove it', `removePreviewEntry(${idx})`];
  const [ask, why, no, yes] = {
    name: ['What is this class?', '', remove, ['Add the name', fix('subject')]],
    time: ['When is this class?', '', remove, ['Add the time', fix('time')]],
    inside: ['Is there a break here?', 'It’s inside a class.', ['Fix it', fix()], remove],
  }[kind] || ['Is this right?', { joined: 'This may be two names.', guess: 'The name is a guess.', clash: `Same time as ${escHtml_cd(same)}.` }[kind] || '', ['Fix it', fix()], ['Yes', `acceptPreviewRow(${idx})`]];
  const group = v.allGroups && classRowGroups(row).join(', '), piece = pieceHtml(v.page, row.photo, 'This class in your photo');
  const button = ([label, call]) => `<button type="button" onclick="${call}">${label}</button>`;
  return `<div class="ttp-check"><div class="ttp-q"><h3>${ask}</h3>${of > 1 ? `<span>${at} of ${of}</span>` : ''}</div>
    <div class="ttp-ck${piece ? ' has-piece' : ''}">${piece}<div>${kind === 'name' ? '' : `<b>${escHtml_cd(row.subject || 'Break')}</b>`}<small>${escHtml_cd(`${dayName(row.day)}${kind === 'time' ? '' : `, ${timeSpan(row)}`}`)}${group ? ` · ${escHtml_cd(group)}` : ''}</small>${why ? `<small>${why}</small>` : ''}</div></div>
    <div class="ttp-yn">${button(no)}${button(yes)}</div></div>`;
}

const REVIEW_TYPES = [['lecture', 'Lecture'], ['lab', 'Lab'], ['tutorial', 'Tutorial'], ['project', 'Project'], ['off', 'Off']];

// Each screen: { title, note, body }. `v` is what app.js knows (reviewView).
const reviewScreens = {
  week: v => ({
    title: 'Is this your week?',
    wide: v.hadChecks,
    body: `${v.groupBar}${v.rows.some(r => !isBreakEntry(r)) ? '' : `<p class="ttp-note">No classes here yet.</p>`}${weekHtml(v)}${checkHtml(v)}${v.offNote}${
      v.count ? actsHtml(v.saveButton, quietButton(v.allLabel, "openReviewStep('all')"))
        : v.rows.length ? actsHtml(mainButton('Open the full list', "openReviewStep('all')"), quietButton('Add a class', 'addPreviewEntry()'))
          : actsHtml(mainButton('Add a class', 'addPreviewEntry()'))}`
  }),
  weak: v => ({
    title: 'This is all it could read',
    note: 'Take the photo closer and in good light.',
    body: weekHtml({ ...v, check: null }) + actsHtml(mainButton('Use a different photo', 'scanAnotherPhoto()'),
      quietButton(v.count === 1 ? 'Check this class' : `Check these ${v.count} classes`, 'checkWeakRead()'))
  }),
  all: v => {
    const row = r => {
      const kind = REVIEW_TYPES.find(([t]) => t === r.type)?.[1], group = v.allGroups && classRowGroups(r).join(', ');
      const says = r.type === 'lecture' || r.subject.endsWith(` ${kind}`) ? '' : kind;   // "OS Lab" says it already
      const sub = [v.needsCheck(r) && '<span>Check</span>', isBreakEntry(r) ? !/^(recess|break|lunch|tea)\b/i.test(r.subject) && 'Not a class' : says, group && escHtml_cd(group)].filter(Boolean).join(' · ');
      const idx = v.indexOf(r);
      return `<li class="c2-row"><button type="button" class="c2-face" data-row="${idx}" onclick="openReviewClass(${idx})"><time>${escHtml_cd(formatDisplayTime(r.time || ''))}</time><span class="c2-nm">${c2NameHTML({ ...r, subject: r.subject || 'No name yet' })}${sub ? `<small>${sub}</small>` : ''}</span></button></li>`;
    };
    const days = WEEK_DAYS.map((day, i) => {
      const here = v.rows.filter(r => r.day === day).sort((a, b) => timeToMinutes(a.time) - timeToMinutes(b.time));
      const none = !v.link && i < 5 && !here.length && v.count;
      return here.length || none ? `<h3 tabindex="-1" data-day="${day}">${dayName(day)}</h3>${none ? '<p class="ttp-note">None found</p>' : `<ul class="c2-rows">${here.map(row).join('')}</ul>`}` : '';
    }).join('');
    return {
      body: `<div class="ttp-all">${days || '<p class="ttp-note">No classes here yet.</p>'}</div>${v.offNote}${
        v.count ? actsHtml(v.saveButton, quietButton('Add a class', 'addPreviewEntry()')) : actsHtml(mainButton('Add a class', 'addPreviewEntry()'))}`
    };
  },
  fix: v => {
    const r = v.row, idx = v.indexOf(r), val = x => escAttr_cd(x || '');
    const input = (label, key, value, hint, wide) => `<label${wide ? ' class="ttp-w"' : ''}>${label}<input type="text" class="form-input" id="preview-${key === 'subject' ? 'subject' : key}-${idx}" value="${val(value)}" placeholder="${hint}" onchange="updatePreviewEntry(${idx}, '${key}', this.value)"></label>`;
    const pick = (label, key, options) => `<label>${label}<select class="form-select" onchange="updatePreviewEntry(${idx}, '${key}', this.value)">${options.map(([value, name]) => `<option value="${value}"${r[key] === value ? ' selected' : ''}>${name}</option>`).join('')}</select></label>`;
    const piece = pieceHtml(v.page, r.photo, 'This class in your photo'), more = v.isNew || isBreakEntry(r);
    return {
      title: v.isNew ? 'Add a class' : escHtml_cd(`${dayName(r.day)}, ${formatDisplayTime(r.time || '')}`),
      note: piece ? 'From your photo' : '',
      body: `${piece}<div class="ttp-fix">${input('Subject', 'subject', r.subject, 'Subject name', true)}${input('Starts', 'time', formatDisplayTime(r.time || ''), '10:00 AM')}${input('Ends', 'end', formatDisplayTime(r.end || ''), '11:00 AM')}</div>
        <p class="ttp-note ttp-fix-note">${fixNote(v)}</p>
        <div class="ttp-fix" id="ttp-more"${more ? '' : ' hidden'}>${pick('Day', 'day', WEEK_DAYS.slice(0, 6).map(d => [d, dayName(d)]))}${pick('Type', 'type', REVIEW_TYPES)}${input('Room', 'room', r.room, 'Room')}${input('Code', 'code', r.code, 'Code')}${input('Teacher', 'teacher', r.teacher, 'Teacher', true)}</div>
        ${actsHtml(mainButton('Done', 'finishReviewClass()'), `<div class="ttp-pair">${more ? '' : quietButton('More details', "document.getElementById('ttp-more').hidden = false; this.remove()")}${quietButton('Remove it', `removePreviewEntry(${idx})`)}</div>`)}`
    };
  },
  // A student whose group has no labs on a sheet made for one group.
  other: v => ({
    body: `<h3 tabindex="-1">Which lab group are you in?</h3><ul class="c2-rows">${['A1', 'A2', 'B1', 'B2', 'C1', 'C2', 'D1', 'D2'].filter(g => !v.groups.includes(g))
      .map(g => `<li class="c2-row"><button type="button" class="c2-face ttp-link-plain" data-group="${g}" onclick="pickLinkGroup(this.dataset.group)"><span class="ttp-link-g">${g}</span></button></li>`).join('')}</ul>`
  }),
  term: v => ({ title: 'What are you saving?', note: '', body: `<div class="ttp-term">${semesterQuestion()}</div>${actsHtml(v.saveButton)}` }),
  // Nothing worth reviewing, and the phone knows why.
  cantRead: v => {
    const [title, say, typeFirst] = {
      unreadable: ['Too small to read', `This is what the ${v.device.replace('this ', '')} saw. Take it closer and in good light, or screenshot the original file.`],
      across: ['The days run across the top', `${phoneWords(v.device)} can only read sheets with the days down the side.`, true],
      shared: ['Several classes on one sheet', `${phoneWords(v.device)} can only read one. If yours has its own table, crop the photo to it.`, true],
    }[v.problem];
    const button = (type, make) => make(...(type ? ['Type it in instead', 'typeInsteadOfPhoto()', 'tt-error-manual-btn'] : ['Use a different photo', 'scanAnotherPhoto()', 'tt-error-upload-btn']));
    return { title, body: `<div class="ttp-cant">${pieceHtml(v.page, v.spot, 'Part of your photo')}<p class="ttp-say">${say}</p></div>${actsHtml(button(typeFirst, mainButton), button(!typeFirst, quietButton))}` };
  },
};
function fixNote({ row, inside }) {
  return inside ? 'This break is inside a class on the same day. Remove it or change its time.'
    : isBreakEntry(row) && row.subject ? 'Saved as a free slot, not a class. If it is a class, set Type to Lecture.' : '';
}

  return {
    detectSkewAngle, rotateCanvasByAngle, isDarkDominantForInvert,
    preprocessImageForOCR, lightPageArea, bboxOfWords, splitLineByXGap,
    axisOverlapFraction, mergeSegmentsByAxisOverlap, mergeLinesByYGap,
    computeIntervalSpan, splitMultiSessionCellText,
    trySplitByIndependentLines, looksLikeUnresolvedCodeResidue,
    wordsOnSameLine, detectDayAndTimeTokens, mergeSplitHeaderTimeTokens,
    reOcrHeaderBandForTimeTokens, isBboxInsideRegion, reOcrCellRegion,
    mergeAdjacentDuplicatePeriods, reconstructTimetable2DGrid,
    parseTimetableFromGrid, parseTimetableFromTextStream,
    looksLikeJunkTimetableRow, classClashes, layoutRuledByLines, extractTimetableFromImage,
    sanitizeAiScheduleRows, VISION_GRID_INSTRUCTION,
    expandGridCellsToScheduleRows, findRuledCells, parseRuledCellText, learnCellShape, splitRuledCell, nameLooksJoined, phoneReadProblem, problemSpot, writingIn, clashesWith, weekShape, reviewScreens, fixNote, drawPhotoPieces, rowsFromRuledCells,
    readRuledLegends, layoutRuledTimetable, readRuledTimetable, fitAiCellsToRuledGrid, estimateRuledSkew, readMissedCells
  };
}
