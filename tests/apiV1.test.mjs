// 📘 The data API v1, the developers' section, the agents' description and the owner's control view (14.12).
// What must hold: v1 adds addresses, never a measurement; the OpenAPI file in the repository is exactly what the
// code describes; the description is open while the control view answers only the owner or the machine; a missing
// record is said as missing; the creator's answer is the seller's decision with its own next step.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { API_ORIGIN, API_V1, V1_ERRORS, V1_PATHS, aboutV1, controlView, openApiDoc } from "../src/lib/keys/apiV1.js";
import { FREE_KEY } from "../src/lib/keys/freeKey.js";
import { KEYS_KEY, MEMORY_INDEX_KEY, USAGE_KEY, createKeysHandler } from "../api/_utils/keysHandler.mjs";
import { CREATE_NEXT, createDecision, oneAnswer, sellDecision, marketLight, directionLight } from "../src/lib/growth/oneAnswer.js";

const NOW = Date.parse("2026-12-14T10:00:00Z");

function harness({ admin = "admin-token", secret = "machine-secret-1234567890" } = {}) {
  const kv = new Map();
  const handler = createKeysHandler({
    kvGet: async (k) => (kv.has(k) ? structuredClone(kv.get(k)) : null),
    kvSet: async (k, v) => { kv.set(k, structuredClone(v)); },
    verifyToken: async () => null,
    verifyAdminToken: (t) => (t === admin ? { role: "admin" } : null),
    env: { AUTOPILOT_SECRET: secret }, fetchImpl: async () => { throw new Error("no network in this test"); }, now: () => NOW,
  });
  const call = async ({ op, method = "GET", auth, origin }) => {
    const req = { method, url: `/api/store?mode=keys&op=${op}`, headers: { ...(auth ? { authorization: `Bearer ${auth}` } : {}), ...(origin ? { origin } : {}) } };
    const res = { code: 200, headers: {}, body: null, status(c) { this.code = c; return this; }, setHeader(k, v) { this.headers[k.toLowerCase()] = v; }, json(o) { this.body = o; }, end() {} };
    await handler(req, res);
    return res;
  };
  return { kv, call };
}

test("v1 is the key API's own addresses under one versioned path: the rewrites land on the same operations", () => {
  const vercel = JSON.parse(readFileSync("vercel.json", "utf8"));
  const rw = (s) => vercel.rewrites.find((x) => x.source === s)?.destination;
  assert.equal(rw(V1_PATHS.about), "/api/store?mode=keys&op=about");
  assert.equal(rw(V1_PATHS.check), rw("/api/keys/check"));
  assert.equal(rw(V1_PATHS.passport), rw("/api/keys/passport"));
  assert.equal(rw(V1_PATHS.forecasts), rw("/api/keys/forecasts"));
  // The exact path comes before any wildcard that could take it.
  const sources = vercel.rewrites.map((x) => x.source);
  assert.ok(sources.indexOf("/api/v1") < sources.indexOf("/api/v1/check"));
});

test("the OpenAPI file in the repository is exactly what the code describes, and names every error the server answers", () => {
  const file = JSON.parse(readFileSync("public/developers/openapi.json", "utf8"));
  assert.deepEqual(file, JSON.parse(JSON.stringify(openApiDoc(API_ORIGIN))));
  assert.equal(file.openapi, "3.1.0");
  assert.deepEqual(Object.keys(file.paths), Object.values(V1_PATHS));
  const handler = readFileSync("api/_utils/keysHandler.mjs", "utf8");
  const rules = readFileSync("src/lib/keys/freeKey.js", "utf8");
  for (const e of V1_ERRORS) assert.ok(handler.includes(e.code) || rules.includes(e.code), `${e.code} is answered by the server`);
  assert.ok(file.components.securitySchemes.freeKey.description.includes(String(FREE_KEY.perDay)));
  // No number of buyers, sellers or a score is promised anywhere in the document.
  const text = JSON.stringify(file);
  assert.doesNotMatch(text, /"(score|rating|orders|sellers|buyers_count|commission)"\s*:/i);
});

test("the description is open, carries facts only, and its limits are the key's own", async () => {
  const h = harness();
  const res = await h.call({ op: "about" });
  assert.equal(res.code, 200);
  assert.equal(res.body.version, API_V1.version);
  assert.equal(res.body.limits.perDay, FREE_KEY.perDay);
  // 14.12: the answer card joined as a fourth address (the page's own conclusion as data; tests/answerCard.test.mjs).
  assert.deepEqual(res.body.endpoints.map((e) => e.id), ["check", "passport", "answer", "forecasts"]);
  assert.ok(res.body.openapi.endsWith(API_V1.openapi));
  assert.deepEqual(aboutV1(API_ORIGIN), res.body);
  assert.doesNotMatch(JSON.stringify(res.body), /best|number one|guarantee|the only|100%/i);
  // A foreign site's page is still refused, as on every key address.
  assert.equal((await h.call({ op: "about", origin: "https://evil.example" })).code, 403);
});

test("the control view answers only the admin token or the machine secret; anyone else gets the unknown address", async () => {
  const h = harness();
  assert.equal((await h.call({ op: "control" })).code, 404);
  assert.equal((await h.call({ op: "control", auth: "llf_" + "a".repeat(43) })).code, 404);
  assert.equal((await h.call({ op: "control", auth: "admin-token", method: "POST" })).code, 404);
  const empty = await h.call({ op: "control", auth: "admin-token" });
  assert.equal(empty.code, 200);
  assert.equal(empty.body.keys.state, "NONE_CREATED");
  assert.equal(empty.body.memory.state, "MISSING");
  assert.ok(empty.body.attention.some((a) => a.startsWith("memory_missing")));
  h.kv.set(KEYS_KEY, { h1: { id: "fk_1", userId: "u1", lastUsedAt: new Date(NOW - 3_600_000).toISOString() }, h2: { id: "fk_2", userId: "u2", revokedAt: "2026-12-01T00:00:00Z" } });
  h.kv.set(USAGE_KEY, { day: "2026-12-14", total: 7, keys: { fk_1: 12 } });
  h.kv.set(MEMORY_INDEX_KEY, { version: "memory-serve-1", items: 80824, coverage: { firstDay: "2026-11-06", lastDay: "2026-12-13", updatedAt: new Date(NOW - 10 * 3_600_000).toISOString() } });
  const full = (await h.call({ op: "control", auth: "machine-secret-1234567890" })).body;
  assert.deepEqual(full.keys, { live: 1, revoked: 1, usedLast24h: 1 });
  assert.deepEqual([full.usageToday.answers, full.usageToday.storeReadings], [12, 7]);
  assert.deepEqual([full.memory.state, full.memory.listings, full.memory.ageHours], ["FRESH", 80824, 10]);
  assert.deepEqual(full.attention, []);
  // No key, hash, user id or e-mail leaves the server.
  assert.doesNotMatch(JSON.stringify(full), /h1|h2|"u1"|userId|@/);
});

test("the control view (pure): stale after 30 hours, unknown without a time, yesterday's usage is not today's", () => {
  const idx = (h) => ({ items: 5, coverage: { firstDay: "2026-11-06", lastDay: "2026-12-13", updatedAt: new Date(NOW - h * 3_600_000).toISOString() } });
  assert.equal(controlView({ index: idx(30), now: NOW }).memory.state, "FRESH");
  const stale = controlView({ index: idx(31), now: NOW });
  assert.equal(stale.memory.state, "STALE");
  assert.ok(stale.attention[0].startsWith("memory_stale"));
  assert.equal(controlView({ index: { items: 5, coverage: {} }, now: NOW }).memory.state, "UNKNOWN");
  assert.equal(controlView({ now: NOW }).usageToday.answers, 0);
});

test("the creator's answer: the seller's decision with its own next step, in every case, and in what-IS wording", () => {
  const cases = [];
  for (const level of ["QUIET", "EARLY", "KNOWN", "BUZZING", "EVERYWHERE", "OTHER_KIND", "MEASURING"]) {
    for (const demand of ["BUYERS", "FEW", "ZERO", undefined]) {
      for (const weekPct of [null, -20, 0, 25]) cases.push({ hype: { level, demand, listings: level === "KNOWN" ? 5000 : 300, phrase: "moon lamp", line: 2000 }, weekPct });
    }
  }
  for (const c of cases) {
    const args = { hype: c.hype, market: marketLight(c.hype, { role: "sell" }), direction: directionLight(c.weekPct), weekPct: c.weekPct };
    const sell = sellDecision(args);
    const create = createDecision(args);
    assert.ok(sell.code, "every decision names its case");
    assert.deepEqual([create.tone, create.title, create.basis, create.line, create.code], [sell.tone, sell.title, sell.basis, sell.line, sell.code]);
    if (CREATE_NEXT[sell.code]) assert.equal(create.next, CREATE_NEXT[sell.code]);
    const full = oneAnswer({ hype: c.hype, weekPct: c.weekPct, role: "create" });
    assert.equal(full.title, sell.title);
    assert.ok(full.lights.every((l) => l.id !== "price" || (l.tone !== "good" && l.tone !== "warn")), "the price is a fact beside a creator's answer");
  }
  for (const t of Object.values(CREATE_NEXT)) assert.doesNotMatch(t, /(^|[\s(])(לא|אין|ללא)([\s,.)]|$)/, t);
  assert.equal(oneAnswer({ verdict: "LOOK", role: "create" }).title, "כדאי לבדוק לפני שמפרסמים");
  assert.equal(oneAnswer({ verdict: "STOP", role: "create" }), null);
});

test("wired: the developers' section, the agents' description, the owner's card, and no new function", () => {
  const page = readFileSync("src/components/discover/keys.jsx", "utf8");
  assert.ok(page.includes('id="developers"') && page.includes("API_V1.openapi") && page.includes("V1_ERRORS"));
  const llms = readFileSync("public/llms.txt", "utf8");
  assert.ok(llms.includes("/api/v1") && llms.includes("/developers/openapi.json"));
  assert.doesNotMatch(llms.split("## Data API")[1].split("## Usage")[0], /best|number one|the only/i);
  const admin = readFileSync("src/components/admin/AdminView.jsx", "utf8");
  assert.ok(admin.includes("<DataApiCard />"));
  assert.ok(readFileSync("src/components/admin/DataApiCard.jsx", "utf8").includes("mode=keys&op=control"));
  assert.ok(readFileSync("src/components/discover/magic.jsx", "utf8").includes('["create", "לסרטון"]'));
});

test("the server says which bundle it runs, and the guardian fails when that is not main's (14.12: seven hours of 404)", async () => {
  const id = readFileSync("edge/bundle/api.id", "utf8").trim();
  assert.match(id, /^[0-9a-f]{16}$/);
  const bundle = readFileSync("edge/bundle/api.mjs", "utf8");
  assert.ok(bundle.includes(`"${id}"`), "the committed bundle carries the committed id");
  assert.ok(!bundle.includes("@@LL_BUNDLE_ID@@"), "no placeholder is left in the bundle");
  // From the sources (tests, a Node host) the id is null: never a made-up value.
  assert.equal(aboutV1(API_ORIGIN).server.bundle, null);
  const guard = readFileSync("scripts/guard/repo-check.mjs", "utf8");
  assert.match(guard, /check\("server_serves_main", got === want/);
  assert.match(guard, /edge\/bundle\/api\.id/);
  const build = readFileSync("scripts/edge/build.mjs", "utf8");
  assert.ok(build.includes('writeFileSync("edge/bundle/api.id"'));
});
