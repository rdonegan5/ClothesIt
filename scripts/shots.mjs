// Screenshots at iPhone size (390×844 CSS px, 3× like an iPhone 14/15) with the sample closet.
// Usage: node scripts/shots.mjs [out folder]   (default: shots/). Needs `npm run serve` running
// (it starts its own server if nothing answers on the port).
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';
import { launch, sleep } from './cdp.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const out = resolve(process.argv[2] || join(root, 'shots'));
const port = Number(process.env.PORT) || 5183;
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
await b.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 3, mobile: true, screenWidth: 390, screenHeight: 844 });
await b.send('Emulation.setUserAgentOverride', { userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1' });
await b.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });

const only = process.env.ONLY ? new RegExp(process.env.ONLY) : null; // e.g. ONLY='^1[45]'
async function shot(name, url, js, { full = false } = {}) {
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
    const r = await b.send('Runtime.evaluate', { expression: js, awaitPromise: true });
    if (r.exceptionDetails) errors.push(`${name}: ${r.exceptionDetails.exception?.description || r.exceptionDetails.text}`);
    await sleep(700);
  }
  const params = { format: 'png' };
  if (full) {
    const { result } = await b.send('Runtime.evaluate', { expression: 'document.documentElement.scrollHeight', returnByValue: true });
    params.clip = { x: 0, y: 0, width: 390, height: Math.min(result.value, 2400), scale: 1 };
    params.captureBeyondViewport = true;
  }
  const { data } = await b.send('Page.captureScreenshot', params);
  writeFileSync(join(out, `${name}.png`), Buffer.from(data, 'base64'));
  console.log('shot', name);
}

const W = 'weather=mild,rain';
await shot('01-closet', `?demo&${W}#closet`);
await shot('02-today-flatlay', `?demo&${W}&seed=7#today`);
await shot('03-today-swipe', `?demo&weather=warm&seed=3&mode=swipe#today`);
await shot('04-item-editor', `?demo&${W}#closet`, `__cb.openItem(__cb.state().items[0].id)`);
await shot('05-add-by-name', `?demo&${W}#closet`, `__cb.openItem(null, {}); const n=document.querySelector('#item-name'); n.value='Cream and navy striped tee'; n.dispatchEvent(new Event('change',{bubbles:true}));`);
await shot('06-lookbook', `?demo&${W}#looks`);
await shot('07-diary', `?demo&${W}&looks=diary#looks`);
await shot('08-wishlist', `?demo&${W}#wish`);
await shot('09-empty-closet', `#closet`, `indexedDB.deleteDatabase('clothingbook')`);
await shot('10-settings', `?demo&${W}#closet`, `__cb.openSettings()`);
await shot('11-today-hot', `?demo&weather=hot&seed=11#today`);

// The photo path: a made-up photo of a pink sweater on a beige bed, added, then background removed.
const fakePhoto = `(async () => {
  const c = document.createElement('canvas'); c.width = 900; c.height = 1100;
  const g = c.getContext('2d');
  const bg = g.createLinearGradient(0, 0, 900, 1100); bg.addColorStop(0, '#efe4d6'); bg.addColorStop(1, '#e2d3c1');
  g.fillStyle = bg; g.fillRect(0, 0, 900, 1100);
  for (let i = 0; i < 9000; i++) { g.fillStyle = 'rgba(120,90,60,' + (Math.random() * 0.05) + ')'; g.fillRect(Math.random() * 900, Math.random() * 1100, 2, 2); }
  g.save(); g.translate(90, 150); g.scale(11.5, 11.5);
  const p = new Path2D('M22 10 Q14 12 11.5 15 Q7 30 8.5 50 L15 51 Q16.5 37 18 27 Q17.5 41 18.5 54 Q32 56 45.5 54 Q46.5 41 46 27 Q47.5 37 49 51 L55.5 50 Q57 30 52.5 15 Q50 12 42 10 Q37 15 32 15 Q27 15 22 10 Z');
  g.shadowColor = 'rgba(80,50,40,.25)'; g.shadowBlur = 2; g.shadowOffsetY = 0.6;
  g.fillStyle = '#e99aaf'; g.fill(p); g.shadowColor = 'transparent';
  g.strokeStyle = 'rgba(160,60,90,.35)'; g.lineWidth = 0.6;
  for (let y = 18; y < 54; y += 2.2) { g.beginPath(); g.moveTo(17, y); g.lineTo(47, y); g.stroke(); }
  g.restore();
  const blob = await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.9));
  await __cb.addFromBlob(new File([blob], 'IMG_2041.jpg', { type: 'image/jpeg' }));
  await new Promise((r) => setTimeout(r, 1500));
})()`;
await shot('12-photo-added', `?demo&${W}#closet`, fakePhoto);
await shot('13-photo-cutout', `?demo&${W}#closet`, `${fakePhoto}.then(async () => { const t = document.querySelector('#item-cut'); t.checked = true; t.dispatchEvent(new Event('change', { bubbles: true })); await new Promise((r) => setTimeout(r, 2500)); })`);
const pinkCardi = `__cb.openItem(__cb.state().items.find((i) => i.name === 'Pink cardigan').id); __cb.openFind(); await new Promise((r) => setTimeout(r, 5000));`;
await shot('14-find-picture', `?demo&${W}#closet`, `(async () => { ${pinkCardi} })()`);
await shot('15-picture-picked', `?demo&${W}#closet`, `(async () => { ${pinkCardi} document.querySelector('.find-pic')?.click(); await new Promise((r) => setTimeout(r, 4000)); })()`);

// Round 3: the + sheet with a live camera, the Today log, a wish with a shop preview.
const wait = (ms) => `await new Promise((r) => setTimeout(r, ${ms}));`;
await shot('16-add-camera', `?demo&${W}#closet`, `(async () => { __cb.openAdd(); ${wait(1800)} })()`);
await shot('17-log-today', `?demo&${W}&seed=7#closet`, `(async () => { __cb.openLog(); ${wait(1800)} })()`);
await shot('18-wish-sheet', `?demo&${W}#wish`, `__cb.openWish(__cb.state().wishlist[0].id)`);


// Round 4: full-height sheets, the empty closet's big +, swipe pages, arranging, share cards, new icons.
const saveCard = async (name, js) => {
  if (only && !only.test(name)) return;
  await b.send('Page.navigate', { url: 'about:blank' });
  await sleep(100);
  await b.send('Page.navigate', { url: base + `?demo&${W}&seed=7#today` });
  await sleep(1500);
  const r = await b.send('Runtime.evaluate', { expression: `(async () => { window.__cbKeepCard = true; navigator.canShare = () => false; HTMLAnchorElement.prototype.click = function () {}; ${js}; for (let i = 0; i < 60 && !window.__cbLastCard; i++) await new Promise((r) => setTimeout(r, 100)); return window.__cbLastCard || ''; })()`, awaitPromise: true, returnByValue: true });
  if (r.exceptionDetails) errors.push(`${name}: ${r.exceptionDetails.exception?.description || r.exceptionDetails.text}`);
  const data = String(r.result?.value || '').split(',')[1];
  if (data) { writeFileSync(join(out, `${name}.png`), Buffer.from(data, 'base64')); console.log('card', name); }
  else errors.push(`${name}: no card`);
};
const mirror = `const c = document.createElement('canvas'); c.width = 600; c.height = 800; const g = c.getContext('2d');
  const bg = g.createLinearGradient(0, 0, 0, 800); bg.addColorStop(0, '#e9ddd2'); bg.addColorStop(1, '#cdb8a6'); g.fillStyle = bg; g.fillRect(0, 0, 600, 800);
  g.fillStyle = '#f3ece4'; g.fillRect(60, 40, 480, 720); g.fillStyle = '#d9c7b6'; g.fillRect(60, 690, 480, 70);
  g.fillStyle = '#7a5a4c'; g.beginPath(); g.arc(300, 190, 62, 0, 7); g.fill();
  g.fillStyle = '#e8b9a2'; g.beginPath(); g.arc(300, 205, 50, 0, 7); g.fill();
  g.fillStyle = '#4e6b9c'; g.fillRect(205, 265, 190, 210); g.fillStyle = '#c9384f'; g.beginPath(); g.moveTo(215, 300); g.lineTo(385, 300); g.lineTo(430, 610); g.lineTo(170, 610); g.fill();
  g.fillStyle = '#e8b9a2'; g.fillRect(235, 610, 40, 90); g.fillRect(325, 610, 40, 90); g.fillStyle = '#7d2433'; g.fillRect(225, 690, 60, 22); g.fillRect(315, 690, 60, 22);
  const blob = await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.9));`;
await shot('19-empty-closet', `#closet`, `indexedDB.deleteDatabase('clothingbook'); localStorage.removeItem('cb-empty')`);
await shot('20-today-page', `?demo&${W}&seed=7#today`);
await shot('21-arrange', `?demo&${W}&seed=7#today`, `__cb.setArrange({ outer: { left: 4, top: 6, width: 40, rotate: -10 }, bag: { left: 66, top: 60, width: 30, rotate: 12 } })`);
await shot('22-new-icons', `?demo&${W}#closet`, `document.querySelector('#closet-body').innerHTML = '<div class=\\'card\\' style=\\'padding:10px;display:flex;flex-wrap:wrap;gap:6px\\'>' + __cb.icons(['croptop','vest','jumpsuit','blazer','loafers','cap','earrings','bracelet','bow'], '#e58ea4') + __cb.icons(['croptop','vest','jumpsuit','blazer','loafers','cap','earrings','bracelet','bow'], '#2f3f63') + '</div>'`);
await saveCard('23-card-outfit', `document.querySelector('[data-act=share-outfit]').click()`);
await saveCard('24-card-day', `${mirror} await __cb.storePhoto('dmirror', { original: blob, thumb: blob, cutout: null, w: 600, h: 800 }); const s = __cb.state(); const o = s.outfits[0]; await __cb.shareCard({ pieces: o.pieces, arrange: o.arrange, title: 'Sunday, 20 December', sub: 'Brunch with Mia, then the market', photoId: 'dmirror' })`);
for (const st of ['now', 'soft', 'glass', 'stitch']) {
  await shot(`btn-${st}-today`, `?demo&${W}&seed=7&btn=${st}#today`, `sessionStorage.removeItem('cb-btn')`);
  await shot(`btn-${st}-closet`, `?demo&${W}&btn=${st}#closet`, `sessionStorage.removeItem('cb-btn')`);
}

// PC width (1440×900): sidebar, closet in the middle, Today docked on the right.
await b.send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1.5, mobile: false });
await b.send('Emulation.setUserAgentOverride', { userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36 Edg/131.0' });
await b.send('Emulation.setTouchEmulationEnabled', { enabled: false });
await shot('pc-1-closet', `?demo&${W}&seed=7#closet`);
await shot('pc-2-outfits', `?demo&${W}&seed=7#outfits`);
await shot('pc-3-calendar', `?demo&${W}&seed=7#calendar`);
await shot('pc-4-wishlist', `?demo&${W}&seed=7#wish`);
await shot('pc-5-log', `?demo&${W}&seed=7#closet`, `(async () => { __cb.openLog(); ${wait(1800)} })()`);
await shot('pc-6-empty', `#closet`, `indexedDB.deleteDatabase('clothingbook'); localStorage.removeItem('cb-empty')`);
await shot('pc-7-arrange', `?demo&${W}&seed=7#closet`, `__cb.setArrange({ outer: { left: 4, top: 6, width: 40, rotate: -10 } })`);
for (const st of ['soft', 'glass', 'stitch']) await shot(`pc-btn-${st}`, `?demo&${W}&seed=7&btn=${st}#closet`, `sessionStorage.removeItem('cb-btn')`);

await b.close();
if (server) server.kill();
if (errors.length) {
  console.log('Page errors:\n' + [...new Set(errors)].join('\n'));
  process.exitCode = 1;
}
