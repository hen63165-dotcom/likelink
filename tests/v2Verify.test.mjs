// 🔐 The home's zero-trust check: the browser recomputes the chain, the newest signature and the Bitcoin
// anchoring from the public rows, with the ledger library's own formats; the terminal command gives the same
// root and chain with curl, jq and sha256sum only.
import test from "node:test";
import assert from "node:assert/strict";
import { createHash, webcrypto } from "node:crypto";
import { execFileSync } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import * as V from "../src/lib/v2/verify.js";
import * as L from "../radar-v2/lib/ledger.js";

const sha = (t) => createHash("sha256").update(t).digest("hex");
const b64 = (u8) => Buffer.from(u8).toString("base64");

async function ledgerOf() {
  const k = await webcrypto.subtle.generateKey({ name: "Ed25519" }, true, ["sign", "verify"]);
  const pub = b64(new Uint8Array(await webcrypto.subtle.exportKey("raw", k.publicKey)));
  const kid = sha(Buffer.from(pub, "base64")).slice(0, 16);
  const keyText = `v2|2026-11-30|k|v1\n${L.keyLine({ alg: "Ed25519", kid, pub, since: "2026-11-30" })}`;
  let ledger = {};
  const d1 = L.sealDay("2026-11-30", { g7: "v2|2026-11-30|g7|v1\nline", k: keyText }, L.GENESIS, sha);
  ({ ledger } = L.appendDay(ledger, d1));
  const d2 = L.sealDay("2026-12-01", { g7: "v2|2026-12-01|g7|v1\nline two", a7: "v2|2026-12-01|a7|v1\nx" }, d1.entry.chain, sha);
  ({ ledger } = L.appendDay(ledger, d2));
  const last = ledger.days.at(-1);
  last.sig = { alg: "Ed25519", kid, b64: b64(new Uint8Array(await webcrypto.subtle.sign({ name: "Ed25519" }, k.privateKey, new TextEncoder().encode(L.signMessage(last.d, last.chain))))) };
  return { rows: ledger.days.map((e) => JSON.parse(JSON.stringify(e))), keyText };
}

test("the formats are the ledger library's, byte for byte", () => {
  assert.deepEqual(V.BOOKS, L.BOOKS);
  assert.equal(V.GENESIS, L.GENESIS);
  const shas = { g7: sha("a"), k: sha("b") };
  assert.equal(V.rootText("2026-11-30", shas), L.rootText("2026-11-30", shas));
  assert.equal(V.chainText("2026-11-30", "r", "p"), L.chainText("2026-11-30", "r", "p"));
  assert.equal(V.signMessage("2026-11-30", "c"), L.signMessage("2026-11-30", "c"));
});

test("a real chain checks out; a changed book breaks it; a forged signature is BAD; anchoring is read from the proof", async () => {
  const { rows, keyText } = await ledgerOf();
  const ok = await V.verifyRows(rows, keyText);
  assert.equal(ok.chain.state, "OK");
  assert.equal(ok.chain.days, 2);
  assert.equal(ok.sig.state, "OK");
  assert.equal(ok.btc.state, "NONE");

  const tampered = JSON.parse(JSON.stringify(rows));
  tampered[0].books.g7.sha = sha("changed after the fact");
  assert.deepEqual((await V.verifyRows(tampered, keyText)).chain, { state: "BROKEN", at: "2026-11-30", days: 2 });

  const forged = JSON.parse(JSON.stringify(rows));
  forged[1].sig.b64 = b64(new Uint8Array(64));
  assert.equal((await V.verifyRows(forged, keyText)).sig.state, "BAD");
  assert.equal((await V.verifyRows(rows, null)).sig.state, "NO_KEY");

  const pending = Uint8Array.from([0x00, 0x4f, 0x70, 0x65, 0x6e, 0x83, 0xdf, 0xe3, 0x0d, 0x2e, 0xf9, 0x0c, 0x8e]);
  const anchored = Uint8Array.from([...pending, 0x00, 0x05, 0x88, 0x96, 0x0d, 0x73, 0xd7, 0x19, 0x01, 0x03]);
  const withOts = JSON.parse(JSON.stringify(rows));
  withOts[1].ots = [{ cal: "a", b64: b64(pending) }, { cal: "b", b64: b64(anchored) }];
  assert.deepEqual((await V.verifyRows(withOts, keyText)).btc, { state: "ANCHORED", proofs: 2, anchored: 1 });
  withOts[1].ots = [{ cal: "a", b64: b64(pending) }];
  assert.equal((await V.verifyRows(withOts, keyText)).btc.state, "PENDING");
  assert.equal((await V.verifyRows([], null)).chain.state, "EMPTY");
});

test("the rows come from the public database's anon read, never the site's own API", async () => {
  const { rows, keyText } = await ledgerOf();
  const asked = [];
  const r = await V.loadRows({ url: "https://db.test", anonKey: "anon", fetchImpl: async (u, init) => { asked.push([u, init.headers.apikey]); return Response.json(u.includes("v2_ledger_reveals") ? [{ text: keyText }] : rows); } });
  assert.equal(r.rows.length, 2);
  assert.equal(r.keyText, keyText);
  assert.ok(asked.every(([u, k]) => u.startsWith("https://db.test/rest/v1/v2_ledger") && k === "anon"));
});

test("the terminal command recomputes the same root and chain with curl, jq and sha256sum", { skip: (() => { try { execFileSync("jq", ["--version"]); execFileSync("sha256sum", ["--version"]); return false; } catch { return "jq or sha256sum missing"; } })() }, async () => {
  const { rows } = await ledgerOf();
  const e = rows[1];
  const view = { d: e.d, root: e.root, prev: e.prev, chain: e.chain, books: Object.fromEntries(Object.entries(e.books).map(([b, x]) => [b, { sha256: x.sha, lines: x.lines }])) };
  const dir = mkdtempSync(join(tmpdir(), "v2cli-"));
  writeFileSync(join(dir, "v.json"), JSON.stringify(view));
  const script = V.cliCommand(e.d).split("\n").slice(1).join("\n");
  const out = execFileSync("bash", ["-c", `D=${e.d}; ${script}`], { cwd: dir, encoding: "utf8" }).trim().split("\n");
  assert.deepEqual(out, [e.root, e.root, e.chain, e.chain], "the recomputed root and chain equal the recorded ones");
  assert.match(V.cliCommand(e.d).split("\n")[0], /^D=2026-12-01; curl -s https:\/\/likelink2\.vercel\.app\/api\/v2\/verify\/\$D > v\.json$/);
});
