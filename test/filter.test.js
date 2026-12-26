import { test } from 'node:test';
import assert from 'node:assert/strict';
import { emptyFilters, toggle, applyFilters, matchesSearch, activeCount, activeChips, countFor, closetColours, cleanFilters, saveCombo, renameCombo, deleteCombo, useCombo, comboMatching, cleanCombos } from '../src/filter.js';
import { emptyState, addItem, wear, itemFromName } from '../src/model.js';
import { guessKind, typeOf, KIND_LABELS, suggestedWeather, suggestedMoods, TYPES } from '../src/catalog.js';
import { ICON_KINDS, iconSVG } from '../src/icons.js';
import { layoutOutfit } from '../src/layout.js';
import { clothingQuery } from '../src/openverse.js';
import { generate, makeContext, moodFit, weatherFit, goesWith, styleFit } from '../src/outfit.js';

const TODAY = '2026-12-22';
const names = (r) => r.items.map((i) => i.name);

function closet() {
  const s = emptyState();
  const add = (name, fields = {}) => addItem(s, { ...itemFromName(name), ...fields }, '2026-06-01');
  const ids = {
    redTee: add('Red t-shirt', { moods: ['casual'] }).id,
    pinkKnit: add('Pink sweater', { favourite: true }).id,
    greyHoodie: add('Grey hoodie').id,
    jeans: add('Blue jeans', { moods: ['casual'] }).id,
    sweats: add('Grey joggers').id,
    heels: add('Black heels', { moods: ['date', 'party'] }).id,
    blazer: add('Navy blazer', { moods: ['work'], laundry: true }).id,
    redDress: add('Red dress', { moods: ['date'] }).id,
    sneakers: add('White sneakers').id,
    newTee: addItem(s, itemFromName('White tee'), '2026-12-20').id,
  };
  wear(s, '2026-12-21', [ids.redTee, ids.jeans]);
  wear(s, '2026-12-01', [ids.pinkKnit]);
  wear(s, '2026-10-01', [ids.greyHoodie]);
  return { s, ids };
}

test('sweatpants: a bottom with its own drawing, found by joggers / sweats / trackpants words', () => {
  assert.equal(typeOf('sweatpants'), 'bottom');
  assert.ok(TYPES.find((t) => t.id === 'bottom').kinds.includes('sweatpants'));
  assert.equal(KIND_LABELS.sweatpants, 'Sweatpants');
  for (const n of ['grey sweatpants', 'Black joggers', 'jogger', 'navy sweats', 'trackpants', 'track pants', 'trackies', 'jogging bottoms', 'sweat pants', 'Nike tracksuit bottoms']) assert.equal(guessKind(n), 'sweatpants', n);
  // Not swallowed: sweatshirts are tops, sweat shorts are shorts, plain pants are trousers.
  assert.equal(guessKind('grey sweatshirt'), 'hoodie');
  assert.equal(guessKind('sweat shorts'), 'shorts');
  assert.equal(guessKind('black pants'), 'trousers');
  assert.ok(ICON_KINDS.includes('sweatpants'));
  const svg = iconSVG('sweatpants', '#9b9799');
  assert.ok(svg.includes('<svg') && svg.includes('9b9799'.slice(0, 3)) || svg.includes('#9b9799'));
  assert.deepEqual(suggestedWeather('sweatpants'), ['autumn', 'winter']);
  // A style only: the occasions (lounge, gym) are a guess, never written onto the piece for you.
  assert.deepEqual(suggestedMoods('sweatpants'), ['cozy']);
  const it = itemFromName('Grey joggers');
  assert.equal(it.kind, 'sweatpants');
  assert.deepEqual(it.moods, ['cozy']);
  assert.equal(clothingQuery('Grey joggers', KIND_LABELS.sweatpants), 'sweatpants');
});

test('sweatpants in the generator: cosy and cold yes, heat and date night no, hoodies over heels', () => {
  const sw = { id: 'a', kind: 'sweatpants', type: 'bottom', moods: [], tags: [], weather: [] };
  assert.ok(moodFit(sw, 'lounge') >= 1 && moodFit(sw, 'cozy') >= 1);
  assert.equal(moodFit(sw, 'date'), 0); // not for a date: it never gets in

  assert.equal(weatherFit(sw, { bucket: 'hot', seasons: ['summer'], rain: false }) <= 0.05, true);
  const hoodie = { id: 'b', kind: 'hoodie', type: 'top', colour: '#9b9799' };
  const heels = { id: 'c', kind: 'heels', type: 'shoes', colour: '#9b9799' };
  assert.ok(styleFit([{ ...sw, colour: '#9b9799' }, hoodie]) > styleFit([{ ...sw, colour: '#9b9799' }, heels]));
  assert.ok(goesWith({ ...sw, colour: '#9b9799' }, hoodie) > goesWith({ ...sw, colour: '#9b9799' }, heels));
  // The flat-lay places it like other long bottoms.
  const boxes = layoutOutfit({ top: hoodie, bottom: { ...sw, colour: '#9b9799' } });
  assert.ok(Array.isArray(boxes) ? boxes.length === 2 : Object.keys(boxes).length >= 2);
  // On a cold, cosy day with a hoodie and sweatpants in the closet, the generator picks them together.
  const s = emptyState();
  for (const n of ['Grey hoodie', 'Grey joggers', 'White sneakers', 'Black heels', 'Cream blouse', 'Beige trousers']) addItem(s, itemFromName(n), '2026-01-01');
  let both = 0;
  for (let seed = 1; seed <= 30; seed++) {
    const o = generate(s, makeContext(s, { weather: { bucket: 'cold', seasons: ['winter'], rain: false }, mood: 'cozy', today: TODAY, seed }));
    const kinds = Object.values(o.pieces).map((id) => s.items.find((i) => i.id === id).kind);
    if (kinds.includes('sweatpants') && kinds.includes('hoodie')) both++;
    assert.ok(!(kinds.includes('sweatpants') && kinds.includes('heels')), 'never sweatpants with heels on a cosy day');
  }
  assert.ok(both >= 15, `hoodie + sweatpants in ${both}/30`);
});

test('within a group any pick passes (red OR pink); across groups all must (tops AND red)', () => {
  const { s } = closet();
  let f = toggle(emptyFilters(), 'colour', 'red');
  assert.deepEqual(names(applyFilters(s, f, TODAY)), ['Red t-shirt', 'Red dress']);
  f = toggle(f, 'colour', 'pink');
  assert.deepEqual(names(applyFilters(s, f, TODAY)), ['Red t-shirt', 'Pink sweater', 'Red dress']);
  f = toggle(f, 'type', 'top');
  assert.deepEqual(names(applyFilters(s, f, TODAY)), ['Red t-shirt', 'Pink sweater']);
  f = toggle(f, 'type', 'dress');
  assert.deepEqual(names(applyFilters(s, f, TODAY)), ['Red t-shirt', 'Pink sweater', 'Red dress']);
  f = toggle(f, 'colour', 'red'); // off again
  assert.deepEqual(names(applyFilters(s, f, TODAY)), ['Pink sweater']);
  assert.equal(activeCount(f), 3);
});

test('mood and weather use what the kind implies when a piece has no tags of its own', () => {
  const { s } = closet();
  // Untagged pieces count by their guess (a sweater, a hoodie, joggers, sneakers and a tee can be lounge);
  // the red tee is tagged casual by hand, so it isn't.
  assert.deepEqual(names(applyFilters(s, toggle(emptyFilters(), 'mood', 'lounge'), TODAY)), ['Pink sweater', 'Grey hoodie', 'Grey joggers', 'White sneakers', 'White tee']);
  const winter = names(applyFilters(s, toggle(emptyFilters(), 'weather', 'winter'), TODAY));
  assert.ok(winter.includes('Grey joggers') && winter.includes('Grey hoodie') && !winter.includes('Red t-shirt'));
});

test('status: clean, in the wash, favourites', () => {
  const { s } = closet();
  assert.deepEqual(names(applyFilters(s, toggle(emptyFilters(), 'status', 'laundry'), TODAY)), ['Navy blazer']);
  assert.ok(!names(applyFilters(s, toggle(emptyFilters(), 'status', 'clean'), TODAY)).includes('Navy blazer'));
  assert.deepEqual(names(applyFilters(s, toggle(emptyFilters(), 'status', 'fav'), TODAY)), ['Pink sweater']);
});

test('wear time: not worn in 2 weeks / a month / 3 months, and never worn', () => {
  const { s } = closet();
  const by = (v) => names(applyFilters(s, toggle(emptyFilters(), 'worn', v), TODAY));
  // Worn yesterday: never in these. Worn 21 days ago: 2 weeks only. 82 days ago: 2 weeks and a month.
  assert.ok(!by('2w').includes('Red t-shirt'));
  assert.ok(by('2w').includes('Pink sweater') && !by('1m').includes('Pink sweater'));
  assert.ok(by('1m').includes('Grey hoodie') && !by('3m').includes('Grey hoodie'));
  // Never worn, in the closet since June: counts as not worn in 3 months. Added two days ago: doesn't yet.
  assert.ok(by('3m').includes('Grey joggers'));
  assert.ok(!by('2w').includes('White tee'));
  assert.deepEqual(by('never'), ['Grey joggers', 'Black heels', 'Navy blazer', 'Red dress', 'White sneakers', 'White tee']);
});

test('search: every word must match; colour words and kind words count', () => {
  const { s } = closet();
  const by = (q) => names(applyFilters(s, { ...emptyFilters(), q }, TODAY));
  assert.deepEqual(by('red'), ['Red t-shirt', 'Red dress']);
  assert.deepEqual(by('red dress'), ['Red dress']);
  assert.deepEqual(by('rose'), ['Pink sweater']); // a colour word for pink
  assert.deepEqual(by('trackpants'), ['Grey joggers']); // a kind word for sweatpants
  assert.deepEqual(by('sweatpants'), ['Grey joggers']);
  assert.deepEqual(by('lounge'), ['Pink sweater', 'Grey hoodie', 'Grey joggers', 'White sneakers', 'White tee']); // the same as the Lounge filter
  assert.deepEqual(by('  '), names({ items: s.items }));
  assert.equal(matchesSearch(s.items[0], 'purple'), false);
});

test('goes with: matches by colour and style, best first, never the same slot', () => {
  const { s, ids } = closet();
  const r = applyFilters(s, toggle(emptyFilters(), 'goes', ids.sweats), TODAY);
  assert.equal(r.base.name, 'Grey joggers');
  const n = names(r);
  assert.ok(!n.includes('Grey joggers') && !n.includes('Blue jeans'), 'no other bottoms');
  assert.ok(!n.includes('Red dress'), 'a dress replaces the bottom');
  assert.ok(n.includes('Grey hoodie') && n.includes('White sneakers'));
  assert.deepEqual(n.slice(0, 3).sort(), ['Grey hoodie', 'Pink sweater', 'White sneakers'], 'hoodies, sweatshirts and sneakers first');
  assert.ok(n.indexOf('Grey hoodie') < (n.includes('Black heels') ? n.indexOf('Black heels') : Infinity), 'hoodie ranks above heels');
  // Combines with the other groups.
  const tops = names(applyFilters(s, toggle(toggle(emptyFilters(), 'goes', ids.sweats), 'type', 'top'), TODAY));
  assert.ok(tops.every((x) => ['Red t-shirt', 'Pink sweater', 'Grey hoodie', 'White tee'].includes(x)) && tops.length);
  // A piece that's gone (deleted) is just ignored.
  assert.equal(applyFilters(s, toggle(emptyFilters(), 'goes', 'nope'), TODAY).items.length, s.items.length);
});

test('chip counts, closet colours and the removable chips', () => {
  const { s, ids } = closet();
  assert.equal(countFor(s, toggle(emptyFilters(), 'type', 'top'), 'colour', 'red', TODAY), 1); // red tops: the other groups still apply
  assert.equal(countFor(s, toggle(emptyFilters(), 'colour', 'pink'), 'colour', 'red', TODAY), 2); // its own group: as if only that value were picked
  const cols = closetColours(s.items);
  assert.equal(cols[0].id === 'grey' || cols[0].id === 'white' || cols[0].id === 'red', true);
  assert.ok(cols.every((c) => c.hex && c.count > 0));
  const f = toggle(toggle(toggle(emptyFilters(), 'colour', 'red'), 'status', 'fav'), 'goes', ids.sweats);
  const chips = activeChips(f, { itemName: (id) => s.items.find((i) => i.id === id).name });
  assert.deepEqual(chips.map((c) => c.label), ['Red', 'Favourites', 'Goes with Grey joggers']);
});

test('saved combos: save, replace by name, rename, delete, reuse, recognise', () => {
  const work = toggle(toggle(emptyFilters(), 'mood', 'work'), 'status', 'clean');
  let list = saveCombo([], 'Work week', { ...work, q: 'navy' }, 'w1');
  assert.equal(list.length, 1);
  assert.equal(list[0].filters.q, '', 'the search line is not saved');
  list = saveCombo(list, 'Cold date night', toggle(toggle(emptyFilters(), 'weather', 'winter'), 'mood', 'date'), 'c1');
  list = saveCombo(list, '  work WEEK ', toggle(work, 'type', 'top'), 'x');
  assert.equal(list.length, 2, 'same name replaces');
  assert.equal(list[0].id, 'w1');
  assert.deepEqual(list[0].filters.type, ['top']);
  assert.equal(saveCombo(list, '   ', work).length, 2, 'no empty names');
  list = renameCombo(list, 'c1', 'Date night (cold)');
  assert.equal(list[1].name, 'Date night (cold)');
  assert.equal(renameCombo(list, 'c1', 'work week'), list, 'no duplicate names');
  const used = useCombo(list, 'c1', { ...emptyFilters(), q: 'red' });
  assert.deepEqual(used.weather, ['winter']);
  assert.equal(used.q, 'red', 'keeps what you typed');
  assert.equal(comboMatching(list, used), 'c1');
  assert.equal(comboMatching(list, toggle(used, 'mood', 'cozy')), null);
  list = deleteCombo(list, 'w1');
  assert.deepEqual(list.map((c) => c.id), ['c1']);
  assert.deepEqual(cleanCombos([null, { id: 1, name: 'x', filters: { colour: ['red', 3], goes: 5 } }]), [{ id: '1', name: 'x', filters: { ...emptyFilters(), colour: ['red'] } }]);
  assert.deepEqual(cleanFilters({ type: 'top' }), emptyFilters());
});

// ---------- Long sleeves ----------
import { pairStyle } from '../src/catalog.js';
import { matchesSearch as searchHit } from '../src/filter.js';

test('long sleeves: a top with its own drawing, found by long sleeve / henley / thermal / LS', () => {
  assert.equal(typeOf('longsleeve'), 'top');
  assert.ok(TYPES.find((t) => t.id === 'top').kinds.includes('longsleeve'));
  assert.equal(KIND_LABELS.longsleeve, 'Long sleeves');
  for (const n of ['Grey long sleeve tee', 'long-sleeve top', 'Longsleeve', 'navy long sleeved shirt', 'Long sleeves', 'white henley', 'LS tee', 'black thermal top', 'Thermal']) assert.equal(guessKind(n), 'longsleeve', n);
  // Not swallowed: long-sleeve dresses, blouses, sweaters and thermal leggings keep their kind.
  assert.equal(guessKind('long sleeve dress'), 'dress');
  assert.equal(guessKind('long-sleeve blouse'), 'blouse');
  assert.equal(guessKind('long sleeved sweater'), 'sweater');
  assert.equal(guessKind('thermal leggings'), 'leggings');
  assert.equal(guessKind('white tee'), 'tshirt');
  assert.ok(ICON_KINDS.includes('longsleeve'));
  assert.ok(iconSVG('longsleeve', '#26324d').includes('<svg'));
  assert.deepEqual(suggestedWeather('longsleeve'), ['spring', 'autumn', 'winter']);
  assert.equal(clothingQuery('Grey long sleeve tee', KIND_LABELS.longsleeve), 'long sleeve shirt');
  const boxes = layoutOutfit({ outer: { kind: 'jacket', type: 'outerwear' }, top: { kind: 'longsleeve', type: 'top' }, bottom: { kind: 'jeans', type: 'bottom' } });
  assert.ok(Array.isArray(boxes) ? boxes.length === 3 : Object.keys(boxes).length >= 3);
});

test('long sleeves in the generator and goes-with: cool days, under jackets, with jeans and sweatpants', () => {
  const ls = { id: 'l', kind: 'longsleeve', type: 'top', colour: '#26324d', moods: [], tags: [], weather: [] };
  assert.ok(weatherFit(ls, { bucket: 'hot', seasons: ['summer'], rain: false }) <= 0.3);
  assert.equal(weatherFit({ ...ls, weather: ['summer', 'autumn'] }, { bucket: 'hot', seasons: ['summer'], rain: false }) > 0.3, true, 'tagged for summer: allowed');
  assert.ok(weatherFit({ ...ls, weather: ['autumn', 'winter'] }, { bucket: 'cold', seasons: ['winter'], rain: false }) >= 1);
  for (const k of ['jeans', 'sweatpants', 'jacket', 'coat', 'puffer']) assert.ok(pairStyle('longsleeve', k) > 1, k);
  const jeans = { id: 'j', kind: 'jeans', type: 'bottom', colour: '#5576a0' };
  const sw = { id: 's', kind: 'sweatpants', type: 'bottom', colour: '#9b9799' };
  const coat = { id: 'c', kind: 'coat', type: 'outerwear', colour: '#b88a58' };
  const tee = { ...ls, id: 't', kind: 'tshirt' };
  assert.ok(goesWith(ls, jeans) >= goesWith(tee, jeans), 'with jeans at least as well as a tee');
  assert.ok(goesWith(ls, sw) > 0.6 && goesWith(ls, coat) > 0.6);
  assert.equal(goesWith(ls, tee), 0, 'two tops are not an outfit');
  // A cold day with a coat in the closet: the long-sleeve top is picked, usually under the coat.
  const s = emptyState();
  for (const n of ['Navy long sleeve tee', 'White tank top', 'Blue jeans', 'Camel coat', 'White sneakers']) addItem(s, itemFromName(n), '2026-01-01');
  let picked = 0, layered = 0;
  for (let seed = 1; seed <= 30; seed++) {
    const o = generate(s, makeContext(s, { weather: { bucket: 'cold', seasons: ['winter'], rain: false }, today: TODAY, seed }));
    const kinds = Object.values(o.pieces).map((id) => s.items.find((i) => i.id === id).kind);
    if (kinds.includes('longsleeve')) { picked++; if (kinds.includes('coat')) layered++; }
  }
  assert.ok(picked >= 24, `long sleeves on a cold day ${picked}/30`);
  assert.ok(layered >= 20, `under the coat ${layered}/30`);
});

test('search: long-sleeve words find it; short words match whole words only', () => {
  const s = emptyState();
  const ls = addItem(s, itemFromName('Navy long sleeve tee'), '2026-01-01');
  const heels = addItem(s, itemFromName('Black heels'), '2026-01-01');
  for (const q of ['long sleeve', 'long-sleeve', 'longsleeve', 'LS', 'henley', 'thermal', 'long sleeves']) assert.equal(searchHit(ls, q), true, q);
  assert.equal(searchHit(heels, 'ls'), false, '"ls" is not inside "heels"');
  assert.equal(searchHit(heels, 'heel'), true);
  // The Type chip: long sleeves are Tops.
  assert.deepEqual(names(applyFilters(s, toggle(emptyFilters(), 'type', 'top'), TODAY)), ['Navy long sleeve tee']);
});
