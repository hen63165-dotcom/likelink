// The radar door's quiet watch (server only). Every public request of mode=radar-board passes a per-visitor rate
// limit; unusual reading patterns are noted in the server-only kv key `radar:watch`, with a salted daily hash of
// the visitor (never an address) and the kind of pattern. What counts as unusual, and any extra markers, come only
// from the server-only kv key `radar:watch:config`; without it the watch notes nothing and answers stay exactly as
// they are. The visitor's answer never says whether anything was noted.
import { createHash } from "node:crypto";
import { clientIp, createRateLimiter } from "./botGuard.mjs";

export const WATCH_KEY = "radar:watch";
export const WATCH_CONFIG_KEY = "radar:watch:config";
export const DOOR_RATE = Object.freeze({ windowMs: 60_000, max: 60 });
const KEEP = 300;

/** The config as the watch uses it: numbers bounded, lists of short tokens only; anything else is ignored. */
export function watchConfig(raw) {
  if (!raw || typeof raw !== "object" || raw.on !== true) return null;
  const n = (v, lo, hi) => (Number.isFinite(Number(v)) ? Math.max(lo, Math.min(hi, Math.floor(Number(v)))) : null);
  const tokens = (v) => (Array.isArray(v) ? v.map(String).filter((t) => /^[0-9a-z_-]{4,64}$/i.test(t)).slice(0, 50) : []);
  const extra = raw.extra && typeof raw.extra === "object" && !Array.isArray(raw.extra)
    ? Object.fromEntries(Object.entries(raw.extra).filter(([k, v]) => /^[a-z][a-zA-Z0-9_]{1,30}$/.test(k) && typeof v === "string" && v.length <= 300).slice(0, 5))
    : {};
  return { windowMs: n(raw.windowMs, 10_000, 86_400_000) || 600_000, reads: n(raw.reads, 5, 100_000), misses: n(raw.misses, 2, 10_000), marks: tokens(raw.marks), extra, maxWrites: n(raw.maxWrites, 1, 500) || 30 };
}

export function createRadarWatch({ kvGet, kvSet, now = () => Date.now(), salt = () => process.env.AUTOPILOT_SECRET || "" } = {}) {
  const limit = createRateLimiter({ ...DOOR_RATE, now });
  const seen = new Map(); // visitor|kind → { n, since, noted }
  let cfg = { at: 0, v: null };
  let writes = { hour: 0, n: 0 };

  const config = async () => {
    if (now() - cfg.at < 10 * 60_000) return cfg.v;
    let raw = null;
    try { raw = await kvGet(WATCH_CONFIG_KEY, null); } catch { raw = null; }
    cfg = { at: now(), v: watchConfig(raw) };
    return cfg.v;
  };
  const who = (req) => createHash("sha256").update(`watch|${new Date(now()).toISOString().slice(0, 10)}|${salt()}|${clientIp(req)}`).digest("hex").slice(0, 24);

  async function note(visitor, kind, op, c) {
    const hour = Math.floor(now() / 3_600_000);
    if (writes.hour !== hour) writes = { hour, n: 0 };
    if (writes.n >= c.maxWrites) return;
    writes.n += 1;
    try {
      const list = (await kvGet(WATCH_KEY, [])) || [];
      const next = [...(Array.isArray(list) ? list : []), { at: new Date(now()).toISOString(), kind, op: String(op || "board").slice(0, 20), who: visitor }].slice(-KEEP);
      await kvSet(WATCH_KEY, next);
    } catch { /* a note that could not be written changes nothing for the visitor */ }
  }

  function count(visitor, kind, c) {
    const k = `${visitor}|${kind}`;
    const t = now();
    let e = seen.get(k);
    if (!e || t - e.since > c.windowMs) e = { n: 0, since: t, noted: false };
    e.n += 1;
    seen.delete(k); seen.set(k, e);
    if (seen.size > 5000) seen.delete(seen.keys().next().value);
    return e;
  }

  return {
    /** The rate limit for one public request: null when allowed, else the answer to send. */
    gate(req) {
      const v = limit(`door|${clientIp(req)}`);
      return v.allowed ? null : { status: 429, retryAfter: v.retryAfter };
    },
    /** Extra fields the config asks the locked answer to carry (none without a config). */
    async extra() {
      const c = await config();
      return c ? c.extra : {};
    },
    /** Notes a request's pattern when the config's lines are crossed; never changes the answer. */
    async seen(req, { op = "", miss = false, token = "", limited = false } = {}) {
      const c = await config();
      if (!c) return;
      const visitor = who(req);
      const hits = [];
      if (limited) hits.push("rate");
      if (token && c.marks.includes(String(token))) hits.push("mark");
      if (c.reads) { const e = count(visitor, "reads", c); if (e.n >= c.reads && !e.noted) { e.noted = true; hits.push("reads"); } }
      if (miss && c.misses) { const e = count(visitor, "misses", c); if (e.n >= c.misses && !e.noted) { e.noted = true; hits.push("misses"); } }
      for (const kind of hits) await note(visitor, kind, op, c);
    },
  };
}
