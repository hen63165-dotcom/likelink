// 🎯 V2's sealed predictions and their grades (layers 5–6). Three kinds of claim, every day from
// V2.startDay, each per horizon (growth 3, 7, 14, 30 days; arrival 7, 14, 30; traps 3, 7, 14):
//   growth   "this entity's 30-day orders grow at least growLine[h]% by the due day" — V2's top k by
//            its early score, side by side with the simple ranking's top k (the fastest weekly pace)
//            and chance's (the day's hash order), all from the same eligible pool;
//   arrival  "Google's suggestions complete this entity's phrase in at least arriveFrom countries by
//            the due day" — V2's top kArrive among entities whose world was read quiet or with first
//            signs (the window before the world);
//   trap     "this entity's 30-day orders do NOT reach growLine[h]% by the due day" — the products the simple
//            ranking would pick among its fastest (rules.trapLook) that V2 refused as saturated, known to the
//            world, fading, or carried by one jump (the audit's spike): the warning a naive trader never gets.
//            Graded by the same growth rule: HIT when it stayed under the line, MISS when it reached it.
// Graded by the same rule for everyone, on the store's own orders (V1's readings) and Google's own
// suggestions (V1's and V2's readings), never edited. A claim without a reading by grace days past
// its due day is UNREAD: never a hit, never a miss, never counted.
import { CONTENDERS, V2, addDays, daysBetween, fnv32, isDay } from "./config.js";
import { basketOrders, readingAt } from "./score.js";
import { auditOf } from "./audit.js";

/**
 * The day's picks for every horizon in `rules.horizons`. Growth, per contender:
 *   v2      the early score (the case for) times the audit's discount, among entities that passed
 *           the hard filters and the audit (audit.js, the case against);
 *   rank    the simple ranking: the fastest weekly pace, none of V2's checks;
 *   random  chance: the day's hash order;
 *   twin    for every V2 pick, the closest product V2 did not pick — same shop area, nearest size and
 *           weekly pace (the synthetic control): what V2 adds beyond a product that looked the same;
 *   canary  a candidate set of weights (calibrate.js) tested forward beside V2, when one exists.
 * Arrival: V2's top kArrive among the audited entities whose world was read quiet or with first signs.
 * `canaryScored`: the same entities scored with the candidate weights (or null). Pure.
 */
export function pickDay(scored = [], d, { rules = V2, weights = null, items = {}, ctx = {}, canaryScored = null } = {}) {
  const pool = scored.filter((f) => f.vel && f.vel.orders >= rules.minOrders && f.vel.orders <= rules.maxOrders && f.vel.pace !== null && f.basket.length);
  const early = pool.filter((f) => !f.why);
  const audit = new Map(early.map((f) => [f.id, auditOf(f, { items, ...ctx }, d)]));
  const passed = early.filter((f) => audit.get(f.id).pass);
  const counts = { early: early.length, passed: passed.length };
  for (const a of audit.values()) for (const k of [...a.hard, ...a.soft]) counts[k] = (counts[k] || 0) + 1;
  const tie = (a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
  const byScore = passed.map((f) => ({ f, s: f.score * audit.get(f.id).factor })).sort((a, b) => b.s - a.s || tie(a.f, b.f)).map((x) => x.f);
  const canaryById = canaryScored ? new Map(canaryScored.map((f) => [f.id, f.score])) : null;
  const byCanary = canaryById ? passed.map((f) => ({ f, s: (canaryById.get(f.id) ?? 0) * audit.get(f.id).factor })).sort((a, b) => b.s - a.s || tie(a.f, b.f)).map((x) => x.f) : null;
  const byPace = [...pool].sort((a, b) => b.vel.pace - a.vel.pace || tie(a, b));
  const byHash = [...pool].sort((a, b) => fnv32(`v2|random|${d}|${a.id}`) - fnv32(`v2|random|${d}|${b.id}`) || tie(a, b));
  const arrivable = passed.filter((f) => (f.window === "EARLY" || f.window === "ARBITRAGE") && f.phrase)
    .map((f) => ({ f, s: f.score * audit.get(f.id).factor * (f.window === "ARBITRAGE" ? 1 : 0.8) }))
    .sort((a, b) => b.s - a.s || tie(a.f, b.f));
  const picks = [];
  const push = (f, h, c, i, extra = {}) => picks.push({
    id: `${d}|g|${h}|${c}|${i + 1}`, d, kind: "g", h, c, rank: i + 1, e: f.id, basket: f.basket,
    base: basketOrders(f.basket, items, d), due: addDays(d, h), ...(weights ? { wv: weights } : {}), ...extra,
  });
  // Traps: among the simple ranking's fastest, those V2 refused for a reason that marks a fading or saturated
  // hype (never for being small, unmeasured, big, seasonal or within the noise), fastest first.
  const traps = byPace.slice(0, rules.trapLook ?? 60).filter((f) => TRAP_WHY.has(f.why) || (!f.why && audit.get(f.id)?.hard.includes("spike")));
  counts.traps = traps.length;
  // The signals each of V2's picks had on the day (kept in V2's encrypted state for the calibration loop; never in
  // a sealed line, an answer or a page), and the day's gold envelope: one pick, only when all of them agree.
  const paceTop = new Set(byPace.slice(0, rules.k).map((f) => f.id));
  const sigOf = (f, i) => signalsOf(f, { rank: i + 1, paceTop, audit: audit.get(f.id), rules });
  const gold = goldOf(byScore.slice(0, rules.k).map((f, i) => ({ f, sig: sigOf(f, i) })), { rules });
  counts.gold = gold ? 1 : 0;
  for (const h of rules.horizons) {
    const top = byScore.slice(0, rules.k);
    const goldHere = gold && (rules.gold?.horizons || []).includes(h);
    top.forEach((f, i) => push(f, h, "v2", i, {
      s: Math.round(f.score * audit.get(f.id).factor * 1000) / 1000, audit: audit.get(f.id).soft, sig: sigOf(f, i),
      ...(goldHere && gold.e === f.id ? { gold: true, area: f.category || "" } : {}),
    }));
    byPace.slice(0, rules.k).forEach((f, i) => push(f, h, "rank", i));
    byHash.slice(0, rules.k).forEach((f, i) => push(f, h, "random", i));
    if (byCanary) byCanary.slice(0, rules.k).forEach((f, i) => push(f, h, "canary", i));
    twinsOf(top, pool, d).forEach(([f, of], i) => push(f, h, "twin", i, { of }));
    if ((rules.trapHorizons || []).includes(h)) traps.slice(0, rules.kTrap ?? 10).forEach((f, i) => picks.push({
      id: `${d}|t|${h}|v2|${i + 1}`, d, kind: "t", h, c: "v2", rank: i + 1, e: f.id, basket: f.basket,
      base: basketOrders(f.basket, items, d), due: addDays(d, h), ...(weights ? { wv: weights } : {}),
    }));
    if (!(rules.arriveHorizons || rules.horizons).includes(h)) continue;
    arrivable.slice(0, rules.kArrive).forEach(({ f, s }, i) => picks.push({
      id: `${d}|a|${h}|v2|${i + 1}`, d, kind: "a", h, c: "v2", rank: i + 1, e: f.id, phrase: f.phrase,
      base: { searched: f.world.searched, measured: f.world.measured, state: f.world.state, where: [...(f.world.where || [])].sort() },
      due: addDays(d, h), s: Math.round(s * 1000) / 1000, ...(weights ? { wv: weights } : {}),
    }));
  }
  return { picks, pool: pool.length, early: early.length, passed: passed.length, arrivable: arrivable.length, traps: traps.length, audit: counts, gold: gold ? { e: gold.e, area: gold.area } : null };
}

// 🥇 The high-conviction gate. Every signal is measured on the day, from the same readings as the score; the gate asks
// them to agree, it never adds a new guess. The names stay in V2's state and the command room only.
export const GOLD_SIGNALS = Object.freeze(["top", "rankAgrees", "clean", "worldQuiet", "supplyLow", "accel", "beatsNoise", "sellers"]);

/** One V2 pick's signals on its day (booleans; an unmeasured signal is false, never assumed). */
export function signalsOf(f, { rank, paceTop = new Set(), audit = null, rules = V2 } = {}) {
  const g = rules.gold || {};
  const v = f?.vel || {};
  return {
    top: Number.isFinite(rank) && rank <= (g.top ?? 3),
    rankAgrees: paceTop.has(f?.id),
    clean: Boolean(audit?.pass) && (audit?.soft || []).length === 0,
    worldQuiet: f?.window === "EARLY" || f?.window === "ARBITRAGE",
    supplyLow: Boolean(f?.supply) && Number.isFinite(f.supply.n) && f.supply.n <= (g.maxSupply ?? rules.satLine),
    accel: v.acc !== null && v.acc !== undefined && v.acc >= 0,
    beatsNoise: Number.isFinite(v.p) && v.p <= (g.maxP ?? 0.01),
    sellers: (f?.sellers || 0) >= 2,
  };
}

/** The day's gold envelope: the first of V2's picks (in V2's own order) whose every signal agrees, or null (a quiet day). */
export function goldOf(ranked = [], { rules = V2 } = {}) {
  if (!(rules.gold?.horizons || []).length) return null;
  const hit = ranked.find(({ sig }) => sig && GOLD_SIGNALS.every((k) => sig[k] === true));
  return hit ? { e: hit.f.id, area: hit.f.category || "" } : null;
}

/** The day an exclusive hold ends: `exclusiveDays` after it began, never past the envelope's opening day (its due day). */
export function exclusiveUntil(claimDay, due, { rules = V2 } = {}) {
  const end = addDays(claimDay, rules.gold?.exclusiveDays ?? 7);
  return end < due ? end : due;
}

// The refusals that mark a trap (a fading or saturated hype), from score.js keptOut and the audit's hard checks.
export const TRAP_WHY = new Set(["saturated", "world_known", "fading"]);

/**
 * The synthetic control: for each pick, the product V2 did not pick that looked most like it on the
 * day — the same shop area, the nearest size (log of its orders) and weekly pace — each twin used once.
 * Returns [[twin, pick id], …] in the picks' order (a pick with no candidate in its area has none).
 */
export function twinsOf(top = [], pool = [], d) {
  const picked = new Set(top.map((f) => f.id));
  const used = new Set();
  const out = [];
  for (const f of top) {
    let best = null;
    for (const g of pool) {
      if (picked.has(g.id) || used.has(g.id) || !g.basket.length || g.vel.pace === null) continue;
      if ((g.category ?? "") !== (f.category ?? "")) continue;
      const dist = Math.abs(Math.log10(g.vel.orders + 1) - Math.log10(f.vel.orders + 1)) + Math.abs(g.vel.pace - f.vel.pace) / 100;
      const key = [dist, fnv32(`v2|twin|${d}|${f.id}|${g.id}`)];
      if (!best || key[0] < best.key[0] || (key[0] === best.key[0] && key[1] < best.key[1])) best = { g, key };
    }
    if (best) { used.add(best.g.id); out.push([best.g, f.id]); }
  }
  return out;
}

/**
 * The sealed lines of one day's book (growth `g<h>` or arrival `a<h>`). The black box: what a sheet
 * commits to is the set of claims (which product, its basket, its base, its due day) — never a score,
 * never V2's order (lines sorted by contender, then product id). A twin names the pick it shadows.
 */
export function sheetLines(picks = [], book) {
  const kind = book[0];
  const h = Number(book.slice(1));
  return picks.filter((p) => p.kind === kind && p.h === h)
    .sort((a, b) => (a.c < b.c ? -1 : a.c > b.c ? 1 : a.e < b.e ? -1 : a.e > b.e ? 1 : 0))
    .map((p) => (kind === "g" || kind === "t"
      ? `${kind}|${h}|${p.c}|${p.e}|${p.basket.join(",")}|${p.base}|${p.due}${p.of ? `|of=${p.of}` : ""}${kind === "g" && p.gold === true ? "|gold=1" : ""}`
      : `a|${h}|${p.c}|${p.e}|${String(p.phrase).replace(/[|\n]/g, " ")}|${p.base.searched}/${p.base.measured}|${p.base.state}|${p.due}`));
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

/** A trap's grade: the growth rule inverted — HIT when the entity stayed under its line, MISS when it reached it. */
export function gradeTrap(p, items = {}, today, { rules = V2 } = {}) {
  const g = gradeGrowth(p, items, today, { rules });
  if (!g || g.r === "UNREAD") return g;
  return { ...g, r: g.r === "HIT" ? "MISS" : "HIT" };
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
    const g = p.kind === "g" ? gradeGrowth(p, items, today, { rules }) : p.kind === "t" ? gradeTrap(p, items, today, { rules }) : gradeArrival(p, world[String(p.phrase || "").toLowerCase()] || [], today, { rules });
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
    // A gold pick counts in V2's own record and again in the gold record beside it.
    for (const k of [`${p.kind}${p.h}|${p.c}`, ...(p.gold === true && p.kind === "g" ? [`${p.kind}${p.h}|gold`] : [])]) {
      const x = (t[k] ||= { graded: 0, hits: 0, unread: 0, lead: [] });
      if (p.g.r === "UNREAD") { x.unread++; continue; }
      x.graded++;
      if (p.g.r === "HIT") { x.hits++; if (Number.isFinite(p.g.lead)) x.lead = [...x.lead, p.g.lead].slice(-200); }
    }
  }
  return t;
}

/** The record: per claim and horizon, every contender's hits of graded, and the days V2 beat the ranking. */
export function recordOf(state = {}, { rules = V2, signTest = null } = {}) {
  const t = state.totals || {};
  const rows = [];
  for (const kind of ["g", "a", "t"]) {
    const hs = kind === "g" ? rules.horizons : kind === "a" ? (rules.arriveHorizons || rules.horizons) : (rules.trapHorizons || []);
    for (const h of hs) {
      const row = { kind, h, line: kind === "a" ? rules.arriveFrom : rules.growLine[h] };
      for (const c of kind === "g" ? CONTENDERS : ["v2"]) {
        const x = t[`${kind}${h}|${c}`] || { graded: 0, hits: 0, unread: 0, lead: [] };
        row[c] = { graded: x.graded, hits: x.hits, unread: x.unread, rate: x.graded ? Math.round((x.hits / x.graded) * 1000) / 10 : null, lead: median(x.lead) };
      }
      if (kind === "g") {
        row.duel = dayDuel(state.graded || [], h, signTest, "v2", "rank");
        row.alpha = dayDuel(state.graded || [], h, signTest, "v2", "twin");
        row.canaryDuel = dayDuel(state.graded || [], h, signTest, "canary", "v2");
        // The alpha spread in points: V2's hit share minus chance's and minus the simple ranking's, on the same
        // grading rule (null until both sides have graded claims; the sample size is always beside it).
        const spread = (x) => (row.v2.rate !== null && row[x].rate !== null ? Math.round((row.v2.rate - row[x].rate) * 10) / 10 : null);
        row.spread = { random: spread("random"), rank: spread("rank"), n: row.v2.graded };
        if ((rules.gold?.horizons || []).includes(h)) {
          const x = t[`g${h}|gold`] || { graded: 0, hits: 0, unread: 0, lead: [] };
          row.gold = { graded: x.graded, hits: x.hits, unread: x.unread, rate: x.graded ? Math.round((x.hits / x.graded) * 1000) / 10 : null };
        }
      }
      rows.push(row);
    }
  }
  return rows;
}

/** Days `a` beat `b` on hits among the same day's graded picks (only days both sides have). */
export function dayDuel(graded, h, signTest, a = "v2", b = "rank") {
  const by = new Map();
  for (const p of graded) {
    if (p.kind !== "g" || p.h !== h || p.g.r === "UNREAD" || (p.c !== a && p.c !== b)) continue;
    const x = by.get(p.d) || { [a]: 0, [b]: 0, has: new Set() };
    x.has.add(p.c);
    if (p.g.r === "HIT") x[p.c]++;
    by.set(p.d, x);
  }
  let wins = 0; let losses = 0; let ties = 0; let days = 0;
  for (const x of by.values()) { if (!x.has.has(a) || !x.has.has(b)) continue; days++; if (x[a] > x[b]) wins++; else if (x[a] < x[b]) losses++; else ties++; }
  return { days, wins, losses, ties, p: signTest ? signTest(wins, losses) : null };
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
