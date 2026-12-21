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
