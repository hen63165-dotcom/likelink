// The antenna: a creator's own store link forwarded exactly as pasted, one anonymous count per person per day,
// never an open redirect; and the radar's MCP server for AI agents (three tools, honest answers, three free calls a day, then a key).
import { addCheck, checksIn24h } from "../src/lib/antenna/signals.js";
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
  assert.match(made.short, /^https:\/\/likelink\.ai\/k\/[A-Za-z0-9]{8}$/); // 16.12: short links on the main address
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

// 16.12, the owner's MCP spec replaced the four v1 tools (get_open_market_products, get_buyer_click_signal …)
// with exactly three named tools and a free-trial gate; these two tests were rewritten for that contract.
test("MCP: initialize, exactly the three tools, notifications, unknown tool", async () => {
  const h = createMcpHandler({ fetchImpl: async () => ({ ok: false }) });
  const init = await mcp(h, { jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "t", version: "1" } } });
  assert.equal(init.json.result.serverInfo.name, "likelink-radar");
  assert.equal(init.json.result.protocolVersion, "2025-06-18");
  assert.ok(init.json.result.capabilities.tools);
  const note = await mcp(h, { jsonrpc: "2.0", method: "notifications/initialized" });
  assert.equal(note.status, 202);
  const list = await mcp(h, { jsonrpc: "2.0", id: 2, method: "tools/list" });
  assert.deepEqual(list.json.result.tools.map((t) => t.name), ["get_daily_open_market_products", "check_product_saturation", "verify_deal_authenticity"]);
  assert.equal(TOOLS.every((t) => t.inputSchema?.type === "object" && t.description.length > 40), true);
  const unknown = await mcp(h, { jsonrpc: "2.0", id: 3, method: "tools/call", params: { name: "nope", arguments: {} } });
  assert.equal(unknown.json.error.code, -32602);
  const get = fakeRes();
  // 16.12: a plain GET now gets what the address is (tests/likelinkAi.test.mjs); a stream request still gets 405.
  await h({ method: "GET", url: "/mcp", headers: { accept: "text/event-stream" } }, get);
  assert.equal(get.statusCode, 405);
});

const OPEN_FILE = { v: 1, d: "2026-12-16", read: 60, saturated: 44, buzz: 2, open: [{ id: "1005009000000001", title: "שעון קיר", niche: "home", weekPct: 31, orders: 420, listings: 310, price: 20, link: "https://s.click.aliexpress.com/e/_abc", image: "https://ae-pic-a1.aliexpress-media.com/kf/S1.jpg" }], outcomes: [] };
function feeds(u) {
  const s = String(u);
  if (s.endsWith("open-list.json")) return { ok: true, json: async () => OPEN_FILE };
  if (s.endsWith("/24.json")) return { ok: true, json: async () => ({ "1005006861665924": [["2026-12-01", 30], ["2026-12-03", 30], ["2026-12-05", 30], ["2026-12-07", 30], ["2026-12-15", 25]] }) };
  return { ok: false };
}

test("MCP tools answer only what is measured; the trial gate stops the 4th call without a key", async () => {
  const kv = memoryKv();
  let store = 0;
  const h = createMcpHandler({
    fetchImpl: async (u) => feeds(u), read: kv.read, swap: kv.swap, env: { AUTOPILOT_SECRET: "s", __trialKey: `llf_${"t".repeat(40)}` },
    now: () => Date.parse("2026-12-16T10:00:00Z"),
    keysCheck: async (q) => { store++; return { status: 200, body: { ok: true, query: q, market: "OPEN", listings: 310 } }; },
    keyIdOf: async (raw) => (raw === `llf_${"k".repeat(40)}` ? "fk_1" : null),
  });
  const call = (name, args, headers) => mcp(h, { jsonrpc: "2.0", id: 9, method: "tools/call", params: { name, arguments: args } }, headers);
  const open = await call("get_daily_open_market_products", {});
  assert.equal(open.json.result.structuredContent.status, "OK");
  assert.equal(open.json.result.structuredContent.products[0].item_id, "1005009000000001");
  assert.match(open.json.result.structuredContent.note, /none were added to fill a quota/);
  // 16.12, the owner: without a key only the cache answers; nothing cached yet → no live store read.
  const sat = await call("check_product_saturation", { query: "cat shrimp toy" });
  assert.equal(sat.json.result.structuredContent.status, "NOT_IN_CACHE");
  assert.equal(store, 0);
  const deal = await call("verify_deal_authenticity", { item: "https://www.aliexpress.com/item/1005006861665924.html" });
  assert.ok(["REAL_LOW", "LOWER"].includes(deal.json.result.structuredContent.state));
  const fourth = await call("check_product_saturation", { query: "cat shrimp toy" });
  assert.equal(fourth.json.result.isError, true);
  assert.match(fourth.json.result.content[0].text, /Free trial limit \(3\/day\) reached\. Get an instant free API key \(50 requests\/day\) at https:\/\/likelink\.ai\/api-keys/);
  // A key of one's own: through Authorization or X-API-Key, and the 12-hour cache asks the store once.
  const keyed = await call("check_product_saturation", { query: "cat shrimp toy" }, { "x-api-key": `llf_${"k".repeat(40)}` });
  assert.equal(keyed.json.result.structuredContent.saturation, "Open");
  assert.equal(keyed.json.result.structuredContent.radar_agent_checks_24h, 1);
  const again = await call("check_product_saturation", { query: "cat shrimp toy" }, { authorization: `Bearer llf_${"k".repeat(40)}` });
  assert.equal(again.json.result.structuredContent.cached, true); // the 12-hour cache asked the store once
  assert.equal(store, 1);
  const bad = await call("check_product_saturation", { query: "x" }, { authorization: `Bearer llf_${"z".repeat(40)}` });
  assert.equal(bad.json.result.structuredContent.error, "invalid_key");
  // An item with no record starts its tracking and says so.
  const fresh = await call("verify_deal_authenticity", { item: "1005001111111111" }, { authorization: `Bearer llf_${"k".repeat(40)}` });
  assert.equal(fresh.json.result.structuredContent.state, "UNTRACKED");
  assert.equal(fresh.json.result.structuredContent.tracking_started, true);
  assert.equal(kv.rows.get("antenna:track").value[0].id, "1005001111111111");
});

test("signals: anonymous counts by source, bounded, read over 24 hours", () => {
  const t = Date.parse("2026-12-16T10:00:00Z");
  const id = "1005006861665924";
  let day = addCheck(null, { key: id, at: t - 3_600_000, source: "web_seller" });
  day = addCheck(day, { key: id, at: t, source: "mcp_agent" });
  assert.equal(addCheck(day, { key: id, at: t, source: "someone_else" }), null); // only the two named sources
  assert.equal(addCheck(day, { key: "1.2.3.4", at: t }), null); // an address is never a key
  assert.equal(checksIn24h([day], id, t), 2);
  assert.equal(checksIn24h([day], id, t + 86_400_000 - 1), 1);
  assert.deepEqual(day.items[id].s, { web_seller: 1, mcp_agent: 1 });
  assert.doesNotMatch(JSON.stringify(day), /\d+\.\d+\.\d+\.\d+/); // no address of any kind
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

test("the circuit breaker: past the day's cap every free call is a cheap 429, nothing read from the store", async () => {
  const kv = memoryKv();
  const day = "2026-12-16";
  await kv.swap(`mcp:trial:${day}`, { _all: 1000 }, null);
  let store = 0;
  const h = createMcpHandler({ fetchImpl: async () => ({ ok: false }), read: kv.read, swap: kv.swap, env: { AUTOPILOT_SECRET: "s" },
    now: () => Date.parse("2026-12-16T10:00:00Z"), keysCheck: async () => { store++; return { status: 200, body: { ok: true } }; } });
  const r = await mcp(h, { jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "get_daily_open_market_products", arguments: {} } }, { "x-forwarded-for": "7.7.7.7" });
  assert.equal(r.status, 429);
  assert.equal(r.json.error.code, -32029);
  assert.equal(store, 0);
  assert.equal(kv.rows.get(`mcp:trial:${day}`).value._all, 1000, "nothing written past the cap");
});

test("English only: no Hebrew string reaches an agent", async () => {
  const { englishOnly } = await import("../api/_utils/mcpHandler.mjs");
  assert.deepEqual(englishOnly({ a: "ok", b: "המחיר הרגיל", c: ["x", "שלום"], d: { e: 1 } }), { a: "ok", c: ["x"], d: { e: 1 } });
});

test("MCP fails closed when the usage records cannot be read: nothing answered, nothing counted", async () => {
  let store = 0;
  const h = createMcpHandler({ fetchImpl: async () => ({ ok: false }), read: async () => ({ ok: false }), swap: async () => true, env: { AUTOPILOT_SECRET: "s" },
    now: () => Date.parse("2026-12-16T10:00:00Z"), keyIdOf: async () => "fk_a", keysCheck: async () => { store++; return { status: 200, body: { ok: true } }; } });
  for (const headers of [{ "x-forwarded-for": "7.7.7.8" }, { "x-forwarded-for": "7.7.7.8", authorization: `Bearer llf_${"k".repeat(40)}` }]) {
    const r = await mcp(h, { jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "check_product_saturation", arguments: { query: "moon lamp" } } }, headers);
    assert.match(JSON.stringify(r.json), /storage_unavailable/);
  }
  assert.equal(store, 0, "the store was never asked");
});

test("MCP daily tool hides non-products from stale feeds and keeps offer unknowns distinct from zero", async () => {
  const base = OPEN_FILE.open[0];
  const raw = { ...OPEN_FILE, read: 2, saturated: 0, buzz: 0, open: [
    { ...base, id: "1005013802194769", title: "Freight link Don't place an order casually thanks", titleHe: "שירות משלוחים אנא אל תבצעו הזמנה באופן שרירותי תודה", cost: 349.7, sale: 874.9, margin: 525.2 },
    { ...base, title: "Wall clock free shipping", orders: 0, listings: null, cost: null, sale: null, margin: null, markup: null },
  ] };
  const kv = memoryKv();
  const h = createMcpHandler({ read: kv.read, swap: kv.swap, fetchImpl: async () => ({ ok: true, json: async () => raw }) });
  const msg = { jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "get_daily_open_market_products", arguments: {} } };
  const output = (await mcp(h,msg)).json.result.structuredContent;
  assert.equal(output.status,"OK");
  assert.equal(output.count,1);
  assert.equal(output.products[0].title,"Wall clock free shipping");
  assert.equal(output.products[0].orders_30d,0);
  for (const key of ["similar_listings","cost_ils","suggested_sale_ils","gross_margin_before_ads_and_shipping_ils","markup"]) assert.equal(output.products[0][key],null,key);
  assert.equal(output.morning_scan.excluded_non_products,1);
  assert.match(output.note,/freight\/payment listing/);
  raw.open = raw.open.slice(0,1);
  const empty = (await mcp(h,msg)).json.result.structuredContent;
  assert.equal(empty.count,0);
  assert.deepEqual(empty.products,[]);
  assert.equal(empty.morning_scan.excluded_non_products,1);
  assert.match(empty.note,/0 eligible product/);
});
