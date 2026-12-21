// Everything ClothingBook keeps, except the photo files: one plain object saved in IndexedDB.
// The functions change the state in place and return what they made; the app saves after each change.
import { typeOf, defaultKind, TYPE_IDS, guessKind, guessPattern, suggestedWeather } from './catalog.js?v=202612212135';
import { guessColour, guessColours, paletteById } from './colour.js?v=202612212135';
import { PATTERNS } from './icons.js?v=202612212135';

const PATTERN_IDS = PATTERNS.map((p) => p.id);
const cleanCredit = (c) => (c && typeof c === 'object' && typeof c.text === 'string' ? { text: c.text.slice(0, 300), url: typeof c.url === 'string' && /^https:\/\//.test(c.url) ? c.url : '' } : null);

export const VERSION = 1;

export function emptyState() {
  return {
    version: VERSION,
    items: [], // the closet
    outfits: [], // the lookbook: saved outfits
    diary: [], // { date: 'YYYY-MM-DD', itemIds: [], outfitId, note }
    wishlist: [], // { id, name, type, kind, colour, note, link, addedAt }
    ratings: {}, // 'idA|idB' → swipe score for that pair (likes +1, passes -1)
    customTags: [], // tags you made, offered as chips
    settings: { unit: null, place: null, mood: null, installHintDismissed: false, persistAsked: false },
  };
}

export function newId() {
  if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID().replace(/-/g, '').slice(0, 12);
  return Math.random().toString(36).slice(2, 14);
}

export const todayISO = (d = new Date()) => {
  const z = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}`;
};

export function daysBetween(a, b) {
  return Math.round((Date.parse(b + 'T12:00:00Z') - Date.parse(a + 'T12:00:00Z')) / 86400000);
}

const arr = (v) => (Array.isArray(v) ? v : []);
const strs = (v) => arr(v).filter((x) => typeof x === 'string' && x.trim()).map((x) => x.trim().toLowerCase());

function cleanItem(raw) {
  if (!raw || typeof raw !== 'object' || !raw.id) return null;
  const type = TYPE_IDS.includes(raw.type) ? raw.type : typeOf(raw.kind) || 'top';
  const kind = typeOf(raw.kind) === type ? raw.kind : defaultKind(type);
  return {
    id: String(raw.id),
    name: String(raw.name || '').trim() || 'Untitled',
    type,
    kind,
    colour: typeof raw.colour === 'string' ? raw.colour : '#f0a3b6', // hex
    pattern: PATTERN_IDS.includes(raw.pattern) ? raw.pattern : 'plain',
    colour2: typeof raw.colour2 === 'string' && /^#[0-9a-f]{6}$/i.test(raw.colour2) ? raw.colour2 : null, // the pattern's second colour
    colours: arr(raw.colours).filter((c) => c && typeof c.hex === 'string'), // read off the photo
    weather: strs(raw.weather),
    moods: strs(raw.moods),
    tags: strs(raw.tags),
    photoId: raw.photoId || null,
    crop: raw.crop || null,
    credit: cleanCredit(raw.credit), // { text, url } when the picture came from Openverse
    useCutout: !!raw.useCutout,
    laundry: !!raw.laundry,
    favourite: !!raw.favourite,
    notes: String(raw.notes || ''),
    addedAt: raw.addedAt || todayISO(),
  };
}

// Fill in anything missing (older saves, hand-edited backups) so the app can trust the shape.
export function normalise(raw) {
  const s = emptyState();
  if (!raw || typeof raw !== 'object') return s;
  s.items = arr(raw.items).map(cleanItem).filter(Boolean);
  const ids = new Set(s.items.map((i) => i.id));
  s.outfits = arr(raw.outfits)
    .filter((o) => o && o.id && o.pieces && typeof o.pieces === 'object')
    .map((o) => ({ id: o.id, name: String(o.name || ''), pieces: { ...o.pieces }, mood: o.mood || null, createdAt: o.createdAt || todayISO(), weather: o.weather || null }));
  s.diary = arr(raw.diary)
    .filter((d) => d && /^\d{4}-\d{2}-\d{2}$/.test(d.date))
    .map((d) => ({ date: d.date, itemIds: arr(d.itemIds).filter((id) => ids.has(id)), outfitId: d.outfitId || null, note: String(d.note || '') }));
  s.wishlist = arr(raw.wishlist).filter((w) => w && w.id && w.name);
  s.ratings = raw.ratings && typeof raw.ratings === 'object' ? { ...raw.ratings } : {};
  s.customTags = strs(raw.customTags);
  s.settings = { ...s.settings, ...(raw.settings && typeof raw.settings === 'object' ? raw.settings : {}) };
  return s;
}

// A new item from a typed name: kind, colour and weather are guessed from the words.
export function itemFromName(name, overrides = {}) {
  const kind = overrides.kind || guessKind(name) || defaultKind(overrides.type || 'top');
  const ids = guessColours(name);
  const colourId = ids[0] || guessColour(name);
  const pattern = guessPattern(name) || 'plain';
  return {
    name: String(name || '').trim(),
    type: typeOf(kind),
    kind,
    colour: overrides.colour || paletteById(colourId)?.hex || '#f0a3b6',
    pattern,
    colour2: pattern !== 'plain' && ids[1] ? paletteById(ids[1])?.hex || null : null,
    weather: suggestedWeather(kind),
    ...overrides,
  };
}

export function addItem(state, fields, today = todayISO()) {
  const item = cleanItem({ ...fields, id: newId(), addedAt: today });
  for (const t of item.tags) if (!state.customTags.includes(t)) state.customTags.push(t);
  state.items.push(item);
  return item;
}

export function findItem(state, id) {
  return state.items.find((i) => i.id === id) || null;
}

export function updateItem(state, id, patch) {
  const i = state.items.findIndex((x) => x.id === id);
  if (i < 0) return null;
  const next = cleanItem({ ...state.items[i], ...patch, id });
  state.items[i] = next;
  for (const t of next.tags) if (!state.customTags.includes(t)) state.customTags.push(t);
  return next;
}

// Deleting an item takes it out of outfits and the diary too. Returns what to put back for undo.
export function removeItem(state, id) {
  const i = state.items.findIndex((x) => x.id === id);
  if (i < 0) return null;
  const [item] = state.items.splice(i, 1);
  for (const o of state.outfits) for (const slot of Object.keys(o.pieces)) if (o.pieces[slot] === id) delete o.pieces[slot];
  for (const d of state.diary) d.itemIds = d.itemIds.filter((x) => x !== id);
  return item;
}

export const available = (item) => !item.laundry;

// ---------- Lookbook ----------

export function saveOutfit(state, pieces, { name = '', mood = null, weather = null } = {}, today = todayISO()) {
  const clean = Object.fromEntries(Object.entries(pieces).filter(([, id]) => id && findItem(state, id)));
  const key = JSON.stringify(Object.values(clean).sort());
  const same = state.outfits.find((o) => JSON.stringify(Object.values(o.pieces).sort()) === key);
  if (same) return same;
  const outfit = { id: newId(), name: name || `Look ${state.outfits.length + 1}`, pieces: clean, mood, weather, createdAt: today };
  state.outfits.unshift(outfit);
  return outfit;
}

export function removeOutfit(state, id) {
  state.outfits = state.outfits.filter((o) => o.id !== id);
  for (const d of state.diary) if (d.outfitId === id) d.outfitId = null;
}

// ---------- Diary (what was worn when) ----------

export function diaryFor(state, date) {
  return state.diary.find((d) => d.date === date) || null;
}

export function wear(state, date, itemIds, { outfitId = null, note } = {}) {
  let entry = diaryFor(state, date);
  if (!entry) {
    entry = { date, itemIds: [], outfitId: null, note: '' };
    state.diary.push(entry);
    state.diary.sort((a, b) => a.date.localeCompare(b.date));
  }
  entry.itemIds = [...new Set(itemIds.filter((id) => findItem(state, id)))];
  entry.outfitId = outfitId;
  if (note !== undefined) entry.note = note;
  return entry;
}

export function clearDiary(state, date) {
  state.diary = state.diary.filter((d) => d.date !== date);
}

// item id → the last date it was worn (before or on `today`).
export function lastWorn(state, today = todayISO()) {
  const map = new Map();
  for (const d of state.diary) {
    if (d.date > today) continue;
    for (const id of d.itemIds) if (!map.has(id) || map.get(id) < d.date) map.set(id, d.date);
  }
  return map;
}

export function timesWorn(state, id) {
  return state.diary.filter((d) => d.itemIds.includes(id)).length;
}

// ---------- Swipe ratings ----------

export const pairKey = (a, b) => (a < b ? `${a}|${b}` : `${b}|${a}`);

export function rateOutfit(state, pieces, like) {
  const ids = Object.values(pieces).filter(Boolean);
  for (let i = 0; i < ids.length; i++) {
    for (let j = i + 1; j < ids.length; j++) {
      const k = pairKey(ids[i], ids[j]);
      state.ratings[k] = Math.max(-5, Math.min(5, (state.ratings[k] || 0) + (like ? 1 : -1)));
    }
  }
}

// ---------- Wishlist ----------

export function addWish(state, { name, type = null, kind = null, colour = null, note = '', link = '' }, today = todayISO()) {
  const clean = String(name || '').trim();
  if (!clean) return null;
  const dup = state.wishlist.find((w) => w.name.toLowerCase() === clean.toLowerCase());
  if (dup) return dup;
  const k = kind || guessKind(clean) || (type ? defaultKind(type) : 'tshirt');
  const ids = guessColours(clean);
  const pattern = guessPattern(clean) || 'plain';
  const wish = { id: newId(), name: clean, type: type || typeOf(k), kind: k, colour: colour || paletteById(ids[0] || guessColour(clean))?.hex || '#f0a3b6', pattern, colour2: pattern !== 'plain' && ids[1] ? paletteById(ids[1])?.hex || null : null, note, link, addedAt: today };
  state.wishlist.push(wish);
  return wish;
}

export function removeWish(state, id) {
  const w = state.wishlist.find((x) => x.id === id);
  state.wishlist = state.wishlist.filter((x) => x.id !== id);
  return w || null;
}

// "Got it": the wish becomes a closet item.
export function wishToItem(state, id, today = todayISO()) {
  const w = removeWish(state, id);
  if (!w) return null;
  return addItem(state, { name: w.name, type: w.type, kind: w.kind, colour: w.colour, pattern: w.pattern, colour2: w.colour2, weather: suggestedWeather(w.kind), notes: w.note }, today);
}

// ---------- Backup ----------

// photos: { photoId: { original, thumb, cutout } } as data: URLs (the app fills it in).
export function exportBackup(state, photos = {}) {
  return JSON.stringify({ app: 'clothingbook', exportedAt: new Date().toISOString(), state, photos });
}

export function importBackup(text) {
  const raw = JSON.parse(text);
  if (!raw || raw.app !== 'clothingbook' || !raw.state) throw new Error('This is not a ClothingBook backup');
  return { state: normalise(raw.state), photos: raw.photos && typeof raw.photos === 'object' ? raw.photos : {} };
}
