// The swipe card's gesture, as a small state machine with no browser in it (tested with touch sequences).
// One finger at a time. The card follows the finger 1:1. Movement that starts mostly up/down is a page
// scroll, not a swipe. Letting go past ~30% of the card's width, or a fast flick, decides like/pass;
// anything else springs back. After a decision the gesture is done: nothing fires twice.

export const SLOP = 10; // px before we decide whether this is a swipe or a scroll
export const THRESHOLD = 0.3; // of the card's width
export const FLICK = 0.45; // px per ms
export const FLICK_MIN = 40; // a flick still has to travel this far
export const MAX_ROTATE = 12; // degrees at a full card width

export function createSwipe({ width = 360 } = {}) {
  let s = { phase: 'idle', id: null, x0: 0, y0: 0, dx: 0, dy: 0, last: [], width };

  const view = () => {
    const f = Math.max(-1, Math.min(1, s.dx / s.width));
    return {
      phase: s.phase,
      dx: s.phase === 'swipe' ? s.dx : 0,
      dy: s.phase === 'scroll' ? s.dy : 0,
      rotate: s.phase === 'swipe' ? +(f * MAX_ROTATE).toFixed(2) : 0,
      like: s.phase === 'swipe' ? +Math.max(0, Math.min(1, s.dx / (s.width * THRESHOLD))).toFixed(3) : 0,
      nope: s.phase === 'swipe' ? +Math.max(0, Math.min(1, -s.dx / (s.width * THRESHOLD))).toFixed(3) : 0,
    };
  };

  // Velocity over the last ~100 ms of movement.
  const velocity = () => {
    const pts = s.last;
    if (pts.length < 2) return 0;
    const end = pts[pts.length - 1];
    let start = pts[0];
    for (const p of pts) if (end.t - p.t <= 100) { start = p; break; }
    const dt = Math.max(1, end.t - start.t);
    return (end.x - start.x) / dt;
  };

  return {
    get phase() { return s.phase; },
    setWidth(w) { if (w > 0) s.width = w; },
    // Returns false if this pointer is ignored (a second finger, or the card is busy).
    down(x, y, t, id = 1) {
      if (s.phase !== 'idle') return false;
      s = { ...s, phase: 'pending', id, x0: x, y0: y, dx: 0, dy: 0, last: [{ x, t }] };
      return true;
    },
    move(x, y, t, id = 1) {
      if (id !== s.id || s.phase === 'idle' || s.phase === 'done') return view();
      s.dx = x - s.x0;
      s.dy = y - s.y0;
      s.last.push({ x, t });
      if (s.last.length > 12) s.last.shift();
      if (s.phase === 'pending' && Math.hypot(s.dx, s.dy) >= SLOP) s.phase = Math.abs(s.dy) > Math.abs(s.dx) ? 'scroll' : 'swipe';
      return view();
    },
    // → { decision: 'like' | 'pass' | null, ...view }
    up(x, y, t, id = 1) {
      if (id !== s.id || s.phase === 'idle' || s.phase === 'done') return { decision: null, ...view() };
      if (x != null) { s.dx = x - s.x0; s.dy = y - s.y0; s.last.push({ x, t }); }
      let decision = null;
      if (s.phase === 'swipe') {
        const v = velocity();
        const far = Math.abs(s.dx) >= s.width * THRESHOLD;
        const flick = Math.abs(v) >= FLICK && Math.abs(s.dx) >= FLICK_MIN && Math.sign(v) === Math.sign(s.dx);
        if (far || flick) decision = s.dx > 0 ? 'like' : 'pass';
      }
      const out = { decision, ...view() };
      s = { ...s, phase: decision ? 'done' : 'idle', id: null, dx: 0, dy: 0, last: [] };
      return out;
    },
    // An interrupted touch (pointercancel, lost capture, rotation): spring back, decide nothing.
    cancel() {
      if (s.phase === 'done') return view();
      s = { ...s, phase: 'idle', id: null, dx: 0, dy: 0, last: [] };
      return view();
    },
    // After the next card is in place.
    reset() { s = { ...s, phase: 'idle', id: null, dx: 0, dy: 0, last: [] }; },
    // A like/pass button: only when nothing else is going on.
    press() {
      if (s.phase !== 'idle') return false;
      s.phase = 'done';
      return true;
    },
  };
}
