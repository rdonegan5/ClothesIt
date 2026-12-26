// Everything ClothesIt keeps, except the photo files: one plain object saved in IndexedDB.
// The functions change the state in place and return what they made; the app saves after each change.
import { typeOf, defaultKind, TYPE_IDS, guessKind, guessPattern, suggestedWeather, suggestedMoods, OLD_SUGGESTED } from './catalog.js?v=202612260818';
import { guessColour, guessColours, paletteById } from './colour.js?v=202612260818';
import { PATTERNS } from './icons.js?v=202612260818';
import { cleanArrange } from './layout.js?v=202612260818';
import { cleanRules } from './rules.js?v=202612260818';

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
    ratings: {}, // 'idA|idB' → what the app learned about that pair (Wear this +1, Another −0.25, …), −5..5
    rules: [], // your pairing rules by kind / type / tag: { id, a: 'kind:sweatpants', b: 'kind:blazer', verdict: 'never' | 'goes' }
    customTags: [], // tags you made, offered as chips
    // vibe: { id, date } (Change vibe on Today; back to automatic the next day) · builtinOff: built-in rules
    // you switched off · filedOk: pieces you said are filed right even though the name says otherwise
    settings: { unit: null, place: null, vibe: null, builtinOff: [], filedOk: [], installHintDismissed: false, persistAsked: false, occasionsV: 1 },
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
    goes: [...new Set(arr(raw.goes).filter((x) => typeof x === 'string' && x !== String(raw.id)))], // your pairs (rules.js)
    never: [...new Set(arr(raw.never).filter((x) => typeof x === 'string' && x !== String(raw.id)))],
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
  for (const it of s.items) {
    it.goes = it.goes.filter((id) => ids.has(id));
    it.never = it.never.filter((id) => ids.has(id));
  }
  s.rules = cleanRules(raw.rules);
  s.outfits = arr(raw.outfits)
    .filter((o) => o && o.id && o.pieces && typeof o.pieces === 'object')
    .map((o) => ({ id: o.id, name: String(o.name || ''), pieces: { ...o.pieces }, mood: o.mood || null, createdAt: o.createdAt || todayISO(), weather: o.weather || null, arrange: cleanArrange(o.arrange) }));
  s.diary = arr(raw.diary)
    .filter((d) => d && /^\d{4}-\d{2}-\d{2}$/.test(d.date))
    .map((d) => ({ date: d.date, itemIds: arr(d.itemIds).filter((id) => ids.has(id)), outfitId: d.outfitId || null, note: String(d.note || ''), photoId: d.photoId || null }));
  s.wishlist = arr(raw.wishlist).filter((w) => w && w.id && w.name).map(cleanWish);
  s.ratings = raw.ratings && typeof raw.ratings === 'object' ? { ...raw.ratings } : {};
  s.customTags = strs(raw.customTags);
  s.settings = { ...s.settings, ...(raw.settings && typeof raw.settings === 'object' ? raw.settings : {}) };
  for (const k of ['builtinOff', 'filedOk']) s.settings[k] = arr(s.settings[k]).filter((x) => typeof x === 'string');
  // Once, for saves from before occasions were a hard filter: the moods older versions wrote onto every new
  // hoodie and pair of sweatpants ("casual", "lounge") were never chosen by you, so they become a guess again.
  if (!raw.settings?.occasionsV) {
    for (const it of s.items) {
      const old = OLD_SUGGESTED[it.kind];
      if (old && it.moods.length === old.length && old.every((m) => it.moods.includes(m))) it.moods = suggestedMoods(it.kind);
    }
    s.settings.occasionsV = 1;
  }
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
    moods: suggestedMoods(kind),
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
  for (const it of state.items) {
    it.goes = (it.goes || []).filter((x) => x !== id);
    it.never = (it.never || []).filter((x) => x !== id);
  }
  for (const o of state.outfits) for (const slot of Object.keys(o.pieces)) if (o.pieces[slot] === id) delete o.pieces[slot];
  for (const d of state.diary) d.itemIds = d.itemIds.filter((x) => x !== id);
  return item;
}

export const available = (item) => !item.laundry;

// ---------- Lookbook ----------

// arrange: pieces placed by hand on the flat-lay (layout.js); saving the same pieces again keeps one look
// and takes the newer arrangement.
export function saveOutfit(state, pieces, { name = '', mood = null, weather = null, arrange = null } = {}, today = todayISO()) {
  const clean = Object.fromEntries(Object.entries(pieces).filter(([, id]) => id && findItem(state, id)));
  const key = JSON.stringify(Object.values(clean).sort());
  const same = state.outfits.find((o) => JSON.stringify(Object.values(o.pieces).sort()) === key);
  if (same) {
    if (arrange !== null) same.arrange = cleanArrange(arrange);
    return same;
  }
  const outfit = { id: newId(), name: name || `Look ${state.outfits.length + 1}`, pieces: clean, mood, weather, createdAt: today, arrange: cleanArrange(arrange) };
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

export function wear(state, date, itemIds, { outfitId = null, note, photoId } = {}) {
  let entry = diaryFor(state, date);
  if (!entry) {
    entry = { date, itemIds: [], outfitId: null, note: '', photoId: null };
    state.diary.push(entry);
    state.diary.sort((a, b) => a.date.localeCompare(b.date));
  }
  entry.itemIds = [...new Set(itemIds.filter((id) => findItem(state, id)))];
  entry.outfitId = outfitId;
  if (note !== undefined) entry.note = note;
  if (photoId !== undefined) entry.photoId = photoId; // a mirror photo of the day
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
  learn(state, pieces, like ? 1 : -1);
}

// Nudge what the app knows about every pair in an outfit: Wear this +1, Another −0.25, the two
// choices you didn't take −0.15. `only` limits it to the pairs one piece is in (a swapped-out piece).
export function learn(state, pieces, delta, only = null) {
  const ids = [...new Set(Object.values(pieces).filter(Boolean))];
  for (let i = 0; i < ids.length; i++) {
    for (let j = i + 1; j < ids.length; j++) {
      if (only && ids[i] !== only && ids[j] !== only) continue;
      const k = pairKey(ids[i], ids[j]);
      const v = Math.round(Math.max(-5, Math.min(5, (state.ratings[k] || 0) + delta)) * 100) / 100;
      if (v === 0) delete state.ratings[k];
      else state.ratings[k] = v;
    }
  }
}

// "Forget this": the app drops what it learned about a pair.
export function forgetPair(state, key) {
  delete state.ratings[key];
}

// ---------- Wishlist ----------

export function addWish(state, { name, type = null, kind = null, colour = null, note = '', link = '', price = null, currency = null }, today = todayISO()) {
  const clean = String(name || '').trim();
  if (!clean) return null;
  const url = cleanLink(link);
  const dup = url ? state.wishlist.find((w) => w.link === url) : state.wishlist.find((w) => !w.link && w.name.toLowerCase() === clean.toLowerCase());
  if (dup) return dup;
  const k = kind || guessKind(clean) || (type ? defaultKind(type) : 'tshirt');
  const ids = guessColours(clean);
  const pattern = guessPattern(clean) || 'plain';
  const wish = { id: newId(), name: clean, type: type || typeOf(k), kind: k, colour: colour || paletteById(ids[0] || guessColour(clean))?.hex || '#f0a3b6', pattern, colour2: pattern !== 'plain' && ids[1] ? paletteById(ids[1])?.hex || null : null, note, addedAt: today, ...wishExtras({ link, price, currency }) };
  state.wishlist.push(wish);
  return wish;
}

// Shopping link, typed price, the cached link preview (links.js), a price drop, a photo you added.
const cleanLink = (u) => (typeof u === 'string' && /^https?:\/\//i.test(u.trim()) ? u.trim().slice(0, 2000) : '');
const cleanPrice = (p) => {
  const n = typeof p === 'string' ? Number.parseFloat(p.replace(/[^\d.]/g, '')) : p;
  return Number.isFinite(n) && n > 0 ? Math.round(n * 100) / 100 : null;
};
function wishExtras(w) {
  const pv = w.preview && typeof w.preview === 'object' ? w.preview : null;
  return {
    link: cleanLink(w.link),
    price: cleanPrice(w.price),
    currency: typeof w.currency === 'string' && /^[A-Z]{3}$/.test(w.currency) ? w.currency : null,
    preview: pv ? { title: String(pv.title || ''), image: pv.image || null, icon: pv.icon || null, site: String(pv.site || ''), price: cleanPrice(pv.price), currency: pv.currency || null, fetchedAt: Number(pv.fetchedAt) || 0 } : null,
    drop: w.drop && Number.isFinite(w.drop.from) && Number.isFinite(w.drop.to) ? { from: w.drop.from, to: w.drop.to, at: Number(w.drop.at) || 0 } : null,
    photoId: w.photoId || null,
  };
}
function cleanWish(w) {
  return { ...w, name: String(w.name), note: String(w.note || ''), ...wishExtras(w) };
}

export function findWish(state, id) {
  return state.wishlist.find((w) => w.id === id) || null;
}

export function updateWish(state, id, patch) {
  const i = state.wishlist.findIndex((w) => w.id === id);
  if (i < 0) return null;
  state.wishlist[i] = cleanWish({ ...state.wishlist[i], ...patch, id });
  return state.wishlist[i];
}

export function removeWish(state, id) {
  const w = state.wishlist.find((x) => x.id === id);
  state.wishlist = state.wishlist.filter((x) => x.id !== id);
  return w || null;
}

// "Got it": the wish becomes a closet item.
// A wish you bought becomes a piece in the closet. `extra` can add a photo fetched from the shop
// ({ photoId, colours, colour }), a credit ({ text, url }) and a line for the notes.
export function wishToItem(state, id, extra = {}, today = todayISO()) {
  if (typeof extra === 'string') { today = extra; extra = {}; } // older calls: (state, id, today)
  const w = removeWish(state, id);
  if (!w) return null;
  const { note: addNote = '', ...rest } = extra || {};
  const notes = [w.note, addNote].filter(Boolean).join('\n');
  return addItem(state, { name: w.name, type: w.type, kind: w.kind, colour: w.colour, pattern: w.pattern, colour2: w.colour2, photoId: w.photoId || null, weather: suggestedWeather(w.kind), moods: suggestedMoods(w.kind), notes, ...rest }, today);
}

// ---------- Backup ----------

// Every photo the state points at (clothes, mirror photos in the diary, wish photos).
export function usedPhotoIds(state) {
  return [...new Set([...state.items.map((i) => i.photoId), ...state.diary.map((d) => d.photoId), ...state.wishlist.map((w) => w.photoId)].filter(Boolean))];
}

// photos: { photoId: { original, thumb, cutout } } as data: URLs (the app fills it in).
export function exportBackup(state, photos = {}) {
  return JSON.stringify({ app: 'clothingbook', exportedAt: new Date().toISOString(), state, photos });
}

export function importBackup(text) {
  const raw = JSON.parse(text);
  if (!raw || raw.app !== 'clothingbook' || !raw.state) throw new Error('This is not a ClothesIt backup');
  return { state: normalise(raw.state), photos: raw.photos && typeof raw.photos === 'object' ? raw.photos : {} };
}
