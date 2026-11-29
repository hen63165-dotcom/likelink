// 🛡️ The auditor ("the devil's advocate", the owner, 28.11): before V2 seals a pick, a second,
// independent check tries to knock it down. The early score is the case FOR (velocity, the window
// before the world); the audit is the case AGAINST, from the same measured facts only:
//   hard — the pick is never sealed:
//     regulated   the store title names a kind that import or shipping rules restrict (lithium cells,
//                 cosmetics and skin products, supplements, medical devices, lasers, drones, blades,
//                 small magnets, contact lenses…): a word list on the title, not legal advice;
//     spike       one jump between two readings carries most of the growth and the rest is flat: an
//                 outside push (an ad, a feature, a listing change), not demand spreading;
//   soft — the pick stays, its score is discounted:
//     promo       the store price was cut by promoCut% or more inside the growth window (V1's daily
//                 price ledger): part of the growth may be the sale, not the product;
//     one_listing one listing of the product carries most of its growth;
//     one_seller  a single seller sells it (fragile supply).
// The shape of the growth (`shape`) is said in measured terms: compounding (rising every interval,
// no single jump dominant: the pattern of demand spreading buyer to buyer), shock (one jump), or
// mixed. An approximation from 30-day order counts read once a day — never a model of who bought.
// Pure.
import { addDays, daysBetween, isDay } from "./config.js";
import { readingAt } from "./score.js";

export const AUDIT = Object.freeze({
  spikeShare: 0.7, // one interval's share of the window's growth that reads as a push
  windowDays: 10,
  promoCut: 15, // % price cut inside the growth window
  oneListingShare: 0.8,
  factor: Object.freeze({ promo: 0.7, one_listing: 0.85, one_seller: 0.9 }),
});

// Kinds restricted in import or shipping (Israel's customs and standards, carriers' dangerous-goods
// rules, health registration). A rule list on the English store title; the pick is left out, never
// called illegal.
export const REGULATED = /\b(lithium|li-?ion|li-?po|18650|21700|power ?bank|battery pack|serum|face cream|skin ?care|cosmetics?|whitening|perfume|fragrance|essential oils?|supplements?|vitamins?|capsules|collagen|thermometer|blood pressure|glucose|medical|hearing aid|contact lens(es)?|laser|drones?|fpv|knife|knives|blade|dagger|machete|neodymium|magnetic balls|magnet balls|pesticide|e-?liquid|nicotine)\b/i;

/** The interval log-growths of a series over the last `days` up to `d` (readings > 0 only). */
function intervals(series, d, days) {
  const from = addDays(d, -days);
  const rs = (Array.isArray(series) ? series : []).filter((r) => Array.isArray(r) && isDay(r[0]) && r[0] >= from && r[0] <= d && r[1] > 0).sort((a, b) => (a[0] < b[0] ? -1 : 1));
  const out = [];
  for (let i = 1; i < rs.length; i++) out.push(Math.log(rs[i][1] / rs[i - 1][1]));
  return out;
}

/** The growth's shape on `d` from the basket's biggest listing: compounding, shock, mixed, or null. */
export function shapeOf(basket = [], items = {}, d, { rules = AUDIT } = {}) {
  const lead = basket[0];
  const iv = intervals(items?.[lead], d, rules.windowDays);
  if (iv.length < 3) return null;
  const up = iv.filter((x) => x > 0);
  const total = up.reduce((s, x) => s + x, 0);
  if (!(total > 0)) return { shape: "flat", top: null, rising: 0, of: iv.length };
  const top = Math.max(...up) / total;
  let run = 0; let best = 0;
  for (const x of iv) { run = x > 0 ? run + 1 : 0; best = Math.max(best, run); }
  const shape = top >= rules.spikeShare ? "shock" : best >= 3 ? "compounding" : "mixed";
  return { shape, top: Math.round(top * 100) / 100, rising: best, of: iv.length };
}

/** The basket's median store price on a day (V1's price ledger), within 2 days before it. */
function priceAt(basket, prices, d) {
  const ps = [];
  for (const m of basket) {
    const r = (Array.isArray(prices?.[m]) ? prices[m] : []).filter((x) => Array.isArray(x) && isDay(x[0]) && x[0] <= d && daysBetween(x[0], d) <= 2 && x[1] > 0).sort((a, b) => (a[0] < b[0] ? 1 : -1))[0];
    if (r) ps.push(r[1]);
  }
  if (!ps.length) return null;
  ps.sort((a, b) => a - b);
  return ps[Math.floor(ps.length / 2)];
}

/** The case against one scored entity on `d`. `ctx`: { items, pool, prices }. */
export function auditOf(f, ctx = {}, d, { rules = AUDIT } = {}) {
  const hard = []; const soft = [];
  const titles = (f.basket.length ? f.basket : []).map((m) => ctx.pool?.[m]?.title || "").join(" ");
  if (REGULATED.test(titles)) hard.push("regulated");
  const shape = shapeOf(f.basket, ctx.items || {}, d, { rules });
  if (shape?.shape === "shock") hard.push("spike");
  // The price inside the growth window (base day → today).
  const baseDay = f.vel?.span ? addDays(d, -f.vel.span) : null;
  if (baseDay && ctx.prices) {
    const before = priceAt(f.basket, ctx.prices, baseDay);
    const now = priceAt(f.basket, ctx.prices, d);
    if (before && now && (1 - now / before) * 100 >= rules.promoCut) soft.push("promo");
  }
  // Who carries the growth.
  if (f.basket.length >= 2) {
    const g = f.basket.map((m) => { const s = ctx.items?.[m]; const now = readingAt(s, d); const base = now ? (s || []).filter((r) => r[0] <= baseDay && r[1] > 0).sort((a, b) => (a[0] < b[0] ? 1 : -1))[0] : null; return now && base ? Math.max(0, now[1] - base[1]) : 0; });
    const sum = g.reduce((s, x) => s + x, 0);
    if (sum > 0 && Math.max(...g) / sum >= rules.oneListingShare) soft.push("one_listing");
  }
  if ((f.sellers || 1) <= 1) soft.push("one_seller");
  const factor = soft.reduce((p, k) => p * (rules.factor[k] ?? 1), 1);
  return { pass: hard.length === 0, hard, soft, factor: Math.round(factor * 1000) / 1000, shape: shape?.shape || null };
}
