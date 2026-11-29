// 🔁 V2's walk-forward backtest (layer 6, "Automated Backtesting"): on the store's own order history
// that V1 already keeps (items.json, read only), every past day is scored with only the readings up
// to that day, picks are made exactly as the live sheet makes them (pickDay), and they are graded by
// the live rule (gradeGrowth) once their due day's reading exists. The weights of each day are the
// PRIOR or what was learned from outcomes known by that day (walk-forward calibration, never a look
// ahead). Compared on the same pool and days: V2 (prior and walk-forward), the simple ranking, chance,
// and Radar V1's own new-product calls under V2's rule.
// What it is not: the world-search and listing parts of the score have no history before V2 starts
// reading them every day, so the backtest measures the order part only; the world part is measured
// forward from V2.startDay. And the pool is today's (V1 keeps listings seen in the last 21 days), so
// listings that left it earlier are not tested (survivorship, said on every report).
import { V2, addDays, isDay } from "./config.js";
import { PRIOR, basketOrders, scoreEntities } from "./score.js";
import { gradeGrowth, gradeTrap, pickDay } from "./predict.js";
import { CALIBRATE, calibrateHorizon, fitLogistic } from "./calibrate.js";
import { auc, signTest } from "../../src/lib/growth/radarBacktest.js";

/** Every day with readings in the members' series (sorted). */
export function historyDays(registry = {}, items = {}) {
  const days = new Set();
  for (const ent of Object.values(registry.entities || {})) for (const m of ent.members || []) for (const r of items?.[m] || []) if (Array.isArray(r) && isDay(r[0])) days.add(r[0]);
  return [...days].sort();
}

/** The labelled examples of one day: every early-eligible entity's features and whether its growth claim hit. */
function examplesOf(scored, d, h, items, last, rules) {
  const ex = [];
  for (const f of scored) {
    if (f.why || !f.basket.length) continue;
    const g = gradeGrowth({ d, h, due: addDays(d, h), basket: f.basket, base: basketOrders(f.basket, items, d) }, items, last, { rules });
    if (!g || g.r === "UNREAD") continue;
    ex.push({ id: f.id, x: f.x, y: g.r === "HIT" ? 1 : 0 });
  }
  return ex;
}

/**
 * The walk-forward for one horizon. `ctx`: the same context the live run scores with (items, pool,
 * phrasesOf, …). `v1Calls`: V1's new-product calls ([{ id, at }]) for the comparison.
 */
export function walkForward(registry = {}, ctx = {}, h, { rules = V2, v1Calls = [], minDays = 7 } = {}) {
  const items = ctx.items || {};
  const days = historyDays(registry, items);
  if (days.length < minDays) return { h, days: 0, why: "not_enough_history", historyDays: days.length };
  const last = days.at(-1);
  // From the fourth day read (a base needs 3 days), to the last day whose due reading exists.
  const tested = days.filter((d) => d >= days[Math.min(days.length - 1, 3)] && addDays(d, h) <= last);
  const learned = []; // [{ d, ex }] whose outcome is known by a later day
  const daily = [];
  const scores = { prior: [], walk: [], rank: [], labels: [] };
  let weights = PRIOR;
  for (const d of tested) {
    // Walk-forward: only the days whose due date (plus grace) is on or before d may teach d.
    const known = learned.filter((x) => addDays(x.d, h + rules.grace) <= d);
    const cal = calibrateHorizon(known, h, d, weights);
    if (cal.adopt) weights = cal.weights;
    const scored = scoreEntities(registry, d, { ...ctx, weights: PRIOR });
    const walkScored = weights === PRIOR ? scored : scoreEntities(registry, d, { ...ctx, weights });
    const dayPicks = pickDay(scored, d, { rules: { ...rules, horizons: [h] }, items }).picks;
    const prior = dayPicks.filter((p) => p.kind === "g");
    const traps = dayPicks.filter((p) => p.kind === "t");
    const walk = pickDay(walkScored, d, { rules: { ...rules, horizons: [h] }, items }).picks.filter((p) => p.kind === "g" && p.c === "v2");
    const grade = (p) => gradeGrowth(p, items, last, { rules });
    const hitsOf = (list, by = grade) => { let hits = 0; let of = 0; for (const p of list) { const g = by(p); if (!g || g.r === "UNREAD") continue; of++; if (g.r === "HIT") hits++; } return { hits, of }; };
    const row = {
      d, pool: scored.length,
      prior: hitsOf(prior.filter((p) => p.c === "v2")),
      walk: hitsOf(walk),
      rank: hitsOf(prior.filter((p) => p.c === "rank")),
      random: hitsOf(prior.filter((p) => p.c === "random")),
      // Traps held (stayed under the line) against the simple ranking's own picks that stayed under it.
      trap: hitsOf(traps, (p) => gradeTrap(p, items, last, { rules })),
      weights: weights.version,
    };
    row.rankMiss = { hits: row.rank.of - row.rank.hits, of: row.rank.of };
    // V1's own new-product calls of the day, graded under V2's rule on their entity's basket.
    const v1 = (v1Calls || []).filter((c) => c.at === d && registry.of?.[String(c.id)]);
    const byE = new Map(scored.map((f) => [f.id, f]));
    row.v1 = hitsOf(v1.map((c) => byE.get(registry.of[String(c.id)].e)).filter((f) => f && f.basket.length)
      .map((f) => ({ d, h, due: addDays(d, h), basket: f.basket, base: basketOrders(f.basket, items, d) })));
    const ex = examplesOf(scored, d, h, items, last, rules);
    row.base = { hits: ex.reduce((s, e) => s + e.y, 0), of: ex.length };
    learned.push({ d, ex });
    // AUC on the same graded entities: the prior's score, the walk-forward score, the ranking's pace.
    const priorById = new Map(scored.map((f) => [f.id, f.score]));
    const walkById = new Map(walkScored.map((f) => [f.id, f.score]));
    const paceById = new Map(scored.map((f) => [f.id, f.vel.pace ?? -1e9]));
    for (const e of ex) { scores.prior.push(priorById.get(e.id)); scores.walk.push(walkById.get(e.id)); scores.rank.push(paceById.get(e.id)); scores.labels.push(e.y); }
    daily.push(row);
  }
  const sum = (c) => daily.reduce((s, r) => ({ hits: s.hits + r[c].hits, of: s.of + r[c].of }), { hits: 0, of: 0 });
  const rate = (x) => (x.of ? Math.round((x.hits / x.of) * 1000) / 10 : null);
  const duel = (c) => {
    let wins = 0; let losses = 0; let ties = 0;
    for (const r of daily) { const a = r[c].hits; const b = r.rank.hits; if (a > b) wins++; else if (a < b) losses++; else ties++; }
    return { wins, losses, ties, p: signTest(wins, losses) };
  };
  const out = {
    h, line: rules.growLine[h], days: daily.length, from: daily[0]?.d || null, to: daily.at(-1)?.d || null, history: { from: days[0], to: last, days: days.length },
    k: rules.k,
    prior: { ...sum("prior"), rate: rate(sum("prior")), auc: auc(scores.prior, scores.labels), duel: duel("prior") },
    walk: { ...sum("walk"), rate: rate(sum("walk")), auc: auc(scores.walk, scores.labels), duel: duel("walk") },
    rank: { ...sum("rank"), rate: rate(sum("rank")), auc: auc(scores.rank, scores.labels) },
    random: { ...sum("random"), rate: rate(sum("random")) },
    trap: { ...sum("trap"), rate: rate(sum("trap")) },
    rankMiss: { ...sum("rankMiss"), rate: rate(sum("rankMiss")) },
    v1: { ...sum("v1"), rate: rate(sum("v1")) },
    base: { ...sum("base"), rate: rate(sum("base")) },
    weights: weights.version,
    daily,
  };
  return out;
}

/**
 * The weights to use tomorrow, per horizon, from every outcome known today (the live weekly step):
 * calibrateHorizon on the walk-forward examples, adopted only when better on the later days.
 */
export function liveCalibration(registry = {}, ctx = {}, today, current = {}, { rules = V2 } = {}) {
  const items = ctx.items || {};
  const days = historyDays(registry, items).filter((d) => d < today);
  const out = {};
  for (const h of rules.horizons) {
    const byDay = [];
    for (const d of days) {
      if (addDays(d, h) > today) continue; // every reading up to today exists: a due day already read is graded
      const scored = scoreEntities(registry, d, { ...ctx, weights: PRIOR });
      const ex = examplesOf(scored, d, h, items, today, rules);
      if (ex.length) byDay.push({ d, ex });
    }
    out[h] = calibrateHorizon(byDay, h, today, current[h] || PRIOR);
  }
  return out;
}

export { CALIBRATE, fitLogistic };
