// 🧬 Product DNA — one pair of listings, one verdict, with the evidence it rests on.
//   SAME     the same product: its words AND its picture agree (two independent families), nothing
//            the titles state contradicts, the prices are within reach. A picture alone never, words
//            alone never (the hunter's history test: 2 true of 19 "surely the same" by picture;
//            Radar 2's first run: near-identical titles were mostly two products of one kind).
//   VARIANT  the same design with a named difference (an amount, a pack count, a colour, a code), or the
//            same words over a close but not identical picture.
//   SIMILAR  the same kind of thing; never joined.
//   UNKNOWN  one family is strong and the other was not read, or the families disagree. The default
//            whenever the evidence does not decide: a match is never forced.
// null = unrelated (nothing kept). Rulesets are versioned and appended, never edited. Pure.
import { contradictions, cosine, jaccard } from "./evidence.js";

export const DNA = Object.freeze({
  ruleset: "dna-1",
  titleJac: 0.85, titleCos: 0.95, // the words are the same
  photoCos: 0.95, // the picture is the same
  midJac: 0.5, midCos: 0.8, // the words are close
  variantPhoto: 0.88, // a close picture under the same words
  similarPhoto: 0.8,
  maxPriceRatio: 3,
});

export const VERDICTS = Object.freeze(["SAME", "VARIANT", "SIMILAR", "UNKNOWN"]);

const r3 = (x) => (x === null || x === undefined ? null : Math.round(x * 1000) / 1000);

/**
 * a, b: evidenceOf() records. vec: { title: {id: vector}, photo: {id: vector} } (either may be absent).
 * → { a, b, verdict, confidence, evidence: [{ family, value }], why, ruleset } or null.
 */
export function matchPair(a, b, vec = {}, { rules = DNA } = {}) {
  if (!a?.id || !b?.id || a.id === b.id) return null;
  const exact = !!a.norm && a.norm === b.norm;
  const jac = jaccard(a.tokens, b.tokens);
  const tCos = cosine(vec.title?.[a.id], vec.title?.[b.id]);
  const sameFile = !!a.photo && a.photo === b.photo;
  const pCos = cosine(vec.photo?.[a.id], vec.photo?.[b.id]);
  const ratio = a.price && b.price ? Math.max(a.price, b.price) / Math.min(a.price, b.price) : null;
  const diff = contradictions(a.attrs, b.attrs);

  const titleStrong = exact || jac >= rules.titleJac || (tCos !== null && tCos >= rules.titleCos);
  const titleMid = titleStrong || jac >= rules.midJac || (tCos !== null && tCos >= rules.midCos);
  const photoRead = sameFile || pCos !== null;
  const photoStrong = sameFile || (pCos !== null && pCos >= rules.photoCos);
  const priceOk = ratio === null || ratio <= rules.maxPriceRatio;
  if (!titleMid && !photoStrong) return null;

  const evidence = [
    { family: "title", value: exact ? "exact" : `jaccard ${r3(jac)}${tCos !== null ? `, meaning ${r3(tCos)}` : ""}` },
    { family: "photo", value: sameFile ? "same file" : pCos !== null ? `likeness ${r3(pCos)}` : "unread" },
    { family: "attributes", value: diff.length ? `differ: ${diff.join(", ")}` : "no contradiction" },
    { family: "price", value: ratio === null ? "unread" : `ratio ${r3(ratio)}` },
    { family: "store", value: a.shop && b.shop ? (a.shop === b.shop ? "same store" : "different stores") : "unread" },
  ];
  const titleScore = exact ? 1 : Math.max(jac, tCos ?? 0);
  const photoScore = sameFile ? 1 : pCos ?? 0;
  const out = (verdict, why, confidence) => ({ a: a.id, b: b.id, verdict, confidence: r3(confidence), evidence, why, ruleset: rules.ruleset });

  if (titleStrong && photoStrong) {
    if (diff.length) return out("VARIANT", "same words and picture, a stated difference", Math.min(titleScore, photoScore));
    if (!priceOk) return out("UNKNOWN", "same words and picture, prices far apart", 0);
    return out("SAME", "words and picture agree", Math.min(titleScore, photoScore));
  }
  if (titleStrong && !photoRead) return out("UNKNOWN", "same words, picture unread", 0);
  if (titleStrong) {
    if (pCos >= rules.variantPhoto) return out("VARIANT", "same words, a close picture", Math.min(titleScore, pCos));
    return out("SIMILAR", "same words, another picture", pCos);
  }
  if (photoStrong) {
    if (titleMid && diff.length) return out("VARIANT", "same picture, a stated difference", Math.min(titleScore, photoScore));
    return out("UNKNOWN", "same picture, other words", 0);
  }
  if (!photoRead) return out("UNKNOWN", "close words, picture unread", 0);
  if (pCos >= rules.similarPhoto) return out("SIMILAR", "close words and picture", Math.min(titleScore, pCos));
  return null;
}

/**
 * Candidate pairs without comparing everything: inside one shop area, listings that share an exact
 * title, a photo file, or two of their rarest words. A bucket over `maxBucket` is skipped (a word pair
 * that common names a kind, not a product). → [[idA, idB], …], each pair once.
 */
export function candidatePairs(records = [], { rare = 4, maxBucket = 40, maxPairs = 400_000 } = {}) {
  const df = new Map();
  for (const r of records) for (const w of r.tokens) df.set(w, (df.get(w) || 0) + 1);
  const buckets = new Map();
  const put = (k, id) => { const b = buckets.get(k); if (b) b.push(id); else buckets.set(k, [id]); };
  for (const r of records) {
    if (r.norm) put(`${r.area}|t|${r.norm}`, r.id);
    if (r.photo) put(`${r.area}|p|${r.photo}`, r.id);
    const ws = [...r.tokens].sort((x, y) => df.get(x) - df.get(y) || (x < y ? -1 : 1)).slice(0, rare);
    for (let i = 0; i < ws.length; i++) for (let j = i + 1; j < ws.length; j++) put(`${r.area}|w|${ws[i]} ${ws[j]}`, r.id);
  }
  const seen = new Set();
  const pairs = [];
  for (const ids of buckets.values()) {
    if (ids.length < 2 || ids.length > maxBucket) continue;
    for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) {
      const [x, y] = ids[i] < ids[j] ? [ids[i], ids[j]] : [ids[j], ids[i]];
      const k = `${x}|${y}`;
      if (x === y || seen.has(k)) continue;
      seen.add(k);
      pairs.push([x, y]);
      if (pairs.length >= maxPairs) return pairs;
    }
  }
  return pairs;
}
