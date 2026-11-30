// 🏛️ The command room's server side (/api/v2/admin/*; the owner, 29.11): one owner, one passkey on
// her first device, no other admin ever. To everyone else every address here answers exactly what an
// address that does not exist answers (404 not_found). The first passkey is registered only with her
// own signed-in Studio session (the verified e-mail = OWNER_EMAIL, else ADMIN_EMAIL, else the first
// account); after that the database itself refuses a second owner key, and the passkey alone opens the
// room. Her session is an HttpOnly cookie on /api/v2/admin that ends 15 minutes after the last request.
// Three failed attempts block the visitor and wake her device. A reset is the machine's (cron) only.
import { RP, b64u, loginOptions, registrationOptions, verifyAssertion, verifyRegistration } from "./webauthn.js";
import { cookieOf, makeSession, readSession, setCookie } from "./session.js";
import { ALERTS, newVapid, wake } from "./webpush.js";
import { V2_PLANS, client as paypal, paypalEnv } from "./paypal.js";
import { SITE, bodyJson, config, cron, db, env, fail, openText, out, patch, post, randomId, sameSite, sealText, sessionMac, setConfig } from "./io.js";
import { backupRoom } from "./backup.js";
import { channelsRoom } from "./channels.js";
import { creativeRoom } from "./creative.js";
import { seatsRoom } from "./seats.js";
import { goldRoom } from "./gold.js";
import { billingNow } from "./account.js";

const nf = (route) => fail(route, "not_found", 404);
const CH_TTL = 5 * 60_000;
const strikes = new Map();
let lastBlockAlert = 0;

// ── alerts to her device ───────────────────────────────────────────────────────────────────────
export const PUSH_HOSTS = /^(?:fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|[a-z0-9.-]+\.push\.apple\.com|web\.push\.apple\.com|[a-z0-9.-]+\.notify\.windows\.com)$/;
export async function vapidKeys(create = false) {
  const v = await config("vapid");
  if (v?.pub && v?.sealed) return { pub: v.pub, jwk: JSON.parse(await openText(v.sealed)) };
  if (!create) return null;
  const k = await newVapid();
  await setConfig("vapid", { pub: k.pub, sealed: await sealText(JSON.stringify(k.jwk)), created: new Date().toISOString() });
  return k;
}
/** A headline kept for the device (at most 20) and every subscribed device woken. Never throws. */
export async function alert(kind, ...args) {
  const a = ALERTS[kind]?.(...args);
  if (!a) return;
  try {
    const cur = (await config("alerts")) || {};
    await setConfig("alerts", { list: [{ kind, ...a, at: new Date().toISOString() }, ...(Array.isArray(cur.list) ? cur.list : [])].slice(0, 20) });
    const vapid = await vapidKeys(false);
    if (!vapid) return;
    for (const s of (await db("v2_push_subscriptions?select=endpoint")) || []) {
      const r = await wake(s, vapid).catch(() => ({ ok: false }));
      if (r.gone) await db(`v2_push_subscriptions?endpoint=eq.${encodeURIComponent(s.endpoint)}`, { method: "DELETE" });
    }
  } catch { /* an alert never breaks the request that raised it */ }
}

// ── who is asking ──────────────────────────────────────────────────────────────────────────────
async function studioUser(req) {
  const m = /^Bearer ([A-Za-z0-9._-]{20,4096})$/.exec(req.headers.get("authorization") || "");
  if (!m || m[1] === env("AUTOPILOT_SECRET")) return { presented: false };
  try {
    const r = await fetch(`${env("SUPABASE_URL")}/auth/v1/user`, { headers: { apikey: env("SUPABASE_SERVICE_ROLE_KEY"), authorization: `Bearer ${m[1]}` } });
    return { presented: true, user: r.ok ? await r.json() : null };
  } catch { return { presented: true, user: null, error: true }; }
}
async function ownerEmail() {
  const named = (env("OWNER_EMAIL") || env("ADMIN_EMAIL")).trim().toLowerCase();
  if (named) return named;
  const r = await fetch(`${env("SUPABASE_URL")}/auth/v1/admin/users?page=1&per_page=50`, { headers: { apikey: env("SUPABASE_SERVICE_ROLE_KEY"), authorization: `Bearer ${env("SUPABASE_SERVICE_ROLE_KEY")}` } });
  const users = r.ok ? ((await r.json())?.users || []) : [];
  const first = users.filter((u) => u.email && u.email_confirmed_at).sort((a, b) => Date.parse(a.created_at) - Date.parse(b.created_at))[0];
  return first?.email?.toLowerCase() || null;
}
async function isOwnerUser(user) {
  if (!user?.email || !user.email_confirmed_at) return false;
  const owner = await ownerEmail();
  return Boolean(owner) && user.email.trim().toLowerCase() === owner;
}
async function ownerState() {
  const o = (await config("owner")) || {};
  const [key] = (await db("v2_passkeys?owner=is.true&select=credential_id,alg,jwk,sign_count")) || [];
  return { epoch: Number(o.epoch) || 0, key: key || null };
}
async function session(req) {
  const s = await readSession(cookieOf(req, "owner"), "owner", sessionMac);
  if (!s) return null;
  const st = await ownerState();
  return st.key && s.epoch === st.epoch ? { ...s, st } : null;
}
const openRoom = async (epoch, extra = {}, status = 200, body = { ok: true }) =>
  out(body, status, { "set-cookie": setCookie("owner", await makeSession("owner", { epoch }, sessionMac)), ...extra });

function strike(ctx, what) {
  const s = strikes.get(ctx.who) || { n: 0, at: Date.now() };
  if (Date.now() - s.at > 3_600_000) { s.n = 0; s.at = Date.now(); }
  s.n += 1;
  strikes.set(ctx.who, s);
  if (s.n < 3) return;
  ctx.lim.block(ctx.who);
  post("v2_security_audits", { check_name: "admin_block", ok: false, detail: { what: String(what).slice(0, 30), attempts: s.n }, action: "block_visitor" }).catch(() => {});
  if (Date.now() - lastBlockAlert > 10 * 60_000) { lastBlockAlert = Date.now(); alert("blocked", "ניסיון כניסה לחדר הפיקוד").catch(() => {}); }
}

// ── one-time challenges ────────────────────────────────────────────────────────────────────────
export async function newChallenge(kind) {
  const id = randomId(18);
  const challenge = randomId(32);
  await post("v2_challenges", { id, kind, challenge, expires_at: new Date(Date.now() + CH_TTL).toISOString() });
  return { id, challenge };
}
/** The challenge, used once: the row is switched to used only if it was unused (a replay finds none). */
export async function takeChallenge(id, kinds) {
  if (!/^[A-Za-z0-9_-]{16,64}$/.test(String(id || ""))) return null;
  const [c] = (await patch(`v2_challenges?id=eq.${id}&used=is.false&expires_at=gt.${encodeURIComponent(new Date().toISOString())}`, { used: true }, "return=representation")) || [];
  return c && kinds.includes(c.kind) ? c.challenge : null;
}
const cred = (c) => (c && typeof c === "object" ? c : {});

// ── the room's reads ───────────────────────────────────────────────────────────────────────────
const FLAG_NAMES = ["public", "go", "verify", "pulse", "ingest", "accounts", "billing"];
async function overview() {
  const ov = (await db("rpc/v2_overview", { method: "POST", body: "{}" })) || {};
  const billing = (await config("billing")) || {};
  const e = paypalEnv(env("PAYPAL_ENV"));
  return {
    ...ov,
    billing: { on: billing.on === true, env: e, ready: Boolean(billing[e]?.webhook && Object.keys(V2_PLANS).every((k) => billing[e]?.plans?.[k])), paypalKeys: Boolean(env("PAYPAL_CLIENT_ID") && env("PAYPAL_CLIENT_SECRET")) },
    flags: Object.fromEntries(((await db("v2_flags?select=name,enabled,reason")) || []).map((f) => [f.name, { enabled: f.enabled, reason: f.reason || null }])),
    push: { devices: ((await db("v2_push_subscriptions?select=endpoint")) || []).length },
    email: { resend: Boolean(env("RESEND_API_KEY")) },
  };
}

// The product, the four plans and the webhook (made once per environment, idempotent), and the
// billing switch. Used by the room's buttons and by the machine's door below.
async function setupBilling(by) {
  const e = paypalEnv(env("PAYPAL_ENV"));
  const cur = (await config("billing")) || {};
  try {
    const made = await paypal({ env: e, id: env("PAYPAL_CLIENT_ID"), secret: env("PAYPAL_CLIENT_SECRET") }).setup(cur[e] || {}, `${SITE}/api/v2/paypal/webhook`);
    await setConfig("billing", { ...cur, [e]: { ...made, at: new Date().toISOString() } });
    await post("v2_security_audits", { check_name: "billing_setup", ok: true, detail: { env: e, plans: Object.keys(made.plans || {}).length, webhook: Boolean(made.webhook), by }, action: "billing_setup" });
    return { ok: true, env: e, plans: Object.keys(made.plans || {}).length, webhook: Boolean(made.webhook) };
  } catch (err) {
    const code = /^paypal_[a-z0-9_]{2,40}$/.test(err?.message || "") ? err.message : "paypal_unavailable";
    await post("v2_security_audits", { check_name: "billing_setup", ok: false, detail: { env: e, code, by }, action: null }).catch(() => {});
    return { ok: false, env: e, code };
  }
}
async function switchBilling(on, by) {
  const cur = (await config("billing")) || {};
  const e = paypalEnv(env("PAYPAL_ENV"));
  if (on && !(cur[e]?.webhook && Object.keys(V2_PLANS).every((k) => cur[e]?.plans?.[k]))) return { ok: false, code: "billing_not_ready" };
  await setConfig("billing", { ...cur, on, switched_at: new Date().toISOString() });
  await post("v2_security_audits", { check_name: "billing_switch", ok: true, detail: { on, env: e, by }, action: `billing:${on ? "on" : "off"}` });
  return { ok: true, on, env: e };
}

export async function ownerRoute(req, path, ctx) {
  if (!path.startsWith("/api/v2/admin/") && path !== "/api/v2/push/latest") return null;
  const route = "admin";

  // The device's service worker reads the newest headline with its own random token (no cookie).
  if (path === "/api/v2/push/latest") {
    const k = new URL(req.url).searchParams.get("k") || "";
    if (!/^[A-Za-z0-9_-]{22,64}$/.test(k)) return nf("push");
    const [s] = (await db(`v2_push_subscriptions?token=eq.${k}&select=endpoint`)) || [];
    if (!s) return nf("push");
    const a = ((await config("alerts"))?.list || [])[0];
    return out(a ? { title: a.title, body: a.body, at: a.at } : { title: "LikeLink", body: "אין התראה חדשה.", at: null });
  }

  // The machine's reset of a lost key (Actions → "Radar V2 owner reset"): the key goes, every session ends.
  if (path === "/api/v2/admin/reset" && req.method === "POST") {
    if (!cron(req)) return nf(route);
    const st = await ownerState();
    await db("v2_passkeys?owner=is.true", { method: "DELETE" });
    await setConfig("owner", { epoch: st.epoch + 1, reset_at: new Date().toISOString() });
    await post("v2_security_audits", { check_name: "owner_reset", ok: true, detail: { had_key: Boolean(st.key) }, action: "owner_key_reset" });
    return out({ ok: true, hadKey: Boolean(st.key) });
  }

  // The machine's door to the paid plans (Actions → "Radar V2 sentinel" with billing=OPEN or CLOSE, on
  // main only; the owner, 29.11: "השאר את הסליקה דלוקה ופעילה כבר עכשיו לכולם"). The same setup and
  // switch as the room's buttons; to anyone without the machine secret it is a 404 like every room address.
  if (path === "/api/v2/admin/billing/open" && req.method === "POST") {
    if (!cron(req)) return nf(route);
    const b = await bodyJson(req, 256);
    if (typeof b?.on !== "boolean") return fail(route, "bad_request", 400);
    if (!b.on) return out(await switchBilling(false, "machine"));
    if (!env("PAYPAL_CLIENT_ID") || !env("PAYPAL_CLIENT_SECRET")) return fail(route, "paypal_not_connected", 409);
    const set = await setupBilling("machine");
    if (!set.ok) return out({ ok: false, env: set.env, code: set.code }, 502);
    const sw = await switchBilling(true, "machine");
    return out({ ...sw, plans: set.plans, webhook: set.webhook });
  }

  if (req.method === "POST" && !sameSite(req)) return nf(route);
  const s = await session(req);

  if (path === "/api/v2/admin/hello" && req.method === "GET") {
    if (s) return openRoom(s.epoch, {}, 200, { owner: true, session: true });
    const u = await studioUser(req);
    if (!u.presented) return nf(route);
    // A creator's own Studio session here is not an attack; it simply finds nothing.
    if (!(await isOwnerUser(u.user))) return nf(route);
    const st = await ownerState();
    return out({ owner: true, session: false, registered: Boolean(st.key) });
  }

  // The first device: her Studio session proves who she is; the database allows one owner key only.
  if (path === "/api/v2/admin/register/options" || path === "/api/v2/admin/register/verify") {
    const u = await studioUser(req);
    if (!(await isOwnerUser(u.user))) { if (u.presented && !u.error) strike(ctx, "register"); return nf(route); }
    const st = await ownerState();
    if (st.key) return fail(route, "already_registered", 409);
    if (path.endsWith("/options")) {
      const c = await newChallenge("owner_register");
      return out({ challengeId: c.id, publicKey: registrationOptions({ challenge: c.challenge, userId: randomId(16), userName: "LikeLink · חדר הפיקוד" }) });
    }
    const b = await bodyJson(req, 8192);
    const challenge = await takeChallenge(b?.challengeId, ["owner_register"]);
    if (!challenge) return fail(route, "challenge_expired", 400);
    let k;
    try { k = await verifyRegistration(cred(b.credential), { challenge }); } catch { strike(ctx, "register_bad"); return fail(route, "passkey_refused", 400); }
    await post("v2_passkeys", { credential_id: k.credentialId, owner: true, alg: k.alg, jwk: k.jwk, sign_count: k.signCount, synced: k.synced });
    await post("v2_security_audits", { check_name: "owner_key_registered", ok: true, detail: { alg: k.alg, synced: k.synced }, action: "owner_key_registered" });
    return openRoom(st.epoch);
  }

  // Login options with her Studio session (a challenge for her one key); without it the page uses the
  // public sign-in challenge (/api/v2/auth/login/options), and the browser offers her own passkey.
  if (path === "/api/v2/admin/login/options" && req.method === "POST") {
    const u = await studioUser(req);
    if (!(await isOwnerUser(u.user))) { if (u.presented && !u.error) strike(ctx, "login_options"); return nf(route); }
    const st = await ownerState();
    if (!st.key) return nf(route);
    const c = await newChallenge("owner_login");
    return out({ challengeId: c.id, publicKey: loginOptions({ challenge: c.challenge, allow: [st.key.credential_id] }) });
  }
  if (path === "/api/v2/admin/login" && req.method === "POST") {
    const b = await bodyJson(req, 8192);
    const challenge = await takeChallenge(b?.challengeId, ["owner_login", "user_login"]);
    if (!challenge) return nf(route);
    const st = await ownerState();
    const c = cred(b.credential);
    if (!st.key || c.id !== st.key.credential_id) {
      // A visitor's own passkey here is not an attack, only not the owner's; anything else is a strike.
      const [mine] = /^[A-Za-z0-9_-]{16,1400}$/.test(String(c.id || "")) ? (await db(`v2_passkeys?credential_id=eq.${c.id}&owner=is.false&select=credential_id`)) || [] : [];
      if (!mine) strike(ctx, "login_unknown_key");
      return nf(route);
    }
    try {
      const r = await verifyAssertion(c, { alg: st.key.alg, jwk: st.key.jwk, signCount: Number(st.key.sign_count) || 0 }, { challenge });
      await patch(`v2_passkeys?credential_id=eq.${encodeURIComponent(st.key.credential_id)}`, { sign_count: r.signCount, last_used_at: new Date().toISOString() });
    } catch { strike(ctx, "login_bad_signature"); return nf(route); }
    strikes.delete(ctx.who);
    return openRoom(st.epoch);
  }

  // Everything below needs her session; to anyone else it does not exist.
  if (!s) return nf(route);
  const renew = { "set-cookie": setCookie("owner", await makeSession("owner", { epoch: s.epoch }, sessionMac)) };
  const ok = (body = { ok: true }) => out(body, 200, renew);

  if (path === "/api/v2/admin/overview" && req.method === "GET") return ok(await overview());
  if (path === "/api/v2/admin/security" && req.method === "GET") {
    const rows = (await db("v2_security_audits?select=at,check_name,ok,action,detail&order=id.desc&limit=72")) || [];
    return ok({ audits: rows.map((r) => ({ at: r.at, check: r.check_name, ok: r.ok, action: r.action || null, failed: Array.isArray(r.detail?.failed) ? r.detail.failed : [] })) });
  }
  if (path === "/api/v2/admin/digests" && req.method === "GET") {
    return ok({ digests: (await db("v2_daily_digests?select=d,body,read_at&order=d.desc&limit=30")) || [] });
  }
  if (path === "/api/v2/admin/digests/read" && req.method === "POST") {
    const b = await bodyJson(req, 512);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(b?.d || ""))) return fail(route, "bad_request", 400, renew);
    await patch(`v2_daily_digests?d=eq.${b.d}&read_at=is.null`, { read_at: new Date().toISOString() });
    return ok();
  }
  if (path === "/api/v2/admin/flags" && req.method === "POST") {
    const b = await bodyJson(req, 512);
    if (!FLAG_NAMES.includes(b?.name) || typeof b.enabled !== "boolean") return fail(route, "bad_request", 400, renew);
    await db("v2_flags?on_conflict=name", { method: "POST", body: JSON.stringify({ name: b.name, enabled: b.enabled, reason: b.enabled ? "owner_on" : "owner_off", updated_at: new Date().toISOString() }), headers: { prefer: "resolution=merge-duplicates,return=minimal" } });
    await post("v2_security_audits", { check_name: "owner_flag", ok: true, detail: { name: b.name, enabled: b.enabled }, action: `${b.enabled ? "enable" : "disable"}:${b.name}` });
    ctx.resetFlags();
    return ok();
  }
  if (path === "/api/v2/admin/push/key" && req.method === "GET") return ok({ key: (await vapidKeys(true)).pub });
  if (path === "/api/v2/admin/push/subscribe" && req.method === "POST") {
    const b = await bodyJson(req, 4096);
    let host = "";
    try { const u = new URL(String(b?.endpoint || "")); host = u.protocol === "https:" ? u.hostname : ""; } catch { host = ""; }
    if (!PUSH_HOSTS.test(host) || !/^[A-Za-z0-9_-]{40,200}$/.test(String(b?.keys?.p256dh || "")) || !/^[A-Za-z0-9_-]{12,64}$/.test(String(b?.keys?.auth || ""))) return fail(route, "bad_request", 400, renew);
    const token = randomId(24);
    await db("v2_push_subscriptions?on_conflict=endpoint", { method: "POST", body: JSON.stringify({ endpoint: b.endpoint, p256dh: b.keys.p256dh, auth: b.keys.auth, token }), headers: { prefer: "resolution=merge-duplicates,return=minimal" } });
    return ok({ token });
  }
  if (path === "/api/v2/admin/push/test" && req.method === "POST") { await alert("test"); return ok(); }

  // PayPal: the product, the four plans and the webhook are made when she presses the button (or by the
  // machine's door above, on her word); the checkout opens when billing is switched on.
  if (path === "/api/v2/admin/billing/setup" && req.method === "POST") {
    if (!env("PAYPAL_CLIENT_ID") || !env("PAYPAL_CLIENT_SECRET")) return fail(route, "paypal_not_connected", 409, renew);
    const set = await setupBilling("owner");
    if (!set.ok) return fail(route, "paypal_unavailable", 502, renew);
    return ok({ ok: true, env: set.env, plans: set.plans, webhook: set.webhook });
  }
  if (path === "/api/v2/admin/billing/switch" && req.method === "POST") {
    const b = await bodyJson(req, 512);
    if (typeof b?.on !== "boolean") return fail(route, "bad_request", 400, renew);
    const sw = await switchBilling(b.on, "owner");
    if (!sw.ok) return fail(route, sw.code, 409, renew);
    return ok();
  }
  // The dealer's details (14ג), kept encrypted; shown before payment once she chooses to show them. The
  // checkout does not wait for them (the owner, 29.11, under her own responsibility).
  if (path === "/api/v2/admin/business" && req.method === "GET") {
    const b = await config("business");
    let d = {};
    if (b?.sealed) { try { d = JSON.parse(await openText(b.sealed)); } catch { d = {}; } }
    return ok({ name: d.name || "", dealerId: d.dealerId || "", address: d.address || "", contact: d.contact || "", show: b?.show === true, saved: b?.saved_at || null });
  }
  if (path === "/api/v2/admin/business" && req.method === "POST") {
    const b = await bodyJson(req, 2048);
    const clean = (x, n) => String(x ?? "").replace(/[\u0000-\u001f<>]/g, "").trim().slice(0, n);
    const d = { name: clean(b?.name, 80), dealerId: clean(b?.dealerId, 20), address: clean(b?.address, 160), contact: clean(b?.contact, 120) };
    if (d.dealerId && !/^[0-9]{5,12}$/.test(d.dealerId)) return fail(route, "bad_request", 400, renew);
    const show = b?.show === true && Boolean(d.name && d.dealerId && d.address);
    await setConfig("business", { sealed: await sealText(JSON.stringify(d)), show, saved_at: new Date().toISOString() });
    await post("v2_security_audits", { check_name: "business_details", ok: true, detail: { show, complete: Boolean(d.name && d.dealerId && d.address) }, action: "business_details_saved" });
    return ok({ ok: true, show });
  }
  if (path === "/api/v2/admin/refunds" && req.method === "GET") {
    return ok({ refunds: (await db("v2_refund_requests?select=id,provider_ref,env,amount,fee,currency,reason,created_at,done_at,done_ref&order=created_at.desc&limit=50")) || [] });
  }
  if (path === "/api/v2/admin/refunds/done" && req.method === "POST") {
    const b = await bodyJson(req, 512);
    if (!/^rr_[A-Za-z0-9_-]{6,80}$/.test(String(b?.id || "")) || !/^[A-Z0-9]{8,30}$/.test(String(b?.ref || ""))) return fail(route, "bad_request", 400, renew);
    await patch(`v2_refund_requests?id=eq.${b.id}&done_at=is.null`, { done_at: new Date().toISOString(), done_ref: b.ref });
    return ok();
  }
  // The hourly snapshots: the history, a check of what a restore would add, the restore (adds only).
  const bk = await backupRoom(req, path, { ok, renew });
  if (bk) return bk;
  // The channels (sealed details, the per-channel funnel) and the governed evolution's state.
  const chn = await channelsRoom(req, path, { ok, renew, fail, bodyJson });
  if (chn) return chn;
  // The creative approval queue: the day's package, approve or reject, and how each template version performs.
  const cr = await creativeRoom(req, path, { ok, renew, fail, bodyJson, postValue: ctx.postValue });
  if (cr) return cr;
  // The Business seats and the crowding cap, the leak finder and the block.
  const st = await seatsRoom(req, path, { ok, renew, fail, bodyJson, billingNow });
  if (st) return st;
  const gd = await goldRoom(req, path, { ok, renew, fail, bodyJson, billingNow });
  if (gd) return gd;
  if (path === "/api/v2/admin/evolve" && req.method === "GET") {
    const e = (await config("evolve")) || {};
    return ok({ at: e.at || null, secure: e.secure ?? null, replay: e.replay || {}, actions: e.actions || [], canary: e.canary || null, versions: e.versions || [] });
  }
  if (path === "/api/v2/admin/logout" && req.method === "POST") {
    await setConfig("owner", { ...((await config("owner")) || {}), epoch: s.epoch + 1 });
    return out({ ok: true }, 200, { "set-cookie": setCookie("owner", "", { clear: true }) });
  }
  return nf(route);
}

export { RP, b64u };
