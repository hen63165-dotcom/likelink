// 🧱 What was still missing from the commercial API (the owner, 14.12 night: "build everything that was not built,
// without lies"): the day-by-day series, whether demand speeds up, the record by category, a webhook that is
// really delivered and signed, a partner's own report, and the API's availability as an outside probe counted it.
// What must hold: an order count never leaves the server; a day not read is never a day without change; a webhook
// goes only to a public https host, is signed, is never sent twice for one reading, and pauses after repeated
// failures; a report is stored as a report and feeds no score; availability prints no percentage from a few probes.
import test from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { readFileSync } from "node:fs";
import { SERVE, accelerationOf, cleanRow, groupOf, groupText, publicPassport, publicSeries, servingRows } from "../memory/lib/serve.js";
import { FEEDBACK, HOOKS, byCategoryView, changesView, checkFeedback, checkHook, demandView, feedbackView, hookEvent } from "../src/lib/keys/commercial.js";
import { FEEDBACK_KEY, HOOKS_KEY, KEYS_KEY, UPTIME_KEY, createKeysHandler, hashKey, uptimeView } from "../api/_utils/keysHandler.mjs";

const ITEM = "1005007382224504";
const KEY = "llf_" + "k".repeat(43);
const SECRET = "machine-secret-1234567890";
const shard = (days) => ({ month: "2026-12", days });
const DAYS = { "2026-12-01": { o: { [ITEM]: 100 }, p: { [ITEM]: 20 } }, "2026-12-03": { o: { [ITEM]: 120 }, p: { [ITEM]: 20 } }, "2026-12-05": { o: { [ITEM]: 150 }, p: { [ITEM]: 18 } }, "2026-12-08": { o: { [ITEM]: 400 }, p: { [ITEM]: 18 } }, "2026-12-09": { p: { [ITEM]: 19 } } };
const ROW = servingRows([shard(DAYS)])[ITEM];

test("the series: every day read, the price as read, demand as a state and a change; an order count never leaves", () => {
  assert.deepEqual(ROW.s, [[0, 20, 100], [2, 20, 120], [4, 18, 150], [7, 18, 400], [8, 19, null]]);
  const s = publicSeries(ROW);
  assert.deepEqual(s.map((x) => x.day), ["2026-12-01", "2026-12-03", "2026-12-05", "2026-12-08", "2026-12-09"]);
  assert.deepEqual(s[3], { day: "2026-12-08", price_ils: 18, demand_state: "BUYERS", demand_change_pct: 166.7 });
  assert.deepEqual(s[4], { day: "2026-12-09", price_ils: 19, demand_state: null, demand_change_pct: null }, "a day whose orders were not read says null, never zero");
  const p = publicPassport(ITEM, ROW, {});
  assert.doesNotMatch(JSON.stringify(p), /:(100|120|150|400)[,}\]]/, "no order count in the answer");
  // A row without a series (the copy served before this change) answers exactly as before.
  const { s: _s, ...old } = ROW;
  const before = publicPassport(ITEM, old, {});
  assert.ok(!("series" in before) && !("acceleration" in before) && before.status === "IN_MEMORY");
});

test("a bad series is dropped and the row's aggregates stay; both sides fingerprint the same text", () => {
  const { s: _s, ...agg } = ROW;
  for (const bad of [[[0, 20, 100], [0, 21, 100]], [[99, 20, 100]], [[0, null, null]], [[0, -1, 5]], "x", Array.from({ length: SERVE.seriesMax + 1 }, (_, i) => [i, 1, 1])]) {
    assert.deepEqual(cleanRow({ ...agg, s: bad }), agg);
  }
  assert.equal(groupText({ [ITEM]: ROW }), groupText({ [ITEM]: JSON.parse(JSON.stringify(ROW)) }));
  assert.notEqual(groupText({ [ITEM]: ROW }), groupText({ [ITEM]: agg }), "a server that dropped the series would not match the sender: the publish is refused, the old copy stays");
  // Only the newest days are kept.
  const many = Object.fromEntries(Array.from({ length: 80 }, (_, i) => [new Date(Date.UTC(2026, 8, 1 + i)).toISOString().slice(0, 10), { p: { [ITEM]: 10 + i } }]));
  const long = servingRows([{ month: "x", days: many }])[ITEM];
  assert.equal(long.s.length, SERVE.seriesMax);
  assert.equal(long.s.at(-1)[0], 79);
  assert.ok(cleanRow(long).s);
});

test("acceleration: two halves as change per week, a direction only past the margin, nothing under 4 readings or 6 days", () => {
  const a = accelerationOf(ROW);
  assert.deepEqual([a.earlier.pct_per_week, a.recent.pct_per_week, a.direction, a.readings], [70, 326.7, "FASTER", 4]);
  assert.match(a.note, /forecasts nothing/);
  assert.equal(accelerationOf(servingRows([shard({ "2026-12-01": { o: { [ITEM]: 100 } }, "2026-12-02": { o: { [ITEM]: 110 } }, "2026-12-03": { o: { [ITEM]: 120 } } })])[ITEM]), null);
  const flat = servingRows([shard({ "2026-12-01": { o: { [ITEM]: 100 } }, "2026-12-03": { o: { [ITEM]: 102 } }, "2026-12-06": { o: { [ITEM]: 104 } }, "2026-12-09": { o: { [ITEM]: 106 } } })])[ITEM];
  assert.equal(accelerationOf(flat).direction, "SAME");
  const p = publicPassport(ITEM, ROW, {});
  assert.equal(demandView(p).acceleration.direction, "FASTER");
  assert.equal(demandView({ status: "IN_MEMORY", demand: {} }).acceleration.status, "NOT_AVAILABLE");
});

test("changes by day: only days read after `since`, each against the reading before it", () => {
  const p = publicPassport(ITEM, ROW, {});
  const v = changesView(p, "2026-12-03");
  assert.equal(v.resolution, "daily");
  assert.deepEqual(v.day_by_day.days.map((d) => d.day), ["2026-12-05", "2026-12-08", "2026-12-09"]);
  assert.deepEqual(v.day_by_day.days[0].price, { from: 20, to: 18, pct: -10 });
  assert.deepEqual(v.day_by_day.days[1].demand_state, { from: "FEW", to: "BUYERS" });
  assert.match(v.day_by_day.note, /not read/);
  const { series: _x, ...noSeries } = p;
  assert.equal(changesView(noSeries, "2026-12-03").day_by_day.status, "NOT_AVAILABLE");
});

test("accuracy by category: counts as they are, a rate only from 20 graded", () => {
  const v = byCategoryView({ fresh: { byCategory: [{ category: "toys", calls: 30, graded: 20, hits: 5 }, { category: "bags", calls: 4, graded: 3, hits: 3 }, { category: "none", calls: 0, graded: 0, hits: 0 }] } });
  assert.equal(v.status, "AVAILABLE");
  assert.deepEqual(v.categories.map((c) => [c.category, c.hit_rate_pct]), [["toys", 25], ["bags", null]]);
  assert.equal(byCategoryView({ fresh: { byCategory: [] } }).status, "NOT_AVAILABLE");
  assert.equal(byCategoryView({ fresh: { byCategory: [{ category: "toys", calls: 2, graded: 0, hits: 0 }] } }).status, "NO_GRADED_RECORD");
});

test("a webhook address: https, a public host name, no port, no credentials, never an address inside", () => {
  const ok = checkHook({ url: "https://hooks.shop.co.il/likelink?x=1", items: [ITEM, ITEM, "123456"] });
  assert.deepEqual([ok.ok, ok.host, ok.items], [true, "hooks.shop.co.il", [ITEM, "123456"]]);
  for (const url of ["http://hooks.shop.co.il/x", "https://10.0.0.1/x", "https://[::1]/x", "https://localhost/x", "https://db.internal/x", "https://a.local/x", "https://user:pw@shop.co.il/x", "https://shop.co.il:8443/x", "https://x.supabase.co/x", "ftp://shop.co.il", "not a url", ""]) {
    assert.equal(checkHook({ url, items: [ITEM] }).why, "bad_url", url);
  }
  assert.equal(checkHook({ url: "https://shop.co.il/x", items: [] }).why, "bad_items");
  assert.equal(checkHook({ url: "https://shop.co.il/x", items: Array.from({ length: HOOKS.items + 1 }, (_, i) => String(1000000 + i)) }).why, "bad_items");
  assert.equal(checkHook({ url: "https://shop.co.il/x", items: ["abc"] }).why, "bad_items");
});

test("a webhook event exists only for a reading newer than the last one delivered", () => {
  const p = publicPassport(ITEM, ROW, {});
  assert.equal(hookEvent(p, "2026-12-09"), null);
  assert.equal(hookEvent({ status: "NOT_IN_MEMORY", item: ITEM }, null), null);
  const first = hookEvent(p, null);
  assert.deepEqual([first.event, first.read_on, first.since, first.changes], ["listing_read", "2026-12-09", null, []]);
  const next = hookEvent(p, "2026-12-05");
  assert.deepEqual(next.day_by_day.map((d) => d.day), ["2026-12-08", "2026-12-09"]);
  assert.doesNotMatch(JSON.stringify(next), /:(100|120|150|400)[,}\]]/);
});

function harness({ hookAnswer = () => ({ status: 200 }), env = { AUTOPILOT_SECRET: SECRET } } = {}) {
  const kv = new Map();
  const sent = [];
  let t = Date.parse("2026-12-14T09:00:00Z");
  const handler = createKeysHandler({
    kvGet: async (k) => (kv.has(k) ? structuredClone(kv.get(k)) : null),
    kvSet: async (k, v) => { kv.set(k, structuredClone(v)); },
    verifyToken: async () => null, env, now: () => t,
    keyLimiter: () => ({ allowed: true }),
    fetchImpl: async (url, opts) => { sent.push({ url, opts }); const a = hookAnswer(url, opts); if (a instanceof Error) throw a; return a; },
  });
  kv.set(KEYS_KEY, { [hashKey(KEY)]: { id: "fk_1", userId: "u1" } });
  const put = (slot, row) => { for (let i = 0; i < SERVE.groups; i += 1) { const g = String(i).padStart(2, "0"); kv.set(`memory:serve:${slot}:${g}`, g === groupOf(ITEM) ? { [ITEM]: row } : {}); } };
  put("a", ROW);
  kv.set("memory:serve:index", { version: SERVE.version, slot: "a", items: 1, coverage: {} });
  const call = async (op, { method = "GET", body, auth = KEY } = {}) => {
    const req = { method, url: `/api/store?mode=keys&op=${op}`, headers: auth ? { authorization: `Bearer ${auth}` } : {}, body };
    const res = { code: 200, body: null, status(c) { this.code = c; return this; }, setHeader() {}, json(o) { this.body = o; }, end() {} };
    await handler(req, res);
    return res;
  };
  const activate = async (slot, row) => {
    put(slot, row);
    const hashes = {};
    for (let i = 0; i < SERVE.groups; i += 1) { const g = String(i).padStart(2, "0"); hashes[g] = crypto.createHash("sha256").update(groupText(kv.get(`memory:serve:${slot}:${g}`))).digest("hex"); }
    return call("memory-put", { method: "POST", auth: SECRET, body: { activate: { slot, hashes, items: 1, coverage: {} } } });
  };
  return { kv, sent, call, activate, tick: (ms) => { t += ms; } };
}

test("a webhook, end to end: set once, signed, delivered once per reading, never to a refused address", async () => {
  const h = harness();
  assert.equal((await h.call("alerts")).body.status, "NOT_SET");
  assert.equal((await h.call("alerts", { method: "POST", body: { url: "https://127.0.0.1/x", items: [ITEM] } })).code, 400);
  assert.equal((await h.call("alerts", { method: "POST", body: { url: "https://hooks.shop.co.il/in", items: [ITEM] }, auth: null })).code, 401);
  const set = await h.call("alerts", { method: "POST", body: { url: "https://hooks.shop.co.il/in", items: [ITEM] } });
  assert.equal(set.body.status, "ACTIVE");
  assert.match(set.body.secret, /^llh_[\w-]{40,}$/);
  assert.doesNotMatch(JSON.stringify(h.kv.get(HOOKS_KEY)), /llh_/, "the secret is derived, never stored");
  const seen = await h.call("alerts");
  assert.ok(!("secret" in seen.body) && seen.body.webhook.host === "hooks.shop.co.il");
  assert.doesNotMatch(JSON.stringify(seen.body.webhook), /\/in/, "the full address is not echoed back");

  // The memory's next copy is switched in: one signed POST for the listing.
  const act = await h.activate("b", ROW);
  assert.deepEqual([act.body.ok, act.body.hooks.sent, act.body.hooks.failed], [true, 1, 0]);
  assert.equal(h.sent.length, 1);
  const { url, opts } = h.sent[0];
  assert.equal(url, "https://hooks.shop.co.il/in");
  assert.equal(opts.redirect, "manual");
  assert.equal(opts.headers["x-likelink-signature"], `sha256=${crypto.createHmac("sha256", set.body.secret).update(opts.body).digest("hex")}`);
  assert.equal(JSON.parse(opts.body).read_on, "2026-12-09");

  // The same reading again: nothing is sent twice. A newer reading: one more.
  assert.equal((await h.activate("a", ROW)).body.hooks.sent, 0);
  const newer = servingRows([shard({ ...DAYS, "2026-12-10": { p: { [ITEM]: 17 }, o: { [ITEM]: 420 } } })])[ITEM];
  assert.equal((await h.activate("b", newer)).body.hooks.sent, 1);
  assert.equal(JSON.parse(h.sent[1].opts.body).since, "2026-12-09");
  assert.equal((await h.call("alerts")).body.webhook.delivered, 2);

  // Removed: silent from then on.
  assert.equal((await h.call("alerts", { method: "DELETE" })).body.removed, true);
  const newest = servingRows([shard({ ...DAYS, "2026-12-11": { p: { [ITEM]: 16 } } })])[ITEM];
  assert.equal((await h.activate("a", newest)).body.hooks.hooks, 0);
  assert.equal(h.sent.length, 2);
});

test("a webhook that fails: the switch still happens, the delivery is tried again, and it pauses after repeated failures", async () => {
  const h = harness({ hookAnswer: () => new Error("down") });
  await h.call("alerts", { method: "POST", body: { url: "https://hooks.shop.co.il/in", items: [ITEM] } });
  let slot = "b";
  for (let i = 0; i < HOOKS.maxFails; i += 1) {
    const act = await h.activate(slot, ROW);
    assert.equal(act.body.ok, true, "a failed delivery never fails the memory's publish");
    assert.equal(h.kv.get("memory:serve:index").slot, slot);
    assert.equal(act.body.hooks.failed, 1);
    slot = slot === "a" ? "b" : "a";
  }
  const w = (await h.call("alerts")).body.webhook;
  assert.deepEqual([w.paused, w.failures_in_a_row, w.delivered, w.last_delivery.result], [true, HOOKS.maxFails, 0, "FAILED"]);
  const before = h.sent.length;
  assert.equal((await h.activate(slot, ROW)).body.hooks.hooks, 0, "a paused webhook is not called");
  assert.equal(h.sent.length, before);
  // A redirect is an answer that is not 2xx: it is not followed and not counted as delivered.
  const r = harness({ hookAnswer: () => ({ status: 302 }) });
  await r.call("alerts", { method: "POST", body: { url: "https://hooks.shop.co.il/in", items: [ITEM] } });
  assert.equal((await r.activate("b", ROW)).body.hooks.failed, 1);
});

test("without a server secret nothing can be signed: the webhook cannot be set and /alerts says why", async () => {
  const h = harness({ env: {} });
  assert.equal((await h.call("alerts")).body.status, "NOT_AVAILABLE");
  assert.equal((await h.call("alerts", { method: "POST", body: { url: "https://hooks.shop.co.il/in", items: [ITEM] } })).code, 503);
});

test("a partner's report is stored as a report, read back, and feeds nothing", async () => {
  assert.equal(checkFeedback({ item: "x", outcome: "sold" }).why, "item_required");
  assert.equal(checkFeedback({ item: ITEM, outcome: "great" }).why, "bad_outcome");
  assert.equal(checkFeedback({ item: ITEM, outcome: "sold", note: "a\u0000b".padEnd(400, "x") }).note.length, FEEDBACK.note);
  const h = harness();
  assert.equal((await h.call("feedback", { method: "POST", body: { item: ITEM, outcome: "sold" }, auth: null })).code, 401);
  assert.equal((await h.call("feedback", { method: "POST", body: { item: ITEM, outcome: "nope" } })).code, 400);
  const r = await h.call("feedback", { method: "POST", body: { item: ITEM, outcome: "sold", note: "12 in a week" } });
  assert.deepEqual([r.body.status, r.body.recorded.kind, r.body.reports_from_this_key], ["RECORDED", "REPORTED_BY_PARTNER", 1]);
  assert.match(r.body.used_for, /No score/);
  assert.equal(h.kv.get(FEEDBACK_KEY).length, 1);
  assert.equal((await h.call("feedback")).body.reports_from_this_key, 1);
  assert.equal(feedbackView({}).status, "AVAILABLE");
  // Nothing that scores or answers reads the reports.
  for (const f of ["src/lib/growth/answerCard.js", "memory/lib/serve.js"]) assert.doesNotMatch(readFileSync(f, "utf8"), /keys:feedback|FEEDBACK_KEY/);
});

test("availability: probes counted as they came, no percentage from a few, only the machine may report", async () => {
  assert.deepEqual([uptimeView(null).status, uptimeView(null).answered_pct], ["NOT_MEASURED", null]);
  assert.equal(uptimeView({ days: { "2026-12-14": { ok: 10, fail: 1 } } }).answered_pct, null);
  const v = uptimeView({ days: { "2026-12-13": { ok: 23, fail: 0 }, "2026-12-14": { ok: 23, fail: 2 } } });
  assert.deepEqual([v.probes, v.answered, v.failed, v.answered_pct, v.from, v.to], [48, 46, 2, 95.83, "2026-12-13", "2026-12-14"]);
  const h = harness();
  assert.equal((await h.call("uptime", { method: "POST", body: { ok: true } })).code, 404, "a key is not the machine");
  assert.equal((await h.call("uptime", { method: "POST", body: { ok: true }, auth: null })).code, 404);
  assert.equal((await h.call("uptime", { method: "POST", body: {}, auth: SECRET })).code, 400);
  await h.call("uptime", { method: "POST", body: { ok: true }, auth: SECRET });
  const r = await h.call("uptime", { method: "POST", body: { ok: false }, auth: SECRET });
  assert.deepEqual([r.body.ok, r.body.fail], [1, 1]);
  assert.deepEqual(h.kv.get(UPTIME_KEY).days, { "2026-12-14": { ok: 1, fail: 1 } });
  const about = await h.call("about", { auth: null });
  assert.deepEqual([about.body.availability.status, about.body.availability.probes, about.body.availability.answered_pct], ["MEASURED", 2, null]);
});

// 15.12 (the owner: "build everything as I wrote"): /profit — the caller's own costs and the price the radar recorded.
import { planPrice as planPriceP } from "../src/lib/merchant/merchantUnit.js";
import { profitInput, profitView } from "../src/lib/keys/commercial.js";
test("/profit: what one sale leaves from the caller's costs and the recorded price, a missing cost named, nothing stored", () => {
  const q = new URLSearchParams("shipping=5&fee_pct=3&ad_per_sale=12&vat=1");
  const c = profitInput(q);
  assert.equal(c.ok, true);
  assert.deepEqual(c.missing, ["fixed_fee"]);
  const passport = { item: "1005006861665924", status: "IN_MEMORY", price_ils: { low: 18, high: 25, usual: 21.5, last: 19.9, last_day: "2026-12-14", readings: 9 } };
  const v = profitView(passport, c);
  assert.equal(v.status, "COMPUTED");
  const want = planPriceP({ cost: 19.9, shipping: 5, feePct: 3, fixedFee: 0, adPerSale: 12, marginPct: 30, vat: true });
  assert.equal(v.from_last_price.planned.price_ils, want.price);
  assert.equal(v.from_last_price.planned.profit_per_sale_ils, want.profit);
  assert.equal(v.from_last_price.cost_day, "2026-12-14");
  assert.ok(v.from_usual_price.cost_ils === 21.5);
  assert.deepEqual(v.costs_not_sent, ["fixed_fee"]);
  assert.match(v.note, /not stored/);
  // Invalid input is refused by name; an unknown listing or one without a price computes nothing.
  assert.deepEqual(profitInput(new URLSearchParams("fee_pct=140")), { ok: false, why: "bad_cost", field: "fee_pct" });
  assert.deepEqual(profitInput(new URLSearchParams("shipping=-1")), { ok: false, why: "bad_cost", field: "shipping" });
  assert.equal(profitView({ item: "1", status: "NOT_IN_MEMORY" }, c).status, "NOT_IN_MEMORY");
  assert.equal(profitView({ item: "1", status: "IN_MEMORY", price_ils: { status: "NOT_MEASURED" } }, c).plan.status, "NOT_AVAILABLE");
  // A margin that cannot be reached is said, never a price.
  const hard = profitView(passport, profitInput(new URLSearchParams("fee_pct=90&margin_pct=50")));
  assert.equal(hard.from_last_price.planned.status, "NOT_REACHABLE");
});

// 15.12 (the owner, 14.12: "the product's life cycle… every stage change needs evidence; keep the market's clocks
// apart"): /lifecycle — the listing's stage from its own public series; never an order count; what cannot be seen named.
import { LIFECYCLE, lifecycleView } from "../src/lib/keys/commercial.js";
const dayOf = (n) => new Date(Date.parse("2026-12-01") + n * 864e5).toISOString().slice(0, 10);
const lcPass = (series, extra = {}) => ({ item: "9", status: "IN_MEMORY", first_read_by_radar: dayOf(0), last_read_by_radar: series.at(-1).day, series, memory: { last_day: series.at(-1).day }, limitations: [], ...extra });
const mk = (n, f) => [...Array(n)].map((_, i) => ({ day: dayOf(i), ...f(i) }));
test("/lifecycle: each stage from the record with its evidence and day, a caveat for a rise with a price cut, never a count", () => {
  const rise = mk(14, (i) => ({ price_ils: i > 9 ? 18 : 20, demand_state: i < 2 ? "ZERO" : "FEW", demand_change_pct: i < 2 ? null : i < 7 ? 1 : 8 }));
  const acc = lcPass(rise, { acceleration: { direction: "FASTER", earlier: { pct_per_week: 7 }, recent: { from: dayOf(7), pct_per_week: 56 } } });
  const a = lifecycleView(acc);
  assert.equal(a.stage, "ACCELERATION");
  assert.equal(a.clocks.first_orders.day, dayOf(2));
  assert.ok(a.caveats.some((c) => c.id === "RISE_WITH_PRICE_CUT"));
  assert.equal(lifecycleView({ ...acc, acceleration: null }).stage, "EARLY_GROWTH");
  const fall = mk(15, () => ({ price_ils: 20, demand_state: "BUYERS", demand_change_pct: -2 }));
  assert.equal(lifecycleView(lcPass(fall)).stage, "DECLINE");
  const back = mk(15, (i) => ({ price_ils: 20, demand_state: "BUYERS", demand_change_pct: i < 8 ? -2 : 2 }));
  assert.equal(lifecycleView(lcPass(back)).stage, "RECOVERY");
  const flat = mk(10, () => ({ price_ils: 20, demand_state: "BUYERS", demand_change_pct: 0 }));
  assert.equal(lifecycleView(lcPass(flat)).stage, "MATURITY");
  const short = mk(3, () => ({ price_ils: 20, demand_state: "FEW", demand_change_pct: 1 }));
  const s = lifecycleView(lcPass(short));
  assert.equal(s.status, "TOO_SHORT");
  assert.equal(s.stage, "UNKNOWN");
  assert.equal(lifecycleView({ item: "1", status: "NOT_IN_MEMORY" }).status, "NOT_IN_MEMORY");
  assert.equal(lifecycleView(lcPass(flat, { series: undefined })).status, "NO_SERIES");
  for (const v of [a, s]) {
    for (const k of ["GEOGRAPHIC_SPREAD", "SELLER_EXPANSION", "COMPETITION_GROWTH"]) assert.equal(v.not_measured[k].status, "NOT_AVAILABLE");
    assert.equal(v.clocks.radar_forecast_sealed.status, "NOT_AVAILABLE");
    assert.doesNotMatch(JSON.stringify(v), /"orders?"\s*:\s*\d/, "never an order count");
  }
  assert.equal(LIFECYCLE.movePct, 5);
});
