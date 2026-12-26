import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as M from '../src/model.js';
import { guessKind, isOccasion, forOccasion } from '../src/catalog.js';
import { generate, choices, reshuffle, makeContext, explain, missingLine, outfitLevel, goesWith, rulesOf } from '../src/outfit.js';
import { pairVerdict, problems, misfiled, setPair, userPair, addRule, removeRule, cleanRules, learnedPairs, formalityOf, selectorOptions, selectorLabel } from '../src/rules.js';
import { manualWeather } from '../src/weather.js';
import { demoState } from '../src/demo.js';

const T = '2026-12-22';
const WEATHERS = [null, manualWeather('hot', false), manualWeather('warm', true), manualWeather('mild', false), manualWeather('mild', true), manualWeather('cold', false), manualWeather('cold', true)];
const MOODS = [null, 'casual', 'cozy', 'work', 'date', 'party', 'lounge', 'sporty', 'chic'];
const kindsOf = (s, o) => Object.values(o.pieces).map((id) => M.findItem(s, id).kind);
const itemsOf = (s, o) => Object.values(o.pieces).map((id) => M.findItem(s, id));

function closet(names, fields = {}) {
  const s = M.emptyState();
  const by = {};
  for (const n of names) by[n] = M.addItem(s, { ...M.itemFromName(n), ...(fields[n] || {}) }, '2026-01-01');
  return { s, by };
}

// Can the closet fill a slot at all today (clean, and not ruled out by the weather)?
function haveSlots(s, o) {
  const have = {};
  for (const it of s.items) if (!it.laundry) have[it.type === 'outerwear' ? 'outer' : it.type] = true;
  return have;
}

// Every problem the outfit has that it didn't own up to in `missing`.
// Lounge is at home: shoes and a coat are a maybe there.
function hidden(s, o, weather, mood = null) {
  const said = new Set(o.missing.map((m) => m.slot));
  return problems(itemsOf(s, o), { weather, rules: rulesOf(s), have: haveSlots(s, o) }).filter((p) => {
    if (p.code === 'no-shoes') return !said.has('shoes') && mood !== 'lounge';
    if (p.code === 'no-layer') return !said.has('outer') && mood !== 'lounge';
    if (p.code === 'half') return !said.has('top') && !said.has('bottom');
    if (p.code === 'no-base') return !said.has('top') && !said.has('dress');
    return true; // double, dress-and, hot-layer, clash: never allowed
  });
}

test('never a wrong outfit: one top + bottom or one dress, shoes, a layer when cold, no rule broken (sample closet)', () => {
  const s = demoState(T);
  s.items.find((i) => i.kind === 'hoodie').laundry = false; // more lounge pieces in the mix
  M.addItem(s, M.itemFromName('Grey joggers'), T);
  M.addItem(s, M.itemFromName('Navy blazer'), T);
  M.addItem(s, M.itemFromName('Black loafers'), T);
  let n = 0;
  for (const weather of WEATHERS)
    for (const mood of MOODS)
      for (let seed = 1; seed <= 8; seed++) {
        const o = generate(s, makeContext(s, { weather, mood, today: T, seed }));
        const bad = hidden(s, o, weather, mood);
        assert.deepEqual(bad, [], `${weather?.bucket} ${mood} seed ${seed}: ${bad.map((b) => b.text).join(', ')}`);
        // Complete for every occasion the Today picker offers; a style (cozy) may honestly come up short,
        // and then only because nothing is tagged for it, never by showing something that isn't.
        if (!mood || isOccasion(mood)) assert.equal(o.missing.length, 0, `the sample closet makes a complete ${mood} outfit (${weather?.bucket})`);
        else assert.ok(o.missing.every((m) => m.why === 'occasion'), o.missing.map((m) => m.why).join());
        for (const id of Object.values(o.pieces)) assert.ok(forOccasion(s.items.find((i) => i.id === id), mood), `${mood}: ${id}`);
        n++;
      }
  assert.ok(n > 400);
});

test('never a wrong outfit, random closets', () => {
  const pool = ['White tee', 'Black tank top', 'Grey hoodie', 'Cream knit sweater', 'Blush silk blouse', 'Navy long sleeve tee', 'Pink cardigan', 'Argyle sweater vest',
    'Blue jeans', 'Black dress pants', 'Grey joggers', 'Plaid skirt', 'Denim shorts', 'Black leggings',
    'Red floral dress', 'Lilac maxi dress', 'Black jumpsuit',
    'White sneakers', 'Strappy heels', 'Brown ankle boots', 'Ballet flats', 'Brown loafers', 'Slides',
    'Camel coat', 'Denim jacket', 'Navy blazer', 'Black puffer jacket',
    'Tan shoulder bag', 'Canvas tote', 'Gold necklace', 'Baseball cap', 'Pink beanie'];
  const pick = (r, k) => [...pool].sort(() => r() - 0.5).slice(0, k);
  let seed = 7;
  const r = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let c = 0; c < 40; c++) {
    const { s } = closet(pick(r, 4 + Math.floor(r() * 14)));
    if (r() < 0.3) s.items[0].laundry = true;
    for (const weather of WEATHERS)
      for (const mood of [null, 'work', 'lounge', 'date']) {
        const o = generate(s, makeContext(s, { weather, mood, today: T, seed: c * 31 + 1 }));
        if (!o) continue;
        const bad = hidden(s, o, weather, mood);
        assert.deepEqual(bad, [], `closet ${s.items.map((i) => i.name).join(', ')} / ${weather?.bucket} ${mood}: ${bad.map((b) => b.text).join(', ')}`);
      }
  }
});

test('dressy and lounge pieces stay apart: no heels, blazer, blouse or loafers with sweatpants', () => {
  const { s } = closet(['Grey joggers', 'Blush silk blouse', 'Grey hoodie', 'Strappy heels', 'Brown loafers', 'White sneakers', 'Navy blazer', 'Beige trousers']);
  for (let seed = 1; seed <= 60; seed++) {
    const o = generate(s, makeContext(s, { weather: manualWeather('mild', false), mood: ['work', 'cozy', null][seed % 3], today: T, seed }));
    const k = kindsOf(s, o);
    if (k.includes('sweatpants')) for (const f of ['heels', 'blazer', 'blouse', 'loafers']) assert.ok(!k.includes(f), `sweatpants with ${f}`);
    if (k.includes('hoodie')) assert.ok(!k.includes('heels') && !k.includes('blazer'));
  }
  assert.deepEqual(formalityOf({ kind: 'sweatpants' }), [0, 1]);
  assert.equal(pairVerdict({ id: 'a', kind: 'sweatpants' }, { id: 'b', kind: 'heels' }).by, 'built-in');
});

test('your Never with on a piece always wins; your Goes with is picked far more often', () => {
  const { s, by } = closet(['White tee', 'Pink tee', 'Blue jeans', 'Black jeans', 'White sneakers', 'Black boots']);
  setPair(by['White tee'], by['Blue jeans'], 'never');
  assert.equal(userPair(by['Blue jeans'], by['White tee']), 'never', 'both pieces know');
  const count = () => {
    let goes = 0;
    for (let seed = 1; seed <= 60; seed++) {
      const o = generate(s, makeContext(s, { today: T, seed }));
      const ids = Object.values(o.pieces);
      assert.ok(!(ids.includes(by['White tee'].id) && ids.includes(by['Blue jeans'].id)), 'never together');
      if (ids.includes(by['Pink tee'].id) && ids.includes(by['Black boots'].id)) goes++;
    }
    return goes;
  };
  const before = count();
  setPair(by['Pink tee'], by['Black boots'], 'goes');
  const after = count();
  assert.ok(after > before * 1.4 && after >= 25, `goes with: ${before} → ${after} of 60`);
  setPair(by['Pink tee'], by['Black boots'], null);
  assert.equal(userPair(by['Pink tee'], by['Black boots']), null);
});

test('your pairs beat the built-in rules: sweatpants with your blazer is fine if you say so', () => {
  const { s, by } = closet(['Grey joggers', 'Navy blazer', 'White tee', 'White sneakers']);
  const ctx = () => makeContext(s, { weather: manualWeather('mild', false), today: T, seed: 3 });
  assert.equal(goesWith(by['Grey joggers'], by['Navy blazer'], s.ratings, rulesOf(s)), 0);
  setPair(by['Grey joggers'], by['Navy blazer'], 'goes');
  assert.ok(goesWith(by['Grey joggers'], by['Navy blazer'], s.ratings, rulesOf(s)) > 0.6);
  const o = generate(s, ctx(), { anchor: by['Navy blazer'].id });
  assert.equal(o.pieces.bottom, by['Grey joggers'].id);
  // Built-in rule switched off: the pair is allowed for everyone.
  setPair(by['Grey joggers'], by['Navy blazer'], null);
  s.settings.builtinOff = ['formality'];
  assert.ok(goesWith(by['Grey joggers'], by['Navy blazer'], s.ratings, rulesOf(s)) > 0);
});

test('rules by kind, type or tag: Never wins over Goes, your Goes wins over the built-in', () => {
  const { s, by } = closet(['White tee', 'Plaid skirt', 'Blue jeans', 'White sneakers', 'Ballet flats'], { 'Ballet flats': { tags: ['comfy'] } });
  s.rules = addRule(s.rules, 'kind:skirt', 'kind:sneakers', 'never', 'r1');
  for (let seed = 1; seed <= 40; seed++) {
    const k = kindsOf(s, generate(s, makeContext(s, { today: T, seed })));
    if (k.includes('skirt')) assert.ok(k.includes('flats'), 'skirts only with the flats');
  }
  s.rules = addRule(s.rules, 'tag:comfy', 'type:bottom', 'never', 'r2');
  assert.equal(pairVerdict(by['Ballet flats'], by['Blue jeans'], rulesOf(s)).verdict, 'never');
  s.rules = addRule(s.rules, 'kind:sneakers', 'kind:skirt', 'goes', 'r3'); // same pair, either order: replaces r1
  assert.equal(s.rules.filter((r) => r.a.includes('skirt') || r.b.includes('skirt')).length, 1);
  assert.equal(pairVerdict(by['Plaid skirt'], by['White sneakers'], rulesOf(s)).verdict, 'goes');
  s.rules = removeRule(s.rules, 'r3');
  assert.equal(pairVerdict(by['Plaid skirt'], by['White sneakers'], rulesOf(s)).verdict, null);
  assert.deepEqual(cleanRules([{ a: 'kind:x', b: 'bad', verdict: 'never' }, { a: 'tag:gym', b: 'kind:heels', verdict: 'nope' }]), []);
  assert.ok(selectorOptions(s.items).some((o) => o.sel === 'tag:comfy'));
  assert.equal(selectorLabel('kind:sweatpants'), 'Sweatpants');
});

test('learning: Wear this pulls a pair in, Another pushes it out a little, Forget drops it', () => {
  const { s, by } = closet(['White tee', 'Pink tee', 'Blue jeans', 'Black jeans', 'White sneakers']);
  const freq = () => {
    let n = 0;
    for (let seed = 1; seed <= 60; seed++) {
      const p = Object.values(generate(s, makeContext(s, { today: T, seed })).pieces);
      if (p.includes(by['Pink tee'].id) && p.includes(by['Black jeans'].id)) n++;
    }
    return n;
  };
  const base = freq();
  const look = { top: by['Pink tee'].id, bottom: by['Black jeans'].id, shoes: by['White sneakers'].id };
  for (let i = 0; i < 3; i++) M.learn(s, look, 1);
  const liked = freq();
  assert.ok(liked > base, `${base} → ${liked}`);
  const key = M.pairKey(by['Pink tee'].id, by['Black jeans'].id);
  assert.equal(s.ratings[key], 3);
  M.learn(s, look, -0.25, by['Pink tee'].id); // swapped out the tee: only its pairs
  assert.equal(s.ratings[key], 2.75);
  assert.equal(s.ratings[M.pairKey(by['Black jeans'].id, by['White sneakers'].id)], 3);
  assert.equal(learnedPairs(s)[0].score, 3);
  M.forgetPair(s, key);
  assert.equal(s.ratings[key], undefined);
  for (let i = 0; i < 30; i++) M.learn(s, look, 1);
  assert.equal(s.ratings[M.pairKey(by['Black jeans'].id, by['White sneakers'].id)], 5, 'capped');
});

test('start from one piece: the outfit is built around it, even a coat in the heat', () => {
  const s = demoState(T);
  const skirt = s.items.find((i) => i.kind === 'skirt');
  for (let seed = 1; seed <= 20; seed++) {
    const o = generate(s, makeContext(s, { weather: manualWeather('mild', false), today: T, seed }), { anchor: skirt.id });
    assert.equal(o.pieces.bottom, skirt.id);
    assert.ok(o.pieces.top && !o.pieces.dress && o.pieces.shoes);
    assert.equal(o.anchor, skirt.id);
    assert.match(o.why, /^Built around your plaid pleated skirt/);
  }
  const coat = s.items.find((i) => i.kind === 'coat');
  assert.equal(generate(s, makeContext(s, { weather: manualWeather('hot', false), today: T, seed: 1 }), { anchor: coat.id }).pieces.outer, coat.id);
});

test('when the closet can’t finish an outfit it says what is missing, and never fakes it', () => {
  const { s, by } = closet(['White tee', 'Black heels']);
  const o = generate(s, makeContext(s, { today: T, seed: 1 }));
  assert.deepEqual(o.missing, [{ slot: 'bottom', why: 'none' }]);
  assert.match(missingLine(o.missing), /Add a bottom/);
  // Only sweatpants as a bottom and only heels as shoes: no shoes rather than the wrong ones.
  const b = closet(['White tee', 'Grey joggers', 'Strappy heels']);
  const o2 = generate(b.s, makeContext(b.s, { today: T, seed: 1 }));
  assert.ok(!(o2.pieces.bottom && o2.pieces.shoes), JSON.stringify(o2.pieces));
  assert.ok(o2.missing.some((m) => m.why === 'clash'));
  assert.match(missingLine(o2.missing), /go with these pieces/);
  // Cold with no coat in the closet at all: complete without one (no nagging every cold day).
  const c = closet(['White tee', 'Blue jeans', 'White sneakers']);
  assert.deepEqual(generate(c.s, makeContext(c.s, { weather: manualWeather('cold', false), today: T, seed: 1 })).missing, []);
});

test('3 choices are three different outfits; reshuffle keeps the rules', () => {
  const s = demoState(T);
  const ctx = makeContext(s, { weather: manualWeather('mild', false), today: T, seed: 9 });
  const three = choices(s, ctx, 3);
  assert.equal(three.length, 3);
  assert.equal(new Set(three.map((o) => ['dress', 'top', 'bottom'].map((k) => o.pieces[k]).join())).size, 3);
  for (const o of three) {
    for (let i = 0; i < 6; i++) {
      const n = reshuffle(s, ctx, o, 'shoes');
      assert.deepEqual(hidden(s, { ...n, missing: [] }, ctx.weather), []);
    }
  }
});

test('the why line: weather, your pairs, the vibe; the level of dressed-up', () => {
  const { s, by } = closet(['White tee', 'Blue jeans', 'White sneakers', 'Camel coat']);
  setPair(by['White tee'], by['Blue jeans'], 'goes');
  const byId = new Map(s.items.map((i) => [i.id, i]));
  const ctx = makeContext(s, { weather: manualWeather('cold', false), mood: 'casual', today: T, seed: 1 });
  const why = explain({ outer: by['Camel coat'].id, top: by['White tee'].id, bottom: by['Blue jeans'].id, shoes: by['White sneakers'].id }, byId, ctx);
  // The occasion first (every piece is for it: that's the filter), then the weather and your pairs.
  assert.match(why, /^Every piece is one for a casual day; cold out, so your camel coat on top; you said the white tee goes with the blue jeans\.$/);
  assert.equal(outfitLevel([by['White tee'], by['Blue jeans']]), 'casual to smart');
});

test('name guessing reads the last garment word', () => {
  const want = {
    'Black dress pants': 'trousers', 'white dress shirt': 'blouse', 'Denim jacket': 'jacket', 'denim shorts': 'shorts', 'denim skirt': 'skirt', 'maxi skirt': 'skirt',
    'knit beanie': 'beanie', 'knit skirt': 'skirt', 'tank top': 'tank', 'cami top': 'tank', 'Grey long sleeve tee': 'longsleeve', 'jumpsuit with belt': 'jumpsuit',
    'tote bag': 'tote', 'puffer jacket': 'puffer', 'sweater dress': 'dress', 't-shirt dress': 'dress', 'shirt dress': 'dress', 'running shoes': 'sneakers', 'dress shoes': 'loafers',
    'boot cut jeans': 'jeans', 'cable knit cardigan': 'cardigan', 'leather jacket': 'jacket', 'hoodie dress': 'dress', 'bag for work': 'handbag',
  };
  for (const [name, kind] of Object.entries(want)) assert.equal(guessKind(name), kind, name);
});

test('misfiled pieces: the name says one type, the piece is filed as another', () => {
  const s = M.emptyState();
  const dress = M.addItem(s, { name: 'Green dress', type: 'top', kind: 'tshirt', photoId: 'p1' }, T); // a photo starts as a T-shirt
  M.addItem(s, { name: 'White tee', kind: 'tshirt' }, T);
  M.addItem(s, { name: 'Untitled', kind: 'tshirt' }, T);
  const pants = M.addItem(s, { name: 'Black dress pants', kind: 'dress' }, T); // guessed wrong by the old first-word rule
  assert.deepEqual(misfiled(s).map((m) => [m.item.name, m.kind]), [['Green dress', 'dress'], ['Black dress pants', 'trousers']]);
  s.settings.filedOk = [pants.id];
  assert.deepEqual(misfiled(s).map((m) => m.item.id), [dress.id]);
});

test('pairs are kept clean: saved, restored, and dropped with a deleted piece', () => {
  const s = M.emptyState();
  const a = M.addItem(s, { name: 'A', kind: 'tshirt' }, T);
  const b = M.addItem(s, { name: 'B', kind: 'jeans' }, T);
  const c = M.addItem(s, { name: 'C', kind: 'boots' }, T);
  setPair(a, b, 'goes');
  setPair(a, c, 'never');
  s.rules = addRule([], 'kind:tshirt', 'kind:boots', 'never', 'x');
  const back = M.normalise(JSON.parse(JSON.stringify({ ...s, items: [...s.items, { id: 'z', name: 'Z', kind: 'tshirt', goes: ['gone', 'z', a.id] }] })));
  assert.deepEqual(back.items[0].goes, [b.id]);
  assert.deepEqual(back.items[0].never, [c.id]);
  assert.deepEqual(back.items[3].goes, [a.id], 'unknown ids and itself are dropped');
  assert.equal(back.rules.length, 1);
  M.removeItem(s, b.id);
  assert.deepEqual(a.goes, []);
  assert.deepEqual(M.normalise({}).settings.builtinOff, []);
});

test('rain: boots or sneakers before ballet flats, sandals or heels; flats still if that is all there is', () => {
  const s = demoState(T);
  const count = (weather) => {
    const n = {};
    for (let seed = 1; seed <= 40; seed++) {
      const o = generate(s, makeContext(s, { weather, today: T, seed }));
      const k = o.pieces.shoes && M.findItem(s, o.pieces.shoes).kind;
      n[k] = (n[k] || 0) + 1;
    }
    return n;
  };
  const wet = count(manualWeather('mild', true));
  assert.ok((wet.flats || 0) + (wet.heels || 0) <= 4, JSON.stringify(wet));
  assert.ok((wet.boots || 0) > (wet.flats || 0), JSON.stringify(wet));
  const only = closet(['White tee', 'Blue jeans', 'Ballet flats']);
  assert.ok(generate(only.s, makeContext(only.s, { weather: manualWeather('mild', true), today: T, seed: 1 })).pieces.shoes);
});
