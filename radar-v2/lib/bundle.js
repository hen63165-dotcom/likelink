// 📦 The offline proof bundle (the owner, 29.11: "הורדת חבילת אימות אופליין"). Built by the function from public
// rows only — the day's sealed entry, its Merkle book m, the genesis key book k, every chain link from the genesis
// and, for one graded claim, its inclusion proof — and checked by scripts/radar-v2/verify-bundle.mjs on anyone's
// own computer, or in the browser on the proof page. Nothing in it says how a claim was chosen: a claim bundle
// carries only that claim's sealed line (published once it is graded), its salt and its Merkle path. Pure.
import { RELEASE } from "./registry.js";

export const BUNDLE_SPEC = "likelink-proof-bundle/1";
export const VERIFIER_URL = "https://raw.githubusercontent.com/hen63165-dotcom/likelink/main/scripts/radar-v2/verify-bundle.mjs";
const DAY = /^\d{4}-\d{2}-\d{2}$/;

const entryOf = (e) => ({ d: e.d, root: e.root, prev: e.prev, chain: e.chain, books: e.books || {}, sig: e.sig || null, ots: Array.isArray(e.ots) ? e.ots : [] });

/**
 * One bundle. `days`: every sealed day up to and including `day` (oldest first); `reveals`: { [d]: { book: text } }
 * for the genesis day's k and the day's m; `claim`: a graded claim's proof ({ book, i, line, salt, leaf, path, n,
 * root }) and `grade` its outcome, or nothing for a whole-day bundle. Returns null when a piece is missing.
 */
export function bundleOf({ day, days = [], reveals = {}, claim = null, grade = null, site = "https://likelink2.vercel.app" } = {}) {
  if (!DAY.test(String(day || ""))) return null;
  const rows = (Array.isArray(days) ? days : []).filter((e) => DAY.test(String(e?.d || "")) && e.d <= day).sort((a, b) => (a.d < b.d ? -1 : 1));
  const e = rows.at(-1);
  if (!e || e.d !== day) return null;
  const genesis = rows.find((x) => typeof reveals?.[x.d]?.k === "string") || null;
  const mText = reveals?.[day]?.m;
  if (!genesis || typeof mText !== "string") return null;
  const k = /(?:^|\n)k\|(Ed25519)\|([0-9a-f]{16})\|([A-Za-z0-9+/=]{44})\|since=(\d{4}-\d{2}-\d{2})/.exec(reveals[genesis.d].k);
  if (!k) return null;
  const n = claim && Number.isInteger(claim.i) ? claim.i : null;
  const file = `likelink-v2-proof-${day}${n === null ? "" : `-${n}`}.json`;
  return {
    spec: BUNDLE_SPEC,
    kind: n === null ? "day" : "claim",
    format: RELEASE.format,
    engine: RELEASE.engine,
    day,
    entry: entryOf(e),
    m_text: mText,
    ...(n === null ? {} : { claim: { book: claim.book, i: claim.i, line: claim.line, salt: claim.salt, leaf: claim.leaf, path: claim.path, n: claim.n, root: claim.root } }),
    ...(grade ? { grade: { result: grade.result, pct: Number.isFinite(grade.pct) ? grade.pct : null, graded_on: grade.graded_on || null } } : {}),
    chain: rows.filter((x) => x.d >= genesis.d).map((x) => ({ d: x.d, root: x.root, prev: x.prev, chain: x.chain })),
    key: { alg: k[1], kid: k[2], pub: k[3], since: k[4], d: genesis.d, k_text: reveals[genesis.d].k, genesis_books: genesis.books || {}, format: RELEASE.format },
    file,
    cli: `curl -sO ${VERIFIER_URL} && node verify-bundle.mjs ${file} --ots-out ots`,
    how: [
      "The genesis day's key book k matches its sealed SHA-256, and that day's root recomputes from its books.",
      "Every chain link from the genesis to this day recomputes: SHA-256 of 'likelink2-radar-v2|chain|<day>|<root>|<prev>'.",
      "This day's root recomputes from its books in the fixed order g3 g7 g14 g30 a7 a14 a30 t3 t7 t14 w v1 k i m r, and its Ed25519 signature checks with the genesis key.",
      "The Merkle book m matches its sealed SHA-256; a claim's leaf is SHA-256 of 'v2leaf|<day>|<book>|<salt>|<line>' and its path arrives at the book's root.",
      "Each OpenTimestamps proof commits to this day's chain; 'ots verify' or opentimestamps.org finishes the Bitcoin step.",
    ],
    site: `${site}/v2`,
  };
}
