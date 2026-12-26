import { test } from 'node:test';
import assert from 'node:assert/strict';
import { extractURL, siteName, previewURL, parsePrice, parsePreview, applyPreview, priceOf, formatPrice, dueForCheck, requestsLeft, countRequest, DAILY_LIMIT } from '../src/links.js';
import { emptyState, addWish, updateWish, findWish, wear, addItem, usedPhotoIds, normalise, wishToItem } from '../src/model.js';

test('links are found in shared text', () => {
  assert.equal(extractURL('Look! https://www.depop.com/products/abc-123/ so cute'), 'https://www.depop.com/products/abc-123/');
  assert.equal(extractURL('(https://etsy.com/listing/1).'), 'https://etsy.com/listing/1');
  assert.equal(extractURL('just words'), null);
  assert.equal(extractURL('javascript:alert(1)'), null);
  assert.equal(siteName('https://www.amazon.co.uk/dp/B0'), 'Amazon');
  assert.equal(siteName('https://m.etsy.com/listing/1'), 'Etsy');
  assert.equal(siteName('https://shop.sezane.com/x'), 'Sezane');
});

test('only the link goes to Microlink, with the price rules', () => {
  const u = new URL(previewURL('https://www.etsy.com/listing/1?ref=a&b=c'));
  assert.equal(u.origin, 'https://api.microlink.io');
  assert.equal(u.searchParams.get('url'), 'https://www.etsy.com/listing/1?ref=a&b=c');
  assert.match(u.searchParams.get('data.price.selector'), /product:price:amount/);
  assert.equal(u.searchParams.get('data.ld.attr'), 'text');
  assert.ok(![...u.searchParams.keys()].some((k) => /key|token/i.test(k)));
});

test('prices in the shapes shops write them', () => {
  assert.deepEqual(parsePrice('$1,299.99'), { amount: 1299.99, currency: 'USD' });
  assert.deepEqual(parsePrice('£12'), { amount: 12, currency: 'GBP' });
  assert.deepEqual(parsePrice('12,50 €'), { amount: 12.5, currency: 'EUR' });
  assert.deepEqual(parsePrice('1.299,00 EUR'), { amount: 1299, currency: 'EUR' });
  assert.deepEqual(parsePrice('CA$45'), { amount: 45, currency: 'CAD' });
  assert.deepEqual(parsePrice('24.00', 'USD'), { amount: 24, currency: 'USD' });
  assert.deepEqual(parsePrice(19.5, 'GBP'), { amount: 19.5, currency: 'GBP' });
  assert.equal(parsePrice('Free'), null);
  assert.equal(parsePrice(null), null);
});

test('a Microlink answer becomes a preview (schema.org first, then meta tags, then page text)', () => {
  const url = 'https://www.depop.com/products/x';
  const ld = parsePreview({ status: 'success', data: { title: 'Pink satin slip skirt | Depop', publisher: 'Depop', image: { url: 'https://img.depop.com/a.jpg' }, logo: { url: 'https://depop.com/icon.png' }, ld: [{ '@type': 'BreadcrumbList' }, { '@graph': [{ '@type': 'Product', offers: { '@type': 'Offer', price: '24.00', priceCurrency: 'USD' } }] }] } }, url, 1000);
  assert.deepEqual(ld, { title: 'Pink satin slip skirt | Depop', image: 'https://img.depop.com/a.jpg', icon: 'https://depop.com/icon.png', site: 'Depop', price: 24, currency: 'USD', fetchedAt: 1000 });
  const ldText = parsePreview({ status: 'success', data: { title: 'Boots', ld: ['{"@type":"Product","offers":[{"lowPrice":"89","priceCurrency":"GBP"}]}'] } }, 'https://etsy.com/listing/1', 1);
  assert.equal(ldText.price, 89);
  assert.equal(ldText.currency, 'GBP');
  assert.equal(ldText.site, 'Etsy');
  const meta = parsePreview({ status: 'success', data: { title: 'Tee', price: '15.99', currency: 'EUR' } }, url, 1);
  assert.deepEqual([meta.price, meta.currency], [15.99, 'EUR']);
  const amazon = parsePreview({ status: 'success', data: { title: 'Dress', priceText: '$32.49', image: { url: 'http://insecure/x.jpg' } } }, 'https://amazon.com/dp/1', 1);
  assert.deepEqual([amazon.price, amazon.currency, amazon.image], [32.49, 'USD', null]);
  assert.equal(parsePreview({ status: 'fail' }, url), null);
});

test('price drops are noticed, and end when the price goes back up', () => {
  const w = { link: 'x', preview: null, drop: null };
  applyPreview(w, { title: 'a', price: 30, currency: 'USD', fetchedAt: 1 });
  assert.equal(w.drop, null);
  applyPreview(w, { title: 'a', price: 24, currency: 'USD', fetchedAt: 2 });
  assert.deepEqual(w.drop, { from: 30, to: 24, at: 2 });
  applyPreview(w, { title: 'a', price: null, currency: null, fetchedAt: 3 });
  assert.equal(w.preview.price, 24, 'a page without a price keeps the last one');
  assert.ok(w.drop);
  applyPreview(w, { title: 'a', price: 31, currency: 'USD', fetchedAt: 4 });
  assert.equal(w.drop, null);
  assert.deepEqual(priceOf(w), { amount: 31, currency: 'USD' });
  assert.deepEqual(priceOf({ price: 12, currency: null }), { amount: 12, currency: null });
  assert.equal(formatPrice({ amount: 24, currency: 'USD' }, 'en-US'), '$24');
  assert.equal(formatPrice({ amount: 24.5, currency: null }), '24.50');
});

test('re-checks: old previews first, a few at a time; the daily count', () => {
  const now = 100 * 3600000;
  const ws = [
    { id: 'fresh', link: 'a', preview: { fetchedAt: now - 3600000 } },
    { id: 'old', link: 'b', preview: { fetchedAt: now - 50 * 3600000 } },
    { id: 'older', link: 'c', preview: { fetchedAt: now - 80 * 3600000 } },
    { id: 'never', link: 'd', preview: null },
    { id: 'nolink', link: '', preview: null },
  ];
  assert.deepEqual(dueForCheck(ws, now).map((w) => w.id), ['never', 'older']);
  assert.deepEqual(dueForCheck(ws, now, { limit: 5 }).map((w) => w.id), ['never', 'older', 'old']);
  let c = countRequest(null, '2026-12-21');
  assert.equal(requestsLeft(c, '2026-12-21'), DAILY_LIMIT - 1);
  assert.equal(requestsLeft(c, '2026-12-22'), DAILY_LIMIT);
});

test('wishes keep links, prices and photos; links dedupe by link', () => {
  const s = emptyState();
  const a = addWish(s, { name: 'From Depop', link: 'https://www.depop.com/products/a' });
  const b = addWish(s, { name: 'From Depop', link: 'https://www.depop.com/products/b' });
  assert.notEqual(a.id, b.id, 'two links from one shop are two wishes');
  assert.equal(addWish(s, { name: 'x', link: 'https://www.depop.com/products/a' }).id, a.id);
  const c = addWish(s, { name: 'Red flats', price: '£24.50' });
  assert.equal(c.price, 24.5);
  assert.equal(addWish(s, { name: 'Bad', link: 'javascript:alert(1)' }).link, '');
  updateWish(s, a.id, { photoId: 'w1', preview: { title: 'Slip', price: '24', fetchedAt: 5 }, drop: { from: 30, to: 24, at: 5 } });
  assert.equal(findWish(s, a.id).preview.price, 24);
  assert.deepEqual(findWish(s, a.id).drop, { from: 30, to: 24, at: 5 });
  const again = normalise(JSON.parse(JSON.stringify(s)));
  assert.equal(again.wishlist.length, 4);
  assert.equal(again.wishlist[0].photoId, 'w1');
  const item = wishToItem(s, a.id);
  assert.equal(item.photoId, 'w1', 'the wish photo comes along into the closet');
});

test('the diary keeps a mirror photo, and backups find every photo', () => {
  const s = emptyState();
  const top = addItem(s, { name: 'Tee', kind: 'tshirt', photoId: 'p1' });
  wear(s, '2026-12-21', [top.id], { photoId: 'd1', note: 'Cafe' });
  assert.equal(s.diary[0].photoId, 'd1');
  wear(s, '2026-12-21', [top.id], { note: 'Cafe!' });
  assert.equal(s.diary[0].photoId, 'd1', 'saving again without a photo keeps it');
  addWish(s, { name: 'Bag' }).photoId = 'w9';
  assert.deepEqual(usedPhotoIds(s).sort(), ['d1', 'p1', 'w9']);
  assert.equal(normalise(JSON.parse(JSON.stringify(s))).diary[0].photoId, 'd1');
});

import { imageProxyURL, boughtNote } from '../src/links.js';

test('buying a wish: the photo, the note and the shop come along', () => {
  const s = emptyState();
  const w = addWish(s, { name: 'Grey joggers', link: 'https://www.amazon.com/Soft-Joggers/dp/B0ABCDEF12', price: 24, currency: 'USD' });
  assert.equal(boughtNote(w, '22 Dec', '$24'), 'Bought 22 Dec · Amazon · $24');
  assert.equal(boughtNote({ name: 'x' }, '22 Dec'), 'Bought 22 Dec');
  const it = wishToItem(s, w.id, { note: 'Bought 22 Dec · Amazon · $24', photoId: 'p1', colours: [{ hex: '#9b9799', id: 'grey', name: 'Grey', share: 1 }], credit: { text: 'Amazon', url: w.link } });
  assert.equal(it.kind, 'sweatpants');
  assert.equal(it.photoId, 'p1');
  assert.equal(it.colours[0].id, 'grey');
  assert.deepEqual(it.moods, ['cozy']); // a style; lounge and gym are guessed, not written on
  assert.equal(it.credit.url, w.link);
  assert.ok(it.notes.includes('Bought 22 Dec'));
  assert.equal(findWish(s, w.id), null);
  // The old call shape (state, id, today) still works.
  const w2 = addWish(s, { name: 'Pink top' });
  assert.equal(wishToItem(s, w2.id, '2026-01-02').addedAt, '2026-01-02');
});

test('the image proxy address carries only the picture address', () => {
  assert.equal(imageProxyURL('https://m.media-amazon.com/images/I/71abc.jpg'), 'https://images.weserv.nl/?url=m.media-amazon.com%2Fimages%2FI%2F71abc.jpg&w=1400&output=jpg');
  assert.equal(imageProxyURL('http://insecure.example/x.jpg'), null);
  assert.equal(imageProxyURL(null), null);
});
