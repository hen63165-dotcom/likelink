// 🔌 /mcp → /api/store?mode=mcp — the radar as an MCP server (Model Context Protocol, Streamable HTTP, JSON answers).
// AI agents (Claude, ChatGPT, Cursor, n8n…) connect to it and call four tools:
//   get_open_market_products  — the morning's open list, once it is published (until then: says it is in trial)
//   check_product_saturation  — the radar's own market reading for a product name or link (needs the free key)
//   verify_deal_authenticity  — the price against the radar's own sealed daily price record
//   get_buyer_click_signal    — anonymous buyer presses on creators' smart links (the antenna), per item
// Only what is measured is answered; a part that cannot be answered says why. The store is asked only through the
// free key's own limits (keysHandler), so an agent can never spend the radar's store quota.
// Dispatched from api/store.mjs (12-function limit).
import { clientIp, createRateLimiter } from "./botGuard.mjs";
import { readBody } from "./readBody.mjs";
import { clickSignal, itemOf } from "../../src/lib/antenna/antenna.js";
import { OPEN_LIST_URL, cleanOpenList } from "../../src/lib/growth/openListView.js";
import { PRICES_HOME, dealVerdict, priceShard } from "../../src/lib/growth/realDeal.js";
import { israelDay } from "../../src/lib/growth/clickLedger.js";

export const MCP_VERSION = "2025-06-18";
export const SERVER = Object.freeze({ name: "likelink-radar", title: "LikeLink Radar: saturation, fake-deal and open-market checks", version: "1.0.0" });
const SITE = "https://likelink2.vercel.app";

export const TOOLS = Object.freeze([
  {
    name: "get_open_market_products",
    title: "Open-market products this morning",
    description: "Products on AliExpress whose orders are rising fastest this morning and whose market is still open (under 2,000 similar listings and no TikTok/viral/Amazon buzz in Google's suggestions), by niche, with a gross margin at a stated markup before ads and shipping. Read from the radar's morning run; nothing is fetched live. Also returns what happened a week later to earlier lists, losses included.",
    inputSchema: { type: "object", properties: { niche: { type: "string", description: "Optional: home, gadgets, kids, style or more." } }, additionalProperties: false },
  },
  {
    name: "check_product_saturation",
    title: "Is this product's market saturated?",
    description: "Measures one product (an English product name, or an AliExpress/Amazon/Temu/Shein link) the radar's own way, right now: similar listings across AliExpress and buzz words in Google's US suggestions. Answers OPEN, BUZZ, SATURATED or UNMEASURED with the numbers. Needs the free LikeLink key as a Bearer token (get one at https://likelink2.vercel.app/keys).",
    inputSchema: { type: "object", properties: { query: { type: "string", description: "A product name or a store link." } }, required: ["query"], additionalProperties: false },
  },
  {
    name: "verify_deal_authenticity",
    title: "Is this discount real?",
    description: "Compares an AliExpress item's price with the radar's own daily price record (sealed and published every morning). Answers REAL_LOW, LOWER, SAME, HIGHER, RAISED (a 'sale' that undoes a raise the radar saw), DROPPED, SHORT (too little history) or UNTRACKED, with the recorded prices and dates.",
    inputSchema: { type: "object", properties: { item: { type: "string", description: "An AliExpress item number or item link." }, price: { type: "number", description: "Optional: today's price in ILS, to judge instead of the last recorded one." } }, required: ["item"], additionalProperties: false },
  },
  {
    name: "get_buyer_click_signal",
    title: "Where are buyers pressing right now?",
    description: "Anonymous presses by real buyers on creators' LikeLink smart links in the last 7 days (each person once a day per link; bots and link previews never counted), per AliExpress item, with how many different links carried them. First-party data: it exists only on LikeLink's server. Items under 3 presses are left out.",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
  },
]);

const rpc = (id, result) => ({ jsonrpc: "2.0", id, result });
const rpcError = (id, code, message) => ({ jsonrpc: "2.0", id: id ?? null, error: { code, message } });
const toolResult = (data, isError = false) => ({ content: [{ type: "text", text: JSON.stringify(data) }], structuredContent: data, ...(isError ? { isError: true } : {}) });

export function createMcpHandler({ fetchImpl = globalThis.fetch, keysCheck = null, read = null, now = () => Date.now(), resolveItem = null, limiter = createRateLimiter({ windowMs: 60_000, max: 30 }) } = {}) {
  async function openList(args) {
    const r = await fetchImpl(OPEN_LIST_URL, { headers: { accept: "application/json" } }).catch(() => null);
    const list = r?.ok ? cleanOpenList(await r.json().catch(() => null)) : null;
    if (!list) return { status: "TRIAL", note: "The morning open list is in its trial and published only after the owner's review. Use check_product_saturation meanwhile.", site: `${SITE}/magic` };
    const products = list.open.filter((o) => !args?.niche || o.niche === args.niche).map((o) => ({
      item: o.id, title: o.title, niche: o.niche, weekly_order_growth_pct: o.weekPct, orders_30d: o.orders, similar_listings: o.listings,
      price_ils: o.cost, suggested_sale_ils: o.sale, gross_margin_before_ads_and_shipping_ils: o.margin, markup: o.markup,
      buy_link: o.link, disclosure: "affiliate link", check: `${SITE}/magic?u=${encodeURIComponent(`https://www.aliexpress.com/item/${o.id}.html`)}`,
    }));
    return { status: "OK", day: list.d, read: list.read, saturated: list.saturated, buzz: list.buzz, products, last_week: list.outcomes.map((x) => ({ list_day: x.d, read: x.read, grew_25pct_or_more: x.grew })) };
  }

  async function saturation(args, auth) {
    const q = String(args?.query || "").trim().slice(0, 300);
    if (!q) return { error: "query_required" };
    if (!auth) return { error: "key_required", message: "Pass the free LikeLink key as 'Authorization: Bearer llf_…'. Get one at https://likelink2.vercel.app/keys (50 checks a day)." };
    if (!keysCheck) return { error: "unavailable" };
    const { status, body } = await keysCheck(q, auth);
    return status === 200 ? body : { error: body?.error || `status_${status}`, message: body?.message || null };
  }

  async function deal(args) {
    let id = /^\d{9,20}$/.test(String(args?.item || "")) ? String(args.item) : itemOf(args?.item);
    if (!id && resolveItem && /^https:\/\//.test(String(args?.item || ""))) id = await resolveItem(String(args.item)).catch(() => null);
    if (!id) return { error: "item_required", message: "An AliExpress item number or item link." };
    const shard = await fetchImpl(`${PRICES_HOME}/${priceShard(id)}.json`).then((r) => (r.ok ? r.json() : {})).catch(() => null);
    if (!shard) return { item: id, state: "UNMEASURED", message: "The price record could not be read now." };
    const series = Array.isArray(shard[id]) ? shard[id] : [];
    const price = Number(args?.price);
    const v = dealVerdict(series, { price: Number.isFinite(price) && price > 0 ? price : null });
    return { item: id, ...v, record: series.slice(-30).map(([d, p]) => ({ day: d, price_ils: p })), source: `${PRICES_HOME}/${priceShard(id)}.json` };
  }

  async function signal() {
    if (!read) return { error: "unavailable" };
    const links = (await read("antenna:links").catch(() => null))?.value?.links || {};
    const days = {};
    const t = now();
    for (let i = 0; i < 7; i++) { const d = israelDay(t - i * 86_400_000); const r = await read(`antenna:clicks:${d}`).catch(() => null); if (r?.ok && r.value) days[d] = r.value; }
    const items = clickSignal(links, days, { minPresses: 3 });
    return { since: israelDay(t - 6 * 86_400_000), links: Object.keys(links).length, items: items.slice(0, 50), note: items.length ? null : "The signal is new: too few presses yet to show an item." };
  }

  async function call(name, args, auth) {
    if (name === "get_open_market_products") return toolResult(await openList(args));
    if (name === "check_product_saturation") { const r = await saturation(args, auth); return toolResult(r, Boolean(r.error)); }
    if (name === "verify_deal_authenticity") { const r = await deal(args); return toolResult(r, Boolean(r.error)); }
    if (name === "get_buyer_click_signal") { const r = await signal(); return toolResult(r, Boolean(r.error)); }
    return null;
  }

  async function one(msg, auth) {
    if (!msg || msg.jsonrpc !== "2.0" || typeof msg.method !== "string") return rpcError(msg?.id, -32600, "Invalid Request");
    const isNote = msg.id === undefined || msg.id === null;
    if (isNote) return null;
    if (msg.method === "initialize") {
      const asked = String(msg.params?.protocolVersion || "");
      return rpc(msg.id, { protocolVersion: /^\d{4}-\d{2}-\d{2}$/.test(asked) ? asked : MCP_VERSION, capabilities: { tools: { listChanged: false } }, serverInfo: SERVER,
        instructions: "LikeLink Radar measures AliExpress products every morning: which markets are saturated, which discounts are real by its own sealed price record, and which products rise while their market is still open. Every answer says what was measured and when; nothing is a forecast or a promise." });
    }
    if (msg.method === "ping") return rpc(msg.id, {});
    if (msg.method === "tools/list") return rpc(msg.id, { tools: TOOLS });
    if (msg.method === "tools/call") {
      const out = await call(String(msg.params?.name || ""), msg.params?.arguments || {}, auth);
      return out ? rpc(msg.id, out) : rpcError(msg.id, -32602, "Unknown tool");
    }
    return rpcError(msg.id, -32601, "Method not found");
  }

  return async function mcpHandler(req, res) {
    const method = String(req.method || "GET").toUpperCase();
    res.setHeader("access-control-allow-origin", "*");
    res.setHeader("access-control-allow-headers", "content-type, authorization, mcp-protocol-version, mcp-session-id");
    res.setHeader("access-control-allow-methods", "POST, OPTIONS");
    res.setHeader("cache-control", "no-store");
    if (method === "OPTIONS") { res.statusCode = 204; return res.end(); }
    if (method !== "POST") { res.statusCode = 405; res.setHeader("allow", "POST, OPTIONS"); res.setHeader("content-type", "application/json"); return res.end(JSON.stringify(rpcError(null, -32000, "Use POST (MCP Streamable HTTP, JSON answers)."))); }
    if (!limiter(clientIp(req)).allowed) { res.statusCode = 429; res.setHeader("content-type", "application/json"); return res.end(JSON.stringify(rpcError(null, -32000, "Too many requests"))); }
    const h = req.headers || {};
    const authz = String((typeof h.get === "function" ? h.get("authorization") : h.authorization || h.Authorization) || "");
    const auth = /^Bearer\s+llf_[A-Za-z0-9_-]{20,}$/.test(authz) ? authz.replace(/^Bearer\s+/, "") : null;
    const body = await readBody(req).catch(() => null);
    if (!body || typeof body !== "object") { res.statusCode = 400; res.setHeader("content-type", "application/json"); return res.end(JSON.stringify(rpcError(null, -32700, "Parse error"))); }
    const answers = Array.isArray(body) ? (await Promise.all(body.slice(0, 20).map((m) => one(m, auth)))).filter(Boolean) : await one(body, auth);
    if (!answers || (Array.isArray(answers) && !answers.length)) { res.statusCode = 202; return res.end(); }
    res.statusCode = 200;
    res.setHeader("content-type", "application/json");
    return res.end(JSON.stringify(answers));
  };
}

/** The free key's own check, called in-process: the same auth, limits, cache and answer as GET /api/keys/check. */
async function keysCheckVia(handler, q, key) {
  const captured = { status: 200, body: null };
  const res = {
    statusCode: 200, headers: {},
    status(c) { this.statusCode = c; captured.status = c; return this; },
    setHeader(k, v) { this.headers[k.toLowerCase()] = v; },
    getHeader(k) { return this.headers[k.toLowerCase()]; },
    json(o) { captured.body = o; captured.status = this.statusCode; },
    end(s) { if (typeof s === "string" && !captured.body) { try { captured.body = JSON.parse(s); } catch { captured.body = null; } } captured.status = this.statusCode; },
  };
  const req = { method: "GET", url: `/api/store?mode=keys&op=check&q=${encodeURIComponent(q)}`, headers: { authorization: `Bearer ${key}` } };
  await handler(req, res);
  return captured;
}

let defaultHandler = null;
export default async function mcpHandler(req, res) {
  if (!defaultHandler) {
    const { default: keysHandler } = await import("./keysHandler.mjs");
    const { kvReadVersioned } = await import("../autopilot.mjs");
    const { resolveMagicLink } = await import("./magicHandler.mjs");
    defaultHandler = createMcpHandler({ keysCheck: (q, key) => keysCheckVia(keysHandler, q, key), read: kvReadVersioned, resolveItem: async (u) => (await resolveMagicLink(u)).itemId || null });
  }
  return defaultHandler(req, res);
}
