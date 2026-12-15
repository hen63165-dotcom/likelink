// 🧾 An empty answer is a measured zero (15.12): both order lists answering resp_code 405 "The result is empty" is
// the store reading the account and finding no purchase, never a refusal. Anything else stays a failure.
import test from "node:test";
import assert from "node:assert/strict";
import { EARNINGS_RECORD_KEY, emptyIsZero } from "../src/lib/growth/earningsEmpty.js";
import { EARNINGS_KEY } from "../src/lib/growth/earnings.js";

const rec = (errors, extra = {}) => ({
  checkedAt: "2026-12-15T14:01:09.267Z", windowDays: 30, state: "PROVIDER_ERROR", errors, amounts: "units",
  paid: { orders: 0, paidAmount: null, estimatedCommission: null, settledCommission: null, currency: null },
  confirmed: { orders: 0, paidAmount: null, estimatedCommission: null, settledCommission: null, currency: null },
  ...extra,
});
const EMPTY = ["paid:resp_405:The result is empty", "confirmed:resp_405:The result is empty"];

test("the key is the frozen reader's own", () => assert.equal(EARNINGS_RECORD_KEY, EARNINGS_KEY));

test("both lists answered empty: OK with zero orders, the answers kept, amounts null (never 0 money)", () => {
  const { record, changed } = emptyIsZero(rec(EMPTY));
  assert.equal(changed, true);
  assert.equal(record.state, "OK");
  assert.equal(record.emptyAnswer, true);
  assert.deepEqual(record.answers, EMPTY);
  assert.deepEqual(record.errors, []);
  assert.equal(record.paid.orders, 0);
  assert.equal(record.confirmed.orders, 0);
  assert.equal(record.paid.estimatedCommission, null);
  assert.equal(record.checkedAt, "2026-12-15T14:01:09.267Z");
});

test("any refusal stays a failure: another code, one list only, a network error, or a record that is not a failure", () => {
  for (const errors of [
    ["paid:resp_402:Insufficient permission", "confirmed:resp_405:The result is empty"],
    ["paid:resp_405:The result is empty", "confirmed:fetch failed"],
    ["paid:resp_405:The result is empty", "paid:resp_405:The result is empty"],
    ["paid:resp_405:The result is empty"],
    ["paid:no_resp_result", "confirmed:no_resp_result"],
  ]) {
    const r = rec(errors);
    const out = emptyIsZero(r);
    assert.equal(out.changed, false, errors.join(" / "));
    assert.equal(out.record, r);
  }
  for (const r of [null, undefined, rec(EMPTY, { state: "OK" }), rec(EMPTY, { paid: { orders: 3 } })]) assert.equal(emptyIsZero(r).changed, false);
});

test("the scheduled job stores the zero and reads it back; a refusal is left as the frozen reader wrote it", async () => {
  await import("../src/lib/cloud/autonomousJobs.js"); // registers the job
  const { executeJob } = await import("../src/lib/cloud/growthScheduler.js");
  const store = new Map();
  const kvGet = async (k, d) => (store.has(k) ? structuredClone(store.get(k)) : d);
  const kvSet = async (k, v) => { store.set(k, structuredClone(v)); };
  const answer = (code) => ({ aliexpress_affiliate_order_list_response: { resp_result: { resp_code: code, resp_msg: code === 405 ? "The result is empty" : "Insufficient permission" } } });
  const env = { ALIEXPRESS_APP_KEY: "k", ALIEXPRESS_APP_SECRET: "s", ALIEXPRESS_TRACKING_ID: "t" };
  const saved = { fetch: globalThis.fetch, env: { ...process.env } };
  let asked = 0;
  const reply = (code) => async () => { asked++; return new Response(JSON.stringify(answer(code)), { status: 200, headers: { "content-type": "application/json" } }); };
  try {
    Object.assign(process.env, env);
    globalThis.fetch = reply(405);
    await executeJob("affiliate-earnings", { kvGet, kvSet, force: true, skipAudit: true });
    assert.ok(asked >= 2, "the store was asked for both lists");
    const ok = store.get(EARNINGS_KEY);
    assert.equal(ok.state, "OK");
    assert.equal(ok.emptyAnswer, true);
    assert.equal(ok.paid.orders, 0);
    store.clear(); asked = 0;
    globalThis.fetch = reply(402);
    await executeJob("affiliate-earnings", { kvGet, kvSet, force: true, skipAudit: true });
    assert.ok(asked >= 2);
    assert.equal(store.get(EARNINGS_KEY).state, "PROVIDER_ERROR");
    assert.equal(store.get(EARNINGS_KEY).emptyAnswer, undefined);
  } finally {
    globalThis.fetch = saved.fetch;
    for (const k of Object.keys(env)) if (!(k in saved.env)) delete process.env[k];
  }
});
