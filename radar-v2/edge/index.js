// 📡 The radar-v2 Supabase Edge Function (stage 6), deployed after the owner's go-live "כן" (29.11).
// A new function beside `api`; it never calls `api`, never reads or writes V1's kv keys, and reads or
// writes only v2_* tables with the service role (SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY, set by
// Supabase for every function). The machine secret AUTOPILOT_SECRET (already an Edge secret) is the
// cron auth, and keys derived from it with HKDF (V2's own salt) sign tokens and visitor hashes.
// Zero leakage: every answer goes through `out`, which keeps only the fields it names; an error is a
// fixed code, never a message, a stack, a table, a source or a number of the engine; the log line is
// the route and the code only.
import { GO, chooseArm, isHoneypot, limiter, pickDestination, rng, tokenOk, verifyView, withTracking } from "./core.js";
import { publicError, pulseView } from "./public.js";

const enc = new TextEncoder();
const lim = limiter({ rate: 60, burst: 20 });
const env = (k) => (typeof Deno !== "undefined" ? Deno.env.get(k) : globalThis.process?.env?.[k]) || "";
const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");

async function hkdfKey(info) {
  const base = await crypto.subtle.importKey("raw", enc.encode(env("AUTOPILOT_SECRET")), "HKDF", false, ["deriveKey"]);
  return crypto.subtle.deriveKey({ name: "HKDF", hash: "SHA-256", salt: enc.encode("likelink-radar-v2|edge|2026-11-29"), info: enc.encode(info) }, base, { name: "HMAC", hash: "SHA-256", length: 256 }, false, ["sign"]);
}
let tokenKey = null;
const hmac = async (t) => { tokenKey ||= await hkdfKey("token"); return new Uint8Array(await crypto.subtle.sign("HMAC", tokenKey, enc.encode(t))); };
// The visitor's daily-salted hash: today's date and a key only the server has; never the IP itself.
async function visitorHash(req) {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "";
  const ua = req.headers.get("user-agent") || "";
  return hex(await hmac(`visit|${new Date().toISOString().slice(0, 10)}|${ip}|${ua}`)).slice(0, 32);
}
const sha256hex = async (t) => hex(await crypto.subtle.digest("SHA-256", enc.encode(t)));

async function db(path, init = {}) {
  const res = await fetch(`${env("SUPABASE_URL")}/rest/v1/${path}`, { ...init, headers: { apikey: env("SUPABASE_SERVICE_ROLE_KEY"), authorization: `Bearer ${env("SUPABASE_SERVICE_ROLE_KEY")}`, "content-type": "application/json", ...(init.headers || {}) } });
  if (!res.ok) throw new Error("db");
  const t = await res.text();
  return t ? JSON.parse(t) : null;
}
const out = (body, status = 200, extra = {}) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", "x-robots-tag": "noindex", "x-content-type-options": "nosniff", ...extra } });
const fail = (route, code, status) => { console.log(JSON.stringify({ route, code })); return out(publicError(code), status); };

// The sentinel's switches (v2_flags), read at most once a minute.
let flags = { at: 0, v: {} };
async function enabled(name) {
  if (Date.now() - flags.at > 60_000) {
    try { flags = { at: Date.now(), v: Object.fromEntries((await db("v2_flags?select=name,enabled") || []).map((f) => [f.name, f.enabled])) }; } catch { flags = { at: Date.now(), v: flags.v }; }
  }
  return flags.v[name] !== false;
}
const cron = (req) => env("AUTOPILOT_SECRET").length >= 8 && req.headers.get("authorization") === `Bearer ${env("AUTOPILOT_SECRET")}`;

export async function handle(req) {
  const url = new URL(req.url);
  const path = url.pathname.replace(/^\/functions\/v1/, "").replace(/^\/radar-v2(?=\/|$)/, "") || "/";
  let route = "unknown";
  try {
    const who = await visitorHash(req);
    if (isHoneypot(path)) {
      route = "honeypot";
      lim.block(who);
      try { await db("v2_honeypot_hits", { method: "POST", body: JSON.stringify({ path: path.slice(0, 80), visitor_hash: who }), headers: { prefer: "return=minimal" } }); } catch { /* a failed note never opens the door */ }
      return fail(route, "not_found", 404);
    }
    const gate = lim.take(who);
    if (!gate.ok) return fail("limit", gate.why === "blocked" ? "blocked" : "slow_down", 429);

    // The smart link.
    const go = /^\/go\/([a-z2-9]{12})$/.exec(path);
    if (go) {
      route = "go";
      if (!(await enabled("go"))) return fail(route, "paused", 503);
      const token = go[1];
      if (!(await tokenOk(token, hmac))) return fail(route, "unknown_link", 404);
      const [t] = (await db(`v2_attribution_tokens?token=eq.${token}&active=is.true&select=token,channel,destinations,arms`)) || [];
      if (!t) return fail(route, "unknown_link", 404);
      const dest = pickDestination(t.destinations);
      if (!dest) return fail(route, "no_store_available", 503);
      const arm = Array.isArray(t.arms) && t.arms.length ? chooseArm(t.arms, rng(Date.now() ^ parseInt(who.slice(0, 8), 16))) : null;
      const to = withTracking(dest.url, { token, channel: t.channel });
      if (!to) return fail(route, "no_store_available", 503);
      if (!/bot|crawl|spider|preview|facebookexternalhit|whatsapp|telegram/i.test(req.headers.get("user-agent") || "")) {
        try { await db("v2_conversion_events", { method: "POST", body: JSON.stringify({ token, type: "click", arm, source: "go", truth: "MEASURED", session_hash: who }), headers: { prefer: "return=minimal" } }); } catch { /* the redirect never waits on the note */ }
      }
      return new Response(null, { status: 302, headers: { location: to, "cache-control": "no-store", "referrer-policy": "no-referrer" } });
    }

    // The proof of one sealed day: hashes, chain, signature, timestamps, revealed texts.
    const ver = /^\/api\/v2\/verify\/(\d{4}-\d{2}-\d{2})$/.exec(path);
    if (ver) {
      route = "verify";
      if (!(await enabled("verify"))) return fail(route, "paused", 503);
      const [e] = (await db(`v2_ledger?d=eq.${ver[1]}&select=d,root,prev,chain,books,ots,sig`)) || [];
      if (!e) return fail(route, "not_sealed", 404);
      const rev = (await db(`v2_ledger_reveals?d=eq.${ver[1]}&select=book,text`)) || [];
      e.revealed = Object.fromEntries(rev.map((r) => [r.book, r.text]));
      const book = url.searchParams.get("book");
      const line = url.searchParams.get("line");
      return out(verifyView(e, { book: /^[gawvk]\d{0,2}$/.test(book || "") ? book : null, line: line ? line.slice(0, 400) : null }), 200, { "access-control-allow-origin": "*" });
    }

    // The public pulse: how many days are sealed, the newest, and whether the whole chain recomputes.
    if (path === "/api/v2/pulse") {
      route = "pulse";
      if (!(await enabled("pulse"))) return fail(route, "paused", 503);
      const days = (await db("v2_ledger?select=d,root,prev,chain,books,ots,sig&order=d.asc")) || [];
      return out(await pulseView(days, sha256hex), 200, { "access-control-allow-origin": "*", "cache-control": "public, max-age=300" });
    }

    // The machine's own writes: the daily run sends what it sealed (cron auth only).
    if (path === "/api/v2/ingest" && req.method === "POST") {
      route = "ingest";
      if (!cron(req)) return fail(route, "unauthorized", 401);
      if (!(await enabled("ingest"))) return fail(route, "paused", 503);
      const body = await req.json();
      const pick = (rows, keys) => (Array.isArray(rows) ? rows : []).slice(0, 5000).map((r) => Object.fromEntries(keys.filter((k) => r?.[k] !== undefined).map((k) => [k, r[k]])));
      const put = async (table, rows, conflict) => { if (rows.length) await db(`${table}?on_conflict=${conflict}`, { method: "POST", body: JSON.stringify(rows), headers: { prefer: "resolution=ignore-duplicates,return=minimal" } }); return rows.length; };
      const n = {
        ledger: await put("v2_ledger", pick(body?.ledger, ["d", "root", "prev", "chain", "books", "ots", "sig"]), "d"),
        reveals: await put("v2_ledger_reveals", pick(body?.reveals, ["d", "book", "text"]), "d,book"),
        entities: await put("v2_entities", pick(body?.entities, ["canonical_id", "category", "founder_id", "first_seen"]), "canonical_id"),
        predictions: await put("v2_predictions", pick(body?.predictions, ["id", "d", "kind", "h", "contender", "canonical_id", "claim", "due", "weights_version"]), "id"),
        outcomes: await put("v2_outcomes", pick(body?.outcomes, ["prediction_id", "result", "pct", "lead_days", "graded_on"]), "prediction_id"),
      };
      return out({ ok: true, ...n });
    }

    // The sentinel's own probe (cron auth only): RLS and triggers, recorded in v2_security_audits; the
    // sentinel's outside report (its probes, the dependency scan, V1's freeze) recorded beside it; and a
    // route it isolates (a leak or an auth bypass seen from outside) switched off in v2_flags until a
    // person switches it back on. Never a key rotation: a rotated key would break every link and seal.
    if (path === "/api/v2/selfcheck" && req.method === "POST") {
      route = "selfcheck";
      if (!cron(req)) return fail(route, "unauthorized", 401);
      let body = {};
      try { body = await req.json(); } catch { body = {}; }
      const audit = (row) => db("v2_security_audits", { method: "POST", body: JSON.stringify(row), headers: { prefer: "return=minimal" } });
      const chk = await db("rpc/v2_security_check", { method: "POST", body: "{}" });
      const ok = Boolean(chk && chk.tables > 0 && chk.tables === chk.rls_forced && chk.append_only_triggers >= 8 && Array.isArray(chk.anon_readable) && chk.anon_readable.every((t) => t === "v2_ledger" || t === "v2_ledger_reveals"));
      await audit({ check_name: "rls_and_triggers", ok, detail: { tables: chk?.tables, rls_forced: chk?.rls_forced, append_only: chk?.append_only_triggers, anon_readable: chk?.anon_readable?.length } });
      const rep = body && typeof body.report === "object" && body.report ? body.report : null;
      if (rep) {
        const codes = (x) => (Array.isArray(x) ? x : []).map(String).filter((c) => /^[a-z0-9_]{2,40}$/.test(c)).slice(0, 30);
        const bool = (x) => (typeof x === "boolean" ? x : null);
        const detail = { probes: Math.max(0, Math.min(200, Number(rep.probes) || 0)), failed: codes(rep.failed), npm_audit_ok: bool(rep.npm_audit_ok), v1_freeze_ok: bool(rep.v1_freeze_ok) };
        await audit({ check_name: "sentinel_outside", ok: detail.failed.length === 0 && detail.npm_audit_ok !== false && detail.v1_freeze_ok !== false, detail });
      }
      const isolate = [...new Set((Array.isArray(body?.isolate) ? body.isolate : []).filter((r) => ["go", "verify", "pulse", "ingest"].includes(r)))];
      for (const r of isolate) {
        await db(`v2_flags?name=eq.${r}`, { method: "PATCH", body: JSON.stringify({ enabled: false, reason: "sentinel_isolated", updated_at: new Date().toISOString() }), headers: { prefer: "return=minimal" } });
        await audit({ check_name: "isolate", ok: false, detail: { route: r }, action: `isolate:${r}` });
      }
      if (isolate.length) flags = { at: 0, v: flags.v };
      return out({ ok, tables: chk?.tables ?? null, rls_forced: chk?.rls_forced ?? null, append_only: chk?.append_only_triggers ?? null, isolated: isolate });
    }
    return fail(route, "not_found", 404);
  } catch {
    return fail(route, "unavailable", 503);
  }
}

if (typeof Deno !== "undefined") Deno.serve(handle);
