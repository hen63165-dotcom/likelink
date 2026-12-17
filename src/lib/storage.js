/**
 * Storage adapter for Likelink.
 *
 * SHARED data (the public feed: marketers, products, clicks, sales, settings)
 * is stored in a Supabase Postgres table called `kv`.
 *
 * SECURITY UPGRADE 2.0 ("the genius layer"):
 *   • READS  → straight from Supabase with the anon key (public feed — fine).
 *   • WRITES → go through /api/store (server-side), which uses the
 *     SUPABASE_SERVICE_ROLE_KEY and enforces that money/config keys are
 *     admin-only. The browser can no longer forge sales or change fees by
 *     calling Supabase directly with the public key.
 *
 * PERSONAL data (which studio is logged in on *this* device) stays in
 * localStorage. There's no reason to sync that across devices.
 *
 * If Supabase env vars are missing, shared reads/writes fall back to
 * localStorage ONLY in local dev (so nothing crashes). In production a
 * missing config is a deployment error and we refuse silently.
 *
 * A failed read of a public storefront key is answered from the catalog
 * snapshot shipped with the build (catalogSnapshot.js); those keys then stay
 * read-only for the visit.
 */

import { supabase, supabaseConfigured } from "./supabaseClient.js";
import { getSessionToken } from "./auth.js";
import { servedFromSnapshot, snapshotGet } from "./catalogSnapshot.js";
import { cloudFailureKind, createBreaker, dedupe, READ_TIMEOUT_MS, withTimeout } from "./cloudBreaker.js";
import { sparesCloud } from "./automation.js";
import { withBase } from "./basePath.js";
import { BIG_PUBLIC_KEYS, versionedRead } from "./kvBrowserCache.js";

// While the cloud is known to be down (402 restricted, or unreachable), reads
// go straight to the shipped copy and writes fail fast (src/lib/cloudBreaker.js).
const breaker = createBreaker({ store: (() => { try { return typeof sessionStorage === "undefined" ? null : sessionStorage; } catch { return null; } })() });
const inflight = new Map();

/** { state: "ok" } or { state: "restricted" | "unreachable", since, until }: what the cloud did last. */
export function cloudStatus() {
  return breaker.status();
}

// A failed live read of a public storefront key falls back to the copy shipped
// with the build (src/lib/catalogSnapshot.js), so the site never goes empty.
// `quiet`: an automated check reading the copy on purpose (automation.js), never an outage, so no
// "paused" notice is shown for it.
async function snapshotFallback(key, { quiet = false } = {}) {
  const value = await snapshotGet(key, { quiet }).catch(() => null);
  return value == null ? null : { key, value: JSON.stringify(value), shared: true, snapshot: true };
}

const PREFIX = "sch:";
const scoped = (key, shared) => PREFIX + (shared ? "shared:" : "local:") + key;

// Keys that go through the server-side store gate (all SHARED writes).
// Local (non-shared) keys never leave the device.
const SENSITIVE_SHARED_KEYS = new Set([
  "marketplace:settings",
  "marketplace:sales",
  "marketplace:payouts",
  "marketplace:charges",
  "marketplace:notifications",
]);

function isLocalRuntime() {
  if (typeof window === "undefined") return true;
  const host = window.location.hostname || "";
  return host === "localhost" || host === "127.0.0.1" || host.endsWith(".local") || host === "0.0.0.0";
}

async function localGet(key, shared) {
  try {
    const raw = localStorage.getItem(scoped(key, shared));
    return raw !== null ? { key, value: raw, shared } : null;
  } catch (e) {
    console.error("storage.get (local) failed", key, e);
    return null;
  }
}

async function localSet(key, value, shared) {
  try {
    localStorage.setItem(scoped(key, shared), value);
    return { key, value, shared };
  } catch (e) {
    console.error("storage.set (local) failed", key, e);
    return null;
  }
}

// Keys that a signed-in creator writes from her own studio (non-sensitive):
// products, marketers, clicks, collections. These go through the server gate
// but don't require a signature.
const CLIENT_WRITABLE_KEYS = new Set([
  "marketplace:products",
  "marketplace:marketers",
  "marketplace:clicks",
  "marketplace:collections",
  "marketplace:charges",
  "marketplace:notifications",
]);

function readAdminToken() {
  try {
    return sessionStorage.getItem("ll_admin_token") || "";
  } catch {
    return "";
  }
}

async function serverSet(key, value, opts = {}) {
  // All shared writes go through the secure server gate.
  const payload = { key, value };
  if (opts.sale) payload.sale = opts.sale;
  if (opts.sig) payload.sig = opts.sig;
  if (opts.sigTs) payload.sigTs = opts.sigTs;
  if (opts.action) payload.action = opts.action;
  const body = JSON.stringify(payload);

  // Admin token when the admin panel is unlocked, else the creator's verified
  // Supabase session. The server merges only what this identity may change
  // (api/_utils/storeWritePolicy.mjs); anonymous shoppers can still log clicks.
  // An appended event (a view, a tap, a funnel step) goes without identity (opts.anonymous): the server then
  // appends it under the visitor's policy. With the admin token it would bypass the policy and replace the
  // whole list with the one event (a tab where /admin was unlocked would have erased the funnel; 4.12).
  const token = opts.anonymous ? "" : (readAdminToken() || (await getSessionToken().catch(() => null)) || "");
  const headers = { "content-type": "application/json" };
  if (token) headers.authorization = `Bearer ${token}`;

  const res = await fetch("/api/store", {
    method: "POST",
    headers,
    body,
    // A write that must outlive the page (a shopper's tap on "to the store"
    // opens the store in the same view inside Instagram/TikTok): the browser
    // finishes it after the page is gone. Browsers cap keepalive bodies at 64 KB.
    ...(opts.keepalive && body.length < 60_000 ? { keepalive: true } : {}),
    signal: AbortSignal.timeout(15000),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.ok) throw new Error(data.error || `store_http_${res.status}`);
  return { key, value, shared: true };
}

export const storage = {
  async get(key, shared = false) {
    if (!shared) return localGet(key, shared);

    if (!supabaseConfigured) {
      if (isLocalRuntime()) {
        console.warn(`[storage] Supabase not configured — "${key}" falling back to localStorage only in local dev.`);
        return localGet(key, shared);
      }

      console.warn(`[storage] Production-safe mode: refusing browser localStorage fallback for shared key "${key}" because Supabase is not configured.`);
      return snapshotFallback(key);
    }

    // Our own automated checks read the shipped copy, not the cloud (automation.js).
    if (sparesCloud()) return snapshotFallback(key, { quiet: true });

    // Known down: no doomed request per key, the shipped copy answers.
    if (breaker.isOpen()) return snapshotFallback(key);

    return dedupe(inflight, key, async () => {
      try {
        // No client retries: postgrest-js retries a network failure 3 times
        // (1 s + 2 s + 4 s), which kept a visitor on "טוען…" for ~8 s before
        // the shipped copy answered. The breaker is the retry policy here.
        // The big public rows: a few-byte version check, then the CDN or this browser's copy when it matches (16.12).
        if (BIG_PUBLIC_KEYS.includes(key)) {
          const run = (q) => withTimeout(typeof q.retry === "function" ? q.retry(false) : q, READ_TIMEOUT_MS, "kv_read");
          const got = await versionedRead(key, {
            probe: async () => { const { data, error } = await run(supabase.from("kv").select("updated_at").eq("key", key).maybeSingle()); if (error) throw error; return data ? data.updated_at : null; },
            full: async () => { const { data, error } = await run(supabase.from("kv").select("value,updated_at").eq("key", key).maybeSingle()); if (error) throw error; return data ? { value: data.value, v: data.updated_at } : null; },
            cdn: async (path) => { const r = await fetch(withBase(path), { cache: "no-cache" }); return r.ok ? r.json() : null; },
          });
          return got ? { key, value: got.value, shared: true } : null;
        }
        const query = supabase.from("kv").select("value").eq("key", key).maybeSingle();
        const { data, error } = await withTimeout(typeof query.retry === "function" ? query.retry(false) : query, READ_TIMEOUT_MS, "kv_read");
        if (error) throw error;
        return data ? { key, value: data.value, shared: true } : null;
      } catch (e) {
        const kind = cloudFailureKind(e);
        if (kind) {
          // One line per outage, not one per key; never the error object (it can carry request details).
          if (breaker.trip(kind, e?.message)) console.warn(`[storage] cloud ${kind} — serving the shipped catalog copy until ${new Date(breaker.status().until).toLocaleTimeString()}`);
        } else {
          console.error("storage.get (supabase) failed; refusing stale localStorage fallback in production", key, String(e?.message || e).slice(0, 160));
        }
        if (isLocalRuntime()) {
          return (await localGet(key, shared)) || snapshotFallback(key);
        }
        return snapshotFallback(key);
      }
    });
  },

  async set(key, value, shared = false, opts = {}) {
    if (!shared) return localSet(key, value, shared);

    // A copy is not the live data: what was read from the snapshot is never
    // written back (it would overwrite newer cloud rows once the cloud returns).
    if (servedFromSnapshot(key)) throw new Error("snapshot_read_only");

    if (!supabaseConfigured) {
      if (isLocalRuntime()) {
        console.warn(`[storage] Supabase not configured — "${key}" falling back to localStorage only in local dev.`);
        return localSet(key, value, shared);
      }

      console.warn(`[storage] Production-safe mode: refusing to write shared key "${key}" to browser localStorage because Supabase is not configured.`);
      return { key, value, shared: true };
    }

    // A restricted project refuses every write: say so now instead of waiting
    // for the same refusal (errorMessages.js maps "restricted" to CLOUD_PAUSED_HE).
    if (breaker.status().state === "restricted") throw new Error("cloud_restricted");

    // The secure path: writes go through the server gate.
    return serverSet(key, value, { keepalive: Boolean(opts?.keepalive), anonymous: Boolean(opts?.anonymous) });
  },

  // Internal/advanced: server-only admin write for sensitive keys.
  async adminSet(key, value, token) {
    if (!token) throw new Error("admin_token_required");
    const res = await fetch("/api/store", {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${token}` },
      body: JSON.stringify({ key, value }),
      signal: AbortSignal.timeout(15000),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.ok) throw new Error(data?.error || `store_http_${res.status}`);
    return { key, value, shared: true };
  },

  // Signed write for a creator self-reported sale. The server (/api/sign-sale)
  // validates ownership + range + rate-limit and returns { sale, sig, sigTs };
  // /api/store then verifies the signature before persisting.
  async signedSet(key, value, sale, sig, sigTs) {
    if (!sale || !sig || !sigTs) throw new Error("signed_sale_required");
    return serverSet(key, value, { sale, sig, sigTs });
  },

  // Exposed for tooling/sanity checks.
  isSensitiveKey(key) {
    return SENSITIVE_SHARED_KEYS.has(String(key || "").toLowerCase().trim());
  },
};
