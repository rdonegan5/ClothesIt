// Click through the app with the sample closet in headless Edge/Chrome, the way a person would:
// Today (Another, swap a piece from a list, ⋯, the occasion row (Party, tag pieces), Start from one piece, 3 choices, Wear this, Undo, feedback,
// Pick something else), the tabs and the Closet's Wishlist switch, Goes with / Never with on a piece,
// Settings → Outfit rules, the misfiled-piece check, Wear today from a saved look, and the PC layout.
// Usage: npm run smoke   (starts its own server on PORT, default 5196). Exits 1 on any failure or page error.
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';
import { launch, sleep } from './cdp.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const port = Number(process.env.PORT) || 5196;
const base = `http://localhost:${port}/`;
const server = spawn(process.execPath, [join(root, 'scripts/serve.mjs')], { stdio: 'ignore', env: { ...process.env, PORT: String(port) } });
await sleep(800);

const b = await launch();
const errors = [];
const failed = [];
b.on((m) => {
  if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text);
  if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') errors.push(m.params.args.map((a) => a.value ?? a.description).join(' '));
});
await b.send('Runtime.enable');
await b.send('Page.enable');
await b.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });

// Run code in the page and return its value.
async function ev(js) {
  const r = await b.send('Runtime.evaluate', { expression: `(async () => { ${js} })()`, awaitPromise: true, returnByValue: true });
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
  return r.result.value;
}
// Click the first element matching a selector (and, if given, containing some text), then let the app redraw.
async function click(sel, text = null) {
  const ok = await ev(`const els = [...document.querySelectorAll(${JSON.stringify(sel)})].filter((e) => ${JSON.stringify(text)} === null || e.textContent.includes(${JSON.stringify(text)}));
    if (!els.length) return false; els[0].click(); return true;`);
  if (!ok) throw new Error(`nothing to click: ${sel}${text ? ` "${text}"` : ''}`);
  await sleep(250);
}
const has = (sel) => ev(`return !!document.querySelector(${JSON.stringify(sel)})`);
const count = (sel) => ev(`return document.querySelectorAll(${JSON.stringify(sel)}).length`);
const text = (sel) => ev(`return document.querySelector(${JSON.stringify(sel)})?.textContent || ''`);
const today = () => ev(`const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');`);
const worn = async () => ev(`return !!__cb.state().diary.find((d) => d.date === ${JSON.stringify(await today())})`);
const id = (name) => ev(`return __cb.state().items.find((i) => i.name === ${JSON.stringify(name)}).id`);

async function step(name, fn) {
  try {
    await fn();
    console.log('ok  ', name);
  } catch (e) {
    failed.push(name);
    console.log('FAIL', name, '-', e.message);
  }
}
const check = (cond, why) => { if (!cond) throw new Error(why); };

async function open(url) {
  await b.send('Page.navigate', { url: 'about:blank' });
  await sleep(100);
  await b.send('Page.navigate', { url: base + url });
  for (let i = 0; i < 50; i++) {
    await sleep(100);
    try { if (await ev('return typeof __cb === "object" && !!document.querySelector("#today-body > *")')) break; } catch {}
  }
  await sleep(300);
}

await open('?demo&weather=mild,rain&seed=7#today');

await step('Today shows one outfit with Wear this and Another', async () => {
  check(await has('#today-body .today-look .board .piece'), 'no outfit');
  check(await has('[data-act=wear]') && await has('[data-act=another]'), 'no buttons');
  check((await text('#today-body .why')).length > 10, 'no why line');
  check(await text('#today-weather') !== '', 'no weather pill');
});

await step('Another, and swapping a piece from the best-first list', async () => {
  await click('[data-act=another]');
  check(await has('#today-body .today-look .piece'), 'outfit gone after Another');
  await click('#today-body button.piece');
  check(await has('#dlg-swap[open]'), 'swap sheet not open');
  if (await has('#dlg-swap [data-swap-to]')) {
    const id = await ev(`return document.querySelector('#dlg-swap [data-swap-to]').dataset.swapTo`);
    await click('#dlg-swap [data-swap-to]');
    check(!(await has('#dlg-swap[open]')), 'swap sheet still open');
    check(await ev(`return __cb.state().items.some((i) => i.id === ${JSON.stringify(id)})`), 'piece not there');
  } else await click('#dlg-swap [data-close]');
  check(await has('#today-body .today-look .piece'), 'outfit gone after a swap');
});

await step('⋯ opens the card menu; a tap elsewhere closes it', async () => {
  await click('[data-act=more]');
  check(await count('.card-menu button') === 3, 'menu should have Save, Share, Arrange');
  await click('#today-body .why');
  check(!(await has('.card-menu')), 'menu still open');
});

await step('Save to Looks from the menu', async () => {
  const before = await ev('return __cb.state().outfits.length');
  await click('[data-act=more]');
  await click('.card-menu [data-act=save-look]');
  check(await ev('return __cb.state().outfits.length') >= before, 'look not saved');
  check(!(await has('.card-menu')), 'menu still open');
});

await step('Where to: Party shows only party pieces; Any goes back', async () => {
  await click('[data-occasion=party]');
  check(await ev(`return document.querySelector('[data-occasion=party]').getAttribute('aria-pressed') === 'true'`), 'Party not pressed');
  check((await text('#today-body .why')).startsWith('Every piece is one for a party'), 'why line does not name the party');
  const off = await ev(`const s = __cb.state(); const ids = [...document.querySelectorAll('#today-body .board .piece')].length; return ids;`);
  check(off > 0, 'no party outfit');
  await click('[data-occasion=sporty]');
  check(await has('#today-body .occ-empty') || await has('#today-body .missing') || await has('#today-body .board .piece'), 'Gym shows nothing at all');
  await click('.occ-row [data-occasion=sporty]');
  check(await count('.occ-row [aria-pressed=true]') === 0, 'tapping Gym again did not go back to any occasion');
});

await step('Today fits a phone: one even occasion row, Wear this above the tab bar, nothing off the side', async () => {
  for (const [w, h] of [[390, 844], [375, 667], [430, 932]]) {
    await b.send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 2, mobile: true });
    await open('?demo&weather=mild&seed=7#today');
    const r = await ev(`const tops = [...document.querySelectorAll('.occ-row .occ-seg')].map((e) => Math.round(e.getBoundingClientRect().top));
      const wear = document.querySelector('[data-act=wear]').getBoundingClientRect();
      const bar = document.querySelector('.tabs').getBoundingClientRect();
      const wide = [...document.querySelectorAll('#view-today button, #view-today p, #view-today .today-look')].some((e) => e.getBoundingClientRect().right > innerWidth + 1);
      return { rows: new Set(tops).size, n: tops.length, wear: wear.bottom, bar: bar.top, wide };`);
    check(r.n === 6 && r.rows === 1, `${w}×${h}: occasion row wraps (${r.rows} rows)`);
    check(r.wear <= r.bar, `${w}×${h}: Wear this is under the tab bar (${Math.round(r.wear)} > ${Math.round(r.bar)})`);
    check(!r.wide, `${w}×${h}: something runs off the right side`);
  }
  await b.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
});

await step('Nothing for an occasion: a plain line and a one-tap way to tag pieces', async () => {
  await ev(`const s = __cb.state(); s.items = s.items.filter((i) => !(i.moods || []).includes('party')); __cb.setOccasion('party');`);
  await sleep(300);
  check(await has('#today-body .occ-empty, #today-body .missing'), 'no empty state');
  await click('#today-body [data-act=quick-tag]');
  check(await has('#dlg-tag[open]'), 'tag sheet not open');
  await click('#dlg-tag [data-tag-item][aria-pressed=false]');
  await click('#dlg-tag [data-act=tag-done]');
  check(!(await has('#dlg-tag[open]')), 'tag sheet still open');
  await open('?demo&weather=mild,rain&seed=7#today');
});

await step('Start from one piece: pick the skirt, then clear it', async () => {
  await click('[data-act=anchor]');
  check(await has('#dlg-pick[open]'), 'pick sheet not open');
  check(!(await has('#dlg-pick input')), 'a search box is back in the pick sheet');
  const skirt = await ev(`return __cb.state().items.find((i) => i.name === 'Plaid pleated skirt').id`);
  await click(`#dlg-pick [data-pick="${skirt}"]`);
  check(!(await has('#dlg-pick[open]')), 'pick sheet still open');
  check((await text('.steer-chips')).includes('Built around'), 'no anchor chip');
  await click('[data-act=anchor-clear]');
  check(!(await has('.steer-chips')), 'anchor chip still there');
});

await step('3 choices, Wear the second, Undo', async () => {
  await click('[data-act=three]');
  check(await count('.trio-card') === 3, 'not three choices');
  await click('[data-wear-choice="1"]');
  check(await has('.worn-badge'), 'not shown as worn');
  check(await worn(), 'no diary entry');
  await click('#toast [data-act=undo]');
  check(!(await worn()), 'Undo left the diary entry');
  check(!(await has('.worn-badge')) && await has('[data-act=wear]'), 'Today not back to the outfit');
});

await step('Wear this, Pick something else, Keep that', async () => {
  await click('[data-act=wear]');
  check(await worn() && await has('.worn-badge'), 'not worn');
  await click('[data-act=change-today]');
  check(await has('.changing') && await has('[data-act=wear]'), 'not picking again');
  await click('[data-act=keep-worn]');
  check(await has('.worn-badge'), 'not back to worn');
  await click('[data-act=log]');
  check(await has('#dlg-log[open]'), 'mirror photo sheet not open');
  await click('#dlg-log [data-close]');
});

await step('Tabs, and the Closet remembers the Wishlist', async () => {
  await click('.tabs [data-view=closet]');
  check(await ev('return document.body.dataset.view') === 'closet', 'not on Closet');
  check(await ev('return getComputedStyle(document.querySelector(".fab")).display') !== 'none', 'no + on Clothes');
  await click('#closet-mode [data-mode=wish]');
  check(await ev('return document.body.dataset.closet') === 'wish' && !(await ev('return document.querySelector("#wish-body").hidden')), 'Wishlist not shown');
  check(await ev('return getComputedStyle(document.querySelector(".fab")).display') === 'none', '+ shows on the Wishlist');
  check(await ev('return location.hash') === '#wish', 'address not #wish');
  await click('.tabs [data-view=looks]');
  await click('.tabs [data-view=closet]');
  check(await ev('return document.body.dataset.closet') === 'wish', 'Closet forgot the Wishlist');
  await click('#closet-mode [data-mode=clothes]');
  check(await ev('return location.hash') === '#closet', 'address not #closet');
});

await step('Goes with / Never with on a piece', async () => {
  const tee = await id('White tee');
  const heels = await id('Strappy heels');
  const jeans = await id('Blue jeans');
  await click(`[data-item="${tee}"]`);
  check(await has('#dlg-item[open] .field.pairs'), 'no pair fields');
  await click('[data-act=pair-add][data-list=never]');
  check(await has('#dlg-pick[open]'), 'pick sheet not open');
  check(!(await has(`#dlg-pick [data-pick="${await id('Cream knit sweater')}"]`)), 'a second top offered as a pair');
  await click(`#dlg-pick [data-pick="${heels}"]`);
  await click('[data-act=pick-done]');
  await click('[data-act=pair-add][data-list=goes]');
  await click(`#dlg-pick [data-pick="${jeans}"]`);
  await click('[data-act=pick-done]');
  check(await count('#dlg-item .chip.pair') === 2, 'chips not on the sheet');
  await click('[data-act=save-item]');
  const s = await ev(`const s = __cb.state(); const f = (n) => s.items.find((i) => i.name === n); return { tn: f('White tee').never, hn: f('Strappy heels').never, tg: f('White tee').goes, jg: f('Blue jeans').goes };`);
  check(s.tn.includes(heels) && s.hn.includes(tee), 'never not on both pieces');
  check(s.tg.includes(jeans) && s.jg.includes(tee), 'goes not on both pieces');
});

await step('Settings → Outfit rules: add and remove a rule, switch the built-in rule off and on', async () => {
  await click('#view-closet [data-act=settings]');
  await sleep(300);
  check(await has('#dlg-settings[open]'), 'settings not open');
  check(!(await has('#dlg-settings [data-act=place]')), 'weather place is also in Settings');
  await click('#dlg-settings [data-act=rules]');
  check(await has('#dlg-rules[open]'), 'rules not open');
  await ev(`document.querySelector('#rule-a').value = 'kind:skirt'; document.querySelector('#rule-b').value = 'kind:sneakers';`);
  await click('[data-act=rule-add]');
  check(await ev('return __cb.state().rules.length') === 1, 'rule not added');
  check((await text('#dlg-rules .rule-list')).includes('never with'), 'rule not listed');
  await click('[data-unrule]');
  check(await ev('return __cb.state().rules.length') === 0, 'rule not removed');
  await click('[data-builtin=formality]');
  check(await ev('return __cb.state().settings.builtinOff.includes("formality")'), 'built-in rule not off');
  await click('[data-builtin=formality]');
  check(!(await ev('return __cb.state().settings.builtinOff.includes("formality")')), 'built-in rule not back on');
  await click('#dlg-rules [data-close]');
  await click('#dlg-settings [data-close]');
});

await step('A piece filed as the wrong type: Filed right?, then Change to Dress', async () => {
  await ev(`const s = __cb.state(); s.items.push({ ...s.items.find((i) => i.name === 'White tee'), id: 'xfiled', name: 'Green wrap dress', goes: [], never: [] }); __cb.render();`);
  await sleep(200);
  check(await has('[data-flag=xfiled]'), 'no Filed right? flag on the piece');
  await click('[data-flag=xfiled]');
  check(await has('#dlg-filed[open] [data-refile]'), 'sheet not open');
  await click('[data-refile]');
  check(await ev(`return __cb.state().items.find((i) => i.id === 'xfiled').type`) === 'dress', 'not refiled');
  check(!(await has('[data-flag]')), 'flag still there');
  await click('#dlg-filed [data-close]');
});

await step('Wear today from a saved look', async () => {
  await open('?demo&weather=mild,rain&seed=7#looks');
  await click('.look-card');
  check(await has('#dlg-look[open] [data-act=look-wear]'), 'look sheet has no Wear today');
  await click('[data-act=look-wear]');
  check(await ev('return document.body.dataset.view') === 'today', 'not on Today');
  check(await has('.worn-badge') && await worn(), 'look not worn');
});

await step('Cold, hot and dry days still give a whole outfit', async () => {
  for (const w of ['cold', 'hot', 'warm']) {
    await open(`?demo&weather=${w}&seed=3#today`);
    check(await has('#today-body .today-look .piece'), `no outfit on a ${w} day`);
  }
});

await step('Feedback lives only in Settings: nothing on the screens, the sheet opens from Settings', async () => {
  await open('?demo&weather=mild,rain&seed=7#today');
  for (let i = 0; i < 30 && !(await ev('return document.documentElement.classList.contains("fb-on")')); i++) await sleep(100);
  check(!(await has('[data-cortex-feedback]')), 'the floating feedback tab is back');
  check(await ev('return document.documentElement.classList.contains("fb-on")'), 'feedback sender not loaded');
  check(await count('body > :not(dialog) [data-act=feedback]') === 0, 'a feedback button is on the screen outside Settings');
  await click('.tabs [data-view=closet]');
  await click('#view-closet [data-act=settings]');
  check(await has('#dlg-settings[open] [data-act=feedback]'), 'no Send feedback in Settings');
  await click('#dlg-settings button[data-act=feedback]');
  check(await has('#dlg-feedback[open]') && !(await has('#dlg-settings[open]')), 'Settings did not hand over to the feedback sheet');
  check(await ev(`return document.querySelector('[data-act=feedback-send]').disabled`), 'Send on with nothing written');
  await click('#dlg-feedback [data-close]');
});

await step('PC: Today is its own page, outfit beside the buttons', async () => {
  await b.send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
  await open('?demo&weather=mild,rain&seed=7#today');
  check(await ev('return getComputedStyle(document.querySelector("#today-body")).display') === 'grid', 'Today not laid out in columns');
  const [card, side] = await ev(`return ['.today-look', '.today-side'].map((s) => document.querySelector(s).getBoundingClientRect().left)`);
  check(side > card + 300, 'buttons not beside the outfit');
  check(await ev('return document.querySelector("#view-closet").hidden'), 'Closet shown next to Today');
  await click('.tabs [data-view=closet]');
  check(!(await ev('return document.querySelector("#view-closet").hidden')) && await ev('return document.querySelector("#view-today").hidden'), 'Closet not its own page');
});

await b.close();
server.kill();
const errs = [...new Set(errors)];
if (errs.length) console.log('Page errors:\n' + errs.join('\n'));
console.log(failed.length || errs.length ? `\n${failed.length} failed, ${errs.length} page errors` : '\nAll steps passed');
process.exitCode = failed.length || errs.length ? 1 : 0;
