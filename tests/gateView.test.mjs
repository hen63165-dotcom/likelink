// The truth gate on the magic page (gateView.js): the page's own measurements become the gate's states, an unread
// state is never a pass, the number of search results never decides the market, and the public words say what IS.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { ROLE_QUESTION, gateFacts, gateView } from "../src/lib/decision/gateView.js";

const now = Date.parse("2026-12-22T12:00:00Z");
const fresh = "2026-12-22T11:00:00Z";

test("a buyer: clean name, fresh price under the usual → every refuter read, the answer holds", () => {
  const v = gateView("buy", { verdict: "OK", deal: { state: "LOWER" }, checkedAt: fresh, now });
  assert.equal(v.status, "RECOMMENDED");
  assert.equal(v.read, v.of);
  assert.ok(v.rows.every((r) => r.state === "HOLDS"));
  assert.match(v.recheckHe, /23\.12/);
});

test("a buyer: a price above the usual refutes; a brand name refutes", () => {
  assert.equal(gateView("buy", { verdict: "OK", deal: { state: "HIGHER" }, checkedAt: fresh, now }).status, "NOT_RECOMMENDED");
  assert.equal(gateView("buy", { verdict: "BRAND", deal: { state: "LOWER" }, checkedAt: fresh, now }).status, "NOT_RECOMMENDED");
});

test("an unread state is never a pass: a short price record leaves the answer open", () => {
  const v = gateView("buy", { verdict: "OK", deal: { state: "SHORT" }, checkedAt: fresh, now });
  assert.equal(v.status, "MISSING_INFO");
  assert.equal(v.rows.find((r) => r.id === "price_vs_usual").stateHe, "בדרך למדידה");
  assert.equal(gateView("buy", { verdict: "OK", deal: null, checkedAt: null, now }).status, "MISSING_INFO");
});

test("the market comes only from the radar's own gate, never from a results count", () => {
  const few = gateFacts({ verdict: "OK", weekPct: 20, now, hype: { level: "QUIET", listings: 12 } });
  const many = gateFacts({ verdict: "OK", weekPct: 20, now, hype: { level: "EVERYWHERE", listings: 500000 } });
  assert.equal(few.market, null);
  assert.equal(many.market, null);
  assert.equal(gateFacts({ radar: { action: "SATURATED" }, now }).market, "SATURATED");
  assert.equal(gateFacts({ radar: { action: "PUBLISH_NOW" }, now }).market, "OPEN");
  assert.equal(gateFacts({ radar: { action: "WATCH" }, now }).market, null);
});

test("a seller without her own costs never gets a yes; with them and every reading, she does", () => {
  const base = { verdict: "OK", weekPct: 20, radar: { action: "PUBLISH_NOW" }, checkedAt: fresh, now };
  assert.equal(gateView("sell", base).status, "MISSING_INFO");
  assert.equal(gateView("sell", { ...base, profit: "POSITIVE" }).status, "RECOMMENDED");
  assert.equal(gateView("sell", { ...base, profit: "LOSS" }).status, "NOT_RECOMMENDED");
  assert.equal(gateView("sell", { ...base, profit: "POSITIVE", weekPct: -20 }).status, "NOT_RECOMMENDED");
  assert.equal(gateView("import", { ...base, radar: { action: "SATURATED" } }).status, "NOT_RECOMMENDED");
});

test("roles without a question, and a missing clock, draw nothing", () => {
  assert.equal(gateView("create", { verdict: "OK", now }), null);
  assert.equal(gateView("buy", { verdict: "OK" }), null);
  assert.deepEqual(Object.keys(ROLE_QUESTION).sort(), ["buy", "import", "sell"]);
});

test("public wording says what IS, and promises nothing", () => {
  const src = readFileSync(new URL("../src/lib/decision/gateView.js", import.meta.url), "utf8");
  const he = [...src.matchAll(/"([^"]*[\u0590-\u05FF][^"]*)"/g)].map((m) => m[1]).join(" | ");
  assert.ok(he.length > 100);
  assert.doesNotMatch(he, /(^|[\s"(])(לא|אין|ללא)([\s",.:)]|$)/);
  assert.doesNotMatch(he, /מובטח|בטוח|יצליח|להיט/);
});

test("the magic page draws the gate inside the radar's answer", () => {
  const page = readFileSync(new URL("../src/components/discover/magic.jsx", import.meta.url), "utf8");
  assert.match(page, /gateView\(role,/);
  assert.match(page, /data-answer="gate"/);
});
