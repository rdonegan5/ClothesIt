// Before/after shots for the 2026-12-26 review: the outfit picker with a real-looking closet
// (test/fixtures/closet.js), every sheet with a text box, and the feedback button, at phone and PC
// sizes, in both styles. Usage: PORT=5291 node scripts/review-shots.mjs <out folder>
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';
import { launch, sleep } from './cdp.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const out = resolve(process.argv[2] || join(root, 'shots-review'));
const port = Number(process.env.PORT) || 5291;
const base = `http://localhost:${port}/`;
mkdirSync(out, { recursive: true });

const server = spawn(process.execPath, [join(root, 'scripts/serve.mjs')], { stdio: 'ignore', env: { ...process.env, PORT: String(port) } });
await sleep(800);

const b = await launch();
const errors = [];
b.on((m) => {
  if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text);
});
await b.send('Runtime.enable');
await b.send('Page.enable');
const phone = async (w = 390) => {
  await b.send('Emulation.setDeviceMetricsOverride', { width: w, height: 844, deviceScaleFactor: 2, mobile: true, screenWidth: w, screenHeight: 844 });
  await b.send('Emulation.setUserAgentOverride', { userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1' });
  await b.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
};
const pc = async () => {
  await b.send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
  await b.send('Emulation.setUserAgentOverride', { userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36' });
  await b.send('Emulation.setTouchEmulationEnabled', { enabled: false });
};

const only = process.env.ONLY ? new RegExp(process.env.ONLY) : null;
// The test closet replaces the sample one (nothing is saved in ?demo).
const seed = `const F = await import('/test/fixtures/closet.js'); const s = __cb.state(); const t = F.occasionCloset();
  s.items = t.items; s.outfits = []; s.diary = []; s.ratings = {}; s.customTags = []; __cb.render();`;
const wait = (ms) => `await new Promise((r) => setTimeout(r, ${ms}));`;
const fb = `for (let i = 0; i < 30 && !document.querySelector('[data-cortex-feedback]') && !document.querySelector('[data-act=feedback]'); i++) ${wait(100)}`;

async function shot(name, url, js = '') {
  if (only && !only.test(name)) return;
  await b.send('Page.navigate', { url: 'about:blank' });
  await sleep(100);
  await b.send('Page.navigate', { url: base + url });
  await sleep(900);
  for (let i = 0; i < 30; i++) {
    const { result } = await b.send('Runtime.evaluate', { expression: 'typeof __cb', returnByValue: true });
    if (result.value === 'object') break;
    await sleep(100);
  }
  const r = await b.send('Runtime.evaluate', { expression: `(async () => { ${fb} ${js} })()`, awaitPromise: true });
  if (r.exceptionDetails) errors.push(`${name}: ${r.exceptionDetails.exception?.description || r.exceptionDetails.text}`);
  await sleep(700);
  const { data } = await b.send('Page.captureScreenshot', { format: 'png' });
  writeFileSync(join(out, `${name}.png`), Buffer.from(data, 'base64'));
  console.log('shot', name);
}

const T = '?demo&weather=mild&seed=7';
// Pick an occasion the way the app of the time offers it (the old Change vibe, or the new occasion row).
const occasion = (id) => `${seed} ${wait(200)} if (__cb.setOccasion) __cb.setOccasion(${JSON.stringify(id)}); else __cb.setVibe(${JSON.stringify(id)}); ${wait(300)}`;
const newPiece = `__cb.openItem(null, { name: 'Black sequin top' }); ${wait(300)}`;

await phone();
for (const o of ['party', 'work', 'casual', 'sporty', 'lounge', 'date']) await shot(`p-picker-${o}`, `${T}#today`, occasion(o));
await shot('p-picker-sheet', `${T}#today`, `${seed} ${wait(200)} if (__cb.openVibe) __cb.openVibe(); else if (__cb.openOccasions) __cb.openOccasions();`);
await shot('p-swap', `${T}#today`, `${occasion('party')} if (__cb.openSwap) __cb.openSwap('shoes');`);
await shot('p-empty-occasion', `${T}#today`, `${seed} s.items = s.items.filter((i) => /white tee|blue jeans|trousers|blazer|loafers|white sneakers|button shirt|hoodie|sweatpants/i.test(i.name)); ${wait(100)} if (__cb.setOccasion) __cb.setOccasion('party'); else __cb.setVibe('party'); ${wait(300)}`);
await shot('p-missing-shoes', `${T}#today`, `${seed} s.items = s.items.filter((i) => !/heels/i.test(i.name)); ${wait(100)} if (__cb.setOccasion) __cb.setOccasion('party'); else __cb.setVibe('party'); ${wait(300)} window.scrollTo(0, 400); document.querySelector('#view-today').scrollTop = 400;`);
await shot('p-quick-tag', `${T}#today`, `${seed} s.items = s.items.filter((i) => !/heels/i.test(i.name)); ${wait(100)} __cb.setOccasion && __cb.setOccasion('party'); ${wait(300)} __cb.openQuickTag && __cb.openQuickTag('shoes');`);
await shot('p-item-new', `${T}#closet`, `${seed} ${newPiece}`);
await shot('p-item-new-bottom', `${T}#closet`, `${seed} ${newPiece} document.querySelector('#dlg-item .sheet-body').scrollTop = 9999;`);
await shot('p-item-edit', `${T}#closet`, `${seed} __cb.openItem(__cb.state().items.find((i) => i.name === 'Navy blazer').id); ${wait(300)} document.querySelector('#dlg-item .sheet-body').scrollTop = 9999;`);
await shot('p-add-sheet', `${T}#closet`, `__cb.openAdd(); ${wait(300)} document.querySelector('[data-act=add-link-open]')?.click();`);
await shot('p-closet', `${T}#closet`, seed);
await shot('p-wish-list', `${T}#wish`);
await shot('p-wish-sheet', `${T}#wish`, `__cb.openWish(__cb.state().wishlist[0].id);`);
await shot('p-log', `${T}#today`, `__cb.openLog(); ${wait(600)} document.querySelector('#dlg-log [data-act=log-skip]')?.click(); ${wait(200)} document.querySelector('#dlg-log .sheet-body').scrollTop = 9999;`);
await shot('p-day', `${T}#looks`, `__cb.openDay(__cb.state().diary[0].date); ${wait(300)} document.querySelector('#dlg-day .sheet-body').scrollTop = 9999;`);
await shot('p-look', `${T}#looks`, `__cb.openLook(__cb.state().outfits[0].id);`);
await shot('p-place', `${T}#today`, `__cb.openPlace();`);
await shot('p-rules', `${T}#closet`, `__cb.openRules();`);
await shot('p-find', `${T}#closet`, `__cb.openItem(__cb.state().items[0].id); ${wait(200)} __cb.openFind && __cb.openFind();`);
// The feedback button: where it sits on each screen, and its panel, in both styles.
for (const theme of ['cozy', 'wardrobe']) {
  const th = `&theme=${theme}`;
  await shot(`p-fb-today-${theme}`, `${T}${th}#today`);
  await shot(`p-fb-closet-${theme}`, `${T}${th}#closet`, `window.scrollTo(0, 99999); ${wait(200)}`);
  await shot(`p-fb-open-${theme}`, `${T}${th}#today`, `document.querySelector('[data-cortex-feedback]')?.shadowRoot?.querySelector('.tab')?.click(); __cb.openFeedback?.(); ${wait(300)}`);
}
await phone(375);
await shot('p375-fb-today', `${T}#today`);

await pc();
await shot('pc-picker-party', `${T}#today`, occasion('party'));
for (const theme of ['cozy', 'wardrobe']) {
  await shot(`pc-fb-closet-${theme}`, `${T}&theme=${theme}#closet`);
  await shot(`pc-fb-open-${theme}`, `${T}&theme=${theme}#closet`, `document.querySelector('[data-cortex-feedback]')?.shadowRoot?.querySelector('.tab')?.click(); __cb.openFeedback?.(); ${wait(300)}`);
}

await b.close();
server.kill();
if (errors.length) {
  console.log('Page errors:\n' + [...new Set(errors)].join('\n'));
  process.exitCode = 1;
}
