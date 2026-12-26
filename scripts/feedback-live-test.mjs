// Sends ONE real test feedback through the app's own Feedback UI, on the live site or a local server,
// and prints what the Worker answered (HTTP status and body). Usage:
//   node scripts/feedback-live-test.mjs [url]   (default: the live site)
import { launch, sleep } from './cdp.mjs';

const url = process.argv[2] || 'https://rdonegan5.github.io/ClothesIt/?demo#today';
const text = `Test from the ClothesIt agent (${new Date().toISOString()}): checking the feedback path end to end. Please ignore.`;
const b = await launch();
await b.send('Runtime.enable');
await b.send('Page.enable');
await b.send('Network.enable');
const seen = [];
b.on((m) => {
  if (m.method === 'Network.responseReceived' && /\/api\/feedback\//.test(m.params.response.url)) seen.push({ id: m.params.requestId, status: m.params.response.status, url: m.params.response.url.replace(/[0-9a-f]{16,}/, '<key>') });
});
await b.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
await b.send('Page.navigate', { url });
await sleep(4000);
const js = `(async () => {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  for (let i = 0; i < 40 && !document.querySelector('[data-cortex-feedback]') && !document.querySelector('[data-act=feedback]'); i++) await wait(100);
  const host = document.querySelector('[data-cortex-feedback]');
  if (host) {
    const r = host.shadowRoot;
    r.querySelector('.tab').click();
    await wait(200);
    r.querySelector('select').value = 'bug';
    r.querySelector('textarea').value = ${JSON.stringify(text)};
    r.querySelector('.send').click();
    for (let i = 0; i < 60 && r.querySelector('.done').hidden && !r.querySelector('.msg').textContent; i++) await wait(100);
    return { ui: 'floating tab', shown: r.querySelector('.done').hidden ? r.querySelector('.msg').textContent : r.querySelector('.done').textContent };
  }
  const btn = document.querySelector('[data-act=feedback]');
  if (!btn) return { ui: 'none', shown: 'no feedback button on this page' };
  btn.click();
  await wait(400);
  const d = document.querySelector('#dlg-feedback');
  d.querySelector('[data-fb-kind=bug]')?.click();
  await wait(200);
  const ta = document.querySelector('#dlg-feedback textarea');
  ta.value = ${JSON.stringify(text)};
  ta.dispatchEvent(new Event('input', { bubbles: true }));
  d.querySelector('[data-act=feedback-send]').click();
  for (let i = 0; i < 60 && !d.querySelector('.fb-done, .fb-msg:not(:empty)'); i++) await wait(100);
  return { ui: 'app sheet', shown: d.querySelector('.fb-done, .fb-msg')?.textContent || '' };
})()`;
const r = await b.send('Runtime.evaluate', { expression: js, awaitPromise: true, returnByValue: true });
await sleep(1500);
console.log('page:', JSON.stringify(r.result?.value ?? r.exceptionDetails?.text));
for (const s of seen) {
  let body = '';
  try { body = (await b.send('Network.getResponseBody', { requestId: s.id })).body; } catch (e) { body = `(${e.message})`; }
  console.log(`HTTP ${s.status} ${s.url}\n${body}`);
}
if (!seen.length) console.log('No request to /api/feedback/ was seen.');
await b.close();
