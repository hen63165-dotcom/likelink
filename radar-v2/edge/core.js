// 🔗 The radar-v2 Edge Function's core (stage 6), deployed 29.11 after the owner's go-live yes. Pure, so the same code is
// tested in Node and runs in Supabase's Deno. The function is a NEW Edge Function (`radar-v2`), never
// the existing `api`; Vercel reaches it through vercel.json rewrites only (no new Vercel function).
//   /go/<token>            the smart link: the token's checked store links in order (failover), the
//                          bandit's variant, AliExpress's own sub-tracking parameters added, one click
//                          event (a daily-salted visitor hash, never an IP), a 302;
//   /api/v2/verify/<id>    the proof of one sealed day or claim: hashes, chain, signature, timestamps —
//                          never a score, a weight or a reason (the black box);
//   honeypot paths         addresses no person ever reaches (not linked anywhere a person sees); a hit
//                          marks the visitor hash and the rate limiter blocks it.
// Nothing here invents a click, a lead or a sale; a number is shown only from 30 real clicks up.

export const GO = Object.freeze({
  hosts: /^(?:[a-z0-9-]+\.)*(?:aliexpress\.com|aliexpress\.us|s\.click\.aliexpress\.com|a\.aliexpress\.com)$/i,
  campaign: "ll2v2",
  minClicks: 30, // a CVR or EPC is never shown under this
  exploreFloor: 0.1, // every variant keeps at least this share while the bandit learns
});

const B32 = "abcdefghijkmnpqrstuvwxyz23456789";

/** A new token: 10 random letters and 2 check letters (an HMAC prefix), so a made-up token is refused before any read. */
export async function makeToken(random, hmac) {
  const bytes = random(10);
  const body = Array.from(bytes, (b) => B32[b % 32]).join("");
  return body + (await check(body, hmac));
}
async function check(body, hmac) {
  const mac = await hmac(`v2-token|${body}`);
  return B32[mac[0] % 32] + B32[mac[1] % 32];
}
export async function tokenOk(token, hmac) {
  if (!/^[a-z2-9]{12}$/.test(String(token || ""))) return false;
  return (await check(token.slice(0, 10), hmac)) === token.slice(10);
}

/**
 * AliExpress's own sub-tracking parameters on a store link: `af` (the sub-affiliate id: the channel),
 * `dp` (the V2 token) and `cn` (the campaign), as AliExpress Portals' help page names them. Whether the
 * order report returns them is checked on the first real order; until then the order is matched by
 * item and time, labelled MATCHED_BY_ITEM_TIME, never VERIFIED.
 */
export function withTracking(url, { token, channel, campaign = GO.campaign } = {}) {
  let u;
  try { u = new URL(String(url)); } catch { return null; }
  if (u.protocol !== "https:" || !GO.hosts.test(u.hostname)) return null;
  if (channel && /^[a-z0-9_]{2,24}$/.test(channel)) u.searchParams.set("af", channel);
  if (token && /^[a-z2-9]{12}$/.test(token)) u.searchParams.set("dp", token);
  if (campaign) u.searchParams.set("cn", campaign);
  return u.toString();
}

/** The first destination still healthy (failover): a link marked broken or over its price ceiling is skipped. */
export function pickDestination(destinations = []) {
  for (const d of Array.isArray(destinations) ? destinations : []) {
    if (!d || d.state === "BROKEN" || d.state === "PRICE_OVER_CEILING" || d.state === "UNAVAILABLE") continue;
    if (withTracking(d.url, {})) return d;
  }
  return null;
}

/** A seeded uniform in [0, 1) (mulberry32) — the bandit's draws are reproducible from the token and the minute. */
export function rng(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
// A Beta(a, b) draw for integer-ish a, b via two Gamma draws (Marsaglia–Tsang).
function gamma(k, r) {
  if (k < 1) return gamma(k + 1, r) * Math.pow(r(), 1 / k);
  const d = k - 1 / 3; const c = 1 / Math.sqrt(9 * d);
  for (;;) {
    let x; let v;
    do { const u1 = r(); const u2 = r(); x = Math.sqrt(-2 * Math.log(u1 || 1e-12)) * Math.cos(2 * Math.PI * u2); v = 1 + c * x; } while (v <= 0);
    v = v * v * v;
    const u = r();
    if (u < 1 - 0.0331 * x ** 4 || Math.log(u) < 0.5 * x * x + d * (1 - v + Math.log(v))) return d * v;
  }
}
const beta = (a, b, r) => { const x = gamma(a, r); return x / (x + gamma(b, r)); };

/**
 * The bandit: Thompson sampling over a kit's variants on their real clicks and conversions (Beta(1 +
 * conversions, 1 + clicks − conversions)), with an exploration floor so no variant is starved while
 * the evidence is thin. Returns the variant index.
 */
export function chooseArm(arms = [], r = Math.random, { floor = GO.exploreFloor } = {}) {
  const n = arms.length;
  if (!n) return null;
  if (r() < floor) return Math.floor(r() * n);
  let best = 0; let bestDraw = -1;
  arms.forEach((a, i) => {
    const clicks = Math.max(0, Number(a?.clicks) || 0); const conv = Math.min(clicks, Math.max(0, Number(a?.conv) || 0));
    const draw = beta(1 + conv, 1 + clicks - conv, r);
    if (draw > bestDraw) { bestDraw = draw; best = i; }
  });
  return best;
}

/** CVR and EPC of a variant or a channel — only from GO.minClicks real clicks; below that, null. */
export function rates({ clicks = 0, purchases = 0, commission = 0 } = {}, { min = GO.minClicks } = {}) {
  if (!(clicks >= min)) return { clicks, cvr: null, epc: null, note: `under ${min} clicks` };
  return { clicks, cvr: Math.round((purchases / clicks) * 10_000) / 100, epc: Math.round((commission / clicks) * 100) / 100 };
}

// The books whose revealed text the endpoint returns: the key, V1's root, the input gate's decision, the day's
// Merkle root (m), the release (r) and the claims after their reveal day. The weights book stays a hash here (its
// text is in the public ledger file).
export const TEXT_BOOKS = /^(k|v1|i|m|r|g(?:3|7|14|30)|a(?:7|14|30)|t(?:3|7|14))$/;

/** The proof of one sealed day, as anyone may see it: never a score, a weight or a reason. */
export function verifyView(entry, { book = null, line = null } = {}) {
  if (!entry || !/^\d{4}-\d{2}-\d{2}$/.test(String(entry.d))) return { found: false };
  const books = Object.fromEntries(Object.entries(entry.books || {}).map(([b, x]) => [b, { sha256: x.sha, lines: x.lines }]));
  const revealed = entry.revealed && book && typeof entry.revealed[book] === "string" ? entry.revealed[book] : null;
  return {
    found: true,
    d: entry.d,
    root: entry.root,
    prev: entry.prev,
    chain: entry.chain,
    books,
    signature: entry.sig ? { alg: entry.sig.alg, kid: entry.sig.kid, b64: entry.sig.b64 } : null,
    timestamps: (entry.ots || []).map((o) => ({ calendar: o.cal, ots_b64: o.b64 })),
    ...(book ? { book, revealed: revealed !== null, ...(revealed !== null && TEXT_BOOKS.test(book) ? { text: revealed.slice(0, 200_000) } : {}), ...(revealed !== null && line ? { lineFound: revealed.split("\n").includes(line) } : {}) } : {}),
    how: "sha256(book text) = books[book].sha256; sha256(rootText) = root; sha256('likelink2-radar-v2|chain|' + d + '|' + root + '|' + prev) = chain; the signature over 'likelink2-radar-v2|chain|v1|' + d + '|' + chain checks with the key in the genesis book k; each .ots proof checks at opentimestamps.org.",
  };
}

// Honeypots: paths no person reaches (robots.txt disallows them and no page links them).
export const HONEYPOTS = Object.freeze(["/api/v2/export/all", "/api/v2/weights", "/api/v2/internal/dump"]);
export const isHoneypot = (path) => HONEYPOTS.includes(String(path || "").replace(/\/+$/, ""));

/** A token bucket per visitor hash (in memory, per instance): `rate` a minute, bursts up to `burst`. */
export function limiter({ rate = 30, burst = 10, blockMs = 3_600_000 } = {}) {
  const b = new Map();
  return {
    take(key, now = Date.now()) {
      const s = b.get(key) || { t: now, tokens: burst, blockedUntil: 0 };
      if (s.blockedUntil > now) { b.set(key, s); return { ok: false, why: "blocked" }; }
      s.tokens = Math.min(burst, s.tokens + ((now - s.t) / 60_000) * rate);
      s.t = now;
      if (s.tokens < 1) { b.set(key, s); return { ok: false, why: "rate" }; }
      s.tokens -= 1;
      b.set(key, s);
      return { ok: true };
    },
    block(key, now = Date.now()) { const s = b.get(key) || { t: now, tokens: 0 }; s.blockedUntil = now + blockMs; b.set(key, s); },
  };
}
