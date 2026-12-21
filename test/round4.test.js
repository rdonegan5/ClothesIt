import { test } from 'node:test';
import assert from 'node:assert/strict';
import { layoutOutfit, applyArrange, cleanArrange, clampBox, dragBox, BOARD_H } from '../src/layout.js';
import { clothingQuery, clothingScore, rankClothing, parseResults } from '../src/openverse.js';
import { cardPlan, boxRect, cardFileName, CARD_W, CARD_H } from '../src/share.js';
import { guessKind, typeOf, TYPES, KIND_LABELS } from '../src/catalog.js';
import { ICON_KINDS, iconSVG } from '../src/icons.js';
import { emptyState, addItem, saveOutfit, normalise } from '../src/model.js';

test('arranging pieces by hand: moved slots override the auto layout, and stay on the board', () => {
  const auto = layoutOutfit({ top: { kind: 'tshirt' }, bottom: { kind: 'jeans' }, shoes: { kind: 'sneakers' } });
  const moved = applyArrange(auto, { shoes: { left: 70, top: 80, width: 22, rotate: 5 } });
  const shoes = moved.find((b) => b.slot === 'shoes');
  assert.deepEqual([shoes.left, shoes.top, shoes.width, shoes.rotate, shoes.moved], [70, 80, 22, 5, true]);
  assert.deepEqual(moved.find((b) => b.slot === 'top'), auto.find((b) => b.slot === 'top'), 'other pieces keep the auto layout');
  assert.equal(applyArrange(auto, null), auto);
  // Dragged far off the board: at least a third of the piece stays on it.
  const off = clampBox({ left: 500, top: -400, width: 30 });
  assert.ok(off.left <= 100 - 30 * 0.34 && off.top >= -((30 / BOARD_H) * 100) * 0.66 - 0.01);
  assert.equal(clampBox({ width: 999 }).width, 95);
  assert.equal(clampBox({ width: 1 }).width, 8);
  assert.deepEqual(dragBox({ left: 10, top: 10, width: 30, rotate: 0 }, 5, -2), { left: 15, top: 8, width: 30, rotate: 0 });
  assert.equal(dragBox({ left: 10, top: 10, width: 30, rotate: 0 }, 6, 99, 'resize').width, 36);
  assert.deepEqual(cleanArrange({ shoes: { left: '5', top: 6, width: 20 }, wings: { left: 1 }, top: 'x' }), { shoes: { left: 5, top: 6, width: 20, rotate: 0 } });
  assert.equal(cleanArrange({}), null);
});

test('a saved look keeps its arrangement (and saving again updates it)', () => {
  const s = emptyState();
  const a = addItem(s, { name: 'Tee', kind: 'tshirt' });
  const b = addItem(s, { name: 'Jeans', kind: 'jeans' });
  const o = saveOutfit(s, { top: a.id, bottom: b.id }, { arrange: { top: { left: 10, top: 5, width: 40 } } });
  assert.equal(o.arrange.top.width, 40);
  const again = saveOutfit(s, { top: a.id, bottom: b.id }, { arrange: { top: { left: 12, top: 5, width: 44 } } });
  assert.equal(again, o);
  assert.equal(o.arrange.top.width, 44);
  const back = normalise(JSON.parse(JSON.stringify(s)));
  assert.equal(back.outfits[0].arrange.top.left, 12);
});

test('Find a picture: clothing-only query and ranking', () => {
  assert.equal(clothingQuery('Pink cardigan', 'Cardigan'), 'cardigan');
  assert.equal(clothingQuery('Cream cable knit cardigan', 'Cardigan'), 'knit cardigan');
  assert.equal(clothingQuery('Old denim jacket', 'Jacket'), 'denim jacket');
  assert.equal(clothingQuery('My favourite', ''), 'My favourite');
  const results = parseResults({ results: [
    { id: 'a1', title: 'Welsh corgi cardigan', tags: [{ name: 'corgi' }, { name: 'cardigan' }] },
    { id: 'a2', title: 'Cardigan', tags: [{ name: 'knitting' }, { name: 'handmade' }] },
    { id: 'a3', title: 'Pink cardigan', tags: [{ name: 'fashion' }] },
    { id: 'a4', title: 'Avatar outfit', tags: [{ name: 'secondlife' }] },
    { id: 'a5', title: 'Cardigan day', tags: [] },
  ] });
  assert.deepEqual(results[1].tags, ['knitting', 'handmade']);
  assert.equal(clothingScore(results[0]), -1, 'dogs are out');
  const ranked = rankClothing(results, 'Pink cardigan');
  assert.deepEqual(ranked.map((r) => r.id), ['a2', 'a3', 'a5']);
  assert.equal(rankClothing(results, '', 1).length, 1);
});

test('share card: plan, piece rectangles and file name', () => {
  const plain = cardPlan({ hasSub: true });
  assert.equal(plain.photo, null);
  assert.ok(plain.board.x >= 0 && plain.board.x + plain.board.w <= CARD_W);
  assert.ok(plain.board.y + plain.board.h < plain.footY && plain.footY < CARD_H);
  assert.ok(Math.abs(plain.board.h / plain.board.w - BOARD_H / 100) < 1e-9, 'the board keeps the app\'s shape');
  const day = cardPlan({ hasPhoto: true });
  assert.ok(day.photo && day.photo.x + day.photo.w < day.board.x, 'photo on the left, board on the right');
  const r = boxRect({ left: 50, top: 10, width: 20, rotate: 3, z: 2 }, { x: 100, y: 200, w: 500, h: 575 });
  assert.deepEqual(r, { x: 350, y: 257.5, w: 100, h: 100, rotate: 3, z: 2 });
  assert.equal(cardFileName("Today's outfit!", '2026-12-21'), 'clothingbook-today-s-outfit-2026-12-21.png');
  assert.equal(cardFileName('', '2026-12-21'), 'clothingbook-look-2026-12-21.png');
});

test('new kinds: jumpsuit, vest, crop top, blazer, loafers, cap, earrings, bracelet, hair bow', () => {
  const want = { 'black jumpsuit': 'jumpsuit', 'denim overalls': 'jumpsuit', 'argyle sweater vest': 'vest', 'white crop top': 'croptop', 'navy blazer': 'blazer',
    'brown loafers': 'loafers', 'baseball cap': 'cap', 'gold hoop earrings': 'earrings', 'silver bracelet': 'bracelet', 'pink hair bow': 'bow', 'velvet scrunchie': 'bow',
    'puffer vest': 'puffer', 'bow blouse': 'blouse', 'grey sweater': 'sweater' };
  for (const [name, kind] of Object.entries(want)) assert.equal(guessKind(name), kind, name);
  for (const t of TYPES) for (const k of t.kinds) {
    assert.ok(ICON_KINDS.includes(k), `${k} has a drawing`);
    assert.ok(KIND_LABELS[k], `${k} has a label`);
  }
  assert.equal(typeOf('jumpsuit'), 'dress');
  assert.equal(typeOf('earrings'), 'accessory');
  assert.match(iconSVG('bow', '#e58ea4'), /<svg/);
  // A cap sits on top of the outfit like a hat.
  const L = layoutOutfit({ accessory: { kind: 'cap' }, top: { kind: 'croptop' }, bottom: { kind: 'jeans' } });
  const cap = L.find((b) => b.slot === 'accessory'), top = L.find((b) => b.slot === 'top');
  assert.ok(cap.top < top.top);
});
