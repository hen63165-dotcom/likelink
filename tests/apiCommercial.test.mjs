// 🏢 The commercial surface of the data API (src/lib/keys/commercial.js; the owner, 14.12: ten addresses, "each
// line only when the evidence exists"). What must hold: every address answers only from records the server holds;
// what it cannot answer is NOT_AVAILABLE with a reason, never a zero; reads from the memory have their own
// allowance, ask the store nothing and work in the morning window; accuracy shows what did not meet its bar too.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { COMMERCIAL, accuracyView, alertsView, changesView, competitionView, demandView, forecastView, opportunitiesView, productView } from "../src/lib/keys/commercial.js";
import { V1_PATHS, aboutV1, API_ORIGIN, openApiDoc } from "../src/lib/keys/apiV1.js";
import { FREE_KEY, memoryAllowance, usageAfter, usageAfterMemory, usageOf } from "../src/lib/keys/freeKey.js";
import { KEYS_KEY, USAGE_KEY, createKeysHandler, hashKey } from "../api/_utils/keysHandler.mjs";
import { groupOf } from "../memory/lib/serve.js";

const NOW = Date.parse("2026-12-14T06:00:00Z"); // inside the radar's morning window (05:40–07:40 UTC)
const ITEM = "1005007382224504";
const KEY = "llf_" + "k".repeat(43);
const TEN = ["product", "history", "demand", "competition", "opportunities", "evidence", "alerts", "accuracy", "changes", "forecast"];

function harness() {
  const kv = new Map();
  let asked = 0;
  const handler = createKeysHandler({
    kvGet: async (k) => (kv.has(k) ? structuredClone(kv.get(k)) : null),
    kvSet: async (k, v) => { kv.set(k, structuredClone(v)); },
    verifyToken: async () => null, env: { AUTOPILOT_SECRET: "machine-secret-1234567890" },
    fetchImpl: async () => { asked += 1; throw new Error("no network in this test"); }, now: () => NOW,
  });
  kv.set(KEYS_KEY, { [hashKey(KEY)]: { id: "fk_1", userId: "u1" } });
  kv.set("memory:serve:index", { version: "memory-serve-1", slot: "a", items: 1, coverage: { firstDay: "2026-11-06", lastDay: "2026-12-14" } });
  kv.set(`memory:serve:a:${groupOf(ITEM)}`, { [ITEM]: { f: "2026-11-13", l: "2026-12-14", n: 32, p: [20.65, 25, 23, 24.17, "2026-12-14", 32], o: ["2026-11-13", 300, "2026-12-14", 320, 30] } });
  const call = async (op, q = "", auth = KEY) => {
    const req = { method: "GET", url: `/api/store?mode=keys&op=${op}${q}`, headers: auth ? { authorization: `Bearer ${auth}` } : {} };
    const res = { code: 200, body: null, status(c) { this.code = c; return this; }, setHeader() {}, json(o) { this.body = o; }, end() {} };
    await handler(req, res);
    return res;
  };
  return { kv, call, asked: () => asked };
}

test("the ten addresses exist under /api/v1, in the description, the OpenAPI file and the rewrites", () => {
  const vercel = JSON.parse(readFileSync("vercel.json", "utf8"));
  const doc = openApiDoc(API_ORIGIN);
  const about = aboutV1(API_ORIGIN);
  for (const n of TEN) {
    assert.equal(V1_PATHS[n], `/api/v1/${n}`);
    assert.equal(vercel.rewrites.find((x) => x.source === `/api/v1/${n}`)?.destination, `/api/store?mode=keys&op=${n}`, n);
    assert.ok(doc.paths[`/api/v1/${n}`]?.get, n);
    assert.ok(about.endpoints.some((e) => e.id === n && ["memory", "store"].includes(e.reads)), n);
  }
  // Changed 14.12 (night): /feedback joined the ten (a partner's own report; tests/apiBuildRest.test.mjs).
  // Changed 15.12: /profit joined (the caller's own costs on the recorded price; tests/apiBuildRest.test.mjs).
  // Changed 15.12 (later): /lifecycle joined (the stage from the listing's own record; tests/apiBuildRest.test.mjs).
  assert.deepEqual([...COMMERCIAL.memory, ...COMMERCIAL.store].sort(), [...TEN, "feedback", "profit", "lifecycle", "gap"].sort()); // 22.12: /gap joined (tests/apiGap.test.mjs)
  assert.equal(about.limits.memoryReadsPerDay, COMMERCIAL.memoryPerDay);
});

test("reads from the memory: no key no answer, the store is asked nothing, they work in the morning window and leave the 50 measurements untouched", async () => {
  const h = harness();
  assert.equal((await h.call("product", `&item=${ITEM}`, null)).code, 401);
  assert.equal((await h.call("product", `&item=${ITEM}`, "llf_" + "x".repeat(43))).code, 401);
  for (const op of ["product", "history", "demand"]) {
    const r = await h.call(op, `&item=${ITEM}`);
    assert.equal(r.code, 200, op);
    assert.equal(r.body.endpoint, op);
  }
  assert.equal((await h.call("changes", `&item=${ITEM}&since=2026-12-01`)).code, 200);
  for (const op of ["opportunities", "accuracy", "forecast", "alerts"]) assert.equal((await h.call(op)).code, 200, op);
  assert.equal(h.asked(), 0, "no request left the server");
  const u = h.kv.get(USAGE_KEY);
  assert.deepEqual([u.mem.fk_1, u.total, u.keys.fk_1 ?? 0], [8, 0, 0]);
  const h3 = harness();
  assert.equal((await h3.call("product", "&item=abc")).code, 400);
  assert.equal((await h3.call("changes", `&item=${ITEM}`)).body.error, "since_required");
  // Its own allowance, and its own refusal (a second server instance: the per-minute brake is the first one's).
  const h2 = harness();
  h2.kv.set(USAGE_KEY, { ...u, mem: { fk_1: COMMERCIAL.memoryPerDay } });
  const full = await h2.call("demand", `&item=${ITEM}`);
  assert.deepEqual([full.code, full.body.error], [429, "memory_daily_limit"]);
  assert.equal(memoryAllowance(usageOf({ day: "d", mem: { a: 3 } }, "d"), "a", { perDay: 3 }).allowed, false);
  // A measurement keeps the memory count, and a memory read keeps the measurement count.
  assert.equal(usageAfter(usageOf({ day: "d", total: 1, keys: { a: 1 }, mem: { a: 5 } }, "d"), "a", { readStore: true }).mem.a, 5);
  assert.deepEqual(usageAfterMemory(usageOf({ day: "d", total: 1, keys: { a: 1 } }, "d"), "a"), { day: "d", total: 1, keys: { a: 1 }, mem: { a: 1 } });
  assert.equal(FREE_KEY.perDay, 50, "the measurements' own allowance is unchanged");
});

test("a memory that cannot be read is said as unavailable, never as an unknown listing; an unread listing is NOT_IN_MEMORY", async () => {
  const h = harness();
  h.kv.delete(`memory:serve:a:${groupOf(ITEM)}`);
  const r = await h.call("product", `&item=${ITEM}`);
  assert.deepEqual([r.code, r.body.error], [503, "memory_group_unavailable"]);
  h.kv.set(`memory:serve:a:${groupOf(ITEM)}`, {});
  assert.equal((await h.call("product", `&item=${ITEM}`)).body.status, "NOT_IN_MEMORY");
  assert.equal((await h.call("demand", `&item=${ITEM}`)).body.status, "NOT_IN_MEMORY");
});

test("what cannot be answered yet is NOT_AVAILABLE with its reason: the cross-seller identity, variants, other countries, sellers, the daily series", async () => {
  const h = harness();
  const p = (await h.call("product", `&item=${ITEM}`)).body;
  assert.deepEqual([p.status, p.identity.certainty, p.identity.merged, p.days_read], ["AVAILABLE", "EXACT_LISTING", false, 32]);
  for (const part of [p.same_product_at_other_sellers, p.variants_and_versions, p.countries]) assert.deepEqual([part.status, typeof part.why, typeof part.available_when], ["NOT_AVAILABLE", "string", "string"]);
  assert.match(p.same_product_at_other_sellers.why, /quality gate/);
  const d = (await h.call("demand", `&item=${ITEM}`)).body;
  assert.deepEqual([d.status, d.demand.state, d.demand.kind, d.acceleration.status], ["AVAILABLE", "BUYERS", "VERIFIED_FACT", "NOT_AVAILABLE"]);
  const c = competitionView({ ok: true, input: { kind: "name", phrase: "moon lamp" }, market: "OPEN", measured: { listings: 412, buzz: [] }, measuredAt: "t", remembered: false, limitations: [], usage: {} });
  assert.deepEqual([c.search_results.value, c.search_results.over_line, c.seller_count.status, c.price_erosion.status], [412, false, "NOT_AVAILABLE", "NOT_AVAILABLE"]);
  assert.equal(competitionView({ ok: true, measured: { listings: null } }).status, "NOT_MEASURED", "an unread count is not zero");
  assert.deepEqual(competitionView({ ok: false, error: "x" }), { ok: false, error: "x" }, "an error passes through as it is");
});

test("changes: only what the memory recorded; no reading since the day is said as that, never as 'nothing changed'", () => {
  const passport = { ok: true, item: ITEM, status: "IN_MEMORY", first_read_by_radar: "2026-11-13", last_read_by_radar: "2026-12-14", price_ils: { last: 24.17, usual: 23, last_day: "2026-12-14" }, demand: { change_between_first_and_last_reading: { from: "2026-11-13", to: "2026-12-14", pct: 6.7 } }, limitations: [] };
  const a = changesView(passport, "2026-12-01");
  assert.deepEqual([a.status, a.read_since, a.changes.map((x) => x.id), a.resolution, a.day_by_day.status], ["AVAILABLE", true, ["price_vs_usual", "demand_change"], "aggregate", "NOT_AVAILABLE"]);
  assert.equal(a.changes[0].pct, 5.1);
  const b = changesView(passport, "2026-12-14");
  assert.deepEqual([b.status, b.changes], ["NO_READING_SINCE", []]);
  assert.ok(b.limitations[0].includes("not a statement that nothing changed"));
  assert.equal(changesView(passport, "yesterday").error, "since_required");
});

test("opportunities: the kinds only while the radar is open, counts otherwise; a quiet morning is said as quiet", () => {
  const board = { d: "2026-12-14", callGate: { d: "2026-12-14", rising: 9, called: 1 }, concepts: [{ id: "a", he: "מנורת ירח", stage: "RISING", gateWhy: "ok" }, { id: "b", he: "x", stage: "STEADY", gateWhy: "saturated" }] };
  const open = opportunitiesView(board);
  assert.deepEqual([open.status, open.kinds.map((k) => k.id), open.tally.passed_every_check], ["AVAILABLE", ["a"], 1]);
  const locked = opportunitiesView(board, { locked: true, plans: "P" });
  assert.deepEqual([locked.status, locked.kinds, locked.tally.rising, locked.plans], ["COUNTS_ONLY", null, 9, "P"]);
  assert.doesNotMatch(JSON.stringify(locked), /מנורת ירח/);
  assert.equal(opportunitiesView({ d: "2026-12-14", concepts: [{ id: "b", gateWhy: "saturated" }] }).status, "QUIET_MORNING");
  assert.equal(opportunitiesView(null).status, "NOT_AVAILABLE");
});

test("accuracy: every statement with its numbers and bar; the ones below their bar and still in test are shown, never left out", () => {
  const side = (hits, of) => ({ hits, of });
  const board = { at: "2026-12-14T06:30:00Z", versus: { horizons: [{ h: 3, rank: side(22, 80), random: side(2, 80), radar: side(15, 79), leader: side(15, 79), duel: { wins: 0, losses: 1, ties: 1 } }] }, promise: { coverage: [], chance: [] } };
  const a = accuracyView(board, { now: NOW });
  assert.equal(a.status, "AVAILABLE");
  assert.ok(a.statements.every((s) => ["PROVEN", "NOT_MET", "IN_TEST", "RAW"].includes(s.status) && s.id));
  assert.equal(Object.values(a.summary).reduce((x, y) => x + y, 0), a.statements.length, "the summary counts every statement");
  assert.ok(a.statements.some((s) => s.status !== "PROVEN"), "what is not proven is in the list");
  // Changed 14.12 (night): the split is two parts now. By category is served from the board's own record when it
  // carries one (this board carries none); by country stays unavailable: one market.
  assert.deepEqual([a.time_advantage.status, a.by_category.status, a.by_country.status], ["NOT_AVAILABLE", "NOT_AVAILABLE", "NOT_AVAILABLE"]);
  assert.equal(accuracyView(null).status, "NOT_AVAILABLE");
  assert.doesNotMatch(JSON.stringify(a), /best|number one|guarantee|the only one/i);
});

test("forecast and alerts say what exists: sealed forecasts are not sent on this key; a webhook is NOT_SET until the key sets one", () => {
  const f = forecastView({ plans: "P" });
  assert.deepEqual([f.status, f.sealed_forecasts.on_api_key.status, f.public_record], ["PAID_ONLY_NOT_ON_THIS_KEY", "NOT_AVAILABLE", "/api/v1/accuracy"]);
  const al = alertsView({ site: "S" });
  // Changed 14.12 (night): webhook delivery was built, so /alerts says the key's own webhook state (NOT_SET here)
  // and NOT_AVAILABLE only when the server could not sign a delivery.
  assert.deepEqual([al.status, al.also.map((t) => t.way)], ["NOT_SET", ["poll", "on the site"]]);
  assert.equal(alertsView({ site: "S", ready: false }).status, "NOT_AVAILABLE");
  // Views carry nothing invented: no score, no probability, no sales figure.
  assert.doesNotMatch(JSON.stringify([productView({}), demandView({}), f, al]), /"score"|probability|"sales"/);
});
