// 🌳 Radar V2's format 2 (the owner, 29.11): every claim a salted leaf of the day's Merkle tree (book m), the release
// sealed every morning (book r), the 3-day horizon and the trap warnings, one claim proven alone, and the offline
// proof bundle that anyone checks on their own computer (scripts/radar-v2/verify-bundle.mjs) or in the browser
// (public/v2-verify.js) — the same steps, the same answers, and every tampering found.
import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const R = await import("../radar-v2/lib/registry.js");
const MK = await import("../radar-v2/lib/merkle.js");
const L = await import("../radar-v2/lib/ledger.js");
const P = await import("../radar-v2/lib/predict.js");
const B = await import("../radar-v2/lib/bundle.js");
const CLI = await import("../scripts/radar-v2/verify-bundle.mjs");
const PAGE = await import("../public/v2-verify.js");
const SRC = await import("../src/lib/v2/verify.js");
const { runV2, attachProofs } = await import("../scripts/radar-v2/run.mjs");
const { otsProof, toBase64 } = await import("../src/lib/growth/radarSeal.js");
const sha = (t) => createHash("sha256").update(t).digest("hex");
const salt = (i) => sha(`salt${i}`).slice(0, 32);
const day = (n) => new Date(Date.parse("2026-11-20T00:00:00Z") + n * 86_400_000).toISOString().slice(0, 10);

function v1State(dir) {
  mkdirSync(dir, { recursive: true });
  const items = {}; const pool = {};
  for (let i = 0; i < 40; i++) {
    const id = String(1005000000100 + i);
    items[id] = Array.from({ length: 11 }, (_, d) => [day(d), Math.round((40 + i * 7) * Math.pow(1.03 + (i % 5) / 100, d))]);
    pool[id] = { id, title: `new gadget model ${i}`, image: "https://ae01.alicdn.com/x.jpg", link: "https://s.click.aliexpress.com/e/x", price: 20, category: "home", first: day(0), seen: day(10), orders: items[id].at(-1)[1] };
  }
  writeFileSync(join(dir, "items.json"), JSON.stringify(items));
  writeFileSync(join(dir, "fresh.json"), JSON.stringify(pool));
  writeFileSync(join(dir, "board.json"), JSON.stringify({ at: `${day(10)}T05:40:00Z`, ledger: { d: day(10), sha256: "b".repeat(64) } }));
}

test("one book order everywhere: the registry, the ledger, the offline verifier and both browser verifiers", () => {
  for (const copy of [L.BOOKS, CLI.BOOKS, PAGE.BOOKS, SRC.BOOKS]) assert.deepEqual([...copy], [...R.BOOKS]);
  assert.equal(CLI.rootText("2026-11-30", { g3: sha("a") }), L.rootText("2026-11-30", { g3: sha("a") }));
  assert.equal(PAGE.rootText("2026-11-30", { m: sha("m") }), L.rootText("2026-11-30", { m: sha("m") }));
  assert.match(R.releaseLine(sha), /^r\|engine=\d+\.\d+\.\d+\|creative=\d+\.\d+\.\d+\|security=\d+\.\d+\.\d+\|format=2\|registry=[0-9a-f]{64}$/);
  assert.deepEqual(R.releaseOfText(`v2|2026-11-30|r|v2\n${R.releaseLine(sha)}`).engine, R.RELEASE.engine);
});

test("the Merkle tree: every leaf provable alone; a changed line, salt or sibling is found; odd counts never double a node", () => {
  for (const n of [1, 2, 3, 5, 8, 13, 40]) {
    const texts = { g7: L.bookText("2026-11-30", "g7", Array.from({ length: n }, (_, i) => `g|7|v2|lk_${String(i).padStart(10, "a")}|1|10|2026-12-07`)), t3: L.bookText("2026-11-30", "t3", ["t|3|v2|lk_bbbbbbbbbb|2|20|2026-12-03"]) };
    const salts = MK.leavesOf(texts).map((_, i) => salt(i));
    const tree = MK.treeOf("2026-11-30", texts, salts, sha);
    assert.equal(tree.n, n + 1);
    for (let i = 0; i < tree.n; i++) assert.equal(MK.checkProof(MK.proofOf("2026-11-30", tree, i), sha).ok, true, `leaf ${i} of ${tree.n}`);
    const p = MK.proofOf("2026-11-30", tree, 0);
    assert.equal(MK.checkProof({ ...p, line: `${p.line}x` }, sha).why, "leaf");
    assert.equal(MK.checkProof({ ...p, salt: salt(99) }, sha).why, "leaf");
    if (p.path.length) assert.equal(MK.checkProof({ ...p, path: [p.path[0].replace(/.$/, (c) => (c === "0" ? "1" : "0"))] }, sha).why, "path");
    assert.match(MK.merkleLines(tree).at(-1), new RegExp(`^m\\|all\\|${n + 1}\\|${tree.root}$`));
  }
  assert.throws(() => MK.treeOf("2026-11-30", { g7: "h\nline" }, [], sha), /salt/);
  assert.equal(MK.treeOf("2026-11-30", {}, [], sha).root, sha("v2empty|2026-11-30"), "a NO_LOCK day still has a root");
});

test("traps: the ranking's fastest that V2 refused as saturated, known or fading, graded by the same line, inverted", () => {
  const ent = (id, pace, why) => ({ id, why, vel: { orders: 100, pace, low: 5 }, basket: [id], score: 0.5, category: "home" });
  const scored = [ent("lk_aaaaaaaaaa", 90, "saturated"), ent("lk_bbbbbbbbbb", 80, "small"), ent("lk_cccccccccc", 70, "fading"), ent("lk_dddddddddd", 60, null)];
  const day1 = P.pickDay(scored, "2026-11-30", { rules: { ...(P.V2 || {}), ...{ horizons: [3], trapHorizons: [3], arriveHorizons: [7], k: 20, kArrive: 10, kTrap: 10, trapLook: 60, minOrders: 10, maxOrders: 25000, growLine: { 3: 10 } } }, items: {} });
  const traps = day1.picks.filter((p) => p.kind === "t");
  assert.deepEqual(traps.map((p) => p.e), ["lk_aaaaaaaaaa", "lk_cccccccccc"], "small is never a trap; fastest first");
  assert.equal(day1.picks.filter((p) => p.kind === "a").length, 0, "no arrival claim at 3 days");
  const items = { lk_aaaaaaaaaa: [["2026-11-30", 100], ["2026-12-03", 105]] };
  const t = { ...traps[0], basket: ["lk_aaaaaaaaaa"], base: 100 };
  assert.equal(P.gradeTrap(t, items, "2026-12-03", { rules: { growLine: { 3: 10 }, grace: 3 } }).r, "HIT", "+5% stayed under +10%: the trap held");
  assert.equal(P.gradeTrap(t, { lk_aaaaaaaaaa: [["2026-11-30", 100], ["2026-12-03", 120]] }, "2026-12-03", { rules: { growLine: { 3: 10 }, grace: 3 } }).r, "MISS");
  assert.match(P.sheetLines(traps, "t3")[0], /^t\|3\|v2\|lk_aaaaaaaaaa\|lk_aaaaaaaaaa\|\d+\|2026-12-03$/, "a trap's line names no reason");
});

test("a sealed LOCK day: the Merkle book over every claim, the release book, salts private, each pick on its leaf; a graded claim proven alone", async () => {
  const root = mkdtempSync(join(tmpdir(), "v2merkle-"));
  v1State(join(root, "v1"));
  const out = await runV2(join(root, "v1"), join(root, "v2"), { env: { V2_WORLD: "0", V2_BACKTEST: "0", V2_CALIBRATE: "0", V2_OTS: "0" }, fetchImpl: async () => { throw new Error("offline"); }, today: "2026-11-30", main: true });
  assert.equal(out.lock, true);
  const ledger = JSON.parse(readFileSync(join(root, "v2", "v2-ledger.json"), "utf8"));
  const pub = readFileSync(join(root, "v2", "v2-ledger-public.json"), "utf8");
  const t = ledger.texts["2026-11-30"];
  const leaves = MK.leavesOf(t);
  assert.ok(leaves.length > 0 && leaves.some((l) => l.book === "g3"), "the 3-day growth book is sealed");
  assert.equal(ledger.salts["2026-11-30"].length, leaves.length, "one salt per claim");
  for (const s of ledger.salts["2026-11-30"]) assert.ok(!pub.includes(s), "no salt in the public file");
  const tree = MK.treeOf("2026-11-30", t, ledger.salts["2026-11-30"], sha);
  assert.equal(MK.merkleOfText(t.m).root, tree.root);
  assert.equal(R.releaseOfText(t.r).registry, sha(R.registryText()));
  const e = ledger.days[0];
  assert.ok(e.books.m && e.books.r && e.books.k && e.sig?.b64, "m, r and the genesis key in the signed day");
  const preds = JSON.parse(readFileSync(join(root, "v2", "v2-predictions.json"), "utf8"));
  assert.ok(preds.open.length && preds.open.every((p) => p.leaf && Number.isInteger(p.leaf.i)), "every pick knows its leaf");
  const graded = [{ ...preds.open[0], g: { r: "HIT", pct: 30, at: "2026-12-03" } }];
  assert.equal(attachProofs(graded, ledger, sha), 1);
  assert.equal(MK.checkProof(graded[0].proof, sha).ok, true);
  assert.ok(!JSON.stringify(graded[0].proof).includes(preds.open[1].e) || preds.open[1].e === preds.open[0].e, "a proof names no other claim");

  // The bundle: the function builds it from public rows; anyone checks it offline and in the browser.
  e.ots = [{ cal: "a.pool.opentimestamps.org", b64: toBase64(otsProof(e.chain, new Uint8Array([0xf1, 0x04, 1, 2, 3, 4]))) }];
  const rows = ledger.days.map((x) => ({ ...x }));
  const reveals = { "2026-11-30": { k: t.k, m: t.m } };
  const claim = B.bundleOf({ day: "2026-11-30", days: rows, reveals, claim: graded[0].proof, grade: { result: "HIT", pct: 30, graded_on: "2026-12-03" } });
  const whole = B.bundleOf({ day: "2026-11-30", days: rows, reveals });
  for (const b of [claim, whole]) {
    const r = CLI.verifyBundle(b);
    assert.equal(r.ok, true, JSON.stringify(r.steps.filter((s) => !s.ok)));
    const w = await PAGE.checkBundle(JSON.parse(JSON.stringify(b)));
    assert.equal(w.ok, true, JSON.stringify(w.steps.filter((s) => !s.ok)));
    assert.deepEqual(w.steps.map((s) => s.step), r.steps.map((s) => s.step), "the browser runs the same steps");
  }
  assert.equal(claim.kind, "claim");
  assert.ok(!("salts" in claim) && !JSON.stringify(claim).includes(ledger.salts["2026-11-30"][claim.claim.i === 0 ? 1 : 0]), "only this claim's salt");
  const bad = (f) => { const b = JSON.parse(JSON.stringify(claim)); f(b); return CLI.verifyBundle(b).steps.filter((s) => !s.ok).map((s) => s.step); };
  assert.deepEqual(bad((b) => { b.claim.line = b.claim.line.replace(/\d{4}-\d{2}-\d{2}$/, "2027-01-01"); }), ["claim_leaf", "claim_path"]);
  assert.ok(bad((b) => { b.entry.books.g7.sha = sha("edited later"); }).includes("day_root"));
  assert.ok(bad((b) => { b.key.pub = "A".repeat(43) + "="; }).includes("signature"));
  assert.ok(bad((b) => { b.entry.ots = [{ b64: toBase64(otsProof(sha("other"), new Uint8Array([0xf1, 0x04, 1, 2, 3, 4]))) }]; }).includes("timestamps"));
  assert.equal(PAGE.milestones("2026-11-30", "2026-11-29")[0].h, 3, "the first grade after 3 days");
});
