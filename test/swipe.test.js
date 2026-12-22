import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createSwipe, THRESHOLD } from '../src/swipe.js';

// Play a touch: points are [x, y, t]; the first is the touch-down, the last the lift.
function play(sw, points, id = 1) {
  const [first, ...rest] = points;
  sw.down(first[0], first[1], first[2], id);
  let view;
  for (const [x, y, t] of rest.slice(0, -1)) view = sw.move(x, y, t, id);
  const [x, y, t] = rest[rest.length - 1];
  sw.move(x, y, t, id);
  return { view, up: sw.up(x, y, t, id) };
}
// A slow straight drag from (100,300) by dx,dy over `ms`.
const drag = (dx, dy, ms, steps = 10) => Array.from({ length: steps + 1 }, (_, i) => [100 + (dx * i) / steps, 300 + (dy * i) / steps, (ms * i) / steps]);

test('a short slow drag springs back', () => {
  const sw = createSwipe({ width: 340 });
  const { up } = play(sw, drag(60, 4, 900));
  assert.equal(up.decision, null);
  assert.equal(sw.phase, 'idle');
});

test('past 30% of the width is a like (or a pass to the left)', () => {
  const sw = createSwipe({ width: 340 });
  assert.equal(play(sw, drag(340 * THRESHOLD + 5, 10, 1200)).up.decision, 'like');
  assert.equal(sw.phase, 'done');
  sw.reset();
  assert.equal(play(sw, drag(-(340 * THRESHOLD + 5), -10, 1200)).up.decision, 'pass');
});

test('a fast short flick decides; a flick back toward the centre does not', () => {
  const sw = createSwipe({ width: 340 });
  assert.equal(play(sw, drag(-70, 3, 80, 4)).up.decision, 'pass');
  sw.reset();
  // Out to the right slowly, then flicked back left but still on the right side: springs back.
  const out = drag(90, 0, 800);
  const back = [[170, 300, 830], [150, 300, 860]];
  assert.equal(play(sw, [...out, ...back]).up.decision, null);
});

test('the card follows the finger 1:1 with a slight rotation and a stamp', () => {
  const sw = createSwipe({ width: 300 });
  sw.down(100, 300, 0);
  sw.move(112, 301, 16);
  const v = sw.move(160, 302, 32);
  assert.equal(v.phase, 'swipe');
  assert.equal(v.dx, 60);
  assert.ok(v.rotate > 0 && v.rotate < 5);
  assert.ok(v.like > 0.6 && v.like < 0.7);
  assert.equal(v.nope, 0);
});

test('a mostly vertical drag is a scroll, never a like/pass, however far it goes sideways after', () => {
  const sw = createSwipe({ width: 340 });
  sw.down(100, 300, 0);
  let v = sw.move(103, 285, 16);
  assert.equal(v.phase, 'scroll');
  assert.equal(v.dx, 0);
  v = sw.move(260, 200, 40); // drifts sideways later: still a scroll
  assert.equal(v.phase, 'scroll');
  assert.equal(v.dy, -100);
  assert.equal(sw.up(300, 200, 60).decision, null);
});

test('a second finger is ignored while the first is down', () => {
  const sw = createSwipe({ width: 340 });
  assert.equal(sw.down(100, 300, 0, 1), true);
  assert.equal(sw.down(200, 300, 5, 2), false);
  sw.move(300, 300, 20, 2); // the second finger's moves do nothing
  assert.equal(sw.move(115, 300, 30, 1).dx, 15);
  assert.equal(sw.up(400, 300, 40, 2).decision, null); // nor its lift
  assert.equal(sw.phase, 'swipe');
  assert.equal(sw.up(110, 300, 900, 1).decision, null);
});

test('nothing fires twice: a second lift, a button press or a new touch after a decision', () => {
  const sw = createSwipe({ width: 340 });
  const { up } = play(sw, drag(200, 0, 300));
  assert.equal(up.decision, 'like');
  assert.equal(sw.up(300, 300, 310).decision, null);
  assert.equal(sw.press(), false);
  assert.equal(sw.down(100, 300, 320, 7), false);
  sw.reset(); // the next card is in
  assert.equal(sw.press(), true);
  assert.equal(sw.press(), false); // a double-tap on the button counts once
});

test('a button press is refused mid-gesture', () => {
  const sw = createSwipe({ width: 340 });
  sw.down(100, 300, 0);
  sw.move(150, 300, 50);
  assert.equal(sw.press(), false);
});

test('an interrupted touch (cancel, rotation) springs back and the next touch works', () => {
  const sw = createSwipe({ width: 340 });
  sw.down(100, 300, 0);
  sw.move(250, 300, 100);
  sw.cancel();
  assert.equal(sw.phase, 'idle');
  assert.equal(sw.up(250, 300, 120).decision, null); // a stray lift after the cancel
  assert.equal(play(sw, drag(-200, 0, 400)).up.decision, 'pass');
});

test('rapid swipes: each card gets exactly one decision', () => {
  const sw = createSwipe({ width: 340 });
  const out = [];
  for (let i = 0; i < 5; i++) {
    out.push(play(sw, drag(i % 2 ? -150 : 150, 2, 60, 3)).up.decision);
    sw.down(100, 300, 70); // a finger lands on the card that is flying out
    out.push(sw.up(300, 300, 80).decision);
    sw.reset();
  }
  assert.deepEqual(out.filter(Boolean), ['like', 'pass', 'like', 'pass', 'like']);
});

test('the width can change (rotation) and the threshold follows it', () => {
  const sw = createSwipe({ width: 340 });
  sw.setWidth(800);
  assert.equal(play(sw, drag(150, 0, 1500)).up.decision, null);
  sw.setWidth(0); // ignored
  assert.equal(play(sw, drag(250, 0, 1500)).up.decision, 'like');
});
