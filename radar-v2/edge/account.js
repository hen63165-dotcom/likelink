// 👤 Accounts and billing for Radar V2 (the owner, 29.11: a passkey instead of a password or an e-mail,
// PayPal only, prices in shekels, one-click cancel, export and delete my data). An account is a random
// id, its goal and its passkeys — no e-mail, name, phone or IP. Signing up needs the current V2 terms
// accepted; the acceptance (version + time) is stored with the account. A paid tier opens only on
// PayPal's own word: a webhook PayPal itself verifies, then the subscription read back from PayPal.
import { loginOptions, registrationOptions, verifyAssertion, verifyRegistration } from "./webauthn.js";
import { cookieOf, makeSession, readSession, setCookie } from "./session.js";
import { businessSeats, crowdingFor, permute, refOf } from "./seats.js";
import { CREDIT, claimGold, goldHolds, holdFor } from "./gold.js";
import { CURRENCY, FIRST_CYCLE_CAP, V2_PLANS, cancelTerms, client as paypal, eventEffect, paypalEnv, readSubscription, tierOf } from "./paypal.js";
import { SITE, bodyJson, bodyText, config, db, env, fail, openText, out, patch, post, sameSite, sessionMac, sha256hex, watermarkMac } from "./io.js";
import { alert, newChallenge, takeChallenge } from "./owner.js";

export const V2_TERMS_VERSION = "v2-2026-11-30a";
const GOALS = ["store", "affiliate", "creator"];
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

// Which post and channel brought this visitor (the feed's first-party cookie, set on a person's click only).
export function sourceOf(req) {
  for (const part of String(req.headers.get("cookie") || "").split(/;\s*/)) {
    const m = /^ll2_src=([a-z0-9-]{6,64})\.(web|telegram|bluesky|mastodon|threads|youtube|rss|webhook|instagram|tiktok|facebook|whatsapp)$/.exec(part);
    if (m) return { post: m[1], channel: m[2] };
  }
  return null;
}
const step = (postId, channel, stage, amount = null) => db("rpc/v2_feed_step", { method: "POST", body: JSON.stringify({ p_id: postId, p_channel: channel, p_stage: stage, p_amount: amount }) }).catch(() => {});

const pp = () => paypal({ env: paypalEnv(env("PAYPAL_ENV")), id: env("PAYPAL_CLIENT_ID"), secret: env("PAYPAL_CLIENT_SECRET") });
export async function billingNow() {
  const b = (await config("billing")) || {};
  const e = paypalEnv(env("PAYPAL_ENV"));
  const ready = Boolean(b[e]?.webhook && Object.keys(V2_PLANS).every((k) => b[e]?.plans?.[k]));
  return { on: b.on === true && ready, env: e, plans: b[e]?.plans || {}, webhook: b[e]?.webhook || null };
}

async function signedIn(req) {
  const s = await readSession(cookieOf(req, "user"), "user", sessionMac);
  if (!s || !UUID.test(String(s.account || ""))) return null;
  const [a] = (await db(`v2_accounts?id=eq.${s.account}&select=id,goal,tier,locale,terms_version,terms_at,session_epoch,created_at,last_seen_at,blocked_at`)) || [];
  if (!a || a.session_epoch !== s.epoch || a.blocked_at) return null;
  if (Date.now() - Date.parse(a.last_seen_at) > 3_600_000) await patch(`v2_accounts?id=eq.${a.id}`, { last_seen_at: new Date().toISOString() }).catch(() => {});
  return a;
}
const withSession = async (a, body, status = 200) => out(body, status, { "set-cookie": setCookie("user", await makeSession("user", { account: a.id, epoch: a.session_epoch }, sessionMac)) });

/** Writes the account's subscription from PayPal's own record and recomputes its tier. */
async function syncFromPayPal(subId, billing) {
  const live = readSubscription(await pp().get(subId), billing.plans);
  const [row] = (await db(`v2_subscriptions?provider=eq.paypal&provider_ref=eq.${encodeURIComponent(subId)}&select=id,account_id,tier,status,period_end,created_at`)) || [];
  // The person deleted their data: a subscription PayPal still runs for it is stopped, never revived.
  if (row && !row.account_id) {
    if (["ACTIVE", "SUSPENDED"].includes(live.status)) await pp().cancel(subId);
    await patch(`v2_subscriptions?id=eq.${row.id}`, { status: "CANCELLED", checked_at: new Date().toISOString(), updated_at: new Date().toISOString() });
    return { account: null, live, status: "CANCELLED" };
  }
  const account = row?.account_id || live.account;
  if (!account || !live.key) return { account: null, live };
  let status = live.status || row?.status || "PENDING";
  let periodEnd = row?.period_end || null;
  if (status === "ACTIVE") periodEnd = live.nextBillingAt || periodEnd;
  if (status === "CANCELLED" && row?.status !== "CANCELLED") periodEnd = cancelTerms({ planKey: live.key, startedAt: live.startedAt, nextBillingAt: live.nextBillingAt }).accessUntil;
  const rec = { account_id: account, tier: live.tier, provider: "paypal", provider_ref: subId, env: billing.env, status, period_end: periodEnd, checked_at: new Date().toISOString(), updated_at: new Date().toISOString() };
  if (row) await patch(`v2_subscriptions?id=eq.${row.id}`, rec);
  else {
    const [acc] = (await db(`v2_accounts?id=eq.${account}&select=id`)) || [];
    if (!acc) return { account: null, live };
    await post("v2_subscriptions", rec);
  }
  await setTier(account);
  return { account, live, status };
}
async function setTier(account) {
  const subs = (await db(`v2_subscriptions?account_id=eq.${account}&select=tier,status,period_end`)) || [];
  await patch(`v2_accounts?id=eq.${account}`, { tier: tierOf(subs) });
}

function publicAccount(a, subs, billing, seatsLeft) {
  return {
    account: { id: a.id.slice(0, 8), goal: a.goal, tier: a.tier, locale: a.locale, termsVersion: a.terms_version, termsCurrent: a.terms_version === V2_TERMS_VERSION, since: a.created_at },
    subscriptions: subs.map((s) => ({ tier: s.tier, status: s.status, until: s.period_end, env: s.env })),
    billing: { on: billing.on, currency: CURRENCY, plans: Object.fromEntries(Object.entries(V2_PLANS).map(([k, p]) => [k, { tier: p.tier, months: p.months, price: p.price }])), firstCycleCap: FIRST_CYCLE_CAP, seatsLeft },
  };
}
async function seatsLeft(billing) {
  const since = new Date(Date.now() - 86_400_000).toISOString();
  const rows = (await db(`v2_subscriptions?env=eq.${billing.env}&or=(status.eq.ACTIVE,and(status.eq.PENDING,created_at.gt.${encodeURIComponent(since)}))&select=id&limit=${FIRST_CYCLE_CAP + 1}`)) || [];
  return Math.max(0, FIRST_CYCLE_CAP - rows.length);
}

// The Business daily file as CSV: one row per item (growth) or phrase (arrival). A cell that a spreadsheet could
// read as a formula (=, +, -, @, tab, return) is prefixed with an apostrophe; every cell is quoted.
const CSV_HEAD = ["sealed_day", "kind", "horizon_days", "contender", "due_day", "rank", "item_id", "item_url", "phrase", "base", "ref"];
export function csvCell(v) {
  let t = v == null ? "" : String(v);
  if (/^[=+\-@\t\r]/.test(t)) t = `'${t}`;
  return `"${t.replace(/"/g, '""')}"`;
}
export function picksCsv(picks = []) {
  const rows = [CSV_HEAD];
  for (const p of picks) {
    const base = p.base == null ? "" : typeof p.base === "object" ? JSON.stringify(p.base) : p.base;
    if (p.capped) continue; // held for the accounts that already hold it (crowding guard): never in a file
    if (Array.isArray(p.items) && p.items.length) for (const it of p.items) rows.push([p.d, p.kind, p.h, p.contender, p.due, p.rank, it.id, it.url, "", base, p.ref || ""]);
    else rows.push([p.d, p.kind, p.h, p.contender, p.due, p.rank, "", "", p.phrase || "", base, p.ref || ""]);
  }
  return String.fromCharCode(0xfeff) + rows.map((r) => r.map(csvCell).join(",")).join("\r\n") + "\r\n";
}

export async function accountRoute(req, path, ctx) {
  const route = "account";

  // PayPal's webhook: nothing is written before PayPal itself confirms the signature over this exact body.
  if (path === "/api/v2/paypal/webhook" && req.method === "POST") {
    const raw = await bodyText(req, 65_536);
    if (raw == null) return fail("webhook", "bad_request", 400);
    const billing = await billingNow();
    let evt;
    try { evt = JSON.parse(raw); } catch { return fail("webhook", "bad_request", 400); }
    let verified = false;
    try { verified = Boolean(billing.webhook) && (await pp().verify(req.headers, raw, billing.webhook)); } catch { verified = false; }
    if (!verified) {
      await post("v2_security_audits", { check_name: "paypal_webhook", ok: false, detail: { reason: billing.webhook ? "signature_not_verified" : "no_webhook_configured" }, action: null }).catch(() => {});
      return fail("webhook", "unauthorized", 401);
    }
    if (!/^WH-[A-Z0-9-]{6,80}$/.test(String(evt.id || ""))) return fail("webhook", "bad_request", 400);
    const fx = eventEffect(evt);
    let sync = { account: null, live: {} };
    if (fx.sub) { try { sync = await syncFromPayPal(fx.sub, billing); } catch { return fail("webhook", "unavailable", 503); } }
    if (fx.state === "PAYMENT_FAILED" && sync.account && sync.status !== "CANCELLED") {
      await patch(`v2_subscriptions?provider=eq.paypal&provider_ref=eq.${encodeURIComponent(fx.sub)}`, { status: "PAYMENT_FAILED", updated_at: new Date().toISOString() });
      await setTier(sync.account);
    }
    const [fresh] = (await db("v2_payment_events?on_conflict=event_id", { method: "POST", body: JSON.stringify({ event_id: evt.id, type: String(evt.event_type || "").slice(0, 60), resource_id: fx.sub, account_id: sync.account, tier: sync.live?.tier || null, amount: fx.amount, currency: fx.currency, env: billing.env, verified: true }), headers: { prefer: "resolution=ignore-duplicates,return=representation" } })) || [];
    if (fresh) {
      if (evt.event_type === "PAYMENT.SALE.COMPLETED") {
        await alert("payment", sync.live?.tier);
        // The paid step of the funnel: credited to the post and channel that brought the account, in shekels only.
        if (sync.account && fx.currency === CURRENCY && fx.amount > 0) {
          const [acc] = (await db(`v2_accounts?id=eq.${sync.account}&select=src_post,src_channel`)) || [];
          if (acc?.src_post) await step(acc.src_post, acc.src_channel || "web", "paid", fx.amount);
        }
      }
      else if (evt.event_type === "BILLING.SUBSCRIPTION.CANCELLED") await alert("cancel");
      else if (fx.state === "PAYMENT_FAILED") await alert("failed");
    }
    return out({ ok: true });
  }

  // The dealer's details, shown before payment once the owner saved them and chose to show them.
  if (path === "/api/v2/business" && req.method === "GET") {
    const b = await config("business");
    if (!b?.sealed || b.show !== true) return out({ set: false });
    let d = {};
    try { d = JSON.parse(await openText(b.sealed)); } catch { return out({ set: false }); }
    return out({ set: true, name: d.name || null, dealerId: d.dealerId || null, address: d.address || null, contact: d.contact || null });
  }

  // The plans in shekels and whether checkout is open, for the home page (the seats left stay on /api/v2/me).
  if (path === "/api/v2/plans" && req.method === "GET") {
    const billing = await billingNow();
    let seats = null;
    try { const v = await businessSeats(billing); seats = { cap: v.cap, left: v.left }; } catch { seats = null; }
    // The monthly credit's line, once the owner set it in the command room (a commercial term she chose, never a model's).
    let credit = null;
    try { const c = (await config("credit")) || {}; credit = Number.isInteger(c.line) ? { line: c.line, minClosed: CREDIT.minClosed } : null; } catch { credit = null; }
    return out({ on: Boolean(billing.on), currency: CURRENCY, plans: Object.fromEntries(Object.entries(V2_PLANS).map(([k, p]) => [k, { tier: p.tier, months: p.months, price: p.price }])), firstCycleCap: FIRST_CYCLE_CAP, businessSeats: seats, credit });
  }

  if (!/^\/api\/v2\/(auth|me|billing)(\/|$)/.test(path)) return null;
  if (!(await ctx.enabled("accounts"))) return fail(route, "paused", 503);
  if (req.method === "POST" && !sameSite(req)) return fail(route, "not_found", 404);
  if (!ctx.authLim.take(ctx.who).ok) return fail(route, "slow_down", 429);

  // Sign-up: the terms first, then a passkey made on this device; no password and no e-mail.
  if (path === "/api/v2/auth/register/options" && req.method === "POST") {
    const b = await bodyJson(req, 1024);
    if (b?.terms !== true || b.termsVersion !== V2_TERMS_VERSION) return fail(route, "terms_required", 428);
    const c = await newChallenge("user_register");
    return out({ challengeId: c.id, publicKey: registrationOptions({ challenge: c.challenge, userId: crypto.randomUUID().replace(/-/g, ""), userName: "LikeLink Radar" }) });
  }
  if (path === "/api/v2/auth/register/verify" && req.method === "POST") {
    const b = await bodyJson(req, 8192);
    if (b?.terms !== true || b.termsVersion !== V2_TERMS_VERSION) return fail(route, "terms_required", 428);
    const challenge = await takeChallenge(b.challengeId, ["user_register"]);
    if (!challenge) return fail(route, "challenge_expired", 400);
    let k;
    try { k = await verifyRegistration(b.credential && typeof b.credential === "object" ? b.credential : {}, { challenge }); } catch { return fail(route, "passkey_refused", 400); }
    const src = sourceOf(req);
    const [a] = (await post("v2_accounts", { goal: GOALS.includes(b.goal) ? b.goal : null, locale: b.locale === "en" ? "en" : "he", terms_version: V2_TERMS_VERSION, terms_at: new Date().toISOString(), ...(src ? { src_post: src.post, src_channel: src.channel } : {}) }, "return=representation")) || [];
    if (!a) return fail(route, "unavailable", 503);
    try { await post("v2_passkeys", { credential_id: k.credentialId, account_id: a.id, owner: false, alg: k.alg, jwk: k.jwk, sign_count: k.signCount, synced: k.synced }); } catch {
      await db(`v2_accounts?id=eq.${a.id}`, { method: "DELETE" }).catch(() => {});
      return fail(route, "passkey_refused", 400);
    }
    if (src) await step(src.post, src.channel, "signup");
    return withSession(a, { ok: true });
  }
  if (path === "/api/v2/auth/login/options" && req.method === "POST") {
    const c = await newChallenge("user_login");
    return out({ challengeId: c.id, publicKey: loginOptions({ challenge: c.challenge }) });
  }
  if (path === "/api/v2/auth/login/verify" && req.method === "POST") {
    const b = await bodyJson(req, 8192);
    const challenge = await takeChallenge(b?.challengeId, ["user_login"]);
    if (!challenge) return fail(route, "challenge_expired", 400);
    const c = b.credential && typeof b.credential === "object" ? b.credential : {};
    const [key] = /^[A-Za-z0-9_-]{16,1400}$/.test(String(c.id || "")) ? (await db(`v2_passkeys?credential_id=eq.${c.id}&owner=is.false&select=credential_id,account_id,alg,jwk,sign_count`)) || [] : [];
    if (!key) return fail(route, "passkey_refused", 400);
    let r;
    try { r = await verifyAssertion(c, { alg: key.alg, jwk: key.jwk, signCount: Number(key.sign_count) || 0 }, { challenge }); } catch { return fail(route, "passkey_refused", 400); }
    await patch(`v2_passkeys?credential_id=eq.${encodeURIComponent(key.credential_id)}`, { sign_count: r.signCount, last_used_at: new Date().toISOString() });
    const [a] = (await patch(`v2_accounts?id=eq.${key.account_id}`, { last_seen_at: new Date().toISOString() }, "return=representation")) || [];
    if (!a) return fail(route, "passkey_refused", 400);
    return withSession(a, { ok: true });
  }

  const a = await signedIn(req);
  if (path === "/api/v2/auth/logout" && req.method === "POST") return out({ ok: true }, 200, { "set-cookie": setCookie("user", "", { clear: true }) });
  if (!a) return fail(route, "sign_in_required", 401);

  if (path === "/api/v2/auth/logout-all" && req.method === "POST") {
    await patch(`v2_accounts?id=eq.${a.id}`, { session_epoch: a.session_epoch + 1 });
    return out({ ok: true }, 200, { "set-cookie": setCookie("user", "", { clear: true }) });
  }
  const billing = await billingNow();
  const subsOf = async () => (await db(`v2_subscriptions?account_id=eq.${a.id}&select=provider_ref,tier,status,period_end,env,created_at,checked_at&order=created_at.desc`)) || [];

  if (path === "/api/v2/me" && req.method === "GET") {
    let subs = await subsOf();
    // Back from PayPal: a pending subscription is read from PayPal itself (at most once a minute).
    const pending = subs.find((s) => s.status === "PENDING" && s.env === billing.env && (!s.checked_at || Date.now() - Date.parse(s.checked_at) > 60_000));
    if (pending && env("PAYPAL_CLIENT_ID")) { try { await syncFromPayPal(pending.provider_ref, billing); subs = await subsOf(); } catch { /* PayPal unreachable: the record waits for the webhook */ } }
    const [fresh] = (await db(`v2_accounts?id=eq.${a.id}&select=id,goal,tier,locale,terms_version,terms_at,session_epoch,created_at,last_seen_at`)) || [a];
    return withSession(fresh, publicAccount(fresh, subs, billing, await seatsLeft(billing)));
  }
  // The paid plans' content: the day's sealed V2 forecasts before their public reveal (Pro: V2's own
  // picks; Business: every contender of the sheet, also as a file). Free sees how many are sealed.
  if (path === "/api/v2/me/picks" && req.method === "GET") {
    const today = new Date().toISOString().slice(0, 10);
    const rows = (await db(`v2_predictions?due=gte.${today}&select=id,d,kind,h,contender,canonical_id,claim,due&order=d.desc,kind.asc,h.asc&limit=2000`)) || [];
    const own = rows.filter((r) => r.contender === "v2");
    if (a.tier === "free") return out({ tier: "free", open: own.length, picks: [] });
    // The gold envelope's one holder: a product another account holds is hidden from this list and its file, in
    // every row that names it (V2's own, the ranking, chance, the twin), until the hold ends.
    let holds = [];
    try { holds = await goldHolds(today); } catch { holds = []; }
    const hiddenByHold = rows.filter((r) => holdFor(r, a.id, holds)?.hidden).length;
    const show = (a.tier === "business" ? rows : own).filter((r) => !holdFor(r, a.id, holds)?.hidden);
    // Crowding guard: a pick opened by the cap's number of accounts is held for those who have it.
    let held = new Set();
    try { held = await crowdingFor(a.id, show.map((r) => r.id)); } catch { held = new Set(); }
    const KIND = { g: "growth", a: "arrival", t: "trap" };
    // Canary watermark: the rows' order and each basket's order follow this account (values never change).
    const ordered = await permute(show, (r) => r.id, watermarkMac, a.id, today);
    const picks = await Promise.all(ordered.map(async (r) => (held.has(r.id)
      ? { d: r.d, kind: KIND[r.kind] || "growth", h: r.h, contender: r.contender, due: r.due, capped: true }
      : {
        d: r.d, kind: KIND[r.kind] || "growth", h: r.h, contender: r.contender, due: r.due, rank: r.claim?.rank ?? null, ref: await refOf(watermarkMac, a.id, r.id),
        ...(r.claim?.gold === true ? { gold: holdFor(r, a.id, holds)?.mine ? { mine: true, until: holdFor(r, a.id, holds).until } : { mine: false } } : {}),
        ...(r.kind === "a" ? { phrase: r.claim?.phrase || "", base: r.claim?.base || null } : { items: (await permute((r.claim?.basket || []).slice(0, 50), (id) => id, watermarkMac, a.id, `${today}|${r.id}`)).map((id) => ({ id, url: `https://www.aliexpress.com/item/${encodeURIComponent(id)}.html` })), base: r.claim?.base ?? null }),
      })));
    const q = new URL(req.url).searchParams;
    if (a.tier === "business" && q.get("download") === "1" && q.get("format") === "csv") {
      return new Response(picksCsv(picks), { status: 200, headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": `attachment; filename="likelink-radar-v2-sealed-${today}.csv"`, "cache-control": "no-store", "x-content-type-options": "nosniff", "x-robots-tag": "noindex", "referrer-policy": "no-referrer" } });
    }
    return out({ tier: a.tier, open: own.length, capped: held.size, held: hiddenByHold, picks }, 200, a.tier === "business" && q.get("download") === "1" ? { "content-disposition": `attachment; filename="likelink-radar-v2-sealed-${today}.json"` } : {});
  }
  // The gold envelope, held alone by one Business account (same-site only, as every POST here; one holder ever).
  if (path === "/api/v2/me/gold" && req.method === "POST") {
    if (a.terms_version !== V2_TERMS_VERSION) return fail("gold", "terms_required", 428);
    const r = await claimGold(a, new Date().toISOString().slice(0, 10));
    if (r.code) return fail("gold", r.code, r.status);
    return withSession(a, { ok: true, d: r.d, until: r.until, opens: r.opens, already: r.already === true });
  }
  if (path === "/api/v2/me/goal" && req.method === "POST") {
    const b = await bodyJson(req, 512);
    if (!GOALS.includes(b?.goal)) return fail(route, "bad_request", 400);
    await patch(`v2_accounts?id=eq.${a.id}`, { goal: b.goal, ...(b.locale === "en" || b.locale === "he" ? { locale: b.locale } : {}) });
    return out({ ok: true });
  }
  if (path === "/api/v2/me/terms" && req.method === "POST") {
    const b = await bodyJson(req, 512);
    if (b?.terms !== true || b.termsVersion !== V2_TERMS_VERSION) return fail(route, "terms_required", 428);
    await patch(`v2_accounts?id=eq.${a.id}`, { terms_version: V2_TERMS_VERSION, terms_at: new Date().toISOString() });
    return out({ ok: true });
  }
  if (path === "/api/v2/me/export" && req.method === "GET") {
    const keys = (await db(`v2_passkeys?account_id=eq.${a.id}&select=credential_id,alg,synced,created_at,last_used_at`)) || [];
    const pays = (await db(`v2_payment_events?account_id=eq.${a.id}&select=event_id,type,tier,amount,currency,env,created_at&order=created_at.desc`)) || [];
    const body = { exported_at: new Date().toISOString(), account: { id: a.id, goal: a.goal, tier: a.tier, locale: a.locale, terms_version: a.terms_version, terms_at: a.terms_at, created_at: a.created_at, last_seen_at: a.last_seen_at }, passkeys: keys, subscriptions: await subsOf(), payments: pays };
    return out(body, 200, { "content-disposition": `attachment; filename="likelink-radar-my-data-${a.id.slice(0, 8)}.json"` });
  }

  // Cancel: PayPal first. If PayPal does not confirm, nothing changes (never a pretend "cancelled").
  async function cancelActive(why) {
    const active = (await subsOf()).filter((s) => ["ACTIVE", "SUSPENDED", "PAYMENT_FAILED", "PENDING"].includes(s.status) && s.env === billing.env);
    for (const s of active) {
      const live = readSubscription(await pp().get(s.provider_ref), billing.plans);
      if (["ACTIVE", "SUSPENDED"].includes(live.status)) await pp().cancel(s.provider_ref);
      else if (live.status === "PENDING") await pp().cancel(s.provider_ref).catch(() => {}); // never approved: nothing was charged
      const t = cancelTerms({ planKey: live.key, startedAt: live.startedAt, nextBillingAt: live.nextBillingAt });
      const accessUntil = why === "delete" ? new Date().toISOString() : t.accessUntil;
      await patch(`v2_subscriptions?provider=eq.paypal&provider_ref=eq.${encodeURIComponent(s.provider_ref)}`, { status: "CANCELLED", period_end: accessUntil, checked_at: new Date().toISOString(), updated_at: new Date().toISOString() });
      if (t.refund && live.status !== "PENDING") {
        await db("v2_refund_requests?on_conflict=id", { method: "POST", body: JSON.stringify({ id: `rr_${s.provider_ref}`.slice(0, 83), account_id: a.id, provider_ref: s.provider_ref, env: billing.env, amount: t.refund.amount, fee: t.refund.fee, currency: CURRENCY, reason: t.refund.reason }), headers: { prefer: "resolution=ignore-duplicates,return=minimal" } });
      }
    }
    await setTier(a.id);
    return active.length;
  }
  if (path === "/api/v2/billing/cancel" && req.method === "POST") {
    try { const n = await cancelActive("cancel"); return out({ ok: true, cancelled: n }); } catch { return fail(route, "paypal_unavailable", 502); }
  }
  if (path === "/api/v2/me/delete" && req.method === "POST") {
    const b = await bodyJson(req, 512);
    if (b?.confirm !== "delete") return fail(route, "bad_request", 400);
    try { await cancelActive("delete"); } catch { return fail(route, "paypal_unavailable", 502); }
    // A restore of an hourly snapshot never brings the account back: only the SHA-256 of its random id stays.
    await db("v2_deleted_accounts?on_conflict=account_hash", { method: "POST", body: JSON.stringify({ account_hash: await sha256hex(a.id) }), headers: { prefer: "resolution=ignore-duplicates,return=minimal" } });
    await db(`v2_accounts?id=eq.${a.id}`, { method: "DELETE" });
    return out({ ok: true, deleted: true }, 200, { "set-cookie": setCookie("user", "", { clear: true }) });
  }

  if (path === "/api/v2/billing/checkout" && req.method === "POST") {
    if (!(await ctx.enabled("billing"))) return fail(route, "paused", 503);
    if (!billing.on) return fail(route, "billing_off", 403);
    const b = await bodyJson(req, 512);
    const plan = V2_PLANS[b?.plan] ? b.plan : null;
    if (!plan) return fail(route, "bad_request", 400);
    if (a.terms_version !== V2_TERMS_VERSION) return fail(route, "terms_required", 428);
    const subs = await subsOf();
    if (subs.some((s) => s.env === billing.env && (s.status === "ACTIVE" || (s.status === "PENDING" && Date.now() - Date.parse(s.created_at) < 3_600_000)))) return fail(route, "already_subscribed", 409);
    if ((await seatsLeft(billing)) <= 0) return fail(route, "first_cycle_full", 409);
    if (V2_PLANS[plan].tier === "business" && (await businessSeats(billing)).left <= 0) return fail(route, "business_seats_full", 409);
    let created;
    try { created = await pp().subscribe(billing.plans[plan], a.id, { ok: `${SITE}/v2-account?paypal=ok`, cancel: `${SITE}/v2-account?paypal=cancel` }); } catch { return fail(route, "paypal_unavailable", 502); }
    const approve = (created.links || []).find((l) => l.rel === "approve")?.href || "";
    if (!/^https:\/\/www\.(sandbox\.)?paypal\.com\//.test(approve) || !/^I-[A-Z0-9]{6,40}$/.test(String(created.id || ""))) return fail(route, "paypal_unavailable", 502);
    await post("v2_subscriptions", { account_id: a.id, tier: V2_PLANS[plan].tier, provider: "paypal", provider_ref: created.id, env: billing.env, status: "PENDING", ...(b.business === true ? { purpose: "business", purpose_at: new Date().toISOString() } : {}) });
    return out({ ok: true, approve });
  }
  return fail(route, "not_found", 404);
}
