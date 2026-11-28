// 🎯 V2's sealed predictions and their grades (layers 5–6). Two kinds of claim, every day from
// V2.startDay, each per horizon (7, 14, 30 days):
//   growth   "this entity's 30-day orders grow at least growLine[h]% by the due day" — V2's top k by
//            its early score, side by side with the simple ranking's top k (the fastest weekly pace)
//            and chance's (the day's hash order), all from the same eligible pool;
//   arrival  "Google's suggestions complete this entity's phrase in at least arriveFrom countries by
//            the due day" — V2's top kArrive among entities whose world was read quiet or with first
//            signs (the window before the world).
// Graded by the same rule for everyone, on the store's own orders (V1's readings) and Google's own
// suggestions (V1's and V2's readings), never edited. A claim without a reading by grace days past
// its due day is UNREAD: never a hit, never a miss, never counted.
import { CONTENDERS, V2, addDays, daysBetween, fnv32, isDay } from "./config.js";
import { basketOrders, readingAt } from "./score.js";

/** The day's picks: growth per horizon and contender, arrival per horizon. Pure. */
export function pickDay(scored = [], d, { rules = V2, weights = null, items = {} } = {}) {
  const pool = scored.filter((f) => f.vel && f.vel.orders >= rules.minOrders && f.vel.orders <= rules.maxOrders && f.vel.pace !== null && f.basket.length);
  const early = pool.filter((f) => !f.why);
  const byScore = [...early].sort((a, b) => b.score - a.score || (a.id < b.id ? -1 : 1));
  const byPace = [...pool].sort((a, b) => b.vel.pace - a.vel.pace || (a.id < b.id ? -1 : 1));
  const byHash = [...pool].sort((a, b) => fnv32(`v2|random|${d}|${a.id}`) - fnv32(`v2|random|${d}|${b.id}`) || (a.id < b.id ? -1 : 1));
  const arrivable = early.filter((f) => (f.window === "EARLY" || f.window === "ARBITRAGE") && f.phrase)
    .map((f) => ({ f, s: f.score * (f.window === "ARBITRAGE" ? 1 : 0.8) }))
    .sort((a, b) => b.s - a.s || (a.f.id < b.f.id ? -1 : 1));
  const picks = [];
  for (const h of rules.horizons) {
    const lists = { v2: byScore, rank: byPace, random: byHash };
    for (const c of CONTENDERS) {
      lists[c].slice(0, rules.k).forEach((f, i) => picks.push({
        id: `${d}|g|${h}|${c}|${i + 1}`, d, kind: "g", h, c, rank: i + 1, e: f.id, basket: f.basket,
        base: basketOrders(f.basket, items, d), due: addDays(d, h), s: c === "v2" ? f.score : null,
        ...(weights ? { wv: weights } : {}),
      }));
    }
    arrivable.slice(0, rules.kArrive).forEach(({ f, s }, i) => picks.push({
      id: `${d}|a|${h}|v2|${i + 1}`, d, kind: "a", h, c: "v2", rank: i + 1, e: f.id, phrase: f.phrase,
      base: { searched: f.world.searched, measured: f.world.measured, state: f.world.state, where: [...(f.world.where || [])].sort() },
      due: addDays(d, h), s: Math.round(s * 1000) / 1000, ...(weights ? { wv: weights } : {}),
    }));
  }
  return { picks, pool: pool.length, early: early.length, arrivable: arrivable.length };
}

/** The sealed lines of one day's book (growth `g<h>` or arrival `a<h>`), fixed format, sorted. */
export function sheetLines(picks = [], book) {
  const kind = book[0];
  const h = Number(book.slice(1));
  return picks.filter((p) => p.kind === kind && p.h === h)
    .sort((a, b) => (a.c < b.c ? -1 : a.c > b.c ? 1 : a.rank - b.rank))
    .map((p) => (kind === "g"
      ? `g|${h}|${p.c}|${p.rank}|${p.e}|${p.basket.join(",")}|${p.base}|${p.due}${p.s === null ? "" : `|s=${p.s}`}`
      : `a|${h}|${p.c}|${p.rank}|${p.e}|${String(p.phrase).replace(/[|\n]/g, " ")}|${p.base.searched}/${p.base.measured}|${p.base.state}|${p.due}|s=${p.s}`));
}

/** A growth pick's grade on `today` (null while it waits). */
export function gradeGrowth(p, items = {}, today, { rules = V2 } = {}) {
  if (today < p.due) return null;
  let before = 0; let after = 0; let read = 0;
  for (const m of p.basket || []) {
    const s = items?.[m];
    const b = readingAt(s, p.d);
    const r = (Array.isArray(s) ? s : []).filter((x) => Array.isArray(x) && isDay(x[0]) && x[0] >= p.due && x[0] <= addDays(p.due, rules.grace) && Number.isFinite(x[1]))
      .sort((a, b2) => (a[0] < b2[0] ? -1 : 1))[0];
    if (!b) continue;
    if (r) { before += b[1]; after += r[1]; read++; }
  }
  const covered = p.base > 0 ? before / p.base : 0;
  if (covered < 0.5) return today > addDays(p.due, rules.grace) ? { r: "UNREAD", at: today } : null;
  const pct = before > 0 ? Math.round(((after / before) - 1) * 1000) / 10 : null;
  return { r: pct !== null && pct >= rules.growLine[p.h] ? "HIT" : "MISS", pct, read, at: today };
}

/** An arrival pick's grade on `today` from the world readings of its phrase (V2's own + V1's copies). */
export function gradeArrival(p, history = [], today, { rules = V2 } = {}) {
  const rs = (Array.isArray(history) ? history : []).filter((r) => r && isDay(r.d) && r.d > p.d && r.d <= addDays(p.due, rules.grace)).sort((a, b) => (a.d < b.d ? -1 : 1));
  const hit = rs.find((r) => r.d <= p.due && (r.s === "KNOWN" || (r.k ?? 0) >= rules.arriveFrom));
  if (hit) return { r: "HIT", lead: daysBetween(p.d, hit.d), at: hit.d, searched: hit.k, measured: hit.m };
  if (today < p.due) return null;
  const close = rs.find((r) => r.d >= addDays(p.due, -rules.grace));
  if (close) return { r: "MISS", at: close.d, searched: close.k, measured: close.m };
  return today > addDays(p.due, rules.grace) ? { r: "UNREAD", at: today } : null;
}

/** Per market: the first day each country searched the phrase after the pick's day (the arrival clock). */
export function arrivalsByMarket(p, history = []) {
  const first = {};
  for (const r of (Array.isArray(history) ? history : []).filter((x) => x && isDay(x.d) && x.d > p.d).sort((a, b) => (a.d < b.d ? -1 : 1))) {
    for (const cc of r.w || []) if (!(p.base?.where || []).includes(cc) && !first[cc]) first[cc] = r.d;
  }
  return first;
}

/** Grades every open pick that can be graded today; moves graded ones out of `open`. */
export function gradeAll(state = {}, { items = {}, world = {} } = {}, today, { rules = V2 } = {}) {
  const open = [];
  const graded = [...(Array.isArray(state.graded) ? state.graded : [])];
  for (const p of Array.isArray(state.open) ? state.open : []) {
    const g = p.kind === "g" ? gradeGrowth(p, items, today, { rules }) : gradeArrival(p, world[String(p.phrase || "").toLowerCase()] || [], today, { rules });
    if (!g) { open.push(p); continue; }
    graded.push({ ...p, g, ...(p.kind === "a" ? { markets: arrivalsByMarket(p, world[String(p.phrase || "").toLowerCase()] || []) } : {}) });
  }
  const cut = addDays(today, -rules.keepDays);
  return { open, graded: graded.filter((p) => p.due >= cut), totals: tally(state.totals, graded.filter((p) => !(state.graded || []).some((q) => q.id === p.id))) };
}

/** Running totals (never shrink when old graded picks leave the state). */
export function tally(prev = {}, newly = []) {
  const t = JSON.parse(JSON.stringify(prev && typeof prev === "object" ? prev : {}));
  for (const p of newly) {
    const k = `${p.kind}${p.h}|${p.c}`;
    const x = (t[k] ||= { graded: 0, hits: 0, unread: 0, lead: [] });
    if (p.g.r === "UNREAD") { x.unread++; continue; }
    x.graded++;
    if (p.g.r === "HIT") { x.hits++; if (Number.isFinite(p.g.lead)) x.lead = [...x.lead, p.g.lead].slice(-200); }
  }
  return t;
}

/** The record: per claim and horizon, every contender's hits of graded, and the days V2 beat the ranking. */
export function recordOf(state = {}, { rules = V2, signTest = null } = {}) {
  const t = state.totals || {};
  const rows = [];
  for (const kind of ["g", "a"]) {
    for (const h of rules.horizons) {
      const row = { kind, h, line: kind === "g" ? rules.growLine[h] : rules.arriveFrom };
      for (const c of kind === "g" ? CONTENDERS : ["v2"]) {
        const x = t[`${kind}${h}|${c}`] || { graded: 0, hits: 0, unread: 0, lead: [] };
        row[c] = { graded: x.graded, hits: x.hits, unread: x.unread, rate: x.graded ? Math.round((x.hits / x.graded) * 1000) / 10 : null, lead: median(x.lead) };
      }
      if (kind === "g") row.duel = dayDuel(state.graded || [], h, signTest);
      rows.push(row);
    }
  }
  return rows;
}

function dayDuel(graded, h, signTest) {
  const by = new Map();
  for (const p of graded) {
    if (p.kind !== "g" || p.h !== h || p.g.r === "UNREAD") continue;
    const x = by.get(p.d) || { v2: 0, rank: 0 };
    if (p.g.r === "HIT" && (p.c === "v2" || p.c === "rank")) x[p.c]++;
    by.set(p.d, x);
  }
  let wins = 0; let losses = 0; let ties = 0;
  for (const x of by.values()) { if (x.v2 > x.rank) wins++; else if (x.v2 < x.rank) losses++; else ties++; }
  return { days: by.size, wins, losses, ties, p: signTest ? signTest(wins, losses) : null };
}

function median(xs = []) {
  const s = (xs || []).filter(Number.isFinite).sort((a, b) => a - b);
  if (!s.length) return null;
  return s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2;
}

/** The phrases whose world V2 reads today: open arrival claims (soonest due, every 3 days and on the due day) first. */
export function worldQueue(open = [], world = {}, today, { max = 20 } = {}) {
  const want = new Map();
  for (const p of open) {
    if (p.kind !== "a" || !p.phrase) continue;
    const k = String(p.phrase).toLowerCase();
    const last = (world[k] || []).map((r) => r.d).filter(isDay).sort().at(-1) || p.d;
    const gap = daysBetween(last, today);
    if (gap < 1) continue;
    const dueSoon = daysBetween(today, p.due);
    if (gap >= 3 || dueSoon <= 0) want.set(k, Math.min(want.get(k) ?? Infinity, dueSoon));
  }
  return [...want.entries()].sort((a, b) => a[1] - b[1] || (a[0] < b[0] ? -1 : 1)).slice(0, max).map(([k]) => k);
}
