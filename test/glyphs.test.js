// The interface's own drawings (src/glyphs.js) replace emoji and text glyphs. These checks keep it that way:
// every tag, weather and vibe names a drawing that exists, every drawing renders, and no emoji creep back
// into the screens' code or data. Plus the closet tile's "worn" line.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { glyph, GLYPHS } from '../src/glyphs.js';
import { WEATHER_TAGS, MOOD_TAGS } from '../src/catalog.js';
import { describeCode, BUCKETS, BUCKET_GLYPHS, manualWeather } from '../src/weather.js';
import { wornLine } from '../src/calendar.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

test('every drawing renders in all three tones, with no broken numbers', () => {
  for (const name of GLYPHS) {
    for (const tone of ['colour', 'ink', 'outline']) {
      const svg = glyph(name, { tone, size: 24 });
      assert.match(svg, /^<svg class="g [^"]*" viewBox="0 0 24 24" width="24" height="24" aria-hidden="true"/, name);
      assert.doesNotMatch(svg, /NaN|undefined|null/, `${name} (${tone})`);
      assert.ok((svg.match(/<path /g) || []).length >= 1, name);
    }
    // Colour tone paints its own hues; ink tone only the text colour.
    assert.doesNotMatch(glyph(name, { tone: 'ink' }), /#[0-9a-f]{6}/i, `${name} ink uses only currentColor`);
  }
  assert.equal(glyph('nope'), '');
  assert.match(glyph('sun', { label: 'Sunny' }), /role="img" aria-label="Sunny"/);
});

test('every tag, vibe, weather and "how it feels" choice names a drawing that exists', () => {
  const known = new Set(GLYPHS);
  for (const t of [...WEATHER_TAGS, ...MOOD_TAGS]) assert.ok(known.has(t.glyph), `${t.id} → ${t.glyph}`);
  for (const code of [0, 1, 2, 3, 45, 48, 51, 55, 61, 65, 71, 75, 80, 82, 85, 86, 95, 99, 42]) assert.ok(known.has(describeCode(code).glyph), `code ${code}`);
  for (const b of BUCKETS) assert.ok(known.has(BUCKET_GLYPHS[b.id]), b.id);
  assert.ok(known.has(manualWeather('cold', true).glyph));
});

test('no emoji or text glyphs stand in for icons in the screens or their data', () => {
  const pictographs = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{2B00}-\u{2BFF}★✎＋↻✓⬆⬇♥♡✕✿]/u;
  for (const f of ['src/app.js', 'src/catalog.js', 'src/weather.js', 'src/glyphs.js', 'index.html']) {
    const lines = readFileSync(join(root, f), 'utf8').split(/\r?\n/);
    lines.forEach((line, i) => {
      if (/^\s*(\/\/|\*|<!--)/.test(line)) return; // comments may name them
      assert.doesNotMatch(line, pictographs, `${f}:${i + 1}`);
    });
  }
});

test('the closet tile says when a piece was last worn, short enough for three across', () => {
  const today = '2026-12-24'; // a Thursday
  assert.equal(wornLine(0, null, today), 'Not worn yet');
  assert.equal(wornLine(1, '2026-12-24', today), 'Worn today');
  assert.equal(wornLine(1, '2026-12-23', today), 'Worn on Wed');
  assert.equal(wornLine(6, '2026-12-22', today), 'Worn 6× · Tue');
  assert.equal(wornLine(3, '2026-11-02', today), 'Worn 3× · Nov 2');
  assert.equal(wornLine(2, '2026-12-24', today), 'Worn 2× · today');
  // The longest it gets is a two-digit count on a date ("Worn 12× · Sep 30"); most are 13 or fewer.
  for (const [n, d] of [[1, '2026-12-20'], [9, '2026-12-18'], [12, '2026-09-30']]) assert.ok(wornLine(n, d, today).length <= 17, wornLine(n, d, today));
  assert.ok(wornLine(9, '2026-12-18', today).length <= 13);
});
