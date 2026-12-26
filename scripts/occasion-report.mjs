// For each occasion: 200 outfits from the test closet (test/fixtures/closet.js), and every piece in them
// that isn't for that occasion. Usage: node scripts/occasion-report.mjs
import { occasionCloset, TODAY } from '../test/fixtures/closet.js';
import { generate, makeContext } from '../src/outfit.js';
import { MOOD_TAGS } from '../src/catalog.js';
import * as C from '../src/catalog.js';

const state = occasionCloset();
const byId = new Map(state.items.map((i) => [i.id, i]));
const forIt = C.forOccasion || ((it, id) => it.moods.includes(id)); // before the fix: only a hand tag says so
const weather = { bucket: 'mild', rain: false, seasons: ['spring', 'autumn'] };
let bad = 0;
for (const m of MOOD_TAGS) {
  const off = new Map();
  let made = 0;
  for (let seed = 1; seed <= 200; seed++) {
    const o = generate(state, makeContext(state, { weather, mood: m.id, today: TODAY, seed }));
    if (!o) continue;
    made++;
    for (const id of Object.values(o.pieces)) {
      const it = byId.get(id);
      if (!forIt(it, m.id)) off.set(it.name, (off.get(it.name) || 0) + 1);
    }
  }
  const n = [...off.values()].reduce((a, b) => a + b, 0);
  bad += n;
  const top = [...off].sort((a, b) => b[1] - a[1]).slice(0, 6).map(([k, v]) => `${k} ×${v}`).join(', ');
  console.log(`${m.label.padEnd(11)} ${made} outfits, ${n} off-occasion pieces${top ? `: ${top}` : ''}`);
}
process.exitCode = bad ? 1 : 0;
