// ⛓️ V2's anchors (radar-v2/edge/anchors.js; the owner, 1.12: "the first priority now: complete the anchoring to a
// block and update me with proof the moment it is verified"). What it pins:
//   · a proof is anchored only when it commits to the day's own chain, the calendar's path ends in a Bitcoin
//     attestation and the explorer's Merkle root for that block is the root the path arrives at;
//   · a proof the calendar has not finished stays PENDING and nothing is written; a mismatch is never written;
//   · each (day, proof) is asked until written once, oldest first, and the run writes only verified rows;
//   · the table is append-only and public to read; the route that runs it answers an unknown caller with 404;
//   · the .ots route serves the complete proof once anchored; the pulse and the manifest name the newest anchor.
import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { BITCOIN_TAG, PENDING_TAG, bitcoinOf, parseOts, toHex } from "../src/lib/growth/otsUpgrade.js";
import { OTS_MAGIC, hexBytes } from "../src/lib/growth/radarSeal.js";
import { ANCHOR, anchorOne, anchorQueue, anchorsView, b64ToBytes, bytesToB64, latestAnchor, runAnchors } from "../radar-v2/edge/anchors.js";

const sha256 = (b) => new Uint8Array(createHash("sha256").update(b).digest());
const cat = (...parts) => Uint8Array.from(parts.flatMap((p) => [...p]));
const vb = (bytes) => cat([bytes.length], bytes);
const varuint = (n) => { const out = []; do { let b = n & 0x7f; n = Math.floor(n / 128); if (n) b |= 0x80; out.push(b); } while (n); return out; };
const CAL = "https://alice.example.org";
const HEIGHT = 977_901;
const BLOCK = "00000000000000000000" + "cd".repeat(22);

// A day's chain hash, the proof the morning run sealed (pending at CAL) and the calendar's answer (to a block).
function day(d) {
  const chain = sha256(new TextEncoder().encode(`chain|${d}`));
  const nonce = hexBytes("c112f5a98b157c70");
  const left = hexBytes("22".repeat(32));
  const m1 = sha256(cat(chain, nonce));
  const m2 = sha256(cat(left, m1));
  const stored = cat(OTS_MAGIC, [0x01, 0x08], chain, [0xf0], vb(nonce), [0x08], [0x00], hexBytes(PENDING_TAG), vb(vb(new TextEncoder().encode(CAL))));
  const answer = cat([0xf1], vb(left), [0x08], [0x00], hexBytes(BITCOIN_TAG), vb(varuint(HEIGHT)));
  return { d, chain: toHex(chain), m1, m2, stored, answer, b64: Buffer.from(stored).toString("base64") };
}
const A = day("2026-11-30");
const B = day("2026-12-01");

const fakeFetch = ({ ready = [A, B], root = (x) => toHex(x.m2.slice().reverse()) } = {}) => async (url) => {
  const u = String(url);
  for (const x of [A, B]) {
    if (u === `${CAL}/timestamp/${toHex(x.m1)}`) {
      if (!ready.includes(x)) return { ok: false, status: 404 };
      return { ok: true, status: 200, arrayBuffer: async () => x.answer.buffer.slice(x.answer.byteOffset, x.answer.byteOffset + x.answer.length) };
    }
  }
  if (u === `${ANCHOR.explorer}/block-height/${HEIGHT}`) return { ok: true, status: 200, text: async () => BLOCK };
  // One block holds one Merkle root: the first ready day's.
  if (u === `${ANCHOR.explorer}/block/${BLOCK}`) return { ok: true, status: 200, json: async () => ({ merkle_root: root(ready[0] || A), timestamp: 1764590000 }) };
  return { ok: false, status: 404 };
};

test("a proof is anchored only when it commits to the day's chain and the block's own Merkle root matches", async () => {
  const ok = await anchorOne({ d: A.d, n: 0, cal: "a.pool.opentimestamps.org", chain: A.chain, b64: A.b64 }, { fetchImpl: fakeFetch({ ready: [A] }) });
  assert.equal(ok.state, "ANCHORED");
  assert.equal(ok.row.height, HEIGHT);
  assert.equal(ok.row.block, BLOCK);
  assert.equal(ok.row.merkle_root, toHex(A.m2.slice().reverse()), "stored as the explorer prints it");
  assert.equal(ok.row.block_time, new Date(1764590000 * 1000).toISOString());
  const complete = parseOts(b64ToBytes(ok.row.ots_b64), sha256);
  assert.equal(toHex(complete.digest), A.chain, "the complete proof still commits to the day's chain");
  assert.equal(bitcoinOf(complete.root)[0].height, HEIGHT, "and ends in the block");
  // Another day's chain, a calendar still waiting, a block whose root differs: never anchored.
  assert.equal((await anchorOne({ d: A.d, n: 0, chain: B.chain, b64: A.b64 }, { fetchImpl: fakeFetch({ ready: [A] }) })).state, "WRONG_DIGEST");
  assert.equal((await anchorOne({ d: A.d, n: 0, chain: A.chain, b64: A.b64 }, { fetchImpl: fakeFetch({ ready: [] }) })).state, "PENDING");
  assert.equal((await anchorOne({ d: A.d, n: 0, chain: A.chain, b64: A.b64 }, { fetchImpl: fakeFetch({ ready: [A], root: () => "00".repeat(32) }) })).state, "ROOT_MISMATCH");
  assert.equal((await anchorOne({ d: A.d, n: 0, chain: A.chain, b64: "%%%" }, { fetchImpl: fakeFetch() })).state, "UNREADABLE");
  assert.equal(bytesToB64(b64ToBytes(A.b64)), A.b64, "base64 round trip");
});

test("the queue: every sealed proof without its anchor row, oldest day first, a bounded number per run", () => {
  const rows = [
    { d: B.d, chain: B.chain, ots: [{ cal: "a", b64: B.b64 }, { cal: "b", b64: B.b64 }] },
    { d: A.d, chain: A.chain, ots: [{ cal: "a", b64: A.b64 }, { cal: "b", b64: A.b64 }] },
    { d: "bad", chain: A.chain, ots: [{ cal: "a", b64: A.b64 }] },
  ];
  const q = anchorQueue(rows, [{ d: A.d, n: 1 }], { max: 10 });
  assert.deepEqual(q.map((x) => `${x.d}|${x.n}`), [`${A.d}|0`, `${B.d}|0`, `${B.d}|1`]);
  assert.equal(anchorQueue(rows, [], { max: 2 }).length, 2);
  assert.equal(anchorQueue([{ d: A.d, chain: A.chain, ots: [{ cal: "a", b64: "x".repeat(ANCHOR.maxB64 + 1) }] }], []).length, 0, "an oversized proof is never asked");
});

test("the run writes only verified anchors, once each, and counts what still waits", async () => {
  const written = [];
  const db = async (path, init) => {
    if (path.startsWith("v2_ledger?")) return [{ d: A.d, chain: A.chain, ots: [{ cal: "a.pool", b64: A.b64 }] }, { d: B.d, chain: B.chain, ots: [{ cal: "a.pool", b64: B.b64 }] }];
    if (path.startsWith("v2_anchors?select")) return written.map((r) => ({ d: r.d, n: r.n }));
    if (path.startsWith("v2_anchors?on_conflict=d,n") && init?.method === "POST") { assert.match(init.headers.prefer, /ignore-duplicates/); written.push(JSON.parse(init.body)); return null; }
    throw new Error(`unexpected ${path}`);
  };
  const r1 = await runAnchors({ db, fetchImpl: fakeFetch({ ready: [A] }), now: Date.parse("2026-12-01T14:00:00Z") });
  assert.equal(r1.asked, 2);
  assert.deepEqual(r1.states, { ANCHORED: 1, PENDING: 1 });
  assert.deepEqual(r1.anchored, [{ d: A.d, n: 0, height: HEIGHT }]);
  assert.equal(r1.waiting, 1);
  assert.equal(written.length, 1);
  assert.equal(written[0].d, A.d);
  const r2 = await runAnchors({ db, fetchImpl: fakeFetch({ ready: [] }), now: Date.parse("2026-12-01T15:00:00Z") });
  assert.equal(r2.asked, 1, "the anchored proof is never asked again");
  assert.equal(written.length, 1, "nothing written while the calendar waits");
});

test("the public view: newest day first, its lowest block for the pulse, a link to the complete .ots", () => {
  const rows = [
    { d: A.d, n: 0, height: 977_900, block: BLOCK, block_time: "2026-11-30T20:00:00.000Z" },
    { d: B.d, n: 1, height: 977_950, block: BLOCK, block_time: "2026-12-01T09:00:00.000Z" },
    { d: B.d, n: 0, height: 977_940, block: BLOCK, block_time: "2026-12-01T08:00:00.000Z" },
    { d: B.d, n: 2, height: 0, block: "x" },
  ];
  const v = anchorsView(rows);
  assert.deepEqual(v.map((x) => `${x.d}|${x.n}`), [`${B.d}|0`, `${B.d}|1`, `${A.d}|0`]);
  assert.equal(v[0].ots, `/api/v2/ots/${B.d}/0.ots`);
  assert.deepEqual(latestAnchor(rows), { d: B.d, height: 977_940, block: BLOCK, time: "2026-12-01T08:00:00.000Z" });
  assert.equal(latestAnchor([]), null);
});

test("the table, the routes and the hourly job: append-only, public to read, machine-run, never in migrations", () => {
  const sql = readFileSync("radar-v2/supabase/v2_anchors.sql", "utf8");
  assert.match(sql, /create table if not exists public\.v2_anchors/);
  assert.match(sql, /force row level security/);
  assert.match(sql, /revoke all on public\.v2_anchors from public, anon, authenticated/);
  assert.match(sql, /grant select on public\.v2_anchors to anon, authenticated/);
  assert.doesNotMatch(sql, /grant (insert|update|delete|all)/i);
  assert.match(sql, /before update or delete on public\.v2_anchors for each row execute function public\.v2_append_only\(\)/);
  assert.match(sql, /before truncate on public\.v2_anchors/);
  assert.match(sql, /cron\.schedule\('v2-anchors'/);
  assert.match(sql, /\/api\/v2\/anchors\/run/);
  const index = readFileSync("radar-v2/edge/index.js", "utf8");
  assert.match(index, /path === "\/api\/v2\/anchors\/run" && req\.method === "POST"[\s\S]{0,120}if \(!\(await feedCron\(req\)\)\) return fail\(route, "not_found", 404\)/, "an unknown caller gets the unknown address's 404");
  assert.match(index, /v2_anchors\?d=eq\.\$\{ots\[1\]\}&n=eq\./, "the .ots route serves the complete proof once anchored");
  assert.match(index, /anchor, build: await codeFingerprint/, "the pulse names the newest anchor");
  assert.match(index, /bitcoin_anchor: anchor/, "the manifest too");
});

test("the registry lists the new files and the release says what changed", async () => {
  const { MODULES, RELEASE, CHANGELOG } = await import("../radar-v2/lib/registry.js");
  assert.ok(MODULES.edge.includes("radar-v2/edge/anchors.js"));
  assert.ok(MODULES.sql.includes("radar-v2/supabase/v2_anchors.sql"));
  assert.equal(CHANGELOG[0].version, RELEASE.engine);
  for (const line of [...CHANGELOG[0].he, ...CHANGELOG[0].en]) assert.doesNotMatch(line, /!|(^|[^א-ת])(לא|אין|ללא)([^א-ת]|$)/, line);
});
