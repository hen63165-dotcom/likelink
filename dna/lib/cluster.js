// 🧬 Product DNA — identities from SAME matches only. A listing joins a group only by a SAME match with
// the group's founder (never through a chain of look-alikes), and two groups are never merged here.
// VARIANT matches become family links between identities; SIMILAR and UNKNOWN join nothing. Pure.

const fnv = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(36); };

/** The id of the identity a listing founds (stable: it depends on the founder alone). */
export const dnaId = (source, id) => `dna_${fnv(`${source}:${id}`)}${fnv(`dna1|${source}:${id}`)}`;

/**
 * matches: matchPair() records. first: { id: first-seen day } (the earlier listing founds).
 * → { identities: { dnaId: { founder, members: [{ id, confidence, evidence }] } }, of: { id: dnaId },
 *     variants: [[dnaIdA, dnaIdB]], refused: n }
 */
export function identitiesOf(matches = [], { first = {}, source = "aliexpress" } = {}) {
  const same = matches.filter((m) => m?.verdict === "SAME").sort((x, y) => y.confidence - x.confidence || (x.a + x.b < y.a + y.b ? -1 : 1));
  const older = (x, y) => { const fx = first[x] || "9999"; const fy = first[y] || "9999"; return fx < fy || (fx === fy && x < y); };
  const identities = {};
  const of = {};
  let refused = 0;
  for (const m of same) {
    const ga = of[m.a];
    const gb = of[m.b];
    if (!ga && !gb) {
      const [founder, other] = older(m.a, m.b) ? [m.a, m.b] : [m.b, m.a];
      const gid = dnaId(source, founder);
      identities[gid] = { founder, members: [{ id: other, confidence: m.confidence, evidence: m.evidence, ruleset: m.ruleset }] };
      of[founder] = gid;
      of[other] = gid;
    } else if (ga && gb) {
      if (ga !== gb) refused++;
    } else {
      const gid = ga || gb;
      const inside = ga ? m.a : m.b;
      const outside = ga ? m.b : m.a;
      if (identities[gid].founder === inside) {
        identities[gid].members.push({ id: outside, confidence: m.confidence, evidence: m.evidence, ruleset: m.ruleset });
        of[outside] = gid;
      } else refused++;
    }
  }
  const variants = [];
  const seen = new Set();
  for (const m of matches) {
    if (m?.verdict !== "VARIANT") continue;
    const x = of[m.a] || dnaId(source, m.a);
    const y = of[m.b] || dnaId(source, m.b);
    const k = x < y ? `${x}|${y}` : `${y}|${x}`;
    if (x !== y && !seen.has(k)) { seen.add(k); variants.push(x < y ? [x, y] : [y, x]); }
  }
  return { identities, of, variants, refused };
}
