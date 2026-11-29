// 🔐 V2's sealed ledger (layer 5, "Immutable Cryptographic Proof Ledger"). Every day from V2.startDay:
//   books   one text per sheet — the growth picks per horizon (g3, g7, g14, g30: V2, the simple ranking and
//           chance, side by side), the arrival picks per horizon (a7, a14, a30), the trap warnings (t3, t7,
//           t14), the weights V2 used (w) and Radar V1's own root of the same day (v1), so the two engines'
//           books are tied together and anyone can see V2 ran after V1 and never changed it, V2's key on its
//           first day (k), the input gate's decision (i: LOCK, or NO_LOCK when the morning's input was partial
//           or stale — then no sheet is sealed that day, lib/gate.js), the day's Merkle root over every claim as
//           a salted leaf (m, lib/merkle.js: one claim provable alone) and the release (r, lib/registry.js);
//   root    SHA-256 of `book=<sha>` lines in the registry's fixed order (format 2);
//   chain   SHA-256 of the day, the root and the previous day's chain: change any past day and every
//           later link breaks;
//   proofs  the chain's digest sent to the public OpenTimestamps calendars (Bitcoin), and a signature
//           with V2's own Ed25519 key (never V1's).
// Commit, then reveal: an open sheet's text stays in V2's encrypted state; only its SHA-256 is public
// until `revealAfter` days past its horizon's due day, then the text is published and anyone can
// recompute every hash (verifyLedger). A day already sealed is never replaced (appendDay refuses).
// Pure: the SHA-256 function is passed in (node's crypto in the runner and the tests).
import { V2, addDays, isDay } from "./config.js";
import { BOOKS, RELEASE, SHEET } from "./registry.js";
import { merkleLines, treeOf } from "./merkle.js";

export { BOOKS };
export const GENESIS = "0".repeat(64);
const HEX = /^[0-9a-f]{64}$/;

/** The key book: V2's public signing key, sealed into the chain on the first day (the genesis) and
 *  again only if the key ever changes, so every later signature can be checked against a key the
 *  chain itself fixed in advance. */
export const keyLine = (k) => `k|${k.alg}|${k.kid}|${k.pub}|since=${k.since}`;
export function keyOfLedger(pub = {}) {
  for (const e of Array.isArray(pub.days) ? pub.days : []) {
    const t = e.revealed?.k;
    const m = typeof t === "string" ? /\nk\|(Ed25519)\|([0-9a-f]{16})\|([A-Za-z0-9+/=]{44})\|since=(\d{4}-\d{2}-\d{2})/.exec(t) : null;
    if (m) return { d: e.d, alg: m[1], kid: m[2], pub: m[3], since: m[4] };
  }
  return null;
}

/** A sealed day's lock state from its books alone: LOCK (a sheet was sealed), NO_LOCK (only the input book and
 *  the day's companions, no sheet), or null for a day sealed before the input book existed. */
export function lockOf(books = {}) {
  const b = books && typeof books === "object" ? books : {};
  if (Object.keys(b).some((k) => SHEET.test(k))) return "LOCK";
  return b.i ? "NO_LOCK" : null;
}

/** The horizon a book's claims are due at (null for the books published at once: w, v1, k, i, m, r). */
export function bookHorizon(book) {
  const m = /^[gat](\d+)$/.exec(String(book || ""));
  return m ? Number(m[1]) : null;
}

/** One book's text: a header line, then its lines as given (each already a fixed, sortable format). */
export function bookText(d, book, lines = [], { version = V2.version } = {}) {
  return [`v2|${d}|${book}|v${version}`, ...lines.map((l) => String(l))].join("\n");
}

/** The day's root text: every book's SHA-256 in BOOKS order ("-" for a book with no text that day). */
export function rootText(d, shas = {}) {
  return [`v2root|${d}|v${RELEASE.format}`, ...BOOKS.map((b) => `${b}=${HEX.test(String(shas[b] || "")) ? shas[b] : "-"}`)].join("\n");
}

export const chainText = (d, root, prev) => `likelink2-radar-v2|chain|${d}|${root}|${prev}`;
export const signMessage = (d, chain) => `likelink2-radar-v2|chain|v1|${d}|${chain}`;

/**
 * Adds the day's Merkle book m to the texts: every claim line of the sheets as a salted leaf (`salts[i]` for
 * leaf i, 16 random bytes as hex, kept only in V2's state). Returns { texts, tree }.
 */
export function withMerkle(d, texts = {}, salts = [], sha256, { version = V2.version } = {}) {
  const tree = treeOf(d, texts, salts, sha256);
  return { texts: { ...texts, m: bookText(d, "m", merkleLines(tree), { version }) }, tree };
}

/**
 * Seals one day: the books' texts → their hashes → the root → the chain link after `prev`.
 * Returns { entry (public), texts (private until revealed) }.
 */
export function sealDay(d, texts = {}, prev = GENESIS, sha256) {
  if (!isDay(d)) throw new Error("sealDay needs a day");
  if (!HEX.test(String(prev))) throw new Error("sealDay needs the previous chain");
  const kept = {};
  const books = {};
  for (const b of BOOKS) {
    const t = texts[b];
    if (typeof t !== "string" || !t) continue;
    kept[b] = t;
    books[b] = { sha: sha256(t), lines: Math.max(0, t.split("\n").length - 1) };
  }
  const rt = rootText(d, Object.fromEntries(Object.entries(books).map(([b, x]) => [b, x.sha])));
  const root = sha256(rt);
  const chain = sha256(chainText(d, root, prev));
  return { entry: { d, books, root, prev, chain, ots: [], sig: null }, texts: kept };
}

/** Appends a sealed day. A day already in the ledger stands (the first seal of a day is never replaced). */
export function appendDay(ledger = {}, sealed) {
  const days = Array.isArray(ledger.days) ? ledger.days : [];
  const last = days.at(-1);
  if (!sealed?.entry || !isDay(sealed.entry.d)) return { ledger, appended: false, why: "no_entry" };
  if (days.some((x) => x.d === sealed.entry.d)) return { ledger, appended: false, why: "day_sealed" };
  if (last && sealed.entry.d < last.d) return { ledger, appended: false, why: "before_last" };
  if ((last?.chain || GENESIS) !== sealed.entry.prev) return { ledger, appended: false, why: "prev_mismatch" };
  return {
    ledger: { ...ledger, days: [...days, sealed.entry], texts: { ...(ledger.texts || {}), [sealed.entry.d]: sealed.texts } },
    appended: true,
  };
}

/** The books whose text may be public on `today`: the weights and V1's root at once, a sheet past its due day + revealAfter. */
export function revealable(d, book, today, { rules = V2 } = {}) {
  const h = bookHorizon(book);
  if (h === null) return true;
  return today >= addDays(d, h + rules.revealAfter);
}

/** The public ledger: every entry, and the texts already revealable. Never an open sheet's text. */
export function publicLedger(ledger = {}, today, { rules = V2, key = null } = {}) {
  const days = Array.isArray(ledger.days) ? ledger.days : [];
  return {
    v: rules.version,
    key,
    days: days.map((e) => ({
      ...e,
      revealed: Object.fromEntries(Object.entries(ledger.texts?.[e.d] || {}).filter(([b]) => revealable(e.d, b, today, { rules }))),
    })),
  };
}

/**
 * Anyone's check of a public ledger: every link of the chain, every root from its books' hashes,
 * every revealed text against its book's hash. Returns { ok, checked, revealed, broken: [...] }.
 */
export function verifyLedger(pub = {}, sha256) {
  const broken = [];
  let prev = GENESIS;
  let revealed = 0;
  const days = Array.isArray(pub.days) ? pub.days : [];
  for (const e of days) {
    if (e.prev !== prev) broken.push({ d: e.d, why: "prev" });
    const root = sha256(rootText(e.d, Object.fromEntries(Object.entries(e.books || {}).map(([b, x]) => [b, x?.sha]))));
    if (root !== e.root) broken.push({ d: e.d, why: "root" });
    if (sha256(chainText(e.d, e.root, e.prev)) !== e.chain) broken.push({ d: e.d, why: "chain" });
    for (const [b, t] of Object.entries(e.revealed || {})) {
      revealed++;
      if (sha256(String(t)) !== e.books?.[b]?.sha) broken.push({ d: e.d, why: `text:${b}` });
    }
    prev = e.chain;
  }
  return { ok: broken.length === 0, checked: days.length, revealed, broken };
}
