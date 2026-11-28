// 📈 The early score and the cross-market gap (layer 1, "Global Velocity & Cross-Market Gap Score").
// Everything an entity is scored on is measured, dated and read from V1's state (read only) or V2's
// own world readings, always as of the day being scored (a past day never sees a later reading):
//   velocity  the 30-day orders of the entity's members seen in both readings (a base 3–14 days
//             older, closest to a week; V1's itemMomentum rule), the weekly pace, and the growth at the
//             low end of a one-sided 95% Poisson bound (growthOverDays: counting noise, never a forecast);
//   turn      the pace of the last few days against the days before (acceleration, log-weekly);
//   size      the orders together; sellers: distinct stores among the members; age since first read;
//   supply    the matching listings for the entity's own most specific name (V1's window / saturation
//             readings), null when not read;
//   world     Google's suggestions completing the phrase, country by country (V1's world gap and V2's
//             own readings): searched / measured, the countries, and the radar's states.
// The score is a logistic combination of these with versioned weights (calibrate.js). Before any
// calibration the weights are a PRIOR written below (V1's principle: growth beyond the noise, while
// small, new, with few sellers and the world quiet), labelled as such everywhere.
// Hard filters (never scored as early): saturated listings, a world already KNOWN, a pace turning
// down, under minOrders or over maxOrders, a holiday listing.
import { V2, addDays, daysBetween, isDay } from "./config.js";
import { growthOverDays, isSeasonal } from "../../src/lib/growth/freshRisers.js";
import { HOT } from "../../src/lib/growth/radarOpportunity.js";

export const FEATURES = Object.freeze(["low", "z", "pace", "acc", "accNone", "size", "sellers", "age", "sat", "satNone", "spread", "worldNone"]);

// The prior (before any graded outcome): stated once, versioned, replaced only by calibrate.js.
export const PRIOR = Object.freeze({
  version: "prior-1",
  bias: -1,
  w: Object.freeze({ low: 1.5, z: 0.6, pace: 0.3, acc: 0.4, accNone: 0, size: -0.4, sellers: -0.2, age: -0.3, sat: -1, satNone: 0, spread: -2, worldNone: 0 }),
});

const clip = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
const r3 = (x) => Math.round(x * 1000) / 1000;

/** The latest reading on or before `d` (and not older than `fresh` days), else null. */
export function readingAt(series, d, { fresh = 2 } = {}) {
  if (!Array.isArray(series)) return null;
  let best = null;
  for (const r of series) {
    if (!Array.isArray(r) || !isDay(r[0]) || !Number.isFinite(r[1]) || r[0] > d) continue;
    if (!best || r[0] > best[0]) best = r;
  }
  return best && daysBetween(best[0], d) <= fresh ? best : null;
}

/** The base of a reading: 3–14 days older, closest to a week, never across a ×maxJump listing change. */
export function baseOf(series, now, { rules = HOT } = {}) {
  if (!now) return null;
  const cands = (series || []).filter((r) => Array.isArray(r) && isDay(r[0]) && Number.isFinite(r[1]) && r[1] > 0 && r[0] < now[0])
    .map((r) => [r, daysBetween(r[0], now[0])]).filter(([, g]) => g >= rules.minSpanDays && g <= rules.maxSpanDays)
    .sort((a, b) => Math.abs(a[1] - 7) - Math.abs(b[1] - 7) || (a[0][0] < b[0][0] ? 1 : -1));
  const hit = cands.find(([r]) => now[1] / r[1] <= rules.maxJump);
  return hit ? hit[0] : null;
}

/** A reading 2–5 days before `r` (the middle point of the turn), else null. */
function midOf(series, r) {
  if (!r) return null;
  const cands = (series || []).filter((x) => Array.isArray(x) && isDay(x[0]) && Number.isFinite(x[1]) && x[1] > 0 && x[0] < r[0])
    .map((x) => [x, daysBetween(x[0], r[0])]).filter(([, g]) => g >= 2 && g <= 5).sort((a, b) => Math.abs(a[1] - 3) - Math.abs(b[1] - 3));
  return cands[0]?.[0] || null;
}

/** The entity's measured facts on day `d` from its members' series (items.json). Null when nothing was read. */
export function velocityAt(members = [], items = {}, d) {
  let orders = 0; let read = 0;
  let before = 0; let after = 0; let spanW = 0; let both = 0;
  let tNow = 0; let tMid = 0; let tOld = 0; let sA = 0; let sB = 0; let turned = 0;
  let first = null;
  for (const id of members) {
    const s = items?.[id];
    if (!Array.isArray(s) || !s.length) continue;
    for (const r of s) if (Array.isArray(r) && isDay(r[0]) && r[0] <= d && (!first || r[0] < first)) first = r[0];
    const now = readingAt(s, d);
    if (!now) continue;
    read++;
    orders += now[1];
    const base = baseOf(s, now);
    if (base) { before += base[1]; after += now[1]; spanW += daysBetween(base[0], now[0]) * base[1]; both++; }
    const mid = midOf(s, now);
    const old = mid ? midOf(s, mid) : null;
    if (mid && old && now[1] > 0) { tNow += now[1]; tMid += mid[1]; tOld += old[1]; sA += daysBetween(mid[0], now[0]); sB += daysBetween(old[0], mid[0]); turned++; }
  }
  if (!read) return null;
  const span = both && before > 0 ? Math.max(1, Math.round(spanW / before)) : null;
  const g = span ? growthOverDays({ before, after, days: span }) : null;
  const pace = span && before > 0 && after > 0 ? Math.round((Math.pow(after / before, 7 / span) - 1) * 1000) / 10 : null;
  const acc = turned && tMid > 0 && tOld > 0 ? r3(Math.log(tNow / tMid) * (7 / (sA / turned)) - Math.log(tMid / tOld) * (7 / (sB / turned))) : null;
  return { orders, read, both, before: both ? before : null, after: both ? after : null, span, pace, low: g?.lowWeekPct ?? null, z: g?.z ?? null, p: g?.p ?? null, acc, first };
}

/** The listings for the entity's names, as V1 read them on or before `d` (window.json; saturation.json). */
export function supplyAt(phrases = [], members = [], { windowHist = {}, saturation = {} } = {}, d) {
  let best = null;
  for (const p of phrases) {
    const key = `p:${String(p).toLowerCase().split(/\s+/).filter(Boolean).join("+")}`;
    const r = (windowHist?.[key]?.r || []).filter((x) => Array.isArray(x) && isDay(x[0]) && x[0] <= d && Number.isFinite(x[1])).sort((a, b) => (a[0] < b[0] ? 1 : -1))[0];
    if (r && (!best || r[0] > best.d)) best = { d: r[0], n: r[1], via: "window" };
  }
  for (const m of members) {
    const c = saturation?.[m];
    if (c && isDay(c.d) && c.d <= d && Number.isFinite(c.similar) && (!best || c.d > best.d)) best = { d: c.d, n: c.similar, via: "saturation" };
  }
  return best && daysBetween(best.d, d) <= 7 ? best : null;
}

/** The world on or before `d` for the entity's names: the freshest of V1's and V2's readings (≤ 7 days). */
export function worldAt(phrases = [], { v1Gap = {}, v2World = {} } = {}, d) {
  let best = null;
  for (const p of phrases) {
    const k = String(p).toLowerCase().trim();
    const v1 = v1Gap?.phrases?.[k];
    if (v1 && isDay(v1.d) && v1.d <= d && (!best || v1.d > best.d)) best = { d: v1.d, state: v1.state, searched: v1.searched, measured: v1.measured, where: v1.where || [], phrase: k, via: "v1" };
    for (const r of Array.isArray(v2World?.[k]) ? v2World[k] : []) {
      if (r && isDay(r.d) && r.d <= d && (!best || r.d > best.d)) best = { d: r.d, state: r.s, searched: r.k, measured: r.m, where: r.w || [], phrase: k, via: "v2" };
    }
  }
  return best && daysBetween(best.d, d) <= 7 ? best : null;
}

/** The feature vector (FEATURES order) of an entity's facts. */
export function featureVector(f) {
  const v = f.vel;
  return [
    clip((v.low ?? 0) / 100, -1, 3),
    clip((v.z ?? 0) / 5, -1, 2),
    clip((v.pace ?? 0) / 100, -1, 5),
    v.acc === null ? 0 : clip(v.acc, -1, 1),
    v.acc === null ? 1 : 0,
    Math.log10(v.orders + 1) / 4,
    Math.log2(1 + (f.sellers || 1)) / 4,
    Math.min(30, Math.max(0, f.age ?? 0)) / 30,
    f.supply ? Math.log10(f.supply.n + 1) / 3.3 : 0,
    f.supply ? 0 : 1,
    f.world && f.world.measured ? f.world.searched / f.world.measured : 0,
    f.world && f.world.measured ? 0 : 1,
  ];
}

export function scoreOf(x, weights = PRIOR) {
  let s = weights.bias || 0;
  FEATURES.forEach((k, i) => { s += (weights.w?.[k] || 0) * x[i]; });
  return 1 / (1 + Math.exp(-s));
}

/** Why an entity is not early on `d` (null = it passes): the hard filters, in this order. */
export function keptOut(f, { rules = V2 } = {}) {
  const v = f.vel;
  if (!v || v.orders < rules.minOrders) return "small";
  if (v.orders > rules.maxOrders) return "big";
  if (v.low === null) return "unmeasured";
  if (f.seasonal) return "seasonal";
  if (f.supply && f.supply.n > rules.satLine) return "saturated";
  if (f.world?.state === "KNOWN") return "world_known";
  if (v.acc !== null && v.acc < 0 && (v.pace ?? 0) <= 0) return "fading";
  if (v.low <= 0) return "noise";
  return null;
}

/** The window an entity stands in on `d` (for the arrival claims and the market gap). */
export function windowOf(f) {
  const w = f.world;
  if (!w || !w.measured) return "UNMEASURED";
  if (w.state === "KNOWN") return "KNOWN";
  if (w.state === "SPREADING") return "SPREADING";
  if (w.state === "FIRST_SIGNS") return "ARBITRAGE"; // searched in one or two countries, quiet in the rest
  if (w.state === "WORLD_QUIET") return "EARLY";
  return "UNMEASURED";
}

/**
 * Every entity's facts and scores on day `d`. `ctx`: { items, pool, phrasesOf(ent) → [phrases],
 * windowHist, saturation, v1Gap, v2World, weights }.
 */
export function scoreEntities(registry = {}, d, ctx = {}) {
  const out = [];
  const weights = ctx.weights || PRIOR;
  for (const ent of Object.values(registry.entities || {})) {
    const members = (ent.members || []).map(String);
    const vel = velocityAt(members, ctx.items || {}, d);
    if (!vel) continue;
    const phrases = ctx.phrasesOf ? ctx.phrasesOf(ent) : (ent.phrase ? [ent.phrase] : []);
    const shops = new Set(members.map((m) => ctx.pool?.[m]?.shop || `m${m}`));
    const founderTitle = ctx.pool?.[ent.founder]?.title || "";
    const f = {
      id: ent.id,
      category: ent.category || "",
      vel,
      sellers: shops.size,
      age: vel.first ? daysBetween(vel.first, d) : null,
      seasonal: isSeasonal(founderTitle),
      supply: supplyAt(phrases, members, ctx, d),
      world: worldAt(phrases, ctx, d),
      phrase: phrases[0] || null,
    };
    f.why = keptOut(f);
    f.window = windowOf(f);
    f.x = featureVector(f);
    f.score = r3(scoreOf(f.x, weights));
    // The basket a growth claim is graded on: the members read today, the biggest first (≤ 8).
    f.basket = members.filter((m) => readingAt(ctx.items?.[m], d)).sort((a, b) => (readingAt(ctx.items[b], d)[1] - readingAt(ctx.items[a], d)[1]) || (a < b ? -1 : 1)).slice(0, 8);
    out.push(f);
  }
  return out;
}

/** The market gap of one entity: the countries already searching it (sources) and the measured quiet ones (targets). */
export function marketGap(f) {
  const w = f.world;
  if (!w || !w.measured) return null;
  return { d: w.d, sources: [...(w.where || [])].sort(), quiet: w.measured - w.searched, measured: w.measured, window: windowOf(f) };
}

/** The base of every growth claim: the basket's orders on `d`. */
export function basketOrders(basket = [], items = {}, d) {
  let n = 0;
  for (const m of basket) { const r = readingAt(items?.[m], d); if (r) n += r[1]; }
  return n;
}

export const dueOf = (d, h) => addDays(d, h);
