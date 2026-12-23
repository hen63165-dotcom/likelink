// 🩺 The miss lab (the owner, 23.12: "it is hard to pass, not impossible — think how").
//
// Every earlier lab tried to REPLACE the simple ranking with another order, and each tied or lost. None looked at the
// champion's own misses: its top 20 hit about half the time, so about half its picks fail. This lab keeps the simple
// ranking's order and only skips the picks a rule marks, taking the next in line — the ranking minus its own mistakes.
//
// Fixed before the first run (a look back on the radar's real readings, never a sealed result):
//   • the pool, the simple ranking and the hit are the echo lab's: every item read that morning with ≥ 10 orders and
//     a pace against a reading 5–9 days older; +10% in 3 days, +25% in 7, and at least one more order;
//   • the skip rules, each from readings up to the morning only:
//       fading   — the count did not rise over the last 3 days (the week's rise is already behind it);
//       oneJump  — at least 80% of the week's rise came between two neighbouring readings (one day's deal);
//       tiny     — under 15 orders (two orders decide it);
//       big      — 300 orders or more (+10% in 3 days asks for 30+);
//       quietDay — the count did not rise since yesterday's reading;
//       fadingOrJump, fadingOrQuiet — the unions;
//   • each rule's top 20 = the ranking's order with the marked items left out;
//   • a rule is CHOSEN on the earlier half of the mornings (the most hits there) and judged on the later half only:
//     it leads with more mornings won than lost against the simple ranking, a two-sided sign test p ≤ 0.05 and a
//     higher hit share. Every rule's later-half line is printed, the losers too.
// Pure: no network, no file.

export const MISS = Object.freeze({ version: "miss-1", k: 20, minOrders: 10, lines: Object.freeze({ 3: 10, 7: 25 }), paceFrom: 5, paceTo: 9, minPool: 60, tiny: 15, big: 300, jumpShare: 0.8 });
export const MISS_RULES = Object.freeze(["fading", "oneJump", "tiny", "big", "quietDay", "fadingOrJump", "fadingOrQuiet"]);

const DAY = 86_400_000;
export const dayNum = (d) => Math.round(Date.parse(`${d}T00:00:00Z`) / DAY);
export const dayStr = (n) => new Date(n * DAY).toISOString().slice(0, 10);

/** Sorted [dayNumber, orders] readings, one a day. */
export function rowsOf(series) {
  const by = new Map();
  for (const r of Array.isArray(series) ? series : []) {
    const n = dayNum(r?.[0]);
    const o = Number(r?.[1]);
    if (Number.isFinite(n) && Number.isFinite(o) && o >= 0) by.set(n, o);
  }
  return [...by.entries()].sort((a, b) => a[0] - b[0]);
}

/** One item's facts on morning n from readings up to n only, or null when it is outside the pool. */
export function factsAt(rows, n, { rules = MISS } = {}) {
  let i = rows.length - 1;
  while (i >= 0 && rows[i][0] > n) i--;
  if (i < 0 || rows[i][0] !== n) return null;
  const c = rows[i][1];
  if (!(c >= rules.minOrders)) return null;
  let older = null;
  for (let j = i - 1; j >= 0 && n - rows[j][0] <= rules.paceTo; j--) {
    const gap = n - rows[j][0];
    if (gap >= rules.paceFrom && (!older || Math.abs(gap - 7) < Math.abs(n - older[0] - 7))) older = rows[j];
  }
  if (!older || !(older[1] > 0)) return null;
  const pace = ((c / older[1] - 1) * 7) / (n - older[0]);
  // The readings of the pace's week, oldest first.
  const week = [];
  for (let j = i; j >= 0 && rows[j][0] >= older[0]; j--) week.unshift(rows[j]);
  const rise = c - older[1];
  let maxStep = 0;
  for (let j = 1; j < week.length; j++) maxStep = Math.max(maxStep, week[j][1] - week[j - 1][1]);
  let three = null;
  for (let j = i - 1; j >= 0 && n - rows[j][0] <= 4; j--) if (n - rows[j][0] >= 2) { three = rows[j]; break; }
  const yesterday = i > 0 && n - rows[i - 1][0] === 1 ? rows[i - 1] : null;
  const fading = three ? c - three[1] <= 0 : false;
  const oneJump = rise > 0 && week.length >= 3 ? maxStep / rise >= rules.jumpShare : false;
  const quietDay = yesterday ? c - yesterday[1] <= 0 : false;
  return { c, pace, marks: { fading, oneJump, tiny: c < rules.tiny, big: c >= rules.big, quietDay, fadingOrJump: fading || oneJump, fadingOrQuiet: fading || quietDay } };
}

export const reached = (base, after, linePct) => after >= base * (1 + linePct / 100) && after >= base + 1;

/** One morning: the pool in the ranking's order, each rule's top k and hits, and the ranking's own picks by mark. */
export function missMorning(index, n, h, { rules = MISS } = {}) {
  const pool = [];
  for (const [id, rows] of index) {
    const f = factsAt(rows, n, { rules });
    if (!f) continue;
    const after = rows.find((r) => r[0] === n + h) || rows.find((r) => r[0] === n + h + 1);
    if (!after) continue;
    pool.push({ id, ...f, hit: reached(f.c, after[1], rules.lines[h]) });
  }
  if (pool.length < rules.minPool) return null;
  pool.sort((a, b) => b.pace - a.pace || (a.id < b.id ? -1 : 1));
  const top = pool.slice(0, rules.k);
  const row = { d: dayStr(n), n: pool.length, sides: { ranking: { hits: top.filter((x) => x.hit).length, of: top.length } }, marks: {} };
  for (const r of MISS_RULES) {
    const kept = pool.filter((x) => !x.marks[r]).slice(0, rules.k);
    row.sides[r] = { hits: kept.filter((x) => x.hit).length, of: kept.length };
    const marked = top.filter((x) => x.marks[r]);
    row.marks[r] = { marked: marked.length, markedHits: marked.filter((x) => x.hit).length, clear: top.length - marked.length, clearHits: top.filter((x) => !x.marks[r] && x.hit).length };
  }
  return row;
}

export function missRun(items, today, h, { rules = MISS, back = 45 } = {}) {
  const index = Object.entries(items || {}).map(([id, s]) => [id, rowsOf(s)]).filter(([, r]) => r.length >= 2);
  const t = dayNum(today);
  const rows = [];
  for (let n = t - back; n + h <= t; n++) {
    const row = missMorning(index, n, h, { rules });
    if (row) rows.push(row);
  }
  return rows;
}

const choose = (n, k) => { let r = 1; for (let i = 1; i <= k; i++) r = (r * (n - k + i)) / i; return r; };
export function signP(w, l) {
  const n = w + l;
  if (!n) return null;
  let p = 0;
  for (let i = 0; i <= Math.min(w, l); i++) p += choose(n, i);
  return Math.min(1, (2 * p) / 2 ** n);
}

/** Totals of a set of mornings for every side. */
export function totalsOf(rows) {
  const out = {};
  for (const side of ["ranking", ...MISS_RULES]) {
    let hits = 0, of = 0, won = 0, lost = 0, tied = 0;
    for (const r of rows) {
      hits += r.sides[side].hits; of += r.sides[side].of;
      const diff = r.sides[side].hits - r.sides.ranking.hits;
      if (diff > 0) won++; else if (diff < 0) lost++; else tied++;
    }
    out[side] = { hits, of, rate: of ? Math.round((hits / of) * 1000) / 10 : null, won, lost, tied, p: side === "ranking" ? null : signP(won, lost) };
  }
  return out;
}

/** The ranking's own picks, split by each mark: how often the marked ones hit against the clear ones. */
export function marksOf(rows) {
  const out = {};
  for (const r of MISS_RULES) {
    const s = { marked: 0, markedHits: 0, clear: 0, clearHits: 0 };
    for (const row of rows) for (const k of Object.keys(s)) s[k] += row.marks[r][k];
    out[r] = { ...s, markedRate: s.marked ? Math.round((s.markedHits / s.marked) * 1000) / 10 : null, clearRate: s.clear ? Math.round((s.clearHits / s.clear) * 1000) / 10 : null };
  }
  return out;
}

/** The verdict: the rule chosen on the earlier half, judged on the later half. */
export function missVerdict(rows) {
  const split = Math.floor(rows.length / 2);
  const early = rows.slice(0, split), late = rows.slice(split);
  const e = totalsOf(early), l = totalsOf(late);
  const chosen = early.length ? [...MISS_RULES].sort((a, b) => e[b].hits - e[a].hits || MISS_RULES.indexOf(a) - MISS_RULES.indexOf(b))[0] : null;
  const c = chosen ? l[chosen] : null;
  const leads = Boolean(c && c.won > c.lost && c.p !== null && c.p <= 0.05 && c.rate > l.ranking.rate);
  return { mornings: rows.length, from: rows[0]?.d || null, to: rows[rows.length - 1]?.d || null, splitAt: late[0]?.d || null, early: e, late: l, chosen, leads, marks: marksOf(rows) };
}
