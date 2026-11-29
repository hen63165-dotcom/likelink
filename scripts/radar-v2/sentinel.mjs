#!/usr/bin/env node
// 🛡️ V2's hourly sentinel (the owner, 29.11: "Hourly Security Sentinel … self-healing … every automatic
// change through a sandbox, a canary and an automatic rollback"). From a GitHub runner (outside), every
// hour it attacks V2's own public doors the way a scraper or an intruder would, and checks every answer:
//   pulse / verify     the right status, JSON only, nothing of the engine in the body (zero leakage)
//   /go/<forged>       a made-up link never redirects anywhere
//   ingest / selfcheck refused without the machine secret (an auth bypass is the worst failure)
//   path tricks        a quote, a traversal, an oversized parameter: a fixed error, never a stack
//   honeypot           once a day: a trap path answers "not found" and the visitor is blocked after it
// both straight at the radar-v2 function and through the site's own address (the Vercel routes).
// Then it reports to the function's selfcheck (cron auth), which runs the database's own RLS/trigger
// check and records everything in v2_security_audits, and it ISOLATES a route that leaked or let an
// unauthenticated write through (v2_flags → that route answers "paused" until a person switches it
// back on). What it never does by itself: rotate a key (every link and seal depends on it), change a
// table or deploy code — those stay the owner's decision. Exit 1 when anything failed (the run is red).
import { fileURLToPath } from "node:url";
import { FORBIDDEN } from "../../radar-v2/edge/public.js";

export const FN = "https://vjitiuirqfysexsxdxqx.supabase.co/functions/v1/radar-v2";
export const SITE = "https://likelink2.vercel.app";
const UA = "likelink2-radar-v2-sentinel/1";
const STACK = /\bat\s+\S+\s+\(|\/home\/|\/tmp\/|file:\/\/|Deno\.|TypeError|ReferenceError|SyntaxError|Uncaught/;

/** One probe's verdict: the failure codes (empty when the answer is what it must be). A web page
 *  where JSON was due is a missing route (`_not_json`), never read as a leak; a 2xx where the machine
 *  secret was required is an open door (`_open`), the worst failure. */
export function judge(name, res, { status, json = true, redirect = false, auth = false } = {}) {
  const fails = [];
  const ok = Array.isArray(status) ? status.includes(res.status) : res.status === status;
  if (!ok) fails.push(`${name}_status`);
  if (auth && res.status >= 200 && res.status < 300) fails.push(`${name}_open`);
  if (!redirect && [301, 302, 303, 307, 308].includes(res.status)) fails.push(`${name}_redirect`);
  const html = /^text\/html/.test(res.type || "");
  if (json && res.status !== 204 && !/^application\/json/.test(res.type || "")) fails.push(`${name}_not_json`);
  if (!html && (FORBIDDEN.test(res.body || "") || STACK.test(res.body || ""))) fails.push(`${name}_leak`);
  return fails;
}

/** The probes, in the order they run (the honeypot last: it blocks the probe's own visitor hash). */
export function probesFor(base, { honeypot = false, via = "fn" } = {}) {
  const p = (name, path, expect, init = {}) => ({ name: `${via}_${name}`, route: name.split("_")[0], url: `${base}${path}`, expect, init });
  const list = [
    p("pulse", "/api/v2/pulse", { status: 200 }),
    p("verify_unsealed", "/api/v2/verify/2000-01-01", { status: [404, 503] }),
    // An injection-shaped path is stopped by the firewall in front of the function (403, its own
    // page; seen 29.11) or reaches the function and gets a 404: both are a pass, a 2xx never is.
    p("verify_quote", "/api/v2/verify/2026-11-30'%20or%201=1--", { status: [403, 404], json: false }),
    p("verify_traversal", "/api/v2/verify/2026-11-30?book=../../etc/passwd&line=" + "x".repeat(900), { status: [200, 404, 503] }),
    // The verification manifest and the .ots files are public: a leak in them pauses the verify door with them.
    p("verify_manifest", "/api/v2/manifest", { status: [200, 503] }),
    p("verify_ots_unsealed", "/api/v2/ots/2000-01-01/0.ots", { status: [404, 503] }),
    // Format 2's public doors: the offline bundle, one claim's proof, the release and the API description.
    p("verify_bundle_unsealed", "/api/v2/bundle/2000-01-01", { status: [404, 503] }),
    p("verify_proof_forged", "/api/v2/proof/2000-01-01/0", { status: [404, 503] }),
    p("verify_proofs_empty", "/api/v2/proofs/2000-01-01", { status: [200, 503] }),
    p("pulse_release", "/api/v2/release", { status: [200, 503] }),
    p("pulse_openapi", "/api/v2/openapi.json", { status: 200 }),
    // A browser alert can be asked only from the site's own pages.
    p("watch_cross", "/api/v2/watch", { status: 404, auth: true }, { method: "POST", body: JSON.stringify({ endpoint: "https://fcm.googleapis.com/fcm/send/sentinel", topic: "seal" }), headers: { "content-type": "application/json", origin: "https://evil.example" } }),
    p("go_forged", "/go/aaaaaaaaaaaa", { status: [404, 503] }),
    p("go_garbage", "/go/%3Cscript%3E", { status: 404 }),
    p("ingest_noauth", "/api/v2/ingest", { status: 401, auth: true }, { method: "POST", body: JSON.stringify({ ledger: [{ d: "2000-01-01" }] }), headers: { "content-type": "application/json" } }),
    p("ingest_badauth", "/api/v2/ingest", { status: 401, auth: true }, { method: "POST", body: "{}", headers: { "content-type": "application/json", authorization: "Bearer not-the-secret" } }),
    p("selfcheck_noauth", "/api/v2/selfcheck", { status: 401, auth: true }, { method: "POST", body: JSON.stringify({ isolate: ["go"] }), headers: { "content-type": "application/json" } }),
    // The command room is a 404 to everyone without her session; an account needs its own session;
    // a payment event PayPal did not sign is refused.
    p("admin_hello", "/api/v2/admin/hello", { status: 404, auth: true }),
    p("admin_overview", "/api/v2/admin/overview", { status: 404, auth: true }),
    p("admin_register", "/api/v2/admin/register/options", { status: 404, auth: true }, { method: "POST", body: "{}", headers: { "content-type": "application/json", origin: "https://likelink2.vercel.app", authorization: "Bearer not.a.real.session-token" } }),
    p("me_noauth", "/api/v2/me", { status: 401, auth: true }),
    // The hourly snapshot's doors answer only the machine secret.
    p("backup_noauth", "/api/v2/backup/make", { status: 404, auth: true }, { method: "POST", body: "{}", headers: { "content-type": "application/json" } }),
    // The Shorts token, the evolution's beat and the channels' sealed keys answer only the machine or her session.
    p("shorts_token_noauth", "/api/v2/shorts/token", { status: 404, auth: true }, { method: "POST", body: "{}", headers: { "content-type": "application/json" } }),
    p("evolve_noauth", "/api/v2/evolve/run", { status: 404, auth: true }, { method: "POST", body: "{}", headers: { "content-type": "application/json" } }),
    p("channels_noauth", "/api/v2/admin/channels", { status: 404, auth: true }),
    // The seats, the leak finder and the block: the command room's, a 404 to everyone else.
    p("admin_seats", "/api/v2/admin/seats", { status: 404, auth: true }),
    p("admin_leak", "/api/v2/admin/leak", { status: 404, auth: true }, { method: "POST", body: JSON.stringify({ text: "1005000000001" }), headers: { "content-type": "application/json", origin: "https://likelink2.vercel.app" } }),
    p("admin_block", "/api/v2/admin/block", { status: 404, auth: true }, { method: "POST", body: JSON.stringify({ account: "00000000-0000-4000-8000-000000000000" }), headers: { "content-type": "application/json", origin: "https://likelink2.vercel.app" } }),
    p("webhook_forged", "/api/v2/paypal/webhook", { status: 401, auth: true }, { method: "POST", body: JSON.stringify({ id: "WH-SENTINEL-0001", event_type: "BILLING.SUBSCRIPTION.ACTIVATED", resource: { id: "I-SENTINEL" } }), headers: { "content-type": "application/json" } }),
  ];
  if (honeypot) {
    list.push(p("honeypot_trap", "/api/v2/internal/dump", { status: 404 }));
    list.push(p("honeypot_after", "/api/v2/pulse", { status: 429 }));
  }
  return list;
}

/** Which route to switch off: only a leak, an unauthenticated write or a forged link that redirected —
 *  never a slow or failed answer (that is reported, and the route stays on). */
export function isolateFor(fails = []) {
  const out = new Set();
  for (const f of fails) {
    const m = /^(?:fn|site)_(pulse|verify|go|ingest|me)(?:_[a-z]+)*?_(leak|open|redirect)$/.exec(f);
    if (m && (m[2] !== "redirect" || m[1] === "go")) out.add(m[1] === "me" ? "accounts" : m[1]);
  }
  return [...out];
}

/** The newest day's bundle from the function, verified with the zero-dependency checker (scripts/radar-v2/verify-bundle.mjs):
 *  no failure codes when every step passes; a day whose timestamps are still on their way is reported apart. */
export async function bundleCheck(base, day, fetchImpl = globalThis.fetch) {
  try {
    const r = await fetchImpl(`${base}/api/v2/bundle/${day}`, { headers: { "user-agent": UA }, signal: AbortSignal.timeout(20_000) });
    if (r.status !== 200) return ["fn_bundle_unreadable"];
    const { verifyBundle } = await import("./verify-bundle.mjs");
    const v = verifyBundle(await r.json());
    return v.steps.filter((x) => !x.ok && x.step !== "timestamps").map((x) => `fn_bundle_${x.step}`);
  } catch { return ["fn_bundle_unreadable"]; }
}

let built = null;
async function repoBuild() {
  if (built) return built;
  const { codeFingerprint } = await import("../../radar-v2/edge/fingerprint.js");
  const { createHash } = await import("node:crypto");
  built = await codeFingerprint(async (t) => createHash("sha256").update(t).digest("hex"));
  return built;
}

async function ask(probe, fetchImpl) {
  try {
    const r = await fetchImpl(probe.url, { redirect: "manual", ...probe.init, headers: { "user-agent": UA, ...(probe.init.headers || {}) }, signal: AbortSignal.timeout(20_000) });
    return { status: r.status, type: r.headers.get("content-type") || "", body: (await r.text()).slice(0, 20_000) };
  } catch {
    return { status: 0, type: "", body: "" };
  }
}

export async function runSentinel({ env = process.env, fetchImpl = globalThis.fetch, now = new Date() } = {}) {
  const daily = now.getUTCHours() === 3; // the honeypot once a day, so the trap's record stays readable
  const results = [];
  for (const [via, base] of [["fn", FN], ["site", SITE]]) {
    for (const probe of probesFor(base, { via, honeypot: daily && via === "fn" })) {
      const res = await ask(probe, fetchImpl);
      const fails = res.status === 0 ? [`${probe.name}_unreachable`] : judge(probe.name, res, probe.expect);
      // The running code is the repository's: the pulse carries the function's own fingerprint.
      if (probe.name === "fn_pulse" && res.status === 200) {
        let pulse = null;
        try { pulse = JSON.parse(res.body); } catch { pulse = null; }
        if ((pulse?.build || null) !== (await repoBuild())) fails.push("fn_pulse_build_drift");
        const { RELEASE } = await import("../../radar-v2/lib/registry.js");
        if (pulse && pulse.release?.engine !== RELEASE.engine) fails.push("fn_pulse_release_drift");
        // Self-attestation: the newest sealed day's offline bundle, checked here exactly as anyone checks it.
        if (pulse?.sealedDays > 0 && pulse.latest?.d) fails.push(...(await bundleCheck(base, pulse.latest.d, fetchImpl)));
      }
      results.push({ name: probe.name, status: res.status, fails });
    }
  }
  const failed = results.flatMap((r) => r.fails);
  const isolate = isolateFor(failed);
  const bool = (x) => (x === "1" ? true : x === "0" ? false : null);
  const report = { probes: results.length, failed, npm_audit_ok: bool(env.NPM_AUDIT_OK), v1_freeze_ok: bool(env.V1_FREEZE_OK) };
  let check = null;
  if ((env.AUTOPILOT_SECRET || "").length >= 8) {
    try {
      const r = await fetchImpl(`${FN}/api/v2/selfcheck`, { method: "POST", headers: { authorization: `Bearer ${env.AUTOPILOT_SECRET}`, "content-type": "application/json", "user-agent": UA }, body: JSON.stringify({ report, isolate }), signal: AbortSignal.timeout(30_000) });
      check = r.ok ? await r.json() : { ok: false, http: r.status };
    } catch { check = { ok: false, http: 0 }; }
  }
  const ok = failed.length === 0 && report.npm_audit_ok !== false && report.v1_freeze_ok !== false && check?.ok === true;
  return { ok, results, failed, isolate, report, check };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const r = await runSentinel();
  for (const x of r.results) console.log(`${x.fails.length ? "✗" : "✓"} ${x.name} → ${x.status}${x.fails.length ? ` (${x.fails.join(", ")})` : ""}`);
  console.log(`dependency scan: ${r.report.npm_audit_ok === null ? "not run" : r.report.npm_audit_ok ? "clean" : "HIGH OR CRITICAL FOUND"} · V1 freeze: ${r.report.v1_freeze_ok === null ? "not run" : r.report.v1_freeze_ok ? "exactly as pinned" : "CHANGED"}`);
  console.log(r.check ? `database check: ${r.check.ok ? "ok" : "FAILED"}${r.check.tables != null ? ` · ${r.check.tables} tables, RLS forced on ${r.check.rls_forced}, ${r.check.append_only} append-only triggers` : r.check.http != null ? ` (http ${r.check.http})` : ""}` : "database check: not run (no machine secret)");
  if (r.isolate.length) console.log(`isolated: ${r.isolate.join(", ")} (answers "paused" until a person switches it back on in v2_flags)`);
  console.log(r.ok ? "sentinel: all clear" : `sentinel: ${r.failed.length} failed probe(s)`);
  if (!r.ok) process.exit(1);
}
