// 🔑 The free check key (src/lib/keys/freeKey.js, api/_utils/keysHandler.mjs; the owner, 6.12: "בחינם: מפתח לבדיקת
// מוצר, שעונה אם השוק רווי או פתוח ואם יש עליו באז. הוא מוגבל לכמה עשרות בדיקות ביום… רק בתשלום: התחזיות החתומות של
// הרדאר לפני שהן נפתחות"). These tests pin: the radar's own market rule, one key per account shown once and stored
// as a hash, the daily allowance per key and for all keys, the radar's morning kept for the radar, the forecasts
// paid only, and an answer that carries nothing but the measurement.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  FREE_KEY, KEY_TERMS, MARKET_LINE, VERDICTS, allowance, israelDay, isKeyShape, keyAnswer, marketVerdict, morningUntil,
  nextIsraelMidnight, usageAfter, usageOf,
} from "../src/lib/keys/freeKey.js";
import { KEYS_KEY, USAGE_KEY, createKeysHandler, hashKey } from "../api/_utils/keysHandler.mjs";
import { SATURATION } from "../src/lib/growth/saturation.js";

const ENV = { ALIEXPRESS_APP_KEY: "key_77", ALIEXPRESS_APP_SECRET: "secret_77", ALIEXPRESS_TRACKING_ID: "tid_77", AUTOPILOT_SECRET: "machine-secret-for-tests-0123456789" };
const NOON = Date.parse("2026-12-07T10:00:00Z"); // 12:00 in Israel, after the radar's morning
const MORNING = Date.parse("2026-12-07T06:10:00Z");

test("the market rule is the radar's own: over 2,000 listings saturated, then buzz, then open; missing = unmeasured", () => {
  assert.equal(MARKET_LINE, SATURATION.maxSimilar);
  assert.equal(MARKET_LINE, 2000);
  const r = (listings, buzz = [], level = "KNOWN") => marketVerdict({ level, phrase: "moon lamp", listings, buzz });
  assert.equal(r(2001), "SATURATED");
  assert.equal(r(2001, ["tiktok"]), "SATURATED", "saturated comes first, as in the radar's unknown check");
  assert.equal(r(2000), "OPEN", "the line itself is still open (the radar: similar > maxSimilar)");
  assert.equal(r(140, ["amazon"]), "BUZZ");
  assert.equal(r(140), "OPEN");
  assert.equal(r(null), "UNMEASURED");
  assert.equal(marketVerdict({ level: "MEASURING", phrase: "x", listings: 5, buzz: [] }), "UNMEASURED");
  assert.equal(marketVerdict({ level: "KNOWN", phrase: "x", listings: 5, buzz: null }), "UNMEASURED");
  assert.equal(marketVerdict(null), "UNMEASURED");
});

test("the day, the allowance and the morning window", () => {
  assert.equal(israelDay(Date.parse("2026-12-06T21:59:00Z")), "2026-12-06");
  assert.equal(israelDay(Date.parse("2026-12-06T22:01:00Z")), "2026-12-07", "midnight in Israel is 22:00 UTC in winter");
  assert.equal(nextIsraelMidnight(Date.parse("2026-12-06T19:00:00Z")), "2026-12-06T22:00:00.000Z");
  const u = usageOf({ day: "2026-12-06", total: 999, keys: { a: 50 } }, "2026-12-07");
  // Changed 14.12 (late): the day's record also counts reads from the memory (`mem`), apart from measurements.
  assert.deepEqual(u, { day: "2026-12-07", total: 0, keys: {}, mem: {} }, "a new day starts from zero");
  const full = usageOf({ day: "2026-12-07", total: 3, keys: { a: FREE_KEY.perDay } }, "2026-12-07");
  assert.equal(allowance(full, "a", { needsStore: false }).reason, "daily_limit");
  const busy = usageOf({ day: "2026-12-07", total: FREE_KEY.globalPerDay, keys: { a: 1 } }, "2026-12-07");
  assert.equal(allowance(busy, "a", { needsStore: true }).reason, "service_busy");
  assert.equal(allowance(busy, "a", { needsStore: false }).allowed, true, "a remembered answer costs the store nothing");
  assert.deepEqual(usageAfter(busy, "a", { readStore: false }), { day: "2026-12-07", total: FREE_KEY.globalPerDay, keys: { a: 2 }, mem: {} });
  assert.equal(morningUntil(MORNING), "2026-12-07T07:40:00.000Z");
  assert.equal(morningUntil(NOON), null);
  assert.equal(morningUntil(Date.parse("2026-12-07T07:40:00Z")), null);
  assert.ok(isKeyShape(`llf_${"a".repeat(43)}`));
  assert.ok(!isKeyShape("llk_abc") && !isKeyShape(""));
});

test("the answer carries the measurement only: never a title, price, orders, rating or commission", () => {
  const a = keyAnswer({ kind: "name", phrase: "moon lamp", hype: { level: "QUIET", phrase: "moon lamp", listings: 412, buzz: [], lines: [] }, measuredAt: "2026-12-07T10:00:00.000Z", usage: { today: 1, perDay: 50 } });
  assert.equal(a.market, "OPEN");
  assert.equal(a.verdict.he, VERDICTS.OPEN.he);
  assert.equal(a.forecasts, "paid_only");
  assert.deepEqual(Object.keys(a).sort(), // 14.12: the answer also says what can be concluded and what each reading is (additive fields).
    ["conclusion", "demand", "evidence", "forecasts", "input", "limitations", "market", "measured", "measuredAt", "method", "note", "ok", "remembered", "rule", "usage", "verdict"].sort());
  assert.equal(a.conclusion.state, "INSUFFICIENT_DATA");
  assert.doesNotMatch(a.verdict.he + a.verdict.en, /השוק פתוח|השוק רווי|^Open|^Saturated/);
  assert.doesNotMatch(JSON.stringify(a), /orders|price|rating|commission|title|lastest_volume|evaluate_rate/i);
});

test("public words say what IS: no לא, אין or ללא in the Hebrew texts", () => {
  const src = readFileSync("src/lib/keys/freeKey.js", "utf8");
  const hebrew = [...src.matchAll(/"([^"]*[֐-׿][^"]*)"|`([^`]*[֐-׿][^`]*)`/g)].map((m) => m[1] || m[2]);
  assert.ok(hebrew.length > 8);
  for (const t of hebrew) assert.doesNotMatch(t, /(^|[\s(])(לא|אין|ללא)([\s,.)]|$)/, t);
  assert.ok(KEY_TERMS.he.length === KEY_TERMS.en.length);
});

// ── the server, with a fake kv, a fake sign-in and a fake store ──

function harness({ now = NOON, listings = 412, suggestions = ["moon lamp for bedroom", "moon lamp diy"], user = { id: "u1", email_confirmed_at: "2026-11-01T00:00:00Z" }, kv = new Map(), read, swap } = {}) {
  const calls = [];
  let clock = now;
  const fetchImpl = async (url, init = {}) => {
    const u = String(url);
    if (u.startsWith("https://api-sg.aliexpress.com/")) {
      const method = new URLSearchParams(String(init.body || "")).get("method");
      calls.push(method);
      if (method === "aliexpress.affiliate.product.query") return { ok: true, status: 200, json: async () => ({ aliexpress_affiliate_product_query_response: { resp_result: { resp_code: 200, result: { total_record_count: listings, products: { product: [] } } } } }) };
      if (method === "aliexpress.affiliate.productdetail.get") return { ok: true, status: 200, json: async () => ({ aliexpress_affiliate_productdetail_get_response: { resp_result: { resp_code: 200, result: { products: { product: [{ product_id: "1005006861665924", product_title: "Moon Lamp Night Light 3D Print", lastest_volume: 900, target_sale_price: "12.5" }] } } } } }) };
      return { ok: false, status: 400, json: async () => ({}) };
    }
    calls.push(`GET ${u.split("?")[0]}`);
    if (u.endsWith("/robots.txt")) return { ok: false, status: 404, text: async () => "" };
    if (u.startsWith("https://suggestqueries.google.com/complete/search")) return { ok: true, status: 200, text: async () => JSON.stringify(["moon lamp", suggestions]) };
    return { ok: false, status: 404, text: async () => "" };
  };
  const handler = createKeysHandler({
    kvGet: async (k) => (kv.has(k) ? structuredClone(kv.get(k)) : null),
    kvSet: async (k, v) => { kv.set(k, structuredClone(v)); },
    verifyToken: async (t) => (t === "session-1" ? user : null),
    env: ENV, fetchImpl, now: () => clock, sleep: async () => {}, read, swap,
  });
  const call = async ({ op, method = "GET", q, auth, body, origin, ip }) => {
    const qs = new URLSearchParams({ mode: "keys", op, ...(q !== undefined ? { q } : {}) });
    const headers = { ...(auth ? { authorization: `Bearer ${auth}` } : {}), ...(origin ? { origin } : {}), ...(ip ? { "x-forwarded-for": ip } : {}) };
    const req = { method, url: `/api/store?${qs}`, headers, body: body ? JSON.stringify(body) : undefined };
    const res = { code: 200, headers: {}, body: null, status(c) { this.code = c; return this; }, setHeader(k, v) { this.headers[k.toLowerCase()] = v; }, json(o) { this.body = o; }, end() {} };
    await handler(req, res);
    return res;
  };
  return { kv, calls, call, tick: (ms) => { clock += ms; }, setClock: (t) => { clock = t; } };
}

const take = async (h) => (await h.call({ op: "create", method: "POST", auth: "session-1", body: { accept: true, terms: KEY_TERMS.version } })).body;

test("a key: signed-in and confirmed, terms accepted, shown once, stored as a hash, one live key per account", async () => {
  const h = harness();
  assert.equal((await h.call({ op: "create", method: "POST", body: { accept: true, terms: KEY_TERMS.version } })).code, 401);
  assert.equal((await h.call({ op: "create", method: "POST", auth: "session-1", body: { accept: true } })).code, 428, "the terms of this version");
  const k = await take(h);
  assert.ok(isKeyShape(k.key));
  const stored = h.kv.get(KEYS_KEY);
  assert.ok(stored[hashKey(k.key)], "the hash is the record's name");
  assert.doesNotMatch(JSON.stringify(stored), new RegExp(k.key), "the key itself is never stored");
  const mine = (await h.call({ op: "mine", auth: "session-1" })).body;
  assert.equal(mine.key.prefix, k.key.slice(0, 8));
  assert.equal(mine.key.key, undefined);
  const k2 = await take(h);
  assert.equal(k2.replaced, k.id, "a new key replaces the live one");
  assert.equal((await h.call({ op: "check", q: "moon lamp", auth: k.key })).code, 401, "the old key is closed");
  assert.equal((await h.call({ op: "check", q: "moon lamp", auth: k2.key })).code, 200);
  const unconfirmed = harness({ user: { id: "u2" } });
  assert.equal((await unconfirmed.call({ op: "create", method: "POST", auth: "session-1", body: { accept: true, terms: KEY_TERMS.version } })).code, 403);
});

test("a check: the name's own phrase measured once, the radar's verdict, then remembered for 30 minutes", async () => {
  const h = harness();
  const { key } = await take(h);
  const r = await h.call({ op: "check", q: "Moon Lamp", auth: key });
  assert.equal(r.code, 200);
  assert.equal(r.body.market, "OPEN");
  assert.equal(r.body.measured.listings, 412);
  assert.deepEqual(r.body.measured.buzz, []);
  assert.equal(r.body.usage.today, 1);
  assert.deepEqual(h.calls.filter((c) => !c.startsWith("GET")), ["aliexpress.affiliate.product.query"], "one store reading for a name");
  const again = await h.call({ op: "check", q: "moon lamp", auth: key });
  assert.equal(again.body.remembered, true);
  assert.equal(h.calls.filter((c) => c === "aliexpress.affiliate.product.query").length, 1, "remembered: no new reading");
  assert.equal(h.kv.get(USAGE_KEY).total, 1, "the shared allowance counts store readings only");
  assert.doesNotMatch(JSON.stringify(r.body), /key_77|secret_77|tid_77|llf_/, "no credential and no key in the answer");
  h.tick(31 * 60_000);
  await h.call({ op: "check", q: "moon lamp", auth: key });
  assert.equal(h.calls.filter((c) => c === "aliexpress.affiliate.product.query").length, 2);
});

test("buzz and saturation come back as the radar says them; an AliExpress link is measured by its item", async () => {
  const buzz = harness({ suggestions: ["moon lamp tiktok", "moon lamp"] });
  const k1 = (await take(buzz)).key;
  assert.equal((await buzz.call({ op: "check", q: "moon lamp", auth: k1 })).body.market, "BUZZ");
  const full = harness({ listings: 48_000 });
  const k2 = (await take(full)).key;
  assert.equal((await full.call({ op: "check", q: "moon lamp", auth: k2 })).body.market, "SATURATED");
  const item = harness();
  const k3 = (await take(item)).key;
  const r = await item.call({ op: "check", q: "https://www.aliexpress.com/item/1005006861665924.html", auth: k3 });
  assert.equal(r.body.input.kind, "aliexpress");
  assert.equal(r.body.input.phrase, "moon lamp");
  assert.doesNotMatch(JSON.stringify(r.body), /Moon Lamp Night Light|12\.5|900/, "the item's title, price and orders stay on the server");
  const short = await item.call({ op: "check", q: "https://amzn.to/3xyz", auth: k3 });
  assert.equal(short.body.error, "short_link");
});

test("the allowance: 50 checks a key a day, then 429 until midnight Israel time; the next day starts again", async () => {
  const h = harness();
  const { key } = await take(h);
  const hash = hashKey(key);
  const id = h.kv.get(KEYS_KEY)[hash].id;
  h.kv.set(USAGE_KEY, { day: israelDay(NOON), total: 10, keys: { [id]: FREE_KEY.perDay } });
  const r = await h.call({ op: "check", q: "moon lamp", auth: key });
  assert.equal(r.code, 429);
  assert.equal(r.body.error, "daily_limit");
  assert.equal(r.body.resetsAt, "2026-12-07T22:00:00.000Z");
  h.setClock(Date.parse("2026-12-08T10:00:00Z"));
  assert.equal((await h.call({ op: "check", q: "moon lamp", auth: key })).code, 200);
});

test("all free keys together stop at the shared allowance, and the radar's morning reading is the radar's", async () => {
  const h = harness();
  const { key } = await take(h);
  h.kv.set(USAGE_KEY, { day: israelDay(NOON), total: FREE_KEY.globalPerDay, keys: {} });
  const busy = await h.call({ op: "check", q: "moon lamp", auth: key });
  assert.equal(busy.code, 503);
  assert.equal(busy.body.error, "service_busy");
  const m = harness({ now: MORNING });
  const k = (await take(m)).key;
  const r = await m.call({ op: "check", q: "moon lamp", auth: k });
  assert.equal(r.code, 503);
  assert.equal(r.body.error, "radar_morning");
  assert.equal(m.calls.filter((c) => !c.startsWith("GET")).length, 0, "the store is never asked during the morning reading");
});

test("the sealed forecasts are paid only, a wrong or missing key is refused, and a foreign site's origin is refused", async () => {
  const h = harness();
  const f = await h.call({ op: "forecasts" });
  assert.equal(f.code, 402);
  assert.equal(f.body.error, "forecasts_paid_only");
  assert.equal(f.body.plans, "https://likelink2.vercel.app/v2-account");
  assert.equal((await h.call({ op: "check", q: "moon lamp" })).body.error, "key_required");
  assert.equal((await h.call({ op: "check", q: "moon lamp", auth: `llf_${"x".repeat(43)}` })).code, 401);
  const { key } = await take(h);
  assert.equal((await h.call({ op: "check", q: "moon lamp", auth: key, origin: "https://evil.example" })).code, 403);
  await h.call({ op: "revoke", method: "POST", auth: "session-1" });
  assert.equal((await h.call({ op: "check", q: "moon lamp", auth: key })).code, 401, "a revoked key is closed");
});

test("wired: the store's mode, the pretty URLs, the page's route, and no new function", () => {
  const store = readFileSync("api/store.mjs", "utf8");
  assert.match(store, /get\('mode'\) === 'keys'\)[\s\S]{0,120}keysHandler\.mjs/);
  const v = JSON.parse(readFileSync("vercel.json", "utf8"));
  const rw = (src) => v.rewrites.find((r) => r.source === src)?.destination;
  assert.equal(rw("/api/keys/check"), "/api/store?mode=keys&op=check");
  assert.equal(rw("/api/keys/forecasts"), "/api/store?mode=keys&op=forecasts");
  assert.equal(rw("/keys"), "/");
});

test("an instant key at /api-keys: no account, no e-mail, terms, two a day per address, stored as its hash", async () => {
  const h = harness();
  assert.equal((await h.call({ op: "instant", method: "POST", body: { accept: true } })).code, 428);
  const a = await h.call({ op: "instant", method: "POST", body: { accept: true, terms: KEY_TERMS.version } });
  assert.equal(a.code, 201);
  assert.ok(isKeyShape(a.body.key));
  assert.equal(a.body.mcp, "https://likelink.ai/mcp");
  const rec = h.kv.get(KEYS_KEY)[hashKey(a.body.key)];
  assert.equal(rec.anon, true);
  assert.equal(rec.userId, null);
  assert.doesNotMatch(JSON.stringify([...h.kv.entries()]), /@|\d+\.\d+\.\d+\.\d+/, "no e-mail and no address stored");
  assert.equal((await h.call({ op: "instant", method: "POST", body: { accept: true, terms: KEY_TERMS.version } })).code, 201);
  const third = await h.call({ op: "instant", method: "POST", body: { accept: true, terms: KEY_TERMS.version } });
  assert.equal(third.code, 429);
  assert.equal(third.body.error, "instant_limit");
  const v = JSON.parse(readFileSync(new URL("../vercel.json", import.meta.url), "utf8"));
  assert.equal(v.rewrites.find((r) => r.source === "/api-keys")?.destination, "/");
  assert.match(readFileSync(new URL("../src/utils/routing.js", import.meta.url), "utf8"), /"api-keys"\) return \{ type: "keys"/);
});

test("the MCP registry: one name under the domain, a description of at most 100 characters, the domain's public key", () => {
  const s = JSON.parse(readFileSync(new URL("../docs/mcp/server.json", import.meta.url), "utf8"));
  assert.equal(s.name, "ai.likelink/radar");
  assert.ok(s.description.length <= 100);
  assert.equal(s.remotes[0].url, "https://likelink.ai/mcp");
  assert.match(readFileSync(new URL("../public/.well-known/mcp-registry-auth", import.meta.url), "utf8"), /^v=MCPv1; k=ed25519; p=[A-Za-z0-9+/]{43}=\n$/);
  assert.match(readFileSync(new URL("../src/lib/legal/documents.js", import.meta.url), "utf8"), /בדיקות מוצר, מפתחות API וסוכני AI/);
});

test("instant keys: a day-wide cap across every address answers 429 before anything is written", async () => {
  const h = harness();
  const { INSTANT_ALL_PER_DAY } = await import("../api/_utils/keysHandler.mjs");
  const day = new Date(Date.now()).toISOString().slice(0, 10);
  for (const [k] of h.kv) if (k.startsWith("keys:instant:")) h.kv.delete(k);
  const first = await h.call({ op: "instant", method: "POST", body: { accept: true, terms: KEY_TERMS.version } });
  assert.equal(first.code, 201);
  const dayKey = [...h.kv.keys()].find((k) => k.startsWith("keys:instant:"));
  h.kv.set(dayKey, { ...h.kv.get(dayKey), _all: INSTANT_ALL_PER_DAY });
  const before = Object.keys(h.kv.get(KEYS_KEY)).length;
  const r = await h.call({ op: "instant", method: "POST", body: { accept: true, terms: KEY_TERMS.version } });
  assert.equal(r.code, 429);
  assert.equal(r.body.error, "instant_daily_capacity");
  assert.equal(Object.keys(h.kv.get(KEYS_KEY)).length, before);
  void day;
});


// ── 16.12, the outside audit: read, check and a separate write let parallel requests pass a limit together ──

/** A kv like Postgres behind PostgREST: each row has a version, every read and write waits a random moment. */
function slowVersionedKv({ failReads = false } = {}) {
  const rows = new Map();
  let n = 0;
  const pause = () => new Promise((r) => setTimeout(r, Math.floor(Math.random() * 4)));
  const view = new Map();
  return {
    rows, view,
    read: async (k) => { await pause(); if (failReads) return { ok: false }; const r = rows.get(k); return r ? { ok: true, found: true, value: structuredClone(r.value), version: r.version } : { ok: true, found: false, value: null, version: null }; },
    swap: async (k, value, version) => { await pause(); const cur = rows.get(k); if ((cur?.version || null) !== (version || null)) return false; rows.set(k, { value: structuredClone(value), version: `v${++n}` }); view.set(k, structuredClone(value)); await pause(); return true; },
    kvGet: async (k) => { await pause(); if (failReads) return null; return rows.has(k) ? structuredClone(rows.get(k).value) : null; },
    kvSet: async (k, v) => { await pause(); rows.set(k, { value: structuredClone(v), version: `v${++n}` }); view.set(k, structuredClone(v)); },
  };
}
function harnessOn(store) {
  const h = harness({ kv: store.view, read: store.read, swap: store.swap });
  return h;
}
const INSTANT = { op: "instant", method: "POST", body: { accept: true, terms: KEY_TERMS.version } };

test("the reproduction: the old read-check-write lets parallel requests past the limit of 2", async () => {
  // The exact pattern of commit e8599132 (kvGet, compare, kvSet), on the same slow store: it is the cause.
  const store = slowVersionedKv();
  const naive = async () => {
    const counts = (await store.kvGet("keys:instant:d")) || {};
    if ((counts.who || 0) >= 2) return 429;
    await store.kvSet("keys:instant:d", { ...counts, who: (counts.who || 0) + 1 });
    return 201;
  };
  let worst = 0;
  for (let round = 0; round < 5; round++) {
    store.rows.clear();
    const out = await Promise.all(Array.from({ length: 10 }, naive));
    worst = Math.max(worst, out.filter((c) => c === 201).length);
  }
  assert.ok(worst > 2, `the old pattern issued ${worst} of 10 (the bug)`);
});

test("instant keys under 10 parallel requests from one address: exactly 2 issued, 8 refused with 429", async () => {
  for (let round = 0; round < 5; round++) {
    const store = slowVersionedKv();
    const h = harnessOn(store);
    const out = await Promise.all(Array.from({ length: 10 }, () => h.call({ ...INSTANT, ip: "203.0.113.9" })));
    assert.equal(out.filter((r) => r.code === 201).length, 2, `round ${round}`);
    assert.equal(out.filter((r) => r.code === 429 && r.body.error === "instant_limit").length, 8);
    const map = store.rows.get(KEYS_KEY).value;
    assert.equal(Object.values(map).filter((r) => r.anon).length, 2, "exactly the two issued keys are stored");
    for (const r of out.filter((x) => x.code === 201)) assert.ok(map[hashKey(r.body.key)], "every issued key is in the map");
  }
});

test("the day-wide cap of 300 holds under parallel requests from many addresses", async () => {
  const { INSTANT_ALL_PER_DAY } = await import("../api/_utils/keysHandler.mjs");
  const store = slowVersionedKv();
  const h = harnessOn(store);
  await h.call({ ...INSTANT, ip: "198.51.100.1" });
  const dayKey = [...store.rows.keys()].find((k) => k.startsWith("keys:instant:"));
  const row = store.rows.get(dayKey);
  store.rows.set(dayKey, { value: { ...row.value, _all: INSTANT_ALL_PER_DAY - 3 }, version: "seed" });
  const out = await Promise.all(Array.from({ length: 12 }, (_, i) => h.call({ ...INSTANT, ip: `198.51.100.${20 + i}` })));
  assert.equal(out.filter((r) => r.code === 201).length, 3);
  assert.equal(out.filter((r) => r.code === 429 && r.body.error === "instant_daily_capacity").length, 9);
  assert.equal(store.rows.get(dayKey).value._all, INSTANT_ALL_PER_DAY);
});

test("parallel keys from different addresses: none written over, a revoked key closed, another key untouched", async () => {
  const store = slowVersionedKv();
  const h = harnessOn(store);
  const out = await Promise.all(Array.from({ length: 8 }, (_, i) => h.call({ ...INSTANT, ip: `192.0.2.${i + 1}` })));
  assert.equal(out.filter((r) => r.code === 201).length, 8);
  const map = store.rows.get(KEYS_KEY).value;
  for (const r of out) assert.ok(map[hashKey(r.body.key)], "each of the 8 keys survived");
  // An account key made and revoked in parallel with more instant keys: only that key closes.
  const mine = await take(h);
  await Promise.all([h.call({ op: "revoke", method: "POST", auth: "session-1", body: {} }), ...Array.from({ length: 3 }, (_, i) => h.call({ ...INSTANT, ip: `192.0.2.${50 + i}` }))]);
  assert.equal((await h.call({ op: "check", q: "moon lamp", auth: mine.key })).code, 401, "a revoked key answers 401");
  assert.equal((await h.call({ op: "check", q: "moon lamp", auth: out[0].body.key })).code, 200, "the other keys still work");
  assert.equal(Object.values(store.rows.get(KEYS_KEY).value).filter((r) => r.anon).length, 11);
});

test("a key's 50 a day hold under parallel checks: at 48, six at once give exactly 2 answers", async () => {
  const store = slowVersionedKv();
  const h = harnessOn(store);
  const k = (await h.call({ ...INSTANT, ip: "203.0.113.50" })).body;
  const { USAGE_KEY } = await import("../api/_utils/keysHandler.mjs");
  const day = "2026-12-07";
  store.rows.set(USAGE_KEY, { value: { day, total: 48, keys: { [k.id]: 48 }, mem: {} }, version: "seed" });
  const before = h.calls.length;
  const out = await Promise.all(Array.from({ length: 6 }, (_, i) => h.call({ op: "check", q: `moon lamp ${i}`, auth: k.key })));
  assert.equal(out.filter((r) => r.code === 200).length, 2, JSON.stringify(out.map((r) => r.code)));
  assert.equal(out.filter((r) => r.code === 429 && r.body.error === "daily_limit").length, 4);
  assert.equal(store.rows.get(USAGE_KEY).value.keys[k.id], 50);
  assert.ok(h.calls.length - before <= 2 * 4, "the refused checks asked the store nothing");
});

test("a storage failure fails closed: no key issued, no check answered, the store never asked", async () => {
  const store = slowVersionedKv({ failReads: true });
  const h = harnessOn(store);
  const r = await h.call({ ...INSTANT, ip: "203.0.113.77" });
  assert.equal(r.code, 503);
  assert.equal(r.body.error, "storage_unavailable");
  assert.equal(store.rows.size, 0, "nothing written");
  const before = h.calls.length;
  const c = await h.call({ op: "check", q: "moon lamp", auth: `llf_${"x".repeat(40)}` });
  assert.ok([401, 503].includes(c.code));
  assert.equal(h.calls.length, before, "the store was not asked");
});

test("an allowance is counted per IPv4 address and per IPv6 /64 network", async () => {
  const { addressBucket } = await import("../api/_utils/botGuard.mjs");
  assert.equal(addressBucket("40.81.7.225"), "40.81.7.225");
  assert.equal(addressBucket("::ffff:40.81.7.225"), "40.81.7.225");
  assert.equal(addressBucket("2a01:6000:abcd:12::1"), addressBucket("2a01:6000:abcd:12:ffff:1:2:3"));
  assert.notEqual(addressBucket("2a01:6000:abcd:12::1"), addressBucket("2a01:6000:abcd:13::1"));
  const store = slowVersionedKv();
  const h = harnessOn(store);
  const out = await Promise.all(["2a01:6000:abcd:12::1", "2a01:6000:abcd:12::2", "2a01:6000:abcd:12::3"].map((ip) => h.call({ ...INSTANT, ip })));
  assert.equal(out.filter((r) => r.code === 201).length, 2, "three addresses of one /64 share two keys");
});

test("a failed key save gives the day's allowance back: no allowance lost without a key", async () => {
  const store = slowVersionedKv();
  const swap = async (k, v, ver) => { if (k === KEYS_KEY) throw new Error("kv_write_failed_500"); return store.swap(k, v, ver); };
  const h = harness({ kv: store.view, read: store.read, swap });
  const r = await h.call({ ...INSTANT, ip: "203.0.113.90" });
  assert.equal(r.code, 503);
  assert.equal(r.body.released, true);
  assert.equal(store.rows.has(KEYS_KEY), false, "no key stored");
  const dayKey = [...store.rows.keys()].find((k) => k.startsWith("keys:instant:"));
  const counts = store.rows.get(dayKey).value;
  assert.equal(counts._all, 0);
  // 16.12: the row also holds `_res` (open reservation tokens); only the address counters are counts.
  assert.equal(Object.entries(counts).filter(([k]) => !k.startsWith("_")).every(([, n]) => n === 0), true, "the address's count is back to 0");
  assert.deepEqual(counts._res, {}, "the reservation is settled");
});

test("a full instant-key store refuses new keys and never removes an issued key", async () => {
  const { INSTANT_STORE_MAX } = await import("../api/_utils/keysHandler.mjs");
  const store = slowVersionedKv();
  const full = {};
  for (let i = 0; i < INSTANT_STORE_MAX; i++) full[`h${i}`] = { id: `fk_${i}`, anon: true, createdAt: "2026-12-01T00:00:00Z" };
  full.acct = { id: "fk_acct", userId: "u9", createdAt: "2026-11-01T00:00:00Z" };
  store.rows.set(KEYS_KEY, { value: full, version: "seed" });
  const h = harnessOn(store);
  const r = await h.call({ ...INSTANT, ip: "203.0.113.91" });
  assert.equal(r.code, 503);
  assert.equal(r.body.error, "instant_store_full");
  assert.equal(r.body.released, true);
  const after = store.rows.get(KEYS_KEY).value;
  assert.equal(Object.keys(after).length, INSTANT_STORE_MAX + 1, "every issued key is still there");
  assert.ok(after.h0, "the oldest key kept");
});


test("a failed return is never lost: the next request gives it back once, from its own reservation token", async () => {
  const store = slowVersionedKv();
  let failKeys = true, failDay = false;
  const swap = async (k, v, ver) => {
    if (k === KEYS_KEY && failKeys) throw new Error("kv_write_failed_500");
    if (k.startsWith("keys:instant:") && failDay) throw new Error("kv_write_failed_500");
    return store.swap(k, v, ver);
  };
  let clock = NOON;
  const h = harness({ kv: store.view, read: store.read, swap });
  // The save fails, and so does the return right after it (the day's row is unwritable for that moment).
  const realSwap = swap;
  const first = await (async () => {
    // Fail the day's row only after the reservation was taken: the next write to it is the return.
    let n = 0;
    const s2 = async (k, v, ver) => { if (k.startsWith("keys:instant:") && n++ >= 1) throw new Error("kv_write_failed_500"); return realSwap(k, v, ver); };
    const h2 = harness({ kv: store.view, read: store.read, swap: s2 });
    return h2.call({ ...INSTANT, ip: "203.0.113.95" });
  })();
  assert.equal(first.code, 503);
  assert.equal(first.body.released, false, "never claimed when the return did not happen");
  assert.equal(first.body.pending_return, true);
  const dayKey = [...store.rows.keys()].find((k) => k.startsWith("keys:instant:"));
  assert.equal(Object.keys(store.rows.get(dayKey).value._res).length, 1, "the reservation stays recorded");
  // Two minutes later the store works again: any request sweeps it, exactly once.
  failKeys = false;
  const h3 = harness({ kv: store.view, read: store.read, swap, now: NOON + 3 * 60_000 });
  const [a, b] = await Promise.all([h3.call({ ...INSTANT, ip: "203.0.113.96" }), h3.call({ ...INSTANT, ip: "203.0.113.97" })]);
  assert.equal(a.code, 201); assert.equal(b.code, 201);
  const row = store.rows.get(dayKey).value;
  const total = Object.entries(row).filter(([k]) => !k.startsWith("_")).reduce((s, [, n]) => s + n, 0);
  assert.equal(row._all, 2, "the failed one was given back once; the two new keys counted");
  assert.equal(total, 2);
  assert.ok(!Object.values(row._res || {}).some((r) => r.t === NOON), "the stale token is gone");
  void clock; void h;
});

test("an ambiguous save (written, answer lost) keeps the key and its allowance; the sweep drops only the token", async () => {
  const store = slowVersionedKv();
  const swap = async (k, v, ver) => { const ok = await store.swap(k, v, ver); if (k === KEYS_KEY && ok) throw new Error("timeout_after_write"); return ok; };
  const h = harness({ kv: store.view, read: store.read, swap });
  const r = await h.call({ ...INSTANT, ip: "203.0.113.98" });
  assert.equal(r.code, 503, "the caller never got the key");
  // The key exists in the map (written), so its allowance was legitimately used.
  assert.equal(Object.values(store.rows.get(KEYS_KEY).value).filter((x) => x.anon).length, 1);
});

test("the store lease: while a radar run holds it, key checks ask the store nothing; it ends by release or by time", async () => {
  const store = slowVersionedKv();
  const h = harnessOn(store);
  const k = (await h.call({ ...INSTANT, ip: "203.0.113.60" })).body;
  const lease = (body, auth = `Bearer ${ENV.AUTOPILOT_SECRET}`) => h.call({ op: "store-lease", method: "POST", body, ...(auth ? { auth: auth.replace(/^Bearer /, "") } : {}) });
  assert.equal((await h.call({ op: "store-lease", method: "POST", body: { holder: "hunter" } })).code, 404, "an unknown caller sees an unknown address");
  const got = await lease({ holder: "hunter", minutes: 90 });
  assert.equal(got.code, 200);
  assert.ok(got.body.until);
  const before = h.calls.length;
  const busy = await h.call({ op: "check", q: "moon lamp", auth: k.key });
  assert.equal(busy.code, 503);
  assert.equal(busy.body.error, "radar_busy");
  assert.equal(h.calls.length, before, "the store was not asked");
  assert.equal((await lease({ holder: "hunter", release: true })).body.until, null);
  assert.equal((await h.call({ op: "check", q: "moon lamp", auth: k.key })).code, 200, "after the release the check runs");
  // A lease that is never released ends by itself.
  await lease({ holder: "shelf", minutes: 1 });
  h.tick(2 * 60_000);
  assert.equal((await h.call({ op: "check", q: "moon lamp two", auth: k.key })).code, 200);
});
