// The outfit generator. An outfit is { pieces: { slot: itemId } } with slots
// outer, top, bottom, dress, shoes, bag, accessory (a dress replaces top + bottom).
//
// It works in two steps, so it never shows a wrong combination:
//   1. Must-haves (rules.js): one top + one bottom, or one dress; shoes; a layer when it's cold or wet,
//      none in the heat; and no pair that a rule says never goes (your pairs, your rules, the built-in ones).
//      An outfit is built piece by piece, each new piece only from those that go with what's already chosen.
//      With an occasion picked (Party, Work, Gym…), only pieces for that occasion are candidates at all
//      (catalog.js forOccasion: your tags, or the guess from the name and kind). It's a filter, not a nudge.
//   2. Scoring, among the outfits that pass: weather, vibe, colour, what you wore lately, favourites,
//      your "goes with" pairs and what the app learned from Wear this / Another.
// If the closet can't make a complete outfit, the result says what's missing instead of faking it.
import { outfitHarmony, harmony, isNeutral } from './colour.js?v=202612260818';
import { pairStyle, forOccasion, occasionsGuessed, isOccasion, occasionLabel } from './catalog.js?v=202612260818';
import { available, lastWorn, daysBetween, pairKey, todayISO } from './model.js?v=202612260818';
import { pairVerdict, needsLayer, noLayer, formalityOf, overlaps, VIBE_LEVEL, LEVELS, slotOf as ruleSlotOf } from './rules.js?v=202612260818';

export const SLOTS = ['outer', 'top', 'bottom', 'dress', 'shoes', 'bag', 'accessory'];
export const SLOT_LABEL = { outer: 'Layer', top: 'Top', bottom: 'Bottom', dress: 'Dress', shoes: 'Shoes', bag: 'Bag', accessory: 'Extra' };
export const slotOf = ruleSlotOf;
export const rulesOf = (state) => ({ list: state.rules || [], off: state.settings?.builtinOff || [] });

// Small seeded random numbers, so tests (and "shuffle" with a seed) repeat.
export function rng(seed = Date.now()) {
  let a = seed >>> 0 || 1;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Does an item suit the weather? Untagged items suit any weather.
export function weatherFit(item, weather) {
  if (!weather) return 1;
  const seasons = item.weather.filter((t) => t !== 'rainy');
  let fit = 1;
  if (seasons.length) fit = seasons.some((s) => weather.seasons.includes(s)) ? 1.15 : 0;
  if (weather.rain && item.weather.includes('rainy')) fit = Math.max(fit, 0.6) * 1.2;
  // Hot days: no heavy layers even if untagged; cold days: no sandals or tanks.
  if (weather.bucket === 'hot' && ['puffer', 'coat', 'sweater', 'hoodie', 'sweatpants', 'boots', 'beanie', 'scarf'].includes(item.kind)) fit = Math.min(fit, 0.05);
  if (weather.bucket === 'hot' && item.kind === 'longsleeve' && !seasons.includes('summer')) fit = Math.min(fit, 0.3); // too warm, unless you tagged it for summer
  if (weather.bucket === 'cold' && ['sandals', 'tank', 'shorts', 'sunglasses', 'hat'].includes(item.kind) && !seasons.length) fit = Math.min(fit, 0.1);
  // Cold days: a warm coat or puffer before a light jacket or blazer (unless you tagged it for winter).
  if (weather.bucket === 'cold' && ['jacket', 'blazer'].includes(item.kind) && !seasons.includes('winter')) fit = Math.min(fit, 0.6);
  // Rain: boots or sneakers before ballet flats, sandals or heels (unless you tagged them for rain).
  if (weather.rain && ['flats', 'sandals', 'heels'].includes(item.kind) && !item.weather.includes('rainy')) fit = Math.min(fit, 0.35);
  return fit;
}

// With an occasion or style picked: 0 for a piece that isn't for it (it never gets in), a little more for
// one you tagged yourself than for one the app guessed.
export function moodFit(item, mood) {
  if (!mood) return 1;
  if (!forOccasion(item, mood)) return 0;
  const yours = isOccasion(mood) ? !occasionsGuessed(item) : (item.moods || []).includes(mood) || (item.tags || []).includes(mood);
  return yours ? 1.15 : 1;
}

// A vibe also asks for a level of dressed-up (work: smart, lounge: lounge); pieces that can't reach it come up less.
export function vibeFit(item, mood) {
  const want = VIBE_LEVEL[mood];
  if (!want) return 1;
  return overlaps(formalityOf(item), want) ? 1.1 : 0.5;
}

export function recentFit(item, worn, today) {
  const last = worn.get(item.id);
  if (!last) return 1;
  const d = daysBetween(last, today);
  if (d <= 0) return 0.15;
  if (d <= 2) return 0.35;
  if (d <= 5) return 0.65;
  if (d <= 9) return 0.85;
  return 1;
}

// Score of one item on its own, 0..~2.
export function itemScore(item, ctx) {
  return weatherFit(item, ctx.weather) * moodFit(item, ctx.mood) * vibeFit(item, ctx.mood) * recentFit(item, ctx.worn, ctx.today) * (item.favourite ? 1.15 : 1);
}

// What the app learned about a pair (Wear this, Another), as a factor 0.35..1.8.
const learnedFit = (a, b, ratings) => Math.max(0.35, Math.min(1.8, 1 + (ratings?.[pairKey(a.id, b.id)] || 0) * 0.12));

function ratingFit(ids, ratings) {
  let sum = 0;
  for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) sum += ratings[pairKey(ids[i], ids[j])] || 0;
  return Math.max(0.4, Math.min(1.6, 1 + sum * 0.06));
}

// Do the kinds look right together (sweatpants + hoodie yes, sweatpants + heels no)? 0.4..1.4.
export function styleFit(items) {
  let f = 1;
  for (let i = 0; i < items.length; i++) for (let j = i + 1; j < items.length; j++) f *= pairStyle(items[i].kind, items[j].kind);
  return Math.max(0.4, Math.min(1.4, f));
}

// Can two items be worn in one outfit at all? (Not two of the same slot; a dress takes the top's and bottom's place.)
export function canPair(a, b) {
  const sa = slotOf(a), sb = slotOf(b);
  if (a.id === b.id || sa === sb) return false;
  if ((sa === 'dress' && (sb === 'top' || sb === 'bottom')) || (sb === 'dress' && (sa === 'top' || sa === 'bottom'))) return false;
  return true;
}

// How well one item goes with another, by the same rules as the generator: the pair rules first
// (0 when a rule says never), then colour harmony, kind style, your pairs and what was learned.
// ~0.6 and up reads as "goes".
export function goesWith(a, b, ratings = {}, rules = {}) {
  if (!canPair(a, b)) return 0;
  const v = pairVerdict(a, b, rules);
  if (v.verdict === 'never') return 0;
  const r = Math.max(0.6, Math.min(1.4, 1 + (ratings[pairKey(a.id, b.id)] || 0) * 0.08));
  // Two neutrals (grey on grey) is a look on its own here, as good as a neutral with a colour.
  const h = isNeutral(a.colour) && isNeutral(b.colour) ? 0.95 : harmony(a.colour, b.colour);
  const mine = v.verdict === 'goes' ? (v.by === 'you' ? 1.6 : 1.3) : 1;
  return h * pairStyle(a.kind, b.kind) * r * mine;
}

// The pair rules over a whole outfit: 0 if any pair may never go together, more for your "goes with" pairs.
function pairsFit(items, rules) {
  let f = 1;
  for (let i = 0; i < items.length; i++)
    for (let j = i + 1; j < items.length; j++) {
      const v = pairVerdict(items[i], items[j], rules);
      if (v.verdict === 'never') return 0;
      if (v.verdict === 'goes') f *= v.by === 'you' ? 1.35 : 1.15;
    }
  return Math.min(f, 2);
}

// The whole outfit's score (higher is better).
export function outfitScore(pieces, byId, ctx) {
  const items = Object.values(pieces).map((id) => byId.get(id)).filter(Boolean);
  if (!items.length) return 0;
  const own = items.reduce((p, it) => p * Math.max(0.01, itemScore(it, ctx)), 1) ** (1 / items.length);
  const colours = outfitHarmony(items.map((it) => it.colour));
  const pairs = Math.max(0.02, pairsFit(items, ctx.rules)); // a broken rule sinks the score (generate never returns one)
  return own * colours ** 1.5 * styleFit(items) * ratingFit(items.map((i) => i.id), ctx.ratings || {}) * pairs;
}

export function makeContext(state, { weather = null, mood = null, today = todayISO(), seed } = {}) {
  return { weather, mood, today, worn: lastWorn(state, today), ratings: state.ratings || {}, rules: rulesOf(state), random: rng(seed ?? Date.now()) };
}

// Best first, and always in the same order: score, then name (so equal pieces don't swap places).
const byFit = (a, b) => b.s - a.s || a.it.name.localeCompare(b.it.name) || (a.it.id < b.it.id ? -1 : 1);

// Candidates for each slot, best first. With an occasion picked, only pieces for it (a hard filter).
// Items that don't suit the weather at all are left out (unless nothing else is there, so you always
// get something; those are marked `poor`). `have` says which slots the closet could fill at all.
function candidates(state, ctx) {
  const by = Object.fromEntries(SLOTS.map((s) => [s, []]));
  const have = Object.fromEntries(SLOTS.map((s) => [s, false]));
  for (const it of state.items) {
    if (!available(it)) continue;
    const slot = slotOf(it);
    have[slot] = true;
    if (ctx.mood && !forOccasion(it, ctx.mood)) continue;
    by[slot]?.push({ it, s: itemScore(it, ctx) });
  }
  for (const s of SLOTS) {
    const good = by[s].filter((c) => c.s >= 0.12);
    by[s] = (good.length ? good : by[s].map((c) => ({ ...c, poor: true }))).sort(byFit);
  }
  by.have = have;
  return by;
}

// How much a candidate wants to join the pieces already chosen: 0 if a rule forbids any pair.
function joinWeight(c, chosen, ctx) {
  let w = Math.max(0.01, c.s) ** 2;
  for (const x of chosen) {
    if (!canPair(c.it, x)) return 0;
    const v = pairVerdict(c.it, x, ctx.rules);
    if (v.verdict === 'never') return 0;
    if (v.verdict === 'goes') w *= v.by === 'you' ? 2.5 : 1.6;
    w *= pairStyle(c.it.kind, x.kind) * learnedFit(c.it, x, ctx.ratings);
    w *= isNeutral(c.it.colour) && isNeutral(x.colour) ? 0.95 : Math.max(0.2, harmony(c.it.colour, x.colour));
  }
  return w;
}

function pickWeighted(list, chosen, ctx, exclude = null) {
  const pool = [];
  let total = 0;
  for (const c of list) {
    if (exclude && c.it.id === exclude) continue;
    const w = joinWeight(c, chosen, ctx);
    if (w > 0) { pool.push({ c, w }); total += w; }
  }
  if (!pool.length) return null;
  let r = ctx.random() * total;
  for (const p of pool) {
    r -= p.w;
    if (r <= 0) return p.c.it;
  }
  return pool[pool.length - 1].c.it;
}

const anyFits = (list, chosen, ctx) => list.some((c) => joinWeight(c, chosen, ctx) > 0);

// One attempt: locked pieces first, then the base (dress, or top + bottom), shoes, a layer, a bag, an extra.
function build(cand, ctx, locked) {
  const random = ctx.random;
  const pieces = {};
  const chosen = [];
  const missing = [];
  for (const [slot, it] of Object.entries(locked)) { pieces[slot] = it.id; chosen.push(it); }
  // 'none': you own nothing for this slot · 'occasion': nothing for this slot is for the occasion picked
  // · 'clash': there is, but none of it goes with the pieces already chosen.
  const take = (slot, required) => {
    if (pieces[slot]) return;
    const it = pickWeighted(cand[slot], chosen, ctx);
    if (it) { pieces[slot] = it.id; chosen.push(it); }
    else if (required) missing.push({ slot, why: cand[slot].length ? 'clash' : cand.have[slot] && ctx.mood ? 'occasion' : 'none' });
  };
  // Dress or separates: whichever the locked pieces allow; otherwise by how many of each you have.
  let dress;
  if (locked.dress) dress = true;
  else if (locked.top || locked.bottom) dress = false;
  else {
    const okDress = anyFits(cand.dress, chosen, ctx);
    const okSep = anyFits(cand.top, chosen, ctx) && anyFits(cand.bottom, chosen, ctx);
    if (okDress && okSep) dress = random() < cand.dress.length / (cand.dress.length + Math.min(cand.top.length, cand.bottom.length) + 1) + 0.1;
    else if (okDress || okSep) dress = okDress;
    else dress = cand.dress.length > 0 && !(cand.top.length && cand.bottom.length);
    // Nothing for this occasion either way: ask for what you'd more likely tag (separates if you own them).
    if (!cand.dress.length && !cand.top.length && !cand.bottom.length) dress = cand.have.dress && !(cand.have.top && cand.have.bottom);
  }
  if (dress) take('dress', true);
  else if (random() < 0.5) { take('top', true); take('bottom', true); }
  else { take('bottom', true); take('top', true); }
  take('shoes', cand.have.shoes && ctx.mood !== 'lounge'); // at home, shoes are a maybe
  const b = ctx.weather?.bucket;
  const maybeLayer = b === 'mild' || (b === 'warm' && ctx.weather?.rain) || !ctx.weather;
  if (locked.outer) { /* kept */ }
  else if (needsLayer(ctx.weather)) take('outer', cand.have.outer && ctx.mood !== 'lounge'); // nor a coat
  else if (!noLayer(ctx.weather) && maybeLayer && cand.outer.length && random() < 0.5) take('outer', false);
  if (cand.bag.length && random() < 0.75) take('bag', false);
  if (cand.accessory.length && random() < 0.5) take('accessory', false);
  return { pieces, missing };
}

// Make an outfit. `locks` keeps chosen pieces ({ slot: itemId }); `anchor` is one piece to build around
// ("Start from one piece"). → { pieces, score, why, missing: [{ slot, why: 'none' | 'clash' }], anchor } or null.
export function generate(state, ctx, { locks = {}, anchor = null, tries = 140 } = {}) {
  const byId = new Map(state.items.map((i) => [i.id, i]));
  const cand = candidates(state, ctx);
  const locked = {};
  for (const [slot, id] of Object.entries(locks)) if (byId.has(id) && slotOf(byId.get(id)) === slot) locked[slot] = byId.get(id);
  const a = anchor && byId.get(anchor);
  if (a) locked[slotOf(a)] = a;
  if (!Object.keys(locked).length && !SLOTS.some((s) => cand.have[s])) return null;
  let best = null;
  for (let t = 0; t < tries; t++) {
    const { pieces, missing } = build(cand, ctx, locked);
    if (!Object.keys(pieces).length) {
      // Nothing at all for this occasion: say what's missing instead of showing something else.
      if (!best && missing.length) best = { pieces, missing, rank: [-missing.length, 0] };
      continue;
    }
    // A little randomness so the same closet doesn't always give the same answer; complete outfits always win.
    const score = outfitScore(pieces, byId, ctx) * (0.85 + ctx.random() * 0.3);
    const rank = [-missing.length, score];
    if (!best || rank[0] > best.rank[0] || (rank[0] === best.rank[0] && rank[1] > best.rank[1])) best = { pieces, missing, rank };
  }
  if (!best) return null;
  return { pieces: best.pieces, score: outfitScore(best.pieces, byId, ctx), why: explain(best.pieces, byId, ctx, { anchor: a?.id }), missing: best.missing, anchor: a?.id || null };
}

// A few different outfits at once (Today's "3 choices"): no two share their main pieces.
export function choices(state, ctx, n = 3, opts = {}) {
  const out = [];
  const seen = new Set();
  for (let i = 0; i < n * 4 && out.length < n; i++) {
    const o = generate(state, ctx, { tries: 70, ...opts });
    if (!o) break;
    const key = ['dress', 'top', 'bottom'].map((s) => o.pieces[s] || '').join('|');
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(o);
  }
  return out;
}

// Swap one piece for another that goes with the rest (by the same rules). The same outfit back if nothing else fits.
export function reshuffle(state, ctx, outfit, slot) {
  const byId = new Map(state.items.map((i) => [i.id, i]));
  const list = candidates(state, ctx)[slot] || [];
  const current = outfit.pieces[slot];
  const rest = Object.entries(outfit.pieces).filter(([s]) => s !== slot).map(([, id]) => byId.get(id)).filter(Boolean);
  const scored = [];
  let total = 0;
  for (const c of list) {
    if (c.it.id === current || joinWeight(c, rest, ctx) <= 0) continue;
    const s = Math.max(0.01, outfitScore({ ...outfit.pieces, [slot]: c.it.id }, byId, ctx)) ** 2;
    scored.push({ it: c.it, s });
    total += s;
  }
  if (!scored.length) return outfit;
  let r = ctx.random() * total;
  let next = scored[scored.length - 1].it;
  for (const c of scored) { r -= c.s; if (r <= 0) { next = c.it; break; } }
  const pieces = { ...outfit.pieces, [slot]: next.id };
  return { ...outfit, pieces, score: outfitScore(pieces, byId, ctx), why: explain(pieces, byId, ctx, { anchor: outfit.anchor }) };
}

// Every piece that could take this slot instead, best fit first (a stable order: the same closet gives the
// same list): only pieces for the occasion, that go with the rest by the rules. → [{ item, score, yours }]
export function swapOptions(state, ctx, outfit, slot) {
  const byId = new Map(state.items.map((i) => [i.id, i]));
  const rest = Object.entries(outfit.pieces).filter(([s]) => s !== slot).map(([, id]) => byId.get(id)).filter(Boolean);
  const out = [];
  for (const c of candidates(state, ctx)[slot] || []) {
    if (c.it.id === outfit.pieces[slot] || joinWeight(c, rest, ctx) <= 0) continue;
    out.push({ it: c.it, s: outfitScore({ ...outfit.pieces, [slot]: c.it.id }, byId, ctx) });
  }
  return out.sort(byFit).map(({ it, s }) => ({ item: it, score: s, yours: !ctx.mood || !occasionsGuessed(it) }));
}

// Put one chosen piece in a slot (from swapOptions).
export function swapTo(state, ctx, outfit, slot, id) {
  const byId = new Map(state.items.map((i) => [i.id, i]));
  const pieces = { ...outfit.pieces, [slot]: id };
  return { ...outfit, pieces, score: outfitScore(pieces, byId, ctx), why: explain(pieces, byId, ctx, { anchor: outfit.anchor }) };
}

// ---------- "Why this": one short line under the outfit ----------
const lower = (s) => String(s || '').trim().replace(/^./, (c) => c.toLowerCase());
const yourName = (it) => `your ${lower(it.name)}`;
export const FOR = { casual: 'a casual day', work: 'work', date: 'a date night', party: 'a party', sporty: 'the gym', lounge: 'lounging' };

export function explain(pieces, byId, ctx, { anchor = null } = {}) {
  const items = Object.entries(pieces).map(([slot, id]) => ({ slot, it: byId.get(id) })).filter((x) => x.it);
  const of = (slot) => items.find((x) => x.slot === slot)?.it;
  const its = items.map((x) => x.it);
  const bits = [];
  const a = anchor && byId.get(anchor);
  // The occasion first: every piece here is for it (that's the filter), so it can say so plainly.
  if (ctx.mood && its.length) bits.push(isOccasion(ctx.mood) ? `every piece is one for ${FOR[ctx.mood]}` : `every piece is ${occasionLabel(ctx.mood).toLowerCase()}`);
  if (a) bits.push(`built around ${yourName(a)}`);
  const w = ctx.weather;
  if (w) {
    const outer = of('outer');
    const rainy = w.rain && its.find((i) => i.weather.includes('rainy'));
    if (w.bucket === 'cold') bits.push(outer ? `cold out, so ${yourName(outer)} on top` : 'warm pieces for the cold');
    else if (w.bucket === 'hot') bits.push('light pieces for the heat');
    else if (w.bucket === 'mild') bits.push(outer ? `${yourName(outer)} for the cool air` : 'just right for a mild day');
    else bits.push('easy for a warm day');
    if (rainy && rainy !== outer) bits.push(`${yourName(rainy)} for the rain`);
  }
  // Your own pairs, then what you've worn together before.
  let pairNote = '';
  for (let i = 0; i < its.length && !pairNote; i++)
    for (let j = i + 1; j < its.length && !pairNote; j++) {
      const v = pairVerdict(its[i], its[j], ctx.rules);
      if (v.verdict === 'goes' && v.by === 'you') pairNote = `you said the ${lower(its[i].name)} goes with the ${lower(its[j].name)}`;
      else if ((ctx.ratings?.[pairKey(its[i].id, its[j].id)] || 0) >= 2) pairNote = `you liked the ${lower(its[i].name)} with the ${lower(its[j].name)} before`;
    }
  if (pairNote) bits.push(pairNote);
  else {
    const h = outfitHarmony(its.map((i) => i.colour));
    if (h >= 0.85) bits.push('the colours go softly together');
    else if (h >= 0.7) bits.push('a nice pop of colour');
  }
  if (bits.length < 3 && its.length && its.every((i) => !ctx.worn.has(i.id) || daysBetween(ctx.worn.get(i.id), ctx.today) > 5)) bits.push('nothing you wore this week');
  if (!bits.length) return '';
  const s = bits.slice(0, 3).join('; ');
  return s[0].toUpperCase() + s.slice(1) + '.';
}

// The level of dressed-up an outfit sits at ("smart casual"), from its pieces' ranges.
export function outfitLevel(items) {
  let lo = 0, hi = 3;
  for (const it of items) { const [a, b] = formalityOf(it); lo = Math.max(lo, a); hi = Math.min(hi, b); }
  if (lo > hi) return '';
  return lo === hi ? LEVELS[lo] : `${LEVELS[lo]} to ${LEVELS[hi]}`;
}

// What to say when the closet can't finish an outfit (empty when it's complete).
export function missingLine(missing, ctx) {
  if (!missing?.length) return '';
  const one = { top: 'a top', bottom: 'a bottom', dress: 'a dress', shoes: 'shoes', outer: 'a coat or jacket' };
  const many = { top: 'tops', bottom: 'bottoms', dress: 'dresses', shoes: 'shoes', outer: 'coats or jackets' };
  const none = missing.filter((m) => m.why === 'none').map((m) => one[m.slot]);
  const clash = missing.filter((m) => m.why === 'clash').map((m) => many[m.slot]);
  const occ = missing.filter((m) => m.why === 'occasion').map((m) => many[m.slot]);
  const parts = [];
  if (occ.length) parts.push(`None of your ${occ.join(' or ')} are for ${FOR[ctx?.mood] || occasionLabel(ctx?.mood).toLowerCase()} yet.`);
  if (none.length) parts.push(`Add ${none.join(' and ')} to finish this look${missing.some((m) => m.slot === 'outer' && m.why === 'none') && needsLayer(ctx?.weather) ? ' (it’s cold out)' : ''}.`);
  if (clash.length) parts.push(`None of your ${clash.join(' or ')} go with these pieces by your rules.`);
  return parts.join(' ');
}
