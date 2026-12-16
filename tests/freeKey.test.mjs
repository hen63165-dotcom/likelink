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

const ENV = { ALIEXPRESS_APP_KEY: "key_77", ALIEXPRESS_APP_SECRET: "secret_77", ALIEXPRESS_TRACKING_ID: "tid_77" };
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

function harness({ now = NOON, listings = 412, suggestions = ["moon lamp for bedroom", "moon lamp diy"], user = { id: "u1", email_confirmed_at: "2026-11-01T00:00:00Z" } } = {}) {
  const kv = new Map();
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
    env: ENV, fetchImpl, now: () => clock, sleep: async () => {},
  });
  const call = async ({ op, method = "GET", q, auth, body, origin }) => {
    const qs = new URLSearchParams({ mode: "keys", op, ...(q !== undefined ? { q } : {}) });
    const headers = { ...(auth ? { authorization: `Bearer ${auth}` } : {}), ...(origin ? { origin } : {}) };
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
