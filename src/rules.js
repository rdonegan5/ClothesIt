// Outfit rules: which pieces may be worn together. Pure, no browser APIs (tested with node --test).
//
// Who wins, in order:
//   1. your pairs on a piece (Goes with / Never with, item.goes / item.never),
//   2. your rules by kind, type or tag (state.rules: "Sweatpants never with Blazer"),
//   3. the built-in rules (dressy and lounge pieces stay apart), which you can switch off,
// and after those the generator's scoring: learned pairs (state.ratings), weather, vibe, colour.
import { KIND_LABELS, TYPES, MOOD_TAGS, typeOf, guessKind } from './catalog.js?v=202612230351';

// ---------- Formality ----------
// How dressed-up a kind can be, as a range: 0 lounge/sport · 1 casual · 2 smart · 3 dressy.
// Two pieces clash when their ranges don't touch: sweatpants (0–1) never meet heels or a blazer (2–3).
export const LEVELS = ['lounge', 'casual', 'smart', 'dressy'];
export const FORMALITY = {
  tshirt: [0, 2], longsleeve: [0, 2], tank: [0, 2], croptop: [1, 2], blouse: [2, 3], sweater: [1, 2], hoodie: [0, 1], cardigan: [1, 2], vest: [2, 3],
  jeans: [1, 2], trousers: [1, 3], sweatpants: [0, 1], skirt: [1, 3], shorts: [0, 2], leggings: [0, 1],
  dress: [1, 3], longdress: [1, 3], jumpsuit: [1, 3],
  sneakers: [0, 2], heels: [2, 3], boots: [1, 3], flats: [1, 3], loafers: [2, 3], sandals: [0, 2],
  coat: [0, 3], jacket: [0, 3], blazer: [2, 3], puffer: [0, 2],
  handbag: [1, 3], tote: [0, 2], backpack: [0, 2],
  hat: [1, 2], cap: [0, 1], beanie: [0, 2], scarf: [0, 3], necklace: [1, 3], earrings: [1, 3], bracelet: [0, 3], bow: [0, 3], belt: [1, 3], sunglasses: [0, 3],
};
export const formalityOf = (item) => FORMALITY[item?.kind] || [0, 3];
export const overlaps = (a, b) => a[0] <= b[1] && b[0] <= a[1];

// What a vibe asks for, on the same scale (the generator prefers pieces whose range includes it).
export const VIBE_LEVEL = { lounge: [0, 0], cozy: [0, 1], sporty: [0, 1], casual: [1, 1], cute: [1, 2], work: [2, 2], chic: [2, 3], date: [2, 3], party: [2, 3] };

// ---------- Built-in rules (each can be switched off in Settings → Outfit rules) ----------
export const BUILTINS = [
  { id: 'formality', label: 'Keep dressy and lounge pieces apart', detail: 'No heels, blazers, blouses or loafers with sweatpants, leggings or hoodies.' },
];
const builtinOn = (off, id) => !(off || []).includes(id);

// ---------- Selectors: "kind:sweatpants", "type:dress", "tag:gym" ----------
export function selectorMatches(sel, item) {
  const [what, v] = String(sel || '').split(':');
  if (!v) return false;
  if (what === 'kind') return item.kind === v;
  if (what === 'type') return item.type === v;
  if (what === 'tag') return (item.tags || []).includes(v) || (item.moods || []).includes(v);
  return false;
}

export function selectorLabel(sel) {
  const [what, v] = String(sel || '').split(':');
  if (what === 'kind') return KIND_LABELS[v] || v;
  if (what === 'type') return TYPES.find((t) => t.id === v)?.label || v;
  if (what === 'tag') return MOOD_TAGS.find((m) => m.id === v)?.label || `#${v}`;
  return v || '';
}

// Every selector the rule editor can offer for a closet: kinds and tags in use, types.
export function selectorOptions(items) {
  const kinds = [...new Set(items.map((i) => i.kind))].map((k) => ({ sel: `kind:${k}`, label: KIND_LABELS[k] || k, group: 'Kind' }));
  const tags = [...new Set(items.flatMap((i) => [...(i.moods || []), ...(i.tags || [])]))].map((t) => ({ sel: `tag:${t}`, label: selectorLabel(`tag:${t}`), group: 'Tag' }));
  const types = TYPES.filter((t) => items.some((i) => i.type === t.id)).map((t) => ({ sel: `type:${t.id}`, label: t.label, group: 'Type' }));
  return [...kinds.sort((a, b) => a.label.localeCompare(b.label)), ...types, ...tags.sort((a, b) => a.label.localeCompare(b.label))];
}

export function cleanRules(list) {
  const ok = (s) => typeof s === 'string' && /^(kind|type|tag):[\w -]{1,30}$/.test(s);
  return (Array.isArray(list) ? list : [])
    .filter((r) => r && ok(r.a) && ok(r.b) && (r.verdict === 'never' || r.verdict === 'goes'))
    .map((r) => ({ id: String(r.id || `${r.a}~${r.b}`), a: r.a, b: r.b, verdict: r.verdict }));
}

// Add (or replace) a rule between two selectors; the same pair keeps one verdict.
export function addRule(list, a, b, verdict, id = `r${Date.now().toString(36)}`) {
  const same = (r) => (r.a === a && r.b === b) || (r.a === b && r.b === a);
  return [...cleanRules(list).filter((r) => !same(r)), { id, a, b, verdict }];
}
export const removeRule = (list, id) => cleanRules(list).filter((r) => r.id !== id);

// ---------- Your pairs on a piece ----------
const has = (list, id) => Array.isArray(list) && list.includes(id);
export function userPair(a, b) {
  if (has(a.never, b.id) || has(b.never, a.id)) return 'never';
  if (has(a.goes, b.id) || has(b.goes, a.id)) return 'goes';
  return null;
}

// Set how two pieces go together, on both of them (null clears it). Changes the items in place.
export function setPair(a, b, verdict) {
  for (const [x, y] of [[a, b], [b, a]]) {
    x.goes = (x.goes || []).filter((id) => id !== y.id);
    x.never = (x.never || []).filter((id) => id !== y.id);
    if (verdict === 'goes') x.goes.push(y.id);
    if (verdict === 'never') x.never.push(y.id);
  }
}

// ---------- The verdict for two pieces ----------
// rules: { list: state.rules, off: state.settings.builtinOff }
// → { verdict: 'goes' | 'never' | null, by: 'you' | 'rule' | 'built-in' | null, rule }
export function pairVerdict(a, b, rules = {}) {
  const mine = userPair(a, b);
  if (mine) return { verdict: mine, by: 'you' };
  let goes = null;
  for (const r of rules.list || []) {
    const hit = (selectorMatches(r.a, a) && selectorMatches(r.b, b)) || (selectorMatches(r.a, b) && selectorMatches(r.b, a));
    if (!hit) continue;
    if (r.verdict === 'never') return { verdict: 'never', by: 'rule', rule: r };
    goes = r;
  }
  if (goes) return { verdict: 'goes', by: 'rule', rule: goes };
  if (builtinOn(rules.off, 'formality') && !overlaps(formalityOf(a), formalityOf(b))) return { verdict: 'never', by: 'built-in', rule: BUILTINS[0] };
  return { verdict: null, by: null };
}

export const clashes = (a, b, rules) => pairVerdict(a, b, rules).verdict === 'never';

// ---------- Outfit structure ----------
// A complete outfit: one top and one bottom, or one dress (never both); shoes when you own some;
// a layer when it's cold or wet (if you own one), none in the heat. One piece per slot.
export const slotOf = (item) => (item.type === 'outerwear' ? 'outer' : item.type);

export function needsLayer(weather) {
  const b = weather?.bucket;
  return b === 'cold' || (b === 'mild' && !!weather?.rain);
}
export const noLayer = (weather) => weather?.bucket === 'hot';

// What's wrong with an outfit, structurally and by the pair rules (empty when it's fine).
// have: which slots the closet can fill at all ({ shoes: true, outer: true, ... }).
export function problems(items, { weather = null, rules = {}, have = null } = {}) {
  const out = [];
  const by = {};
  for (const it of items) {
    const s = slotOf(it);
    if (by[s]) out.push({ code: 'double', slot: s, text: `two ${s === 'outer' ? 'layers' : `${s}s`}` });
    by[s] = it;
  }
  if (by.dress && (by.top || by.bottom)) out.push({ code: 'dress-and', text: `a dress with ${by.top ? 'a top' : 'a bottom'}` });
  if (!by.dress && !(by.top && by.bottom) && (by.top || by.bottom)) out.push({ code: 'half', text: by.top ? 'no bottom' : 'no top' });
  if (!by.dress && !by.top && !by.bottom) out.push({ code: 'no-base', text: 'no top, bottom or dress' });
  if (!by.shoes && (!have || have.shoes)) out.push({ code: 'no-shoes', text: 'no shoes' });
  if (needsLayer(weather) && !by.outer && (!have || have.outer)) out.push({ code: 'no-layer', text: 'no layer on a cold day' });
  if (noLayer(weather) && by.outer) out.push({ code: 'hot-layer', text: 'a coat in the heat' });
  for (let i = 0; i < items.length; i++)
    for (let j = i + 1; j < items.length; j++) {
      const v = pairVerdict(items[i], items[j], rules);
      if (v.verdict === 'never') out.push({ code: 'clash', by: v.by, a: items[i].id, b: items[j].id, text: `${items[i].name} with ${items[j].name}` });
    }
  return out;
}

// ---------- Misfiled pieces ----------
// The name says one type, the piece is filed as another ("Green dress" saved as a Top: photos start as
// T-shirts). Pieces you said to keep as they are (settings.filedOk) aren't asked about again.
export function misfiled(state) {
  const ok = new Set(state.settings?.filedOk || []);
  const out = [];
  for (const it of state.items) {
    if (ok.has(it.id)) continue;
    const k = guessKind(it.name);
    if (!k || typeOf(k) === it.type) continue;
    out.push({ item: it, kind: k, type: typeOf(k) });
  }
  return out;
}

// ---------- Learning ----------
// Pairs the app has learned from what you wore (Wear this) and passed on (Another), strongest first.
export function learnedPairs(state, min = 1.5) {
  const byId = new Map(state.items.map((i) => [i.id, i]));
  return Object.entries(state.ratings || {})
    .map(([key, score]) => {
      const [a, b] = key.split('|');
      return { key, a: byId.get(a), b: byId.get(b), score };
    })
    .filter((p) => p.a && p.b && Math.abs(p.score) >= min)
    .sort((x, y) => Math.abs(y.score) - Math.abs(x.score));
}
