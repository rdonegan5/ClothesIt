// Month grid for the outfit diary: weeks start on Sunday (the iPhone calendar's default in the US).
export function monthGrid(year, month /* 0-11 */) {
  const first = new Date(year, month, 1);
  const start = new Date(year, month, 1 - first.getDay());
  const cells = [];
  for (let i = 0; i < 42; i++) {
    const d = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i);
    cells.push({ date: iso(d), day: d.getDate(), inMonth: d.getMonth() === month });
  }
  // Drop a last week that is wholly next month.
  return cells.slice(35).every((c) => !c.inMonth) ? cells.slice(0, 35) : cells;
}

export function iso(d) {
  const z = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}`;
}

export const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

// The line under a piece in the closet: something new about it, not its type again. Short enough for a
// three-across phone grid: "Not worn yet", "Worn today", "Worn on Tue", "Worn 6× · Tue", "Worn 3× · Nov 2".
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MON = MONTHS.map((m) => m.slice(0, 3));
export function wornLine(count, lastISO, todayISO) {
  if (!count || !lastISO) return 'Not worn yet';
  const [y, m, d] = lastISO.split('-').map(Number);
  const [ty, tm, td] = todayISO.split('-').map(Number);
  const ago = Math.round((Date.UTC(ty, tm - 1, td) - Date.UTC(y, m - 1, d)) / 864e5);
  const when = ago <= 0 ? 'today' : ago < 7 ? DAYS[new Date(Date.UTC(y, m - 1, d)).getUTCDay()] : `${MON[m - 1]} ${d}`;
  if (count === 1) return ago <= 0 ? 'Worn today' : `Worn on ${when}`;
  return `Worn ${count}× · ${when}`;
}

export function prettyDate(isoDate) {
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  return dt.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' });
}
