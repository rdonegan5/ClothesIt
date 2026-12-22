// Shopping links on the wishlist: a preview card (picture, title, price, shop) from Microlink
// (microlink.io), a free link-preview service that needs no key. Only the link is sent.
// The free plan allows very few requests a day (5 when this was written), so previews are cached on
// the wish and prices are re-checked sparingly. A small Cloudflare Worker of our own could replace
// Microlink later (same preview shape, more requests, no third party).

export const API = 'https://api.microlink.io/';
export const DAILY_LIMIT = 5;
export const RECHECK_HOURS = 20;
export const RECHECKS_PER_OPEN = 2;

// The first web address in pasted or shared text ("Look at this! https://…").
export function extractURL(text) {
  const m = String(text || '').match(/https?:\/\/[^\s<>"']+/i);
  if (!m) return null;
  const url = m[0].replace(/[),.;!?]+$/, '');
  try {
    const u = new URL(url);
    return u.protocol === 'https:' || u.protocol === 'http:' ? u.href : null;
  } catch {
    return null;
  }
}

// "www.depop.com" → "Depop"; known shops get their usual name.
const SHOPS = { amazon: 'Amazon', depop: 'Depop', etsy: 'Etsy', ebay: 'eBay', vinted: 'Vinted', poshmark: 'Poshmark', asos: 'ASOS', zara: 'Zara', hm: 'H&M', shein: 'SHEIN', uniqlo: 'Uniqlo', urbanoutfitters: 'Urban Outfitters', nordstrom: 'Nordstrom', target: 'Target', walmart: 'Walmart' };
export function siteName(url) {
  if (isAmazon(url)) return 'Amazon'; // amzn.to, a.co too
  try {
    const host = new URL(url).hostname.replace(/^(www|m|shop)\./, '');
    const key = host.split('.')[0].replace(/[^a-z]/g, '');
    return SHOPS[key] || key.charAt(0).toUpperCase() + key.slice(1);
  } catch {
    return '';
  }
}

// The Microlink request: its usual preview plus a few rules that pick prices off product pages
// (shop meta tags, schema.org data, Amazon's price box).
export function previewURL(url) {
  const p = new URLSearchParams({ url });
  p.set('data.price.selector', 'meta[property="product:price:amount"],meta[property="og:price:amount"],meta[itemprop="price"]');
  p.set('data.price.attr', 'content');
  p.set('data.currency.selector', 'meta[property="product:price:currency"],meta[property="og:price:currency"],meta[itemprop="priceCurrency"]');
  p.set('data.currency.attr', 'content');
  p.set('data.priceText.selector', '.a-price .a-offscreen,#priceblock_ourprice,[itemprop="price"],[data-testid="price"]');
  p.set('data.priceText.attr', 'text');
  p.set('data.ld.selectorAll', 'script[type="application/ld+json"]');
  p.set('data.ld.attr', 'text');
  return `${API}?${p}`;
}

const SYMBOLS = { $: 'USD', '£': 'GBP', '€': 'EUR', '¥': 'JPY', '₹': 'INR', 'A$': 'AUD', 'C$': 'CAD', 'CA$': 'CAD', 'AU$': 'AUD', 'NZ$': 'NZD' };

// "$1,299.99", "£12", "12,50 €", "EUR 30" → { amount, currency }.
export function parsePrice(text, fallbackCurrency = null) {
  if (text == null) return null;
  if (typeof text === 'number') return Number.isFinite(text) && text > 0 ? { amount: Math.round(text * 100) / 100, currency: fallbackCurrency } : null;
  const s = String(text).trim();
  const num = s.match(/\d[\d.,\s]*/);
  if (!num) return null;
  let n = num[0].replace(/\s/g, '');
  const lastComma = n.lastIndexOf(',');
  const lastDot = n.lastIndexOf('.');
  if (lastComma > lastDot) {
    // 12,50 or 1.299,99 (comma is the decimal mark when followed by 1–2 digits)
    n = /,\d{1,2}$/.test(n) ? n.replace(/\./g, '').replace(',', '.') : n.replace(/,/g, '');
  } else n = n.replace(/,/g, '');
  const amount = Number.parseFloat(n);
  if (!Number.isFinite(amount) || amount <= 0) return null;
  let currency = fallbackCurrency;
  const code = s.match(/\b([A-Z]{3})\b/);
  if (code) currency = code[1];
  else {
    for (const [sym, c] of Object.entries(SYMBOLS).sort((a, b) => b[0].length - a[0].length)) {
      if (s.includes(sym)) { currency = c; break; }
    }
  }
  return { amount: Math.round(amount * 100) / 100, currency };
}

// A price from schema.org data: a Product (possibly inside @graph) with offers.price / lowPrice.
function priceFromLD(ld) {
  const list = (Array.isArray(ld) ? ld : [ld]).flatMap((x) => {
    if (typeof x === 'string') {
      try { return [JSON.parse(x)]; } catch { return []; }
    }
    return x ? [x] : [];
  });
  const nodes = list.flatMap((x) => (Array.isArray(x) ? x : x['@graph'] ? x['@graph'] : [x]));
  for (const n of nodes) {
    const type = [].concat(n?.['@type'] || []);
    if (!type.includes('Product') && !type.includes('ProductGroup')) continue;
    const offers = [].concat(n.offers || []).flatMap((o) => (o?.offers ? [].concat(o.offers) : [o]));
    for (const o of offers) {
      const p = parsePrice(o?.price ?? o?.lowPrice ?? o?.priceSpecification?.price, o?.priceCurrency || o?.priceSpecification?.priceCurrency || null);
      if (p) return p;
    }
  }
  return null;
}

const httpsOnly = (u) => (typeof u === 'string' && /^https:\/\//.test(u) ? u : null);

// A shop's picture fetched through images.weserv.nl, a free public image proxy that allows the app to
// read the picture (most shops don't). Only the picture's address is sent.
export function imageProxyURL(url) {
  const u = httpsOnly(url);
  return u ? `https://images.weserv.nl/?url=${encodeURIComponent(u.replace(/^https:\/\//, ''))}&w=1400&output=jpg` : null;
}

// The note kept on a piece bought from the wishlist: "Bought 22 Dec 2026 · Amazon · $24".
export function boughtNote(wish, dateText, formatted = '') {
  const site = wish.preview?.site || (wish.link ? siteName(wish.link) : '');
  return [`Bought ${dateText}`, site, formatted].filter(Boolean).join(' · ');
}

// ---------- Amazon ----------
// Amazon usually shows link-preview services a robot check instead of the product, so the preview
// comes back as "Amazon.com" with a logo. The link itself still says what it is: the product code
// (ASIN) after /dp/, and usually the product's name in the words before it. The picture comes from
// Amazon's image server by that code (an old public address; if it has no picture we keep the drawing).
const AMAZON = /(^|\.)(amazon\.[a-z.]+|amzn\.(to|eu|asia|com)|a\.co)$/i;
export function isAmazon(url) {
  try { return AMAZON.test(new URL(url).hostname); } catch { return false; }
}
export function amazonASIN(url) {
  const m = String(url || '').match(/(?:\/dp\/|\/gp\/product\/|\/gp\/aw\/d\/|\/exec\/obidos\/asin\/|\/o\/ASIN\/|[?&]asin=)([A-Z0-9]{10})(?=[/?&#]|$)/i);
  return m ? m[1].toUpperCase() : null;
}
// "/Hanes-EcoSmart-Fleece-Sweatpant/dp/B00JUM3VOQ" → "Hanes EcoSmart Fleece Sweatpant"
export function amazonName(url) {
  try {
    const parts = new URL(url).pathname.split('/').filter(Boolean);
    const i = parts.findIndex((x) => x.toLowerCase() === 'dp');
    const slug = i > 0 ? parts[i - 1] : '';
    if (!slug || /^(gp|-|s|stores)$/i.test(slug)) return '';
    const name = decodeURIComponent(slug).replace(/[-_+]+/g, ' ').replace(/\s+/g, ' ').trim();
    return name.length > 3 ? name.slice(0, 90) : '';
  } catch {
    return '';
  }
}
export const amazonImage = (asin) => `https://m.media-amazon.com/images/P/${asin}.01._SCLZZZZZZZ_SX500_.jpg`;

// What the link alone tells us (no request): shown at once, before (or instead of) the preview.
export function amazonPreview(url) {
  if (!isAmazon(url)) return null;
  const asin = amazonASIN(url);
  const title = amazonName(url);
  if (!asin && !title) return null;
  return { title, image: asin ? amazonImage(asin) : null, icon: null, site: 'Amazon', price: null, currency: null, fetchedAt: 0, asin };
}

// A shop page that wouldn't show itself: a robot check, a bare shop name, an error page.
const JUNK_TITLE = /robot check|captcha|are you a (human|robot)|page not found|^sorry|something went wrong|access denied|^(www\.)?amazon(\.[a-z.]+)?$|^amazon\.[a-z.]+\s*:?\s*$/i;
export const junkTitle = (t) => !String(t || '').trim() || JUNK_TITLE.test(String(t).trim());
const junkImage = (u) => !u || /amazon[-_]?logo|nav-sprite|captcha|\/G\/01\/(error|gno|nav|x-locale)|transparent-pixel|sprite/i.test(u);
// "Amazon.com: Hanes Women's Joggers : Clothing, Shoes & Jewelry" → "Hanes Women's Joggers"
export function cleanShopTitle(t) {
  return String(t || '')
    .replace(/^\s*amazon(\.[a-z.]+)?\s*:\s*/i, '')
    .replace(/\s*:\s*(clothing, shoes (&|and) jewelry|fashion|amazon(\.[a-z.]+)?|sports (&|and) outdoors)\s*$/i, '')
    .replace(/\s+/g, ' ')
    .trim();
}

// Shared text from a shop app: drop the boilerplate around the product's name.
// "Check out this deal on Amazon: Hanes Joggers https://a.co/d/x" → "Hanes Joggers"
export function cleanShareText(text) {
  return cleanShopTitle(String(text || '')
    .replace(/https?:\/\/\S+/g, ' ')
    .replace(/^\s*(check (out )?(this|it)( (deal|item|product|out))?|i found (this|it)|look (at this|what i found)|found this)( (deal|item|product))?( (on|at|from) [a-z.]+)?\s*[:!-]?\s*/i, '')
    .replace(/\s+(on|at|from|via) amazon(\.[a-z.]+)?\s*[:!.]?\s*$/i, ''));
}

// Microlink's answer → the preview kept on the wish.
export function parsePreview(json, url, now = Date.now()) {
  if (!json || json.status !== 'success' || !json.data) return null;
  const d = json.data;
  const currency = typeof d.currency === 'string' && /^[A-Z]{3}$/.test(d.currency.trim()) ? d.currency.trim() : null;
  const price = priceFromLD(d.ld) || parsePrice(d.price, currency) || parsePrice(d.priceText, currency);
  const finalUrl = httpsOnly(d.url) || url;
  let title = cleanShopTitle(d.title);
  let image = httpsOnly(d.image?.url);
  if (junkTitle(title)) title = '';
  if (junkImage(image)) image = null;
  // Amazon (or a short a.co link): fill what the robot page hid from the link itself.
  const amazon = isAmazon(url) || isAmazon(finalUrl);
  const asin = amazon ? amazonASIN(finalUrl) || amazonASIN(url) : null;
  if (amazon) {
    if (!title) title = amazonName(finalUrl) || amazonName(url);
    if (!image && asin) image = amazonImage(asin);
  }
  if (!title && !image && price == null) return null;
  return {
    title: title.slice(0, 140),
    image,
    ...(asin ? { asin } : {}),
    icon: httpsOnly(d.logo?.url),
    site: String(d.publisher || '').trim().slice(0, 40) || siteName(url),
    price: price?.amount ?? null,
    currency: price?.currency ?? currency,
    fetchedAt: now,
  };
}

// Keep the new preview on the wish and notice a price drop (or the end of one).
export function applyPreview(wish, preview) {
  if (!preview) return wish;
  const before = wish.preview?.price ?? null;
  const after = preview.price;
  if (before != null && after != null && after < before - 0.005) {
    wish.drop = { from: before, to: after, at: preview.fetchedAt };
  } else if (wish.drop && after != null && after > wish.drop.to + 0.005) {
    wish.drop = null;
  }
  // A shop page that answers without a price this time keeps the last one we saw.
  wish.preview = { ...preview, price: after ?? before, currency: preview.currency ?? wish.preview?.currency ?? null };
  return wish;
}

// The price to show: what the shop said, or what you typed.
export function priceOf(wish) {
  if (wish.preview?.price != null) return { amount: wish.preview.price, currency: wish.preview.currency };
  if (wish.price != null) return { amount: wish.price, currency: wish.currency || null };
  return null;
}

export function formatPrice(p, locale = undefined) {
  if (!p || p.amount == null) return '';
  if (p.currency) {
    try {
      return new Intl.NumberFormat(locale, { style: 'currency', currency: p.currency, maximumFractionDigits: p.amount % 1 ? 2 : 0 }).format(p.amount);
    } catch {}
  }
  return (p.amount % 1 ? p.amount.toFixed(2) : String(p.amount));
}

// Which wishes to re-check now: linked ones not checked for a while, oldest first.
export function dueForCheck(wishes, now = Date.now(), { hours = RECHECK_HOURS, limit = RECHECKS_PER_OPEN } = {}) {
  return wishes
    .filter((w) => w.link && (!w.preview || now - (w.preview.fetchedAt || 0) > hours * 3600000))
    .sort((a, b) => (a.preview?.fetchedAt || 0) - (b.preview?.fetchedAt || 0))
    .slice(0, limit);
}

// Requests left today (counter kept in settings: { day, count }).
export function requestsLeft(counter, today) {
  if (!counter || counter.day !== today) return DAILY_LIMIT;
  return Math.max(0, DAILY_LIMIT - (counter.count || 0));
}
export function countRequest(counter, today) {
  if (!counter || counter.day !== today) return { day: today, count: 1 };
  return { day: today, count: (counter.count || 0) + 1 };
}
