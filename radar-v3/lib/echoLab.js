// 🪞 The echo lab (the owner, 23.12: "think outside the box… beat the simple ranking at the short range too").
//
// The store's number is a 30-day window: every day new orders come in AND the orders of 30 days ago leave. So
//   C(d+h) = C(d) + [orders coming in over the next h days] − [orders that came in over days d−30 … d+h−30].
// The simple ranking (the fastest weekly pace of C) sees neither term apart: its pace is last week's inflow minus the
// inflow of five weeks ago. The second bracket is HISTORY — already known on morning d to anyone who kept the daily
// readings (the radar has, since November). A product whose orders spiked a month ago (a sale day) is about to lose
// them from its window, whatever its pace says; one that was quiet a month ago keeps everything it gains.
//
// Everything below was fixed before the first run (a look back on the radar's real readings, never a sealed result):
//   • inflow is rebuilt from the readings alone: A(s) = C(s) + A(s−30), with a flat prior before an item's first
//     reading (A rises C(first)/30 a day), C taken between two readings by a straight line;
//   • `echo` = the predicted growth [7-day inflow rate × h − the inflow leaving over the next h days] / C(d);
//   • `inflow` = the same without the leaving term (what the echo itself adds is echo against inflow);
//   • `ranking` = the simple ranking: the weekly pace of C against a reading 5–9 days older;
//   • each morning: every item read that morning with ≥ 10 orders, a pace and a reading on the grading day; the top
//     20 of each contender; a hit by the duel's own lines (+10% in 3 days, +25% in 7, and at least one more order);
//   • a morning is "echo-informed" for an item only when day d−30 is on or after its first reading; the verdict is
//     read on the echo-informed mornings, the later half of them, mornings won and lost against the simple ranking
//     (two-sided sign test), and pooled hits (one-sided Fisher). A lead needs more mornings won than lost at
//     p ≤ 0.05 and a higher hit share. Pure: no network, no file.

export const ECHO = Object.freeze({ version: "echo-1", window: 30, k: 20, minOrders: 10, lines: Object.freeze({ 3: 10, 7: 25 }), paceFrom: 5, paceTo: 9, minPool: 60 });
export const ECHO_SIDES = Object.freeze(["ranking", "echo", "inflow"]);

const DAY = 86_400_000;
export const dayNum = (d) => Math.round(Date.parse(`${d}T00:00:00Z`) / DAY);
export const dayStr = (n) => new Date(n * DAY).toISOString().slice(0, 10);

/** An item's readings up to and including day `upTo`: sorted [dayNumber, orders], one a day (the last wins). */
export function readingsOf(series, upTo = Infinity) {
  const by = new Map();
  for (const r of Array.isArray(series) ? series : []) {
    const n = dayNum(r?.[0]);
    const o = Number(r?.[1]);
    if (Number.isFinite(n) && Number.isFinite(o) && o >= 0 && n <= upTo) by.set(n, o);
  }
  return [...by.entries()].sort((a, b) => a[0] - b[0]);
}

/** The 30-day count on day n from readings (a straight line between two readings; null outside them). */
export function countAt(rows, n) {
  if (!rows.length || n < rows[0][0] || n > rows[rows.length - 1][0]) return null;
  let lo = 0, hi = rows.length - 1;
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (rows[m][0] <= n) lo = m; else hi = m; }
  if (rows[lo][0] === n) return rows[lo][1];
  if (rows[hi][0] === n) return rows[hi][1];
  const [a, ca] = rows[lo], [b, cb] = rows[hi];
  return ca + ((cb - ca) * (n - a)) / (b - a);
}

/** Cumulative inflow A(n), rebuilt from the readings only: A(n) = C(n) + A(n − window); a flat prior before the first reading. */
export function inflowOf(rows, { window = ECHO.window } = {}) {
  const first = rows[0]?.[0];
  const c0 = rows[0]?.[1] ?? 0;
  const memo = new Map();
  const A = (n) => {
    if (n <= first) return c0 + (c0 / window) * (n - first);
    if (memo.has(n)) return memo.get(n);
    const c = countAt(rows, n);
    const v = c === null ? null : (() => { const prev = A(n - window); return prev === null ? null : c + prev; })();
    memo.set(n, v);
    return v;
  };
  return A;
}

/** One item's scores on morning d for horizon h, from readings up to d only. Null when it cannot be scored. */
export function scoresAt(series, d, h, { rules = ECHO } = {}) {
  const n = dayNum(d);
  const rows = readingsOf(series, n);
  if (!rows.length || rows[rows.length - 1][0] !== n) return null;
  const c = rows[rows.length - 1][1];
  if (!(c >= rules.minOrders)) return null;
  let older = null;
  for (const r of rows) if (n - r[0] >= rules.paceFrom && n - r[0] <= rules.paceTo && (!older || Math.abs(n - r[0] - 7) < Math.abs(n - older[0] - 7))) older = r;
  if (!older || !(older[1] > 0)) return null;
  const ranking = ((c / older[1] - 1) * 7) / (n - older[0]);
  const A = inflowOf(rows, { window: rules.window });
  const a0 = A(n), a7 = A(n - 7), leaveFrom = A(n - rules.window), leaveTo = A(n + h - rules.window);
  if ([a0, a7, leaveFrom, leaveTo].some((x) => x === null)) return null;
  const rate = Math.max(0, (a0 - a7) / 7);
  const leaving = Math.max(0, leaveTo - leaveFrom);
  return { c, ranking, inflow: (rate * h) / c, echo: (rate * h - leaving) / c, informed: n - rules.window >= rows[0][0] };
}

/** The duel's own hit: the line reached, and at least one more order. */
export const reached = (base, after, linePct) => after >= base * (1 + linePct / 100) && after >= base + 1;

/** One morning's row: the pool, each contender's top k and its hits. */
export function echoMorning(items, d, h, { rules = ECHO } = {}) {
  const due = dayNum(d) + h;
  const pool = [];
  for (const [id, series] of Object.entries(items || {})) {
    const s = scoresAt(series, d, h, { rules });
    if (!s) continue;
    const all = readingsOf(series);
    const after = all.find((r) => r[0] === due) || all.find((r) => r[0] === due + 1);
    if (!after) continue;
    pool.push({ id, ...s, hit: reached(s.c, after[1], rules.lines[h]) });
  }
  if (pool.length < rules.minPool) return null;
  const row = { d, n: pool.length, base: pool.filter((x) => x.hit).length, informed: pool.filter((x) => x.informed).length, sides: {} };
  for (const side of ECHO_SIDES) {
    const top = [...pool].sort((a, b) => b[side] - a[side] || (a.id < b.id ? -1 : 1)).slice(0, rules.k);
    row.sides[side] = { hits: top.filter((x) => x.hit).length, of: top.length };
  }
  const rk = new Set([...pool].sort((a, b) => b.ranking - a.ranking || (a.id < b.id ? -1 : 1)).slice(0, rules.k).map((x) => x.id));
  row.shared = [...pool].sort((a, b) => b.echo - a.echo || (a.id < b.id ? -1 : 1)).slice(0, rules.k).filter((x) => rk.has(x.id)).length;
  return row;
}

/** Every morning that can be graded by `today`. */
export function echoRun(items, today, h, { rules = ECHO, back = 45 } = {}) {
  const t = dayNum(today);
  const rows = [];
  for (let n = t - back; n + h <= t; n++) {
    const row = echoMorning(items, dayStr(n), h, { rules });
    if (row) rows.push(row);
  }
  return rows;
}

const choose = (n, k) => { let r = 1; for (let i = 1; i <= k; i++) r = (r * (n - k + i)) / i; return r; };
/** Two-sided sign test over wins and losses (ties left out). */
export function signP(w, l) {
  const n = w + l;
  if (!n) return null;
  let p = 0;
  for (let i = 0; i <= Math.min(w, l); i++) p += choose(n, i);
  return Math.min(1, (2 * p) / 2 ** n);
}
/** One-sided Fisher exact test: side a's hit share above side b's. */
export function fisherP(ha, na, hb, nb) {
  const hits = ha + hb, total = na + nb;
  if (!na || !nb) return null;
  const lc = (n, k) => { let s = 0; for (let i = 1; i <= k; i++) s += Math.log(n - k + i) - Math.log(i); return s; };
  const den = lc(total, na);
  let p = 0;
  for (let x = ha; x <= Math.min(na, hits); x++) if (hits - x <= nb) p += Math.exp(lc(hits, x) + lc(total - hits, na - x) - den);
  return Math.min(1, p);
}

/** The verdict over a set of mornings: each side's pooled hits and its mornings against the simple ranking. */
export function echoVerdict(rows) {
  const out = { mornings: rows.length, from: rows[0]?.d || null, to: rows[rows.length - 1]?.d || null, sides: {} };
  for (const side of ECHO_SIDES) {
    let hits = 0, of = 0, won = 0, lost = 0, tied = 0;
    for (const r of rows) {
      hits += r.sides[side].hits; of += r.sides[side].of;
      const diff = r.sides[side].hits - r.sides.ranking.hits;
      if (diff > 0) won++; else if (diff < 0) lost++; else tied++;
    }
    out.sides[side] = { hits, of, rate: of ? Math.round((hits / of) * 1000) / 10 : null, won, lost, tied, p: side === "ranking" ? null : signP(won, lost) };
  }
  const rk = out.sides.ranking;
  for (const side of ECHO_SIDES) {
    if (side === "ranking") continue;
    const s = out.sides[side];
    s.fisher = fisherP(s.hits, s.of, rk.hits, rk.of);
    s.leads = s.won > s.lost && s.p !== null && s.p <= 0.05 && s.rate > rk.rate;
  }
  out.baseRate = rows.length ? Math.round((rows.reduce((a, r) => a + r.base, 0) / rows.reduce((a, r) => a + r.n, 0)) * 1000) / 10 : null;
  return out;
}
