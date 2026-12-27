import { noteKvReadFailed, readKvResponse, assertKvWritable } from "../src/lib/cloud/kvReadGuard.js";
import { createPrivateKv } from "../src/lib/cloud/marketerPrivacy.js";
import { isPromotable, sharedAffiliateLinks, isRealProductPhoto } from "../src/lib/discovery/catalogIntegrity.js";
import { freshForChannel, hotOnlyPool, lookPool } from "../src/lib/growth/hotGate.js";
import { ENGINE, claimOf, hebrewName, instagramPackage, planChannels, selectNext, settleClaim, withClaim } from "../src/lib/growth/channelEngine.js";
import { CARD, channelCard, cleanPhotoOf } from "../src/lib/growth/channelCard.js";
import { forwardable } from "../src/lib/growth/clickLedger.js";
import { dealsPost, cleanPhotosOf } from "../src/lib/growth/dealsPost.js";
import { DUPE_LANE, dupePlan, dupeSatisfied, dupesToday, isDupe } from "../src/lib/growth/dupeLane.js";
import { identityRefusal, identityRefusalStrict } from "../src/lib/growth/storeGate.js";
import { DAYLIGHT, QUIET_NOTE, nextOpenSlot, quietNow } from "../src/lib/growth/quietHours.js";
import { aliexpressItemFacts, aliexpressShortLink } from "./_utils/aliexpressAffiliate.mjs";
import { pitchFor } from "../src/lib/growth/postPitches.js";
import { publicationGate } from "../src/lib/publishing/adapters.js";
import { isAuthorizedCron } from "./_utils/cronAuth.mjs";

let readBody, verifyToken, audit;
let lunaHook, buildCampaign, selectOpportunity;
let appendVeritas, verifyVeritas, veritasSummary;
let createIntelligenceCore;
let runCloudAutopilotCycle, getCloudCycleStatus;
let runAllDueAutonomousJobs, getAutonomousJobStatus;
let processPendingPayouts;

async function loadAllDeps() {
  if (readBody) return;
  const [
    bodyMod,
    authMod,
    auditMod,
    ambassador,
    campaign,
    growth,
    veritas,
    intelligence,
    cloudAutopilot,
    autonomousJobs,
    payouts,
  ] = await Promise.all([
    import("./_utils/readBody.mjs"),
    import("./_utils/authVerify.js"),
    import("./_utils/audit.js"),
    import("../src/lib/ambassador.js"),
    import("../src/lib/cloud/campaign.js"),
    import("../src/lib/cloud/growth.js"),
    import("../src/lib/cloud/veritas.js"),
    import("./_utils/intelligenceCore.mjs"),
    import("../src/lib/cloud/cloudAutopilot.js"),
    import("../src/lib/cloud/autonomousJobs.js"),
    import("./payouts/process.mjs"),
  ]);
  readBody = bodyMod.readBody;
  verifyToken = authMod.verifyToken;
  audit = auditMod.audit;
  lunaHook = ambassador.lunaHook;
  buildCampaign = campaign.buildCampaign;
  selectOpportunity = growth.selectOpportunity;
  appendVeritas = veritas.appendVeritas;
  verifyVeritas = veritas.verifyVeritas;
  veritasSummary = veritas.veritasSummary;
  createIntelligenceCore = intelligence.createIntelligenceCore;
  runCloudAutopilotCycle = cloudAutopilot.runCloudAutopilotCycle;
  getCloudCycleStatus = cloudAutopilot.getCloudCycleStatus;
  runAllDueAutonomousJobs = autonomousJobs.runAllDueAutonomousJobs;
  getAutonomousJobStatus = autonomousJobs.getAutonomousJobStatus;
  processPendingPayouts = payouts.processPendingPayouts;
}

const SITE_CAMPAIGNS_KEY = "marketplace:site_campaigns";
const VERITAS_KEY = "marketplace:veritas";
// Once-per-day guard for the heavy daily pipeline (several authenticated
// schedulers may call it: Vercel Cron + the GitHub daily workflow).
const DAILY_RUN_KEY = "cron:daily:last";
const DAILY_MIN_INTERVAL_MS = 20 * 60 * 60 * 1000;

/**
 * Record a VERITAS pulse — append-only integrity ledger.
 * Each entry is hash-chained to the previous one (tamper-proof).
 * Server-side only, never exposed to clients. Fail-closed: if the ledger
 * can't be read/written, the pulse is skipped (never blocks the host action).
 */
async function recordVeritasPulse(type, entry) {
  try {
    const row = await kvGet(VERITAS_KEY, []);
    const ledger = Array.isArray(row) ? row : [];
    const next = appendVeritas(ledger, { type, ...entry });
    await kvSet(VERITAS_KEY, next);
  } catch { /* pulse is best-effort — never let it break the host function */ }
}

/**
 * Official Site Campaign cycle (OWNER_SCOPE = OFFICIAL_SITE) — runs on the
 * EXISTING daily cron, once per day, idempotent. Wraps the ADAPTIVE GROWTH
 * BRAIN: each cycle discovers the strongest real opportunity from
 * first-party data (verified sales > conversion > clicks > fatigue), builds
 * the Hebrew content pack, and stores the campaign record (append-only).
 * Publication stays with authorized channels only — assets are PREPARED.
 */
export async function runSiteCampaignCycle(origin) {
  try {
    const [productsRow, salesRow, clicksRow, campaignsRow, marketersRow] = await Promise.all([
      kvGet("marketplace:products", []),
      kvGet("marketplace:sales", []),
      kvGet("marketplace:clicks", []),
      kvGet(SITE_CAMPAIGNS_KEY, []),
      kvGet("marketplace:marketers", []),
    ]);
    let productsList = Array.isArray(productsRow) ? productsRow : [];
    const salesArr = Array.isArray(salesRow) ? salesRow : [];
    const clicksArr = Array.isArray(clicksRow) ? clicksRow : [];
    const campaignsList = Array.isArray(campaignsRow) ? campaignsRow : [];
    const marketersList = Array.isArray(marketersRow) ? marketersRow.filter((m) => m && m.id) : [];

    // ── CATALOG ATTRIBUTION REPAIR (single-owner policy · idempotent) ──
    // Legacy rows without a valid marketerId stay quarantined on every
    // public surface. When the cloud resolves to EXACTLY ONE real marketer
    // matching the configured single owner, repair attribution so real
    // products re-enter public commerce. Nothing is deleted or created;
    // products with valid ownership are never touched; a repaired state is
    // a no-op on every later run. Server-internal (cron context only) —
    // never an anonymous public write.
    let repair = null;
    try {
      const SINGLE_OWNER_ID = process.env.MARKETPLACE_SINGLE_OWNER_ID || "msd6go4kff49s5";
      if (marketersList.length === 1 && String(marketersList[0].id) === SINGLE_OWNER_ID) {
        const { planAttributionRepair } = await import("../src/lib/cloud/catalog.js");
        const plan = planAttributionRepair(productsList, marketersList, { ownerId: SINGLE_OWNER_ID });
        if (plan.changedCount > 0) {
          await kvSet("marketplace:products", plan.products);
          productsList = plan.products;
          repair = { repaired: plan.changedCount, ownerId: SINGLE_OWNER_ID };
          audit.logApiSuccess(
            { type: "attribution_repaired", changed: plan.changedCount, ownerId: SINGLE_OWNER_ID },
            { type: "site-campaign-cycle" }
          );
          await recordVeritasPulse("attribution_repair", { ok: true, repaired: plan.changedCount, ownerId: SINGLE_OWNER_ID });
        }
      }
    } catch { /* repair is best-effort; the cycle continues with current state */ }

    // Fail-closed promotability — same policy as discover/trends/feed/og:
    // only approved products attributable to a REAL marketer in the cloud.
    const approved = productsList.filter(
      (p) => p && p.status === "approved" && marketersList.some((m) => m && m.id === p.marketerId)
    );
    if (!approved.length) return { ok: false, skipped: "no_approved_products", repair };

    // Stateful idempotency — one campaign per catalog-state per day (cap 3):
    // an unchanged catalog never duplicates (cron retries are safe); a
    // CHANGED catalog (repair, new products, approvals) legitimately
    // produces a fresh campaign so the site never promotes a stale state.
    const list = campaignsList;
    const today = new Date().toISOString().slice(0, 10);
    const todays = list.filter((c) => String(c?.createdAt || "").slice(0, 10) === today);
    const fingerprint = approved.map((p) => p.id).sort().join("|");
    if (todays.length >= 3) return { ok: false, skipped: "daily_campaign_cap_reached", repair };
    if (todays.some((c) => (c?.catalogFingerprint || "") === fingerprint)) {
      return { ok: false, skipped: "campaign_already_ran_today", repair };
    }

    // ── ADAPTIVE GROWTH BRAIN: evidence-first selection (fatigue-aware) ──
    // No authorized external channel exists on the official-site scope yet;
    // channelStates stays empty so distribution is honestly BLOCKED/PREPARED.
    // marketers is passed so selection is fail-closed on real ownership and
    // the landing destination uses the creator's real slug when it exists.
    const decision = selectOpportunity({ approved, sales: salesArr, clicks: clicksArr, campaigns: list, channelStates: [], marketers: marketersList });
    const product = decision.selected;
    if (!product) return { ok: false, skipped: "no_opportunity_selected" };

    // Learning input — measured content clicks per angle (honest, sample-gated).
    let angleStats = {};
    try {
      const { learnFromClicks } = await import("../src/lib/cloud/campaign.js");
      angleStats = learnFromClicks(clicksArr).byAngle;
    } catch { /* learning is best-effort — rotation fallback applies */ }

    const campaign = buildCampaign(product, {
      storeUrl: `${origin}/?product=${encodeURIComponent(product.id)}`,
      angleStats,
    });
    if (!campaign) return { ok: false, skipped: "campaign_build_failed" };

    const record = {
      ...campaign,
      ownerScope: "OFFICIAL_SITE",
      catalogFingerprint: fingerprint,
      attributionRepair: repair,
      // ZERO-TOUCH DISTRIBUTION: the tracked URL (/p/<id>?utm_...) is a real,
      // live, indexable page on the owned web the moment it is created — no
      // OAuth/app-review/tokens needed. status=WEB_LIVE is an honest fact, not
      // a claim of traffic. If the Owner later taps "share", campaign-share
      // stamps it PUBLISHED via native_share (idempotent, append-only).
      status: "WEB_LIVE",
      distribution: "OWNED_WEB",
      publishTargets: ["owned_web"],
      blockedReason: null,
      metrics: { clicks: 0, note: "NOT_YET_MEASURED" },
      // The brain's decision is stored with the record — fully auditable.
      growthDecision: {
        mode: decision.mode,
        score: decision.score,
        reasons: decision.reasons,
        candidates: decision.candidates,
        rejected: decision.rejected,
        selectedProductId: decision.productId,
      },
    };
    list.push(record);
    await kvSet(SITE_CAMPAIGNS_KEY, list.slice(-100)); // append-only, capped
    await recordVeritasPulse("campaign_created", { ok: true, campaignId: campaign.campaignId, productId: product.id, angle: campaign.angle.id, mode: decision.mode, score: decision.score, repair: repair || null });
    return { ok: true, campaignId: campaign.campaignId, productId: product.id, angle: campaign.angle.id, mode: decision.mode, score: decision.score };
  } catch (e) {
    await recordVeritasPulse("campaign_cycle_error", { ok: false, error: String(e.message || e).slice(0, 120) });
    return { ok: false, error: String(e.message || e).slice(0, 120) };
  }
}


const KV_KEY = "marketplace:autopilot";
const MAX_LOGS_PER_CREATOR = 40;

const SB_URL = process.env.VITE_SUPABASE_URL;
const SB_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

function json(res, obj, status = 200, req) {
  const h = req?.headers;
  const getHeader = (n) => (typeof h?.get === "function" ? h.get(n) : h?.[n]) || "";
  const requestOrigin = String(getHeader("origin") || getHeader("Origin") || "").trim().toLowerCase();
  const allowed = requestOrigin === "https://likelink2.vercel.app" ||
    /^https:\/\/likelink2(-[a-z0-9-]+)?\.vercel\.app$/.test(requestOrigin) ||
    requestOrigin.startsWith("http://localhost:") ||
    requestOrigin.startsWith("http://127.0.0.1:");
  res.status(status);
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("Access-Control-Allow-Methods", "POST, GET, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "content-type, authorization");
  if (allowed) {
    res.setHeader("Access-Control-Allow-Origin", requestOrigin);
    res.setHeader("Access-Control-Allow-Credentials", "true");
  }
  res.json(obj);
}

// ─── kv storage (same conventions as src/lib/storage.js) ───────────────────

// Missing row → {}. A failed read also returns {} but marks the key, so the
// kvSet below refuses to write that {} back over every creator's config.
async function kvGet(key) {
  if (!SB_URL || !SB_KEY) return null;
  let res;
  try {
    res = await fetch(
      `${SB_URL}/rest/v1/kv?key=eq.${encodeURIComponent(key)}&select=value`,
      { headers: { apikey: SB_KEY, Authorization: `Bearer ${SB_KEY}` }, signal: AbortSignal.timeout(10000) }
    );
  } catch {
    noteKvReadFailed(key);
    return {};
  }
  const row = await readKvResponse(key, res);
  return row.found ? row.value : {};
}

async function kvSet(key, value) {
  if (!SB_URL || !SB_KEY) throw new Error("supabase_not_configured");
  assertKvWritable(key);
  const res = await fetch(`${SB_URL}/rest/v1/kv?on_conflict=key`, {
    method: "POST",
    headers: {
      apikey: SB_KEY,
      Authorization: `Bearer ${SB_KEY}`,
      "content-type": "application/json",
      Prefer: "resolution=merge-duplicates",
    },
    body: JSON.stringify({ key, value: JSON.stringify(value) }),
    signal: AbortSignal.timeout(10000),
  });
  if (!res.ok) throw new Error(`kv_upsert_failed_${res.status}`);
}

// ─── truthful scheduler report ───────────────────────────────────────────────

/**
 * The scheduler is ACTIVE only when jobs really exist in the cloud queue and
 * none of them reports a failure. Anything else is reported as it is:
 *   REQUIRES_CONNECTION → no persistence layer configured, nothing can run
 *   WAITING             → queue registered but no job has been created yet
 *   FAILED              → at least one job ended in a failed state
 */
export function buildSchedulerReport(jobs, persistenceOverride = null) {
  const list = Array.isArray(jobs) ? jobs : [];
  const states = list.map((j) => String(j?.state || "").toLowerCase());
  const lastRuns = list.map((j) => Number(j?.lastRunAt) || 0).filter(Boolean);
  const nextRuns = list.map((j) => Number(j?.nextRunAt) || 0).filter(Boolean);
  const now = Date.now();
  const due = list.filter((j) => Number(j?.nextRunAt || 0) > 0 && Number(j.nextRunAt) <= now);
  const failedCount = states.filter((s) => s === "failed").length;
  const runningCount = states.filter((s) => s === "running").length;
  const persistence = persistenceOverride || (SB_URL && SB_KEY ? "connected" : "not_configured");
  const state =
    persistence !== "connected" ? "REQUIRES_CONNECTION"
      : !list.length ? "WAITING"
        : failedCount ? "FAILED"
          : "ACTIVE";
  // The reason is part of the answer, not a UI guess: the dashboard renders this
  // code verbatim, so a red light can never be explained as "queue idle".
  // The vocabulary is locked by tests/lunaStatusTruth.test.mjs.
  const reason =
    state === "REQUIRES_CONNECTION" ? "persistence_not_configured"
      : failedCount ? "job_failed"
        : !list.length ? "queue_empty"
          : (due.length || runningCount) ? "jobs_due_or_running"
            : "jobs_registered";
  return {
    state,
    reason,
    lastRun: lastRuns.length ? new Date(Math.max(...lastRuns)).toISOString() : null,
    nextRun: nextRuns.length ? new Date(Math.min(...nextRuns)).toISOString() : null,
    jobCount: list.length,
    dueCount: due.length,
    failedCount,
    runningCount,
    successCount: states.filter((s) => s === "success").length,
    pendingCount: states.filter((s) => s === "pending" || !s).length,
    persistence,
    // ── scheduler surfaces (queue-derived, additive — existing vocabulary
    // untouched so tests/lunaStatusTruth.test.mjs keeps passing) ──
    // lastFireAt: freshest real execution stamp (null = never fired).
    // lastFireAgeSec: its age in seconds (null = never fired).
    // overdue: at least one job whose nextRunAt already passed.
    // nextFireAt: earliest upcoming execution (null = none scheduled).
    lastFireAt: lastRuns.length ? new Date(Math.max(...lastRuns)).toISOString() : null,
    lastFireAgeSec: lastRuns.length ? Math.max(0, Math.floor((now - Math.max(...lastRuns)) / 1000)) : null,
    overdue: due.length > 0,
    nextFireAt: nextRuns.length ? new Date(Math.min(...nextRuns)).toISOString() : null,
  };
}

// ─── content generation ─────────────────────────────────────────────────────

export function renderTemplate(tpl, p, link) {
  // A product with written words (src/lib/growth/postPitches.js) gets its plain
  // name and its few lines; without them {pitch} is empty and its line goes.
  const pitch = pitchFor(p);
  const map = {
    "{name}": pitch?.title || p.title || p.name || "",
    "{pitch}": pitch?.text || "",
    "{price}": p.price != null ? String(p.price) : "",
    "{category}": p.category || "",
    "{description}": p.description || "",
    "{link}": link,
  };
  let out = String(tpl || "");
  // A template written before {pitch} existed still gets the words, under the name line.
  if (pitch && !out.includes("{pitch}")) {
    out = /\{name\}[^\n]*/.test(out) ? out.replace(/(\{name\}[^\n]*)/, "$1\n{pitch}") : `${out}\n{pitch}`;
  }
  // A line that holds only {pitch} goes away when there are no written words.
  if (!pitch) out = out.replace(/^[ \t]*\{pitch\}[ \t]*(\r?\n|$)/gm, "");
  for (const [k, v] of Object.entries(map)) out = out.split(k).join(v);
  return out.replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
}

// Every creator post about a product says it is an ad with an affiliate link,
// on its first line, whatever the template or the caption engine wrote (the
// default template used to promise a special price, with no disclosure at all).
// A channel name copied from Hebrew text can carry invisible direction marks
// (U+200E/U+200F and friends) or spaces; Telegram then answers "chat not found".
// 2026-11-08: the owner's first channel was saved as "\u200e@likelink_deals".
export function cleanChatId(v) {
  return String(v || "").replace(/[\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff\s]/g, "");
}

export const AD_DISCLOSURE_LINE_HE = "#פרסומת · קישור שותפים";
export function withAdDisclosure(text) {
  const t = String(text || "").trim();
  if (!t) return t;
  return /#פרסומת/.test(t) ? t : `${AD_DISCLOSURE_LINE_HE}\n${t}`;
}

// ─── smart marketing engine: angles, hashtags, tracking, timing ─────────────

// Rotating marketing angles — every post a different hook so the feed never
// gets boring (runCount drives the rotation).
const ANGLES_HE = [
  (n) => `✨ כדאי להכיר: ${n}`,
  (n) => `💜 בחירה מתוך הקטלוג של LikeLink: ${n}`,
  (n) => `🛍️ מוצר חדש לגילוי: ${n}`,
  (n) => `🎁 רעיון למי שמחפשת ${n}`,
  (n) => `📌 פרטים על המוצר: ${n}`,
  (n) => `🔎 בואו לבדוק את ${n}`,
  (n) => `💡 מוצר שכדאי להכיר: ${n}`,
  (n) => `🌙 גילוי חדש ב-LikeLink: ${n}`,
  (n) => `🤍 פריט מהקטלוג: ${n}`,
  (n) => `📸 הצצה למוצר: ${n}`,
];

// ─── 2026 hook upgrade: curiosity-gap + urgency + social-proof angles ──────
// מבוסס דפוסי שיווק עדכניים: FOMO, סקרנות (curiosity gap), הוכחה חברתית,
// סיפור אישי והזדמנות-לתת. כל הוק נכתב כך שיעבוד בכל רשת — טקסט קצר,
// אימוג'י אחד חזק, והמוצר בסוף.
const ANGLES_2026_HE = [
  (n) => `🤫 גילוי חדש: ${n}`,
  (n) => `👀 שווה להציץ בפרטים: ${n}`,
  (n) => `✨ הנה מוצר שכדאי להכיר: ${n}`,
  (n) => `⚡ מוצר חדש בקטלוג: ${n}`,
  (n) => `🧸 הצצה למוצר: ${n}`,
  (n) => `🫶 בחירה חדשה מתוך הקטלוג: ${n}`,
  (n) => `🔥 מוצר שנבחר להצגה היום: ${n}`,
  (n) => `💬 פרטים וקישור למוצר: ${n}`,
  (n) => `🌱 גילוי חדש לפי הקטלוג: ${n}`,
  (n) => `🎀 רעיון שאפשר לבדוק: ${n}`,
  (n) => `📦 הצצה למוצר ולפרטים שלו: ${n}`,
  (n) => `🤯 בדקי את המחיר והפרטים: ${n}`,
];

// סגנון סיפורי "פיקסאר" — מיני-סיפור 3 שורות שמחבר רגשית לפני שמציג מחיר.
// משמש כל 6–7 פוסטים (postCount % 6 === 4) כדי לגוון את הפיד.
const STORY_ARCS_2026_HE = [
  (n, price) => `הכירו את המוצר, בדקו את הפרטים, והשוו לפני הקנייה.\n${n} · ${price} ₪`,
  (n, price) => `הצצה למוצר מתוך הקטלוג של LikeLink.\n${n} · ${price} ₪`,
  (n, price) => `מוצר חדש לגילוי — תמונה, מחיר וקישור במקום אחד.\n${n} · ${price} ₪`,
  (n, price) => `בחירה יומית מתוך מוצרים זמינים בקטלוג.\n${n} · ${price} ₪`,
  (n, price) => `פריט שכדאי לפתוח ולבדוק את הפרטים שלו.\n${n} · ${price} ₪`,
  (n, price) => `LikeLink מציגה את המוצר; ההחלטה נשארת אצלך.\n${n} · ${price} ₪`,
];


const CATEGORY_TAGS = {
  fashion: ["#סטייל", "#אופנה", "#לוק_היום"],
  beauty: ["#ביוטי", "#טיפוח", "#קוסמטיקה"],
  home: ["#עיצוב_הבית", "#לבית", "#דקורציה"],
  kids: ["#ילדים", "#מתנות"],
  jewelry: ["#תכשיטים", "#אקססורייז"],
  fitness: ["#כושר", "#ספורט"],
  tech: ["#גאדג'טים", "#טכנולוגיה"],
  food: ["#אוכל", "#קולינריה"],
  art: ["#אמנות", "#יצירה"],
  pets: ["#חיות_מחמד", "#פטים"],
};
const DEFAULT_TAGS = ["#קניות_אונליין", "#המלצה_אישית"];

function pickTags(product) {
  const cat = String(product?.category || "").toLowerCase();
  const specific = CATEGORY_TAGS[cat] || [];
  return [...specific, ...DEFAULT_TAGS].slice(0, 5);
}

// Per-channel tracked link — lets the creator see exactly which channel
// brings the traffic (utm_medium = telegram / facebook / webhook…).
function trackLink(base, channel, productId) {
  try {
    const u = new URL(base);
    u.searchParams.set("utm_source", "autopilot");
    u.searchParams.set("utm_medium", channel);
    u.searchParams.set("utm_campaign", productId);
    return u.href;
  } catch {
    return base;
  }
}

// Next run that respects the interval but never lands at night (23:00–09:00
// Israel time) — posts go out when the audience is actually awake — and never
// in the quiet hours (Saturday, Friday from 15:00: src/lib/growth/quietHours.js).
function nextSmartRun(intervalMinutes, now = Date.now()) {
  const iv = Math.max(30, Number(intervalMinutes) || 180) * 60000;
  return nextOpenSlot(now + iv, { daylight: DAYLIGHT });
}

// The owner's channel: one door (the channel engine), quiet on Saturday and on Friday from 15:00.
const isOwnerChannel = (marketerId) => marketerId === (process.env.MARKETPLACE_SINGLE_OWNER_ID || "msd6go4kff49s5");

/** 🕯️ A run that fell in the quiet hours: nothing is sent, the slot moves to the next open hour, one log line. */
function quietRun(cfg, now = Date.now()) {
  cfg.nextRunAt = nextOpenSlot(now, { daylight: DAYLIGHT });
  cfg.logs = [{ ts: now, ok: false, channel: "telegram", detail: QUIET_NOTE, text: "", productId: null }, ...(cfg.logs || [])].slice(0, MAX_LOGS_PER_CREATOR);
  return { ok: false, error: "quiet_hours" };
}

// The smart caption engine — angle + price + short description + link + tags
function smartCaption(product, link, tags, runCount) {
  const name = product.title || product.name || "הקולקציה החדשה";
  const priceNum = product.price != null && product.price !== "" ? product.price : null;
  const price = priceNum != null ? `💰 ${priceNum} ₪` : "";
  const desc = String(product.description || "").trim().slice(0, 120);
  const n = Math.abs(Number(runCount) || 0);

  // Every 6th post (offset 4) is a "Pixar-style" 3-line mini-story — the feed
  // alternates between punchy hooks and emotional micro-narratives.
  if (n % 6 === 4 && STORY_ARCS_2026_HE.length && priceNum != null) {
    const arc = STORY_ARCS_2026_HE[n % STORY_ARCS_2026_HE.length];
    return [arc(name, String(priceNum)), `👉 ${link}`, tags.join(" ")]
      .filter(Boolean)
      .join("\n");
  }

  // Pool = classic 10 angles + 12 fresh 2026 hooks, interleaved so no two
  // consecutive posts share a pool half.
  const pool = n % 2 === 0 ? ANGLES_HE : ANGLES_2026_HE;
  const angle = pool[n % pool.length];
  return [angle(name), price, desc, `👉 ${link}`, tags.join(" ")]
    .filter(Boolean)
    .join("\n");
}

// Central AI path: the existing aiPolish behavior becomes an orchestrator task.
// Same silent-fallback contract as before — automation must never break — but
// now with one central route, server-side keys, validation and job records.
let __core;
export async function aiPolish(text, product) {
  if (!__core) __core = createIntelligenceCore();
  try {
    if (!product?.marketerId) return text;
    const result = await __core.runForMarketer(product.marketerId, {
      operation: "autopilot.polish", modality: "text",
      content: { kind: "text", text },
    });
    return result?.ok && result.result?.text ? result.result.text : text;
  } catch {
    return text; // silent fallback — automation must never break
  }
}

// ─── channel dispatchers ────────────────────────────────────────────────────

async function checkChannelConnection(store, channelType, channel = {}) {
  try {
    const raw = await kvGet("marketplace:connection_states");
    const list = Array.isArray(raw) ? raw : [];
    const state = list.find((c) => c && c.provider === channelType);
    if (state?.state === "EXPIRED" || state?.state === "REAUTH_REQUIRED" || state?.state === "BLOCKED" || state?.state === "ERROR" || state?.state === "UNAVAILABLE") return "BLOCKED";
    if (state?.state === "DEGRADED" && state?.lastVerified) return "DEGRADED";
    if (state?.state === "CONNECTED" && state?.lastVerified) return "READY";
    const configured = {
      telegram: Boolean(channel.botToken && channel.chatId),
      webhook: Boolean(channel.url),
      facebook: Boolean(channel.pageId && channel.pageToken),
      instagram: Boolean(channel.igUserId && channel.token),
      whatsapp: Boolean(channel.phoneNumberId && channel.token && channel.chatId),
      x: Boolean(channel.bearer),
      linkedin: Boolean(channel.personUrn && channel.token),
      discord: Boolean(channel.url),
      slack: Boolean(channel.url),
      mastodon: Boolean(channel.token),
      bluesky: Boolean(channel.handle && channel.token),
      reddit: Boolean(channel.subreddit && channel.clientId && channel.clientSecret && channel.token),
      pinterest: Boolean(channel.boardId && channel.token),
      wordpress: Boolean(channel.wpUrl && channel.wpUser && channel.wpPass),
    }[channelType];
    return configured ? "READY" : "NOT_CONNECTED";
  } catch {
    return "NOT_CONNECTED";
  }
}

async function markChannelVerified(provider) {
  try {
    const raw = await kvGet("marketplace:connection_states");
    const list = Array.isArray(raw) ? raw : [];
    const now = Date.now();
    const next = list.filter((entry) => entry?.provider !== provider);
    next.push({
      provider,
      state: "CONNECTED",
      lastVerified: now,
      lastSuccess: now,
      updatedAt: now,
      lastError: null,
      recoveryAction: null,
    });
    await kvSet("marketplace:connection_states", next.slice(-200));
  } catch {
    // Publishing itself succeeded; verification persistence is best-effort.
  }
}

/** The provider's own id for what was just created (null when the API returns none). */
async function providerIdFrom(res, pick) {
  const j = await res.json().catch(() => null);
  const v = j ? pick(j) : null;
  return v != null && v !== "" ? String(v) : null;
}

// Every video LikeLink renders is a computer animation: a post that carries one
// says so, whatever caption the creator wrote.
export const VIDEO_DISCLOSURE_HE = "🎬 הסרטון: אנימציה ממוחשבת, לא צולם";
export function videoCaption(text) {
  const t = String(text || "");
  return /אנימציה ממוחשבת/.test(t) ? t : `${t}\n\n${VIDEO_DISCLOSURE_HE}`;
}
export function telegramVideoUrl(product) {
  const v = String(product?.videoUrl || product?.ugcVideo || "");
  return /^https:\/\//.test(v) ? v : "";
}

/**
 * Where a post about one product points: the product's own page, whose preview
 * is that product's photo and name. 2026-11-08: the first Telegram post named a
 * ring and linked to the whole store, so Telegram's preview showed the store
 * page's picture (a wall tapestry). A creator's own storeUrl still wins.
 */
export function productPostLink(cfg, origin, product, slug) {
  const own = String(cfg?.storeUrl || "").trim();
  if (own) return own;
  if (product?.id) return `${origin}/p/${encodeURIComponent(product.id)}`;
  return `${origin}/u/${slug}`;
}

/**
 * Up to five of the store's own photos of the item for a Telegram album (the
 * main photo first), so a post shows the item the way its listing does.
 * Never a stock photo or a generated UGC picture; fewer than two → no album.
 */
export function telegramAlbum(product) {
  const main = telegramPhotoUrl(product);
  const ugc = String(product?.ugcImage || "");
  const seen = new Set();
  const out = [];
  for (const u of [main, ...(Array.isArray(product?.images) ? product.images : [])]) {
    const url = String(u || "").trim();
    if (!/^https:\/\//.test(url) || !isRealProductPhoto(url) || (ugc && url === ugc) || seen.has(url)) continue;
    seen.add(url);
    out.push(url);
    if (out.length >= 5) break;
  }
  return out.length >= 2 ? out : [];
}

/** The product's own photo for a Telegram photo post: https, never a stock photo. */
export function telegramPhotoUrl(product) {
  const img = String(product?.image || "");
  // runOne swaps in a generated UGC picture as `image` (kept in `ugcImage`):
  // that is not the store's photo of the item, so it never goes out as one.
  if (product?.ugcImage && img === String(product.ugcImage)) return "";
  return /^https:\/\//.test(img) && isRealProductPhoto(img) ? img : "";
}

/**
 * 📣 The channel's card (channelCard.js, the owner, 1.12): one clean photo, the four-line caption (Telegram HTML)
 * and the inline buttons. One message, one id; a refused photo sends nothing (the next run tries again), never a
 * text-only post or an album.
 */
async function sendTelegramCard(ch, card) {
  if (Array.isArray(card.album) && card.album.length) return sendTelegramAlbum(ch, card);
  const r = await fetch(`https://api.telegram.org/bot${ch.botToken}/sendPhoto`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ chat_id: cleanChatId(ch.chatId), photo: card.photo, caption: card.caption, parse_mode: "HTML", reply_markup: card.reply_markup }),
    signal: AbortSignal.timeout(20000),
  });
  const d = await r.json().catch(() => null);
  if (r.ok && d?.ok === true && Number.isSafeInteger(d.result?.message_id) && d.result.message_id > 0) return String(d.result.message_id);
  throw new Error(`telegram_card_${r.status}${d?.description ? `: ${String(d.description).slice(0, 120)}` : ""}`);
}

/**
 * 🛍️ The deals-group post (dealsPost.js): the clean photos as one album, the text as the first photo's caption (plain
 * text: the link stays a link). One photo goes as a photo. The first message's id stands for the post.
 */
async function sendTelegramAlbum(ch, card) {
  const chat_id = cleanChatId(ch.chatId);
  const one = card.album.length === 1;
  const r = await fetch(`https://api.telegram.org/bot${ch.botToken}/${one ? "sendPhoto" : "sendMediaGroup"}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(one
      ? { chat_id, photo: card.album[0], caption: card.caption }
      : { chat_id, media: card.album.map((media, i) => (i === 0 ? { type: "photo", media, caption: card.caption } : { type: "photo", media })) }),
    signal: AbortSignal.timeout(30000),
  });
  const d = await r.json().catch(() => null);
  const ids = (one ? [d?.result] : Array.isArray(d?.result) ? d.result : []).map(m => m?.message_id);
  if (r.ok && d?.ok === true && ids.length === card.album.length && new Set(ids).size === ids.length &&
      ids.every(id => Number.isSafeInteger(id) && id > 0)) return String(ids[0]);
  throw new Error(`telegram_album_${r.status}${d?.description ? `: ${String(d.description).slice(0, 120)}` : ""}`);
}

async function sendTelegram(ch, text, product = null) {
  // A product with a verified video goes out as a video (Telegram fetches it from
  // the public media proxy); if Telegram refuses the file, the text post still goes.
  const video = telegramVideoUrl(product);
  if (video) {
    try {
      const vr = await fetch(`https://api.telegram.org/bot${ch.botToken}/sendVideo`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ chat_id: cleanChatId(ch.chatId), video, caption: videoCaption(String(text || "").slice(0, 1024 - VIDEO_DISCLOSURE_HE.length - 2)), supports_streaming: true }),
        signal: AbortSignal.timeout(30000),
      });
      if (vr.ok) {
        const vd = await vr.json().catch(() => null);
        if (vd?.result?.message_id != null) return String(vd.result.message_id);
      }
    } catch { /* fall through to the text post */ }
  }
  // Otherwise an album of the store's photos with the post as the first one's
  // caption (one message id stands for the post); then a single photo; then text.
  const album = telegramAlbum(product);
  if (album.length && String(text || "").length <= 1024) {
    try {
      const ar = await fetch(`https://api.telegram.org/bot${ch.botToken}/sendMediaGroup`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ chat_id: cleanChatId(ch.chatId), media: album.map((media, i) => (i === 0 ? { type: "photo", media, caption: String(text || "") } : { type: "photo", media })) }),
        signal: AbortSignal.timeout(30000),
      });
      if (ar.ok) {
        const ad = await ar.json().catch(() => null);
        const first = Array.isArray(ad?.result) ? ad.result[0] : null;
        if (first?.message_id != null) return String(first.message_id);
      }
    } catch { /* fall through to a single photo */ }
  }
  const photo = telegramPhotoUrl(product);
  if (photo && String(text || "").length <= 1024) {
    try {
      const pr = await fetch(`https://api.telegram.org/bot${ch.botToken}/sendPhoto`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ chat_id: cleanChatId(ch.chatId), photo, caption: String(text || "") }),
        signal: AbortSignal.timeout(20000),
      });
      if (pr.ok) {
        const pd = await pr.json().catch(() => null);
        if (pd?.result?.message_id != null) return String(pd.result.message_id);
      }
    } catch { /* fall through to the text post */ }
  }
  const res = await fetch(`https://api.telegram.org/bot${ch.botToken}/sendMessage`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ chat_id: cleanChatId(ch.chatId), text, disable_web_page_preview: false }),
    signal: AbortSignal.timeout(10000),
  });
  if (!res.ok) throw new Error(`telegram_${res.status}`);
  // Return the provider message id so the publish log can prove the post exists.
  const data = await res.json().catch(() => null);
  return data?.result?.message_id != null ? String(data.result.message_id) : null;
}

async function sendWebhook(ch, payload) {
  const res = await fetch(ch.url, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(10000),
  });
  if (!res.ok) throw new Error(`webhook_${res.status}`);
  // A 200 is delivery; publication needs the id the receiver returns.
  return providerIdFrom(res, (j) => j.id ?? j.postId ?? j.externalId);
}

async function sendFacebook(ch, text, link, product) {
  const videoUrl = product?.videoUrl || product?.ugcVideo;
  if (videoUrl && String(videoUrl).startsWith("http")) {
    const res = await fetch(
      `https://graph.facebook.com/v19.0/${encodeURIComponent(ch.pageId)}/videos`,
      {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          file_url: videoUrl,
          description: videoCaption(`${text}\n${link}`),
          access_token: ch.pageToken,
        }),
        signal: AbortSignal.timeout(20000),
      }
    );
    if (!res.ok) throw new Error(`facebook_video_${res.status}`);
    return providerIdFrom(res, (j) => j.id);
  }
  const res = await fetch(
    `https://graph.facebook.com/v19.0/${encodeURIComponent(ch.pageId)}/feed`,
    {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ message: text, link, access_token: ch.pageToken }),
      signal: AbortSignal.timeout(10000),
    }
  );
  if (!res.ok) throw new Error(`facebook_${res.status}`);
  return providerIdFrom(res, (j) => j.id);
}

async function sendDiscord(ch, text) {
  const url = `${ch.url}${String(ch.url).includes("?") ? "&" : "?"}wait=true`;
  const res = await fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ content: text }),
    signal: AbortSignal.timeout(10000),
  });
  if (!res.ok) throw new Error(`discord_${res.status}`);
  return providerIdFrom(res, (j) => j.id);
}

async function sendSlack(ch, text) {
  const res = await fetch(ch.url, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ text }),
    signal: AbortSignal.timeout(10000),
  });
  if (!res.ok) throw new Error(`slack_${res.status}`);
  // Incoming webhooks answer "ok" — no message id, so this is delivery only.
  return null;
}

// WhatsApp Cloud API (Meta business) — posts to a channel/catalog broadcast list
async function sendWhatsApp(ch, text, link) {
  const res = await fetch(
    `https://graph.facebook.com/v19.0/${encodeURIComponent(ch.phoneNumberId)}/messages`,
    {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${ch.token}` },
      body: JSON.stringify({
        messaging_product: "whatsapp",
        to: ch.chatId,
        type: "text",
        text: { preview_url: true, body: `${text}\n${link}` },
      }),
      signal: AbortSignal.timeout(10000),
    }
  );
  if (!res.ok) throw new Error(`whatsapp_${res.status}`);
  return providerIdFrom(res, (j) => j.messages?.[0]?.id);
}

// Instagram Graph API — 2-step publish (container → publish). Requires an
// image, so it's skipped gracefully when the product has none.
async function sendInstagram(ch, text, link, product) {
  const videoUrl = product?.videoUrl || product?.ugcVideo;
  if (videoUrl && String(videoUrl).startsWith("http")) {
    const container = await fetch(
      `https://graph.facebook.com/v19.0/${encodeURIComponent(ch.igUserId)}/media`,
      {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          media_type: "REELS",
          video_url: videoUrl,
          caption: videoCaption(`${text}\n${link}`),
          access_token: ch.token,
        }),
        signal: AbortSignal.timeout(15000),
      }
    );
    if (!container.ok) throw new Error(`instagram_reel_container_${container.status}`);
    const { id } = await container.json();
    let ready = false;
    for (let attempt = 0; attempt < 6; attempt++) {
      await new Promise((resolve) => setTimeout(resolve, 5000));
      const status = await fetch(
        `https://graph.facebook.com/v19.0/${encodeURIComponent(id)}?fields=status_code&access_token=${encodeURIComponent(ch.token)}`,
        { signal: AbortSignal.timeout(10000) }
      );
      const state = await status.json().catch(() => ({}));
      if (state?.status_code === "FINISHED") { ready = true; break; }
      if (state?.status_code === "ERROR") throw new Error("instagram_reel_processing_failed");
    }
    if (!ready) throw new Error("instagram_reel_processing_timeout");
    const publish = await fetch(
      `https://graph.facebook.com/v19.0/${encodeURIComponent(ch.igUserId)}/media_publish`,
      {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ creation_id: id, access_token: ch.token }),
        signal: AbortSignal.timeout(15000),
      }
    );
    if (!publish.ok) throw new Error(`instagram_reel_publish_${publish.status}`);
    return providerIdFrom(publish, (j) => j.id);
  }

  const imageUrl = product?.image
    ? String(product.image).startsWith("http")
      ? product.image
      : null
    : null;
  if (!imageUrl) throw new Error("instagram_no_image");
  const container = await fetch(
    `https://graph.facebook.com/v19.0/${encodeURIComponent(ch.igUserId)}/media`,
    {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ image_url: imageUrl, caption: `${text}\n${link}`, access_token: ch.token }),
      signal: AbortSignal.timeout(15000),
    }
  );
  if (!container.ok) throw new Error(`instagram_container_${container.status}`);
  const { id } = await container.json();
  const publish = await fetch(
    `https://graph.facebook.com/v19.0/${encodeURIComponent(ch.igUserId)}/media_publish`,
    {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ creation_id: id, access_token: ch.token }),
      signal: AbortSignal.timeout(15000),
    }
  );
  if (!publish.ok) throw new Error(`instagram_publish_${publish.status}`);
  return providerIdFrom(publish, (j) => j.id);
}

// X (Twitter) API v2 — Bearer token with user context from the X developer portal
async function sendX(ch, text, link) {
  const room = 280 - link.length - 1;
  const txt = text.length > room ? `${text.slice(0, Math.max(room - 1, 0))}…\n${link}` : `${text}\n${link}`;
  const res = await fetch("https://api.twitter.com/2/tweets", {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${ch.bearer}` },
    body: JSON.stringify({ text: txt }),
    signal: AbortSignal.timeout(10000),
  });
  if (!res.ok) throw new Error(`x_${res.status}`);
  // X returns the created tweet id — keep it as the publication proof.
  const data = await res.json().catch(() => null);
  return data?.data?.id != null ? String(data.data.id) : null;
}

// LinkedIn — post an article share as a member/company via UGC Posts API
async function sendLinkedIn(ch, text, link) {
  const author = ch.personUrn.startsWith("urn:") ? ch.personUrn : `urn:li:person:${ch.personUrn}`;
  const res = await fetch("https://api.linkedin.com/v2/ugcPosts", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      authorization: `Bearer ${ch.token}`,
      "X-Restli-Protocol-Version": "2.0.0",
    },
    body: JSON.stringify({
      author,
      lifecycleState: "PUBLISHED",
      specificContent: {
        "com.linkedin.ugc.ShareContent": {
          shareCommentary: { text: `${text}\n${link}`.slice(0, 3000) },
          shareMediaCategory: "ARTICLE",
          media: [{ status: "READY", originalUrl: link }],
        },
      },
      visibility: { "com.linkedin.ugc.MemberNetworkVisibility": "PUBLIC" },
    }),
    signal: AbortSignal.timeout(10000),
  });
  if (!res.ok) throw new Error(`linkedin_${res.status}`);
  return res.headers.get("x-restli-id") || providerIdFrom(res, (j) => j.id);
}

// Mastodon — one call, any instance (default mastodon.social)
async function sendMastodon(ch, text, link) {
  const base = (ch.instance || "https://mastodon.social").replace(/\/+$/, "");
  const res = await fetch(`${base}/api/v1/statuses`, {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${ch.token}` },
    body: JSON.stringify({ status: `${text}\n${link}`.slice(0, 500) }),
    signal: AbortSignal.timeout(10000),
  });
  if (!res.ok) throw new Error(`mastodon_${res.status}`);
  const data = await res.json().catch(() => null);
  return data?.id != null ? String(data.id) : null;
}

// Bluesky (AT Protocol) — app-password login then post
async function sendBluesky(ch, text, link) {
  const base = (ch.instance || "https://bsky.social").replace(/\/+$/, "");
  const login = await fetch(`${base}/xrpc/com.atproto.server.createSession`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ identifier: ch.handle, password: ch.token }),
    signal: AbortSignal.timeout(10000),
  });
  if (!login.ok) throw new Error(`bluesky_login_${login.status}`);
  const { accessJwt, did } = await login.json();
  const post = await fetch(`${base}/xrpc/com.atproto.repo.createRecord`, {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${accessJwt}` },
    body: JSON.stringify({
      repo: did,
      collection: "app.bsky.feed.post",
      record: {
        text: `${text}\n${link}`.slice(0, 300),
        createdAt: new Date().toISOString(),
      },
    }),
    signal: AbortSignal.timeout(10000),
  });
  if (!post.ok) throw new Error(`bluesky_post_${post.status}`);
  return providerIdFrom(post, (j) => j.uri);
}

// Reddit — OAuth2 refresh-token flow then submit a link post
async function sendReddit(ch, text, link) {
  const tokenRes = await fetch("https://www.reddit.com/api/v1/access_token", {
    method: "POST",
    headers: {
      "content-type": "application/x-www-form-urlencoded",
      authorization: `Basic ${Buffer.from(`${ch.clientId}:${ch.clientSecret}`).toString("base64")}`,
    },
    body: new URLSearchParams({ grant_type: "refresh_token", refresh_token: ch.token }),
    signal: AbortSignal.timeout(10000),
  });
  if (!tokenRes.ok) throw new Error(`reddit_token_${tokenRes.status}`);
  const { access_token } = await tokenRes.json();
  const res = await fetch(`https://oauth.reddit.com/r/${encodeURIComponent(ch.subreddit)}/api/submit`, {
    method: "POST",
    headers: {
      "content-type": "application/x-www-form-urlencoded",
      authorization: `Bearer ${access_token}`,
    },
    body: new URLSearchParams({
      sr: ch.subreddit,
      kind: "link",
      title: text.split("\n")[0].slice(0, 300),
      url: link,
      resubmit: "true",
      api_type: "json",
    }),
    signal: AbortSignal.timeout(10000),
  });
  if (!res.ok) throw new Error(`reddit_${res.status}`);
  const j = await res.json().catch(() => null);
  if (j?.json?.errors?.length) throw new Error(`reddit_${String(j.json.errors[0]?.[0] || "error").slice(0, 60)}`);
  return j?.json?.data?.name || j?.json?.data?.id || null;
}

// Pinterest — pin the product image with title + link (needs an image)
async function sendPinterest(ch, text, link, product) {
  const imageUrl = product?.image && String(product.image).startsWith("http") ? product.image : null;
  if (!imageUrl) throw new Error("pinterest_no_image");
  const res = await fetch("https://api.pinterest.com/v5/pins", {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${ch.token}` },
    body: JSON.stringify({
      board_id: ch.boardId,
      title: text.split("\n")[0].slice(0, 100),
      description: text.slice(0, 500),
      link,
      media_source: { source_type: "image_url", url: imageUrl },
    }),
    signal: AbortSignal.timeout(10000),
  });
  if (!res.ok) throw new Error(`pinterest_${res.status}`);
  return providerIdFrom(res, (j) => j.id);
}

// WordPress — publish a post via the REST API (application password auth)
async function sendWordPress(ch, text, link) {
  const base = ch.wpUrl.replace(/\/+$/, "");
  const auth = `Basic ${Buffer.from(`${ch.wpUser}:${ch.wpPass}`).toString("base64")}`;
  const res = await fetch(`${base}/wp-json/wp/v2/posts`, {
    method: "POST",
    headers: { "content-type": "application/json", authorization: auth },
    body: JSON.stringify({
      title: text.split("\n")[0].slice(0, 80),
      content: `<p>${text.replace(/\n/g, "<br>")}</p><p><a href="${link}">${link}</a></p>`,
      status: "publish",
    }),
    signal: AbortSignal.timeout(12000),
  });
  if (!res.ok) throw new Error(`wordpress_${res.status}`);
  return providerIdFrom(res, (j) => j.id);
}

/**
 * One dispatcher for every creator channel (it replaces three copies of the
 * chain). Returns the provider's post id, or null when the channel gives none.
 * `mediaProduct` = the product whose media Facebook may use (only the
 * scheduled run passes one); `product` = the one Instagram/Pinterest picture.
 */
async function sendToChannel(ch, { text, link, product = null, mediaProduct = null, webhook = {}, card = null }) {
  // The owner's channel engine sends its card (one clean photo, four lines, the links as buttons: channelCard.js).
  if (card && ch.type === "telegram") return sendTelegramCard(ch, card);
  switch (ch.type) {
    case "telegram": return sendTelegram(ch, text, mediaProduct || product);
    case "webhook": return sendWebhook(ch, { text, link, ...webhook });
    case "facebook": return sendFacebook(ch, text, link, mediaProduct || undefined);
    case "discord": return sendDiscord(ch, text);
    case "slack": return sendSlack(ch, text);
    case "whatsapp": return sendWhatsApp(ch, text, link);
    case "instagram": return sendInstagram(ch, text, link, product);
    case "x": return sendX(ch, text, link);
    case "linkedin": return sendLinkedIn(ch, text, link);
    case "mastodon": return sendMastodon(ch, text, link);
    case "bluesky": return sendBluesky(ch, text, link);
    case "reddit": return sendReddit(ch, text, link);
    case "pinterest": return sendPinterest(ch, text, link, product);
    case "wordpress": return sendWordPress(ch, text, link);
    default: throw new Error("unknown_channel");
  }
}

/** Log one creator-channel attempt through the publication gate. */
async function recordCreatorAttempt({ contentType, marketerId, productId, channel, providerId = null, error = null, text, link }) {
  return recordPublication({
    contentId: `${contentType}_${marketerId}_${productId}`,
    contentType,
    brandId: marketerId,
    productId,
    channel,
    status: error ? "FAILED" : "PUBLISHED", // the gate turns an id-less send into DELIVERED_UNVERIFIED
    externalId: providerId,
    error,
    text,
    link,
  });
}

// ─── core runner ────────────────────────────────────────────────────────────
// ─── core runner ────────────────────────────────────────────────────────────

function pickProduct(cfg, pool) {
  const ids = cfg.productIds?.length ? cfg.productIds : pool.map((p) => p.id);
  const items = ids.map((id) => pool.find((p) => p.id === id)).filter(Boolean);
  if (!items.length) return null;
  // "no product left behind": always pick the one posted longest ago (or never)
  const lastPost = {};
  for (const h of cfg.history || []) {
    if (!lastPost[h.productId] || h.ts > lastPost[h.productId]) lastPost[h.productId] = h.ts;
  }
  // Among products posted equally long ago, one with written words goes first.
  items.sort((a, b) => (lastPost[a.id] || 0) - (lastPost[b.id] || 0) || (pitchFor(b) ? 1 : 0) - (pitchFor(a) ? 1 : 0));
  return items[0];
}

// ─── 📣 the owner's channel: one engine from the latest radar board ──────────
// src/lib/growth/channelEngine.js decides (candidates from the board only, gates, one identity per
// product, Trend Heat + Smart Buy, a different trend every post, 14 days without a repeat unless the
// evidence changed, 90 minutes between posts). Here: the history is read strictly and written with a
// compare-and-swap (two runs can never both send: 20.11 had a product twice, 79 s apart), the item is
// checked at the store right before the post, and the plan is kept as the proof of where it came from.
export const CHANNEL_HISTORY_KEY = (id) => `channel:history:${id}`;
export const CHANNEL_PLAN_KEY = (id) => `channel:plan:${id}`;

/** One kv row with its version (updated_at), strictly: a failed read is { ok:false }. */
export async function kvReadVersioned(key) {
  if (!SB_URL || !SB_KEY) return { ok: false };
  let res;
  try {
    res = await fetch(`${SB_URL}/rest/v1/kv?key=eq.${encodeURIComponent(key)}&select=value,updated_at`, { headers: { apikey: SB_KEY, Authorization: `Bearer ${SB_KEY}` }, signal: AbortSignal.timeout(10000) });
  } catch { noteKvReadFailed(key); return { ok: false }; }
  const copy = res.clone();
  const row = await readKvResponse(key, res);
  if (row.failed) return { ok: false };
  const version = row.found ? (await copy.json().catch(() => []))?.[0]?.updated_at || null : null;
  return { ok: true, found: row.found, value: row.found ? row.value : null, version };
}

/** Compare-and-swap: written only while the row is still at `version` (or, with none, still missing). */
export async function kvSwapVersioned(key, value, version) {
  assertKvWritable(key);
  const h = { apikey: SB_KEY, Authorization: `Bearer ${SB_KEY}`, "content-type": "application/json" };
  const res = version
    ? await fetch(`${SB_URL}/rest/v1/kv?key=eq.${encodeURIComponent(key)}&updated_at=eq.${encodeURIComponent(version)}&select=key`, { method: "PATCH", headers: { ...h, Prefer: "return=representation" }, body: JSON.stringify({ value: JSON.stringify(value) }), signal: AbortSignal.timeout(10000) })
    // No row yet: a row another run inserted first wins (ignore-duplicates answers with no row).
    : await fetch(`${SB_URL}/rest/v1/kv?on_conflict=key&select=key`, { method: "POST", headers: { ...h, Prefer: "resolution=ignore-duplicates,return=representation" }, body: JSON.stringify({ key, value: JSON.stringify(value) }), signal: AbortSignal.timeout(10000) });
  if (!res.ok) throw new Error(`kv_write_failed_${res.status}`);
  const rows = await res.json().catch(() => []);
  return Array.isArray(rows) && rows.length === 1;
}

/** Read, change, compare-and-swap; `change` returning null means the slot is taken. */
export async function updateChannelHistory(key, change, { attempts = 4, read = kvReadVersioned, swap = kvSwapVersioned } = {}) {
  for (let i = 0; i < attempts; i++) {
    const cur = await read(key);
    if (!cur.ok) return { ok: false, error: "history_unreadable" };
    const next = change(Array.isArray(cur.value) ? cur.value : []);
    if (next === null) return { ok: false, error: "slot_taken" };
    if (await swap(key, next, cur.version)) return { ok: true, value: next };
  }
  return { ok: false, error: "history_changed_during_write" };
}

/** What the plan keeps as proof (server-only): the board it read, the ranking and every named rejection. */
function planProof(plan, extra = {}) {
  const row = (c) => ({ rank: c.rank, source: c.source, itemId: c.itemId, productId: c.productId, title: String(c.title || "").slice(0, 80), trend: c.trend?.key, label: c.match?.label, heat: c.heat?.score, buy: c.buy?.score, opportunity: c.opportunity, confidence: c.confidence, weekPct: c.evidence?.weekPct, orders: c.evidence?.after, from: c.evidence?.from, to: c.evidence?.to });
  return { engine: plan.engine, at: plan.at, boardAt: plan.boardAt, counts: plan.counts, top: plan.ranked.slice(0, 15).map(row), rejected: plan.rejected.slice(0, 60), telegram: { reason: plan.telegram.reason, pick: plan.telegram.pick ? row(plan.telegram.pick) : null, skipped: (plan.telegram.skipped || []).slice(0, 20) }, instagram: plan.instagram.pkg ? { state: plan.instagram.pkg.state, pick: row(plan.instagram.pick), caption: plan.instagram.pkg.caption } : { reason: plan.instagram.reason }, ...(plan.dupe ? { dupe: { version: plan.dupe.version, room: plan.dupe.room, counts: plan.dupe.counts, ready: plan.dupe.ready, top: plan.dupe.ranked.slice(0, 10).map(row), rejected: plan.dupe.rejected.slice(0, 30) } } : {}), ...extra };
}

export async function runChannelEngine(store, marketerId, cfg, origin, board, { now = Date.now(), env = process.env } = {}) {
  const note = (ok, detail, extra = {}) => {
    cfg.logs = [{ ts: Date.now(), ok, channel: "telegram", detail: `engine: ${detail}`.slice(0, 400), text: extra.text || "", productId: extra.productId || null }, ...(cfg.logs || [])].slice(0, MAX_LOGS_PER_CREATOR);
  };
  // 🕯️ Nothing on Saturday or on Friday from 15:00, Israel time, whoever started the run (quietHours.js). Asked
  // before anything is read: on Saturday 21.11 at 18:44 this engine posted, and no rule here said otherwise.
  if (quietNow(now)) return quietRun(cfg, now);
  const channels = (cfg.channels || []).filter((ch) => ch.type === "telegram");
  if (!channels.length) { note(false, "no_telegram_channel"); return { ok: false, error: "no_telegram_channel" }; }
  if (!board || !Array.isArray(board.concepts)) { note(false, "radar_board_missing: nothing sent"); return { ok: false, error: "radar_board_missing" }; }
  const historyKey = CHANNEL_HISTORY_KEY(marketerId);
  const hist = await kvReadVersioned(historyKey);
  if (!hist.ok) { note(false, "history_unreadable: nothing sent (never a repeat by accident)"); return { ok: false, error: "history_unreadable" }; }
  const products = (store.__products || []).filter((p) => p.marketerId === marketerId);
  const plan = planChannels(board, products, { telegram: Array.isArray(hist.value) ? hist.value : [] }, { now, siteOrigin: origin });
  // 🚪 The store's gate (storeGate.js, 1.12): a title with a maker's brand or a model code ("Magcubic HY300 Pro",
  // "QCY Crossky C50i") is never posted — its most specific name is the model, so the market check read a projector
  // sold by thousands as 17 similar listings (posted 26.11). Famous brands, unlisted kinds and copy claims too.
  // And a one-word name is no name: on 25.11 a toy claw machine went out titled "טבעת" (a ring).
  const gateOf = (c) => identityRefusal(c.storeTitle || c.title) || identityRefusal(c.title)
    || (String(hebrewName(c) || c.title || "").trim().split(/\s+/).filter(Boolean).length < 2 ? "name_unclear" : null);
  const tried = [];
  for (const c of plan.ranked) { const why = gateOf(c); if (why) tried.push({ itemId: c.itemId, reason: why }); }
  // 🛡️ Items the Radar Guardian blocked after a post that broke a rule are never posted again (guard:blocklist).
  const bl = await kvGet("guard:blocklist").catch(() => null);
  const blocked = new Set(Array.isArray(bl) ? bl.map(String) : []);
  for (const c of plan.ranked) if (blocked.has(String(c.itemId))) tried.push({ itemId: c.itemId, reason: "guard_blocked" });
  // 🖼️ One clean photo per post (the owner, 1.12): only items whose photo the channel-photos check read with no
  // word on it (coupons, banners, a seller's text) — the map `channel:photos`, written by Actions → "Channel photos".
  const photos = await kvGet("channel:photos").catch(() => null);
  for (const c of plan.ranked) if (!gateOf(c) && !blocked.has(String(c.itemId)) && !cleanPhotoOf(photos, c.itemId, { now })) tried.push({ itemId: c.itemId, reason: "photo_unchecked" });
  // ✨ The owner's channel posts dupes only (the owner, 9.12: "זה לא דיופים זה לא מושך… לא רק ברנד דיופ אלא כל דיופ בעולם
  // שהוא טרנד חם ולהיט"): a main-lane candidate that is not a look-alike (a soap dispenser, a gadget) stays out.
  for (const c of plan.ranked) if (!isDupe(c)) tried.push({ itemId: c.itemId, reason: "not_a_dupe" });
  let ranked = plan.ranked.filter((c) => !gateOf(c) && !blocked.has(String(c.itemId)) && cleanPhotoOf(photos, c.itemId, { now }));
  ranked = ranked.filter(isDupe);
  // ✨ The dupe lane (dupeLane.js, the owner, 6.12): look-alikes the market check refused as saturated, back at the
  // highest bar, through the same identity check, blocklist and clean photo; two a day at most, after the main lane.
  const dupe = dupePlan(board, products, { now, siteOrigin: origin });
  const dupeRoom = dupesToday(hist.value, { now }) < DUPE_LANE.perDay;
  for (const c of dupe.ranked) { const why = gateOf(c) || (blocked.has(String(c.itemId)) ? "guard_blocked" : null) || (!cleanPhotoOf(photos, c.itemId, { now }) ? "photo_unchecked" : null); if (why) tried.push({ itemId: c.itemId, reason: `dupe:${why}` }); }
  let dupes = dupeRoom ? dupe.ranked.filter((c) => !gateOf(c) && !blocked.has(String(c.itemId)) && cleanPhotoOf(photos, c.itemId, { now })) : [];
  // 👶→🛍️ The hunter's birth dupes (the hunter's birthDupe.js): a newborn thing's look-alike, measured rising over days
  // by the hunter, after the dupe lane's own candidates and under the same daily cap, identity check and clean photo.
  if (dupeRoom) {
    const { channelCandidate } = await import("../src/lib/growth/birthDupeLane.js");
    const { shelfCandidate } = await import("../src/lib/growth/birthDupeLane.js");
    const { identityRefusal } = await import("../src/lib/growth/storeGate.js");
    // The trend shelf's dupes of the morning (68 looks read every day) first, then the hunter's birth dupes.
    const shelf = ((await kvGet("shelf:dupes").catch(() => null))?.items || []).map(shelfCandidate).filter(Boolean);
    const born = [...shelf, ...((await kvGet("hunter:birth-dupes").catch(() => null))?.items || []).map(channelCandidate).filter(Boolean)];
    for (const c of born) {
      const why = identityRefusal(c.title) || (blocked.has(String(c.itemId)) ? "guard_blocked" : null) || (!cleanPhotoOf(photos, c.itemId, { now }) ? "photo_unchecked" : null);
      if (why) { tried.push({ itemId: c.itemId, reason: `birth:${why}` }); continue; }
      if (!dupes.some((d) => String(d.itemId) === c.itemId)) dupes.push(c);
    }
  }
  // A failed safety read must never look like an empty blocklist or an editorial hold.
  try {
    for (const key of ["guard:blocklist", "channel:photos", ...(dupeRoom ? ["shelf:dupes", "hunter:birth-dupes"] : [])]) assertKvWritable(key);
  } catch {
    note(false, "channel_inputs_unreadable");
    return { ok: false, error: "channel_inputs_unreadable" };
  }
  // 📦 The Instagram package is prepared from the SAME gated list. planChannels picks before the store's gate, so
  // the package kept in the plan named a maker's brand and model ("Magcubic HY300 Pro", found 3.12). Still
  // PREPARED only: nothing is sent to Instagram from here.
  const ig = selectNext(ranked.filter((c) => !identityRefusalStrict(c.storeTitle || c.title)), [], { channel: "instagram", now });
  const gated = { ...plan, instagram: { ...ig, pkg: ig.pick ? instagramPackage(ig.pick) : null } };
  gated.dupe = { version: dupe.version, room: dupeRoom, counts: dupe.counts, ready: dupes.length, ranked: dupe.ranked, rejected: dupe.rejected };
  for (let attempt = 0; attempt < 3; attempt++) {
    // Dupes first (the owner, 9.12): the dupe lane's look-alikes, then the main lane's (which holds only dupes now).
    let sel = dupes.length ? selectNext(dupes, Array.isArray(hist.value) ? hist.value : [], { channel: "telegram", now }) : { pick: null, reason: "no_dupe" };
    if (!sel.pick && sel.reason !== "too_soon") {
      const m = selectNext(ranked, Array.isArray(hist.value) ? hist.value : [], { channel: "telegram", now });
      if (m.pick || m.reason === "too_soon") sel = m;
    }
    if (!sel.pick) {
      await kvSet(CHANNEL_PLAN_KEY(marketerId), planProof(gated, { tried, sent: null })).catch(() => {});
      note(false, `${sel.reason}${sel.lastAt ? ` (last ${sel.lastAt})` : ""} · ${plan.counts.ranked} strong of ${plan.counts.candidates} from the board of ${String(board.at || "").slice(0, 16)}`);
      const held = attempt === 0 && board.concepts.length > 0 &&
        ["no_dupe", "too_soon", "every_strong_candidate_was_posted_or_its_trend_is_recent", "nothing_clears_the_bar_today"].includes(sel.reason);
      return { ok: false, error: sel.reason, ...(held ? { held: sel.reason } : {}) };
    }
    const pick = sel.pick;
    // The store's own facts right before the post: the item must still be there, priced in shekels, ≥95%.
    const facts = pick.itemId ? await aliexpressItemFacts(pick.itemId, { env }).catch(() => null) : null;
    const bad = !facts ? "store_check_failed" : facts.sat === "low" ? "low_satisfaction_at_send" : !(facts.price > 0) ? "no_store_price_at_send" : pick.lane === "dupe" && !dupeSatisfied(facts) ? "dupe_satisfaction_at_send" : null;
    const drop = (list) => list.filter((c) => c !== pick && !c.keys.some((k) => pick.keys.includes(k)));
    if (bad) { tried.push({ itemId: pick.itemId, reason: bad }); ranked = drop(ranked); dupes = drop(dupes); continue; }
    pick.verified = facts;
    const short = pick.linkKind === "store" ? await aliexpressShortLink(pick.itemId, { env }).catch(() => null) : null;
    const storeLink = pick.linkKind === "site" ? trackLink(pick.link, "telegram", pick.productId) : short || pick.link;
    // 🖱️ The buy button opens the site's own /out/<post id> (clickLedger.js; the owner, 9.12): a person's press is
    // counted, then forwarded to this very store link, kept on the post's record. A link the door cannot forward
    // (a site link) goes out as it was.
    const claim = { ...claimOf(pick, { channel: "telegram", now: Date.now() }), lane: pick.lane === "dupe" ? "dupe" : "main" };
    const outLink = forwardable(storeLink) ? `${CARD.site}/out/${claim.id}` : null;
    if (outLink) claim.out = storeLink;
    const link = outLink || storeLink;
    const joinTg = /^https:\/\//.test(String(cfg.joinLinks?.telegram || "")) ? cfg.joinLinks.telegram : CARD.join;
    // The deals-group post (the owner, 7.12: an album of the store's clean photos, a personal opening, the store's
    // own dated proof, "לרכישה 👇" and the link; dealsPost.js). The four-line card stays the fallback when the store's
    // proof or a name cannot be said.
    const deals = dealsPost(pick, { facts, photos: cleanPhotosOf(photos, pick.itemId, { now }), buy: link, join: joinTg, now: Date.now() });
    const card = deals.refused
      ? channelCard(pick, { price: facts.price, photo: cleanPhotoOf(photos, pick.itemId, { now }), buy: link, join: joinTg, site: /^https:\/\//.test(String(origin || "")) ? origin : CARD.site })
      : { album: deals.photos, caption: deals.caption, lines: deals.lines };
    if (card.refused) { tried.push({ itemId: pick.itemId, reason: deals.refused ? `${deals.refused}+${card.refused}` : card.refused }); ranked = drop(ranked); dupes = drop(dupes); continue; }
    const post = { text: card.lines.join("\n") };
    const held = await updateChannelHistory(historyKey, (list) => withClaim(list, claim, { now: Date.now() }));
    if (!held.ok) { note(false, held.error === "slot_taken" ? "another run holds the slot: nothing sent" : held.error); return { ok: false, error: held.error }; }
    const media = { id: pick.productId || `ae-${pick.itemId}`, title: hebrewName(pick) || pick.title, image: facts.image || pick.image, images: facts.images || [] };
    let providerId = null;
    let error = null;
    for (const ch of channels) {
      const conn = await checkChannelConnection(store, ch.type, ch);
      if (conn === "BLOCKED" || conn === "DEGRADED") { error = `connection_${conn.toLowerCase()}`; continue; }
      try {
        providerId = await sendToChannel(ch, { text: post.text, link, card, product: media, mediaProduct: media });
        await markChannelVerified(ch.type);
      } catch (e) { error = String(e?.message || e); }
      await recordCreatorAttempt({ contentType: "creator_autopilot", marketerId, productId: media.id, channel: ch.type, providerId, error: providerId ? null : error, text: post.text, link });
    }
    await updateChannelHistory(historyKey, (list) => settleClaim(list, claim.id, { providerId, error, now: Date.now() }));
    await kvSet(CHANNEL_PLAN_KEY(marketerId), planProof(gated, { tried, sent: { claim: claim.id, providerId, error, link, text: post.text } })).catch(() => {});
    if (providerId) {
      cfg.lastRunAt = Date.now();
      cfg.nextRunAt = Math.max(nextSmartRun(cfg.intervalMinutes), Date.now() + ENGINE.minGapMinutes * 60_000);
      cfg.runCount = (cfg.runCount || 0) + 1;
      cfg.history = [{ productId: media.id, ts: Date.now() }, ...(cfg.history || [])].slice(0, 500);
    } else {
      cfg.nextRunAt = Date.now() + 60 * 60_000;
    }
    note(Boolean(providerId), providerId ? `sent ${pick.lane === "dupe" ? "dupe " : ""}${pick.source} ${pick.trend.key} · heat ${pick.heat.score} · buy ${pick.buy.score} · rank 1 of ${pick.of}${pick.returnReason ? ` · back: ${pick.returnReason.code}` : ""}` : `failed: ${error}`, { text: post.text, productId: media.id });
    return { ok: Boolean(providerId), text: post.text, results: [{ channel: "telegram", ok: Boolean(providerId), providerId, status: publicationGate(providerId ? "PUBLISHED" : "FAILED", providerId) }] };
  }
  await kvSet(CHANNEL_PLAN_KEY(marketerId), planProof(gated, { tried, sent: null })).catch(() => {});
  note(false, `the store check failed for the top candidates: ${tried.map((t) => `${t.itemId} ${t.reason}`).join(", ")}`);
  return { ok: false, error: "store_check_failed" };
}

export async function runOne(store, marketerId, cfg, origin) {
  const marketer = (store.__marketers || []).find((m) => m.id === marketerId);
  const allProducts = store.__products || [];
  const sharedLinks = sharedAffiliateLinks(allProducts);
  // Catalog integrity: a product whose affiliate link is shared by other
  // products (it opens the store home page) is never promoted.
  let pool = allProducts.filter((p) => p.marketerId === marketerId && p.status === "approved" && isPromotable(p, allProducts, sharedLinks));
  // Hot-only (src/lib/growth/hotGate.js): the owner's channel posts only products the radar keeps today
  // (all 8 criteria: hot now, rising, not saturated in Israel …); none → nothing is posted.
  let hotReason = null;
  const ownerChannel = isOwnerChannel(marketerId);
  // 🕯️ The owner's channel is quiet on Saturday and on Friday from 15:00 (Israel), in every channel mode.
  if (ownerChannel && quietNow()) return quietRun(cfg);
  if (cfg.hotOnly === true || ownerChannel) {
    const board = await kvGet("radar:board", null).catch(() => null);
    // The owner's channel (21.11): the one engine over the latest radar board (runChannelEngine);
    // cfg.channelMode "hot" keeps the earlier KEEP-list path, "looks" the looks-only path.
    if (ownerChannel && cfg.channelMode !== "hot" && cfg.channelMode !== "looks") return runChannelEngine(store, marketerId, cfg, origin, board);
    // The owner's channel (21.11): her dupes rising on the radar today, never twice, never in a burst
    // (src/lib/growth/hotGate.js lookPool + freshForChannel). Another studio with hotOnly keeps the
    // radar's KEEP list (hotOnlyPool); cfg.channelMode "hot" gives the owner that list again.
    const gate = ownerChannel && cfg.channelMode !== "hot" ? lookPool(pool, board) : hotOnlyPool(pool, board);
    pool = gate.pool;
    hotReason = gate.reason ? `${gate.reason}${gate.looks?.length ? ` (${gate.looks.map((l) => l.id).join(", ")})` : ""}` : null;
    if (pool.length) {
      // The publish log is the memory of what was sent: unreadable → nothing is sent (never a repeat by accident).
      const sentLog = await kvGet(PUBLISH_LOG_KEY).catch(() => null);
      const fresh = Array.isArray(sentLog) ? freshForChannel(pool, sentLog, { brandId: marketerId, now: Date.now() }) : { pool: [], tooSoon: false, unreadable: true };
      pool = fresh.pool;
      if (fresh.unreadable) hotReason = "publish_log_unreadable";
      else if (fresh.tooSoon) hotReason = `too_soon_after ${fresh.lastAt}`;
      else if (!pool.length) hotReason = "every_rising_look_was_posted_in_the_last_14_days";
    }
  }
  const product = pickProduct(cfg, pool);

  // If a real UGC asset exists for this product, use it for image-capable
  // external channels while keeping the canonical product record untouched.
  let publishProduct = product;
  try {
    const ugcAssets = await kvGet(`ugc:assets:${product?.id}`, []);
    const latestUgc = Array.isArray(ugcAssets)
      ? ugcAssets.find((a) => a?.videoUrl && a?.videoStatus === "completed" && a?.synthetic === true)
        || ugcAssets.find((a) => a?.imageUrl && a?.synthetic === true)
      : null;
    if (latestUgc) {
      publishProduct = {
        ...product,
        image: latestUgc.imageUrl || product.image,
        ugcImage: latestUgc.imageUrl || null,
        videoUrl: latestUgc.videoUrl || null,
        ugcVideo: latestUgc.videoUrl || null,
      };
    }
  } catch { /* UGC is an optional amplifier; never block normal publishing */ }

  if (!product) {
    cfg.logs = [
      { ts: Date.now(), ok: false, channel: "-", detail: hotReason ? `hot-only: ${hotReason}` : "no products in pool", text: "" },
      ...(cfg.logs || []),
    ].slice(0, MAX_LOGS_PER_CREATOR);
    return { ok: false, error: "no products" };
  }

  const slug = marketer?.slug || marketerId;
  const baseLink = productPostLink(cfg, origin, product, slug);
  const tags = pickTags(product);

  // Custom template wins if the creator wrote one; otherwise the smart
  // rotating-caption engine writes the post (angle + price + desc + tags).
  let text = cfg.template?.trim()
    ? renderTemplate(cfg.template, product, baseLink)
    : smartCaption(product, baseLink, tags, cfg.runCount);
  if (cfg.aiPolish) text = await aiPolish(text, product);

  const results = [];
  for (const ch of cfg.channels || []) {
    const connStatus = await checkChannelConnection(store, ch.type, ch);
    if (connStatus === "BLOCKED") {
      results.push({ channel: ch.type, ok: false, detail: "connection_blocked_or_expired" });
      continue;
    }
    if (connStatus === "DEGRADED") {
      results.push({ channel: ch.type, ok: false, detail: "connection_degraded" });
      continue;
    }
    // Per-channel UTM link so the creator can see exactly which channel
    // brings the traffic. Links are swapped in AFTER AI polish (the polish
    // prompt forbids touching links, and this keeps them intact anyway).
    const link = trackLink(baseLink, ch.type, product.id);
    const chText = withAdDisclosure(link === baseLink ? text : text.split(baseLink).join(link));
    try {
      const providerId = await sendToChannel(ch, { text: chText, link, product: publishProduct, mediaProduct: publishProduct, webhook: { product, marketerId, source: "likelink-autopilot" } });
      await markChannelVerified(ch.type);
      results.push({ channel: ch.type, ok: true, providerId, status: publicationGate("PUBLISHED", providerId) });
      await recordCreatorAttempt({ contentType: "creator_autopilot", marketerId, productId: product.id, channel: ch.type, providerId, text: chText, link });
    } catch (e) {
      results.push({ channel: ch.type, ok: false, detail: String(e.message || e) });
      await recordCreatorAttempt({ contentType: "creator_autopilot", marketerId, productId: product.id, channel: ch.type, error: String(e.message || e), text: chText, link });
    }
  }

  const anyOk = results.some((r) => r.ok);
  // Only consume the normal publishing slot after a real channel succeeded.
  // Failed external requests stay retryable instead of being recorded as success.
  if (anyOk) {
    cfg.lastRunAt = Date.now();
    cfg.nextRunAt = nextSmartRun(cfg.intervalMinutes);
    cfg.runCount = (cfg.runCount || 0) + 1;
  } else {
    cfg.nextRunAt = Date.now() + Math.max(15, Math.min(Number(cfg.intervalMinutes) || 60, 60)) * 60000;
  }
  // Failed external publication must not consume the product's rotation slot.
  // The same product remains first in line for a verified retry.
  if (anyOk) {
    cfg.history = [{ productId: product.id, ts: Date.now() }, ...(cfg.history || [])].slice(0, 500);
  }
  cfg.logs = [
    {
      ts: Date.now(),
      ok: anyOk,
      channel: results.map((r) => r.channel).join(","),
      detail: results.map((r) => (r.ok ? "sent" : r.detail)).join(", "),
      text,
      productId: product.id,
    },
    ...(cfg.logs || []),
  ].slice(0, MAX_LOGS_PER_CREATOR);

  return { ok: anyOk, text, results };
}

// ─── 🚨 Price-Drop Flash — פוסט מיידי כשהקמעונאי מוריד מחיר ────────────────
// נקרא מ-api/price-watch.mjs ברגע זיהוי הירידה. מפרסם עכשיו (בלי לחכות לתור)
// לכל הערוצים המחוברים, צורך את הסלוט המתוכנן ומתעד בלוגים של היוצרת.

function priceDropCaption(product, listed, live, pct, link) {
  const name = product.title || product.name || "פריט שאהבת";
  const tags = pickTags(product).join(" ");
  return [
    `🚨 ירידת מחיר ${pct}%!`,
    `${name}`,
    `היה ${listed} ₪ — עכשיו רק ${live} ₪`,
    `ככה זה כשקונים חכם 😌`,
    `לפרטים ולבדיקה בחנות 👉 ${link}`,
    tags,
    ``,
    `המחיר ירד לבד · הפוסט יצא לבד · נוצר בתוך Likelink 💜`,
  ].join("\n");
}

export async function announcePriceDrop(marketerId, product, listed, live, origin) {
  if (!SB_URL || !SB_KEY) return { ok: false, error: "supabase_not_configured" };
  const listedN = Number(listed);
  const liveN = Number(live);
  if (!Number.isFinite(listedN) || listedN <= 0 || !Number.isFinite(liveN) || liveN <= 0) {
    return { ok: false, error: "bad_prices" };
  }
  const pct = Math.max(1, Math.round(((listedN - liveN) / listedN) * 100));
  // 🚪 The owner's channel has one door, the channel engine (the store's gate, the checked photo, the card): a
  // price flash never reaches it. 🕯️ And no flash goes out by itself in the quiet hours.
  if (isOwnerChannel(marketerId)) return { ok: false, skipped: "owner_channel_engine_only" };
  if (quietNow()) return { ok: false, skipped: "quiet_hours" };

  const [store, marketersRow] = await Promise.all([
    kvGet(KV_KEY),
    kvGet("marketplace:marketers"),
  ]);
  const cfg = store?.[marketerId];
  if (!cfg?.enabled || !Array.isArray(cfg.channels) || !cfg.channels.length) {
    return { ok: false, error: "autopilot_not_configured" };
  }
  const marketer = (Array.isArray(marketersRow) ? marketersRow : []).find((m) => m.id === marketerId);
  const slug = marketer?.slug || marketerId;
  const baseLink = productPostLink(cfg, origin, product, slug);

  const results = [];
  for (const ch of cfg.channels) {
    const connStatus = await checkChannelConnection(store, ch.type, ch);
    if (connStatus === "BLOCKED") {
      results.push({ channel: ch.type, ok: false, detail: "connection_blocked_or_expired" });
      continue;
    }
    if (connStatus === "DEGRADED") {
      results.push({ channel: ch.type, ok: false, detail: "connection_degraded" });
      continue;
    }
    const link = trackLink(baseLink, ch.type, `drop_${product.id}`);
    const chText = withAdDisclosure(priceDropCaption(product, listedN, liveN, pct, link));
    try {
      const providerId = await sendToChannel(ch, { text: chText, link, product, webhook: { product, marketerId, source: "likelink-pricedrop", event: "price_drop", listed: listedN, live: liveN, pct } });
      results.push({ channel: ch.type, ok: true, providerId, status: publicationGate("PUBLISHED", providerId) });
      await recordCreatorAttempt({ contentType: "price_drop", marketerId, productId: product.id, channel: ch.type, providerId, text: chText, link });
    } catch (e) {
      results.push({ channel: ch.type, ok: false, detail: String(e.message || e) });
      await recordCreatorAttempt({ contentType: "price_drop", marketerId, productId: product.id, channel: ch.type, error: String(e.message || e), text: chText, link });
    }
  }

  // צורך את הסלוט המתוכנן + לוג — הפוסט המיידי נחשב כפרסום, לא כפילות
  try {
    const anyOk = results.some((r) => r.ok);
    cfg.lastRunAt = Date.now();
    cfg.nextRunAt = nextSmartRun(cfg.intervalMinutes);
    cfg.runCount = (cfg.runCount || 0) + 1;
    cfg.history = [{ productId: product.id, ts: Date.now() }, ...(cfg.history || [])].slice(0, 500);
    cfg.logs = [
      {
        ts: Date.now(),
        ok: anyOk,
        channel: results.map((r) => r.channel).join(","),
        detail: results.map((r) => (r.ok ? "sent" : r.detail)).join(", "),
        text: priceDropCaption(product, listedN, liveN, pct, baseLink),
        productId: product.id,
        event: "price_drop",
      },
      ...(cfg.logs || []),
    ].slice(0, MAX_LOGS_PER_CREATOR);
    await kvSet(KV_KEY, stripRuntime(store));
  } catch { /* best-effort */ }

  return { ok: results.some((r) => r.ok), results };
}

// ─── ✨ New-product launch announcement ─────────────────────────────────────
// מעלה מוצר אחד → הוא יוצא מיד לכל הערוצים המחוברים של היוצרת (מעבר לתור המתוכנן),
// עם אותו קפטן חכם, אותם לינקים ממוקדי-ערוץ ואותה היסטוריה. חד-פעמי לכל מוצר.
async function announceNewProduct(store, marketerId, cfg, product, origin) {
  const marketer = (store.__marketers || []).find((m) => m.id === marketerId);
  const slug = marketer?.slug || marketerId;
  const baseLink = productPostLink(cfg, origin, product, slug);
  const tags = pickTags(product);

  // Same caption engine as the scheduled run — consistent voice everywhere.
  const text = cfg.template?.trim()
    ? renderTemplate(cfg.template, product, baseLink)
    : smartCaption(product, baseLink, tags, cfg.runCount);

  const results = [];
  for (const ch of cfg.channels || []) {
    const connStatus = await checkChannelConnection(store, ch.type);
    if (connStatus === "BLOCKED") {
      results.push({ channel: ch.type, ok: false, detail: "connection_blocked_or_expired" });
      continue;
    }
    if (connStatus === "DEGRADED") {
      results.push({ channel: ch.type, ok: false, detail: "connection_degraded" });
      continue;
    }
    const link = trackLink(baseLink, ch.type, product.id);
    const chText = withAdDisclosure(link === baseLink ? text : text.split(baseLink).join(link));
    try {
      const providerId = await sendToChannel(ch, { text: chText, link, product, webhook: { product, marketerId, source: "likelink-new-product", event: "new_product" } });
      results.push({ channel: ch.type, ok: true, providerId, status: publicationGate("PUBLISHED", providerId) });
      await recordCreatorAttempt({ contentType: "new_product", marketerId, productId: product.id, channel: ch.type, providerId, text: chText, link });
    } catch (e) {
      results.push({ channel: ch.type, ok: false, detail: String(e.message || e) });
      await recordCreatorAttempt({ contentType: "new_product", marketerId, productId: product.id, channel: ch.type, error: String(e.message || e), text: chText, link });
    }
  }

  // ההשקה המיידית נחשבת פרסום מלא: צורכת את הסלוט המתוכנן (לא כפילות) + לוג.
  const anyOk = results.some((r) => r.ok);
  cfg.lastRunAt = Date.now();
  cfg.nextRunAt = nextSmartRun(cfg.intervalMinutes);
  cfg.runCount = (cfg.runCount || 0) + 1;
  cfg.history = [{ productId: product.id, ts: Date.now() }, ...(cfg.history || [])].slice(0, 500);
  cfg.logs = [
    {
      ts: Date.now(),
      ok: anyOk,
      channel: results.map((r) => r.channel).join(","),
      detail: results.map((r) => (r.ok ? "sent" : r.detail)).join(", "),
      text,
      productId: product.id,
      event: "new_product",
    },
    ...(cfg.logs || []),
  ].slice(0, MAX_LOGS_PER_CREATOR);

  return { ok: anyOk, results };
}

// ─── ✨ Brand Pulse — הפרסום העצמי של הפלטפורמה ────────────────────────────
// כשהקרון/ה-Swarm רצים, גם בלי יוצרת ספציפית, המערכת מפרסמת מדי 24 שעות
// את "סיפור המערכת" של Likelink לערוצי המותג שהבעלים הגדיר (Telegram/Webhook):
//   BRAND_TELEGRAM_BOT = bot token   ·   BRAND_TELEGRAM_CHAT = chat/id
//   BRAND_WEBHOOK_URL  = Make/Zapier/n8n webhook (אופציונלי)
// הטקסט תמיד בעברית, תמיד עם לינק חזרה ל-likelink2.app (כולל UTM), וכל פוסט
// מספר את אותו סיפור: "החנות מפרסמת לבד — וזה קורה בתוך Likelink". זהו מעגל
// שיווקי עצמי שנמשך בלי שאף אחד יגע בדבר.

const BRAND_PULSE_KEY = "brand_pulse:meta";
const BRAND_POSTS_KEY = "brand_pulse:posts"; // public Luna self-publish feed
const BRAND_PULSE_COOLDOWN_MS = 24 * 60 * 60 * 1000; // פעם ביום (ערוצים חיצוניים)
const BRAND_WEB_COOLDOWN_MS = 6 * 60 * 60 * 1000;    // פיד האתר עצמו — עד 4 פרסומים ביום

const BRAND_PULSE_STORIES_HE = [
  [
    "🤖 LikeLink2 — סביבת מסחר ויצירה עם Luna.",
    "מוצרים מקבלים עמוד ציבורי, קישורי מעקב ותוכן שניתן לשתף.",
    "פעולות ענן ופרסום חיצוני מוצגות רק כשהן באמת בוצעו.",
  ].join("\n"),
  [
    "💜 מה קורה בתוך LikeLink2?",
    "Luna מנתחת נתונים זמינים, יוצרת נכסים, ומציגה את מצב ההפצה.",
    "חיבורי ערוצים נדרשים לפני פרסום חיצוני.",
  ].join("\n"),
  [
    "🚀 Studio אחד למוצרים, UGC, תוכן, קמפיינים וצמיחה.",
    "המערכת עוקבת אחרי קליקים, הזמנות ופעולות שיווק שנרשמו בפועל.",
    "הנתונים מוצגים ללא מספרי דמו.",
  ].join("\n"),
  [
    "🎬 יצירת תוכן, Stories ו-AI Video בתוך ה-Studio.",
    "אפשר להכין תוכן ולשתף אותו ידנית, או להפעיל AutoPilot לאחר חיבור ערוץ אמיתי.",
    "כל פרסום חיצוני מקבל סטטוס לפי תוצאת הערוץ.",
  ].join("\n"),
];

// ── Publication log ──────────────────────────────────────────────────────────
// Every publish attempt is persisted with a TRUTHFUL state so the Studio, the
// CEO dashboard and the public home page can show exactly what went out, on
// which channel, with which provider id — or exactly what failed / what is
// waiting for a connection. Secrets are never stored here.
const PUBLISH_LOG_KEY = "publish:log";
const PUBLISH_LOG_MAX = 60;

export const PUBLICATION_STATE = {
  PUBLISHED: "PUBLISHED",
  PUBLISHED_UNVERIFIED: "PUBLISHED_UNVERIFIED",
  DELIVERED_UNVERIFIED: "DELIVERED_UNVERIFIED",
  PENDING: "PENDING",
  FAILED: "FAILED",
  REQUIRES_CONNECTION: "REQUIRES_CONNECTION",
};

async function readPublishLog() {
  try {
    const rows = await kvGet(PUBLISH_LOG_KEY);
    return Array.isArray(rows) ? rows : [];
  } catch {
    return [];
  }
}

async function recordPublication(entry = {}) {
  const now = Date.now();
  const rec = {
    id: `pub_${now}_${Math.random().toString(36).slice(2, 8)}`,
    contentId: String(entry.contentId || "").slice(0, 120) || null,
    contentType: String(entry.contentType || "brand_pulse").slice(0, 40),
    brandId: entry.brandId ? String(entry.brandId).slice(0, 80) : "platform",
    productId: entry.productId ? String(entry.productId).slice(0, 80) : null,
    channel: String(entry.channel || "unknown").slice(0, 40),
    // The publishing gate (src/lib/publishing/adapters.js): PUBLISHED only
    // with the provider's own id — an id-less success is DELIVERED_UNVERIFIED.
    status: PUBLICATION_STATE[publicationGate(entry.status, entry.externalId)] || PUBLICATION_STATE.PENDING,
    publishedAt: new Date(now).toISOString(),
    externalId: entry.externalId ? String(entry.externalId).slice(0, 120) : null,
    error: entry.error ? String(entry.error).slice(0, 200) : null,
    attempts: Number(entry.attempts) > 0 ? Number(entry.attempts) : 1,
    attemptOf: entry.attemptOf ? String(entry.attemptOf).slice(0, 80) : null,
    text: entry.text ? String(entry.text).slice(0, 1200) : null,
    link: entry.link ? String(entry.link).slice(0, 400) : null,
  };
  try {
    const next = [rec, ...(await readPublishLog())].slice(0, PUBLISH_LOG_MAX);
    await kvSet(PUBLISH_LOG_KEY, next);
  } catch { /* the log is best-effort — never break a real publish */ }
  return rec;
}

/** Public projection of the log: no post copy, no identifiers beyond ids. */
function publicPublications(rows = [], limit = 24) {
  return (Array.isArray(rows) ? rows : []).slice(0, limit).map((r) => ({
    id: r.id,
    contentId: r.contentId || null,
    contentType: r.contentType || null,
    brandId: r.brandId || "platform",
    productId: r.productId || null,
    channel: r.channel || null,
    status: r.status || PUBLICATION_STATE.PENDING,
    publishedAt: r.publishedAt || null,
    externalId: r.externalId || null,
    error: r.error || null,
    attempts: Number(r.attempts) || 1,
    attemptOf: r.attemptOf || null,
  }));
}

// ── cron heartbeat ───────────────────────────────────────────────────────────
// The only honest proof that the schedule itself fires: every real cron
// invocation stamps this key. The dashboard reads it instead of probing a
// made-up endpoint, so "the schedule is not running" is only ever said when a
// beat really is missing or stale.
const CRON_BEAT_KEY = "cron:beat";
// vercel.json schedules the autopilot cron daily → two missed days is stale.
const CRON_BEAT_STALE_MS = 2 * 24 * 3600 * 1000;

async function recordCronBeat(mode) {
  const now = Date.now();
  const prev = (await readCronBeatRaw()) || {};
  const row = {
    lastBeatAt: now,
    lastMode: String(mode || "daily").slice(0, 20),
    beats: (Number(prev.beats) || 0) + 1,
    modes: { ...(prev.modes && typeof prev.modes === "object" ? prev.modes : {}), [String(mode || "daily")]: now },
  };
  try { await kvSet(CRON_BEAT_KEY, row); } catch { /* best-effort */ }
  return row;
}

async function readCronBeatRaw() {
  try {
    const row = await kvGet(CRON_BEAT_KEY);
    return row && typeof row === "object" ? row : null;
  } catch {
    return null;
  }
}

/** Public cron truth. `lastBeatAt: null` really means "never observed". */
async function buildCronReport() {
  const row = await readCronBeatRaw();
  const lastBeatAt = Number(row?.lastBeatAt) || null;
  return {
    lastBeatAt,
    lastBeatIso: lastBeatAt ? new Date(lastBeatAt).toISOString() : null,
    lastMode: row?.lastMode || null,
    beats: Number(row?.beats) || 0,
    staleAfterMs: CRON_BEAT_STALE_MS,
    stale: lastBeatAt ? Date.now() - lastBeatAt > CRON_BEAT_STALE_MS : true,
    everRun: Boolean(lastBeatAt),
  };
}

/**
 * Truthful channel availability for the PLATFORM (brand) account. External
 * channels are opt-in through env credentials; the site's own feed is always
 * available, so the platform can always publish to itself.
 */
function platformChannelAvailability() {
  return [
    { provider: "web", connected: true, verified: true, scope: "platform", channelLabel: "לוגו האתר · Site feed" },
    { provider: "telegram", connected: Boolean(process.env.BRAND_TELEGRAM_BOT && process.env.BRAND_TELEGRAM_CHAT), verified: Boolean(process.env.BRAND_TELEGRAM_BOT && process.env.BRAND_TELEGRAM_CHAT), scope: "platform", channelLabel: "Telegram" },
    { provider: "webhook", connected: Boolean(process.env.BRAND_WEBHOOK_URL), verified: Boolean(process.env.BRAND_WEBHOOK_URL), scope: "platform", channelLabel: "Webhook" },
  ];
}

export async function publishBrandPulse(origin, opts = {}) {
  if (!SB_URL || !SB_KEY) return { ok: false, error: "supabase_not_configured" };
  const store = await kvGet(KV_KEY);
  const meta = store[BRAND_PULSE_KEY] || {};
  // webOnly=true → self-publish to the site's own feed only, on a faster 6h
  // rhythm (visitor Cloud-Passport self-heal). Full run keeps the daily
  // cadence for the optional external channels.
  // 🕯️ In the quiet hours (Saturday, Friday from 15:00, Israel) every run is web-only: the site's own feed
  // keeps its rhythm and nothing goes to an outside channel, whichever job asked.
  const isWebOnly = Boolean(opts.webOnly) || quietNow();
  const lastTs = isWebOnly ? (meta.webTs || 0) : (meta.ts || 0);
  const cooldownMs = isWebOnly ? BRAND_WEB_COOLDOWN_MS : BRAND_PULSE_COOLDOWN_MS;
  if (Date.now() - lastTs < cooldownMs) return { ok: false, skipped: "cooldown" };

  const channels = [];
  if (process.env.BRAND_TELEGRAM_BOT && process.env.BRAND_TELEGRAM_CHAT) {
    channels.push({ type: "telegram", botToken: process.env.BRAND_TELEGRAM_BOT, chatId: process.env.BRAND_TELEGRAM_CHAT });
  }
  if (process.env.BRAND_WEBHOOK_URL) {
    channels.push({ type: "webhook", url: process.env.BRAND_WEBHOOK_URL });
  }
  // Dependency-free: even with zero external channels, Luna ALWAYS publishes
  // to the platform's OWN site feed (brand_pulse:posts) — the official site
  // is the first channel. External channels are optional amplifiers.
  const webSelfPublish = true;

  // 🎀 Luna — the platform's digital ambassador — presents today's star item
  // (deterministic rotation across qualifying approved products). Real traffic
  // instead of a generic brand story; falls back when there's nothing to feature.
  let spotlight = null;
  try {
    const productsRow = await kvGet("marketplace:products");
    const list = Array.isArray(productsRow) ? productsRow : Object.values(productsRow || {});
    const sharedLinks = sharedAffiliateLinks(list);
    const pool = list.filter(
      (p) => p && p.status === "approved" && Number(p.price) > 0 && /^https?:/i.test(String(p.image || ""))
        // Never feature a product whose affiliate link is shared by other products
        // (it opens the store's home page, not the product) — catalogIntegrity.js.
        && isPromotable(p, list, sharedLinks)
    );
    if (pool.length) spotlight = pool[(meta.run || 0) % pool.length];
  } catch { /* classic brand-pulse fallback */ }

  const story = BRAND_PULSE_STORIES_HE[(meta.run || 0) % BRAND_PULSE_STORIES_HE.length];
  const utm = "utm_source=brandpulse&utm_medium=autopilot&utm_campaign=self_marketing";
  const link = spotlight
    ? `${origin}/?product=${encodeURIComponent(spotlight.id)}&${utm}`
    : `${origin}/?${utm}`;
  const storyLink = spotlight ? `${origin}/story/${encodeURIComponent(spotlight.id)}` : "";
  const text = spotlight
    ? `🎀 ${lunaHook(spotlight.id)}\n\n${spotlight.title}${Number(spotlight.price) > 0 ? ` · ${spotlight.price} ₪` : ""}\n${link}${storyLink ? `\n📱 הסטורי שלי בגוגל: ${storyLink}` : ""}\n\n💜 פותחים סטודיו חינם · ${origin}/?${utm}`
    : `${story}\n\n💜 פותחים סטודיו חינם · ${link}`;

  const results = [];
  const pulseContentId = `pulse_${(meta.run || 0) + 1}`;
  for (const ch of (isWebOnly ? [] : channels)) {
    let externalId = null;
    let failure = null;
    try {
      if (ch.type === "telegram") {
        externalId = await sendTelegram(ch, text);
      } else if (ch.type === "webhook") {
        externalId = await sendWebhook(ch, { text, source: "likelink-brand-pulse", link });
      }
      results.push({ channel: ch.type, ok: true, externalId });
    } catch (e) {
      failure = String(e.message || e);
      results.push({ channel: ch.type, ok: false, detail: failure });
    }
    // Persist the truthful outcome of THIS channel attempt.
    await recordPublication({
      contentId: pulseContentId,
      contentType: "luna_pulse",
      productId: spotlight?.id || null,
      channel: ch.type,
      status: failure ? PUBLICATION_STATE.FAILED : PUBLICATION_STATE.PUBLISHED,
      externalId,
      error: failure,
      text,
      link,
    });
  }
  // No external channel configured is not a failure — it is a connection the
  // owner still has to make. Say so, in the log the CEO dashboard reads.
  if (!isWebOnly && !channels.length) {
    await recordPublication({
      contentId: pulseContentId,
      contentType: "luna_pulse",
      productId: spotlight?.id || null,
      channel: "external",
      status: PUBLICATION_STATE.REQUIRES_CONNECTION,
      error: "no_external_channel_configured",
      text,
      link,
    });
  }

  // 🎀 SELF-PUBLISH (dependency-free): the official site itself is the channel.
  // Luna's brand story is appended to a public web feed (brand_pulse:posts) —
  // rendered on likelink2.vercel.app for every visitor, always, no secrets.
  let webPublished = false;
  let webPostId = null;
  try {
    const feed = (await kvGet(BRAND_POSTS_KEY)) || [];
    const list = Array.isArray(feed) ? feed : [];
    webPostId = `bp_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    list.push({
      id: webPostId,
      contentId: pulseContentId,
      ts: Date.now(),
      text,
      link,
      spotlight: spotlight ? { id: spotlight.id, title: spotlight.title, price: spotlight.price, image: spotlight.image } : null,
      channels: results.map((r) => r.channel),
    });
    // Cap = publish:log length (60): a logged publication keeps its post.
    while (list.length > 60) list.shift(); // cap, append-only otherwise
    await kvSet(BRAND_POSTS_KEY, list);
    webPublished = true;
    results.push({ channel: "web", ok: true, externalId: webPostId });
  } catch (e) {
    results.push({ channel: "web", ok: false, detail: String(e.message || e) });
  }
  await recordPublication({
    contentId: pulseContentId,
    contentType: "luna_pulse",
    productId: spotlight?.id || null,
    channel: "web",
    status: webPublished ? PUBLICATION_STATE.PUBLISHED : PUBLICATION_STATE.FAILED,
    externalId: webPostId,
    error: webPublished ? null : "site_feed_write_failed",
    text,
    link,
  });

  const anyOk = results.some((r) => r.ok) || isWebOnly; // web self-publish always counts
  if (anyOk) {
    try {
      store[BRAND_PULSE_KEY] = {
        ts: isWebOnly ? (meta.ts || 0) : Date.now(), // external-channel rhythm untouched by web ticks
        webTs: Date.now(),
        run: (meta.run || 0) + 1,
      };
      await kvSet(KV_KEY, stripRuntime(store));
      await recordVeritasPulse("brand_pulse_publish", {
        spotlightId: spotlight?.id || null,
        mode: isWebOnly ? "web_selfheal" : "daily",
      });
    } catch { /* best-effort */ }
  }
  return { ok: anyOk, results };
}

/**
 * ☁️ Passport-triggered self-heal: keeps the site's own feed alive WITHOUT any
 * cron dependency. Called from store.mjs when a visitor (holding a signed
 * Cloud Passport) loads the brand-pulse feed: if the newest post is older than
 * staleMs, publish one web-only Luna post. Idempotent — the 6h web cooldown
 * inside publishBrandPulse prevents duplicates even under concurrent triggers.
 */
export async function ensureBrandPulseFresh(origin, staleMs = BRAND_WEB_COOLDOWN_MS) {
  if (!SB_URL || !SB_KEY) return { ok: false, error: "supabase_not_configured" };
  let newest = 0;
  try {
    const feed = await kvGet(BRAND_POSTS_KEY);
    const list = Array.isArray(feed) ? feed : [];
    newest = list.reduce((m, p) => Math.max(m, Number(p?.ts) || 0), 0);
  } catch (e) {
    return { ok: false, selfHeal: "failed", error: String(e.message || e).slice(0, 120) };
  }
  if (Date.now() - newest < staleMs) {
    return { ok: true, selfHeal: "not_needed", newestTs: newest };
  }
  const r = await publishBrandPulse(origin, { webOnly: true });
  return {
    ok: Boolean(r.ok),
    selfHeal: r.ok ? "published" : (r.skipped || "failed"),
    results: r.results,
  };
}

// Runs every enabled automation whose slot is due. Shared by the Vercel cron
// and the "tick" mode (browsers ping it on visits, so scheduled posts go out
// on time even on the Hobby plan, where crons fire only once a day).
async function runDue(origin, opts = {}) {
  if (!SB_URL || !SB_KEY) return { ok: false, error: "supabase_not_configured" };
  const [store, marketersRow, productsRow] = await Promise.all([
    kvGet(KV_KEY),
    kvGet("marketplace:marketers"),
    kvGet("marketplace:products"),
  ]);
  store.__marketers = Array.isArray(marketersRow) ? marketersRow : [];
  store.__products = Array.isArray(productsRow) ? productsRow : [];

  const startTime = Date.now();
  // Time budget: Vercel kills the function at maxDuration (60s). Reserving the
  // tail for the final kvSet + brand pulse means a full run NEVER hits it.
  const MAX_RUN_MS = 35000;
  const maxCreators = Number(opts?.maxCreators) || Infinity;

  const ran = [];
  const held = [];
  let budgetHit = false;
  // 🕯️ No scheduled post on Saturday or on Friday from 15:00 (Israel): a due slot moves to the next open hour.
  const quiet = quietNow();
  for (const [marketerId, cfg] of Object.entries(store)) {
    if (ran.length >= maxCreators) break;
    if (marketerId.startsWith("__")) continue;
    if (!cfg?.enabled) continue;
    if ((cfg.nextRunAt || 0) > Date.now()) continue;
    if (quiet) { cfg.nextRunAt = nextOpenSlot(Date.now(), { daylight: DAYLIGHT }); held.push(marketerId); continue; }
    if (Date.now() - startTime > MAX_RUN_MS) { budgetHit = true; break; }

    // ── Crash-safe claim ──
    // Reserve the slot BEFORE publishing and persist it immediately. If the
    // function dies mid-send, the next run/tick sees the claimed slot and
    // never republishes the same post (no duplicate spam). runOne() refines
    // the slot with the smart scheduler at its end anyway.
    const previousSlot = cfg.nextRunAt;
    cfg.nextRunAt = nextSmartRun(cfg.intervalMinutes);
    try { await kvSet(KV_KEY, stripRuntime(store)); } catch {
      // Never send when the reservation is unconfirmed. Do not move the
      // creator's original slot forward in the trailing queue write.
      cfg.nextRunAt = previousSlot;
      ran.push({ marketerId, ok: false, reason: "claim_unconfirmed" });
      continue;
    }

    const r = await runOne(store, marketerId, cfg, origin);
    ran.push({ marketerId, ok: r.ok, ...(r.held ? { held: r.held } : {}) });

    // Persist progress after EVERY creator: a killed function can then only
    // lose the creator currently in flight — never the whole batch's work.
    try { await kvSet(KV_KEY, stripRuntime(store)); } catch { /* best-effort */ }
  }
  try {
    await kvSet(KV_KEY, stripRuntime(store));
  } catch { /* best-effort */ }

  // Self-marketing engine: once a day, tell the world the platform story.
  // Runs even when no creator is due — so the site markets itself in the
  // background, through the same channels the owner configured for the brand.
  // Gated on budget: it must never be the straw that breaks the 60s limit.
  if (!budgetHit) {
    try {
      await publishBrandPulse(origin);
    } catch { /* never let brand pulse break the main run */ }
  }

  return { ok: true, ran, budgetHit, quiet, held: held.length };
}

// ─── 🌱 CLOUD GROWTH CYCLE — LikeLink self-promotion (FREE core capability) ──
// Runs on the SAME daily cron as autopilot. Discovers content opportunities
// from REAL catalog data, creates content assets, and stores them for SEO /
// sitemap exposure. Deterministic, idempotent, bounded — never invents data.
async function runGrowthCycle() {
  try {
    const now = Date.now();
    const [products, marketers, sales, clicks] = await Promise.all([
      kvGet("marketplace:products", []),
      kvGet("marketplace:marketers", []),
      kvGet("marketplace:sales", []),
      kvGet("marketplace:clicks", []),
    ]);
    const prodList = Array.isArray(products) ? products : [];
    const salesArr = Array.isArray(sales) ? sales : [];
    const clicksArr = Array.isArray(clicks) ? clicks : [];

    // 1. Discover opportunities (score = sales*100 + clicks*10 + image bonus)
    const ops = [];
    for (const p of prodList) {
      if (!p?.id || !p.title) continue;
      const s = { clicks: clicksArr.filter((c) => c?.productId === p.id).length, sales: salesArr.filter((x) => x?.productId === p.id).length };
      ops.push({ type: "product_discovery", productId: p.id, title: p.title, category: p.category, price: p.price, image: p.image, score: s.sales * 100 + s.clicks * 10 + (p.image ? 5 : 0), reason: s.sales > 0 ? "real_sales" : s.clicks > 0 ? "real_clicks" : "catalog_entry" });
    }
    const cats = {};
    for (const p of prodList) { if (p.category) cats[p.category] = (cats[p.category] || 0) + 1; }
    for (const [cat, count] of Object.entries(cats)) { if (count >= 2) ops.push({ type: "category_page", category: cat, productCount: count, score: count * 20 }); }
    const top = prodList.find((p) => p?.status === "approved" && p?.image) || prodList[0];
    if (top) ops.push({ type: "luna_story", productId: top.id, title: top.title, category: top.category, score: 30 });
    ops.push({ type: "educational", title: "איך לפתוח סטודיו ב-Likelink", score: 10 });
    ops.sort((a, b) => b.score - a.score);

    // 2. Create content assets (top 5, idempotent — dedupe by destination URL)
    const mkId = (ts) => `content_${ts}_${Math.random().toString(36).slice(2, 8)}`;
    const assets = [];
    for (const opp of ops.slice(0, 5)) {
      let dest = null, extra = {};
      if (opp.type === "product_discovery") {
        const p = prodList.find((x) => x.id === opp.productId);
        if (!p) continue;
        dest = `/p/${p.id}`; extra = { product: { id: p.id, title: p.title, price: p.price, image: p.image, category: p.category } };
      } else if (opp.type === "category_page") {
        dest = `/feed?cat=${opp.category}`; extra = { category: opp.category, productCount: opp.productCount };
      } else if (opp.type === "luna_story") {
        const p = prodList.find((x) => x.id === opp.productId);
        if (!p) continue;
        dest = `/p/${p.id}?utm_source=luna`; extra = { character: "לונה", product: { id: p.id, title: p.title, price: p.price } };
      } else {
        dest = "/sell";
      }
      assets.push({ contentId: mkId(now), type: opp.type, title: opp.title || opp.category || "Likelink", createdAt: now, status: "published", destination: { url: dest }, ...extra });
    }

    // 3. Store (dedupe by destination URL — never duplicate content)
    const rawExisting = await kvGet("growth:content");
    const existing = Array.isArray(rawExisting) ? rawExisting : [];
    const existingUrls = new Set(existing.map((a) => a?.destination?.url).filter(Boolean));
    const fresh = assets.filter((a) => a.destination?.url && !existingUrls.has(a.destination.url));
    const merged = [...fresh, ...existing].slice(0, 100);
    await kvSet("growth:content", merged);

    // 4. Store opportunities for observability
    await kvSet("growth:opportunities", ops.slice(0, 20));

    return { ok: true, opportunities: ops.length, created: fresh.length, total: merged.length };
  } catch (e) {
    return { ok: false, error: String(e.message || e).slice(0, 160) };
  }
}

export default async function handler(req, res) {
  // Lightweight observability path: no cloud/autopilot imports, no auth modules,
  // no scheduler initialization. This must stay independently bootable so
  // production health checks cannot be taken down by a heavy dependency.
  if (req.method === "POST" || req.method === "GET") {
    const statusUrl = new URL(req.url, "https://likelink2.vercel.app");
    if (statusUrl.searchParams.get("mode") === "status" || statusUrl.searchParams.get("action") === "status") {
      // The DURABLE job state is the source of truth: enumerate every
      // `growth:job:*` row that really exists in the cloud and union it with
      // the manifest, so this path can never silently hide a job that the main
      // path reports. The manifest below must stay identical to
      // AUTONOMOUS_JOBS in src/lib/cloud/autonomousJobs.js — a test locks it
      // (a hardcoded list already drifted once and hid a real job).
      const MANIFEST_JOB_IDS = [
        "autonomous-growth-cycle","daily-trend-scan","site-campaign-cycle",
        "affiliate-product-import","affiliate-product-rotation","brand-pulse-publish",
        "brand-pulse-external","opportunity-discovery","brand-pulse-freshness",
        "autonomous-ugc-video-production","autonomous-ugc-distribution",
        "autonomous-ugc-video-poll","autonomous-creative-refresh",
        "discovery-sweep","native-reel-audit","marketing-engine",
        "distribution-autorun",
        "publishing-orchestrator",
        "affiliate-earnings",
      ];
      const readKV = async (key, fallback) => {
        const sbUrl = process.env.VITE_SUPABASE_URL;
        const sbKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.VITE_SUPABASE_ANON_KEY;
        if (!sbUrl || !sbKey) return fallback;
        try {
          const r = await fetch(`${sbUrl}/rest/v1/kv?key=eq.${encodeURIComponent(key)}&select=value`, {
            headers: { apikey: sbKey, Authorization: `Bearer ${sbKey}` },
            signal: AbortSignal.timeout(8000),
          });
          if (!r.ok) return fallback;
          const rows = await r.json();
          return rows?.[0]?.value ? JSON.parse(rows[0].value) : fallback;
        } catch { return fallback; }
      };
      // Real registered job ids straight from the persistence layer. Failure
      // degrades to the manifest only — never to an invented list.
      const enumerateJobIds = async () => {
        const sbUrl = process.env.VITE_SUPABASE_URL;
        const sbKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.VITE_SUPABASE_ANON_KEY;
        if (!sbUrl || !sbKey) return [];
        try {
          const r = await fetch(`${sbUrl}/rest/v1/kv?key=like.${encodeURIComponent("growth:job:%")}&select=key`, {
            headers: { apikey: sbKey, Authorization: `Bearer ${sbKey}` },
            signal: AbortSignal.timeout(8000),
          });
          if (!r.ok) return [];
          const rows = await r.json();
          return (Array.isArray(rows) ? rows : [])
            .map((row) => String(row?.key || ""))
            .filter((k) => k.startsWith("growth:job:"))
            .map((k) => k.slice("growth:job:".length))
            .filter(Boolean);
        } catch { return []; }
      };
      const discovered = await enumerateJobIds();
      const jobIds = [...new Set([...discovered, ...MANIFEST_JOB_IDS])];
      const jobs = await Promise.all(jobIds.map(async (id) => {
        const state = await readKV(`growth:job:${id}`, {});
        return {
          id,
          state: state?.state || "PENDING",
          lastRunAt: state?.lastRunAt || null,
          nextRunAt: state?.nextRunAt || null,
          durationMs: state?.durationMs || null,
          result: state?.result || null,
        };
      }));
      // Same keys src/lib/cloud/cloudAutopilot.js writes (CLOUD_CYCLE_KEY /
      // SITE_FEED_KEY) — the old names were never written, so this path always
      // reported the cloud cycle as "never run".
      const cloudMeta = await readKV("cloud_autopilot:meta", {});
      const feed = await readKV("site_campaign:feed", []);
      const feedList = Array.isArray(feed) ? feed : [];
      const latest = feedList[0] || null;
      // Cron beat read inline (no heavy imports): same key + same stale rule
      // as buildCronReport, so this path agrees on NEVER_RUN vs OVERDUE.
      const beatRow = await readKV("cron:beat", null);
      const beatAt = Number(beatRow?.lastBeatAt) || null;
      const cron = {
        lastBeatAt: beatAt,
        lastBeatIso: beatAt ? new Date(beatAt).toISOString() : null,
        lastMode: beatRow?.lastMode || null,
        beats: Number(beatRow?.beats) || 0,
        staleAfterMs: CRON_BEAT_STALE_MS,
        stale: beatAt ? Date.now() - beatAt > CRON_BEAT_STALE_MS : true,
        everRun: Boolean(beatAt),
      };
      // Publish log read inline (no heavy imports): truthful rows only.
      const publishRows = await readKV(PUBLISH_LOG_KEY, []);
      const lastRuns = jobs.map(j => Number(j.lastRunAt || 0)).filter(Number.isFinite).filter(Boolean);
      const lastRun = lastRuns.length ? Math.max(...lastRuns) : null;
      // Truthful state for the growth-job queue too: the same rules as the
      // main status mode — no credentials means nothing can run.
      const jobsPersistence = process.env.VITE_SUPABASE_URL && (process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.VITE_SUPABASE_ANON_KEY)
        ? "connected"
        : "not_configured";
      const report = buildSchedulerReport(jobs, jobsPersistence);
      json(res, {
        ok: true,
        scheduler: report,
        cloudConfigured: jobsPersistence === "connected",
        publications: publicPublications(publishRows),
        connections: platformChannelAvailability(),
        cron,
        queue: {
          jobs,
          dueCount: report.dueCount,
          lastFireAt: report.lastFireAt,
          lastFireAgeSec: report.lastFireAgeSec,
          overdue: report.overdue,
          nextFireAt: report.nextFireAt,
        },
        // The tab reports its own heartbeat; the server never invents one.
        heartbeat: null,
        lastRun: lastRun ? new Date(lastRun).toISOString() : null,
        cloud: {
          ok: true,
          lastRunAt: cloudMeta?.runAt || null,
          lastRunIso: cloudMeta?.runAt ? new Date(cloudMeta.runAt).toISOString() : null,
          lastSelected: cloudMeta?.lastSelectedId ? { id: cloudMeta.lastSelectedId, ts: cloudMeta.lastRunAt || null } : null,
          feed: { latest, entryCount: feedList.length, latestEntryAt: latest?.ts ? new Date(latest.ts).toISOString() : null },
          origin: "https://likelink2.vercel.app",
        },
      }, 200, req);
      return;
    }
  }
  if (req.method === "OPTIONS") { json(res, { ok: true }, 200, req); return; }
  const h = req.headers;
  const getH = (n) => (typeof h?.get === "function" ? h.get(n) : h?.[n]);
  // Public origin: single source of truth (api/_utils/origin.mjs). Never a
  // legacy/unknown Host header — falls back to production.
  const origin = process.env.PUBLIC_ORIGIN || process.env.LIKELINK_BASE_URL || "https://likelink2.vercel.app";

  // ── CRON: publish for every enabled creator whose slot is due ──
  const url = new URL(req.url, origin);
  // Vercel Cron → Bearer CRON_SECRET; GitHub cloud-dispatcher → Bearer AUTOPILOT_SECRET.
  // The spoofable x-vercel-cron header and ?secret= are not accepted.
  const isCron = req.method === "GET" && isAuthorizedCron(req, [process.env.AUTOPILOT_SECRET]);
  const cronMode = url.searchParams.get("cron") || "daily";
  const testReport = url.searchParams.get("testReport") === "1";

  if (isCron) {
    await loadAllDeps();
    // Stamp the schedule's own heartbeat — the evidence the dashboard shows
    // instead of a guess. Best-effort: a KV hiccup must never break the run.
    try { await recordCronBeat(cronMode); } catch { /* non-fatal */ }
    const _r = await runDue(origin);

    // LIGHT cron (every 15 min): queue processing + health check only.
    // Runs autonomous jobs whose intervals are due (15-min health checks,
    // hourly scans, etc.). Never runs the heavy daily content cycles.
    if (cronMode === "light") {
      let autonomousJobs = { ok: false, skipped: "not_run" };
      try {
        // Time-boxed instead of a fixed 2 jobs: the dispatcher really fires
        // every few hours (GitHub throttles "*/15"), so 2 jobs per beat left
        // most jobs overdue. 90s keeps the call inside the dispatcher's 200s
        // curl timeout and the 300s function limit.
        autonomousJobs = await runAllDueAutonomousJobs({ budgetMs: 90_000 });
      } catch (e) {
        autonomousJobs = { ok: false, error: String(e.message || e).slice(0, 120) };
      }
      json(res, { ok: true, cron: "light", due: _r, autonomousJobs }, 200, req);
      return;
    }

    // HOURLY cron: growth opportunity scan + analytics aggregation.
    // The autonomous jobs system handles hourly opportunity-discovery
    // and analytics aggregation via runAllDueAutonomousJobs.
    if (cronMode === "hourly") {
      let autonomousJobs = { ok: false, skipped: "not_run" };
      try {
        autonomousJobs = await runAllDueAutonomousJobs();
      } catch (e) {
        autonomousJobs = { ok: false, error: String(e.message || e).slice(0, 120) };
      }
      if (testReport) {
        try {
          const { sendOwnerDailyReport } = await import("./_utils/analytics.js");
          const report = await sendOwnerDailyReport({ force: true });
          json(res, { ok: true, cron: "hourly", autonomousJobs, report }, 200, req);
        } catch (e) {
          json(res, { ok: true, cron: "hourly", autonomousJobs, report: { ok: false, error: String(e.message || e).slice(0, 160) } }, 200, req);
        }
        return;
      }
      json(res, { ok: true, cron: "hourly", autonomousJobs }, 200, req);
      return;
    }

    // ── DAILY cron (default / cron=daily): full pipeline ──
    // Two authenticated callers can trigger it (Vercel Cron with CRON_SECRET
    // and the GitHub daily workflow with AUTOPILOT_SECRET) — the pipeline runs
    // at most once per ~20h so a creator never gets duplicate posts/payout runs.
    const force = url.searchParams.get("force") === "true";
    if (!force && !testReport) {
      const lastDaily = await kvGet(DAILY_RUN_KEY);
      const lastAt = Number(lastDaily?.at) || 0;
      if (lastAt && Date.now() - lastAt < DAILY_MIN_INTERVAL_MS) {
        json(res, { ..._r, cron: cronMode, daily: { skipped: "already_ran", lastRunAt: new Date(lastAt).toISOString() } }, 200, req);
        return;
      }
    }
    // Time budget (maxDuration is 300s): every step below checks it and is
    // reported as { skipped: "time_budget" } instead of being killed mid-write.
    const dailyStart = Date.now();
    const DAILY_BUDGET_MS = 240000;
    const overBudget = () => Date.now() - dailyStart > DAILY_BUDGET_MS;
    const budgetSkip = { ok: false, skipped: "time_budget" };

    // Payouts run FIRST: creators' money must never be starved by the long
    // content cycles. The processor is server-only and idempotent (stable
    // PayPal batch ids); failures are reported truthfully.
    let payoutRun = { ok: false, skipped: "not_run" };
    try {
      payoutRun = await processPendingPayouts();
    } catch (e) {
      payoutRun = { ok: false, error: String(e.message || e).slice(0, 160) };
    }

    // Official Site Campaign cycle — awaited (Vercel freezes the invocation
    // once the response is flushed, so fire-and-forget would silently drop it).
    let siteCycle = { ok: false, skipped: "not_run" };
    try {
      siteCycle = overBudget() ? budgetSkip : await runSiteCampaignCycle(origin);
    } catch (e) {
      siteCycle = { ok: false, error: String(e.message || e).slice(0, 120) };
    }
    // Cloud Growth Cycle — LikeLink self-promotion (idempotent, bounded).
    let growthCycle = { ok: false, skipped: "not_run" };
    try {
      growthCycle = overBudget() ? budgetSkip : await runGrowthCycle();
    } catch (e) {
      growthCycle = { ok: false, error: String(e.message || e).slice(0, 120) };
    }
    // Cloud Autopilot Cycle — trends + growth brain + campaign + feed + veritas.
    let cloudCycle = { ok: false, skipped: "not_run" };
    try {
      cloudCycle = overBudget() ? budgetSkip : await runCloudAutopilotCycle({ kvGet, kvSet, origin, env: process.env }, {});
    } catch (e) {
     cloudCycle = { ok: false, error: String(e.message || e).slice(0, 120) };
    }
    // WEEKLY cron: the full daily pipeline PLUS the weekly growth report.
    const isWeekly = cronMode === "weekly" || new Date().getUTCDay() === 1;

    // Owner-report self-test hook: `?testReport=1` on the cron path awaits the
    // send and returns Resend's exact result — used to diagnose delivery
    // without guessing (shows resend_error_xxx or the actual message id).
    if (testReport) {
      try {
        const { sendOwnerDailyReport } = await import("./_utils/analytics.js");
        const report = await sendOwnerDailyReport({ force: true });
        json(res, { ..._r, siteCycle, growthCycle, cloudCycle, report }, 200, req);
      } catch (e) {
        json(res, { ..._r, siteCycle, growthCycle, cloudCycle, report: { ok: false, error: String(e.message || e).slice(0, 160) } }, 200, req);
      }
      return;
    }
    let autonomousJobs = { ok: false, skipped: "not_run" };
    try {
      autonomousJobs = overBudget() ? budgetSkip : await runAllDueAutonomousJobs({ force });
    } catch (e) {
      autonomousJobs = { ok: false, error: String(e.message || e).slice(0, 120) };
    }

    // Daily Owner Cloud Report — AWAITED: a fire-and-forget send is dropped
    // when Vercel freezes the function after the response. Skips itself
    // unless OWNER_EMAIL is configured; never breaks the pipeline.
    let ownerReport = { ok: false, skipped: "not_run" };
    try {
      if (overBudget()) ownerReport = budgetSkip;
      else {
        const { sendOwnerDailyReport } = await import("./_utils/analytics.js");
        ownerReport = await sendOwnerDailyReport();
      }
    } catch (e) {
      ownerReport = { ok: false, error: String(e.message || e).slice(0, 120) };
    }
    // WEEKLY: also send the weekly growth report.
    let weeklyReport = { ok: false, skipped: isWeekly ? "not_run" : "not_weekly" };
    if (isWeekly) {
      try {
        if (overBudget()) weeklyReport = budgetSkip;
        else {
          const { sendWeeklyReport } = await import("./_utils/analytics.js");
          weeklyReport = await sendWeeklyReport({ force: true });
        }
      } catch (e) {
        weeklyReport = { ok: false, error: String(e.message || e).slice(0, 120) };
      }
    }
    // Completion marker for the once-per-day guard above (best-effort).
    try { await kvSet(DAILY_RUN_KEY, { at: Date.now(), mode: cronMode, durationMs: Date.now() - dailyStart }); } catch { /* next run retries */ }
    json(res, { ..._r, siteCycle, growthCycle, cloudCycle, autonomousJobs, payoutRun, ownerReport, weeklyReport, cron: cronMode, durationMs: Date.now() - dailyStart }, 200, req);
    return;
  }

  // ── Studio API ──
  if (req.method !== "POST") { json(res, { ok: false, error: "method_not_allowed" }, 405, req); return; }

  // Observability status may be requested through the query string as well as JSON.
  // This deliberately avoids depending on request-body parsing for production
  // health checks, because a read-only status probe must remain reliable even
  // when a platform/client has already normalized or consumed the request body.
  const queryMode = url.searchParams.get("mode") || url.searchParams.get("action");
  if (queryMode === "status") {
    try {
      const [jobsMod, cloudMod] = await Promise.all([
        import("../src/lib/cloud/autonomousJobs.js"),
        import("../src/lib/cloud/cloudAutopilot.js"),
      ]);
      const jobs = await jobsMod.getAutonomousJobStatus();
      const cloud = await cloudMod.getCloudCycleStatus({ kvGet, origin });
      const report = buildSchedulerReport(jobs);
      const publications = publicPublications(await readPublishLog());
      json(res, {
        ok: true,
        scheduler: report,
        cloudConfigured: report.persistence === "connected",
        publications,
        connections: platformChannelAvailability(),
        cron: await buildCronReport(),
        queue: {
          jobs: Array.isArray(jobs) ? jobs : [],
          dueCount: report.dueCount,
          lastFireAt: report.lastFireAt,
          lastFireAgeSec: report.lastFireAgeSec,
          overdue: report.overdue,
          nextFireAt: report.nextFireAt,
        },
        // Browser heartbeat hint: the tab reports its own activity through
        // `heartbeat` (epoch-ms of last real work + kind); the server never
        // invents it — absent means "no tab evidence", never "idle".
        heartbeat: null,
        cloud,
      }, 200, req);
      return;
    } catch (e) {
      json(res, { ok: false, error: String(e.message || e).slice(0, 160) }, 500, req);
      return;
    }
  }

  try {
    await loadAllDeps();
  } catch (e) {
    json(res, { ok: false, error: "autopilot_dependency_import_failed", detail: String(e?.message || e).slice(0, 500) }, 500, req);
    return;
  }

  let body;
  try {
    body = await readBody(req);
  } catch {
    json(res, { ok: false, error: "bad_json" }, 400, req);
    return;
  }

  const { mode, marketerId } = body || {};
  const requestedMode = mode || body?.action;

  // Structured production status — read-only and safe for external verification.
  // It reports persisted scheduler/cloud state, never credentials or channel secrets.
  if (requestedMode === "status") {
    try {
      const [jobs, cloud] = await Promise.all([
        getAutonomousJobStatus(),
        getCloudCycleStatus({ kvGet, origin }),
      ]);
      const report = buildSchedulerReport(jobs);
      const publications = publicPublications(await readPublishLog());
      json(res, {
        ok: true,
        scheduler: report,
        cloudConfigured: report.persistence === "connected",
        publications,
        connections: platformChannelAvailability(),
        cron: await buildCronReport(),
        queue: {
          jobs: Array.isArray(jobs) ? jobs : [],
          dueCount: report.dueCount,
          lastFireAt: report.lastFireAt,
          lastFireAgeSec: report.lastFireAgeSec,
          overdue: report.overdue,
          nextFireAt: report.nextFireAt,
        },
        // Echo the tab's own heartbeat evidence when the caller supplies it
        // (epoch-ms + work kind); never invented server-side.
        heartbeat: body?.heartbeat && typeof body.heartbeat === "object"
          ? {
              at: Number(body.heartbeat.at) || null,
              kind: String(body.heartbeat.kind || "tick").slice(0, 24),
            }
          : null,
        cloud,
      }, 200, req);
      return;
    } catch (e) {
      json(res, { ok: false, error: String(e.message || e).slice(0, 160) }, 500, req);
      return;
    }
  }

  // Browser tick — any visitor (throttled client-side) nudges due posts out.
  // Needs no secrets and no marketerId: it only publishes what creators
  // already scheduled. Must run BEFORE the marketerId check (tick sends none).
  if (requestedMode === "tick") {
    if (!SB_URL || !SB_KEY) { json(res, { ok: false, error: "supabase_not_configured" }, 500, req); return; }
    // One creator per ping: the visiting audience IS the scheduler. Many small,
    // fast invocations (<15s each) drain the queue — no invocation ever gets
    // near the 60s Vercel limit, and a killed tick loses at most one post.
    const _r2 = await runDue(origin, { maxCreators: 1 });
    json(res, _r2, 200, req);
    return;
  }

  // Public social-proof feed — no secret, no marketerId. Returns the latest
  // auto-published activity (product title + channels + event) so the site
  // can show a live "everything runs by itself" ticker to every visitor.
  // This is the on-site viral loop: real activity, happening visibly.
  if (requestedMode === "public-feed") {
    let events = [];
    try {
      if (SB_URL && SB_KEY) {
        const [store, productsRow] = await Promise.all([
          kvGet(KV_KEY),
          kvGet("marketplace:products"),
        ]);
        const productsList = Array.isArray(productsRow) ? productsRow : Object.values(productsRow || {});
        const titleOf = (id) => (productsList.find((p) => p.id === id) || {}).title || null;
        for (const cfg of Object.values(store || {})) {
          if (!cfg || typeof cfg !== "object" || !Array.isArray(cfg.logs)) continue;
          for (const log of cfg.logs) {
            if (!log || typeof log !== "object" || !log.ts) continue;
            events.push({
              ts: log.ts,
              ok: Boolean(log.ok),
              channels: String(log.channel || ""),
              event: log.event === "price_drop" ? "price_drop" : "autopost",
              product: titleOf(log.productId) || null,
            });
          }
        }
        events.sort((a, b) => b.ts - a.ts);
        events = events.slice(0, 12);
      }
    } catch { /* best-effort */ }
    const publications = publicPublications(await readPublishLog());
    json(res, { ok: true, events, publications, connections: platformChannelAvailability() }, 200, req);
    return;
  }

  // Retry a FAILED publication once, using only channels the platform really
  // has credentials for. Requires a verified session; never invents success:
  // the new record carries the provider id or the new error, and links back to
  // the attempt it replaces (attemptOf / attempts).
  if (requestedMode === "retry-publication") {
    if (!SB_URL || !SB_KEY) { json(res, { ok: false, error: "supabase_not_configured" }, 503, req); return; }
    const authHeader = String(getH("authorization") || "").replace(/^Bearer\s+/i, "").trim();
    const authUser = await verifyToken(authHeader);
    if (!authUser || (!authUser.id && !authUser.email)) {
      json(res, { ok: false, error: "unauthenticated" }, 401, req);
      return;
    }
    const pubId = String(body?.publicationId || "");
    const rows = await readPublishLog();
    const target = rows.find((r) => r && r.id === pubId);
    if (!target) { json(res, { ok: false, error: "publication_not_found" }, 404, req); return; }
    if (target.status !== PUBLICATION_STATE.FAILED) {
      json(res, { ok: false, error: "not_retryable", status: target.status }, 409, req);
      return;
    }
    if (!target.text || !target.link) {
      json(res, { ok: false, error: "retry_payload_missing" }, 409, req);
      return;
    }
    let externalId = null;
    let failure = null;
    try {
      if (target.channel === "telegram") {
        if (!process.env.BRAND_TELEGRAM_BOT || !process.env.BRAND_TELEGRAM_CHAT) throw new Error("telegram_not_connected");
        externalId = await sendTelegram(
          { botToken: process.env.BRAND_TELEGRAM_BOT, chatId: process.env.BRAND_TELEGRAM_CHAT },
          target.text
        );
      } else if (target.channel === "webhook") {
        if (!process.env.BRAND_WEBHOOK_URL) throw new Error("webhook_not_connected");
        await sendWebhook({ url: process.env.BRAND_WEBHOOK_URL }, { text: target.text, source: "likelink-brand-pulse", link: target.link });
      } else if (target.channel === "web") {
        // The site feed is a real channel: re-append the same stored post.
        const feedRows = (await kvGet(BRAND_POSTS_KEY)) || [];
        const list = Array.isArray(feedRows) ? feedRows : [];
        externalId = `bp_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
        list.push({
          id: externalId,
          contentId: target.contentId,
          ts: Date.now(),
          text: target.text,
          link: target.link,
          spotlight: null,
          channels: ["web"],
          retryOf: target.id,
        });
        while (list.length > 60) list.shift();
        await kvSet(BRAND_POSTS_KEY, list);
      } else {
        throw new Error("channel_not_retryable");
      }
    } catch (e) {
      failure = String(e?.message || e).slice(0, 200);
    }
    const again = await recordPublication({
      contentId: target.contentId,
      contentType: target.contentType,
      brandId: target.brandId,
      productId: target.productId,
      channel: target.channel,
      status: failure ? PUBLICATION_STATE.FAILED : PUBLICATION_STATE.PUBLISHED,
      externalId,
      error: failure,
      attempts: (Number(target.attempts) || 1) + 1,
      attemptOf: target.id,
      text: target.text,
      link: target.link,
    });
    json(res, {
      ok: !failure,
      publication: publicPublications([again])[0],
      error: failure || undefined,
    }, failure ? 502 : 200, req);
    return;
  }

  // Autonomous job status — for Studio dashboard / Luna command center
  // Shows cloud scheduler health: last run, next run, failures, queue depth
  if (requestedMode === "autonomous-jobs-status") {
    try {
      const status = await getAutonomousJobStatus();
      json(res, { ok: true, jobs: status }, 200, req);
    } catch (e) {
      json(res, { ok: false, error: String(e.message || e).slice(0, 160) }, 500, req);
    }
    return;
  }

  if (!marketerId) { json(res, { ok: false, error: "missing_marketerId" }, 400, req); return; }
  if (!SB_URL || !SB_KEY) { json(res, { ok: false, error: "supabase_not_configured" }, 500, req); return; }

  // ── Authorization (anti-IDOR): save/run may only touch the caller's OWN
  // studio. Ownership = the verified session email matches the studio's email
  // on record. Legacy studios without an email on record stay backward-
  // compatible (they cannot be targeted hijacks the same way). `get` remains
  // open but returns masked secrets only (publicCfg).
  if (mode === "save" || mode === "run") {
    const authHeader = String(getH("authorization") || "").replace(/^Bearer\s+/i, "").trim();
    const authUser = await verifyToken(authHeader);
    // Ownership needs the private e-mail (the public row does not carry it).
    const marketersRow = await createPrivateKv({ get: (k) => kvGet(k), set: kvSet, assertWritable: assertKvWritable }).get("marketplace:marketers", null);
    const mk = (Array.isArray(marketersRow) ? marketersRow : []).find((m) => m && m.id === marketerId);
    const owned =
      authUser?.email && mk?.email &&
      String(authUser.email).toLowerCase().trim() === String(mk.email).toLowerCase().trim();
    if (!owned) {
      json(res, { ok: false, error: "not_authorized_for_marketer" }, 403, req);
      return;
    }
  }

  const store = await kvGet(KV_KEY);

  if (requestedMode === "get") {
    const cfg = store[marketerId] || null;
    json(res, { ok: true, config: cfg ? publicCfg(cfg) : null }, 200, req);
    return;
  }

  if (requestedMode === "save") {
    const prev = store[marketerId] || {};
    store[marketerId] = sanitizeConfig(prev, body.config || {});
    try {
      await kvSet(KV_KEY, stripRuntime(store));
      json(res, { ok: true, config: publicCfg(store[marketerId]) }, 200, req);
    } catch (e) {
      json(res, { ok: false, error: String(e.message || e) }, 500, req);
    }
    return;
  }

  if (requestedMode === "run") {
    const cfg = store[marketerId];
    if (!cfg) { json(res, { ok: false, error: "not_configured" }, 404, req); return; }
    const [marketersRow, productsRow] = await Promise.all([
      kvGet("marketplace:marketers"),
      kvGet("marketplace:products"),
    ]);
    store.__marketers = Array.isArray(marketersRow) ? marketersRow : [];
    store.__products = Array.isArray(productsRow) ? productsRow : [];
    const r = await runOne(store, marketerId, cfg, origin);
    try {
      await kvSet(KV_KEY, stripRuntime(store));
    } catch { /* log persistence best-effort */ }
    json(res, { ...r, config: publicCfg(cfg) }, 200, req);
    return;
  }

  // ── "New product" instant announcement ──
  // Fired automatically right after a product is created/approved. Public yet
  // harmless: it can only announce a REAL approved product to the channels its
  // own creator connected, exactly ONCE (idempotent by product id).
  if (requestedMode === "announce") {
    const { productId } = body || {};
    if (!productId) { json(res, { ok: false, error: "missing_productId" }, 400, req); return; }
    if (!/^[a-zA-Z0-9][a-zA-Z0-9-]*$/.test(String(productId))) { json(res, { ok: false, error: "invalid_productId" }, 400, req); return; }
    if (!SB_URL || !SB_KEY) { json(res, { ok: false, error: "supabase_not_configured" }, 500, req); return; }
    const [store2, productsRow, marketersRow] = await Promise.all([
      kvGet(KV_KEY),
      kvGet("marketplace:products"),
      kvGet("marketplace:marketers"),
    ]);
    const productsList = Array.isArray(productsRow) ? productsRow : Object.values(productsRow || {});
    const product = productsList.find((p) => p && p.id === productId);
    if (!product) { json(res, { ok: false, error: "product_not_found" }, 404, req); return; }
    if (product.status !== "approved") { json(res, { ok: true, skipped: "not_approved" }, 200, req); return; }
    // 🚪 The owner's channel has one door, the channel engine: a launch post never reaches it.
    if (isOwnerChannel(product.marketerId)) { json(res, { ok: true, skipped: "owner_channel_engine_only" }, 200, req); return; }
    const cfg = store2[product.marketerId];
    if (!cfg?.enabled || !Array.isArray(cfg.channels) || !cfg.channels.length) {
      json(res, { ok: true, skipped: "no_autopilot_channels" }, 200, req);
      return;
    }
    // Idempotency: one launch announcement per product, ever.
    if ((cfg.logs || []).some((l) => l && l.event === "new_product" && l.productId === productId)) {
      json(res, { ok: true, skipped: "already_announced" }, 200, req);
      return;
    }
    store2.__marketers = Array.isArray(marketersRow) ? marketersRow : [];
    const r = await announceNewProduct(store2, product.marketerId, cfg, product, origin);
    try { await kvSet(KV_KEY, stripRuntime(store2)); } catch { /* best-effort */ }
    json(res, { ...r, config: publicCfg(cfg) }, 200, req);
    return;
  }

  json(res, { ok: false, error: "unknown_mode" }, 400, req);
}

// ─── helpers ────────────────────────────────────────────────────────────────

function sanitizeConfig(prev, c) {
  const num = (v, d) => (Number.isFinite(Number(v)) ? Number(v) : d);
  return {
    enabled: Boolean(c.enabled),
    aiPolish: Boolean(c.aiPolish),
    intervalMinutes: num(c.intervalMinutes, 180),
    template: String(c.template || "").slice(0, 800),
    storeUrl: String(c.storeUrl || "").slice(0, 300),
    productIds: Array.isArray(c.productIds) ? c.productIds.slice(0, 200).map(String) : [],
    channels: (Array.isArray(c.channels) ? c.channels : []).slice(0, 14).map((ch) => {
      const prevCh = (prev.channels || []).find((p) => p.type === ch.type) || {};
      // If a secret comes back masked (••••) or empty, preserve the previously
      // saved real value so the creator doesn't have to re-enter tokens on
      // every save — and a masked echo never overwrites the real secret.
      const keep = (v, prevVal, max) => {
        const s = String(v || "").slice(0, max);
        return s && !s.includes("••••") ? s : String(prevVal || "");
      };
      return {
        type: String(ch.type || "").slice(0, 20),
        botToken: keep(ch.botToken, prevCh.botToken, 200),
        chatId: (ch.type === "telegram" ? cleanChatId(ch.chatId) : String(ch.chatId || "")).slice(0, 100),
        url: keep(ch.url, prevCh.url, 500),
        pageId: String(ch.pageId || "").slice(0, 100),
        pageToken: keep(ch.pageToken, prevCh.pageToken, 300),
        phoneNumberId: String(ch.phoneNumberId || "").slice(0, 100),
        igUserId: String(ch.igUserId || "").slice(0, 100),
        token: keep(ch.token, prevCh.token, 300),
        // X / LinkedIn / Mastodon / Bluesky / Reddit / Pinterest / WordPress
        bearer: keep(ch.bearer, prevCh.bearer, 300),
        clientSecret: keep(ch.clientSecret, prevCh.clientSecret, 200),
        wpPass: keep(ch.wpPass, prevCh.wpPass, 200),
        personUrn: String(ch.personUrn || "").slice(0, 100),
        instance: String(ch.instance || "").slice(0, 120),
        handle: String(ch.handle || "").slice(0, 120),
        subreddit: String(ch.subreddit || "").slice(0, 100),
        clientId: String(ch.clientId || "").slice(0, 100),
        boardId: String(ch.boardId || "").slice(0, 100),
        wpUrl: String(ch.wpUrl || "").slice(0, 200),
        wpUser: String(ch.wpUser || "").slice(0, 100),
      };
    }),
    lastRunAt: prev.lastRunAt || 0,
    nextRunAt: prev.nextRunAt || 0,
    runCount: prev.runCount || 0,
    history: Array.isArray(prev.history) ? prev.history.slice(0, 500) : [],
    logs: prev.logs || [],
  };
}

// never leak secrets back to the browser — masked previews only
function publicCfg(cfg) {
  const mask = (s) => (s ? `${String(s).slice(0, 6)}••••` : "");
  return {
    ...cfg,
    channels: (cfg.channels || []).map((ch) => ({
      ...ch,
      botToken: ch.botToken ? mask(ch.botToken) : "",
      pageToken: ch.pageToken ? mask(ch.pageToken) : "",
      token: ch.token ? mask(ch.token) : "",
      url: ch.url ? mask(ch.url) : "",
      bearer: ch.bearer ? mask(ch.bearer) : "",
      clientSecret: ch.clientSecret ? mask(ch.clientSecret) : "",
      wpPass: ch.wpPass ? mask(ch.wpPass) : "",
    })),
  };
}

function stripRuntime(store) {
  const out = {};
  for (const [k, v] of Object.entries(store)) if (!k.startsWith("__")) out[k] = v;
  return out;
}




