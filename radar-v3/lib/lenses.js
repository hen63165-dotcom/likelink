// 🔭 The lens council: every giant's way of finding a product, as one vote each, weighted only by the sealed record
// (the owner, 5.12: "first check worldwide how all the biggest giants work, then unite them, think a breakthrough
// into one method that combines them all, that nobody thought of, put it in the radar").
//
// What the check that day found (docs/research/giants-lens-council.md, sources there): each giant reads one or two
// lenses and weighs them by hand, out of sight —
//   • sales velocity: Amazon's Movers & Shakers (the biggest gain in sales rank over 24 hours), FastMoss and
//     Kalodata (modelled TikTok Shop sales);
//   • the small test that sells: Shein (100–200 units of a design, more only for what sells), Zara (small batches,
//     scaled on store data);
//   • creators and talk before search: Black Swan (social conversations on an adoption curve), Spate (TikTok posts
//     above 50 make a Google trend more likely);
//   • sellers betting: Temu's next-gen manufacturing and Alibaba's Tmall Innovation Center (makers guided by demand);
//   • demand against competition: Jungle Scout (units sold against sellers, reviews and listing quality);
//   • the first panel to adopt: Heuritech (edgy → trendy → mainstream panels), Google Trends and its readers;
//   • ads that keep running: Minea, PiPiADS (not read here: Meta's Ad Library needs the owner's own token);
//   • and the weighting itself: WGSN tunes its inputs by their correlation and lag with the market, by hand; the
//     Good Judgment Project weighted its forecasters by their scored record.
// Every one of them publishes an accuracy it measured itself (Heuritech 92%, WGSN 94%, Glimpse 95% and 87%, Black
// Swan 89–90%, Pinterest 80%, Spate 72%), none with a public, graded record per input. The check found no product-
// trend tool that lets each lens forecast apart, grades each lens in public, and lets only the sealed record set
// the weights.
// So here every lens votes on every name (1, 0, or null when it could not read), the council orders names by the
// weighted votes, the radar's own gate keeps only the early ones, and each lens's weight is its graded lift on the
// race's own picks (graded before the morning; 1 until it has enough grades with and without its vote).
// Pure: no network, no file. It imports the radar's pure naming helper read only.
import { keyOf } from "../../src/lib/growth/beforeNoise.js";

export const LENSES = Object.freeze([
  Object.freeze({ id: "momentum", local: true, mirrors: "Amazon Movers & Shakers, FastMoss, Kalodata: sales velocity" }),
  Object.freeze({ id: "microtest", local: true, mirrors: "Shein, Zara: a new listing whose first small sales keep coming" }),
  Object.freeze({ id: "creators", local: true, mirrors: "Black Swan, Spate: creators showing it before search" }),
  Object.freeze({ id: "sellers", local: true, mirrors: "Temu, Alibaba TMIC: stores and new shops betting on it" }),
  Object.freeze({ id: "open", local: false, mirrors: "Jungle Scout, Amazon Opportunity Explorer: demand against competition" }),
  Object.freeze({ id: "firstSigns", local: false, mirrors: "Heuritech's first panel, Google Trends: the first countries searching it" }),
]);
export const UNREAD_LENSES = Object.freeze([
  Object.freeze({ id: "ads", mirrors: "Minea, PiPiADS: ads that keep running", why: "Meta's Ad Library needs the owner's own token" }),
]);

export const LENS = Object.freeze({
  momentumTop: 0.1, // the fastest tenth of the pool's weekly paces
  openSimilar: 500, // at most this many similar listings: little competition (the gate itself allows 2,000)
  firstSignsMax: 2, // searched in 1 or 2 of the 13 countries: the first panel adopting it
  creatorsDays: 14, // a creator showed it in the last two weeks
  sellersDays: 7, // stores first listing it unsold, or new web shops named for it, this week
  ready: 10, // graded picks with AND without a lens's vote before its weight moves from 1
  maxWeight: 3,
});

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const addDays = (d, n) => new Date(Date.parse(`${d}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

/** What the local lenses need from the radar's own state, read only: the pace line, creators' names, sellers' names. */
export function lensContext(state = {}, today, { paces = [], doorKeys = [], lens = LENS } = {}) {
  const sorted = (Array.isArray(paces) ? paces : []).filter(Number.isFinite).sort((a, b) => b - a);
  const cut = sorted.length ? sorted[Math.max(0, Math.ceil(sorted.length * lens.momentumTop) - 1)] : Infinity;
  const creators = new Set((Array.isArray(doorKeys) ? doorKeys : []).filter(Boolean));
  if (DAY.test(String(today || ""))) {
    const from = addDays(today, -lens.creatorsDays);
    for (const [phrase, days] of Object.entries(state.hauls || {})) {
      const k = keyOf(phrase);
      if (k && Object.entries(days || {}).some(([d, ch]) => d > from && d <= today && Array.isArray(ch) && ch.length)) creators.add(k);
    }
  }
  const sellers = new Set();
  if (DAY.test(String(today || ""))) {
    const from = addDays(today, -lens.sellersDays);
    for (const [k, per] of Object.entries(state.noise?.sig || {})) {
      if (["prelaunch", "shops"].some((door) => per?.[door]?.last > from && per[door].last <= today)) sellers.add(k);
    }
  }
  return { cut, creators, sellers };
}

/** The four lenses read from the radar's own state (no network). */
export function localVotes(row = {}, ctx = {}) {
  const pace = Number(row.pace);
  return {
    momentum: Number.isFinite(pace) && Number.isFinite(ctx.cut) ? (pace > 0 && pace >= ctx.cut ? 1 : 0) : null,
    microtest: Number.isFinite(pace) ? (row.isNew && pace > 0 && Number(row.pace3) > 0 ? 1 : 0) : null,
    creators: row.key ? (ctx.creators?.has(row.key) ? 1 : 0) : null,
    sellers: row.key ? (ctx.sellers?.has(row.key) ? 1 : 0) : null,
  };
}

/** The two lenses read on the day's network reading of the name (unread = null, never a 0). */
export function netVotes(g = {}, { lens = LENS } = {}) {
  const sim = g?.market && Number.isFinite(g.market.similar) ? g.market.similar : null;
  const s = Number.isFinite(g?.searched) ? g.searched : null;
  return { open: sim === null ? null : sim <= lens.openSimilar ? 1 : 0, firstSigns: s === null ? null : s >= 1 && s <= lens.firstSignsMax ? 1 : 0 };
}

/** The council's score of a name: the weights of the lenses that voted for it. */
export function lensScore(votes = {}, weights = {}) {
  let s = 0;
  for (const l of LENSES) if (votes?.[l.id] === 1) s += Number.isFinite(weights?.[l.id]) ? weights[l.id] : 1;
  return Math.round(s * 1000) / 1000;
}

/**
 * Each lens's weight from its record: the hit share of the graded picks it voted for against those it voted
 * against (Beta-smoothed), 1 until it has `ready` grades on both sides, never below 0 or above `maxWeight`.
 * record: { [lens]: { with: { n, hits }, without: { n, hits } } }.
 */
export function lensWeights(record = {}, { lens = LENS } = {}) {
  const out = {};
  for (const l of LENSES) {
    const r = record?.[l.id];
    const w = r?.with, wo = r?.without;
    if (!w || !wo || w.n < lens.ready || wo.n < lens.ready) { out[l.id] = 1; continue; }
    const lift = ((w.hits + 1) / (w.n + 2)) / ((wo.hits + 1) / (wo.n + 2));
    out[l.id] = Math.round(Math.min(lens.maxWeight, Math.max(0, lift)) * 1000) / 1000;
  }
  return out;
}

/** The log's lines for the lenses: counts only. */
export function lensLines(record = {}, weights = {}, { h = 7 } = {}) {
  const parts = LENSES.map((l) => {
    const r = record?.[l.id] || { with: { n: 0, hits: 0 }, without: { n: 0, hits: 0 } };
    return `${l.id} ${r.with.hits}/${r.with.n} with, ${r.without.hits}/${r.without.n} without, weight ${weights?.[l.id] ?? 1}`;
  });
  return [`race lenses at ${h} days (graded picks of every side): ${parts.join(" · ")} · unread: ${UNREAD_LENSES.map((u) => `${u.id} (${u.why})`).join(", ")}`];
}
