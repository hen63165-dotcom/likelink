#!/usr/bin/env node
// 🪞 V2's ledger mirror (stage 6; the owner, 29.11: "כן לטבלאות", "כן לפונקציה ולנתיבים"). After a main
// run sealed its day and kept its state on the `radar-v2` release, this sends what V2 sealed to V2's
// OWN Edge Function (`radar-v2`, never `api`), which writes only v2_* tables:
//   ledger       every sealed day's public entry (hashes, chain, proofs, signature)
//   reveals      the texts already past their reveal day (the same ones the public ledger shows)
//   entities     the entities the predictions name (id, area, founder listing, first day)
//   predictions  the open and graded claims of the last WINDOW days, as claims only: the basket and
//                its base orders (growth) or the phrase and its world base (arrival) — never a score,
//                a soft audit flag or a weight
//   outcomes     their grades (HIT / MISS / UNREAD, the measured change, the lead)
// Every write is insert-or-ignore on the row's own key, so a resend changes nothing already stored
// (the ledger tables are append-only in the database too). Nothing here reads or writes V1.
// Usage: node scripts/radar-v2/ingest.mjs <v2Dir>   (AUTOPILOT_SECRET in the environment; main only)
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { addDays, isDay } from "../../radar-v2/lib/config.js";

export const V2_EDGE = "https://vjitiuirqfysexsxdxqx.supabase.co/functions/v1/radar-v2";
export const WINDOW = 40; // days of predictions resent each run (covers the 30-day horizon + grace)
const CHUNK = 1500;
const ENTITY = /^lk_[a-z2-9]{10}$/;

const read = (dir, f, fallback) => { const p = join(dir, f); return existsSync(p) ? JSON.parse(readFileSync(p, "utf8")) : fallback; };

/** A pick as a claim: what was said and what it is graded against, never how V2 ranked it. */
export function claimOf(p) {
  return p.kind === "g" || p.kind === "t"
    ? { rank: p.rank, basket: Array.isArray(p.basket) ? p.basket.map(String).slice(0, 50) : [], base: Number(p.base) || 0, ...(p.of ? { of: p.of } : {}), ...(p.kind === "g" && p.gold === true ? { gold: true, area: String(p.area || "").slice(0, 40) } : {}) }
    : { rank: p.rank, phrase: String(p.phrase || "").slice(0, 120), base: { searched: p.base?.searched ?? null, measured: p.base?.measured ?? null, state: p.base?.state ?? null } };
}

/** Everything to send, from the run's own files (pure apart from reading them). */
export function payloadOf({ pub = {}, preds = {}, registry = {}, signals = null } = {}, today, { window = WINDOW } = {}) {
  const days = (Array.isArray(pub.days) ? pub.days : []).filter((e) => isDay(e?.d));
  const ledger = days.map((e) => ({ d: e.d, root: e.root, prev: e.prev, chain: e.chain, books: e.books || {}, ots: Array.isArray(e.ots) ? e.ots : [], sig: e.sig || null }));
  const reveals = days.flatMap((e) => Object.entries(e.revealed || {}).filter(([, t]) => typeof t === "string" && t).map(([book, text]) => ({ d: e.d, book, text })));
  const from = addDays(today, -window);
  const all = [...(Array.isArray(preds.open) ? preds.open : []), ...(Array.isArray(preds.graded) ? preds.graded : [])]
    .filter((p) => isDay(p?.d) && p.d >= from && (p.kind === "g" || p.kind === "a" || p.kind === "t") && ENTITY.test(String(p.e || "")));
  const seen = new Set();
  const predictions = [];
  const outcomes = [];
  for (const p of all) {
    if (seen.has(p.id)) continue;
    seen.add(p.id);
    predictions.push({ id: p.id, d: p.d, kind: p.kind, h: p.h, contender: p.c, canonical_id: p.e, claim: claimOf(p), due: p.due, weights_version: p.wv?.version || null });
    // The inclusion proof travels with the grade (its line, salt and Merkle path), so one claim is provable alone.
    if (p.g?.r) outcomes.push({ prediction_id: p.id, result: p.g.r, pct: Number.isFinite(p.g.pct) ? p.g.pct : null, lead_days: Number.isFinite(p.g.lead) ? p.g.lead : null, graded_on: isDay(p.g.at) ? p.g.at : today, ...(proofRow(p.proof) ? { proof: proofRow(p.proof) } : {}) });
  }
  const ents = registry.entities || {};
  const entities = [...new Set(predictions.map((p) => p.canonical_id))].map((id) => {
    const e = ents[id];
    const first = predictions.find((p) => p.canonical_id === id);
    return { canonical_id: id, category: String(e?.category || ""), founder_id: String(e?.founder || first?.claim?.basket?.[0] || id), first_seen: isDay(e?.first) ? e.first : first.d };
  });
  // The calibration loop's report (sealed by the function in the vault, never stored in the clear).
  const report = signals && isDay(signals.d) && signals.ledger && typeof signals.ledger === "object" ? [{ d: signals.d, ledger: signals.ledger, proposals: Array.isArray(signals.proposals) ? signals.proposals.slice(0, 100) : [] }] : [];
  return { ledger, reveals, entities, predictions, outcomes, signals: report };
}

/** A claim's inclusion proof as stored (shape-checked; nothing but the claim's own line, salt and path). */
export function proofRow(x) {
  if (!x || !/^[gat]\d+$/.test(String(x.book)) || !Number.isInteger(x.i) || !/^[0-9a-f]{32}$/.test(String(x.salt)) || !/^[0-9a-f]{64}$/.test(String(x.leaf)) || !/^[0-9a-f]{64}$/.test(String(x.root))) return null;
  const path = (Array.isArray(x.path) ? x.path : []).filter((s) => /^[LR]:[0-9a-f]{64}$/.test(String(s))).slice(0, 40);
  return { d: x.d, book: x.book, i: x.i, line: String(x.line || "").slice(0, 2000), salt: x.salt, leaf: x.leaf, path, n: Number(x.n) || 0, root: x.root };
}

const chunks = (rows) => { const out = []; for (let i = 0; i < rows.length; i += CHUNK) out.push(rows.slice(i, i + CHUNK)); return out; };

/** Sends the payload in order (ledger → reveals → entities → predictions → outcomes → signals), one table per request. */
export async function sendAll(payload, { secret, fetchImpl = globalThis.fetch, base = V2_EDGE } = {}) {
  if (!secret || secret.length < 8) return { ok: false, why: "no_secret" };
  const sent = {};
  for (const table of ["ledger", "reveals", "entities", "predictions", "outcomes", "signals"]) {
    sent[table] = 0;
    for (const rows of chunks(payload[table] || [])) {
      const res = await fetchImpl(`${base}/api/v2/ingest`, { method: "POST", headers: { authorization: `Bearer ${secret}`, "content-type": "application/json", "user-agent": "likelink2-radar-v2-ingest/1" }, body: JSON.stringify({ [table]: rows }) });
      if (!res.ok) return { ok: false, why: `http_${res.status}`, table, sent };
      sent[table] += rows.length;
    }
  }
  return { ok: true, sent };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const dir = process.argv[2] || "v2-state";
  const today = new Date().toISOString().slice(0, 10);
  const payload = payloadOf({ pub: read(dir, "v2-ledger-public.json", {}), preds: read(dir, "v2-predictions.json", {}), registry: read(dir, "v2-entities.json", {}), signals: read(dir, "v2-signals.json", null) }, today);
  const counts = Object.fromEntries(Object.entries(payload).map(([k, v]) => [k, v.length]));
  console.log(`v2 mirror: to send ${JSON.stringify(counts)}`);
  const r = await sendAll(payload, { secret: process.env.AUTOPILOT_SECRET || "" });
  console.log(r.ok ? `v2 mirror: stored (insert or ignore) ${JSON.stringify(r.sent)}` : `v2 mirror: FAILED ${r.why}${r.table ? ` at ${r.table}` : ""} after ${JSON.stringify(r.sent || {})}`);
  if (!r.ok) process.exit(1);
}
