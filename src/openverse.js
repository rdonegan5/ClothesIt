// "Find a picture": a few Creative Commons photos from Openverse (openverse.org) that fit an item's
// name, for pieces you haven't photographed. Only the search words are sent; no key, no account.
// Without a key Openverse allows a handful of searches a day, so the app counts them (DAILY_LIMIT).

export const API = 'https://api.openverse.org/v1/images/';
export const DAILY_LIMIT = 10;
export const PAGE_SIZE = 30; // fetched in one search, then ranked; the best SHOW are shown
export const SHOW = 8;

// The words to search with: the name, plus the kind when the name doesn't already say it.
export function searchQuery(name, kindLabel = '') {
  const n = String(name || '').trim().replace(/\s+/g, ' ').slice(0, 80);
  const k = String(kindLabel || '').trim().toLowerCase();
  if (!n) return k;
  if (!k || n.toLowerCase().includes(k)) return n;
  return `${n} ${k}`;
}

// Clothing-only: Openverse matches every word (AND), and its pool is small, so a long name finds little.
// Send the kind of garment (plus one fabric word if the name has one), then rank what comes back
// with the whole name (colour words lift a match) and drop what isn't clothes (people, dolls, avatars…).
const FABRIC = ['knit', 'knitted', 'denim', 'leather', 'linen', 'silk', 'satin', 'velvet', 'wool', 'cashmere', 'lace', 'corduroy', 'floral', 'striped', 'plaid', 'crochet'];
const KIND_QUERY = { 'long sleeves': 'long sleeve shirt' };
export function clothingQuery(name, kindLabel = '') {
  const label = String(kindLabel || '').trim().toLowerCase();
  const k = KIND_QUERY[label] || label;
  if (!k) return searchQuery(name);
  const words = String(name || '').toLowerCase().split(/[^a-z]+/);
  const fabric = FABRIC.find((f) => words.includes(f));
  return fabric && !k.includes(fabric) ? `${fabric} ${k}` : k;
}

// Words that mean "a photo of clothes" and words that mean "not what you want here".
const CLOTHES = ['clothing', 'clothes', 'apparel', 'fashion', 'garment', 'outfit', 'knitting', 'knit', 'sewing', 'handmade', 'handknit', 'crochet', 'vintage', 'thrift', 'wardrobe', 'closet', 'flatlay', 'shop', 'store', 'boutique', 'pattern', 'fabric', 'textile', 'cotton', 'wool', 'silk', 'leather', 'denim', 'style'];
const NOT_CLOTHES = ['crossdresser', 'transvestite', 'm2f', 'avatar', '3d', 'secondlife', 'sl', 'lelutka', 'doll', 'dolls', 'barbie', 'blythe', 'blythes', 'dollclothes', 'basketball', 'baseball', 'lacrosse', 'hockey', 'tennis', 'football', 'soccer', 'school', 'portrait', 'selfie', 'babe', 'amateur', 'body', 'nude', 'sexy', 'lingerie', 'corgi', 'dog', 'cat', 'puppy', 'bear', 'teddy', 'cafe', 'statue', 'costume', 'cosplay', 'wedding', 'bride', 'protest', 'concert', 'festival', 'parade', 'street', 'people', 'person', 'crowd', 'girl', 'boy', 'man', 'woman', 'men', 'women', 'model', 'models', 'actor', 'actress', 'politician', 'mask', 'game', 'videogame', 'anime', 'drawing', 'painting', 'illustration', 'logo', 'map', 'building'];

export function clothingScore(r, name = '') {
  const words = new Set([...(r.tags || []), ...String(r.title || '').toLowerCase().split(/[^a-z0-9]+/)].filter(Boolean));
  let score = 0;
  for (const w of words) {
    if (NOT_CLOTHES.includes(w)) return -1;
    if (CLOTHES.includes(w)) score += 2;
  }
  for (const w of String(name || '').toLowerCase().split(/[^a-z]+/)) if (w.length > 2 && words.has(w)) score += 1;
  return score;
}

export function rankClothing(results, name = '', limit = SHOW) {
  return results
    .map((r, i) => ({ r, i, s: clothingScore(r, name) }))
    .filter((x) => x.s >= 0)
    .sort((a, b) => b.s - a.s || a.i - b.i)
    .slice(0, limit)
    .map((x) => x.r);
}

// Photos only, safe for work, and licences that allow changes (we may cut the background out).
export function searchURL(query, { page = 1, pageSize = PAGE_SIZE } = {}) {
  const p = new URLSearchParams({
    q: query,
    license_type: 'modification',
    category: 'photograph',
    mature: 'false',
    page_size: String(pageSize),
    page: String(page),
  });
  return `${API}?${p}`;
}

// The thumbnail comes from Openverse's own server, which allows the app to read its pixels (CORS).
export const thumbURL = (id) => `${API}${encodeURIComponent(id)}/thumb/`;

const https = (u) => (typeof u === 'string' && /^https:\/\//.test(u) ? u : '');

export function parseResults(json) {
  const list = Array.isArray(json?.results) ? json.results : [];
  return list
    .filter((r) => r && typeof r.id === 'string' && /^[\w-]+$/.test(r.id))
    .map((r) => {
      const licence = [String(r.license || '').toUpperCase(), r.license_version].filter(Boolean).join(' ');
      const title = String(r.title || 'Untitled').trim();
      const creator = String(r.creator || '').trim();
      return {
        id: r.id,
        thumb: thumbURL(r.id),
        title,
        creator,
        licence,
        landing: https(r.foreign_landing_url),
        tags: (Array.isArray(r.tags) ? r.tags : []).map((t) => String(t?.name || '').toLowerCase()).filter(Boolean).slice(0, 30),
        // A short credit line: title, creator and licence (the source link is kept beside it).
        attribution: `${title.length > 60 ? title.slice(0, 57) + "…" : title}${creator ? `, by ${creator}` : ""}${licence ? ` · CC ${licence}` : ""}`,
      };
    });
}

// The credit kept on the item.
export const creditFor = (r) => ({ text: r.attribution.slice(0, 300), url: r.landing });

// How many searches are left today. counter: { day: 'YYYY-MM-DD', count } (kept in settings).
export function searchesLeft(counter, today) {
  if (!counter || counter.day !== today) return DAILY_LIMIT;
  return Math.max(0, DAILY_LIMIT - (counter.count || 0));
}
export function countSearch(counter, today) {
  if (!counter || counter.day !== today) return { day: today, count: 1 };
  return { day: today, count: (counter.count || 0) + 1 };
}
