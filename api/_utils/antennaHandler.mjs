// 📡 /api/store?mode=link — the antenna's smart links (src/lib/antenna/antenna.js).
//   POST op=create {url}      → a short link /k/<code> for the creator's OWN store link, and a manage token shown once
//   GET  op=go&c=<code>        → 302 to exactly the link the creator pasted; one anonymous count (a person, once a day)
//   GET  op=stats&c=&t=<token> → that link's own daily counts, for its creator only
// The forward never waits on the count, never reads or changes the creator's link, and goes only to a store address
// (never an open redirect). A visitor is 24 hex of SHA-256 over the day, a server secret, the address and the browser;
// the address itself is never kept. Server-only kv: `antenna:links`, `antenna:clicks:<Israel day>`.
// Dispatched from api/store.mjs (12-function limit).
import crypto from "node:crypto";
import { ANTENNA, CODE, addLink, addPress, codeFrom, itemOf, linkStats, targetOf } from "../../src/lib/antenna/antenna.js";
import { countable, israelDay } from "../../src/lib/growth/clickLedger.js";
import { clientIp, createRateLimiter } from "./botGuard.mjs";
import { readBody } from "./readBody.mjs";

export const LINKS_KEY = "antenna:links";
export const clicksKey = (day) => `antenna:clicks:${day}`;
export const SHORT_BASE = "https://likelink.ai/k/"; // the main address (16.12); old /k/ links forward from the old host

const header = (req, name) => {
  const h = req?.headers || {};
  return String((typeof h.get === "function" ? h.get(name) : h[name] || h[name.toLowerCase()]) || "");
};
const send = (res, status, obj) => {
  res.statusCode = status;
  res.setHeader("content-type", "application/json; charset=utf-8");
  res.setHeader("cache-control", "no-store");
  res.setHeader("access-control-allow-origin", "*");
  res.end(JSON.stringify(obj));
};
const notFound = (res) => { res.statusCode = 404; res.setHeader("content-type", "text/plain; charset=utf-8"); res.setHeader("cache-control", "no-store"); res.end("not found"); };
const sha = (s) => crypto.createHash("sha256").update(String(s)).digest("hex");

export function createAntennaHandler({ read, swap, env = process.env, now = () => Date.now(), random = (n) => crypto.randomBytes(n), resolveItem = null, limiter = createRateLimiter({ windowMs: 60_000, max: 10 }) } = {}) {
  async function update(key, change, attempts = 4) {
    for (let i = 0; i < attempts; i++) {
      const cur = await read(key);
      if (!cur?.ok) return { ok: false };
      const out = change(cur.value);
      if (!out) return { ok: true, changed: false };
      if (await swap(key, out, cur.version)) return { ok: true, changed: true };
    }
    return { ok: false };
  }

  return async function antennaHandler(req, res) {
    const url = new URL(req.url, "https://x");
    const op = url.searchParams.get("op") || "";
    const method = String(req.method || "GET").toUpperCase();

    if (op === "go" && (method === "GET" || method === "HEAD")) {
      const code = String(url.searchParams.get("c") || "");
      if (!CODE.test(code)) return notFound(res);
      const cur = await read(LINKS_KEY).catch(() => null);
      const link = cur?.ok ? cur.value?.links?.[code] : null;
      const to = targetOf(link?.to);
      if (!to) return notFound(res);
      const t = now();
      if (countable({ method, ua: header(req, "user-agent"), purpose: header(req, "purpose") || header(req, "sec-purpose") })) {
        const visitor = sha(`likelink-antenna|${israelDay(t)}|${env.AUTOPILOT_SECRET || ""}|${clientIp(req)}|${header(req, "user-agent")}`).slice(0, 24);
        try { await update(clicksKey(israelDay(t)), (day) => { const r = addPress(day, { code, visitor }); return r.counted ? r.day : null; }, 3); } catch { /* the forward never waits on the count */ }
      }
      res.statusCode = 302;
      res.setHeader("Location", to);
      res.setHeader("cache-control", "no-store, max-age=0");
      res.setHeader("referrer-policy", "no-referrer");
      res.setHeader("x-robots-tag", "noindex");
      return res.end();
    }

    if (op === "create" && method === "POST") {
      if (!limiter(clientIp(req)).allowed) return send(res, 429, { ok: false, error: "rate_limited" });
      const body = await readBody(req).catch(() => ({}));
      const to = targetOf(body?.url);
      if (!to) return send(res, 400, { ok: false, error: "store_link_required", message: "A store link (AliExpress, Amazon, Temu, Shein, eBay, Etsy…) over https." });
      let item = itemOf(to);
      if (!item && resolveItem) { try { item = await resolveItem(to); } catch { item = null; } }
      const token = Buffer.from(random(24)).toString("base64url");
      let code = null;
      const done = await update(LINKS_KEY, (store) => {
        for (let i = 0; i < 5; i++) {
          const c = codeFrom(random(ANTENNA.codeLength));
          const r = addLink(store, c, { to, item: item || null, host: new URL(to).hostname, at: new Date(now()).toISOString(), owner: sha(token) });
          if (r.added) { code = c; return r.store; }
        }
        return null;
      });
      if (!done.ok || !code) return send(res, 503, { ok: false, error: "try_again" });
      return send(res, 201, { ok: true, code, short: `${SHORT_BASE}${code}`, to, item: item || null, token, stats: `/api/store?mode=link&op=stats&c=${code}&t=${token}` });
    }

    if (op === "stats" && method === "GET") {
      const code = String(url.searchParams.get("c") || "");
      const token = String(url.searchParams.get("t") || "");
      if (!CODE.test(code) || !token) return notFound(res);
      const cur = await read(LINKS_KEY).catch(() => null);
      const link = cur?.ok ? cur.value?.links?.[code] : null;
      if (!link || link.owner !== sha(token)) return notFound(res);
      const days = {};
      const t = now();
      for (let i = 0; i < ANTENNA.keepDays; i++) {
        const d = israelDay(t - i * 86_400_000);
        const r = await read(clicksKey(d)).catch(() => null);
        if (r?.ok && r.value) days[d] = r.value;
      }
      return send(res, 200, { ok: true, to: link.to, created: link.at, ...linkStats(code, days) });
    }

    if (method === "OPTIONS") { res.statusCode = 204; res.setHeader("access-control-allow-origin", "*"); res.setHeader("access-control-allow-methods", "GET, POST"); res.setHeader("access-control-allow-headers", "content-type"); return res.end(); }
    return notFound(res);
  };
}

let defaultHandler = null;
export default async function antennaHandler(req, res) {
  if (!defaultHandler) {
    const { kvReadVersioned, kvSwapVersioned } = await import("../autopilot.mjs");
    const { resolveMagicLink } = await import("./magicHandler.mjs");
    defaultHandler = createAntennaHandler({ read: kvReadVersioned, swap: kvSwapVersioned, resolveItem: async (to) => (await resolveMagicLink(to)).itemId || null });
  }
  return defaultHandler(req, res);
}
