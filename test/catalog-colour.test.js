import { test } from 'node:test';
import assert from 'node:assert/strict';
import { guessKind, typeOf, TYPES, KIND_LABELS, suggestedWeather } from '../src/catalog.js';
import { nearestColour, guessColour, harmony, outfitHarmony, extractColours, isNeutral, hexToRgb, rgbToHex, PALETTE } from '../src/colour.js';
import { iconSVG, ICON_KINDS, iconColours } from '../src/icons.js';

test('typed names find the right kind and type', () => {
  const cases = {
    'Pink cardigan': 'cardigan', 'white t-shirt': 'tshirt', 'Blue jeans': 'jeans', 'red floral dress': 'dress', 'lilac maxi dress': 'longdress',
    'black ankle boots': 'boots', 'strappy heels': 'heels', 'camel coat': 'coat', 'grey sweatshirt': 'hoodie', 'pleated skirt': 'skirt',
    'tote bag': 'tote', 'gold necklace': 'necklace', 'crop top': 'croptop', 'puffer jacket': 'puffer', 'mary janes': 'flats',
  };
  for (const [name, kind] of Object.entries(cases)) assert.equal(guessKind(name), kind, name);
  assert.equal(guessKind('my favourite thing'), null);
  assert.equal(typeOf('boots'), 'shoes');
  assert.equal(typeOf('puffer'), 'outerwear');
});

test('every kind has a label and a drawing', () => {
  for (const t of TYPES) for (const k of t.kinds) {
    assert.ok(KIND_LABELS[k], k);
    assert.ok(ICON_KINDS.includes(k), `no icon for ${k}`);
    assert.match(iconSVG(k, '#f0a3b6'), /^<svg[\s\S]*<\/svg>$/);
  }
  assert.deepEqual(suggestedWeather('puffer'), ['winter']);
});

test('icons are tinted: dark clothes get light detail lines', () => {
  const pink = iconColours('#f0a3b6');
  assert.equal(pink.fill, '#f0a3b6');
  assert.notEqual(pink.detail, pink.line); // detail lines are softer than the outline
  const black = iconColours('#232023');
  const lum = (h) => parseInt(h.slice(1, 3), 16) + parseInt(h.slice(3, 5), 16) + parseInt(h.slice(5, 7), 16);
  assert.ok(lum(black.detail) > lum(black.fill), 'dark clothes get lighter detail lines');
  assert.ok(iconSVG('dress', 'red').includes(PALETTE.find((p) => p.id === 'red').hex), 'palette ids work as colours');
});

test('colour names', () => {
  assert.equal(nearestColour('#ff0000').id, 'red');
  assert.equal(nearestColour('#f6b4c4').id, 'pink');
  assert.equal(nearestColour('#1a1a1a').id, 'black');
  assert.equal(nearestColour('#5a7aa5').id, 'denim');
  assert.equal(guessColour('Hot pink hoodie'), 'hotpink');
  assert.equal(guessColour('baby blue top'), 'lightblue');
  assert.equal(guessColour('jeans'), 'denim');
  assert.equal(guessColour('cardigan'), null);
  assert.ok(isNeutral('#d6bf9f'));
  assert.ok(!isNeutral('#c7323d'));
  assert.equal(rgbToHex(hexToRgb('#abcdef')), '#abcdef');
});

test('harmony: neutrals go with all, a quarter-turn of strong colours clashes', () => {
  const red = '#c7323d', green = '#4c8a4c', pink = '#f0a3b6', beige = '#d6bf9f', orange = '#e5823b', blue = '#3d68c0', burgundy = '#7a2034';
  assert.ok(harmony(red, beige) >= 0.9);
  assert.ok(harmony(pink, burgundy) >= 0.8, 'same family');
  assert.ok(harmony(blue, orange) >= 0.7, 'complementary');
  assert.ok(harmony(green, orange) < 0.5, 'clash');
  assert.ok(outfitHarmony([pink, beige, '#f8f6f1']) > outfitHarmony([green, orange, blue]));
});

function picture(w, h, bg, fg, box) {
  const data = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const inside = x >= box[0] && x < box[2] && y >= box[1] && y < box[3];
    const c = inside ? fg : bg;
    const o = (y * w + x) * 4;
    data[o] = c[0]; data[o + 1] = c[1]; data[o + 2] = c[2]; data[o + 3] = 255;
  }
  return data;
}

test('colours read off a photo skip the background', () => {
  const img = picture(60, 60, [245, 240, 232], [200, 40, 60], [15, 15, 45, 45]);
  const found = extractColours(img, 60, 60);
  assert.equal(found[0].id, 'red');
  assert.ok(!found.some((c) => c.id === 'white' || c.id === 'cream'));
});

test('two-colour clothing gives both colours, biggest first', () => {
  const img = picture(60, 60, [250, 250, 250], [240, 163, 182], [10, 10, 50, 50]);
  for (let y = 32; y < 50; y++) for (let x = 10; x < 50; x++) { const o = (y * 60 + x) * 4; img[o] = 38; img[o + 1] = 50; img[o + 2] = 77; }
  const ids = extractColours(img, 60, 60).map((c) => c.id);
  assert.deepEqual(ids.slice(0, 2).sort(), ['navy', 'pink'].sort());
});
