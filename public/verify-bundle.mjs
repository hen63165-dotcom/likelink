#!/usr/bin/env node
// 🔍 LikeLink Radar V2 — the offline proof check (the owner, 29.11: "Zero-Trust Proof Bundle"). One file, no
// dependency, no LikeLink server: download a proof bundle (.json) from a proof page and run
//   node verify-bundle.mjs likelink-v2-proof-<day>[-<n>].json [--ots-out <dir>]
// It recomputes, with Node's own crypto only:
//   1. the key: the genesis day's key book k against its sealed SHA-256, and that day's root from its books;
//   2. the chain: every link from the genesis to the bundle's day, SHA-256("likelink2-radar-v2|chain|<d>|<root>|<prev>");
//   3. the day: its root from its books (format 2 order), its chain link, its Ed25519 signature with the genesis key;
//   4. the Merkle book m against its sealed SHA-256, and (a claim bundle) the claim's salted leaf and its path up to
//      the day's Merkle root — no other claim of that day is needed or shown;
//   5. the OpenTimestamps proofs: each one's own digest equals the day's chain (with --ots-out they are written as
//      .ots files: `ots verify <file>` with the reference client, or opentimestamps.org, finishes the Bitcoin step).
// Exit code 0 only when every step passed. The same checks run in the browser on the proof page (public/v2-verify.js)
// and in the repository's tests on the same bundles (tests/v2Merkle.test.mjs).
import { createHash, createPublicKey, verify } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

export const BUNDLE_SPEC = "likelink-proof-bundle/1";
// The sealed book's order, format 2 (radar-v2/lib/registry.js BOOKS; a test keeps this copy equal).
export const BOOKS = Object.freeze(["g3", "g7", "g14", "g30", "a7", "a14", "a30", "t3", "t7", "t14", "w", "v1", "k", "i", "m", "r"]);
const GENESIS = "0".repeat(64);
const HEX = /^[0-9a-f]{64}$/;
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const sha = (t) => createHash("sha256").update(t).digest("hex");

export const rootText = (d, shas = {}, format = 2) => [`v2root|${d}|v${format}`, ...BOOKS.map((b) => `${b}=${HEX.test(String(shas[b] || "")) ? shas[b] : "-"}`)].join("\n");
export const chainText = (d, root, prev) => `likelink2-radar-v2|chain|${d}|${root}|${prev}`;
export const signMessage = (d, chain) => `likelink2-radar-v2|chain|v1|${d}|${chain}`;
const leafText = (d, book, salt, line) => `v2leaf|${d}|${book}|${salt}|${line}`;
const nodeText = (l, r) => `v2node|${l}|${r}`;
const shasOf = (books = {}) => Object.fromEntries(Object.entries(books || {}).map(([b, x]) => [b, x?.sha]));
const OTS_MAGIC = Buffer.from("004f70656e54696d657374616d7073000050726f6f6600bf89e2e884e89294", "hex");

function keyOk(pubB64, msg, sigB64) {
  try {
    const raw = Buffer.from(String(pubB64), "base64");
    if (raw.length !== 32) return false;
    const key = createPublicKey({ key: Buffer.concat([Buffer.from("302a300506032b6570032100", "hex"), raw]), format: "der", type: "spki" });
    return verify(null, Buffer.from(msg), key, Buffer.from(String(sigB64), "base64"));
  } catch { return false; }
}

/** The digest an OpenTimestamps proof file commits to (its header, then SHA-256 and 32 bytes), or null. */
export function otsDigest(b64) {
  try {
    const b = Buffer.from(String(b64), "base64");
    if (b.length < OTS_MAGIC.length + 34 || !b.subarray(0, OTS_MAGIC.length).equals(OTS_MAGIC)) return null;
    const at = OTS_MAGIC.length;
    if (b[at] !== 0x01 || b[at + 1] !== 0x08) return null; // version 1, the file hashed with SHA-256
    return b.subarray(at + 2, at + 34).toString("hex");
  } catch { return null; }
}

/** Every check of one bundle: { ok, steps: [{ step, ok, why? }] }. Pure apart from Node's crypto. */
export function verifyBundle(b = {}) {
  const steps = [];
  const step = (name, ok, why = null) => { steps.push({ step: name, ok: Boolean(ok), ...(ok || !why ? {} : { why }) }); return Boolean(ok); };
  if (!step("spec", b?.spec === BUNDLE_SPEC && DAY.test(String(b?.day || "")) && b.entry && b.entry.d === b.day, "not a proof bundle")) return { ok: false, steps };
  const e = b.entry;
  const chain = Array.isArray(b.chain) ? b.chain : [];
  // 1. The key, fixed by the chain on its genesis day.
  const k = b.key || {};
  const g = chain[0];
  const kLine = /(?:^|\n)k\|Ed25519\|([0-9a-f]{16})\|([A-Za-z0-9+/=]{44})\|since=(\d{4}-\d{2}-\d{2})/.exec(String(k.k_text || ""));
  step("key_book", g && k.d === g.d && kLine && kLine[2] === k.pub && sha(String(k.k_text)) === k.genesis_books?.k?.sha, "the key book does not match its sealed hash");
  step("key_day_root", g && sha(rootText(g.d, shasOf(k.genesis_books), k.format || 2)) === g.root, "the genesis day's root does not recompute");
  // 2. The chain from the genesis to the day, link by link.
  let prev = GENESIS; let links = true;
  for (const x of chain) { if (x.prev !== prev || sha(chainText(x.d, x.root, x.prev)) !== x.chain) { links = false; break; } prev = x.chain; }
  step("chain", links && chain.length > 0 && chain.at(-1).d === b.day, "a link of the chain does not recompute");
  // 3. The day itself.
  step("day_root", sha(rootText(e.d, shasOf(e.books), b.format || 2)) === e.root && chain.at(-1)?.root === e.root, "the day's root does not recompute from its books");
  step("day_chain", sha(chainText(e.d, e.root, e.prev)) === e.chain && chain.at(-1)?.chain === e.chain, "the day's chain link does not recompute");
  step("signature", e.sig?.alg === "Ed25519" && e.sig.kid === k.kid && keyOk(k.pub, signMessage(e.d, e.chain), e.sig.b64), "the Ed25519 signature does not check with the genesis key");
  // 4. The Merkle book and, for a claim, the claim alone.
  const mRoot = /(?:^|\n)m\|all\|(\d+)\|([0-9a-f]{64})(?:\n|$)/.exec(String(b.m_text || ""));
  step("merkle_book", mRoot && sha(String(b.m_text)) === e.books?.m?.sha, "the Merkle book does not match its sealed hash");
  if (b.kind === "claim") {
    const c = b.claim || {};
    const leaf = sha(leafText(e.d, c.book, c.salt, c.line));
    let h = leaf; let pathOk = Array.isArray(c.path);
    for (const s of c.path || []) {
      const m = /^([LR]):([0-9a-f]{64})$/.exec(String(s));
      if (!m) { pathOk = false; break; }
      h = m[1] === "L" ? sha(nodeText(m[2], h)) : sha(nodeText(h, m[2]));
    }
    const range = new RegExp(`(?:^|\\n)m\\|${String(c.book).replace(/[^a-z0-9]/g, "")}\\|(\\d+)\\|(\\d+)(?:\\n|$)`).exec(String(b.m_text || ""));
    step("claim_leaf", /^[0-9a-f]{32}$/.test(String(c.salt || "")) && leaf === c.leaf, "the claim's leaf does not recompute from its line and salt");
    step("claim_in_book", range && Number(c.i) >= Number(range[1]) && Number(c.i) < Number(range[1]) + Number(range[2]) && String(c.line || "").startsWith(`${String(c.book)[0]}|`), "the claim is not in its book's range of leaves");
    step("claim_path", pathOk && mRoot && h === mRoot[2], "the path does not arrive at the day's Merkle root");
  }
  // 5. The timestamps commit to this day's chain.
  const ots = Array.isArray(e.ots) ? e.ots : [];
  step("timestamps", ots.length > 0 && ots.every((o) => otsDigest(o.b64) === e.chain), ots.length ? "a timestamp proof commits to another digest" : "no timestamp proof in the bundle");
  return { ok: steps.every((s) => s.ok), steps };
}

const NAMES = {
  spec: "the bundle's format", key_book: "the genesis key book", key_day_root: "the genesis day's root", chain: "the chain from the genesis",
  day_root: "the day's root", day_chain: "the day's chain link", signature: "the Ed25519 signature", merkle_book: "the Merkle book",
  claim_leaf: "the claim's salted leaf", claim_in_book: "the claim's book", claim_path: "the Merkle path", timestamps: "the OpenTimestamps digests",
};

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const [file, flag, dir] = process.argv.slice(2);
  if (!file) { console.log("usage: node verify-bundle.mjs <bundle.json> [--ots-out <dir>]"); process.exit(2); }
  const b = JSON.parse(readFileSync(file, "utf8"));
  const r = verifyBundle(b);
  for (const s of r.steps) console.log(`${s.ok ? "PASS" : "FAIL"}  ${NAMES[s.step] || s.step}${s.why ? ` — ${s.why}` : ""}`);
  if (flag === "--ots-out" && dir) {
    mkdirSync(dir, { recursive: true });
    (b.entry?.ots || []).forEach((o, n) => writeFileSync(join(dir, `likelink-v2-${b.day}-${n}.ots`), Buffer.from(o.b64, "base64")));
    console.log(`wrote ${(b.entry?.ots || []).length} .ots file(s) to ${dir}: run "ots verify <file>" (opentimestamps-client) for the Bitcoin block`);
  }
  console.log(r.ok ? `PASS  every check of ${b.day}${b.kind === "claim" ? ` (claim ${b.claim?.i} of ${b.claim?.n})` : ""}` : "FAIL  this bundle does not verify");
  process.exit(r.ok ? 0 : 1);
}
