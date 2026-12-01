// 🧾 The verification manifest for AI agents and engineers (the owner, 29.11: /.well-known/likelink-proof.json).
// One small public JSON file with what an outside checker needs and nothing about how a forecast is made: the
// public Ed25519 key the chain sealed on its first day, the newest sealed day's root and chain, whether that day
// locked forecasts or was sealed as NO_LOCK, the chain recomputed by the server (and how many records do not
// recompute: tampered_records_count), where the newest day's OpenTimestamps proof downloads, and two measures
// that exist only from graded records — V2's verified lead time and the existing radar's rolling Brier score.
// A measure with no graded record yet is null, with its count beside it; nothing is typed in. Pure: the route
// in index.js reads the rows and passes them in.
import { SITE } from "./io.js";
import { BOOKS, RELEASE } from "../lib/registry.js";

// minSample: a measure from V2's own closed claims is printed only from this many on each side; below it the
// manifest says "building" with the count (the owner, 29.11: "מדגם בבנייה · N תחזיות סגורות", never a blown-up number).
export const MANIFEST = Object.freeze({ spec: "likelink-proof/1", minBrierN: 100, minBrierDays: 10, brierH: 3, minSample: 50 });

const DAY = /^\d{4}-\d{2}-\d{2}$/;
/** The key line sealed in the genesis book k (radar-v2/lib/ledger.js keyLine), with the day it was sealed. */
export function keyLineOf(text, d = null) {
  const m = /(?:^|\n)k\|(Ed25519)\|([0-9a-f]{16})\|([A-Za-z0-9+/=]{44})\|since=(\d{4}-\d{2}-\d{2})/.exec(String(text || ""));
  return m ? { alg: m[1], kid: m[2], pub: m[3], since: m[4], d: DAY.test(String(d || "")) ? d : m[4] } : null;
}
const median = (xs) => { const s = [...xs].sort((a, b) => a - b); const n = s.length; return n ? (n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2) : null; };

/** The existing radar's rolling Brier score from its public board (the same rule the home page uses), or null. */
export function brierOf(board, now = Date.now(), { rules = MANIFEST } = {}) {
  const ch = Array.isArray(board?.promise?.chance) ? board.promise.chance.find((c) => c?.h === rules.brierH) : null;
  const since = DAY.test(String(board?.promise?.chanceSince || "")) ? board.promise.chanceSince : null;
  const days = since ? Math.floor((now - Date.parse(`${since}T00:00:00Z`)) / 86_400_000) : 0;
  const n = Number(ch?.n) || 0;
  const ok = ch && n >= rules.minBrierN && Number.isFinite(Number(ch.brier)) && days >= rules.minBrierDays;
  return { value: ok ? Math.round(Number(ch.brier) * 1000) / 1000 : null, n, since, horizon_days: rules.brierH };
}

/** V2's verified lead time: the median days from the sealed lock to the market's arrival over its graded hits. */
export function leadOf(rows = []) {
  const leads = (Array.isArray(rows) ? rows : []).map((r) => Number(r?.lead_days)).filter((x) => Number.isFinite(x) && x >= 0);
  return { value: leads.length ? median(leads) : null, n: leads.length };
}

/**
 * V2's own graded record from the outcome rows ({ result, v2_predictions: { kind, h, contender } }): per growth
 * horizon each contender's hits of closed claims (HIT or MISS; UNREAD never counted), and the traps held.
 */
export function closedRecord(rows = []) {
  const growth = {};
  const trap = { held: 0, closed: 0 };
  let closedV2 = 0;
  for (const r of Array.isArray(rows) ? rows : []) {
    const p = r?.v2_predictions;
    if (!p || (r.result !== "HIT" && r.result !== "MISS")) continue;
    if (p.contender === "v2") closedV2 += 1;
    if (p.kind === "t" && p.contender === "v2") { trap.closed += 1; if (r.result === "HIT") trap.held += 1; continue; }
    if (p.kind !== "g") continue;
    const h = String(p.h);
    const c = ((growth[h] ||= {})[p.contender] ||= { hits: 0, closed: 0 });
    c.closed += 1;
    if (r.result === "HIT") c.hits += 1;
  }
  return { growth, trap, closedV2 };
}

/** The alpha spread in points (V2's hit share minus chance's, pooled over the growth horizons) once both sides
 *  have minSample closed claims; otherwise null with the counts ("building"). */
export function spreadOf(rec, { rules = MANIFEST } = {}) {
  const sum = (c) => Object.values(rec?.growth || {}).reduce((s, x) => ({ hits: s.hits + (x[c]?.hits || 0), closed: s.closed + (x[c]?.closed || 0) }), { hits: 0, closed: 0 });
  const v = sum("v2"); const r = sum("random"); const k = sum("rank");
  const ok = v.closed >= rules.minSample && r.closed >= rules.minSample;
  const rate = (x) => (x.closed ? (x.hits / x.closed) * 100 : null);
  return {
    value: ok ? Math.round((rate(v) - rate(r)) * 10) / 10 : null,
    versus_ranking: ok && k.closed >= rules.minSample ? Math.round((rate(v) - rate(k)) * 10) / 10 : null,
    n_v2: v.closed, n_chance: r.closed, n_ranking: k.closed, status: ok ? "measured" : "building",
  };
}

/** The manifest itself. `pulse`: pulseView's answer; `keyText`: the genesis book k's revealed text. */
export function manifestOf({ pulse = {}, keyText = null, keyDay = null, leads = [], board = null, latestOts = 0, closed = [], now = Date.now() } = {}) {
  const key = keyLineOf(keyText, keyDay);
  const latest = pulse?.latest && DAY.test(String(pulse.latest.d)) ? pulse.latest : null;
  const lead = leadOf(leads);
  const brier = brierOf(board, now);
  const rec = closedRecord(closed);
  const spread = spreadOf(rec);
  const trapOk = rec.trap.closed >= MANIFEST.minSample;
  return {
    spec: MANIFEST.spec,
    name: "LikeLink Radar V2",
    publisher: "LikeLink",
    site: `${SITE}/`,
    generated_at: new Date(now).toISOString(),
    engine_version: RELEASE.engine,
    creative_version: RELEASE.creative,
    security_version: RELEASE.security,
    ledger_format: RELEASE.format,
    sealed_release: latest?.release || null,
    public_key_ed25519: key ? key.pub : null,
    public_key_kid: key ? key.kid : null,
    public_key_sealed_on: key ? key.d : null,
    latest_date: latest ? latest.d : null,
    latest_sha256_root: latest && /^[0-9a-f]{64}$/.test(String(latest.root || "")) ? latest.root : null,
    latest_chain: latest ? latest.chain : null,
    // The same value under the name the owner's spec gives it (29.11: "latest_chain_root").
    latest_chain_root: latest ? latest.chain : null,
    latest_lock: latest ? latest.lock || null : null,
    latest_merkle_root: latest?.merkle?.root || null,
    latest_merkle_leaves: latest?.merkle ? latest.merkle.leaves : null,
    sealed_days: Number(pulse?.sealedDays) || 0,
    unbroken_chain_days: Number(pulse?.unbrokenDays) || 0,
    first_date: pulse?.first || null,
    chain_ok: pulse?.chainOk ?? null,
    tampered_records_count: Number(pulse?.tampered) || 0,
    bundle_url: latest ? `${SITE}/api/v2/bundle/${latest.d}` : null,
    ots_proof_url: latest && latestOts > 0 ? `${SITE}/api/v2/ots/${latest.d}/0.ots` : null,
    ots_proofs: latest ? latestOts : 0,
    verify_url: latest ? `${SITE}/api/v2/verify/${latest.d}` : null,
    verified_lead_time_days: lead.value,
    verified_lead_time_n: lead.n,
    rolling_brier_score: brier.value,
    rolling_brier_n: brier.n,
    rolling_brier_since: brier.since,
    rolling_brier_of: "LikeLink radar V1, chance that an item's 30-day orders grow by its line within 3 days, graded record",
    verified_alpha_spread: spread.value,
    verified_alpha_spread_vs_ranking: spread.versus_ranking,
    verified_alpha_spread_of: "points: Radar V2's hit share minus chance's (the same day's hash order, same pool, same rule), closed growth claims of every horizon",
    sample_size_closed: rec.closedV2,
    sample_status: spread.status,
    sample_min: MANIFEST.minSample,
    trap_accuracy: trapOk ? Math.round((rec.trap.held / rec.trap.closed) * 1000) / 10 : null,
    trap_closed: rec.trap.closed,
    browser_check: `${SITE}/v2`,
    feed: `${SITE}/api/v2/feed.xml`,
    sitemap: `${SITE}/sitemap-v2.xml`,
    llms: `${SITE}/llms.txt`,
    openapi: `${SITE}/.well-known/likelink-proof.openapi.json`,
    verifier_cli: "https://raw.githubusercontent.com/hen63165-dotcom/likelink/main/scripts/radar-v2/verify-bundle.mjs",
    how: [
      "GET verify_url: the day's books (SHA-256 each), root, prev and chain.",
      `sha256 of 'v2root|<day>|v${RELEASE.format}' and one line '<book>=<sha256 or ->' per book in the order ${BOOKS.join(" ")} equals the root.`,
      "Book m holds the day's Merkle root over every claim as a salted leaf: sha256('v2leaf|<day>|<book>|<salt>|<line>'), nodes sha256('v2node|<left>|<right>'). A graded claim's bundle proves it alone.",
      "sha256 of 'likelink2-radar-v2|chain|<day>|<root>|<prev>' equals the chain; prev is the day before's chain (64 zeros on the first day).",
      "The Ed25519 signature over 'likelink2-radar-v2|chain|v1|<day>|<chain>' checks with public_key_ed25519.",
      "ots_proof_url is an OpenTimestamps proof of the chain; opentimestamps.org verifies it against a Bitcoin block.",
      "A NO_LOCK day is sealed with its input book only: no forecast was locked or graded that morning.",
    ],
  };
}

/** One OpenTimestamps proof of a sealed day as file bytes, or null. */
export function otsBytes(row, n) {
  const o = Array.isArray(row?.ots) ? row.ots[n] : null;
  if (!o || typeof o.b64 !== "string" || o.b64.length > 20_000) return null;
  try { return Uint8Array.from(atob(o.b64), (c) => c.charCodeAt(0)); } catch { return null; }
}

/** The public verification API as OpenAPI 3.1 (/.well-known/likelink-proof.openapi.json): read-only routes that return
 *  commitments and graded results only. Nothing here describes how a forecast is made. */
export function openApiOf() {
  const day = { name: "day", in: "path", required: true, schema: { type: "string", pattern: "^\\d{4}-\\d{2}-\\d{2}$" } };
  const ok = (description) => ({ 200: { description, content: { "application/json": { schema: { type: "object" } } } }, 404: { description: "not_sealed / not_found (a fixed code)" } });
  return {
    openapi: "3.1.0",
    info: { title: "LikeLink Radar V2 · public verification API", version: RELEASE.engine, description: "Commitments (SHA-256 roots, the hash chain, Merkle roots, Ed25519 signatures, OpenTimestamps proofs) and graded results only. Every answer can be recomputed offline with scripts/radar-v2/verify-bundle.mjs." },
    servers: [{ url: SITE }],
    paths: {
      "/.well-known/likelink-proof.json": { get: { summary: "The verification manifest", responses: ok("engine_version, public_key_ed25519, latest_sha256_root, latest_chain_root, latest_merkle_root, unbroken_chain_days, ots_proof_url, verified_alpha_spread, verified_lead_time_days, rolling_brier_score, sample_size_closed, trap_accuracy, tampered_records_count") } },
      "/api/v2/pulse": { get: { summary: "Sealed days, the newest day, the chain recomputed, the running release", responses: ok("pulse") } },
      "/api/v2/release": { get: { summary: "The running release, its changelog and the core registry's SHA-256", responses: ok("release") } },
      "/api/v2/verify/{day}": { get: { summary: "One sealed day: books' SHA-256, root, chain, signature, timestamps; ?book= returns a revealed text", parameters: [day, { name: "book", in: "query", schema: { type: "string" } }], responses: ok("day") } },
      "/api/v2/bundle/{day}": { get: { summary: "The offline proof bundle of a sealed day (likelink-proof-bundle/1)", parameters: [day], responses: ok("bundle") } },
      "/api/v2/proofs/{day}": { get: { summary: "The graded claims of a day that can be proven alone", parameters: [day], responses: ok("claims") } },
      "/api/v2/proof/{day}/{leaf}": { get: { summary: "One graded claim's proof bundle: its line, salt and Merkle path", parameters: [day, { name: "leaf", in: "path", required: true, schema: { type: "integer", minimum: 0 } }], responses: ok("bundle") } },
      "/api/v2/ots/{day}/{n}.ots": { get: { summary: "An OpenTimestamps proof of the day's chain: the complete one once its block is verified, else the pending one sealed that morning", parameters: [day, { name: "n", in: "path", required: true, schema: { type: "integer", minimum: 0, maximum: 4 } }], responses: { 200: { description: "application/octet-stream" }, 404: { description: "not_sealed" } } } },
      "/api/v2/anchors": { get: { summary: "Which Bitcoin block each sealed day's proof is inside, checked against the block's own Merkle root", responses: ok("anchors") } },
      "/api/v2/feed.xml": { get: { summary: "Atom feed of sealed days and graded horizons", responses: { 200: { description: "application/atom+xml" } } } },
    },
  };
}