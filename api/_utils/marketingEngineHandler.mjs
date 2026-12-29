import { photoCurrent } from "../../src/lib/growth/channelPhotoAge.js";
// Autonomous Marketing Engine API. It is served through api/store.mjs
// (?mode=growth-engine) to stay within the Vercel Hobby 12-function limit.
//
//   GET  ?mode=growth-engine&op=status[&scope=platform]   public: counts + proof ids only
//   GET  ?mode=growth-engine&op=status                    session: own studio, full log
//   POST ?mode=growth-engine&op=run      { scope? }       cron bearer (platform + enabled studios),
//                                                         admin/owner (any), session (own studio)
//   POST ?mode=growth-engine&op=affiliate-choose { items:[{id,category?,link?}] }  AUTOPILOT_SECRET: the owner's trend-board picks → her studio
//   POST ?mode=growth-engine&op=enable|disable|pause|resume|settings { scope?, settings? }
//
// Identity comes only from the server: a cron bearer (CRON_SECRET /
// AUTOPILOT_SECRET), an admin token, or a Supabase session (→ the studio with
// the same e-mail). A studio's plan comes from its server-verified
// subscription (resolveEntitlement). The engine quota is ENGINE_QUOTA_KEY
// from src/lib/plans.js. Credentials never leave the server; public output
// carries no captions, links to private data, e-mails or env names.
import { readBody } from "./readBody.mjs";
import { jsonCors, isApprovedOrigin } from "./cors.js";
import { isAuthorizedCron } from "./cronAuth.mjs";
import { resolveEntitlement, pickSubscription } from "../../src/lib/discovery/entitlements.js";
import { PLATFORM_SCOPE, studioScope, parseScope, sanitizeSettings, ENGINE_QUOTA_KEY, KEYS } from "../../src/lib/growth/marketingEngine.js";
import { runCycle, setControl, engineView, engineSweep } from "../../src/lib/cloud/marketingEngineRunner.js";
import { planIncluding } from "../../src/lib/discovery/quotas.js";
import { aeStatus, importHotProducts, importChosenItems, repairSharedLinks } from "./aliexpressAffiliate.mjs";
import { sharedAffiliateLinks } from "../../src/lib/discovery/catalogIntegrity.js";
import { growthMetrics } from "../../src/lib/growth/metrics.js";
import { productTelemetry } from "../../src/lib/growth/productTelemetry.js";

const norm = (v) => String(v || "").trim().toLowerCase();
const CONTROL_OPS = new Set(["enable", "disable", "pause", "resume", "settings"]);

function header(req, name) {
  const h = req.headers;
  if (h && typeof h.get === "function") return h.get(name) || "";
  return h?.[name] || "";
}

export function createMarketingEngineHandler({
  kvGet, kvSet, verifyToken, verifyAdminToken, env = process.env, now = () => Date.now(),
  requestVideo = null, channelCredentials = null, publishPost = null, cronAuthorized = (req) => isAuthorizedCron(req, [env.AUTOPILOT_SECRET]),
  rateMap = new Map(), fetchImpl = (...a) => fetch(...a),
  // The strict versioned read for the API metrics (null when unread); production uses autopilot.mjs's kvReadVersioned.
  readVersioned = null,
}) {
  const json = (res, obj, status, req) => jsonCors(res, obj, status, req, { allowMethods: ["GET", "POST", "OPTIONS"], allowHeaders: ["content-type", "authorization"] });

  function rateAllowed(key, max = 6) {
    const t = now();
    const win = (rateMap.get(key) || []).filter((x) => t - x < 60000);
    if (win.length >= max) return false;
    win.push(t); rateMap.set(key, win);
    return true;
  }

  async function identify(req) {
    const token = String(header(req, "authorization") || "").replace(/^Bearer\s+/i, "").trim();
    if (!token) return null;
    let admin = null;
    try { admin = verifyAdminToken(token); } catch { admin = null; }
    if (admin) return { admin: true, platformOwner: true, marketerIds: [], userId: null };
    const user = await verifyToken(token).catch(() => null);
    const email = norm(user?.email);
    if (!email) return null;
    // store.mjs kvGet merges the server-only private fields (createPrivateKv), so e-mails resolve here only.
    const marketers = await kvGet("marketplace:marketers", []);
    const mine = (Array.isArray(marketers) ? marketers : []).filter((m) => m && norm(m.email) === email).map((m) => String(m.id));
    const platformOwner = Boolean(norm(env.OWNER_EMAIL) && norm(env.OWNER_EMAIL) === email);
    return { admin: false, platformOwner, marketerIds: mine, userId: String(user.id || "") };
  }

  async function studioEntitlement({ userId, platformOwner }) {
    if (platformOwner) return resolveEntitlement({ isPlatformOwner: true, now: now() });
    const subs = await kvGet("marketplace:subscriptions", []);
    return resolveEntitlement({ subscription: pickSubscription(subs, userId, now()), now: now() });
  }

  const deps = (entitlement, trigger) => ({
    kvGet, kvSet, env, now: now(), entitlement, trigger,
    requestVideo, channelCredentials: channelCredentials ? (scope) => channelCredentials({ kvGet, env, scope }) : null, publishPost,
  });

  /** The scope the caller may act on, or an error. */
  function resolveScope(who, wanted) {
    const w = String(wanted || "").trim();
    if (w === PLATFORM_SCOPE) return who.admin || who.platformOwner ? { scopeKey: PLATFORM_SCOPE } : { error: "platform_scope_owner_only", status: 403 };
    const parsed = w ? parseScope(w) : null;
    const marketerId = parsed?.kind === "studio" ? parsed.marketerId : who.marketerIds[0];
    if (!marketerId) return { error: "marketer_not_found", status: 403 };
    if (!who.admin && !who.marketerIds.includes(marketerId)) return { error: "not_your_studio", status: 403 };
    return { scopeKey: studioScope(marketerId) };
  }

  return async function marketingEngineHandler(req, res) {
    if (req.method === "OPTIONS") { json(res, { ok: true }, 200, req); return; }
    const origin = header(req, "origin");
    if (origin && !isApprovedOrigin(origin)) { json(res, { ok: false, error: "origin_not_allowed" }, 403, req); return; }
    const url = new URL(req.url, "https://x");
    const op = url.searchParams.get("op") || "status";
    try {
      // ── cron: platform + every enabled studio (each with its own verified plan) ──
      if (req.method === "POST" && op === "run" && cronAuthorized(req)) {
        // 1.12: no blind daily import — products join only through the trend shelf's gate (storeGate.js) or the
        // owner's own picks; the engine runs on the shop as it is.
        const affiliate = { ok: true, outcome: "SHELF_GATE_ONLY" };
        const out = { ...(await engineSweep({ kvGet, kvSet, env, now: now(), requestVideo, channelCredentials, publishPost })), affiliate };
        json(res, out, 200, req);
        return;
      }

      // 🛡️ The Radar Guardian: run (cron), the repository's report (cron, from the GitHub workflow), the public line
      // (counts only) and the full report (the owner / admin).
      if (req.method === "POST" && op === "guard-run" && cronAuthorized(req)) {
        const { runGuard } = await import("../../src/lib/cloud/guardRunner.js");
        json(res, await runGuard({ kvGet, kvSet, env, fetchImpl, now: now() }), 200, req);
        return;
      }
      if (req.method === "POST" && op === "guard-repo" && cronAuthorized(req)) {
        const body = (await readBody(req).catch(() => null)) || {};
        const failed = (Array.isArray(body.failed) ? body.failed : []).slice(0, 20).map((f) => ({ check: String(f?.check || "").slice(0, 60), detail: String(f?.detail || "").slice(0, 160) }));
        const repo = { at: new Date(now()).toISOString(), state: failed.length ? "ATTENTION" : "OK", passed: Number(body.passed) || 0, failed, sha: String(body.sha || "").slice(0, 40) };
        await kvSet("guard:repo", repo);
        json(res, { ok: true, state: repo.state }, 200, req);
        return;
      }
      // 🖼️ The channel's clean photos (channelCard.js, the owner, 1.12): the runner asks which items the channel engine
      // would post next (cron), reads their photos for words, and saves the one clean photo per item (cron).
      if (req.method === "GET" && op === "channel-candidates" && cronAuthorized(req)) {
        const { planChannels } = await import("../../src/lib/growth/channelEngine.js");
        const owner = env.MARKETPLACE_SINGLE_OWNER_ID || "msd6go4kff49s5";
        const [board, products, hist, photos] = await Promise.all([kvGet("radar:board", null), kvGet("marketplace:products", []), kvGet(`channel:history:${owner}`, []), kvGet("channel:photos", null)]);
        if (!board || !Array.isArray(board.concepts)) { json(res, { ok: false, error: "radar_board_missing" }, 200, req); return; }
        const mine = (Array.isArray(products) ? products : []).filter((p) => p.marketerId === owner);
        const plan = planChannels(board, mine, { telegram: Array.isArray(hist) ? hist : [] }, { now: now() });
        const known = photos && typeof photos === "object" ? photos : {};
        // ✨ The dupe lane's look-alikes need their clean photo too (dupeLane.js): the main lane first, then up to 20 dupes.
        const { dupePlan } = await import("../../src/lib/growth/dupeLane.js");
        const dupes = dupePlan(board, mine, { now: now() }).ranked.filter((c) => c.itemId).slice(0, 20);
        const denied = await kvGet("guard:blocklist", []);
        const seen = new Set(Array.isArray(denied) ? denied.map(String) : []);
        const births = ((await kvGet("hunter:birth-dupes", null))?.items || []).slice(0, 10).map((x) => ({ itemId: x.itemId, image: x.image, lane: "dupe" }));
        const shelf = ((await kvGet("shelf:dupes", null))?.items || []).slice(0, 30).map((x) => ({ itemId: x.itemId, image: x.image, lane: "dupe" }));
        // 9.12: the owner's channel posts dupes only, so the dupes' photos are read first.
        const items = [...dupes, ...shelf, ...births, ...plan.ranked.filter((c) => c.itemId).slice(0, 40)].filter((c) => /^\d{6,20}$/.test(String(c.itemId)) && !seen.has(String(c.itemId)) && seen.add(String(c.itemId))).map((c) => ({ itemId: String(c.itemId), image: c.image || null, checked: photoCurrent(known[String(c.itemId)], now()), lane: c.lane === "dupe" ? "dupe" : "main" }));
        json(res, { ok: true, board: String(board.at || "").slice(0, 16), items }, 200, req);
        return;
      }
      if (req.method === "POST" && op === "channel-photos" && cronAuthorized(req)) {
        const body = (await readBody(req).catch(() => null)) || {};
        const cur = (await kvGet("channel:photos", null)) || {};
        const keep = now() - 21 * 86_400_000;
        const next = {};
        for (const [id, e] of Object.entries(cur)) if (Date.parse(e?.at || "") >= keep) next[id] = e;
        for (const [id, e] of Object.entries(body.photos || {}).slice(0, 80)) {
          if (!/^\d{6,20}$/.test(id)) continue;
          const store = (u) => /^https:\/\/(?:[a-z0-9-]+\.)*(?:alicdn|aliexpress-media|aliexpress)\.com\//i.test(String(u || "")) && String(u).length <= 500;
          const url = store(e?.url) ? String(e.url) : null;
          // Every clean photo of the item (up to 6, the album of a deals-group post), store hosts only.
          const urls = url ? [...new Set([url, ...(Array.isArray(e?.urls) ? e.urls : []).filter(store).map(String)])].slice(0, 6) : [];
          next[id] = { url, urls, at: new Date(now()).toISOString(), reason: url ? null : String(e?.reason || "no_clean_photo").slice(0, 40) };
        }
        await kvSet("channel:photos", next);
        json(res, { ok: true, saved: Object.keys(next).length, clean: Object.values(next).filter((e) => e.url).length }, 200, req);
        return;
      }
      // 👶→🛍️ The hunter's ready birth dupes (the hunter's birthDupe.js): a newborn thing's look-alike whose orders the
      // hunter measured rising over days. Cron only; ≤ 20 items, item numbers and store hosts only.
      if (req.method === "POST" && op === "birth-dupes" && cronAuthorized(req)) {
        const body = (await readBody(req).catch(() => null)) || {};
        const host = (u) => /^https:\/\/(?:[a-z0-9-]+\.)*(?:alicdn|aliexpress-media|aliexpress)\.com\//i.test(String(u || "")) && String(u).length <= 500;
        const items = (Array.isArray(body.items) ? body.items : []).slice(0, 20)
          .filter((x) => /^\d{6,20}$/.test(String(x?.itemId || "")))
          .map((x) => ({ itemId: String(x.itemId), title: String(x.title || "").slice(0, 160), image: host(x.image) ? String(x.image) : null, birth: String(x.birth || "").slice(0, 60), weekPct: Number.isFinite(Number(x.weekPct)) ? Number(x.weekPct) : null, orders: Number.isFinite(Number(x.orders)) ? Number(x.orders) : null }));
        await kvSet("hunter:birth-dupes", { at: new Date(now()).toISOString(), items });
        json(res, { ok: true, saved: items.length }, 200, req);
        return;
      }
      // ✨ The trend shelf's dupes of the morning (shelf-pick.mjs channelDupes; the owner, 9.12: the channel posts every
      // hot dupe in the world, renewed each day). Cron only; ≤ 30 items, item numbers and store hosts only.
      if (req.method === "POST" && op === "shelf-dupes" && cronAuthorized(req)) {
        const body = (await readBody(req).catch(() => null)) || {};
        const host = (u) => /^https:\/\/(?:[a-z0-9-]+\.)*(?:alicdn|aliexpress-media|aliexpress)\.com\//i.test(String(u || "")) && String(u).length <= 500;
        const items = (Array.isArray(body.items) ? body.items : []).slice(0, 30)
          .filter((x) => /^\d{6,20}$/.test(String(x?.itemId || "")))
          .map((x) => ({ itemId: String(x.itemId), title: String(x.title || "").slice(0, 160), image: host(x.image) ? String(x.image) : null, look: String(x.look || "").slice(0, 40), lookHe: String(x.lookHe || "").slice(0, 60), weekPct: Number.isFinite(Number(x.weekPct)) ? Number(x.weekPct) : null, orders: Number.isFinite(Number(x.orders)) ? Number(x.orders) : null }));
        await kvSet("shelf:dupes", { at: new Date(now()).toISOString(), items });
        json(res, { ok: true, saved: items.length }, 200, req);
        return;
      }
      if (req.method === "GET" && op === "guard-status") {
        const { publicStatus } = await import("../../src/lib/guard/guardian.js");
        json(res, { ok: true, guard: publicStatus(await kvGet("guard:report", null), { now: now() }) }, 200, req);
        return;
      }

      if (req.method === "GET" && op === "affiliate-status") {
        const last = await kvGet("affiliate:aliexpress:last", null);
        json(res, { ok: true, provider: "aliexpress_affiliate_api", configured: aeStatus(env).configured, last }, 200, req);
        return;
      }

      // The owner's picks from the trend board ("Add trend products", AUTOPILOT_SECRET):
      // exactly these items, re-read on the server from her affiliate account.
      if (req.method === "POST" && op === "affiliate-choose" && cronAuthorized(req)) {
        const body = (await readBody(req).catch(() => null)) || {};
        const out = await importChosenItems(Array.isArray(body.items) ? body.items : [], { kvGet, kvSet, env, fetchImpl, now: now() });
        json(res, out, out.status || 200, req);
        return;
      }

      const who = await identify(req);
      if (req.method === "GET" && op === "guard-report") {
        if (!who || !(who.admin || who.platformOwner)) { json(res, { ok: false, error: who ? "owner_only" : "authentication_required" }, who ? 403 : 401, req); return; }
        json(res, { ok: true, report: await kvGet("guard:report", null), log: ((await kvGet("guard:log", [])) || []).slice(0, 30) }, 200, req);
        return;
      }

      // The owner's affiliate account (platform owner / admin, or cron above).
      if (req.method === "POST" && (op === "affiliate-import" || op === "affiliate-repair")) {
        if (!who || !(who.admin || who.platformOwner)) { json(res, { ok: false, error: who ? "owner_only" : "authentication_required" }, who ? 403 : 401, req); return; }
        const out = op === "affiliate-import"
          ? await importHotProducts({ kvGet, kvSet, env, fetchImpl, now: now(), limit: 8 })
          : await repairSharedLinks({ kvGet, kvSet, env, fetchImpl, now: now(), sharedAffiliateLinks });
        json(res, out.ok ? out : { ...out, missing: who.admin || who.platformOwner ? out.missing : undefined }, out.status || 200, req);
        return;
      }

      // The owner's five numbers from production records only (src/lib/growth/metrics.js):
      // visits, sources, product views, exits to the store, real orders and commission.
      if (req.method === "GET" && op === "metrics") {
        if (!who || !(who.admin || who.platformOwner)) { json(res, { ok: false, error: who ? "owner_only" : "authentication_required" }, who ? 403 : 401, req); return; }
        const [funnel, clicks, earnings, products] = await Promise.all([
          kvGet("marketplace:funnel", []), kvGet("marketplace:clicks", []),
          kvGet("affiliate:earnings", null), kvGet("marketplace:products", []),
        ]);
        // 🔑 The API's own rows (keys issued, keys in use, MCP calls; counts only, src/lib/growth/apiMetrics.js).
        // Strict reads: a row that could not be read is null (said as unread), a row never written is undefined.
        const { apiMetrics, lastDays } = await import("../../src/lib/growth/apiMetrics.js");
        const reader = readVersioned || (await import("../autopilot.mjs")).kvReadVersioned;
        const t = now();
        const strict = async (k) => { const r = await reader(k).catch(() => ({ ok: false })); return !r?.ok ? null : r.found ? r.value : undefined; };
        const names = lastDays(t, 7).flatMap((d) => [`keys:instant:${d}`, `mcp:trial:${d}`, `mcp:usage:${d}`]);
        const [keysMapRow, usageRow, dbUsage, ...dayRows] = await Promise.all([strict("keys:free"), strict("keys:free:usage"), strict("ops:usage"), ...names.map(strict)]);
        const rows = Object.fromEntries(names.map((k, i) => [k, dayRows[i]]));
        json(res, { ok: true, ...growthMetrics({ funnel, clicks, earnings, products, now: t }), api: apiMetrics({ keys: keysMapRow, usage: usageRow, rows, now: t }),
          // Read volume from the database's own statistics (supabase/ops/usage_watch.sql): a proxy, never bytes.
          db_reads: dbUsage && typeof dbUsage === "object" ? dbUsage : null }, 200, req);
        return;
      }

      // 🖱️ The channel's real clicks (src/lib/growth/clickLedger.js; the owner, 9.12): every sent post with the time it
      // went out, what the radar measured then, its presses at 1/3/7 days and the item's orders in the store's report.
      if (req.method === "GET" && op === "channel-results") {
        if (!who || !(who.admin || who.platformOwner)) { json(res, { ok: false, error: who ? "owner_only" : "authentication_required" }, who ? 403 : 401, req); return; }
        const { channelResults } = await import("../../src/lib/growth/clickLedger.js");
        const owner = env.MARKETPLACE_SINGLE_OWNER_ID || "msd6go4kff49s5";
        const [history, ledger, earnings] = await Promise.all([kvGet(`channel:history:${owner}`, []), kvGet("channel:clicks", {}), kvGet("affiliate:earnings", null)]);
        json(res, { ok: true, posts: channelResults(history, ledger, earnings, { now: now() }) }, 200, req);
        return;
      }

      // Per-product numbers (src/lib/growth/productTelemetry.js): views, visits, exits, video plays and
      // completions, shares, saves, real orders and the store's estimated commission; what is not on
      // our servers (likes/comments/views on the networks) is BLOCKED with the missing connection.
      if (req.method === "GET" && op === "product-metrics") {
        if (!who || !(who.admin || who.platformOwner)) { json(res, { ok: false, error: who ? "owner_only" : "authentication_required" }, who ? 403 : 401, req); return; }
        const [clicks, engagement, funnel, earnings, products] = await Promise.all([
          kvGet("marketplace:clicks", []), kvGet("marketplace:engagement", []), kvGet("marketplace:funnel", []),
          kvGet("affiliate:earnings", null), kvGet("marketplace:products", []),
        ]);
        const days = Math.min(90, Math.max(1, Number(url.searchParams.get("days")) || 30));
        json(res, { ok: true, ...productTelemetry({ clicks, engagement, funnel, earnings, products, igConfigured: Boolean(env.IG_USER_ID && env.IG_ACCESS_TOKEN), now: now(), days }) }, 200, req);
        return;
      }

      if (req.method === "GET" && op === "status") {
        const wanted = url.searchParams.get("scope");
        if (!who || wanted === PLATFORM_SCOPE && !(who.admin || who.platformOwner)) {
          if (wanted && wanted !== PLATFORM_SCOPE) { json(res, { ok: false, error: "authentication_required" }, 401, req); return; }
          json(res, await engineView({ kvGet, scopeKey: PLATFORM_SCOPE, full: false, now: now() }), 200, req);
          return;
        }
        const sc = resolveScope(who, wanted);
        if (sc.error) { json(res, { ok: false, error: sc.error }, sc.status, req); return; }
        const ent = sc.scopeKey === PLATFORM_SCOPE ? resolveEntitlement({ isPlatformOwner: true, now: now() }) : await studioEntitlement(who);
        const view = await engineView({ kvGet, scopeKey: sc.scopeKey, full: true, entitlement: ent, now: now() });
        json(res, { ...view, plan: ent.plan, planStatus: ent.status, upgrade: view.quota?.allowed === false ? planIncluding(ENGINE_QUOTA_KEY) : null }, 200, req);
        return;
      }

      if (req.method !== "POST") { json(res, { ok: false, error: "method_not_allowed" }, 405, req); return; }
      if (!who) { json(res, { ok: false, error: "authentication_required" }, 401, req); return; }
      const body = (await readBody(req).catch(() => null)) || {};
      const sc = resolveScope(who, body.scope);
      if (sc.error) { json(res, { ok: false, error: sc.error }, sc.status, req); return; }
      if (!rateAllowed(`${sc.scopeKey}:${op}`)) { json(res, { ok: false, error: "rate_limited" }, 429, req); return; }
      const ent = sc.scopeKey === PLATFORM_SCOPE ? resolveEntitlement({ isPlatformOwner: true, now: now() }) : await studioEntitlement(who);

      if (CONTROL_OPS.has(op)) {
        // Turning the engine on (or running it) needs a plan that includes it.
        if (op === "enable" && !(ent.capabilities?.quotas?.[ENGINE_QUOTA_KEY] === null || Number(ent.capabilities?.quotas?.[ENGINE_QUOTA_KEY]) > 0)) {
          json(res, { ok: false, error: "plan_required", plan: ent.plan, upgrade: planIncluding(ENGINE_QUOTA_KEY) }, 402, req);
          return;
        }
        const out = await setControl({ kvGet, kvSet, scopeKey: sc.scopeKey, op, settings: body.settings, owner: { userId: who.userId || null, platformOwner: Boolean(who.platformOwner) }, now: now(), sanitize: sanitizeSettings });
        json(res, out.ok ? { ok: true, scope: sc.scopeKey, enabled: out.state.enabled, paused: out.state.paused, settings: out.state.settings } : out, out.status, req);
        return;
      }
      if (op === "run") {
        const out = await runCycle(sc.scopeKey, deps(ent, who.admin ? "admin" : "owner_session"));
        const status = out.status || (out.ok ? 200 : 400);
        json(res, out.ok ? out : { ...out, upgrade: out.upgrade || (out.error === "plan_required" ? planIncluding(ENGINE_QUOTA_KEY) : null) }, status, req);
        return;
      }
      json(res, { ok: false, error: "unknown_op" }, 400, req);
    } catch (e) {
      json(res, { ok: false, error: "internal_server_error", detail: String(e?.message || e).slice(0, 160) }, 500, req);
    }
  };
}

let defaultHandler = null;

/** Production wiring: guarded kv helpers from store.mjs, real auth, the native reel queue and the publishers. */
export default async function marketingEngineHandler(req, res) {
  if (!defaultHandler) {
    const [{ kvGet, kvSet }, { verifyToken }, { verifyAdminToken }, { requestRender }, publishers] = await Promise.all([
      import("../store.mjs"),
      import("./authVerify.js"),
      import("./adminAuth.js"),
      import("../../src/lib/cloud/reelPublisher.js"),
      import("../../src/lib/discovery/publishers/index.js"),
    ]);
    const kvGetF = async (key, fallback) => {
      const v = await kvGet(key);
      return v == null ? fallback : v;
    };
    defaultHandler = createMarketingEngineHandler({
      kvGet: kvGetF,
      kvSet,
      verifyToken,
      verifyAdminToken,
      requestVideo: (productId, ownerId) => requestRender({ productId, ownerIds: [ownerId], requestedBy: "marketing_engine" }, {}),
      channelCredentials: publishers.channelCredentials,
      publishPost: (args) => publishers.publishPost(args),
    });
  }
  return defaultHandler(req, res);
}
