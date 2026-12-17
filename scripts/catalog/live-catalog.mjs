// The catalog a build publishes (product pages, the sitemap, the Pinterest
// feed): the shipped copy (public/snapshot/kv.json) plus every product the
// live cloud lists that the copy does not have yet.
//
// Why (2026-11-03): the copy holds 5 products while the cloud lists ~70, so
// Google, WhatsApp/Facebook previews and Pinterest saw only 5 product pages;
// every other /p/<id> answered the home page's head (canonical "/"), a copy of
// the home page to a search engine.
//
// The read is the browser's own: the public anon key and the allowlisted kv
// rows (RLS), nothing private. The copy's records win for the ids it has (they
// are the checked ones); the cloud only adds. Whatever is published still goes
// through buildPublicGraph (approved, attributed, promotable) in the caller.
// A failed read never fails the build: it answers the copy alone, with why.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { CLOUD } from "../../src/constants/cloud.js";

export const LIVE_KEYS = Object.freeze(["marketplace:products", "marketplace:marketers"]);

function cloudOf(env = process.env) {
  const url = String(CLOUD?.url || env.VITE_SUPABASE_URL || "").replace(/\/+$/, "");
  const anonKey = String(CLOUD?.anonKey || env.VITE_SUPABASE_ANON_KEY || "");
  return url && anonKey ? { url, anonKey } : null;
}

// One read per build (the owner, 3.12: the free plan's 5 GB of egress). A site deploy ran three
// readers of the same 1 MB rows (product pages, the Pinterest feed, the WhatsApp kit): the first
// read is kept for the next 20 minutes in node_modules/.cache (never in dist/, never shipped) and
// the others reuse it. A Vercel preview build publishes from the copy alone (production reads live).
export const CACHE_MS = 20 * 60_000;
export const CACHE_FILE = fileURLToPath(new URL("../../node_modules/.cache/likelink/live-catalog.json", import.meta.url));

// 6.12: the host restores node_modules between builds, so a build seven minutes after another read the earlier
// build's copy and published the cloud's prices from before the day's price sync (a product page kept ₪35.54 after
// the cloud said ₪45.59). The copy now serves only the build that made it, when the build names itself.
export function buildIdOf(env = process.env) {
  if (env.VERCEL_DEPLOYMENT_ID) return `vercel:${env.VERCEL_DEPLOYMENT_ID}`;
  if (env.VERCEL_URL) return `vercel:${env.VERCEL_URL}`;
  if (env.GITHUB_RUN_ID) return `gh:${env.GITHUB_RUN_ID}.${env.GITHUB_RUN_ATTEMPT || 1}`;
  if (env.DEPLOY_ID) return `netlify:${env.DEPLOY_ID}`;
  return "";
}

function readCache(file, now, build = "") {
  try {
    const doc = JSON.parse(readFileSync(file, "utf8"));
    const age = now - Number(doc?.at);
    if (!(age >= 0 && age < CACHE_MS) || !Array.isArray(doc?.keys?.["marketplace:products"])) return null;
    if (build && doc?.build !== build) return null;
    return { ok: true, keys: doc.keys, raw: doc.raw || {}, cached: true };
  } catch {
    return null;
  }
}

function writeCache(file, keys, now, build = "", raw = {}) {
  try {
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, JSON.stringify({ at: now, build, keys, raw }));
  } catch { /* a read-only disk: the next reader asks again */ }
}

/** The live rows of LIVE_KEYS: { ok, keys } or { ok: false, reason }. Never throws.
 *  Called with no fetchImpl (a real build), it shares one read per 20 minutes (CACHE_FILE). */
export async function loadLiveKeys(opts = {}) {
  const real = opts.fetchImpl === undefined;
  const env = opts.env || process.env;
  const cacheFile = opts.cacheFile !== undefined ? opts.cacheFile : (real && env.LIVE_CATALOG_CACHE !== "0" ? CACHE_FILE : null);
  const now = Number.isFinite(opts.now) ? opts.now : Date.now();
  if ((opts.preview !== undefined ? opts.preview : real) && env.VERCEL_ENV === "preview") return { ok: false, reason: "preview_build" };
  // 16.12 (the 402): a test build (CI, a Netlify deploy preview) never needs the live rows; each one read
  // ~1.1 MB from the database, six or more per push. The production builds still read them.
  if (real && (env.LIVE_CATALOG_READ === "0" || ["deploy-preview", "branch-deploy"].includes(env.CONTEXT))) return { ok: false, reason: "test_build" };
  const build = buildIdOf(env);
  if (cacheFile) {
    const hit = readCache(cacheFile, now, build);
    if (hit) return hit;
  }
  const live = await readLive(opts);
  if (live.ok && cacheFile) writeCache(cacheFile, live.keys, now, build, live.raw);
  return live;
}

async function readLive({ fetchImpl = globalThis.fetch, cloud = cloudOf(), timeoutMs = 15000 } = {}) {
  if (!cloud || typeof fetchImpl !== "function") return { ok: false, reason: "no_cloud" };
  const list = LIVE_KEYS.map((k) => `"${k}"`).join(",");
  const url = `${cloud.url}/rest/v1/kv?select=key,value,updated_at&key=in.(${encodeURIComponent(list)})`;
  try {
    const res = await fetchImpl(url, {
      headers: { apikey: cloud.anonKey, Authorization: `Bearer ${cloud.anonKey}`, Accept: "application/json" },
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!res.ok) return { ok: false, reason: `http_${res.status}` };
    const rows = await res.json();
    const keys = {};
    const raw = {}; // the row exactly as stored, with its version: the build's CDN copy (public/kv, 16.12)
    for (const row of Array.isArray(rows) ? rows : []) {
      if (!LIVE_KEYS.includes(row?.key)) continue;
      if (typeof row.value === "string" && typeof row.updated_at === "string") raw[row.key] = { v: row.updated_at, value: row.value };
      try {
        const value = typeof row.value === "string" ? JSON.parse(row.value) : row.value;
        if (Array.isArray(value)) keys[row.key] = value;
      } catch { /* a broken row is skipped, never guessed */ }
    }
    if (!Array.isArray(keys["marketplace:products"])) return { ok: false, reason: "no_products" };
    return { ok: true, keys, raw };
  } catch (e) {
    return { ok: false, reason: e?.name === "TimeoutError" ? "timeout" : "network" };
  }
}

// The one thing the cloud decides over the copy: the trend radar's archive (src/lib/cloud/
// catalogArchive.js, the hot-only storefront). A product the radar archived in the cloud is not
// listed by the build either (no product page, sitemap entry or pin), and a product it restored
// is listed again; every other field of the copy's record stays as checked.
const ARCHIVE_FIELDS = ["status", "archivedAt", "archivedBy", "archivedReason", "restoredAt", "restoredBy"];
function withRadarStatus(record, cloud) {
  // The radar's daily archive and the Radar Guardian's (src/lib/guard/guardian.js) both decide the listing.
  const byMachine = (by) => by === "radar" || by === "guard";
  if (!cloud || (!byMachine(cloud.archivedBy) && !byMachine(cloud.restoredBy))) return record;
  const next = { ...record };
  for (const f of ARCHIVE_FIELDS) { if (cloud[f] === undefined) delete next[f]; else next[f] = cloud[f]; }
  return next;
}

/** The copy, with the live rows it does not have added (the copy wins for its own ids, except the radar's archive status). */
export function mergeCatalog(snapshotDoc, live) {
  const keys = { ...(snapshotDoc?.keys || {}) };
  let added = 0;
  let archived = 0;
  for (const k of LIVE_KEYS) {
    const fresh = live?.ok ? live.keys?.[k] : null;
    if (!Array.isArray(fresh)) continue;
    const base = Array.isArray(keys[k]) ? keys[k] : [];
    const have = new Set(base.map((x) => x?.id).filter(Boolean));
    const extra = fresh.filter((x) => x && x.id && !have.has(x.id));
    let kept = base;
    if (k === "marketplace:products") {
      added = extra.length;
      const byId = new Map(fresh.filter((x) => x && x.id).map((x) => [x.id, x]));
      kept = base.map((x) => withRadarStatus(x, byId.get(x?.id)));
      archived = kept.filter((x) => x?.status === "archived" && x.archivedBy === "radar").length;
    }
    keys[k] = [...kept, ...extra];
  }
  return { doc: { ...(snapshotDoc || {}), keys }, added, archived };
}

/** The catalog a build publishes: the copy merged with the live cloud. Never throws. */
export async function buildCatalog(snapshotDoc, opts = {}) {
  const live = await loadLiveKeys(opts);
  const { doc, added, archived } = mergeCatalog(snapshotDoc, live);
  return { doc, added, archived, live: live.ok ? "ok" : live.reason };
}

/** 16.12: the rows the build read, exactly as stored and with their version, as static files the site's CDN serves
 *  (dist/kv/<key>.json). The browser asks the database only for a row's version (a few bytes) and takes the row
 *  from here when the versions match; a changed row is read from the database as before. Public rows only. */
export const CDN_DIR = "kv";
export const cdnFileOf = (key) => `${key.replace(/[^a-z0-9]+/gi, "-")}.json`;
export function writeCdnCopies(distDir, raw = {}) {
  const out = [];
  for (const key of LIVE_KEYS) {
    const r = raw?.[key];
    if (!r || typeof r.v !== "string" || typeof r.value !== "string") continue;
    const file = `${distDir}/${CDN_DIR}/${cdnFileOf(key)}`;
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, JSON.stringify({ key, v: r.v, value: r.value }));
    out.push(key);
  }
  return out;
}
