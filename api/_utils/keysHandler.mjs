// /api/store?mode=keys — the free check key (src/lib/keys/freeKey.js; the page is /keys).
//
// Pretty URLs (vercel.json, applied by the Edge adapter too):
//   GET /api/keys/check?q=<a product's name or link>   Authorization: Bearer llf_…   → the market verdict
//   GET /api/keys/passport?item=<item number or item link>   Authorization: Bearer llf_…   → the listing's passport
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
import { addressBucket, clientIp, createRateLimiter } from "./botGuard.mjs";
import { readBody } from "./readBody.mjs";
import { createMagicHandler, measureHype, measureName, namePhrase, resolveMagicLink } from "./magicHandler.mjs";
import { firstLink, isStoreLink } from "../../src/lib/growth/magic.js";
import { linkWords } from "../../src/lib/v2/trapCheck.js";
import { isAuthorizedCron } from "./cronAuth.mjs";
import { SERVE, cleanRow, groupOf, publicPassport, SLOTS, groupText, otherSlot } from "../../memory/lib/serve.js";
import { API_ORIGIN, aboutV1, cleanHunterStatus, controlView } from "../../src/lib/keys/apiV1.js";
import { cleanRestoreStatus } from "../../supabase/ops/mirror/health.js";
import { ANSWER, answerCard, historyView, proofRows, publicAnswer } from "../../src/lib/growth/answerCard.js";
import { PRICES_HOME, dealVerdict, priceShard } from "../../src/lib/growth/realDeal.js";
import { radarForItem, sanitizeBoard, siteHotFor } from "../../src/lib/growth/radarBoard.js";
import { RADAR_BOARD_KEY, teaserBoard } from "../../src/lib/growth/radarGate.js";
import { accessOf } from "../../src/lib/growth/radarPlans.js";
import {
  ERRORS, FREE_KEY, KEY_TERMS, PLANS_URL, RULE_TEXT, allowance, israelDay, isKeyShape, keyAnswer, morningUntil,
  memoryAllowance, nextIsraelMidnight, usageAfter, usageAfterMemory, usageOf,
} from "../../src/lib/keys/freeKey.js";
import { COMMERCIAL, FEEDBACK, HOOKS, accuracyView, alertsView, changesView, checkFeedback, checkHook, feedbackView, hookEvent, competitionView, demandView, evidenceView, forecastView, gapView, opportunitiesView, productView, profitInput, profitView, lifecycleView } from "../../src/lib/keys/commercial.js";

export const KEYS_KEY = "keys:free";
export const USAGE_KEY = "keys:free:usage";
// The product memory's serving copy: 64 private groups and their index (server-only kv keys; memory/lib/serve.js).
// Operations, server-only: the hunter's last reported result (written by its own run through op=hunter-status)
// and the second home's summary (written by the database's hourly mirror tick).
export const HUNTER_STATUS_KEY = "ops:hunter:status";
export const MIRROR_STATUS_KEY = "ops:mirror:status";
// What the weekly restore drill proved (written by its run, machine only).
export const RESTORE_STATUS_KEY = "ops:restore:status";
export const MEMORY_INDEX_KEY = "memory:serve:index";
// A key's webhook and the partners' own reports (server-only kv keys; src/lib/keys/commercial.js).
export const HOOKS_KEY = "keys:hooks";
// The API's availability as an outside probe saw it (written by the guardian's run on GitHub, machine only).
export const UPTIME_KEY = "ops:api:uptime";
export const UPTIME_DAYS = 35;
/** The availability record as it is published (pure): probes counted, never a percentage from under 24 probes. */
export function uptimeView(stored) {
  const days = stored && typeof stored.days === "object" && stored.days ? stored.days : {};
  const names = Object.keys(days).filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d)).sort();
  const ok = names.reduce((t, d) => t + (Number(days[d].ok) || 0), 0), fail = names.reduce((t, d) => t + (Number(days[d].fail) || 0), 0);
  return {
    status: ok + fail ? "MEASURED" : "NOT_MEASURED", from: names[0] || null, to: names.at(-1) || null, probes: ok + fail, answered: ok, failed: fail,
    answered_pct: ok + fail >= 24 ? Math.round((ok / (ok + fail)) * 10000) / 100 : null,
    measured_by: "one request to this address from a GitHub runner on each run of the repository's guardian (about hourly when GitHub starts it, and on every push)",
    limitations: ["it counts the probes that were made; an hour without a probe is unmeasured, not available", "a percentage is printed only from 24 probes", "one outside vantage point"],
  };
}
export const FEEDBACK_KEY = "keys:feedback";
export const memoryGroupKey = (g) => `memory:serve:${g}`;
export const memorySlotKey = (slot, g) => `memory:serve:${slot}:${g}`;
const allGroups = () => Array.from({ length: SERVE.groups }, (_, i) => String(i).padStart(2, "0"));
const CACHE_MAX = 500;

export const INSTANT_PER_DAY = 2;
// A day-wide cap on instant keys across every address (16.12, the owner: the database is never flooded).
export const INSTANT_ALL_PER_DAY = 300;
// At most this many instant keys are stored; past it new ones are refused, never an old one removed (16.12).
export const INSTANT_STORE_MAX = 20_000;
// A reservation token older than this with no key holding it is given back by the next request (16.12).
export const RESERVE_STALE_MS = 120_000;
// 🏹 The store lease (16.12): while the hunter or the shelf runs, key checks make no new store reads, so the
// owner's AliExpress account serves the radar first. Each run takes a lease at its start and gives it back at its
// end; a lease ends by itself after its minutes (≤ 150), so a crashed run never blocks the keys for long.
export const STORE_LEASE_KEY = "ops:store-lease";
export const LEASE_MAX_MINUTES = 150;
export const LEASE_HOLDERS = Object.freeze(["hunter", "shelf", "radar"]);
/** The latest end among the live leases, or null. */
export function leaseUntil(row, t) {
  const h = row && typeof row === "object" && row.holders && typeof row.holders === "object" ? row.holders : {};
  const ends = Object.values(h).map((x) => Date.parse(x)).filter((x) => Number.isFinite(x) && x > t);
  return ends.length ? new Date(Math.max(...ends)).toISOString() : null;
}
export const TRIAL_KEY_ID = "fk_mcp_trial";
export const hashKey = (raw) => crypto.createHash("sha256").update(String(raw)).digest("hex");
export const newFreeKey = () => `${FREE_KEY.prefix}${crypto.randomBytes(32).toString("base64url")}`;

const header = (req, name) => {
  const h = req?.headers || {};
  return (typeof h.get === "function" ? h.get(name) : h[name] || h[name.toLowerCase()]) || "";
};

export function createKeysHandler({
  kvGet, kvSet, verifyToken, verifyAdminToken = () => null, env: rawEnv, fetchImpl = globalThis.fetch, now = () => Date.now(), sleep,
  keyLimiter = createRateLimiter({ windowMs: 60_000, max: FREE_KEY.perMinute }), cache = new Map(), magic = null,
  visitorLimiter = createRateLimiter({ windowMs: 60_000, max: 10 }), read = null, swap = null,
} = {}) {
  // 🔒 Every shared row this handler changes (the keys, the day's counters, the usage) is changed by compare-and-swap
  // on the row's version (16.12, an outside audit: a read, a check and a separate write let two requests both pass a
  // limit and let one write erase a key another request had just added). Production passes the database's own
  // versioned read and swap; without them (tests) an in-process stand-in keeps the same contract.
  const versions = new Map();
  const readV = read || (async (key) => { const v = await kvGet(key); return { ok: true, found: v != null, value: v, version: v == null ? null : String(versions.get(key) || 0) }; });
  const swapV = swap || (async (key, value, version) => {
    const cur = await kvGet(key);
    const at = cur == null ? null : String(versions.get(key) || 0);
    if (at !== (version ?? null)) return false;
    versions.set(key, (versions.get(key) || 0) + 1);
    await kvSet(key, value);
    return true;
  });
  /** Read, change, swap. change(value) → { value } to write, { refuse } to stop; a failed read never writes. */
  async function update(key, change, attempts = 16) {
    for (let i = 0; i < attempts; i++) {
      // After a lost race, a short random wait (grows with each try) so parallel writers stop colliding.
      if (i > 0) await new Promise((r) => setTimeout(r, Math.floor(Math.random() * 10 * Math.min(i, 6))));
      const cur = await readV(key).catch(() => null);
      if (!cur?.ok) return { ok: false, error: "storage_unavailable" };
      const out = change(cur.found ? cur.value : null);
      if (!out || out.refuse) return { ok: false, refuse: out?.refuse || "refused", detail: out?.detail };
      if (await swapV(key, out.value, cur.version).catch(() => false)) return { ok: true, value: out.value, detail: out.detail };
    }
    return { ok: false, error: "storage_busy" };
  }
  const objOf = (v) => (v && typeof v === "object" && !Array.isArray(v) ? v : {});
  /** One use of a key, counted atomically before anything is read: the key's day and (for a store read) all keys. */
  async function reserve(keyId, day, { readStore = false, memory = false, perDay = null } = {}) {
    return update(USAGE_KEY, (stored) => {
      const usage = usageOf(stored, day);
      const gate = memory ? memoryAllowance(usage, keyId, { perDay }) : allowance(usage, keyId, { needsStore: readStore });
      if (!gate.allowed) return { refuse: gate.reason };
      const next = memory ? usageAfterMemory(usage, keyId) : usageAfter(usage, keyId, { readStore });
      return { value: next, detail: next };
    });
  }
  const refused = (reason, t, json, res) => {
    const resetsAt = nextIsraelMidnight(t);
    res.setHeader?.("Retry-After", String(Math.max(60, Math.ceil((Date.parse(resetsAt) - t) / 1000))));
    return json({ ok: false, error: reason, message: ERRORS[reason], resetsAt }, reason === "service_busy" ? 503 : 429);
  };
  /** While a radar run holds the store lease, a new store read waits: { until } or null; a failed read → { error }. */
  async function storeBusy(t) {
    const r = await readV(STORE_LEASE_KEY).catch(() => null);
    if (!r?.ok) return { error: true };
    const until = leaseUntil(r.found ? r.value : null, t);
    return until ? { until } : null;
  }
  const busyAnswer = (b, json, res, t) => {
    if (b.error) return storageDown(json);
    res.setHeader?.("Retry-After", String(Math.max(60, Math.ceil((Date.parse(b.until) - t) / 1000))));
    return json({ ok: false, error: "radar_busy", message: { he: "הרדאר קורא עכשיו את החנות, ובזמן הזה הבדיקות החדשות ממתינות. תשובות שכבר נבדקו זמינות כרגיל.", en: "The radar is reading the store right now; new checks wait until it ends. Answers already measured are served as usual." }, until: b.until }, 503);
  };
  const storageDown = (json) => json({ ok: false, error: "storage_unavailable", message: { he: "המערכת לא הצליחה לקרוא את רישום המפתחות. שום דבר לא נכתב; אפשר לנסות שוב בעוד דקה.", en: "The key records could not be read. Nothing was written; try again in a minute." } }, 503);
  /** One listing's passport from the serving copy: { passport } or { error, status }. It asks the store nothing. */
  const passportOf = async (id) => {
    const index = await kvGet(MEMORY_INDEX_KEY);
    if (!index || index.version !== SERVE.version) return { error: "memory_not_published", status: 503 };
    const g = groupOf(id);
    const group = await kvGet(SLOTS.includes(index.slot) ? memorySlotKey(index.slot, g) : memoryGroupKey(g));
    if (!group || typeof group !== "object") return { error: "memory_group_unavailable", status: 503 };
    return { passport: publicPassport(id, group[id] || null, index.coverage || {}) };
  };
  // The magic button's own check and hype reading (the site's instance when given: one cache, one set of rules).
  const magicOf = () => (magic ||= createMagicHandler({ env: rawEnv, fetchImpl, now, sleep }));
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
    if (!hit) {
      const until = morningUntil(t);
      if (until) {
        res.setHeader?.("Retry-After", String(Math.max(60, Math.ceil((Date.parse(until) - t) / 1000))));
        return json({ ok: false, error: "radar_morning", message: ERRORS.radar_morning, until }, 503);
      }
      if (!aeStatus(readEnv()).configured) return json({ ok: false, error: "store_connection_required", message: ERRORS.store_connection_required }, 503);
      const busy = await storeBusy(t);
      if (busy) return busyAnswer(busy, json, res, t);
    }
    // The use is counted atomically BEFORE the store is asked, so parallel requests can never pass a limit together.
    const booked = await reserve(rec.id, day, { readStore: !hit });
    if (!booked.ok) return booked.error ? storageDown(json) : refused(booked.refuse, t, json, res);
    const next = booked.detail;
    if (hit) { hype = hit.value; measuredAt = new Date(hit.at).toISOString(); }
    else {
      const deps = { env: readEnv(), fetchImpl, now: t, sleep };
      hype = itemId ? await measureHype(itemId, null, deps) : await measureName(phrase, deps);
      measuredAt = new Date(t).toISOString();
      if (hype && hype.level !== "MEASURING") remember(memoryKey, hype);
    }
    // The key's last use, at most once an hour (read-mostly).
    if (!rec.lastUsedAt || t - Date.parse(rec.lastUsedAt) > 3_600_000) {
      await update(KEYS_KEY, (m) => { const map = objOf(m); return map[h] && !map[h].revokedAt ? { value: { ...map, [h]: { ...map[h], lastUsedAt: new Date(t).toISOString() } } } : null; }).catch(() => null);
    }
    return json(keyAnswer({
      kind, phrase: hype?.phrase || phrase, hype, measuredAt, remembered: Boolean(hit),
      usage: { today: next.keys[rec.id], perDay: FREE_KEY.perDay, resetsAt: nextIsraelMidnight(t) },
    }));
  }

  /**
   * 🧠 A listing's passport from the product memory (GET /api/keys/passport?item=<item number or AliExpress item
   * link>, the same key and daily allowance as a check; it asks the store nothing).
   */
  async function passport(req, url, json, res) {
    const raw = bearer(req);
    if (!raw) return json({ ok: false, error: "key_required", message: ERRORS.key_required }, 401);
    if (!isKeyShape(raw)) return json({ ok: false, error: "invalid_key", message: ERRORS.invalid_key }, 401);
    const map = await keysMap();
    const rec = map[hashKey(raw)];
    if (!rec || rec.revokedAt) return json({ ok: false, error: "invalid_key", message: ERRORS.invalid_key }, 401);
    const burst = keyLimiter(rec.id);
    if (!burst.allowed) { res.setHeader?.("Retry-After", String(burst.retryAfter || 60)); return json({ ok: false, error: "rate_limited", message: ERRORS.rate_limited, retryAfter: burst.retryAfter }, 429); }
    const text = String(url.searchParams.get("item") || "").trim().slice(0, 300);
    const id = /^\d{6,20}$/.test(text) ? text : (/aliexpress\.[a-z.]+\/item\/(\d{6,20})\.html/i.exec(text) || [])[1] || null;
    if (!id) return json({ ok: false, error: "item_required", message: { he: "שלחו מספר פריט של אליאקספרס או קישור לעמוד הפריט.", en: "Send an AliExpress item number or a link to the item's page." } }, 400);
    const t = now();
    const usage = usageOf(await kvGet(USAGE_KEY), israelDay(t));
    const gate = allowance(usage, rec.id, { needsStore: false });
    if (!gate.allowed) { const resetsAt = nextIsraelMidnight(t); return json({ ok: false, error: gate.reason, message: ERRORS[gate.reason], resetsAt }, 429); }
    const index = await kvGet(MEMORY_INDEX_KEY);
    if (!index || index.version !== SERVE.version) return json({ ok: false, error: "memory_not_published", message: { he: "זיכרון המוצר עוד בדרך לשרת. אפשר לנסות שוב מאוחר יותר.", en: "The product memory has not reached the server yet. Try again later." } }, 503);
    const g = groupOf(id);
    const group = await kvGet(SLOTS.includes(index.slot) ? memorySlotKey(index.slot, g) : memoryGroupKey(g));
    // A group that cannot be read is not "the listing is unknown": the answer says the memory is unavailable.
    if (!group || typeof group !== "object") return json({ ok: false, error: "memory_group_unavailable", message: { he: "חלק מזיכרון המוצר אינו זמין כרגע. אפשר לנסות שוב מאוחר יותר.", en: "A part of the product memory is unavailable right now. Try again later." } }, 503);
    const booked = await reserve(rec.id, israelDay(t), { readStore: false });
    if (!booked.ok) return booked.error ? storageDown(json) : refused(booked.refuse, t, json, res);
    const next = booked.detail;
    return json({ ...publicPassport(id, group && typeof group === "object" ? group[id] : null, index.coverage || {}), usage: { today: next.keys[rec.id], perDay: FREE_KEY.perDay, resetsAt: nextIsraelMidnight(t) } });
  }

  const hooksMap = async () => { const v = await kvGet(HOOKS_KEY); return v && typeof v === "object" && !Array.isArray(v) ? v : {}; };
  const feedbackList = async () => { const v = await kvGet(FEEDBACK_KEY); return Array.isArray(v) ? v : []; };
  // Deliveries are signed with a secret derived from a server secret, the key's id and the day the webhook was set.
  const hookRoot = () => { const e = rawEnv || process.env; return e.STORE_SIGN_SECRET || e.AUTOPILOT_SECRET || ""; };
  const hookSecret = (keyId, at) => `llh_${crypto.createHmac("sha256", hookRoot()).update(`hook|${keyId}|${at}`).digest("base64url")}`;

  /**
   * 🔔 Webhook deliveries, right after the memory's new copy was switched in (called by memoryPut's activate). One
   * POST per listing the radar read since the last delivery; a redirect is never followed; a failed delivery is
   * tried again at the next run and the webhook pauses after HOOKS.maxFails in a row. Bounded by a time budget:
   * what did not fit waits for the next run and is counted, never dropped silently.
   */
  async function deliverHooks() {
    const out = { hooks: 0, sent: 0, failed: 0, waiting: 0 };
    if (!hookRoot() || typeof fetchImpl !== "function") return out;
    const hooks = await hooksMap();
    const ids = Object.keys(hooks).filter((k) => !hooks[k].paused);
    if (!ids.length) return out;
    const started = now();
    let calls = 0;
    for (const keyId of ids) {
      const h = hooks[keyId];
      out.hooks += 1;
      for (const item of h.items || []) {
        if (now() - started > HOOKS.budgetMs || calls >= HOOKS.perRun) { out.waiting += 1; continue; }
        const got = await passportOf(item).catch(() => ({}));
        const ev = hookEvent(got.passport, h.sent?.[item] || null);
        if (!ev) continue;
        const body = JSON.stringify({ ...ev, sent_at: new Date(now()).toISOString() });
        calls += 1;
        let ok = false, code = "error";
        try {
          const r = await fetchImpl(h.url, { method: "POST", redirect: "manual", headers: { "content-type": "application/json", "user-agent": "LikeLink-Webhook/1", "x-likelink-signature": `sha256=${crypto.createHmac("sha256", hookSecret(keyId, h.at)).update(body).digest("hex")}` }, body, signal: AbortSignal.timeout(HOOKS.timeoutMs) });
          code = `http_${r.status}`; ok = r.status >= 200 && r.status < 300;
        } catch (e) { code = e?.name === "TimeoutError" ? "timeout" : "error"; }
        h.last = { at: new Date(now()).toISOString(), item, result: ok ? "DELIVERED" : "FAILED", code };
        if (ok) { h.sent = { ...(h.sent || {}), [item]: ev.read_on }; h.fails = 0; h.delivered = (h.delivered || 0) + 1; out.sent += 1; }
        else { h.fails = (h.fails || 0) + 1; out.failed += 1; if (h.fails >= HOOKS.maxFails) { h.paused = true; break; } }
      }
    }
    // Only the delivery fields of hooks that still exist are written back (a webhook set or removed meanwhile wins).
    const fresh = await hooksMap();
    for (const k of ids) if (fresh[k] && fresh[k].at === hooks[k].at) fresh[k] = { ...fresh[k], sent: hooks[k].sent, fails: hooks[k].fails, delivered: hooks[k].delivered, last: hooks[k].last, ...(hooks[k].paused ? { paused: true } : {}) };
    await kvSet(HOOKS_KEY, fresh);
    return out;
  }

  /**
   * 🏢 The commercial surface (src/lib/keys/commercial.js). Views read from the memory or the board ask the store
   * nothing: their own daily allowance, and answered during the radar's morning reading. /competition and
   * /evidence are a check and an answer, projected, on the measurements' own allowance.
   */
  async function commercial(op, req, url, json, res) {
    if (op === "competition") return check(req, url, (o, st) => json(st && st !== 200 ? o : competitionView(o), st), res);
    if (op === "evidence") return answer(req, url, (o, st) => json(st && st !== 200 ? o : evidenceView(o), st), res);
    const raw = bearer(req);
    if (!raw) return json({ ok: false, error: "key_required", message: ERRORS.key_required }, 401);
    if (!isKeyShape(raw)) return json({ ok: false, error: "invalid_key", message: ERRORS.invalid_key }, 401);
    const rec = (await keysMap())[hashKey(raw)];
    if (!rec || rec.revokedAt) return json({ ok: false, error: "invalid_key", message: ERRORS.invalid_key }, 401);
    const burst = keyLimiter(rec.id);
    if (!burst.allowed) { res.setHeader?.("Retry-After", String(burst.retryAfter || 60)); return json({ ok: false, error: "rate_limited", message: ERRORS.rate_limited, retryAfter: burst.retryAfter }, 429); }
    const t = now();
    const usage = usageOf(await kvGet(USAGE_KEY), israelDay(t));
    const gate = memoryAllowance(usage, rec.id, { perDay: COMMERCIAL.memoryPerDay });
    const resetsAt = nextIsraelMidnight(t);
    if (!gate.allowed) return json({ ok: false, error: gate.reason, message: ERRORS[gate.reason], resetsAt }, 429);
    let view;
    if (op === "alerts" && req.method !== "GET") {
      // The key's own webhook: set (POST) or removed (DELETE). The signing secret is derived, shown once, never stored.
      const hooks = await hooksMap();
      if (req.method === "DELETE") { delete hooks[rec.id]; await kvSet(HOOKS_KEY, hooks); view = { ...alertsView({ site: API_ORIGIN, hook: null, ready: Boolean(hookRoot()) }), removed: true }; }
      else {
        if (!hookRoot()) return json({ ok: false, error: "alerts_not_ready", message: ERRORS.alerts_not_ready }, 503);
        const c = checkHook(await readBody(req).catch(() => null));
        if (!c.ok) return json({ ok: false, error: c.why, message: ERRORS[c.why] }, 400);
        const at = new Date(t).toISOString();
        hooks[rec.id] = { url: c.url, host: c.host, items: c.items, at, sent: {}, fails: 0, delivered: 0 };
        await kvSet(HOOKS_KEY, hooks);
        if ((await hooksMap())[rec.id]?.at !== at) return json({ ok: false, error: "read_back_failed" }, 500);
        view = { ...alertsView({ site: API_ORIGIN, hook: hooks[rec.id], ready: true }), secret: hookSecret(rec.id, at), secret_note: "Shown once. Setting the webhook again makes a new secret." };
      }
    } else if (op === "feedback" && req.method === "POST") {
      const c = checkFeedback(await readBody(req).catch(() => null));
      if (!c.ok) return json({ ok: false, error: c.why, message: ERRORS[c.why] }, 400);
      const list = await feedbackList();
      const row = { k: rec.id, item: c.item, outcome: c.outcome, note: c.note, at: new Date(t).toISOString() };
      const nextList = [row, ...list].slice(0, FEEDBACK.keep);
      await kvSet(FEEDBACK_KEY, nextList);
      const back = await feedbackList();
      if (back[0]?.at !== row.at || back[0]?.k !== rec.id) return json({ ok: false, error: "read_back_failed" }, 500);
      view = feedbackView({ stored: row, mine: back.filter((r) => r.k === rec.id).length });
    } else if (op === "feedback") view = feedbackView({ mine: (await feedbackList()).filter((r) => r.k === rec.id).length });
    else if (op === "alerts") view = alertsView({ site: API_ORIGIN, hook: (await hooksMap())[rec.id] || null, ready: Boolean(hookRoot()) });
    else if (["product", "history", "demand", "changes", "profit", "lifecycle"].includes(op)) {
      const text = String(url.searchParams.get("item") || "").trim().slice(0, 300);
      const id = /^\d{6,20}$/.test(text) ? text : (/aliexpress\.[a-z.]+\/item\/(\d{6,20})\.html/i.exec(text) || [])[1] || null;
      if (!id) return json({ ok: false, error: "item_required", message: { he: "שלחו מספר פריט של אליאקספרס או קישור לעמוד הפריט.", en: "Send an AliExpress item number or a link to the item's page." } }, 400);
      const since = String(url.searchParams.get("since") || "");
      if (op === "changes" && !/^\d{4}-\d{2}-\d{2}$/.test(since)) return json({ ok: false, error: "since_required", message: ERRORS.since_required }, 400);
      const costs = op === "profit" ? profitInput(url.searchParams) : null;
      if (costs && !costs.ok) return json({ ok: false, error: "bad_cost", field: costs.field, message: ERRORS.bad_cost }, 400);
      const got = await passportOf(id);
      // A memory that cannot be read is said as that; it is never "the listing is unknown".
      if (got.error) return json({ ok: false, error: got.error, message: { he: "זיכרון המוצר אינו זמין כרגע. אפשר לנסות שוב מאוחר יותר.", en: "The product memory is unavailable right now. Try again later." } }, got.status);
      view = op === "product" ? productView(got.passport) : op === "lifecycle" ? lifecycleView(got.passport) : op === "profit" ? profitView(got.passport, costs) : op === "demand" ? demandView(got.passport) : op === "changes" ? changesView(got.passport, since) : { ...got.passport, endpoint: "history" };
    } else if (op === "opportunities" || op === "accuracy" || op === "gap") {
      // The board exactly as a visitor without a radar subscription may read it.
      const stored = await kvGet(RADAR_BOARD_KEY).catch(() => null);
      const locked = accessOf((await kvGet("marketplace:settings").catch(() => null)) || {}, { now: t }).locked;
      const board = stored ? sanitizeBoard(locked ? teaserBoard(stored) : stored) : null;
      view = op === "accuracy" ? accuracyView(board, { now: t }) : op === "gap" ? gapView(stored ? sanitizeBoard(stored) : null, { country: url.searchParams.get("country") || "il", locked, plans: PLANS_URL }) : opportunitiesView(board, { locked, plans: PLANS_URL });
    } else view = forecastView({ plans: PLANS_URL });
    const booked = await reserve(rec.id, israelDay(t), { memory: true, perDay: COMMERCIAL.memoryPerDay });
    if (!booked.ok) return booked.error ? storageDown(json) : refused(booked.refuse, t, json, res);
    const next = booked.detail;
    return json({ ...view, usage: { memoryReadsToday: next.mem[rec.id], memoryReadsPerDay: COMMERCIAL.memoryPerDay, resetsAt } });
  }

  /**
   * ✨ The answer card as data (GET /api/v1/answer?item=<item number or item page link>&role=buy|sell|create, the
   * same key and daily allowance). It is the magic page's own answer: the same check, the same hype reading, the
   * same price record, the radar's board as a visitor without a subscription sees it, and the same pure function
   * (answerCard.js). Nothing here decides anything of its own.
   */
  async function answer(req, url, json, res) {
    const raw = bearer(req);
    if (!raw) return json({ ok: false, error: "key_required", message: ERRORS.key_required }, 401);
    if (!isKeyShape(raw)) return json({ ok: false, error: "invalid_key", message: ERRORS.invalid_key }, 401);
    const rec = (await keysMap())[hashKey(raw)];
    if (!rec || rec.revokedAt) return json({ ok: false, error: "invalid_key", message: ERRORS.invalid_key }, 401);
    const burst = keyLimiter(rec.id);
    if (!burst.allowed) { res.setHeader?.("Retry-After", String(burst.retryAfter || 60)); return json({ ok: false, error: "rate_limited", message: ERRORS.rate_limited, retryAfter: burst.retryAfter }, 429); }
    const text = String(url.searchParams.get("item") || "").trim().slice(0, 300);
    const id = /^\d{6,20}$/.test(text) ? text : (/aliexpress\.[a-z.]+\/item\/(\d{6,20})\.html/i.exec(text) || [])[1] || null;
    if (!id) return json({ ok: false, error: "item_required", message: { he: "שלחו מספר פריט של אליאקספרס או קישור לעמוד הפריט.", en: "Send an AliExpress item number or a link to the item's page." } }, 400);
    const role = String(url.searchParams.get("role") || "buy");
    if (!ANSWER.roles.includes(role)) return json({ ok: false, error: "role_invalid", message: { he: "role הוא buy, sell, create, import או agent.", en: "role is buy, sell, create, import or agent." } }, 400);

    const t = now();
    const usage = usageOf(await kvGet(USAGE_KEY), israelDay(t));
    const memoryKey = `answer|${id}`;
    const hit = remembered(memoryKey);
    const gate = allowance(usage, rec.id, { needsStore: !hit });
    if (!gate.allowed) {
      const resetsAt = nextIsraelMidnight(t);
      res.setHeader?.("Retry-After", String(Math.max(60, Math.ceil((Date.parse(resetsAt) - t) / 1000))));
      return json({ ok: false, error: gate.reason, message: ERRORS[gate.reason], resetsAt }, gate.reason === "daily_limit" ? 429 : 503);
    }
    let read = hit?.value || null;
    let measuredAt = hit ? new Date(hit.at).toISOString() : new Date(t).toISOString();
    let booked = null;
    if (!read) {
      const until = morningUntil(t);
      if (until) {
        res.setHeader?.("Retry-After", String(Math.max(60, Math.ceil((Date.parse(until) - t) / 1000))));
        return json({ ok: false, error: "radar_morning", message: ERRORS.radar_morning, until }, 503);
      }
      const busy = await storeBusy(t);
      if (busy) return busyAnswer(busy, json, res, t);
      // Counted atomically before the store is asked (as in check).
      booked = await reserve(rec.id, israelDay(t), { readStore: true });
      if (!booked.ok) return booked.error ? storageDown(json) : refused(booked.refuse, t, json, res);
      const m = magicOf();
      const checked = (await m.check(`https://www.aliexpress.com/item/${id}.html`))?.body;
      if (!checked?.ok || !checked.report) {
        const closed = checked?.reason === "store_connection_required";
        return json({ ok: false, error: closed ? "store_connection_required" : "store_not_returned", message: ERRORS[closed ? "store_connection_required" : "store_not_returned"] }, closed ? 503 : 404);
      }
      const item = checked.report.item || {};
      // The hype reading; an unread one is said as MEASURING, exactly as the page does.
      const h = await m.hype(id).catch(() => null);
      const hype = h?.ok && h.hype ? h.hype : { level: "MEASURING", lines: [] };
      // The price against the radar's public daily record (the page reads the same shard the same way).
      const shard = await fetchImpl(`${PRICES_HOME}/${priceShard(id)}.json`).then((r) => (r.ok ? r.json() : {})).catch(() => ({}));
      const series = Array.isArray(shard?.[id]) ? shard[id] : [];
      // The newest sealed price list that holds this item (the page reads the same index the same way).
      const priceIndex = await fetchImpl(`${PRICES_HOME}/index.json`).then((r) => (r.ok ? r.json() : null)).catch(() => null);
      const lastDay = series.at(-1)?.[0] || null;
      const seal = lastDay && /^[0-9a-f]{64}$/.test(String(priceIndex?.seals?.[lastDay]?.sha256 || "")) ? { d: lastDay, sha256: priceIndex.seals[lastDay].sha256 } : null;
      const deal = dealVerdict(series, { price: item.currency === "ILS" ? item.price : null, today: new Date(t).toISOString().slice(0, 10) });
      // The board as a visitor without a radar subscription sees it: whole while the launch trial is open, else the teaser.
      const stored = await kvGet(RADAR_BOARD_KEY).catch(() => null);
      const locked = accessOf((await kvGet("marketplace:settings").catch(() => null)) || {}, { now: t }).locked;
      const board = stored ? sanitizeBoard(locked ? teaserBoard(stored) : stored) : null;
      const radar = board ? radarForItem(board, { itemId: id, title: item.title }) : null;
      const site = board ? siteHotFor(board, id) : null;
      const w = Number((radar?.match === "item" ? radar.item : null)?.weekPct ?? site?.weekPct);
      const mem = await passportOf(id).catch(() => ({}));
      read = { verdict: checked.report.verdict, deal, hype, weekPct: Number.isFinite(w) ? w : null, radar: radar ? { stage: radar.stage, stageHe: radar.stageHe, he: radar.he, match: radar.match } : null,
        seal, boardDay: board?.at || null, item: { price: item.currency === "ILS" ? item.price : null, checkedAt: item.checkedAt || null }, passport: mem.passport || null };
      if (hype.level !== "MEASURING") remember(memoryKey, read);
    }
    if (!booked) {
      booked = await reserve(rec.id, israelDay(t), { readStore: false });
      if (!booked.ok) return booked.error ? storageDown(json) : refused(booked.refuse, t, json, res);
    }
    const next = booked.detail;
    return json({
      ...publicAnswer(answerCard({ ...read, role }), {
        itemId: id, measuredAt, site: API_ORIGIN, api: API_ORIGIN, usage: { today: next.keys[rec.id], perDay: FREE_KEY.perDay, resetsAt: nextIsraelMidnight(t) },
        history: historyView(read.passport), proofs: proofRows({ ...read, pricesHome: PRICES_HOME }),
      }),
      remembered: Boolean(hit),
    });
  }

  /**
   * The memory's morning run sends its serving copy here (machine auth only; anyone else gets the unknown-address
   * answer). Every row is checked; a group is written whole and read back; the index is written last.
   */
  async function memoryPut(req, json) {
    if (!isAuthorizedCron(req, [(rawEnv || process.env).AUTOPILOT_SECRET].filter(Boolean))) return json({ ok: false, error: "not_found" }, 404);
    const body = await readBody(req).catch(() => null);
    const active = await kvGet(MEMORY_INDEX_KEY);
    const servedSlot = SLOTS.includes(active?.slot) ? active.slot : null;
    // The atomic publish (14.12). `activate`: every group of the slot is read back, fingerprinted and counted
    // against what the sender says it sent; only when all 64 agree does ONE write (the index) move the readers.
    if (body?.activate && typeof body.activate === "object") {
      const a = body.activate;
      if (!SLOTS.includes(a.slot) || a.slot === servedSlot) return json({ ok: false, error: "slot_not_free" }, 409);
      const hashes = a.hashes && typeof a.hashes === "object" ? a.hashes : {};
      let rows = 0;
      for (const g of allGroups()) {
        const got = await kvGet(memorySlotKey(a.slot, g));
        if (!got || typeof got !== "object") return json({ ok: false, error: "slot_incomplete", group: g }, 409);
        if (crypto.createHash("sha256").update(groupText(got)).digest("hex") !== hashes[g]) return json({ ok: false, error: "slot_differs", group: g }, 409);
        rows += Object.keys(got).length;
      }
      if (rows !== Number(a.items)) return json({ ok: false, error: "slot_count_differs", rows }, 409);
      const c = a.coverage || {};
      await kvSet(MEMORY_INDEX_KEY, { version: SERVE.version, slot: a.slot, previousSlot: servedSlot, items: rows, coverage: { firstDay: String(c.firstDay || "").slice(0, 10), lastDay: String(c.lastDay || "").slice(0, 10), updatedAt: new Date(now()).toISOString() } });
      const back = await kvGet(MEMORY_INDEX_KEY);
      if (back?.slot !== a.slot) return json({ ok: false, error: "read_back_failed" }, 500);
      // The switch is done and stays done whatever the deliveries do.
      const hooks = await deliverHooks().catch(() => ({ error: "delivery_failed" }));
      return json({ ok: true, activated: a.slot, previous: servedSlot, rows, hooks });
    }
    const slot = body?.slot;
    if (slot !== undefined && (!SLOTS.includes(slot) || slot === servedSlot)) return json({ ok: false, error: "slot_not_free" }, 409);
    const keyOf = (g) => (slot ? memorySlotKey(slot, g) : memoryGroupKey(g));
    const groups = body && typeof body.groups === "object" && body.groups ? body.groups : {};
    let rows = 0, refused = 0;
    const written = [];
    for (const [g, value] of Object.entries(groups)) {
      if (!/^\d{2}$/.test(g) || Number(g) >= SERVE.groups || !value || typeof value !== "object") { refused += 1; continue; }
      const clean = {};
      for (const [id, row] of Object.entries(value)) { const c = groupOf(id) === g ? cleanRow(row) : null; if (c) { clean[id] = c; rows += 1; } else refused += 1; }
      await kvSet(keyOf(g), clean);
      const back = await kvGet(keyOf(g));
      if (!back || Object.keys(back).length !== Object.keys(clean).length) return json({ ok: false, error: "read_back_failed", group: g }, 500);
      written.push(g);
    }
    let indexed = false;
    // The older, in-place index write: only for a copy written without a slot. A slot is activated by `activate`.
    if (!slot && body?.index && typeof body.index === "object") {
      const c = body.index.coverage || {};
      await kvSet(MEMORY_INDEX_KEY, { version: SERVE.version, items: Number(body.index.items) || 0, coverage: { firstDay: String(c.firstDay || "").slice(0, 10), lastDay: String(c.lastDay || "").slice(0, 10), updatedAt: new Date(now()).toISOString() } });
      indexed = true;
    }
    return json({ ok: true, groups: written.length, rows, refused, indexed });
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
      if (op === "about" && req.method === "GET") {
        res.setHeader?.("Cache-Control", "public, max-age=300");
        return jsonCors(res, { ...aboutV1(API_ORIGIN), availability: uptimeView(await kvGet(UPTIME_KEY).catch(() => null)) }, 200, req);
      }
      if (op === "uptime") {
        // The guardian's outside probe reports here (machine only; anyone else gets the unknown-address answer).
        if (req.method !== "POST" || !isAuthorizedCron(req, [(rawEnv || process.env).AUTOPILOT_SECRET].filter(Boolean))) return json({ ok: false, error: "not_found" }, 404);
        const b = await readBody(req).catch(() => null);
        if (typeof b?.ok !== "boolean") return json({ ok: false, error: "bad_report" }, 400);
        const day = new Date(now()).toISOString().slice(0, 10);
        const cur = await kvGet(UPTIME_KEY).catch(() => null);
        const days = cur && typeof cur.days === "object" && cur.days ? { ...cur.days } : {};
        const d = { ok: Number(days[day]?.ok) || 0, fail: Number(days[day]?.fail) || 0 };
        if (b.ok) d.ok += 1; else d.fail += 1;
        days[day] = d;
        for (const k of Object.keys(days).sort().slice(0, -UPTIME_DAYS)) delete days[k];
        await kvSet(UPTIME_KEY, { days, lastAt: new Date(now()).toISOString(), lastOk: b.ok });
        return json({ ok: true, day, ...d });
      }
      if (op === "control") {
        // The owner's control view: the admin token or the machine secret; anyone else gets the unknown address.
        let admin = null;
        try { admin = verifyAdminToken(bearer(req)); } catch { admin = null; }
        if (req.method !== "GET" || (!admin && !isAuthorizedCron(req, [(rawEnv || process.env).AUTOPILOT_SECRET].filter(Boolean)))) return json({ ok: false, error: "not_found" }, 404);
        const [keys, usage, index, hunter, mirror, restore] = await Promise.all([kvGet(KEYS_KEY), kvGet(USAGE_KEY), kvGet(MEMORY_INDEX_KEY), kvGet(HUNTER_STATUS_KEY), kvGet(MIRROR_STATUS_KEY), kvGet(RESTORE_STATUS_KEY)]);
        return json(controlView({ keys, usage: usageOf(usage, israelDay(now())), index, hunter, mirror, restore, now: now() }));
      }
      if (op === "hunter-status") {
        // The hunter's run reports its eight statuses (machine only; anyone else: the unknown address). Words and
        // counts only; the record is cleaned, written whole and read back.
        if (req.method !== "POST" || !isAuthorizedCron(req, [(rawEnv || process.env).AUTOPILOT_SECRET].filter(Boolean))) return json({ ok: false, error: "not_found" }, 404);
        const clean = cleanHunterStatus(await readBody(req).catch(() => null), { now: now() });
        if (!clean) return json({ ok: false, error: "bad_status" }, 400);
        await kvSet(HUNTER_STATUS_KEY, clean);
        const back = await kvGet(HUNTER_STATUS_KEY);
        if (back?.reportedAt !== clean.reportedAt) return json({ ok: false, error: "read_back_failed" }, 500);
        return json({ ok: true, day: clean.day, business: clean.statuses.BUSINESS_STATUS });
      }
      if (op === "restore-status") {
        // The restore drill reports what it proved (machine only; anyone else: the unknown address): per file, the
        // bytes equal the source's, the file opened with its key, its contents checked. Cleaned, written, read back.
        if (req.method !== "POST" || !isAuthorizedCron(req, [(rawEnv || process.env).AUTOPILOT_SECRET].filter(Boolean))) return json({ ok: false, error: "not_found" }, 404);
        const clean = cleanRestoreStatus(await readBody(req).catch(() => null), { now: now() });
        if (!clean) return json({ ok: false, error: "bad_status" }, 400);
        await kvSet(RESTORE_STATUS_KEY, clean);
        const back = await kvGet(RESTORE_STATUS_KEY);
        if (back?.at !== clean.at) return json({ ok: false, error: "read_back_failed" }, 500);
        return json({ ok: true, files: clean.files.length });
      }
      if ([...COMMERCIAL.memory, ...COMMERCIAL.store].includes(op)) {
        const allowed = op === "alerts" ? ["GET", "POST", "DELETE"] : op === "feedback" ? ["GET", "POST"] : ["GET"];
        if (!allowed.includes(req.method)) return json({ ok: false, error: "method_not_allowed" }, 405);
        return await commercial(op, req, url, json, res);
      }
      if (op === "forecasts") {
        return json({ ok: false, error: "forecasts_paid_only", message: ERRORS.forecasts_paid_only, plans: PLANS_URL }, 402);
      }
      if (op === "passport") {
        if (req.method !== "GET") return json({ ok: false, error: "method_not_allowed" }, 405);
        return await passport(req, url, json, res);
      }
      if (op === "answer") {
        if (req.method !== "GET") return json({ ok: false, error: "method_not_allowed" }, 405);
        return await answer(req, url, json, res);
      }
      if (op === "item-history") {
        // The check page's "history" button: the listing's passport from the product memory, for a visitor of the
        // site (no key). It asks the store nothing; ten a minute per visitor; the same facts a key holder reads.
        if (req.method !== "GET") return json({ ok: false, error: "method_not_allowed" }, 405);
        const hid = String(url.searchParams.get("item") || "");
        if (!/^\d{6,20}$/.test(hid)) return json({ ok: false, error: "item_required" }, 400);
        const v = visitorLimiter(`history|${clientIp(req)}`);
        if (!v.allowed) { res.setHeader?.("Retry-After", String(v.retryAfter || 60)); return json({ ok: false, error: "rate_limited", retryAfter: v.retryAfter }, 429); }
        const got = await passportOf(hid);
        if (got.error) return json({ ok: false, error: got.error }, got.status);
        return json(got.passport);
      }
      if (op === "memory-state") {
        // The machine asks which slot is served before it writes the other one (anyone else: the unknown address).
        if (req.method !== "GET" || !isAuthorizedCron(req, [(rawEnv || process.env).AUTOPILOT_SECRET].filter(Boolean))) return json({ ok: false, error: "not_found" }, 404);
        const idx = await kvGet(MEMORY_INDEX_KEY);
        return json({ ok: true, slot: SLOTS.includes(idx?.slot) ? idx.slot : null, write: otherSlot(SLOTS.includes(idx?.slot) ? idx.slot : "b"), items: Number(idx?.items) || 0, coverage: idx?.coverage || null });
      }
      if (op === "memory-put") {
        if (req.method !== "POST") return json({ ok: false, error: "not_found" }, 404);
        return await memoryPut(req, json);
      }
      if (op === "store-lease") {
        // The machine's door only (anyone else: the unknown address).
        if (req.method !== "POST" || !isAuthorizedCron(req, [(rawEnv || process.env).AUTOPILOT_SECRET].filter(Boolean))) return json({ ok: false, error: "not_found" }, 404);
        const b = (await readBody(req).catch(() => null)) || {};
        const holder = String(b.holder || "");
        if (!LEASE_HOLDERS.includes(holder)) return json({ ok: false, error: "holder_unknown" }, 400);
        const t = now();
        const minutes = Math.max(1, Math.min(LEASE_MAX_MINUTES, Number(b.minutes) || 90));
        const r = await update(STORE_LEASE_KEY, (row) => {
          const holders = { ...(objOf(row).holders || {}) };
          for (const [k, v] of Object.entries(holders)) if (!(Date.parse(v) > t)) delete holders[k];
          if (b.release === true) delete holders[holder];
          else holders[holder] = new Date(t + minutes * 60_000).toISOString();
          return { value: { holders, at: new Date(t).toISOString() } };
        });
        if (!r.ok) return storageDown(json);
        return json({ ok: true, holder, released: b.release === true, until: leaseUntil(r.value, t) });
      }
      if (op === "check") {
        if (req.method !== "GET") return json({ ok: false, error: "method_not_allowed" }, 405);
        return await check(req, url, json, res);
      }
      // ⚡ An instant key with no account and no e-mail (/api-keys; the owner, 16.12): the terms accepted on the page,
      // at most 2 a day per address (counted as 24 hex of SHA-256, the address never kept), stored as its hash only.
      if (op === "instant") {
        if (req.method !== "POST") return json({ ok: false, error: "method_not_allowed" }, 405);
        const body = (await readBody(req).catch(() => null)) || {};
        if (body.accept !== true || body.terms !== KEY_TERMS.version) return json({ ok: false, error: "terms_required", terms: KEY_TERMS.version }, 428);
        const t = now();
        const day = israelDay(t);
        const who = crypto.createHash("sha256").update(`instant|${day}|${(rawEnv || process.env).AUTOPILOT_SECRET || ""}|${addressBucket(clientIp(req))}`).digest("hex").slice(0, 24);
        const dayKey = `keys:instant:${day}`;
        // A reservation is a token in the day's row (`_res`), written in the same compare-and-swap as the counts; the key
        // record carries the token. A token older than RESERVE_STALE_MS with no key holding it is given back here, by
        // any later request, in that same single compare-and-swap: a return that failed once is never lost, and a
        // return happens at most once (the token is removed with it).
        const token = crypto.randomBytes(8).toString("hex");
        const known = await readV(KEYS_KEY).catch(() => null);
        const claimed = known?.ok ? new Set(Object.values(objOf(known.value)).map((r) => r?.res).filter(Boolean)) : null;
        const counted = await update(dayKey, (c) => {
          const counts = { ...objOf(c) };
          const res = { ...objOf(counts._res) };
          if (claimed) for (const [tk, r] of Object.entries(res)) {
            if (!(t - Number(r?.t) > RESERVE_STALE_MS)) continue;
            if (!claimed.has(tk)) {
              counts[r.w] = Math.max(0, (Number(counts[r.w]) || 0) - 1);
              counts._all = Math.max(0, (Number(counts._all) || 0) - 1);
            }
            delete res[tk];
          }
          if ((Number(counts._all) || 0) >= INSTANT_ALL_PER_DAY) return { refuse: "instant_daily_capacity" };
          if ((Number(counts[who]) || 0) >= INSTANT_PER_DAY) return { refuse: "instant_limit" };
          res[token] = { w: who, t };
          return { value: { ...counts, [who]: (Number(counts[who]) || 0) + 1, _all: (Number(counts._all) || 0) + 1, _res: res } };
        });
        if (counted.refuse === "instant_daily_capacity") return json({ ok: false, error: "instant_daily_capacity", message: "Today's instant keys are all issued. New keys open at midnight, Israel time." }, 429);
        if (counted.refuse === "instant_limit") return json({ ok: false, error: "instant_limit", message: "Two instant keys a day from one address. Keep the key you have: it renews its 50 requests every day." }, 429);
        if (!counted.ok) return storageDown(json);
        const raw = newFreeKey();
        const id = `fk_${crypto.randomBytes(6).toString("hex")}`;
        const rec = { id, prefix: raw.slice(0, 8), userId: null, anon: true, createdAt: new Date(t).toISOString(), terms: KEY_TERMS.version, res: token };
        // Added to the map by compare-and-swap: a key another request added a moment before is never written over.
        // No key is ever removed to make room (the terms give a key no end date): a full store refuses new keys.
        const added = await update(KEYS_KEY, (m) => {
          const cur = objOf(m);
          if (Object.values(cur).filter((r) => r?.anon && !r.trial).length >= INSTANT_STORE_MAX) return { refuse: "instant_store_full" };
          return { value: { ...cur, [hashKey(raw)]: rec } };
        });
        const settle = (giveBack) => update(dayKey, (c) => {
          const counts = { ...objOf(c) };
          const res = { ...objOf(counts._res) };
          if (!res[token]) return null; // already settled: nothing done twice
          delete res[token];
          if (giveBack) { counts[who] = Math.max(0, (Number(counts[who]) || 0) - 1); counts._all = Math.max(0, (Number(counts._all) || 0) - 1); }
          return { value: { ...counts, _res: res } };
        }).catch(() => ({ ok: false }));
        if (!added.ok) {
          // The save failed or its answer was lost. If the key is in the map after all, its token keeps the allowance
          // (a later sweep drops only the token); else the allowance goes back now, or by the next request's sweep.
          const back = await settle(true);
          const released = back.ok === true;
          const how = released
            ? { he: "המכסה של היום הוחזרה.", en: "Today's allowance was given back." }
            : { he: "המכסה נרשמה להחזרה, והיא תוחזר אוטומטית בבקשה הבאה למפתח.", en: "The allowance is recorded for return and is given back automatically with the next key request." };
          if (added.refuse === "instant_store_full") return json({ ok: false, error: "instant_store_full", released, pending_return: !released, message: { he: `מכסת המפתחות המיידיים מלאה. מפתחות שכבר הונפקו ממשיכים לעבוד. ${how.he}`, en: `Instant keys are at capacity. Keys already issued keep working. ${how.en}` } }, 503);
          return json({ ok: false, error: "storage_unavailable", released, pending_return: !released, message: { he: `המפתח לא נשמר, ולכן לא נוצר. ${how.he} אפשר לנסות שוב בעוד דקה.`, en: `The key could not be saved, so none was issued. ${how.en} Try again in a minute.` } }, 503);
        }
        await settle(false); // best effort: a token left here is dropped by a later sweep, since its key exists
        return json({ ok: true, id, key: raw, prefix: raw.slice(0, 8), perDay: FREE_KEY.perDay, mcp: "https://likelink.ai/mcp" }, 201);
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
          // Only this user's live key is closed, inside one compare-and-swap; every other key stays as stored.
          let closed = null;
          const r = await update(KEYS_KEY, (m) => { const cur = objOf(m); const l = liveOf(cur, who.userId); if (!l) return { refuse: "not_found" }; closed = l[1].id; return { value: { ...cur, [l[0]]: { ...l[1], revokedAt: at } } }; });
          if (r.refuse === "not_found") return json({ ok: false, error: "not_found" }, 404);
          if (!r.ok) return storageDown(json);
          return json({ ok: true, revoked: closed });
        }
        // create: the terms of this version, accepted on the page; a new key replaces the live one.
        if (body.accept !== true || body.terms !== KEY_TERMS.version) return json({ ok: false, error: "terms_required", terms: KEY_TERMS.version }, 428);
        const raw = newFreeKey();
        const id = `fk_${crypto.randomBytes(6).toString("hex")}`;
        let replaced = null;
        const r = await update(KEYS_KEY, (m) => {
          const cur = { ...objOf(m) };
          const l = liveOf(cur, who.userId);
          replaced = l ? l[1].id : null;
          if (l) cur[l[0]] = { ...l[1], revokedAt: at };
          cur[hashKey(raw)] = { id, prefix: raw.slice(0, 8), userId: who.userId, createdAt: at, terms: KEY_TERMS.version };
          return { value: cur };
        });
        if (!r.ok) return storageDown(json);
        const back = await keysMap();
        if (!back[hashKey(raw)]) return json({ ok: false, error: "storage_failed" }, 500);
        // The raw key is returned ONCE and never stored.
        return json({ ok: true, id, key: raw, prefix: raw.slice(0, 8), replaced, perDay: FREE_KEY.perDay }, 201);
      }
      return json({ ok: false, error: "not_found" }, 404);
    } catch {
      return json({ ok: false, error: "internal_server_error" }, 500);
    }
  };
}

let defaultHandler = null;
/** The key id for a raw key, or null (live keys only). Used by the MCP server's gate. */
export async function keyIdOf(raw) {
  const { kvGet } = await import("../store.mjs");
  const map = (await kvGet(KEYS_KEY)) || {};
  const rec = map[hashKey(raw)];
  return rec && !rec.revokedAt ? rec.id : null;
}

/**
 * The MCP trial's own key: derived from the machine secret (never stored in the clear), its record added once. Every
 * anonymous trial check goes through it, so the trial as a whole has the free key's 50 store readings a day.
 */
export async function ensureTrialKey(env = process.env) {
  const secret = env.AUTOPILOT_SECRET || "";
  if (!secret) return null;
  const raw = `${FREE_KEY.prefix}${crypto.createHmac("sha256", secret).update("likelink-mcp-trial-key").digest("base64url")}`;
  const { kvReadVersioned, kvSwapVersioned } = await import("../autopilot.mjs");
  // Added by compare-and-swap only; a failed read writes nothing (an unread map is never written back empty).
  for (let i = 0; i < 6; i++) {
    const cur = await kvReadVersioned(KEYS_KEY).catch(() => null);
    if (!cur?.ok) return raw;
    const map = cur.value && typeof cur.value === "object" && !Array.isArray(cur.value) ? cur.value : {};
    if (map[hashKey(raw)]) return raw;
    const next = { ...map, [hashKey(raw)]: { id: TRIAL_KEY_ID, prefix: raw.slice(0, 8), userId: null, anon: true, trial: true, createdAt: new Date().toISOString(), terms: KEY_TERMS.version } };
    if (await kvSwapVersioned(KEYS_KEY, next, cur.version).catch(() => false)) return raw;
  }
  return raw;
}

export default async function keysHandler(req, res) {
  if (!defaultHandler) {
    const [{ kvGet, kvSet }, { verifyToken }, { verifyAdminToken }, magicModule] = await Promise.all([import("../store.mjs"), import("./authVerify.js"), import("./adminAuth.js"), import("./magicHandler.mjs")]);
    const { kvReadVersioned, kvSwapVersioned } = await import("../autopilot.mjs");
    defaultHandler = createKeysHandler({ kvGet, kvSet, verifyToken, verifyAdminToken, magic: magicModule.default, read: kvReadVersioned, swap: kvSwapVersioned });
  }
  return defaultHandler(req, res);
}
