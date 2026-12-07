// /api/store?mode=keys — the free check key (src/lib/keys/freeKey.js; the page is /keys).
//
// Pretty URLs (vercel.json, applied by the Edge adapter too):
//   GET /api/keys/check?q=<a product's name or link>   Authorization: Bearer llf_…   → the market verdict
//   GET /api/keys/forecasts                                                          → 402: paying subscribers only
// Account (Supabase session, the site's own sign-in):
//   GET  op=mine     · the account's live key: prefix, when made, today's checks (never the key itself)
//   POST op=create   · { accept: true, terms } → a new key, shown ONCE; it replaces the account's live key
//   POST op=revoke   · closes the account's live key
//   GET  op=terms    · the terms, the limits and the rule
//
// A check measures one name with the magic button's own readings (measureName / measureHype: AliExpress's listings
// for the name, Google's US suggestions) and answers the radar's market rule. Keys are stored as SHA-256 only
// (keys:free), the day's counts in keys:free:usage; both are server-only kv keys (not on the browser allowlist).
// Dispatched from api/store.mjs (12-function limit).
import crypto from "node:crypto";
import { jsonCors, isApprovedOrigin } from "./cors.js";
import { aeEnv, aeStatus } from "./aliexpressAffiliate.mjs";
import { createRateLimiter } from "./botGuard.mjs";
import { readBody } from "./readBody.mjs";
import { measureHype, measureName, namePhrase, resolveMagicLink } from "./magicHandler.mjs";
import { firstLink, isStoreLink } from "../../src/lib/growth/magic.js";
import { linkWords } from "../../src/lib/v2/trapCheck.js";
import {
  ERRORS, FREE_KEY, KEY_TERMS, PLANS_URL, RULE_TEXT, allowance, israelDay, isKeyShape, keyAnswer, morningUntil,
  nextIsraelMidnight, usageAfter, usageOf,
} from "../../src/lib/keys/freeKey.js";

export const KEYS_KEY = "keys:free";
export const USAGE_KEY = "keys:free:usage";
const CACHE_MAX = 500;

export const hashKey = (raw) => crypto.createHash("sha256").update(String(raw)).digest("hex");
export const newFreeKey = () => `${FREE_KEY.prefix}${crypto.randomBytes(32).toString("base64url")}`;

const header = (req, name) => {
  const h = req?.headers || {};
  return (typeof h.get === "function" ? h.get(name) : h[name] || h[name.toLowerCase()]) || "";
};

export function createKeysHandler({
  kvGet, kvSet, verifyToken, env: rawEnv, fetchImpl = globalThis.fetch, now = () => Date.now(), sleep,
  keyLimiter = createRateLimiter({ windowMs: 60_000, max: FREE_KEY.perMinute }), cache = new Map(),
} = {}) {
  const readEnv = () => aeEnv(rawEnv || process.env);
  const keysMap = async () => { const v = await kvGet(KEYS_KEY); return v && typeof v === "object" && !Array.isArray(v) ? v : {}; };
  const remembered = (k) => {
    const hit = cache.get(k);
    if (!hit || now() - hit.at > FREE_KEY.memoryMinutes * 60_000) { cache.delete(k); return null; }
    return hit;
  };
  const remember = (k, value) => {
    cache.set(k, { at: now(), value });
    if (cache.size > CACHE_MAX) cache.delete(cache.keys().next().value);
  };
  const bearer = (req) => String(header(req, "authorization") || "").replace(/^Bearer\s+/i, "").trim() || String(header(req, "x-likelink-key") || "").trim();

  async function sessionUser(req) {
    const user = await verifyToken(bearer(req)).catch(() => null);
    if (!user?.id) return { error: "authentication_required", status: 401 };
    if (!user.email_confirmed_at && !user.confirmed_at) return { error: "email_not_confirmed", status: 403 };
    return { userId: String(user.id) };
  }
  const liveOf = (map, userId) => Object.entries(map).find(([, k]) => k && k.userId === userId && !k.revokedAt) || null;

  /** One check: the input → the phrase (or item) → a reading (remembered or new) → the radar's verdict. */
  async function check(req, url, json, res) {
    const raw = bearer(req);
    if (!raw) return json({ ok: false, error: "key_required", message: ERRORS.key_required }, 401);
    if (!isKeyShape(raw)) return json({ ok: false, error: "invalid_key", message: ERRORS.invalid_key }, 401);
    const map = await keysMap();
    const h = hashKey(raw);
    const rec = map[h];
    if (!rec || rec.revokedAt) return json({ ok: false, error: "invalid_key", message: ERRORS.invalid_key }, 401);
    const burst = keyLimiter(rec.id);
    if (!burst.allowed) { res.setHeader?.("Retry-After", String(burst.retryAfter || 60)); return json({ ok: false, error: "rate_limited", message: ERRORS.rate_limited, retryAfter: burst.retryAfter }, 429); }

    const text = String(url.searchParams.get("q") || "").replace(/\s+/g, " ").trim().slice(0, 300);
    if (!text) return json({ ok: false, error: "no_words", message: ERRORS.no_words }, 400);
    const link = firstLink(text);
    let kind = "name";
    let phrase = null;
    let itemLink = null;
    if (link && isStoreLink(link)) { kind = "aliexpress"; itemLink = link; }
    else if (link) {
      const w = linkWords(link);
      if (w.kind === "short") return json({ ok: false, error: "short_link", message: ERRORS.short_link }, 400);
      if (w.kind === "social") return json({ ok: false, error: "social_link", message: ERRORS.social_link }, 400);
      kind = "store_link";
      phrase = namePhrase(w.words);
    } else phrase = namePhrase(text);
    if (kind !== "aliexpress" && !phrase) return json({ ok: false, error: "no_words", message: ERRORS.no_words }, 400);

    const t = now();
    const day = israelDay(t);
    const usage = usageOf(await kvGet(USAGE_KEY), day);
    let itemId = null;
    if (itemLink) {
      const resolved = await resolveMagicLink(itemLink, { fetchImpl }).catch(() => ({}));
      itemId = resolved?.itemId || null;
      if (!itemId) return json({ ok: false, error: "store_not_returned", message: ERRORS.store_not_returned }, 404);
    }
    const memoryKey = itemId ? `item|${itemId}` : `name|${phrase}`;
    const hit = remembered(memoryKey);
    const gate = allowance(usage, rec.id, { needsStore: !hit });
    if (!gate.allowed) {
      const resetsAt = nextIsraelMidnight(t);
      res.setHeader?.("Retry-After", String(Math.max(60, Math.ceil((Date.parse(resetsAt) - t) / 1000))));
      return json({ ok: false, error: gate.reason, message: ERRORS[gate.reason], resetsAt }, gate.reason === "daily_limit" ? 429 : 503);
    }
    let hype;
    let measuredAt;
    if (hit) { hype = hit.value; measuredAt = new Date(hit.at).toISOString(); }
    else {
      const until = morningUntil(t);
      if (until) {
        res.setHeader?.("Retry-After", String(Math.max(60, Math.ceil((Date.parse(until) - t) / 1000))));
        return json({ ok: false, error: "radar_morning", message: ERRORS.radar_morning, until }, 503);
      }
      const env = readEnv();
      if (!aeStatus(env).configured) return json({ ok: false, error: "store_connection_required", message: ERRORS.store_connection_required }, 503);
      const deps = { env, fetchImpl, now: t, sleep };
      hype = itemId ? await measureHype(itemId, null, deps) : await measureName(phrase, deps);
      measuredAt = new Date(t).toISOString();
      if (hype && hype.level !== "MEASURING") remember(memoryKey, hype);
    }
    const next = usageAfter(usage, rec.id, { readStore: !hit });
    await kvSet(USAGE_KEY, next);
    // The key's last use, at most once an hour (read-mostly).
    if (!rec.lastUsedAt || t - Date.parse(rec.lastUsedAt) > 3_600_000) {
      const fresh = await keysMap();
      if (fresh[h] && !fresh[h].revokedAt) { fresh[h] = { ...fresh[h], lastUsedAt: new Date(t).toISOString() }; await kvSet(KEYS_KEY, fresh); }
    }
    return json(keyAnswer({
      kind, phrase: hype?.phrase || phrase, hype, measuredAt, remembered: Boolean(hit),
      usage: { today: next.keys[rec.id], perDay: FREE_KEY.perDay, resetsAt: nextIsraelMidnight(t) },
    }));
  }

  return async function keysHandler(req, res) {
    const json = (obj, status = 200) => {
      res.setHeader?.("Cache-Control", "no-store");
      return jsonCors(res, obj, status, req);
    };
    if (req.method === "OPTIONS") return json({ ok: true });
    const origin = header(req, "origin");
    if (origin && !isApprovedOrigin(origin)) return json({ ok: false, error: "origin_not_allowed" }, 403);
    const url = new URL(req.url, "https://x");
    const op = url.searchParams.get("op") || "";
    try {
      if (op === "terms" && req.method === "GET") {
        return json({ ok: true, terms: KEY_TERMS, limits: { perDay: FREE_KEY.perDay, perMinute: FREE_KEY.perMinute }, rule: RULE_TEXT, forecasts: { paidOnly: true, plans: PLANS_URL } });
      }
      if (op === "forecasts") {
        return json({ ok: false, error: "forecasts_paid_only", message: ERRORS.forecasts_paid_only, plans: PLANS_URL }, 402);
      }
      if (op === "check") {
        if (req.method !== "GET") return json({ ok: false, error: "method_not_allowed" }, 405);
        return await check(req, url, json, res);
      }
      if (op === "mine" || op === "create" || op === "revoke") {
        const who = await sessionUser(req);
        if (who.error) return json({ ok: false, error: who.error }, who.status);
        const map = await keysMap();
        const live = liveOf(map, who.userId);
        if (op === "mine") {
          if (!live) return json({ ok: true, key: null, perDay: FREE_KEY.perDay });
          const usage = usageOf(await kvGet(USAGE_KEY), israelDay(now()));
          const k = live[1];
          return json({ ok: true, key: { id: k.id, prefix: k.prefix, createdAt: k.createdAt, lastUsedAt: k.lastUsedAt || null, today: Number(usage.keys[k.id]) || 0 }, perDay: FREE_KEY.perDay });
        }
        if (req.method !== "POST") return json({ ok: false, error: "method_not_allowed" }, 405);
        const body = (await readBody(req).catch(() => null)) || {};
        const at = new Date(now()).toISOString();
        if (op === "revoke") {
          if (!live) return json({ ok: false, error: "not_found" }, 404);
          map[live[0]] = { ...live[1], revokedAt: at };
          await kvSet(KEYS_KEY, map);
          return json({ ok: true, revoked: live[1].id });
        }
        // create: the terms of this version, accepted on the page; a new key replaces the live one.
        if (body.accept !== true || body.terms !== KEY_TERMS.version) return json({ ok: false, error: "terms_required", terms: KEY_TERMS.version }, 428);
        if (live) map[live[0]] = { ...live[1], revokedAt: at };
        const raw = newFreeKey();
        const id = `fk_${crypto.randomBytes(6).toString("hex")}`;
        map[hashKey(raw)] = { id, prefix: raw.slice(0, 8), userId: who.userId, createdAt: at, terms: KEY_TERMS.version };
        await kvSet(KEYS_KEY, map);
        const back = await keysMap();
        if (!back[hashKey(raw)]) return json({ ok: false, error: "storage_failed" }, 500);
        // The raw key is returned ONCE and never stored.
        return json({ ok: true, id, key: raw, prefix: raw.slice(0, 8), replaced: live ? live[1].id : null, perDay: FREE_KEY.perDay }, 201);
      }
      return json({ ok: false, error: "not_found" }, 404);
    } catch {
      return json({ ok: false, error: "internal_server_error" }, 500);
    }
  };
}

let defaultHandler = null;
export default async function keysHandler(req, res) {
  if (!defaultHandler) {
    const [{ kvGet, kvSet }, { verifyToken }] = await Promise.all([import("../store.mjs"), import("./authVerify.js")]);
    defaultHandler = createKeysHandler({ kvGet, kvSet, verifyToken });
  }
  return defaultHandler(req, res);
}
