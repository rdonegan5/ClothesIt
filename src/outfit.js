// The outfit generator. An outfit is { pieces: { slot: itemId } } with slots
// outer, top, bottom, dress, shoes, bag, accessory (a dress replaces top + bottom).
// Each piece is scored on its own (weather, mood, recently worn, favourite), the whole on colour
// harmony and swipe ratings; the generator tries many combinations and keeps a good one at random.
import { outfitHarmony, harmony, isNeutral } from './colour.js?v=202612220658';
import { pairStyle, KIND_MOODS } from './catalog.js?v=202612220658';
import { available, lastWorn, daysBetween, pairKey, todayISO } from './model.js?v=202612220658';

export const SLOTS = ['outer', 'top', 'bottom', 'dress', 'shoes', 'bag', 'accessory'];
export const SLOT_LABEL = { outer: 'Layer', top: 'Top', bottom: 'Bottom', dress: 'Dress', shoes: 'Shoes', bag: 'Bag', accessory: 'Extra' };
export const slotOf = (item) => (item.type === 'outerwear' ? 'outer' : item.type);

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
  return fit;
}

export function moodFit(item, mood) {
  if (!mood) return 1;
  if (item.moods.includes(mood) || item.tags.includes(mood)) return 1.4;
  if (item.moods.length) return 0.45;
  // Untagged: what its kind implies (sweatpants are cozy/lounge, not a date-night piece).
  const implied = KIND_MOODS[item.kind];
  if (implied) return implied.includes(mood) ? 1.25 : ['work', 'date', 'party', 'chic'].includes(mood) ? 0.5 : 0.8;
  return 0.8;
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
  return weatherFit(item, ctx.weather) * moodFit(item, ctx.mood) * recentFit(item, ctx.worn, ctx.today) * (item.favourite ? 1.15 : 1);
}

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

// Can two items be worn in one outfit? (Not two of the same slot; a dress takes the top's and bottom's place.)
export function canPair(a, b) {
  const sa = slotOf(a), sb = slotOf(b);
  if (a.id === b.id || sa === sb) return false;
  if ((sa === 'dress' && (sb === 'top' || sb === 'bottom')) || (sb === 'dress' && (sa === 'top' || sa === 'bottom'))) return false;
  return true;
}

// How well one item goes with another, by the same rules as the generator: colour harmony, kind style,
// and your swipe ratings for the pair. 0 when they can't be worn together. ~0.6 and up reads as "goes".
export function goesWith(a, b, ratings = {}) {
  if (!canPair(a, b)) return 0;
  const r = Math.max(0.6, Math.min(1.4, 1 + (ratings[pairKey(a.id, b.id)] || 0) * 0.08));
  // Two neutrals (grey on grey) is a look on its own here, as good as a neutral with a colour.
  const h = isNeutral(a.colour) && isNeutral(b.colour) ? 0.95 : harmony(a.colour, b.colour);
  return h * pairStyle(a.kind, b.kind) * r;
}

// The whole outfit's score (higher is better).
export function outfitScore(pieces, byId, ctx) {
  const items = Object.values(pieces).map((id) => byId.get(id)).filter(Boolean);
  if (!items.length) return 0;
  const own = items.reduce((p, it) => p * Math.max(0.01, itemScore(it, ctx)), 1) ** (1 / items.length);
  const colours = outfitHarmony(items.map((it) => it.colour));
  return own * colours ** 1.5 * styleFit(items) * ratingFit(items.map((i) => i.id), ctx.ratings || {});
}

export function makeContext(state, { weather = null, mood = null, today = todayISO(), seed } = {}) {
  return { weather, mood, today, worn: lastWorn(state, today), ratings: state.ratings, random: rng(seed ?? Date.now()) };
}

// Candidates for each slot, best first. Items that don't suit the weather at all are left out
// (unless nothing else is there, so you always get something).
function candidates(state, ctx) {
  const by = Object.fromEntries(SLOTS.map((s) => [s, []]));
  for (const it of state.items) if (available(it)) by[slotOf(it)]?.push({ it, s: itemScore(it, ctx) });
  for (const s of SLOTS) {
    const good = by[s].filter((c) => c.s >= 0.12);
    by[s] = (good.length ? good : by[s]).sort((a, b) => b.s - a.s);
  }
  return by;
}

function pick(list, random, exclude) {
  const pool = exclude ? list.filter((c) => c.it.id !== exclude) : list;
  if (!pool.length) return null;
  const total = pool.reduce((a, c) => a + c.s ** 2, 0);
  let r = random() * total;
  for (const c of pool) {
    r -= c.s ** 2;
    if (r <= 0) return c.it;
  }
  return pool[pool.length - 1].it;
}

// Which slots this outfit should have.
function wantSlots(cand, ctx, locks, random) {
  const lockedDress = !!locks.dress;
  const lockedSeparates = !!(locks.top || locks.bottom);
  const canSeparates = cand.top.length && cand.bottom.length;
  const canDress = cand.dress.length > 0;
  let dress;
  if (lockedDress) dress = true;
  else if (lockedSeparates || !canDress) dress = false;
  else if (!canSeparates) dress = true;
  else dress = random() < cand.dress.length / (cand.dress.length + Math.min(cand.top.length, cand.bottom.length) + 1) + 0.1;
  const slots = dress ? ['dress'] : ['top', 'bottom'];
  const b = ctx.weather?.bucket;
  const needLayer = b === 'cold' || (b === 'mild' && ctx.weather?.rain);
  const maybeLayer = b === 'mild' || (b === 'warm' && ctx.weather?.rain) || !ctx.weather;
  if (locks.outer || (cand.outer.length && (needLayer || (maybeLayer && random() < 0.5)))) slots.unshift('outer');
  if (cand.shoes.length || locks.shoes) slots.push('shoes');
  if (locks.bag || (cand.bag.length && random() < 0.75)) slots.push('bag');
  if (locks.accessory || (cand.accessory.length && random() < 0.5)) slots.push('accessory');
  return slots;
}

// Make an outfit. `locks` keeps chosen pieces ({ slot: itemId }).
export function generate(state, ctx, { locks = {}, tries = 160 } = {}) {
  const byId = new Map(state.items.map((i) => [i.id, i]));
  const cand = candidates(state, ctx);
  let best = null;
  for (let t = 0; t < tries; t++) {
    const slots = wantSlots(cand, ctx, locks, ctx.random);
    const pieces = {};
    for (const s of slots) {
      const id = locks[s] && byId.has(locks[s]) ? locks[s] : pick(cand[s], ctx.random)?.id;
      if (id) pieces[s] = id;
    }
    if (!Object.keys(pieces).length) continue;
    // A little randomness so the same closet doesn't always give the same answer.
    const score = outfitScore(pieces, byId, ctx) * (0.85 + ctx.random() * 0.3);
    if (!best || score > best.score) best = { pieces, score };
  }
  if (!best) return null;
  return { pieces: best.pieces, score: outfitScore(best.pieces, byId, ctx), why: explain(best.pieces, byId, ctx) };
}

// Swap one piece for another that goes with the rest.
export function reshuffle(state, ctx, outfit, slot) {
  const byId = new Map(state.items.map((i) => [i.id, i]));
  const cand = candidates(state, ctx)[slot] || [];
  const current = outfit.pieces[slot];
  const scored = cand
    .filter((c) => c.it.id !== current)
    .map((c) => ({ it: c.it, s: Math.max(0.01, outfitScore({ ...outfit.pieces, [slot]: c.it.id }, byId, ctx)) }));
  const next = pick(scored, ctx.random);
  if (!next) return outfit;
  const pieces = { ...outfit.pieces, [slot]: next.id };
  return { pieces, score: outfitScore(pieces, byId, ctx), why: explain(pieces, byId, ctx) };
}

// A short reason line under the outfit.
export function explain(pieces, byId, ctx) {
  const items = Object.values(pieces).map((id) => byId.get(id)).filter(Boolean);
  const bits = [];
  const w = ctx.weather;
  if (w) {
    if (w.bucket === 'hot') bits.push('light and breezy for the heat');
    else if (w.bucket === 'warm') bits.push('easy layers for a warm day');
    else if (w.bucket === 'mild') bits.push(pieces.outer ? 'a layer for the cool air' : 'just right for a mild day');
    else bits.push('bundled up for the cold');
    if (w.rain && items.some((i) => i.weather.includes('rainy'))) bits.push('ready for rain');
  }
  const h = outfitHarmony(items.map((i) => i.colour));
  if (h >= 0.85) bits.push('colours that go softly together');
  else if (h >= 0.7) bits.push('a nice colour pop');
  if (ctx.mood && items.some((i) => i.moods.includes(ctx.mood))) bits.push(`${ctx.mood === 'date' ? 'date night' : ctx.mood} vibes`);
  if (items.every((i) => !ctx.worn.has(i.id) || daysBetween(ctx.worn.get(i.id), ctx.today) > 5)) bits.push('nothing you wore this week');
  if (!bits.length) return '';
  const s = bits.join(', ');
  return s[0].toUpperCase() + s.slice(1) + '.';
}
