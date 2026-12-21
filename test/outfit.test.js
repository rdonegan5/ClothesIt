import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as M from '../src/model.js';
import { generate, reshuffle, makeContext, weatherFit, outfitScore, slotOf } from '../src/outfit.js';
import { manualWeather } from '../src/weather.js';
import { demoState } from '../src/demo.js';

const T = '2026-12-21';
const byIdOf = (s) => new Map(s.items.map((i) => [i.id, i]));
const itemsOf = (s, o) => Object.values(o.pieces).map((id) => M.findItem(s, id));

test('an outfit is complete: top + bottom or a dress, plus shoes', () => {
  const s = demoState(T);
  for (let seed = 1; seed <= 30; seed++) {
    const o = generate(s, makeContext(s, { weather: manualWeather('mild', false), today: T, seed }));
    const p = o.pieces;
    assert.ok(p.dress ? !p.top && !p.bottom : p.top && p.bottom, JSON.stringify(p));
    assert.ok(p.shoes);
    for (const [slot, id] of Object.entries(p)) assert.equal(slotOf(M.findItem(s, id)), slot);
  }
});

test('the laundry is never picked', () => {
  const s = demoState(T);
  const hoodie = s.items.find((i) => i.kind === 'hoodie');
  assert.ok(hoodie.laundry);
  for (let seed = 1; seed <= 40; seed++) {
    const o = generate(s, makeContext(s, { weather: manualWeather('cold', false), today: T, seed }));
    assert.ok(!Object.values(o.pieces).includes(hoodie.id));
  }
});

test('cold days bring a layer and no summer-only pieces; hot days no coat', () => {
  const s = demoState(T);
  for (let seed = 1; seed <= 25; seed++) {
    const cold = generate(s, makeContext(s, { weather: manualWeather('cold', false), today: T, seed }));
    assert.ok(cold.pieces.outer, 'a coat or jacket');
    for (const it of itemsOf(s, cold)) assert.ok(!(it.weather.length && it.weather.every((w) => w === 'summer')), `${it.name} on a cold day`);
    const hot = generate(s, makeContext(s, { weather: manualWeather('hot', false), today: T, seed }));
    assert.ok(!hot.pieces.outer);
    for (const it of itemsOf(s, hot)) assert.notEqual(it.kind, 'boots');
  }
});

test('weather fit: untagged suits all, tagged must match the season', () => {
  const tee = { kind: 'tshirt', weather: [] };
  const knit = { kind: 'sweater', weather: ['winter'] };
  const hot = manualWeather('hot', false);
  assert.equal(weatherFit(tee, hot), 1);
  assert.equal(weatherFit(knit, hot) < 0.1, true);
  assert.ok(weatherFit(knit, manualWeather('cold', false)) > 1);
});

test('mood pulls matching pieces in', () => {
  const s = demoState(T);
  let hits = 0;
  for (let seed = 1; seed <= 30; seed++) {
    const o = generate(s, makeContext(s, { weather: manualWeather('warm', false), mood: 'date', today: T, seed }));
    if (itemsOf(s, o).filter((i) => i.moods.includes('date')).length >= 2) hits++;
  }
  assert.ok(hits >= 20, `only ${hits}/30 date-night outfits`);
});

test('recently worn pieces come up less', () => {
  const s = demoState(T);
  s.diary = [];
  const tops = s.items.filter((i) => i.type === 'top' && !i.laundry && !i.weather.includes('winter'));
  const fav = tops[0];
  const count = () => {
    let n = 0;
    for (let seed = 1; seed <= 60; seed++) if (Object.values(generate(s, makeContext(s, { weather: manualWeather('mild', false), today: T, seed })).pieces).includes(fav.id)) n++;
    return n;
  };
  const before = count();
  M.wear(s, T, [fav.id]);
  const after = count();
  assert.ok(after < before / 2, `before ${before}, after ${after}`);
});

test('locks keep pieces; reshuffle changes only one slot', () => {
  const s = demoState(T);
  const ctx = makeContext(s, { weather: manualWeather('mild', false), today: T, seed: 5 });
  const jeans = s.items.find((i) => i.kind === 'jeans');
  const o = generate(s, ctx, { locks: { bottom: jeans.id } });
  assert.equal(o.pieces.bottom, jeans.id);
  assert.ok(o.pieces.top);
  const next = reshuffle(s, ctx, o, 'top');
  assert.notEqual(next.pieces.top, o.pieces.top);
  for (const slot of Object.keys(o.pieces)) if (slot !== 'top') assert.equal(next.pieces[slot], o.pieces[slot]);
});

test('colour clashes score lower, and liked pairs score higher', () => {
  const s = M.emptyState();
  const pink = M.addItem(s, M.itemFromName('pink blouse'), T);
  const beige = M.addItem(s, M.itemFromName('beige trousers'), T);
  const green = M.addItem(s, M.itemFromName('green tee'), T);
  const orange = M.addItem(s, M.itemFromName('orange skirt'), T);
  const ctx = makeContext(s, { today: T, seed: 1 });
  const by = byIdOf(s);
  assert.ok(outfitScore({ top: pink.id, bottom: beige.id }, by, ctx) > outfitScore({ top: green.id, bottom: orange.id }, by, ctx));
  const plain = outfitScore({ top: green.id, bottom: beige.id }, by, ctx);
  M.rateOutfit(s, { top: green.id, bottom: beige.id }, true);
  M.rateOutfit(s, { top: green.id, bottom: beige.id }, true);
  assert.ok(outfitScore({ top: green.id, bottom: beige.id }, by, makeContext(s, { today: T, seed: 1 })) > plain);
});

test('an almost empty closet still gives what it can', () => {
  const s = M.emptyState();
  M.addItem(s, M.itemFromName('white tee'), T);
  M.addItem(s, M.itemFromName('blue jeans'), T);
  const o = generate(s, makeContext(s, { today: T, seed: 2 }));
  assert.deepEqual(Object.keys(o.pieces).sort(), ['bottom', 'top']);
  assert.equal(generate(M.emptyState(), makeContext(M.emptyState(), { today: T })), null);
});
