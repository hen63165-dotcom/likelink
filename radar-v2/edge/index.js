// 📡 The radar-v2 Supabase Edge Function (stage 6), deployed after the owner's go-live "כן" (29.11).
// A new function beside `api`; it never calls `api`, never reads or writes V1's kv keys, and reads or
// writes only v2_* tables with the service role (SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY, set by
// Supabase for every function). The machine secret AUTOPILOT_SECRET (already an Edge secret) is the
// cron auth, and keys derived from it with HKDF (V2's own salt) sign tokens and visitor hashes.
// Zero leakage: every answer goes through `out`, which keeps only the fields it names; an error is a
// fixed code, never a message, a stack, a table, a source or a number of the engine; the log line is
// the route and the code only.
import { GO, chooseArm, isHoneypot, limiter, pickDestination, rng, tokenOk, verifyView, withTracking } from "./core.js";
import { pulseView } from "./public.js";
import { SITE, cron, db, fail as failWith, hmac, out as outWith, sealText, sha256hex, visitorHash } from "./io.js";
import { creditSweep, goldPulse, sealSignals } from "./gold.js";
import { alert, ownerRoute } from "./owner.js";
import { accountRoute } from "./account.js";
import { chooseVariant, feedCron, feedRoute, israelDay, postValue, quietNow } from "./feed.js";
import { backupRoute } from "./backup.js";
import { geoRoute, gradeOf, heDay, parseProofId } from "./geo.js";
import { shortsRoute } from "./channels.js";
import { evolveRoute, livePrefs } from "./evolve.js";
import { creativeRoute } from "./creative.js";
import { codeFingerprint } from "./fingerprint.js";
import { watchRoute, wakeWatchers } from "./watch.js";
import { manifestOf, openApiOf, otsBytes } from "./manifest.js";
import { allRows, measuresOf } from "../../measures/v2.js";
import { anchorsView, b64ToBytes, latestAnchor, runAnchors } from "./anchors.js";
import { gateOfText } from "../lib/gate.js";
import { bundleOf } from "../lib/bundle.js";
import { CHANGELOG, RELEASE, registryText } from "../lib/registry.js";

// The existing radar's public board (its graded record only: the rolling Brier of the manifest), read at most
// every 10 minutes from the site's GitHub Pages mirror; a failed read is null, never a number.
const BOARD_URL = "https://hen63165-dotcom.github.io/likelink/radar/board.json";
let boardCache = { at: 0, v: null };
async function v1Board() {
  if (Date.now() - boardCache.at < 600_000) return boardCache.v;
  let v = null;
  try { const r = await fetch(BOARD_URL, { headers: { accept: "application/json" }, signal: AbortSignal.timeout(8000) }); v = r.ok ? await r.json() : null; } catch { v = null; }
  boardCache = { at: Date.now(), v };
  return v;
}
const gatesOf = async () => Object.fromEntries(((await db("v2_ledger_reveals?book=eq.i&select=d,text")) || []).map((r) => [r.d, r.text]));
// The books revealed at once that the pulse reads: the input gate (i), the day's Merkle root (m) and the release (r).
async function atOnceOf() {
  const rows = (await db("v2_ledger_reveals?book=in.(i,m,r)&select=d,book,text")) || [];
  const of = (b) => Object.fromEntries(rows.filter((r) => r.book === b).map((r) => [r.d, r.text]));
  return { gates: of("i"), merkles: of("m"), releases: of("r") };
}
const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;
// The tables anon may read, by design: the sealed ledger, its revealed texts, and (since 2.4.0) the Bitcoin anchors.
const ANON_READABLE = Object.freeze(["v2_ledger", "v2_ledger_reveals", "v2_anchors"]);
/** The rows a bundle is built from: every sealed day up to `d`, the genesis key book and the day's Merkle book. */
async function bundleRows(d) {
  const days = ((await db(`v2_ledger?d=lte.${d}&select=d,root,prev,chain,books,ots,sig&order=d.asc`)) || []);
  const [k] = (await db("v2_ledger_reveals?book=eq.k&select=d,text&order=d.asc&limit=1")) || [];
  const [m] = (await db(`v2_ledger_reveals?d=eq.${d}&book=eq.m&select=text`)) || [];
  return { days, reveals: { ...(k ? { [k.d]: { k: k.text } } : {}), [d]: { ...(k?.d === d ? { k: k.text } : {}), ...(m ? { m: m.text } : {}) } } };
}
const bundleHeaders = (b, cors) => ({ ...cors, "cache-control": "public, max-age=600", "content-disposition": `attachment; filename="${b.file}"` });

const lim = limiter({ rate: 60, burst: 20 });
const authLim = limiter({ rate: 12, burst: 8, blockMs: 15 * 60_000 }); // sign-in, sign-up, billing: tighter
// CORS: the site's own pages only (the owner, 29.11). Anyone can still read the proof from a terminal
// or a script; only another website's page cannot read it in a visitor's browser.
const cors = (req) => (req.headers.get("origin") === SITE ? { "access-control-allow-origin": SITE, vary: "Origin" } : { vary: "Origin" });
const out = (body, status = 200, extra = {}) => outWith(body, status, extra);
const fail = (route, code, status) => failWith(route, code, status);

// The switches (v2_flags), read at most once a minute: the sentinel's isolations and the owner's own
// (the lockdown switch `public` pauses every public route at once; the command room stays open to her).
let flags = { at: 0, v: {} };
async function enabled(name) {
  if (Date.now() - flags.at > 60_000) {
    try { flags = { at: Date.now(), v: Object.fromEntries((await db("v2_flags?select=name,enabled") || []).map((f) => [f.name, f.enabled])) }; } catch { flags = { at: Date.now(), v: flags.v }; }
  }
  return flags.v[name] !== false && (name === "ingest" || flags.v.public !== false);
}
const resetFlags = () => { flags = { at: 0, v: flags.v }; };

// Anti-probing (the owner, 29.11): every refusal (4xx/5xx) takes at least 140–200 ms in the deployed function,
// so the time an answer takes says nothing about which check refused it or whether a record exists.
export async function handle(req) {
  const t0 = Date.now();
  const res = await route(req);
  if (res.status >= 400 && typeof Deno !== "undefined") {
    const wait = 140 + Math.floor(Math.random() * 60) - (Date.now() - t0);
    if (wait > 0) await new Promise((r) => setTimeout(r, wait));
  }
  return res;
}

async function route(req) {
  const url = new URL(req.url);
  const path = url.pathname.replace(/^\/functions\/v1/, "").replace(/^\/radar-v2(?=\/|$)/, "") || "/";
  let route = "unknown";
  try {
    const who = await visitorHash(req);
    if (isHoneypot(path)) {
      route = "honeypot";
      lim.block(who);
      try { await db("v2_honeypot_hits", { method: "POST", body: JSON.stringify({ path: path.slice(0, 80), visitor_hash: who }), headers: { prefer: "return=minimal" } }); } catch { /* a failed note never opens the door */ }
      return fail(route, "not_found", 404);
    }
    const gate = lim.take(who);
    if (!gate.ok) return fail("limit", gate.why === "blocked" ? "blocked" : "slow_down", 429);
    const ctx = { who, lim, authLim, enabled, resetFlags, postValue };

    // The command room (owner only; 404 to everyone else) and the accounts, sign-in and billing.
    const own = await ownerRoute(req, path, ctx);
    if (own) return own;
    const acc = await accountRoute(req, path, ctx);
    if (acc) return acc;
    // The feed: the site's live list, the Atom file, each post's counted link and the schedule's beat.
    const fd = await feedRoute(req, path, ctx);
    if (fd) return fd;
    // The hourly snapshot's machine doors (the sentinel only; a 404 to everyone else).
    const bk = await backupRoute(req, path);
    if (bk) return bk;
    // The proof pages and the sitemap for search and answer engines (public, commitments and results only).
    const geo = await geoRoute(req, path, { fail });
    if (geo) return geo;
    // The Shorts workflow's doors and the governed evolution's beat (machine only; a 404 to everyone else).
    const sh = await shortsRoute(req, path, { cron, fail, out, quiet: () => quietNow(), gradeOf, parseProofId, heDay });
    if (sh) return sh;
    const ev = await evolveRoute(req, path, { cron, feedAuth: feedCron, fail, value: postValue });
    if (ev) return ev;
    // "Tell me when the book locks": a browser's one-shot push address (public/v2-watch-sw.js).
    const wt = await watchRoute(req, path, ctx);
    if (wt) return wt;
    // The creative approval queue's machine doors and the clean counted link (/l/<post>.<code> on the site).
    const cr = await creativeRoute(req, path, { ...ctx, feedCron, chooseVariant, livePrefs, alert, v1Board, israelDay });
    if (cr) return cr;

    // The verification manifest (/.well-known/likelink-proof.json on the site): commitments and graded measures only.
    if ((path === "/api/v2/manifest" || path === "/.well-known/likelink-proof.json") && req.method === "GET") {
      route = "manifest";
      if (!(await enabled("verify"))) return fail(route, "paused", 503);
      const today = israelDay();
      const days = ((await db("v2_ledger?select=d,root,prev,chain,books,ots,sig&order=d.asc")) || []).filter((e) => e.d <= today);
      const pulse = await pulseView(days, sha256hex, await atOnceOf());
      const [k] = days.length ? ((await db("v2_ledger_reveals?book=eq.k&select=d,text&order=d.asc&limit=1")) || []) : [];
      const leads = (await db("v2_outcomes?select=lead_days,v2_predictions!inner(contender)&v2_predictions.contender=eq.v2&result=eq.HIT&lead_days=not.is.null&limit=5000")) || [];
      // Every page (15.12: one request returned 1,000 of the 1,700 closed outcomes, so the older counters were a cut).
      const graded = days.length ? await allRows(db, "v2_outcomes?select=result,v2_predictions!inner(kind,h,contender)&order=prediction_id.asc") : [];
      const closed = graded.filter((r) => r.result === "HIT" || r.result === "MISS");
      const body = manifestOf({ pulse, keyText: k?.text || null, keyDay: k?.d || null, leads, closed, board: await v1Board(), latestOts: Array.isArray(days.at(-1)?.ots) ? days.at(-1).ots.length : 0 });
      let anchor = null;
      try { anchor = latestAnchor((await db("v2_anchors?select=d,n,height,block,block_time&order=d.desc&limit=10")) || []); } catch { anchor = null; }
      // Open = V2's sealed claims with no outcome row yet (due later); every page read.
      let open = null;
      try { const preds = await allRows(db, "v2_predictions?select=id&contender=eq.v2&order=id.asc"); const done = graded.filter((r) => r.v2_predictions?.contender === "v2").length; open = Math.max(0, preds.length - done); } catch { open = null; }
      const measures = measuresOf(graded, { asOf: body.generated_at, open });
      return out({ ...body, bitcoin_anchor: anchor, measures }, 200, { ...cors(req), "cache-control": "public, max-age=300" });
    }

    // One OpenTimestamps proof of a sealed day, as the .ots file opentimestamps.org and the ots client read.
    const ots = /^\/api\/v2\/ots\/(\d{4}-\d{2}-\d{2})\/([0-4])\.ots$/.exec(path);
    if (ots && req.method === "GET") {
      route = "ots";
      if (!(await enabled("verify"))) return fail(route, "paused", 503);
      const [row] = (await db(`v2_ledger?d=eq.${ots[1]}&select=d,ots`)) || [];
      // The complete proof once the anchor run verified its block (v2_anchors), else the one sealed that morning.
      let done = null;
      try { [done] = (await db(`v2_anchors?d=eq.${ots[1]}&n=eq.${Number(ots[2])}&select=ots_b64`)) || []; } catch { done = null; }
      let bytes = null;
      try { bytes = done?.ots_b64 ? b64ToBytes(done.ots_b64) : null; } catch { bytes = null; }
      if (!bytes) bytes = row ? otsBytes(row, Number(ots[2])) : null;
      if (!bytes) return fail(route, "not_sealed", 404);
      return new Response(bytes, { status: 200, headers: { "content-type": "application/octet-stream", "content-disposition": `attachment; filename="likelink-v2-${ots[1]}-${ots[2]}.ots"`, "cache-control": "public, max-age=3600", "x-content-type-options": "nosniff", "referrer-policy": "no-referrer", "x-robots-tag": "noindex" } });
    }

    // ⛓️ The anchors: which block each sealed day's proof is inside (public), and the hourly run that completes the
    // proofs and checks each block's Merkle root at a public explorer before writing it once (machine auth).
    if (path === "/api/v2/anchors" && req.method === "GET") {
      route = "anchors";
      if (!(await enabled("verify"))) return fail(route, "paused", 503);
      const rows = (await db("v2_anchors?select=d,n,height,block,block_time&order=d.desc,n.asc&limit=400")) || [];
      return out({ anchors: anchorsView(rows) }, 200, { ...cors(req), "cache-control": "public, max-age=300" });
    }
    if (path === "/api/v2/anchors/run" && req.method === "POST") {
      route = "anchors_run";
      if (!(await feedCron(req))) return fail(route, "not_found", 404);
      const r = await runAnchors({ db });
      return out({ ok: true, ...r });
    }

    // The public verification API's own description (OpenAPI 3.1), for engineers and AI agents.
    if ((path === "/api/v2/openapi.json" || path === "/.well-known/likelink-proof.openapi.json") && req.method === "GET") {
      route = "openapi";
      return out(openApiOf(), 200, { ...cors(req), "cache-control": "public, max-age=3600" });
    }

    // The release the running function was built from: versions, the public changelog and the registry's SHA-256
    // (the same SHA-256 the newest day's release book r sealed, when it ran this release).
    if (path === "/api/v2/release" && req.method === "GET") {
      route = "release";
      if (!(await enabled("pulse"))) return fail(route, "paused", 503);
      return out({ release: RELEASE, registry_sha256: await sha256hex(registryText()), changelog: CHANGELOG.slice(0, 12) }, 200, { ...cors(req), "cache-control": "public, max-age=600" });
    }

    // The offline proof bundle of a sealed day, or of one graded claim of it (its leaf number): one JSON file that
    // scripts/radar-v2/verify-bundle.mjs checks on anyone's computer, with no LikeLink server.
    const bun = /^\/api\/v2\/(?:bundle\/(\d{4}-\d{2}-\d{2})|proof\/(\d{4}-\d{2}-\d{2})\/(\d{1,5}))$/.exec(path);
    if (bun && req.method === "GET") {
      route = "bundle";
      if (!(await enabled("verify"))) return fail(route, "paused", 503);
      const d = bun[1] || bun[2];
      if (!DAY_RE.test(d) || d > israelDay()) return fail(route, "not_sealed", 404);
      const rows = await bundleRows(d);
      let claim = null; let grade = null;
      if (bun[3] !== undefined) {
        const [o] = (await db(`v2_outcomes?proof->>d=eq.${d}&proof->>i=eq.${Number(bun[3])}&select=result,pct,graded_on,proof&limit=1`)) || [];
        if (!o?.proof) return fail(route, "not_found", 404);
        claim = o.proof; grade = { result: o.result, pct: o.pct, graded_on: o.graded_on };
      }
      const b = bundleOf({ day: d, days: rows.days, reveals: rows.reveals, claim, grade, site: SITE });
      if (!b) return fail(route, "not_sealed", 404);
      return out(b, 200, bundleHeaders(b, cors(req)));
    }

    // The graded claims of one sealed day that can be proven alone (leaf number, kind, horizon, contender, grade).
    const pl = /^\/api\/v2\/proofs\/(\d{4}-\d{2}-\d{2})$/.exec(path);
    if (pl && req.method === "GET") {
      route = "proofs";
      if (!(await enabled("verify"))) return fail(route, "paused", 503);
      const rows = (await db(`v2_outcomes?proof->>d=eq.${pl[1]}&select=result,graded_on,proof->i,proof->book,line:proof->>line,v2_predictions!inner(kind,h,contender)&limit=2000`)) || [];
      // A graded gold envelope is named as such (its sealed line carries the mark; the line itself stays in its bundle).
      const claims = rows.filter((r) => Number.isInteger(r.i)).map((r) => ({ i: r.i, book: r.book, kind: r.v2_predictions?.kind, h: r.v2_predictions?.h, contender: r.v2_predictions?.contender, result: r.result, graded_on: r.graded_on, ...(/\|gold=1$/.test(String(r.line || "")) ? { gold: true } : {}), bundle: `${SITE}/api/v2/proof/${pl[1]}/${r.i}` })).sort((a, b) => a.i - b.i);
      return out({ d: pl[1], claims }, 200, { ...cors(req), "cache-control": "public, max-age=600" });
    }

    // The smart link.
    const go = /^\/go\/([a-z2-9]{12})$/.exec(path);
    if (go) {
      route = "go";
      if (!(await enabled("go"))) return fail(route, "paused", 503);
      const token = go[1];
      if (!(await tokenOk(token, hmac))) return fail(route, "unknown_link", 404);
      const [t] = (await db(`v2_attribution_tokens?token=eq.${token}&active=is.true&select=token,channel,destinations,arms`)) || [];
      if (!t) return fail(route, "unknown_link", 404);
      const dest = pickDestination(t.destinations);
      if (!dest) return fail(route, "no_store_available", 503);
      const arm = Array.isArray(t.arms) && t.arms.length ? chooseArm(t.arms, rng(Date.now() ^ parseInt(who.slice(0, 8), 16))) : null;
      const to = withTracking(dest.url, { token, channel: t.channel });
      if (!to) return fail(route, "no_store_available", 503);
      if (!/bot|crawl|spider|preview|facebookexternalhit|whatsapp|telegram/i.test(req.headers.get("user-agent") || "")) {
        try { await db("v2_conversion_events", { method: "POST", body: JSON.stringify({ token, type: "click", arm, source: "go", truth: "MEASURED", session_hash: who }), headers: { prefer: "return=minimal" } }); } catch { /* the redirect never waits on the note */ }
      }
      return new Response(null, { status: 302, headers: { location: to, "cache-control": "no-store", "referrer-policy": "no-referrer" } });
    }

    // The proof of one sealed day: hashes, chain, signature, timestamps, revealed texts.
    const ver = /^\/api\/v2\/verify\/(\d{4}-\d{2}-\d{2})$/.exec(path);
    if (ver) {
      route = "verify";
      if (!(await enabled("verify"))) return fail(route, "paused", 503);
      const [e] = (await db(`v2_ledger?d=eq.${ver[1]}&select=d,root,prev,chain,books,ots,sig`)) || [];
      if (!e) return fail(route, "not_sealed", 404);
      const rev = (await db(`v2_ledger_reveals?d=eq.${ver[1]}&select=book,text`)) || [];
      e.revealed = Object.fromEntries(rev.map((r) => [r.book, r.text]));
      const book = url.searchParams.get("book");
      const line = url.searchParams.get("line");
      return out(verifyView(e, { book: /^(g3|g7|g14|g30|a7|a14|a30|t3|t7|t14|w|v1|k|i|m|r)$/.test(book || "") ? book : null, line: line ? line.slice(0, 400) : null }), 200, cors(req));
    }

    // The public pulse: how many days are sealed, the newest, and whether the whole chain recomputes.
    if (path === "/api/v2/pulse") {
      route = "pulse";
      if (!(await enabled("pulse"))) return fail(route, "paused", 503);
      // The runtime guard: a day after today (Israel) is never shown as sealed (the tables refuse it too).
      const today = israelDay();
      const days = ((await db("v2_ledger?select=d,root,prev,chain,books,ots,sig&order=d.asc")) || []).filter((e) => e.d <= today);
      // The hourly sentinel's latest word (its two checks: the database's locks and its outside probes), whether any
      // claim is graded yet, and before the first grade the day it is due: the Genesis Lock card reads these.
      // (Each read is its own: the pulse still answers when one of them cannot be read, with that field empty.)
      let watch = null; let graded = false; let nextGrade = null;
      try {
        const audits = (await db("v2_security_audits?check_name=in.(rls_and_triggers,sentinel_outside)&select=at,ok,check_name&order=at.desc&limit=6")) || [];
        const lastOf = (n) => audits.find((a) => a.check_name === n);
        const seen = [lastOf("rls_and_triggers"), lastOf("sentinel_outside")].filter(Boolean);
        watch = seen.length ? { at: seen.map((a) => a.at).sort().at(-1), ok: seen.every((a) => a.ok === true) } : null;
      } catch { watch = null; }
      try {
        graded = ((await db("v2_outcomes?result=in.(HIT,MISS)&select=prediction_id&limit=1")) || []).length > 0;
        const [due] = graded ? [] : ((await db("v2_predictions?select=due&order=due.asc&limit=1")) || []);
        nextGrade = /^\d{4}-\d{2}-\d{2}$/.test(String(due?.due || "")) ? due.due : null;
      } catch { graded = false; nextGrade = null; }
      let atOnce = {};
      try { atOnce = await atOnceOf(); } catch { atOnce = {}; }
      // The gold envelope of the newest sealed day: its shop area, window, seal day and whether it is open or held.
      let gold = null;
      try { gold = await goldPulse(days, today); } catch { gold = null; }
      // The newest day whose proof is verified inside a Bitcoin block (v2_anchors), when one is.
      let anchor = null;
      try { anchor = latestAnchor((await db("v2_anchors?select=d,n,height,block,block_time&order=d.desc&limit=10")) || []); } catch { anchor = null; }
      return out({ ...(await pulseView(days, sha256hex, atOnce)), watch, graded, nextGrade, gold, anchor, build: await codeFingerprint(sha256hex) }, 200, { ...cors(req), "cache-control": "public, max-age=300" });
    }

    // The machine's own writes: the daily run sends what it sealed (cron auth only).
    if (path === "/api/v2/ingest" && req.method === "POST") {
      route = "ingest";
      if (!cron(req)) return fail(route, "unauthorized", 401);
      if (!(await enabled("ingest"))) return fail(route, "paused", 503);
      const body = await req.json();
      const pick = (rows, keys) => (Array.isArray(rows) ? rows : []).slice(0, 5000).map((r) => Object.fromEntries(keys.filter((k) => r?.[k] !== undefined).map((k) => [k, r[k]])));
      const put = async (table, rows, conflict) => { if (rows.length) await db(`${table}?on_conflict=${conflict}`, { method: "POST", body: JSON.stringify(rows), headers: { prefer: "resolution=ignore-duplicates,return=minimal" } }); return rows.length; };
      const ledgerN = await put("v2_ledger", pick(body?.ledger, ["d", "root", "prev", "chain", "books", "ots", "sig"]), "d");
      const reveals = pick(body?.reveals, ["d", "book", "text"]);
      // The input books newly stored (insert or ignore returns only the rows it inserted): a NO_LOCK morning wakes her device once.
      const fresh = reveals.length ? ((await db("v2_ledger_reveals?on_conflict=d,book", { method: "POST", body: JSON.stringify(reveals), headers: { prefer: "resolution=ignore-duplicates,return=representation" } })) || []) : [];
      for (const r of fresh) { const g = r.book === "i" ? gateOfText(r.text) : null; if (g?.lock === "NO_LOCK") await alert("nolock", r.d, g.code); }
      const n = {
        ledger: ledgerN,
        reveals: reveals.length,
        entities: await put("v2_entities", pick(body?.entities, ["canonical_id", "category", "founder_id", "first_seen"]), "canonical_id"),
        predictions: await put("v2_predictions", pick(body?.predictions, ["id", "d", "kind", "h", "contender", "canonical_id", "claim", "due", "weights_version"]), "id"),
        outcomes: await put("v2_outcomes", pick(body?.outcomes, ["prediction_id", "result", "pct", "lead_days", "graded_on", "proof"]), "prediction_id"),
        // The calibration loop's report, sealed in the vault (read only in the command room).
        signals: Array.isArray(body?.signals) && body.signals[0] ? await sealSignals(body.signals[0], { sealText, sha256hex }) : 0,
      };
      // Once a day with the grades: the monthly credit's flags for her decision (nothing is paid by the code).
      if (Array.isArray(body?.outcomes) && body.outcomes.length) { try { n.credit = (await creditSweep(israelDay())).flagged; } catch { n.credit = null; } }
      // The visitors who asked to be told: once the book has a sealed day, and once a claim is graded (hit or miss).
      const woke = {};
      if (n.ledger > 0) woke.seal = (await wakeWatchers("seal")).woken;
      if ((Array.isArray(body?.outcomes) ? body.outcomes : []).some((o) => o?.result === "HIT" || o?.result === "MISS")) woke.grade = (await wakeWatchers("grade")).woken;
      return out({ ok: true, ...n, woke });
    }

    // The sentinel's own probe (cron auth only): RLS and triggers, recorded in v2_security_audits; the
    // sentinel's outside report (its probes, the dependency scan, V1's freeze) recorded beside it; and a
    // route it isolates (a leak or an auth bypass seen from outside) switched off in v2_flags until a
    // person switches it back on. Never a key rotation: a rotated key would break every link and seal.
    if (path === "/api/v2/selfcheck" && req.method === "POST") {
      route = "selfcheck";
      if (!cron(req)) return fail(route, "unauthorized", 401);
      let body = {};
      try { body = await req.json(); } catch { body = {}; }
      const audit = (row) => db("v2_security_audits", { method: "POST", body: JSON.stringify(row), headers: { prefer: "return=minimal" } });
      const chk = await db("rpc/v2_security_check", { method: "POST", body: "{}" });
      const ok = Boolean(chk && chk.tables > 0 && chk.tables === chk.rls_forced && chk.append_only_triggers >= 8 && Array.isArray(chk.anon_readable) && chk.anon_readable.every((t) => ANON_READABLE.includes(t)));
      await audit({ check_name: "rls_and_triggers", ok, detail: { tables: chk?.tables, rls_forced: chk?.rls_forced, append_only: chk?.append_only_triggers, anon_readable: chk?.anon_readable?.length } });
      const rep = body && typeof body.report === "object" && body.report ? body.report : null;
      if (rep) {
        const codes = (x) => (Array.isArray(x) ? x : []).map(String).filter((c) => /^[a-z0-9_]{2,40}$/.test(c)).slice(0, 30);
        const bool = (x) => (typeof x === "boolean" ? x : null);
        const detail = { probes: Math.max(0, Math.min(200, Number(rep.probes) || 0)), failed: codes(rep.failed), npm_audit_ok: bool(rep.npm_audit_ok), v1_freeze_ok: bool(rep.v1_freeze_ok) };
        await audit({ check_name: "sentinel_outside", ok: detail.failed.length === 0 && detail.npm_audit_ok !== false && detail.v1_freeze_ok !== false, detail });
      }
      const isolate = [...new Set((Array.isArray(body?.isolate) ? body.isolate : []).filter((r) => ["go", "verify", "pulse", "ingest", "accounts", "billing"].includes(r)))];
      for (const r of isolate) {
        await db(`v2_flags?name=eq.${r}`, { method: "PATCH", body: JSON.stringify({ enabled: false, reason: "sentinel_isolated", updated_at: new Date().toISOString() }), headers: { prefer: "return=minimal" } });
        await audit({ check_name: "isolate", ok: false, detail: { route: r }, action: `isolate:${r}` });
      }
      if (isolate.length) { resetFlags(); for (const r of isolate) await alert("isolated", r); }
      return out({ ok, tables: chk?.tables ?? null, rls_forced: chk?.rls_forced ?? null, append_only: chk?.append_only_triggers ?? null, isolated: isolate });
    }
    return fail(route, "not_found", 404);
  } catch {
    return fail(route, "unavailable", 503);
  }
}

if (typeof Deno !== "undefined") Deno.serve(handle);
