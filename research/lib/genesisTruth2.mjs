// 🧭 EXP-015, THE TRUTH LEDGER, SECOND PROTOCOL (21.12; an independent audit of commit 323c1353 named five gaps:
// a business bar beside the significance, cryptographic verification of the source evidence, the inference itself
// (dependence, multiple comparisons, coverage), availability probes with authorised alternatives instead of static
// blockers, and the ledger's failures feeding the existing learning code). EXP-014's protocol and file are kept as
// they were; this is a new protocol for every later read. Research only, pure: the caller passes the verification
// results and the probe results; nothing here reads a network or a file.
//
// THE PROTOCOL (research/experiments/EXP-015.json pins the hash of this block; written before it was computed on any
// real record):
//   Evidence     : a board row counts toward SUPERIORITY or INFERIOR only when (1) the day's root text hashes to its
//                  seal, (2) the root carries the radar's Ed25519 signature under the pinned public key, and (3) the
//                  row's sealed book is a line of that root. Otherwise the row is UNVERIFIED (evidence_unsigned).
//                  Said as it is: the public board gives a duel's totals, not its sheets, so the totals themselves are
//                  not recomputed here (level SIGNED_ROOT_TOTALS_NOT_RECOMPUTED); with the sheets it would be
//                  SIGNED_AND_RECOMPUTED.
//   Dependence   : the same listing is named on several mornings (EXP-010 measured x1.75 to x2.74), so picks are not
//                  independent. The decision rests on mornings (sign test); every interval uses an effective sample
//                  n / DEFF with DEFF = 3.
//   Multiplicity : every p of one read is adjusted together by Holm's method; the decision uses the adjusted p.
//   Coverage     : when one side has fewer graded picks than the other by more than COVERAGE_GAP (10%), its missing
//                  picks are counted as misses when it is the side under test (worst case); a lead must hold there too.
//   Business bar : SUPERIORITY_VERIFIED needs all of: more mornings won than lost, adjusted p <= 0.05, a hit share at
//                  least REL (1.2) times the yardstick's AND at least ABS (3) points above it, the 95% interval's
//                  lower bound above 0 (with DEFF), the same sign in the worst case, signed evidence, and at least
//                  MIN_DECIDED (10) decided mornings. INFERIOR: more lost than won with adjusted p <= 0.05 and signed
//                  evidence. PARITY_VERIFIED: n / DEFF >= 100 a side and the interval inside +-5 points. Else
//                  INCONCLUSIVE; fewer than MIN_DECIDED decided mornings: UNVERIFIED.
//   Look back    : never SUPERIORITY (EXP-014's rule, kept).
//   Availability : a capability is not "blocked" by a sentence. Each has requirements, each checked now (true / false
//                  / null = could not be checked) and alternatives, each with its own checks and a flag saying whether
//                  it is proven equivalent (none is, until shown). State: AVAILABLE (every requirement true),
//                  ALTERNATIVE_AVAILABLE (an alternative's requirements all true; named, never called equivalent),
//                  BLOCKED (the missing requirements named), UNCHECKED (a requirement could not be checked).
//   Learning     : every row becomes a record for the existing failure memory (genesisFailureMemory.failureMemory):
//                  INFERIOR = MISS, SUPERIORITY_VERIFIED = HIT, anything else = UNKNOWN (a missing measurement is not a
//                  failed prediction). Its hypotheses name the next investigation; an INFERIOR row must point at a
//                  registered experiment that studies it, else it is listed as OWED.

import { signP, STATES } from "./genesisTruth.mjs";
import { failureHypotheses } from "./genesisFailureMemory.mjs";

export const TRUTH2 = Object.freeze({ ALPHA: 0.05, MIN_DECIDED: 10, DEFF: 3, COVERAGE_GAP: 0.1, REL: 1.2, ABS: 3, PARITY_MARGIN: 5, PARITY_N: 100, MIN_RACED: 10 });

/** Holm's step-down adjustment (pure). nulls stay null. */
export function holm(ps) {
  const idx = ps.map((p, i) => [p, i]).filter(([p]) => p != null).sort((a, b) => a[0] - b[0]);
  const out = ps.map(() => null);
  let run = 0;
  idx.forEach(([p, i], k) => { run = Math.max(run, Math.min(1, p * (idx.length - k))); out[i] = run; });
  return out;
}

/** 95% interval of the hit-share difference in points, with the design effect (pure). */
export function interval(a, b, deff = TRUTH2.DEFF) {
  if (!a?.of || !b?.of) return null;
  const p1 = a.hits / a.of, p2 = b.hits / b.of;
  const se = Math.sqrt((p1 * (1 - p1)) / (a.of / deff) + (p2 * (1 - p2)) / (b.of / deff));
  return { diff: 100 * (p1 - p2), lo: 100 * (p1 - p2 - 1.96 * se), hi: 100 * (p1 - p2 + 1.96 * se), nEff: Math.min(a.of, b.of) / deff };
}

/** The side's worst case when it has fewer graded picks than the yardstick (pure). */
export function worstCase(a, b) {
  if (!a?.of || !b?.of) return { a, gap: null, applied: false };
  const gap = (b.of - a.of) / b.of;
  return gap > TRUTH2.COVERAGE_GAP ? { a: { hits: a.hits, of: b.of }, gap, applied: true } : { a, gap, applied: false };
}

/** The evidence level of a board row (pure). ev = { rootOk, sig, inRoot }. */
export function evidenceLevel(ev) {
  if (!ev) return { level: "UNSIGNED", signed: false, why: "no verification result" };
  if (ev.rootOk !== true) return { level: "UNSIGNED", signed: false, why: "the root text does not hash to its seal" };
  if (ev.sig !== "OK") return { level: "UNSIGNED", signed: false, why: `signature ${ev.sig || "missing"}` };
  if (ev.inRoot !== true) return { level: "UNSIGNED", signed: false, why: "the book is not a line of the signed root" };
  return { level: ev.recomputed === true ? "SIGNED_AND_RECOMPUTED" : "SIGNED_ROOT_TOTALS_NOT_RECOMPUTED", signed: true, why: null };
}

/** One sealed duel under the second protocol (pure). pAdj = the Holm-adjusted p of this row. */
export function duelState2({ a, b, duel, pAdj, evidence }) {
  const wins = duel?.wins ?? 0, losses = duel?.losses ?? 0, decided = wins + losses;
  const ci = interval(a, b);
  const wc = worstCase(a, b);
  const ciWorst = wc.applied ? interval(wc.a, b) : ci;
  const ev = evidenceLevel(evidence);
  const rel = a?.of && b?.of && b.hits > 0 ? a.hits / a.of / (b.hits / b.of) : null;
  const base = { decided, wins, losses, ties: duel?.ties ?? 0, p: signP(wins, losses), pAdj, interval: ci, worst: wc.applied ? ciWorst : null, coverageGap: wc.gap, rel, evidence: ev.level };
  if (decided < TRUTH2.MIN_DECIDED) return { state: "UNVERIFIED", why: "too_few_decided_mornings", ...base };
  if (!ev.signed) return { state: "UNVERIFIED", why: "evidence_unsigned", ...base };
  const sig = pAdj != null && pAdj <= TRUTH2.ALPHA;
  if (wins > losses && sig) {
    const business = rel != null && rel >= TRUTH2.REL && ci.diff >= TRUTH2.ABS && ci.lo > 0 && ciWorst.diff > 0;
    return business ? { state: "SUPERIORITY_VERIFIED", why: "sign_test_and_business_bar", ...base } : { state: "INCONCLUSIVE", why: "significant_below_the_business_bar", ...base };
  }
  if (losses > wins && sig) return { state: "INFERIOR", why: "sign_test", ...base };
  if (ci && ci.nEff >= TRUTH2.PARITY_N && ci.lo >= -TRUTH2.PARITY_MARGIN && ci.hi <= TRUTH2.PARITY_MARGIN) return { state: "PARITY_VERIFIED", why: "interval_inside_margin", ...base };
  return { state: "INCONCLUSIVE", why: "not_decided", ...base };
}

/** A capability's availability from checks made now (pure). */
export function availability({ requirements = [], alternatives = [] } = {}) {
  const missing = requirements.filter((r) => r.ok === false).map((r) => r.what);
  const unknown = requirements.filter((r) => r.ok == null).map((r) => r.what);
  if (!missing.length && !unknown.length) return { state: "AVAILABLE", missing: [], alternative: null };
  const alt = alternatives.find((x) => (x.requirements || []).every((r) => r.ok === true));
  if (alt) return { state: "ALTERNATIVE_AVAILABLE", missing, alternative: { id: alt.id, what: alt.what, equivalent: alt.equivalent === true } };
  return { state: missing.length ? "BLOCKED" : "UNCHECKED", missing: missing.length ? missing : unknown, alternative: null };
}

/** The ledger's rows as input of the existing failure memory, and what each failure owes (pure). */
export function researchQueue(rows, day, studies = {}) {
  const prev = new Date(Date.parse(`${day}T00:00:00Z`) - 86_400_000).toISOString().slice(0, 10);
  const records = rows.map((r) => ({ strategy: r.id, id: r.id, outcomeDay: prev, outcome: r.state === "INFERIOR" ? "MISS" : r.state === "SUPERIORITY_VERIFIED" ? "HIT" : "UNKNOWN" }));
  const hyp = failureHypotheses(records, day);
  const byId = new Map(rows.map((r) => [r.id, r]));
  return hyp.hypotheses.map((h) => {
    const row = byId.get(h.strategy);
    const study = studies[h.strategy] || null;
    return { id: h.strategy, state: row.state, nextInvestigation: h.nextInvestigation, study, owed: row.state === "INFERIOR" && !study };
  }).filter((q) => q.state !== "SUPERIORITY_VERIFIED");
}

/** The second ledger (pure). ctx = { evidence: { versus, googleRace, rivals }, capabilities: [{id, area, what, yardstick, requirements, alternatives}], lookBacks: [{id, what, yardstick, side, base}], day, studies }. */
export function truthLedger2(board, ctx = {}) {
  const duels = [];
  for (const h of [3, 7]) {
    const x = (board?.versus?.horizons || []).find((y) => y.h === h);
    if (!x) continue;
    duels.push({ id: `radar-pick-${h}d`, area: "early prediction", what: `the radar's sealed pick, ${h} days`, yardstick: "the simple ranking", a: x.leader, b: x.rank, duel: x.leaderDuel });
    duels.push({ id: `radar-noise-${h}d`, area: "early prediction", what: `growth beyond the counting noise, ${h} days`, yardstick: "the simple ranking", a: x.noise, b: x.rank, duel: x.noiseDuel });
  }
  const adj = holm(duels.map((d) => signP(d.duel?.wins ?? 0, d.duel?.losses ?? 0)));
  const rows = duels.map((d, i) => ({ id: d.id, area: d.area, what: d.what, yardstick: d.yardstick, source: "board.versus", ...duelState2({ a: d.a, b: d.b, duel: d.duel, pAdj: adj[i], evidence: ctx.evidence?.versus }) }));
  // Races against outside finish lines: the public board carries their counts, but no signed book holds them, so by
  // the Evidence rule they can only read UNVERIFIED here (kept as rows so they are never silently left out).
  for (const rc of ctx.races || []) {
    rows.push({ id: rc.id, area: "before the market", what: rc.what, yardstick: rc.yardstick, source: rc.source, state: "UNVERIFIED", why: rc.counts ? "evidence_unsigned" : "record_missing", race: rc.counts || null, evidence: "UNSIGNED" });
  }
  for (const lb of ctx.lookBacks || []) {
    const below = lb.side && lb.base && lb.side.hits / lb.side.of < lb.base.hits / lb.base.of;
    rows.push({ id: lb.id, area: "early prediction", what: lb.what, yardstick: lb.yardstick, source: lb.source, state: below ? "INFERIOR" : "INCONCLUSIVE", why: below ? "look_back_below_baseline" : "look_back_only", interval: interval(lb.side, lb.base), evidence: "LOOK_BACK" });
  }
  for (const c of ctx.capabilities || []) {
    const av = availability(c);
    rows.push({ id: c.id, area: c.area, what: c.what, yardstick: c.yardstick, source: "probe", state: av.state === "AVAILABLE" ? "UNVERIFIED" : "BLOCKED", why: av.state === "AVAILABLE" ? "available_never_measured" : av.state === "ALTERNATIVE_AVAILABLE" ? `alternative: ${av.alternative.what} (not proven equivalent)` : `missing: ${av.missing.join("; ")}`, availability: av });
  }
  const count = Object.fromEntries(STATES.map((s) => [s, rows.filter((r) => r.state === s).length]));
  return { protocol: "exp-015", rows, count, superiority: count.SUPERIORITY_VERIFIED > 0, queue: ctx.day ? researchQueue(rows, ctx.day, ctx.studies || {}) : [] };
}
