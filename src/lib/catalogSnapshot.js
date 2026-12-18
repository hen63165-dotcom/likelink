/**
 * Catalog snapshot — the storefront keeps working when the cloud does not.
 *
 * public/snapshot/kv.json holds a copy of the public storefront rows (products
 * the public site lists, the creators' public profiles, recorded click/view
 * events), taken from the same `kv` table, with the time it was taken. When a
 * live read of one of those keys fails (the cloud is down, restricted or
 * unreachable), storage.get serves the copy instead of an empty site.
 *
 * Rules:
 *   • Only after a FAILED read. A live answer always wins, even an empty one.
 *   • A key served from the snapshot is read-only for this visit: it never
 *     becomes a write (the same rule as kvReadGuard on the server).
 *   • Media served by our own cloud (the media proxy, Supabase Storage) is
 *     unreachable in the same outage, so it is dropped from snapshot rows
 *     instead of rendering broken players.
 *   • The site says it is showing a copy, and from when (snapshotTakenAt).
 */

import { evidenceDay } from "./growth/dailyTrendEvidence.js";

// Under the site's base path, so the GitHub Pages mirror (/likelink/) finds it too.
const BASE = String((typeof import.meta !== "undefined" && import.meta.env && import.meta.env.BASE_URL) || "/").replace(/\/+$/, "");
export const SNAPSHOT_URL = `${BASE}/snapshot/kv.json`;

export const SNAPSHOT_KEYS = Object.freeze(["marketplace:products", "marketplace:marketers", "marketplace:clicks", "marketplace:collections", "marketplace:videos"]);

const KEYS = new Set(SNAPSHOT_KEYS);
const served = new Set();
let pending = null;
let takenAt = null;

/** A URL our own cloud serves (media proxy or Supabase Storage). */
export function isCloudMediaUrl(url) {
  const s = String(url || "");
  return /[?&]mode=media(&|$)/.test(s) || /\.supabase\.co\/storage\//.test(s);
}

/** Drop media our cloud would serve; everything else stays exactly as stored. */
export function withoutCloudMedia(key, value) {
  if (!Array.isArray(value)) return value;
  if (key === "marketplace:videos") {
    return value.filter((v) => !isCloudMediaUrl(v?.videoUrl) && !isCloudMediaUrl(v?.url));
  }
  if (key === "marketplace:products") {
    return value.map((p) => {
      if (!p || typeof p !== "object") return p;
      const out = { ...p };
      for (const f of ["videoUrl", "videoPoster"]) if (isCloudMediaUrl(out[f])) out[f] = null;
      if (isCloudMediaUrl(out.image)) out.image = "";
      return out;
    });
  }
  return value;
}

// The outage fallback keeps its original copy and write guard. Only the
// daily edit can revalidate its proof, at most once per interval per tab.
let firstReadAt = null;
let proofRead = null;
function requestCopy(fetchImpl) {
  const doFetch = fetchImpl || (typeof fetch === "function" ? fetch : null);
  return Promise.resolve().then(() => doFetch(SNAPSHOT_URL, { cache: "no-cache" }))
    .then(res => res?.ok ? res.json() : null)
    .then(doc => doc?.keys && typeof doc.keys === "object" ? doc : null)
    .catch(() => null);
}

function loadSnapshot(fetchImpl, now = Date.now()) {
  if (!pending) {
    firstReadAt = now;
    pending = requestCopy(fetchImpl);
  }
  return pending;
}

function loadDailyCopy(fetchImpl, now) {
  const initial = loadSnapshot(fetchImpl, now);
  const day = evidenceDay(now);
  const prior = proofRead;
  if (prior && day === prior.day && (prior.busy || (now >= prior.at && now < prior.retryAt))) return prior.task;
  const share = !prior && day === evidenceDay(firstReadAt) && now >= firstReadAt && now-firstReadAt < 60_000;
  const entry = { at: now, day, busy: true };
  entry.task = (share ? initial : requestCopy(fetchImpl)).then(doc => {
    const ok = Array.isArray(doc?.keys?.["marketplace:products"]) && Array.isArray(doc?.keys?.["marketplace:marketers"]);
    entry.busy = false;
    entry.retryAt = now + (ok ? 30 : 1) * 60_000;
    return doc;
  });
  proofRead = entry;
  return entry.task;
}

/**
 * The snapshot value for `key` (parsed JSON), or null when the key is not a
 * public storefront key or the snapshot has no copy of it.
 */
export async function snapshotGet(key, { fetchImpl, quiet = false } = {}) {
  if (!KEYS.has(key)) return null;
  const doc = await loadSnapshot(fetchImpl);
  if (!doc || !(key in doc.keys)) return null;
  served.add(key);
  // A quiet read (an automated check reading the copy on purpose) keeps the key read-only but
  // leaves the "showing a copy" notice to real outages.
  if (!quiet) takenAt = doc.takenAt || takenAt;
  return withoutCloudMedia(key, doc.keys[key]);
}

/** Read today's evidence from the deployment's own public copy. This does not
 * answer the live catalog from the copy, so it must not mark a key read-only. */
export async function snapshotProofProducts({ fetchImpl } = {}) {
  const doc = await loadSnapshot(fetchImpl);
  const rows = doc?.keys?.["marketplace:products"];
  return Array.isArray(rows) ? rows.filter((p) => p?.dailyTrendEvidence) : [];
}

/** Same cached public copy, with explicit availability and single business
 * attribution. A missing or ambiguous owner may not grant promotion authority.
 * Attribution is not proof that the merchant paid a commission. */
export async function snapshotDailyEditData({ fetchImpl, now = Date.now() } = {}) {
  const doc = await loadDailyCopy(fetchImpl, now);
  const rows = doc?.keys?.["marketplace:products"];
  const marketers = doc?.keys?.["marketplace:marketers"];
  if (!Array.isArray(rows) || !Array.isArray(marketers)) return { available: false, ownerId: null, products: [] };
  const owners = marketers.filter(m => typeof m?.id === "string" && m.id && m.slug === "alyostyle");
  const ownerId = owners.length === 1 ? owners[0].id : null;
  // Keep the whole copy for shared-link and ambiguous-ID checks, even when
  // another record has no receipt of its own. Still one cached static read.
  return { available: true, ownerId, products: rows };
}

/** True once `key` was answered from the snapshot during this visit. */
export function servedFromSnapshot(key) {
  return served.has(key);
}

/** When the snapshot being shown was taken (ISO string), or null when live. */
export function snapshotTakenAt() {
  return served.size ? takenAt : null;
}

/**
 * True when an error says our cloud could not answer at all (a restricted
 * project, a network failure), as opposed to a real answer such as "wrong
 * password". Used to show visitors a calm message instead of the raw error.
 */
export function isCloudUnavailable(error) {
  const text = String(error?.message || error?.error || error || "");
  // "402" also inside codes like store_http_402 ("_" is a word character, so \b would miss it).
  return /restricted|exceed_\w*quota|(^|\D)402(\D|$)|failed to fetch|load failed|networkerror|network request failed/i.test(text);
}

/** What a visitor is told while studio sign-up and login cannot reach the cloud. */
export const CLOUD_PAUSED_HE = "פתיחת סטודיו וכניסה לסטודיו חוזרות בקרוב, אנחנו בתחזוקה קצרה. בינתיים אפשר לגלוש באתר ולקנות דרך הקישורים כרגיל.";

/** Test hook: forget what this module loaded and served. */
export function resetSnapshotForTests() {
  pending = null;
  proofRead = null;
  firstReadAt = null;
  takenAt = null;
  served.clear();
}
