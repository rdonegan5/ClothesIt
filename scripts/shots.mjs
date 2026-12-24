// Screenshots at iPhone size (390×844 CSS px, 3× like an iPhone 14/15) with the sample closet, then a PC.
// Usage: node scripts/shots.mjs [out folder]   (default: shots/). ONLY='^p0' takes some of them. PHONE_W=375 (or 430) checks other phone widths.
// Uses `npm run serve` if it's running, or starts its own server.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';
import { launch, sleep } from './cdp.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const out = resolve(process.argv[2] || join(root, 'shots'));
const port = Number(process.env.PORT) || 5183;
const phoneW = Number(process.env.PHONE_W) || 390;
const base = `http://localhost:${port}/`;
mkdirSync(out, { recursive: true });

let server = null;
try {
  await fetch(base + 'manifest.webmanifest');
} catch {
  server = spawn(process.execPath, [join(root, 'scripts/serve.mjs')], { stdio: 'ignore' });
  await sleep(700);
}

const b = await launch();
const errors = [];
b.on((m) => {
  if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text);
  if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') errors.push(m.params.args.map((a) => a.value ?? a.description).join(' '));
});
await b.send('Runtime.enable');
await b.send('Page.enable');
const phone = async () => {
  await b.send('Emulation.setDeviceMetricsOverride', { width: phoneW, height: 844, deviceScaleFactor: 3, mobile: true, screenWidth: phoneW, screenHeight: 844 });
  await b.send('Emulation.setUserAgentOverride', { userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1' });
  await b.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
};
const pc = async () => {
  await b.send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1.5, mobile: false });
  await b.send('Emulation.setUserAgentOverride', { userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36 Edg/131.0' });
  await b.send('Emulation.setTouchEmulationEnabled', { enabled: false });
};

const only = process.env.ONLY ? new RegExp(process.env.ONLY) : null;
async function shot(name, url, js) {
  if (only && !only.test(name)) return;
  await b.send('Page.navigate', { url: 'about:blank' });
  await sleep(100);
  await b.send('Page.navigate', { url: base + url });
  await sleep(900);
  if (js) {
    for (let i = 0; i < 30; i++) {
      const { result } = await b.send('Runtime.evaluate', { expression: 'typeof __cb', returnByValue: true });
      if (result.value === 'object' || !url.includes('demo')) break;
      await sleep(100);
    }
    const r = await b.send('Runtime.evaluate', { expression: `(async () => { ${js} })()`, awaitPromise: true });
    if (r.exceptionDetails) errors.push(`${name}: ${r.exceptionDetails.exception?.description || r.exceptionDetails.text}`);
    await sleep(700);
  }
  const { data } = await b.send('Page.captureScreenshot', { format: 'png' });
  writeFileSync(join(out, `${name}.png`), Buffer.from(data, 'base64'));
  console.log('shot', name);
}

const W = 'weather=mild,rain';
const T = `?demo&${W}&seed=7`;
const wait = (ms) => `await new Promise((r) => setTimeout(r, ${ms}));`;
const item = (name) => `__cb.state().items.find((i) => i.name === ${JSON.stringify(name)}).id`;
// A photo piece still filed as a T-shirt although its name says dress: the Closet's "Check" card.
const misfiled = `const s = __cb.state(); s.items.push({ ...s.items.find((i) => i.name === 'White tee'), id: 'xfiled', name: 'Green wrap dress', colour: '#6f9a6a', goes: [], never: [] }); __cb.render();`;
// A rule of your own and two learned pairs, for the Outfit rules sheet.
const learned = `const s = __cb.state(); s.rules.push({ id: 'r1', a: 'kind:skirt', b: 'kind:sneakers', verdict: 'never' });
  s.ratings[[${item('Pink cardigan')}, ${item('Blue jeans')}].sort().join('|')] = 3;
  s.ratings[[${item('Black cami')}, ${item('Brown ankle boots')}].sort().join('|')] = -2;`;

await phone();
// Today
await shot('p01-today', `${T}#today`);
await shot('p02-today-more', `${T}#today`, `__cb.menu(true)`);
await shot('p03-today-3-choices', `${T}&mode=three#today`);
await shot('p04-change-vibe', `${T}#today`, `__cb.openVibe()`);
await shot('p05-vibe-picked', `${T}#today`, `__cb.setVibe('date')`);
await shot('p06-start-from-one-piece', `${T}#today`, `__cb.openPick({ mode: 'anchor' })`);
await shot('p07-built-around', `${T}#today`, `__cb.setAnchor(${item('Plaid pleated skirt')})`);
await shot('p08-worn-today', `${T}#today`, `__cb.wear()`);
await shot('p09-today-cold', `?demo&weather=cold&seed=3#today`);
await shot('p10-today-hot', `?demo&weather=hot&seed=11#today`);
// Closet (clothes and Wishlist), the item sheet's pairs, Settings → Outfit rules
await shot('p11-closet', `${T}#closet`, misfiled);
await shot('p12-filed-sheet', `${T}#closet`, `${misfiled} __cb.openFiled()`);
await shot('p13-wishlist', `${T}#wish`);
const pair = `const s = __cb.state(); const t = s.items.find((i) => i.name === 'White tee'), j = s.items.find((i) => i.name === 'Blue jeans'), k = s.items.find((i) => i.name === 'Strappy heels'); t.goes = [j.id]; j.goes = [t.id]; t.never = [k.id]; k.never = [t.id];`;
await shot('p14-item-pairs', `${T}#closet`, `${pair} __cb.openItem(${item('White tee')}); ${wait(200)} document.querySelector('#dlg-item .field.pairs').scrollIntoView({ block: 'center' });`);
await shot('p15-pair-picker', `${T}#closet`, `__cb.openItem(${item('Plaid pleated skirt')}); ${wait(200)} document.querySelector('[data-act=pair-add][data-list=never]').click(); ${wait(200)} document.querySelector('#dlg-pick [data-pick]')?.click();`);
await shot('p16-settings', `${T}#closet`, `await __cb.openSettings()`);
await shot('p17-outfit-rules', `${T}#closet`, `${learned} __cb.openRules()`);
// Looks
await shot('p18-looks', `${T}#looks`);
await shot('p19-diary', `${T}#diary`);
await shot('p20-log-photo', `${T}#today`, `__cb.wear(); ${wait(300)} __cb.openLog(); ${wait(1500)}`);
await shot('p21-empty', `#today`); // the screenshot browser starts with nothing saved
// The add flow (the + sheet, a typed piece with its tags), the weather sheet and the filter panel.
await shot('p22-add-sheet', `${T}#closet`, `__cb.openAdd(); ${wait(400)}`);
await shot('p23-new-piece', `${T}#closet`, `__cb.openItem(null, { name: 'Pink knit beanie', type: 'accessory', kind: 'beanie', weather: ['winter'], moods: ['cozy', 'cute'], favourite: true }); ${wait(300)} document.querySelector('#dlg-item .types').scrollIntoView({ block: 'start' });`);
await shot('p24-place-sheet', `${T}#today`, `__cb.openPlace()`);
await shot('p25-filter', `${T}#closet`, `document.querySelector('#view-closet [data-act=filter]').click(); ${wait(300)} document.querySelector('#dlg-filter .f-group:nth-child(4)')?.scrollIntoView({ block: 'start' });`);
// Wardrobe style
await shot('w01-today', `${T}&theme=wardrobe#today`);
await shot('w02-today-more', `${T}&theme=wardrobe#today`, `__cb.menu(true)`);
await shot('w03-3-choices', `${T}&theme=wardrobe&mode=three#today`);
await shot('w04-worn', `${T}&theme=wardrobe#today`, `__cb.wear()`);
await shot('w05-closet', `${T}&theme=wardrobe#closet`, misfiled);
await shot('w06-pair-picker', `${T}&theme=wardrobe#closet`, `__cb.openItem(${item('White tee')}); ${wait(200)} document.querySelector('[data-act=pair-add][data-list=goes]').click();`);
await shot('w07-outfit-rules', `${T}&theme=wardrobe#closet`, `${learned} __cb.openRules()`);
await shot('w08-vibe', `${T}&theme=wardrobe#today`, `__cb.openVibe()`);

// PC (1440×900): the sidebar, one screen at a time; Today is its own page.
await pc();
await shot('pc1-today', `${T}#today`);
await shot('pc2-today-3-choices', `${T}&mode=three#today`);
await shot('pc3-worn', `${T}#today`, `__cb.wear()`);
await shot('pc4-closet', `${T}#closet`, misfiled);
await shot('pc5-wishlist', `${T}#wish`);
await shot('pc6-looks', `${T}#looks`);
await shot('pc7-diary', `${T}#diary`);
await shot('pc8-today-wardrobe', `${T}&theme=wardrobe#today`);

await b.close();
if (server) server.kill();
if (errors.length) {
  console.log('Page errors:\n' + [...new Set(errors)].join('\n'));
  process.exitCode = 1;
}
