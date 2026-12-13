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

if (import.meta.url === `file://${process.argv[1]}`) {
  const [vPath, lPath] = process.argv.slice(2);
  const env = JSON.parse(readFileSync(vPath, "utf8"));
  const d = createDecipheriv("aes-256-gcm", createHash("sha256").update(`dna-verdicts|${process.env.AUTOPILOT_SECRET || ""}`).digest(), Buffer.from(env.iv, "base64"));
  d.setAuthTag(Buffer.from(env.tag, "base64"));
  const sealed = JSON.parse(Buffer.concat([d.update(Buffer.from(env.data, "base64")), d.final()]).toString("utf8"));
  const doc = JSON.parse(readFileSync(lPath, "utf8"));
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
