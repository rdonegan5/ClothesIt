// On-device background removal, without a model download: grow the background in from the edges of
// the photo across pixels that look like it, then soften the edge. Works best for clothes laid on a
// bed, floor or wall of one colour. Pure: RGBA bytes in, alpha mask out (the app runs it on a canvas).
import { rgbToLab, labDistance } from './colour.js?v=202612212341';

// A few background colours from the border (clothes on a bed have folds and shadows, so more than one).
function borderSamples(lab, w, h) {
  const picks = [];
  const step = Math.max(1, Math.floor((2 * (w + h)) / 64));
  const at = (x, y) => lab[y * w + x];
  for (let x = 0; x < w; x += step) picks.push(at(x, 0), at(x, h - 1));
  for (let y = 0; y < h; y += step) picks.push(at(0, y), at(w - 1, y));
  // Keep distinct ones only.
  const keep = [];
  for (const p of picks) if (!keep.some((q) => labDistance(p, q) < 6)) keep.push(p);
  return keep.slice(0, 24);
}

// Returns a Uint8ClampedArray of alpha (255 = clothing, 0 = background), same size as the picture.
// `tolerance` is how different from the background a pixel may be and still count as background.
export function backgroundMask(data, w, h, { tolerance = 16, edgeStep = 9, feather = 1 } = {}) {
  const n = w * h;
  const lab = new Array(n);
  for (let i = 0; i < n; i++) lab[i] = rgbToLab([data[i * 4], data[i * 4 + 1], data[i * 4 + 2]]);
  const bg = borderSamples(lab, w, h);
  const dist = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    let d = Infinity;
    for (const b of bg) d = Math.min(d, labDistance(lab[i], b));
    dist[i] = d;
  }
  const nearBg = (i) => dist[i];
  const isBg = new Uint8Array(n);
  const queue = new Int32Array(n);
  let head = 0, tail = 0;
  const seed = (i) => {
    if (!isBg[i] && nearBg(i) < tolerance) { isBg[i] = 1; queue[tail++] = i; }
  };
  for (let x = 0; x < w; x++) { seed(x); seed((h - 1) * w + x); }
  for (let y = 0; y < h; y++) { seed(y * w); seed(y * w + w - 1); }
  while (head < tail) {
    const i = queue[head++];
    const x = i % w, y = (i / w) | 0;
    const next = [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, y > 0 ? i - w : -1, y < h - 1 ? i + w : -1];
    for (const j of next) {
      if (j < 0 || isBg[j]) continue;
      // Grow while the colour stays close to the background and doesn't jump (an edge).
      if (nearBg(j) < tolerance * 1.6 && labDistance(lab[i], lab[j]) < edgeStep) {
        isBg[j] = 1;
        queue[tail++] = j;
      }
    }
  }
  // Fill small holes inside the clothing (a white print on a white bed), keep the largest object.
  let alpha = new Uint8ClampedArray(n);
  for (let i = 0; i < n; i++) alpha[i] = isBg[i] ? 0 : 255;
  alpha = keepLargest(alpha, w, h);
  for (let f = 0; f < feather; f++) alpha = blur(alpha, w, h);
  return alpha;
}

// Only the biggest connected piece survives (crumbs of carpet don't).
function keepLargest(alpha, w, h) {
  const n = w * h;
  const label = new Int32Array(n).fill(-1);
  const stack = new Int32Array(n);
  let best = -1, bestSize = 0, id = 0;
  for (let s = 0; s < n; s++) {
    if (!alpha[s] || label[s] >= 0) continue;
    let top = 0, size = 0;
    stack[top++] = s;
    label[s] = id;
    while (top) {
      const i = stack[--top];
      size++;
      const x = i % w;
      for (const j of [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w]) {
        if (j < 0 || j >= n || !alpha[j] || label[j] >= 0) continue;
        label[j] = id;
        stack[top++] = j;
      }
    }
    if (size > bestSize) { bestSize = size; best = id; }
    id++;
  }
  const out = new Uint8ClampedArray(n);
  for (let i = 0; i < n; i++) out[i] = label[i] === best ? 255 : 0;
  return out;
}

function blur(a, w, h) {
  const out = new Uint8ClampedArray(a.length);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let s = 0, c = 0;
      for (let dy = -1; dy <= 1; dy++) {
        const yy = y + dy;
        if (yy < 0 || yy >= h) continue;
        for (let dx = -1; dx <= 1; dx++) {
          const xx = x + dx;
          if (xx < 0 || xx >= w) continue;
          s += a[yy * w + xx]; c++;
        }
      }
      out[y * w + x] = s / c;
    }
  }
  return out;
}

// Share of the picture kept as clothing: the app warns when it kept almost nothing or almost everything.
export function keptShare(alpha) {
  let s = 0;
  for (const v of alpha) s += v;
  return s / (alpha.length * 255);
}
