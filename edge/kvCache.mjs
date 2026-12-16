// A version-checked cache for the few big kv rows the API reads again and again (16.12).
//
// Why: on 15–16.12 the project was restricted (402 on every request) and the logs of the next
// 24 hours showed ~450 full reads of `marketplace:products` (1 MB each), 66 of `radar:board`
// (1.2 MB) and more: about half a gigabyte of egress a day from rows that rarely change.
// One light-cron run reads the product list once per job, so the same megabyte left the
// database ten and twenty times within a minute.
//
// How: a GET of one of these rows first asks only its `updated_at` (a few bytes). When it equals
// the version this instance already holds, the stored answer is returned; otherwise the row is
// read in full and kept. The trigger on `kv` moves `updated_at` on every write, so a changed row
// is always read again. A failed or unusual probe passes the request through untouched: the
// cache can only save a read, never change an answer or turn a failure into a success.
export const BIG_KEYS = Object.freeze([
  "marketplace:products",
  "marketplace:marketers",
  "marketplace:site_campaigns",
  "radar:board",
  "catalog:prices:log",
]);
export const MAX_AGE_MS = 10 * 60 * 1000; // even an unchanged row is read in full again after this

const KV_GET = /\/rest\/v1\/kv\?key=eq\.([^&]+)&select=(value|value,updated_at)$/;

/** Which kv row this request reads in full, or null when the cache must not touch it. */
export function bigReadOf(input, init) {
  const url = typeof input === "string" ? input : input?.url;
  const method = String(init?.method || (typeof input === "object" && input?.method) || "GET").toUpperCase();
  if (method !== "GET" || typeof url !== "string") return null;
  const m = KV_GET.exec(url);
  if (!m) return null;
  let key;
  try { key = decodeURIComponent(m[1]); } catch { return null; }
  return BIG_KEYS.includes(key) ? { key, url, probe: url.replace(/&select=(value|value,updated_at)$/, "&select=updated_at") } : null;
}

/** Wrap a fetch with the cache. Returns the wrapped fetch and its counters. */
export function withKvCache(baseFetch, { now = () => Date.now() } = {}) {
  const held = new Map(); // url → { version, body, type, at }
  const stats = { probes: 0, hits: 0, fullReads: 0, passThrough: 0 };
  async function cachedFetch(input, init) {
    const big = bigReadOf(input, init);
    if (!big) return baseFetch(input, init);
    let version = null;
    try {
      stats.probes++;
      const p = await baseFetch(big.probe, { headers: init?.headers, signal: init?.signal });
      if (p.ok) {
        const rows = await p.json();
        if (Array.isArray(rows) && rows.length === 1 && typeof rows[0]?.updated_at === "string") version = rows[0].updated_at;
      }
    } catch { version = null; }
    const have = held.get(big.url);
    if (version && have && have.version === version && now() - have.at < MAX_AGE_MS) {
      stats.hits++;
      return new Response(have.body, { status: 200, headers: { "content-type": have.type } });
    }
    const res = await baseFetch(input, init);
    if (!version || !res.ok) { stats.passThrough++; return res; }
    const body = await res.text();
    const type = res.headers.get("content-type") || "application/json";
    stats.fullReads++;
    held.set(big.url, { version, body, type, at: now() });
    return new Response(body, { status: res.status, headers: { "content-type": type } });
  }
  return { fetch: cachedFetch, stats, held };
}

/** Install once on this runtime's global fetch (the edge bundle's entry). */
export function installKvCache(g = globalThis) {
  if (g.__likelinkKvCache || typeof g.fetch !== "function") return g.__likelinkKvCache || null;
  const c = withKvCache(g.fetch.bind(g));
  g.fetch = c.fetch;
  g.__likelinkKvCache = c;
  return c;
}
