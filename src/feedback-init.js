// CloudLink feedback, in ClothesIt's own sheet. feedback.js (the unchanged copy from Cortex) is loaded only
// for its sender (CortexFeedback.core: the payload, the rate limit, the offline queue); its floating tab is
// never mounted, because a fixed button sat over the Looks tab and ignored the app's look. The app opens its
// own sheet from Settings, the PC sidebar and "Not right? Tell us" under the outfit (app.js openFeedback).
// While FEEDBACK_ENDPOINT is empty nothing loads and no feedback button shows.
const FEEDBACK_ENDPOINT = 'https://cortex-cloudlink.rdonegan2005.workers.dev/api/feedback/63a319df911593f7962f6989';
const FEEDBACK_APP = 'clothingbook'; // the Cortex slug (ClothesIt)
const FEEDBACK_VERSION = '0.1.0'; // keep in step with package.json

if (FEEDBACK_ENDPOINT) {
  const s = document.createElement('script');
  s.src = 'feedback.js';
  s.onload = () => {
    const F = window.CortexFeedback;
    if (!F?.core) return;
    let storage = null;
    try { storage = window.localStorage; } catch {}
    const core = F.core({
      endpoint: FEEDBACK_ENDPOINT, app: FEEDBACK_APP, version: FEEDBACK_VERSION, storage,
      fetch: window.fetch.bind(window), online: () => navigator.onLine !== false, win: window,
    });
    window.clothesItFeedback = { ...core, categories: F.CATEGORIES };
    document.documentElement.classList.add('fb-on');
    // Anything saved while offline goes when the connection is back, a while after loading, and every minute.
    const retry = () => { if (core.queue().length) core.flush(); };
    window.addEventListener('online', retry);
    setTimeout(retry, 3000);
    setInterval(retry, 60000);
  };
  document.body.appendChild(s);
}
