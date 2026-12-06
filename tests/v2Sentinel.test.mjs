// 🛡️ V2's hourly sentinel: how it judges an answer, what it isolates (and what it never does by itself).
import test from "node:test";
import assert from "node:assert/strict";
import { earlyArrivalHit, lockedBoardFails, FN, SITE, isolateFor, judge, probesFor, runSentinel } from "../scripts/radar-v2/sentinel.mjs";

const json = (status, body) => ({ status, type: "application/json; charset=utf-8", body: JSON.stringify(body) });

test("an answer is judged on its status, its type and what it says", () => {
  assert.deepEqual(judge("fn_pulse", json(200, { sealedDays: 0 }), { status: 200 }), []);
  assert.deepEqual(judge("fn_pulse", json(200, { weights: [1, 2] }), { status: 200 }), ["fn_pulse_leak"]);
  assert.deepEqual(judge("fn_pulse", { status: 503, type: "text/plain", body: "TypeError: x at handle (file:///tmp/a.js:1:1)" }, { status: 200 }), ["fn_pulse_status", "fn_pulse_not_json", "fn_pulse_leak"]);
  assert.deepEqual(judge("site_pulse", { status: 200, type: "text/html", body: "<html>supabase score stack</html>" }, { status: 200 }), ["site_pulse_not_json"], "the site's own page where JSON was due is a missing route, never a leak");
  assert.deepEqual(judge("fn_ingest_noauth", json(200, { ok: true }), { status: 401, auth: true }), ["fn_ingest_noauth_status", "fn_ingest_noauth_open"]);
  assert.deepEqual(judge("fn_go_forged", { status: 302, type: "", body: "" }, { status: [404, 503] }), ["fn_go_forged_status", "fn_go_forged_redirect", "fn_go_forged_not_json"]);
});

test("an injection-shaped path stopped by the firewall in front (403, its own page) passes; a 200 never does", () => {
  const probe = probesFor(FN, { via: "fn" }).find((p) => p.name === "fn_verify_quote");
  assert.deepEqual(judge(probe.name, { status: 403, type: "text/html", body: "<html>Forbidden</html>" }, probe.expect), []);
  assert.deepEqual(judge(probe.name, json(404, { error: "not_found" }), probe.expect), []);
  assert.deepEqual(judge(probe.name, json(200, { found: true }), probe.expect), ["fn_verify_quote_status"]);
});

test("only a leak, an open door or a forged link that redirected switches a route off; a slow answer never does", () => {
  assert.deepEqual(isolateFor([
    "fn_pulse_leak", "site_go_forged_redirect", "fn_ingest_noauth_open", "fn_pulse_status", "fn_selfcheck_noauth_open",
    "fn_verify_unsealed_not_json", "fn_ingest_badauth_status", "site_verify_quote_unreachable", "fn_verify_traversal_redirect",
  ]).sort(), ["go", "ingest", "pulse"]);
  assert.deepEqual(isolateFor([]), []);
});

test("the probes: both doors, every route, the honeypot only once a day and last", () => {
  const fn = probesFor(FN, { via: "fn", honeypot: true });
  assert.ok(fn.every((p) => p.url.startsWith(`${FN}/`)));
  assert.deepEqual(fn.slice(-2).map((p) => p.name), ["fn_honeypot_trap", "fn_honeypot_after"]);
  assert.ok(!probesFor(SITE, { via: "site" }).some((p) => /honeypot/.test(p.name)));
  for (const r of ["pulse", "verify", "go", "ingest", "selfcheck"]) assert.ok(fn.some((p) => p.route === r), r);
});

const { codeFingerprint } = await import("../radar-v2/edge/fingerprint.js");
const { createHash } = await import("node:crypto");
const BUILD = await codeFingerprint(async (t) => createHash("sha256").update(t).digest("hex"));

const { RELEASE } = await import("../radar-v2/lib/registry.js");
// The existing radar's doors as they answer while its board is locked (the V1 probes, v1Checks).
const TEASER = { v: 2, teaser: true, at: "2026-11-30T05:37:00Z", concepts: [], early: { ledger: [{ concept: "a", result: "HIT" }], seal: { d: "2026-11-30", sha256: "a".repeat(64) } } };
function fakeV2({ leakPulse = false, build = BUILD, openRoom = false, sealed = false, bundle = null, v1 = {} } = {}) {
  const sent = [];
  const fetchImpl = async (url, init = {}) => {
    const u = new URL(url);
    const path = u.pathname.replace(/^\/functions\/v1\/radar-v2/, "");
    const res = (status, body) => new Response(body === null ? null : JSON.stringify(body), { status, headers: { "content-type": "application/json; charset=utf-8" } });
    if (u.hostname === "hen63165-dotcom.github.io") return res(200, u.pathname.endsWith("/evidence.json") ? (v1.evidence || { calls: [], baseline: { naive: [], random: [] } }) : (v1.pagesBoard || TEASER));
    if (path === "/api/store" && u.searchParams.get("mode") === "radar-board") {
      const op = u.searchParams.get("op") || "";
      if (op === "") return res(402, { ok: false, error: "subscription_required", teaser: v1.teaser || TEASER });
      if (op === "leaderboard") return res(200, { ok: true, table: [], duel: { radar: { open: 1 }, crowd: { open: 0 } }, seal: { d: "2026-11-28", sha256: "b".repeat(64), text: v1.sealText ?? null, opens: "2026-12-12", ots: [] } });
      if (op === "put" || op === "crowd") return res(v1.openPut && op === "put" ? 200 : 401, { ok: false, error: "unauthorized" });
      if (op === "receipt") return res(400, { ok: false, error: "invalid_receipt" });
    }
    if (path === "/api/v2/selfcheck" && init.headers?.authorization === "Bearer machine-secret-ok") { sent.push(JSON.parse(init.body)); return res(200, { ok: true, tables: 23, rls_forced: 23, append_only: 8, isolated: JSON.parse(init.body).isolate }); }
    if (path === "/api/v2/selfcheck" || path === "/api/v2/ingest") return res(401, { error: "unauthorized", message: "Not allowed." });
    if (path === "/api/v2/pulse") return res(200, leakPulse ? { sealedDays: 0, threshold: 0.4, build, release: { engine: RELEASE.engine } } : { sealedDays: sealed ? 1 : 0, first: sealed ? "2026-11-30" : null, latest: sealed ? { d: "2026-11-30" } : null, chainOk: sealed ? true : null, build, release: { engine: RELEASE.engine } });
    if (path === "/api/v2/release") return res(200, { release: RELEASE });
    if (path === "/api/v2/openapi.json") return res(200, { openapi: "3.1.0" });
    if (path === "/api/v2/proofs/2000-01-01") return res(200, { d: "2000-01-01", claims: [] });
    if (path.startsWith("/api/v2/proofs/")) return res(200, { d: path.slice(-10), claims: [...(v1.todayClaims ? [{ leaf: 0, book: "g3" }] : []), ...(v1.arrivalHits ? [{ i: 339, book: "a7", kind: "a", h: 7, contender: "v2", result: "HIT" }] : [])] });
    if (sealed && path === "/api/v2/bundle/2026-11-30") return res(200, bundle || {});
    if (path === "/api/v2/manifest") return res(200, { spec: "likelink-proof/1", latest_date: null, tampered_records_count: 0, build });
    if (path === "/api/v2/me") return res(401, { error: "sign_in_required", message: "Please sign in first." });
    if (path === "/api/v2/paypal/webhook") return res(401, { error: "unauthorized", message: "Not allowed." });
    if (openRoom && path === "/api/v2/admin/overview") return res(200, { money: {} });
    if (path.startsWith("/go/")) return res(404, { error: path === "/go/aaaaaaaaaaaa" ? "unknown_link" : "not_found", message: "x" });
    return res(404, { error: "not_found", message: "Not found." });
  };
  return { sent, fetchImpl };
}

test("all clear: every probe as it must be, the report and no isolation sent to the selfcheck", async () => {
  const { sent, fetchImpl } = fakeV2();
  const r = await runSentinel({ env: { AUTOPILOT_SECRET: "machine-secret-ok", NPM_AUDIT_OK: "1", V1_FREEZE_OK: "1" }, fetchImpl, now: new Date("2026-11-30T10:17:00Z") });
  assert.deepEqual(r.failed, []);
  assert.equal(r.ok, true);
  assert.equal(sent.length, 1);
  assert.deepEqual(sent[0].isolate, []);
  assert.deepEqual({ ...sent[0].report, probes: undefined }, { probes: undefined, failed: [], npm_audit_ok: true, v1_freeze_ok: true });
});

test("a function running other code than the repository's, or a command room open to a stranger, is red", async () => {
  const drift = await runSentinel({ env: { AUTOPILOT_SECRET: "machine-secret-ok", NPM_AUDIT_OK: "1", V1_FREEZE_OK: "1" }, fetchImpl: fakeV2({ build: "0000000000000000" }).fetchImpl });
  assert.ok(drift.failed.includes("fn_pulse_build_drift"));
  assert.equal(drift.ok, false);
  const open = await runSentinel({ env: { AUTOPILOT_SECRET: "machine-secret-ok", NPM_AUDIT_OK: "1", V1_FREEZE_OK: "1" }, fetchImpl: fakeV2({ openRoom: true }).fetchImpl });
  assert.ok(open.failed.includes("fn_admin_overview_open"));
  assert.equal(open.ok, false);
  assert.deepEqual(isolateFor(["fn_me_noauth_open"]), ["accounts"]);
});

test("a leak is isolated and reported; without the machine secret, or with V1 changed, the run is red", async () => {
  const leak = fakeV2({ leakPulse: true });
  const r = await runSentinel({ env: { AUTOPILOT_SECRET: "machine-secret-ok", NPM_AUDIT_OK: "1", V1_FREEZE_OK: "1" }, fetchImpl: leak.fetchImpl, now: new Date("2026-11-30T10:17:00Z") });
  assert.equal(r.ok, false);
  assert.deepEqual(r.isolate, ["pulse"]);
  assert.deepEqual(leak.sent[0].isolate, ["pulse"]);
  assert.ok(leak.sent[0].report.failed.includes("fn_pulse_leak"));
  const plain = fakeV2();
  assert.equal((await runSentinel({ env: {}, fetchImpl: plain.fetchImpl })).ok, false, "no database check, no all-clear");
  assert.equal(plain.sent.length, 0);
  assert.equal((await runSentinel({ env: { AUTOPILOT_SECRET: "machine-secret-ok", V1_FREEZE_OK: "0" }, fetchImpl: fakeV2().fetchImpl })).ok, false);
});

test("self-attestation: once a day is sealed, its offline bundle is verified every hour, and a bad one is red", async () => {
  const bad = await runSentinel({ env: { AUTOPILOT_SECRET: "machine-secret-ok", NPM_AUDIT_OK: "1", V1_FREEZE_OK: "1" }, fetchImpl: fakeV2({ sealed: true, bundle: { spec: "other" } }).fetchImpl, now: new Date("2026-11-30T10:17:00Z") });
  assert.ok(bad.failed.includes("fn_bundle_spec"));
  assert.equal(bad.ok, false);
  const stale = await runSentinel({ env: { AUTOPILOT_SECRET: "machine-secret-ok", NPM_AUDIT_OK: "1", V1_FREEZE_OK: "1" }, fetchImpl: fakeV2({ build: BUILD }).fetchImpl });
  assert.ok(!stale.failed.some((f) => f.startsWith("fn_bundle")), "before the first seal there is no bundle to check");
});

test("the existing radar's doors: a locked board names no open call, the picks' text waits, machine doors refuse", async () => {
  const ok = await runSentinel({ env: { AUTOPILOT_SECRET: "machine-secret-ok", NPM_AUDIT_OK: "1", V1_FREEZE_OK: "1" }, fetchImpl: fakeV2().fetchImpl, now: new Date("2026-11-30T10:17:00Z") });
  assert.deepEqual(ok.failed, []);
  for (const name of ["v1_board", "v1_pages_board", "v1_picks", "v1_put_noauth", "v1_crowd_noauth", "v1_error_shape", "v1_evidence", "leak_v2_claims_2026-11-30", "leak_v2_claims_2026-11-29"]) assert.ok(ok.results.some((r) => r.name === name), name);
  const leaky = { ...TEASER, concepts: [{ id: "open-kind" }], fresh: { items: [{ id: 1 }] }, luck: { seal: { text: "2026-11-30|item" } } };
  const bad = await runSentinel({ env: { AUTOPILOT_SECRET: "machine-secret-ok", NPM_AUDIT_OK: "1", V1_FREEZE_OK: "1" }, fetchImpl: fakeV2({ v1: { teaser: leaky, pagesBoard: leaky, sealText: "2026-11-28|open-kind|1|anon", openPut: true } }).fetchImpl, now: new Date("2026-11-30T10:17:00Z") });
  for (const f of ["v1_board_kinds", "v1_board_finds", "v1_board_seal_text", "v1_pages_board_kinds", "v1_picks_seal_text", "v1_put_noauth_open"]) assert.ok(bad.failed.includes(f), f);
  const early = await runSentinel({ env: { AUTOPILOT_SECRET: "machine-secret-ok", NPM_AUDIT_OK: "1", V1_FREEZE_OK: "1" }, fetchImpl: fakeV2({ v1: { evidence: { calls: [{ id: "1005000000000001", result: null }] }, todayClaims: true } }).fetchImpl, now: new Date("2026-11-30T10:17:00Z") });
  for (const f of ["v1_evidence_open_call", "leak_v2_open_claims"]) assert.ok(early.failed.includes(f), f);
  assert.deepEqual(early.isolate, [], "a finding before an opening is reported, never a route switched off");
  assert.equal(bad.ok, false);
  assert.deepEqual(bad.isolate, [], "a V1 finding never switches off a V2 route");
  assert.deepEqual(lockedBoardFails("x", { concepts: [], early: { ledger: [{ concept: "a" }] } }), ["x_open_call"]);
});

test("an arrival claim graded HIT on the next morning is a result, never a leak; anything else listed still is", async () => {
  const env = { AUTOPILOT_SECRET: "machine-secret-ok", NPM_AUDIT_OK: "1", V1_FREEZE_OK: "1" };
  const now = new Date("2026-11-30T10:17:00Z");
  const hit = await runSentinel({ env, fetchImpl: fakeV2({ v1: { arrivalHits: true } }).fetchImpl, now });
  assert.ok(!hit.failed.includes("leak_v2_open_claims"));
  const both = await runSentinel({ env, fetchImpl: fakeV2({ v1: { arrivalHits: true, todayClaims: true } }).fetchImpl, now });
  assert.ok(both.failed.includes("leak_v2_open_claims"));
  assert.equal(earlyArrivalHit({ kind: "a", book: "a14", result: "HIT" }), true);
  assert.equal(earlyArrivalHit({ kind: "a", book: "a14", result: "MISS" }), false);
  assert.equal(earlyArrivalHit({ kind: "g", book: "g3", result: "HIT" }), false);
  assert.equal(earlyArrivalHit({ kind: "a", book: "g3", result: "HIT" }), false);
});
