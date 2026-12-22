// Floral decorations, drawn as soft line art (the same hand as the clothing icons).
const LINE = '#b5707c';
const LEAF = '#b8c4a0';
const LEAF_LINE = '#7f9070';

function petal(cx, cy, r, angle, fill) {
  const a = (angle * Math.PI) / 180;
  const x = cx + Math.cos(a) * r * 0.62;
  const y = cy + Math.sin(a) * r * 0.62;
  return `<ellipse cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" rx="${(r * 0.5).toFixed(1)}" ry="${(r * 0.34).toFixed(1)}" transform="rotate(${angle} ${x.toFixed(1)} ${y.toFixed(1)})" fill="${fill}" stroke="${LINE}" stroke-width="1.2"/>`;
}

export function flower(cx, cy, r, fill = '#f6c1cb', turn = 0) {
  let s = '';
  for (let i = 0; i < 5; i++) s += petal(cx, cy, r, turn + i * 72, fill);
  return s + `<circle cx="${cx}" cy="${cy}" r="${(r * 0.24).toFixed(1)}" fill="#f2d48a" stroke="${LINE}" stroke-width="1"/>`;
}

function leaf(x, y, len, angle) {
  return `<path d="M0 0 Q${len * 0.5} ${-len * 0.32} ${len} 0 Q${len * 0.5} ${len * 0.32} 0 0 Z M2 0 L${len - 3} 0" transform="translate(${x} ${y}) rotate(${angle})" fill="${LEAF}" stroke="${LEAF_LINE}" stroke-width="1.1" stroke-linecap="round"/>`;
}

function bud(x, y, angle, fill = '#ec8fa2') {
  return `<path d="M0 0 Q-5 -8 0 -14 Q5 -8 0 0 Z" transform="translate(${x} ${y}) rotate(${angle})" fill="${fill}" stroke="${LINE}" stroke-width="1.1"/>`;
}

// A corner spray (top-left as drawn; CSS flips it for the other corners).
export function cornerSVG() {
  return `<svg viewBox="0 0 140 140" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">` +
    `<path d="M4 70 Q20 30 70 6" fill="none" stroke="${LEAF_LINE}" stroke-width="1.4" stroke-linecap="round"/>` +
    `<path d="M14 46 Q30 40 40 22" fill="none" stroke="${LEAF_LINE}" stroke-width="1.2" stroke-linecap="round"/>` +
    leaf(10, 58, 20, -120) + leaf(22, 36, 18, 160) + leaf(46, 16, 20, -40) + leaf(58, 10, 16, 40) + leaf(30, 30, 14, -80) +
    flower(28, 28, 15, '#f7c6cf', 8) + flower(60, 9, 9, '#f3a9b8', 30) + flower(9, 62, 8, '#fbe0e4', 12) +
    bud(40, 22, 30) + bud(14, 46, -40, '#f3a9b8') +
    `<circle cx="78" cy="14" r="1.8" fill="${LINE}" opacity=".5"/><circle cx="16" cy="80" r="1.6" fill="${LINE}" opacity=".5"/><circle cx="50" cy="40" r="1.3" fill="${LINE}" opacity=".45"/>` +
    `</svg>`;
}

// A small sprig to sit beside titles.
export function sprigSVG() {
  return `<svg viewBox="0 0 60 40" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">` +
    `<path d="M4 34 Q24 30 44 12" fill="none" stroke="${LEAF_LINE}" stroke-width="1.3" stroke-linecap="round"/>` +
    leaf(16, 31, 12, -70) + leaf(26, 26, 12, 20) + leaf(34, 20, 11, -80) + flower(46, 12, 8, '#f6c1cb', 14) + bud(24, 27, -20) +
    `</svg>`;
}

export function flowerSVG(fill = '#f6c1cb') {
  return `<svg viewBox="0 0 40 40" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">${flower(20, 20, 15, fill, 10)}</svg>`;
}

// ---- Hand-drawn line florals (outline only, a whisper of fill): vines, garlands, wallpaper ----
const INK = '#c48791';
const STEM = '#9aa98a';

// An outlined five-petal flower; `fill` is a faint wash.
function lineFlower(cx, cy, r, turn = 0, fill = '#fbe6ea', ink = INK, w = 1.1) {
  let s = '';
  for (let i = 0; i < 5; i++) {
    const a = ((turn + i * 72) * Math.PI) / 180;
    const x = (cx + Math.cos(a) * r * 0.6).toFixed(1);
    const y = (cy + Math.sin(a) * r * 0.6).toFixed(1);
    s += `<ellipse cx="${x}" cy="${y}" rx="${(r * 0.46).toFixed(1)}" ry="${(r * 0.3).toFixed(1)}" transform="rotate(${turn + i * 72} ${x} ${y})" fill="${fill}" stroke="${ink}" stroke-width="${w}"/>`;
  }
  return s + `<circle cx="${cx}" cy="${cy}" r="${(r * 0.18).toFixed(1)}" fill="none" stroke="${ink}" stroke-width="${w}"/>`;
}
// A leaf as two curves and a vein, no fill.
function lineLeaf(x, y, len, angle, ink = STEM, w = 1.05) {
  return `<path d="M0 0 Q${len * 0.5} ${-len * 0.34} ${len} 0 Q${len * 0.5} ${len * 0.34} 0 0 M${len * 0.15} 0 Q${len * 0.5} -1 ${len * 0.8} 0" transform="translate(${x} ${y}) rotate(${angle})" fill="none" stroke="${ink}" stroke-width="${w}" stroke-linecap="round"/>`;
}
function lineBud(x, y, angle, ink = INK) {
  return `<path d="M0 0 Q-4.5 -7 0 -12 Q4.5 -7 0 0 Z M0 0 L0 4" transform="translate(${x} ${y}) rotate(${angle})" fill="#fbe6ea" stroke="${ink}" stroke-width="1"/>`;
}
const svg = (w, h, body) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}">${body}</svg>`;

// A vine that climbs a tall strip; the tile repeats seamlessly (the stem starts and ends at x=30).
export function vineSVG() {
  const stem = `<path d="M30 0 C44 30 16 50 30 80 C44 110 16 130 30 160 C44 190 16 210 30 240" fill="none" stroke="${STEM}" stroke-width="1.2" stroke-linecap="round"/>`;
  return svg(60, 240, stem +
    lineLeaf(34, 22, 15, -30) + lineLeaf(24, 52, 14, 200) + lineLeaf(36, 98, 13, -20) + lineLeaf(23, 140, 15, 160) +
    lineLeaf(35, 182, 14, -40) + lineLeaf(25, 220, 13, 190) +
    lineFlower(42, 66, 9, 10) + lineFlower(17, 172, 8, 40) + lineBud(20, 112, -50) + lineBud(43, 206, 40) +
    `<circle cx="47" cy="128" r="1.4" fill="${INK}" opacity=".5"/><circle cx="12" cy="30" r="1.2" fill="${INK}" opacity=".45"/>`);
}

// A low garland for empty areas and dividers.
export function garlandSVG() {
  const stem = `<path d="M6 26 C46 8 84 36 130 22 C176 8 214 36 254 18" fill="none" stroke="${STEM}" stroke-width="1.2" stroke-linecap="round"/>`;
  return svg(260, 44, stem +
    lineLeaf(30, 18, 13, -30) + lineLeaf(58, 22, 12, 30) + lineLeaf(98, 28, 13, -10) + lineLeaf(160, 14, 12, 200) + lineLeaf(196, 26, 13, -20) + lineLeaf(228, 22, 12, -60) +
    lineFlower(78, 22, 9, 14) + lineFlower(130, 22, 11, 0) + lineFlower(182, 16, 8, 30) + lineBud(46, 18, -30) + lineBud(214, 26, 40) +
    `<circle cx="110" cy="10" r="1.3" fill="${INK}" opacity=".5"/><circle cx="150" cy="34" r="1.3" fill="${INK}" opacity=".5"/>`);
}

// A tiny sprig for card corners and section headings.
export function lineSprigSVG() {
  return svg(48, 40, `<path d="M4 36 Q20 30 34 12" fill="none" stroke="${STEM}" stroke-width="1.1" stroke-linecap="round"/>` +
    lineLeaf(12, 32, 10, -70) + lineLeaf(20, 26, 10, 20) + lineLeaf(27, 20, 9, -80) + lineFlower(36, 11, 7, 12));
}

// Wallpaper: a few scattered sprigs, drawn very pale (fainter than the vines).
export function wallpaperSVG() {
  const ink = '#e2c3bf', leaf = '#d5dac7';
  const tiny = (x, y, a) => `<g transform="translate(${x} ${y}) rotate(${a})"><path d="M0 10 Q4 4 10 0" fill="none" stroke="${leaf}" stroke-width="1"/>${lineLeaf(2, 7, 6, -60, leaf, 0.9)}${lineFlower(11, -1, 4, 20, 'none', ink, 0.9)}</g>`;
  return svg(220, 220, tiny(30, 40, 0) + tiny(140, 26, 40) + tiny(90, 120, -30) + tiny(186, 150, 15) + tiny(36, 180, 60) +
    `<circle cx="100" cy="60" r="1.3" fill="${ink}"/><circle cx="170" cy="96" r="1.1" fill="${ink}"/><circle cx="60" cy="110" r="1.1" fill="${ink}"/><circle cx="130" cy="200" r="1.3" fill="${ink}"/>`);
}

export const toDataURL =(svg) => `url("data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}")`;

// ---------- Wardrobe style: brass and wood instead of florals ----------
const BRASS = '#b8935a';
const BRASS_DARK = '#7d6036';

// A vertical brass rail with mounting brackets (the sidebar edge, instead of the vine).
export function railSVG() {
  return svg(60, 240, `<rect x="28.5" y="0" width="3" height="240" fill="${BRASS}" opacity=".85"/>` +
    `<rect x="24" y="36" width="12" height="18" rx="2.5" fill="${BRASS_DARK}"/><circle cx="30" cy="41" r="1.4" fill="#e7cf9b"/><circle cx="30" cy="49" r="1.4" fill="#e7cf9b"/>` +
    `<rect x="24" y="156" width="12" height="18" rx="2.5" fill="${BRASS_DARK}"/><circle cx="30" cy="161" r="1.4" fill="#e7cf9b"/><circle cx="30" cy="169" r="1.4" fill="#e7cf9b"/>`);
}

// A hanging rail with three wooden hangers (dividers and empty places, instead of the garland).
export function hangerRailSVG() {
  const hanger = (x) => `<path d="M${x} 9 q0 -5 4 -5 q4 0 4 4 q0 3 -4 5 l0 4" fill="none" stroke="${BRASS}" stroke-width="1.6" stroke-linecap="round"/>` +
    `<path d="M${x - 22} 36 L${x + 4} 18 L${x + 30} 36 Z" fill="none" stroke="#a07a52" stroke-width="3" stroke-linejoin="round"/>`;
  return svg(260, 44, `<rect x="8" y="7" width="244" height="3.2" rx="1.6" fill="${BRASS}"/><circle cx="8" cy="8.6" r="4" fill="${BRASS_DARK}"/><circle cx="252" cy="8.6" r="4" fill="${BRASS_DARK}"/>` +
    hanger(62) + hanger(126) + hanger(190));
}
