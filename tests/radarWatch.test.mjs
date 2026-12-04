// The radar door's rate limit and quiet watch (api/_utils/radarWatch.mjs): a visitor past the limit gets 429;
// patterns are noted only when the server-only config asks, with a hashed visitor (never an address), and the
// visitor's answer is the same either way.
import test from "node:test";
import assert from "node:assert/strict";
import { createRadarBoardHandler } from "../api/_utils/radarBoardHandler.mjs";
import { DOOR_RATE, WATCH_CONFIG_KEY, WATCH_KEY, watchConfig } from "../api/_utils/radarWatch.mjs";

const fakeRes = () => { const r = { code: 0, body: null, headers: {} }; return Object.assign(r, { status(c) { r.code = c; return r; }, setHeader(k, v) { r.headers[k] = v; }, json(b) { r.body = b; } }); };
const settings = { radarBilling: { enabled: true, approvedAt: "2026-11-15T05:33:08Z", approvedPrices: { radar_basic: { monthly: 29, yearly: 290 } } }, radarAccess: { trial: true, startedAt: "2026-11-01T00:00:00Z", trialDays: 14 } };
const board = { v: 2, at: "2026-12-03T05:37:00Z", record: { calls: 0, graded: 0, hits: 0, pending: 0 }, concepts: [] };
const setup = (extra = {}) => {
  const data = { "marketplace:settings": settings, "radar:board": board, ...extra };
  const kv = { kvGet: async (k, fb) => (k in data ? data[k] : fb), kvSet: async (k, v) => { data[k] = v; } };
  const h = createRadarBoardHandler({ kv, now: () => Date.parse("2026-12-03T10:00:00Z") });
  const call = async (q, ip = "203.0.113.7") => { const res = fakeRes(); await h({ method: "GET", url: `/api/store?mode=radar-board${q}`, headers: { origin: "https://likelink2.vercel.app", "x-forwarded-for": ip } }, res); return res; };
  return { data, call };
};

test("a visitor past the door's limit gets 429; another visitor is unaffected", async () => {
  const { call, data } = setup();
  let last = null;
  for (let i = 0; i < DOOR_RATE.max; i += 1) last = await call("&op=leaderboard");
  assert.equal(last.code, 200);
  const over = await call("&op=leaderboard");
  assert.equal(over.code, 429);
  assert.equal(over.body.error, "rate_limited");
  assert.equal((await call("&op=leaderboard", "198.51.100.2")).code, 200);
  assert.equal(WATCH_KEY in data, false, "without a config nothing is noted");
});

test("with the server's config, misses and marks are noted by a hashed visitor; the answers stay the same", async () => {
  const cfg = { on: true, misses: 3, windowMs: 600000, marks: ["0123456789abcdef"], extra: { more: "/x" } };
  const { call, data } = setup({ [WATCH_CONFIG_KEY]: cfg });
  const plain = setup();
  for (const r of ["aaaaaaaaaaaaaaa1", "aaaaaaaaaaaaaaa2", "aaaaaaaaaaaaaaa3"]) {
    const a = await call(`&op=receipt&r=${r}`);
    const b = await plain.call(`&op=receipt&r=${r}`);
    assert.deepEqual([a.code, a.body], [b.code, b.body]);
  }
  assert.equal((await call("&op=receipt&r=0123456789abcdef")).code, 404);
  const notes = data[WATCH_KEY];
  assert.deepEqual(notes.map((n) => n.kind).sort(), ["mark", "misses"]);
  for (const n of notes) { assert.match(n.who, /^[0-9a-f]{24}$/); assert.doesNotMatch(JSON.stringify(n), /203\.0\.113/); }
  const locked = await call("");
  assert.equal(locked.code, 402);
  assert.equal(locked.body.more, "/x", "the config's extra fields ride on the locked answer only");
  assert.equal((await plain.call("")).body.more, undefined);
});

test("the config is bounded: off unless on:true, short tokens only, numbers clamped", () => {
  assert.equal(watchConfig(null), null);
  assert.equal(watchConfig({ misses: 3 }), null);
  const c = watchConfig({ on: true, misses: 1, reads: 9e9, marks: ["ok-token", "<script>", "x"], extra: { good: "/a", "bad key": "/b", n: 3 } });
  assert.equal(c.misses, 2);
  assert.equal(c.reads, 100000);
  assert.deepEqual(c.marks, ["ok-token"]);
  assert.deepEqual(c.extra, { good: "/a" });
});
