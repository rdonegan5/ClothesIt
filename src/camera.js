// A live camera view in a sheet (the + sheet and the Today log): start, flip, take a frame, stop.
// iPhone allows the camera in Safari and in home-screen apps over https; elsewhere the sheets fall
// back to "Add photo", which opens the library (or the camera app).

export const cameraAvailable = () => !!globalThis.navigator?.mediaDevices?.getUserMedia;

export async function startCamera(video, { facing = 'environment' } = {}) {
  if (!cameraAvailable()) throw new Error('No camera here');
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: false,
    video: { facingMode: { ideal: facing }, width: { ideal: 1920 }, height: { ideal: 1920 } },
  });
  video.muted = true;
  video.playsInline = true;
  video.setAttribute('playsinline', '');
  video.srcObject = stream;
  video.classList.toggle('mirror', facing === 'user');
  try {
    await video.play();
  } catch {}
  return stream;
}

export function stopCamera(stream) {
  for (const t of stream?.getTracks?.() || []) t.stop();
}

// The current frame as a JPEG. The front camera's preview is shown mirrored, so the saved photo is too
// (it then looks the way you saw it).
export function grabFrame(video, { mirror = false } = {}) {
  const w = video.videoWidth;
  const h = video.videoHeight;
  if (!w || !h) return Promise.reject(new Error('The camera is not ready yet'));
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d');
  if (mirror) {
    g.translate(w, 0);
    g.scale(-1, 1);
  }
  g.drawImage(video, 0, 0, w, h);
  return new Promise((resolve, reject) => c.toBlob((b) => (b ? resolve(b) : reject(new Error('Could not take the photo'))), 'image/jpeg', 0.9));
}

// A camera box in a sheet: <div class="cam" data-cam="name"> with a <video>. Keeps one stream per box.
const live = new Map(); // box → { stream, facing }

export async function openCam(box, facing = 'environment') {
  closeCam(box);
  const video = box.querySelector('video');
  box.classList.remove('off');
  box.classList.add('starting');
  try {
    const stream = await startCamera(video, { facing });
    live.set(box, { stream, facing });
    box.classList.remove('starting');
    return true;
  } catch (e) {
    box.classList.remove('starting');
    box.classList.add('off');
    const msg = box.querySelector('.cam-msg');
    if (msg) msg.textContent = e?.name === 'NotAllowedError' ? 'Camera not allowed' : 'No camera';
    return false;
  }
}

export function closeCam(box) {
  const s = live.get(box);
  if (s) stopCamera(s.stream);
  live.delete(box);
}

export function closeAllCams(root = document) {
  for (const box of [...live.keys()]) if (root.contains(box)) closeCam(box);
}

export const camFacing = (box) => live.get(box)?.facing || 'environment';

export function snap(box) {
  const s = live.get(box);
  if (!s) return Promise.reject(new Error('The camera is off'));
  return grabFrame(box.querySelector('video'), { mirror: s.facing === 'user' });
}
