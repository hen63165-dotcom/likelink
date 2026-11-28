// ⏱️ The lead–lag matrix (the owner, 28.11: "for every category and market, the exact days between the
// first signal and the demand in the target market"). Learned only from what V2 observed: every graded
// arrival claim knows the countries that searched its phrase when it was sealed (the sources) and the
// first day each other country started (predict.js arrivalsByMarket). Per shop area and target
// country: the median days from the seal to that country's first search, from at least `min` cases.
// Empty until such arrivals are seen; it is never filled from a guess. Kept in V2's encrypted state.
// Pure.
import { daysBetween, isDay } from "./config.js";

export const LEADLAG = Object.freeze({ min: 3, keep: 400 });

/** Adds the arrivals of newly graded arrival claims to the observed lags ({ area: { cc: [days] } }). */
export function addLags(lags = {}, graded = [], areaOf = () => "", { rules = LEADLAG } = {}) {
  const out = JSON.parse(JSON.stringify(lags && typeof lags === "object" ? lags : {}));
  for (const p of graded) {
    if (p.kind !== "a" || !p.markets || !isDay(p.d)) continue;
    const area = String(areaOf(p.e) || "");
    for (const [cc, day] of Object.entries(p.markets)) {
      if (!isDay(day) || !/^[a-z]{2}$/.test(cc)) continue;
      const lag = daysBetween(p.d, day);
      if (!(lag >= 0)) continue;
      const cell = ((out[area] ||= {})[cc] ||= []);
      cell.push(lag);
      if (cell.length > rules.keep) cell.splice(0, cell.length - rules.keep);
    }
  }
  return out;
}

/** The matrix: per area and country, the median lag and its count, only cells with `min` cases. */
export function lagMatrix(lags = {}, { rules = LEADLAG } = {}) {
  const out = {};
  for (const [area, byCc] of Object.entries(lags || {})) {
    for (const [cc, xs] of Object.entries(byCc || {})) {
      const s = (xs || []).filter(Number.isFinite).sort((a, b) => a - b);
      if (s.length < rules.min) continue;
      const med = s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2;
      (out[area] ||= {})[cc] = { days: med, n: s.length };
    }
  }
  return out;
}
