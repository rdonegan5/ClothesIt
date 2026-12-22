// Crop rectangles, in 0..1 of the photo, so the original is never changed and the crop can be redone.
export const FULL = Object.freeze({ x: 0, y: 0, w: 1, h: 1 });
const MIN = 0.08;

export function normaliseCrop(c) {
  if (!c || typeof c !== 'object') return { ...FULL };
  let { x = 0, y = 0, w = 1, h = 1 } = c;
  w = Math.min(1, Math.max(MIN, +w || 1));
  h = Math.min(1, Math.max(MIN, +h || 1));
  x = Math.min(1 - w, Math.max(0, +x || 0));
  y = Math.min(1 - h, Math.max(0, +y || 0));
  return { x, y, w, h };
}

export const isFull = (c) => !c || (c.x <= 0.001 && c.y <= 0.001 && c.w >= 0.999 && c.h >= 0.999);

// Drag a handle by (dx, dy) in 0..1 units. handle: 'move', 'nw', 'ne', 'sw', 'se'.
export function dragCrop(c, handle, dx, dy) {
  let { x, y, w, h } = c;
  if (handle === 'move') {
    return normaliseCrop({ x: x + dx, y: y + dy, w, h });
  }
  let x1 = x, y1 = y, x2 = x + w, y2 = y + h;
  if (handle.includes('w')) x1 = Math.min(x2 - MIN, Math.max(0, x1 + dx));
  if (handle.includes('e')) x2 = Math.max(x1 + MIN, Math.min(1, x2 + dx));
  if (handle.includes('n')) y1 = Math.min(y2 - MIN, Math.max(0, y1 + dy));
  if (handle.includes('s')) y2 = Math.max(y1 + MIN, Math.min(1, y2 + dy));
  return { x: x1, y: y1, w: x2 - x1, h: y2 - y1 };
}

// The pixel rectangle of a crop on an image of (W, H).
export function cropPixels(c, W, H) {
  const n = normaliseCrop(c);
  const sx = Math.round(n.x * W), sy = Math.round(n.y * H);
  return { sx, sy, sw: Math.max(1, Math.round(n.w * W)), sh: Math.max(1, Math.round(n.h * H)) };
}

// ---------- The crop editor's view: a fixed frame on screen, the photo panned and zoomed under it ----------
// A view is { frame: {x,y,w,h} in stage px, s: screen px per photo px, tx, ty: where the photo's top-left sits }.
// The photo always covers the frame, so every view is a valid crop; nothing is ever cut from the original.
export const MIN_FRAME = 48; // px: a corner can't squeeze the frame smaller than a finger

// The view that shows `crop` as large as fits in the stage (less `pad` px all round), centred.
export function fitView(crop, W, H, stageW, stageH, pad = 24) {
  const c = normaliseCrop(crop);
  const cw = c.w * W, ch = c.h * H;
  const s = Math.max(1e-6, Math.min((stageW - 2 * pad) / cw, (stageH - 2 * pad) / ch));
  const fw = cw * s, fh = ch * s;
  const frame = { x: (stageW - fw) / 2, y: (stageH - fh) / 2, w: fw, h: fh };
  return { frame, s, tx: frame.x - c.x * W * s, ty: frame.y - c.y * H * s };
}

// What the frame shows, in 0..1 of the photo.
export function cropFromView(v, W, H) {
  const pw = v.s * W, ph = v.s * H;
  return normaliseCrop({ x: (v.frame.x - v.tx) / pw, y: (v.frame.y - v.ty) / ph, w: v.frame.w / pw, h: v.frame.h / ph });
}

export const minScale = (v, W, H) => Math.max(v.frame.w / W, v.frame.h / H);
export const maxScale = (v, W, H) => Math.max(minScale(v, W, H), Math.min(v.frame.w / (MIN * W), v.frame.h / (MIN * H)));

// Keep the zoom in range and the photo covering the frame.
export function clampView(v, W, H) {
  const s = Math.min(maxScale(v, W, H), Math.max(minScale(v, W, H), v.s));
  const { x, y, w, h } = v.frame;
  const tx = Math.min(x, Math.max(x + w - s * W, v.tx));
  const ty = Math.min(y, Math.max(y + h - s * H, v.ty));
  return { frame: { ...v.frame }, s, tx, ty };
}

export const panView = (v, dx, dy, W, H) => clampView({ ...v, tx: v.tx + dx, ty: v.ty + dy }, W, H);

// Zoom by `factor` keeping the photo point under (px, py) where it is (pinch centre, wheel cursor, double-tap).
export function zoomAt(v, factor, px, py, W, H) {
  const s = Math.min(maxScale(v, W, H), Math.max(minScale(v, W, H), v.s * factor));
  const k = s / v.s;
  return clampView({ ...v, s, tx: px - (px - v.tx) * k, ty: py - (py - v.ty) * k }, W, H);
}

// The zoom slider: 0 = the whole frame filled at the least zoom, 1 = the most.
export function zoomLevel(v, W, H) {
  const lo = minScale(v, W, H), hi = maxScale(v, W, H);
  return hi / lo <= 1.0001 ? 0 : Math.log(v.s / lo) / Math.log(hi / lo);
}
export function setZoomLevel(v, t, W, H) {
  const lo = minScale(v, W, H), hi = maxScale(v, W, H);
  const s = lo * (hi / lo) ** Math.min(1, Math.max(0, t));
  return zoomAt(v, s / v.s, v.frame.x + v.frame.w / 2, v.frame.y + v.frame.h / 2, W, H);
}

// Drag a corner of the frame by (dx, dy) px. It stays on the photo and in the stage, at least MIN_FRAME.
export function resizeFrame(v, handle, dx, dy, W, H, stageW, stageH) {
  const L = Math.max(0, v.tx), T = Math.max(0, v.ty);
  const R = Math.min(stageW, v.tx + v.s * W), B = Math.min(stageH, v.ty + v.s * H);
  const minW = Math.max(MIN_FRAME, MIN * v.s * W), minH = Math.max(MIN_FRAME, MIN * v.s * H);
  let x1 = v.frame.x, y1 = v.frame.y, x2 = x1 + v.frame.w, y2 = y1 + v.frame.h;
  if (handle.includes('w')) x1 = Math.min(x2 - minW, Math.max(L, x1 + dx));
  if (handle.includes('e')) x2 = Math.max(x1 + minW, Math.min(R, x2 + dx));
  if (handle.includes('n')) y1 = Math.min(y2 - minH, Math.max(T, y1 + dy));
  if (handle.includes('s')) y2 = Math.max(y1 + minH, Math.min(B, y2 + dy));
  return { ...v, frame: { x: x1, y: y1, w: x2 - x1, h: y2 - y1 } };
}
