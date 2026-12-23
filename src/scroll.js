// Keep scroll positions when a screen or sheet is redrawn. The app redraws a whole page (or a sheet's
// body) after a tap, and a replaced scroller starts again at the top: tapping a tag low on a long page
// jumped back up. Before a redraw we note every scroller's position by a stable key, and put it back after.
// Pure on purpose: the app passes in { key, el } pairs, so this is tested without a browser.

// What scrolls: the phone pager, each page, open sheets (and their bodies), sideways chip rows,
// Today's three choices.
export const SCROLLERS = 'main, .view, dialog[open], dialog[open] .sheet-body, .chips.scroll, .slot-strip, .trio, .find-grid, #side-filter';

// A key that survives a redraw: the owner (page or sheet id), the element's id or class, and its
// position among same-looking elements in that owner.
export function keyAll(entries) {
  const seen = new Map();
  return entries.map(({ owner, name, el }) => {
    const base = `${owner || 'page'}|${name || ''}`;
    const n = seen.get(base) || 0;
    seen.set(base, n + 1);
    return { key: `${base}|${n}`, el };
  });
}

export function takeScroll(list) {
  const saved = new Map();
  for (const { key, el } of list) if (el && (el.scrollTop || el.scrollLeft)) saved.set(key, { top: el.scrollTop, left: el.scrollLeft });
  return saved;
}

// skip(key) → true leaves that scroller alone (e.g. the pager while a tab tap is sliding it).
export function putScroll(list, saved, skip = () => false) {
  let moved = 0;
  for (const { key, el } of list) {
    const s = saved.get(key);
    if (!s || !el || skip(key)) continue;
    if (el.scrollTop !== s.top) { el.scrollTop = s.top; moved++; }
    if (el.scrollLeft !== s.left) { el.scrollLeft = s.left; moved++; }
  }
  return moved;
}
