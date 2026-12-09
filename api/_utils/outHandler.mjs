// /out/<post id> → /api/store?mode=out&p=<post id> — the channel's buy button (src/lib/growth/clickLedger.js; the
// owner, 9.12: "count real clicks before the purchase, never inflated").
//
// It forwards only to the store link that very post sent (kept on the post's own record in channel:history at the
// send) — never to an address in the request, so it can never be an open redirect; an unknown post answers 404.
// A person's press is counted once per post per Israel day in the server-only kv `channel:clicks` (a visitor is 24 hex
// of SHA-256 over the day, a server secret, the address and the browser — the address itself is never kept); a bot,
// a link preview or a prefetch is forwarded and never counted. A failed count never holds the forward.
// Dispatched from api/store.mjs (12-function limit).
import crypto from "node:crypto";
import { addPress, countable, forwardable, israelDay, postIdOf } from "../../src/lib/growth/clickLedger.js";

export const CLICKS_KEY = "channel:clicks";
const header = (req, name) => {
  const h = req?.headers || {};
  return String((typeof h.get === "function" ? h.get(name) : h[name] || h[name.toLowerCase()]) || "");
};
const notFound = (res) => { res.statusCode = 404; res.setHeader("content-type", "text/plain; charset=utf-8"); res.setHeader("cache-control", "no-store"); res.end("not found"); };

export function visitorOf(req, { now = Date.now(), secret = "" } = {}) {
  const ip = header(req, "x-forwarded-for").split(",")[0].trim() || header(req, "x-real-ip");
  return crypto.createHash("sha256").update(`likelink-out|${israelDay(now)}|${secret}|${ip}|${header(req, "user-agent")}`).digest("hex").slice(0, 24);
}

export function createOutHandler({ kvGet, read, swap, env = process.env, now = () => Date.now() } = {}) {
  const owner = env.MARKETPLACE_SINGLE_OWNER_ID || "msd6go4kff49s5";
  return async function outHandler(req, res) {
    const url = new URL(req.url, "https://x");
    const id = postIdOf(url.searchParams.get("p"));
    if (!id || !["GET", "HEAD"].includes(String(req.method || "GET").toUpperCase())) return notFound(res);
    const history = await kvGet(`channel:history:${owner}`, []).catch(() => []);
    const post = (Array.isArray(history) ? history : []).find((h) => h?.id === id);
    const target = forwardable(post?.out);
    if (!target) return notFound(res);
    const t = now();
    if (countable({ method: req.method, ua: header(req, "user-agent"), purpose: header(req, "purpose") || header(req, "sec-purpose") })) {
      const visitor = visitorOf(req, { now: t, secret: env.AUTOPILOT_SECRET || "" });
      try {
        for (let i = 0; i < 3; i++) {
          const cur = await read(CLICKS_KEY);
          if (!cur?.ok) break;
          const { ledger, counted } = addPress(cur.value, { postId: id, visitor, now: t });
          if (!counted || (await swap(CLICKS_KEY, ledger, cur.version))) break;
        }
      } catch { /* the forward never waits on the count */ }
    }
    res.statusCode = 302;
    res.setHeader("Location", target);
    res.setHeader("cache-control", "no-store, max-age=0");
    res.setHeader("referrer-policy", "no-referrer");
    res.end();
  };
}

let defaultHandler = null;
export default async function outHandler(req, res) {
  if (!defaultHandler) {
    const { kvGet } = await import("../store.mjs");
    const { kvReadVersioned, kvSwapVersioned } = await import("../autopilot.mjs");
    defaultHandler = createOutHandler({ kvGet, read: kvReadVersioned, swap: kvSwapVersioned });
  }
  return defaultHandler(req, res);
}
