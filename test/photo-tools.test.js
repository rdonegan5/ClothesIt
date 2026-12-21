import { test } from 'node:test';
import assert from 'node:assert/strict';
import { backgroundMask, keptShare } from '../src/cutout.js';
import { normaliseCrop, dragCrop, cropPixels, isFull } from '../src/crop.js';

function bed(w, h) {
  // A creamy bed with a soft shadow gradient, and a red top in the middle with a white print.
  const data = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const o = (y * w + x) * 4;
    const shade = Math.round((x / w) * 14);
    let c = [240 - shade, 232 - shade, 220 - shade];
    if (x >= 20 && x < 60 && y >= 16 && y < 66) c = [190, 40, 55];
    if (x >= 34 && x < 46 && y >= 34 && y < 44) c = [240, 232, 220]; // print the same colour as the bed
    data[o] = c[0]; data[o + 1] = c[1]; data[o + 2] = c[2]; data[o + 3] = 255;
  }
  return data;
}

test('background removal keeps the clothing and its print, drops the bed', () => {
  const w = 80, h = 80;
  const mask = backgroundMask(bed(w, h), w, h, { feather: 0 });
  const at = (x, y) => mask[y * w + x];
  assert.equal(at(2, 2), 0, 'corner is background');
  assert.equal(at(75, 40), 0, 'shaded side is background too');
  assert.equal(at(25, 20), 255, 'clothing kept');
  assert.equal(at(40, 38), 255, 'print inside the clothing is not a hole');
  const share = keptShare(mask);
  assert.ok(share > 0.25 && share < 0.4, `kept ${share}`);
});

test('crop rectangles stay inside the photo', () => {
  assert.deepEqual(normaliseCrop(null), { x: 0, y: 0, w: 1, h: 1 });
  assert.deepEqual(normaliseCrop({ x: 0.9, y: -1, w: 0.5, h: 2 }), { x: 0.5, y: 0, w: 0.5, h: 1 });
  const moved = dragCrop({ x: 0.1, y: 0.1, w: 0.5, h: 0.5 }, 'move', 0.8, 0);
  assert.equal(moved.x, 0.5);
  const grown = dragCrop({ x: 0.2, y: 0.2, w: 0.5, h: 0.5 }, 'se', 0.5, 0.1);
  assert.equal(grown.x + grown.w, 1);
  assert.ok(Math.abs(grown.h - 0.6) < 1e-9);
  const tiny = dragCrop({ x: 0.2, y: 0.2, w: 0.5, h: 0.5 }, 'nw', 0.9, 0.9);
  assert.ok(tiny.w >= 0.0799 && tiny.h >= 0.0799);
  assert.deepEqual(cropPixels({ x: 0.25, y: 0.5, w: 0.5, h: 0.5 }, 400, 200), { sx: 100, sy: 100, sw: 200, sh: 100 });
  assert.ok(isFull(null) && isFull({ x: 0, y: 0, w: 1, h: 1 }) && !isFull({ x: 0.1, y: 0, w: 0.9, h: 1 }));
});
