import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as M from '../src/model.js';
import { findGaps } from '../src/gaps.js';
import { monthGrid } from '../src/calendar.js';
import { demoState } from '../src/demo.js';

const T = '2026-12-21';

test('adding by name guesses the drawing, colour and weather', () => {
  const s = M.emptyState();
  const it = M.addItem(s, M.itemFromName('Pink puffer jacket'), T);
  assert.equal(it.kind, 'puffer');
  assert.equal(it.type, 'outerwear');
  assert.equal(it.colour, '#f0a3b6');
  assert.deepEqual(it.weather, ['winter']);
  assert.equal(it.addedAt, T);
});

test('custom tags are remembered, and items are cleaned', () => {
  const s = M.emptyState();
  const it = M.addItem(s, { name: ' Tee ', kind: 'tshirt', tags: ['Thrifted', ''] }, T);
  assert.equal(it.name, 'Tee');
  assert.deepEqual(it.tags, ['thrifted']);
  assert.deepEqual(s.customTags, ['thrifted']);
  const fixed = M.updateItem(s, it.id, { type: 'shoes' });
  assert.equal(fixed.kind, 'sneakers', 'kind follows a changed type');
});

test('deleting an item clears it from looks and the diary', () => {
  const s = M.emptyState();
  const a = M.addItem(s, { name: 'A', kind: 'tshirt' }, T);
  const b = M.addItem(s, { name: 'B', kind: 'jeans' }, T);
  const o = M.saveOutfit(s, { top: a.id, bottom: b.id }, {}, T);
  M.wear(s, T, [a.id, b.id], { outfitId: o.id });
  M.removeItem(s, a.id);
  assert.deepEqual(o.pieces, { bottom: b.id });
  assert.deepEqual(M.diaryFor(s, T).itemIds, [b.id]);
});

test('saving the same look twice keeps one', () => {
  const s = M.emptyState();
  const a = M.addItem(s, { name: 'A', kind: 'tshirt' }, T);
  const b = M.addItem(s, { name: 'B', kind: 'jeans' }, T);
  const one = M.saveOutfit(s, { top: a.id, bottom: b.id }, {}, T);
  const two = M.saveOutfit(s, { bottom: b.id, top: a.id }, {}, T);
  assert.equal(one, two);
  assert.equal(s.outfits.length, 1);
  assert.equal(one.name, 'Look 1');
});

test('diary: last worn and times worn', () => {
  const s = M.emptyState();
  const a = M.addItem(s, { name: 'A', kind: 'tshirt' }, T);
  M.wear(s, '2026-12-10', [a.id]);
  M.wear(s, '2026-12-18', [a.id], { note: 'park' });
  M.wear(s, '2026-12-30', [a.id]); // future: ignored for last worn
  assert.equal(M.lastWorn(s, T).get(a.id), '2026-12-18');
  assert.equal(M.timesWorn(s, a.id), 3);
  assert.equal(M.diaryFor(s, '2026-12-18').note, 'park');
  M.clearDiary(s, '2026-12-30');
  assert.equal(s.diary.length, 2);
  assert.equal(M.daysBetween('2026-12-18', T), 3);
});

test('swipe ratings add up per pair and are capped', () => {
  const s = M.emptyState();
  for (let i = 0; i < 9; i++) M.rateOutfit(s, { top: 'a', bottom: 'b' }, true);
  assert.equal(s.ratings[M.pairKey('b', 'a')], 5);
  M.rateOutfit(s, { top: 'a', bottom: 'b' }, false);
  assert.equal(s.ratings['a|b'], 4);
});

test('wishlist: dedupe, guess, and "got it" moves it to the closet', () => {
  const s = M.emptyState();
  const w = M.addWish(s, { name: 'Red ballet flats' }, T);
  assert.equal(w.kind, 'flats');
  assert.equal(M.addWish(s, { name: 'red ballet flats' }, T), w);
  const it = M.wishToItem(s, w.id, T);
  assert.equal(s.wishlist.length, 0);
  assert.equal(it.type, 'shoes');
  assert.equal(it.colour, w.colour);
});

test('backup round trip, and junk is refused', () => {
  const s = demoState(T);
  const text = M.exportBackup(s, { p1: { original: 'data:image/jpeg;base64,AA==' } });
  const back = M.importBackup(text);
  assert.equal(back.state.items.length, s.items.length);
  assert.equal(back.state.outfits.length, s.outfits.length);
  assert.ok(back.photos.p1);
  assert.throws(() => M.importBackup('{"items":[]}'), /not a ClothingBook backup/);
  assert.equal(M.normalise({ items: [{ nope: 1 }, { id: 'x', kind: 'boots' }] }).items[0].type, 'shoes');
});

test('shopping gaps come from the closet', () => {
  const s = M.emptyState();
  for (const n of ['Green top', 'Orange tee', 'Pink blouse', 'Red tank']) M.addItem(s, M.itemFromName(n), T);
  M.addItem(s, M.itemFromName('Purple skirt'), T);
  const ids = findGaps(s).map((g) => g.id);
  assert.ok(ids.includes('shoes'));
  assert.ok(ids.includes('bottoms'));
  assert.ok(ids.includes('neutral-bottom'));
  assert.ok(ids.includes('coat'));
  M.addWish(s, { name: 'White sneakers' }, T);
  assert.ok(!findGaps(s).some((g) => g.id === 'shoes'), 'gaps on the wishlist are hidden');
});

test('calendar month grid starts on Sunday', () => {
  const g = monthGrid(2026, 11); // December 2026 starts on a Tuesday
  assert.equal(g[0].date, '2026-11-29');
  assert.equal(g[2].date, '2026-12-01');
  assert.equal(g.length % 7, 0);
  assert.ok(g.filter((c) => c.inMonth).length === 31);
});
