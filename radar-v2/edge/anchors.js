// ⛓️ From "sent to Bitcoin" to "inside block #N" (the owner, 1.12: "the first priority now: complete the anchoring to
// a block and update me with proof the moment it is verified"). Every sealed day carries OpenTimestamps proofs that end
// in a calendar's pending attestation (a promise to commit the day's chain hash to Bitcoin). Once an hour (pg_cron
// v2-anchors) this asks each calendar for the rest of the path (the reference client's upgrade, otsUpgrade.js), reads
// the Bitcoin block height and the Merkle root the path arrives at, and keeps the proof only when mempool.space gives
// that very block the same Merkle root; the calendar alone is never trusted. The proof must commit to the day's own
// chain hash. The complete .ots is written once to v2_anchors (append-only, public), so anyone can check it with
// `ots verify` against their own Bitcoin node; the ledger row itself never changes.
import { anchorProof, bitcoinOf, parseOts, toHex } from "../../src/lib/growth/otsUpgrade.js";
import { sha256Sync } from "../../src/lib/standard/sha256.js";

export const ANCHOR = Object.freeze({ days: 45, perRun: 4, explorer: "https://mempool.space/api", maxB64: 20_000 });

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const HEX64 = /^[0-9a-f]{64}$/;
export const b64ToBytes = (s) => Uint8Array.from(atob(String(s)), (c) => c.charCodeAt(0));
export const bytesToB64 = (b) => {
  let s = "";
  for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000));
  return btoa(s);
};

/** The proofs still waiting for their block: every sealed day's .ots without an anchor row (d, n), oldest first. */
export function anchorQueue(rows, anchors, { max = ANCHOR.perRun } = {}) {
  const have = new Set((Array.isArray(anchors) ? anchors : []).map((a) => `${a.d}|${a.n}`));
  const out = [];
  for (const r of [...(Array.isArray(rows) ? rows : [])].filter((r) => DAY.test(String(r?.d)) && HEX64.test(String(r?.chain))).sort((a, b) => (a.d < b.d ? -1 : a.d > b.d ? 1 : 0))) {
    (Array.isArray(r.ots) ? r.ots : []).forEach((o, n) => {
      if (n > 4 || have.has(`${r.d}|${n}`) || typeof o?.b64 !== "string" || o.b64.length > ANCHOR.maxB64) return;
      out.push({ d: r.d, chain: r.chain, n, cal: String(o.cal || "").slice(0, 80), b64: o.b64 });
    });
  }
  return out.slice(0, max);
}

/**
 * One proof → its anchor row: ANCHORED only when the proof commits to the day's chain, the calendar's path ends in a
 * Bitcoin attestation and the explorer's Merkle root for that block is the one the path arrives at. Otherwise the state
 * (PENDING while the calendar has not reached Bitcoin; WRONG_DIGEST, UNREADABLE, ROOT_MISMATCH, EXPLORER_ERROR).
 */
export async function anchorOne(item, { fetchImpl = fetch, explorer = ANCHOR.explorer } = {}) {
  let bytes;
  try { bytes = b64ToBytes(item?.b64); } catch { return { state: "UNREADABLE" }; }
  const parsed = parseOts(bytes, sha256Sync);
  if (!parsed) return { state: "UNREADABLE" };
  if (toHex(parsed.digest) !== item.chain) return { state: "WRONG_DIGEST" };
  const res = await anchorProof(bytes, { sha256: sha256Sync, fetchImpl, explorer, toBase64: bytesToB64 });
  if (res.state !== "ANCHORED") return { state: res.state, ...(res.height ? { height: res.height } : {}) };
  // The complete proof read again: the same digest, and a Bitcoin attestation at the height the explorer confirmed.
  const done = parseOts(b64ToBytes(res.b64), sha256Sync);
  const at = done ? bitcoinOf(done.root).find((x) => x.height === res.height) : null;
  if (!done || toHex(done.digest) !== item.chain || !at || !HEX64.test(String(res.block))) return { state: "UNREADABLE" };
  return {
    state: "ANCHORED",
    row: {
      d: item.d,
      n: item.n,
      cal: item.cal,
      height: res.height,
      block: res.block,
      merkle_root: toHex(at.merkleRoot.slice().reverse()),
      block_time: Number.isFinite(res.time) && res.time > 0 ? new Date(res.time * 1000).toISOString() : null,
      ots_b64: res.b64,
    },
  };
}

/** The hourly run: read the sealed days of the last `days`, upgrade what waits, write each verified anchor once. */
export async function runAnchors({ db, fetchImpl = fetch, now = Date.now(), days = ANCHOR.days, max = ANCHOR.perRun } = {}) {
  const since = new Date(now - days * 86_400_000).toISOString().slice(0, 10);
  const rows = (await db(`v2_ledger?select=d,chain,ots&d=gte.${since}&order=d.asc`)) || [];
  const anchors = (await db(`v2_anchors?select=d,n&d=gte.${since}`)) || [];
  const queue = anchorQueue(rows, anchors, { max });
  const states = {};
  const anchored = [];
  for (const item of queue) {
    let r;
    try { r = await anchorOne(item, { fetchImpl }); } catch { r = { state: "ERROR" }; }
    states[r.state] = (states[r.state] || 0) + 1;
    if (r.state !== "ANCHORED") continue;
    await db("v2_anchors?on_conflict=d,n", { method: "POST", body: JSON.stringify(r.row), headers: { prefer: "resolution=ignore-duplicates,return=minimal" } });
    anchored.push({ d: r.row.d, n: r.row.n, height: r.row.height });
  }
  return { asked: queue.length, waiting: Math.max(0, rows.reduce((s, r) => s + (Array.isArray(r.ots) ? r.ots.length : 0), 0) - anchors.length - anchored.length), states, anchored };
}

/** The public list: per sealed day and proof, the block it is inside and when that block was mined. */
export function anchorsView(rows) {
  return (Array.isArray(rows) ? rows : [])
    .filter((a) => DAY.test(String(a?.d)) && Number(a?.height) > 0 && HEX64.test(String(a?.block)))
    .map((a) => ({ d: a.d, n: Number(a.n), height: Number(a.height), block: a.block, time: a.block_time || null, ots: `/api/v2/ots/${a.d}/${Number(a.n)}.ots` }))
    .sort((a, b) => (a.d < b.d ? 1 : a.d > b.d ? -1 : a.n - b.n));
}

/** The newest anchored day for the pulse: the lowest block among its proofs (the earliest the day is proven by). */
export function latestAnchor(rows) {
  const list = anchorsView(rows);
  if (!list.length) return null;
  const d = list[0].d;
  const first = list.filter((a) => a.d === d).sort((a, b) => a.height - b.height)[0];
  return { d, height: first.height, block: first.block, time: first.time };
}
