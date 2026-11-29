// 🔐 The home's zero-trust check (the owner, 29.11: "מאמת קריפטוגרפי חי בצד הדפדפן"): the visitor's own browser
// (Web Crypto only) reads the sealed book straight from the public database rows (the anon read that RLS allows on
// the ledger and its revealed texts; the site's own API is not asked) and recomputes, locally:
//   1. the chain: every day's root from its books' hashes, every link from the root and the day before;
//   2. the signature: the newest day's Ed25519 signature with the key the chain itself sealed on its first day;
//   3. the Bitcoin anchoring: whether each OpenTimestamps proof already holds a Bitcoin block attestation
//      (upgraded) or still waits at its calendar (pending); opentimestamps.org checks the block itself.
// The formats below are the V2 ledger library's own, byte for byte (tests/v2Verify.test.mjs keeps them equal).
// Format 2 (from the first seal, 30.11.2026): the registry's order (a test keeps this copy equal to it).
export const BOOKS = Object.freeze(["g3", "g7", "g14", "g30", "a7", "a14", "a30", "t3", "t7", "t14", "w", "v1", "k", "i", "m", "r"]);
export const GENESIS = "0".repeat(64);
const HEX = /^[0-9a-f]{64}$/;
const DAY = /^\d{4}-\d{2}-\d{2}$/;

export const rootText = (d, shas = {}) => [`v2root|${d}|v2`, ...BOOKS.map((b) => `${b}=${HEX.test(String(shas[b] || "")) ? shas[b] : "-"}`)].join("\n");
export const chainText = (d, root, prev) => `likelink2-radar-v2|chain|${d}|${root}|${prev}`;
export const signMessage = (d, chain) => `likelink2-radar-v2|chain|v1|${d}|${chain}`;

const enc = new TextEncoder();
const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
const fromB64 = (s) => Uint8Array.from(atob(String(s).replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
export const sha256hex = async (t) => hex(await crypto.subtle.digest("SHA-256", enc.encode(t)));

/** The key line sealed in the genesis book `k`. */
export function keyFromText(t) {
  const m = /(?:^|\n)k\|(Ed25519)\|([0-9a-f]{16})\|([A-Za-z0-9+/=]{44})\|since=(\d{4}-\d{2}-\d{2})/.exec(String(t || ""));
  return m ? { alg: m[1], kid: m[2], pub: m[3], since: m[4] } : null;
}

// The OpenTimestamps Bitcoin block-header attestation tag (opentimestamps BitcoinBlockHeaderAttestation).
const BTC_TAG = [0x05, 0x88, 0x96, 0x0d, 0x73, 0xd7, 0x19, 0x01];
/** Whether an .ots proof (base64) already carries a Bitcoin attestation. */
export function otsAnchored(b64) {
  let b;
  try { b = fromB64(b64); } catch { return false; }
  outer: for (let i = 0; i + BTC_TAG.length <= b.length; i++) {
    for (let j = 0; j < BTC_TAG.length; j++) if (b[i + j] !== BTC_TAG[j]) continue outer;
    return true;
  }
  return false;
}

/**
 * The three checks over ledger rows (oldest first, as the database stores them: { d, root, prev, chain,
 * books: { b: { sha, lines } }, ots: [{ cal, b64 }], sig: { alg, kid, b64 } }) and the genesis key text.
 * chain: OK · BROKEN (with the first day that differs) · EMPTY; sig: OK · BAD · OTHER_KEY · NO_SIG · NO_KEY ·
 * UNSUPPORTED (a browser without Ed25519); btc: ANCHORED · PENDING · NONE.
 */
export async function verifyRows(rows = [], keyText = null) {
  const days = (Array.isArray(rows) ? rows : []).filter((e) => e && DAY.test(String(e.d))).sort((a, b) => (a.d < b.d ? -1 : 1));
  if (!days.length) return { chain: { state: "EMPTY", days: 0 }, sig: { state: "NO_SIG" }, btc: { state: "NONE", proofs: 0, anchored: 0 } };
  let prev = GENESIS;
  let broken = null;
  for (const e of days) {
    const shas = Object.fromEntries(Object.entries(e.books || {}).map(([b, x]) => [b, x?.sha]));
    const root = await sha256hex(rootText(e.d, shas));
    const chain = await sha256hex(chainText(e.d, e.root, e.prev));
    if (e.prev !== prev || root !== e.root || chain !== e.chain) { broken = e.d; break; }
    prev = e.chain;
  }
  const last = days.at(-1);
  const key = keyFromText(keyText);
  let sig = "NO_SIG";
  if (last.sig?.b64) {
    if (!key) sig = "NO_KEY";
    else if (last.sig.kid !== key.kid) sig = "OTHER_KEY";
    else {
      try {
        const pub = await crypto.subtle.importKey("raw", fromB64(key.pub), { name: "Ed25519" }, false, ["verify"]);
        sig = (await crypto.subtle.verify({ name: "Ed25519" }, pub, fromB64(last.sig.b64), enc.encode(signMessage(last.d, last.chain)))) ? "OK" : "BAD";
      } catch { sig = "UNSUPPORTED"; }
    }
  }
  const proofs = Array.isArray(last.ots) ? last.ots : [];
  const anchored = proofs.filter((o) => otsAnchored(o?.b64)).length;
  return {
    chain: broken ? { state: "BROKEN", at: broken, days: days.length } : { state: "OK", days: days.length, first: days[0].d, last: last.d },
    sig: { state: sig, kid: key?.kid || null, since: key?.since || null },
    btc: { state: !proofs.length ? "NONE" : anchored ? "ANCHORED" : "PENDING", proofs: proofs.length, anchored },
    latest: { d: last.d, root: last.root, chain: last.chain },
  };
}

/** Reads the ledger rows and the genesis key straight from the public database (anon, RLS read-only). */
export async function loadRows({ url, anonKey, fetchImpl = fetch }) {
  const h = { apikey: anonKey, authorization: `Bearer ${anonKey}`, accept: "application/json" };
  const r = await fetchImpl(`${url}/rest/v1/v2_ledger?select=d,root,prev,chain,books,ots,sig&order=d.asc&limit=5000`, { headers: h });
  if (!r.ok) throw new Error("ledger_unreadable");
  const rows = await r.json();
  if (!Array.isArray(rows) || !rows.length) return { rows: [], keyText: null };
  const k = await fetchImpl(`${url}/rest/v1/v2_ledger_reveals?d=eq.${rows[0].d}&book=eq.k&select=text`, { headers: h });
  const kt = k.ok ? (await k.json())?.[0]?.text || null : null;
  return { rows, keyText: kt };
}

/** The independent check for a terminal (curl, jq, sha256sum): recomputes a day's root and chain. */
export function cliCommand(day, origin = "https://likelink2.vercel.app") {
  const d = DAY.test(String(day)) ? day : "YYYY-MM-DD";
  return [
    `D=${d}; curl -s ${origin}/api/v2/verify/$D > v.json`,
    `{ printf 'v2root|%s|v2' "$D"; for b in ${BOOKS.join(" ")}; do printf '\\n%s=%s' "$b" "$(jq -r --arg b "$b" '.books[$b].sha256 // "-"' v.json)"; done; } | sha256sum | cut -d' ' -f1`,
    `jq -r .root v.json`,
    `printf 'likelink2-radar-v2|chain|%s|%s|%s' "$D" "$(jq -r .root v.json)" "$(jq -r .prev v.json)" | sha256sum | cut -d' ' -f1`,
    `jq -r .chain v.json`,
  ].join("\n");
}
