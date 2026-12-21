// Colours: reading them off a photo, naming them, and judging whether two go together.
// Pure functions over plain arrays (RGBA bytes), so they run in node tests and in the browser alike.

// The named colours an item can have. `neutral` colours go with everything.
export const PALETTE = [
  { id: 'black', name: 'Black', hex: '#232023', neutral: true },
  { id: 'charcoal', name: 'Charcoal', hex: '#4a4747', neutral: true },
  { id: 'grey', name: 'Grey', hex: '#9b9799', neutral: true },
  { id: 'white', name: 'White', hex: '#f8f6f1', neutral: true },
  { id: 'cream', name: 'Cream', hex: '#efe3cc', neutral: true },
  { id: 'beige', name: 'Beige', hex: '#d6bf9f', neutral: true },
  { id: 'camel', name: 'Camel', hex: '#b88a58', neutral: true },
  { id: 'brown', name: 'Brown', hex: '#73513a', neutral: true },
  { id: 'navy', name: 'Navy', hex: '#26324d', neutral: true },
  { id: 'denim', name: 'Denim', hex: '#5576a0', neutral: true },
  { id: 'lightblue', name: 'Light blue', hex: '#a9c7e6' },
  { id: 'blue', name: 'Blue', hex: '#3d68c0' },
  { id: 'teal', name: 'Teal', hex: '#2f8c88' },
  { id: 'sage', name: 'Sage', hex: '#a6b38e' },
  { id: 'green', name: 'Green', hex: '#4c8a4c' },
  { id: 'olive', name: 'Olive', hex: '#6d6a36' },
  { id: 'yellow', name: 'Yellow', hex: '#f1d04e' },
  { id: 'mustard', name: 'Mustard', hex: '#c89a2f' },
  { id: 'orange', name: 'Orange', hex: '#e5823b' },
  { id: 'coral', name: 'Coral', hex: '#ef7f6f' },
  { id: 'red', name: 'Red', hex: '#c7323d' },
  { id: 'burgundy', name: 'Burgundy', hex: '#7a2034' },
  { id: 'blush', name: 'Blush', hex: '#f3cfd0' },
  { id: 'pink', name: 'Pink', hex: '#f0a3b6' },
  { id: 'hotpink', name: 'Hot pink', hex: '#df467c' },
  { id: 'lilac', name: 'Lilac', hex: '#c4a9d9' },
  { id: 'purple', name: 'Purple', hex: '#774899' },
];

const BY_ID = new Map(PALETTE.map((p) => [p.id, p]));
export const paletteById = (id) => BY_ID.get(id) || null;

export function hexToRgb(hex) {
  const h = String(hex || '').replace('#', '');
  const full = h.length === 3 ? h.split('').map((c) => c + c).join('') : h.padEnd(6, '0').slice(0, 6);
  const n = parseInt(full, 16);
  return Number.isNaN(n) ? [0, 0, 0] : [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function rgbToHex([r, g, b]) {
  return '#' + [r, g, b].map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
}

// HSL with h in degrees, s and l in 0..1.
export function rgbToHsl([r, g, b]) {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h;
  if (max === r) h = (g - b) / d + (g < b ? 6 : 0);
  else if (max === g) h = (b - r) / d + 2;
  else h = (r - g) / d + 4;
  return [h * 60, s, l];
}

// CIE Lab (D65), for distances that look right to the eye.
export function rgbToLab([r, g, b]) {
  const lin = (c) => {
    c /= 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  const R = lin(r), G = lin(g), B = lin(b);
  const x = (R * 0.4124 + G * 0.3576 + B * 0.1805) / 0.95047;
  const y = R * 0.2126 + G * 0.7152 + B * 0.0722;
  const z = (R * 0.0193 + G * 0.1192 + B * 0.9505) / 1.08883;
  const f = (t) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  const fx = f(x), fy = f(y), fz = f(z);
  return [116 * fy - 16, 500 * (fx - fy), 200 * (fy - fz)];
}

export function labDistance(a, b) {
  return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
}

const PALETTE_LAB = PALETTE.map((p) => ({ ...p, lab: rgbToLab(hexToRgb(p.hex)) }));

// The palette colour closest to any hex.
export function nearestColour(hex) {
  const lab = rgbToLab(hexToRgb(hex));
  let best = PALETTE_LAB[0];
  let bestD = Infinity;
  for (const p of PALETTE_LAB) {
    const d = labDistance(lab, p.lab);
    if (d < bestD) { bestD = d; best = p; }
  }
  return BY_ID.get(best.id);
}

export function isNeutral(hex) {
  const p = nearestColour(hex);
  if (p.neutral) return true;
  const [, s, l] = rgbToHsl(hexToRgb(hex));
  return s < 0.12 || l < 0.12 || l > 0.94;
}

// Mix two hex colours: t = 0 gives a, 1 gives b.
export function mix(a, b, t) {
  const A = hexToRgb(a), B = hexToRgb(b);
  return rgbToHex(A.map((v, i) => v + (B[i] - v) * t));
}

export function luminance(hex) {
  const [r, g, b] = hexToRgb(hex);
  return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
}

// Colour words in a typed name ("pink hoodie") → palette id.
const COLOUR_WORDS = [
  ['hot pink', 'hotpink'], ['light blue', 'lightblue'], ['baby blue', 'lightblue'], ['sky blue', 'lightblue'], ['off white', 'cream'], ['off-white', 'cream'],
  ['black', 'black'], ['charcoal', 'charcoal'], ['grey', 'grey'], ['gray', 'grey'], ['silver', 'grey'], ['white', 'white'], ['ivory', 'cream'], ['cream', 'cream'],
  ['beige', 'beige'], ['tan', 'camel'], ['nude', 'beige'], ['khaki', 'beige'], ['camel', 'camel'], ['brown', 'brown'], ['chocolate', 'brown'], ['navy', 'navy'], ['denim', 'denim'], ['jeans', 'denim'],
  ['blue', 'blue'], ['cobalt', 'blue'], ['teal', 'teal'], ['turquoise', 'teal'], ['mint', 'sage'], ['sage', 'sage'], ['green', 'green'], ['emerald', 'green'], ['olive', 'olive'], ['khaki green', 'olive'],
  ['yellow', 'yellow'], ['lemon', 'yellow'], ['mustard', 'mustard'], ['gold', 'mustard'], ['orange', 'orange'], ['rust', 'orange'], ['peach', 'coral'], ['coral', 'coral'], ['red', 'red'], ['cherry', 'red'],
  ['burgundy', 'burgundy'], ['wine', 'burgundy'], ['maroon', 'burgundy'], ['blush', 'blush'], ['pink', 'pink'], ['rose', 'pink'], ['fuchsia', 'hotpink'], ['magenta', 'hotpink'],
  ['lilac', 'lilac'], ['lavender', 'lilac'], ['purple', 'purple'], ['plum', 'purple'], ['violet', 'purple'],
];

// Every colour word in a name, in the order written ("pink and white striped top" → pink, white).
export function guessColours(name) {
  const text = ` ${String(name || '').toLowerCase().replace(/[^a-z\- ]+/g, ' ')} `;
  const hits = [];
  for (const [word, id] of COLOUR_WORDS) {
    let i = text.indexOf(` ${word} `);
    if (i < 0) i = text.indexOf(` ${word}-`);
    if (i >= 0 && !hits.some((h) => h.id === id || (i >= h.i && i < h.i + h.len))) hits.push({ id, i, len: word.length + 1 });
  }
  return hits.sort((a, b) => a.i - b.i).map((h) => h.id);
}

export function guessColour(name) {
  const text = ` ${String(name || '').toLowerCase()} `;
  for (const [word, id] of COLOUR_WORDS) if (text.includes(` ${word} `) || text.includes(` ${word}-`)) return id;
  return null;
}

// ---------- Reading colours off a photo ----------

// The background colour, from the pixels along the border (the median, which ignores a stray edge of cloth).
export function borderColour(data, w, h) {
  const rs = [], gs = [], bs = [];
  const step = Math.max(1, Math.floor((w + h) / 200));
  const push = (x, y) => {
    const o = (y * w + x) * 4;
    if (data[o + 3] < 128) return;
    rs.push(data[o]); gs.push(data[o + 1]); bs.push(data[o + 2]);
  };
  for (let x = 0; x < w; x += step) { push(x, 0); push(x, h - 1); }
  for (let y = 0; y < h; y += step) { push(0, y); push(w - 1, y); }
  if (!rs.length) return null;
  const med = (a) => a.sort((p, q) => p - q)[a.length >> 1];
  return [med(rs), med(gs), med(bs)];
}

// The main colours of a picture: k-means over the pixels, weighting the middle (where the clothing
// usually is) and skipping see-through pixels and anything close to the background.
// Returns [{ hex, id, name, share }] biggest first, palette names merged.
export function extractColours(data, w, h, { k = 4, maxSamples = 3000, skipBackground = true } = {}) {
  const bg = skipBackground ? borderColour(data, w, h) : null;
  const bgLab = bg ? rgbToLab(bg) : null;
  const total = w * h;
  const stride = Math.max(1, Math.floor(total / maxSamples));
  const pts = [];
  for (let i = 0; i < total; i += stride) {
    const o = i * 4;
    if (data[o + 3] < 128) continue;
    const rgb = [data[o], data[o + 1], data[o + 2]];
    const lab = rgbToLab(rgb);
    if (bgLab && labDistance(lab, bgLab) < 12) continue;
    const x = (i % w) / w - 0.5;
    const y = Math.floor(i / w) / h - 0.5;
    const weight = Math.exp(-(x * x + y * y) / 0.18);
    pts.push({ lab, rgb, weight });
  }
  if (!pts.length) return [];
  // Deterministic k-means++ style start: the heaviest point, then each next the farthest.
  const centres = [pts.reduce((a, b) => (b.weight > a.weight ? b : a)).lab.slice()];
  while (centres.length < Math.min(k, pts.length)) {
    let far = null, farD = -1;
    for (const p of pts) {
      const d = Math.min(...centres.map((c) => labDistance(p.lab, c))) * p.weight;
      if (d > farD) { farD = d; far = p; }
    }
    if (farD <= 0) break;
    centres.push(far.lab.slice());
  }
  let groups = [];
  for (let iter = 0; iter < 8; iter++) {
    groups = centres.map(() => ({ w: 0, lab: [0, 0, 0], rgb: [0, 0, 0] }));
    for (const p of pts) {
      let best = 0, bestD = Infinity;
      centres.forEach((c, j) => {
        const d = labDistance(p.lab, c);
        if (d < bestD) { bestD = d; best = j; }
      });
      const g = groups[best];
      g.w += p.weight;
      for (let j = 0; j < 3; j++) { g.lab[j] += p.lab[j] * p.weight; g.rgb[j] += p.rgb[j] * p.weight; }
    }
    groups.forEach((g, j) => { if (g.w) centres[j] = g.lab.map((v) => v / g.w); });
  }
  const sum = groups.reduce((a, g) => a + g.w, 0) || 1;
  const merged = new Map();
  for (const g of groups) {
    if (!g.w) continue;
    const hex = rgbToHex(g.rgb.map((v) => v / g.w));
    const p = nearestColour(hex);
    const prev = merged.get(p.id);
    if (prev) prev.share += g.w / sum;
    else merged.set(p.id, { hex, id: p.id, name: p.name, share: g.w / sum });
  }
  return [...merged.values()].filter((c) => c.share >= 0.08).sort((a, b) => b.share - a.share);
}

// ---------- Do two colours go together? ----------

// 0 (clash) .. 1 (lovely). Neutrals go with anything; same family, neighbours on the wheel and
// opposites read as intended; colours a quarter-turn apart, both strong, clash. Pastels forgive a lot.
export function harmony(a, b) {
  const na = isNeutral(a), nb = isNeutral(b);
  if (na && nb) return 0.85;
  if (na || nb) return 0.95;
  const [h1, s1, l1] = rgbToHsl(hexToRgb(a));
  const [h2, s2, l2] = rgbToHsl(hexToRgb(b));
  let d = Math.abs(h1 - h2);
  if (d > 180) d = 360 - d;
  let score;
  if (d < 20) score = 0.9;
  else if (d < 45) score = 0.8;
  else if (d >= 150) score = 0.7;
  else if (d >= 105) score = 0.5;
  else score = 0.25;
  if (l1 > 0.72 && l2 > 0.72) score = Math.max(score, 0.7); // two pastels
  if (score < 0.5 && Math.min(s1, s2) < 0.3) score += 0.2; // one of them is muted
  return Math.min(1, score);
}

// A whole outfit's colours: the average harmony of every pair, less a little for each strong colour past two.
export function outfitHarmony(hexes) {
  const list = hexes.filter(Boolean);
  if (list.length < 2) return 1;
  let sum = 0, n = 0;
  for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) { sum += harmony(list[i], list[j]); n++; }
  const strong = new Set(list.filter((h) => !isNeutral(h)).map((h) => nearestColour(h).id)).size;
  return Math.max(0, sum / n - Math.max(0, strong - 2) * 0.12);
}
