// 🔁 The calibration loop's evidence (the owner, 29.11: "at every window that closes, which signals hit and which
// missed"). Every V2 pick keeps, in V2's encrypted state, the signals it had on its day (predict.js signalsOf). When
// its window closes (3, 7, 14 or 30 days) and it is graded, this file counts, per horizon and per signal, the hits of
// the picks that had it against the picks that did not, and names a signal as worth strengthening or weakening only
// when the difference is significant (a two-proportion test at p ≤ 0.05, at least `min` graded picks on each side).
//
// It proposes; it never changes a weight. The weights change only through the governed path that already exists:
// the walk-forward fit (calibrate.js) → the canary sealed beside V2 → promoted by its own sealed record
// (canaryDecision) or dropped. The report is sealed in v2_brain_vault (kind "signals", status "shadow") and read only
// in the command room. Never a signal's name, a count or a proposal in an answer, a page or a post. Pure.
import { V2 } from "./config.js";
import { GOLD_SIGNALS } from "./predict.js";

export const SIGNALS = Object.freeze({ min: 20, alpha: 0.05 });

// The two-sided normal tail (Abramowitz–Stegun 7.1.26), the same approximation as the governed loop's gate.
function erfc(x) {
  const t = 1 / (1 + 0.3275911 * Math.abs(x));
  const y = t * (0.254829592 + t * (-0.284496736 + t * (1.421413741 + t * (-1.453152027 + t * 1.061405429)))) * Math.exp(-x * x);
  return x >= 0 ? y : 2 - y;
}

/** The two-sided p of a difference between two hit shares (pooled two-proportion z test); null without both sides. */
export function twoProportionP(h1, n1, h2, n2) {
  if (!(n1 > 0 && n2 > 0)) return null;
  const p = (h1 + h2) / (n1 + n2);
  const se = Math.sqrt(p * (1 - p) * (1 / n1 + 1 / n2));
  if (!(se > 0)) return h1 / n1 === h2 / n2 ? 1 : 0;
  const z = (h1 / n1 - h2 / n2) / se;
  return Math.round(erfc(Math.abs(z) / Math.SQRT2) * 10000) / 10000;
}

const rate = (h, n) => (n ? Math.round((h / n) * 1000) / 10 : null);

/**
 * Per horizon, per signal: the graded V2 growth picks that had it and that did not, their hits, the difference in
 * points and its p. Only V2's own growth picks graded HIT or MISS that carry their day's signals count.
 */
export function signalLedger(graded = [], { rules = V2, names = GOLD_SIGNALS } = {}) {
  const out = {};
  for (const h of rules.horizons) {
    const rows = (Array.isArray(graded) ? graded : []).filter((p) => p?.kind === "g" && p.c === "v2" && p.h === h && (p.g?.r === "HIT" || p.g?.r === "MISS") && p.sig && typeof p.sig === "object");
    const per = {};
    for (const k of names) {
      const w = { n: 0, hits: 0 }; const wo = { n: 0, hits: 0 };
      for (const p of rows) {
        const side = p.sig[k] === true ? w : wo;
        side.n++;
        if (p.g.r === "HIT") side.hits++;
      }
      const rw = rate(w.hits, w.n); const ro = rate(wo.hits, wo.n);
      per[k] = { with: { ...w, rate: rw }, without: { ...wo, rate: ro }, lift: rw !== null && ro !== null ? Math.round((rw - ro) * 10) / 10 : null, p: twoProportionP(w.hits, w.n, wo.hits, wo.n) };
    }
    const gold = rows.filter((p) => p.gold === true);
    out[h] = { graded: rows.length, hits: rows.filter((p) => p.g.r === "HIT").length, gold: { graded: gold.length, hits: gold.filter((p) => p.g.r === "HIT").length }, signals: per };
  }
  return out;
}

/** The signals the evidence says to strengthen or weaken (significant only); the governed path decides the rest. */
export function signalProposals(ledger = {}, { min = SIGNALS.min, alpha = SIGNALS.alpha } = {}) {
  const out = [];
  for (const [h, x] of Object.entries(ledger || {})) {
    for (const [k, s] of Object.entries(x?.signals || {})) {
      if (!(s.with?.n >= min && s.without?.n >= min) || s.p === null || s.p > alpha || s.lift === null || s.lift === 0) continue;
      out.push({ h: Number(h), signal: k, direction: s.lift > 0 ? "strengthen" : "weaken", lift: s.lift, p: s.p, with: s.with, without: s.without });
    }
  }
  return out.sort((a, b) => a.p - b.p || a.h - b.h || (a.signal < b.signal ? -1 : 1));
}

/** The day's sealed report: the ledger, the proposals, and what the governed path does with them (in words). */
export function signalReport(graded = [], d, { rules = V2 } = {}) {
  const ledger = signalLedger(graded, { rules });
  return {
    d,
    ledger,
    proposals: signalProposals(ledger),
    path: "proposals feed the walk-forward fit; a fitted candidate runs as the sealed canary and is promoted only by its own record",
  };
}
