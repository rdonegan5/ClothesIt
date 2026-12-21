import { test } from 'node:test';
import assert from 'node:assert/strict';
import { guessPattern } from '../src/catalog.js';
import { guessColours, paletteById } from '../src/colour.js';
import { iconSVG, ICON_KINDS, PATTERNS } from '../src/icons.js';
import { emptyState, itemFromName, addItem, addWish, normalise } from '../src/model.js';
import { searchQuery, searchURL, parseResults, creditFor, searchesLeft, countSearch, DAILY_LIMIT } from '../src/openverse.js';

test('patterns and colours are read from typed names', () => {
  assert.equal(guessPattern('Navy striped shirt'), 'stripes');
  assert.equal(guessPattern('red floral dress'), 'floral');
  assert.equal(guessPattern('tartan skirt'), 'plaid');
  assert.equal(guessPattern('polka dot blouse'), 'dots');
  assert.equal(guessPattern('cable knit sweater'), 'knit');
  assert.equal(guessPattern('blue jeans'), 'denim');
  assert.equal(guessPattern('pink cardigan'), null);
  assert.deepEqual(guessColours('white and navy striped tee').slice(0, 2), ['white', 'navy']);
  assert.deepEqual(guessColours('hot pink top'), ['hotpink']);
});

test('a typed striped item gets the pattern and its second colour', () => {
  const s = emptyState();
  const it = addItem(s, itemFromName('cream and navy striped tee'));
  assert.equal(it.pattern, 'stripes');
  assert.equal(it.colour2, paletteById('navy').hex);
  const plain = addItem(s, itemFromName('pink cardigan'));
  assert.equal(plain.pattern, 'plain');
  assert.equal(plain.colour2, null);
  const w = addWish(s, { name: 'Floral midi dress' });
  assert.equal(w.pattern, 'floral');
});

test('old saves and bad values are cleaned', () => {
  const s = normalise({ items: [{ id: 'a', name: 'x', kind: 'tshirt', pattern: 'sparkles', colour2: 'red', credit: { text: 'by A', url: 'javascript:alert(1)' } }, { id: 'b', name: 'y', kind: 'tshirt' }] });
  assert.equal(s.items[0].pattern, 'plain');
  assert.equal(s.items[0].colour2, null);
  assert.deepEqual(s.items[0].credit, { text: 'by A', url: '' });
  assert.equal(s.items[1].credit, null);
});

test('every drawing renders with every pattern, with ids unique per drawing', () => {
  for (const kind of ICON_KINDS) {
    for (const p of PATTERNS) {
      const svg = iconSVG(kind, '#e8b4c0', { pattern: p.id });
      assert.match(svg, /^<svg[\s\S]*<\/svg>$/);
      assert.ok(!/undefined|NaN/.test(svg), `${kind}/${p.id}`);
    }
  }
  const ids = (svg) => [...svg.matchAll(/id="([^"]+)"/g)].map((m) => m[1]);
  const a = ids(iconSVG('dress', '#e8b4c0', { pattern: 'floral' }));
  const b = ids(iconSVG('dress', '#e8b4c0', { pattern: 'floral' }));
  assert.ok(a.length > 0);
  assert.equal(a.filter((x) => b.includes(x)).length, 0);
});

test('Openverse: query, URL, results, credit and the daily count', () => {
  assert.equal(searchQuery('Pink cardigan', 'Cardigan'), 'Pink cardigan');
  assert.equal(searchQuery('Old favourite', 'Jeans'), 'Old favourite jeans');
  assert.equal(searchQuery('', 'Boots'), 'boots');
  const u = new URL(searchURL('pink cardigan'));
  assert.equal(u.origin, 'https://api.openverse.org');
  assert.equal(u.searchParams.get('q'), 'pink cardigan');
  assert.equal(u.searchParams.get('mature'), 'false');
  assert.equal(u.searchParams.get('license_type'), 'modification');
  const res = parseResults({
    results: [
      { id: 'abc-123', title: 'Cardigan', creator: 'Ann', license: 'by', license_version: '2.0', foreign_landing_url: 'https://flickr.com/x', attribution: '"Cardigan" by Ann is licensed under CC BY 2.0.' },
      { id: '../evil', title: 'bad' },
      { id: 'def', title: 'No credit', license: 'cc0', foreign_landing_url: 'http://insecure' },
    ],
  });
  assert.equal(res.length, 2);
  assert.equal(res[0].thumb, 'https://api.openverse.org/v1/images/abc-123/thumb/');
  assert.deepEqual(creditFor(res[0]), { text: 'Cardigan, by Ann · CC BY 2.0', url: 'https://flickr.com/x' });
  assert.equal(res[1].landing, '');
  assert.match(res[1].attribution, /No credit/);
  assert.deepEqual(parseResults(null), []);
  let c = null;
  assert.equal(searchesLeft(c, '2026-12-21'), DAILY_LIMIT);
  c = countSearch(c, '2026-12-21');
  c = countSearch(c, '2026-12-21');
  assert.equal(searchesLeft(c, '2026-12-21'), DAILY_LIMIT - 2);
  assert.equal(searchesLeft(c, '2026-12-22'), DAILY_LIMIT);
  assert.deepEqual(countSearch(c, '2026-12-22'), { day: '2026-12-22', count: 1 });
});
