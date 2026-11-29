// 🏛️ The command room, the passkey accounts and PayPal billing (radar-v2/edge/owner.js, account.js)
// through the deployed handler, against an in-memory stand-in for the database, Supabase Auth, PayPal
// and a push service — with a simulated authenticator holding real keys. Everything the owner asked to
// be refused is tried: the room is a 404 to everyone else, three failed attempts block, one owner key
// only, a replayed challenge, a forged webhook, a write from another site, a cancel PayPal did not confirm.
import test from "node:test";
import assert from "node:assert/strict";
import { createHash, generateKeyPairSync, randomUUID, sign as nodeSign } from "node:crypto";

process.env.AUTOPILOT_SECRET = "test-machine-secret-for-v2-auth";
process.env.SUPABASE_URL = "https://db.test";
process.env.SUPABASE_SERVICE_ROLE_KEY = "srk";
process.env.OWNER_EMAIL = "Owner@Example.com";
process.env.PAYPAL_CLIENT_ID = "pp-id";
process.env.PAYPAL_CLIENT_SECRET = "pp-secret";
process.env.PAYPAL_ENV = "sandbox";

const { handle } = await import("../radar-v2/edge/index.js");
const { leaks } = await import("../radar-v2/edge/public.js");
const { RP, b64u } = await import("../radar-v2/edge/webauthn.js");
const { V2_TERMS_VERSION } = await import("../radar-v2/edge/account.js");

const SITE = "https://likelink2.vercel.app";
const sha = (b) => createHash("sha256").update(b).digest();
function cborEnc(v) {
  const head = (major, n) => (n < 24 ? Buffer.from([(major << 5) | n]) : n < 256 ? Buffer.from([(major << 5) | 24, n]) : Buffer.from([(major << 5) | 25, n >> 8, n & 255]));
  if (typeof v === "number") return v >= 0 ? head(0, v) : head(1, -1 - v);
  if (typeof v === "string") { const b = Buffer.from(v); return Buffer.concat([head(3, b.length), b]); }
  if (Buffer.isBuffer(v) || v instanceof Uint8Array) return Buffer.concat([head(2, v.length), Buffer.from(v)]);
  if (v instanceof Map) return Buffer.concat([head(5, v.size), ...[...v].flatMap(([k, x]) => [cborEnc(k), cborEnc(x)])]);
  throw new Error("enc");
}
function authenticator() {
  const keys = generateKeyPairSync("ec", { namedCurve: "P-256" });
  const j = keys.publicKey.export({ format: "jwk" });
  const cose = new Map([[1, 2], [3, -7], [-1, 1], [-2, Buffer.from(j.x, "base64url")], [-3, Buffer.from(j.y, "base64url")]]);
  const credId = Buffer.from(`cred-${randomUUID()}`);
  let count = 0;
  const counter = () => { const b = Buffer.alloc(4); b.writeUInt32BE(count); return b; };
  const cd = (type, challenge) => Buffer.from(JSON.stringify({ type, challenge, origin: SITE, crossOrigin: false }));
  return {
    id: b64u(credId),
    create(challenge) {
      const ad = Buffer.concat([sha(RP.id), Buffer.from([0x45]), counter(), Buffer.alloc(16), Buffer.from([0, credId.length]), credId, cborEnc(cose)]);
      return { id: b64u(credId), clientDataJSON: b64u(cd("webauthn.create", challenge)), attestationObject: b64u(cborEnc(new Map([["fmt", "none"], ["attStmt", new Map()], ["authData", ad]]))) };
    },
    get(challenge, { badSig = false } = {}) {
      count++;
      const ad = Buffer.concat([sha(RP.id), Buffer.from([0x05]), counter()]);
      const c = cd("webauthn.get", challenge);
      const sig = nodeSign("sha256", Buffer.concat([ad, sha(c)]), keys.privateKey);
      return { id: b64u(credId), clientDataJSON: b64u(c), authenticatorData: b64u(ad), signature: b64u(badSig ? Buffer.from(sig).reverse() : sig) };
    },
  };
}

// ── the stand-in backend ───────────────────────────────────────────────────────────────────────
const T = { v2_flags: ["public", "go", "verify", "pulse", "ingest", "accounts", "billing"].map((name) => ({ name, enabled: true })), v2_config: [], v2_challenges: [], v2_passkeys: [], v2_accounts: [], v2_subscriptions: [], v2_payment_events: [], v2_refund_requests: [], v2_security_audits: [], v2_daily_digests: [{ d: "2026-11-30", body: { money: { payments: 0 } }, read_at: null }], v2_push_subscriptions: [], v2_ledger: [], v2_predictions: [], v2_deleted_accounts: [] };
const KEY = { v2_flags: ["name"], v2_config: ["name"], v2_challenges: ["id"], v2_passkeys: ["credential_id"], v2_accounts: ["id"], v2_subscriptions: ["provider", "provider_ref"], v2_payment_events: ["event_id"], v2_refund_requests: ["id"], v2_daily_digests: ["d"], v2_push_subscriptions: ["endpoint"], v2_deleted_accounts: ["account_hash"] };
let seq = 0;
const cmp = (a, b) => { const x = Date.parse(a); const y = Date.parse(b); return Number.isFinite(x) && Number.isFinite(y) ? x - y : String(a).localeCompare(String(b)); };
function cond(row, col, expr) {
  const i = expr.indexOf(".");
  const op = expr.slice(0, i); const val = expr.slice(i + 1);
  if (op === "eq") return String(row[col]) === val;
  if (op === "is") return val === "true" ? row[col] === true : val === "false" ? row[col] === false : row[col] == null;
  if (op === "gt") return row[col] != null && cmp(row[col], val) > 0;
  if (op === "gte") return row[col] != null && cmp(row[col], val) >= 0;
  throw new Error(`op ${op}`);
}
function splitTop(s) { const parts = []; let depth = 0; let cur = ""; for (const ch of s) { if (ch === "(") depth++; if (ch === ")") depth--; if (ch === "," && depth === 0) { parts.push(cur); cur = ""; } else cur += ch; } if (cur) parts.push(cur); return parts; }
function orMatch(row, inner, all = false) {
  const res = splitTop(inner).map((p) => (p.startsWith("and(") ? orMatch(row, p.slice(4, -1), true) : cond(row, p.slice(0, p.indexOf(".")), p.slice(p.indexOf(".") + 1))));
  return all ? res.every(Boolean) : res.some(Boolean);
}
const matches = (row, q) => [...q].every(([k, v]) => (["select", "order", "limit", "on_conflict"].includes(k) ? true : k === "or" ? orMatch(row, v.slice(1, -1)) : cond(row, k, v)));
const calls = { paypal: [], push: [], auth: 0 };
const pp = { products: 0, plans: {}, webhooks: 0, subs: {} };
const sealedResponse = (x, status = 200) => new Response(x == null ? "" : JSON.stringify(x), { status, headers: { "content-type": "application/json" } });

globalThis.fetch = async (u, init = {}) => {
  const url = new URL(String(u));
  const method = init.method || "GET";
  let body = null; try { body = init.body ? JSON.parse(init.body) : null; } catch { body = init.body; }
  if (url.host === "db.test" && url.pathname === "/auth/v1/user") {
    calls.auth++;
    const t = new Headers(init.headers).get("authorization");
    if (t === "Bearer owner.jwt.token-aaaaaaaaaaaa") return sealedResponse({ id: "u1", email: "owner@example.com", email_confirmed_at: "2026-10-01T00:00:00Z" });
    if (t === "Bearer creator.jwt.token-bbbbbbbbbb") return sealedResponse({ id: "u2", email: "creator@example.com", email_confirmed_at: "2026-10-01T00:00:00Z" });
    return sealedResponse({ msg: "bad jwt" }, 401);
  }
  if (url.host === "db.test") {
    const rest = url.pathname.replace("/rest/v1/", "");
    if (rest === "rpc/v2_overview") return sealedResponse({ money: { revenue_month_ils: T.v2_payment_events.filter((e) => e.type === "PAYMENT.SALE.COMPLETED").reduce((s, e) => s + e.amount, 0) }, users: { accounts: T.v2_accounts.length }, digests_unread: T.v2_daily_digests.filter((d) => !d.read_at).length });
    const rows = T[rest];
    if (!rows) return sealedResponse(null, 404);
    const q = url.searchParams;
    const prefer = new Headers(init.headers).get("prefer") || "";
    const rep = prefer.includes("return=representation");
    if (method === "GET") {
      let r = rows.filter((x) => matches(x, q));
      const o = q.get("order"); if (o) { const [c, dir] = o.split("."); r = [...r].sort((a, b) => cmp(a[c], b[c]) * (dir === "desc" ? -1 : 1)); }
      if (q.get("limit")) r = r.slice(0, Number(q.get("limit")));
      return sealedResponse(r);
    }
    if (method === "POST") {
      const list = Array.isArray(body) ? body : [body];
      const added = [];
      for (const x of list) {
        const row = { ...x };
        if (rest === "v2_accounts") Object.assign(row, { id: row.id || randomUUID(), tier: "free", session_epoch: 0, created_at: new Date().toISOString(), last_seen_at: new Date().toISOString() }, x);
        if (rest === "v2_subscriptions") { row.id = ++seq; row.created_at = new Date().toISOString(); }
        if (rest === "v2_challenges") row.used = row.used ?? false;
        if (rest === "v2_passkeys") Object.assign(row, { owner: row.owner ?? false, sign_count: row.sign_count ?? 0, created_at: new Date().toISOString() });
        if (rest === "v2_passkeys" && row.owner && rows.some((p) => p.owner)) return sealedResponse({ code: "23505", message: "v2_passkeys_one_owner" }, 409);
        const key = KEY[rest];
        const dup = key && rows.find((p) => key.every((k) => p[k] === row[k]));
        if (dup) {
          if (prefer.includes("merge-duplicates")) { Object.assign(dup, row); added.push(dup); continue; }
          if (prefer.includes("ignore-duplicates")) continue;
          return sealedResponse({ code: "23505" }, 409);
        }
        rows.push(row); added.push(row);
      }
      return rep ? sealedResponse(added, 201) : new Response(null, { status: 201 });
    }
    if (method === "PATCH") {
      const hit = rows.filter((x) => matches(x, q));
      for (const x of hit) Object.assign(x, body);
      return rep ? sealedResponse(hit) : new Response(null, { status: 204 });
    }
    if (method === "DELETE") {
      const gone = rows.filter((x) => matches(x, q));
      T[rest] = rows.filter((x) => !gone.includes(x));
      if (rest === "v2_accounts") for (const a of gone) { T.v2_passkeys = T.v2_passkeys.filter((p) => p.account_id !== a.id); for (const s of T.v2_subscriptions) if (s.account_id === a.id) s.account_id = null; }
      return new Response(null, { status: 204 });
    }
  }
  if (url.host === "api-m.sandbox.paypal.com") {
    calls.paypal.push(`${method} ${url.pathname}`);
    if (url.pathname === "/v1/oauth2/token") return sealedResponse({ access_token: "pp-token" });
    if (url.pathname === "/v1/catalogs/products") { pp.products++; return sealedResponse({ id: "PROD-1" }, 201); }
    if (url.pathname === "/v1/billing/plans") { const id = `P-${Object.keys(pp.plans).length + 1}AAAA`; pp.plans[id] = body; return sealedResponse({ id }, 201); }
    if (url.pathname === "/v1/notifications/webhooks") { pp.webhooks++; pp.webhook = body; return sealedResponse({ id: "WH-HOOK-1" }, 201); }
    if (url.pathname === "/v1/notifications/verify-webhook-signature") return sealedResponse({ verification_status: body.transmission_sig === "good" && body.webhook_id === "WH-HOOK-1" ? "SUCCESS" : "FAILURE" });
    if (url.pathname === "/v1/billing/subscriptions" && method === "POST") { const id = `I-SUB${Object.keys(pp.subs).length + 1}AAAA`; pp.subs[id] = { id, status: "APPROVAL_PENDING", plan_id: body.plan_id, custom_id: body.custom_id, start_time: new Date().toISOString() }; return sealedResponse({ id, links: [{ rel: "approve", href: `https://www.sandbox.paypal.com/webapps/billing/subscriptions?ba_token=${id}` }] }, 201); }
    const m = /^\/v1\/billing\/subscriptions\/([^/]+)(\/cancel)?$/.exec(url.pathname);
    if (m && pp.subs[m[1]]) {
      if (m[2]) { if (pp.failCancel) return sealedResponse({ name: "INTERNAL" }, 500); pp.subs[m[1]].status = "CANCELLED"; return new Response(null, { status: 204 }); }
      return sealedResponse(pp.subs[m[1]]);
    }
    return sealedResponse({ name: "RESOURCE_NOT_FOUND" }, 404);
  }
  if (url.host === "fcm.googleapis.com") { calls.push.push(new Headers(init.headers).get("authorization")); return new Response(null, { status: 201 }); }
  throw new Error(`unexpected host ${url.host}`);
};

let ipN = 0;
function req(path, { method = "GET", body, headers = {}, ip = null, origin = SITE, cookie = null } = {}) {
  const h = { "user-agent": "test-browser", "x-forwarded-for": ip || `10.0.${(ipN >> 8) & 255}.${ipN++ & 255}`, ...headers };
  if (origin) h.origin = origin;
  if (cookie) h.cookie = cookie;
  if (body !== undefined) h["content-type"] = "application/json";
  return handle(new Request(`https://x.supabase.co/functions/v1/radar-v2${path}`, { method, headers: h, body: body === undefined ? undefined : JSON.stringify(body) }));
}
const all = [];
async function call(path, opts) {
  const r = await req(path, opts);
  const text = await r.text();
  all.push({ path, text });
  let json = null; try { json = JSON.parse(text); } catch { json = null; }
  return { status: r.status, json, text, cookie: r.headers.get("set-cookie"), headers: r.headers };
}
const cookieValue = (setCookie) => (setCookie || "").split(";")[0];
const OWNER = { authorization: "Bearer owner.jwt.token-aaaaaaaaaaaa" };
const CREATOR = { authorization: "Bearer creator.jwt.token-bbbbbbbbbb" };

test("the command room: a 404 to everyone else, one key on her first device, 15 minutes, lockdown, push, reset", async () => {
  const unknown = await call("/api/v2/admin/nothing-here");
  assert.equal(unknown.status, 404);
  for (const p of ["/api/v2/admin/hello", "/api/v2/admin/overview", "/api/v2/admin/security", "/api/v2/admin/digests"]) {
    const r = await call(p);
    assert.equal(r.status, 404, p);
    assert.equal(r.text, unknown.text, `${p} answers exactly like an address that does not exist`);
  }
  assert.equal((await call("/api/v2/admin/hello", { headers: CREATOR })).status, 404, "a creator's Studio session finds nothing");

  // Three deliberate attempts with someone else's session block the visitor (and wake her device later).
  const attacker = { ip: "66.66.66.66", headers: CREATOR };
  for (let i = 0; i < 3; i++) assert.equal((await call("/api/v2/admin/register/options", { method: "POST", ...attacker })).status, 404);
  assert.equal((await call("/api/v2/pulse", { ip: "66.66.66.66", headers: CREATOR })).status, 429, "blocked after three attempts");
  assert.ok(T.v2_security_audits.some((a) => a.check_name === "admin_block"), "the block is in the security log");

  // A write from another website is refused before anything else.
  assert.equal((await call("/api/v2/admin/register/options", { method: "POST", headers: OWNER, origin: "https://evil.example" })).status, 404);

  // Her first device: her own Studio session proves who she is, then the passkey is the only key.
  const hello = await call("/api/v2/admin/hello", { headers: OWNER });
  assert.deepEqual(hello.json, { owner: true, session: false, registered: false });
  const owner = authenticator();
  const opt = await call("/api/v2/admin/register/options", { method: "POST", headers: OWNER });
  assert.equal(opt.status, 200);
  assert.equal(opt.json.publicKey.authenticatorSelection.userVerification, "required");
  const reg = await call("/api/v2/admin/register/verify", { method: "POST", headers: OWNER, body: { challengeId: opt.json.challengeId, credential: owner.create(opt.json.publicKey.challenge) } });
  assert.equal(reg.status, 200);
  assert.match(reg.cookie, /^ll2_owner=[^;]+; Path=\/api\/v2\/admin; Max-Age=900; HttpOnly; Secure; SameSite=Strict$/, "15 minutes, never readable by a script");
  let room = cookieValue(reg.cookie);
  assert.equal((await call("/api/v2/admin/register/verify", { method: "POST", headers: OWNER, body: { challengeId: opt.json.challengeId, credential: owner.create(opt.json.publicKey.challenge) } })).status, 409, "a second key is refused");
  assert.equal((await call("/api/v2/admin/register/options", { method: "POST", headers: OWNER })).status, 409, "even with her own session");
  assert.equal(T.v2_passkeys.filter((k) => k.owner).length, 1);

  const ov = await call("/api/v2/admin/overview", { cookie: room });
  assert.equal(ov.status, 200);
  assert.equal(ov.json.billing.on, false);
  assert.equal(ov.json.digests_unread, 1);
  assert.match(ov.cookie, /^ll2_owner=/, "every request renews the 15 minutes");
  assert.equal((await call("/api/v2/admin/overview", { cookie: "ll2_owner=forged.value-aaaaaaaaaaaaaaaaaaaaaaaa" })).status, 404);

  // Sign in with the passkey alone, from the public sign-in challenge (no Studio session needed).
  const lo = await call("/api/v2/auth/login/options", { method: "POST" });
  assert.equal((await call("/api/v2/admin/login", { method: "POST", body: { challengeId: lo.json.challengeId, credential: owner.get(lo.json.publicKey.challenge, { badSig: true }) } })).status, 404, "a bad signature");
  const lo2 = await call("/api/v2/auth/login/options", { method: "POST" });
  const login = await call("/api/v2/admin/login", { method: "POST", body: { challengeId: lo2.json.challengeId, credential: owner.get(lo2.json.publicKey.challenge) } });
  assert.equal(login.status, 200);
  room = cookieValue(login.cookie);
  assert.equal((await call("/api/v2/admin/login", { method: "POST", body: { challengeId: lo2.json.challengeId, credential: owner.get(lo2.json.publicKey.challenge) } })).status, 404, "a challenge works once");

  // Digests: read once, the unread mark goes.
  const dg = await call("/api/v2/admin/digests", { cookie: room });
  assert.equal(dg.json.digests[0].d, "2026-11-30");
  assert.equal((await call("/api/v2/admin/digests/read", { method: "POST", cookie: room, body: { d: "2026-11-30" } })).status, 200);
  assert.ok(T.v2_daily_digests[0].read_at);

  // Lockdown: every public route pauses at once; the room stays open to her.
  assert.equal((await call("/api/v2/admin/flags", { method: "POST", cookie: room, body: { name: "public", enabled: false } })).status, 200);
  assert.equal((await call("/api/v2/pulse")).status, 503);
  assert.equal((await call("/api/v2/auth/login/options", { method: "POST" })).status, 503);
  assert.equal((await call("/api/v2/admin/overview", { cookie: room })).status, 200);
  assert.equal((await call("/api/v2/admin/flags", { method: "POST", cookie: room, body: { name: "public", enabled: true } })).status, 200);
  assert.equal((await call("/api/v2/admin/flags", { method: "POST", cookie: room, body: { name: "admins", enabled: true } })).status, 400, "only the known switches");

  // Push: the key is made once, the device subscribes, a test wakes it with no payload, the worker reads the headline.
  const key = await call("/api/v2/admin/push/key", { cookie: room });
  assert.match(key.json.key, /^[A-Za-z0-9_-]{80,90}$/);
  assert.ok(!JSON.stringify(T.v2_config).includes('"d":'), "the private half is stored sealed, never as a key");
  assert.equal((await call("/api/v2/admin/push/subscribe", { method: "POST", cookie: room, body: { endpoint: "https://evil.example/push", keys: { p256dh: "B".repeat(87), auth: "a".repeat(22) } } })).status, 400, "only real push services");
  const sub = await call("/api/v2/admin/push/subscribe", { method: "POST", cookie: room, body: { endpoint: "https://fcm.googleapis.com/fcm/send/abc123", keys: { p256dh: "B".repeat(87), auth: "a".repeat(22) } } });
  assert.match(sub.json.token, /^[A-Za-z0-9_-]{30,40}$/);
  await call("/api/v2/admin/push/test", { method: "POST", cookie: room });
  assert.match(calls.push.at(-1), /^vapid t=[^,]+, k=[A-Za-z0-9_-]+$/);
  const latest = await call(`/api/v2/push/latest?k=${sub.json.token}`);
  assert.equal(latest.json.title, "התראות פעילות");
  assert.equal((await call("/api/v2/push/latest?k=nottherighttokenatall00")).status, 404);

  // Sign out: the session ends everywhere (the epoch moves).
  const old = room;
  assert.equal((await call("/api/v2/admin/logout", { method: "POST", cookie: room })).status, 200);
  assert.equal((await call("/api/v2/admin/overview", { cookie: old })).status, 404);

  // A lost device: only the machine resets the key.
  assert.equal((await call("/api/v2/admin/reset", { method: "POST", headers: OWNER })).status, 404);
  const reset = await call("/api/v2/admin/reset", { method: "POST", headers: { authorization: `Bearer ${process.env.AUTOPILOT_SECRET}` } });
  assert.equal(reset.json.hadKey, true);
  assert.equal(T.v2_passkeys.filter((k) => k.owner).length, 0);
  assert.equal((await call("/api/v2/admin/hello", { headers: OWNER })).json.registered, false);

  // Register again for the billing test below.
  const opt2 = await call("/api/v2/admin/register/options", { method: "POST", headers: OWNER });
  const reg2 = await call("/api/v2/admin/register/verify", { method: "POST", headers: OWNER, body: { challengeId: opt2.json.challengeId, credential: owner.create(opt2.json.publicKey.challenge) } });
  globalThis.__room = cookieValue(reg2.cookie);
  for (const x of all) assert.ok(!leaks(x.text), `no engine word in ${x.path}`);
});

test("accounts and billing: terms first, a passkey, PayPal's own word, one-click cancel, export, delete", async () => {
  const room = globalThis.__room;
  assert.equal((await call("/api/v2/auth/register/options", { method: "POST", body: {} })).status, 428, "the terms come first");
  const me = authenticator();
  const opt = await call("/api/v2/auth/register/options", { method: "POST", body: { terms: true, termsVersion: V2_TERMS_VERSION } });
  const reg = await call("/api/v2/auth/register/verify", { method: "POST", body: { terms: true, termsVersion: V2_TERMS_VERSION, goal: "store", locale: "he", challengeId: opt.json.challengeId, credential: me.create(opt.json.publicKey.challenge) } });
  assert.equal(reg.status, 200);
  assert.match(reg.cookie, /^ll2_user=[^;]+; Path=\/api\/v2; Max-Age=2592000; HttpOnly; Secure; SameSite=Strict$/);
  let user = cookieValue(reg.cookie);
  const acc = T.v2_accounts[0];
  assert.equal(acc.terms_version, V2_TERMS_VERSION);
  assert.ok(acc.terms_at);
  assert.deepEqual(Object.keys(acc).sort(), ["created_at", "goal", "id", "last_seen_at", "locale", "session_epoch", "terms_at", "terms_version", "tier"], "no e-mail, name, phone or IP");

  const a = await call("/api/v2/me", { cookie: user });
  assert.equal(a.json.account.tier, "free");
  assert.deepEqual(Object.fromEntries(Object.entries(a.json.billing.plans).map(([k, p]) => [k, p.price])), { pro_m: 149, pro_y: 1390, biz_m: 399, biz_y: 3790 });
  assert.equal(a.json.billing.seatsLeft, 100);
  assert.equal((await call("/api/v2/me")).status, 401);
  assert.equal((await call("/api/v2/admin/overview", { cookie: user })).status, 404, "a user's session never opens the room");

  // Sign in again with the passkey alone.
  const lo = await call("/api/v2/auth/login/options", { method: "POST" });
  const login = await call("/api/v2/auth/login/verify", { method: "POST", body: { challengeId: lo.json.challengeId, credential: me.get(lo.json.publicKey.challenge) } });
  assert.equal(login.status, 200);
  user = cookieValue(login.cookie);
  const lo2 = await call("/api/v2/auth/login/options", { method: "POST" });
  assert.equal((await call("/api/v2/admin/login", { method: "POST", body: { challengeId: lo2.json.challengeId, credential: me.get(lo2.json.publicKey.challenge) } })).status, 404, "a user's passkey never opens the room");

  // Paid plans stay closed until she sets PayPal up and switches billing on herself.
  assert.equal((await call("/api/v2/billing/checkout", { method: "POST", cookie: user, body: { plan: "pro_m" } })).status, 403);
  assert.equal((await call("/api/v2/admin/billing/switch", { method: "POST", cookie: room, body: { on: true } })).status, 409, "not before the plans exist");
  const setup = await call("/api/v2/admin/billing/setup", { method: "POST", cookie: room });
  assert.deepEqual(setup.json, { ok: true, env: "sandbox", plans: 4, webhook: true });
  const plans = Object.values(pp.plans);
  assert.deepEqual(plans.map((p) => [p.billing_cycles[0].pricing_scheme.fixed_price.value, p.billing_cycles[0].pricing_scheme.fixed_price.currency_code, p.billing_cycles[0].total_cycles]), [["149", "ILS", 0], ["1390", "ILS", 1], ["399", "ILS", 0], ["3790", "ILS", 1]], "yearly is one 12-month term, never renewed by itself");
  assert.equal(pp.webhook.url, `${SITE}/api/v2/paypal/webhook`);
  await call("/api/v2/admin/billing/setup", { method: "POST", cookie: room });
  assert.equal(pp.products, 1, "set up once: a second press makes nothing new");
  assert.equal(Object.keys(pp.plans).length, 4);
  assert.equal((await call("/api/v2/admin/billing/switch", { method: "POST", cookie: room, body: { on: true } })).status, 200);

  // The machine's door (Actions, on her word): a 404 without the machine secret; with it, the same
  // setup (nothing made twice) and the same switch as her buttons.
  const MACHINE = { authorization: `Bearer ${process.env.AUTOPILOT_SECRET}` };
  assert.equal((await call("/api/v2/admin/billing/open", { method: "POST", body: { on: true } })).status, 404);
  assert.deepEqual((await call("/api/v2/admin/billing/open", { method: "POST", origin: null, headers: MACHINE, body: { on: false } })).json, { ok: true, on: false, env: "sandbox" });
  assert.equal((await call("/api/v2/billing/checkout", { method: "POST", cookie: user, body: { plan: "pro_m" } })).status, 403, "closed by the machine's switch");
  assert.deepEqual((await call("/api/v2/admin/billing/open", { method: "POST", origin: null, headers: MACHINE, body: { on: true } })).json, { ok: true, on: true, env: "sandbox", plans: 4, webhook: true });
  assert.equal(pp.products, 1, "the machine's setup makes nothing new either");

  // Open to everyone (the owner, 29.11: B2C and B2B); a business purchase, when ticked, is kept with the plan.
  const co = await call("/api/v2/billing/checkout", { method: "POST", cookie: user, body: { plan: "pro_m", business: true } });
  assert.equal(co.status, 200);
  assert.equal(T.v2_subscriptions[0].purpose, "business");
  assert.ok(T.v2_subscriptions[0].purpose_at);
  assert.match(co.json.approve, /^https:\/\/www\.sandbox\.paypal\.com\//);
  const second = await call("/api/v2/billing/checkout", { method: "POST", cookie: user, body: { plan: "biz_m" } });
  assert.equal(second.status, 409, "one plan at a time");
  assert.equal(second.json.error, "already_subscribed", "the business box is optional: only the active plan stops a second one");
  const subId = Object.keys(pp.subs)[0];
  assert.equal(pp.subs[subId].custom_id, acc.id);

  // A webhook PayPal did not sign changes nothing.
  pp.subs[subId].status = "ACTIVE";
  pp.subs[subId].billing_info = { next_billing_time: new Date(Date.now() + 30 * 86400000).toISOString() };
  const hook = (id, type, resource, sig = "good") => call("/api/v2/paypal/webhook", { method: "POST", origin: null, headers: { "paypal-transmission-sig": sig, "paypal-transmission-id": "t1", "paypal-transmission-time": "2026-11-29T10:00:00Z", "paypal-cert-url": "https://api.sandbox.paypal.com/cert", "paypal-auth-algo": "SHA256withRSA" }, body: { id, event_type: type, resource } });
  assert.equal((await hook("WH-FORGED-0001", "BILLING.SUBSCRIPTION.ACTIVATED", { id: subId }, "forged")).status, 401);
  assert.equal(T.v2_accounts[0].tier, "free");
  assert.equal(T.v2_payment_events.length, 0);

  assert.equal((await hook("WH-ACT-000001", "BILLING.SUBSCRIPTION.ACTIVATED", { id: subId })).status, 200);
  assert.equal(T.v2_accounts[0].tier, "pro", "access opens on PayPal's own ACTIVE");
  const pushes = calls.push.length;
  await hook("WH-SALE-00001", "PAYMENT.SALE.COMPLETED", { billing_agreement_id: subId, amount: { total: "149.00", currency: "ILS" } });
  await hook("WH-SALE-00001", "PAYMENT.SALE.COMPLETED", { billing_agreement_id: subId, amount: { total: "149.00", currency: "ILS" } });
  assert.equal(T.v2_payment_events.filter((e) => e.type === "PAYMENT.SALE.COMPLETED").length, 1, "a resent event is the same row");
  assert.equal(calls.push.length, pushes + 1, "her device is woken once for the payment");
  assert.equal(JSON.parse((await call(`/api/v2/push/latest?k=${T.v2_push_subscriptions[0].token}`)).text).title, "תשלום חדש");

  // A failed charge freezes access; the next payment opens it again.
  await hook("WH-FAIL-00001", "BILLING.SUBSCRIPTION.PAYMENT.FAILED", { id: subId });
  assert.equal(T.v2_accounts[0].tier, "free");
  await hook("WH-SALE-00002", "PAYMENT.SALE.COMPLETED", { billing_agreement_id: subId, amount: { total: "149.00", currency: "ILS" } });
  assert.equal(T.v2_accounts[0].tier, "pro");
  const m2 = await call("/api/v2/me", { cookie: user });
  assert.equal(m2.json.subscriptions[0].status, "ACTIVE");

  // What the plan opens: the day's sealed V2 picks before their reveal (Pro: V2's own; Business: all).
  const today = new Date().toISOString().slice(0, 10);
  const later = new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10);
  T.v2_predictions.push(
    { id: 1, d: today, kind: "g", h: 3, contender: "v2", claim: { rank: 1, basket: ["1005001"], base: 40 }, due: later },
    { id: 2, d: today, kind: "g", h: 3, contender: "rank", claim: { rank: 1, basket: ["1005002"], base: 30 }, due: later },
    { id: 3, d: "2026-01-01", kind: "g", h: 3, contender: "v2", claim: { rank: 1, basket: ["1005003"] }, due: "2026-01-04" });
  const mine = await call("/api/v2/me/picks", { cookie: user });
  assert.equal(mine.status, 200);
  assert.equal(mine.json.tier, "pro");
  assert.deepEqual(mine.json.picks.map((x) => [x.contender, x.items[0].id]), [["v2", "1005001"]], "Pro: V2's own open picks only, never a graded one");
  assert.equal(mine.json.picks[0].items[0].url, "https://www.aliexpress.com/item/1005001.html");
  assert.equal((await call("/api/v2/me/picks?download=1", { cookie: user })).headers.get("content-disposition"), null, "the file is Business only");
  assert.equal(m2.json.billing.seatsLeft, 99);

  // Export: her own records, as a file.
  const ex = await call("/api/v2/me/export", { cookie: user });
  assert.match(ex.headers.get("content-disposition"), /^attachment; filename="likelink-radar-my-data-/);
  assert.equal(ex.json.account.id, acc.id);
  assert.equal(ex.json.payments.length, 4, "activation, two payments, one failed charge");

  // Cancel: PayPal first; if PayPal does not confirm, nothing changes.
  pp.failCancel = true;
  assert.equal((await call("/api/v2/billing/cancel", { method: "POST", cookie: user })).status, 502);
  assert.equal(T.v2_subscriptions[0].status, "ACTIVE");
  pp.failCancel = false;
  const cancel = await call("/api/v2/billing/cancel", { method: "POST", cookie: user });
  assert.deepEqual(cancel.json, { ok: true, cancelled: 1 });
  assert.equal(pp.subs[subId].status, "CANCELLED");
  assert.equal(T.v2_refund_requests.length, 1, "within 14 days: a refund request for her to pay in PayPal");
  assert.equal(T.v2_refund_requests[0].amount, 141.55);
  assert.equal(T.v2_accounts[0].tier, "free", "within 14 days access ends now");

  // Free sees how many are sealed, never which.
  const freePicks = await call("/api/v2/me/picks", { cookie: user });
  assert.deepEqual(freePicks.json, { tier: "free", open: 1, picks: [] });

  // The dealer's details: saved sealed in the room, shown before payment only once she chose to show them.
  assert.deepEqual((await call("/api/v2/business")).json, { set: false });
  assert.equal((await call("/api/v2/admin/business", { cookie: user })).status, 404, "the room's address is a 404 to a user");
  assert.equal((await call("/api/v2/admin/business", { method: "POST", cookie: room, body: { name: "LikeLink", dealerId: "12a45", address: "x", show: true } })).status, 400, "a dealer number is digits only");
  const saved = await call("/api/v2/admin/business", { method: "POST", cookie: room, body: { name: "LikeLink", dealerId: "000000000", address: "ת.ד. 1", contact: "a@b.c", show: false } });
  assert.deepEqual(saved.json, { ok: true, show: false });
  assert.ok(!JSON.stringify(T.v2_config).includes("000000000"), "stored sealed, never in the clear");
  assert.deepEqual((await call("/api/v2/business")).json, { set: false }, "saved but not shown");
  assert.equal((await call("/api/v2/admin/business", { cookie: room })).json.dealerId, "000000000");
  assert.equal((await call("/api/v2/admin/business", { method: "POST", cookie: room, body: { name: "LikeLink", dealerId: "000000000", address: "ת.ד. 1", contact: "a@b.c", show: true } })).json.show, true);
  assert.deepEqual((await call("/api/v2/business")).json, { set: true, name: "LikeLink", dealerId: "000000000", address: "ת.ד. 1", contact: "a@b.c" });
  assert.equal((await call("/api/v2/admin/business", { method: "POST", cookie: room, body: { name: "LikeLink", show: true } })).json.show, false, "shown only with name, number and address");

  // Delete my data: the account and its passkeys go; the payment records stay (the law: 7 years).
  assert.equal((await call("/api/v2/me/delete", { method: "POST", cookie: user, body: {} })).status, 400, "only with the confirmation");
  const del = await call("/api/v2/me/delete", { method: "POST", cookie: user, body: { confirm: "delete" } });
  assert.equal(del.status, 200);
  assert.equal(T.v2_accounts.length, 0);
  assert.deepEqual(T.v2_deleted_accounts.map((r) => r.account_hash), [createHash("sha256").update(acc.id).digest("hex")], "only the id's SHA-256 stays, so a restore never brings the account back");
  assert.equal(T.v2_passkeys.filter((k) => !k.owner).length, 0);
  assert.equal(T.v2_payment_events.length, 4);
  assert.equal((await call("/api/v2/me", { cookie: user })).status, 401);
  for (const x of all) assert.ok(!leaks(x.text), `no engine word in ${x.path}`);
});
