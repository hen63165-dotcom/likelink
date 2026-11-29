// 🛡️ V2's hourly sentinel: how it judges an answer, what it isolates (and what it never does by itself).
import test from "node:test";
import assert from "node:assert/strict";
import { FN, SITE, isolateFor, judge, probesFor, runSentinel } from "../scripts/radar-v2/sentinel.mjs";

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

function fakeV2({ leakPulse = false } = {}) {
  const sent = [];
  const fetchImpl = async (url, init = {}) => {
    const u = new URL(url);
    const path = u.pathname.replace(/^\/functions\/v1\/radar-v2/, "");
    const res = (status, body) => new Response(body === null ? null : JSON.stringify(body), { status, headers: { "content-type": "application/json; charset=utf-8" } });
    if (path === "/api/v2/selfcheck" && init.headers?.authorization === "Bearer machine-secret-ok") { sent.push(JSON.parse(init.body)); return res(200, { ok: true, tables: 23, rls_forced: 23, append_only: 8, isolated: JSON.parse(init.body).isolate }); }
    if (path === "/api/v2/selfcheck" || path === "/api/v2/ingest") return res(401, { error: "unauthorized", message: "Not allowed." });
    if (path === "/api/v2/pulse") return res(200, leakPulse ? { sealedDays: 0, threshold: 0.4 } : { sealedDays: 0, first: null, latest: null, chainOk: null });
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
