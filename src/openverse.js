// "Find a picture": a few Creative Commons photos from Openverse (openverse.org) that fit an item's
// name, for pieces you haven't photographed. Only the search words are sent; no key, no account.
// Without a key Openverse allows a handful of searches a day, so the app counts them (DAILY_LIMIT).

export const API = 'https://api.openverse.org/v1/images/';
export const DAILY_LIMIT = 10;
export const PAGE_SIZE = 8;

// The words to search with: the name, plus the kind when the name doesn't already say it.
export function searchQuery(name, kindLabel = '') {
  const n = String(name || '').trim().replace(/\s+/g, ' ').slice(0, 80);
  const k = String(kindLabel || '').trim().toLowerCase();
  if (!n) return k;
  if (!k || n.toLowerCase().includes(k)) return n;
  return `${n} ${k}`;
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
