// "Share a look": an outfit (or a logged day with its mirror photo) drawn as a pretty card picture.
// The plan (where things go) is pure and tested; drawCard paints it on a canvas in the browser.
import { BOARD_H } from './layout.js?v=202612212341';

export const CARD_W = 1080;
export const CARD_H = 1350; // 4:5, the shape phones and Instagram show best

// Where the title, the flat-lay board and the mirror photo sit on the card (pixels).
export function cardPlan({ hasPhoto = false, hasSub = false } = {}) {
  const pad = 64;
  const titleY = 168;
  const subY = hasSub ? 222 : null;
  const top = hasSub ? 262 : 222;
  const foot = 1236;
  const availH = foot - top - 24;
  if (!hasPhoto) {
    const bh = availH;
    const bw = Math.min(CARD_W - pad * 2 - 40, bh / (BOARD_H / 100));
    return { titleY, subY, board: { x: (CARD_W - bw) / 2, y: top, w: bw, h: bw * (BOARD_H / 100) }, photo: null, footY: foot + 52 };
  }
  // Photo on the left (like a polaroid), the board on the right.
  const gap = 34;
  const pw = 420;
  const ph = Math.min(availH - 40, pw * 1.36);
  const bw = CARD_W - pad * 2 - pw - gap;
  const bh = bw * (BOARD_H / 100);
  return {
    titleY, subY,
    photo: { x: pad + 6, y: top + (availH - ph) / 2, w: pw, h: ph, rotate: -2.5 },
    board: { x: pad + pw + gap, y: top + (availH - bh) / 2, w: bw, h: bh },
    footY: foot + 52,
  };
}

// A box from layout.js (% of the board) in card pixels.
export function boxRect(box, board) {
  const w = (box.width / 100) * board.w;
  return { x: board.x + (box.left / 100) * board.w, y: board.y + (box.top / 100) * board.h, w, h: w, rotate: box.rotate || 0, z: box.z || 0 };
}

export function cardFileName(title, date = new Date()) {
  const slug = String(title || 'look').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'look';
  const d = typeof date === 'string' ? date : date.toISOString().slice(0, 10);
  return `clothingbook-${slug}-${d}.png`;
}

// ---- Drawing (browser only) ----

function roundRect(g, x, y, w, h, r) {
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
}

// Draw an image to fill (cover) or fit (contain) a box.
function drawImage(g, img, x, y, w, h, mode = 'contain') {
  const iw = img.naturalWidth || img.width, ih = img.naturalHeight || img.height;
  if (!iw || !ih) return;
  const s = mode === 'cover' ? Math.max(w / iw, h / ih) : Math.min(w / iw, h / ih);
  const dw = iw * s, dh = ih * s;
  if (mode === 'cover') {
    g.save();
    g.beginPath();
    g.rect(x, y, w, h);
    g.clip();
    g.drawImage(img, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
    g.restore();
  } else g.drawImage(img, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
}

// opts: { title, sub, pieces: [{ box, img, kind: 'icon'|'cut'|'photo' }], photo: img|null, corner: img, garland: img }
export function drawCard(canvas, { title, sub = '', pieces = [], photo = null, corner = null, garland = null, serif = 'Georgia, serif', sans = 'system-ui, sans-serif' }) {
  canvas.width = CARD_W;
  canvas.height = CARD_H;
  const g = canvas.getContext('2d');
  const plan = cardPlan({ hasPhoto: !!photo, hasSub: !!sub });

  // Paper and the card
  g.fillStyle = '#f8efe5';
  g.fillRect(0, 0, CARD_W, CARD_H);
  const glow = g.createRadialGradient(CARD_W / 2, 0, 40, CARD_W / 2, 0, CARD_H * 0.8);
  glow.addColorStop(0, '#fff7f2');
  glow.addColorStop(1, 'rgba(255,247,242,0)');
  g.fillStyle = glow;
  g.fillRect(0, 0, CARD_W, CARD_H);
  g.save();
  g.shadowColor = 'rgba(120,70,60,0.14)';
  g.shadowBlur = 30;
  g.shadowOffsetY = 8;
  roundRect(g, 34, 34, CARD_W - 68, CARD_H - 68, 30);
  g.fillStyle = '#fffaf5';
  g.fill();
  g.restore();
  g.setLineDash([9, 7]);
  g.strokeStyle = 'rgba(212,150,160,0.5)';
  g.lineWidth = 2.5;
  roundRect(g, 50, 50, CARD_W - 100, CARD_H - 100, 22);
  g.stroke();
  g.setLineDash([]);

  if (corner) {
    g.drawImage(corner, 18, 18, 210, 210);
    g.save();
    g.translate(CARD_W - 18, 18);
    g.scale(-1, 1);
    g.drawImage(corner, 0, 0, 210, 210);
    g.restore();
  }

  // Title and the line under it
  g.textAlign = 'center';
  g.fillStyle = '#9e2a40';
  let size = 72;
  g.font = `italic 600 ${size}px ${serif}`;
  while (g.measureText(title).width > CARD_W - 360 && size > 40) g.font = `italic 600 ${(size -= 4)}px ${serif}`;
  g.fillText(title, CARD_W / 2, plan.titleY);
  if (sub) {
    g.fillStyle = '#8d6f6f';
    g.font = `500 34px ${sans}`;
    let s = sub;
    while (g.measureText(s).width > CARD_W - 220 && s.length > 4) s = `${s.slice(0, -2).trimEnd()}…`;
    g.fillText(s, CARD_W / 2, plan.subY);
  }

  // The board (the same beige "bed" as in the app)
  const b = plan.board;
  roundRect(g, b.x, b.y, b.w, b.h, 24);
  const bg = g.createRadialGradient(b.x + b.w / 2, b.y + b.h * 0.4, 10, b.x + b.w / 2, b.y + b.h * 0.4, b.h * 0.75);
  bg.addColorStop(0, '#fbf3ea');
  bg.addColorStop(1, '#f1e0cf');
  g.fillStyle = bg;
  g.fill();
  g.setLineDash([8, 6]);
  g.strokeStyle = 'rgba(190,140,120,0.4)';
  g.lineWidth = 2;
  roundRect(g, b.x + 12, b.y + 12, b.w - 24, b.h - 24, 16);
  g.stroke();
  g.setLineDash([]);

  for (const p of [...pieces].sort((a, c) => (a.box.z || 0) - (c.box.z || 0))) {
    if (!p.img) continue;
    const r = boxRect(p.box, b);
    g.save();
    g.translate(r.x + r.w / 2, r.y + r.h / 2);
    g.rotate((r.rotate * Math.PI) / 180);
    g.shadowColor = 'rgba(110,60,50,0.22)';
    g.shadowBlur = 18;
    g.shadowOffsetY = 8;
    if (p.kind === 'photo') {
      // A little snapshot with a white border
      const m = r.w * 0.04;
      g.fillStyle = '#fff';
      g.fillRect(-r.w / 2, -r.h / 2, r.w, r.h);
      g.shadowColor = 'transparent';
      drawImage(g, p.img, -r.w / 2 + m, -r.h / 2 + m, r.w - 2 * m, r.h - 2 * m - m * 1.6, 'cover');
    } else {
      const inset = p.kind === 'icon' ? 0 : 0;
      drawImage(g, p.img, -r.w / 2 + inset, -r.h / 2 + inset, r.w - 2 * inset, r.h - 2 * inset, 'contain');
    }
    g.restore();
  }

  // The mirror photo, as a polaroid
  if (photo && plan.photo) {
    const p = plan.photo;
    g.save();
    g.translate(p.x + p.w / 2, p.y + p.h / 2);
    g.rotate((p.rotate * Math.PI) / 180);
    g.shadowColor = 'rgba(110,60,50,0.25)';
    g.shadowBlur = 26;
    g.shadowOffsetY = 10;
    g.fillStyle = '#fff';
    g.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
    g.shadowColor = 'transparent';
    drawImage(g, photo, -p.w / 2 + 18, -p.h / 2 + 18, p.w - 36, p.h - 36 - 50, 'cover');
    g.restore();
  }

  // Footer
  if (garland) g.drawImage(garland, CARD_W / 2 - 170, plan.footY - 88, 340, 58);
  g.fillStyle = '#c2475f';
  g.font = `italic 600 34px ${serif}`;
  g.fillText('ClothingBook', CARD_W / 2, plan.footY);
  return canvas;
}
