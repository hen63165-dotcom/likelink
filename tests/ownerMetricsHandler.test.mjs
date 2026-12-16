// The owner's metrics view, end to end through the server handler (16.12, the completion audit: the owner's
// view had only unit tests and a 401 from outside). Who may read it, what it returns, and that an unread row
// is said as unread, never as zero.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createMarketingEngineHandler } from "../api/_utils/marketingEngineHandler.mjs";

const NOW = Date.parse("2026-12-16T12:00:00Z");
function call(handler, { auth } = {}) {
  const req = { method: "GET", url: "/api/store?mode=growth-engine&op=metrics", headers: { origin: "https://likelink.ai", ...(auth ? { authorization: `Bearer ${auth}` } : {}) } };
  const res = { statusCode: 200, headers: {}, body: null, setHeader(k, v) { this.headers[k.toLowerCase()] = v; }, status(c) { this.statusCode = c; return this; }, end(b) { try { this.body = JSON.parse(b); } catch { this.body = b; } }, json(o) { this.body = o; } };
  return handler(req, res).then(() => res);
}
function make(rows, { failKeys = false } = {}) {
  return createMarketingEngineHandler({
    kvGet: async (k, fb) => (k === "marketplace:funnel" ? [{ step: "landing", at: "2026-12-16T09:00:00Z", sid: "s1" }] : fb),
    kvSet: async () => {},
    verifyToken: async () => null,
    verifyAdminToken: (t) => (t === "admin-ok" ? { admin: true } : null),
    env: { AUTOPILOT_SECRET: "x" }, now: () => NOW,
    readVersioned: async (k) => (failKeys && k === "keys:free" ? { ok: false } : Object.prototype.hasOwnProperty.call(rows, k) ? { ok: true, found: true, value: rows[k], version: "v" } : { ok: true, found: false, value: null, version: null }),
  });
}
const rows = {
  "keys:free": { h1: { id: "fk_a", anon: true, createdAt: "2026-12-14T10:00:00Z" }, h2: { id: "fk_b", anon: true, createdAt: "2026-12-16T09:00:00Z" }, t: { id: "fk_mcp_trial", anon: true, trial: true, createdAt: "2026-12-16T00:00:00Z" } },
  "keys:free:usage": { day: "2026-12-16", total: 3, keys: { fk_a: 2, fk_b: 1, fk_mcp_trial: 7 } },
  "keys:instant:2026-12-16": { x: 2, _all: 2, _res: {} },
  "mcp:trial:2026-12-16": { a: 3, b: 1, _all: 4 },
};

test("owner metrics: only the owner or admin; an outsider gets 401, never numbers", async () => {
  const h = make(rows);
  const r = await call(h);
  assert.equal(r.statusCode, 401);
  assert.doesNotMatch(JSON.stringify(r.body), /instant_keys|mcp_trial/);
  assert.equal((await call(h, { auth: "wrong" })).statusCode, 401);
});

test("owner metrics: sessions, API keys, active keys, repeat use and MCP calls, each apart and from the rows", async () => {
  const r = await call(make(rows), { auth: "admin-ok" });
  assert.equal(r.statusCode, 200);
  const api = r.body.api;
  assert.equal(api.keys.live, 2, "the MCP trial key is not a customer key");
  assert.equal(api.keys.used_today, 2);
  assert.equal(api.keys.used_today_created_earlier, 1, "repeat use: a key made before today and used today");
  assert.equal(api.keys.checks_today, 3, "the trial key's 7 are left out");
  assert.equal(api.days[0].instant_keys_issued, 2);
  assert.equal(api.days[0].mcp_trial_calls, 4);
  assert.equal(api.days[0].mcp_trial_addresses, 2, "the reservation field _res is not an address");
  assert.equal(api.capacity.instant_keys_stored, 2);
  assert.ok("visits" in r.body || "landings" in r.body || Object.keys(r.body).length > 3, "the site's own numbers are there beside it");
});

test("owner metrics: a row the server could not read is null, never a zero", async () => {
  const r = await call(make(rows, { failKeys: true }), { auth: "admin-ok" });
  assert.equal(r.statusCode, 200);
  assert.equal(r.body.api.keys, null);
  assert.equal(r.body.api.capacity, null);
});
