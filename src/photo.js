// Photos in the browser: load what the camera gave, keep a scaled copy as taken, make the cropped
// thumbnail and the optional cut-out. Everything happens on the phone; nothing is uploaded.
import { cropPixels } from './crop.js?v=202612220346';
import { extractColours } from './colour.js?v=202612220346';
import { backgroundMask, keptShare } from './cutout.js?v=202612220346';

const ORIGINAL_MAX = 1600; // long side kept "as taken" (a 12 MP photo would fill the phone fast)
const THUMB_MAX = 520;
const WORK_MAX = 360; // size the cut-out and colour reading run at

export function loadImage(blob) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => resolve({ img, url });
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('This picture could not be opened'));
    };
    img.src = url;
  });
}

function canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

const toBlob = (c, type = 'image/jpeg', q = 0.86) => new Promise((res) => c.toBlob((b) => res(b), type, q));

function fit(w, h, max) {
  const s = Math.min(1, max / Math.max(w, h));
  return [Math.max(1, Math.round(w * s)), Math.max(1, Math.round(h * s))];
}

// Draw the (cropped) photo into a canvas at most `max` px on the long side.
function drawCropped(img, crop, max) {
  const { sx, sy, sw, sh } = cropPixels(crop, img.naturalWidth, img.naturalHeight);
  const [w, h] = fit(sw, sh, max);
  const c = canvas(w, h);
  const g = c.getContext('2d', { willReadFrequently: true });
  g.imageSmoothingQuality = 'high';
  g.drawImage(img, sx, sy, sw, sh, 0, 0, w, h);
  return c;
}

// From a picked file: the kept original (scaled), its size.
export async function importPhoto(file) {
  const { img, url } = await loadImage(file);
  try {
    const [w, h] = fit(img.naturalWidth, img.naturalHeight, ORIGINAL_MAX);
    const c = canvas(w, h);
    c.getContext('2d').drawImage(img, 0, 0, w, h);
    const original = await toBlob(c, 'image/jpeg', 0.88);
    return { original, w, h };
  } finally {
    URL.revokeObjectURL(url);
  }
}

// Thumbnail (and cut-out, if asked) for a crop; also the colours read off it.
export async function renderPhoto(original, crop, { cutout = false } = {}) {
  const { img, url } = await loadImage(original);
  try {
    const thumbC = drawCropped(img, crop, THUMB_MAX);
    const thumb = await toBlob(thumbC, 'image/jpeg', 0.85);
    const work = drawCropped(img, crop, WORK_MAX);
    const g = work.getContext('2d', { willReadFrequently: true });
    const data = g.getImageData(0, 0, work.width, work.height);
    let cut = null;
    let kept = 1;
    let colours;
    if (cutout) {
      const mask = backgroundMask(data.data, work.width, work.height);
      kept = keptShare(mask);
      // Apply the mask, scaled up, to the thumbnail.
      const m = canvas(work.width, work.height);
      const mg = m.getContext('2d');
      const md = mg.createImageData(work.width, work.height);
      for (let i = 0; i < mask.length; i++) {
        md.data[i * 4 + 3] = mask[i];
      }
      mg.putImageData(md, 0, 0);
      const out = canvas(thumbC.width, thumbC.height);
      const og = out.getContext('2d');
      og.drawImage(thumbC, 0, 0);
      og.globalCompositeOperation = 'destination-in';
      og.imageSmoothingQuality = 'high';
      og.drawImage(m, 0, 0, out.width, out.height);
      cut = await toBlob(out, 'image/png');
      const masked = new Uint8ClampedArray(data.data);
      for (let i = 0; i < mask.length; i++) masked[i * 4 + 3] = mask[i];
      colours = extractColours(masked, work.width, work.height, { skipBackground: false });
    } else {
      colours = extractColours(data.data, work.width, work.height);
    }
    return { thumb, cutout: cut, kept, colours };
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function blobToDataURL(blob) {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result);
    r.onerror = () => reject(r.error);
    r.readAsDataURL(blob);
  });
}

export async function dataURLToBlob(url) {
  return (await fetch(url)).blob();
}
