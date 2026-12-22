import { test } from 'node:test';
import assert from 'node:assert/strict';
import { keyAll, takeScroll, putScroll, SCROLLERS } from '../src/scroll.js';

const el = (top = 0, left = 0) => ({ scrollTop: top, scrollLeft: left });

test('redraws keep each scroller where it was (pages, sheet bodies, chip rows)', () => {
  // Before: the closet page scrolled down, the sheet body scrolled, the second chip row scrolled sideways.
  const before = keyAll([
    { owner: 'main', name: '', el: el(0, 390) },
    { owner: 'view-closet', name: 'view', el: el(1200) },
    { owner: 'dlg-item', name: 'sheet-body', el: el(640) },
    { owner: 'view-closet', name: 'chips scroll', el: el(0, 0) },
    { owner: 'view-closet', name: 'chips scroll', el: el(0, 180) },
  ]);
  const saved = takeScroll(before);
  assert.equal(saved.size, 4, 'only scrolled ones are kept');
  // After: the page and sheet were rebuilt, so the new elements start at 0.
  const after = keyAll([
    { owner: 'main', name: '', el: el(0, 390) },
    { owner: 'view-closet', name: 'view', el: el(0) },
    { owner: 'dlg-item', name: 'sheet-body', el: el(0) },
    { owner: 'view-closet', name: 'chips scroll', el: el(0, 0) },
    { owner: 'view-closet', name: 'chips scroll', el: el(0, 0) },
  ]);
  const moved = putScroll(after, saved);
  assert.equal(moved, 3);
  assert.equal(after[1].el.scrollTop, 1200);
  assert.equal(after[2].el.scrollTop, 640);
  assert.equal(after[3].el.scrollLeft, 0);
  assert.equal(after[4].el.scrollLeft, 180, 'same-looking rows are told apart by their order');
});

test('the pager can be left alone while a tab tap slides it', () => {
  const list = keyAll([{ owner: 'main', name: '', el: el(0, 0) }]);
  const saved = new Map([[list[0].key, { top: 0, left: 780 }]]);
  putScroll(list, saved, (k) => k.startsWith('main|'));
  assert.equal(list[0].el.scrollLeft, 0);
  putScroll(list, saved);
  assert.equal(list[0].el.scrollLeft, 780);
});

test('the scroller list covers pages, sheets and sideways rows', () => {
  for (const s of ['main', '.view', 'dialog[open] .sheet-body', '.chips.scroll', '.slot-strip']) assert.ok(SCROLLERS.includes(s), s);
});
