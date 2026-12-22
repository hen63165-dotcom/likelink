// 📖 The public decision record (research/lib/decisionPublic.js): counts and fingerprints only, nothing dropped,
// nothing of the experiment's protocol changed, and a page whose words say what IS.
import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { DP, decisionSheet } from "../research/lib/decisionProof.js";
import { PUB, categoryOf, decisionPage, decisionPublic } from "../research/lib/decisionPublic.js";

const day = (i) => new Date(Date.UTC(2026, 10, 1 + i)).toISOString().slice(0, 10);
function memory(days, items) {
  const byDay = {};
  for (let i = 0; i < days; i += 1) {
    const p = {}, c = {};
    for (const [id, f] of Object.entries(items)) { const v = f.price(i); if (v != null) p[id] = v; if (f.cat) c[id] = f.cat; }
    byDay[day(i)] = { o: {}, p, c };
  }
  return byDay;
}
const sha = (t) => createHash("sha256").update(t).digest("hex");

test("the experiment's protocol block is exactly the registered one", () => {
  const src = readFileSync(new URL("../research/lib/decisionProof.js", import.meta.url), "utf8");
  const exp = JSON.parse(readFileSync(new URL("../research/experiments/EXP-008.json", import.meta.url), "utf8"));
  assert.equal(sha(src.split("import {")[0]), exp.protocol_sha256);
});

test("every sealed line of a final morning is counted once; a pending morning is never counted", () => {
  const items = {};
  for (let k = 0; k < 40; k += 1) items[`h${k}`] = { cat: "rings", price: (i) => (i < 10 ? 100 : i === 10 ? 130 : 100) }; // high on day 10, back after
  for (let k = 0; k < 5; k += 1) items[`n${k}`] = { price: (i) => (i < 10 ? 100 : i === 10 ? 130 : null) };               // high, then unread
  const byDay = memory(22, items);
  const book = {};
  for (const d of [day(10), day(20)]) {
    const s = decisionSheet(byDay, d);
    if (s) book[d] = { sha: s.sha, list: s.list };
  }
  const pub = decisionPublic(book, byDay, { now: Date.UTC(2026, 10, 23) });
  const first = pub.mornings.find((m) => m.day === day(10));
  assert.equal(first.state, "FINAL");
  const w = first.counts.wait;
  assert.equal(w.saved + w.cost + w.flat + w.noReading, w.all);
  assert.equal(w.saved, 40);
  assert.equal(w.noReading, 5);
  const last = pub.mornings.find((m) => m.day === day(20));
  if (last) { assert.equal(last.state, "PENDING"); assert.equal(last.counts, null); assert.ok(last.finalFrom > last.day); }
  assert.equal(pub.decided, false);
  assert.equal(pub.claims.WAIT, "IN_TEST");
  const rings = pub.categories.find((c) => c.category === "rings");
  assert.equal(rings.wait.all, 40);
  assert.equal(rings.state.wait, "MEASURED");
  const none = pub.categories.find((c) => c.category === "uncategorised");
  assert.equal(none.wait.all, 5);
  assert.equal(none.state.wait, "BUILDING");
  assert.equal(PUB.minCategory, DP.minSide);
});

test("the record carries counts and fingerprints only", () => {
  const byDay = memory(20, { 1005001234567890: { cat: "rings", price: (i) => (i === 10 ? 130 : 100) } });
  const s = decisionSheet(byDay, day(10));
  const pub = decisionPublic({ [day(10)]: { sha: s.sha, list: s.list } }, byDay, {});
  const text = JSON.stringify(pub);
  assert.ok(!text.includes("1005001234567890"));
  assert.ok(!/"price"|"id"/.test(text));
  assert.deepEqual(categoryOf(byDay), { 1005001234567890: "rings" });
});

test("the page: no script, what-IS wording, every count printed", () => {
  const byDay = memory(20, { a: { cat: "rings", price: (i) => (i === 10 ? 130 : 100) } });
  const s = decisionSheet(byDay, day(10));
  const html = decisionPage(decisionPublic({ [day(10)]: { sha: s.sha, list: s.list } }, byDay, { now: Date.UTC(2026, 10, 21) }));
  assert.ok(!/<script/i.test(html));
  const words = html.replace(/<style>[\s\S]*?<\/style>/, "").replace(/<[^>]+>/g, " ");
  assert.ok(!/(^|[\s"'(])(לא|אין|ללא)([\s.,:"')]|$)/.test(words), "public wording says what IS");
  assert.match(html, /בבדיקה/);
  assert.match(decisionPage({}), /פנקס עצות המחיר/);
});

test("the wiring: release upload, deploy copy, routes", () => {
  const run = readFileSync(new URL("../scripts/research/decision-proof.mjs", import.meta.url), "utf8");
  assert.match(run, /decision-public\.json/);
  const dep = readFileSync(new URL("../.github/workflows/deploy-frontend.yml", import.meta.url), "utf8");
  assert.match(dep, /dist\/radar\/decisions\.json/);
  const v = JSON.parse(readFileSync(new URL("../vercel.json", import.meta.url), "utf8"));
  assert.ok(v.rewrites.find((r) => r.source === "/decisions"));
  assert.ok(v.rewrites.find((r) => r.source === "/decisions.json"));
  assert.match(readFileSync(new URL("../public/_redirects", import.meta.url), "utf8"), /^\/decisions\s/m);
});
