// /api/store?mode=watch — רשימת המעקב: "מבצע אמיתי או מזויף" (src/lib/growth/watchlist.js; the page is /watch).
//
// A person, by her device's own secret (header x-watch: 32+ random characters made in her browser and kept there;
// the server keeps only 24 hex of its SHA-256 — no e-mail, no name, no password; 8.12: the site's e-mail sign-up
// reaches only the project's team, so the sign-up here is the alerts themselves, one tap):
//   GET  op=list                          · her products, each with the radar's own daily prices for it
//   POST op=add      { itemId, title, image }
//   POST op=remove   { itemId }
//   POST op=subscribe { subscription }    · a device for her alerts (Web Push, the site's own VAPID pair)
// The machine (cron auth only; the light cron's job "watch-alerts", once a day):
//   POST op=run                           · reads every followed product's price at the store, keeps it, and sends one
//                                           alert when the price is really under the usual price the radar recorded.
// Server-only kv keys (not on the browser allowlist): watch:lists (by 24 hex of SHA-256 of the auth user's id —
// never an e-mail), watch:prices (item number → [[day, ₪]]). Nothing here reads or writes a radar's state.
// Dispatched from api/store.mjs (12-function limit).
import crypto from "node:crypto";
import { jsonCors, isApprovedOrigin } from "./cors.js";
import { readBody } from "./readBody.mjs";
import { isAuthorizedCron } from "./cronAuth.mjs";
import { createRateLimiter } from "./botGuard.mjs";
import { aliexpressItemFacts, aeCall } from "./aliexpressAffiliate.mjs";
import { PRICES_HOME, priceShard } from "../../src/lib/growth/realDeal.js";
import { WATCH, COUNTRIES, addItem, removeItem, addReading, mergeSeries, alertFor, alertText, addSub, countryOf, watchKey, keyOfItem } from "../../src/lib/growth/watchlist.js";

export const LISTS_KEY = "watch:lists";
export const PRICES_KEY = "watch:prices";
const MAX_PEOPLE = 5000; // a bound on the server-only list; past it a new device waits


const header = (req, name) => {
  const h = req?.headers || {};
  return (typeof h.get === "function" ? h.get(name) : h[name] || h[name.toLowerCase()]) || "";
};
export const userKey = (secret) => crypto.createHash("sha256").update(`likelink-watch|${secret}`).digest("hex").slice(0, 24);
const israelDay = (t) => new Date(t + 2 * 3_600_000).toISOString().slice(0, 10);
const obj = (v) => (v && typeof v === "object" && !Array.isArray(v) ? v : {});

/**
 * The store's price of one item for one country, in that country's currency (the owner's affiliate account,
 * AliExpress's official productdetail.get with the country and currency). Israel goes through the same reading
 * the rest of the site uses; another country is read the same way with its own country and currency. A price in
 * another currency than asked is never kept. → number | null.
 */
export async function storePrice(id, c, { env = process.env, fetchImpl = globalThis.fetch, now = Date.now(), readIl = aliexpressItemFacts, call = aeCall } = {}) {
  const country = countryOf(c);
  if (country === "IL") {
    const facts = await readIl(id, { env, fetchImpl, now }).catch(() => null);
    return facts?.price > 0 ? facts.price : null;
  }
  const cur = COUNTRIES[country].cur;
  const json = await call("aliexpress.affiliate.productdetail.get", {
    product_ids: String(id), target_currency: cur, target_language: "EN", country, tracking_id: String(env.ALIEXPRESS_TRACKING_ID || "").trim(),
  }, { env, fetchImpl, now }).catch(() => null);
  const result = json?.aliexpress_affiliate_productdetail_get_response?.resp_result;
  if (!result || Number(result.resp_code) !== 200) return null;
  const list = result.result?.products?.product;
  const x = (Array.isArray(list) ? list : list ? [list] : []).find((p) => String(p?.product_id) === String(id));
  const price = Number(x?.target_sale_price);
  return price > 0 && String(x?.target_sale_price_currency || "") === cur ? Math.round(price * 100) / 100 : null;
}

export function createWatchHandler({ kvGet, kvSet, sendPush, env = process.env, fetchImpl = globalThis.fetch, now = () => Date.now(), limiter = createRateLimiter({ windowMs: 60_000, max: 30 }), readPrice = (id, c, t) => storePrice(id, c, { env, fetchImpl, now: t }) } = {}) {
  const lists = async () => obj(await kvGet(LISTS_KEY));
  const prices = async () => obj(await kvGet(PRICES_KEY));

  async function sessionUser(req) {
    const secret = String(header(req, "x-watch") || "").trim();
    if (!/^[A-Za-z0-9_-]{32,128}$/.test(secret)) return { error: "device_key_required", status: 401 };
    return { key: userKey(secret) };
  }

  /** The daily run: one reading per followed product, then one alert per real deal. */
  async function run() {
    const t = now();
    const day = israelDay(t);
    const all = await lists();
    const book = await prices();
    const wanted = new Map();
    for (const u of Object.values(all)) for (const x of u.items || []) wanted.set(keyOfItem(x), x);
    // 📡 Items an AI agent asked about with no price record (the MCP server's tracking_started), read the same way.
    const tracked = await kvGet("antenna:track").catch(() => null);
    for (const x of (Array.isArray(tracked) ? tracked : []).slice(0, 300)) if (/^\d{6,20}$/.test(String(x?.id || ""))) { const it = { id: String(x.id), c: "IL" }; if (!wanted.has(keyOfItem(it))) wanted.set(keyOfItem(it), it); }
    const tally = { people: Object.keys(all).length, products: wanted.size, read: 0, alerts: 0, sent: 0 };
    for (const [key, x] of wanted) {
      if ((book[key] || []).some((r) => r[0] === day)) continue;
      const price = await readPrice(x.id, x.c, t).catch(() => null);
      if (price > 0) { book[key] = addReading(book[key], day, price); tally.read++; }
    }
    await kvSet(PRICES_KEY, book);
    // The radar's own sealed public record joins each product's series (read only, one shard per two last digits).
    const shards = new Map();
    const shard = async (id) => {
      const s = priceShard(id);
      if (!shards.has(s)) shards.set(s, await fetchImpl(`${PRICES_HOME}/${s}.json`).then((r) => (r.ok ? r.json() : {})).catch(() => ({})));
      return shards.get(s);
    };
    for (const [key, u] of Object.entries(all)) {
      const last = obj(u.last);
      for (const item of u.items || []) {
        const key = keyOfItem(item);
        // The radar's sealed public record is in shekels shipped to Israel: it joins only an Israeli product.
        const series = mergeSeries(item.c ? [] : (await shard(item.id))?.[item.id], book[key]);
        const a = alertFor(series, day, last[key]);
        if (!a.send) continue;
        tally.alerts++;
        last[key] = { d: day, price: a.verdict.now };
        const n = sendPush ? await sendPush(u.subs || [], alertText(item, a.verdict)).catch(() => 0) : 0;
        tally.sent += n;
      }
      all[key] = { ...u, last };
    }
    await kvSet(LISTS_KEY, all);
    return { ok: true, day, ...tally };
  }

  const handler = async function watchHandler(req, res) {
    const json = (o, status = 200) => { res.setHeader?.("Cache-Control", "no-store"); return jsonCors(res, o, status, req); };
    if (req.method === "OPTIONS") return json({ ok: true });
    const url = new URL(req.url, "https://x");
    const op = url.searchParams.get("op") || "";
    try {
      if (op === "run") {
        if (req.method !== "POST" || !isAuthorizedCron(req)) return json({ ok: false, error: "not_found" }, 404);
        return json(await run());
      }
      const origin = header(req, "origin");
      if (origin && !isApprovedOrigin(origin)) return json({ ok: false, error: "origin_not_allowed" }, 403);
      const who = await sessionUser(req);
      if (who.error) return json({ ok: false, error: who.error }, who.status);
      if (!limiter(String(header(req, "x-forwarded-for") || header(req, "cf-connecting-ip") || "anon").split(",")[0].trim()).allowed) return json({ ok: false, error: "rate_limited" }, 429);
      const all = await lists();
      if (!all[who.key] && Object.keys(all).length >= MAX_PEOPLE) return json({ ok: false, error: "list_closed" }, 503);
      const me = { items: [], subs: [], last: {}, ...obj(all[who.key]) };
      if (op === "list" && req.method === "GET") {
        const book = await prices();
        const items = (me.items || []).map((x) => ({ ...x, own: book[keyOfItem(x)] || [] }));
        return json({ ok: true, items, alerts: (me.subs || []).length > 0, max: WATCH.maxItems });
      }
      if (req.method !== "POST") return json({ ok: false, error: "method_not_allowed" }, 405);
      const body = obj(await readBody(req).catch(() => null));
      if (op === "add") {
        const r = addItem(me.items, body, now());
        if (!r.ok) return json({ ok: false, error: r.error }, 400);
        all[who.key] = { ...me, items: r.list };
        // The first reading is taken now (the store's own price, read by the server, never the browser's), so the
        // product's record starts today, not tomorrow morning.
        const id = String(body.itemId);
        const c = countryOf(body.country);
        const key = watchKey(id, c);
        const day = israelDay(now());
        const book = await prices();
        if (!(book[key] || []).some((x) => x[0] === day)) {
          const price = await readPrice(id, c, now()).catch(() => null);
          if (price > 0) { book[key] = addReading(book[key], day, price); await kvSet(PRICES_KEY, book); }
        }
      } else if (op === "remove") {
        all[who.key] = { ...me, items: removeItem(me.items, body.key || body.itemId) };
      } else if (op === "subscribe") {
        const r = addSub(me.subs, body.subscription);
        if (!r.ok) return json({ ok: false, error: "bad_subscription" }, 400);
        all[who.key] = { ...me, subs: r.subs };
      } else return json({ ok: false, error: "not_found" }, 404);
      await kvSet(LISTS_KEY, all);
      const back = obj((await lists())[who.key]);
      const book = await prices();
      return json({ ok: true, items: (back.items || []).map((x) => ({ ...x, own: book[keyOfItem(x)] || [] })), alerts: (back.subs || []).length > 0 });
    } catch {
      return json({ ok: false, error: "internal_server_error" }, 500);
    }
  };
  handler.run = run;
  return handler;
}

/** The light cron's daily job (autonomousJobs.js "watch-alerts"): the same run with the job's own kv. */
export async function runWatchAlerts({ kvGet, kvSet, now = Date.now() } = {}) {
  return createWatchHandler({ kvGet, kvSet, sendPush: pushTo, now: () => Number(now) || Date.now() }).run();
}

/** Web Push to a list of devices with the site's own VAPID pair (pushHandler.mjs); returns how many were sent. */
async function pushTo(subs, payload) {
  if (!Array.isArray(subs) || !subs.length) return 0;
  const [{ default: webpush }, { ensureVapidKeys }, { originFromRequest }] = await Promise.all([import("web-push"), import("./pushHandler.mjs"), import("./origin.mjs")]);
  const keys = await ensureVapidKeys();
  webpush.setVapidDetails(process.env.VAPID_SUBJECT || originFromRequest(), keys.publicKey, keys.privateKey);
  let sent = 0;
  for (const s of subs) {
    try { await webpush.sendNotification(s, JSON.stringify(payload)); sent++; } catch { /* an expired device stays silent */ }
  }
  return sent;
}

let defaultHandler = null;
export default async function watchHandler(req, res) {
  if (!defaultHandler) {
    const { kvGet, kvSet } = await import("../store.mjs");
    defaultHandler = createWatchHandler({ kvGet, kvSet, sendPush: pushTo });
  }
  return defaultHandler(req, res);
}
