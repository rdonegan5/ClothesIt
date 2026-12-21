// Draws the app icons (PNG + Windows .ico) from favicon.svg's design, rendered by headless Edge.
// Usage: node scripts/make-icons.mjs
import { writeFileSync, readFileSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { launch, sleep } from './cdp.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const svg = readFileSync(join(root, 'favicon.svg'), 'utf8');
// rounded: keep the rounded square; square: fill to the edges (iOS rounds it itself); pad: shrink for maskable.
function variant({ rounded, pad }) {
  let s = svg.replace(/<rect[^>]*\/>/, rounded ? '<rect width="64" height="64" rx="15" fill="#f8efe5"/>' : '<rect width="64" height="64" fill="#f8efe5"/>');
  if (pad) s = s.replace(/(<rect[^>]*\/>)([\s\S]*)<\/svg>/, `$1<g transform="translate(32 32) scale(${1 - 2 * pad}) translate(-32 -32)">$2</g></svg>`);
  return s;
}

const b = await launch();
await b.send('Emulation.setDefaultBackgroundColorOverride', { color: { r: 0, g: 0, b: 0, a: 0 } });
async function png(size, opts) {
  await b.send('Emulation.setDeviceMetricsOverride', { width: size, height: size, deviceScaleFactor: 1, mobile: false });
  const html = `<html><body style="margin:0;background:transparent">${variant(opts).replace('<svg ', `<svg width="${size}" height="${size}" `)}</body></html>`;
  await b.send('Page.navigate', { url: 'data:text/html;base64,' + Buffer.from(html).toString('base64') });
  await sleep(300);
  const { data } = await b.send('Page.captureScreenshot', { format: 'png', clip: { x: 0, y: 0, width: size, height: size, scale: 1 } });
  return Buffer.from(data, 'base64');
}

mkdirSync(join(root, 'icons'), { recursive: true });
writeFileSync(join(root, 'icons/icon-180.png'), await png(180, { rounded: false, pad: 0.04 }));
writeFileSync(join(root, 'icons/icon-192.png'), await png(192, { rounded: true, pad: 0 }));
writeFileSync(join(root, 'icons/icon-512.png'), await png(512, { rounded: true, pad: 0 }));
writeFileSync(join(root, 'icons/icon-maskable-512.png'), await png(512, { rounded: false, pad: 0.14 }));
const pngs = [await png(256, { rounded: true, pad: 0 }), await png(48, { rounded: true, pad: 0 })];
await b.close();

// Windows icon: an .ico holding 256 and 48 px PNGs (as in Fridgely's script).
const head = Buffer.alloc(6 + 16 * pngs.length);
head.writeUInt16LE(1, 2);
head.writeUInt16LE(pngs.length, 4);
let offset = head.length;
pngs.forEach((p, i) => {
  const size = i === 0 ? 256 : 48;
  const e = 6 + 16 * i;
  head[e] = size === 256 ? 0 : size;
  head[e + 1] = size === 256 ? 0 : size;
  head.writeUInt16LE(1, e + 4);
  head.writeUInt16LE(32, e + 6);
  head.writeUInt32LE(p.length, e + 8);
  head.writeUInt32LE(offset, e + 12);
  offset += p.length;
});
writeFileSync(join(root, 'icons/clothingbook.ico'), Buffer.concat([head, ...pngs]));
console.log('Wrote icons/icon-180.png, icon-192.png, icon-512.png, icon-maskable-512.png, clothingbook.ico');
