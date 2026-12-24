// CloudLink feedback tab. Paste the "Feedback address" from Cortex Settings → CloudLink below.
// While it is empty nothing loads and no tab shows. (feedback.js is the unchanged copy from Cortex.)
const FEEDBACK_ENDPOINT = 'https://cortex-cloudlink.rdonegan2005.workers.dev/api/feedback/63a319df911593f7962f6989';
const FEEDBACK_APP = 'clothingbook'; // the Cortex slug (ClothesIt)
const FEEDBACK_VERSION = '0.1.0'; // keep in step with package.json

if (FEEDBACK_ENDPOINT) {
  const s = document.createElement('script');
  s.src = 'feedback.js';
  s.onload = () =>
    window.CortexFeedback?.mount({ endpoint: FEEDBACK_ENDPOINT, app: FEEDBACK_APP, version: FEEDBACK_VERSION, accent: '#c25b7a' });
  document.body.appendChild(s);
}
