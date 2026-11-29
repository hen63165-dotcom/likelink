// 📡 The radar-v2 Supabase Edge Function (stage 6) — PREPARED, NOT DEPLOYED. A new function beside
// `api`; it never calls `api`, never reads or writes V1's kv keys, and reads/writes only v2_* tables
// with the service role (Edge secrets SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY, set by Supabase for
// every function) and the machine secret AUTOPILOT_SECRET (cron auth; the token HMAC key is derived
// from it with HKDF, V2's own salt). Deployed only after the owner's go-live "כן".
import { GO, chooseArm, isHoneypot, limiter, pickDestination, rng, tokenOk, verifyView, withTracking } from "./core.js";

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
  const day = new Date().toISOString().slice(0, 10);
  return hex(await hmac(`visit|${day}|${ip}|${ua}`)).slice(0, 32);
}

async function db(path, init = {}) {
  const res = await fetch(`${env("SUPABASE_URL")}/rest/v1/${path}`, { ...init, headers: { apikey: env("SUPABASE_SERVICE_ROLE_KEY"), authorization: `Bearer ${env("SUPABASE_SERVICE_ROLE_KEY")}`, "content-type": "application/json", ...(init.headers || {}) } });
  if (!res.ok) throw new Error(`db ${res.status}`);
  return res.status === 204 ? null : res.json();
}
const json = (body, status = 200, extra = {}) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", "cache-control": "no-store", "x-robots-tag": "noindex", ...extra } });

export async function handle(req) {
  const url = new URL(req.url);
  const path = url.pathname.replace(/^\/functions\/v1\/radar-v2/, "") || "/";
  const who = await visitorHash(req);
  if (isHoneypot(path)) {
    lim.block(who);
    try { await db("v2_honeypot_hits", { method: "POST", body: JSON.stringify({ path, visitor_hash: who }), headers: { prefer: "return=minimal" } }); } catch { /* a failed note never opens the door */ }
    return json({ error: "not_found" }, 404);
  }
  const gate = lim.take(who);
  if (!gate.ok) return json({ error: gate.why === "blocked" ? "blocked" : "slow_down" }, 429, { "retry-after": "60" });

  // The smart link.
  const go = /^\/go\/([a-z2-9]{12})$/.exec(path);
  if (go) {
    const token = go[1];
    if (!(await tokenOk(token, hmac))) return json({ error: "unknown_link" }, 404);
    const [t] = await db(`v2_attribution_tokens?token=eq.${token}&active=is.true&select=token,channel,destinations,arms`);
    if (!t) return json({ error: "unknown_link" }, 404);
    const dest = pickDestination(t.destinations);
    if (!dest) return json({ error: "no_store_available" }, 503);
    const arm = Array.isArray(t.arms) && t.arms.length ? chooseArm(t.arms, rng(Date.now() ^ parseInt(who.slice(0, 8), 16))) : null;
    const to = withTracking(dest.url, { token, channel: t.channel });
    const bot = /bot|crawl|spider|preview|facebookexternalhit|whatsapp|telegram/i.test(req.headers.get("user-agent") || "");
    if (!bot) {
      try { await db("v2_conversion_events", { method: "POST", body: JSON.stringify({ token, type: "click", arm, source: "go", truth: "MEASURED", session_hash: who }), headers: { prefer: "return=minimal" } }); } catch { /* the redirect never waits on the note */ }
    }
    return new Response(null, { status: 302, headers: { location: to, "cache-control": "no-store", "referrer-policy": "no-referrer" } });
  }

  // The proof of one sealed day (or one claim inside an already revealed book).
  const ver = /^\/api\/v2\/verify\/(\d{4}-\d{2}-\d{2})$/.exec(path);
  if (ver) {
    const [e] = await db(`v2_ledger?d=eq.${ver[1]}&select=d,root,prev,chain,books,ots,sig,revealed`);
    const book = url.searchParams.get("book");
    const line = url.searchParams.get("line");
    return json(verifyView(e || null, { book: /^[gawvk]\d{0,2}$/.test(book || "") ? book : null, line: line ? line.slice(0, 400) : null }), e ? 200 : 404, { "access-control-allow-origin": "*" });
  }

  // The machine's own write: the daily run sends what it sealed (cron auth only).
  if (path === "/api/v2/ingest" && req.method === "POST") {
    if (req.headers.get("authorization") !== `Bearer ${env("AUTOPILOT_SECRET")}`) return json({ error: "unauthorized" }, 401);
    const body = await req.json();
    const rows = Array.isArray(body?.ledger) ? body.ledger : [];
    if (rows.length) await db("v2_ledger?on_conflict=d", { method: "POST", body: JSON.stringify(rows), headers: { prefer: "resolution=ignore-duplicates,return=minimal" } });
    return json({ ok: true, ledger: rows.length });
  }
  return json({ error: "not_found", minClicks: GO.minClicks }, 404);
}

if (typeof Deno !== "undefined") Deno.serve(handle);
