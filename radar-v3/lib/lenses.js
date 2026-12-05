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
// The second check the same evening (Google Trends, TikTok Creative Center, Amazon's Product Opportunity Explorer,
// Particl, Trend Hunter, Treendly, Stylumia, Similarweb, EDITED) added one lens the radar can read for free from its
// own memory: the white space. Amazon's explorer counts the selling partners and launches in a niche, Jungle Scout
// sets units against sellers, Trend Hunter scores a trend's "white space": each asks how crowded the market already
// is. The radar measured that every morning (its saturation check by item, its window clock by phrase), so before
// the council spends a reading on a name it asks the radar's own memory first: a name the radar measured saturated or
// buzzing within `memDays` is skipped (it would read the same today), and a name it measured with little
// competition gets the `open` vote before today's reading, which then replaces it. The radar's memory covered only
// 3 of the council's 60 names on 5.12's practice sheet, so the hunter also remembers every name its race read
// (`rememberReads`, the hunter's encrypted state): from the next morning on, the council skips those too.
// Every one of them publishes an accuracy it measured itself (Heuritech 92%, WGSN 94%, Glimpse 95% and 87%, Black
// Swan 89–90%, Pinterest 80%, Spate 72%), none with a public, graded record per input. The check found no product-
// trend tool that lets each lens forecast apart, grades each lens in public, and lets only the sealed record set
// the weights.
// So here every lens votes on every name (1, 0, or null when it could not read), the council orders names by the
// fusion (the pace times every voting lens's lift; until 5.12 evening, before its first sheet, the summed votes), the radar's own gate keeps only the early ones, and each lens's weight is its graded lift on the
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
  memDays: 7, // the radar's own market reading of a name counts as memory for this many days
  memMax: 4000, // the hunter's own memory keeps at most this many names
  line: 2000, // = SATURATION.maxSimilar, the radar's saturation line (a test keeps them equal)
  sellersDays: 7, // stores first listing it unsold, or new web shops named for it, this week
  ready: 10, // graded picks with AND without a lens's vote before its weight moves from 1
  maxWeight: 3,
});

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const addDays = (d, n) => new Date(Date.parse(`${d}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

/**
 * The hunter's own market memory: every name any side of the race read this morning, its market as read (SATURATED,
 * BUZZ or UNKNOWN with its similar listings; an unread market is never remembered), kept `memDays` days, at most
 * `memMax` names (the oldest leave first). Kept in the hunter's encrypted state only; the log prints counts.
 */
export function rememberReads(memory = {}, reads = {}, today, { lens = LENS } = {}) {
  if (!DAY.test(String(today || ""))) return { ...(memory || {}) };
  const from = addDays(today, -lens.memDays);
  const out = {};
  for (const [k, v] of Object.entries(memory || {})) if (DAY.test(String(v?.d || "")) && v.d >= from && v.d <= today) out[k] = v;
  for (const [k, m] of Object.entries(reads || {})) {
    const key = keyOf(String(k || ""));
    if (!key || !m || !["SATURATED", "BUZZ", "UNKNOWN"].includes(m.reason)) continue;
    out[key] = { d: today, reason: m.reason, ...(Number.isFinite(m.similar) ? { similar: Math.round(m.similar) } : {}) };
  }
  const keys = Object.keys(out);
  if (keys.length > lens.memMax) for (const k of keys.sort((a, b) => (out[a].d < out[b].d ? -1 : out[a].d > out[b].d ? 1 : a < b ? -1 : 1)).slice(0, keys.length - lens.memMax)) delete out[k];
  return out;
}

/** What the local lenses need from the radar's own state, read only: the pace line, creators' names, sellers' names. */
export function lensContext(state = {}, today, { paces = [], doorKeys = [], memory = {}, lens = LENS } = {}) {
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
  // 🧠 The white space from memory: the radar's own market readings (saturation.json by item, the window clock's
  // phrase counts by name), read only, the newest within `memDays`. Unread stays unread.
  const byId = new Map();
  const byKey = new Map();
  if (DAY.test(String(today || ""))) {
    const from = addDays(today, -lens.memDays);
    for (const [id, v] of Object.entries(state.saturation || {})) {
      const d = String(v?.d || "");
      if (!DAY.test(d) || d < from || d > today) continue;
      const similar = Number.isFinite(v?.similar) ? v.similar : null;
      const notEarly = v?.reason === "SATURATED" || v?.reason === "BUZZ" || (similar !== null && similar > lens.line);
      if (similar === null && !notEarly) continue;
      byId.set(String(id), { d, similar, notEarly, why: notEarly ? String(v?.reason || "SATURATED") : null });
    }
    for (const [k, v] of Object.entries(state.window?.hist || {})) {
      if (!/^p:/.test(k) || !Array.isArray(v?.r)) continue;
      const last = v.r.filter((x) => Array.isArray(x) && DAY.test(String(x[0])) && x[0] >= from && x[0] <= today && Number.isFinite(x[1])).sort((a, b) => (a[0] < b[0] ? -1 : 1)).pop();
      if (!last) continue;
      const key = keyOf(k.slice(2).split("+").join(" "));
      if (!key) continue;
      const was = byKey.get(key);
      if (!was || last[0] > was.d) byKey.set(key, { d: last[0], similar: last[1], notEarly: last[1] > lens.line, why: last[1] > lens.line ? "SATURATED" : null });
    }
    // The hunter's own readings of earlier mornings (never today's: a morning reads what it reads).
    for (const [k, v] of Object.entries(memory || {})) {
      const d = String(v?.d || "");
      if (!DAY.test(d) || d < from || d >= today) continue;
      const similar = Number.isFinite(v?.similar) ? v.similar : null;
      const notEarly = v.reason === "SATURATED" || v.reason === "BUZZ";
      const was = byKey.get(k);
      if (!was || d > was.d) byKey.set(k, { d, similar, notEarly, why: notEarly ? v.reason : null });
    }
  }
  return { cut, creators, sellers, memory: { byId, byKey } };
}

/** The radar's own newest market reading of a row (by its item, then by its name), or null. */
export function memoryOf(row = {}, ctx = {}) {
  return ctx.memory?.byId?.get(String(row.id ?? "")) || (row.key ? ctx.memory?.byKey?.get(row.key) : null) || null;
}

/** The four lenses read from the radar's own state (no network), and `open` from memory when the radar read it. */
export function localVotes(row = {}, ctx = {}, { lens = LENS } = {}) {
  const pace = Number(row.pace);
  const mem = memoryOf(row, ctx);
  return {
    momentum: Number.isFinite(pace) && Number.isFinite(ctx.cut) ? (pace > 0 && pace >= ctx.cut ? 1 : 0) : null,
    microtest: Number.isFinite(pace) ? (row.isNew && pace > 0 && Number(row.pace3) > 0 ? 1 : 0) : null,
    creators: row.key ? (ctx.creators?.has(row.key) ? 1 : 0) : null,
    sellers: row.key ? (ctx.sellers?.has(row.key) ? 1 : 0) : null,
    ...(mem ? { open: mem.notEarly ? 0 : Number.isFinite(mem.similar) ? (mem.similar <= lens.openSimilar ? 1 : 0) : null } : {}),
  };
}

/** The two lenses read on the day's network reading of the name (unread = null, never a 0); today's reading replaces memory. */
export function netVotes(g = {}, { lens = LENS } = {}) {
  const sim = g?.market && Number.isFinite(g.market.similar) ? g.market.similar : null;
  const s = Number.isFinite(g?.searched) ? g.searched : null;
  return { open: sim === null ? null : sim <= lens.openSimilar ? 1 : 0, firstSigns: s === null ? null : s >= 1 && s <= lens.firstSignsMax ? 1 : 0 };
}

/**
 * 🔗 The fusion (the council's order from 5.12 evening, before its first sheet): the name's weekly pace multiplied by
 * the weight (graded lift) of every lens that voted for it — the strongest signal first, each other giant's lens
 * adjusting it by its own record. The giants lab (giantsLab.js, probe run 47565028848, the radar's real history,
 * the later half): among early names at 3 days the summed votes hit 57.1% against the simple ranking's 71.4%, the
 * fusion 71.4%; on the whole pool at 7 days the fusion 54% against 49% (2 mornings won, 0 lost, 3 tied; a look back,
 * never a proof). A pace at or under zero stays as it is.
 */
export function fusionScore(votes = {}, weights = {}, pace = 0) {
  if (!Number.isFinite(pace)) return Number.NEGATIVE_INFINITY;
  if (pace <= 0) return pace;
  let m = 1;
  for (const l of LENSES) if (votes?.[l.id] === 1) m *= Number.isFinite(weights?.[l.id]) ? weights[l.id] : 1;
  return pace * m;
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
