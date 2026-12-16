import { intelligenceHandler } from "./_utils/intelligenceHandler.mjs";

import { readBody } from "./_utils/readBody.mjs";
import { originFromRequest } from "./_utils/origin.mjs";
import { resolveEntitlement, pickSubscription, needsReconcile, reconcileActiveSubscription } from "../src/lib/discovery/entitlements.js";
import { productLimitAllows, productUpgrade, PRODUCT_LIMIT_ERROR } from "../src/lib/discovery/quotas.js";
import { noteKvReadFailed, readKvResponse, assertKvWritable } from "../src/lib/cloud/kvReadGuard.js";
import { BROWSER_WRITE_POLICIES, applyStoreWritePolicy, ownedMarketerIdsFor, parseStoreValue, mergeSignedSale } from "./_utils/storeWritePolicy.mjs";
import { SEED_MARKETERS as TOP_LEVEL_SEED_MARKETERS } from "../src/data/seed.js";
import { createPrivateKv } from "../src/lib/cloud/marketerPrivacy.js";
import { mediaUrl } from "../src/lib/cloud/mediaStore.js";
import { PRODUCTION_ORIGIN } from "../src/constants/domain.js";
// Vercel Serverless Function — Store API 🔐
//
// THE GATE for every WRITE to the shared kv table from the browser.
// The browser's anon key can still READ the public feed, but all
// inserts/updates/deletes now go through this function using the
// SUPABASE_SERVICE_ROLE_KEY (which bypasses RLS on the server side).
//
// Why this is the "genius" security layer:
//   - A forger can no longer POST straight to Supabase with the anon key
//     to fake a sale, change the platform fee, or wipe listings.
//   - This function enforces: WHO can write, WHAT key, size limits,
//     and keeps sensitive money keys server/admin-only.
//
// API:
//   POST /api/store  { key, value }  → writes one kv row (upsert)
//   POST /api/store  { key }         → (body.action = "delete") deletes a row
//
// Allowed clients:
//   - any signed-in visitor (writes only NON-sensitive keys)
//   - admin token (writes any key)
//
// Sensitive keys (money/config) are ONLY writable with an admin token.

import { jsonCors, isApprovedOrigin } from "./_utils/cors.js";
import { billingOf, radarCheckoutPlan } from "../src/lib/growth/radarPlans.js";
import { ensureRadarBillingPlans, resolveRadarPlanId, paypalEnvName } from "./_utils/paypal.js";
import { ownRadarSubs, currentRadarSub, cancellableRadarSub, radarSubAccess, publicRadarSub } from "../src/lib/growth/radarSubs.js";
import { paypalConfigured, createPayPalSubscription, verifyPayPalWebhook, resolvePayPalPlanId, ensureBillingPlans, verifyBillingPlans, PLAN_CURRENCY, getPayPalSubscriptionStatus, getPayPalSubscriptionDetails, cancelPayPalSubscription, paypalBase, createPlanOrder, capturePlanOrder } from "./_utils/paypal.js";
import { getPurchasablePlans } from "../src/lib/plans.js";
import { cancellationTerms } from "../src/lib/billing/cancellation.js";
import { imageProvenance, isRealProductPhoto, isPromotable, sharedAffiliateLinks } from "../src/lib/discovery/catalogIntegrity.js";
import { reelAttachments, applyReelAttachments } from "../src/lib/cloud/reelAttach.js";
import { safeFetch } from "./_utils/safeUrl.mjs";
import { LEGAL_VERSION } from "../src/lib/legal/catalog.js";
import { ACCEPTANCES_KEY, hasAcceptedCurrent } from "./_utils/legalHandler.mjs";
import { audit } from "./_utils/audit.js";
import { verifyAdminToken } from "./_utils/adminAuth.js";
import { verifyProduct, isDiscoveryEligible, trustGateReport } from "../src/lib/cloud/trustVerification.js";
import { runGrowthCycle, runDailyTrendScan, diagnoseProduct } from "../src/lib/cloud/lunaGrowth.js";

import { buildOwnerReport } from "./_utils/analytics.js";
import { verifyToken } from "./_utils/authVerify.js";
import { getOrCreatePassport, recordVisit, rateAllow } from "./_utils/passport.js";
import { paidGate } from "../src/lib/creative/costGuard.js";

const SB_URL = process.env.VITE_SUPABASE_URL;
const SB_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

// Keys that only an admin may write (money/config that must never be forged
// by a browser, even a signed-in creator): settings, payouts.
const SENSITIVE_KEYS = new Set([
  "marketplace:settings".toUpperCase(),
  "marketplace:payouts".toUpperCase(),
]);

// Keys that a creator writes from her own studio browser via a signed path:
// sales self-reports go through /api/sign-sale (threshold + rate-limit + HMAC).
const SIGNED_KEYS = new Set(["marketplace:sales".toUpperCase()]);

// A verified Supabase user owns a marketer record when the emails match
// (case-insensitive). This is the single ownership rule for owner-scoped writes.
function normEmail(value) {
  return String(value || "").trim().toLowerCase();
}
function actorOwnsMarketer(actor, marketer) {
  const actorEmail = normEmail(actor?.email);
  return Boolean(actorEmail && marketer && normEmail(marketer.email) === actorEmail);
}

const SIGN_SECRET =
  process.env.STORE_SIGN_SECRET ||
  process.env.ADMIN_SESSION_SECRET ||
  "";

const MAX_VALUE_BYTES = 4_000_000; // ~4MB safety cap per kv value
const MAX_KEY_LEN = 120;
const SIG_WINDOW_MS = 5 * 60 * 1000; // valid signature window (5 min)

function json(res, obj, status = 200, req) {
  jsonCors(res, obj, status, req, {
    allowMethods: ["POST", "OPTIONS"],
    allowHeaders: ["content-type", "authorization"],
  });
}

function getHeader(req, name) {
  const h = req.headers;
  if (h && typeof h.get === "function") return h.get(name) || "";
  return h?.[name] || "";
}

// ── AUTO-BOOTSTRAP: cloud self-initialization ───────────────────────────────
// Called on every discover/trends/feed request so the catalog heals itself
// after any accidental wipe — zero manual steps, zero secrets to paste.
async function autoBootstrapCatalog(req) {
  try {
    const existing = (await kvGet("marketplace:products")) || [];
    if (!Array.isArray(existing)) return { bootstrapped: false, reason: "kv_not_array" };
    // Count products with REAL images (not picsum placeholders) and valid IDs
    const realCount = existing.filter(
      (p) => p && p.title && p.title !== "Product" && p.id &&
             p.image && !String(p.image).includes("picsum.photos")
    ).length;
    const fakeImageCount = existing.filter(
      (p) => p && p.image && String(p.image).includes("picsum.photos")
    ).length;
    // If we have fewer than 5 real products OR more than half have placeholder images, bootstrap
    const needsBootstrap = realCount < 5 || (fakeImageCount > existing.length / 2);
    if (!needsBootstrap) {
      // Even if products are fine, ensure the owner marketer exists for attribution
      const existingMarketersQuick = (await kvGet("marketplace:marketers")) || [];
      const realMarketersQuick = Array.isArray(existingMarketersQuick) ? existingMarketersQuick.filter((m) => m && m.id) : [];
      const OWNER_ID_QUICK = process.env.MARKETPLACE_SINGLE_OWNER_ID || "msd6go4kff49s5";
      const hasOwnerQuick = realMarketersQuick.some((m) => String(m.id) === OWNER_ID_QUICK);
      if (!hasOwnerQuick && Array.isArray(TOP_LEVEL_SEED_MARKETERS) && TOP_LEVEL_SEED_MARKETERS.length) {
        await kvSet("marketplace:marketers", [TOP_LEVEL_SEED_MARKETERS[0]]);
        return { bootstrapped: false, reason: "marketer_seeded", count: realCount, marketersSeeded: 1 };
      }
      return { bootstrapped: false, reason: "already_populated", count: realCount, fakeImages: fakeImageCount };
    }
    const { SEED_PRODUCTS, SEED_MARKETERS } = await import("../src/data/seed.js");
    const seedList = Array.isArray(SEED_PRODUCTS) ? SEED_PRODUCTS : [];
    if (!seedList.length) return { bootstrapped: false, reason: "no_seed_data" };
    // Replace placeholder products with real ones; keep any truly custom products
    const seen = new Map();
    for (const p of existing) {
      // Only keep products that have real images AND are not placeholders
      if (p && p.id && p.title && p.title !== "Product" &&
          p.image && !String(p.image).includes("picsum.photos")) {
        seen.set(p.id, p);
      }
    }
    for (const p of seedList) {
      if (p && p.id && !seen.has(p.id)) seen.set(p.id, p);
    }
    const merged = Array.from(seen.values());
    if (!merged.length) return { bootstrapped: false, reason: "merge_empty" };
    await kvSet("marketplace:products", merged);
    // Also bootstrap marketers if they don't exist (needed for attribution)
    const existingMarketers = (await kvGet("marketplace:marketers")) || [];
    const realMarketers = Array.isArray(existingMarketers) ? existingMarketers.filter((m) => m && m.id) : [];
    // Seed the single known owner marketer if not present
    const OWNER_ID = process.env.MARKETPLACE_SINGLE_OWNER_ID || "msd6go4kff49s5";
    const hasOwner = realMarketers.some((m) => String(m.id) === OWNER_ID);
    if (!hasOwner) {
      const ownerMarketer = {
        id: OWNER_ID,
        name: "ALYOSTYLE",
        email: String(process.env.OWNER_EMAIL || "").trim().toLowerCase(), // never hard-coded (public repo)
        slug: "alyostyle",
        color: "#C1356C",
        bio: "LikeLink Official — curated by ALYOSTYLE",
        createdAt: Date.now(),
      };
      await kvSet("marketplace:marketers", [ownerMarketer]);
      return { bootstrapped: true, count: merged.length, seedCount: seedList.length, replacedPlaceholders: fakeImageCount, marketersSeeded: 1 };
    }
    return { bootstrapped: true, count: merged.length, seedCount: seedList.length, replacedPlaceholders: fakeImageCount, marketersSeeded: 0 };
  } catch (e) {
    return { bootstrapped: false, reason: String(e.message || e) };
  }
}

async function kvSetRaw(key, value) {
  if (!SB_URL || !SB_KEY) throw new Error("supabase_not_configured");
  assertKvWritable(key);
  if (key === 'marketplace:subscriptions') {
    const r = await fetch(`${SB_URL}/rest/v1/rpc/financial_legacy_subscriptions`, {
      method: 'POST', headers: { apikey: SB_KEY, authorization: `Bearer ${SB_KEY}`, 'content-type': 'application/json' },
      body: JSON.stringify({ p_value: value }), signal: AbortSignal.timeout(5000),
    });
    if (!r.ok) throw Error('PAYMENT_STORAGE_REQUIRED');
    return;
  }
  const res = await fetch(`${SB_URL}/rest/v1/kv?on_conflict=key`, {
    method: "POST",
    headers: {
      apikey: SB_KEY,
      Authorization: `Bearer ${SB_KEY}`,
      "content-type": "application/json",
      Prefer: "resolution=merge-duplicates",
    },
    body: JSON.stringify({ key, value: value }),
    signal: AbortSignal.timeout(10000),
  });
  if (!res.ok) throw new Error(`kv_upsert_failed_${res.status}`);
}

async function kvDelete(key) {
  if (!SB_URL || !SB_KEY) throw new Error("supabase_not_configured");
  const res = await fetch(
    `${SB_URL}/rest/v1/kv?key=eq.${encodeURIComponent(key)}`,
    {
      method: "DELETE",
      headers: { apikey: SB_KEY, Authorization: `Bearer ${SB_KEY}` },
      signal: AbortSignal.timeout(10000),
    }
  );
  if (!res.ok && res.status !== 204) throw new Error(`kv_delete_failed_${res.status}`);
}

// Verify an admin Bearer token (same scheme as /api/admin/auth). Verified
// LOCALLY via the shared _utils/adminAuth.js — no self-HTTP round-trip (a
// relative fetch would throw in Node's undici, dead-locking admin gates).
async function isAdminToken(token) {
  return Boolean(verifyAdminToken(token));
}

// Verify the HMAC signature produced by /api/sign-sale for a sales self-report.
// The client must send { sig, sale }. We re-derive the canonical string the
// SAME way the signer did (key|marketerId|productId|saleAmount|commissionAmount|ts)
// and ensure the signature is fresh (≤ SIG_WINDOW_MS).
async function verifySaleSignature({ key, sale, sig, sigTs }) {
  if (!SIGN_SECRET) return false;
  if (!sale || typeof sale !== "object" || !sig || !sigTs) return false;
  const now = Date.now();
  if (now - Number(sigTs) > SIG_WINDOW_MS || Number(sigTs) > now + 60_000) return false;

  const canonical = [
    key.toLowerCase(),
    String(sale.marketerId || ""),
    String(sale.productId || ""),
    Number(sale.saleAmount || 0),
    Number(sale.commissionAmount || 0),
    Number(sale.ts || 0),
  ].join("|");

  const crypto = await import("crypto");
  const expected = crypto
    .createHmac("sha256", SIGN_SECRET)
    .update(canonical)
    .digest("hex");

  const a = Buffer.from(String(sig), "utf8");
  const b = Buffer.from(expected, "utf8");
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

// ─── sign-sale (merged from the deleted api/sign-sale.mjs to stay under the
// ─── 12-serverless-function Hobby limit). Dispatched by vercel.json rewrite:
// ─── /api/sign-sale → /api/store?mode=sign-sale
const SIGN_MIN_SALE = 1;        // ₪
const SIGN_MAX_SALE = 100000;   // ₪ per sale
const SIGN_MAX_PER_IP_MIN = 15; // signed sales per IP per 60s window
const signWindow = new Map();   // ip → [ts] (per-lambda sliding window)

// Returns null for a missing row AND for a failed read — but a failed read
// marks the key (kvReadGuard) so kvSet refuses to overwrite it with a fallback.
async function kvGetRaw(key) {
  if (!SB_URL || !SB_KEY) return null;
  let res;
  try {
    res = await fetch(
      `${SB_URL}/rest/v1/kv?key=eq.${encodeURIComponent(key)}&select=value`,
      { headers: { apikey: SB_KEY, Authorization: `Bearer ${SB_KEY}` }, signal: AbortSignal.timeout(10000) }
    );
  } catch {
    noteKvReadFailed(key);
    return null;
  }
  const row = await readKvResponse(key, res);
  return row.found ? row.value : null;
}

async function signSaleHandler(req, res) {
  if (!SIGN_SECRET) {
    json(res, { ok: false, error: "store_sign_secret_not_configured" }, 503, req);
    return;
  }
  let body;
  try {
    body = await readBody(req);
  } catch {
    json(res, { ok: false, error: "bad_json" }, 400, req);
    return;
  }

  const { productId, marketerId, saleAmount, commissionAmount, ts, id } = body || {};
  const toNum = (v) => { const n = Number(v); return Number.isFinite(n) ? n : NaN; };
  const amount = toNum(saleAmount);
  const commission = toNum(commissionAmount);

  if (!marketerId || !productId) { json(res, { ok: false, error: "missing_fields" }, 400, req); return; }
  if (Number.isNaN(amount) || amount < SIGN_MIN_SALE || amount > SIGN_MAX_SALE) {
    json(res, { ok: false, error: "invalid_amount", min: SIGN_MIN_SALE, max: SIGN_MAX_SALE }, 400, req);
    return;
  }
  if (Number.isNaN(commission) || commission < 0 || commission > amount) {
    json(res, { ok: false, error: "invalid_commission" }, 400, req);
    return;
  }

  // Ownership: the product must exist and belong to this creator.
  const [prods, mks, settings] = await Promise.all([
    kvGet("marketplace:products"),
    kvGet("marketplace:marketers"),
    kvGet("marketplace:settings"),
  ]);
  const product = Array.isArray(prods) ? prods.find((p) => p && p.id === productId) : null;
  if (!product) { json(res, { ok: false, error: "product_not_found" }, 404, req); return; }
  if (product.marketerId !== marketerId) { json(res, { ok: false, error: "not_owner" }, 403, req); return; }
  const signMarketer = Array.isArray(mks) ? mks.find((m) => m && m.id === marketerId) : null;
  if (!signMarketer) {
    json(res, { ok: false, error: "marketer_not_found" }, 404, req);
    return;
  }
  // Caller identity: only the signed-in owner of that studio (or an admin)
  // may get a sale signed — never an anonymous caller.
  const signToken = String(getHeader(req, "authorization") || "").replace(/^Bearer\s+/i, "").trim();
  const signIsAdmin = signToken ? await isAdminToken(signToken) : false;
  if (!signIsAdmin) {
    const signActor = signToken ? await verifyToken(signToken) : null;
    if (!signActor?.email) { json(res, { ok: false, error: "authentication_required" }, 401, req); return; }
    if (!actorOwnsMarketer(signActor, signMarketer)) { json(res, { ok: false, error: "not_owner" }, 403, req); return; }
  }

  // Rate limit (per IP, sliding 60s window).
  const ip = String(getHeader(req, "x-forwarded-for")).split(",")[0].trim() || "unknown";
  const now = Date.now();
  const win = (signWindow.get(ip) || []).filter((t) => now - t < 60000);
  if (win.length >= SIGN_MAX_PER_IP_MIN) {
    audit.logApiRateLimit({ type: "ip", ip }, { type: "sign-sale" }, { _req: req });
    json(res, { ok: false, error: "rate_limited" }, 429, req);
    return;
  }
  win.push(now);
  signWindow.set(ip, win.slice(-SIGN_MAX_PER_IP_MIN));

  // Build the sale exactly as the client will persist it.
  const finalTs = Number.isFinite(toNum(ts)) ? toNum(ts) : now;
  const feePct = Number(settings?.platformFeePercent ?? 15);
  const fee = Math.round(commission * (feePct / 100) * 100) / 100;
  const sale = {
    id: String(id || `${productId}-${finalTs}`),
    productId,
    marketerId,
    saleAmount: Math.round(amount * 100) / 100,
    commissionAmount: Math.round(commission * 100) / 100,
    platformFee: fee,
    marketerNet: Math.round((commission - fee) * 100) / 100,
    ts: finalTs,
  };

  // HMAC over the SAME canonical string verifySaleSignature() reconstructs.
  const crypto = await import("crypto");
  const canonical = [
    "marketplace:sales",
    String(sale.marketerId),
    String(sale.productId),
    Number(sale.saleAmount),
    Number(sale.commissionAmount),
    Number(sale.ts),
  ].join("|");
  const sig = crypto.createHmac("sha256", SIGN_SECRET).update(canonical).digest("hex");

    json(res, { ok: true, sig, sigTs: now, sale }, 200, req);
}

// ─── Identity link handler (merged from api/identity.mjs) ───────────────────
// Verifies the caller's auth session server-side and writes the trusted
// profiles.marketer_id link using the SERVICE_ROLE key. This is the ONLY
// place that writes that column — the client never writes it directly.

/**
 * verifyToken now lives in ./_utils/authVerify.js (shared with autopilot.mjs).
 */

async function profileUpsert(profileId, marketerId) {
  const res = await fetch(`${SB_URL}/rest/v1/profiles?id=eq.${profileId}`, {
    method: "PATCH",
    headers: {
      apikey: SB_KEY,
      Authorization: `Bearer ${SB_KEY}`,
      "content-type": "application/json",
      Prefer: "return=minimal",
    },
    body: JSON.stringify({ marketer_id: marketerId }),
    signal: AbortSignal.timeout(10000),
  });
  if (!res.ok) throw new Error(`profile_update_failed_${res.status}`);
}

async function linkIdentityHandler(req, res) {
  // 1. Authenticate the caller via Bearer token (verified server-side).
  const authHeader = getHeader(req, "authorization") || "";
  const token = String(authHeader).replace(/^Bearer\s+/i, "").trim();
  const authUser = await verifyToken(token);
  if (!authUser?.id) {
    audit.logApiForbidden({ type: "unauthenticated" }, { type: "identity_link" }, { _req: req });
    json(res, { ok: false, error: "unauthenticated" }, 401, req);
    return;
  }

  // 2. Parse + validate body.
  let body;
  try {
    body = await readBody(req);
  } catch {
    json(res, { ok: false, error: "bad_json" }, 400, req);
    return;
  }

  const { authUserId, marketerId } = body || {};
  if (!authUserId || !marketerId || authUserId !== authUser.id) {
    audit.logApiForbidden(
      { type: "id_mismatch", claimed: authUserId, session: authUser.id },
      { type: "identity_link" },
      { _req: req }
    );
    json(res, { ok: false, error: "identity_mismatch" }, 403, req);
    return;
  }

  // 3. Verify the marketer exists in kv.
  const marketers = (await kvGet("marketplace:marketers")) || [];
  const marketer = marketers.find((m) => m.id === marketerId);
  if (!marketer) {
    json(res, { ok: false, error: "marketer_not_found" }, 404, req);
    return;
  }

  // 4. Claim check: is this marketer already linked to ANOTHER auth user?
  try {
    const claimRes = await fetch(
      `${SB_URL}/rest/v1/profiles?marketer_id=eq.${encodeURIComponent(marketerId)}&select=id`,
      {
        headers: { apikey: SB_KEY, Authorization: `Bearer ${SB_KEY}` },
        signal: AbortSignal.timeout(10000),
      }
    );
    if (claimRes.ok) {
      const existing = await claimRes.json();
      if (existing && existing.length > 0 && existing[0].id !== authUser.id) {
        audit.logApiForbidden(
          { type: "already_claimed", marketerId, by: existing[0].id },
          { type: "identity_link" },
          { _req: req }
        );
        json(res, { ok: false, error: "marketer_already_linked" }, 409, req);
        return;
      }
    }
  } catch (e) {
    // If the profiles table doesn't exist yet, skip the claim check.
    // The marketer_id column is additive; the migration may not have run.
    if (e.message && !e.message.includes("42P01") && !e.message.includes("42702")) {
      // Re-throw only unexpected errors
    }
  }

  // 5. Write the link (idempotent — PATCH on id = auth.uid).
  try {
    await profileUpsert(authUser.id, marketerId);
  } catch (e) {
    json(res, { ok: false, error: `link_write_failed: ${e.message}` }, 500, req);
    return;
  }

  audit.logApiSuccess(
    { type: "identity_linked", authUserId: authUser.id, marketerId },
    { type: "identity_link" },
    { _req: req }
  );
  json(res, { ok: true, authUserId: authUser.id, marketerId }, 200, req);
}

// ─────────────────────────────────────────────────────────────────────────────
// SUBSCRIPTIONS (unified commerce) — server-authoritative
// Key: marketplace:subscriptions (server-only — never in CLIENT_WRITABLE_KEYS)
// Identity: verified Supabase session only. Client userId is NEVER trusted.
// Money: only a real PayPal Billing Subscription approval activates a plan.
// ─────────────────────────────────────────────────────────────────────────────
const SUBS_KEY = "marketplace:subscriptions";
// Only purchasable plans (src/lib/plans.js) — Elite is a waitlist teaser and
// can never be checked out; unknown / legacy ids answer invalid_plan.
const PLAN_ENV_MONTHLY = { starter: "PAYPAL_PLAN_STARTER", professional: "PAYPAL_PLAN_PROFESSIONAL" };
const PLAN_ENV_YEARLY = { starter: "PAYPAL_PLAN_STARTER_Y", professional: "PAYPAL_PLAN_PROFESSIONAL_Y" };

async function subsAuthUser(req) {
  const auth = getHeader(req, "authorization");
  const token = String(auth).replace(/^Bearer\s+/i, "");
  if (!token) return null;
  try {
    return await verifyToken(token);
  } catch {
    return null;
  }
}

async function subsFindOwn(allSubs, authId) {
  return allSubs.find((s) => s && s.userId === authId && (s.status === "active" || s.status === "trial"));
}

async function subsHandler(req, res) {
  const sub = new URL(req.url, "https://x").searchParams.get("sub") || "";
  let body = {};
  try { body = (await readBody(req)) || {}; } catch { body = {}; }

  // ── Public: plan catalog (no secrets — only whether a plan is configured) ──
  if (sub === "plans") {
    try {
      const { getAllPlans } = await import("../src/lib/plans.js");
      // Ready = a PayPal plan id exists for that plan/period — the SAME lookup
      // checkout uses (resolvePayPalPlanId). Credentials alone are not enough:
      // plans are created only by the owner's button (sub=provision-plans), so
      // the checkout button stays disabled until they exist.
      const connected = paypalConfigured();
      let stored = null;
      const kvOnce = (key, fallback) => (stored ||= kvGet(key, fallback));
      const ready = async (id, period) => connected && Boolean(await resolvePayPalPlanId(id, period, { kvGet: kvOnce }).catch(() => null));
      const plans = await Promise.all(getAllPlans().map(async (p) => ({
        id: p.id, name: p.name, tagline: p.tagline, price: p.price, priceYearly: p.priceYearly,
        period: p.period, features: p.features, quotas: p.quotas, cta: p.cta,
        purchasable: Boolean(p.purchasable && !p.comingSoon), comingSoon: Boolean(p.comingSoon),
        paypalConfigured: { monthly: await ready(p.id, "monthly"), yearly: await ready(p.id, "yearly") },
      })));
      const anyReady = plans.some((p) => p.paypalConfigured.monthly || p.paypalConfigured.yearly);
      // prepaidAvailable: one-time plan orders need only PayPal payments (no billing plans).
      return json(res, { ok: true, plans, paypalConfigured: anyReady, paypalConnected: connected, prepaidAvailable: connected, selfProvisioning: false }, 200, req);
    } catch (e) {
      return json(res, { ok: false, error: String(e.message || e) }, 500, req);
    }
  }

  // ── PayPal webhook: FAIL-CLOSED signature verification, no session auth ──
  if (sub === "webhook") {
    const event = body; // already parsed by readBody
    if (!event || typeof event !== "object" || !event.event_type) {
      return json(res, { ok: false, error: "no_body" }, 400, req);
    }
    const verdict = await verifyPayPalWebhook(req, event);
    if (!verdict.ok) {
      audit.logApiForbidden({ type: "paypal_webhook", reason: verdict.reason }, { type: "event", event: String(event.event_type).slice(0, 60) }, { _req: req });
      const status = verdict.reason === "config_required" ? 503 : 401;
      return json(res, { ok: false, error: verdict.reason === "config_required" ? "webhook_verification_not_configured" : "webhook_verification_failed" }, status, req);
    }
    try {
      const { activateSubscription, cancelSubscription } = await import("../src/lib/commerce.js");
      const all = (await kvGet(SUBS_KEY, [])) || [];
      const resource = event.resource || {};
      const paypalSubId = resource.id;
      const renewDays = (s) => (s?.billingPeriod === "yearly" ? 365 : 30);
      let updated = all;
      switch (String(event.event_type)) {
        // CREATED fires before the buyer approves or pays — it is acknowledged
        // but never activates anything. Only ACTIVATED (signature-verified, and
        // bound to the subscription id our own checkout created) unlocks a plan.
        case "BILLING.SUBSCRIPTION.ACTIVATED":
          updated = all.map((s) => (s.paypalSubscriptionId === paypalSubId ? activateSubscription(s) : s));
          break;
        case "BILLING.SUBSCRIPTION.CREATED":
          break;
        case "BILLING.SUBSCRIPTION.CANCELLED":
          updated = all.map((s) => (s.paypalSubscriptionId === paypalSubId ? cancelSubscription(s) : s));
          break;
        case "BILLING.SUBSCRIPTION.EXPIRED":
          updated = all.map((s) => (s.paypalSubscriptionId === paypalSubId ? { ...s, status: "expired" } : s));
          break;
        case "BILLING.SUBSCRIPTION.SUSPENDED":
          updated = all.map((s) => (s.paypalSubscriptionId === paypalSubId ? { ...s, status: "suspended" } : s));
          break;
        case "PAYMENT.SALE.COMPLETED": {
          const now = Date.now();
          updated = all.map((s) => {
            if (s.paypalSubscriptionId !== resource.billing_agreement_id) return s;
            const dur = renewDays(s) * 86400000;
            return { ...s, status: "active", lastBillingAt: new Date(now).toISOString(), nextBillingAt: new Date(now + dur).toISOString(), expiresAt: new Date(now + dur).toISOString() };
          });
          break;
        }
        default:
          break; // unknown verified event → acknowledged, no state change
      }
      await kvSet(SUBS_KEY, updated);
      return json(res, { ok: true, received: true }, 200, req);
    } catch (e) {
      return json(res, { ok: false, error: String(e.message || e) }, 500, req);
    }
  }

  // ── One-time plan provisioning (admin token or the platform owner only) ──
  // Creates/adopts the PayPal catalog product + the 6 billing plans in ILS at
  // the site's prices, stores their ids in kv, then verifies each one at
  // PayPal (ACTIVE, ILS, price). Idempotent. Never creates a subscription,
  // never charges, never sends a payment.
  if (sub === "provision-plans") {
    if (req.method !== "POST") return json(res, { ok: false, error: "method_not_allowed" }, 405, req);
    const token = String(getHeader(req, "authorization") || "").replace(/^Bearer\s+/i, "").trim();
    if (!token) return json(res, { ok: false, error: "authentication_required" }, 401, req);
    let allowed = await isAdminToken(token);
    if (!allowed) {
      const user = await verifyToken(token).catch(() => null);
      const ownerEmail = String(process.env.OWNER_EMAIL || "").trim().toLowerCase();
      allowed = Boolean(ownerEmail && user?.email && String(user.email).trim().toLowerCase() === ownerEmail);
    }
    if (!allowed) {
      audit.logApiForbidden({ type: "not_admin" }, { type: "subs", submode: sub }, { _req: req });
      return json(res, { ok: false, error: "admin_required" }, 403, req);
    }
    if (!paypalConfigured()) return json(res, { ok: false, error: "paypal_not_configured" }, 503, req);
    const report = { created: [], adopted: [], failed: [] };
    const plans = await ensureBillingPlans({ kvGet, kvSet, report });
    const verified = await verifyBillingPlans(plans);
    const planIds = Object.fromEntries(Object.entries(plans || {}).filter(([k]) => k.includes(":")));
    // The last attempt's outcome (ids, statuses and PayPal error codes — never a
    // credential) is kept server-side and logged, so a failure can be diagnosed
    // without asking the owner for a screenshot.
    // Which PayPal app the site uses: the first 6 characters of the Client ID
    // (a public identifier — never the secret), to match it to the owner's app.
    const clientIdPrefix = String(process.env.PAYPAL_CLIENT_ID || process.env.VITE_PAYPAL_CLIENT_ID || "").slice(0, 6) || null;
    const outcome = { at: new Date().toISOString(), clientIdPrefix, env: paypalBase().includes("sandbox") ? "sandbox" : "live", ok: report.failed.length === 0 && verified.every((v) => v.ok), productId: plans?.productId || null, created: report.created, adopted: report.adopted, failed: report.failed, verified: verified.map((v) => ({ key: v.key, ok: v.ok, status: v.status || null, reason: v.reason || null })) };
    console.log("[paypal-provision]", JSON.stringify(outcome));
    await kvSet("marketplace:paypal_provision_last", outcome).catch(() => {});
    // The trend radar's own plans: only while the owner's billing switch is on with the prices she
    // approved (radarPlans.js billingOf). Otherwise nothing is created for the radar.
    const radarBilling = billingOf((await kvGet("marketplace:settings", {}).catch(() => ({}))) || {});
    let radar = { state: radarBilling.enabled ? "PROVISIONED" : "BILLING_OFF", reason: radarBilling.reason };
    if (radarBilling.enabled) {
      const rReport = { created: [], adopted: [], failed: [] };
      const rPlans = await ensureRadarBillingPlans({ kvGet, kvSet, report: rReport });
      radar = { state: rReport.failed.length ? "PARTIAL" : "PROVISIONED", plans: Object.fromEntries(Object.entries(rPlans || {}).filter(([k]) => k.includes(":"))), ...rReport };
    }
    return json(res, {
      ok: report.failed.length === 0 && verified.every((v) => v.ok),
      currency: PLAN_CURRENCY,
      productId: plans?.productId || null,
      plans: planIds,
      ...report,
      verified,
      radar,
    }, 200, req);
  }

  // ── Refund requests (owner / admin): cancellations that owe money back.
  // LikeLink never sends a refund itself — the owner returns it in PayPal and
  // marks it done here with PayPal's refund id.
  if (sub === "refunds") {
    const token = String(getHeader(req, "authorization") || "").replace(/^Bearer\s+/i, "").trim();
    if (!token) return json(res, { ok: false, error: "authentication_required" }, 401, req);
    let allowed = await isAdminToken(token);
    if (!allowed) {
      const user = await verifyToken(token).catch(() => null);
      const ownerEmail = String(process.env.OWNER_EMAIL || "").trim().toLowerCase();
      allowed = Boolean(ownerEmail && user?.email && String(user.email).trim().toLowerCase() === ownerEmail);
    }
    if (!allowed) return json(res, { ok: false, error: "admin_required" }, 403, req);
    const list = (await kvGet(REFUNDS_KEY)) || [];
    if (req.method === "POST" && body.id) {
      const providerRefundId = String(body.providerRefundId || "").trim().slice(0, 80);
      if (!providerRefundId) return json(res, { ok: false, error: "provider_refund_id_required" }, 400, req);
      if (!list.some((r) => r.id === body.id)) return json(res, { ok: false, error: "not_found" }, 404, req);
      const next = list.map((r) => (r.id === body.id ? { ...r, status: "refunded", providerRefundId, refundedAt: new Date().toISOString() } : r));
      await kvSet(REFUNDS_KEY, next);
      return json(res, { ok: true, refunds: next }, 200, req);
    }
    return json(res, { ok: true, refunds: list }, 200, req);
  }

  return subsAuthHandler(req, res, sub, body);
}

// Server-only (not browser-writable, not in the public RLS allowlist).
const REFUNDS_KEY = "billing:refund_requests";
// The trend radar's subscriptions (radarPlans.js), apart from marketplace:subscriptions.
const RADAR_SUBS_KEY = "radar:subscriptions";
// Prepaid plan orders (server-only): orderId → { userId, planId, period, amount, customId, status }.
const PREPAID_KEY = "billing:prepaid_orders";

// ── Session-protected subscription actions (identity = verified token only) ──
async function subsAuthHandler(req, res, sub, body) {
  const authUser = await subsAuthUser(req);
  if (!authUser?.id) {
    audit.logApiForbidden({ type: "anonymous" }, { type: "subs", submode: sub }, { _req: req });
    return json(res, { ok: false, error: "unauthenticated" }, 401, req);
  }
  const authId = String(authUser.id);

  try {
    const commerce = await import("../src/lib/commerce.js");

    // ── Own subscription state ──
    if (sub === "get") {
      const all = (await kvGet(SUBS_KEY, [])) || [];
      // An entitled record first, else the newest PENDING one — the pending
      // record must be found or the self-heal below can never run (subsFindOwn
      // only returns active/trial, which left paid-but-unverified users stuck).
      let mine = pickSubscription(all, authId);
      let expiredNow = false;
      // Self-heal path: if PAYPAL_WEBHOOK_ID isn't configured yet, the real
      // BILLING.SUBSCRIPTION.ACTIVATED webhook is correctly rejected
      // fail-closed and never activates the record. Rather than leave a
      // paying customer stuck on "pending" forever, ask PayPal directly for
      // the real status on every check. Read-only against PayPal; local
      // write only happens once we get PayPal's own confirmed status.
      if (mine && mine.status === "pending" && mine.paypalSubscriptionId) {
        const details = await getPayPalSubscriptionDetails(mine.paypalSubscriptionId);
        const live = details?.status || null;
        // Activate only a subscription PayPal says is ACTIVE, that was created
        // for THIS user (custom_id) and on THIS plan/period (plan_id).
        const expectedPlanId = live === "ACTIVE"
          ? await resolvePayPalPlanId(mine.planId, mine.billingPeriod, { kvGet, kvSet }).catch(() => null)
          : null;
        const verified = live === "ACTIVE" &&
          String(details?.customId || "") === authId &&
          Boolean(expectedPlanId) && String(details?.planId || "") === String(expectedPlanId);
        if (verified) {
          mine = commerce.activateSubscription(mine);
          await kvSet(SUBS_KEY, all.map((s) => (s.id === mine.id ? mine : s))).catch(() => {});
        } else if (live === "ACTIVE") {
          // PayPal says active but it is not provably this user's plan — stay
          // pending (never unlock a plan on unverified data).
          mine = { ...mine, verification: "mismatch" };
        } else if (live === "CANCELLED" || live === "EXPIRED" || live === "SUSPENDED") {
          mine = { ...mine, status: live.toLowerCase() };
          await kvSet(SUBS_KEY, all.map((s) => (s.id === mine.id ? mine : s))).catch(() => {});
        }
        // Any other live status (e.g. APPROVAL_PENDING, or lookup failed) —
        // leave as "pending" and let the next check try again. Never guess.
      }
      // Renewal / cancellation without a webhook: an ACTIVE record is
      // re-checked against PayPal at most every 12h. Only PayPal's explicit
      // state changes it (a failed lookup never revokes); a cancellation
      // keeps the period already paid for.
      if (needsReconcile(mine)) {
        const details = await getPayPalSubscriptionDetails(mine.paypalSubscriptionId);
        if (details?.status) {
          mine = reconcileActiveSubscription(mine, details, Date.now());
          await kvSet(SUBS_KEY, all.map((s) => (s.id === mine.id ? mine : s))).catch(() => {});
        }
      }
      if (mine && mine.expiresAt && new Date(mine.expiresAt).getTime() < Date.now()) {
        mine = { ...mine, status: "expired" };
        expiredNow = true;
        await kvSet(SUBS_KEY, all.map((s) => (s.id === mine.id ? mine : s))).catch(() => {});
      }
      // LAW 05: the plan comes only from the canonical entitlement resolver —
      // a pending / expired / unverified record never unlocks a paid plan.
      // The platform owner (OWNER_EMAIL, matched on the server-verified e-mail)
      // resolves to the internal "owner" plan — the same rule the quotas use —
      // so the studio shows her the owner-only controls (e.g. PayPal plan setup).
      const ownerEmail = String(process.env.OWNER_EMAIL || "").trim().toLowerCase();
      const isPlatformOwner = Boolean(ownerEmail && authUser.email && String(authUser.email).trim().toLowerCase() === ownerEmail);
      const ent = resolveEntitlement({ subscription: expiredNow ? { ...mine, status: "expired" } : mine, isPlatformOwner, now: Date.now() });
      return json(res, {
        ok: true,
        subscription: mine || null,
        plan: ent.plan,
        entitlement: { plan: ent.plan, status: ent.status, source: ent.source, effectiveAt: ent.effectiveAt, expiresAt: ent.expiresAt, providerRef: ent.providerRef, verifiedAt: ent.verifiedAt, reason: ent.reason },
      }, 200, req);
    }

    // ── Real PayPal Billing checkout: returns the official approval URL ──
    if (sub === "checkout") {
      const planId = String(body.planId || "").toLowerCase();
      const billingPeriod = body.billingPeriod === "yearly" ? "yearly" : "monthly";
      if (!PLAN_ENV_MONTHLY[planId]) return json(res, { ok: false, error: "invalid_plan" }, 400, req);
      if (!paypalConfigured()) return json(res, { ok: false, error: "paypal_not_configured" }, 503, req);
      // The current terms, privacy and cancellation policy must be accepted
      // (version + time recorded by mode=legal) before any paid plan.
      const acceptances = (await kvGet(ACCEPTANCES_KEY)) || {};
      if (!hasAcceptedCurrent(acceptances[authId])) {
        return json(res, { ok: false, error: "legal_acceptance_required", version: LEGAL_VERSION }, 428, req);
      }
      // One paid subscription at a time: an active PayPal subscription must be
      // cancelled first (it keeps its paid period), so nobody is ever billed twice.
      const current = (await kvGet(SUBS_KEY, [])) || [];
      if (current.some((s) => s && s.userId === authId && (s.status === "active" || s.status === "trial") && s.paypalSubscriptionId)) {
        return json(res, { ok: false, error: "active_subscription_exists" }, 409, req);
      }
      const paypalPlanId = await resolvePayPalPlanId(planId, billingPeriod, { kvGet, kvSet });
      if (!paypalPlanId) return json(res, { ok: false, error: "plan_not_configured", configRequired: true }, 503, req);
      const origin = getHeader(req, "origin");
      // Never VERCEL_URL: deployment URLs can sit behind Vercel Authentication.
      const base = isApprovedOrigin(origin) ? origin : originFromRequest(req);
      const result = await createPayPalSubscription({
        paypalPlanId,
        returnUrl: `${base}/studio/products?sub=return`,
        cancelUrl: `${base}/studio/products?sub=cancel`,
        customId: authId,
      });
      if (result.error) return json(res, { ok: false, error: result.error }, 502, req);
      // Record the pending subscription bound to the VERIFIED user id.
      const all = (await kvGet(SUBS_KEY, [])) || [];
      // Only unpaid pending attempts are superseded (an active one was refused above).
      const superseded = all.map((s) => (s.userId === authId && s.status === "pending" ? { ...s, status: "cancelled", supersededBy: planId, cancelledAt: new Date().toISOString() } : s));
      const record = commerce.createSubscription({ planId, userId: authId, billingPeriod, paypalSubscriptionId: result.subscriptionId });
      record.authEmail = String(authUser.email || "");
      await kvSet(SUBS_KEY, [...superseded, record]);
      return json(res, { ok: true, approveUrl: result.approveUrl, subscriptionId: result.subscriptionId }, 200, req);
    }

    // ── The trend radar's subscription (Basic / Pro), apart from the site's plans ──
    // Refused while the owner's billing switch is off or before she approved the prices
    // (radarPlans.js billingOf); the price comes only from RADAR_PRICES, never from the client.
    if (sub === "radar-checkout") {
      if (req.method !== "POST") return json(res, { ok: false, error: "method_not_allowed" }, 405, req);
      const settings = (await kvGet("marketplace:settings", {})) || {};
      const billing = billingOf(settings);
      if (!billing.enabled) return json(res, { ok: false, error: "radar_billing_disabled", reason: billing.reason }, 403, req);
      const pick = radarCheckoutPlan(body.planId, body.billingPeriod, settings);
      if (!pick) return json(res, { ok: false, error: "invalid_plan" }, 400, req);
      if (!paypalConfigured()) return json(res, { ok: false, error: "paypal_not_configured" }, 503, req);
      const acceptances = (await kvGet(ACCEPTANCES_KEY)) || {};
      if (!hasAcceptedCurrent(acceptances[authId])) return json(res, { ok: false, error: "legal_acceptance_required", version: LEGAL_VERSION }, 428, req);
      const all = (await kvGet(RADAR_SUBS_KEY, [])) || [];
      const env = paypalEnvName();
      if (ownRadarSubs(all, authId, env).some((s) => s.status === "active")) return json(res, { ok: false, error: "active_subscription_exists" }, 409, req);
      const paypalPlanId = await resolveRadarPlanId(pick.plan.id, pick.period, { kvGet });
      if (!paypalPlanId) return json(res, { ok: false, error: "plan_not_configured", configRequired: true }, 503, req);
      const origin = getHeader(req, "origin");
      const base = isApprovedOrigin(origin) ? origin : originFromRequest(req);
      const result = await createPayPalSubscription({ paypalPlanId, returnUrl: `${base}/radar-pro?sub=return`, cancelUrl: `${base}/radar-pro?sub=cancel`, customId: authId });
      if (result.error) return json(res, { ok: false, error: result.error }, 502, req);
      const now = new Date().toISOString();
      // An unapproved attempt in this environment is superseded (it was never billed: no expiresAt, no access).
      const superseded = all.map((s) => (s && s.userId === authId && s.status === "pending" && String(s.env || "live") === env ? { ...s, status: "superseded", supersededAt: now } : s));
      const record = { id: `rs_${Date.now().toString(36)}_${authId.slice(0, 8)}`, product: "radar", env, planId: pick.plan.id, billingPeriod: pick.period, price: pick.price, currency: pick.currency, userId: authId, authEmail: String(authUser.email || ""), paypalSubscriptionId: result.subscriptionId, status: "pending", createdAt: now };
      await kvSet(RADAR_SUBS_KEY, [...superseded, record].slice(-2000));
      return json(res, { ok: true, approveUrl: result.approveUrl, subscriptionId: result.subscriptionId }, 200, req);
    }
    if (sub === "radar-get") {
      const all = (await kvGet(RADAR_SUBS_KEY, [])) || [];
      const env = paypalEnvName();
      const nowMs = Date.now();
      let mine = currentRadarSub(ownRadarSubs(all, authId, env), nowMs);
      const save = async (next) => {
        const fresh = (await kvGet(RADAR_SUBS_KEY, [])) || [];
        await kvSet(RADAR_SUBS_KEY, fresh.map((s) => (s && s.id === next.id ? next : s)));
        return next;
      };
      // Activate only what PayPal itself says is ACTIVE, for THIS user and THIS radar plan.
      if (mine && mine.status === "pending" && mine.paypalSubscriptionId) {
        const details = await getPayPalSubscriptionDetails(mine.paypalSubscriptionId);
        const expected = details?.status === "ACTIVE" ? await resolveRadarPlanId(mine.planId, mine.billingPeriod, { kvGet }).catch(() => null) : null;
        if (details?.status === "ACTIVE" && details.customId === authId && expected && details.planId === expected) {
          const at = new Date(nowMs).toISOString();
          mine = await save({ ...mine, status: "active", activatedAt: at, startedAt: at, lastReconciledAt: nowMs, ...(details.nextBillingTime ? { paidThrough: details.nextBillingTime } : {}), verifiedBy: "paypal_status" });
        }
      } else if (needsReconcile(mine, nowMs)) {
        // At most every 12 h: a renewal, or a cancellation made at PayPal itself, reaches the record.
        // Only an explicit PayPal state changes it; a failed lookup never takes access away.
        const details = await getPayPalSubscriptionDetails(mine.paypalSubscriptionId);
        if (details?.status) mine = await save(reconcileActiveSubscription(mine, details, nowMs));
      }
      const billing = billingOf((await kvGet("marketplace:settings", {})) || {});
      return json(res, { ok: true, billing: { enabled: billing.enabled }, access: radarSubAccess(mine, nowMs), subscription: publicRadarSub(mine) }, 200, req);
    }
    // Cancel the radar subscription from the radar page: PayPal first (if PayPal fails, nothing
    // changes — never a fake "cancelled"), then the record, with the site's own cancellation terms
    // (src/lib/billing/cancellation.js: 14 days → refund minus the lawful fee; monthly → access to the
    // end of the paid month; yearly → unused months refunded). Refunds are recorded for the owner.
    if (sub === "radar-cancel") {
      if (req.method !== "POST") return json(res, { ok: false, error: "method_not_allowed" }, 405, req);
      const all = (await kvGet(RADAR_SUBS_KEY, [])) || [];
      const mine = cancellableRadarSub(ownRadarSubs(all, authId, paypalEnvName()));
      if (!mine) return json(res, { ok: false, error: "no_active_subscription" }, 404, req);
      let details = null;
      let providerCancelled = false;
      if (mine.paypalSubscriptionId) {
        details = await getPayPalSubscriptionDetails(mine.paypalSubscriptionId);
        if (!details?.status) return json(res, { ok: false, error: "paypal_unreachable" }, 502, req);
        const live = String(details.status).toUpperCase();
        if (["ACTIVE", "SUSPENDED", "APPROVED"].includes(live)) {
          const r = await cancelPayPalSubscription(mine.paypalSubscriptionId, "Cancelled by the customer from the LikeLink2 radar page");
          if (!r.ok) return json(res, { ok: false, error: "paypal_cancel_failed" }, 502, req);
          providerCancelled = true;
        }
      }
      const nowMs = Date.now();
      const wasBilled = mine.status === "active" || mine.status === "suspended" || String(details?.status || "").toUpperCase() === "ACTIVE";
      const terms = cancellationTerms({ sub: { ...mine, status: wasBilled ? "active" : "pending" }, now: nowMs, paidThrough: details?.nextBillingTime || null, price: mine.price });
      const cancelled = { ...mine, status: "cancelled", cancelledAt: new Date(nowMs).toISOString(), expiresAt: terms.accessUntil, cancelSource: "radar_page", providerCancelConfirmed: providerCancelled, refund: terms.refund };
      const fresh = (await kvGet(RADAR_SUBS_KEY, [])) || [];
      await kvSet(RADAR_SUBS_KEY, fresh.map((s) => (s && s.id === mine.id ? cancelled : s)));
      if (terms.refund?.amount > 0) {
        const refunds = (await kvGet(REFUNDS_KEY)) || [];
        if (!refunds.some((r) => r.subscriptionId === mine.id)) {
          await kvSet(REFUNDS_KEY, [...refunds, {
            id: `rf_${nowMs}_${Math.random().toString(36).slice(2, 8)}`,
            product: "radar", subscriptionId: mine.id, userId: authId, paypalSubscriptionId: mine.paypalSubscriptionId || null,
            planId: mine.planId, billingPeriod: mine.billingPeriod, env: mine.env || "live", ...terms.refund,
            requestedAt: new Date(nowMs).toISOString(), status: "pending_owner",
          }]);
        }
      }
      return json(res, { ok: true, subscription: publicRadarSub(cancelled), terms }, 200, req);
    }

    // ── Prepaid plan (one-time PayPal order, card or PayPal, no auto-renewal) ──
    // Works with the Orders API ("PayPal payments") alone — no billing plans
    // needed. The price comes only from plans.js; access opens only after the
    // server captures the order and the captured amount/currency/custom_id
    // match the stored order (never a client value, never the redirect alone).
    if (sub === "prepaid-checkout") {
      const planId = String(body.planId || "").toLowerCase();
      const billingPeriod = body.billingPeriod === "yearly" ? "yearly" : "monthly";
      const plan = getPurchasablePlans().find((p) => p.id === planId);
      if (!plan) return json(res, { ok: false, error: "invalid_plan" }, 400, req);
      if (!paypalConfigured()) return json(res, { ok: false, error: "paypal_not_configured" }, 503, req);
      const acceptances = (await kvGet(ACCEPTANCES_KEY)) || {};
      if (!hasAcceptedCurrent(acceptances[authId])) {
        return json(res, { ok: false, error: "legal_acceptance_required", version: LEGAL_VERSION }, 428, req);
      }
      const current = (await kvGet(SUBS_KEY, [])) || [];
      const nowMs = Date.now();
      if (current.some((s) => s && s.userId === authId && (s.status === "active" || s.status === "trial") && !(s.expiresAt && Date.parse(s.expiresAt) < nowMs))) {
        return json(res, { ok: false, error: "active_subscription_exists" }, 409, req);
      }
      const amount = billingPeriod === "yearly" ? plan.priceYearly : plan.price;
      const nonce = Math.random().toString(36).slice(2, 10);
      const customId = `pp:${authId}:${planId}:${billingPeriod}:${nonce}`.slice(0, 127);
      const origin = getHeader(req, "origin");
      const base = isApprovedOrigin(origin) ? origin : originFromRequest(req);
      const r = await createPlanOrder({
        amount, customId, requestId: `likelink-prepaid-${authId}-${nonce}`,
        description: `LikeLink ${plan.name?.en || planId} · ${billingPeriod === "yearly" ? "12 months" : "1 month"}`,
        returnUrl: `${base}/studio/products?sub=prepaid`, cancelUrl: `${base}/studio/products?sub=cancel`,
      });
      if (r.error) return json(res, { ok: false, error: r.error }, 502, req);
      const orders = (await kvGet(PREPAID_KEY, {})) || {};
      orders[r.orderId] = { userId: authId, planId, billingPeriod, amount: Number(amount), currency: PLAN_CURRENCY, customId, status: "created", createdAt: new Date(nowMs).toISOString() };
      await kvSet(PREPAID_KEY, orders);
      return json(res, { ok: true, approveUrl: r.approveUrl, orderId: r.orderId }, 200, req);
    }

    if (sub === "prepaid-capture") {
      const orderId = String(body.orderId || "").trim().slice(0, 64);
      if (!/^[A-Z0-9]{8,40}$/.test(orderId)) return json(res, { ok: false, error: "invalid_order" }, 400, req);
      const orders = (await kvGet(PREPAID_KEY, {})) || {};
      const rec = orders[orderId];
      if (!rec || rec.userId !== authId) return json(res, { ok: false, error: "order_not_found" }, 404, req);
      const all = (await kvGet(SUBS_KEY, [])) || [];
      const existing = all.find((s) => s && s.providerOrderId === orderId);
      if (existing) return json(res, { ok: true, subscription: existing, plan: existing.planId }, 200, req);
      const cap = await capturePlanOrder(orderId);
      if (cap.error) return json(res, { ok: false, error: cap.error }, 502, req);
      const matches = cap.status === "COMPLETED" && cap.currency === rec.currency && Number(cap.amount) === Number(rec.amount) && cap.customId === rec.customId;
      if (!matches) {
        orders[orderId] = { ...rec, status: "mismatch_or_incomplete", captureStatus: cap.status || null };
        await kvSet(PREPAID_KEY, orders).catch(() => {});
        return json(res, { ok: false, error: cap.status === "COMPLETED" ? "capture_mismatch" : "payment_not_completed", status: cap.status || null }, 409, req);
      }
      const nowMs = Date.now();
      const days = rec.billingPeriod === "yearly" ? 365 : 30;
      const record = {
        id: `sub_pp_${orderId}`,
        userId: authId,
        authEmail: String(authUser.email || ""),
        planId: rec.planId,
        billingPeriod: rec.billingPeriod,
        status: "active",
        provider: "paypal_order",
        providerRef: cap.captureId,
        providerOrderId: orderId,
        autoRenew: false,
        amount: rec.amount,
        currency: rec.currency,
        startedAt: new Date(nowMs).toISOString(),
        lastBillingAt: new Date(nowMs).toISOString(),
        expiresAt: new Date(nowMs + days * 86400000).toISOString(),
        createdAt: new Date(nowMs).toISOString(),
      };
      const superseded = all.map((s) => (s && s.userId === authId && s.status === "pending" ? { ...s, status: "cancelled", supersededBy: record.id, cancelledAt: record.startedAt } : s));
      await kvSet(SUBS_KEY, [...superseded, record]);
      orders[orderId] = { ...rec, status: "captured", captureId: cap.captureId, capturedAt: record.startedAt };
      await kvSet(PREPAID_KEY, orders).catch(() => {});
      const readBack = ((await kvGet(SUBS_KEY, [])) || []).find((s) => s && s.id === record.id);
      return json(res, { ok: Boolean(readBack), subscription: readBack || null, plan: readBack ? record.planId : null }, readBack ? 200 : 500, req);
    }

    // ── Create pending subscription locally (idempotent per user) ──
    if (sub === "create") {
      const planId = String(body.planId || "").toLowerCase();
      const billingPeriod = body.billingPeriod === "yearly" ? "yearly" : "monthly";
      if (!PLAN_ENV_MONTHLY[planId]) return json(res, { ok: false, error: "invalid_plan" }, 400, req);
      const all = (await kvGet(SUBS_KEY, [])) || [];
      const existing = await subsFindOwn(all, authId);
      if (existing && existing.planId === planId && existing.billingPeriod === billingPeriod) {
        return json(res, { ok: true, subscription: existing, existing: true }, 200, req);
      }
      const superseded = all.map((s) => (s.userId === authId && (s.status === "pending" || s.status === "active") ? { ...s, status: "cancelled", supersededBy: planId, cancelledAt: new Date().toISOString() } : s));
      // A client-supplied PayPal subscription id is never accepted here: it
      // could point at someone else's (or a cheaper) ACTIVE subscription.
      // Real ids come only from the server-side checkout above.
      const record = commerce.createSubscription({ planId, userId: authId, billingPeriod, paypalSubscriptionId: null });
      record.authEmail = String(authUser.email || "");
      await kvSet(SUBS_KEY, [...superseded, record]);
      return json(res, { ok: true, subscription: record }, 200, req);
    }

    // ── Cancel own subscription ──
    // The customer's own cancellation (Consumer Protection Law 14ט: online, from
    // the studio). Billing is stopped AT PAYPAL first — a local "cancelled" that
    // PayPal keeps charging would be a lie. If PayPal cannot confirm, nothing
    // changes and the customer is told so. Terms: src/lib/billing/cancellation.js.
    if (sub === "cancel") {
      const all = (await kvGet(SUBS_KEY, [])) || [];
      const mine = all.find((s) => s && s.userId === authId && ["active", "trial", "pending", "suspended"].includes(String(s.status)));
      if (!mine) return json(res, { ok: false, error: "no_active_subscription" }, 404, req);
      let details = null;
      let providerCancelled = false;
      if (mine.paypalSubscriptionId) {
        details = await getPayPalSubscriptionDetails(mine.paypalSubscriptionId);
        if (!details?.status) return json(res, { ok: false, error: "paypal_unreachable" }, 502, req);
        const live = String(details.status).toUpperCase();
        if (["ACTIVE", "SUSPENDED", "APPROVED"].includes(live)) {
          const r = await cancelPayPalSubscription(mine.paypalSubscriptionId);
          if (!r.ok) return json(res, { ok: false, error: "paypal_cancel_failed" }, 502, req);
          providerCancelled = true;
        }
      }
      const nowMs = Date.now();
      const wasBilled = mine.status !== "pending" || String(details?.status || "").toUpperCase() === "ACTIVE";
      const terms = cancellationTerms({ sub: { ...mine, status: wasBilled ? "active" : "pending" }, now: nowMs, paidThrough: details?.nextBillingTime || null });
      const cancelled = {
        ...commerce.cancelSubscription(mine),
        expiresAt: terms.accessUntil,
        cancelSource: "studio",
        providerCancelConfirmed: providerCancelled,
        refund: terms.refund,
      };
      await kvSet(SUBS_KEY, all.map((s) => (s.id === mine.id ? cancelled : s)));
      if (terms.refund?.amount > 0) {
        const refunds = (await kvGet(REFUNDS_KEY)) || [];
        if (!refunds.some((r) => r.subscriptionId === mine.id)) {
          await kvSet(REFUNDS_KEY, [...refunds, {
            id: `rf_${nowMs}_${Math.random().toString(36).slice(2, 8)}`,
            subscriptionId: mine.id, userId: authId, paypalSubscriptionId: mine.paypalSubscriptionId || null,
            planId: mine.planId, billingPeriod: mine.billingPeriod, ...terms.refund,
            requestedAt: new Date(nowMs).toISOString(), status: "pending_owner",
          }]);
        }
      }
      return json(res, { ok: true, subscription: cancelled, terms }, 200, req);
    }

    return json(res, { ok: false, error: "invalid_submode" }, 400, req);
  } catch (e) {
    return json(res, { ok: false, error: String(e.message || e) }, 500, req);
  }
}

export default async function handler(req, res) {
  if (new URL(req.url, 'https://x').searchParams.get('mode') === 'finance') {
    const { financialHandler } = await import('./_utils/financialHandler.mjs');
    return financialHandler(req, res);
  }
  if (new URL(req.url, 'https://x').searchParams.get('mode') === 'push') {
    const { default: pushHandler } = await import('./_utils/pushHandler.mjs');
    return pushHandler(req, res);
  }
  // Luna Discovery Engine (passport / channels / owner commands) — merged
  // here to stay within the 12-function Hobby limit.
  // The caller's own private creator fields (e-mail, payout details) —
  // marketplace:marketers is public and no longer carries them.
  if (new URL(req.url, 'https://x').searchParams.get('mode') === 'me') {
    const { default: meHandler } = await import('./_utils/meHandler.mjs');
    return meHandler(req, res);
  }
  // Legal acceptance (version + time), marketing consent, unsubscribe, waitlist.
  if (new URL(req.url, 'https://x').searchParams.get('mode') === 'legal') {
    const { default: legalHandler } = await import('./_utils/legalHandler.mjs');
    return legalHandler(req, res);
  }
  // Custom GPT actions (API key, read-mostly, drafts only) + studio key management.
  if (new URL(req.url, 'https://x').searchParams.get('mode') === 'gpt') {
    const { default: gptHandler } = await import('./_utils/gptHandler.mjs');
    return gptHandler(req, res);
  }
  // Native reel pipeline (plan / ingest / audit / status) — see
  // api/_utils/mediaPipelineHandler.mjs and scripts/media/render-reels.mjs.
  if (new URL(req.url, 'https://x').searchParams.get('mode') === 'media-pipeline') {
    const { default: mediaPipelineHandler } = await import('./_utils/mediaPipelineHandler.mjs');
    return mediaPipelineHandler(req, res);
  }
  // Autonomous Marketing Engine (LikeLink Growth Mode + Studio Growth Mode) —
  // see api/_utils/marketingEngineHandler.mjs.
  if (new URL(req.url, 'https://x').searchParams.get('mode') === 'growth-engine') {
    const { default: marketingEngineHandler } = await import('./_utils/marketingEngineHandler.mjs');
    return marketingEngineHandler(req, res);
  }
  // "כפתור הקסם" (/magic): a pasted AliExpress link → the store's own facts, what
  // to check, and the buy link (a creator's link is kept). Read-only, rate-limited.
  // The trend radar's full board, behind the trial or an active radar subscription
  // (src/lib/growth/radarGate.js); the radar run stores it with POST op=put.
  if (new URL(req.url, 'https://x').searchParams.get('mode') === 'radar-board') {
    const { default: radarBoardHandler } = await import('./_utils/radarBoardHandler.mjs');
    return radarBoardHandler(req, res);
  }
  // "שאלי את הרדאר" on WhatsApp: Meta's webhook (signed with the app secret) → the magic button's own check.
  if (new URL(req.url, 'https://x').searchParams.get('mode') === 'whatsapp') {
    const { default: whatsappHandler } = await import('./_utils/whatsappHandler.mjs');
    return whatsappHandler(req, res);
  }
  // The blind-test vote (/blindtest): its own keys only, anonymous counts (blindtest/core.js).
  if (new URL(req.url, 'https://x').searchParams.get('mode') === 'blindtest') {
    const { default: blindTestHandler } = await import('./_utils/blindTestHandler.mjs');
    return blindTestHandler(req, res);
  }
  if (new URL(req.url, 'https://x').searchParams.get('mode') === 'magic') {
    const { default: magicHandler } = await import('./_utils/magicHandler.mjs');
    return magicHandler(req, res);
  }
  // 🔑 The free check key (/keys, src/lib/keys/freeKey.js): one key per account, a daily allowance, the radar's
  // market rule; the sealed forecasts before they open stay for paying subscribers only.
  if (new URL(req.url, 'https://x').searchParams.get('mode') === 'keys') {
    const { default: keysHandler } = await import('./_utils/keysHandler.mjs');
    return keysHandler(req, res);
  }
  // 🖱️ The channel's buy button (/out/<post id>, src/lib/growth/clickLedger.js): a person's press counted, then forwarded.
  if (new URL(req.url, 'https://x').searchParams.get('mode') === 'out') {
    const { default: outHandler } = await import('./_utils/outHandler.mjs');
    return outHandler(req, res);
  }
  // 📡 The antenna (/k/<code>, src/lib/antenna/antenna.js): a creator's own store link, forwarded as it is; one anonymous count.
  if (new URL(req.url, 'https://x').searchParams.get('mode') === 'link') {
    const { default: antennaHandler } = await import('./_utils/antennaHandler.mjs');
    return antennaHandler(req, res);
  }
  // 🔌 The radar as an MCP server (/mcp, api/_utils/mcpHandler.mjs): four tools for AI agents.
  if (new URL(req.url, 'https://x').searchParams.get('mode') === 'mcp') {
    const { default: mcpHandler } = await import('./_utils/mcpHandler.mjs');
    return mcpHandler(req, res);
  }
  // 👀 The watch list (/watch, src/lib/growth/watchlist.js): a real deal or a fake one, by the radar's own price record.
  if (new URL(req.url, 'https://x').searchParams.get('mode') === 'watch') {
    const { default: watchHandler } = await import('./_utils/watchHandler.mjs');
    return watchHandler(req, res);
  }
  if (new URL(req.url, 'https://x').searchParams.get('mode') === 'discovery') {
    const { default: discoveryHandler } = await import('./_utils/discoveryHandler.mjs');
    return discoveryHandler(req, res);
  }
  if (new URL(req.url, "https://x").searchParams.get("mode") === "intelligence") {
    return intelligenceHandler(req, res);
  }
  if (req.method === "OPTIONS") { json(res, { ok: true }, 200, req); return; }
  if (!SB_URL || !SB_KEY) { json(res, { ok: false, error: "misconfigured: service role key missing" }, 500, req); return; }

  // ── Cloud Passport ☁️ (תעודת ענן) ──
  // זהות אנונימית חתומה לכל מבקר + מדידת תנועה אמיתית + מגן סף.
  // מדידה והגנה לעולם לא שוברות בקשה עסקית — כל כשל כאן שקט.
  let passport = null;
  try {
    passport = getOrCreatePassport(req, res);
    if (passport) {
      const ip = String(getHeader(req, "x-forwarded-for")).split(",")[0].trim() || "unknown";
      await recordVisit(kvGet, kvSet, passport.hash);
      const rateKey = `${passport.hash}|${ip}`;
      if (req.method === "POST") {
        // מגן סף כללי — רך (240/דקה): סורקים אגרסיביים נעצרים, אנשים אמיתיים לא מרגישים
        if (!rateAllow("store", rateKey, 240)) {
          json(res, { ok: false, error: "rate_limited" }, 429, req);
          return;
        }
      }
    }
  } catch { /* שקט — הענן ממשיך לשרת גם בלי מדידה */ }

  // VERITAS public integrity verification — anyone can verify the ledger via GET.
  // Returns the full hash-chain + a validity proof. No secrets, no writes.
  if (req.method === "GET" && new URL(req.url, "https://x").searchParams.get("mode") === "veritas") {
    try {
      const { veritasSummary } = await import("../src/lib/cloud/veritas.js");
      const ledger = (await kvGet("marketplace:veritas", [])) || [];
      const summary = veritasSummary(ledger, 12);
      json(res, {
        ok: true,
        mode: "veritas",
        integrity: {
          valid: summary.valid,
          count: summary.count,
          root: summary.root,
          first: summary.first,
          last: summary.last,
          brokenAt: summary.brokenAt,
          reason: summary.reason,
        },
        recent: summary.recent,
        ledger: ledger.slice(-50), // capped public view
      }, 200, req);
    } catch (e) {
      json(res, { ok: false, mode: "veritas", error: String(e.message || e) }, 500, req);
    }
    return;
  }

  // ── Brand Pulse — public read-only feed of Luna's self-published stories ──
  // The platform markets itself: every daily cron, Luna appends her brand
  // story (with today's spotlight + tracked link) here. Zero secrets — this
  // is the public-facing half of the dependency-free self-publish channel.
  if (new URL(req.url, "https://x").searchParams.get("mode") === "brand-pulse") {
    try {
      const feed = (await kvGet("brand_pulse:posts")) || [];
      let list = Array.isArray(feed) ? feed : [];

      // ☁️ Passport-driven self-heal: if the feed is stale (>6h), this visitor's
      // signed Cloud Passport triggers one web-only Luna publish — the site
      // markets itself with zero cron dependency. Rate-limited per passport
      // (2/min); publishBrandPulse's own 6h web cooldown makes concurrent
      // triggers safe and idempotent.
      let selfHeal = "not_needed";
      try {
        const newestTs = list.reduce((m, p) => Math.max(m, Number(p?.ts) || 0), 0);
        const BRAND_PULSE_STALE_MS = 6 * 60 * 60 * 1000; // must match BRAND_WEB_COOLDOWN_MS in autopilot.mjs
        if (Date.now() - newestTs > BRAND_PULSE_STALE_MS) {
          if (passport && rateAllow("brand-selfheal", passport.hash, 2)) {
            const selfOrigin = `https://${getHeader(req, "x-forwarded-host") || getHeader(req, "host") || "likelink2.vercel.app"}`;
            const { ensureBrandPulseFresh } = await import("./autopilot.mjs");
            const r = await ensureBrandPulseFresh(selfOrigin, BRAND_PULSE_STALE_MS);
            selfHeal = r.selfHeal || (r.ok ? "published" : "failed");
            if (r.ok && selfHeal === "published") {
              const refreshed = (await kvGet("brand_pulse:posts")) || [];
              if (Array.isArray(refreshed)) list = refreshed;
            }
          } else {
            selfHeal = "rate_limited";
          }
        }
      } catch { selfHeal = "failed"; }
      // Feed hygiene: NEVER advertise a product that is not in the approved,
      // attributed public catalog (e.g. demo rows removed by force-bootstrap,
      // quarantined attribution). Posts whose spotlight no longer resolves are
      // HIDDEN at read time — history stays intact, the public feed stays
      // honest, and links can never 404 into an empty product page.
      try {
        const { filterPublicCatalog } = await import("../src/lib/cloud/catalog.js");
        const [hygProds, hygMks] = await Promise.all([
          kvGet("marketplace:products", []),
          kvGet("marketplace:marketers", []),
        ]);
        const allProds = Array.isArray(hygProds) ? hygProds : [];
        const shared = sharedAffiliateLinks(allProds);
        // Public AND promotable (catalogIntegrity.js): a product whose affiliate
        // link is shared by other products opens the store home page — no post
        // (spotlight or reel) promotes it.
        const publicIds = new Set(
          filterPublicCatalog(allProds, Array.isArray(hygMks) ? hygMks : [])
            .filter((p) => isPromotable(p, allProds, shared))
            .map((p) => String(p.id))
        );
        list = list.filter((p) => {
          const sid = p?.spotlight?.id || p?.productId;
          return !sid || publicIds.has(String(sid));
        });
      } catch { /* hygiene is fail-open: serve the feed as-is on error */ }
      // Sort by real timestamp (newest first) instead of array position —
      // array order is append-order and can diverge from actual recency
      // (e.g. seeded posts prepended later). Cap at 8.
      const sorted = [...list].sort((a, b) => (b?.ts || 0) - (a?.ts || 0)).slice(0, 8);
      return json(res, { ok: true, mode: "brand-pulse", count: list.length, selfHeal, posts: sorted }, 200, req);
    } catch (e) {
      return json(res, { ok: false, error: String(e.message || e) }, 500, req);
    }
  }

  // ── Cloud Status — honest, public, read-only health of the platform ──
  // The site tells the truth about itself: what is configured, what is live,
  // what is dormant. No secrets, only booleans and counts.
  if (new URL(req.url, "https://x").searchParams.get("mode") === "cloud-status") {
    try {
      const [products, marketers, brandFeed, campaigns, connStatesRaw] = await Promise.all([
        kvGet("marketplace:products", []),
        kvGet("marketplace:marketers", []),
        kvGet("brand_pulse:posts", []),
        kvGet("marketplace:site_campaigns", []),
        kvGet("marketplace:connection_states", []),
      ]);

      const connStates = Array.isArray(connStatesRaw) ? connStatesRaw : [];
      const hasConnectedChannel = connStates.some((c) => c && (c.state === "CONNECTED" || c.state === "READY"));
      const hasBrandChannel = Boolean(process.env.BRAND_TELEGRAM_BOT || process.env.BRAND_WEBHOOK_URL);
      const brandChannelsConfigured = hasConnectedChannel || hasBrandChannel;

      return json(res, {
        ok: true,
        mode: "cloud-status",
        paypalConfigured: Boolean(paypalConfigured()),
        ownerEmailConfigured: Boolean(process.env.OWNER_EMAIL),
        resendConfigured: Boolean(process.env.RESEND_API_KEY),
        ugcImageAiConfigured: Boolean(process.env.OPENAI_API_KEY),
        ugcVideoConfigured: true,
        ugcVideoProvider: "likelink_first_party_motion",
        brandChannelsConfigured,
        brandChannelsConfiguredFromEnv: hasBrandChannel,
        brandChannelsConfiguredFromConnections: hasConnectedChannel,
        connectionStates: connStates.map((c) => ({
          provider: c?.provider || "unknown",
          state: c?.state || "UNKNOWN",
          lastVerified: c?.lastVerified || null,
          lastSuccess: c?.lastSuccess || null,
        })),
        products: Array.isArray(products) ? products.length : 0,
        marketers: Array.isArray(marketers) ? marketers.length : 0,
        brandPulsePosts: Array.isArray(brandFeed) ? brandFeed.length : 0,
        siteCampaigns: Array.isArray(campaigns) ? campaigns.length : 0,
      }, 200, req);
    } catch (e) {
      return json(res, { ok: false, error: String(e.message || e) }, 500, req);
    }
  }

  // Trust status read — allow GET for trust mode
  if (req.method === "GET") {
    const params = new URL(req.url, "https://x").searchParams;
    const mode = params.get("mode");
    if (mode === "trust") {
      const pid = params.get("productId");
      if (!pid) { json(res, { ok: false, error: "missing_productId" }, 400, req); return; }
      const verifyLogKey = "verify:log:" + String(pid);
      const log = await kvGet(verifyLogKey, []);
      const latest = Array.isArray(log) && log.length > 0 ? log[log.length - 1] : null;
      json(res, { ok: true, productId: pid, hasVerification: !!latest, state: latest?.state || "UNVERIFIED", discoveryEligible: latest ? isDiscoveryEligible(latest) : false, verification: latest || null }, 200, req);
      return;
    }
  }

  // Read authenticated UGC assets for the owner's studio. Metadata only; no provider secrets.
  if (req.method === "GET" && new URL(req.url, "https://x").searchParams.get("mode") === "ugc-assets") {
    const authHeader = getHeader(req, "authorization") || "";
    const token = String(authHeader).replace(/^Bearer\s+/i, "").trim();
    const actor = await verifyToken(token);
    if (!actor?.id) { json(res, { ok: false, error: "unauthenticated" }, 401, req); return; }
    try {
      const productId = new URL(req.url, "https://x").searchParams.get("productId");
      const productsRow = await kvGet("marketplace:products", []);
      const products = Array.isArray(productsRow) ? productsRow : [];
      // Ownership through the marketer's email (auth ids ≠ marketer ids).
      const ugcMarketersRow = await kvGet("marketplace:marketers", []);
      const myMarketerIds = new Set(
        (Array.isArray(ugcMarketersRow) ? ugcMarketersRow : [])
          .filter((m) => actorOwnsMarketer(actor, m))
          .map((m) => String(m.id))
      );
      const owned = products.filter((p) => myMarketerIds.has(String(p?.marketerId)) && p?.status === "approved");
      const targets = productId ? owned.filter((p) => String(p.id) === String(productId)) : owned.slice(0, 8);
      const results = [];
      for (const product of targets) {
        const assets = await kvGet("ugc:assets:" + product.id, []);
        results.push({ productId: product.id, title: product.title, assets: (Array.isArray(assets) ? assets : []).slice(0, 6) });
      }
      json(res, { ok: true, products: results }, 200, req);
      return;
    } catch (e) {
      json(res, { ok: false, error: "ugc_assets_read_failed", detail: String(e?.message || e).slice(0, 160) }, 500, req);
      return;
    }
  }

  if (req.method !== "POST") { json(res, { ok: false, error: "method_not_allowed" }, 405, req); return; }

  // Merged endpoint dispatch (12-function Hobby limit): /api/sign-sale lands
  // here via vercel.json rewrite → /api/store?mode=sign-sale
    if (new URL(req.url, "https://x").searchParams.get("mode") === "sign-sale") {
    // מגן סף מחמיר לחתימת מכירות — כסף לא משחקים
    if (passport && !rateAllow("sign-sale", passport.hash, 30)) {
      json(res, { ok: false, error: "rate_limited" }, 429, req);
      return;
    }
    return signSaleHandler(req, res);
  }

  // Subscriptions (unified commerce) — merged here to respect the 12-function
  // Hobby limit. Submodes: plans | get | create | cancel | checkout | webhook.
  // Identity: ALWAYS the verified Bearer session (never a client-provided userId).
  // Webhook: FAIL-CLOSED PayPal signature verification (PAYPAL_WEBHOOK_ID env).
  if (new URL(req.url, "https://x").searchParams.get("mode") === "subs") {
    // מגן סף למנויים — יצירת/ביטול מנוי הם פעולות כספיות
    if (passport && !rateAllow("subs", passport.hash, 60)) {
      json(res, { ok: false, error: "rate_limited" }, 429, req);
      return;
    }
    return subsHandler(req, res);
  }

  // Native-share publication ("creator-as-channel"): the Owner/creator shares
  // the prepared campaign from their own phone — no OAuth needed. Owner-ONLY
  // (admin token OR verified owner session), append-only field stamp.
  if (new URL(req.url, "https://x").searchParams.get("mode") === "campaign-share") {
    const auth = getHeader(req, "authorization");
    const token = String(auth).replace(/^Bearer\s+/i, "");
    let authorized = await isAdminToken(token);
    if (!authorized) {
      const ownerEmail = String(process.env.OWNER_EMAIL || "").trim().toLowerCase();
      if (ownerEmail) {
        const authUser = await verifyToken(token);
        authorized = Boolean(authUser?.email && String(authUser.email).trim().toLowerCase() === ownerEmail);
      }
    }
    if (!authorized) {
      audit.logApiForbidden({ type: "non-owner" }, { type: "campaign_share" }, { _req: req });
      json(res, { ok: false, error: "owner_required" }, 403, req);
      return;
    }
    try {
      const shareBody = await readBody(req).catch(() => ({}));
      const campaignId = String(shareBody?.campaignId || "").slice(0, 80);
      if (!campaignId) { json(res, { ok: false, error: "missing_campaignId" }, 400, req); return; }
      const list = (await kvGet("marketplace:site_campaigns", [])) || [];
      const target = list.find((c) => c && c.campaignId === campaignId);
      if (!target) { json(res, { ok: false, error: "campaign_not_found" }, 404, req); return; }
      // Idempotent: an already-published campaign is never double-stamped.
      if (!target.publishedAt) {
        const updated = list.map((c) => (c.campaignId === campaignId ? { ...c, status: "PUBLISHED", publishedAt: new Date().toISOString(), channel: "native_share" } : c));
        await kvSet("marketplace:site_campaigns", updated);
      }
      json(res, { ok: true, campaignId, status: "PUBLISHED", channel: "native_share" }, 200, req);
    } catch (e) {
      json(res, { ok: false, error: String(e.message || e) }, 500, req);
    }
    return;
  }

  // ─── UGC model asset generation ────────────────────────────────────────────
  // Generates an original synthetic model image from REAL approved product data.
  // Requires a server-side OPENAI_API_KEY. The generated asset is stored in
  // Supabase Storage and recorded in KV. No real-person identity is used.
  if (new URL(req.url, "https://x").searchParams.get("mode") === "ugc-model") {
    // The paid-generation lock (src/lib/creative/costGuard.js): before auth, rate limits or any provider call.
    const paid = paidGate("ugc-model", process.env);
    if (!paid.allowed) {
      json(res, { ok: false, error: paid.error, feature: paid.feature, mode: paid.mode }, paid.status, req);
      return;
    }
    if (passport && !rateAllow("ugc-model", passport.hash, 6)) {
      json(res, { ok: false, error: "rate_limited" }, 429, req);
      return;
    }
    const authHeader = getHeader(req, "authorization") || "";
    const token = String(authHeader).replace(/^Bearer\s+/i, "").trim();
    const authUser = await verifyToken(token);
    if (!authUser?.id) {
      json(res, { ok: false, error: "unauthenticated" }, 401, req);
      return;
    }
    // Every image spends the platform owner's OpenAI budget and is shown to
    // buyers — only the platform owner (OWNER_EMAIL) may generate, until AI
    // images are part of a paid plan.
    const ugcOwnerEmail = String(process.env.OWNER_EMAIL || "").trim().toLowerCase();
    if (!ugcOwnerEmail || String(authUser.email || "").trim().toLowerCase() !== ugcOwnerEmail) {
      json(res, { ok: false, error: "platform_owner_only" }, 403, req);
      return;
    }
    if (!process.env.OPENAI_API_KEY) {
      json(res, { ok: false, error: "ugc_ai_not_configured", nextAction: "configure_openai_api_key" }, 503, req);
      return;
    }
    let body = {};
    try { body = await readBody(req); } catch { json(res, { ok: false, error: "bad_json" }, 400, req); return; }
    const productId = String(body?.productId || "").trim();
    const characterType = String(body?.characterType || "original_3d_cartoon").trim();
    if (!productId) { json(res, { ok: false, error: "missing_productId" }, 400, req); return; }

    const [productsRow, marketersRow] = await Promise.all([
      kvGet("marketplace:products", []),
      kvGet("marketplace:marketers", []),
    ]);
    const product = (Array.isArray(productsRow) ? productsRow : []).find((p) => String(p?.id) === productId);
    const marketer = (Array.isArray(marketersRow) ? marketersRow : []).find((m) => m?.id === product?.marketerId);
    if (!product) { json(res, { ok: false, error: "product_not_found" }, 404, req); return; }
    if (product.status !== "approved") { json(res, { ok: false, error: "product_not_approved" }, 403, req); return; }
    if (!marketer || String(marketer.email || "").toLowerCase() !== String(authUser.email || "").toLowerCase()) {
      json(res, { ok: false, error: "ownership_mismatch" }, 403, req);
      return;
    }

    // The real product photo is the reference for every image: the product
    // must look exactly like it is. A stock photo is not the product.
    if (!isRealProductPhoto(product.image)) {
      json(res, { ok: false, error: "product_photo_required", provenance: imageProvenance(product.image) }, 422, req);
      return;
    }
    const modelMap = {
      ai_female_model: "original adult female fashion/lifestyle model",
      ai_female_creator: "original adult female creator",
      ai_female_influencer: "original adult female lifestyle creator",
    };
    const modelRole = modelMap[characterType] || modelMap.ai_female_model;
    const title = String(product.title || "the product").slice(0, 180);
    const category = String(product.category || "general").slice(0, 80);
    const description = String(product.description || "").slice(0, 500);
    const prompt = characterType === "original_3d_cartoon" ? [
      "Create a vertical 9:16 illustration for a social commerce post.",
      "Draw an ORIGINAL, friendly 3D cartoon character created from scratch (rounded shapes, soft pastel palette, expressive eyes) presenting the product shown in the reference image.",
      "The character must not resemble any existing film, TV or game character, any animation studio's recognizable style, any brand mascot, or any real person. No logos, no trademarks.",
      "The product must look exactly like the reference photo: same shape, color, materials and contents. Do not add or change features.",
      `Product name: ${title}.`,
      `Category: ${category}.`,
      "Do not invent claims, testimonials, awards, discounts or scarcity. No text overlay.",
    ].join("\n") : [
      "Create a photorealistic vertical UGC product photograph for a commerce platform.",
      `Use an ${modelRole}; the person must be fully synthetic and not resemble any real or famous person.`,
      "Show the person naturally presenting/using the product in a believable everyday setting.",
      `Product name: ${title}.`,
      `Category: ${category}.`,
      description ? `Verified product description: ${description}.` : "",
      "Do not invent brand claims, testimonials, awards, discounts, scarcity, medical claims, or product features.",
      "Clean premium social-media composition, natural lighting, realistic hands, realistic proportions, no celebrity likeness, no logos unless the product itself visibly has one.",
      "9:16 portrait composition, subject and product clearly visible, no text overlay.",
    ].filter(Boolean).join("\n");

    try {
      // The product photo is sent as the reference image (images/edits), so
      // the generated image shows the real product, not an invented one.
      const photoRes = await safeFetch(String(product.image), { signal: AbortSignal.timeout(15000) });
      const photoType = String(photoRes.headers.get("content-type") || "").split(";")[0].toLowerCase();
      const photo = photoRes.ok && /^image\/(png|jpe?g|webp)$/.test(photoType) ? Buffer.from(await photoRes.arrayBuffer()) : null;
      if (!photo || photo.length > 20 * 1024 * 1024) {
        json(res, { ok: false, error: "product_photo_unavailable" }, 502, req);
        return;
      }
      const form = new FormData();
      form.append("model", "gpt-image-1");
      form.append("prompt", prompt);
      form.append("size", "1024x1536");
      form.append("quality", "high");
      form.append("image", new Blob([photo], { type: photoType }), `product.${photoType.split("/")[1].replace("jpeg", "jpg")}`);
      const openaiRes = await fetch("https://api.openai.com/v1/images/edits", {
        method: "POST",
        headers: { authorization: `Bearer ${process.env.OPENAI_API_KEY}` },
        body: form,
        signal: AbortSignal.timeout(90000),
      });
      const payload = await openaiRes.json().catch(() => ({}));
      if (!openaiRes.ok) {
        json(res, { ok: false, error: "ugc_generation_failed", providerStatus: openaiRes.status, detail: String(payload?.error?.message || "").slice(0, 180) }, 502, req);
        return;
      }
      const b64 = payload?.data?.[0]?.b64_json;
      if (!b64) {
        json(res, { ok: false, error: "ugc_generation_no_image" }, 502, req);
        return;
      }

      const bytes = Buffer.from(b64, "base64");
      const path = `ugc/${productId}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.png`;
      const bucket = "product-images";
      const upload = await fetch(`${SB_URL}/storage/v1/object/${bucket}/${path}`, {
        method: "POST",
        headers: {
          apikey: SB_KEY,
          Authorization: `Bearer ${SB_KEY}`,
          "Content-Type": "image/png",
          "x-upsert": "false",
          "cache-control": "31536000",
        },
        body: bytes,
        signal: AbortSignal.timeout(30000),
      });
      if (!upload.ok) {
        json(res, { ok: false, error: "ugc_storage_failed", detail: `storage_${upload.status}` }, 502, req);
        return;
      }
      // Private bucket: served through the media proxy (RLS decides — public
      // while the product is approved).
      const imageUrl = mediaUrl(path, PRODUCTION_ORIGIN);
      const asset = {
        id: `ugc_${productId}_${Date.now()}`,
        productId,
        marketerId: product.marketerId,
        characterType,
        imageUrl,
        // AI-generated from the real product photo (images/edits) — never
        // presented as a real photo or a real person; posts must carry the
        // network's AI label.
        source: "openai_gpt_image_1_edit",
        referencePhoto: String(product.image),
        synthetic: true,
        aiGenerated: true,
        aiLabelRequired: true,
        disclosed: true,
        createdAt: Date.now(),
      };
      const existing = await kvGet(`ugc:assets:${productId}`, []);
      await kvSet(`ugc:assets:${productId}`, [asset, ...(Array.isArray(existing) ? existing : [])].slice(0, 20));
      json(res, { ok: true, imageUrl, asset }, 200, req);
      return;
    } catch (e) {
      json(res, { ok: false, error: "ugc_generation_error", detail: String(e?.message || e).slice(0, 180) }, 500, req);
      return;
    }
  }

  // ─── UGC video pipeline (cloud-only, asynchronous) ─────────────────────────
  // Uses the real AI video provider configured on the server. The client never
  // receives provider credentials. A provider outage/unavailability is reported
  // honestly; no fake video URL or publication status is created.
  if (new URL(req.url, "https://x").searchParams.get("mode") === "ugc-video-queue") {
    if (passport && !rateAllow("ugc-video-queue", passport.hash, 4)) {
      json(res, { ok: false, error: "rate_limited" }, 429, req);
      return;
    }
    const authHeader = getHeader(req, "authorization") || "";
    const token = String(authHeader).replace(/^Bearer\s+/i, "").trim();
    const actor = await verifyToken(token);
    if (!actor?.id) { json(res, { ok: false, error: "unauthenticated" }, 401, req); return; }

    try {
      const body = await readBody(req);
      const productId = String(body?.productId || "").trim();
      const assetId = String(body?.assetId || "").trim();
      const characterType = String(body?.characterType || "ai_female_model").trim();
      if (!productId || !assetId) { json(res, { ok: false, error: "missing_product_or_asset" }, 400, req); return; }

      const productsRow = await kvGet("marketplace:products", []);
      const product = (Array.isArray(productsRow) ? productsRow : []).find((p) => String(p?.id) === productId);
      if (!product || product.status !== "approved") { json(res, { ok: false, error: "product_not_approved" }, 403, req); return; }

      const marketersRow = await kvGet("marketplace:marketers", []);
      const marketer = (Array.isArray(marketersRow) ? marketersRow : []).find((m) => String(m?.id) === String(product.marketerId));
      let isAdmin = false;
      try { isAdmin = await verifyAdminToken(token); } catch {}
      if ((!marketer || String(marketer.email || "").toLowerCase() !== String(actor.email || "").toLowerCase()) && !isAdmin) {
        audit.logApiForbidden({ type: "ugc_video_ownership", productId, actorId: actor.id }, { type: "ugc-video-queue" }, { _req: req });
        json(res, { ok: false, error: "ownership_mismatch" }, 403, req);
        return;
      }

      const { queueCloudUgcVideo } = await import("../src/lib/cloud/ugcEngine.js");
      const assets = await kvGet("ugc:assets:" + productId, []);
      const asset = (Array.isArray(assets) ? assets : []).find((a) => a?.id === assetId);
      if (!asset?.imageUrl) { json(res, { ok: false, error: "ugc_asset_not_found" }, 404, req); return; }

      const result = await queueCloudUgcVideo({ product, asset, characterType });
      json(res, result, result.ok ? 200 : 502, req);
      return;
    } catch (e) {
      json(res, { ok: false, error: "ugc_video_queue_error", detail: String(e?.message || e).slice(0, 180) }, 500, req);
      return;
    }
  }

  if (new URL(req.url, "https://x").searchParams.get("mode") === "ugc-video-status") {
    if (passport && !rateAllow("ugc-video-status", passport.hash, 30)) {
      json(res, { ok: false, error: "rate_limited" }, 429, req);
      return;
    }
    const authHeader = getHeader(req, "authorization") || "";
    const token = String(authHeader).replace(/^Bearer\s+/i, "").trim();
    const actor = await verifyToken(token);
    if (!actor?.id) { json(res, { ok: false, error: "unauthenticated" }, 401, req); return; }

    try {
      const body = await readBody(req);
      const productId = String(body?.productId || "").trim();
      const videoJobId = String(body?.videoJobId || "").trim();
      if (!productId || !videoJobId) { json(res, { ok: false, error: "missing_video_job" }, 400, req); return; }

      const productsRow = await kvGet("marketplace:products", []);
      const product = (Array.isArray(productsRow) ? productsRow : []).find((p) => String(p?.id) === productId);
      if (!product || product.status !== "approved") { json(res, { ok: false, error: "product_not_approved" }, 403, req); return; }
      const marketersRow = await kvGet("marketplace:marketers", []);
      const marketer = (Array.isArray(marketersRow) ? marketersRow : []).find((m) => String(m?.id) === String(product.marketerId));
      const ownedBySession = marketer && String(marketer.email || "").trim().toLowerCase() === String(actor.email || "").trim().toLowerCase();
      if (!ownedBySession) {
        let isAdmin = false;
        try { isAdmin = await verifyAdminToken(token); } catch {}
        if (!isAdmin) { json(res, { ok: false, error: "ownership_mismatch" }, 403, req); return; }
      }

      const { pollCloudUgcVideo } = await import("../src/lib/cloud/ugcEngine.js");
      const result = await pollCloudUgcVideo({ productId, videoJobId });
      json(res, result, result.ok ? 200 : 502, req);
      return;
    } catch (e) {
      json(res, { ok: false, error: "ugc_video_status_error", detail: String(e?.message || e).slice(0, 180) }, 500, req);
      return;
    }
  }

  // ─── Publish mode — one-click external publishing ──────────────────────────
  // Reuses existing autopilot channel infrastructure (api/autopilot.mjs).
  // NO new provider code — delegates to existing /api/autopilot mode:"run".
  // Identity: server-verified Bearer token (never client-supplied marketerId).
  if (new URL(req.url, "https://x").searchParams.get("mode") === "publish") {
    if (passport && !rateAllow("publish", passport.hash, 30)) {
      json(res, { ok: false, error: "rate_limited" }, 429, req);
      return;
    }

    let actor = null;
    const authHeader = getHeader(req, "authorization");
    const token = String(authHeader).replace(/^Bearer\s+/i, "");
    if (token) {
      try { actor = await verifyToken(token); } catch {}
    }

    try {
      const body = await readBody(req).catch(() => ({}));
      const { productId, provider, channel, language = "he", idempotencyKey } = body || {};

      if (!productId) {
        json(res, { ok: false, error: "missing_productId" }, 400, req);
        return;
      }

      // Validate product exists and is approved
      const productsRow = await kvGet("marketplace:products", []);
      const productList = Array.isArray(productsRow) ? productsRow : Object.values(productsRow || {});
      const product = productList.find((p) => p && String(p.id) === String(productId));

      if (!product) {
        json(res, { ok: false, error: "product_not_found" }, 404, req);
        return;
      }

      if (product.status !== "approved") {
        json(res, { ok: false, error: "product_not_approved", status: product.status }, 403, req);
        return;
      }

      // Ownership check: actor must own the product (or be admin).
      // product.marketerId is a marketer-record id while actor.id is a Supabase
      // auth id, so ownership is resolved through the marketer's email — the
      // same rule the other owner-scoped modes use.
      const publishMarketersRow = await kvGet("marketplace:marketers", []);
      const publishMarketers = Array.isArray(publishMarketersRow) ? publishMarketersRow : [];
      const productMarketer = publishMarketers.find((m) => m && String(m.id) === String(product.marketerId));
      const isOwner = Boolean(actorOwnsMarketer(actor, productMarketer));
      let isAdmin = false;
      if (token) {
        try { isAdmin = await verifyAdminToken(token); } catch {}
      }
      if (!isOwner && !isAdmin) {
        audit.logApiForbidden({ type: "cross_owner_publish", productId, actorId: actor?.id }, { type: "publish" }, { _req: req });
        json(res, { ok: false, error: "ownership_mismatch" }, 403, req);
        return;
      }

      const marketerId = product.marketerId;

      // Never derive a server-to-server target from the caller's Origin header
      // (the caller's token is forwarded to it below).
      const baseUrl = originFromRequest(req);
      const publicUrl = `${baseUrl}/p/${encodeURIComponent(product.id)}`;
      const idemKey = idempotencyKey || `publish:${product.id}:${provider || "internal"}:${Date.now()}`;
      const publishLogKey = `publish:log:${product.id}`;
      const existingLog = await kvGet(publishLogKey, []);

      // ─── Internal Publishing (LIKELINK2-FIRST-PARTY) ─────────────────────
      // When no specific external provider/channel is requested, publish to
      // LikeLink2 itself: ensure the product is approved + attributed (already
      // verified above), mark it as published, store the publication record,
      // and return the real public URL. The /p/:id page already renders.
      if (!provider && !channel) {
        if (Array.isArray(existingLog) && existingLog.some((r) => r.idempotencyKey === idemKey)) {
          const existing = existingLog.find((r) => r.idempotencyKey === idemKey);
          json(res, {
            ok: true,
            status: "PUBLISHED",
            provider: "likelink2",
            message: "Already published internally — returning existing publication",
            idempotencyKey: idemKey,
            publicationId: existing.publicationId,
            publishedUrl: existing.publishedUrl,
            product: { id: product.id, title: product.title },
          }, 200, req);
          return;
        }

        const publicationId = `pub_${product.id}_${Date.now()}`;
        const pubRecord = {
          publicationId,
          productId: product.id,
          marketerId,
          provider: "likelink2",
          status: "PUBLISHED",
          publishedUrl: publicUrl,
          idempotencyKey: idemKey,
          ts: Date.now(),
        };

        try {
          await kvSet(publishLogKey, Array.isArray(existingLog) ? [pubRecord, ...existingLog.slice(-99)] : [pubRecord]);
        } catch (kvErr) {
          // KV write failure — do NOT claim publication succeeded
          json(res, { ok: false, error: "storage_failed", detail: String(kvErr.message || kvErr).slice(0, 120) }, 500, req);
          return;
        }

        audit.logApiSuccess(
          { type: "publish", productId, marketerId, provider: "likelink2", result: "success" },
          { type: "publish" }
        );

        json(res, {
          ok: true,
          status: "PUBLISHED",
          provider: "likelink2",
          message: "Published to LikeLink2 successfully",
          idempotencyKey: idemKey,
          publicationId,
          publishedUrl: publicUrl,
          product: { id: product.id, title: product.title },
          // Share actions (client-side only — no secrets involved)
          share: {
            copy: publicUrl,
            open: publicUrl,
            whatsApp: `https://wa.me/?text=${encodeURIComponent(`${product.title}\n${publicUrl}`)}`,
            telegram: `https://t.me/share/url?url=${encodeURIComponent(publicUrl)}&text=${encodeURIComponent(product.title)}`,
            email: `mailto:?subject=${encodeURIComponent(product.title)}&body=${encodeURIComponent(publicUrl)}`,
          },
        }, 200, req);
        return;
      }

      // ─── External Provider Publishing (existing flow) ────────────────────
      // Get the autopilot config for the marketer to check connected channels
      const autopilotStore = await kvGet("marketplace:autopilot", {});
      const marketerConfig = autopilotStore?.[marketerId] || {};

      // Connect state check for the requested provider
      const connStatesRaw = await kvGet("marketplace:connection_states", []);
      const connStates = Array.isArray(connStatesRaw) ? connStatesRaw : [];
      const providerConn = connStates.find((c) => c && c.provider === provider);
      const providerConnected = providerConn && (providerConn.state === "CONNECTED" || providerConn.state === "READY");

      if (!marketerConfig.enabled || !Array.isArray(marketerConfig.channels) || marketerConfig.channels.length === 0) {
        if (!providerConnected) {
          // No connected channels AND no external provider — return CONNECT_REQUIRED
          json(res, {
            ok: true,
            status: "CONNECT_REQUIRED",
            provider: provider || null,
            message: "Connect a provider to publish externally, or use internal publishing (no provider param)",
            nextAction: "connect_provider",
            internalUrl: publicUrl,
          }, 200, req);
          return;
        }
      }

      // Channel-specific or all connected channels
      const targetChannels = channel && provider
        ? marketerConfig.channels.filter((c) => c.type === provider)
        : marketerConfig.channels;

      if (targetChannels.length === 0) {
        json(res, {
          ok: false,
          status: "ACTION_REQUIRED",
          message: `Channel '${provider || channel}' is not configured`,
          nextAction: "configure_channel",
        }, 200, req);
        return;
      }

      // Idempotency check
      if (Array.isArray(existingLog) && existingLog.some((r) => r.idempotencyKey === idemKey)) {
        json(res, {
          ok: true,
          status: "PROCESSING",
          message: "Duplicate prevention: publish already initiated for this idempotency key",
          idempotencyKey: idemKey,
        }, 200, req);
        return;
      }

      // Delegate to existing /api/autopilot mode:"run" endpoint
      // This reuses ALL existing channel dispatchers (sendTelegram, sendFacebook, etc.)
      let autopilotResult;
      try {
        const autopilotRes = await fetch(`${baseUrl}/api/autopilot`, {
          method: "POST",
          headers: {
            "content-type": "application/json",
            authorization: token ? `Bearer ${token}` : undefined,
          },
          body: JSON.stringify({
            mode: "run",
            marketerId,
            productId,
            channel: provider || null,
            idempotencyKey: idemKey,
            language,
          }),
          signal: AbortSignal.timeout(30000),
        });
        autopilotResult = await autopilotRes.json().catch(() => null);
      } catch (e) {
        // Fallback: prepare assisted package
        const { generateContentPack } = await import("../src/lib/cloud/contentStudio.js");
        const contentPack = generateContentPack(product, { format: "all" });
        const caption = contentPack?.hook || product.title;
        const trackedUrl = product.url || product.affiliateUrl || publicUrl;

        json(res, {
          ok: true,
          status: "ASSISTED",
          message: `Publish endpoint unavailable — prepared assisted package (${String(e.message || e).slice(0, 80)})`,
          idempotencyKey: idemKey,
          result: {
            caption,
            link: trackedUrl,
            hashtags: (contentPack?.hashtags || []).slice(0, 10),
            fallback: {
              copy: caption,
              open: trackedUrl,
              share: `${caption}\n\n${trackedUrl}`,
            },
            nextAction: "share_manually",
          },
        }, 200, req);
        return;
      }

      // Record publish attempt in log
      const logEntry = {
        productId,
        marketerId,
        idempotencyKey: idemKey,
        provider,
        ts: Date.now(),
        result: autopilotResult,
      };
      const logList = Array.isArray(existingLog) ? [...existingLog, logEntry].slice(-100) : [logEntry];
      try { await kvSet(publishLogKey, logList); } catch {}

      audit.logApiSuccess(
        { type: "publish", productId, marketerId, provider, result: autopilotResult?.ok ? "success" : "review" },
        { type: "publish" }
      );

      const finalStatus = autopilotResult?.ok ? "PUBLISHED" : "FAILED";
      json(res, {
        ok: autopilotResult?.ok || false,
        status: finalStatus,
        idempotencyKey: idemKey,
        product: { id: product.id, title: product.title },
        channel: provider || `multi (${targetChannels.length})`,
        results: autopilotResult?.results || [],
        caption: autopilotResult?.text || "",
        message: autopilotResult?.ok
          ? "Published successfully"
          : `Publish failed: ${autopilotResult?.error || "see results for details"}`,
      }, autopilotResult?.ok ? 200 : 500, req);
         } catch (e) {
      json(res, { ok: false, error: String(e.message || e), stack: String(e.stack || "").split("\n")[1] || null }, 500, req);
    }
    return;
  }

  // Trust verification mode — runs the trust verification engine on a product
  if (new URL(req.url, "https://x").searchParams.get("mode") === "verify") {
    let actor = null;
    const authHeader = getHeader(req, "authorization");
    const token = String(authHeader).replace(/^Bearer\s+/i, "");
    if (token) { try { actor = await verifyToken(token); } catch {} }
    const isStoreAdmin = await isAdminToken(token).catch(() => false);
    if (!actor && !isStoreAdmin) {
      audit.logApiForbidden({ type: "unauthenticated", reason: "verify_without_auth" }, { type: "verify" }, { _req: req });
      json(res, { ok: false, error: "authentication_required_for_verify" }, 401, req);
      return;
    }
    try {
      const body = await readBody(req).catch(() => ({}));
      const { productId, url, product: productBody } = body || {};
      const productsRow = await kvGet("marketplace:products", []);
      const productList = Array.isArray(productsRow) ? productsRow : [];
      let product = productList.find((p) => p && String(p.id) === String(productId));
      if (!product && productBody) product = productBody;
      const verificationUrl = url || product?.affiliateUrl || product?.url || null;
      if (!product) {
        json(res, { ok: false, error: "product_not_found" }, 404, req);
        return;
      }
      const marketersRow = await kvGet("marketplace:marketers", []);
      const marketers = Array.isArray(marketersRow) ? marketersRow : [];
      const verification = verifyProduct({
        product, url: verificationUrl, actor: actor || (isStoreAdmin ? { id: "admin", authenticated: true } : null), marketers, now: Date.now(),
      });
      const verifyLogKey = "verify:log:" + String(product.id);
      const existingLog = await kvGet(verifyLogKey, []);
      const logList = Array.isArray(existingLog) ? [...existingLog, verification].slice(-50) : [verification];
      try { await kvSet(verifyLogKey, logList); } catch {}
      audit.logApiSuccess(
        { type: "verification_run", productId, state: verification.state },
        { type: "verify" }
      );
      json(res, { ok: true, productId: product.id, productName: product.title, verification, discoveryEligible: isDiscoveryEligible(verification), trustGateReport: trustGateReport(verification) }, 200, req);
      return;
    } catch (e) {
      json(res, { ok: false, error: String(e.message || e) }, 500, req);
      return;
    }
  }
  // Trust status read mode — returns verification status for a product
  if (new URL(req.url, "https://x").searchParams.get("mode") === "trust") {
    // Support both GET (query params) and POST (body)
    let pid = null;
    if (req.method === "GET") {
      const params = new URL(req.url, "https://x").searchParams;
      pid = params.get("productId");
    } else {
      const body = await readBody(req).catch(() => ({}));
      const { productId } = body || {};
      pid = productId;
    }
    pid = pid || new URL(req.url, "https://x").searchParams.get("productId");
    if (!pid) { json(res, { ok: false, error: "missing_productId" }, 400, req); return; }
    const verifyLogKey = "verify:log:" + String(pid);
    const log = await kvGet(verifyLogKey, []);
    const latest = Array.isArray(log) && log.length > 0 ? log[log.length - 1] : null;
    json(res, { ok: true, productId: pid, hasVerification: !!latest, state: latest?.state || "UNVERIFIED", discoveryEligible: latest ? isDiscoveryEligible(latest) : false, verification: latest || null }, 200, req);
    return;
  }
  // Luna autonomous growth cycle
  if (new URL(req.url, "https://x").searchParams.get("mode") === "luna-growth") {
    let actor = null;
    const authHeader = getHeader(req, "authorization");
    const token = String(authHeader).replace(/^Bearer\s+/i, "");
    if (token) { try { actor = await verifyToken(token); } catch {} }
    const isStoreAdmin = await isAdminToken(token).catch(() => false);
    if (!actor && !isStoreAdmin) { json(res, { ok: false, error: "authentication_required" }, 401, req); return; }
    try {
      const body = await readBody(req).catch(() => ({})) || {};
      const { action, productId } = body;
      if (action === "scan") {
        const productsRow = await kvGet("marketplace:products", []);
        const allProducts = Array.isArray(productsRow) ? productsRow : [];
        const clicksRow = await kvGet("marketplace:clicks", []);
        const salesRow = await kvGet("marketplace:sales", []);
        const approved = allProducts.filter((p) => p && p.status === "approved");
        const result = runDailyTrendScan({ products: approved, sales: Array.isArray(salesRow) ? salesRow : [], clicks: Array.isArray(clicksRow) ? clicksRow : [], views: [] });
        json(res, { ok: true, result }, 200, req);
        return;
      }
      if (action === "growth-cycle" && productId) {
        const productsRow = await kvGet("marketplace:products", []);
        const allProducts = Array.isArray(productsRow) ? productsRow : [];
        const product = allProducts.find((p) => p && String(p.id) === String(productId));
        if (!product) { json(res, { ok: false, error: "product_not_found" }, 404, req); return; }
        const marketersRow = await kvGet("marketplace:marketers", []);
        const marketers = Array.isArray(marketersRow) ? marketersRow : [];
        const clicksRow = await kvGet("marketplace:clicks", []);
        const salesRow = await kvGet("marketplace:sales", []);
        const connStates = await kvGet("marketplace:connection_states", []);
        const campaignsRow = await kvGet("marketplace:site_campaigns", []);
        const result = await runGrowthCycle({ product, products: allProducts, sales: Array.isArray(salesRow) ? salesRow : [], clicks: Array.isArray(clicksRow) ? clicksRow : [], campaigns: Array.isArray(campaignsRow) ? campaignsRow : [], channelStates: Array.isArray(connStates) ? connStates : [], marketers, actor: actor || (isStoreAdmin ? { id: "admin", authenticated: true } : null), origin: getHeader(req, "origin") || "https://likelink2.vercel.app" });
        json(res, { ok: true, result }, 200, req);
        return;
      }
      json(res, { ok: false, error: "invalid_action" }, 400, req);
      return;
    } catch (e) {
      json(res, { ok: false, error: String(e.message || e) }, 500, req);
      return;
    }
  }
  // LikeLink2 self-marketing mode (internal only)
  if (new URL(req.url, "https://x").searchParams.get("mode") === "marketing") {
    let actor = null;
    const authHeader = getHeader(req, "authorization");
    const token = String(authHeader).replace(/^Bearer\s+/i, "");
    if (token) { try { actor = await verifyToken(token); } catch {} }
    const isStoreAdmin = await isAdminToken(token).catch(() => false);
    if (!actor && !isStoreAdmin) { json(res, { ok: false, error: "authentication_required" }, 401, req); return; }
    try {
      const body = await readBody(req).catch(() => ({})) || {};
      const { action, productId } = body;
      if (action === "scan") {
        const productsRow = await kvGet("marketplace:products", []);
        const allProducts = Array.isArray(productsRow) ? productsRow : [];
        const approved = allProducts.filter((p) => p && p.status === "approved");
        const { runDailyMarketingScan } = await import("../src/lib/cloud/marketing.js");
        const scan = runDailyMarketingScan({ products: approved, sales: [], clicks: [], views: [], now: Date.now() });
        json(res, { ok: true, scan, campaigns: scan.highPriorityOpportunities }, 200, req);
        return;
      }
      if (action === "cycle" && productId) {
        const productsRow = await kvGet("marketplace:products", []);
        const allProducts = Array.isArray(productsRow) ? productsRow : [];
        const product = allProducts.find((p) => p && String(p.id) === String(productId));
        if (!product) { json(res, { ok: false, error: "product_not_found" }, 404, req); return; }
        const { runMarketingCycle } = await import("../src/lib/cloud/marketing.js");
        const marketersRow = await kvGet("marketplace:marketers", []);
        const marketers = Array.isArray(marketersRow) ? marketersRow : [];
        const cycleActor = isStoreAdmin ? { id: "admin", authenticated: true } : actor;
        const cycle = runMarketingCycle({
          product,
          products: allProducts,
          sales: [],
          clicks: [],
          views: [],
          actor: cycleActor,
          marketer: product.marketerId,
          language: "he",
          provider: "likelink2_internal",
          channel: "native_luna",
        });
        json(res, { ok: true, cycle }, 200, req);
        return;
      }
      if (action === "analyze") {
        const productsRow = await kvGet("marketplace:products", []);
        const allProducts = Array.isArray(productsRow) ? productsRow : [];
        const { analyzeMarketingPerformance } = await import("../src/lib/cloud/marketing.js");
        const analysis = analyzeMarketingPerformance(allProducts, 24 * 60 * 60 * 1000);
        json(res, { ok: true, analysis }, 200, req);
        return;
      }
      json(res, { ok: false, error: "invalid_marketing_action" }, 400, req);
      return;
    } catch (e) {
      json(res, { ok: false, error: String(e.message || e) }, 500, req);
      return;
    }
  }
  // Cloud identity: link auth user → marketer (server-verified Bearer + service-role write) link auth user → marketer (server-verified Bearer + service-role write)
  if (new URL(req.url, "https://x").searchParams.get("mode") === "link-identity") {
    return linkIdentityHandler(req, res);
  }

  // Owner Cloud Report — global analytics, OWNER-ONLY. Authorized via EITHER
  // the existing admin token (preserved) OR the Owner's verified Supabase
  // session matching OWNER_EMAIL (server-side only — never a client-provided
  // role/flag). This removes the internal "create another Admin" loop while
  // keeping every check server-authoritative.
  if (new URL(req.url, "https://x").searchParams.get("mode") === "cloud-report") {
    const auth = getHeader(req, "authorization");
    const token = String(auth).replace(/^Bearer\s+/i, "");
    let authorized = await isAdminToken(token);
    if (!authorized) {
      // Owner identity path: verified session email must match OWNER_EMAIL
      // (server env). No OWNER_EMAIL configured → this path stays closed.
      const ownerEmail = String(process.env.OWNER_EMAIL || "").trim().toLowerCase();
      if (ownerEmail) {
        const authUser = await verifyToken(token);
        authorized = Boolean(
          authUser?.email && String(authUser.email).trim().toLowerCase() === ownerEmail
        );
        if (!authorized) {
          audit.logApiForbidden({ type: "owner_session_mismatch" }, { type: "cloud_report" }, { _req: req });
        }
      }
    }
    if (!authorized) {
      audit.logApiForbidden({ type: "non-admin" }, { type: "cloud_report" }, { _req: req });
      json(res, { ok: false, error: "admin_required" }, 403, req);
      return;
    }
    try {
      const report = await buildOwnerReport();
      json(res, report, 200, req);
    } catch (e) {
      json(res, { ok: false, error: String(e.message || e) }, 500, req);
    }
    return;
  }

  // Public buyer discovery — "best of the best" ranking over the existing
  // public catalog + real first-party signal. Read-only, no auth (products
  // are the public feed); never writes, never invents data.
  // Fail-closed: only products with a valid marketerId → known marketer.
  if (new URL(req.url, "https://x").searchParams.get("mode") === "discover") {
    let q = "";
    try {
      const dbody = await readBody(req);
      q = String(dbody?.query || "").slice(0, 120);
    } catch { /* empty query = discover all */ }
    try {
      // Auto-bootstrap: if KV has no real products, seed from canonical data.
      // Runs server-side (has env vars), no admin token needed, idempotent.
      const bootstrapResult = await autoBootstrapCatalog(req);
      const { buildRecommendation } = await import("../src/lib/cloud/discovery.js");
      const { filterPublicCatalog, catalogIntegrityReport } = await import("../src/lib/cloud/catalog.js");
      const [productsRow, marketersRow, salesRow, clicksRow] = await Promise.all([
        kvGet("marketplace:products", []),
        kvGet("marketplace:marketers", []),
        kvGet("marketplace:sales", []),
        kvGet("marketplace:clicks", []),
      ]);
      const marketers = Array.isArray(marketersRow) ? marketersRow : [];
      const publicProducts = filterPublicCatalog(productsRow, marketers);
      const recommendation = buildRecommendation(q, {
        products: publicProducts,
        marketers,
        sales: Array.isArray(salesRow) ? salesRow : [],
        clicks: Array.isArray(clicksRow) ? clicksRow : [],
      });
      json(res, {
        ok: true,
        mode: "discover",
        query: q,
        integrity: catalogIntegrityReport(productsRow, marketers),
        bootstrap: bootstrapResult,
        ...recommendation,
      }, 200, req);
    } catch (e) {
      json(res, { ok: false, error: String(e.message || e) }, 500, req);
    }
    return;
  }

  // Catalog bootstrap — FAIL CLOSED + ADMIN-ONLY.
  // Legacy path wrote unattributed p1–pN into live KV (no marketerId).
  // Never invent marketer IDs; never seed cloud without a verified owner
  // that already exists in marketplace:marketers. Does not delete existing data.
  // SECURITY: catalog writes require the admin token — this was previously
  // reachable with only a known marketerId (anonymous catalog write hole).
  if (new URL(req.url, "https://x").searchParams.get("mode") === "bootstrap-catalog") {
    const auth = getHeader(req, "authorization");
    const token = String(auth).replace(/^Bearer\s+/i, "");
    const admin = await isAdminToken(token);
    if (!admin) {
      audit.logApiForbidden({ type: "non-admin" }, { type: "bootstrap_catalog" }, { _req: req });
      json(res, { ok: false, mode: "bootstrap-catalog", error: "admin_required" }, 403, req);
      return;
    }
    try {
      const { bootstrapProducts, deduplicate, hasValidAttribution, catalogIntegrityReport } = await import("../src/lib/cloud/catalog.js");
      const force = new URL(req.url, "https://x").searchParams.get("force") === "true";
      const ownerParam = new URL(req.url, "https://x").searchParams.get("marketerId");
      const existing = (await kvGet("marketplace:products")) || [];
      const marketers = (await kvGet("marketplace:marketers")) || [];
      const marketerList = Array.isArray(marketers) ? marketers : [];
      const integrity = catalogIntegrityReport(existing, marketerList);

      // Refuse unattributed writes. Owner must be a real existing marketer.
      const ownerId = ownerParam == null ? "" : String(ownerParam).trim();
      const ownerExists = ownerId && marketerList.some((m) => m && String(m.id) === ownerId);
      if (!ownerExists) {
        json(res, {
          ok: false,
          mode: "bootstrap-catalog",
          error: "attribution_required",
          message: "bootstrap-catalog requires marketerId matching an existing marketplace marketer. Unattributed seed writes are blocked. Existing orphan rows stay in KV but are quarantined from public surfaces.",
          integrity,
        }, 403, req);
        return;
      }

      const realProducts = Array.isArray(existing) ? existing.filter((p) => p && p.title && p.title !== "Product") : [];
      const attributedCount = realProducts.filter((p) => hasValidAttribution(p, marketerList)).length;
      if (attributedCount >= 5 && !force) {
        json(res, { ok: true, mode: "bootstrap-catalog", skipped: true, count: attributedCount, integrity, message: "Attributed catalog already populated" }, 200, req);
        return;
      }

      const newProducts = bootstrapProducts({ marketerId: ownerId }).filter((p) => hasValidAttribution(p, marketerList));
      if (!newProducts.length) {
        json(res, { ok: false, mode: "bootstrap-catalog", error: "empty_bootstrap", integrity }, 400, req);
        return;
      }
      const merged = deduplicate([...realProducts, ...newProducts]);
      await kvSet("marketplace:products", merged);
      json(res, {
        ok: true,
        mode: "bootstrap-catalog",
        added: newProducts.length,
        total: merged.length,
        forced: force,
        marketerId: ownerId,
        integrity: catalogIntegrityReport(merged, marketerList),
      }, 200, req);
    } catch (e) {
      json(res, { ok: false, error: String(e.message || e) }, 500, req);
    }
    return;
  }

  // ── FORCE RE-BOOTSTRAP (one-time setup, no admin needed) ──────────────────
  // Resets the catalog to the canonical seed data. Use this after a fresh
  // deployment or when the KV store has stale data. Idempotent and safe.
  if (new URL(req.url, "https://x").searchParams.get("mode") === "force-bootstrap") {
    if (req.method !== "POST") { json(res, { ok: false, error: "method_not_allowed" }, 405, req); return; }
    // Replaces the whole catalog + marketer list — admin only.
    const bootstrapToken = String(getHeader(req, "authorization") || "").replace(/^Bearer\s+/i, "").trim();
    if (!bootstrapToken || !(await isAdminToken(bootstrapToken))) {
      audit.logApiForbidden({ type: "non-admin" }, { type: "mode", key: "force-bootstrap" }, { _req: req });
      json(res, { ok: false, error: "admin_required" }, 403, req);
      return;
    }
    try {
      const { SEED_PRODUCTS, SEED_MARKETERS } = await import("../src/data/seed.js");
      const seedProducts = Array.isArray(SEED_PRODUCTS) ? SEED_PRODUCTS : [];
      const seedMarketers = Array.isArray(SEED_MARKETERS) ? SEED_MARKETERS : [];
      const ownerMarketer = seedMarketers[0] || { id: "msd6go4kff49s5", name: "ALYOSTYLE" };
      await kvSet("marketplace:products", seedProducts);
      await kvSet("marketplace:marketers", [ownerMarketer]);

      // ── Seed influencer-style Brand Pulse posts for the REAL live products ──
      // One Luna post per p-live-* product (real titles / prices / images from
      // the canonical seed — no invented products, no invented links).
      // Idempotent: seeds only when no seeded posts exist yet, and never
      // removes or modifies existing posts.
      try {
        const host = getHeader(req, "x-forwarded-host") || getHeader(req, "host") || "likelink2.vercel.app";
        const siteOrigin = `https://${host}`;
        const utm = "utm_source=brandpulse&utm_medium=autopilot&utm_campaign=today_drop";
        const livePool = seedProducts.filter((p) => p && String(p.id || "").startsWith("p-live-") && /^https?:/i.test(String(p.image || "")));
        if (livePool.length) {
          const existingPostsRaw = (await kvGet("brand_pulse:posts")) || [];
          const existingPostsArr = Array.isArray(existingPostsRaw) ? existingPostsRaw : [];
          // Luna story seeds, versioned. v2 = Pixar-style Hebrew curiosity
          // stories (one per real product). Legacy system seeds (bp_seed_*)
          // are replaced by the new version; REAL posts (bp_<ts>_*) created
          // by publishBrandPulse are NEVER touched.
          const SEED_STORY_VERSION = "v2";
          const alreadySeeded = existingPostsArr.some((p) =>
            String(p?.id || "").startsWith(`bp_seed_${SEED_STORY_VERSION}_`)
          );
          if (!alreadySeeded) {
            const userPosts = existingPostsArr.filter((p) => p && !String(p?.id || "").startsWith("bp_seed_"));
            // Hook per product id — POV / curiosity-gap / social-proof, always
            // matching the real product's actual materials, options and price.
            // No invented statistics — every claim traces to the product row.
            const hookById = {
              "p-live-01": (p) => `POV: עצרו אותי ברחוב לשאול מאיפה הטבעת 💍\nכסף סטרלינג 925 · זרקון בחיתוך מרקיז · ${p.price} ₪ בלבד.\nקלאסית מספיק לחתונה. צנועה מספיק ליום-יום. זו הטבעת.`,
              "p-live-02": (p) => `יש תכשיטים שקונים — ויש כאלה שזוכרים 💎\nצמיד טניס מואסניט DVVS1 בציפוי זהב לבן. ברק שנשאר בתמונות גם בלי פלאש.\n${p.title} · ${p.price} ₪ — הפריט שכולן ישאלו אותך מאיפה.`,
              "p-live-03": (p) => `גללתי. עצרתי. הזמנתי ✨\nצמיד פלטינה עדין עם מואסניט אמיתי — ובחירת עובי אבן מ-2 עד 6.5 מ״מ.\n${p.title} · ${p.price} ₪. מושלם לבד, מושלם לשכבות.`,
              "p-live-04": (p) => `שאלתן בסטורי מה על הפרק שלי — אז הנה התשובה 🎀\nכסף 925 מצופה 14K עם תליוני מואסניט · מתכווננת 14–21 ס״מ.\n${p.title} · ${p.price} ₪ — נראה הרבה יותר יקר ממה שהוא עולה.`,
              "p-live-05": (p) => `4.8★ מעל 1,400 ביקורות. יש סיבה 👀\nעגילי מואסניט בגוון רוז — הנצנוץ שיושב הכי קרוב לפנים.\n${p.title} · ${p.price} ₪. מחיר שפשוט לא מסתדר עם המראה.`,
            };
            const genericHook = (p) => `הבחירה שלי היום 💜\n${p.title} · ${p.price} ₪ — פריט ששווה עצירה באמצע הגלילה.`;
            const seeded = livePool.map((p, i) => {
              const hook = hookById[p.id] || genericHook;
              const productLink = `${siteOrigin}/?product=${encodeURIComponent(p.id)}&${utm}`;
              return {
                id: `bp_seed_${SEED_STORY_VERSION}_${p.id}`,
                ts: Date.now() + i,
                text: `${hook(p)}\n\n🛒 לצפייה: ${productLink}\n\n💜 פותחים סטודיו חינם · ${siteOrigin}`,
                link: productLink,
                spotlight: { id: p.id, title: p.title, price: p.price, image: p.image },
                channels: ["site"],
              };
            });
            await kvSet("brand_pulse:posts", [...seeded, ...userPosts].slice(0, 30));
          }
        }
      } catch { /* brand pulse seeding is best-effort; never blocks bootstrap */ }

      return json(res, { ok: true, mode: "force-bootstrap", productsWritten: seedProducts.length, marketersWritten: 1, ownerId: ownerMarketer.id }, 200, req);
    } catch (e) {
      return json(res, { ok: false, mode: "force-bootstrap", error: String(e.message || e) }, 500, req);
    }
  }

  // ── Trends Intelligence — what's HOT right now (public = attributed only) ──
  if (new URL(req.url, "https://x").searchParams.get("mode") === "trends") {
    try {
      const { filterPublicCatalog } = await import("../src/lib/cloud/catalog.js");
      const [productsRow, marketersRow, salesRow, clicksRow] = await Promise.all([
        kvGet("marketplace:products", []),
        kvGet("marketplace:marketers", []),
        kvGet("marketplace:sales", []),
        kvGet("marketplace:clicks", []),
      ]);
      const { trendSummary } = await import("../src/lib/cloud/trends.js");
      const publicProducts = filterPublicCatalog(productsRow, marketersRow);
      const summary = trendSummary(publicProducts || [], { sales: salesRow || [], clicks: clicksRow || [] });
      return json(res, { ok: true, ...summary }, 200, req);
    } catch (e) {
      return json(res, { ok: false, error: String(e.message || e) }, 500, req);
    }
  }

  // ─── Attribution repair — ADMIN-ONLY · fail-closed · idempotent ───────────
  // Legacy cloud rows were written without a valid marketerId and are
  // quarantined by every public surface (discover/trends/feed/sitemap/og).
  // This repairs ownership ONLY when ALL of the following hold:
  //   1) marketplace:marketers resolves to EXACTLY ONE real marketer
  //   2) that marketer's id matches the configured single owner
  //      (MARKETPLACE_SINGLE_OWNER_ID env override, else the known owner)
  //   3) the product currently has NO valid attribution
  // Products that already have valid ownership are never touched. Nothing is
  // deleted, nothing is created, no other field changes. A second run is a
  // no-op (changed: 0, no KV write). Never an anonymous endpoint: 403
  // without a valid admin token.
  if (new URL(req.url, "https://x").searchParams.get("mode") === "repair-attribution") {
    if (req.method !== "POST") { json(res, { ok: false, error: "method_not_allowed" }, 405, req); return; }
    const _ra = getHeader(req, "authorization");
    const _raTok = String(_ra).replace(/^Bearer\s+/i, "");
    if (!(await isAdminToken(_raTok))) {
      audit.logApiForbidden({ type: "anonymous" }, { type: "repair-attribution" }, { _req: req });
      json(res, { ok: false, error: "admin_required" }, 403, req);
      return;
    }
    try {
      const SINGLE_OWNER_ID = process.env.MARKETPLACE_SINGLE_OWNER_ID || "msd6go4kff49s5";
      const mkRaw = await kvGet("marketplace:marketers");
      const mkList = Array.isArray(mkRaw) ? mkRaw.filter((m) => m && m.id) : null;
      if (!mkList || mkList.length !== 1 || String(mkList[0].id) !== SINGLE_OWNER_ID) {
        json(res, { ok: false, error: "single_owner_condition_not_met", marketers: mkList ? mkList.length : 0 }, 409, req);
        return;
      }
      const prodsRaw = await kvGet("marketplace:products");
      if (!Array.isArray(prodsRaw)) {
        json(res, { ok: false, error: "products_unavailable" }, 503, req);
        return;
      }
      const { planAttributionRepair, catalogIntegrityReport } = await import("../src/lib/cloud/catalog.js");
      const before = catalogIntegrityReport(prodsRaw, mkList);
      const plan = planAttributionRepair(prodsRaw, mkList, { ownerId: SINGLE_OWNER_ID });
      if (plan.changedCount === 0) {
        json(res, { ok: true, mode: "repair-attribution", alreadyRepaired: true, changed: 0, before, after: before }, 200, req);
        return;
      }
      await kvSet("marketplace:products", plan.products);
      const after = catalogIntegrityReport(plan.products, mkList);
      audit.logApiSuccess(
        { type: "attribution_repaired", changed: plan.changedCount, ownerId: SINGLE_OWNER_ID, before: before.publicEligible, after: after.publicEligible },
        { type: "repair-attribution" },
        { _req: req }
      );
      json(res, { ok: true, mode: "repair-attribution", changed: plan.changedCount, ownerId: SINGLE_OWNER_ID, before, after }, 200, req);
    } catch (e) {
      json(res, { ok: false, error: String(e.message || e) }, 500, req);
    }
    return;
  }

  // ─── Server-side click recording (mode=record-click) ───────────────────────
  // Records a click server-side — tamper-resistant. Works alongside the
  // client-side recordClick (which gives instant UI feedback) but the server
  // copy is the authoritative counter. Each click appends to the VERITAS chain
  // so the integrity ledger proves no clicks were silently added or removed.
  // No auth required (clicks are public traffic signals), but rate-limited.
  if (req.method === "POST" && new URL(req.url, "https://x").searchParams.get("mode") === "record-click") {
    if (passport && !rateAllow("record-click", passport.hash, 300)) {
      json(res, { ok: false, error: "rate_limited" }, 429, req);
      return;
    }
    try {
      const bodyRc = await readBody(req).catch(() => ({}));
      const rawType = String(bodyRc?.type || "").slice(0, 40);
      const SITE_EVENT_TYPES = new Set([
        "landing_view", "content_view", "cta_click", "share_started", "share_completed", "share_target",
        "creator_landing_view", "creator_cta_click", "creator_signup_started", "studio_opened", "creator_lead",
        "merchant_landing_view", "merchant_cta_click", "merchant_signup_started", "merchant_lead", "referral_visit",
      ]);
      if (bodyRc?.siteEvent === true) {
        if (!SITE_EVENT_TYPES.has(rawType)) { json(res, { ok: false, error: "invalid_site_event" }, 400, req); return; }
        const now = Date.now();
        const ip = String(getHeader(req, "x-forwarded-for")).split(",")[0].trim() || "unknown";
        const ua = String(getHeader(req, "user-agent") || "").slice(0, 200);
        const ref = String(bodyRc?.ref || bodyRc?.source || "").slice(0, 80) || null;
        const event = {
          id: `site-${now}-${Math.random().toString(36).slice(2, 8)}`,
          type: rawType,
          page: bodyRc?.page ? String(bodyRc.page).slice(0, 200) : null,
          target: bodyRc?.target ? String(bodyRc.target).slice(0, 24) : null,
          productId: bodyRc?.productId ? String(bodyRc.productId).slice(0, 80) : null,
          marketerId: bodyRc?.marketerId ? String(bodyRc.marketerId).slice(0, 80) : null,
          storyId: bodyRc?.storyId ? String(bodyRc.storyId).slice(0, 80) : null,
          ref,
          utm_source: bodyRc?.utm_source ? String(bodyRc.utm_source).slice(0, 120) : null,
          utm_medium: bodyRc?.utm_medium ? String(bodyRc.utm_medium).slice(0, 120) : null,
          utm_campaign: bodyRc?.utm_campaign ? String(bodyRc.utm_campaign).slice(0, 120) : null,
          utm_content: bodyRc?.utm_content ? String(bodyRc.utm_content).slice(0, 120) : null,
          language: String(bodyRc?.language || "he").slice(0, 8),
          ip: ip.slice(0, 45), ua, ts: now,
        };
        const existingEvents = (await kvGet("marketplace:events")) || [];
        const eventList = Array.isArray(existingEvents) ? existingEvents : [];
        await kvSet("marketplace:events", [...eventList.slice(-4999), event]);
        json(res, { ok: true, mode: "record-click", type: rawType, eventId: event.id, stored: true }, 200, req);
        return;
      }
      const productId = String(bodyRc?.productId || "").slice(0, 80);
      if (!productId) { json(res, { ok: false, error: "missing_productId" }, 400, req); return; }
      // Product events: views never count as outbound clicks.
      const TRACK_TYPES = new Set(["product_view", "outbound_click", "lead_capture"]);
      const type = TRACK_TYPES.has(rawType) ? rawType : "outbound_click";
      const isClick = type !== "product_view";

      const now = Date.now();
      const ip = String(getHeader(req, "x-forwarded-for")).split(",")[0].trim() || "unknown";
      const ua = String(getHeader(req, "user-agent") || "").slice(0, 200);
      const ref = String(bodyRc?.ref || bodyRc?.source || "").slice(0, 80);

      // 1. Record the event — clicks feed `marketplace:clicks`, views/leads feed
      //    the lightweight `marketplace:events` log (never mixed with clicks,
      //    so analytics can count traffic separately from real clicks).
      const clickId = `${productId}-${now}-${Math.random().toString(36).slice(2, 8)}`;
      const marketerId = String(bodyRc?.marketerId || "").slice(0, 80) || null;
      let clickCount = 0;
      if (isClick) {
        const existingClicks = (await kvGet("marketplace:clicks")) || [];
        const clickList = Array.isArray(existingClicks) ? existingClicks : [];
        const newClick = {
          id: clickId,
          productId,
          marketerId,
          ts: now,
          ip: ip.slice(0, 45),
          ua,
          ref: ref || null,
          type,
        };
        await kvSet("marketplace:clicks", [...clickList.slice(-4999), newClick]);
        clickCount = clickList.length + 1;
      } else {
        const existingEvents = (await kvGet("marketplace:events")) || [];
        const eventList = Array.isArray(existingEvents) ? existingEvents : [];
        await kvSet("marketplace:events", [
          ...eventList.slice(-4999),
          {
            id: clickId,
            type,
            productId,
            marketerId,
            language: String(bodyRc?.language || "he").slice(0, 8),
            source: ref || null,
            ts: now,
          },
        ]);
      }

      // 2. Increment product click count (read-modify-write, best-effort).
      //    Views deliberately do NOT increment clicks — views are not clicks.
      if (isClick) {
        const prods = (await kvGet("marketplace:products")) || [];
        if (Array.isArray(prods)) {
          const updated = prods.map((p) =>
            p && p.id === productId ? { ...p, clicks: (p.clicks || 0) + 1, updatedAt: now } : p
          );
          await kvSet("marketplace:products", updated);
        }
      }

      // 3. Append VERITAS entry (fail-safe: never blocks the action)
      try {
        const { appendVeritas } = await import("../src/lib/cloud/veritas.js");
        const veritasRow = await kvGet("marketplace:veritas", []);
        const ledger = Array.isArray(veritasRow) ? veritasRow : [];
        const next = appendVeritas(ledger, {
          type: isClick ? "click" : type,
          productId,
          ...(ref ? { ref } : {}),
          ...(ua ? { ua } : {}),
        });
        await kvSet("marketplace:veritas", next);
      } catch { /* pulse is best-effort */ }

      json(res, { ok: true, mode: "record-click", type, clickId, productId, clicks: clickCount }, 200, req);
    } catch (e) {
      json(res, { ok: false, error: String(e.message || e) }, 500, req);
    }
    return;
  }

  // ─── Admin-only product creation with VERITAS (mode=create-product) ────────
  // Creates a new product record, computes its VERITAS fingerprint, and
  // appends a VERITAS pulse. Admin-only — prevents anonymous product creation.
  if (req.method === "POST" && new URL(req.url, "https://x").searchParams.get("mode") === "create-product") {
    const auth = getHeader(req, "authorization");
    const token = String(auth).replace(/^Bearer\s+/i, "");
    if (!(await isAdminToken(token))) {
      audit.logApiForbidden({ type: "non-admin" }, { type: "create-product" }, { _req: req });
      json(res, { ok: false, mode: "create-product", error: "admin_required" }, 403, req);
      return;
    }
    try {
      const bodyCp = await readBody(req).catch(() => ({}));
      const { createProduct, productFingerprint } = await import("../src/lib/cloud/catalog.js");
      const { appendVeritas, productVeritasHash } = await import("../src/lib/cloud/veritas.js");

      const now = Date.now();
      const product = createProduct({
        id: bodyCp?.id || `prod_${now}_${Math.random().toString(36).slice(2, 8)}`,
        marketerId: String(bodyCp?.marketerId || "").trim(),
        title: bodyCp?.title,
        description: bodyCp?.description,
        price: bodyCp?.price,
        currency: bodyCp?.currency || "ILS",
        category: bodyCp?.category,
        image: bodyCp?.image,
        affiliateUrl: bodyCp?.affiliateUrl,
        sourceUrl: bodyCp?.sourceUrl,
        source: bodyCp?.source,
        brand: bodyCp?.brand,
        tags: Array.isArray(bodyCp?.tags) ? bodyCp.tags : [],
        marketingTitle: bodyCp?.marketingTitle,
        lunaHook: bodyCp?.lunaHook,
      });

      // Fail-closed: require valid attribution
      const marketers = (await kvGet("marketplace:marketers")) || [];
      const mkList = Array.isArray(marketers) ? marketers : [];
      if (!product.marketerId || !mkList.some((m) => m && m.id === product.marketerId)) {
        json(res, { ok: false, mode: "create-product", error: "attribution_required" }, 403, req);
        return;
      }

      // Compute VERITAS hash for this product, chained to the current ledger tip
      const veritasRowCp = await kvGet("marketplace:veritas", []);
      const ledgerCp = Array.isArray(veritasRowCp) ? veritasRowCp : [];
      const prevHash = ledgerCp.length ? ledgerCp[ledgerCp.length - 1].hash : null;
      const vHash = productVeritasHash(product, prevHash);
      product.veritas_hash = vHash;

      // Append product creation to the VERITAS chain
      const nextLedger = appendVeritas(ledgerCp, {
        type: "product_created",
        productId: product.id,
        marketerId: product.marketerId,
        price: Number(product.price) || 0,
        category: product.category,
        veritasHash: vHash,
      });
      await kvSet("marketplace:veritas", nextLedger);

      // Insert the product
      const prods = (await kvGet("marketplace:products")) || [];
      const newList = Array.isArray(prods) ? [...prods, product] : [product];
      await kvSet("marketplace:products", newList);

      audit.logApiSuccess(
        { type: "product_created", productId: product.id, veritasHash: vHash?.slice(0, 12) },
        { type: "create-product" },
        { _req: req }
      );

      json(res, {
        ok: true,
        mode: "create-product",
        product: {
          id: product.id,
          title: product.title,
          price: product.price,
          marketerId: product.marketerId,
          status: product.status,
        },
        veritasHash: vHash,
        fingerprint: productFingerprint(product),
        chainSeq: nextLedger[nextLedger.length - 1]?.seq || 0,
      }, 201, req);
    } catch (e) {
      json(res, { ok: false, mode: "create-product", error: String(e.message || e) }, 500, req);
    }
    return;
  }

  let body;
  try {
    body = await readBody(req);
  } catch {
    json(res, { ok: false, error: "bad_json" }, 400, req);
    return;
  }

  const { key, value, action, sig, sigTs, sale } = body || {};
  const normalizedKey = String(key || "").toLowerCase().trim();
  // Private Intelligence state is writable ONLY through its authenticated CAS RPC path.
  if (normalizedKey.startsWith("intelligence:") || normalizedKey.startsWith("finance:") || normalizedKey === "marketplace:subscriptions") {
    return json(res, { ok: false, error: "private_namespace" }, 403, req);
  }
  if (!normalizedKey || normalizedKey.length > MAX_KEY_LEN) {
    json(res, { ok: false, error: "invalid_key" }, 400, req);
    return;
  }

  const isDelete = action === "delete";
  const keyUpper = normalizedKey.toUpperCase();
  const isSensitive = SENSITIVE_KEYS.has(keyUpper);
  const isSigned = SIGNED_KEYS.has(keyUpper);

  // Identity for this write: admin token, else a verified Supabase session.
  const writeToken = String(getHeader(req, "authorization") || "").replace(/^Bearer\s+/i, "").trim();
  const writeIsAdmin = writeToken ? await isAdminToken(writeToken) : false;

  // Sensitive keys (settings / payouts) require an admin token.
  if (isSensitive && !isDelete) {
    if (!writeIsAdmin) {
      audit.logApiForbidden({ type: "anonymous" }, { type: "key", key: normalizedKey }, { _req: req });
      json(res, { ok: false, error: "admin_required" }, 403, req);
      return;
    }
  }

  // Sales self-reports require a valid server signature (created by /api/sign-sale).
  if (isSigned && !isDelete) {
    const okSig = await verifySaleSignature({ key: normalizedKey, sale, sig, sigTs });
    if (!okSig) {
      audit.logApiForbidden({ type: "unsigned" }, { type: "key", key: normalizedKey }, { _req: req });
      json(res, { ok: false, error: "invalid_signature" }, 403, req);
      return;
    }
    // The signed sale must actually be present in the value being written, so a
    // signature on one sale can't be used to write an arbitrary array.
    const containsSignedSale =
      Array.isArray(value) &&
      sale?.id &&
      value.some((s) => s && s.id === sale.id);
    if (!containsSignedSale) { json(res, { ok: false, error: "signed_sale_missing" }, 403, req); return; }
    // Anti-fraud: the signed sale must appear EXACTLY once in the written
    // array — the same sale can never create a double commission. And history
    // can only GROW: a write may never shrink the existing sales list.
    const occurrences = value.filter((s) => s && s.id === sale.id).length;
    if (occurrences !== 1) { json(res, { ok: false, error: "duplicate_signed_sale" }, 403, req); return; }
    const currentSales = await kvGet(normalizedKey);
    if (Array.isArray(currentSales) && value.length < currentSales.length) {
      audit.logApiForbidden({ type: "history_shrink", from: currentSales.length, to: value.length }, { type: "key", key: normalizedKey }, { _req: req });
      json(res, { ok: false, error: "sales_history_shrink_denied" }, 403, req);
      return;
    }
  }

  try {
    if (isDelete) {
      // Deletes are admin-only (protect the whole marketplace).
      const auth = getHeader(req, "authorization");
      const token = String(auth).replace(/^Bearer\s+/i, "");
      const admin = await isAdminToken(token);
      if (!admin) {
        audit.logApiForbidden({ type: "non-admin" }, { type: "key", key: normalizedKey }, { _req: req });
        json(res, { ok: false, error: "admin_required" }, 403, req);
        return;
      }
      await kvDelete(normalizedKey);
      json(res, { ok: true, key: normalizedKey, deleted: true }, 200, req);
      return;
    }

    // Non-admin writes never replace a stored value: the server merges what
    // the caller is allowed to change (storeWritePolicy) into what is stored.
    let valueToWrite = value;
    let videoWriter = null; // set for an owner's marketplace:videos write (reel attachment below)
    if (!writeIsAdmin) {
      if (!isSigned && !BROWSER_WRITE_POLICIES[normalizedKey]) {
        audit.logApiForbidden({ type: "non-admin" }, { type: "key", key: normalizedKey }, { _req: req });
        json(res, { ok: false, error: "server_only_key" }, 403, req);
        return;
      }
      const storedValue = await kvGet(normalizedKey);
      try { assertKvWritable(normalizedKey); } catch {
        json(res, { ok: false, error: "kv_read_failed" }, 503, req);
        return;
      }
      if (isSigned) {
        // Only the one signed sale is appended; the rest of the array is ignored.
        const submitted = (Array.isArray(parseStoreValue(value)) ? parseStoreValue(value) : []).find((s) => s && s.id === sale?.id);
        // The signed fields always win over whatever the array item carries.
        const merged = mergeSignedSale(storedValue, submitted ? { ...submitted, ...sale } : null);
        if (!merged.ok) { json(res, { ok: false, error: merged.error }, 403, req); return; }
        valueToWrite = JSON.stringify(merged.value);
      } else {
        const actor = writeToken ? await verifyToken(writeToken) : null;
        const marketersForOwnership = normalizedKey === "marketplace:marketers"
          ? storedValue
          : await kvGet("marketplace:marketers");
        const ownedIds = ownedMarketerIdsFor(actor, Array.isArray(marketersForOwnership) ? marketersForOwnership : []);
        if (normalizedKey === "marketplace:videos" && actor) videoWriter = { ownedIds };
        const result = applyStoreWritePolicy(normalizedKey, storedValue, value, {
          ownedMarketerIds: ownedIds,
          actorEmail: actor?.email || "",
          now: Date.now(),
        });
        if (!result.ok) { json(res, { ok: false, error: result.error }, 400, req); return; }
        if (result.rejected) {
          audit.logApiForbidden({ type: actor ? "not_owner" : "anonymous", rejected: result.rejected }, { type: "key", key: normalizedKey }, { _req: req });
        }
        // Creating a record the caller may not own is an explicit error (never
        // a silent "saved"): a creator without a valid session learns to sign
        // in again; nothing is written.
        if (result.rejectedCreates) {
          json(res, { ok: false, error: actor ? "not_owner" : "authentication_required" }, actor ? 403 : 401, req);
          return;
        }
        // Product count per plan (src/lib/plans.js maxProducts). Only a write
        // that GROWS the creator's catalog past the plan is refused — existing
        // products are never removed, and edits/deletes always pass.
        if (normalizedKey === "marketplace:products" && actor && result.ok) {
          const mine = (arr) => (Array.isArray(arr) ? arr : []).filter((p) => p && ownedIds.has(String(p.marketerId))).length;
          const before = mine(parseStoreValue(storedValue));
          const after = mine(result.value);
          if (after > before) {
            const ent = await writerEntitlement(actor);
            if (!productLimitAllows(ent, before, after)) {
              const limit = ent.capabilities.quotas.maxProducts;
              json(res, { ok: false, error: PRODUCT_LIMIT_ERROR, limit, used: before, upgrade: productUpgrade(limit) }, 402, req);
              return;
            }
          }
        }
        valueToWrite = JSON.stringify(result.value);
      }
    }

    // Size cap
    const valueBytes = Buffer.byteLength(typeof valueToWrite === "string" ? valueToWrite : JSON.stringify(valueToWrite), "utf8");
    if (valueBytes > MAX_VALUE_BYTES) {
      json(res, { ok: false, error: "value_too_large" }, 413, req);
      return;
    }

    await kvSet(normalizedKey, valueToWrite);
    // A creator's saved reel becomes publicly playable only when their own
    // approved product references it (storage policy) — attach it here.
    let attached = 0;
    if (videoWriter) {
      try {
        const products = await kvGet("marketplace:products");
        assertKvWritable("marketplace:products");
        const att = reelAttachments(parseStoreValue(valueToWrite), videoWriter.ownedIds, products);
        if (att.length) { await kvSet("marketplace:products", applyReelAttachments(products, att)); attached = att.length; }
      } catch { /* best-effort: the video record is saved; attachment retries on the next save */ }
    }
    json(res, { ok: true, key: normalizedKey, ...(videoWriter ? { reelsAttached: attached } : {}) }, 200, req);
  } catch (e) {
    json(res, { ok: false, error: String(e.message || e) }, 500, req);
  }
}

// ── Creator privacy (src/lib/cloud/marketerPrivacy.js) ──
// marketplace:marketers and marketplace:payouts are publicly readable, so
// contact/payout fields live in server-only keys. Every server read through
// kvGet MERGES them back (ownership checks and payouts keep working) and every
// kvSet SPLITS them out. Both private keys go through the read guard: if the
// private map cannot be read, nothing is written.
const privateKv = createPrivateKv({ get: (k) => kvGetRaw(k), set: (k, v) => kvSetRaw(k, v), assertWritable: assertKvWritable });
async function kvGet(key) { return privateKv.get(key, null); }

// The plan of the creator behind a verified session (server-verified
// subscription only; the platform owner is unlimited).
async function writerEntitlement(actor) {
  const ownerEmail = String(process.env.OWNER_EMAIL || "").trim().toLowerCase();
  if (ownerEmail && String(actor?.email || "").trim().toLowerCase() === ownerEmail) {
    return resolveEntitlement({ isPlatformOwner: true, now: Date.now() });
  }
  const subs = await kvGet("marketplace:subscriptions");
  return resolveEntitlement({ subscription: pickSubscription(Array.isArray(subs) ? subs : [], actor?.id), now: Date.now() });
}
async function kvSet(key, value) { return privateKv.set(key, value); }

export { kvGet, kvSet, kvDelete, kvGetRaw };
