// 🧬 Product DNA — the measurement and the quality gate, written before any labelled pair exists.
// Labels are a person's eye over pairs: SAME / VARIANT / SIMILAR / DIFFERENT. The engine is judged on
// its SAME verdicts only (those are the joins):
//   precision     of the pairs the engine called SAME, the share a person called SAME;
//   recall        of the pairs a person called SAME, the share the engine called SAME;
//   false merges  engine SAME, person anything else;   false splits  person SAME, engine anything else.
// The gate (GATE, fixed here): the 95% Wilson lower bound of precision ≥ 99% AND recall ≥ 50%, on the
// blind part only. With zero false merges that needs 381 SAME verdicts. Below it nothing leaves this folder.
// Pure.

export const GATE = Object.freeze({ version: "dna-gate-1", precisionLower: 0.99, recall: 0.5, z: 1.96 });

/** The lower end of the Wilson interval for k hits of n. */
export function wilsonLower(k, n, z = GATE.z) {
  if (!n) return 0;
  const p = k / n;
  const d = 1 + (z * z) / n;
  return Math.max(0, (p + (z * z) / (2 * n) - z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n))) / d);
}

const key = (a, b) => (String(a) < String(b) ? `${a}|${b}` : `${b}|${a}`);

/**
 * labels: [{ a, b, label }]; matches: matchPair() records (a pair the engine kept nothing for is "NONE").
 * → counts, precision, recall, their bounds, the confusion table and the gate's answer.
 */
export function evaluate(labels = [], matches = [], { gate = GATE } = {}) {
  const said = new Map(matches.filter(Boolean).map((m) => [key(m.a, m.b), m.verdict]));
  const table = {};
  let tp = 0, fp = 0, fn = 0, unknownOnSame = 0;
  for (const l of labels) {
    if (!l?.a || !l?.b || !l.label) continue;
    const v = said.get(key(l.a, l.b)) || "NONE";
    (table[l.label] ||= {})[v] = (table[l.label][v] || 0) + 1;
    if (v === "SAME" && l.label === "SAME") tp++;
    else if (v === "SAME") fp++;
    else if (l.label === "SAME") { fn++; if (v === "UNKNOWN") unknownOnSame++; }
  }
  const called = tp + fp;
  const truly = tp + fn;
  const precision = called ? tp / called : null;
  const recall = truly ? tp / truly : null;
  const lower = wilsonLower(tp, called, gate.z);
  return {
    gate: gate.version, labelled: labels.length, calledSame: called, trulySame: truly,
    truePositives: tp, falseMerges: fp, falseSplits: fn, unknownOnSame,
    precision, precisionLower: called ? lower : null, recall, table,
    pass: called > 0 && lower >= gate.precisionLower && recall !== null && recall >= gate.recall,
  };
}

/** A fixed split of labelled pairs: development and blind, by the pair's own hash (never by its label). */
export function splitLabels(labels = [], { blindShare = 0.4 } = {}) {
  const h = (s) => { let x = 2166136261; for (let i = 0; i < s.length; i++) { x ^= s.charCodeAt(i); x = Math.imul(x, 16777619); } return (x >>> 0) / 4294967296; };
  const dev = [];
  const blind = [];
  for (const l of labels) (h(`dna-split|${key(l.a, l.b)}`) < blindShare ? blind : dev).push(l);
  return { dev, blind };
}

/** The exact text whose SHA-256 is printed before the engine is run on the blind part. */
export const labelsText = (labels = []) => labels.map((l) => `${key(l.a, l.b)}|${l.label}`).sort().join("\n");
