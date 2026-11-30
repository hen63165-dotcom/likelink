// ⛓️ One-click Bitcoin check of a sealed day, in the visitor's own browser. The radar keeps every day's root
// as a detached OpenTimestamps proof (otsUpgrade.js anchorsBoard: the complete .ots once it reached a block).
// Here the proof is read step by step from the day's root (each SHA-256, append and prepend it names), and the
// Merkle root it arrives at is compared with the block's own Merkle root as a public block explorer reports it.
// The radar's own word is never the check: only the proof's arithmetic and the block itself.
import { bitcoinOf, parseOts, rootMatches, toHex } from "../growth/otsUpgrade.js";
import { sha256Sync } from "./sha256.js";

export const EXPLORER = "https://mempool.space";
const HEX64 = /^[0-9a-f]{64}$/;

function fromB64(b64) {
  const s = atob(String(b64));
  const out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
  return out;
}

/** What the proof itself says (pure): the digest it stamps must be the day's root; then the block it reaches. */
export function readAnchor(anchor) {
  if (!anchor || !HEX64.test(String(anchor.sha256 || "")) || !anchor.b64) return { state: "UNREADABLE" };
  let bytes;
  try { bytes = fromB64(anchor.b64); } catch { return { state: "UNREADABLE" }; }
  const parsed = parseOts(bytes, sha256Sync);
  if (!parsed) return { state: "UNREADABLE" };
  if (toHex(parsed.digest) !== anchor.sha256) return { state: "DIGEST_MISMATCH" };
  const found = bitcoinOf(parsed.root);
  const hit = found.find((f) => f.height === anchor.height) || found[0];
  if (!hit) return { state: "PENDING" };
  return { state: "READ", height: hit.height, merkleRoot: hit.merkleRoot, merkleHex: toHex(hit.merkleRoot.slice().reverse()) };
}

/**
 * The full check: the proof read here, then the block from the explorer. VERIFIED only when the block the
 * explorer returns has the same height and the same Merkle root the proof arrives at.
 */
export async function checkAnchor(anchor, { fetchImpl = globalThis.fetch, explorer = `${EXPLORER}/api` } = {}) {
  const r = readAnchor(anchor);
  if (r.state !== "READ") return r;
  if (!HEX64.test(String(anchor.block || ""))) return { state: "UNREADABLE" };
  let info = null;
  try {
    const res = await fetchImpl(`${explorer}/block/${anchor.block}`, { headers: { accept: "application/json" } });
    info = res && res.ok ? await res.json() : null;
  } catch { info = null; }
  if (!info || typeof info !== "object") return { state: "EXPLORER_ERROR", height: r.height };
  if (Number(info.height) !== r.height || String(info.id || anchor.block) !== anchor.block || !rootMatches(r.merkleRoot, String(info.merkle_root || ""))) {
    return { state: "ROOT_MISMATCH", height: r.height, block: anchor.block };
  }
  return { state: "VERIFIED", height: r.height, block: anchor.block, time: Number(info.timestamp) || null, merkleRoot: String(info.merkle_root), url: `${EXPLORER}/block/${anchor.block}` };
}
