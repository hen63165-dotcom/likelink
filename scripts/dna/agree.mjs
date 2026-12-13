// 🤝 Product DNA — two reviewers side by side (docs/dna/MEASUREMENT-PLAN.md §4): raw agreement, Cohen's kappa
// (the four labels, and SAME against the rest) and the disagreements by their opaque key. It opens nothing of
// the engine. node scripts/dna/agree.mjs <labels-A.json> <labels-B.json>
// B's file must be complete and carry the SHA-256 the review page printed (labels sorted as key|label lines).
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";

const TEXT = (labels) => Object.keys(labels).sort().map((k) => `${k}|${labels[k]}`).join("\n");
export const labelsSha = (labels) => createHash("sha256").update(TEXT(labels)).digest("hex");

export function kappa(pairs) {
  const n = pairs.length;
  if (!n) return null;
  const cats = [...new Set(pairs.flat())];
  const po = pairs.filter(([a, b]) => a === b).length / n;
  const pe = cats.reduce((s, c) => s + (pairs.filter(([a]) => a === c).length / n) * (pairs.filter(([, b]) => b === c).length / n), 0);
  return pe === 1 ? 1 : (po - pe) / (1 - pe);
}

export function agreement(a = {}, b = {}) {
  const keys = Object.keys(a).filter((k) => b[k]);
  const both = keys.filter((k) => a[k] !== "SKIP" && b[k] !== "SKIP");
  const four = both.map((k) => [a[k], b[k]]);
  const two = four.map(([x, y]) => [x === "SAME" ? "SAME" : "REST", y === "SAME" ? "SAME" : "REST"]);
  return {
    inA: Object.keys(a).length, inB: Object.keys(b).length, compared: both.length,
    onlyA: Object.keys(a).filter((k) => !b[k]).length, onlyB: Object.keys(b).filter((k) => !a[k]).length,
    skippedByEither: keys.length - both.length,
    agreeFour: both.length ? four.filter(([x, y]) => x === y).length / both.length : null, kappaFour: kappa(four),
    agreeSame: both.length ? two.filter(([x, y]) => x === y).length / both.length : null, kappaSame: kappa(two),
    disagreements: both.filter((k) => a[k] !== b[k]).map((k) => ({ key: k, a: a[k], b: b[k], onSame: (a[k] === "SAME") !== (b[k] === "SAME") })),
  };
}

/** B's file is accepted only whole and with the fingerprint its page printed. */
export function checkReviewerFile(doc, expectedKeys) {
  if (!doc || typeof doc.labels !== "object") return "NO_LABELS";
  const missing = expectedKeys.filter((k) => !doc.labels[k]);
  if (missing.length) return `INCOMPLETE: ${missing.length} pairs without a label`;
  if (Object.values(doc.labels).some((l) => !["SAME", "VARIANT", "SIMILAR", "DIFFERENT", "SKIP"].includes(l))) return "UNKNOWN_LABEL";
  if (doc.sha256 && doc.sha256 !== labelsSha(doc.labels)) return "SHA256_MISMATCH";
  return null;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const [pa, pb] = process.argv.slice(2);
  const A = JSON.parse(readFileSync(pa, "utf8")), B = JSON.parse(readFileSync(pb, "utf8"));
  const bad = checkReviewerFile(B, Object.keys(A.labels));
  if (bad) { console.log(`dna agree: reviewer B's file is not accepted: ${bad}`); process.exit(1); }
  const r = agreement(A.labels, B.labels);
  const p = (x) => (x === null ? "unmeasured" : `${(x * 100).toFixed(1)}%`);
  console.log(`dna agree: A sha256 ${labelsSha(A.labels)} · B sha256 ${labelsSha(B.labels)}`);
  console.log(`dna agree: compared ${r.compared} · skipped by either ${r.skippedByEither} · agreement on the four labels ${p(r.agreeFour)} (kappa ${r.kappaFour?.toFixed(3)}) · on SAME against the rest ${p(r.agreeSame)} (kappa ${r.kappaSame?.toFixed(3)})`);
  console.log(`dna agree: disagreements ${r.disagreements.length}, of them on SAME ${r.disagreements.filter((d) => d.onSame).length}`);
  for (const d of r.disagreements) console.log(`dna agree:   ${d.key} · A ${d.a} · B ${d.b}${d.onSame ? " · decides SAME" : ""}`);
}
