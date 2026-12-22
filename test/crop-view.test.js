import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fitView, cropFromView, panView, zoomAt, zoomLevel, setZoomLevel, minScale, resizeFrame, clampView, MIN_FRAME, FULL } from '../src/crop.js';

const W = 3000, H = 4000; // a portrait phone photo
const SW = 360, SH = 480; // the stage on an iPhone
const close = (a, b, eps = 1e-6) => Object.keys(b).forEach((k) => assert.ok(Math.abs(a[k] - b[k]) < eps, `${k}: ${a[k]} vs ${b[k]}`));
// The photo must always cover the frame.
const covers = (v) => {
  assert.ok(v.tx <= v.frame.x + 1e-6 && v.ty <= v.frame.y + 1e-6);
  assert.ok(v.tx + v.s * W >= v.frame.x + v.frame.w - 1e-6 && v.ty + v.s * H >= v.frame.y + v.frame.h - 1e-6);
};

test('a crop round-trips through the view', () => {
  for (const c of [FULL, { x: 0.2, y: 0.1, w: 0.5, h: 0.3 }, { x: 0.6, y: 0.7, w: 0.4, h: 0.3 }]) {
    const v = fitView(c, W, H, SW, SH, 22);
    close(cropFromView(v, W, H), c);
    assert.ok(v.frame.x >= 22 - 1e-6 && v.frame.y >= 22 - 1e-6);
    covers(v);
  }
});

test('pinching in makes the crop smaller around the pinch point and never past the photo', () => {
  const v = fitView(FULL, W, H, SW, SH, 22);
  const cx = v.frame.x + v.frame.w / 2, cy = v.frame.y + v.frame.h / 2;
  const z = zoomAt(v, 2, cx, cy, W, H);
  close(cropFromView(z, W, H), { x: 0.25, y: 0.25, w: 0.5, h: 0.5 });
  covers(z);
  // Pinching out beyond the whole photo stops at the whole photo.
  const out = zoomAt(z, 0.1, 10, 10, W, H);
  close(cropFromView(out, W, H), FULL);
  // Zoom has a ceiling (the crop is never smaller than 8% of the photo).
  const deep = zoomAt(v, 1000, cx, cy, W, H);
  assert.ok(cropFromView(deep, W, H).w >= 0.08 - 1e-9);
});

test('panning moves the crop but stops at the photo edges', () => {
  const v = zoomAt(fitView(FULL, W, H, SW, SH), 2, SW / 2, SH / 2, W, H);
  const p = panView(v, -5000, 0, W, H); // drag far left: shows the right edge
  const c = cropFromView(p, W, H);
  assert.ok(Math.abs(c.x + c.w - 1) < 1e-6);
  covers(p);
  const q = panView(v, 0, 5000, W, H);
  assert.ok(Math.abs(cropFromView(q, W, H).y) < 1e-6);
});

test('the zoom slider runs from the least to the most zoom and back', () => {
  const v = fitView(FULL, W, H, SW, SH);
  assert.equal(zoomLevel(v, W, H), 0);
  const top = setZoomLevel(v, 1, W, H);
  assert.ok(Math.abs(zoomLevel(top, W, H) - 1) < 1e-9);
  const mid = setZoomLevel(top, 0.5, W, H);
  assert.ok(Math.abs(zoomLevel(mid, W, H) - 0.5) < 1e-9);
  assert.ok(Math.abs(setZoomLevel(mid, 0, W, H).s - minScale(v, W, H)) < 1e-12);
});

test('dragging a corner reshapes the frame, stays on the photo, and never gets smaller than a finger', () => {
  const v = fitView(FULL, W, H, SW, SH, 22);
  const r = resizeFrame(v, 'nw', 60, 80, W, H, SW, SH);
  assert.equal(r.frame.x, v.frame.x + 60);
  assert.equal(r.frame.y, v.frame.y + 80);
  close(cropFromView(r, W, H), { x: 60 / v.frame.w, y: 80 / v.frame.h, w: 1 - 60 / v.frame.w, h: 1 - 80 / v.frame.h }, 1e-6);
  // Pulled outward past the photo: stops at the photo.
  const big = resizeFrame(v, 'se', 500, 500, W, H, SW, SH);
  assert.ok(big.frame.x + big.frame.w <= v.tx + v.s * W + 1e-6);
  // Squeezed: stops at MIN_FRAME.
  const tiny = resizeFrame(v, 'se', -1000, -1000, W, H, SW, SH);
  assert.ok(tiny.frame.w >= MIN_FRAME && tiny.frame.h >= MIN_FRAME);
  covers(tiny);
  // Letting go re-fits the new shape into the stage (zoomed in), and the crop doesn't change.
  const c = cropFromView(r, W, H);
  const refit = fitView(c, W, H, SW, SH, 22);
  close(cropFromView(refit, W, H), c);
  assert.ok(refit.s > v.s);
});

test('a broken view is pulled back into range', () => {
  const v = fitView(FULL, W, H, SW, SH);
  const bad = clampView({ ...v, s: v.s / 10, tx: 900, ty: -900 }, W, H);
  covers(bad);
  close(cropFromView(bad, W, H), FULL);
});
