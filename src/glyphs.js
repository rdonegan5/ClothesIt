// The interface's own little drawings, in the same hand as the garments (icons.js): a pastel fill with a
// darker outline of the same hue, on a 24 grid, 1.5 stroke, round ends, curves a touch uneven.
// They replace emoji and text glyphs (✓ ↻ ✕ ★) everywhere. See DESIGN_SPEC.md → Components.
//
// Two tones:
//   colour: each drawing in its own pastel hue (tags, vibes, weather, status, empty places)
//   ink:    a wash of currentColor with a currentColor outline (actions inside buttons), so the drawing
//           follows its button's text colour: white on the main button, brass in the Wardrobe style.
//   outline: currentColor lines, no fill (a switch that is off, e.g. a favourite not yet picked).
import { iconColours } from './icons.js?v=202612241320';

export const HUES = {
  blush: '#f4b3c0', petal: '#f6c1cb', rose: '#e47b92', butter: '#f7d27a', peach: '#f5c09c', sage: '#b8c4a0',
  sky: '#bcd6ee', lilac: '#cdbde6', cream: '#fbf3e4', tan: '#e2c39c', snow: '#f4f0f7', steel: '#d9d2cf', paper: '#fffaf5',
};
const H = HUES;

const n = (v) => +v.toFixed(2);
const pt = (cx, cy, r, deg) => [n(cx + Math.cos((deg * Math.PI) / 180) * r), n(cy + Math.sin((deg * Math.PI) / 180) * r)];

// A hand-drawn circle: four quarter curves, each a little off true.
function ring(cx, cy, r, wob = [1, 0.97, 1.02, 0.985]) {
  const k = 0.56;
  const [a, b, c, d] = wob.map((w) => r * w);
  return `M${n(cx)} ${n(cy - a)} C${n(cx + k * b)} ${n(cy - a)} ${n(cx + b)} ${n(cy - k * a)} ${n(cx + b)} ${n(cy)} ` +
    `C${n(cx + b)} ${n(cy + k * c)} ${n(cx + k * b)} ${n(cy + c)} ${n(cx)} ${n(cy + c)} ` +
    `C${n(cx - k * d)} ${n(cy + c)} ${n(cx - d)} ${n(cy + k * c)} ${n(cx - d)} ${n(cy)} ` +
    `C${n(cx - d)} ${n(cy - k * a)} ${n(cx - k * d)} ${n(cy - a)} ${n(cx)} ${n(cy - a)} Z`;
}
// A small true circle (beads, dots).
const dot = (cx, cy, r) => `M${n(cx - r)} ${n(cy)} a${r} ${r} 0 1 0 ${n(2 * r)} 0 a${r} ${r} 0 1 0 ${n(-2 * r)} 0 Z`;
// A petal: an ellipse around (cx, cy), turned by deg.
const petal = (cx, cy, rx, ry, deg) => ({ d: `M${n(cx - rx)} ${n(cy)} a${rx} ${ry} 0 1 0 ${n(2 * rx)} 0 a${rx} ${ry} 0 1 0 ${n(-2 * rx)} 0 Z`, t: `rotate(${deg} ${n(cx)} ${n(cy)})` });
// A rain drop hanging from (x, y), h tall.
const drop = (x, y, h, w = 1.6) => `M${x} ${y} C${n(x - 0.5)} ${n(y + 1)} ${n(x - w)} ${n(y + h * 0.5)} ${n(x - w)} ${n(y + h - w)} A${w} ${w} 0 0 0 ${n(x + w)} ${n(y + h - w)} C${n(x + w)} ${n(y + h * 0.5)} ${n(x + 0.5)} ${n(y + 1)} ${x} ${y} Z`;
// Short strokes around a centre (sun rays, gear teeth guides).
const rays = (cx, cy, r1, r2, angles) => angles.map((a, i) => { const [x1, y1] = pt(cx, cy, r1, a); const [x2, y2] = pt(cx, cy, i % 2 ? r2 - 0.6 : r2, a); return `M${x1} ${y1} L${x2} ${y2}`; }).join(' ');

const CLOUD = 'M7 18 Q3.2 18 3.2 14.9 Q3.3 12 6.4 11.8 Q6.7 7.3 11.1 7.2 Q14.5 7.2 15.7 10 Q16.5 9.4 17.6 9.5 Q20.7 9.9 20.7 13.1 Q21 13.6 20.9 15.3 Q20.7 18 17.8 18 Z';
const CLOUD_D = 'M6.4 11.8 Q8.3 11.9 9.2 13.3';
const cloud = (fill, t = '', s = 1) => [{ d: CLOUD, fill, t, w: 1.5 / s }, { d: CLOUD_D, detail: fill, t, w: 1.1 / s }];
const HEART = (x, y, s) => `M${x} ${n(y + 0.6 * s)} Q${n(x - 1 * s)} ${n(y - 0.6 * s)} ${n(x - 1.8 * s)} ${n(y + 0.2 * s)} Q${n(x - 2.4 * s)} ${n(y + 1.1 * s)} ${x} ${n(y + 3.1 * s)} Q${n(x + 2.4 * s)} ${n(y + 1.1 * s)} ${n(x + 1.8 * s)} ${n(y + 0.2 * s)} Q${n(x + 1 * s)} ${n(y - 0.6 * s)} ${x} ${n(y + 0.6 * s)} Z`;

function snowflake() {
  const arms = [90, 30, -30].map((a) => { const [x1, y1] = pt(12, 12, 8.6, a); const [x2, y2] = pt(12, 12, 8.6, a + 180); return `M${x1} ${y1} L${x2} ${y2}`; }).join(' ');
  const twigs = [0, 60, 120, 180, 240, 300].map((a) => {
    const [px, py] = pt(12, 12, 6.2, a - 90);
    const [l1, l2] = pt(px, py, 1.9, a - 90 - 135);
    const [r1, r2] = pt(px, py, 1.9, a - 90 + 135);
    return `M${l1} ${l2} L${px} ${py} L${r1} ${r2}`;
  }).join(' ');
  const hex = [0, 1, 2, 3, 4, 5].map((i) => pt(12, 12, 2.9, -90 + i * 60).join(' ')).join(' L');
  return [{ d: arms, detail: H.sky, w: 1.5 }, { d: twigs, detail: H.sky, w: 1.3 }, { d: `M${hex} Z`, fill: H.sky, w: 1.3 }];
}

function pearls() {
  const beads = [];
  for (let i = 0; i < 7; i++) {
    const t = -1 + i / 3;
    beads.push({ d: dot(n(12 + 7.4 * t), n(15.6 - 10.4 * t * t), i === 3 ? 2 : 1.75), fill: H.cream });
  }
  return [{ d: 'M3.9 4.6 Q12 24.4 20.1 4.6', line: H.tan, w: 1.1 }, ...beads, { d: drop(12, 17.4, 4.6, 1.5), fill: H.butter }];
}

function blossom(fill = H.petal) {
  const out = [];
  for (let i = 0; i < 5; i++) {
    const a = -90 + i * 72;
    const [x, y] = pt(12, 12, 5.6, a);
    out.push({ ...petal(x, y, 4.5, 3.15, a), fill });
  }
  return [...out, { d: ring(12, 12, 2.3), fill: H.butter }];
}

function daisy() {
  const out = [];
  for (let i = 0; i < 8; i++) {
    const a = -90 + i * 45;
    const [x, y] = pt(12, 12, 5.5, a);
    out.push({ ...petal(x, y, 3.3, 1.75, a), fill: H.paper });
  }
  return [...out, { d: ring(12, 12, 2.7), fill: H.butter }];
}

function gear() {
  const pts = [];
  for (let k = 0; k < 8; k++) {
    const b = k * 45 - 90;
    pts.push(pt(12, 12, 9, b - 9), pt(12, 12, 9, b + 9), pt(12, 12, 6.7, b + 17), pt(12, 12, 6.7, b + 28));
  }
  return [{ d: `M${pts.map(([x, y]) => `${x} ${y}`).join(' L')} Z`, fill: H.tan, w: 1.4 }, { d: ring(12, 12, 2.8), fill: H.paper }];
}

const card = (x1, y1, x2, y2, r = 1.2) => `M${x1} ${n(y1 + r)} Q${x1} ${y1} ${n(x1 + r)} ${y1} L${n(x2 - r)} ${y1} Q${x2} ${y1} ${x2} ${n(y1 + r)} L${x2} ${n(y2 - r)} Q${x2} ${y2} ${n(x2 - r)} ${y2} L${n(x1 + r)} ${y2} Q${x1} ${y2} ${x1} ${n(y2 - r)} Z`;
const SWATCH = 'M9.7 5.4 L11 4.3 L12.3 5.4 L13.6 4.3 L14.9 5.4 L14.9 19.9 Q14.9 20.6 14.2 20.6 L10.4 20.6 Q9.7 20.6 9.7 19.9 Z';

// Each drawing: parts painted in order. A part is { d, fill } (filled, same-hue outline), { d, line } (an
// outline only, in that hue), { d, detail } (a thinner inner line), { d, hi } (a white highlight) or
// { d, solid } (a filled dot in the outline colour). w = stroke width, t = transform.
const G = {
  sun: [{ d: rays(12, 12, 7.2, 9.6, [0, 45, 90, 135, 180, 225, 270, 315]), line: H.butter, w: 1.6 }, { d: ring(12, 12, 4.9), fill: H.butter }, { d: 'M9.6 10.6 Q10 9.3 11.4 9', hi: 1 }],
  suncloud: [{ d: rays(15.4, 8.6, 5.4, 7.4, [-180, -135, -90, -45, 0]), line: H.butter, w: 1.5 }, { d: ring(15.4, 8.6, 3.9), fill: H.butter }, ...cloud(H.snow, 'translate(1.6 5.2) scale(.8)', 0.8)],
  cloud: cloud(H.lilac),
  raincloud: [{ d: drop(8, 15.6, 4.6), fill: H.sky }, { d: drop(12.6, 16.8, 4.6), fill: H.sky }, { d: drop(17, 15.4, 4.6), fill: H.sky }, ...cloud(H.snow, 'translate(0 -3.4)')],
  fog: [...cloud(H.snow, 'translate(0 -3.4)'), { d: 'M3.8 18 Q8.6 17.4 13.8 18 M9.4 21 Q14.4 20.4 20 21', line: H.lilac, w: 1.5 }],
  storm: [{ d: 'M12.8 13.2 L9.8 18.2 L12.4 18.2 L10.9 22 L15.6 16.2 L12.9 16.2 L14.8 13.2 Z', fill: H.butter, w: 1.3 }, ...cloud(H.lilac, 'translate(0 -3.6)')],
  snowflake: snowflake(),
  umbrella: [{ d: 'M12 12.2 L12 18.8 Q12 20.8 10.2 20.8 Q8.6 20.7 8.6 19', line: H.tan, w: 1.6 }, { d: 'M3 12 Q3.4 4.6 12 4.3 Q20.6 4.6 21 12 Q18.8 10.3 16.5 12 Q14.3 10.3 12 12 Q9.7 10.3 7.5 12 Q5.2 10.3 3 12 Z', fill: H.lilac }, { d: 'M12 4.5 Q9.5 7.6 7.5 11.8 M12 4.5 Q14.5 7.6 16.5 11.8 M12 4.3 L12 2.9', detail: H.lilac }],
  leaf: [{ d: 'M5 19.2 Q3.9 9.2 12.4 5.6 Q16.9 4 19.8 4.3 Q20.4 9 18.1 13.6 Q14.1 20.2 5 19.2 Z', fill: H.peach }, { d: 'M4.6 19.8 Q11.2 13.2 16.6 7.6 M9.6 14.6 L9.3 11.1 M12.6 11.7 L13.7 9.2 M11.7 12.5 L14.9 12.7', detail: H.peach }],
  tulip: [{ d: 'M12 13.6 Q11.7 17.4 12.1 21.2', line: H.sage, w: 1.5 }, { d: 'M12 19.6 Q7.6 19.4 6.6 15.4 Q10.9 15.4 12 19.6 Z', fill: H.sage }, { d: 'M7 6.6 Q6.7 12.8 12 13.6 Q17.3 12.8 17 6.6 L14.6 8.8 L12 5.4 L9.4 8.8 Z', fill: H.blush }, { d: 'M12 5.6 L12 11.6', detail: H.blush }],
  scarf: [{ d: 'M4.6 5.2 Q12 9.4 19.4 5.2 L19.6 9.8 Q17.2 11.2 15.8 11.5 L18 20 L13.8 20.5 L12.6 11.8 Q8.6 11.2 4.4 9.8 Z', fill: H.blush }, { d: 'M4.7 7.6 Q12 11.8 19.5 7.6 M14.2 20.5 L14.1 22.2 M16 20.3 L16.1 22 M17.8 20.1 L18.1 21.7 M13.3 15.4 L17 15', detail: H.blush }],
  daisy: daisy(),
  mug: [{ d: 'M8.6 6.4 Q7.6 5.1 8.6 3.9 Q9.5 2.8 8.7 1.7 M12.4 6.4 Q11.5 5.1 12.5 3.9 Q13.4 2.8 12.6 1.7', detail: H.petal }, { d: 'M16 10.8 Q19.9 10.4 19.7 13.5 Q19.4 16.5 15.5 16.7', line: H.petal, w: 1.6 }, { d: 'M4.8 8.8 L16.4 8.8 Q16.6 15.4 15.4 18.2 Q14.6 20.1 10.6 20.1 Q6.6 20.1 5.8 18.2 Q4.6 15.4 4.8 8.8 Z', fill: H.petal }, { d: HEART(10.6, 12.2, 1), fill: H.rose, w: 1.1 }],
  bow: [{ d: 'M11 12.2 L8 19.2 L9.9 18.6 L10.6 20.2 L12.4 12.4 Z', fill: H.blush }, { d: 'M13 12.2 L16 19.2 L14.1 18.6 L13.4 20.2 L11.6 12.4 Z', fill: H.blush }, { d: 'M12 11 Q8.4 6 4.5 7.5 Q2.8 11 4.5 14.5 Q8.4 15.9 12 11.8 Z', fill: H.blush }, { d: 'M12 11 Q15.6 6 19.5 7.5 Q21.2 11 19.5 14.5 Q15.6 15.9 12 11.8 Z', fill: H.blush }, { d: 'M5.6 9.4 Q7.8 9.6 9.6 11 M18.4 9.4 Q16.2 9.6 14.4 11', detail: H.blush }, { d: 'M10.5 9.7 Q12 9.1 13.5 9.7 L13.5 12.7 Q12 13.3 10.5 12.7 Z', fill: H.blush }],
  pearls: pearls(),
  sneaker: [{ d: 'M3 15.6 Q3 11.4 5.4 10.4 L9.3 9.5 Q10.9 12 13.9 12 L17 12.6 Q21.2 13.4 21.2 16.4 L21.2 16.6 L3 16.6 Z', fill: H.sky }, { d: 'M3 16.6 L21.2 16.6 L21.2 18.1 Q21.2 18.9 20.4 18.9 L3.8 18.9 Q3 18.9 3 18.1 Z', fill: H.paper }, { d: 'M8.3 10.5 L9.9 12.5 M10.4 10 L11.9 11.9 M5.4 12.6 Q4.6 14 5.2 15.4', detail: H.sky }],
  briefcase: [{ d: 'M9 7.6 L9 5.9 Q9 4.8 10.1 4.8 L13.9 4.8 Q15 4.8 15 5.9 L15 7.6', line: H.tan, w: 1.6 }, { d: 'M3.5 9 Q3.5 7.6 4.9 7.6 L19.1 7.6 Q20.5 7.6 20.5 9 L20.5 18 Q20.5 19.4 19.1 19.4 L4.9 19.4 Q3.5 19.4 3.5 18 Z', fill: H.tan }, { d: 'M3.6 12.4 Q12 13.9 20.4 12.4', detail: H.tan }, { d: 'M10.8 12.3 L13.2 12.3 L13.2 14.9 L10.8 14.9 Z', fill: H.butter, w: 1.2 }],
  letter: [{ d: 'M3.4 7.2 Q3.4 6.2 4.4 6.2 L19.6 6.2 Q20.6 6.2 20.6 7.2 L20.6 17.6 Q20.6 18.6 19.6 18.6 L4.4 18.6 Q3.4 18.6 3.4 17.6 Z', fill: H.petal }, { d: 'M3.8 6.8 L12 13 L20.2 6.8', detail: H.petal, w: 1.3 }, { d: HEART(12, 11.6, 1.15), fill: H.rose, w: 1.1 }],
  balloon: [{ d: 'M12 16.9 Q10.4 18.6 12 19.8 Q13.5 21 12 22.4', line: H.tan, w: 1.2 }, { d: 'M12 2.9 Q17.6 3 17.6 9 Q17.4 14.2 12 15.7 Q6.6 14.2 6.4 9 Q6.4 3 12 2.9 Z', fill: H.peach }, { d: 'M10.9 15.6 L13.1 15.6 L12 17 Z', fill: H.peach, w: 1.2 }, { d: 'M9.1 7.6 Q9.5 6 11 5.5', hi: 1 }],
  blossom: blossom(),
  basket: [{ d: 'M6.2 9.4 Q6.8 5.4 10.6 6.4 Q12.4 4.4 15.2 6 Q17.8 5.9 18.2 9.3 Z', fill: H.sky }, { d: 'M3.3 10.6 L20.7 10.6 L18.9 19.3 Q18.7 20.3 17.7 20.3 L6.3 20.3 Q5.3 20.3 5.1 19.3 Z', fill: H.tan }, { d: 'M4.1 13.7 L19.9 13.7 M4.8 16.9 L19.2 16.9 M9 10.8 L9.6 20.1 M15 10.8 L14.4 20.1', detail: H.tan }, { d: 'M2.8 10.6 Q2.8 9.3 4.1 9.3 L19.9 9.3 Q21.2 9.3 21.2 10.6', line: H.tan, w: 1.5 }],
  hanger: [{ d: 'M12 8.6 L12 7 Q12 4.5 14 4.5 Q15.9 4.6 15.7 6.5', line: H.tan, w: 1.6 }, { d: 'M12 8.6 L3.3 15.7 Q2.6 17 3.9 17.2 L20.1 17.2 Q21.4 17 20.7 15.7 Z', fill: H.tan }, { d: 'M5.4 15.6 L18.6 15.6', detail: H.tan }],
  another: [{ d: 'M18.4 9.6 Q16.8 5.2 12 5.2 Q6.6 5.3 5.6 10.4 M18.9 5 L18.6 9.6 L14.2 9.1 M5.6 14.4 Q7.2 18.8 12 18.8 Q17.4 18.7 18.4 13.6 M5.1 19 L5.4 14.4 L9.8 14.9', line: H.rose, w: 1.7 }],
  x: [{ d: 'M6.6 6.4 Q12.2 11.8 17.5 17.6 M17.4 6.5 Q12 12.2 6.5 17.5', line: H.rose, w: 1.8 }],
  pin: [{ d: 'M11.2 11 L20 19.8', line: H.steel, w: 1.5 }, { d: ring(8.4, 8.2, 3.9), fill: H.rose }, { d: 'M6.7 7.4 Q7.1 6.2 8.3 5.9', hi: 1 }],
  pen: [{ d: 'M5 19 L6 14.8 L15.6 5.2 Q16.8 4 18 5.2 L18.8 6 Q20 7.2 18.8 8.4 L9.2 18 Z', fill: H.butter }, { d: 'M5 19 L6 14.8 L9.2 18 Z', fill: H.peach, w: 1.2 }, { d: 'M13.9 6.9 L17.1 10.1', detail: H.butter }],
  scissors: [{ d: 'M9.6 14.2 L18.6 4.6 M14.4 14.2 L5.4 4.6', line: H.steel, w: 1.7 }, { d: ring(7.3, 17.3, 2.9), fill: H.blush }, { d: ring(16.7, 17.3, 2.9), fill: H.blush }, { d: dot(12, 11.6, 0.9), solid: H.steel }],
  find: [{ d: 'M15 15 L19.9 19.9', line: H.tan, w: 2.8 }, { d: ring(10.4, 10.4, 6), fill: H.sky }, { d: 'M7.3 9.2 Q7.8 7.4 9.6 7', hi: 1 }],
  place: [{ d: 'M12 21.2 Q5.4 14.6 5.4 9.8 Q5.6 3.4 12 3.2 Q18.4 3.4 18.6 9.8 Q18.6 14.6 12 21.2 Z', fill: H.blush }, { d: ring(12, 9.8, 2.5), fill: H.paper }],
  camera: [{ d: 'M3.6 8.6 Q3.6 7 5.2 7 L7.6 7 L9 5 L15 5 L16.4 7 L18.8 7 Q20.4 7 20.4 8.6 L20.4 17.4 Q20.4 19 18.8 19 L5.2 19 Q3.6 19 3.6 17.4 Z', fill: H.petal }, { d: ring(12, 12.9, 3.7), fill: H.sky }, { d: 'M10.6 11.8 Q11 10.9 12 10.7', hi: 1 }, { d: dot(17.6, 9.6, 0.7), solid: H.petal }],
  photo: [{ d: card(3.6, 4.6, 20.4, 19.4, 1.6), fill: H.cream }, { d: 'M3.8 17.2 L8.8 12.4 L12.6 15.6 L15.4 13.2 L20.2 17.4 L20.2 17.9 Q20.2 19.2 18.9 19.2 L5.1 19.2 Q3.8 19.2 3.8 17.9 Z', fill: H.sage, w: 1.3 }, { d: ring(8.6, 8.8, 1.8), fill: H.butter, w: 1.2 }],
  link: [{ d: 'M10.4 13.6 Q8.6 11.8 10.4 10 L12.9 7.5 Q14.7 5.7 16.5 7.5 Q18.3 9.3 16.5 11.1 L15.4 12.2 M13.6 10.4 Q15.4 12.2 13.6 14 L11.1 16.5 Q9.3 18.3 7.5 16.5 Q5.7 14.7 7.5 12.9 L8.6 11.8', line: H.rose, w: 1.7 }],
  paste: [{ d: card(5.6, 4.4, 18.4, 20.8, 1.4), fill: H.tan }, { d: 'M8 7.4 L16 7.4 L16 18.6 L8 18.6 Z', fill: H.paper, w: 1.1 }, { d: card(9.2, 2.9, 14.8, 6, 0.8), fill: H.lilac, w: 1.3 }, { d: 'M9.8 10.6 L14.2 10.6 M9.8 13.4 L13.2 13.4 M9.8 16 L14 16', detail: H.tan }],
  share: [{ d: 'M7.4 10.4 L6 10.4 Q4.6 10.4 4.6 11.8 L4.6 18.8 Q4.6 20.2 6 20.2 L18 20.2 Q19.4 20.2 19.4 18.8 L19.4 11.8 Q19.4 10.4 18 10.4 L16.6 10.4 M12 15 L12 3.8 M8.6 7 L12 3.6 L15.4 7', line: H.rose, w: 1.7 }],
  plus: [{ d: 'M12 5 Q11.8 12 12 19 M5 12 Q12 12.2 19 12', line: H.rose, w: 2 }],
  minus: [{ d: 'M5 12 Q12 12.2 19 12', line: H.rose, w: 2 }],
  bag: [{ d: 'M9 8.4 L9 7 Q9 3.8 12 3.8 Q15 3.8 15 7 L15 8.4', line: H.blush, w: 1.6 }, { d: 'M5.2 8.4 L18.8 8.4 L18 19.4 Q17.9 20.4 16.9 20.4 L7.1 20.4 Q6.1 20.4 6 19.4 Z', fill: H.blush }, { d: 'M8.6 11.2 Q12 12.6 15.4 11.2', detail: H.blush }],
  dots: [{ d: `${dot(6, 12, 1.7)} ${dot(12, 12, 1.7)} ${dot(18, 12, 1.7)}`, solid: H.rose }],
  move: [{ d: 'M12 3.6 L12 20.4 M3.6 12 L20.4 12 M12 3.6 L9.6 6 M12 3.6 L14.4 6 M12 20.4 L9.6 18 M12 20.4 L14.4 18 M3.6 12 L6 9.6 M3.6 12 L6 14.4 M20.4 12 L18 9.6 M20.4 12 L18 14.4', line: H.rose, w: 1.6 }],
  heart: [{ d: 'M12 20 Q4.3 15.2 4.3 9.8 Q4.5 5.5 8.4 5.3 Q10.8 5.3 12 7.6 Q13.2 5.3 15.6 5.3 Q19.5 5.5 19.7 9.8 Q19.7 15.2 12 20 Z', fill: H.blush }, { d: 'M7.1 8.9 Q7.5 7.6 8.8 7.3', hi: 1 }],
  flip: [{ d: 'M5 9 Q6.4 5 11.8 4.8 Q15.6 4.9 17.4 7.2 L19 8.4 M19 4.2 L19 8.4 L14.8 8.4 M19 15 Q17.6 19 12.2 19.2 Q8.4 19.1 6.6 16.8 L5 15.6 M5 19.8 L5 15.6 L9.2 15.6', line: H.rose, w: 1.7 }],
  filter: [{ d: 'M3.8 7 L20.2 7 M3.8 12 L20.2 12 M3.8 17 L20.2 17', line: H.tan, w: 1.5 }, { d: ring(9, 7, 2.1), fill: H.blush, w: 1.3 }, { d: ring(15.4, 12, 2.1), fill: H.butter, w: 1.3 }, { d: ring(8, 17, 2.1), fill: H.sage, w: 1.3 }],
  swatch: [{ d: SWATCH, fill: H.sage, t: 'rotate(-36 12.3 20.6)', w: 1.3 }, { d: SWATCH, fill: H.butter, t: 'rotate(36 12.3 20.6)', w: 1.3 }, { d: SWATCH, fill: H.blush, w: 1.4 }],
  three: [{ d: card(2.6, 6.8, 8.2, 17.2), fill: H.cream }, { d: card(15.8, 6.8, 21.4, 17.2), fill: H.cream }, { d: card(8.9, 4.4, 15.1, 19.6), fill: H.blush }],
  one: [{ d: card(6.4, 3.6, 17.6, 20.4, 1.6), fill: H.blush }, { d: 'M9.4 16.4 L14.6 16.4', detail: H.blush }],
  tee: [{ d: 'M8.2 3.8 Q5.2 4.5 2.6 7.9 Q3.4 10.1 4.9 11.2 L6.8 9.9 Q6.4 15.4 6.9 20.6 Q12 21.6 17.1 20.6 Q17.6 15.4 17.2 9.9 L19.1 11.2 Q20.6 10.1 21.4 7.9 Q18.8 4.5 15.8 3.8 Q14.2 6.2 12 6.2 Q9.8 6.2 8.2 3.8 Z', fill: H.blush }, { d: 'M9 4.2 Q12 7.2 15 4.2', detail: H.blush }],
  tag: [{ d: 'M8.8 12 Q5.4 10.4 3.2 6', line: H.tan, w: 1.2 }, { d: 'M3.6 12 L8.4 6.4 L19.2 6.4 Q20.4 6.4 20.4 7.6 L20.4 16.4 Q20.4 17.6 19.2 17.6 L8.4 17.6 Z', fill: H.cream }, { d: ring(8.8, 12, 1.4), fill: H.paper, w: 1.2 }, { d: 'M12.4 10.4 L17.6 10.4 M12.4 13.6 L16 13.6', detail: H.cream }],
  book: [{ d: 'M5 5.4 Q5 4 6.4 4 L18.4 4 Q19.4 4 19.4 5 L19.4 20 L6.4 20 Q5 20 5 18.6 Z', fill: H.petal }, { d: 'M8.2 4.2 L8.2 19.8', detail: H.petal }, { d: 'M14.2 4 L14.2 9.6 L15.7 8.4 L17.2 9.6 L17.2 4', fill: H.rose, w: 1.2 }],
  gear: gear(),
};

export const GLYPHS = Object.keys(G);

// One drawing as an inline <svg>. label: a name for screen readers (otherwise it is hidden from them).
export function glyph(name, { tone = 'colour', size = 20, label = '', cls = '' } = {}) {
  const parts = G[name];
  if (!parts) return '';
  const ink = tone !== 'colour';
  const body = parts.map((p) => {
    const t = p.t ? ` transform="${p.t}"` : '';
    if (p.hi) return ink ? '' : `<path d="${p.d}"${t} stroke="#ffffff" stroke-width="1.1" opacity=".85"/>`;
    if (p.solid) return `<path d="${p.d}"${t} fill="${ink ? 'currentColor' : iconColours(p.solid).line}" stroke="none"/>`;
    if (p.detail) return `<path d="${p.d}"${t} stroke="${ink ? 'currentColor' : iconColours(p.detail).detail}" stroke-width="${p.w || 1.1}" opacity="${ink ? 0.65 : 0.9}"/>`;
    if (p.line) return `<path d="${p.d}"${t} stroke="${ink ? 'currentColor' : iconColours(p.line).line}" stroke-width="${n(p.w || 1.5)}"/>`;
    const fill = tone === 'outline' ? 'none' : ink ? 'currentColor' : p.fill;
    const wash = tone === 'ink' ? ' fill-opacity=".2"' : '';
    return `<path d="${p.d}"${t} fill="${fill}"${wash} stroke="${ink ? 'currentColor' : iconColours(p.fill).line}" stroke-width="${n(p.w || 1.5)}"/>`;
  }).join('');
  const a11y = label ? `role="img" aria-label="${label}"` : 'aria-hidden="true"';
  return `<svg class="g ${tone}${cls ? ` ${cls}` : ''}" viewBox="0 0 24 24" width="${size}" height="${size}" ${a11y} focusable="false"><g fill="none" stroke-linecap="round" stroke-linejoin="round">${body}</g></svg>`;
}
