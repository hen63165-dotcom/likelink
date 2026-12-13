// 🧬 Product DNA — the blind sample for labelling by eye (the owner's Blind Validation Directive, 13.12).
//   node scripts/dna/sample.mjs <unpacked radar state dir> <out dir>
// The engine (dna/lib, ruleset dna-1) is run exactly as merged, read only. From its verdicts a fixed
// sample is drawn by hash (never by hand): strata SAME / VARIANT / SIMILAR / UNKNOWN, candidate pairs the
// engine kept nothing for (NONE), and random pairs of one shop area the blocking never proposed (RANDOM).
// Two files leave the runner:
//   bundle.enc    the pairs in a shuffled order — titles and small store photos only, each under an
//                 opaque key — sealed to the reviewer's public key. It holds NO verdict and no item number.
//   verdicts.enc  key → the engine's verdict, stratum and evidence, sealed with the machine secret. The
//                 reviewer cannot open it; only the scoring step on a runner can.
// The log prints counts only.
//
// Written before any label exists:
//   • labels: SAME / VARIANT / SIMILAR / DIFFERENT, or SKIP when the pictures cannot decide;
//   • the gate is dna-gate-1 (dna/lib/eval.js): precision's 95% lower bound ≥ 99% and coverage ≥ 50%;
//   • early stop: with 3 or more false merges in a batch the gate cannot be met by ruleset dna-1 on a
//     pool of this size (it would need well over 1,000 SAME verdicts), so the report is a gap report.
import { createCipheriv, createHash, constants, publicEncrypt, randomBytes } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { evidenceOf } from "../../dna/lib/evidence.js";
import { DNA, candidatePairs } from "../../dna/lib/match.js";
import { runDna } from "./run.mjs";

export const SAMPLE = Object.freeze({ batch: 1, SAME: 120, VARIANT: 30, SIMILAR: 40, UNKNOWN: 40, NONE: 20, RANDOM: 20 });
// Batch 2 (docs/dna/MEASUREMENT-PLAN.md, written before this batch was drawn): every SAME, VARIANT and
// UNKNOWN verdict of the pool (a census), larger samples of the rest, and two probes of the blocking:
// NEAR (pairs of one shop area whose titles mean almost the same, cosine ≥ 0.85, that the blocking never
// proposed) and RANDOM. Pairs already labelled in batch 1 are carried by their batch-1 key, never shown again.
export const SAMPLE2 = Object.freeze({ batch: 2, SAME: Infinity, VARIANT: Infinity, SIMILAR: 120, UNKNOWN: Infinity, NONE: 100, NEAR: 100, RANDOM: 100, nearCos: 0.85 });
export const SAMPLES = Object.freeze({ 1: SAMPLE, 2: SAMPLE2 });

/** Connected groups over SAME pairs (two pairs that share a listing are not independent observations). */
export function clustersOf(pairs = []) {
  const parent = new Map();
  const find = (x) => { let r = x; while (parent.get(r) !== r) r = parent.get(r); parent.set(x, r); return r; };
  for (const k of pairs) for (const id of k.split("|")) if (!parent.has(id)) parent.set(id, id);
  for (const k of pairs) { const [a, b] = k.split("|"); parent.set(find(a), find(b)); }
  return Object.fromEntries(pairs.map((k) => [k, find(k.split("|")[0])]));
}

/** Pairs of one shop area whose titles are close by meaning and that the blocking did not propose. */
export function nearPairs(records = [], titleVec = {}, candidates = new Set(), minCos = 0.85) {
  const byArea = new Map();
  for (const r of records) { const v = titleVec[r.id]; if (!v) continue; const a = byArea.get(r.area); if (a) a.push([r.id, v]); else byArea.set(r.area, [[r.id, v]]); }
  const out = [];
  for (const rows of byArea.values()) for (let i = 0; i < rows.length; i++) for (let j = i + 1; j < rows.length; j++) {
    const x = rows[i][1], y = rows[j][1]; let d = 0;
    for (let t = 0; t < x.length; t++) d += x[t] * y[t];
    if (d >= minCos) { const k = pk(rows[i][0], rows[j][0]); if (!candidates.has(k)) out.push(k); }
  }
  return out;
}

const sha = (s) => createHash("sha256").update(s).digest("hex");
const pk = (a, b) => (a < b ? `${a}|${b}` : `${b}|${a}`);
const thumb = (url) => (/\.(jpe?g|png|webp)$/i.test(String(url)) && !/_\d+x\d+\.\w+$/.test(String(url)) ? `${url}_350x350.jpg` : String(url));

/** The first n pairs of a stratum in the order of their own hash (fixed by the batch number). */
export function drawStratum(pairs = [], n = 0, batch = 1) {
  return [...pairs].sort((x, y) => (sha(`dna-sample-${batch}|${x}`) < sha(`dna-sample-${batch}|${y}`) ? -1 : 1)).slice(0, n);
}

/** Random pairs inside one shop area that the blocking never proposed (a probe of what it misses). */
export function randomPairs(records = [], candidates = new Set(), n = 0, batch = 1) {
  const byArea = new Map();
  for (const r of records) { const a = byArea.get(r.area); if (a) a.push(r.id); else byArea.set(r.area, [r.id]); }
  const out = [];
  for (const ids of byArea.values()) {
    const order = [...ids].sort((x, y) => (sha(`dna-rand-${batch}|${x}`) < sha(`dna-rand-${batch}|${y}`) ? -1 : 1));
    for (let i = 0; i + 1 < order.length; i += 2) { const k = pk(order[i], order[i + 1]); if (!candidates.has(k)) out.push(k); }
  }
  return drawStratum(out, n, batch);
}

async function photo(url, fetchImpl) {
  try {
    const res = await fetchImpl(thumb(url), { signal: AbortSignal.timeout(15_000) });
    if (!res.ok) return null;
    const b = Buffer.from(await res.arrayBuffer());
    return b.length > 1000 && b.length < 400_000 ? b.toString("base64") : null;
  } catch { return null; }
}

export async function buildSample(dir, { secret, pubPem, rules = SAMPLE, fetchImpl = globalThis.fetch, log = console.log, run = runDna, photoMax = 2500, carried = new Set() } = {}) {
  if (!secret) throw new Error("the machine secret is required to seal the verdicts");
  const pool = JSON.parse(readFileSync(join(dir, "fresh.json"), "utf8"));
  const listings = Object.values(pool).filter((e) => e && /^\d{6,20}$/.test(String(e.id)) && e.title);
  const records = listings.map((e) => evidenceOf(e));
  const { matches } = await run(dir, { photos: true, photoMax, log });
  const verdictOf = new Map(matches.map((m) => [pk(m.a, m.b), m]));
  const cands = candidatePairs(records).map(([a, b]) => pk(a, b));
  const candSet = new Set(cands);
  const strata = { SAME: [], VARIANT: [], SIMILAR: [], UNKNOWN: [], NONE: [] };
  for (const k of cands) strata[verdictOf.get(k)?.verdict || "NONE"].push(k);
  const population = Object.fromEntries(Object.entries(strata).map(([s, v]) => [s, v.length]));
  const chosen = [];
  for (const s of Object.keys(strata)) for (const k of drawStratum(strata[s], rules[s], rules.batch)) chosen.push({ pair: k, stratum: s });
  for (const k of randomPairs(records, candSet, rules.RANDOM, rules.batch)) chosen.push({ pair: k, stratum: "RANDOM" });
  if (rules.NEAR) {
    const unit = (v) => { let n = 0; for (const x of v) n += x * x; n = Math.sqrt(n) || 1; return Float32Array.from(v, (x) => x / n); };
    const cache = JSON.parse(readFileSync(join(dir, "embeds.json"), "utf8"));
    const tv = Object.fromEntries(Object.entries(cache.vecs || {}).map(([id, b]) => { const buf = Buffer.from(String(b), "base64"); return [id, unit(new Int8Array(buf.buffer, buf.byteOffset, buf.length))]; }));
    const near = nearPairs(records, tv, candSet, rules.nearCos);
    population.NEAR = near.length;
    for (const k of drawStratum(near, rules.NEAR, rules.batch)) chosen.push({ pair: k, stratum: "NEAR" });
  }
  const clusters = clustersOf(strata.SAME);
  const groups = new Set(Object.values(clusters)).size;
  // Pairs labelled in an earlier batch keep that label: they are carried by their earlier key, not shown again.
  const salt1 = sha(`dna-labels|${secret}|1`);
  const key1 = (pair) => sha(`${salt1}|${pair}`).slice(0, 16);
  const carriedRows = {};
  const fresh = [];
  for (const c of chosen) { const k1 = key1(c.pair); if (rules.batch > 1 && carried.has(k1)) carriedRows[k1] = c; else fresh.push(c); }
  log(`dna sample ${rules.batch} (${DNA.ruleset}): population ${Object.entries(population).map(([k, v]) => `${k} ${v}`).join(", ")} · SAME groups ${groups} · drawn ${chosen.length} · carried from batch 1 ${Object.keys(carriedRows).length} · new ${fresh.length} · areas ${new Set(records.map((r) => r.area)).size} · stores ${new Set(records.map((r) => r.shop)).size}`);
  chosen.length = 0; chosen.push(...fresh);

  const salt = sha(`dna-labels|${secret}|${rules.batch}`);
  const items = [];
  const verdicts = {};
  let noPhoto = 0;
  const order = chosen.map((c) => ({ ...c, key: sha(`${salt}|${c.pair}`).slice(0, 16) })).sort((x, y) => (x.key < y.key ? -1 : 1));
  for (const c of order) {
    const [a, b] = c.pair.split("|");
    // Which side is shown first is decided by the key, so position tells nothing.
    const [l, r] = parseInt(c.key.slice(0, 2), 16) % 2 ? [b, a] : [a, b];
    const [pl, pr] = await Promise.all([photo(pool[l].image, fetchImpl), photo(pool[r].image, fetchImpl)]);
    if (!pl || !pr) noPhoto++;
    items.push({ k: c.key, area: String(pool[l].category || ""), left: { title: pool[l].title, price: pool[l].price ?? null, img: pl }, right: { title: pool[r].title, price: pool[r].price ?? null, img: pr } });
    const m = verdictOf.get(c.pair);
    verdicts[c.key] = { stratum: c.stratum, verdict: m?.verdict || "NONE", why: m?.why || null, confidence: m?.confidence ?? null, evidence: m?.evidence || null, cluster: clusters[c.pair] ? sha(`${salt}|c|${clusters[c.pair]}`).slice(0, 12) : null, stores: pool[a].shop && pool[b].shop ? (pool[a].shop === pool[b].shop ? "same" : "different") : null };
  }
  for (const [k1, c] of Object.entries(carriedRows)) {
    const m = verdictOf.get(c.pair);
    const [a, b] = c.pair.split("|");
    verdicts[`b1:${k1}`] = { carried: k1, stratum: c.stratum, verdict: m?.verdict || "NONE", why: m?.why || null, confidence: m?.confidence ?? null, evidence: m?.evidence || null, cluster: clusters[c.pair] ? sha(`${salt}|c|${clusters[c.pair]}`).slice(0, 12) : null, stores: pool[a].shop && pool[b].shop ? (pool[a].shop === pool[b].shop ? "same" : "different") : null };
  }
  log(`dna sample ${rules.batch}: pairs ${items.length} · a photo unread ${noPhoto} · per stratum ${Object.entries(order.reduce((t, c) => ({ ...t, [c.stratum]: (t[c.stratum] || 0) + 1 }), {})).map(([k, v]) => `${k} ${v}`).join(", ")}`);

  const seal = (key, obj) => { const iv = randomBytes(12); const c = createCipheriv("aes-256-gcm", key, iv); const data = Buffer.concat([c.update(JSON.stringify(obj)), c.final()]); return { iv: iv.toString("base64"), tag: c.getAuthTag().toString("base64"), data: data.toString("base64") }; };
  const aes = randomBytes(32);
  const bundle = { v: 1, wrapped: publicEncrypt({ key: pubPem, padding: constants.RSA_PKCS1_OAEP_PADDING, oaepHash: "sha256" }, aes).toString("base64"), ...seal(aes, { batch: rules.batch, ruleset: DNA.ruleset, items }) };
  const sealed = { v: 1, ...seal(createHash("sha256").update(`dna-verdicts|${secret}`).digest(), { batch: rules.batch, ruleset: DNA.ruleset, population, drawn: rules, verdicts }) };
  return { bundle, sealed, count: items.length };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const [dir, out] = process.argv.slice(2);
  if (!dir || !out) { console.error("usage: node scripts/dna/sample.mjs <state dir> <out dir>"); process.exit(2); }
  const batch = JSON.parse(readFileSync(new URL("./labels-run.json", import.meta.url), "utf8")).batch || 1;
  const rules = SAMPLES[batch];
  let carried = new Set();
  try { carried = new Set(Object.keys(JSON.parse(readFileSync(new URL("../../dna/labels/batch-1.json", import.meta.url), "utf8")).labels)); } catch { /* batch 1 itself */ }
  const r = await buildSample(dir, { secret: process.env.AUTOPILOT_SECRET, rules, carried, pubPem: readFileSync(new URL("../../dna/labels/reviewer-pub.pem", import.meta.url), "utf8") });
  mkdirSync(out, { recursive: true });
  writeFileSync(join(out, `bundle-${rules.batch}.enc`), JSON.stringify(r.bundle));
  writeFileSync(join(out, `verdicts-${rules.batch}.enc`), JSON.stringify(r.sealed));
  console.log(`dna sample ${rules.batch}: sealed ${r.count} pairs (no verdict leaves the runner in the reviewer's file)`);
}
