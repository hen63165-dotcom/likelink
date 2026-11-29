// 🧾 The verification manifest for AI agents and engineers (the owner, 29.11: /.well-known/likelink-proof.json).
// One small public JSON file with what an outside checker needs and nothing about how a forecast is made: the
// public Ed25519 key the chain sealed on its first day, the newest sealed day's root and chain, whether that day
// locked forecasts or was sealed as NO_LOCK, the chain recomputed by the server (and how many records do not
// recompute: tampered_records_count), where the newest day's OpenTimestamps proof downloads, and two measures
// that exist only from graded records — V2's verified lead time and the existing radar's rolling Brier score.
// A measure with no graded record yet is null, with its count beside it; nothing is typed in. Pure: the route
// in index.js reads the rows and passes them in.
import { SITE } from "./io.js";

export const MANIFEST = Object.freeze({ spec: "likelink-proof/1", minBrierN: 100, minBrierDays: 10, brierH: 3 });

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

/** The manifest itself. `pulse`: pulseView's answer; `keyText`: the genesis book k's revealed text. */
export function manifestOf({ pulse = {}, keyText = null, keyDay = null, leads = [], board = null, latestOts = 0, now = Date.now() } = {}) {
  const key = keyLineOf(keyText, keyDay);
  const latest = pulse?.latest && DAY.test(String(pulse.latest.d)) ? pulse.latest : null;
  const lead = leadOf(leads);
  const brier = brierOf(board, now);
  return {
    spec: MANIFEST.spec,
    name: "LikeLink Radar V2",
    publisher: "LikeLink",
    site: `${SITE}/`,
    generated_at: new Date(now).toISOString(),
    public_key_ed25519: key ? key.pub : null,
    public_key_kid: key ? key.kid : null,
    public_key_sealed_on: key ? key.d : null,
    latest_date: latest ? latest.d : null,
    latest_sha256_root: latest && /^[0-9a-f]{64}$/.test(String(latest.root || "")) ? latest.root : null,
    latest_chain: latest ? latest.chain : null,
    latest_lock: latest ? latest.lock || null : null,
    sealed_days: Number(pulse?.sealedDays) || 0,
    first_date: pulse?.first || null,
    chain_ok: pulse?.chainOk ?? null,
    tampered_records_count: Number(pulse?.tampered) || 0,
    ots_proof_url: latest && latestOts > 0 ? `${SITE}/api/v2/ots/${latest.d}/0.ots` : null,
    ots_proofs: latest ? latestOts : 0,
    verify_url: latest ? `${SITE}/api/v2/verify/${latest.d}` : null,
    verified_lead_time_days: lead.value,
    verified_lead_time_n: lead.n,
    rolling_brier_score: brier.value,
    rolling_brier_n: brier.n,
    rolling_brier_since: brier.since,
    rolling_brier_of: "LikeLink radar V1, chance that an item's 30-day orders grow by its line within 3 days, graded record",
    browser_check: `${SITE}/v2`,
    feed: `${SITE}/api/v2/feed.xml`,
    sitemap: `${SITE}/sitemap-v2.xml`,
    llms: `${SITE}/llms.txt`,
    how: [
      "GET verify_url: the day's books (SHA-256 each), root, prev and chain.",
      "sha256 of 'v2root|<day>|v1' and one line '<book>=<sha256 or ->' per book in the order g7 g14 g30 a7 a14 a30 w v1 k i equals the root.",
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
