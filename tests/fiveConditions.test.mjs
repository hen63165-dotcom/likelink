// 🏁 The five conditions (src/lib/radar/fiveConditions.js; the owner, 9.12, over an outside audit's five conditions
// for leading the market: "break through, no lies"). Each condition is answered only from the records, by a bar
// written in the module; a missing record is "in test", never a pass; a result below its bar is shown as it is.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fiveConditions, fiveHtml, rawLine, BARS } from "../src/lib/radar/fiveConditions.js";

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");

test("an empty board passes nothing: every condition is in test", () => {
  const f = fiveConditions({}, { plans: null, generatedAt: "2026-12-09T00:00:00Z" });
  assert.equal(f.rows.length, 5);
  assert.deepEqual(f.rows.map((r) => r.id), ["predictive", "early", "coverage", "reliability", "business"]);
  assert.equal(f.summary.PASS, 0);
  for (const r of f.rows) assert.equal(r.status, "TEST", r.id);
});

test("a radar behind the simple ranking reads below its bar, with its numbers", () => {
  const board = { versus: { horizons: [{ h: 3, days: 4, pick: { rate: 20, hits: 4, of: 20 }, rank: { rate: 30, hits: 6, of: 20 }, pickDuel: { wins: 0, losses: 3, ties: 1, p: 0.25 } }] } };
  const r = fiveConditions(board).rows[0];
  assert.equal(r.status, "BELOW");
  assert.match(rawLine(r), /בקרים 0–3–1/);
});

test("the seat counter decides business use; an unread counter stays in test", () => {
  assert.equal(fiveConditions({}, { plans: { businessSeats: { cap: 50, left: 50 } } }).rows[4].status, "BELOW");
  assert.equal(fiveConditions({}, { plans: { businessSeats: { cap: 50, left: 48 } } }).rows[4].status, "PASS");
  assert.equal(fiveConditions({}, { plans: { businessSeats: null } }).rows[4].status, "TEST");
  assert.equal(fiveConditions({}, { plans: { businessSeats: { cap: 50, left: 48 } } }).rows[4].businessSeats.taken, 2);
});

test("a source waiting for the owner's connection is left out of the coverage share", () => {
  const board = { sourcesToday: { a: "OK", b: "OK", c: "OK", d: "OK", e: "REQUIRES_CONNECTION", f: "REQUIRES_CONNECTION" }, sourceHealth: { runs: 5, sources: { aliexpress: { validRate: 99 } } } };
  const r = fiveConditions(board).rows[2];
  assert.equal(r.connected, 4);
  assert.equal(r.status, "PASS");
  board.sourcesToday.d = "FAILED";
  assert.equal(fiveConditions(board).rows[2].status, BARS.sourcesShare <= 0.75 ? "PASS" : "BELOW");
});

test("the page shows every status as it is, in what-IS wording, locked down like the reviewer's kit", () => {
  const html = fiveHtml(fiveConditions({}, { generatedAt: "2026-12-09T00:00:00Z" }));
  assert.match(html, /<link rel="canonical" href="https:\/\/likelink2\.vercel\.app\/five">/);
  assert.match(html, /<time datetime="2026-12-09" data-updated>/);
  assert.match(html, /מתחת לרף/);
  assert.doesNotMatch(html, /<script/);
  const text = html.replace(/<[^>]+>/g, " ");
  assert.doesNotMatch(text, /(^|\s)(לא|אין|ללא)(\s|$)/);
  assert.doesNotMatch(text, /!/);
  const v = JSON.parse(read("vercel.json"));
  assert.match(v.headers.find((h) => h.source === "/(audit|five|early|edge|decisions)").headers.find((x) => x.key === "Content-Security-Policy").value, /script-src 'none'/);
  assert.match(read("scripts/seo/sitemap-pages.mjs"), /path: "\/five", file: "five\.html"/);
  assert.match(read("scripts/prerender-products.mjs"), /dist\/five\.html"\), fiveHtml\(five\)/);
  assert.ok(read("public/llms.txt").includes("https://likelink.ai/five.json"));
});
