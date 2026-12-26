// The occasion picker is a filter, not a nudge (user complaint 2026-12-26: "She chose Party and it showed
// business-casual items"). These fail if a Party pick can ever hold a piece that isn't for a party.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { occasionCloset, TODAY } from './fixtures/closet.js';
import { OCCASIONS, forOccasion, occasionsOf, occasionsGuessed, guessOccasions } from '../src/catalog.js';
import { generate, choices, reshuffle, swapOptions, swapTo, makeContext, missingLine, explain } from '../src/outfit.js';
import { applyFilters, toggle, emptyFilters } from '../src/filter.js';
import { normalise, emptyState, addItem, itemFromName, updateItem } from '../src/model.js';
import { manualWeather } from '../src/weather.js';

const WEATHERS = [null, manualWeather('hot', false), manualWeather('warm', true), manualWeather('mild', false), manualWeather('mild', true), manualWeather('cold', false), manualWeather('cold', true)];
const named = (s, o) => Object.values(o.pieces).map((id) => s.items.find((i) => i.id === id).name);

// Written out by hand, not computed: what a person would call wrong for each occasion in the test closet.
const NEVER = {
  party: ['Navy blazer', 'Grey tailored trousers', 'Tan loafers', 'Black pencil skirt', 'Brown leather work tote', 'White button shirt', 'White tee', 'Blue jeans', 'White sneakers', 'Black gym leggings', 'Pink sports bra', 'Running shoes', 'Grey gym shorts', 'Training tank', 'Grey sweatpants', 'Oversized hoodie', 'Fluffy slides', 'Cream knit sweater', 'Canvas tote', 'Striped long sleeve tee', 'Denim shorts'],
  work: ['Black sequin top', 'Silver satin cami', 'Red satin slip dress', 'Gold clutch', 'Black gym leggings', 'Pink sports bra', 'Running shoes', 'Grey gym shorts', 'Training tank', 'Grey sweatpants', 'Fluffy slides', 'Denim shorts', 'Black mini skirt', 'Strappy black heels', 'Green wrap dress', 'White tee'],
  sporty: ['Black sequin top', 'Silver satin cami', 'Red satin slip dress', 'Strappy black heels', 'Gold clutch', 'Navy blazer', 'Grey tailored trousers', 'Tan loafers', 'Black pencil skirt', 'White button shirt', 'Green wrap dress', 'Cream knit sweater', 'Blue jeans', 'Camel wool coat'],
  lounge: ['Black sequin top', 'Silver satin cami', 'Red satin slip dress', 'Strappy black heels', 'Gold clutch', 'Navy blazer', 'Grey tailored trousers', 'Tan loafers', 'Black pencil skirt', 'White button shirt', 'Brown leather work tote', 'Green wrap dress'],
  date: ['Navy blazer', 'Grey tailored trousers', 'Black pencil skirt', 'Brown leather work tote', 'Black gym leggings', 'Pink sports bra', 'Running shoes', 'Grey gym shorts', 'Training tank', 'Grey sweatpants', 'Oversized hoodie', 'Fluffy slides', 'Cream knit sweater'],
  casual: ['Black sequin top', 'Silver satin cami', 'Red satin slip dress', 'Strappy black heels', 'Gold clutch', 'Navy blazer', 'Grey tailored trousers', 'Black pencil skirt', 'Brown leather work tote', 'Black gym leggings', 'Pink sports bra', 'Running shoes', 'Grey gym shorts', 'Training tank', 'Green wrap dress'],
};

test('a Party pick never holds a piece that is not for a party (any weather, 100 seeds each)', () => {
  const s = occasionCloset();
  let n = 0;
  for (const weather of WEATHERS)
    for (let seed = 1; seed <= 100; seed++) {
      const o = generate(s, makeContext(s, { weather, mood: 'party', today: TODAY, seed }));
      for (const name of named(s, o)) {
        assert.ok(!NEVER.party.includes(name), `${weather?.bucket ?? 'no weather'} seed ${seed}: ${name} in a party outfit`);
        assert.ok(forOccasion(s.items.find((i) => i.name === name), 'party'), name);
      }
      n++;
    }
  assert.equal(n, 700);
});

test('every occasion, seeded: only its own pieces, never the hand-listed wrong ones, and a complete outfit in mild weather', () => {
  const s = occasionCloset();
  for (const mood of OCCASIONS) {
    let complete = 0;
    for (const weather of WEATHERS)
      for (let seed = 1; seed <= 30; seed++) {
        const o = generate(s, makeContext(s, { weather, mood, today: TODAY, seed }));
        for (const name of named(s, o)) {
          assert.ok(!(NEVER[mood] || []).includes(name), `${mood}, ${weather?.bucket ?? 'no weather'}: ${name}`);
          assert.ok(forOccasion(s.items.find((i) => i.name === name), mood), `${mood}: ${name}`);
        }
        assert.ok(o.missing.every((m) => m.why !== 'none'), 'the closet owns every slot');
        if (weather?.bucket === 'mild' && !weather.rain && !o.missing.length) complete++;
      }
    assert.ok(complete >= 25, `${mood}: complete in ${complete}/30 mild days`);
  }
});

test('the 3 choices, Another and swapping one piece keep to the occasion too', () => {
  const s = occasionCloset();
  const ctx = makeContext(s, { weather: manualWeather('mild', false), mood: 'party', today: TODAY, seed: 4 });
  for (const o of choices(s, ctx, 3)) for (const name of named(s, o)) assert.ok(!NEVER.party.includes(name), name);
  let o = generate(s, ctx);
  for (const slot of Object.keys(o.pieces)) {
    o = reshuffle(s, ctx, o, slot);
    for (const name of named(s, o)) assert.ok(!NEVER.party.includes(name), `reshuffle ${slot}: ${name}`);
    for (const opt of swapOptions(s, ctx, o, slot)) assert.ok(forOccasion(opt.item, 'party') && !NEVER.party.includes(opt.item.name), `swap ${slot}: ${opt.item.name}`);
  }
});

test('the swap list is best fit first and always in the same order', () => {
  const s = occasionCloset();
  const ctx = () => makeContext(s, { weather: manualWeather('mild', false), mood: 'casual', today: TODAY, seed: 9 });
  const o = generate(s, ctx());
  const a = swapOptions(s, ctx(), o, 'top');
  const b = swapOptions(s, makeContext(s, { weather: manualWeather('mild', false), mood: 'casual', today: TODAY, seed: 123 }), o, 'top');
  assert.ok(a.length >= 2);
  assert.deepEqual(a.map((x) => x.item.id), b.map((x) => x.item.id), 'the seed does not change the order');
  for (let i = 1; i < a.length; i++) assert.ok(a[i - 1].score >= a[i].score, 'best first');
  const next = swapTo(s, ctx(), o, 'top', a[0].item.id);
  assert.equal(next.pieces.top, a[0].item.id);
  assert.ok(next.why.startsWith('Every piece is one for a casual day'));
});

test('your tag beats the guess: tag jeans for Party and they can come; untag the heels and they never do', () => {
  const s = occasionCloset();
  const id = (n) => s.items.find((i) => i.name === n).id;
  updateItem(s, id('Blue jeans'), { moods: ['party'] });
  updateItem(s, id('Strappy black heels'), { moods: ['date'] });
  const heels = s.items.find((i) => i.name === 'Strappy black heels');
  assert.deepEqual(occasionsOf(heels), ['date']);
  assert.equal(occasionsGuessed(heels), false);
  for (let seed = 1; seed <= 80; seed++) {
    const names = named(s, generate(s, makeContext(s, { weather: manualWeather('mild', false), mood: 'party', today: TODAY, seed })));
    assert.ok(!names.includes('Strappy black heels'), 'untagged for party: never');
  }
  // Tagged for party: offered when you swap the bottom of a party outfit.
  const ctx = makeContext(s, { weather: manualWeather('mild', false), mood: 'party', today: TODAY, seed: 3 });
  const top = s.items.find((i) => i.name === 'Black sequin top');
  const offered = swapOptions(s, ctx, { pieces: { top: top.id } }, 'bottom').map((x) => x.item.name);
  assert.ok(offered.includes('Blue jeans'), offered.join());
  assert.equal(swapOptions(s, ctx, { pieces: { top: top.id } }, 'bottom').find((x) => x.item.name === 'Blue jeans').yours, true);
});

test('the guess: name words first (sequin, gym, tailored), then the kind', () => {
  const g = (name) => guessOccasions(itemFromName(name));
  assert.deepEqual(g('Black sequin top'), ['party', 'date']);
  assert.deepEqual(g('Grey tailored trousers'), ['work']);
  assert.deepEqual(g('Black gym leggings'), ['sporty']);
  assert.ok(g('Navy blazer').includes('work') && !g('Navy blazer').includes('party'));
  assert.ok(!g('Tan loafers').includes('party'));
  assert.ok(!g('Grey trousers').includes('party'), 'plain trousers are work, not party');
  assert.ok(g('Red dress').includes('party') && !g('Red dress').includes('work'));
  assert.equal(itemFromName('Pink sports bra').kind, 'tank');
});

test('nothing tagged for it: says so plainly instead of showing something else', () => {
  const s = emptyState();
  for (const n of ['White tee', 'Blue jeans', 'White sneakers', 'Grey tailored trousers', 'Tan loafers']) addItem(s, itemFromName(n), TODAY);
  const ctx = makeContext(s, { weather: manualWeather('mild', false), mood: 'party', today: TODAY, seed: 1 });
  const o = generate(s, ctx);
  assert.ok(o, 'an answer, not null');
  assert.deepEqual(Object.keys(o.pieces), [], 'no casual or work piece standing in');
  assert.ok(o.missing.some((m) => m.why === 'occasion'));
  assert.match(missingLine(o.missing, ctx), /for a party yet/);
  // Shoes for a party, but no clothes: the shoes come, and the line names what to tag.
  addItem(s, itemFromName('Strappy heels'), TODAY);
  const o2 = generate(s, makeContext(s, { weather: manualWeather('mild', false), mood: 'party', today: TODAY, seed: 1 }));
  assert.deepEqual(named(s, o2), ['Strappy heels']);
  assert.match(missingLine(o2.missing, ctx), /^None of your tops or bottoms are for a party yet\.$/);
});

test('the closet filter agrees with Today, and two occasions mean both (AND), not either', () => {
  const s = occasionCloset();
  const party = applyFilters(s, toggle(emptyFilters(), 'mood', 'party'), TODAY).items.map((i) => i.name);
  for (const n of NEVER.party) assert.ok(!party.includes(n), n);
  assert.ok(party.includes('Black sequin top') && party.includes('Green wrap dress'));
  const both = applyFilters(s, toggle(toggle(emptyFilters(), 'mood', 'party'), 'mood', 'work'), TODAY).items;
  assert.ok(both.length > 0 && both.length < party.length);
  for (const it of both) assert.ok(forOccasion(it, 'party') && forOccasion(it, 'work'), it.name);
});

test('old saves: the moods older versions wrote on every hoodie and sweatpants become a guess again, once', () => {
  const raw = { items: [{ id: 'h', name: 'Grey hoodie', kind: 'hoodie', type: 'top', moods: ['cozy', 'casual'] }, { id: 's', name: 'Grey joggers', kind: 'sweatpants', type: 'bottom', moods: ['cozy', 'lounge'] }, { id: 'b', name: 'Black blazer', kind: 'blazer', type: 'outerwear', moods: ['party'] }], settings: { vibe: { id: 'cozy', date: TODAY } } };
  const s = normalise(raw);
  assert.deepEqual(s.items[0].moods, ['cozy']);
  assert.ok(occasionsOf(s.items[0]).includes('lounge'), 'a hoodie can be lounge again');
  assert.deepEqual(s.items[1].moods, ['cozy']);
  assert.deepEqual(s.items[2].moods, ['party'], 'a tag you chose stays');
  assert.equal(s.settings.occasionsV, 1);
  assert.equal(s.settings.vibe.id, 'cozy', 'an old style pick still works');
  // After that, the same tags chosen by hand stay as they are.
  s.items[1].moods = ['cozy', 'lounge'];
  assert.deepEqual(normalise(JSON.parse(JSON.stringify(s))).items[1].moods, ['cozy', 'lounge']);
  // An old style pick (cozy) is a hard filter too.
  const ctx = makeContext(s, { mood: 'cozy', today: TODAY, seed: 1 });
  const o = generate(s, ctx);
  for (const id of Object.values(o.pieces)) assert.ok(forOccasion(s.items.find((i) => i.id === id), 'cozy'));
});

test('the why line starts with the occasion', () => {
  const s = occasionCloset();
  const ctx = makeContext(s, { weather: manualWeather('mild', false), mood: 'sporty', today: TODAY, seed: 2 });
  const o = generate(s, ctx);
  assert.match(o.why, /^Every piece is one for the gym/);
  assert.equal(explain(o.pieces, new Map(s.items.map((i) => [i.id, i])), { ...ctx, mood: null }).startsWith('Every'), false);
});
