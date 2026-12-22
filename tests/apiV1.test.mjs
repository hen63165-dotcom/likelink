// 📘 The data API v1, the developers' section, the agents' description and the owner's control view (14.12).
// What must hold: v1 adds addresses, never a measurement; the OpenAPI file in the repository is exactly what the
// code describes; the description is open while the control view answers only the owner or the machine; a missing
// record is said as missing; the creator's answer is the seller's decision with its own next step.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { API_ORIGIN, API_V1, V1_ERRORS, V1_PATHS, aboutV1, cleanHunterStatus, controlView, openApiDoc } from "../src/lib/keys/apiV1.js";
import { FREE_KEY } from "../src/lib/keys/freeKey.js";
import { HUNTER_STATUS_KEY, KEYS_KEY, MEMORY_INDEX_KEY, MIRROR_STATUS_KEY, USAGE_KEY, createKeysHandler } from "../api/_utils/keysHandler.mjs";
import { CREATE_NEXT, createAngle, createDecision, oneAnswer, sellDecision, marketLight, directionLight } from "../src/lib/growth/oneAnswer.js";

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
  return { kv, call, handler };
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
  // Changed 14.12 (late): the ten commercial addresses joined (tests/apiCommercial.test.mjs); the first four stay.
  assert.deepEqual(res.body.endpoints.map((e) => e.id).filter((id) => ["check", "passport", "answer", "forecasts"].includes(id)), ["check", "passport", "answer", "forecasts"]);
  // Changed 14.12 (night): setting a webhook (alerts_set) and a partner's report (feedback) joined: 16.
  // Changed 15.12: /profit joined (the caller's own costs on the recorded price): 17.
  // Changed 15.12 (later): /lifecycle joined (the listing's stage from its own record; tests/apiBuildRest.test.mjs): 18.
  // Changed 22.12: /gap joined (searched abroad, still quiet in one country; tests/apiGap.test.mjs): 19.
  assert.equal(res.body.endpoints.length, 19);
  assert.ok(res.body.openapi.endsWith(API_V1.openapi));
  // Changed 14.12 (night): the server adds the availability an outside probe counted (tests/apiBuildRest.test.mjs);
  // everything else is the pure description, unchanged.
  const { availability, ...described } = res.body;
  assert.deepEqual(aboutV1(API_ORIGIN), described);
  assert.equal(availability.status, "NOT_MEASURED");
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
  // 14.12: the view gained the hunter's last report and the second home's copies; with neither reported yet it
  // says so (a missing record is never green).
  // Changed 14.12 (evening): the backups answer four things apart, so with nothing reported the view also says
  // nothing else about them (one line, not a guess).
  assert.deepEqual(full.attention.map((x) => x.split(":")[0]), ["hunter_not_reported", "backups_not_reported"]);
  assert.deepEqual([full.backups.report.state, full.backups.completeness.state, full.backups.restore.full.state], ["NOT_REPORTED", "UNKNOWN", "NOT_PROVEN"]);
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
    // 14.12 (an outside audit: the two answers read the same): the decision is still the seller's, word for word
    // in tone, title, basis and case; the creator's LINE now carries its own content angle from the same search
    // signs, and leaves the seller's price-and-differentiation sentence to the seller.
    assert.deepEqual([create.tone, create.title, create.basis, create.code], [sell.tone, sell.title, sell.basis, sell.code]);
    if (CREATE_NEXT[sell.code]) {
      assert.equal(create.angle, createAngle(c.hype));
      if (create.angle) { assert.ok(create.line.endsWith(create.angle)); assert.notEqual(create.line, sell.line); } else assert.equal(create.line, sell.line.replace(", ולכן כדאי לבדוק מחיר ובידול מול התוצאות הראשונות.", "."));
      assert.doesNotMatch(create.line, /מחיר ובידול/);
      assert.doesNotMatch(create.line, /(^|[\s(])(לא|אין|ללא)([\s,.)]|$)/);
    } else assert.equal(create.line, sell.line);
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
  // Changed 15.12: the build writes the id beside the bundle in its output folder (edge/bundle unless EDGE_OUT_DIR names a
  // temporary one for tests/edgeBundleCurrent.test.mjs); the default folder is still edge/bundle.
  assert.ok(build.includes('writeFileSync(`${dir}/api.id`'));
  assert.ok(build.includes('process.env.EDGE_OUT_DIR || "edge/bundle"'));
});

// 14.12: the control view's four areas (register R-10). The hunter's run reports its eight statuses through a
// machine-only door; the second home's summary comes from the database's own tick. Words and counts only.
test("the hunter reports its statuses through a machine-only door, cleaned; the control view shows four areas and no single score", async () => {
  const h = harness();
  const body = { day: "2026-12-14", statuses: { TECHNICAL_STATUS: "COMPLETE", FORECAST_SHEET_STATUS: "COMPLETE", ORDERS_COVERAGE: "PARTIAL", WORLD_COVERAGE: "COMPLETE", SOURCE_HEALTH: "COMPLETE", SIGNATURE_STATUS: "HASH_CREATED", DATA_COMPLETENESS: "PARTIAL", BUSINESS_STATUS: "PARTIAL" }, sheet: true, ordersDue: 1, worldDue: 0, birthsDue: 0, box: { asked: 966, answered: 966 }, run: "49275476747", event: "workflow_dispatch", name: "a product name that must never be kept" };
  const post = async (b, auth) => { const req = { method: "POST", url: "/api/store?mode=keys&op=hunter-status", headers: auth ? { authorization: `Bearer ${auth}` } : {}, body: b }; const res = { code: 200, headers: {}, body: null, status(c) { this.code = c; return this; }, setHeader() {}, json(o) { this.body = o; }, end() {} }; await h.handler(req, res); return res; };
  assert.equal((await post(body)).code, 404);
  assert.equal((await post(body, "admin-token")).code, 404, "the admin token reads the view; only the machine writes the status");
  assert.equal((await post({ ...body, statuses: { ...body.statuses, BUSINESS_STATUS: "all good!" } }, "machine-secret-1234567890")).code, 400);
  assert.equal((await post({ ...body, day: "today" }, "machine-secret-1234567890")).code, 400);
  const ok = await post(body, "machine-secret-1234567890");
  assert.deepEqual([ok.code, ok.body.business], [200, "PARTIAL"]);
  assert.doesNotMatch(JSON.stringify(h.kv.get(HUNTER_STATUS_KEY)), /product name/);
  // Changed 14.12 (evening): the summary is the report function's (v 2): the source's listings with every promised
  // file, what the second home holds, the drills. The old shape (a list of copies and a failure count) could say
  // "fresh, zero failures" with files missing, so it is no longer read at all.
  const D = (n) => `sha256:${String(n).padStart(64, "0")}`;
  const A = (name, n, copied = true) => ({ name, digest: D(n), size: 100 + n, updated: new Date(NOW - 30 * 3_600_000).toISOString(), copy: copied ? { ok: true, at: new Date(NOW - 3_600_000).toISOString() } : null, call: null });
  const listings = [{ tag: "product-memory", state: "OK", assets: [A("index.enc", 1), A("2026-12.enc", 2)] }, { tag: "radar", state: "OK", assets: [A("state.enc", 3)] }, { tag: "radar-v2", state: "OK", assets: [A("state-v2.enc", 4)] }, { tag: "radar-v3", state: "OK", assets: [A("hunter.enc", 5)] }];
  h.kv.set(MIRROR_STATUS_KEY, { v: 2, at: new Date(NOW - 20 * 60_000).toISOString(), askedAt: new Date(NOW - 35 * 60_000).toISOString(), failed24h: 0, listings, drills: [], have: [{ tag: "product-memory", name: "2026-12.enc", digest: D(2), at: new Date(NOW - 3_600_000).toISOString(), size: 2765076 }] });
  const v = (await h.call({ op: "control", auth: "admin-token" })).body;
  assert.deepEqual([v.hunter.state, v.hunter.statuses.BUSINESS_STATUS, v.hunter.ordersDue, v.hunter.run], ["REPORTED", "PARTIAL", 1, "49275476747"]);
  assert.deepEqual([v.backups.report.state, v.backups.source.state, v.backups.completeness.state, v.backups.completeness.expected, v.backups.copies.files[0].ageHours], ["FRESH", "READ", "COMPLETE", 5, 1]);
  // A complete set is not a proven restore: the view says so until the drill reports.
  assert.deepEqual([v.backups.restore.full.state, v.attention.filter((a) => a.startsWith("restore_")).length], ["NOT_PROVEN", 1]);
  // The restore drill's report: the machine only; then the view says PROVEN for those files.
  const rpost = async (b, auth) => { const req = { method: "POST", url: "/api/store?mode=keys&op=restore-status", headers: auth ? { authorization: `Bearer ${auth}` } : {}, body: b }; const res = { code: 200, headers: {}, body: null, status(c) { this.code = c; return this; }, setHeader() {}, json(o) { this.body = o; }, end() {} }; await h.handler(req, res); return res; };
  const rfiles = listings.flatMap((l) => l.assets.map((a) => ({ tag: l.tag, name: a.name, digest: a.digest.slice(7), bytesEqualSource: true, opened: true, checked: true })));
  assert.equal((await rpost({ files: rfiles }, "admin-token")).code, 404);
  assert.equal((await rpost({ files: [{ tag: "x", name: "../etc", digest: "zz" }] }, "machine-secret-1234567890")).code, 400);
  assert.equal((await rpost({ run: "123456789", files: rfiles }, "machine-secret-1234567890")).code, 200);
  assert.equal((await h.call({ op: "control", auth: "admin-token" })).body.backups.restore.full.state, "PROVEN");
  assert.equal(v.versions.api, "v1");
  assert.ok(!("score" in v) && !("health" in v), "four areas, no single score");
  // PARTIAL is said as it is and is not an alarm; a morning that did not complete is.
  assert.ok(!v.attention.some((a) => a.startsWith("hunter_")));
  assert.ok(controlView({ hunter: { ...h.kv.get(HUNTER_STATUS_KEY), statuses: { ...body.statuses, BUSINESS_STATUS: "BLOCKED" } }, now: NOW }).attention.some((a) => a.startsWith("hunter_blocked")));
  assert.ok(controlView({ hunter: { ...h.kv.get(HUNTER_STATUS_KEY), reportedAt: new Date(NOW - 40 * 3_600_000).toISOString() }, now: NOW }).attention.some((a) => a.startsWith("hunter_stale")));
  assert.ok(controlView({ mirror: { v: 2, at: new Date(NOW - 5 * 3_600_000).toISOString(), listings: [] }, now: NOW }).attention.some((a) => a.startsWith("backups_stale")));
  assert.equal(cleanHunterStatus(null), null);
  const wf = readFileSync(".github/workflows/radar-v3.yml", "utf8");
  assert.match(wf, /- name: Report the result to the owner's control view\n        if: \$\{\{ always\(\) && github\.ref == 'refs\/heads\/main' .*\n        continue-on-error: true/);
});
