// Where each piece of an outfit sits on the flat-lay, stacked the way it is worn: a hat on top,
// the top's hem over the waistband, the bottom's hem just above the shoes, a coat laid behind,
// the bag at the hip and jewellery at the neckline.
// Pure: pieces in, boxes out ({ slot, left, top, width, z, rotate } in % of the board).

// Where things are inside each drawing, as fractions of its square box (from the 64×64 icons).
// neck: where the garment starts; hem: where it ends; waist: where a bottom's waistband is.
const M = {
  tshirt: { neck: 0.15, hem: 0.87 }, longsleeve: { neck: 0.15, hem: 0.88 }, blouse: { neck: 0.14, hem: 0.87 }, tank: { neck: 0.11, hem: 0.87 },
  sweater: { neck: 0.15, hem: 0.86 }, hoodie: { neck: 0.13, hem: 0.87 }, cardigan: { neck: 0.15, hem: 0.86 },
  jeans: { waist: 0.13, hem: 0.91 }, trousers: { waist: 0.13, hem: 0.91 }, leggings: { waist: 0.13, hem: 0.9 }, sweatpants: { waist: 0.13, hem: 0.9 },
  skirt: { waist: 0.16, hem: 0.85 }, shorts: { waist: 0.19, hem: 0.69 },
  dress: { neck: 0.09, waist: 0.44, hem: 0.9 }, longdress: { neck: 0.06, waist: 0.4, hem: 0.97 },
  coat: { neck: 0.1, hem: 0.91 }, jacket: { neck: 0.12, hem: 0.77 }, puffer: { neck: 0.14, hem: 0.87 },
  sneakers: { neck: 0.41, hem: 0.76 }, heels: { neck: 0.45, hem: 0.86 }, boots: { neck: 0.09, hem: 0.82 },
  flats: { neck: 0.53, hem: 0.76 }, sandals: { neck: 0.48, hem: 0.79 },
  hat: { neck: 0.3, hem: 0.75 }, beanie: { neck: 0.18, hem: 0.81 }, sunglasses: { neck: 0.39, hem: 0.66 },
  necklace: { neck: 0.14, hem: 0.86 }, scarf: { neck: 0.14, hem: 0.92 }, belt: { neck: 0.38, hem: 0.62 },
  croptop: { neck: 0.19, hem: 0.67 }, vest: { neck: 0.13, hem: 0.87 }, jumpsuit: { neck: 0.08, waist: 0.45, hem: 0.92 },
  blazer: { neck: 0.11, hem: 0.83 }, loafers: { neck: 0.53, hem: 0.76 }, cap: { neck: 0.3, hem: 0.68 },
  earrings: { neck: 0.25, hem: 0.76 }, bracelet: { neck: 0.31, hem: 0.78 }, bow: { neck: 0.27, hem: 0.78 },
  handbag: { neck: 0.19, hem: 0.88 }, tote: { neck: 0.14, hem: 0.91 }, backpack: { neck: 0.07, hem: 0.89 },
};
// A photo (not cut out) fills its box, so it stacks like overlapping snapshots.
const PHOTO = { neck: 0.03, waist: 0.04, hem: 0.97 };
const HEAD = ['hat', 'beanie', 'sunglasses', 'cap', 'bow'];
const NECK = ['necklace', 'scarf'];

const SIZE = { top: 46, bottom: 42, dress: 54, outer: 52, shoes: 30, bag: 28, hat: 32, beanie: 26, sunglasses: 26, cap: 30, bow: 22, earrings: 20, bracelet: 22, necklace: 20, scarf: 30, belt: 38 };
export const BOARD_H = 115; // board height in units of its width (width = 100)

function metric(p) {
  if (p.photo) return PHOTO;
  return M[p.kind] || PHOTO;
}

// pieces: { slot: { kind, photo } }  (photo = true for an uncut photo)
export function layoutOutfit(pieces) {
  const boxes = [];
  const add = (slot, x, y, w, z, rotate = 0) => boxes.push({ slot, x, y, w, z, rotate });
  const acc = pieces.accessory;
  const head = acc && HEAD.includes(acc.kind) && !acc.photo;
  let y = 2;
  if (head) {
    const w = SIZE[acc.kind];
    add('accessory', 50 - w / 2, y, w, 7, -4);
    y += w * metric(acc).hem - w * 0.1;
  }
  const torso = pieces.dress ? 'dress' : pieces.top ? 'top' : null;
  let torsoBox = null;
  let waistY = y + 20;
  let legEnd = y;
  if (torso) {
    const p = pieces[torso];
    const w = SIZE[torso];
    const m = metric(p);
    const top = y - w * m.neck + 1;
    add(torso, 50 - w / 2, top, w, 4, torso === 'dress' ? 1 : 2);
    torsoBox = { top, w, m };
    if (torso === 'dress') {
      waistY = top + w * (m.waist ?? 0.45);
      legEnd = top + w * m.hem;
    } else {
      waistY = top + w * m.hem;
      legEnd = waistY;
    }
  }
  if (pieces.bottom && torso !== 'dress') {
    const p = pieces.bottom;
    const w = SIZE.bottom;
    const m = metric(p);
    // The top's hem covers the waistband a little.
    const top = (torso ? waistY - 4 : y) - w * (m.waist ?? 0.1);
    add('bottom', 50 - w / 2, top, w, 3, -1);
    legEnd = top + w * m.hem;
    if (!torso) waistY = top + w * (m.waist ?? 0.1);
  }
  if (pieces.shoes) {
    const p = pieces.shoes;
    const w = SIZE.shoes;
    const m = metric(p);
    add('shoes', 50 - w / 2 + 4, legEnd - w * m.neck + 1, w, 2, -3);
  }
  if (pieces.outer) {
    const p = pieces.outer;
    const w = SIZE.outer;
    const m = metric(p);
    const top = torsoBox ? torsoBox.top + torsoBox.w * torsoBox.m.neck - w * m.neck - 1 : y;
    add('outer', 50 - w / 2 - 19, top, w, 1, -7);
  }
  if (pieces.bag) {
    const p = pieces.bag;
    const w = SIZE.bag;
    add('bag', 50 + 13, waistY - w * metric(p).neck - 3, w, 5, 8);
  }
  if (acc && !head) {
    if (acc.photo) add('accessory', 72, 2, 24, 7, 9);
    else if (NECK.includes(acc.kind) && torsoBox) {
      const w = SIZE[acc.kind];
      add('accessory', 50 - w / 2, torsoBox.top + torsoBox.w * torsoBox.m.neck - w * metric(acc).neck - 1, w, 6, 0);
    } else if (acc.kind === 'belt') {
      const w = SIZE.belt;
      add('accessory', 50 - w / 2, waistY - w * 0.5 - 1, w, 6, -1);
    } else {
      const w = SIZE[acc.kind] || 24;
      add('accessory', 72, 2, w, 7, 9);
    }
  }
  return fit(boxes);
}

// Scale the whole outfit to fit the board and centre it.
function fit(boxes) {
  if (!boxes.length) return [];
  const minX = Math.min(...boxes.map((b) => b.x));
  const maxX = Math.max(...boxes.map((b) => b.x + b.w));
  const minY = Math.min(...boxes.map((b) => b.y));
  const maxY = Math.max(...boxes.map((b) => b.y + b.w));
  const pad = 3;
  const s = Math.min(1.35, (100 - 2 * pad) / (maxX - minX), (BOARD_H - 2 * pad) / (maxY - minY));
  const ox = (100 - (maxX - minX) * s) / 2 - minX * s;
  const oy = (BOARD_H - (maxY - minY) * s) / 2 - minY * s;
  return boxes.map((b) => ({
    slot: b.slot,
    left: +(b.x * s + ox).toFixed(2),
    top: +(((b.y * s + oy) / BOARD_H) * 100).toFixed(2),
    width: +(b.w * s).toFixed(2),
    z: b.z,
    rotate: b.rotate,
  }));
}

// ---- Pieces moved by hand ----
// arrange: { slot: { left, top, width, rotate } } in the same units as the boxes (% of the board).
// Only the slots that were moved are in it; the rest keep the automatic layout.
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const r2 = (v) => +(+v).toFixed(2);

// Keep a moved piece on the board (at least a third of it stays visible) and at a sensible size.
export function clampBox(b) {
  const width = clamp(Number(b.width) || 30, 8, 95);
  const hPct = (width / BOARD_H) * 100; // the piece's height as % of the board's height (pieces are square)
  return {
    left: r2(clamp(Number(b.left) || 0, -width * 0.66, 100 - width * 0.34)),
    top: r2(clamp(Number(b.top) || 0, -hPct * 0.66, 100 - hPct * 0.34)),
    width: r2(width),
    rotate: r2(clamp(Number(b.rotate) || 0, -45, 45)),
  };
}

export function applyArrange(boxes, arrange) {
  if (!arrange || typeof arrange !== 'object') return boxes;
  return boxes.map((b) => (arrange[b.slot] ? { ...b, ...clampBox(arrange[b.slot]), moved: true } : b));
}

// A clean copy for saving: known slots only, numbers only.
const SLOTS = ['outer', 'top', 'bottom', 'dress', 'shoes', 'bag', 'accessory'];
export function cleanArrange(arrange) {
  if (!arrange || typeof arrange !== 'object') return null;
  const out = {};
  for (const s of SLOTS) if (arrange[s] && typeof arrange[s] === 'object') out[s] = clampBox(arrange[s]);
  return Object.keys(out).length ? out : null;
}

// Move or resize a box by a drag of (dx, dy) in % of the board's width and height.
export function dragBox(box, dx, dy, mode = 'move') {
  if (mode === 'resize') return clampBox({ ...box, width: box.width + dx });
  return clampBox({ ...box, left: box.left + dx, top: box.top + dy });
}
