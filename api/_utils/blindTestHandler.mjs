// /api/store?mode=blindtest — the blind-test vote (/blindtest, /en/blindtest). Dispatched from
// api/store.mjs (the 12-function limit). A side project of its own: it reads nothing of the radar
// and writes only its own three server-only kv keys (blindtest/core.js BT), anonymous counts only.
//
//   GET  op=tally                         → { open, total, counts, pct } (counts only)
//   POST op=vote  {token, choice, ms, …}  → one vote per browser; answers the tally right away
//   POST op=after {token, early, niche}   → the early-access tick and the next-round line (voters only)
//   POST op=event {kind, net, first, …}   → raw counters: views, shares, Telegram, the seal link
//
// Every write is a compare-and-swap on the row's updated_at, retried; a failed read never writes.
// Refusals carry a fixed code, never a message. The IP is used only by the in-memory rate limit.
import { jsonCors, isApprovedOrigin } from "./cors.js";
import { readBody } from "./readBody.mjs";
import { classifyAgent, clientIp, createRateLimiter } from "./botGuard.mjs";
import { assertKvWritable, noteKvReadFailed, readKvResponse } from "../../src/lib/cloud/kvReadGuard.js";
import { BOT_UA, BT, applyEarly, applyEvent, applyNote, applyVote, cleanNiche, israelDay, parseEvent, parseVote, tallyOf, voterId, votingOpen } from "../../blindtest/core.js";

const header = (req, k) => String((req.headers?.get ? req.headers.get(k) : req.headers?.[k]) || "");

/** The kv rows with their version, through the service role (never the anon key). */
export function kvClient({ env = process.env, fetchImpl = (...a) => globalThis.fetch(...a) } = {}) {
  const url = env.VITE_SUPABASE_URL || env.SUPABASE_URL || "";
  const key = env.SUPABASE_SERVICE_ROLE_KEY || "";
  const h = { apikey: key, Authorization: `Bearer ${key}` };
  return {
    configured: Boolean(url && key),
    async read(k) {
      let res;
      try { res = await fetchImpl(`${url}/rest/v1/kv?key=eq.${encodeURIComponent(k)}&select=value,updated_at`, { headers: h, signal: AbortSignal.timeout(10_000) }); }
      catch { noteKvReadFailed(k); return { ok: false }; }
      const copy = res.clone();
      const row = await readKvResponse(k, res);
      if (row.failed) return { ok: false };
      const version = row.found ? (await copy.json().catch(() => []))?.[0]?.updated_at || null : null;
      return { ok: true, value: row.found ? row.value : null, version };
    },
    async swap(k, value, version) {
      assertKvWritable(k);
      const hj = { ...h, "content-type": "application/json" };
      const res = version
        ? await fetchImpl(`${url}/rest/v1/kv?key=eq.${encodeURIComponent(k)}&updated_at=eq.${encodeURIComponent(version)}&select=key`, { method: "PATCH", headers: { ...hj, Prefer: "return=representation" }, body: JSON.stringify({ value: JSON.stringify(value) }), signal: AbortSignal.timeout(10_000) })
        : await fetchImpl(`${url}/rest/v1/kv?on_conflict=key&select=key`, { method: "POST", headers: { ...hj, Prefer: "resolution=ignore-duplicates,return=representation" }, body: JSON.stringify({ key: k, value: JSON.stringify(value) }), signal: AbortSignal.timeout(10_000) });
      if (!res.ok) throw new Error(`kv_write_failed_${res.status}`);
      const rows = await res.json().catch(() => []);
      return Array.isArray(rows) && rows.length === 1;
    },
  };
}

/** Read → change → compare-and-swap, a few times; `change` returns { write, doc, … }. */
export async function updateKv(kv, key, change, { attempts = 5 } = {}) {
  for (let i = 0; i < attempts; i++) {
    const cur = await kv.read(key);
    if (!cur.ok) return { ok: false, error: "unavailable" };
    const r = change(cur.value);
    if (r.error) return { ok: false, error: r.error, ...r };
    if (!r.write) return { ok: true, ...r };
    if (await kv.swap(key, r.doc, cur.version)) return { ok: true, ...r };
  }
  return { ok: false, error: "busy" };
}

export function createBlindTestHandler({ kv = null, env = process.env, now = () => Date.now(), voteLimit = createRateLimiter({ windowMs: 60_000, max: 20 }), eventLimit = createRateLimiter({ windowMs: 60_000, max: 60 }) } = {}) {
  const store = () => kv || kvClient({ env });
  return async function blindTestHandler(req, res) {
    const json = (obj, status = 200) => jsonCors(res, obj, status, req, { allowMethods: ["GET", "POST", "OPTIONS"], allowHeaders: ["content-type"] });
    if (req.method === "OPTIONS") return json({ ok: true });
    const origin = header(req, "origin");
    if (origin && !isApprovedOrigin(origin)) return json({ ok: false, error: "origin_not_allowed" }, 403);
    const url = new URL(req.url, "https://x");
    const op = url.searchParams.get("op") || "tally";
    const day = israelDay(now());
    const db = store();
    if (db.configured === false) return json({ ok: false, error: "unavailable" }, 503);

    try {
      if (req.method === "GET" && op === "tally") {
        const cur = await db.read(BT.votesKey);
        if (!cur.ok) return json({ ok: false, error: "unavailable" }, 503);
        return json({ ok: true, open: votingOpen(day), report: BT.report, ...tallyOf(cur.value) });
      }
      if (req.method !== "POST") return json({ ok: false, error: "invalid_op" }, 400);
      // A browser always names its own page on a POST; a call without it is refused.
      if (!origin) return json({ ok: false, error: "origin_not_allowed" }, 403);
      const ua = header(req, "user-agent");
      const robot = classifyAgent(ua) !== "browser" || BOT_UA.test(ua);
      let body = {};
      try { body = (await readBody(req)) || {}; } catch { body = {}; }
      if (typeof body !== "object" || Array.isArray(body)) body = {};

      if (op === "event") {
        if (!eventLimit(`bt-ev|${clientIp(req)}`).allowed) return json({ ok: false, error: "rate_limited" }, 429);
        const ev = parseEvent(body);
        if (!ev.ok) return json({ ok: false, error: ev.error }, 400);
        if (robot) return json({ ok: true, counted: false });
        const r = await updateKv(db, BT.eventsKey, (doc) => applyEvent(doc, ev, day));
        return json({ ok: r.ok, counted: r.ok }, r.ok ? 200 : 503);
      }

      if (!voteLimit(`bt-vote|${clientIp(req)}`).allowed) return json({ ok: false, error: "rate_limited" }, 429);
      if (robot) return json({ ok: false, error: "refused" }, 403);

      if (op === "vote") {
        if (!votingOpen(day)) return json({ ok: false, error: "closed" }, 409);
        const v = parseVote(body);
        if (!v.ok) return json({ ok: false, error: v.error }, 400);
        const id = await voterId(v.token);
        const r = await updateKv(db, BT.votesKey, (doc) => applyVote(doc, { id, choice: v.choice, lang: v.lang, src: v.src, day }));
        if (!r.ok) return json({ ok: false, error: r.error }, r.error === "full" ? 409 : 503);
        return json({ ok: true, choice: r.choice, existing: r.existing, open: true, report: BT.report, ...tallyOf(r.doc) });
      }

      if (op === "after") {
        const id = await voterId(body.token);
        if (!id) return json({ ok: false, error: "invalid_token" }, 400);
        const niche = cleanNiche(body.niche);
        if (!niche.ok) return json({ ok: false, error: niche.error }, 400);
        const out = { ok: true };
        if (typeof body.early === "boolean") {
          const r = await updateKv(db, BT.votesKey, (doc) => applyEarly(doc, id, body.early));
          if (!r.ok) return json({ ok: false, error: r.error }, r.error === "vote_first" ? 409 : 503);
          out.early = r.early;
        } else {
          const cur = await db.read(BT.votesKey);
          if (!cur.ok) return json({ ok: false, error: "unavailable" }, 503);
          if (!cur.value?.voters?.[id]) return json({ ok: false, error: "vote_first" }, 409);
        }
        if (typeof body.niche === "string") {
          const r = await updateKv(db, BT.notesKey, (doc) => applyNote(doc, { id, text: niche.text, lang: body.lang, day }));
          if (!r.ok) return json({ ok: false, error: r.error }, 503);
          out.niche = Boolean(niche.text);
        }
        return json(out);
      }

      return json({ ok: false, error: "invalid_op" }, 400);
    } catch {
      return json({ ok: false, error: "internal_server_error" }, 500);
    }
  };
}

let defaultHandler = null;
export default async function blindTestHandler(req, res) {
  if (!defaultHandler) defaultHandler = createBlindTestHandler();
  return defaultHandler(req, res);
}
