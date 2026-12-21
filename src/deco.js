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

export const toDataURL = (svg) => `url("data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}")`;
