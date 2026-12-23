// Example outfits from a closet, checked against the outfit rules: how many come out wrong.
// Usage: node scripts/examples.mjs [backup.json] [--old path/to/old-outfit.js] [--md out.md]
// Without a backup it uses the sample closet plus a few lounge and dressy pieces.
// --old compares with another generator module (e.g. the one from before the rules, via git show).
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import * as M from '../src/model.js';
import { manualWeather } from '../src/weather.js';
import { demoState } from '../src/demo.js';
import * as NEW from '../src/outfit.js';
import { problems, misfiled } from '../src/rules.js';
const { rulesOf } = NEW;

const args = process.argv.slice(2);
const flag = (f) => { const i = args.indexOf(f); return i >= 0 ? args.splice(i, 2)[1] : null; };
const oldPath = flag('--old');
const mdPath = flag('--md');
const file = args[0];
const T = M.todayISO();

let state;
if (file) state = M.importBackup(readFileSync(file, 'utf8')).state;
else {
  state = demoState(T);
  state.items.find((i) => i.kind === 'hoodie').laundry = false;
  for (const n of ['Grey joggers', 'Navy blazer', 'Brown loafers', 'Black leggings']) M.addItem(state, M.itemFromName(n), T);
}
const OLD = oldPath ? await import(pathToFileURL(resolve(oldPath)).href) : null;

const WEATHERS = [['hot', false], ['warm', true], ['mild', false], ['mild', true], ['cold', false], ['cold', true]];
const MOODS = [null, 'casual', 'cozy', 'work', 'date', 'lounge'];
const SEEDS = 12;
const names = (o) => Object.entries(o.pieces).map(([, id]) => M.findItem(state, id)?.name).join(' + ');
const have = {};
for (const it of state.items) if (!it.laundry) have[it.type === 'outerwear' ? 'outer' : it.type] = true;

function run(G) {
  const wrong = [];
  let total = 0;
  for (const [b, rain] of WEATHERS)
    for (const mood of MOODS)
      for (let seed = 1; seed <= SEEDS; seed++) {
        const weather = manualWeather(b, rain);
        const ctx = G.makeContext(state, { weather, mood, today: T, seed });
        const o = G.generate(state, ctx, {});
        if (!o) continue;
        total++;
        const items = Object.values(o.pieces).map((id) => M.findItem(state, id));
        const said = new Set((o.missing || []).map((m) => m.slot));
        const p = problems(items, { weather, rules: rulesOf(state), have }).filter((x) => !(x.code === 'no-shoes' && said.has('shoes')) && !(x.code === 'no-layer' && said.has('outer')));
        if (p.length) wrong.push({ when: `${b}${rain ? ', rain' : ''}${mood ? ` · ${mood}` : ''}`, outfit: names(o), why: p.map((x) => x.text).join('; ') });
      }
  return { total, wrong };
}

const lines = [];
const say = (s = '') => { lines.push(s); console.log(s); };
say(`Closet: ${state.items.length} pieces (${state.items.filter((i) => i.laundry).length} in the wash)${file ? '' : ', the sample closet plus joggers, a blazer, loafers and leggings'}`);
const mis = misfiled(state);
if (mis.length) say(`Misfiled by name: ${mis.map((m) => `${m.item.name} (filed as ${m.item.type}, reads as ${m.kind})`).join(', ')}`);
say();
for (const [label, G] of [['Before', OLD], ['After', NEW]]) {
  if (!G) continue;
  const r = run(G);
  say(`**${label}:** ${r.wrong.length} of ${r.total} outfits break a rule (${Math.round((100 * r.wrong.length) / Math.max(1, r.total))}%)`);
  const seen = new Set();
  for (const w of r.wrong) {
    if (seen.has(w.why) || seen.size >= 8) continue;
    seen.add(w.why);
    say(`- ${w.when}: ${w.outfit} → ${w.why}`);
  }
  say();
}
say('**After, one per weather (seed 1):**');
for (const [b, rain] of WEATHERS) {
  const weather = manualWeather(b, rain);
  const o = NEW.generate(state, NEW.makeContext(state, { weather, today: T, seed: 1 }));
  say(`- ${b}${rain ? ', rain' : ''}: ${names(o)}. *${o.why}*${o.missing.length ? ` (${NEW.missingLine(o.missing, { weather })})` : ''}`);
}
if (mdPath) writeFileSync(mdPath, lines.join('\n') + '\n');
