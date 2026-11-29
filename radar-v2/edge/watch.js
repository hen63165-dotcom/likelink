// 🔔 "Tell me when the book locks" (the owner, 29.11: the Genesis Lock card). A visitor's browser may ask to be
// woken once: when V2's first day is sealed (topic `seal`), or when its first claims are graded (topic `grade`).
// What is stored is the browser's push address only (no account, no name, no IP, no key of the visitor's),
// in v2_watchers (RLS forced, no role but the service role); the push carries no payload — the browser's push
// service learns only "wake up", and the site's own worker (public/v2-watch-sw.js) reads the public pulse and
// shows what is true at that moment. Each address is used once and deleted; one never woken is deleted after
// WATCH.keepDays. The keys are the command room's own VAPID pair (its public half is public by design).
import { bodyJson, db, fail, out, sameSite } from "./io.js";
import { PUSH_HOSTS, vapidKeys } from "./owner.js";
import { wake } from "./webpush.js";

export const WATCH = Object.freeze({ topics: ["seal", "grade"], max: 5000, perWake: 300, concurrency: 10, keepDays: 45 });

/** A push address the site accepts: https on a known browser push service, at most 1,024 characters. Pure. */
export function watchEndpoint(endpoint) {
  const s = String(endpoint || "");
  if (s.length > 1024) return null;
  try {
    const u = new URL(s);
    return u.protocol === "https:" && PUSH_HOSTS.test(u.hostname) && !u.username && !u.password ? u.toString() : null;
  } catch { return null; }
}

/** The routes: the public key, a watch, and its removal. Returns null for any other path. */
export async function watchRoute(req, path, ctx) {
  if (!path.startsWith("/api/v2/watch")) return null;
  const route = "watch";
  if (!(await ctx.enabled("watch"))) return fail(route, "paused", 503);
  if (path === "/api/v2/watch/key" && req.method === "GET") {
    const v = await vapidKeys(true);
    return out({ key: v.pub }, 200, { "cache-control": "public, max-age=3600" });
  }
  if ((path === "/api/v2/watch" || path === "/api/v2/watch/stop") && req.method === "POST") {
    if (!sameSite(req)) return fail(route, "not_found", 404);
    const g = ctx.authLim.take(ctx.who);
    if (!g.ok) return fail(route, g.why === "blocked" ? "blocked" : "slow_down", 429);
    const b = await bodyJson(req, 4096);
    const endpoint = watchEndpoint(b?.endpoint);
    if (!endpoint) return fail(route, "bad_request", 400);
    if (path === "/api/v2/watch/stop") {
      await db(`v2_watchers?endpoint=eq.${encodeURIComponent(endpoint)}`, { method: "DELETE", headers: { prefer: "return=minimal" } });
      return out({ ok: true, watching: false });
    }
    const topic = WATCH.topics.includes(b?.topic) ? b.topic : null;
    if (!topic) return fail(route, "bad_request", 400);
    const many = (await db(`v2_watchers?select=endpoint&limit=1&offset=${WATCH.max - 1}`)) || [];
    if (many.length) return fail(route, "slow_down", 429);
    await db("v2_watchers?on_conflict=endpoint", { method: "POST", body: JSON.stringify({ endpoint, topic }), headers: { prefer: "resolution=merge-duplicates,return=minimal" } });
    return out({ ok: true, watching: topic });
  }
  return fail(route, "not_found", 404);
}

/**
 * Wakes the watchers of a topic once and deletes them (gone or woken; a refusal for another reason waits for the
 * next morning's ingest, until WATCH.keepDays). Never throws: the ingest never waits on a browser.
 */
export async function wakeWatchers(topic, { fetchImpl = fetch } = {}) {
  const res = { topic, woken: 0, gone: 0, kept: 0 };
  try {
    const cut = new Date(Date.now() - WATCH.keepDays * 86_400_000).toISOString();
    await db(`v2_watchers?created_at=lt.${cut}`, { method: "DELETE", headers: { prefer: "return=minimal" } });
    if (!WATCH.topics.includes(topic)) return res;
    const vapid = await vapidKeys(false);
    if (!vapid) return res;
    const rows = (await db(`v2_watchers?topic=eq.${topic}&select=endpoint&order=created_at.asc&limit=${WATCH.perWake}`)) || [];
    const queue = [...rows];
    await Promise.all(Array.from({ length: WATCH.concurrency }, async () => {
      while (queue.length) {
        const s = queue.shift();
        const r = await wake(s, vapid, fetchImpl).catch(() => ({ ok: false, gone: false }));
        if (r.ok || r.gone) {
          await db(`v2_watchers?endpoint=eq.${encodeURIComponent(s.endpoint)}`, { method: "DELETE", headers: { prefer: "return=minimal" } }).catch(() => {});
          if (r.ok) res.woken += 1; else res.gone += 1;
        } else res.kept += 1;
      }
    }));
  } catch { /* the ingest never fails because of a watcher */ }
  return res;
}
