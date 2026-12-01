// 🪞 V2's ledger mirror: what it sends to its own Edge Function, in what order, and what it never sends.
import test from "node:test";
import assert from "node:assert/strict";
import { claimOf, payloadOf, sendAll, V2_EDGE, WINDOW } from "../scripts/radar-v2/ingest.mjs";
import { leaks } from "../radar-v2/edge/public.js";

const g = (d, c, rank, extra = {}) => ({ id: `${d}|g|7|${c}|${rank}`, d, kind: "g", h: 7, c, rank, e: "lk_abcdefghij", basket: ["1005001", "1005002"], base: 120, due: "2026-12-07", s: 0.913, audit: ["promo"], wv: { version: "prior-1", a: 1 }, ...extra });

test("a claim carries what was said and its base, never V2's score, audit flags or weights", () => {
  const c = claimOf(g("2026-11-30", "v2", 1));
  assert.deepEqual(Object.keys(c).sort(), ["base", "basket", "rank"]);
  const a = claimOf({ kind: "a", rank: 2, phrase: "cloud slime|x", base: { searched: 1, measured: 13, state: "FIRST_SIGNS", where: ["US"] }, s: 0.5 });
  assert.deepEqual(a, { rank: 2, phrase: "cloud slime|x", base: { searched: 1, measured: 13, state: "FIRST_SIGNS" } });
  assert.equal(leaks(c), false);
});

test("the payload: the window only, each prediction once, grades as outcomes, the entities it names", () => {
  const preds = {
    open: [g("2026-11-30", "v2", 1), g("2026-11-30", "rank", 1), g("2026-09-01", "v2", 1)],
    graded: [g("2026-11-30", "v2", 1), { ...g("2026-11-20", "random", 3, { e: "lk_zzzzzzzzzz" }), g: { r: "HIT", pct: 31.5, at: "2026-11-27" } }],
  };
  const registry = { entities: { lk_abcdefghij: { id: "lk_abcdefghij", category: "home", founder: "1005001", first: "2026-11-01" } } };
  const pub = { days: [{ d: "2026-11-30", root: "a".repeat(64), prev: "0".repeat(64), chain: "b".repeat(64), books: { g7: { sha: "c".repeat(64), lines: 60 } }, ots: [], sig: null, revealed: { w: "v2|2026-11-30|w|v1\nw|7|x", v1: "" } }] };
  const p = payloadOf({ pub, preds, registry }, "2026-12-01");
  assert.equal(p.ledger.length, 1);
  assert.deepEqual(p.reveals, [{ d: "2026-11-30", book: "w", text: "v2|2026-11-30|w|v1\nw|7|x" }]);
  assert.deepEqual(p.predictions.map((x) => x.id), ["2026-11-30|g|7|v2|1", "2026-11-30|g|7|rank|1", "2026-11-20|g|7|random|3"], `older than ${WINDOW} days and duplicates are left out`);
  assert.equal(p.predictions[0].weights_version, "prior-1");
  assert.deepEqual(p.outcomes, [{ prediction_id: "2026-11-20|g|7|random|3", result: "HIT", pct: 31.5, lead_days: null, graded_on: "2026-11-27" }]);
  assert.deepEqual(p.entities, [
    { canonical_id: "lk_abcdefghij", category: "home", founder_id: "1005001", first_seen: "2026-11-01" },
    { canonical_id: "lk_zzzzzzzzzz", category: "", founder_id: "1005001", first_seen: "2026-11-20" },
  ], "an entity no longer in the registry still gets its row, so the prediction's reference holds");
  assert.equal(leaks(p.predictions.map((x) => x.claim)), false, "no score, weight or threshold word in a claim");
  for (const x of p.predictions) assert.deepEqual(Object.keys(x).sort(), ["canonical_id", "claim", "contender", "d", "due", "h", "id", "kind", "weights_version"], "only the table's own columns: no score, no audit flags, no weights");
});

test("sending: V2's own function only, the machine secret, tables in reference order, stops at the first refusal", async () => {
  const calls = [];
  const ok = async (url, init) => { calls.push({ url, auth: init.headers.authorization, body: JSON.parse(init.body) }); return { ok: true, status: 200 }; };
  const payload = { ledger: [{ d: "2026-11-30" }], reveals: [], entities: [{ canonical_id: "lk_abcdefghij" }], predictions: Array.from({ length: 1600 }, (_, i) => ({ id: String(i) })), outcomes: [{ prediction_id: "1" }] };
  const r = await sendAll(payload, { secret: "s3cret-for-test", fetchImpl: ok });
  assert.equal(r.ok, true);
  assert.deepEqual(r.sent, { ledger: 1, reveals: 0, entities: 1, predictions: 1600, outcomes: 1, signals: 0 });
  assert.ok(calls.every((c) => c.url === `${V2_EDGE}/api/v2/ingest` && c.auth === "Bearer s3cret-for-test"));
  assert.match(V2_EDGE, /\/functions\/v1\/radar-v2$/, "never the existing `api` function");
  assert.deepEqual(calls.map((c) => Object.keys(c.body)[0]), ["ledger", "entities", "predictions", "predictions", "outcomes"]);
  const refused = await sendAll(payload, { secret: "s3cret-for-test", fetchImpl: async () => ({ ok: false, status: 401 }) });
  assert.deepEqual({ ok: refused.ok, why: refused.why, table: refused.table }, { ok: false, why: "http_401", table: "ledger" });
  let asked = 0;
  const none = await sendAll(payload, { secret: "", fetchImpl: async () => { asked++; return { ok: true }; } });
  assert.equal(none.why, "no_secret");
  assert.equal(asked, 0, "without the machine secret nothing is asked");
});
