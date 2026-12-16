// The antenna: a creator's own store link forwarded exactly as pasted, one anonymous count per person per day,
// never an open redirect; and the radar's MCP server for AI agents (four tools, honest answers, the key's limits).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { ANTENNA, addLink, addPress, badgeLine, clickSignal, codeFrom, itemOf, linkStats, targetOf } from "../src/lib/antenna/antenna.js";
import { createAntennaHandler, LINKS_KEY, clicksKey } from "../api/_utils/antennaHandler.mjs";
import { createMcpHandler, TOOLS } from "../api/_utils/mcpHandler.mjs";

const AFF = "https://s.click.aliexpress.com/e/_oCREATOR123";
const ITEM = "https://www.aliexpress.com/item/1005006861665924.html?aff_fcid=abc&aff_trace_key=creator&sk=_xyz";

test("only https store links, kept exactly as pasted", () => {
  assert.equal(targetOf(`  ${ITEM}  `), ITEM);
  assert.equal(targetOf(AFF), AFF);
  assert.equal(targetOf("https://amzn.to/3abcDEF"), "https://amzn.to/3abcDEF");
  for (const bad of ["http://www.aliexpress.com/item/1.html", "https://evil.example/x", "https://aliexpress.com.evil.example/x", "javascript:alert(1)", "https://user:pw@www.aliexpress.com/item/1.html", "https://www.aliexpress.com:8443/item/1.html", ""]) assert.equal(targetOf(bad), null, bad);
  assert.equal(itemOf(ITEM), "1005006861665924");
  assert.equal(itemOf(AFF), null);
});

test("codes, the link map's bound, presses once per person per day", () => {
  const code = codeFrom(new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8]));
  assert.match(code, /^[A-Za-z0-9]{8}$/);
  const r = addLink({}, code, { to: AFF, at: "2026-12-16T10:00:00Z" });
  assert.equal(r.added, true);
  assert.equal(addLink(r.store, code, { to: ITEM }).added, false);
  const v = "a".repeat(24);
  const p1 = addPress({}, { code, visitor: v });
  assert.equal(p1.counted, true);
  assert.equal(addPress(p1.day, { code, visitor: v }).counted, false);
  const p2 = addPress(p1.day, { code, visitor: "b".repeat(24) });
  assert.equal(p2.day.codes[code].n, 2);
  assert.deepEqual(linkStats(code, { "2026-12-16": p2.day }), { code, total: 2, days: [{ d: "2026-12-16", n: 2 }] });
  assert.equal(ANTENNA.keepDays, 30);
});

test("the buyer-click signal adds links of the same item and counts channels", () => {
  const links = { AAAAAAAA: { item: "1" }, BBBBBBBB: { item: "1" }, CCCCCCCC: { item: "2" }, DDDDDDDD: { item: null } };
  const days = { d1: { codes: { AAAAAAAA: { n: 3 }, BBBBBBBB: { n: 2 }, CCCCCCCC: { n: 1 }, DDDDDDDD: { n: 9 } } } };
  assert.deepEqual(clickSignal(links, days, { minPresses: 3 }), [{ item: "1", presses: 5, links: 2 }]);
});

test("the badge says what IS only", () => {
  assert.equal(badgeLine({ verdict: "LOWER", dayHe: "16.12" }), "🔎 נבדק בראדאר של LikeLink · מחיר מתחת למחיר הרגיל שהראדאר רשם · (16.12)");
  assert.equal(badgeLine({}), "🔎 נבדק בראדאר של LikeLink");
});

// An in-memory kv with versions, like kvReadVersioned / kvSwapVersioned.
function memoryKv() {
  const rows = new Map();
  let clock = 0;
  return {
    rows,
    read: async (k) => (rows.has(k) ? { ok: true, found: true, value: structuredClone(rows.get(k).value), version: rows.get(k).version } : { ok: true, found: false, value: null, version: null }),
    swap: async (k, value, version) => { const cur = rows.get(k); if ((cur?.version || null) !== (version || null)) return false; rows.set(k, { value: structuredClone(value), version: `v${++clock}` }); return true; },
  };
}
function fakeRes() {
  return { statusCode: 200, headers: {}, body: "", setHeader(k, v) { this.headers[k.toLowerCase()] = v; }, end(s) { this.body = s || ""; this.ended = true; } };
}
const UA = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15";

test("create → forward exactly → counted once a day → stats only with the token", async () => {
  const kv = memoryKv();
  let n = 0;
  const h = createAntennaHandler({ read: kv.read, swap: kv.swap, env: { AUTOPILOT_SECRET: "s" }, now: () => Date.parse("2026-12-16T10:00:00Z"), random: (k) => Uint8Array.from({ length: k }, () => (n++ * 7) % 251) });
  const res = fakeRes();
  await h({ method: "POST", url: "/api/store?mode=link&op=create", headers: { "x-forwarded-for": "1.2.3.4" }, body: { url: ITEM } }, res);
  const made = JSON.parse(res.body);
  assert.equal(res.statusCode, 201);
  assert.equal(made.to, ITEM);
  assert.equal(made.item, "1005006861665924");
  assert.match(made.short, /^https:\/\/likelink2\.vercel\.app\/k\/[A-Za-z0-9]{8}$/);
  assert.notEqual(kv.rows.get(LINKS_KEY).value.links[made.code].owner, made.token); // only its hash is stored

  for (const ua of [UA, UA, "TelegramBot (like TwitterBot)"]) {
    const go = fakeRes();
    await h({ method: "GET", url: `/api/store?mode=link&op=go&c=${made.code}`, headers: { "user-agent": ua, "x-forwarded-for": "5.6.7.8" } }, go);
    assert.equal(go.statusCode, 302);
    assert.equal(go.headers.location, ITEM); // byte for byte: the creator's own affiliate parameters
  }
  assert.equal(kv.rows.get(clicksKey("2026-12-16")).value.codes[made.code].n, 1); // the person once, the preview bot never

  const wrong = fakeRes();
  await h({ method: "GET", url: `/api/store?mode=link&op=stats&c=${made.code}&t=nope`, headers: {} }, wrong);
  assert.equal(wrong.statusCode, 404);
  const mine = fakeRes();
  await h({ method: "GET", url: `/api/store?mode=link&op=stats&c=${made.code}&t=${made.token}`, headers: {} }, mine);
  assert.equal(JSON.parse(mine.body).total, 1);

  const bad = fakeRes();
  await h({ method: "POST", url: "/api/store?mode=link&op=create", headers: { "x-forwarded-for": "1.2.3.4" }, body: { url: "https://evil.example/phish" } }, bad);
  assert.equal(bad.statusCode, 400);
  const unknown = fakeRes();
  await h({ method: "GET", url: "/api/store?mode=link&op=go&c=ZZZZZZZZ", headers: { "user-agent": UA } }, unknown);
  assert.equal(unknown.statusCode, 404);
});

async function mcp(h, body, headers = {}) {
  const res = fakeRes();
  await h({ method: "POST", url: "/api/store?mode=mcp", headers: { "x-forwarded-for": "9.9.9.9", ...headers }, body }, res);
  return { status: res.statusCode, json: res.body ? JSON.parse(res.body) : null };
}

test("MCP: initialize, tools/list, notifications, unknown tool", async () => {
  const h = createMcpHandler({ fetchImpl: async () => ({ ok: false }) });
  const init = await mcp(h, { jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "t", version: "1" } } });
  assert.equal(init.json.result.serverInfo.name, "likelink-radar");
  assert.equal(init.json.result.protocolVersion, "2025-06-18");
  assert.ok(init.json.result.capabilities.tools);
  const note = await mcp(h, { jsonrpc: "2.0", method: "notifications/initialized" });
  assert.equal(note.status, 202);
  const list = await mcp(h, { jsonrpc: "2.0", id: 2, method: "tools/list" });
  assert.deepEqual(list.json.result.tools.map((t) => t.name), ["get_open_market_products", "check_product_saturation", "verify_deal_authenticity", "get_buyer_click_signal"]);
  assert.equal(TOOLS.every((t) => t.inputSchema?.type === "object"), true);
  const unknown = await mcp(h, { jsonrpc: "2.0", id: 3, method: "tools/call", params: { name: "nope", arguments: {} } });
  assert.equal(unknown.json.error.code, -32602);
  const get = fakeRes();
  await h({ method: "GET", url: "/mcp", headers: {} }, get);
  assert.equal(get.statusCode, 405);
});

test("MCP tools answer only what is measured", async () => {
  const h = createMcpHandler({
    fetchImpl: async (u) => (String(u).endsWith("/24.json") ? { ok: true, json: async () => ({ "1005006861665924": [["2026-12-01", 30], ["2026-12-03", 30], ["2026-12-05", 30], ["2026-12-07", 30], ["2026-12-15", 25]] }) } : { ok: false }),
    keysCheck: async (q, key) => ({ status: 200, body: { ok: true, query: q, market: "OPEN", key: key.slice(0, 4) } }),
  });
  const call = (name, args, headers) => mcp(h, { jsonrpc: "2.0", id: 9, method: "tools/call", params: { name, arguments: args } }, headers);
  const open = await call("get_open_market_products", {});
  assert.equal(open.json.result.structuredContent.status, "TRIAL");
  const noKey = await call("check_product_saturation", { query: "cat shrimp toy" });
  assert.equal(noKey.json.result.isError, true);
  assert.equal(noKey.json.result.structuredContent.error, "key_required");
  const withKey = await call("check_product_saturation", { query: "cat shrimp toy" }, { authorization: `Bearer llf_${"x".repeat(40)}` });
  assert.equal(withKey.json.result.structuredContent.market, "OPEN");
  const deal = await call("verify_deal_authenticity", { item: "https://www.aliexpress.com/item/1005006861665924.html" });
  assert.equal(deal.json.result.structuredContent.item, "1005006861665924");
  assert.ok(["REAL_LOW", "LOWER"].includes(deal.json.result.structuredContent.state));
  const sig = await call("get_buyer_click_signal", {});
  assert.equal(sig.json.result.isError, true); // no store wired in this test: said as unavailable, never zero
});

test("wired: the store dispatches both modes, the public addresses reach them, the page offers the smart link", () => {
  const store = readFileSync(new URL("../api/store.mjs", import.meta.url), "utf8");
  assert.match(store, /mode'\) === 'link'[\s\S]*antennaHandler/);
  assert.match(store, /mode'\) === 'mcp'[\s\S]*mcpHandler/);
  const v = JSON.parse(readFileSync(new URL("../vercel.json", import.meta.url), "utf8"));
  const rw = (src) => v.rewrites.find((r) => r.source === src)?.destination || "";
  assert.match(rw("/k/:code"), /mode=link&op=go&c=:code$/);
  assert.match(rw("/mcp"), /mode=mcp$/);
  const redirects = readFileSync(new URL("../public/_redirects", import.meta.url), "utf8");
  assert.match(redirects, /^\/k\/\*\s+\S+mode=link&op=go&c=:splat\s+200$/m);
  assert.match(redirects, /^\/mcp\s+\S+mode=mcp\s+200$/m);
  assert.match(readFileSync(new URL("../src/components/discover/magic.jsx", import.meta.url), "utf8"), /<SmartLink /);
});
