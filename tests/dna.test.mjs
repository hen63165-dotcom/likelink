// 🧬 Product DNA (dna/, docs/dna/AUDIT.md; the owner, 13.12: an isolated product-identity engine that
// never forces a match). These tests pin: the four verdicts and that SAME needs two families; identities
// only through the founder; the gate's numbers; and the isolation — the engine imports nothing of the
// radars, its workflow writes nothing anywhere, and no radar loads it.
import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { attributesOf, contradictions, evidenceOf, photoFile, tokensOf } from "../dna/lib/evidence.js";
import { DNA, candidatePairs, matchPair } from "../dna/lib/match.js";
import { dnaId, identitiesOf } from "../dna/lib/cluster.js";
import { GATE, evaluate, labelsText, splitLabels, wilsonLower } from "../dna/lib/eval.js";
import { runDna } from "../scripts/dna/run.mjs";

const L = (id, title, o = {}) => evidenceOf({ id, title, image: o.image || `https://ae01.alicdn.com/kf/S${id}abcdefgh.jpg`, price: o.price ?? 20, category: o.category || "home", shop: o.shop || `9${id}`, first: o.first || "2026-12-01" });
const v = (...x) => x;

test("evidence: words, stated amounts, colours and the photo's file", () => {
  assert.deepEqual([...tokensOf("New 2026 Hot Sale Glass Cups for Women 500ml")].sort(), ["500ml", "cup", "glass"]);
  const a = attributesOf("Glass cup 500ml 2pcs black");
  assert.deepEqual([...a.amounts.volume], [500]);
  assert.deepEqual([...a.amounts.count], [2]);
  assert.ok(a.colours.has("black"));
  assert.deepEqual([...attributesOf("bottle 1.5L").amounts.volume], [1500]);
  assert.equal(photoFile("https://ae01.alicdn.com/kf/Sabc12345678.jpg_350x350.jpg"), "Sabc12345678");
  assert.deepEqual(contradictions(attributesOf("cup 500ml"), attributesOf("cup 350ml")), ["volume"]);
  assert.deepEqual(contradictions(attributesOf("cup 500ml"), attributesOf("cup")), []);
});

test("SAME needs the words AND the picture; either alone is UNKNOWN", () => {
  const a = L("1000001", "Cloud shaped ceramic night lamp");
  const b = L("1000002", "Cloud shaped ceramic night lamp");
  const same = matchPair(a, b, { photo: { 1000001: v(1, 0, 0), 1000002: v(1, 0.01, 0) } });
  assert.equal(same.verdict, "SAME");
  assert.equal(same.ruleset, DNA.ruleset);
  assert.ok(same.evidence.some((e) => e.family === "photo") && same.confidence > 0.9);
  assert.equal(matchPair(a, b, {}).verdict, "UNKNOWN"); // words alone
  const c = L("1000003", "Folding silicone travel kettle");
  const onlyPhoto = matchPair(a, c, { photo: { 1000001: v(1, 0, 0), 1000003: v(1, 0, 0) } });
  assert.equal(onlyPhoto.verdict, "UNKNOWN"); // a picture alone
  assert.equal(matchPair(a, c, {}), null); // unrelated: nothing kept
});

test("a stated difference is a VARIANT; the same words over another picture are SIMILAR", () => {
  const a = L("2000001", "Glass water bottle 500ml");
  const b = L("2000002", "Glass water bottle 1000ml");
  const p = { photo: { 2000001: v(1, 0), 2000002: v(1, 0) }, title: { 2000001: v(1, 0), 2000002: v(1, 0.05) } };
  assert.equal(matchPair(a, b, p).verdict, "VARIANT");
  const c = L("2000003", "Glass water bottle 500ml");
  assert.equal(matchPair(a, c, { photo: { 2000001: v(1, 0), 2000003: v(0.5, 0.86) } }).verdict, "SIMILAR");
  assert.equal(matchPair(a, c, { photo: { 2000001: v(1, 0), 2000003: v(0.9, 0.436) } }).verdict, "VARIANT");
  const far = L("2000004", "Glass water bottle 500ml", { price: 900 });
  assert.equal(matchPair(a, far, { photo: { 2000001: v(1, 0), 2000004: v(1, 0) } }).verdict, "UNKNOWN");
});

test("candidate pairs stay inside one shop area and skip a crowded bucket", () => {
  const recs = [L("3000001", "Cloud ceramic lamp"), L("3000002", "Cloud ceramic lamp"), L("3000003", "Cloud ceramic lamp", { category: "toys" })];
  assert.deepEqual(candidatePairs(recs), [["3000001", "3000002"]]);
  const crowd = Array.from({ length: 60 }, (_, i) => L(String(4000000 + i), "Plain cotton sock"));
  assert.equal(candidatePairs(crowd).length, 0);
});

test("identities: only SAME, only with the founder, never a chain", () => {
  const m = (a, b, verdict, confidence = 0.97) => ({ a, b, verdict, confidence, evidence: [], ruleset: "dna-1" });
  const r = identitiesOf([m("1", "2", "SAME"), m("2", "3", "SAME"), m("1", "4", "SAME", 0.96), m("5", "6", "SIMILAR"), m("1", "7", "VARIANT"), m("8", "9", "UNKNOWN")], { first: { 1: "2026-12-01", 2: "2026-12-02" } });
  const g = r.identities[dnaId("aliexpress", "1")];
  assert.equal(g.founder, "1");
  assert.deepEqual(g.members.map((x) => x.id).sort(), ["2", "4"]);
  assert.equal(r.of["3"], undefined); // 3 matched 2, not the founder
  assert.equal(r.refused, 1);
  assert.equal(r.of["5"], undefined);
  assert.equal(r.variants.length, 1);
  assert.match(dnaId("aliexpress", "1"), /^dna_[a-z0-9]+$/);
});

test("the gate: fixed numbers, a Wilson bound, false merges and splits counted", () => {
  assert.deepEqual({ ...GATE }, { version: "dna-gate-1", precisionLower: 0.99, recall: 0.5, z: 1.96 });
  assert.ok(wilsonLower(381, 381) >= 0.99 && wilsonLower(380, 380) < 0.99);
  const labels = [{ a: "1", b: "2", label: "SAME" }, { a: "3", b: "4", label: "SAME" }, { a: "5", b: "6", label: "SIMILAR" }, { a: "7", b: "8", label: "SAME" }];
  const ms = [{ a: "2", b: "1", verdict: "SAME" }, { a: "5", b: "6", verdict: "SAME" }, { a: "3", b: "4", verdict: "UNKNOWN" }];
  const e = evaluate(labels, ms);
  assert.equal(e.truePositives, 1);
  assert.equal(e.falseMerges, 1);
  assert.equal(e.falseSplits, 2);
  assert.equal(e.unknownOnSame, 1);
  assert.equal(e.precision, 0.5);
  assert.equal(e.pass, false);
  const many = Array.from({ length: 400 }, (_, i) => ({ a: `a${i}`, b: `b${i}`, label: "SAME" }));
  assert.equal(evaluate(many, many.map((l) => ({ a: l.a, b: l.b, verdict: "SAME" }))).pass, true);
  const { dev, blind } = splitLabels(many);
  assert.equal(dev.length + blind.length, 400);
  assert.ok(blind.length > 100 && blind.length < 220);
  assert.deepEqual(splitLabels(many).blind, blind); // the split never moves
  assert.equal(labelsText([{ a: "2", b: "1", label: "SAME" }]), "1|2|SAME");
});

test("the run on a pool: counts only in the log, nothing written into the state", async () => {
  const dir = mkdtempSync(join(tmpdir(), "dna-"));
  const pool = {};
  const add = (id, title, o = {}) => { pool[id] = { id, title, image: o.image || `https://ae01.alicdn.com/kf/S${id}abcdefgh.jpg`, price: 20, category: "home", shop: o.shop || `7${id}`, first: "2026-12-01", orders: 50 }; };
  add("5000001", "Cloud shaped ceramic night lamp");
  add("5000002", "Cloud shaped ceramic night lamp", { image: "https://ae01.alicdn.com/kf/S5000001abcdefgh.jpg" });
  add("5000003", "Cloud shaped ceramic night lamp");
  add("5000004", "Folding silicone travel kettle 600ml");
  writeFileSync(join(dir, "fresh.json"), JSON.stringify(pool));
  const before = readdirSync(dir).sort();
  const lines = [];
  const asked = [];
  const r = await runDna(dir, { photos: true, log: (s) => lines.push(s), loadPhotos: async (todo) => { asked.push(...todo.map((t) => t.id)); return { vectors: {}, failed: todo.length }; } });
  assert.equal(r.tally.SAME, 1); // the same title and the same photo file
  assert.equal(r.tally.UNKNOWN, 2); // the same title, the picture unread
  assert.equal(r.identities, 1);
  assert.ok(asked.includes("5000003"));
  assert.deepEqual(readdirSync(dir).sort(), before);
  const text = lines.join("\n");
  assert.ok(!/500000\d|Cloud|kettle|alicdn/.test(text), "the log names no listing");
  assert.match(text, /unmeasured until pairs are labelled/);
});

test("isolation: the engine loads nothing of the radars, and no radar loads the engine", () => {
  const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
  for (const f of readdirSync(new URL("../dna/lib/", import.meta.url))) {
    const src = read(`dna/lib/${f}`);
    for (const m of src.matchAll(/from\s+"([^"]+)"/g)) assert.match(m[1], /^\.\/[a-z]+\.js$/, `${f} imports only its own folder`);
    assert.ok(!/fetch\(|node:fs|process\.env/.test(src), `${f} is pure`);
  }
  const run = read("scripts/dna/run.mjs");
  assert.ok(!/radar-v2|radar-v3/.test(run));
  assert.ok(!/writeFileSync\(join\(dir/.test(run), "never writes into the radar's state dir");
  const wf = read(".github/workflows/product-dna.yml");
  assert.match(wf, /permissions:\n  contents: read/);
  assert.ok(!/schedule:|gh release (upload|create|delete)|git push|ALIEXPRESS|contents: write/.test(wf));
  for (const dir of ["radar-v2/lib", "radar-v3/lib", "scripts/radar-v2", "scripts/radar-v3", "scripts/catalog", "api/_utils", "src/lib/growth"]) {
    for (const f of readdirSync(new URL(`../${dir}/`, import.meta.url))) {
      if (!/\.(m?js)$/.test(f)) continue;
      assert.ok(!/["'][./]*\/dna\/lib\//.test(read(`${dir}/${f}`)), `${dir}/${f} does not load the DNA engine`);
    }
  }
});
