import { test } from 'node:test';
import assert from 'node:assert/strict';
import { layoutOutfit, BOARD_H } from '../src/layout.js';

const by = (boxes) => Object.fromEntries(boxes.map((b) => [b.slot, b]));
const bottomOf = (b) => b.top + (b.width / BOARD_H) * 100; // box bottom, % of board height

test('separates stack as worn: hat, top over the waistband, bottom, shoes below', () => {
  const L = by(layoutOutfit({ accessory: { kind: 'beanie' }, top: { kind: 'sweater' }, bottom: { kind: 'jeans' }, shoes: { kind: 'boots' } }));
  assert.ok(L.accessory.top < L.top.top, 'hat above the top');
  assert.ok(L.top.top < L.bottom.top && L.bottom.top < bottomOf(L.top), 'bottom starts under the top and overlaps it');
  assert.ok(L.top.z > L.bottom.z, 'the top lies over the waistband');
  assert.ok(L.shoes.top > L.bottom.top + 10, 'shoes below the bottom');
});

test('shorts bring the shoes up compared with jeans', () => {
  const jeans = by(layoutOutfit({ top: { kind: 'tshirt' }, bottom: { kind: 'jeans' }, shoes: { kind: 'sneakers' } }));
  const shorts = by(layoutOutfit({ top: { kind: 'tshirt' }, bottom: { kind: 'shorts' }, shoes: { kind: 'sneakers' } }));
  const gap = (L) => L.shoes.top - L.bottom.top;
  assert.ok(gap(shorts) < gap(jeans));
});

test('a coat lies behind, a bag at the hip, a necklace over the neckline', () => {
  const L = by(layoutOutfit({ outer: { kind: 'coat' }, dress: { kind: 'dress' }, bag: { kind: 'handbag' }, accessory: { kind: 'necklace' }, shoes: { kind: 'heels' } }));
  assert.ok(L.outer.z < L.dress.z && L.outer.left < L.dress.left);
  assert.ok(L.bag.z > L.dress.z && L.bag.left > L.dress.left);
  assert.ok(L.accessory.z > L.dress.z && L.accessory.top >= L.dress.top);
});

test('everything fits on the board', () => {
  const kinds = { outer: 'puffer', top: 'hoodie', bottom: 'trousers', shoes: 'boots', bag: 'backpack', accessory: 'hat' };
  for (const photo of [false, true]) {
    const boxes = layoutOutfit(Object.fromEntries(Object.entries(kinds).map(([s, kind]) => [s, { kind, photo }])));
    assert.equal(boxes.length, 6);
    for (const b of boxes) {
      assert.ok(b.left >= 0 && b.left + b.width <= 100.01, `${b.slot} x`);
      assert.ok(b.top >= 0 && bottomOf(b) <= 100.01, `${b.slot} y`);
    }
  }
  assert.deepEqual(layoutOutfit({}), []);
});
