// 🔐 /v2 and /v1-benchmark: the in-browser check recomputes exactly what the ledger sealed, a real
// Ed25519 signature passes and a forged one fails, and the pages say only what is.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createHash, generateKeyPairSync, sign } from "node:crypto";
import * as page from "../public/v2-verify.js";
import { BOOKS, GENESIS, chainText, keyLine, rootText, sealDay, signMessage } from "../radar-v2/lib/ledger.js";
import { V2 } from "../radar-v2/lib/config.js";
import { verifyView } from "../radar-v2/edge/core.js";

const sha = (t) => createHash("sha256").update(t).digest("hex");

test("the page's texts are the ledger's own, byte for byte", () => {
  assert.deepEqual([...page.BOOKS], [...BOOKS]);
  assert.equal(page.GENESIS, GENESIS);
  assert.equal(page.START, V2.startDay);
  const shas = { g7: "a".repeat(64), w: "b".repeat(64), k: "c".repeat(64), a30: "nothex" };
  assert.equal(page.rootText("2026-11-30", shas), rootText("2026-11-30", shas));
  assert.equal(page.chainText("2026-11-30", "d".repeat(64), GENESIS), chainText("2026-11-30", "d".repeat(64), GENESIS));
  assert.equal(page.signMessage("2026-11-30", "e".repeat(64)), signMessage("2026-11-30", "e".repeat(64)));
});

function sealedWithKey() {
  const { publicKey, privateKey } = generateKeyPairSync("ed25519");
  const raw = publicKey.export({ format: "der", type: "spki" }).subarray(-32);
  const key = { alg: "Ed25519", kid: sha(raw).slice(0, 16), pub: raw.toString("base64"), since: "2026-11-30" };
  const k = `v2|2026-11-30|k|v1\n${keyLine(key)}`;
  const s = sealDay("2026-11-30", { g7: "v2|2026-11-30|g7|v1\ng|7|v2|lk_aaaaaaaaaa|1,2|10|2026-12-07", k }, GENESIS, sha);
  s.entry.sig = { alg: "Ed25519", kid: key.kid, b64: sign(null, Buffer.from(signMessage("2026-11-30", s.entry.chain)), privateKey).toString("base64") };
  return { entry: { ...s.entry, revealed: { k } }, key, privateKey };
}

test("a sealed day checks in the browser: root, chain and a real signature; any change is caught", async () => {
  const { entry, key } = sealedWithKey();
  assert.deepEqual(page.keyFromText(verifyView(entry, { book: "k" }).text), key, "the key comes from the genesis book itself");
  const view = verifyView(entry);
  assert.deepEqual(await page.checkDay(view, key), { ok: true, root: true, chain: true, sig: "OK" });
  assert.equal((await page.checkDay({ ...view, root: "f".repeat(64) }, key)).root, false);
  assert.equal((await page.checkDay({ ...view, prev: "1".repeat(64) }, key)).chain, false);
  const forged = { ...view, signature: { ...view.signature, b64: Buffer.alloc(64, 7).toString("base64") } };
  assert.deepEqual(await page.checkDay(forged, key), { ok: false, root: true, chain: true, sig: "BAD" });
  assert.equal((await page.checkDay({ ...view, signature: { ...view.signature, kid: "0000000000000000" } }, key)).sig, "OTHER_KEY");
  assert.equal((await page.checkDay(view, { ...key, kid: "ffffffffffffffff" })).sig, "OTHER_KEY");
  assert.equal((await page.checkDay(view, null)).sig, "NO_KEY");
});

test("the page reads only V2's own endpoints and says what it found", async () => {
  const { entry } = sealedWithKey();
  const asked = [];
  const json = (status, body) => ({ status, headers: { get: () => "application/json; charset=utf-8" }, json: async () => body });
  const live = async (u) => {
    asked.push(u);
    if (u === "/api/v2/pulse") return json(200, { sealedDays: 1, first: "2026-11-30", latest: { d: "2026-11-30", chain: entry.chain, claims: 1, signed: true, bitcoin: 0 }, chainOk: true });
    if (u === "/api/v2/verify/2026-11-30") return json(200, verifyView(entry));
    if (u === "/api/v2/verify/2026-11-30?book=k") return json(200, verifyView(entry, { book: "k" }));
    return json(404, { error: "not_found" });
  };
  const r = await page.loadLedger({ fetchImpl: live });
  assert.equal(r.state, "SEALED");
  assert.equal(r.check.ok, true);
  assert.equal(r.check.sig, "OK");
  assert.ok(asked.every((u) => u.startsWith("/api/v2/")));
  assert.equal((await page.loadLedger({ fetchImpl: async () => json(200, { sealedDays: 0, first: null, latest: null, chainOk: null }) })).state, "BEFORE_START");
  assert.equal((await page.loadLedger({ fetchImpl: async () => json(503, { error: "paused" }) })).state, "PAUSED");
  assert.equal((await page.loadLedger({ fetchImpl: async () => ({ status: 200, headers: { get: () => "text/html" }, json: async () => ({}) }) })).state, "UNAVAILABLE", "the GitHub Pages mirror has no API: its HTML is never read as data");
  assert.equal((await page.loadLedger({ fetchImpl: async () => { throw new Error("offline"); } })).state, "UNAVAILABLE");
});

test("the days ahead are the ones the rules fix: each horizon's grading day and its text's reveal day", () => {
  assert.deepEqual(page.milestones("2026-11-30", "2026-11-29").map((m) => [m.h, m.due, m.reveal, m.inDays]), [[3, "2026-12-03", "2026-12-06", 4], [7, "2026-12-07", "2026-12-10", 8], [14, "2026-12-14", "2026-12-17", 15], [30, "2026-12-30", "2027-01-02", 31]]);
  assert.equal(page.milestones("2026-11-30", "2027-02-01")[0].inDays, 0);
});

test("the pages: Hebrew, right to left, /v2 open to search (the owner, 29.11), no outside script or font, and only what is", () => {
  for (const f of ["public/v2.html", "public/v1-benchmark.html"]) {
    const html = readFileSync(f, "utf8");
    assert.match(html, /<html lang="he" dir="rtl">/, f);
    if (f === "public/v2.html") {
      assert.match(html, /<meta name="robots" content="index, follow, max-image-preview:large">/, f);
      const ld = JSON.parse(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/.exec(html)[1]);
      assert.deepEqual(ld["@graph"].map((x) => x["@type"]), ["Dataset", "SoftwareApplication"], "the ledger as a Dataset, the radar as an application");
    } else assert.match(html, /<meta name="robots" content="noindex, follow">/, f);
    assert.match(html, /<a class="skip" href="#main">/, `${f}: a skip link`);
    assert.ok(!/<script[^>]+src="https?:|<link[^>]+href="https?:\/\/fonts/.test(html), `${f}: nothing loaded from another site (no visitor's address sent anywhere)`);
    const text = html.replace(/<style[\s\S]*?<\/style>|<script[\s\S]*?<\/script>|<[^>]+>/g, " ");
    assert.ok(!/(^|\s)לא(\s|$)|אי אפשר|אין /.test(text), `${f}: public copy says what is ("המילה לא כבר מרחיקה")`);
    assert.ok(!/היחיד|הכי טוב|מספר 1|מבטיח|הבטחה|בטוח|guarantee|the only/i.test(text), `${f}: no promise and no "the only"`);
    assert.ok(!/weight|score|threshold|prior/i.test(text), `${f}: nothing of the engine`);
  }
  const v2 = readFileSync("public/v2.html", "utf8");
  assert.match(v2, /<script type="module" src="\/v2-verify\.js"><\/script>/);
  assert.match(v2, /aria-live="polite"/);
  assert.match(v2, /<dialog data-cert aria-labelledby="cert-title">/);
  const js = readFileSync("public/v2-verify.js", "utf8");
  assert.ok(!/(^|[\s"'])לא(\s|$)/m.test(js.replace(/^\s*\/\/.*$/gm, "")), "the page's messages say what is");
});
