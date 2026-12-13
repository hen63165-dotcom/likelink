// 🧬 Product DNA — scoring the labels against the sealed verdicts (on a runner only: the verdicts open
// with the machine secret). node scripts/dna/score.mjs <verdicts.enc> <labels.json>
// labels.json: { batch, reviewer, labels: { key: SAME|VARIANT|SIMILAR|DIFFERENT|SKIP } }.
// Prints counts, the gate's numbers and anonymous descriptions of the errors (evidence values and the
// label; never a title, an item number or a picture).
import { createDecipheriv, createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { GATE, wilsonLower } from "../../dna/lib/eval.js";

export const labelsText = (labels = {}) => Object.keys(labels).sort().map((k) => `${k}|${labels[k]}`).join("\n");

export function score(sealed, doc, { gate = GATE } = {}) {
  const { verdicts, population } = sealed;
  const rows = Object.entries(doc.labels || {}).filter(([k, l]) => verdicts[k] && l && l !== "SKIP").map(([k, l]) => ({ k, label: l, ...verdicts[k] }));
  const skipped = Object.values(doc.labels || {}).filter((l) => l === "SKIP").length;
  const table = {};
  for (const r of rows) ((table[r.stratum] ||= {})[r.label] = (table[r.stratum][r.label] || 0) + 1);
  const same = rows.filter((r) => r.verdict === "SAME");
  const tp = same.filter((r) => r.label === "SAME").length;
  const falseMerges = same.filter((r) => r.label !== "SAME");
  // Coverage: of the truly-same pairs among the candidate pairs, the share the engine called SAME,
  // each stratum weighted by its real size in the pool (RANDOM is a probe, reported apart).
  let est = 0, estSame = 0;
  const perStratum = {};
  for (const s of ["SAME", "VARIANT", "SIMILAR", "UNKNOWN", "NONE"]) {
    const rs = rows.filter((r) => r.stratum === s);
    const t = rs.filter((r) => r.label === "SAME").length;
    const share = rs.length ? t / rs.length : 0;
    perStratum[s] = { population: population[s] || 0, labelled: rs.length, trulySame: t, estimated: Math.round((population[s] || 0) * share) };
    est += (population[s] || 0) * share;
    if (s === "SAME") estSame += (population[s] || 0) * share;
  }
  const random = rows.filter((r) => r.stratum === "RANDOM");
  const falseSplits = rows.filter((r) => r.verdict !== "SAME" && r.label === "SAME");
  const precision = same.length ? tp / same.length : null;
  const lower = same.length ? wilsonLower(tp, same.length, gate.z) : null;
  const coverage = est ? estSame / est : null;
  return {
    labelled: rows.length, skipped, calledSame: same.length, correct: tp, falseMerges: falseMerges.length, falseSplits: falseSplits.length,
    precision, precisionLower: lower, coverage, perStratum, table,
    randomProbe: { labelled: random.length, trulySame: random.filter((r) => r.label === "SAME").length },
    pass: lower !== null && lower >= gate.precisionLower && coverage !== null && coverage >= gate.recall,
    mergeErrors: falseMerges.map((r) => ({ label: r.label, confidence: r.confidence, evidence: (r.evidence || []).map((e) => `${e.family}: ${e.value}`).join(" · ") })),
    splitErrors: falseSplits.map((r) => ({ engine: r.verdict, why: r.why, evidence: (r.evidence || []).map((e) => `${e.family}: ${e.value}`).join(" · ") })),
  };
}

// Batch 2 and later, by docs/dna/MEASUREMENT-PLAN.md (fixed before the sample was drawn): labels carried
// from batch 1, the gate on GROUPS of SAME pairs, coverage weighted by stratum with a bootstrap over
// groups, and the blocking probes (NEAR, RANDOM) reported apart.
const rng = (seed) => () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const STRATA = ["SAME", "VARIANT", "SIMILAR", "UNKNOWN", "NONE"];

export function score2(sealed, doc, prior = { labels: {} }, { gate = GATE, draws = 10000, seed = 20261213 } = {}) {
  const { verdicts, population } = sealed;
  let skipped = 0, unlabelled = 0, carried = 0;
  const rows = [];
  for (const [k, v] of Object.entries(verdicts)) {
    const label = v.carried ? prior.labels?.[v.carried] : doc.labels?.[k];
    if (v.carried && label) carried += 1;
    if (!label) { unlabelled += 1; continue; }
    if (label === "SKIP") { skipped += 1; continue; }
    rows.push({ k, label, ...v });
  }
  const table = {};
  for (const r of rows) ((table[r.stratum] ||= {})[r.label] = (table[r.stratum][r.label] || 0) + 1);
  const same = rows.filter((r) => r.verdict === "SAME");
  const tp = same.filter((r) => r.label === "SAME").length;
  const falseMerges = same.filter((r) => r.label !== "SAME");
  const groups = new Map();
  for (const r of same) { const g = r.cluster || `solo:${r.k}`; (groups.get(g) || groups.set(g, []).get(g)).push(r); }
  const groupOk = [...groups.values()].filter((g) => g.every((r) => r.label === "SAME")).length;
  const byStores = {};
  for (const r of same) { const b = (byStores[r.stores || "unknown"] ||= { n: 0, ok: 0 }); b.n += 1; if (r.label === "SAME") b.ok += 1; }
  // Coverage, stratum weighted; bootstrap units: a SAME group, else a pair.
  const units = Object.fromEntries(STRATA.map((s) => [s, s === "SAME" ? [...groups.values()] : rows.filter((r) => r.stratum === s).map((r) => [r])]));
  const coverageOf = (pick) => {
    let est = 0, estSame = 0;
    for (const s of STRATA) {
      const rs = pick(units[s]).flat();
      if (!rs.length) continue;
      const part = (population[s] || 0) * (rs.filter((r) => r.label === "SAME").length / rs.length);
      est += part; if (s === "SAME") estSame += part;
    }
    return est ? estSame / est : null;
  };
  const coverage = coverageOf((u) => u);
  const rand = rng(seed), boots = [];
  for (let i = 0; i < draws; i += 1) { const c = coverageOf((u) => u.map(() => u[Math.floor(rand() * u.length)])); if (c !== null) boots.push(c); }
  boots.sort((a, b) => a - b);
  const ci = boots.length ? [boots[Math.floor(boots.length * 0.025)], boots[Math.min(boots.length - 1, Math.floor(boots.length * 0.975))]] : null;
  const perStratum = {};
  let candTrue = 0;
  for (const s of STRATA) {
    const rs = rows.filter((r) => r.stratum === s), t = rs.filter((r) => r.label === "SAME").length;
    const est = rs.length ? (population[s] || 0) * (t / rs.length) : 0;
    perStratum[s] = { population: population[s] || 0, labelled: rs.length, trulySame: t, estimated: Math.round(est) };
    candTrue += est;
  }
  const probe = (s) => { const rs = rows.filter((r) => r.stratum === s); return { population: population[s] ?? null, labelled: rs.length, trulySame: rs.filter((r) => r.label === "SAME").length }; };
  const near = probe("NEAR"), random = probe("RANDOM");
  const nearEst = near.labelled ? (near.population || 0) * (near.trulySame / near.labelled) : null;
  const falseSplits = rows.filter((r) => STRATA.includes(r.stratum) && r.verdict !== "SAME" && r.label === "SAME");
  const splitWhy = {};
  for (const r of falseSplits) splitWhy[`${r.verdict}: ${r.why || "nothing kept"}`] = (splitWhy[`${r.verdict}: ${r.why || "nothing kept"}`] || 0) + 1;
  const groupLower = groups.size ? wilsonLower(groupOk, groups.size, gate.z) : null;
  const coverageState = !ci ? "unmeasured" : ci[0] >= gate.recall ? "established above" : ci[1] < gate.recall ? "established below" : "not established";
  return {
    labelled: rows.length, skipped, unlabelled, carried, table, perStratum,
    pairs: { calledSame: same.length, inPool: population.SAME || 0, correct: tp, falseMerges: falseMerges.length, precision: same.length ? tp / same.length : null, lower: same.length ? wilsonLower(tp, same.length, gate.z) : null },
    groups: { n: groups.size, correct: groupOk, precision: groups.size ? groupOk / groups.size : null, lower: groupLower },
    byStores, coverage, coverageCi: ci, coverageState,
    blocking: { near, nearEstimated: nearEst === null ? null : Math.round(nearEst), recall: nearEst === null ? null : candTrue / (candTrue + nearEst), random, randomUpper: random.labelled && !random.trulySame ? 3 / random.labelled : null },
    falseSplits: falseSplits.length, splitWhy,
    pass: groupLower !== null && groupLower >= gate.precisionLower && coverageState === "established above",
    mergeErrors: falseMerges.map((r) => ({ label: r.label, stores: r.stores, group: r.cluster ? groups.get(r.cluster).length : 1, confidence: r.confidence, evidence: (r.evidence || []).map((e) => `${e.family}: ${e.value}`).join(" · ") })),
  };
}

// 🚦 The release gate (13.12), apart from the numbers: four states that never stand in for one another.
//   NUMERIC_PASS         the plan's two numbers are met on this sample
//   VALIDATION_COMPLETE  every condition of the validation plan is recorded as done (a status file a person keeps)
//   RELEASE_ELIGIBLE     both of the above
//   PRODUCTION_APPROVED  the owner's own written approval, recorded with its day; never set by a script
export const VALIDATION_CONDITIONS = Object.freeze([
  "humanReviewDone",        // a second, human reviewer labelled the sample, blind
  "disagreementsResolved",  // every disagreement adjudicated or marked by the plan
  "sampleIntegrityChecked", // the draw matches the plan (strata, sizes, no pair twice)
  "labelsComplete",         // no pair of the census without a label
  "blockingRecallMeasured", // the NEAR and RANDOM probes labelled and reported with their sizes
  "limitsDocumented",       // every limit of the measurement written in the report
  "errorsReviewed",         // every false merge and split looked at
  "blindSetUntouched",      // the blind sample was not used to tune anything
  "testsPassed",            // the repository's tests pass on the scored commit
]);
export function releaseGate(numeric, status = {}) {
  const numericPass = numeric?.pass === true;
  const missing = VALIDATION_CONDITIONS.filter((c) => status?.conditions?.[c]?.done !== true);
  const validationComplete = missing.length === 0;
  const releaseEligible = numericPass && validationComplete;
  const approved = status?.productionApproved;
  const productionApproved = releaseEligible && Boolean(approved && approved.by === "owner" && /^\d{4}-\d{2}-\d{2}$/.test(String(approved.day || "")) && approved.words);
  return { NUMERIC_PASS: numericPass, VALIDATION_COMPLETE: validationComplete, RELEASE_ELIGIBLE: releaseEligible, PRODUCTION_APPROVED: productionApproved, missing };
}
/** A one-sided 95% upper bound for a share when x of n were found (Clopper–Pearson; x = 0 gives 1 − 0.05^(1/n)). */
export function upperBound(x, n) {
  if (!n) return null;
  if (x === 0) return 1 - 0.05 ** (1 / n);
  let lo = x / n, hi = 1;
  const tail = (p) => { let s = 0, c = 1; for (let k = 0; k <= x; k++) { if (k) c = (c * (n - k + 1)) / k; s += c * p ** k * (1 - p) ** (n - k); } return s; };
  for (let i = 0; i < 60; i++) { const m = (lo + hi) / 2; if (tail(m) > 0.05) lo = m; else hi = m; }
  return hi;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const [vPath, lPath] = process.argv.slice(2);
  const env = JSON.parse(readFileSync(vPath, "utf8"));
  const d = createDecipheriv("aes-256-gcm", createHash("sha256").update(`dna-verdicts|${process.env.AUTOPILOT_SECRET || ""}`).digest(), Buffer.from(env.iv, "base64"));
  d.setAuthTag(Buffer.from(env.tag, "base64"));
  const sealed = JSON.parse(Buffer.concat([d.update(Buffer.from(env.data, "base64")), d.final()]).toString("utf8"));
  const doc = JSON.parse(readFileSync(lPath, "utf8"));
  if (Number(sealed.batch) >= 2) {
    let prior = { labels: {} };
    try { prior = JSON.parse(readFileSync(new URL("../../dna/labels/batch-1.json", import.meta.url), "utf8")); } catch { /* no earlier batch */ }
    const r2 = score2(sealed, doc, prior);
    const p = (x) => (x === null || x === undefined ? "unmeasured" : `${(x * 100).toFixed(1)}%`);
    console.log(`dna score batch ${sealed.batch} (${sealed.ruleset}, reviewer ${doc.reviewer}): labels sha256 ${createHash("sha256").update(labelsText(doc.labels)).digest("hex")}`);
    console.log(`dna score: labelled ${r2.labelled} (carried from batch 1: ${r2.carried}) · skipped ${r2.skipped} · without a label ${r2.unlabelled}`);
    console.log(`dna score: SAME pairs in the pool ${r2.pairs.inPool} · labelled ${r2.pairs.calledSame} · correct ${r2.pairs.correct} · false merges ${r2.pairs.falseMerges} · pair precision ${p(r2.pairs.precision)} (lower bound ${p(r2.pairs.lower)}, pairs are not independent)`);
    console.log(`dna score: SAME groups ${r2.groups.n} · fully correct ${r2.groups.correct} · group precision ${p(r2.groups.precision)} · 95% lower bound ${p(r2.groups.lower)} (the gate asks ${p(GATE.precisionLower)})`);
    console.log(`dna score: SAME by stores: ${Object.entries(r2.byStores).map(([k, v]) => `${k} ${v.ok}/${v.n}`).join(" · ")}`);
    console.log(`dna score: coverage ${p(r2.coverage)} · 95% interval ${r2.coverageCi ? `${p(r2.coverageCi[0])} to ${p(r2.coverageCi[1])}` : "unmeasured"} · ${r2.coverageState} (the gate asks ${p(GATE.recall)})`);
    for (const [s, v] of Object.entries(r2.perStratum)) console.log(`dna score:   ${s}: in the pool ${v.population} · labelled ${v.labelled} · truly the same ${v.trulySame} · estimated in the pool ${v.estimated} · labels ${JSON.stringify(r2.table[s] || {})}`);
    console.log(`dna score: blocking: NEAR in the pool ${r2.blocking.near.population} · labelled ${r2.blocking.near.labelled} · truly the same ${r2.blocking.near.trulySame} · estimated ${r2.blocking.nearEstimated} · blocking recall ${p(r2.blocking.recall)} · labels ${JSON.stringify(r2.table.NEAR || {})}`);
    console.log(`dna score: blocking: RANDOM labelled ${r2.blocking.random.labelled} · truly the same ${r2.blocking.random.trulySame}${r2.blocking.randomUpper ? ` · upper bound ${p(r2.blocking.randomUpper)}` : ""} · labels ${JSON.stringify(r2.table.RANDOM || {})}`);
    console.log(`dna score: false splits ${r2.falseSplits}: ${Object.entries(r2.splitWhy).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${v} × ${k}`).join(" · ")}`);
    r2.mergeErrors.forEach((e, i) => console.log(`dna score:   false merge ${i + 1}: the eye says ${e.label} · stores ${e.stores} · group of ${e.group} pairs · ${e.evidence}`));
    let status = {};
    try { status = JSON.parse(readFileSync(new URL(`../../dna/labels/status-${sealed.batch}.json`, import.meta.url), "utf8")); } catch { /* no status file: nothing is done */ }
    const g = releaseGate(r2, status);
    const ub = upperBound(r2.blocking.near.trulySame, r2.blocking.near.labelled);
    console.log(`dna score: blocking recall with its uncertainty: ${r2.blocking.near.trulySame} of ${r2.blocking.near.labelled} sampled NEAR pairs were the same; with 95% confidence at most ${p(ub)} of the ${r2.blocking.near.population} are (a sample, not a census)`);
    console.log(`dna score: NUMERIC_PASS ${g.NUMERIC_PASS} · VALIDATION_COMPLETE ${g.VALIDATION_COMPLETE} · RELEASE_ELIGIBLE ${g.RELEASE_ELIGIBLE} · PRODUCTION_APPROVED ${g.PRODUCTION_APPROVED}${g.missing.length ? ` · missing: ${g.missing.join(", ")}` : ""}`);
    console.log(`dna score: gate ${GATE.version} by the measurement plan: ${g.RELEASE_ELIGIBLE ? "RELEASE ELIGIBLE" : "NOT ELIGIBLE"}`);
    process.exit(0);
  }
  const r = score(sealed, doc);
  const pct = (x) => (x === null ? "unmeasured" : `${(x * 100).toFixed(1)}%`);
  console.log(`dna score batch ${sealed.batch} (${sealed.ruleset}, reviewer ${doc.reviewer}): labels sha256 ${createHash("sha256").update(labelsText(doc.labels)).digest("hex")}`);
  console.log(`dna score: labelled ${r.labelled} · skipped ${r.skipped} · engine SAME ${r.calledSame} · correct ${r.correct} · false merges ${r.falseMerges} · false splits ${r.falseSplits}`);
  console.log(`dna score: precision ${pct(r.precision)} (95% lower bound ${pct(r.precisionLower)}, the gate asks ${pct(GATE.precisionLower)}) · coverage ${pct(r.coverage)} (the gate asks ${pct(GATE.recall)})`);
  for (const [s, v] of Object.entries(r.perStratum)) console.log(`dna score:   ${s}: in the pool ${v.population} · labelled ${v.labelled} · truly the same ${v.trulySame} · estimated in the pool ${v.estimated} · labels ${JSON.stringify(r.table[s] || {})}`);
  console.log(`dna score:   RANDOM probe: labelled ${r.randomProbe.labelled} · truly the same ${r.randomProbe.trulySame}`);
  r.mergeErrors.forEach((e, i) => console.log(`dna score:   false merge ${i + 1}: the eye says ${e.label} · ${e.evidence}`));
  r.splitErrors.forEach((e, i) => console.log(`dna score:   false split ${i + 1}: the engine said ${e.engine} (${e.why}) · ${e.evidence}`));
  console.log(`dna score: gate ${GATE.version}: ${r.pass ? "PASSED" : "NOT PASSED"}`);
}
