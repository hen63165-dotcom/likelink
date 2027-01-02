// 🔌 /mcp → /api/store?mode=mcp — the radar as a remote MCP server (Model Context Protocol, Streamable HTTP, JSON
// answers; GET answers 405 as the spec allows a server without a stream). Three tools for AI agents:
//   get_daily_open_market_products — the morning's open list as the radar wrote it (nothing fetched from the store live)
//   check_product_saturation       — the radar's own market reading for a name or link, and how often it was checked
//   verify_deal_authenticity       — the price against the radar's own daily price record; an untracked item is
//                                    added to the daily price reading from this moment (tracking_started)
// The gate: 3 calls a day without a key per address (counted as 24 hex of SHA-256, never the address itself), then
// the free key (Authorization: Bearer llf_… or X-API-Key), 50 a day. The store is asked only through the free key's
// own allowance (keysHandler), so neither an agent nor the trial can spend the radar's store quota.
// Every check is logged as an anonymous demand signal (server-only kv `antenna:checks:<Israel day>`: the item or the
// name, the moment, the source mcp_agent / web_seller; never who). Dispatched from api/store.mjs.
import crypto from "node:crypto";
import { addressBucket, clientIp, createRateLimiter } from "./botGuard.mjs";
import { readBody } from "./readBody.mjs";
import { itemOf } from "../../src/lib/antenna/antenna.js";
import { OPEN_LIST_URL, cleanOpenList } from "../../src/lib/growth/openListView.js";
import { valueOf } from "../../src/lib/growth/valueCheck.js";
import { PRICES_HOME, dealVerdict, priceShard } from "../../src/lib/growth/realDeal.js";
import { mergeSeries } from "../../src/lib/growth/watchlist.js";
import { israelDay } from "../../src/lib/growth/clickLedger.js";
import { addCheck, checksIn24h } from "../../src/lib/antenna/signals.js";
import { clickSignal } from "../../src/lib/antenna/antenna.js";

export const MCP_VERSION = "2025-06-18";
export const SERVER = Object.freeze({ name: "likelink-radar", title: "LikeLink Radar", version: "2.0.0" });
export const SITE = "https://likelink.ai";
export const TRIAL = Object.freeze({ perDay: 3, keyPerDay: 50, cacheHours: 12 });
// 🔌 The circuit breaker (16.12, the owner): past these calls in one Israel day the server answers 429 at once, before
// any store read or any write, so a flood can never take the site, the database or the free plans past their limits.
export const STORAGE_MESSAGE = "The usage records could not be read, so nothing was answered. Try again in a minute.";
export const BREAKER = Object.freeze({ trialPerDay: 1000, keyedPerDay: 20000 });
export const BREAKER_MESSAGE = "Daily capacity for free MCP calls is reached. It renews at midnight, Israel time.";
export const TRIAL_MESSAGE = `Free trial limit (${TRIAL.perDay}/day) reached. Get an instant free API key (${TRIAL.keyPerDay} requests/day) at ${SITE}/api-keys and add it as Bearer token.`;
export const TRACK_KEY = "antenna:track";
export const checksKey = (day) => `antenna:checks:${day}`;

export const TOOLS = Object.freeze([
  {
    name: "get_daily_open_market_products",
    title: "Open-market products today",
    description: "Returns today's pre-scanned trending e-commerce products that currently have low seller saturation (open market) and estimated gross margin.",
    inputSchema: { type: "object", properties: { niche: { type: "string", enum: ["home", "gadgets", "kids", "style", "more"], description: "Optional niche filter." } }, additionalProperties: false },
  },
  {
    name: "check_product_saturation",
    title: "Product saturation check",
    description: "Analyzes an AliExpress/e-commerce product URL or keyword for market saturation, global seller count, buzz level, and live AI-agent sourcing demand.",
    inputSchema: { type: "object", properties: { query: { type: "string", description: "A product URL or an English product keyword." } }, required: ["query"], additionalProperties: false },
  },
  {
    name: "verify_deal_authenticity",
    title: "Fake-discount check",
    description: "Checks tracked price history to detect fake discounts or inflated original prices on e-commerce listings, and returns three separate readings: buyer value (decided only by price vs usual, the store's positive-feedback share and 30-day orders), demand (weekly order growth) and seller competition (similar listings). Star ratings and review counts are not provided by the source and are reported as unavailable.",
    inputSchema: { type: "object", properties: { item: { type: "string", description: "An AliExpress item number or item URL." }, price: { type: "number", description: "Optional: today's price in ILS." } }, required: ["item"], additionalProperties: false },
  },
]);

const rpc = (id, result) => ({ jsonrpc: "2.0", id, result });
const rpcError = (id, code, message) => ({ jsonrpc: "2.0", id: id ?? null, error: { code, message } });
// English only (16.12, the owner): any string that carries Hebrew letters is left out of an agent's answer.
const HEBREW = /[\u0590-\u05FF]/;
export function englishOnly(v) {
  if (typeof v === "string") return HEBREW.test(v) ? undefined : v;
  if (Array.isArray(v)) return v.map(englishOnly).filter((x) => x !== undefined);
  if (v && typeof v === "object") { const o = {}; for (const [k, x] of Object.entries(v)) { const y = englishOnly(x); if (y !== undefined) o[k] = y; } return o; }
  return v;
}
const toolResult = (raw, isError = false) => { const data = englishOnly(raw); return { content: [{ type: "text", text: JSON.stringify(data) }], structuredContent: data, ...(isError ? { isError: true } : {}) }; };
const sha = (s) => crypto.createHash("sha256").update(String(s)).digest("hex");
const MARKET = { OPEN: "Open", BUZZ: "Moderate", SATURATED: "Saturated" };

export function createMcpHandler({
  fetchImpl = globalThis.fetch, keysCheck = null, keyIdOf = null, read = null, swap = null, env = {}, now = () => Date.now(),
  resolveItem = null, limiter = createRateLimiter({ windowMs: 60_000, max: 30 }), cache = new Map(),
} = {}) {
  // Returns true (written), false (the change refused) or "failed" (storage unread or busy): the gate fails closed.
  async function update(key, change, attempts = 6) {
    if (!read || !swap) return "failed";
    for (let i = 0; i < attempts; i++) {
      const cur = await read(key).catch(() => null);
      if (!cur?.ok) return "failed";
      const out = change(cur.value);
      if (!out) return false;
      if (await swap(key, out, cur.version).catch(() => false)) return true;
    }
    return "failed";
  }

  /** The gate: a valid key (its own 50 a day), else 3 trial calls a day per address. */
  async function gate(req, raw) {
    const t = now();
    const day = israelDay(t);
    if (raw) {
      const id = keyIdOf ? await keyIdOf(raw) : null;
      if (!id) return { ok: false, error: "invalid_key", message: `The API key was not recognised. Get a free key at ${SITE}/api-keys.` };
      let left = true;
      let tripped = false;
      const done = await update(`mcp:usage:${day}`, (u) => { const m = u && typeof u === "object" ? u : {}; if ((m._all || 0) >= BREAKER.keyedPerDay) { tripped = true; return null; } if ((m[id] || 0) >= TRIAL.keyPerDay) { left = false; return null; } return { ...m, [id]: (m[id] || 0) + 1, _all: (m._all || 0) + 1 }; });
      if (tripped) return { ok: false, breaker: true };
      if (!left) return { ok: false, error: "daily_limit", message: `This key's ${TRIAL.keyPerDay} requests for today are used; they renew at Israel midnight.` };
      if (done === "failed") return { ok: false, error: "storage_unavailable", message: STORAGE_MESSAGE };
      return { ok: true, key: raw, counted: done };
    }
    const who = sha(`mcp-trial|${day}|${env.AUTOPILOT_SECRET || ""}|${addressBucket(clientIp(req))}`).slice(0, 24);
    let left = true;
    let tripped = false;
    const trialDone = await update(`mcp:trial:${day}`, (u) => { const m = u && typeof u === "object" ? u : {}; if ((m._all || 0) >= BREAKER.trialPerDay) { tripped = true; return null; } if ((m[who] || 0) >= TRIAL.perDay) { left = false; return null; } return { ...m, [who]: (m[who] || 0) + 1, _all: (m._all || 0) + 1 }; });
    if (tripped) return { ok: false, breaker: true };
    if (!left) return { ok: false, error: "trial_limit", message: TRIAL_MESSAGE };
    if (trialDone === "failed") return { ok: false, error: "storage_unavailable", message: STORAGE_MESSAGE };
    return { ok: true, key: null, trial: true };
  }

  async function logCheck(key, source) {
    const t = now();
    await update(checksKey(israelDay(t)), (day) => addCheck(day, { key, at: t, source })).catch(() => false);
  }
  async function checks24h(key) {
    if (!read) return null;
    const t = now();
    const days = [];
    for (const d of [israelDay(t), israelDay(t - 86_400_000)]) { const r = await read(checksKey(d)).catch(() => null); if (r?.ok && r.value) days.push(r.value); }
    return checksIn24h(days, key, t);
  }

  /** Buyers' presses on creators' smart links (likelink.ai/k/…) for this item, today and yesterday (Israel days). */
  async function creatorPresses(item) {
    if (!read) return null;
    const links = (await read("antenna:links").catch(() => null))?.value?.links || {};
    const t = now();
    const days = {};
    for (const d of [israelDay(t), israelDay(t - 86_400_000)]) { const r = await read(`antenna:clicks:${d}`).catch(() => null); if (r?.ok && r.value) days[d] = r.value; }
    const hit = clickSignal(links, days).find((x) => x.item === item);
    return hit ? { presses: hit.presses, links: hit.links } : { presses: 0, links: 0 };
  }

  async function openList(args) {
    const r = await fetchImpl(OPEN_LIST_URL, { headers: { accept: "application/json" } }).catch(() => null);
    const raw = r?.ok ? await r.json().catch(() => null) : null;
    const list = cleanOpenList(raw);
    const en = new Map((Array.isArray(raw?.open) ? raw.open : []).map((o) => [String(o?.id), String(o?.title || "")]));
    if (!list) return { status: "NOT_PUBLISHED", products: [], note: "Today's open list has not been published yet; check_product_saturation works meanwhile." };
    const products = list.open.filter((o) => !args?.niche || o.niche === args.niche).map((o) => ({
      item_id: o.id, title: en.get(o.id) || null, niche: o.niche, weekly_order_growth_pct: o.weekPct, orders_30d: o.orders, similar_listings: o.listings,
      positive_feedback_pct: o.rate, store_id: o.shop,
      cost_ils: o.cost, suggested_sale_ils: o.sale, gross_margin_before_ads_and_shipping_ils: o.margin, markup: o.markup,
      url: `https://www.aliexpress.com/item/${o.id}.html`, affiliate_link: o.link,
    }));
    return {
      status: "OK", scanned_on: list.d, products, count: products.length,
      morning_scan: { read: list.read, saturated: list.saturated, buzz: list.buzz, excluded_non_products: list.excludedNonProduct },
      note: list.excludedNonProduct ? `${list.excludedNonProduct} freight/payment listing(s) excluded from recommendations. ${products.length} eligible product(s) returned; none were added to fill a quota.` : products.length < 5 ? `Only ${products.length} product(s) met the open-market bar this morning; none were added to fill a quota.` : null,
      last_week: list.outcomes.map((x) => ({ list_day: x.d, read: x.read, grew_25pct_or_more: x.grew })),
      disclosure: "affiliate_link is LikeLink's affiliate link; url is the plain store page. Margins are before ads and shipping, not profit.",
    };
  }

  async function saturation(args, g) {
    const q = String(args?.query || "").replace(/\s+/g, " ").trim().slice(0, 300);
    if (!q) return { error: "query_required" };
    const item = itemOf(q);
    const signalKey = item || `name|${q.toLowerCase()}`;
    const hit = cache.get(signalKey);
    let body = null;
    if (hit && now() - hit.at < TRIAL.cacheHours * 3_600_000) body = { ...hit.body, cached: true };
    else {
      // Without a key: only what is already in the cache, never a live store read (16.12, the owner).
      if (!g.key) return { query: q, status: "NOT_IN_CACHE", saturation: null, cached: false, note: `No reading of this product is cached yet. A free API key (${TRIAL.keyPerDay} requests/day) runs a live check: ${SITE}/api-keys`, get_key: `${SITE}/api-keys` };
      if (!keysCheck) return { error: "unavailable" };
      const key = g.key;
      if (!key) return { error: "unavailable" };
      const r = await keysCheck(q, key);
      if (r.status !== 200 || !r.body?.ok) {
        // The shared trial allowance is spent for today: point the caller to a key of their own.
        if (!g.key && r.body?.error === "daily_limit") return { error: "trial_limit", message: TRIAL_MESSAGE };
        return { error: r.body?.error || `status_${r.status}`, message: r.body?.message || null };
      }
      body = r.body;
      cache.set(signalKey, { at: now(), body });
      if (cache.size > 2000) cache.delete(cache.keys().next().value);
    }
    await logCheck(signalKey, "mcp_agent");
    const c = await checks24h(signalKey);
    const presses = item ? await creatorPresses(item) : null;
    const verdict = body?.market || body?.verdict || null;
    return {
      query: q, saturation: MARKET[verdict] || "Unmeasured", verdict, similar_listings: body?.listings ?? body?.similar ?? null,
      buzz: body?.buzz ?? null, measured_at: body?.measuredAt || null, cached: Boolean(body?.cached),
      radar_agent_checks_24h: c, creator_link_presses_24h: presses, detail: { ...body, usage: undefined },
    };
  }

  async function deal(args, g = {}) {
    let id = /^\d{9,20}$/.test(String(args?.item || "")) ? String(args.item) : itemOf(args?.item);
    if (!id && resolveItem && /^https:\/\//.test(String(args?.item || ""))) id = await resolveItem(String(args.item)).catch(() => null);
    if (!id) return { error: "item_required", message: "An AliExpress item number or item URL." };
    const shard = await fetchImpl(`${PRICES_HOME}/${priceShard(id)}.json`).then((r) => (r.ok ? r.json() : {})).catch(() => null);
    const own = read ? ((await read("watch:prices").catch(() => null))?.value || {})[id] || [] : [];
    const series = mergeSeries(Array.isArray(shard?.[id]) ? shard[id] : [], Array.isArray(own) ? own : []);
    // The morning's open list (a public file, no store call): the store's own feedback share and orders when listed.
    const listed = cleanOpenList(await fetchImpl(OPEN_LIST_URL, { headers: { accept: "application/json" } }).then((r) => (r?.ok ? r.json() : null)).catch(() => null));
    const entry = listed?.open?.find((o) => o.id === id) || null;
    await logCheck(id, "mcp_agent");
    if (!series.length && !g.key) return { item: id, state: "UNTRACKED", tracking_started: false, value: valueOf({ verdict: null, entry, listDay: listed?.d, today: israelDay(now()) }), note: `No recorded price yet. With a free API key (${SITE}/api-keys) this item joins the radar's daily price reading.` };
    if (!series.length) {
      const started = await update(TRACK_KEY, (list) => { const l = Array.isArray(list) ? list : []; if (l.some((x) => x.id === id)) return null; return [{ id, c: "IL", at: new Date(now()).toISOString() }, ...l].slice(0, 300); });
      const tracked = started || ((await read?.(TRACK_KEY).catch(() => null))?.value || []).some?.((x) => x.id === id);
      return { item: id, state: "UNTRACKED", tracking_started: Boolean(tracked), value: valueOf({ verdict: null, entry, listDay: listed?.d, today: israelDay(now()) }), note: "No recorded price yet. The radar reads this item's price every morning from now on; a verdict needs 3 readings over 5 days." };
    }
    const price = Number(args?.price);
    const v = dealVerdict(series, { price: Number.isFinite(price) && price > 0 ? price : null });
    return { item: id, ...v, tracking_started: false, value: valueOf({ verdict: v, entry, listDay: listed?.d, today: israelDay(now()) }), record: series.slice(-30).map(([d, p]) => ({ day: d, price_ils: p })), source: `${PRICES_HOME}/${priceShard(id)}.json` };
  }

  async function call(name, args, g) {
    if (name === "get_daily_open_market_products") return toolResult(await openList(args));
    if (name === "check_product_saturation") { const r = await saturation(args, g); return toolResult(r, Boolean(r.error)); }
    if (name === "verify_deal_authenticity") { const r = await deal(args, g); return toolResult(r, Boolean(r.error)); }
    return null;
  }

  async function one(msg, req, raw, flags = {}) {
    if (!msg || msg.jsonrpc !== "2.0" || typeof msg.method !== "string") return rpcError(msg?.id, -32600, "Invalid Request");
    if (msg.id === undefined || msg.id === null) return null;
    if (msg.method === "initialize") {
      const asked = String(msg.params?.protocolVersion || "");
      return rpc(msg.id, { protocolVersion: /^\d{4}-\d{2}-\d{2}$/.test(asked) ? asked : MCP_VERSION, capabilities: { tools: { listChanged: false } }, serverInfo: SERVER,
        instructions: `LikeLink Radar measures AliExpress products: which markets are saturated, which discounts are real by its own daily price record, and which products rise while their market is still open. Every answer says what was measured and when; nothing is a forecast. ${TRIAL.perDay} free calls a day without a key; a free key (${TRIAL.keyPerDay}/day) at ${SITE}/api-keys.` });
    }
    if (msg.method === "ping") return rpc(msg.id, {});
    if (msg.method === "tools/list") return rpc(msg.id, { tools: TOOLS });
    if (msg.method === "tools/call") {
      const name = String(msg.params?.name || "");
      if (!TOOLS.some((t) => t.name === name)) return rpcError(msg.id, -32602, "Unknown tool");
      const g = await gate(req, raw);
      if (g.breaker) { flags.breaker = true; return rpcError(msg.id, -32029, BREAKER_MESSAGE); }
      if (!g.ok) return rpc(msg.id, toolResult({ error: g.error, message: g.message, get_key: `${SITE}/api-keys` }, true));
      return rpc(msg.id, await call(name, msg.params?.arguments || {}, g));
    }
    return rpcError(msg.id, -32601, "Method not found");
  }

  return async function mcpHandler(req, res) {
    const method = String(req.method || "GET").toUpperCase();
    res.setHeader("access-control-allow-origin", "*");
    res.setHeader("access-control-allow-headers", "content-type, authorization, x-api-key, mcp-protocol-version, mcp-session-id");
    res.setHeader("access-control-allow-methods", "POST, GET, OPTIONS");
    res.setHeader("cache-control", "no-store");
    if (method === "OPTIONS") { res.statusCode = 204; return res.end(); }
    // A plain GET (a browser, a crawler, a link checker) gets what this address is; an MCP client asking for an
    // event stream gets 405, as the Streamable HTTP spec asks of a server that offers none.
    if (method === "GET" && !/text\/event-stream/i.test(String((typeof req.headers?.get === "function" ? req.headers.get("accept") : req.headers?.accept) || ""))) {
      res.statusCode = 200;
      res.setHeader("content-type", "application/json; charset=utf-8");
      return res.end(JSON.stringify({
        server: SERVER, endpoint: `${SITE}/mcp`, transport: "streamable-http (JSON-RPC 2.0 over POST)", protocolVersion: MCP_VERSION,
        tools: TOOLS.map((t) => ({ name: t.name, description: t.description })),
        auth: { header: "Authorization: Bearer llf_... or X-API-Key: llf_...", freeWithoutKey: `${TRIAL.perDay} tool calls a day`, freeKey: `${TRIAL.keyPerDay} requests a day`, getKey: `${SITE}/api-keys` },
        registry: "ai.likelink/radar",
      }, null, 2));
    }
    if (method !== "POST") { res.statusCode = 405; res.setHeader("allow", "POST, OPTIONS"); res.setHeader("content-type", "application/json"); return res.end(JSON.stringify(rpcError(null, -32000, "This server answers POST with JSON (MCP Streamable HTTP without a stream)."))); }
    if (!limiter(clientIp(req)).allowed) { res.statusCode = 429; res.setHeader("content-type", "application/json"); return res.end(JSON.stringify(rpcError(null, -32000, "Too many requests"))); }
    const h = req.headers || {};
    const get = (n) => String((typeof h.get === "function" ? h.get(n) : h[n] || h[n.toLowerCase()]) || "");
    const bearer = /^Bearer\s+(\S+)$/i.exec(get("authorization"))?.[1] || get("x-api-key").trim();
    const raw = /^llf_[A-Za-z0-9_-]{20,}$/.test(bearer) ? bearer : null;
    const body = await readBody(req).catch(() => null);
    if (!body || typeof body !== "object") { res.statusCode = 400; res.setHeader("content-type", "application/json"); return res.end(JSON.stringify(rpcError(null, -32700, "Parse error"))); }
    const flags = {};
    const answers = Array.isArray(body) ? (await Promise.all(body.slice(0, 20).map((m) => one(m, req, raw, flags)))).filter(Boolean) : await one(body, req, raw, flags);
    if (flags.breaker) { res.statusCode = 429; res.setHeader("retry-after", "3600"); res.setHeader("content-type", "application/json"); return res.end(JSON.stringify(answers)); }
    if (!answers || (Array.isArray(answers) && !answers.length)) { res.statusCode = 202; return res.end(); }
    res.statusCode = 200;
    res.setHeader("content-type", "application/json");
    return res.end(JSON.stringify(answers));
  };
}

/** The free key's own check, called in-process: the same auth, limits, cache and answer as GET /api/keys/check. */
export async function keysCheckVia(handler, q, key) {
  const captured = { status: 200, body: null };
  const res = {
    statusCode: 200, headers: {},
    status(c) { this.statusCode = c; captured.status = c; return this; },
    setHeader(k, v) { this.headers[String(k).toLowerCase()] = v; },
    getHeader(k) { return this.headers[String(k).toLowerCase()]; },
    json(o) { captured.body = o; captured.status = this.statusCode; },
    end(s) { if (typeof s === "string" && !captured.body) { try { captured.body = JSON.parse(s); } catch { captured.body = null; } } captured.status = this.statusCode; },
  };
  await handler({ method: "GET", url: `/api/store?mode=keys&op=check&q=${encodeURIComponent(q)}`, headers: { authorization: `Bearer ${key}` } }, res);
  return captured;
}

let defaultHandler = null;
export default async function mcpHandler(req, res) {
  if (!defaultHandler) {
    const keys = await import("./keysHandler.mjs");
    const { kvReadVersioned, kvSwapVersioned } = await import("../autopilot.mjs");
    const { resolveMagicLink } = await import("./magicHandler.mjs");
    const env = { AUTOPILOT_SECRET: process.env.AUTOPILOT_SECRET || "", __trialKey: await keys.ensureTrialKey().catch(() => null) };
    defaultHandler = createMcpHandler({
      env, read: kvReadVersioned, swap: kvSwapVersioned,
      keysCheck: (q, key) => keysCheckVia(keys.default, q, key),
      keyIdOf: (raw) => keys.keyIdOf(raw),
      resolveItem: async (u) => (await resolveMagicLink(u)).itemId || null,
    });
  }
  return defaultHandler(req, res);
}
