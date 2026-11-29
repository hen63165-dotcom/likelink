// 🔧 radar-v2's plumbing, shared by every route: the environment, keys derived from the machine
// secret (HKDF, V2's own salt — never published, never a key someone can test guesses of offline),
// the service-role database calls (v2_* tables only), the answer builder that keeps a fixed set of
// headers, the request-size limit, and the visitor's daily-salted hash (never the IP itself).
import { publicError } from "./public.js";
import { seal, open } from "./webpush.js";

export const SITE = "https://likelink2.vercel.app";
export const enc = new TextEncoder();
export const env = (k) => (typeof Deno !== "undefined" ? Deno.env.get(k) : globalThis.process?.env?.[k]) || "";
export const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
export const sha256hex = async (t) => hex(await crypto.subtle.digest("SHA-256", enc.encode(t)));
export const randomId = (n = 18) => { const b = crypto.getRandomValues(new Uint8Array(n)); return btoa(String.fromCharCode(...b)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""); };

const SALT = "likelink-radar-v2|edge|2026-11-29";
const keys = new Map();
async function derive(info, algo, usages) {
  const id = `${info}|${algo.name}`;
  if (!keys.has(id)) {
    const base = await crypto.subtle.importKey("raw", enc.encode(env("AUTOPILOT_SECRET")), "HKDF", false, ["deriveKey"]);
    keys.set(id, await crypto.subtle.deriveKey({ name: "HKDF", hash: "SHA-256", salt: enc.encode(SALT), info: enc.encode(info) }, base, algo, false, usages));
  }
  return keys.get(id);
}
const macWith = (info) => async (t) => new Uint8Array(await crypto.subtle.sign("HMAC", await derive(info, { name: "HMAC", hash: "SHA-256", length: 256 }, ["sign"]), enc.encode(t)));
/** The links' and visitors' key (unchanged since 29.11: every issued link keeps working). */
export const hmac = macWith("token");
/** The sessions' key: a cookie signed with it cannot be made without the machine secret. */
export const sessionMac = macWith("session");
/** The paid lists' canary watermark key (row order, basket order, CSV references): its own HKDF info. */
export const watermarkMac = macWith("watermark");
const sealKey = () => derive("seal", { name: "AES-GCM", length: 256 }, ["encrypt", "decrypt"]);
export const sealText = async (t) => seal(await sealKey(), t);
export const openText = async (t) => open(await sealKey(), t);

export async function visitorHash(req) {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "";
  const ua = req.headers.get("user-agent") || "";
  return hex(await hmac(`visit|${new Date().toISOString().slice(0, 10)}|${ip}|${ua}`)).slice(0, 32);
}

/** The service-role REST call. A failure is "db", never the database's own words. */
export async function db(path, init = {}) {
  const res = await fetch(`${env("SUPABASE_URL")}/rest/v1/${path}`, { ...init, headers: { apikey: env("SUPABASE_SERVICE_ROLE_KEY"), authorization: `Bearer ${env("SUPABASE_SERVICE_ROLE_KEY")}`, "content-type": "application/json", ...(init.headers || {}) } });
  if (!res.ok) throw new Error("db");
  const t = await res.text();
  return t ? JSON.parse(t) : null;
}
export const post = (table, row, prefer = "return=minimal") => db(table, { method: "POST", body: JSON.stringify(row), headers: { prefer } });
export const patch = (path, row, prefer = "return=minimal") => db(path, { method: "PATCH", body: JSON.stringify(row), headers: { prefer } });

// Channel secrets kept in Supabase Vault (radar-v2/supabase/v2_telegram.sql): read through one service-role-only
// function, cached per instance for 10 minutes. A failed read is "" (the channel then reads as not connected).
const VAULT_CACHE = new Map();
export async function vaultSecret(name, fetchDb = db) {
  const hit = VAULT_CACHE.get(name);
  if (hit && Date.now() - hit.at < 600_000) return hit.v;
  let v = "";
  try { const r = await fetchDb("rpc/v2_channel_secret", { method: "POST", body: JSON.stringify({ n: name }) }); v = typeof r === "string" ? r : ""; } catch { v = ""; }
  VAULT_CACHE.set(name, { v, at: Date.now() });
  return v;
}
/** The Telegram bot and chat V2 posts with: the function's environment first, else the owner's own bot copied into
 *  the vault (29.11, @likelink_deals). Never logged, never in an answer. */
export async function telegramCreds(fetchDb = db) {
  const bot = env("BRAND_TELEGRAM_BOT") || (await vaultSecret("v2_tg_bot", fetchDb));
  const chat = env("BRAND_TELEGRAM_CHAT") || (await vaultSecret("v2_tg_chat", fetchDb));
  return { bot, chat };
}

export async function config(name) {
  const [r] = (await db(`v2_config?name=eq.${name}&select=value`)) || [];
  return r?.value ?? null;
}
export const setConfig = (name, value) => db("v2_config?on_conflict=name", { method: "POST", body: JSON.stringify({ name, value, updated_at: new Date().toISOString() }), headers: { prefer: "resolution=merge-duplicates,return=minimal" } });

const BASE_HEADERS = { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", "x-robots-tag": "noindex", "x-content-type-options": "nosniff", "referrer-policy": "no-referrer" };
export const out = (body, status = 200, extra = {}) => {
  const h = new Headers({ ...BASE_HEADERS });
  for (const [k, v] of Object.entries(extra)) {
    if (Array.isArray(v)) for (const x of v) h.append(k, x); else if (v != null) h.set(k, v);
  }
  return new Response(JSON.stringify(body), { status, headers: h });
};
export const fail = (route, code, status, extra = {}) => { console.log(JSON.stringify({ route, code })); return out(publicError(code), status, extra); };

/** The body, at most `max` bytes, as text (null when larger or unreadable). */
export async function bodyText(req, max = 16_384) {
  const len = Number(req.headers.get("content-length") || 0);
  if (len > max) return null;
  try { const t = await req.text(); return t.length > max ? null : t; } catch { return null; }
}
export async function bodyJson(req, max) {
  const t = await bodyText(req, max);
  if (t == null) return null;
  try { const j = JSON.parse(t || "{}"); return j && typeof j === "object" && !Array.isArray(j) ? j : null; } catch { return null; }
}

/** A write that a cookie authorises must come from the site's own pages (with SameSite=Strict, two locks). */
export const sameSite = (req) => req.headers.get("origin") === SITE || req.headers.get("sec-fetch-site") === "same-origin";
export const cron = (req) => env("AUTOPILOT_SECRET").length >= 8 && req.headers.get("authorization") === `Bearer ${env("AUTOPILOT_SECRET")}`;
