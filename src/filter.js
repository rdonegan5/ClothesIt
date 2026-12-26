// Closet filters: a search line plus grouped choices. Pure (no browser), tested with node --test.
// Inside a group a piece needs ANY of the picks (red OR pink); across groups it needs ALL of them
// (tops AND red). Occasions are the exception: Party + Work means pieces for both, never either, and it
// uses the same test as the Today picker (forOccasion), so the closet and Today agree.
// Smart picks: not worn for a while, never worn, and "goes with" one chosen piece.
import { KIND_LABELS, guessKind, moodsOf, weatherOf, occasionsOf, forOccasion, occasionLabel } from './catalog.js?v=202612260818';
import { nearestColour, guessColours, paletteById } from './colour.js?v=202612260818';
import { lastWorn, daysBetween, todayISO } from './model.js?v=202612260818';
import { goesWith, rulesOf } from './outfit.js?v=202612260818';

export const GROUPS = ['type', 'colour', 'weather', 'mood', 'status', 'worn'];
export const STATUS = [
  { id: 'clean', label: 'Clean' },
  { id: 'laundry', label: 'In the wash' },
  { id: 'fav', label: 'Favourites' },
];
export const WORN = [
  { id: '2w', label: 'Not worn in 2 weeks', days: 14 },
  { id: '1m', label: 'Not worn in a month', days: 30 },
  { id: '3m', label: 'Not worn in 3 months', days: 90 },
  { id: 'never', label: 'Never worn' },
];
export const GOES_MIN = 0.6; // goesWith() at or above this counts as a match

export function emptyFilters() {
  return { q: '', type: [], colour: [], weather: [], mood: [], status: [], worn: [], goes: null };
}

// Make anything (a saved combo from an old version, a hand-edited backup) a valid filter object.
export function cleanFilters(f) {
  const out = emptyFilters();
  if (!f || typeof f !== 'object') return out;
  out.q = typeof f.q === 'string' ? f.q.slice(0, 80) : '';
  for (const g of GROUPS) out[g] = Array.isArray(f[g]) ? [...new Set(f[g].filter((x) => typeof x === 'string' && x))] : [];
  out.goes = typeof f.goes === 'string' && f.goes ? f.goes : null;
  return out;
}

export const activeCount = (f) => GROUPS.reduce((n, g) => n + f[g].length, 0) + (f.goes ? 1 : 0);
export const isEmpty = (f) => !f.q.trim() && !activeCount(f);

// Turn one pick on or off (returns a new object).
export function toggle(f, group, value) {
  const next = cleanFilters(f);
  if (group === 'goes') next.goes = next.goes === value ? null : value;
  else next[group] = next[group].includes(value) ? next[group].filter((v) => v !== value) : [...next[group], value];
  return next;
}

// Every palette colour an item shows: its main colour and the ones read off its photo.
export function coloursOf(item) {
  const ids = new Set([nearestColour(item.colour).id]);
  for (const c of item.colours || []) if (c.id) ids.add(c.id);
  return [...ids];
}

// Search: every word must match something about the piece (its name, kind, tags, moods, weather,
// colours), and a word can also mean a colour ("rose" is pink) or a kind ("joggers" are sweatpants).
export function matchesSearch(item, q) {
  const words = String(q || '').toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return true;
  const colours = coloursOf(item);
  const hay = [item.name, KIND_LABELS[item.kind], item.kind, ...colours.map((id) => paletteById(id)?.name || id), ...item.moods, ...item.weather, ...item.tags, ...moodsOf(item), ...occasionsOf(item).map((o) => `${o} ${occasionLabel(o)}`)].join(' ').toLowerCase();
  const whole = new Set(hay.split(/[^a-z0-9]+/));
  return words.every((w) => (w.length <= 2 ? whole.has(w) : hay.includes(w)) || guessColours(w).some((id) => colours.includes(id)) || guessKind(w) === item.kind);
}

function wornPass(item, picks, worn, today) {
  return picks.some((p) => {
    const last = worn.get(item.id);
    if (p === 'never') return !last;
    const days = WORN.find((w) => w.id === p)?.days;
    if (!days) return false;
    // Never worn counts once the piece has been in the closet that long.
    return last ? daysBetween(last, today) >= days : daysBetween(item.addedAt || today, today) >= days;
  });
}

function statusPass(item, picks) {
  return picks.some((p) => (p === 'clean' ? !item.laundry : p === 'laundry' ? item.laundry : p === 'fav' ? item.favourite : false));
}

// The pieces that pass, in closet order (or best match first when "goes with" is on).
// → { items, base } where base is the "goes with" piece (left out of the results).
export function applyFilters(state, f, today = todayISO()) {
  const worn = f.worn.length ? lastWorn(state, today) : null;
  const base = f.goes ? state.items.find((i) => i.id === f.goes) || null : null;
  const scored = [];
  const rules = base ? rulesOf(state) : null;
  for (const it of state.items) {
    if (base && it.id === base.id) continue;
    if (f.type.length && !f.type.includes(it.type)) continue;
    if (f.colour.length && !coloursOf(it).some((c) => f.colour.includes(c))) continue;
    if (f.weather.length && !weatherOf(it).some((w) => f.weather.includes(w))) continue;
    if (f.mood.length && !f.mood.every((m) => forOccasion(it, m))) continue;
    if (f.status.length && !statusPass(it, f.status)) continue;
    if (f.worn.length && !wornPass(it, f.worn, worn, today)) continue;
    if (!matchesSearch(it, f.q)) continue;
    let s = 1;
    if (base) {
      s = goesWith(base, it, state.ratings, rules);
      if (s < GOES_MIN) continue;
    }
    scored.push({ it, s });
  }
  if (base) scored.sort((a, b) => b.s - a.s);
  return { items: scored.map((x) => x.it), base };
}

// How many pieces each choice would show if it were picked now (the counts on the chips).
export function countFor(state, f, group, value, today = todayISO()) {
  const g = cleanFilters(f);
  g[group] = [value];
  return applyFilters(state, g, today).items.length;
}

// The colours worth offering: what's actually in the closet (photo colours too), most common first.
export function closetColours(items) {
  const n = new Map();
  for (const it of items) for (const id of coloursOf(it)) n.set(id, (n.get(id) || 0) + 1);
  return [...n].sort((a, b) => b[1] - a[1]).map(([id, count]) => ({ id, count, hex: paletteById(id)?.hex, name: paletteById(id)?.name || id }));
}

// The picks as removable chips: [{ group, value, label }].
export function activeChips(f, { typeLabel = (v) => v, moodLabel = (v) => v, weatherLabel = (v) => v, itemName = (v) => v } = {}) {
  const out = [];
  for (const v of f.type) out.push({ group: 'type', value: v, label: typeLabel(v) });
  for (const v of f.colour) out.push({ group: 'colour', value: v, label: paletteById(v)?.name || v });
  for (const v of f.weather) out.push({ group: 'weather', value: v, label: weatherLabel(v) });
  for (const v of f.mood) out.push({ group: 'mood', value: v, label: moodLabel(v) });
  for (const v of f.status) out.push({ group: 'status', value: v, label: STATUS.find((s) => s.id === v)?.label || v });
  for (const v of f.worn) out.push({ group: 'worn', value: v, label: WORN.find((w) => w.id === v)?.label || v });
  if (f.goes) out.push({ group: 'goes', value: f.goes, label: `Goes with ${itemName(f.goes)}` });
  return out;
}

// ---------- Saved combos ("Work week", "Cold date night") ----------
// A list of { id, name, filters }. The search line isn't saved, only the picks.

const nameKey = (s) => String(s || '').trim().toLowerCase();

export function saveCombo(list, name, f, id = Math.random().toString(36).slice(2, 10)) {
  const clean = String(name || '').trim().slice(0, 40);
  if (!clean) return list;
  const filters = { ...cleanFilters(f), q: '' };
  const same = list.find((c) => nameKey(c.name) === nameKey(clean));
  if (same) return list.map((c) => (c === same ? { ...c, name: clean, filters } : c));
  return [...list, { id, name: clean, filters }];
}

export function renameCombo(list, id, name) {
  const clean = String(name || '').trim().slice(0, 40);
  if (!clean || list.some((c) => c.id !== id && nameKey(c.name) === nameKey(clean))) return list;
  return list.map((c) => (c.id === id ? { ...c, name: clean } : c));
}

export const deleteCombo = (list, id) => list.filter((c) => c.id !== id);

// Using a combo keeps what you typed in the search box.
export function useCombo(list, id, current) {
  const c = list.find((x) => x.id === id);
  return c ? { ...cleanFilters(c.filters), q: current?.q || '' } : current;
}

// Which saved combo (if any) the current picks are exactly.
export function comboMatching(list, f) {
  const key = (x) => JSON.stringify(GROUPS.map((g) => [...x[g]].sort()).concat([x.goes]));
  const k = key(cleanFilters(f));
  return list.find((c) => key(cleanFilters(c.filters)) === k && activeCount(cleanFilters(c.filters)))?.id || null;
}

export function cleanCombos(raw) {
  return (Array.isArray(raw) ? raw : []).filter((c) => c && c.id && c.name).map((c) => ({ id: String(c.id), name: String(c.name).slice(0, 40), filters: cleanFilters(c.filters) }));
}
