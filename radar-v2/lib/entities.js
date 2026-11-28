// 🧬 Entity resolution (layer 1): one product, one id. Different sellers list the same product under
// different titles, photos and prices; V2 gathers those listings under one canonical id (`lk_…`), so
// every signal of the product (orders, sellers, the world's searches) is counted once, in one place.
// The evidence is what V1 already measured (read only): the listing's own title and store photo, and
// their vectors from the open models V1 runs on its runner (embeds.json: the titles by meaning,
// all-MiniLM-L6-v2; look-embeds.json: the photos, MobileCLIP-S0). Nothing new is asked anywhere.
// Rules, strongest first (each kept with how it joined and a confidence):
//   photo         the same store photo (cosine ≥ samePhoto): sellers reuse the factory's pictures;
//   title+photo   a close title (≥ titlePhoto) and a close photo (≥ photoTitle);
//   title         a near-identical title by meaning (≥ sameTitle) and a price within ×maxPriceRatio;
//   exact title   the same normalized title (when no vector exists);
// all only inside the same shop area (category). An id, once given, is never moved (stable ids:
// lk_ + the founding listing's hash); a listing joins an entity only on the day it is first seen.
// Pure.
import { distinctPhrase, phraseCounts } from "../../src/lib/growth/freshRisers.js";
import { fnv32 } from "./config.js";

export const RESOLVE = Object.freeze({
  samePhoto: 0.95,
  titlePhoto: 0.86,
  photoTitle: 0.88,
  sameTitle: 0.95, // 28.11, the first real run: joins between 0.92 and 0.95 were mostly two products of one kind (briefcases, rings, ear muffs)
  maxPriceRatio: 3,
  photoVeto: 0.75, // a title-only join is refused when both photos are read and look this different
  maxPerArea: 4000, // entities compared per area (the strongest first)
});

const B32 = "abcdefghijkmnpqrstuvwxyz23456789"; // no 0/o/1/l
const b32 = (n, len) => { let s = ""; let x = n >>> 0; for (let i = 0; i < len; i++) { s += B32[x & 31]; x = Math.floor(x / 32); } return s; };

/** The canonical id of an entity founded by `source:id` (deterministic; salt only on a collision). */
export function entityId(source, id, salt = 0) {
  const k = `${source}:${id}${salt ? `#${salt}` : ""}`;
  return `lk_${b32(fnv32(k), 5)}${b32(fnv32(`v2|${k}`), 5)}`;
}
export const isEntityId = (s) => /^lk_[a-z2-9]{10}$/.test(String(s || ""));

/** int8 base64 (V1's radar-embed.mjs cache) → a float vector; null for anything unreadable. */
export function decodeVector(s) {
  if (typeof s !== "string" || !s) return null;
  try {
    const raw = typeof Buffer !== "undefined" ? Buffer.from(s, "base64") : Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
    if (!raw.length) return null;
    const v = new Int8Array(raw.buffer, raw.byteOffset, raw.length);
    return Float32Array.from(v, (x) => x / 127);
  } catch { return null; }
}

/** The vectors of a V1 cache ({ model, vecs: { id: base64 } }), decoded, normalized. */
export function vectorsOf(cache) {
  const out = {};
  const vecs = cache?.vecs && typeof cache.vecs === "object" ? cache.vecs : {};
  for (const [id, s] of Object.entries(vecs)) { const v = decodeVector(s); if (v) out[id] = unit(v); }
  return out;
}

function unit(v) {
  let s = 0;
  for (let i = 0; i < v.length; i++) s += v[i] * v[i];
  const n = Math.sqrt(s) || 1;
  const out = new Float32Array(v.length);
  for (let i = 0; i < v.length; i++) out[i] = v[i] / n;
  return out;
}
function cos(a, b) {
  if (!a || !b || a.length !== b.length) return null;
  let s = 0;
  for (let i = 0; i < a.length; i++) s += a[i] * b[i];
  return s;
}
class Centroid {
  constructor(dim) { this.sum = new Float32Array(dim); this.n = 0; this.u = null; }
  add(v) { for (let i = 0; i < v.length; i++) this.sum[i] += v[i]; this.n++; this.u = null; }
  get vec() { if (!this.n) return null; if (!this.u) this.u = unit(this.sum); return this.u; }
}

export const normTitle = (t) => String(t || "").toLowerCase().normalize("NFKD").replace(/[^\p{L}\p{N}]+/gu, " ").replace(/\s+/g, " ").trim();

/**
 * Today's registry from yesterday's and today's pool (V1's fresh.json). Returns the registry and what
 * happened today (joined by rule, founded, kept). `titleVecs` / `photoVecs`: id → unit vector.
 */
export function resolveEntities(registry = {}, pool = {}, { titleVecs = {}, photoVecs = {}, today, rules = RESOLVE } = {}) {
  const entities = { ...(registry.entities || {}) };
  const of = { ...(registry.of || {}) };
  const today_ = { founded: 0, joined: { photo: 0, "title+photo": 0, title: 0, "exact title": 0 }, kept: 0, pool: 0, vetoed: 0, check: { titleJoins: [], photoJoins: [] } };
  const items = Object.values(pool && typeof pool === "object" ? pool : {}).filter((e) => e && /^\d{6,20}$/.test(String(e.id)) && e.title);
  today_.pool = items.length;
  const df = phraseCounts(items.map((e) => e.title));
  const byId = new Map(items.map((e) => [String(e.id), e]));

  // The correction, never silent: a member that joined by its title alone and whose photo, read
  // since, looks different from the founder's (cosine under photoVeto) leaves for its own entity.
  // The move is an event in the append-only log; sealed sheets keep their item numbers, so no grade
  // changes.
  const events = [...(Array.isArray(registry.events) ? registry.events : [])];
  today_.split = 0;
  for (const [eid, ent] of Object.entries(entities)) {
    const fp = photoVecs[ent.founder];
    if (!fp) continue;
    for (const m of [...(ent.members || [])]) {
      if (m === ent.founder || of[m]?.how !== "title" || !photoVecs[m]) continue;
      const pc = cos(fp, photoVecs[m]);
      if (pc === null || pc >= rules.photoVeto) continue;
      let salt = 0;
      let nid = entityId("ae", m);
      while (entities[nid]) nid = entityId("ae", m, ++salt);
      entities[eid] = { ...entities[eid], members: entities[eid].members.filter((x) => x !== m) };
      const it = byId.get(String(m));
      entities[nid] = { id: nid, category: ent.category, phrase: it ? distinctPhrase(it.title, df) : ent.phrase, first: today, founder: m, members: [m] };
      of[m] = { e: nid, how: "founder", conf: 1, at: today };
      events.push({ d: today, kind: "split", from: eid, to: nid, member: m, why: "photo", pc: Math.round(pc * 1000) / 1000 });
      today_.split++;
    }
  }

  // The entities of every area, with their centroids from the members still in today's pool.
  const area = new Map();
  const cent = new Map();
  const areaOf = (c) => { if (!area.has(c)) area.set(c, []); return area.get(c); };
  for (const [eid, ent] of Object.entries(entities)) {
    const c = { t: null, p: null, prices: [], titles: new Set() };
    for (const m of ent.members || []) {
      const it = byId.get(String(m));
      if (!it) continue;
      const tv = titleVecs[m]; const pv = photoVecs[m];
      if (tv) { c.t ||= new Centroid(tv.length); c.t.add(tv); }
      if (pv) { c.p ||= new Centroid(pv.length); c.p.add(pv); }
      if (Number.isFinite(it.price) && it.price > 0) c.prices.push(it.price);
      c.titles.add(normTitle(it.title));
    }
    cent.set(eid, c);
    areaOf(ent.category || "").push(eid);
  }
  for (const id of byId.keys()) if (of[id]) today_.kept++;

  const fresh = items.filter((e) => !of[String(e.id)]).sort((a, b) => (Number(b.orders) || 0) - (Number(a.orders) || 0) || (String(a.id) < String(b.id) ? -1 : 1));
  for (const it of fresh) {
    const id = String(it.id);
    const cat = String(it.category || "");
    const tv = titleVecs[id] || null;
    const pv = photoVecs[id] || null;
    const nt = normTitle(it.title);
    let best = null;
    for (const eid of (area.get(cat) || []).slice(0, rules.maxPerArea)) {
      const c = cent.get(eid);
      const tc = tv && c.t ? cos(tv, c.t.vec) : null;
      const pc = pv && c.p ? cos(pv, c.p.vec) : null;
      const med = c.prices.length ? [...c.prices].sort((a, b) => a - b)[Math.floor(c.prices.length / 2)] : null;
      const priceOk = !(Number.isFinite(it.price) && it.price > 0 && med) || Math.max(it.price, med) / Math.min(it.price, med) <= rules.maxPriceRatio;
      let how = null; let conf = 0;
      if (pc !== null && pc >= rules.samePhoto) { how = "photo"; conf = pc; }
      else if (tc !== null && pc !== null && tc >= rules.titlePhoto && pc >= rules.photoTitle) { how = "title+photo"; conf = (tc + pc) / 2; }
      else if (tc !== null && tc >= rules.sameTitle && priceOk) {
        // The photos are the independent witness: two listings whose titles read alike but whose
        // store photos look different are two products, never one.
        if (pc !== null && pc < rules.photoVeto) { today_.vetoed++; continue; }
        how = "title"; conf = tc;
      }
      else if (!tv && c.titles.has(nt)) { how = "exact title"; conf = 1; }
      if (how && (!best || conf > best.conf)) best = { eid, how, conf, tc, pc };
    }
    if (best) {
      // The quality check, counts only: for every title join, how alike the photos are when both
      // were read; for every photo join, how alike the titles are.
      if (best.how === "title" && best.pc !== null) today_.check.titleJoins.push(best.pc);
      if (best.how === "photo" && best.tc !== null) today_.check.photoJoins.push(best.tc);
      const ent = entities[best.eid];
      entities[best.eid] = { ...ent, members: [...(ent.members || []), id] };
      of[id] = { e: best.eid, how: best.how, conf: Math.round(best.conf * 1000) / 1000, at: today };
      today_.joined[best.how]++;
      const c = cent.get(best.eid);
      if (tv) { c.t ||= new Centroid(tv.length); c.t.add(tv); }
      if (pv) { c.p ||= new Centroid(pv.length); c.p.add(pv); }
      if (Number.isFinite(it.price) && it.price > 0) c.prices.push(it.price);
      c.titles.add(nt);
      continue;
    }
    let salt = 0;
    let eid = entityId("ae", id);
    while (entities[eid]) eid = entityId("ae", id, ++salt);
    entities[eid] = { id: eid, category: cat, phrase: distinctPhrase(it.title, df), first: today, founder: id, members: [id] };
    of[id] = { e: eid, how: "founder", conf: 1, at: today };
    today_.founded++;
    const c = { t: null, p: null, prices: [], titles: new Set([nt]) };
    if (tv) { c.t = new Centroid(tv.length); c.t.add(tv); }
    if (pv) { c.p = new Centroid(pv.length); c.p.add(pv); }
    if (Number.isFinite(it.price) && it.price > 0) c.prices.push(it.price);
    cent.set(eid, c);
    areaOf(cat).push(eid);
  }
  const q = (xs) => { const a = [...xs].sort((x, y) => x - y); return a.length ? { n: a.length, p10: r2(a[Math.floor(a.length * 0.1)]), median: r2(a[Math.floor(a.length / 2)]), under85: a.filter((x) => x < 0.85).length } : { n: 0 }; };
  today_.check = { titleJoinsPhoto: q(today_.check.titleJoins), photoJoinsTitle: q(today_.check.photoJoins) };
  // The quality check over the whole registry: every member joined by its title, against its
  // founder's photo when both were read (counts only).
  const all = [];
  for (const ent of Object.values(entities)) { const fp = photoVecs[ent.founder]; if (!fp) continue; for (const m of ent.members || []) if (m !== ent.founder && of[m]?.how === "title" && photoVecs[m]) all.push(cos(fp, photoVecs[m])); }
  today_.check.registryTitlePhoto = q(all);
  return { registry: { v: 1, entities, of, events: events.slice(-5000) }, today: today_ };
}
const r2 = (x) => Math.round(x * 100) / 100;

/**
 * The phrases an entity answers to today (its founding phrase and its members' most specific names in
 * today's pool), for the lookups in V1's world-gap and listing-count readings.
 */
export function entityPhrases(ent, pool = {}, df = null) {
  const out = new Set();
  if (ent?.phrase) out.add(String(ent.phrase).toLowerCase());
  const d = df || phraseCounts(Object.values(pool || {}).map((e) => e?.title));
  for (const m of ent?.members || []) { const it = pool?.[m]; if (it?.title) { const p = distinctPhrase(it.title, d); if (p) out.add(p.toLowerCase()); } }
  return [...out];
}

/** Totals for the run log (never a title or an id). */
export function registryStats(registry = {}) {
  const ents = Object.values(registry.entities || {});
  const sizes = ents.map((e) => (e.members || []).length);
  const multi = sizes.filter((n) => n > 1);
  return { entities: ents.length, listings: sizes.reduce((s, n) => s + n, 0), multi: multi.length, biggest: sizes.length ? Math.max(...sizes) : 0, inMulti: multi.reduce((s, n) => s + n, 0) };
}
