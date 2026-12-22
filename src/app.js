// ClothesIt: the screens. State lives in IndexedDB (db.js); the logic is in the pure modules.
import * as db from './db.js?v=202612220658';
import { TYPES, KIND_LABELS, WEATHER_TAGS, MOOD_TAGS, typeOf, guessKind, guessPattern, suggestedWeather, suggestedMoods, moodsOf, weatherOf } from './catalog.js?v=202612220658';
import { PALETTE, nearestColour, guessColour, guessColours, paletteById } from './colour.js?v=202612220658';
import { iconSVG, PATTERNS, defaultColour2 } from './icons.js?v=202612220658';
import { clothingQuery, rankClothing, searchURL, parseResults, creditFor, searchesLeft, countSearch, DAILY_LIMIT } from './openverse.js?v=202612220658';
import { cornerSVG, sprigSVG, flowerSVG, vineSVG, garlandSVG, lineSprigSVG, wallpaperSVG, railSVG, hangerRailSVG, toDataURL } from './deco.js?v=202612220658';
import * as M from './model.js?v=202612220658';
import { generate, reshuffle, makeContext, SLOT_LABEL, slotOf } from './outfit.js?v=202612220658';
import { forecastURL, geocodeURL, parsePlaces, readForecast, manualWeather, BUCKETS, showTemp } from './weather.js?v=202612220658';
import { layoutOutfit, applyArrange, dragBox, cleanArrange } from './layout.js?v=202612220658';
import { findGaps } from './gaps.js?v=202612220658';
import { monthGrid, MONTHS, prettyDate } from './calendar.js?v=202612220658';
import { normaliseCrop, isFull, fitView, cropFromView, panView, zoomAt, zoomLevel, setZoomLevel, minScale, resizeFrame } from './crop.js?v=202612220658';
import { importPhoto, renderPhoto, loadImage, blobToDataURL, dataURLToBlob } from './photo.js?v=202612220658';
import { createSwipe } from './swipe.js?v=202612220658';
import * as F from './filter.js?v=202612220658';
import { SCROLLERS, keyAll, takeScroll, putScroll } from './scroll.js?v=202612220658';
import { drawCard, cardFileName } from './share.js?v=202612220658';
import { demoState } from './demo.js?v=202612220658';
import { openCam, closeCam, closeAllCams, camFacing, snap } from './camera.js?v=202612220658';
import { extractURL, siteName, imageProxyURL, boughtNote, isAmazon, amazonASIN, amazonImage, amazonPreview, amazonName, cleanShareText, previewURL, parsePreview, applyPreview, priceOf, formatPrice, dueForCheck, requestsLeft, countRequest, DAILY_LIMIT as LINK_LIMIT } from './links.js?v=202612220658';

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const params = new URLSearchParams(location.search);
const DEMO = params.has('demo');
const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const standalone = () => navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;

let state = M.emptyState();
let weather = null; // today's, from Open-Meteo or picked by hand
let weatherError = '';
let outfit = null; // { pieces, why }
let locks = {};
let todayMode = 'flat';
let looksMode = 'book';
let diaryMonth = null; // { y, m }
let deck = []; // swipe mode queue
let swipeCount = 0;
const swiper = createSwipe();
let swipeBusy = false; // a card is flying out; nothing else fires until the next one is in
let lastSwipe = null; // { o, like, ratings, savedId } for Undo

// Button style: Soft is the default (set on <html>); ?btn=glass | stitch | soft still shows the round-4 mock-ups.
{
  const b = params.get('btn') || sessionStorage.getItem('cb-btn');
  if (b && ['soft', 'glass', 'stitch'].includes(b)) {
    document.documentElement.dataset.btn = b;
    sessionStorage.setItem('cb-btn', b);
  }
}

// ---------- Style: Cozy (florals, blush) or Wardrobe (dark wood, brass) ----------
// Kept on this device (localStorage), so the page paints in the right style before the closet loads
// (see the small script in index.html). ?theme=wardrobe tries it without changing the saved choice.
const THEMES = ['cozy', 'wardrobe'];
const DECO = {
  cozy: () => ({ corner: cornerSVG(), sprig: sprigSVG(), flower: flowerSVG(), vine: vineSVG(), garland: garlandSVG(), lsprig: lineSprigSVG(), wall: wallpaperSVG() }),
  wardrobe: () => ({ corner: null, sprig: null, flower: null, vine: railSVG(), garland: hangerRailSVG(), lsprig: null, wall: null }),
};
const decoCache = {};
function applyTheme(theme) {
  const t = THEMES.includes(theme) ? theme : 'cozy';
  const root = document.documentElement;
  root.dataset.theme = t;
  const deco = (decoCache[t] ||= DECO[t]());
  for (const [k, v] of Object.entries(deco)) root.style.setProperty(`--${k}`, v ? toDataURL(v) : 'none');
  $('meta[name="theme-color"]')?.setAttribute('content', t === 'wardrobe' ? '#1f1611' : '#f8efe5');
  $('meta[name="apple-mobile-web-app-status-bar-style"]')?.setAttribute('content', t === 'wardrobe' ? 'black-translucent' : 'default');
}
function savedTheme() {
  const q = new URLSearchParams(location.search).get('theme');
  if (THEMES.includes(q)) return q;
  try { return localStorage.getItem('cb-theme') || 'cozy'; } catch { return 'cozy'; }
}
function setTheme(t) {
  try { localStorage.setItem('cb-theme', t); } catch {}
  applyTheme(t);
}
applyTheme(savedTheme());
const vineBreak = () => '<span class="garland" aria-hidden="true"></span>';

// ---------- Saving ----------
let saveTimer = null;
function save() {
  if (DEMO) return;
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => db.putState(state).catch((e) => toast(`Couldn't save: ${e.message}`)), 120);
}

async function askPersist() {
  if (DEMO || state.settings.persistAsked || !navigator.storage?.persist) return;
  state.settings.persistAsked = true;
  save();
  try {
    await navigator.storage.persist();
  } catch {}
}

// ---------- Photos (object URLs, cached) ----------
const photoURLs = new Map(); // photoId → { thumb, cutout }
async function photoURL(photoId, cut) {
  let u = photoURLs.get(photoId);
  if (!u) {
    const rec = await db.getPhoto(photoId);
    if (!rec) return null;
    u = { thumb: URL.createObjectURL(rec.thumb), cutout: rec.cutout ? URL.createObjectURL(rec.cutout) : null };
    photoURLs.set(photoId, u);
  }
  return (cut && u.cutout) || u.thumb;
}
function forgetPhoto(photoId) {
  const u = photoURLs.get(photoId);
  if (u) {
    URL.revokeObjectURL(u.thumb);
    if (u.cutout) URL.revokeObjectURL(u.cutout);
  }
  photoURLs.delete(photoId);
}
function hydrate(root = document) {
  for (const img of $$('img[data-photo]:not([src])', root)) {
    photoURL(img.dataset.photo, img.dataset.cut === '1').then((u) => {
      if (u) img.src = u;
      else img.replaceWith(Object.assign(document.createElement('span'), { className: 'missing', textContent: '?' }));
    });
  }
}

// The picture of an item: its photo (or cut-out), or its tinted line icon.
function pic(item, cls = '') {
  if (!item) return '';
  const body = item.photoId
    ? `<img data-photo="${esc(item.photoId)}" data-cut="${item.useCutout ? 1 : 0}" alt="" draggable="false" />`
    : iconSVG(item.kind, item.colour, { title: item.name, pattern: item.pattern, colour2: item.colour2 });
  const kind = item.photoId ? (item.useCutout ? 'cut' : 'photo') : 'icon';
  return `<span class="pic ${kind} ${cls}">${body}</span>`;
}

// ---------- Toast ----------
let toastTimer;
function toast(text, undo, label = 'Undo') {
  const t = $('#toast');
  t.innerHTML = `<span>${esc(text)}</span>${undo ? `<button type="button" data-act="undo">${esc(label)}</button>` : ''}`;
  t.hidden = false;
  t._undo = undo;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (t.hidden = true), undo ? 6000 : 3200);
}

// ---------- Navigation ----------
// Phone: a tab bar (Closet, Today, Looks, Wishlist). Wide screens: a sidebar (Closet, Outfits, Calendar,
// Wishlist) with Today docked on the right, always visible. Outfits and Calendar are the two halves of Looks.
const WIDE = matchMedia('(min-width: 1080px)');
let current = 'closet'; // the screen's name in the address (#closet, #outfits…)

// On phones the four screens sit side by side in a pager (<main>, scroll-snap): swipe between them,
// or tap a tab and it slides. All four stay rendered so a swipe never shows a blank page.
const PAGES = ['closet', 'today', 'looks', 'wish'];
const pager = $('main');
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');

function viewOf(name) {
  return name === 'outfits' || name === 'calendar' ? 'looks' : name;
}

function setActive(name) {
  current = name;
  const view = viewOf(name);
  document.body.dataset.view = view;
  for (const b of $$('.tabs [data-view]')) b.toggleAttribute('aria-current', b.dataset.view === name || (b.dataset.view === 'looks' && view === 'looks'));
  $('#looks-title').textContent = looksMode === 'diary' ? 'Calendar' : 'Outfits';
  if (location.hash !== `#${name}`) history.replaceState(null, '', `${location.search}#${name}`);
}

// While a tab tap slides the pager, ignore the in-between positions (they'd flip the active tab).
let pageTarget = null;
let pageTargetTimer = 0;

function show(name, { instant = false } = {}) {
  if (!['closet', 'today', 'looks', 'outfits', 'calendar', 'wish'].includes(name)) name = 'closet';
  if (name === 'outfits') looksMode = 'book';
  if (name === 'calendar') looksMode = 'diary';
  if (name === 'looks') name = looksMode === 'diary' ? 'calendar' : 'outfits';
  if (WIDE.matches && name === 'today') name = 'closet';
  const view = viewOf(name);
  if (WIDE.matches) {
    for (const s of $$('.view')) s.hidden = !(s.id === `view-${view}` || s.id === 'view-today');
    setActive(name);
    render();
    window.scrollTo(0, 0);
    return;
  }
  for (const s of $$('.view')) s.hidden = false;
  const was = document.body.dataset.view;
  setActive(name);
  render();
  const i = PAGES.indexOf(view);
  if (was === view && !instant) return $(`#view-${view}`).scrollTo({ top: 0, behavior: 'smooth' });
  pageTarget = i;
  clearTimeout(pageTargetTimer);
  pageTargetTimer = setTimeout(() => (pageTarget = null), 900);
  pager.scrollTo({ left: i * pager.clientWidth, behavior: instant || reduceMotion.matches ? 'auto' : 'smooth' });
}
WIDE.addEventListener('change', () => show(current, { instant: true }));

let pageFrame = 0;
pager.addEventListener('scroll', () => {
  if (WIDE.matches) return;
  cancelAnimationFrame(pageFrame);
  pageFrame = requestAnimationFrame(() => {
    const w = Math.max(1, pager.clientWidth);
    if (pageTarget !== null) {
      if (Math.abs(pager.scrollLeft - pageTarget * w) > 2) return;
      pageTarget = null;
    }
    const view = PAGES[Math.round(pager.scrollLeft / w)];
    if (view && view !== document.body.dataset.view) {
      setActive(view === 'looks' ? (looksMode === 'diary' ? 'calendar' : 'outfits') : view);
      closeAllCams(document);
    }
  });
}, { passive: true });
addEventListener('resize', () => {
  if (!WIDE.matches) pager.scrollLeft = PAGES.indexOf(document.body.dataset.view) * pager.clientWidth;
});

// What's visible above Safari's toolbar and the keyboard, for the full-height sheets.
function trackViewport() {
  const vv = window.visualViewport;
  if (!vv) return;
  const set = () => {
    document.documentElement.style.setProperty('--vv-h', `${vv.height}px`);
    document.documentElement.style.setProperty('--vv-top', `${vv.offsetTop}px`);
  };
  vv.addEventListener('resize', set);
  vv.addEventListener('scroll', set);
  set();
}
trackViewport();

// Phones render every page (the pager shows them side by side); wide screens the one shown plus Today.
function render(view = document.body.dataset.view) {
  const all = !WIDE.matches;
  if (all || view === 'closet') renderCloset();
  if (all || view === 'today' || WIDE.matches) renderToday();
  if (all || view === 'looks') renderLooks();
  if (all || view === 'wish') renderWish();
  renderFilterSide();
  updateLogButtons();
}

// ---------- Today's log: header buttons and the reminder ----------
const CAM_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 8.5A2.5 2.5 0 0 1 6.5 6h1.6l1.4-2h5l1.4 2h1.6A2.5 2.5 0 0 1 20 8.5v8a2.5 2.5 0 0 1-2.5 2.5h-11A2.5 2.5 0 0 1 4 16.5Z"/><circle cx="12" cy="12.5" r="3.4"/></svg>';
const FLIP_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 9a7 7 0 0 1 12.2-2.8L19 8M19 4v4h-4M19 15a7 7 0 0 1-12.2 2.8L5 16M5 20v-4h4"/></svg>';
const LIB_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3.5" y="4.5" width="17" height="15" rx="3"/><circle cx="9" cy="10" r="1.8"/><path d="M4 17l5-4.5 4 3.5 3-2.5 4 3.5"/></svg>';
const PEN_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 19l1-4.2L15.6 5.2a2 2 0 0 1 2.8 0l.4.4a2 2 0 0 1 0 2.8L9.2 18 5 19ZM13.8 7l3.2 3.2"/></svg>';
const OUT_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M13.5 4.5h6v6M19.5 4.5 11 13M10 6H6.5A2 2 0 0 0 4.5 8v9.5a2 2 0 0 0 2 2H16a2 2 0 0 0 2-2V14"/></svg>';
const LINK_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/></svg>';
const CLIP_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5.5" y="5" width="13" height="15.5" rx="2.5"/><path d="M9 5V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v1M9 11h6M9 14.5h4"/></svg>';

function updateLogButtons() {
  const done = !!M.diaryFor(state, M.todayISO());
  for (const b of $$('.log-btn')) b.classList.toggle('done', done);
  const side = $('.side-log');
  if (side) side.textContent = done ? '✓ Today is logged' : 'Log today';
}

function logReminder() {
  const today = M.todayISO();
  if (M.diaryFor(state, today) || state.items.length < 2 || state.settings.remindHidden === today) return '';
  return `<div class="card remind"><span class="r-ic">${CAM_SVG}</span><span class="r-text"><b>Today's outfit</b><small>Snap it, tick the pieces</small></span>
    <button type="button" class="btn small primary" data-act="log">Log it</button><button type="button" class="x" data-act="hide-remind" aria-label="Not today">✕</button></div>`;
}

// ---------- Closet ----------
function installHint() {
  if (DEMO || standalone() || state.settings.installHintDismissed || !isIOS) return '';
  return `<div class="card hint stitch">
    <div>Share <span class="share-ic" aria-label="Share">⬆︎</span> → <b>Add to Home Screen</b>, so Safari keeps your closet.</div>
    <button type="button" class="x" data-act="hide-hint" aria-label="Hide">✕</button></div>`;
}

const FILTER_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 6.5h16M7 12h10M10 17.5h4"/></svg>';
let filters = F.emptyFilters(); // kept while you switch tabs
let pickingGoes = false; // "Pick a piece": the next tap in the closet chooses the "goes with" piece
let editingCombos = false;
const combos = () => F.cleanCombos(state.settings.savedFilters);
const setCombos = (list) => { state.settings.savedFilters = list; save(); };
const itemName = (id) => M.findItem(state, id)?.name || 'a piece';
const chipLabels = { typeLabel: (v) => TYPES.find((t) => t.id === v)?.label || v, moodLabel: (v) => MOOD_TAGS.find((m) => m.id === v)?.label || v, weatherLabel: (v) => WEATHER_TAGS.find((w) => w.id === v)?.label || v, itemName };

function renderCloset() {
  const body = $('#closet-body');
  const items = state.items;
  // The corner + hides while the closet is empty (remembered, so the next load paints it right away).
  document.documentElement.classList.toggle('closet-empty', !items.length);
  if (!DEMO) try { localStorage.setItem('cb-empty', items.length ? '0' : '1'); } catch {}
  if (!items.length) {
    body.innerHTML = `${installHint()}<div class="empty first"><button type="button" class="big-add" data-act="add" aria-label="Add your first piece"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg></button>
      <p>Add your first piece.</p><a class="link-quiet" href="?demo">or see a sample closet</a>${vineBreak()}</div>`;
    return;
  }
  if (filters.goes && !M.findItem(state, filters.goes)) filters.goes = null; // that piece was deleted
  const res = F.applyFilters(state, filters);
  const n = F.activeCount(filters);
  const list = combos();
  const on = F.comboMatching(list, filters);
  const active = F.activeChips(filters, chipLabels);
  body.innerHTML = `${installHint()}${WIDE.matches ? '' : logReminder()}
    ${DEMO ? '<div class="card hint demo">Sample closet, not saved · <a href="./">Start yours</a></div>' : ''}
    <div class="find-row"><label class="search"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6.5"/><path d="M16 16l4 4"/></svg><input id="closet-q" type="search" placeholder="Name, colour, tag…" value="${esc(filters.q)}" autocomplete="off" enterkeyhint="search" /></label>
      <button type="button" class="btn filter-btn" data-act="filter" aria-label="Filter${n ? `, ${n} on` : ''}">${FILTER_SVG}<span>Filter</span>${n ? `<b class="count">${n}</b>` : ''}</button></div>
    ${list.length ? `<div class="chips scroll combos" role="group" aria-label="Saved filters">${list.map((c) => `<button type="button" class="chip combo" data-combo="${c.id}" aria-pressed="${on === c.id}">★ ${esc(c.name)}</button>`).join('')}</div>` : ''}
    ${active.length ? `<div class="active-row">${active.map((c) => `<button type="button" class="chip on" data-unfilter="${c.group}|${esc(c.value)}" aria-label="Remove ${esc(c.label)}">${c.group === 'colour' ? `<i class="dot" style="background:${paletteById(c.value)?.hex}"></i>` : ''}${esc(c.label)}<span aria-hidden="true">✕</span></button>`).join('')}<button type="button" class="link" data-act="filter-clear">Clear all</button></div>` : ''}
    ${pickingGoes ? '<div class="card hint pick-hint">Tap a piece to see what goes with it. <button type="button" class="link" data-act="goes-cancel">Cancel</button></div>' : ''}
    ${!F.isEmpty(filters) ? `<p class="muted small result-count">${res.items.length} piece${res.items.length === 1 ? '' : 's'}${res.base ? ', best match first' : ''}</p>` : ''}
    ${res.items.length || res.base
      ? `<div class="grid">${res.base ? itemCard(res.base, 'is-base') : ''}${res.items.map((i) => itemCard(i)).join('')}</div>${res.items.length ? '' : empty('Nothing goes with it yet.', '<button type="button" class="btn small" data-act="filter-clear">Clear filters</button>')}`
      : empty('Nothing matches.', '<button type="button" class="btn small" data-act="filter-clear">Clear filters</button>')}
    <span class="garland end-garland" aria-hidden="true"></span>`;
  hydrate(body);
}

// One panel of filter choices: in a bottom sheet on phones, docked in the sidebar on PC.
function filterPanel() {
  const f = filters;
  const count = (g, v) => F.countFor(state, f, g, v);
  const chip = (g, v, label, extra = '') => {
    const pressed = g === 'goes' ? f.goes === v : f[g].includes(v);
    const c = count(g, v);
    return `<button type="button" class="chip" data-f="${g}|${esc(v)}" aria-pressed="${pressed}" ${!c && !pressed ? 'data-zero' : ''}>${extra}${esc(label)}<small>${c}</small></button>`;
  };
  const group = (title, inner) => `<div class="f-group"><h3>${title}</h3><div class="chips wrap">${inner}</div></div>`;
  const types = TYPES.filter((t) => state.items.some((i) => i.type === t.id));
  const list = combos();
  const on = F.comboMatching(list, f);
  const saved = `<div class="f-group"><h3>Saved${list.length ? ` <button type="button" class="link small" data-act="combos-edit">${editingCombos ? 'Done' : 'Edit'}</button>` : ''}</h3>
    <div class="chips wrap">${list.map((c) => editingCombos
      ? `<span class="combo-edit"><button type="button" class="chip" data-act="combo-rename" data-id="${c.id}" aria-label="Rename ${esc(c.name)}">✎ ${esc(c.name)}</button><button type="button" class="x small" data-act="combo-delete" data-id="${c.id}" aria-label="Delete ${esc(c.name)}">✕</button></span>`
      : `<button type="button" class="chip combo" data-combo="${c.id}" aria-pressed="${on === c.id}">★ ${esc(c.name)}</button>`).join('')}
    ${F.activeCount(f) && !on ? '<button type="button" class="chip add" data-act="combo-save">＋ Save these</button>' : ''}${!list.length && !F.activeCount(f) ? '<p class="muted small">Pick some filters, then save them here.</p>' : ''}</div></div>`;
  const goes = f.goes
    ? `<button type="button" class="chip" data-f="goes|${f.goes}" aria-pressed="true">${esc(itemName(f.goes))}<span aria-hidden="true"> ✕</span></button>`
    : '<button type="button" class="chip add" data-act="goes-pick">Pick a piece…</button>';
  return `${saved}
    ${group('Type', types.map((t) => chip('type', t.id, t.label)).join(''))}
    <div class="f-group"><h3>Colour</h3><div class="swatches f-sw">${F.closetColours(state.items).map((c) => `<button type="button" class="sw" data-f="colour|${c.id}" style="--c:${c.hex}" aria-pressed="${f.colour.includes(c.id)}" title="${esc(c.name)}" aria-label="${esc(c.name)}"><i></i><small>${esc(c.name)}</small></button>`).join('')}</div></div>
    ${group('Season & weather', WEATHER_TAGS.map((w) => chip('weather', w.id, w.label, `${w.emoji} `)).join(''))}
    ${group('Mood & occasion', MOOD_TAGS.map((m) => chip('mood', m.id, m.label, `${m.emoji} `)).join(''))}
    ${group('Status', F.STATUS.map((s) => chip('status', s.id, s.label, s.id === 'fav' ? '♥ ' : s.id === 'laundry' ? '🧺 ' : '')).join(''))}
    ${group('Worn', F.WORN.map((w) => chip('worn', w.id, w.label)).join(''))}
    ${group('Goes with', goes)}`;
}

function renderFilterSheet() {
  const d = $('#dlg-filter');
  if (!d.open) return;
  const n = F.applyFilters(state, filters).items.length;
  d.innerHTML = `<div class="sheet-head"><h2>Filter</h2><button type="button" class="x" data-close aria-label="Close">✕</button></div>
    <div class="sheet-body f-panel">${filterPanel()}</div>
    <div class="sheet-foot"><button type="button" class="btn ghost" data-act="filter-clear" ${F.activeCount(filters) ? '' : 'disabled'}>Clear all</button><button type="button" class="btn primary" data-act="filter-show">Show ${n}</button></div>`;
}

function renderFilterSide() {
  const el = $('#side-filter');
  if (!el) return;
  if (!WIDE.matches || !state.items.length) { el.innerHTML = ''; return; }
  const n = F.applyFilters(state, filters).items.length;
  el.innerHTML = `<div class="f-head"><b>Filter</b><span class="muted small">${n} piece${n === 1 ? '' : 's'}</span>${F.activeCount(filters) ? '<button type="button" class="link small" data-act="filter-clear">Clear all</button>' : ''}</div><div class="f-panel">${filterPanel()}</div>`;
}

// After any filter change: the closet, and whichever panel is showing.
function refreshFilters() {
  renderCloset();
  renderFilterSheet();
  renderFilterSide();
}

function openFilter() {
  if (WIDE.matches) { $('#side-filter')?.scrollIntoView({ block: 'nearest' }); return; }
  const d = $('#dlg-filter');
  openSheet(d);
  renderFilterSheet();
}

function startGoesPick() {
  pickingGoes = true;
  closeSheet($('#dlg-filter'));
  show('closet');
  renderCloset();
}

// An empty screen: one short line, at most one action.
const empty = (line, action = '') => `<div class="empty"><p>${line}</p>${action}${vineBreak()}</div>`;

function itemCard(i, extra = '') {
  const dots = (i.colours.length ? i.colours.slice(0, 3).map((c) => c.hex) : [i.colour]).map((h) => `<i style="background:${h}"></i>`).join('');
  return `<button type="button" class="item ${i.laundry ? 'is-laundry' : ''} ${extra}" data-item="${i.id}">
    <span class="frame">${pic(i)}<span class="fav-btn ${i.favourite ? 'on' : ''}" data-fav="${i.id}" role="switch" aria-checked="${i.favourite}" aria-label="Favourite">${i.favourite ? '♥' : '♡'}</span>${i.laundry ? '<span class="badge">🧺 in the wash</span>' : ''}${extra === 'is-base' ? '<span class="badge base">Matching this</span>' : ''}</span>
    <span class="name">${esc(i.name)}</span>
    <span class="meta"><span class="dots">${dots}</span>${esc(KIND_LABELS[i.kind] || '')}</span></button>`;
}

// ---------- Add (one + button: live camera, Add photo, Type it) ----------
function camBox(name) {
  return `<div class="cam off" data-cam="${name}"><video playsinline muted></video><p class="cam-msg">Starting the camera…</p>
    <button type="button" class="cam-flip" data-act="cam-flip" aria-label="Switch camera">${FLIP_SVG}</button>
    <button type="button" class="shutter" data-act="shutter" data-for="${name}" aria-label="Take the photo"></button></div>`;
}

function openAdd() {
  const d = $('#dlg-add');
  d.innerHTML = `<div class="sheet-head"><h2>Add a piece</h2><button type="button" class="x" data-close aria-label="Close">✕</button></div>
    <div class="sheet-body">${camBox('add')}
      <div class="add-alt"><button type="button" class="btn" data-act="add-photo">${LIB_SVG}Add photo</button><button type="button" class="btn" data-act="add-name">${PEN_SVG}Type it</button><button type="button" class="btn span2" data-act="add-link-open">${LINK_SVG}From a shop link</button></div>
      <form id="add-link-form" class="add-row" hidden><input id="add-link" type="url" inputmode="url" placeholder="Paste a shop link" autocomplete="off" enterkeyhint="go" />
        <button type="button" class="btn" data-act="add-link-paste" aria-label="Paste">${CLIP_SVG}</button><button class="btn primary" type="submit" disabled>Add</button></form></div>`;
  openSheet(d);
  openCam($('[data-cam]', d), 'environment');
}

// The library (or the camera app): resolves with the picked image.
function pickImage() {
  return new Promise((resolve) => {
    const input = $('#file-photo');
    input.value = '';
    input.onchange = () => resolve(input.files?.[0] || null);
    input.click();
  });
}

async function pickPhoto() {
  const file = await pickImage();
  closeSheet($('#dlg-add'));
  if (file) addFromBlob(file);
}

// Photos are stored on the device (IndexedDB), or only in memory in the sample closet.
async function storePhoto(photoId, rec) {
  if (DEMO) photoURLs.set(photoId, { thumb: URL.createObjectURL(rec.thumb), cutout: rec.cutout ? URL.createObjectURL(rec.cutout) : null, original: rec.original });
  else {
    await db.putPhoto(photoId, rec);
    forgetPhoto(photoId);
  }
}
function dropPhoto(photoId) {
  if (!photoId) return;
  forgetPhoto(photoId);
  if (!DEMO) db.deletePhoto(photoId);
}

// A new piece from a photo (taken in the sheet or picked): kept as taken, Crop is in the editor.
async function addFromBlob(blob) {
  toast('Opening your photo…');
  try {
    const { original, w, h } = await importPhoto(blob);
    const photoId = `p${M.newId()}`;
    const { thumb, colours } = await renderPhoto(original, null);
    await storePhoto(photoId, { original, thumb, cutout: null, w, h });
    $('#toast').hidden = true;
    openItem(null, { photoId, colours, colour: colours[0]?.hex || '#f0a3b6', type: 'top', kind: 'tshirt', name: '' });
  } catch (err) {
    toast(err.message || 'That photo could not be opened');
  }
}

// ---------- Item editor ----------
let draft = null; // the item being edited (a copy)

function openItem(id, fresh) {
  const it = id ? M.findItem(state, id) : null;
  draft = it ? JSON.parse(JSON.stringify(it)) : { id: null, name: '', type: 'top', kind: 'tshirt', colour: '#f0a3b6', pattern: 'plain', colour2: null, credit: null, colours: [], weather: [], moods: [], tags: [], photoId: null, crop: null, useCutout: false, laundry: false, favourite: false, notes: '', ...fresh };
  closeSheet($('#dlg-add'));
  renderItemSheet();
  openSheet($('#dlg-item'));
  if (!id && !draft.photoId) setTimeout(() => $('#item-name')?.focus(), 250);
}

function renderItemSheet() {
  const d = $('#dlg-item');
  const it = draft;
  const type = TYPES.find((t) => t.id === it.type) || TYPES[0];
  const worn = it.id ? M.timesWorn(state, it.id) : 0;
  const last = it.id ? M.lastWorn(state).get(it.id) : null;
  const tagChips = (list, chosen, attr) => list.map((t) => `<button type="button" class="chip" ${attr}="${t.id}" aria-pressed="${chosen.includes(t.id)}">${t.emoji} ${esc(t.label)}</button>`).join('');
  const custom = [...new Set([...state.customTags, ...it.tags])];
  d.innerHTML = `<div class="sheet-head"><h2>${it.id ? esc(it.name) : 'New piece'}</h2><button type="button" class="x" data-close aria-label="Close">✕</button></div>
  <div class="sheet-body">
    <div class="item-hero">
      <div class="hero-pic">${pic(it, 'xl')}</div>
      ${it.photoId ? `<div class="row center">
        <button type="button" class="btn small" data-act="crop">✂️ Crop</button>
        <label class="toggle small"><input type="checkbox" id="item-cut" ${it.useCutout ? 'checked' : ''}/><span>Remove background</span></label></div>`
        : `<div class="row center"><button type="button" class="btn small" data-act="find-pic">🔎 Find a picture</button></div>`}
      ${it.credit ? `<p class="credit">Photo: ${esc(it.credit.text)}${it.credit.url ? ` · <a href="${esc(it.credit.url)}" target="_blank" rel="noopener">source</a>` : ''}<br /><button type="button" class="link" data-act="find-pic">Find another</button> · <button type="button" class="link" data-act="drop-photo">Use the drawing</button></p>` : ''}
    </div>
    <label class="field"><span>Name</span><input id="item-name" type="text" placeholder="e.g. Pink cardigan" value="${esc(it.name)}" autocomplete="off" enterkeyhint="done" /></label>
    <div class="field"><span>Type</span><div class="types">${TYPES.map((t) => `<button type="button" class="type" data-type="${t.id}" aria-pressed="${t.id === it.type}">${iconSVG(t.kinds[0], t.id === it.type ? it.colour : '#efe3cc', { size: 34 })}<small>${t.one}</small></button>`).join('')}</div></div>
    <div class="field"><span>${it.photoId ? 'Kind' : 'Kind (its drawing)'}</span><div class="chips wrap">${type.kinds.map((k) => `<button type="button" class="chip kind" data-kind="${k}" aria-pressed="${k === it.kind}">${iconSVG(k, it.colour, { size: 22 })}${KIND_LABELS[k]}</button>`).join('')}</div></div>
    <div class="field"><span>Colour${it.colours.length ? ' <small>(read from the photo)</small>' : ''}</span>
      ${it.colours.length ? `<div class="swatches found">${it.colours.map((c) => `<button type="button" class="sw" data-colour="${c.hex}" style="--c:${c.hex}" aria-pressed="${c.hex === it.colour}" title="${esc(c.name)}"><i></i><small>${esc(c.name)}</small></button>`).join('')}</div>` : ''}
      <div class="swatches">${PALETTE.map((p) => `<button type="button" class="sw dot" data-colour="${p.hex}" style="--c:${p.hex}" aria-pressed="${p.hex === it.colour}" title="${p.name}" aria-label="${p.name}"><i></i></button>`).join('')}</div></div>
    ${it.photoId ? '' : `<div class="field"><span>Pattern</span><div class="chips wrap">${PATTERNS.map((p) => `<button type="button" class="chip" data-pattern="${p.id}" aria-pressed="${p.id === (it.pattern || 'plain')}">${esc(p.label)}</button>`).join('')}</div>
      ${it.pattern && it.pattern !== 'plain' ? `<div class="swatches second"><small>Second colour</small>${PALETTE.map((p) => `<button type="button" class="sw dot" data-colour2="${p.hex}" style="--c:${p.hex}" aria-pressed="${p.hex === (it.colour2 || defaultColour2(it.pattern, it.colour))}" title="${p.name}" aria-label="${p.name}"><i></i></button>`).join('')}</div>` : ''}</div>`}
    <div class="field"><span>Weather & season</span><div class="chips wrap">${tagChips(WEATHER_TAGS, it.weather, 'data-weather')}</div></div>
    <div class="field"><span>Mood, style & occasion</span><div class="chips wrap">${tagChips(MOOD_TAGS, it.moods, 'data-mood')}</div></div>
    <div class="field"><span>Your own tags</span><div class="chips wrap">${custom.map((t) => `<button type="button" class="chip" data-tag="${esc(t)}" aria-pressed="${it.tags.includes(t)}"># ${esc(t)}</button>`).join('')}
      <input id="item-tag" class="tag-input" type="text" placeholder="+ new tag" enterkeyhint="done" autocomplete="off" /></div></div>
    <div class="row">
      <label class="toggle"><input type="checkbox" id="item-laundry" ${it.laundry ? 'checked' : ''}/><span>🧺 In the laundry</span></label>
      <label class="toggle"><input type="checkbox" id="item-fav" ${it.favourite ? 'checked' : ''}/><span>♥ Favourite</span></label>
    </div>
    <label class="field"><span>Notes</span><textarea id="item-notes" rows="2" placeholder="Size, where it's from, how to wash it…">${esc(it.notes)}</textarea></label>
    ${it.id ? `<p class="muted small">Worn ${worn} time${worn === 1 ? '' : 's'}${last ? `, last on ${prettyDate(last)}` : ''}. <button type="button" class="link" data-act="goes-this">What goes with this?</button></p>` : ''}
  </div>
  <div class="sheet-foot">
    ${it.id ? '<button type="button" class="btn ghost danger" data-act="delete-item">Delete</button>' : '<span></span>'}
    <button type="button" class="btn primary" data-act="save-item">${it.id ? 'Save' : 'Add to closet'}</button>
  </div>`;
  hydrate(d);
}

function readItemFields() {
  if (!draft) return;
  const name = $('#item-name');
  if (name) draft.name = name.value;
  const notes = $('#item-notes');
  if (notes) draft.notes = notes.value;
  draft.laundry = !!$('#item-laundry')?.checked;
  draft.favourite = !!$('#item-fav')?.checked;
}

// An add button next to a text box is off (muted) while the box is empty.
function syncAddButton(input) {
  const b = input?.form?.querySelector('[type=submit]');
  if (b) b.disabled = !input.value.trim();
}

// Typing a name (with no photo) picks the drawing and colour as you go.
document.addEventListener('input', (e) => {
  if (e.target.id === 'wish-q' || e.target.id === 'add-link') syncAddButton(e.target);
  if (e.target.id === 'closet-q') {
    filters = { ...filters, q: e.target.value };
    const pos = e.target.selectionStart;
    renderCloset();
    renderFilterSide();
    const q = $('#closet-q');
    q.focus();
    try { q.setSelectionRange(pos, pos); } catch {}
  }
});
document.addEventListener('change', async (e) => {
  if (e.target.id === 'item-name' && draft && !draft.photoId && !draft.id) {
    const k = guessKind(e.target.value);
    const cs = guessColours(e.target.value);
    const c = cs[0] || guessColour(e.target.value);
    const p = guessPattern(e.target.value);
    readItemFields();
    if (p) {
      draft.pattern = p;
      draft.colour2 = cs[1] ? paletteById(cs[1]).hex : null;
    }
    if (k) {
      draft.kind = k;
      draft.type = typeOf(k);
      if (!draft.weather.length) draft.weather = suggestedWeather(k);
      if (!draft.moods?.length) draft.moods = suggestedMoods(k);
    }
    if (c) draft.colour = paletteById(c).hex;
    if (k || c || p) renderItemSheet();
  }
  if (e.target.id === 'item-cut' && draft) {
    readItemFields();
    draft.useCutout = e.target.checked;
    if (draft.useCutout) await refreshPhoto(true);
    renderItemSheet();
  }
});

async function getPhotoRec(photoId) {
  if (DEMO) {
    const u = photoURLs.get(photoId);
    return u ? { original: u.original } : null;
  }
  return db.getPhoto(photoId);
}

// Re-make the thumbnail / cut-out after a crop or switching background removal on.
async function refreshPhoto(withCutout) {
  const rec = await getPhotoRec(draft.photoId);
  if (!rec) return;
  toast(withCutout ? 'Finding the edges…' : 'Updating…');
  await new Promise((r) => setTimeout(r, 30));
  const out = await renderPhoto(rec.original, draft.crop, { cutout: withCutout });
  if (withCutout && (out.kept < 0.06 || out.kept > 0.97)) {
    toast('Couldn’t find the edges. It works best on a plain bed, wall or floor.');
    draft.useCutout = false;
  } else $('#toast').hidden = true;
  draft.colours = out.colours;
  if (out.colours[0]) draft.colour = out.colours[0].hex;
  if (DEMO) {
    photoURLs.set(draft.photoId, { thumb: URL.createObjectURL(out.thumb), cutout: out.cutout ? URL.createObjectURL(out.cutout) : null, original: rec.original });
  } else {
    await db.putPhoto(draft.photoId, { ...rec, thumb: out.thumb, cutout: out.cutout || rec.cutout || null });
    forgetPhoto(draft.photoId);
  }
}

function saveItem() {
  readItemFields();
  const t = $('#item-tag')?.value.trim();
  if (t) addTag(t);
  if (!draft.name.trim()) draft.name = draft.photoId ? `${nearestColour(draft.colour).name} ${KIND_LABELS[draft.kind].toLowerCase()}` : '';
  if (!draft.name.trim()) {
    toast('Give it a name first');
    $('#item-name')?.focus();
    return;
  }
  const isNew = !draft.id;
  const oldPhoto = isNew ? null : M.findItem(state, draft.id)?.photoId;
  if (oldPhoto && oldPhoto !== draft.photoId && !DEMO) { forgetPhoto(oldPhoto); db.deletePhoto(oldPhoto); }
  if (isNew) M.addItem(state, draft);
  else M.updateItem(state, draft.id, draft);
  save();
  closeSheet($('#dlg-item'));
  render();
  toast(isNew ? `${draft.name} added 🌷` : 'Saved');
  if (isNew) askPersist();
  draft = null;
}

function addTag(raw) {
  const t = raw.trim().toLowerCase().replace(/^#/, '').slice(0, 24);
  if (!t) return;
  if (!draft.tags.includes(t)) draft.tags.push(t);
  if (!state.customTags.includes(t)) state.customTags.push(t);
}

async function deleteItem() {
  const it = M.findItem(state, draft.id);
  const snapshot = JSON.parse(JSON.stringify(state));
  M.removeItem(state, draft.id);
  save();
  closeSheet($('#dlg-item'));
  render();
  toast(`${it.name} deleted`, () => {
    state = snapshot;
    save();
    render();
  });
  // The photo stays until the toast is gone, so Undo can bring it back.
  if (it.photoId && !DEMO) setTimeout(() => { if (!M.findItem(state, it.id)) db.deletePhoto(it.photoId); }, 7000);
}

// ---------- Find a picture (Openverse) ----------
let findState = null; // { query, results, status: '' | 'loading' | 'none' | 'limit' | 'error', error }

function openFind() {
  readItemFields();
  findState = { query: clothingQuery(draft.name, KIND_LABELS[draft.kind]), name: draft.name, results: [], status: '' };
  renderFind();
  openSheet($('#dlg-find'));
  if (findState.query) runFind();
}

function renderFind() {
  const d = $('#dlg-find');
  const f = findState;
  const left = searchesLeft(state.settings.openverse, M.todayISO());
  const msg = {
    loading: '<p class="find-msg">Looking…</p>',
    none: '<p class="find-msg">No clothes photos came up. Try one simple word, like “cardigan”.</p>',
    limit: `<p class="find-msg">That's today's ${DAILY_LIMIT} searches used up (Openverse is free and keeps it small). Try again tomorrow, or keep the drawing for now.</p>`,
    error: `<p class="find-msg">Couldn't reach Openverse${f.error ? `: ${esc(f.error)}` : ''}.</p>`,
  }[f.status] || '';
  d.innerHTML = `<div class="sheet-head"><h2>Find a picture</h2><button type="button" class="x" data-close aria-label="Close">✕</button></div>
  <div class="sheet-body">
    <form class="add-row" onsubmit="return false"><input id="find-q" type="search" value="${esc(f.query)}" placeholder="e.g. cardigan" enterkeyhint="search" autocomplete="off" /><button type="submit" class="btn primary small" data-act="find-go">Search</button></form>
    <p class="muted small">Clothes photos from Openverse · only these words are sent · ${left} left today</p>
    ${msg}
    <div class="find-grid">${f.results.map((r, i) => `<button type="button" class="find-pic" data-ov="${i}" aria-label="Use ${esc(r.title)}"><img src="${esc(r.thumb)}" alt="" loading="lazy" crossorigin="anonymous" /><small>${esc(r.creator || r.title)}</small></button>`).join('')}</div>
  </div>`;
}

async function runFind() {
  const today = M.todayISO();
  if (!findState?.query) return;
  if (searchesLeft(state.settings.openverse, today) <= 0) { findState.status = 'limit'; return renderFind(); }
  findState.status = 'loading';
  findState.results = [];
  renderFind();
  try {
    const res = await fetch(searchURL(findState.query));
    state.settings.openverse = countSearch(state.settings.openverse, today);
    save();
    if (res.status === 429) {
      state.settings.openverse = { day: today, count: DAILY_LIMIT };
      findState.status = 'limit';
    } else if (!res.ok) throw new Error(`it answered ${res.status}`);
    else {
      findState.results = rankClothing(parseResults(await res.json()), `${findState.name || ''} ${findState.query}`);
      findState.status = findState.results.length ? '' : 'none';
    }
  } catch (err) {
    findState.status = 'error';
    findState.error = navigator.onLine === false ? 'you seem to be offline' : err.message;
  }
  if ($('#dlg-find').open) renderFind();
}

// A picked photo is stored like one you took: on the phone, croppable, cut-out-able.
async function pickFound(i) {
  const r = findState.results[i];
  if (!r || !draft) return;
  toast('Fetching the picture…');
  try {
    const res = await fetch(r.thumb);
    if (!res.ok) throw new Error('That picture could not be fetched');
    const { original, w, h } = await importPhoto(await res.blob());
    const { thumb, colours } = await renderPhoto(original, null);
    await dropDraftPhoto();
    const photoId = `p${M.newId()}`;
    if (!DEMO) await db.putPhoto(photoId, { original, thumb, cutout: null, w, h });
    else photoURLs.set(photoId, { thumb: URL.createObjectURL(thumb), cutout: null, original });
    Object.assign(draft, { photoId, colours, crop: null, useCutout: false, credit: creditFor(r) });
    // Keep the colour the name asked for ("pink cardigan"); otherwise take it from the picture.
    if (!guessColours(draft.name).length && colours[0]) draft.colour = colours[0].hex;
    $('#toast').hidden = true;
    closeSheet($('#dlg-find'));
    renderItemSheet();
  } catch (err) {
    toast(err.message || 'That picture could not be used');
  }
}

// Back to the drawing: forget a picture the saved item doesn't use.
async function dropDraftPhoto() {
  const old = draft.photoId;
  Object.assign(draft, { photoId: null, credit: null, crop: null, useCutout: false, colours: [] });
  if (old && M.findItem(state, draft.id)?.photoId !== old) {
    forgetPhoto(old);
    if (!DEMO) await db.deletePhoto(old);
  }
}

// ---------- Crop ----------
// The frame stays put on screen and the photo moves under it: pinch or wheel to zoom, drag to pan,
// double-tap to zoom in/out, corners to reshape the frame (it re-centres when you let go).
// Only a 0..1 rectangle is stored; the original photo is never cut.
let cropState = null;
const CROP_HINT = 'cb-crop-hint';
async function openCrop() {
  readItemFields();
  const rec = await getPhotoRec(draft.photoId);
  if (!rec) return;
  const { img, url } = await loadImage(rec.original);
  const W = img.naturalWidth || 1, H = img.naturalHeight || 1;
  cropState = { url, W, H, crop: normaliseCrop(draft.crop), view: null, stage: { w: 0, h: 0 } };
  const touch = matchMedia('(pointer: coarse)').matches;
  const hint = localStorage.getItem(CROP_HINT) ? '' : `<p class="crop-hint">${touch ? 'Pinch to zoom, drag corners to crop' : 'Scroll to zoom, drag corners to crop'}</p>`;
  const d = $('#dlg-crop');
  d.innerHTML = `<div class="sheet-head"><h2>Crop</h2><button type="button" class="x" data-act="crop-cancel" aria-label="Cancel">✕</button></div>
    <div class="sheet-body"><div class="crop-stage"><img src="${url}" alt="" draggable="false" />
      <div class="crop-frame"><b data-h="nw"></b><b data-h="ne"></b><b data-h="sw"></b><b data-h="se"></b></div>${hint}</div>
      <label class="crop-zoom"><span aria-hidden="true">−</span><input type="range" min="0" max="1000" value="0" aria-label="Zoom" /><span aria-hidden="true">＋</span></label>
      <p class="muted small center">The full photo is kept, so you can change this any time.</p></div>
    <div class="sheet-foot"><button type="button" class="btn ghost" data-act="crop-reset">Whole photo</button><button type="button" class="btn primary" data-act="crop-done">Done</button></div>`;
  openSheet(d);
  const stage = $('.crop-stage', d);
  layoutCrop();
  bindCrop(stage);
}

// Measure the stage and fit the current crop into it (on open, on rotation, after a corner is let go).
function layoutCrop(settle = false) {
  if (!cropState) return;
  const stage = $('#dlg-crop .crop-stage');
  const r = { width: stage.clientWidth, height: stage.clientHeight }; // not the rect: the sheet may still be sliding in
  cropState.stage = { w: r.width, h: r.height };
  if (cropState.view) cropState.crop = cropFromView(cropState.view, cropState.W, cropState.H);
  cropState.view = fitView(cropState.crop, cropState.W, cropState.H, r.width, r.height, r.width < 420 ? 22 : 34);
  paintCrop(settle);
}

function paintCrop(settle = false) {
  const d = $('#dlg-crop');
  const { view: v, W, H } = cropState;
  const img = $('.crop-stage img', d), frame = $('.crop-frame', d);
  d.querySelector('.crop-stage').classList.toggle('settle', settle);
  Object.assign(img.style, { width: `${v.s * W}px`, height: `${v.s * H}px`, transform: `translate3d(${v.tx}px, ${v.ty}px, 0)` });
  Object.assign(frame.style, { left: `${v.frame.x}px`, top: `${v.frame.y}px`, width: `${v.frame.w}px`, height: `${v.frame.h}px` });
  $('.crop-zoom input', d).value = Math.round(zoomLevel(v, W, H) * 1000);
}

function cropSeen() {
  if (localStorage.getItem(CROP_HINT)) return;
  localStorage.setItem(CROP_HINT, '1');
  const h = $('#dlg-crop .crop-hint');
  if (h) { h.classList.add('gone'); setTimeout(() => h.remove(), 400); }
}

function bindCrop(stage) {
  const pts = new Map(); // pointerId → {x, y} in stage px
  let g = null; // the gesture: { mode: 'pan' | 'pinch' | 'resize', ... }
  let tap = null; // the last quick tap, for double-tap
  const at = (e) => { const r = stage.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
  const set = (v) => { cropState.view = v; paintCrop(); };
  const W = () => cropState.W, H = () => cropState.H;
  const twoFinger = () => {
    const [a, b] = [...pts.values()];
    return { d: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)), m: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 } };
  };
  const startPan = (p) => ({ mode: 'pan', p0: p, v0: cropState.view, t0: performance.now(), moved: 0 });

  stage.addEventListener('pointerdown', (e) => {
    if (!cropState || e.button > 0) return;
    e.preventDefault();
    cropSeen();
    try { stage.setPointerCapture(e.pointerId); } catch {}
    const p = at(e);
    pts.set(e.pointerId, p);
    if (pts.size === 2) {
      const { d, m } = twoFinger();
      g = { mode: 'pinch', d0: d, m0: m, v0: cropState.view };
    } else if (pts.size === 1) {
      const h = e.target.closest('[data-h]')?.dataset.h;
      g = h ? { mode: 'resize', h, p0: p, v0: cropState.view } : startPan(p);
    }
  });
  stage.addEventListener('pointermove', (e) => {
    if (!g || !pts.has(e.pointerId)) return;
    const p = at(e);
    pts.set(e.pointerId, p);
    if (g.mode === 'pinch' && pts.size >= 2) {
      const { d, m } = twoFinger();
      set(panView(zoomAt(g.v0, d / g.d0, g.m0.x, g.m0.y, W(), H()), m.x - g.m0.x, m.y - g.m0.y, W(), H()));
    } else if (g.mode === 'pan') {
      g.moved = Math.max(g.moved, Math.hypot(p.x - g.p0.x, p.y - g.p0.y));
      set(panView(g.v0, p.x - g.p0.x, p.y - g.p0.y, W(), H()));
    } else if (g.mode === 'resize') {
      set(resizeFrame(g.v0, g.h, p.x - g.p0.x, p.y - g.p0.y, W(), H(), cropState.stage.w, cropState.stage.h));
    }
  });
  const end = (e) => {
    if (!pts.has(e.pointerId)) return;
    const p = pts.get(e.pointerId);
    pts.delete(e.pointerId);
    if (!g || !cropState) return;
    if (g.mode === 'resize') { g = null; return layoutCrop(true); } // re-centre the new shape, zoomed to fit
    if (g.mode === 'pinch') { g = pts.size === 1 ? startPan([...pts.values()][0]) : null; return; } // one finger left: keep panning
    // A quick tap: two in a row zoom in on that spot, or back out if already zoomed.
    if (e.type === 'pointerup' && g.moved < 8 && performance.now() - g.t0 < 300) {
      const now = performance.now();
      if (tap && now - tap.t < 320 && Math.hypot(p.x - tap.x, p.y - tap.y) < 30) {
        tap = null;
        const v = cropState.view;
        const zoomed = v.s > minScale(v, W(), H()) * 1.15;
        cropState.view = zoomed ? setZoomLevel(v, 0, W(), H()) : zoomAt(v, 2.5, p.x, p.y, W(), H());
        paintCrop(true);
      } else tap = { t: now, x: p.x, y: p.y };
    }
    g = null;
  };
  stage.addEventListener('pointerup', end);
  stage.addEventListener('pointercancel', end);
  stage.addEventListener('wheel', (e) => {
    if (!cropState) return;
    e.preventDefault();
    cropSeen();
    const p = at(e);
    set(zoomAt(cropState.view, Math.exp(-e.deltaY * (e.deltaMode ? 0.05 : 0.0018)), p.x, p.y, W(), H()));
  }, { passive: false });
  const slider = $('#dlg-crop .crop-zoom input');
  slider.addEventListener('input', () => { cropSeen(); set(setZoomLevel(cropState.view, slider.value / 1000, W(), H())); });
}
addEventListener('resize', () => { if (cropState?.view && $('#dlg-crop').open) layoutCrop(); });

async function finishCrop(apply) {
  closeSheet($('#dlg-crop'));
  if (apply) {
    const c = cropFromView(cropState.view, cropState.W, cropState.H);
    draft.crop = isFull(c) ? null : c;
    await refreshPhoto(draft.useCutout);
    renderItemSheet();
  }
  URL.revokeObjectURL(cropState.url);
  cropState = null;
}

// ---------- Weather ----------
async function loadWeather(force = false) {
  const s = state.settings;
  const today = M.todayISO();
  if (s.manualWeather?.date === today) {
    weather = manualWeather(s.manualWeather.bucket, s.manualWeather.rain);
    return;
  }
  if (!s.place) return;
  if (!force && s.forecast?.date === today && s.forecast.lat === s.place.lat) {
    weather = s.forecast.weather;
    return;
  }
  try {
    const res = await fetch(forecastURL(s.place.lat, s.place.lon));
    if (!res.ok) throw new Error(`weather service said ${res.status}`);
    weather = readForecast(await res.json());
    s.forecast = { date: today, lat: s.place.lat, weather };
    weatherError = '';
    save();
  } catch (e) {
    weatherError = navigator.onLine === false ? 'You are offline: pick the weather by hand.' : `Couldn't get the weather (${e.message}).`;
    if (s.forecast?.weather) weather = s.forecast.weather;
  }
}

function useMyLocation() {
  if (!navigator.geolocation) return toast('This browser can’t share your location; search for your town instead.');
  toast('Finding you…');
  navigator.geolocation.getCurrentPosition(
    async (pos) => {
      state.settings.place = { name: 'Here', lat: pos.coords.latitude, lon: pos.coords.longitude };
      delete state.settings.manualWeather;
      save();
      closeSheet($('#dlg-place'));
      await loadWeather(true);
      $('#toast').hidden = true;
      outfit = null;
      renderToday();
    },
    () => toast('Location was not allowed; search for your town instead.'),
    { timeout: 12000, maximumAge: 3600000 },
  );
}

function openPlace() {
  const d = $('#dlg-place');
  const w = state.settings.manualWeather;
  d.innerHTML = `<div class="sheet-head"><h2>Today's weather</h2><button type="button" class="x" data-close aria-label="Close">✕</button></div>
  <div class="sheet-body">
    <button type="button" class="btn primary wide" data-act="locate">📍 Use where I am</button>
    <form id="place-form" class="row"><input id="place-q" type="search" placeholder="…or search your town" autocomplete="off" enterkeyhint="search" /><button class="btn" type="submit">Search</button></form>
    <div id="place-results"></div>
    <div class="field"><span>Or just say how it feels</span><div class="chips wrap">
      ${BUCKETS.map((b) => `<button type="button" class="chip" data-bucket="${b.id}" aria-pressed="${w?.bucket === b.id}">${{ hot: '🔥', warm: '🌤️', mild: '🍃', cold: '🧣' }[b.id]} ${b.label}</button>`).join('')}
      <button type="button" class="chip" data-rain aria-pressed="${!!w?.rain}">☔ Rainy</button></div></div>
    <p class="muted small">Weather: <a href="https://open-meteo.com/" target="_blank" rel="noopener">Open-Meteo</a>. Only a rough location is sent.</p>
  </div>`;
  openSheet(d);
}

async function searchPlace(q) {
  const box = $('#place-results');
  box.innerHTML = '<p class="muted small">Looking…</p>';
  try {
    const res = await fetch(geocodeURL(q));
    const places = parsePlaces(await res.json());
    box.innerHTML = places.length
      ? places.map((p, i) => `<button type="button" class="list-btn" data-place="${i}">${esc(p.name)}</button>`).join('')
      : '<p class="muted small">No town found by that name.</p>';
    box._places = places;
  } catch {
    box.innerHTML = '<p class="muted small">Couldn’t search (offline?). Pick the weather below instead.</p>';
  }
}

function setManual(bucket, rain) {
  const prev = state.settings.manualWeather;
  state.settings.manualWeather = { date: M.todayISO(), bucket: bucket ?? prev?.bucket ?? weather?.bucket ?? 'mild', rain: rain ?? prev?.rain ?? false };
  weather = manualWeather(state.settings.manualWeather.bucket, state.settings.manualWeather.rain);
  save();
  outfit = null;
}

// ---------- Today: flat-lay ----------
function ctx(seed) {
  return makeContext(state, { weather, mood: state.settings.mood, seed });
}

function weatherCard() {
  const unit = state.settings.unit || 'C';
  if (!weather) {
    return `<button type="button" class="card weather none" data-act="place"><span class="w-emoji">🌤️</span><span><b>Set the weather</b><br><small>${esc(weatherError || 'Your town, or pick it by hand')}</small></span></button>`;
  }
  const where = state.settings.manualWeather?.date === M.todayISO() ? 'picked by you' : state.settings.place?.name || '';
  const range = weather.manual ? '' : ` · ${showTemp(weather.lowC, unit)}–${showTemp(weather.highC, unit)}`;
  const big = weather.manual ? BUCKETS.find((b) => b.id === weather.bucket).label : showTemp(weather.tempC, unit);
  const what = weather.manual ? (weather.rain ? 'and rainy' : '') : weather.label;
  const tip = { hot: 'light & breezy', warm: 'easy layers', mild: 'bring a layer', cold: 'bundle up' }[weather.bucket] + (weather.rain ? ' · ☔' : '');
  return `<button type="button" class="card weather stitch" data-act="place"><span class="w-emoji">${weather.emoji}</span>
    <span class="w-text"><span class="w-line"><b>${big}</b> ${esc(what)}</span><small>${esc([tip, where, range.replace(' · ', ''), weatherError ? 'offline copy' : ''].filter(Boolean).join(' · '))}</small></span>
    <span class="w-change">Change</span></button>`;
}

function moodPicker() {
  const m = state.settings.mood;
  return `<div class="chips scroll mood" role="group" aria-label="Mood">
    <button type="button" class="chip" data-pick-mood="" aria-pressed="${!m}">✿ Any mood</button>
    ${MOOD_TAGS.map((t) => `<button type="button" class="chip" data-pick-mood="${t.id}" aria-pressed="${m === t.id}">${t.emoji} ${t.label}</button>`).join('')}</div>`;
}

const LOCK_SVG = (on) => `<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5.5" y="10.5" width="13" height="9.5" rx="2.5"/><path d="${on ? 'M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5' : 'M8.5 10.5V8a3.5 3.5 0 0 1 6.6-1.6'}"/></svg>`;
const SLOT_ORDER = ['accessory', 'outer', 'top', 'dress', 'bottom', 'shoes', 'bag'];

// The outfit laid out as worn (layout.js): pieces overlap like clothes stacked on a bed.
// With controls, tapping a piece swaps it, and a strip under the board has ↻ and lock per piece.
// Where each piece sits: the automatic layout, with any pieces moved by hand (arrange) on top.
function outfitBoxes(pieces, arrange) {
  const byId = new Map(state.items.map((i) => [i.id, i]));
  const present = Object.fromEntries(
    Object.entries(pieces)
      .filter(([, id]) => byId.has(id))
      .map(([slot, id]) => {
        const it = byId.get(id);
        return [slot, { kind: it.kind, photo: !!it.photoId && !it.useCutout }];
      }),
  );
  return { byId, present, boxes: applyArrange(layoutOutfit(present), arrange) };
}

function flatlay(pieces, { controls = false, small = false, arrange = null, arranging = false } = {}) {
  const { byId, present, boxes } = outfitBoxes(pieces, arrange);
  const out = boxes
    .map((b) => {
      const it = byId.get(pieces[b.slot]);
      const inner = `${pic(it)}`;
      const style = `left:${b.left}%;top:${b.top}%;width:${b.width}%;z-index:${b.z};--r:${b.rotate}deg`;
      if (arranging) return `<div class="piece movable" style="${style}" data-slot="${b.slot}">${inner}<i class="rz" data-rz aria-hidden="true"></i></div>`;
      return controls
        ? `<button type="button" class="piece ${locks[b.slot] ? 'locked' : ''}" style="${style}" data-shuffle="${b.slot}" aria-label="Another ${SLOT_LABEL[b.slot]}">${inner}</button>`
        : `<div class="piece" style="${style}">${inner}</div>`;
    })
    .join('');
  const board = `<div class="board ${small ? 'small' : ''} ${arranging ? 'arranging' : ''}"><span class="board-flower" aria-hidden="true"></span>${out}</div>`;
  if (!controls) return board;
  if (arranging) return `${board}<div class="arrange-bar"><span class="muted small">Drag to move · corner to resize</span><button type="button" class="btn small" data-act="arrange-reset">Auto layout</button><button type="button" class="btn small primary" data-act="arrange-done">Done</button></div>`;
  const strip = SLOT_ORDER.filter((s) => present[s])
    .map((s) => `<span class="slot-ctl ${locks[s] ? 'locked' : ''}">${pic(byId.get(pieces[s]), 'tiny')}<small>${SLOT_LABEL[s]}</small>
      <button type="button" data-shuffle="${s}" aria-label="Another ${SLOT_LABEL[s]}">↻</button><button type="button" data-lock="${s}" aria-pressed="${!!locks[s]}" aria-label="Keep this ${SLOT_LABEL[s]}">${LOCK_SVG(!!locks[s])}</button></span>`)
    .join('');
  return `${board}<div class="slot-strip">${strip}</div>`;
}

function ensureOutfit() {
  if (outfit && Object.values(outfit.pieces).every((id) => M.findItem(state, id) && M.available(M.findItem(state, id)))) return;
  outfit = generate(state, ctx(), { locks });
}

function renderToday() {
  const body = $('#today-body');
  const avail = state.items.filter(M.available);
  const seg = `<div id="today-mode" class="seg" role="group" aria-label="Show as">${[['flat', 'Flat-lay'], ['swipe', 'Swipe']].map(([m, l]) => `<button type="button" data-mode="${m}" aria-pressed="${todayMode === m}">${l}</button>`).join('')}</div>`;
  const base = `${logReminder()}${weatherCard()}${moodPicker()}`;
  if (avail.length < 2) {
    body.innerHTML = `${base}${empty('Add a few pieces first.', '<button type="button" class="btn small primary" data-act="add">＋ Add a piece</button>')}`;
    return;
  }
  if (todayMode === 'swipe') return renderSwipe(body, `${base}<div class="seg-row">${seg}</div>`);
  ensureOutfit();
  if (!outfit) {
    body.innerHTML = `${base}${empty('Nothing fits this weather yet.')}`;
    return;
  }
  const worn = M.diaryFor(state, M.todayISO());
  body.innerHTML = `${base}<div class="seg-row">${seg}</div>
    <div class="card look stitch">${flatlay(outfit.pieces, { controls: true, arrange: outfit.arrange, arranging })}
      ${!arranging && outfit.why ? `<p class="why">${esc(outfit.why)}</p>` : ''}</div>
    ${arranging ? '' : `<div class="actions">
      <button type="button" class="btn" data-act="shuffle-all">↻ Shuffle</button>
      <button type="button" class="btn" data-act="save-look">♡ Save</button>
      <button type="button" class="btn primary" data-act="log-outfit">${worn ? '✓ Logged' : 'Log today'}</button>
    </div>
    <div class="row center tools"><button type="button" class="btn small ghost" data-act="arrange">${MOVE_SVG}Arrange</button><button type="button" class="btn small ghost" data-act="share-outfit">${SHARE_SVG}Share</button></div>
    <p class="muted small center">Tap a piece to swap it.</p>`}`;
  hydrate(body);
  if (arranging) bindArrange($('#today-body .board'), outfit);
}

// ---------- Share a look as a picture (Web Share on phones, a download on PCs) ----------
function piecesFor(itemIds, outfitId) {
  const o = outfitId && state.outfits.find((x) => x.id === outfitId);
  if (o) return { ...o.pieces };
  const pieces = {};
  for (const id of itemIds) {
    const it = M.findItem(state, id);
    if (it && !pieces[slotOf(it)]) pieces[slotOf(it)] = id;
  }
  return pieces;
}

const imgFrom = (src) => new Promise((resolve) => {
  const img = new Image();
  img.onload = () => resolve(img);
  img.onerror = () => resolve(null);
  img.src = src;
});
// An SVG string as an image of a given size (Safari needs width/height to draw SVGs on a canvas).
const svgImg = (svgText, size = 512) => imgFrom(`data:image/svg+xml;charset=utf-8,${encodeURIComponent(svgText.replace(/\swidth="[\d.]+"\sheight="[\d.]+"/, '').replace('<svg', `<svg width="${size}" height="${size}"${svgText.includes('xmlns=') ? '' : ' xmlns="http://www.w3.org/2000/svg"'}`))}`);

const weatherLine = () => !weather ? '' : weather.manual ? BUCKETS.find((b) => b.id === weather.bucket)?.label || '' : `${showTemp(weather.tempC, state.settings.unit)} · ${weather.label}`;
let lastCard = null; // { file, title }: kept so a second tap can share it if the first was refused
async function shareCard({ pieces, arrange = null, title, sub = '', photoId = null }) {
  toast('Making the picture…');
  try {
    const { byId, boxes } = outfitBoxes(pieces, arrange);
    const drawn = await Promise.all(boxes.map(async (box) => {
      const it = byId.get(pieces[box.slot]);
      if (!it) return { box, img: null };
      if (it.photoId) {
        const u = await photoURL(it.photoId, it.useCutout);
        return { box, img: u ? await imgFrom(u) : null, kind: it.useCutout ? 'cut' : 'photo' };
      }
      return { box, img: await svgImg(iconSVG(it.kind, it.colour, { pattern: it.pattern, colour2: it.colour2 })), kind: 'icon' };
    }));
    const photoSrc = photoId ? await photoURL(photoId, false) : null;
    const [photo, corner, garland] = await Promise.all([photoSrc ? imgFrom(photoSrc) : null, svgImg(cornerSVG(), 420), imgFrom(`data:image/svg+xml;charset=utf-8,${encodeURIComponent(garlandSVG())}`)]);
    const css = getComputedStyle(document.documentElement);
    const canvas = drawCard(document.createElement('canvas'), { title, sub, pieces: drawn, photo, corner, garland, serif: css.getPropertyValue('--serif').trim() || 'Georgia, serif', sans: css.getPropertyValue('--font').trim() || 'system-ui, sans-serif' });
    const blob = await new Promise((r) => canvas.toBlob(r, 'image/png'));
    lastCard = { file: new File([blob], cardFileName(title, M.todayISO()), { type: 'image/png' }), title };
    if (window.__cbKeepCard) window.__cbLastCard = canvas.toDataURL('image/png');
    await sendCard();
  } catch (e) {
    toast(`Couldn't make the picture: ${e.message}`);
  }
}

async function sendCard() {
  if (!lastCard) return;
  const { file, title } = lastCard;
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title });
      $('#toast').hidden = true;
    } catch (e) {
      // Safari refuses a share that starts after the picture took a moment: one more tap sends it.
      if (e.name === 'NotAllowedError') toast('Your picture is ready', sendCard, 'Share');
      else if (e.name !== 'AbortError') toast(`Couldn't share: ${e.message}`);
      else $('#toast').hidden = true;
    }
    return;
  }
  const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(file), download: file.name });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  toast('Picture saved to your downloads');
}

// ---------- Arrange: drag pieces on the flat-lay (saved with the look; Auto layout puts them back) ----------
let arranging = false;
const MOVE_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v18M3 12h18M12 3l-3 3M12 3l3 3M12 21l-3-3M12 21l3-3M3 12l3-3M3 12l3 3M21 12l-3-3M21 12l-3 3"/></svg>';
const SHARE_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 15V3.5M8 7.5l4-4 4 4M7 10.5H6a2 2 0 0 0-2 2V19a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-6.5a2 2 0 0 0-2-2h-1"/></svg>';

// target: an object with pieces and arrange (today's outfit); changes go into target.arrange.
function bindArrange(board, target) {
  if (!board) return;
  let drag = null;
  board.addEventListener('pointerdown', (e) => {
    const el = e.target.closest('.piece.movable');
    if (!el) return;
    e.preventDefault();
    const slot = el.dataset.slot;
    const { boxes } = outfitBoxes(target.pieces, target.arrange);
    const b = boxes.find((x) => x.slot === slot);
    if (!b) return;
    drag = { el, slot, mode: e.target.closest('[data-rz]') ? 'resize' : 'move', x: e.clientX, y: e.clientY, box: { left: b.left, top: b.top, width: b.width, rotate: b.rotate }, rect: board.getBoundingClientRect() };
    for (const p of $$('.piece', board)) p.classList.toggle('active', p === el);
    el.setPointerCapture(e.pointerId);
  });
  board.addEventListener('pointermove', (e) => {
    if (!drag) return;
    const dx = ((e.clientX - drag.x) / drag.rect.width) * 100;
    const dy = ((e.clientY - drag.y) / drag.rect.height) * 100;
    const nb = dragBox(drag.box, dx, dy, drag.mode);
    drag.now = nb;
    Object.assign(drag.el.style, { left: `${nb.left}%`, top: `${nb.top}%`, width: `${nb.width}%` });
  });
  const end = () => {
    if (!drag) return;
    if (drag.now) target.arrange = cleanArrange({ ...(target.arrange || {}), [drag.slot]: drag.now });
    drag = null;
  };
  board.addEventListener('pointerup', end);
  board.addEventListener('pointercancel', end);
}

// ---------- Today: swipe ----------
function fillDeck() {
  const c = ctx();
  while (deck.length < 3) {
    const o = generate(state, c, { tries: 90 });
    if (!o) break;
    deck.push(o);
  }
}

function renderSwipe(body, base) {
  fillDeck();
  swiper.reset();
  const undo = lastSwipe ? `<button type="button" class="link undo" data-act="swipe-undo">↶ Undo ${lastSwipe.like ? 'love' : 'pass'}</button>` : '';
  if (!deck.length) {
    body.innerHTML = `${base}${empty('Nothing to rate yet.', undo)}`;
    return;
  }
  body.innerHTML = `${base}
    <div class="deck">${deck.slice(0, 2).reverse().map((o, i, a) => `<div class="card look stitch swipe-card ${i === a.length - 1 ? 'front' : 'under'}">${flatlay(o.pieces, { small: true })}<p class="why">${esc(o.why)}</p>
      <span class="stamp like">LOVE</span><span class="stamp nope">NOPE</span></div>`).join('')}</div>
    <div class="actions swipe-actions">
      <button type="button" class="round nope" data-act="swipe-no" aria-label="Not for me">✕</button>
      <button type="button" class="round save" data-act="swipe-save" aria-label="Save to lookbook">♡</button>
      <button type="button" class="round like" data-act="swipe-yes" aria-label="Love it">♥</button>
    </div>
    <p class="muted small center swipe-foot">→ love · ← pass${swipeCount ? ` · ${swipeCount} rated` : ''}${undo ? ` · ${undo}` : ''}</p>`;
  hydrate(body);
  bindSwipe($('.swipe-card.front', body));
}

// Paint the card where the gesture says it is (or back home when view is null).
function paintCard(card, view, { spring = false } = {}) {
  if (!card) return;
  card.style.transition = spring ? '' : 'none';
  card.classList.toggle('dragging', !spring);
  card.style.transform = view && view.dx ? `translateX(${view.dx}px) rotate(${view.rotate}deg)` : '';
  card.style.setProperty('--like', view ? view.like : 0);
  card.style.setProperty('--nope', view ? view.nope : 0);
}

// The card owns its touches (touch-action: none): the page pager never sees a sideways drag that starts on it,
// and a mostly-vertical drag scrolls the Today page by hand instead.
function bindSwipe(card) {
  if (!card) return;
  const scroller = card.closest('.view');
  let top0 = 0;
  card.addEventListener('pointerdown', (e) => {
    if (e.button > 0 || swipeBusy) return;
    swiper.setWidth(card.offsetWidth);
    if (!swiper.down(e.clientX, e.clientY, e.timeStamp, e.pointerId)) return;
    try { card.setPointerCapture(e.pointerId); } catch {}
    top0 = scroller ? scroller.scrollTop : 0;
    paintCard(card, null);
  });
  card.addEventListener('pointermove', (e) => {
    const v = swiper.move(e.clientX, e.clientY, e.timeStamp, e.pointerId);
    if (v.phase === 'swipe') { e.preventDefault(); paintCard(card, v); }
    else if (v.phase === 'scroll' && scroller) scroller.scrollTop = top0 - v.dy;
  });
  card.addEventListener('pointerup', (e) => {
    const r = swiper.up(e.clientX, e.clientY, e.timeStamp, e.pointerId);
    if (r.decision) swipe(r.decision === 'like', false, true);
    else if (swiper.phase === 'idle') paintCard(card, null, { spring: true });
  });
  const stop = () => { if (swiper.phase !== 'done') { swiper.cancel(); paintCard(card, null, { spring: true }); } };
  card.addEventListener('pointercancel', stop);
  card.addEventListener('lostpointercapture', (e) => { if (swiper.phase === 'pending' || swiper.phase === 'swipe' || swiper.phase === 'scroll') stop(e); });
}

// Rotating the phone (or resizing) mid-swipe: spring the card back and start clean.
function cancelSwipe() {
  if (swiper.phase === 'done') return;
  swiper.cancel();
  paintCard($('.swipe-card.front'), null, { spring: true });
}
let swipeW = innerWidth;
addEventListener('orientationchange', cancelSwipe);
addEventListener('resize', () => { if (innerWidth !== swipeW) { swipeW = innerWidth; cancelSwipe(); } }); // not the iOS toolbar's height changes
document.addEventListener('visibilitychange', cancelSwipe);

function swipe(like, alsoSave = false, fromGesture = false) {
  if (swipeBusy || !deck.length) return;
  if (!fromGesture && !swiper.press()) return; // a button while a finger is on the card: ignore
  swipeBusy = true;
  const o = deck.shift();
  const card = $('.swipe-card.front');
  if (card) {
    card.style.transition = '';
    card.classList.remove('dragging');
    card.style.transform = `translateX(${like ? 140 : -140}%) rotate(${like ? 18 : -18}deg)`;
    card.style.setProperty(like ? '--like' : '--nope', 1);
    card.style.opacity = '0';
  }
  const ratings = { ...state.ratings };
  const before = new Set(state.outfits.map((x) => x.id));
  M.rateOutfit(state, o.pieces, like);
  let savedId = null;
  if (alsoSave) {
    const saved = M.saveOutfit(state, o.pieces, { mood: state.settings.mood, weather: weather?.bucket });
    if (!before.has(saved.id)) savedId = saved.id;
    toast(`Saved as “${saved.name}” ♡`);
  }
  lastSwipe = { o, like, ratings, savedId };
  swipeCount++;
  save();
  setTimeout(() => { swipeBusy = false; renderToday(); }, 220);
}

function undoSwipe() {
  if (swipeBusy || !lastSwipe) return;
  const { o, ratings, savedId } = lastSwipe;
  state.ratings = ratings;
  if (savedId) M.removeOutfit(state, savedId);
  deck.unshift(o);
  swipeCount = Math.max(0, swipeCount - 1);
  lastSwipe = null;
  save();
  renderToday();
}

// ---------- Looks: lookbook (Outfits) + diary (Calendar) ----------
function renderLooks() {
  for (const b of $$('#looks-mode button')) b.setAttribute('aria-pressed', String(b.dataset.mode === looksMode));
  const body = $('#looks-body');
  if (looksMode === 'diary') return renderDiary(body);
  if (!state.outfits.length) {
    body.innerHTML = empty('No saved looks yet.');
    return;
  }
  body.innerHTML = `<div class="looks">${state.outfits.map((o) => `<button type="button" class="look-card" data-look="${o.id}">${flatlay(o.pieces, { small: true, arrange: o.arrange })}<span class="name">${esc(o.name)}</span>${o.mood ? `<span class="meta">${esc(MOOD_TAGS.find((m) => m.id === o.mood)?.label || o.mood)}</span>` : ''}</button>`).join('')}</div>`;
  hydrate(body);
}

function openLook(id) {
  const o = state.outfits.find((x) => x.id === id);
  if (!o) return;
  const d = $('#dlg-look');
  d.dataset.id = id;
  d.innerHTML = `<div class="sheet-head"><input id="look-name" class="title-input" value="${esc(o.name)}" aria-label="Look name" /><button type="button" class="x" data-close aria-label="Close">✕</button></div>
    <div class="sheet-body"><div class="card look stitch">${flatlay(o.pieces, { arrange: o.arrange })}</div>
    <p class="muted small">Saved ${prettyDate(o.createdAt)} · worn ${state.diary.filter((d) => d.outfitId === o.id).length}×</p></div>
    <div class="sheet-foot"><button type="button" class="btn ghost danger" data-act="delete-look">Delete</button><button type="button" class="icon-btn share" data-act="share-look" aria-label="Share as a picture">${SHARE_SVG}</button><button type="button" class="btn" data-act="look-to-today">Edit on Today</button><button type="button" class="btn primary" data-act="look-wear">Log today</button></div>`;
  openSheet(d);
  hydrate(d);
}

const dayShot = (e, cls = '') => (e?.photoId ? `<span class="pic photo shot ${cls}"><img data-photo="${esc(e.photoId)}" alt="" draggable="false" /></span>` : '');

function renderDiary(body) {
  const now = new Date();
  if (!diaryMonth) diaryMonth = { y: now.getFullYear(), m: now.getMonth() };
  const { y, m } = diaryMonth;
  const today = M.todayISO();
  const byDate = new Map(state.diary.map((d) => [d.date, d]));
  const byId = new Map(state.items.map((i) => [i.id, i]));
  const cells = monthGrid(y, m)
    .map((c) => {
      const e = byDate.get(c.date);
      const first = e && (byId.get(e.itemIds.find((id) => ['top', 'dress'].includes(byId.get(id)?.type))) || byId.get(e.itemIds[0]));
      const face = e?.photoId ? dayShot(e, 'tiny') : first ? pic(first, 'tiny') : '';
      return `<button type="button" class="day ${c.inMonth ? '' : 'out'} ${c.date === today ? 'today' : ''} ${e ? 'has' : ''}" data-day="${c.date}"><span class="n">${c.day}</span>${face}${e?.note ? '<span class="note-dot"></span>' : ''}</button>`;
    })
    .join('');
  const recent = [...state.diary].reverse().slice(0, 8);
  body.innerHTML = `<div class="diary-wrap"><div class="card cal">
      <div class="cal-head"><button type="button" class="icon-btn" data-month="-1" aria-label="Previous month">‹</button><b>${MONTHS[m]} ${y}</b><button type="button" class="icon-btn" data-month="1" aria-label="Next month">›</button></div>
      <div class="cal-grid">${['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((d) => `<span class="dow">${d}</span>`).join('')}${cells}</div></div>
    <div class="lately"><h3 class="section">Lately</h3>
    ${recent.length ? recent.map((e) => `<button type="button" class="diary-row" data-day="${e.date}">${dayShot(e, 'row')}<span class="pics">${e.itemIds.slice(0, 4).map((id) => pic(byId.get(id), 'tiny')).join('')}</span><span><b>${esc(prettyDate(e.date))}</b>${e.note ? `<br><small>${esc(e.note)}</small>` : ''}</span></button>`).join('') : empty('Nothing logged yet.')}</div></div>`;
  hydrate(body);
}

let dayDraft = null;
function openDay(date) {
  const e = M.diaryFor(state, date);
  dayDraft = { date, itemIds: e ? [...e.itemIds] : [], outfitId: e?.outfitId || null, note: e?.note || '', photoId: e?.photoId || null, dropped: null };
  renderDay();
  openSheet($('#dlg-day'));
}
function renderDay() {
  const d = $('#dlg-day');
  const sel = new Set(dayDraft.itemIds);
  d.innerHTML = `<div class="sheet-head"><h2>${esc(prettyDate(dayDraft.date))}</h2><button type="button" class="x" data-close aria-label="Close">✕</button></div>
  <div class="sheet-body">
    ${dayDraft.photoId ? `<div class="log-shot">${dayShot(dayDraft)}<button type="button" class="btn small ghost" data-act="day-photo-del">Remove photo</button></div>` : ''}
    ${state.outfits.length ? `<div class="field"><span>A saved look</span><div class="chips scroll">${state.outfits.map((o) => `<button type="button" class="chip" data-day-look="${o.id}" aria-pressed="${dayDraft.outfitId === o.id}">${esc(o.name)}</button>`).join('')}</div></div>` : ''}
    <div class="field"><span>Worn (${sel.size})</span><div class="pick-grid">${state.items.map((i) => `<button type="button" class="pick" data-day-item="${i.id}" aria-pressed="${sel.has(i.id)}">${pic(i)}<small>${esc(i.name)}</small></button>`).join('')}</div></div>
    <label class="field"><span>Note</span><textarea id="day-note" rows="2" placeholder="Where you went, how it felt">${esc(dayDraft.note)}</textarea></label>
  </div>
  <div class="sheet-foot"><button type="button" class="btn ghost danger" data-act="day-clear">Clear day</button>${dayDraft.itemIds.length || dayDraft.photoId ? `<button type="button" class="icon-btn share" data-act="share-day" aria-label="Share as a picture">${SHARE_SVG}</button>` : ''}<button type="button" class="btn primary" data-act="day-save">Save</button></div>`;
  hydrate(d);
}

// ---------- Log today: mirror photo (or skip) → tick what you wore → save to the diary ----------
let logDraft = null; // { date, itemIds, outfitId, photo: Blob, photoURL, photoId, skip }

function openLog({ fromOutfit = false } = {}) {
  const date = M.todayISO();
  const e = M.diaryFor(state, date);
  let ids = !fromOutfit && e?.itemIds.length ? [...e.itemIds] : [];
  let outfitId = (!fromOutfit && e?.outfitId) || null;
  if (!ids.length && state.items.some(M.available)) {
    ensureOutfit();
    if (outfit) ids = Object.values(outfit.pieces).filter((id) => M.findItem(state, id));
  }
  logDraft = { date, itemIds: ids, outfitId, photo: null, photoURL: null, photoId: e?.photoId || null, skip: false, note: e?.note || '' };
  renderLog();
  openSheet($('#dlg-log'));
  if (!logDraft.photoId) openCam($('#dlg-log [data-cam]'), 'environment');
}

function logPhotoArea() {
  const L = logDraft;
  if (L.photoURL) return `<div class="log-shot"><span class="pic photo shot"><img src="${L.photoURL}" alt="Your outfit photo" /></span><button type="button" class="btn small" data-act="log-retake">Retake</button></div>`;
  if (L.photoId) return `<div class="log-shot">${dayShot(L)}<button type="button" class="btn small" data-act="log-retake">Retake</button></div>`;
  if (L.skip) return `<button type="button" class="btn small ghost" data-act="log-retake">${CAM_SVG} Add a photo</button>`;
  return `${camBox('log')}<p class="cam-alt"><button type="button" class="link" data-act="log-library">From library</button> · <button type="button" class="link" data-act="log-skip">Skip photo</button></p>`;
}

function renderLog() {
  const d = $('#dlg-log');
  const L = logDraft;
  const sel = new Set(L.itemIds);
  const items = [...state.items].sort((a, b) => (sel.has(b.id) ? 1 : 0) - (sel.has(a.id) ? 1 : 0));
  d.innerHTML = `<div class="sheet-head"><h2>Today <small>${esc(prettyDate(L.date))}</small></h2><button type="button" class="x" data-close aria-label="Close">✕</button></div>
  <div class="sheet-body">
    <div id="log-photo">${logPhotoArea()}</div>
    <div class="field"><span>Worn <b id="log-count">${sel.size}</b></span><div class="pick-grid">${items.map((i) => `<button type="button" class="pick" data-log-item="${i.id}" aria-pressed="${sel.has(i.id)}">${pic(i)}<small>${esc(i.name)}</small></button>`).join('')}</div></div>
    <label class="field"><span>Note</span><input id="log-note" type="text" value="${esc(L.note)}" placeholder="Optional" autocomplete="off" enterkeyhint="done" /></label>
  </div>
  <div class="sheet-foot"><span></span><button type="button" class="btn primary" data-act="log-save">Save to diary</button></div>`;
  hydrate(d);
}

function refreshLogPhoto() {
  const box = $('#log-photo');
  closeAllCams(box);
  box.innerHTML = logPhotoArea();
  hydrate(box);
  const cam = $('[data-cam]', box);
  if (cam) openCam(cam, 'environment');
}

function setLogPhoto(blob) {
  if (logDraft.photoURL) URL.revokeObjectURL(logDraft.photoURL);
  logDraft.photo = blob;
  logDraft.photoURL = URL.createObjectURL(blob);
  refreshLogPhoto();
}

async function saveLog() {
  const L = logDraft;
  L.note = $('#log-note')?.value || '';
  const btn = $('[data-act="log-save"]');
  if (btn) btn.disabled = true;
  try {
    const old = M.diaryFor(state, L.date)?.photoId || null;
    let photoId = L.photoId;
    if (L.photo) {
      const { original, w, h } = await importPhoto(L.photo);
      const { thumb } = await renderPhoto(original, null);
      photoId = `d${M.newId()}`;
      await storePhoto(photoId, { original, thumb, cutout: null, w, h });
    }
    if (old && old !== photoId) dropPhoto(old);
    const ids = new Set(L.itemIds);
    const look = state.outfits.find((o) => { const v = Object.values(o.pieces); return v.length === ids.size && v.every((id) => ids.has(id)); });
    M.wear(state, L.date, L.itemIds, { outfitId: look?.id || L.outfitId || null, note: L.note, photoId });
    if (outfit && Object.values(outfit.pieces).every((id) => ids.has(id))) M.rateOutfit(state, outfit.pieces, true);
    save();
    if (L.photoURL) URL.revokeObjectURL(L.photoURL);
    logDraft = null;
    closeSheet($('#dlg-log'));
    render();
    toast('Saved to your diary 📔');
  } catch (err) {
    if (btn) btn.disabled = false;
    toast(err.message || 'Could not save');
  }
}

// ---------- Wishlist: wishes, shopping links with previews, price drops ----------
const shortTitle = (t) => t.split(/\s[|·–—-]\s/)[0].replace(/\s+/g, ' ').trim().slice(0, 70);

function wishPic(w) {
  if (w.photoId) return `<img data-photo="${esc(w.photoId)}" alt="" draggable="false" />`;
  const asin = w.link && isAmazon(w.link) ? w.preview?.asin || amazonASIN(w.link) : null;
  const src = w.preview?.image || (asin ? amazonImage(asin) : null);
  const drawing = iconSVG(w.kind, w.colour, { size: 52, pattern: w.pattern, colour2: w.colour2 });
  // The drawing sits underneath: if the shop's picture is missing (or a 1-pixel blank), it shows instead.
  if (src) return `<span class="pic-stack">${drawing}<img src="${esc(src)}" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.remove()" onload="if(this.naturalWidth<20)this.remove()" /></span>`;
  return drawing;
}

function wishCard(w) {
  const price = priceOf(w);
  const site = w.preview?.site || (w.link ? siteName(w.link) : '');
  const cur = price?.currency || w.preview?.currency || null;
  return `<div class="card wish ${w.drop ? 'dropped' : ''}">
    <button type="button" class="wish-main" data-wish="${w.id}"><span class="wish-pic">${wishPic(w)}</span>
      <span class="gap-text"><b>${esc(w.name)}</b>
        ${site || price ? `<span class="wish-meta">${w.preview?.icon ? `<img class="site-ic" src="${esc(w.preview.icon)}" alt="" referrerpolicy="no-referrer" />` : ''}${esc(site)}${site && price ? ' · ' : ''}${price ? `<b class="price">${esc(formatPrice(price))}</b>` : ''}</span>` : ''}
        ${w.drop ? `<span class="drop-badge">Price dropped · was ${esc(formatPrice({ amount: w.drop.from, currency: cur }))}</span>` : ''}
        ${w.note ? `<small>${esc(w.note)}</small>` : ''}</span></button>
    <button type="button" class="btn small bought" data-got="${w.id}" aria-label="Bought ${esc(w.name)}">Bought!</button>
    ${w.link ? `<a class="icon-btn out" href="${esc(w.link)}" target="_blank" rel="noopener noreferrer" aria-label="Open in ${esc(site || 'the shop')}">${OUT_SVG}</a>` : ''}
  </div>`;
}

function renderWish() {
  const body = $('#wish-body');
  const gaps = findGaps(state);
  body.innerHTML = `
    <form id="wish-form" class="add-row"><input id="wish-q" type="text" placeholder="Paste a shop link, or type a wish" autocomplete="off" enterkeyhint="done" />
      <button type="button" class="btn" data-act="wish-paste" aria-label="Paste a link">${CLIP_SVG}</button><button class="btn primary" type="submit" aria-label="Add" disabled>＋</button></form>
    <div class="wish-cols"><div>
    <h3 class="section">Wishlist</h3>
    ${state.wishlist.length ? `<div class="wishes">${state.wishlist.map(wishCard).join('')}</div>` : empty('No wishes yet.')}</div>
    ${gaps.length ? `<div><h3 class="section">Gaps <small>from your closet</small></h3><div class="gaps">${gaps.map((g) => `<div class="card gap"><span class="gap-pic">${iconSVG(g.wish.kind, g.wish.colour, { size: 52, pattern: g.wish.pattern, colour2: g.wish.colour2 })}</span><span class="gap-text"><b>${esc(g.title)}</b><small>${esc(g.why)}</small></span><button type="button" class="btn small" data-gap="${g.id}">＋ Wish</button></div>`).join('')}</div></div>` : ''}
    </div>`;
  body._gaps = gaps;
  hydrate(body);
}

// Pasted or shared text: a link becomes a wish with a preview; plain words a wish by name.
async function addWishFromText(text) {
  const raw = String(text || '').trim();
  if (!raw) return null;
  const url = extractURL(raw);
  if (!url) {
    const w = M.addWish(state, { name: raw });
    save();
    renderWish();
    return w;
  }
  const words = cleanShareText(raw);
  const w = M.addWish(state, { name: words || amazonName(url) || `From ${siteName(url) || 'a shop'}`, link: url });
  if (!words) w.nameAuto = true; // a real title from the preview replaces it
  // Amazon: the product code in the link gives the picture straight away, even if the preview can't.
  if (!w.preview) {
    const a = amazonPreview(url);
    if (a) {
      w.preview = a;
      const k = guessKind(w.name);
      if (k) Object.assign(w, { kind: k, type: typeOf(k) });
    }
  }
  save();
  show('wish');
  if (!w.preview?.fetchedAt) {
    await fetchPreview(w);
    renderWish();
  }
  return w;
}

// One Microlink request (only the link is sent), counted against the free daily allowance.
async function requestPreview(url) {
  const today = M.todayISO();
  state.settings.previews = countRequest(state.settings.previews, today);
  const res = await fetch(previewURL(url));
  const left = res.headers.get('x-rate-limit-remaining');
  if (left != null && Number.isFinite(Number(left))) state.settings.previews = { day: today, count: LINK_LIMIT - Number(left) };
  if (res.status === 429) {
    state.settings.previews = { day: today, count: LINK_LIMIT };
    throw new Error('No previews left today.');
  }
  const p = parsePreview(await res.json(), url);
  if (!p) throw new Error('No preview for that link');
  return p;
}
const previewsLeft = () => !DEMO && requestsLeft(state.settings.previews, M.todayISO()) > 0;

// A shop's picture → a photo on this device (straight from the shop, or through the image proxy when the
// shop doesn't let the app read it). → { photoId, colours } or null (then the drawing is used).
async function photoFromURL(url) {
  for (const u of [url, imageProxyURL(url)].filter(Boolean)) {
    try {
      const res = await fetch(u, { referrerPolicy: 'no-referrer' });
      if (!res.ok) continue;
      const blob = await res.blob();
      if (!/^image\//.test(blob.type) || blob.size < 2000) continue; // not a picture, or Amazon's 1-pixel blank
      const { original, w, h } = await importPhoto(blob);
      if (w < 40 || h < 40) continue;
      const { thumb, colours } = await renderPhoto(original, null);
      const photoId = `p${M.newId()}`;
      await storePhoto(photoId, { original, thumb, cutout: null, w, h });
      return { photoId, colours };
    } catch {}
  }
  return null;
}

// A shop link → a new piece for the closet, filled in as far as the link and its preview allow.
async function addItemFromLink(text) {
  const raw = String(text || '').trim();
  const url = extractURL(raw);
  if (!url) return toast('That doesn\'t look like a link');
  closeSheet($('#dlg-add'));
  toast('Reading the link…');
  let p = amazonPreview(url);
  let name = cleanShareText(raw) || p?.title || '';
  if (previewsLeft() && navigator.onLine !== false) {
    try {
      const got = await requestPreview(url);
      p = { ...(p || {}), ...Object.fromEntries(Object.entries(got).filter(([, v]) => v != null && v !== '')) };
      if (!cleanShareText(raw) && got.title) name = shortTitle(got.title);
    } catch {}
    save();
  }
  const fresh = { name, credit: { text: p?.site || siteName(url), url } };
  const k = guessKind(name);
  if (k) Object.assign(fresh, { kind: k, type: typeOf(k), weather: suggestedWeather(k), moods: suggestedMoods(k) });
  const c = guessColours(name)[0];
  if (c) fresh.colour = paletteById(c).hex;
  const photo = p?.image ? await photoFromURL(p.image) : null;
  if (photo) Object.assign(fresh, { photoId: photo.photoId, colours: photo.colours, ...(c || !photo.colours[0] ? {} : { colour: photo.colours[0].hex }) });
  $('#toast').hidden = true;
  openItem(null, fresh);
  if (!photo) toast(p?.image ? 'Couldn\'t fetch the picture; the drawing is used' : name ? 'No picture found; the drawing is used' : 'Couldn\'t read that link; fill it in below');
}

// "Bought!": the wish moves to the closet, with the shop's picture when it can be fetched.
async function boughtWish(id) {
  const w = M.findWish(state, id);
  if (!w) return;
  const extra = { note: boughtNote(w, prettyDate(M.todayISO()), priceOf(w) ? formatPrice(priceOf(w)) : '') };
  if (w.link) extra.credit = { text: w.preview?.site || siteName(w.link), url: w.link };
  const img = !w.photoId && (w.preview?.image || (w.link && isAmazon(w.link) && amazonASIN(w.link) ? amazonImage(amazonASIN(w.link)) : null));
  if (img) {
    toast('Moving it to your closet…');
    const photo = await photoFromURL(img);
    if (photo) Object.assign(extra, { photoId: photo.photoId, colours: photo.colours });
  }
  const it = M.wishToItem(state, id, extra);
  if (!it) return;
  save();
  closeSheet($('#dlg-wish'));
  render();
  toast(`${it.name} is in your closet 🎉`, () => { show('closet'); openItem(it.id); }, 'Open');
}

// One Microlink request (only the link is sent). The answer is kept on the wish, so it isn't asked again.
async function fetchPreview(w, { quiet = false } = {}) {
  const today = M.todayISO();
  if (DEMO) {
    if (!quiet) toast('Previews are off in the sample closet');
    return false;
  }
  if (requestsLeft(state.settings.previews, today) <= 0) {
    if (!quiet) toast('No previews left today. Add the price by hand.');
    return false;
  }
  try {
    const p = await requestPreview(w.link);
    const cur = M.findWish(state, w.id);
    if (!cur) return false;
    applyPreview(cur, p);
    if (cur.nameAuto && p.title) {
      cur.name = shortTitle(p.title);
      cur.nameAuto = false;
      const k = guessKind(cur.name);
      if (k) Object.assign(cur, { kind: k, type: typeOf(k) });
      const c = guessColours(cur.name)[0];
      if (c) cur.colour = paletteById(c).hex;
    }
    save();
    return true;
  } catch (err) {
    save();
    if (!quiet) toast(err.message || 'Could not load a preview');
    return false;
  }
}

// When the app opens: re-check a couple of old prices (the free previews are few), and say if one dropped.
async function checkPrices() {
  if (DEMO || navigator.onLine === false) return;
  const had = new Set(state.wishlist.filter((w) => w.drop).map((w) => w.id));
  for (const w of dueForCheck(state.wishlist)) {
    if (requestsLeft(state.settings.previews, M.todayISO()) <= 1) break; // keep one for a new link
    await fetchPreview(w, { quiet: true });
  }
  const dropped = state.wishlist.filter((w) => w.drop && !had.has(w.id));
  if (dropped.length) toast(`Price dropped: ${dropped[0].name}${dropped.length > 1 ? ` (+${dropped.length - 1})` : ''}`);
  if (document.body.dataset.view === 'wish') renderWish();
}

let wishDraft = null;
function openWish(id) {
  const w = M.findWish(state, id);
  if (!w) return;
  wishDraft = JSON.parse(JSON.stringify(w));
  renderWishSheet();
  openSheet($('#dlg-wish'));
}

function renderWishSheet() {
  const d = $('#dlg-wish');
  const w = wishDraft;
  const pv = w.preview;
  const left = requestsLeft(state.settings.previews, M.todayISO());
  const site = pv?.site || (w.link ? siteName(w.link) : '');
  d.innerHTML = `<div class="sheet-head"><h2>${esc(w.name)}</h2><button type="button" class="x" data-close aria-label="Close">✕</button></div>
  <div class="sheet-body">
    <div class="wish-hero"><span class="wish-pic big">${wishPic(w)}</span>
      <span class="gap-text">${site ? `<b>${esc(site)}</b>` : ''}${pv?.price != null ? `<span class="price">${esc(formatPrice({ amount: pv.price, currency: pv.currency }))}</span>` : ''}
        ${w.drop ? `<span class="drop-badge">Price dropped · was ${esc(formatPrice({ amount: w.drop.from, currency: pv?.currency }))}</span>` : ''}
        ${pv?.fetchedAt ? `<small>Checked ${esc(prettyDate(M.todayISO(new Date(pv.fetchedAt))))}</small>` : ''}
        <span class="row">${w.link ? `<button type="button" class="btn small" data-act="wish-refresh" ${left ? '' : 'disabled'}>↻ Preview</button>` : ''}<button type="button" class="btn small" data-act="wish-photo">${w.photoId ? 'New photo' : 'Add photo'}</button></span></span></div>
    <label class="field"><span>Name</span><input id="wish-name" type="text" value="${esc(w.name)}" autocomplete="off" /></label>
    <label class="field"><span>Link</span><input id="wish-link" type="url" value="${esc(w.link)}" placeholder="https://…" autocomplete="off" inputmode="url" /></label>
    <label class="field"><span>Your price${pv?.price != null ? ' <small>(if the shop’s is wrong)</small>' : ''}</span><input id="wish-price" type="text" inputmode="decimal" value="${w.price ?? ''}" placeholder="e.g. 24.99" autocomplete="off" /></label>
    <label class="field"><span>Note</span><input id="wish-note" type="text" value="${esc(w.note)}" placeholder="Size, colour…" autocomplete="off" /></label>
    ${w.link ? `<p class="muted small">Previews: <a href="https://microlink.io" target="_blank" rel="noopener">Microlink</a>, only the link is sent · ${left} left today</p>` : ''}
  </div>
  <div class="sheet-foot"><button type="button" class="btn ghost danger" data-act="wish-remove">Remove</button><button type="button" class="btn" data-act="wish-got">Bought!</button><button type="button" class="btn primary" data-act="wish-save">Save</button></div>`;
  hydrate(d);
}

function readWishFields() {
  if (!wishDraft) return;
  wishDraft.name = $('#wish-name').value.trim() || wishDraft.name;
  wishDraft.price = $('#wish-price').value.trim() || null;
  wishDraft.note = $('#wish-note').value;
  const link = $('#wish-link').value.trim();
  if (link !== wishDraft.link) {
    wishDraft.link = extractURL(link) || '';
    wishDraft.preview = null;
    wishDraft.drop = null;
  }
}

// ---------- Settings & backup ----------
async function openSettings() {
  const d = $('#dlg-settings');
  const unit = state.settings.unit || 'C';
  let persisted = null;
  let usage = '';
  try {
    persisted = await navigator.storage?.persisted?.();
    const est = await navigator.storage?.estimate?.();
    if (est?.usage) usage = `${(est.usage / 1048576).toFixed(1)} MB used`;
  } catch {}
  const inst = standalone();
  d.innerHTML = `<div class="sheet-head"><h2>Settings</h2><button type="button" class="x" data-close aria-label="Close">✕</button></div>
  <div class="sheet-body">
    <div class="card note">
      <b>${inst ? 'On your Home Screen ✓' : isIOS ? 'Share ⬆︎ → Add to Home Screen' : 'Running in the browser'}</b>
      <p class="small">Storage: ${persisted ? 'kept ✓' : 'may be cleared when space runs low'}${usage ? ` · ${usage}` : ''}</p>
    </div>
    <div class="field"><span>Backup</span>
      <p class="small muted">One file: clothes, photos, looks, diary.</p>
      <div class="row"><button type="button" class="btn primary" data-act="export">⬇︎ Save a backup</button><button type="button" class="btn" data-act="import">⬆︎ Restore</button></div></div>
    <div class="field"><span>Style</span><div class="seg" role="group" aria-label="Style">${[['cozy', '🌸 Cozy'], ['wardrobe', '🪵 Wardrobe']].map(([id, l]) => `<button type="button" data-theme-pick="${id}" aria-pressed="${document.documentElement.dataset.theme === id}">${l}</button>`).join('')}</div>
      <p class="small muted">Wardrobe: dark wood and brass instead of flowers.</p></div>
    <div class="field"><span>Temperature</span><div class="seg"><button type="button" data-unit="C" aria-pressed="${unit === 'C'}">°C</button><button type="button" data-unit="F" aria-pressed="${unit === 'F'}">°F</button></div></div>
    <div class="field"><span>Weather place</span><button type="button" class="list-btn" data-act="place">${esc(state.settings.place?.name || 'Not set')} ›</button></div>
    <div class="field"><span>Sample closet</span><a class="list-btn" href="?demo">Open the sample ›</a></div>
    <p class="small muted">Your clothes and photos stay on this device.</p>
    ${DEMO ? '' : '<button type="button" class="btn ghost danger wide" data-act="erase">Erase everything</button>'}
  </div>`;
  openSheet(d);
}

async function exportBackup() {
  toast('Packing your closet…');
  const photos = {};
  for (const id of M.usedPhotoIds(state)) {
    if (photos[id]) continue;
    const rec = await getPhotoRec(id);
    if (!rec) continue;
    photos[id] = {
      original: await blobToDataURL(rec.original),
      thumb: rec.thumb ? await blobToDataURL(rec.thumb) : null,
      cutout: rec.cutout ? await blobToDataURL(rec.cutout) : null,
      w: rec.w,
      h: rec.h,
    };
  }
  const text = M.exportBackup(state, photos);
  const name = `clothesit-${M.todayISO()}.json`;
  const file = new File([text], name, { type: 'application/json' });
  // iPhone home-screen apps can't download; the share sheet can save to Files.
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: 'ClothesIt backup' });
      state.settings.lastBackup = M.todayISO();
      save();
      $('#toast').hidden = true;
      return;
    } catch (e) {
      if (e.name === 'AbortError') return;
    }
  }
  const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(file), download: name });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  state.settings.lastBackup = M.todayISO();
  save();
  toast('Backup saved 💾');
}

$('#file-backup').addEventListener('change', async (e) => {
  const file = e.target.files?.[0];
  if (!file) return;
  try {
    const { state: next, photos } = M.importBackup(await file.text());
    if (!confirm(`Restore ${next.items.length} pieces and ${next.outfits.length} looks? This replaces what's on this phone.`)) return;
    if (!DEMO) {
      await db.clearAll();
      for (const [id, p] of Object.entries(photos)) {
        await db.putPhoto(id, {
          original: await dataURLToBlob(p.original),
          thumb: p.thumb ? await dataURLToBlob(p.thumb) : await dataURLToBlob(p.original),
          cutout: p.cutout ? await dataURLToBlob(p.cutout) : null,
          w: p.w,
          h: p.h,
        });
      }
    }
    for (const id of [...photoURLs.keys()]) forgetPhoto(id);
    state = next;
    save();
    outfit = null;
    closeSheet($('#dlg-settings'));
    render();
    toast('Closet restored 🌸');
  } catch (err) {
    toast(err.message || 'That file could not be read');
  }
});

// ---------- Sheets ----------
function openSheet(d) {
  if (!d.open) d.showModal();
  d.scrollTop = 0;
}
function closeSheet(d) {
  if (d?.open) d.close();
}
for (const d of $$('dialog.sheet')) {
  d.addEventListener('click', (e) => {
    if (e.target === d) closeSheet(d); // tap on the dimmed backdrop
  });
  d.addEventListener('close', () => closeAllCams(d)); // the camera light goes off with the sheet
}

// ---------- One click handler ----------
document.addEventListener('click', async (e) => {
  const fav = e.target.closest('[data-fav]');
  if (fav) {
    const it = M.findItem(state, fav.dataset.fav);
    if (it) { M.updateItem(state, it.id, { favourite: !it.favourite }); save(); refreshFilters(); }
    return;
  }
  const t = e.target.closest('button, a[data-act]');
  if (!t) return;
  const act = t.dataset.act;
  if (t.hasAttribute('data-close')) return closeSheet(t.closest('dialog'));
  if (t.dataset.view) return show(t.dataset.view);
  if (t.dataset.themePick) { setTheme(t.dataset.themePick); for (const b of $$('[data-theme-pick]')) b.setAttribute('aria-pressed', b.dataset.themePick === t.dataset.themePick); return; }

  // Closet
  if (t.dataset.f) { const [g, ...v] = t.dataset.f.split('|'); filters = F.toggle(filters, g, v.join('|')); return refreshFilters(); }
  if (t.dataset.unfilter) { const [g, ...v] = t.dataset.unfilter.split('|'); filters = F.toggle(filters, g, v.join('|')); return refreshFilters(); }
  if (t.dataset.combo) { filters = F.comboMatching(combos(), filters) === t.dataset.combo ? { ...F.emptyFilters(), q: filters.q } : F.useCombo(combos(), t.dataset.combo, filters); return refreshFilters(); }
  if (act === 'filter') return openFilter();
  if (act === 'filter-show') return closeSheet($('#dlg-filter'));
  if (act === 'filter-clear') { filters = F.emptyFilters(); pickingGoes = false; return refreshFilters(); }
  if (act === 'goes-pick') return startGoesPick();
  if (act === 'goes-cancel') { pickingGoes = false; return renderCloset(); }
  if (act === 'goes-this' && draft?.id) { const id = draft.id; saveItem(); if (!draft) { filters = { ...F.toggle(F.emptyFilters(), 'goes', id), q: '' }; show('closet'); refreshFilters(); } return; }
  if (act === 'combos-edit') { editingCombos = !editingCombos; return refreshFilters(); }
  if (act === 'combo-save') {
    const name = prompt('Name these filters', '');
    if (name && name.trim()) { setCombos(F.saveCombo(combos(), name, filters)); toast(`Saved “${name.trim()}”`); }
    return refreshFilters();
  }
  if (act === 'combo-rename') {
    const c = combos().find((x) => x.id === t.dataset.id);
    const name = c && prompt('Rename', c.name);
    if (name && name.trim()) setCombos(F.renameCombo(combos(), c.id, name));
    return refreshFilters();
  }
  if (act === 'combo-delete') {
    const before = combos();
    setCombos(F.deleteCombo(before, t.dataset.id));
    toast('Deleted', () => { setCombos(before); refreshFilters(); });
    return refreshFilters();
  }
  if (t.dataset.item && pickingGoes) { pickingGoes = false; filters = F.toggle({ ...filters, goes: null }, 'goes', t.dataset.item); return refreshFilters(); }
  if (t.dataset.item) return openItem(t.dataset.item);
  if (act === 'add') return openAdd();
  if (act === 'add-photo') return pickPhoto();
  if (act === 'add-name') return openItem(null, {});
  if (act === 'add-link-open') { const f = $('#add-link-form'); f.hidden = false; t.hidden = true; $('#add-link').focus(); return; }
  if (act === 'add-link-paste') {
    try { const txt = await navigator.clipboard.readText(); const i = $('#add-link'); i.value = extractURL(txt) || txt; syncAddButton(i); if (extractURL(txt)) return addItemFromLink(txt); } catch { $('#add-link').focus(); toast('Paste the link in the box'); }
    return;
  }
  if (act === 'hide-hint') { state.settings.installHintDismissed = true; save(); return renderCloset(); }
  if (act === 'hide-remind') { state.settings.remindHidden = M.todayISO(); save(); return render(); }

  // Camera (the + sheet and the Today log)
  if (act === 'cam-flip') { const box = t.closest('.cam'); return openCam(box, camFacing(box) === 'user' ? 'environment' : 'user'); }
  if (act === 'shutter') {
    const box = t.closest('.cam');
    let blob;
    try { blob = await snap(box); } catch (err) { return toast(err.message); }
    closeCam(box);
    if (t.dataset.for === 'add') { closeSheet($('#dlg-add')); return addFromBlob(blob); }
    if (t.dataset.for === 'log' && logDraft) return setLogPhoto(blob);
    return;
  }

  // Log today
  if (act === 'log') return openLog();
  if (act === 'log-outfit') return openLog({ fromOutfit: true });
  if (t.dataset.logItem && logDraft) {
    toggleIn(logDraft.itemIds, t.dataset.logItem);
    t.setAttribute('aria-pressed', String(logDraft.itemIds.includes(t.dataset.logItem)));
    $('#log-count').textContent = logDraft.itemIds.length;
    return;
  }
  if (act === 'log-skip' && logDraft) { logDraft.skip = true; return refreshLogPhoto(); }
  if (act === 'log-retake' && logDraft) {
    if (logDraft.photoURL) URL.revokeObjectURL(logDraft.photoURL);
    Object.assign(logDraft, { photo: null, photoURL: null, photoId: null, skip: false });
    return refreshLogPhoto();
  }
  if (act === 'log-library' && logDraft) { const f = await pickImage(); if (f) setLogPhoto(f); return; }
  if (act === 'log-save' && logDraft) return saveLog();
  if (act === 'day-photo-del' && dayDraft) { dayDraft.dropped = dayDraft.photoId; dayDraft.photoId = null; dayDraft.note = $('#day-note').value; return renderDay(); }
  if (act === 'settings') return openSettings();

  // Item sheet
  if (t.dataset.type && draft) {
    readItemFields();
    draft.type = t.dataset.type;
    if (typeOf(draft.kind) !== draft.type) draft.kind = TYPES.find((x) => x.id === draft.type).kinds[0];
    return renderItemSheet();
  }
  if (t.dataset.kind && draft) { readItemFields(); draft.kind = t.dataset.kind; return renderItemSheet(); }
  if (t.dataset.pattern && draft) { readItemFields(); draft.pattern = t.dataset.pattern; draft.colour2 = null; return renderItemSheet(); }
  if (t.dataset.colour2 && draft) { readItemFields(); draft.colour2 = t.dataset.colour2; return renderItemSheet(); }
  if (act === 'find-pic' && draft) return openFind();
  if (act === 'find-go') { e.preventDefault(); findState.query = $('#find-q').value.trim(); return runFind(); }
  if (t.dataset.ov && findState) return pickFound(+t.dataset.ov);
  if (act === 'drop-photo' && draft) { readItemFields(); await dropDraftPhoto(); return renderItemSheet(); }
  if (t.dataset.colour && draft) { readItemFields(); draft.colour = t.dataset.colour; return renderItemSheet(); }
  if (t.dataset.weather && draft) { readItemFields(); toggleIn(draft.weather, t.dataset.weather); return renderItemSheet(); }
  if (t.dataset.mood && draft) { readItemFields(); toggleIn(draft.moods, t.dataset.mood); return renderItemSheet(); }
  if (t.dataset.tag && draft) { readItemFields(); toggleIn(draft.tags, t.dataset.tag); return renderItemSheet(); }
  if (act === 'save-item') return saveItem();
  if (act === 'delete-item') return deleteItem();
  if (act === 'crop') return openCrop();
  if (act === 'crop-cancel') return finishCrop(false);
  if (act === 'crop-done') return finishCrop(true);
  if (act === 'crop-reset') { cropState.view = null; cropState.crop = normaliseCrop(null); return layoutCrop(true); }

  // Today
  if (t.dataset.mode && t.closest('#today-mode')) { todayMode = t.dataset.mode; return renderToday(); }
  if ('pickMood' in t.dataset) {
    state.settings.mood = t.dataset.pickMood || null;
    save();
    outfit = null;
    deck = [];
    return renderToday();
  }
  if (t.dataset.shuffle) {
    outfit = { ...reshuffle(state, ctx(), outfit, t.dataset.shuffle), arrange: outfit.arrange };
    return renderToday();
  }
  if (t.dataset.lock) {
    const s = t.dataset.lock;
    if (locks[s]) delete locks[s];
    else locks[s] = outfit.pieces[s];
    return renderToday();
  }
  if (act === 'shuffle-all') { outfit = generate(state, ctx(), { locks }); return renderToday(); }
  if (act === 'save-look') {
    const o = M.saveOutfit(state, outfit.pieces, { mood: state.settings.mood, weather: weather?.bucket, arrange: outfit.arrange || null });
    save();
    return toast(`Saved to your lookbook as “${o.name}” ♡`);
  }
  if (act === 'arrange') { arranging = true; return renderToday(); }
  if (act === 'arrange-done') { arranging = false; return renderToday(); }
  if (act === 'arrange-reset') { if (outfit) outfit.arrange = null; return renderToday(); }
  if (act === 'share-outfit' && outfit) return shareCard({ pieces: outfit.pieces, arrange: outfit.arrange, title: 'Today\'s outfit', sub: [weatherLine(), MOOD_TAGS.find((m) => m.id === state.settings.mood)?.label].filter(Boolean).join(' · ') });
  if (act === 'share-look') { const o = state.outfits.find((x) => x.id === $('#dlg-look').dataset.id); if (o) return shareCard({ pieces: o.pieces, arrange: o.arrange, title: o.name, sub: MOOD_TAGS.find((m) => m.id === o.mood)?.label || '' }); return; }
  if (act === 'share-day' && dayDraft) {
    const note = $('#day-note')?.value.trim() || '';
    const e = M.diaryFor(state, dayDraft.date);
    const pieces = piecesFor(dayDraft.itemIds, dayDraft.outfitId);
    return shareCard({ pieces, arrange: state.outfits.find((o) => o.id === dayDraft.outfitId)?.arrange, title: prettyDate(dayDraft.date), sub: note, photoId: dayDraft.photoId || e?.photoId || null });
  }
  if (act === 'swipe-yes') return swipe(true);
  if (act === 'swipe-no') return swipe(false);
  if (act === 'swipe-save') return swipe(true, true);
  if (act === 'swipe-undo') return undoSwipe();
  if (act === 'place') return openPlace();
  if (act === 'locate') return useMyLocation();
  if (t.dataset.bucket) { setManual(t.dataset.bucket, undefined); closeSheet($('#dlg-place')); return renderToday(); }
  if ('rain' in t.dataset) { setManual(undefined, !(state.settings.manualWeather?.rain)); closeSheet($('#dlg-place')); return renderToday(); }
  if (t.dataset.place) {
    const p = $('#place-results')._places[+t.dataset.place];
    state.settings.place = p;
    delete state.settings.manualWeather;
    save();
    closeSheet($('#dlg-place'));
    await loadWeather(true);
    outfit = null;
    return renderToday();
  }

  // Looks
  if (t.dataset.mode && t.closest('#looks-mode')) { looksMode = t.dataset.mode; return show(looksMode === 'diary' ? 'calendar' : 'outfits'); }
  if (t.dataset.look) return openLook(t.dataset.look);
  if (act === 'delete-look') {
    const id = $('#dlg-look').dataset.id;
    const snapshot = JSON.parse(JSON.stringify(state));
    M.removeOutfit(state, id);
    save();
    closeSheet($('#dlg-look'));
    renderLooks();
    return toast('Look deleted', () => { state = snapshot; save(); renderLooks(); });
  }
  if (act === 'look-wear' || act === 'look-to-today') {
    const o = state.outfits.find((x) => x.id === $('#dlg-look').dataset.id);
    closeSheet($('#dlg-look'));
    outfit = { pieces: { ...o.pieces }, why: '', arrange: o.arrange ? JSON.parse(JSON.stringify(o.arrange)) : null };
    locks = {};
    todayMode = 'flat';
    if (act === 'look-wear') {
      openLog({ fromOutfit: true });
      logDraft.outfitId = o.id;
      return render();
    }
    return show('today');
  }
  if (t.dataset.month) {
    const n = new Date(diaryMonth.y, diaryMonth.m + Number(t.dataset.month), 1);
    diaryMonth = { y: n.getFullYear(), m: n.getMonth() };
    return renderLooks();
  }
  if (t.dataset.day) return openDay(t.dataset.day);
  if (t.dataset.dayItem) {
    dayDraft.note = $('#day-note').value;
    toggleIn(dayDraft.itemIds, t.dataset.dayItem);
    dayDraft.outfitId = null;
    return renderDay();
  }
  if (t.dataset.dayLook) {
    dayDraft.note = $('#day-note').value;
    const o = state.outfits.find((x) => x.id === t.dataset.dayLook);
    dayDraft.outfitId = o.id;
    dayDraft.itemIds = Object.values(o.pieces);
    return renderDay();
  }
  if (act === 'day-save') {
    const note = $('#day-note').value;
    if (!dayDraft.itemIds.length && !note.trim()) M.clearDiary(state, dayDraft.date);
    else M.wear(state, dayDraft.date, dayDraft.itemIds, { outfitId: dayDraft.outfitId, note, photoId: dayDraft.photoId });
    if (dayDraft.dropped) dropPhoto(dayDraft.dropped);
    save();
    closeSheet($('#dlg-day'));
    return renderLooks();
  }
  if (act === 'day-clear') {
    dropPhoto(M.diaryFor(state, dayDraft.date)?.photoId);
    M.clearDiary(state, dayDraft.date);
    save();
    closeSheet($('#dlg-day'));
    return renderLooks();
  }

  // Wishlist
  if (t.dataset.gap) {
    const g = $('#wish-body')._gaps.find((x) => x.id === t.dataset.gap);
    M.addWish(state, { ...g.wish, note: g.title });
    save();
    renderWish();
    return toast(`${g.wish.name} is on your wishlist`);
  }
  if (t.dataset.wish) return openWish(t.dataset.wish);
  if (act === 'wish-paste') {
    try {
      const text = await navigator.clipboard.readText();
      if (text) return addWishFromText(text);
    } catch {}
    $('#wish-q')?.focus();
    return toast('Paste the link into the box');
  }
  if (act === 'wish-refresh' && wishDraft) {
    readWishFields();
    M.updateWish(state, wishDraft.id, wishDraft);
    await fetchPreview(M.findWish(state, wishDraft.id));
    wishDraft = JSON.parse(JSON.stringify(M.findWish(state, wishDraft.id)));
    renderWish();
    return renderWishSheet();
  }
  if (act === 'wish-photo' && wishDraft) {
    readWishFields();
    const f = await pickImage();
    if (!f) return;
    const { original, w, h } = await importPhoto(f);
    const { thumb, colours } = await renderPhoto(original, null);
    const photoId = `w${M.newId()}`;
    await storePhoto(photoId, { original, thumb, cutout: null, w, h });
    if (wishDraft.photoId && wishDraft.photoId !== M.findWish(state, wishDraft.id)?.photoId) dropPhoto(wishDraft.photoId);
    wishDraft.photoId = photoId;
    if (colours[0]) wishDraft.colour = colours[0].hex;
    return renderWishSheet();
  }
  if (act === 'wish-save' && wishDraft) {
    readWishFields();
    const before = M.findWish(state, wishDraft.id);
    if (before?.photoId && before.photoId !== wishDraft.photoId) dropPhoto(before.photoId);
    const linkChanged = before && before.link !== wishDraft.link;
    const w = M.updateWish(state, wishDraft.id, wishDraft);
    save();
    closeSheet($('#dlg-wish'));
    renderWish();
    if (linkChanged && w?.link) { await fetchPreview(w); renderWish(); }
    return;
  }
  if (act === 'wish-got' && wishDraft) {
    readWishFields();
    M.updateWish(state, wishDraft.id, wishDraft);
    return boughtWish(wishDraft.id);
  }
  if (act === 'wish-remove' && wishDraft) {
    const snapshot = JSON.parse(JSON.stringify(state));
    const gone = M.removeWish(state, wishDraft.id);
    save();
    closeSheet($('#dlg-wish'));
    renderWish();
    if (gone?.photoId && !DEMO) setTimeout(() => { if (!M.usedPhotoIds(state).includes(gone.photoId)) dropPhoto(gone.photoId); }, 7000);
    return toast('Removed', () => { state = snapshot; save(); renderWish(); });
  }
  if (t.dataset.got) { t.disabled = true; return boughtWish(t.dataset.got); }
  if (t.dataset.unwish) {
    const snapshot = JSON.parse(JSON.stringify(state));
    M.removeWish(state, t.dataset.unwish);
    save();
    renderWish();
    return toast('Removed', () => { state = snapshot; save(); renderWish(); });
  }

  // Settings
  if (t.dataset.unit) {
    state.settings.unit = t.dataset.unit;
    save();
    closeSheet($('#dlg-settings'));
    openSettings();
    return;
  }
  if (act === 'export') return exportBackup();
  if (act === 'import') { $('#file-backup').value = ''; return $('#file-backup').click(); }
  if (act === 'erase') {
    if (!confirm('Erase every piece, photo, look and diary entry on this phone? Save a backup first if you might want them.')) return;
    await db.clearAll();
    location.reload();
    return;
  }
  if (act === 'undo') {
    const tt = $('#toast');
    tt.hidden = true;
    tt._undo?.();
  }
});

document.addEventListener('submit', (e) => {
  e.preventDefault();
  if (e.target.id === 'place-form') searchPlace($('#place-q').value);
  if (e.target.id === 'wish-form') addWishFromText($('#wish-q').value);
  if (e.target.id === 'add-link-form') addItemFromLink($('#add-link').value);
});

document.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && e.target.id === 'item-tag') {
    e.preventDefault();
    readItemFields();
    addTag(e.target.value);
    renderItemSheet();
    setTimeout(() => $('#item-tag')?.focus(), 0);
  }
  if (e.key === 'Enter' && e.target.id === 'item-name') e.target.blur();
});

document.addEventListener('focusout', (e) => {
  if (e.target.id === 'look-name') {
    const o = state.outfits.find((x) => x.id === $('#dlg-look').dataset.id);
    if (o && e.target.value.trim()) { o.name = e.target.value.trim(); save(); renderLooks(); }
  }
});

function toggleIn(list, v) {
  const i = list.indexOf(v);
  if (i >= 0) list.splice(i, 1);
  else list.push(v);
}

// ---------- Keep scroll positions across redraws ----------
// Every redraw replaces HTML; without this a tapped tag or chip sent the page (or sheet) back to the top
// and sideways chip rows back to their start.
function scrollers() {
  return keyAll($$(SCROLLERS).map((el) => ({ owner: el.closest('dialog, section')?.id || el.tagName.toLowerCase(), name: el.id || el.className, el })));
}
function keepScroll(fn) {
  return function kept(...args) {
    const saved = takeScroll(scrollers());
    const restore = () => putScroll(scrollers(), saved, (key) => pageTarget !== null && key.startsWith('main|'));
    const out = fn.apply(this, args);
    restore();
    if (out && typeof out.then === 'function') out.then(() => restore(), () => {});
    return out;
  };
}
render = keepScroll(render);
renderCloset = keepScroll(renderCloset);
renderFilterSheet = keepScroll(renderFilterSheet);
renderFilterSide = keepScroll(renderFilterSide);
renderToday = keepScroll(renderToday);
renderLooks = keepScroll(renderLooks);
renderWish = keepScroll(renderWish);
renderItemSheet = keepScroll(renderItemSheet);
refreshPhoto = keepScroll(refreshPhoto);
renderFind = keepScroll(renderFind);
renderDay = keepScroll(renderDay);
renderLog = keepScroll(renderLog);
refreshLogPhoto = keepScroll(refreshLogPhoto);
renderWishSheet = keepScroll(renderWishSheet);

// ---------- Start ----------
async function start() {
  if (DEMO) state = demoState();
  else {
    try {
      state = M.normalise(await db.getState());
    } catch (e) {
      toast(`Couldn't open your closet: ${e.message}`);
    }
  }
  if (!state.settings.unit) state.settings.unit = /^en-(US|LR|MM)$/i.test(navigator.language) ? 'F' : 'C';
  if (params.get('weather')) {
    const [b, r] = params.get('weather').split(',');
    weather = manualWeather(b, r === 'rain');
  } else await loadWeather();
  if (params.get('seed')) outfit = generate(state, ctx(Number(params.get('seed'))), {});
  if (params.get('mode') === 'swipe') todayMode = 'swipe';
  if (params.get('looks') === 'diary') looksMode = 'diary';
  show((location.hash || '#closet').slice(1), { instant: true });
  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
  window.__cb = { state: () => state, openItem, openAdd, openLook, openDay, openSettings, openPlace, show, openFind, openLog, openWish, addFromBlob, shareCard, storePhoto,
    setArrange: (arr) => { ensureOutfit(); outfit.arrange = arr; arranging = true; renderToday(); },
    icons: (kinds, colour) => kinds.map((k) => `<span style="display:inline-flex;flex-direction:column;align-items:center;width:86px;font-size:11px">${iconSVG(k, colour)}${esc(KIND_LABELS[k] || k)}</span>`).join('') };
  // Shared from another app (Android's share sheet; on iPhone, paste instead): the link becomes a wish.
  const shared = [params.get('title'), params.get('text'), params.get('url')].filter(Boolean).join(' ');
  if (shared && extractURL(shared) && !DEMO) {
    history.replaceState(null, '', `./#wish`);
    addWishFromText(shared);
  } else setTimeout(checkPrices, 1500);
}

start();
