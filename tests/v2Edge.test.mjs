// 🔗 The radar-v2 Edge Function's core (radar-v2/edge/core.js, prepared, not deployed): tokens that
// cannot be made up, AliExpress's own sub-tracking parameters, failover, the bandit, rates only from
// 30 real clicks, a proof view with no score or weight, honeypots and the rate limiter.
import test from "node:test";
import assert from "node:assert/strict";
import { createHmac, randomBytes } from "node:crypto";
import { GO, HONEYPOTS, chooseArm, isHoneypot, limiter, makeToken, pickDestination, rates, rng, tokenOk, verifyView, withTracking } from "../radar-v2/edge/core.js";

const hmac = async (t) => createHmac("sha256", "test-key").update(t).digest();

test("a token carries its own check letters: a made-up one is refused before any database read", async () => {
  const t = await makeToken((n) => randomBytes(n), hmac);
  assert.match(t, /^[a-z2-9]{12}$/);
  assert.equal(await tokenOk(t, hmac), true);
  const forged = t.slice(0, 10) + (t[10] === "a" ? "b" : "a") + t[11];
  assert.equal(await tokenOk(forged, hmac), false);
  assert.equal(await tokenOk("../../etc", hmac), false);
});

test("AliExpress's own sub-tracking parameters on store links only; anything else is refused", () => {
  const u = withTracking("https://s.click.aliexpress.com/e/_abc", { token: "abcdefghjk23", channel: "instagram" });
  const p = new URL(u).searchParams;
  assert.equal(p.get("af"), "instagram");
  assert.equal(p.get("dp"), "abcdefghjk23");
  assert.equal(p.get("cn"), GO.campaign);
  assert.equal(withTracking("https://evil.example/aliexpress.com", {}), null);
  assert.equal(withTracking("http://s.click.aliexpress.com/e/x", {}), null, "https only");
  assert.equal(withTracking("javascript:alert(1)", {}), null);
  assert.ok(withTracking("https://www.aliexpress.com/item/1005001.html", {}));
});

test("failover: the first destination still healthy; none → no redirect", () => {
  const list = [{ url: "https://s.click.aliexpress.com/e/a", state: "BROKEN" }, { url: "https://s.click.aliexpress.com/e/b", state: "PRICE_OVER_CEILING" }, { url: "https://s.click.aliexpress.com/e/c", state: "OK" }];
  assert.equal(pickDestination(list).url.endsWith("/c"), true);
  assert.equal(pickDestination([{ url: "https://s.click.aliexpress.com/e/a", state: "UNAVAILABLE" }]), null);
});

test("the bandit leans to the variant that converts, keeps exploring, and says no rate under 30 clicks", () => {
  const r = rng(7);
  const arms = [{ clicks: 400, conv: 8 }, { clicks: 400, conv: 40 }, { clicks: 400, conv: 12 }];
  const picks = Array.from({ length: 2000 }, () => chooseArm(arms, r));
  const share = picks.filter((i) => i === 1).length / picks.length;
  assert.ok(share > 0.8, `the best variant gets most of the traffic (${share})`);
  assert.ok(picks.includes(0) && picks.includes(2), "the others are still explored");
  assert.equal(chooseArm([], r), null);
  assert.deepEqual(rates({ clicks: 29, purchases: 3 }).cvr, null);
  assert.deepEqual(rates({ clicks: 100, purchases: 3, commission: 12 }), { clicks: 100, cvr: 3, epc: 0.12 });
});

test("the proof view: hashes, chain, signature and timestamps — never a score, a weight or a reason", () => {
  const entry = { d: "2026-11-30", root: "a".repeat(64), prev: "0".repeat(64), chain: "b".repeat(64), books: { g7: { sha: "c".repeat(64), lines: 80 }, w: { sha: "d".repeat(64), lines: 3 } }, sig: { alg: "Ed25519", kid: "0123456789abcdef", b64: "x" }, ots: [{ cal: "a.pool.opentimestamps.org", b64: "y" }], revealed: { w: "v2|2026-11-30|w|v1\nw|7|current|prior-1|" + "e".repeat(64) } };
  const v = verifyView(entry, { book: "g7", line: "g|7|v2|lk_x" });
  assert.equal(v.found, true);
  assert.equal(v.revealed, false, "an open sheet is not revealed");
  assert.ok(!("lineFound" in v));
  assert.ok(!/score|weight|bias|reason/i.test(JSON.stringify({ ...v, how: "" })), JSON.stringify(v));
  assert.equal(verifyView(null).found, false);
  // The revealed key book's text is returned (the browser checks the signature with it); the weights
  // book stays a hash even once revealed.
  const k = "v2|2026-11-30|k|v1\nk|Ed25519|0123456789abcdef|" + "A".repeat(43) + "=|since=2026-11-30";
  const withKey = verifyView({ ...entry, books: { ...entry.books, k: { sha: "f".repeat(64), lines: 1 } }, revealed: { ...entry.revealed, k } }, { book: "k" });
  assert.equal(withKey.text, k);
  const w = verifyView(entry, { book: "w" });
  assert.equal(w.revealed, true);
  assert.ok(!("text" in w), "the weights book's text never comes from the endpoint");
  assert.ok(!/prior|weight/i.test(JSON.stringify({ ...w, how: "" })));
});

test("honeypots and the limiter: a scraper's pattern is blocked, a person's pace is not", () => {
  for (const p of HONEYPOTS) assert.equal(isHoneypot(p), true);
  assert.equal(isHoneypot("/go/abc"), false);
  const lim = limiter({ rate: 6, burst: 3 });
  const t0 = 1_000_000;
  assert.deepEqual([1, 2, 3].map(() => lim.take("v", t0).ok), [true, true, true]);
  assert.equal(lim.take("v", t0).ok, false, "a burst beyond 3 waits");
  assert.equal(lim.take("v", t0 + 20_000).ok, true, "10 seconds later there is room again");
  lim.block("v", t0 + 20_000);
  assert.equal(lim.take("v", t0 + 30_000).why, "blocked");
});

// The deployed handler (radar-v2/edge/index.js) against a stand-in database: every answer goes
// through the allow-list, a failure is a fixed code, a forged link never reaches the database.
test("the handler: honeypots block, forged links never touch the database, errors leak nothing, the pulse recomputes the chain", async (t) => {
  process.env.AUTOPILOT_SECRET = "test-machine-secret";
  process.env.SUPABASE_URL = "https://db.test";
  process.env.SUPABASE_SERVICE_ROLE_KEY = "srk";
  const { handle } = await import("../radar-v2/edge/index.js");
  const { leaks } = await import("../radar-v2/edge/public.js");
  const { createHash } = await import("node:crypto");
  const { sealDay, appendDay, GENESIS } = await import("../radar-v2/lib/ledger.js");
  const sha = (t) => createHash("sha256").update(t).digest("hex");
  let ledger = {};
  const a = sealDay("2026-11-30", { g7: "v2|2026-11-30|g7|v1\ng|7|v2|lk_aaaaaaaaaa|1|10|2026-12-07", w: "v2|2026-11-30|w|v1" }, GENESIS, sha);
  ({ ledger } = appendDay(ledger, a));
  const calls = [];
  const audits = [];
  const flagState = { go: true, verify: true, pulse: true, ingest: true };
  let failDb = false;
  const realFetch = globalThis.fetch;
  globalThis.fetch = async (u, init = {}) => {
    calls.push(String(u));
    if (failDb) throw new Error("postgres password=srk service_role stack trace");
    const p = new URL(String(u)).pathname + new URL(String(u)).search;
    const json = (x) => new Response(JSON.stringify(x), { status: 200 });
    if (p.startsWith("/rest/v1/v2_flags?name=eq.") && init.method === "PATCH") { flagState[p.split("eq.")[1]] = JSON.parse(init.body).enabled; return new Response(null, { status: 204 }); }
    if (p.startsWith("/rest/v1/v2_flags")) return json(Object.entries(flagState).map(([name, enabled]) => ({ name, enabled })));
    if (p.startsWith("/rest/v1/rpc/v2_security_check")) return json({ tables: 23, rls_forced: 23, append_only_triggers: 8, anon_readable: ["v2_ledger", "v2_ledger_reveals"] });
    if (p.startsWith("/rest/v1/v2_security_audits")) { audits.push(JSON.parse(init.body)); return new Response("", { status: 201 }); }
    if (p.startsWith("/rest/v1/v2_ledger_reveals")) return json([{ book: "w", text: "v2|2026-11-30|w|v1" }]);
    if (p.startsWith("/rest/v1/v2_ledger?d=eq.2026-11-30")) return json([{ ...ledger.days[0] }]);
    if (p.startsWith("/rest/v1/v2_ledger?d=eq.")) return json([]);
    if (p.startsWith("/rest/v1/v2_ledger?select")) return json(ledger.days);
    return new Response("", { status: 201 });
  };
  try {
    const req = (path, init = {}) => new Request(`https://x.supabase.co/functions/v1/radar-v2${path}`, { headers: { "user-agent": `test-${init.ua || "a"}`, "x-forwarded-for": init.ip || "1.2.3.4", ...(init.headers || {}) }, method: init.method || "GET", body: init.body });
    const read = async (r) => ({ status: r.status, body: await r.text() });

    const forged = await read(await handle(req("/go/abcdefghjk23", { ip: "9.9.9.1" })));
    assert.equal(forged.status, 404);
    assert.ok(!calls.some((c) => c.includes("v2_attribution_tokens")), "a forged token never reaches the database");

    const v = await read(await handle(req("/api/v2/verify/2026-11-30?book=g7", { ip: "9.9.9.2" })));
    assert.equal(v.status, 200);
    const vb = JSON.parse(v.body);
    assert.equal(vb.chain, a.entry.chain);
    assert.equal(vb.revealed, false, "an open sheet stays sealed");
    assert.equal(leaks(v.body), false, v.body);
    assert.equal((await handle(req("/api/v2/verify/2026-12-01", { ip: "9.9.9.2" }))).status, 404);

    // The runtime guard: before its day has come (Israel time) a sealed day is not shown; from that day it is.
    t.mock.timers.enable({ apis: ["Date"], now: Date.parse("2026-11-29T12:00:00Z") });
    assert.equal(JSON.parse((await read(await handle(req("/api/v2/pulse", { ip: "9.9.9.15" })))).body).sealedDays, 0, "a future day is never shown as sealed");
    t.mock.timers.setTime(Date.parse("2026-11-30T09:00:00Z"));
    const p = JSON.parse((await read(await handle(req("/api/v2/pulse", { ip: "9.9.9.3" })))).body);
    t.mock.timers.reset();
    assert.equal(p.sealedDays, 1);
    assert.equal(p.chainOk, true);
    assert.equal(p.latest.claims, 1);

    failDb = true;
    const broken = await read(await handle(req("/api/v2/pulse", { ip: "9.9.9.4" })));
    assert.equal(broken.status, 503);
    assert.deepEqual(JSON.parse(broken.body), { error: "unavailable", message: "Something went wrong on our side. Please try again later." });
    assert.ok(!/postgres|password|service_role|stack|srk/i.test(broken.body), "the error says nothing of the engine");
    failDb = false;

    assert.equal((await handle(req("/api/v2/ingest", { method: "POST", body: "{}", ip: "9.9.9.5" }))).status, 401, "no machine secret, no write");
    assert.equal((await handle(req("/api/v2/selfcheck", { method: "POST", body: JSON.stringify({ isolate: ["go"] }), ip: "9.9.9.5", headers: { authorization: "Bearer wrong-secret" } }))).status, 401, "nobody else may isolate a route");
    assert.equal(flagState.go, true);

    // The sentinel's report and its isolation of a route that leaked: recorded, switched off, paused.
    const auth = { authorization: "Bearer test-machine-secret", "content-type": "application/json" };
    const sc = await read(await handle(req("/api/v2/selfcheck", { method: "POST", ip: "9.9.9.6", headers: auth, body: JSON.stringify({ report: { probes: 9, failed: ["go_leak", "Bad Code!"], npm_audit_ok: true, v1_freeze_ok: true }, isolate: ["go", "nope", "go"] }) })));
    assert.equal(sc.status, 200);
    const scb = JSON.parse(sc.body);
    assert.equal(scb.ok, true, "the database's own check passed");
    assert.deepEqual(scb.isolated, ["go"], "only known routes, once each");
    assert.deepEqual(audits.map((x) => x.check_name), ["rls_and_triggers", "sentinel_outside", "isolate"]);
    assert.deepEqual(audits[1].detail, { probes: 9, failed: ["go_leak"], npm_audit_ok: true, v1_freeze_ok: true }, "codes only, anything else dropped");
    assert.equal(audits[1].ok, false);
    assert.equal(audits[2].action, "isolate:go");
    assert.equal(flagState.go, false);
    const paused = await read(await handle(req("/go/abcdefghjk23", { ip: "9.9.9.7" })));
    assert.equal(paused.status, 503, "an isolated route answers paused at once");
    assert.equal(JSON.parse(paused.body).error, "paused");
    assert.equal(leaks(sc.body), false);

    const hp = await handle(req("/api/v2/weights", { ip: "6.6.6.6", ua: "scraper" }));
    assert.equal(hp.status, 404, "a honeypot looks like nothing");
    assert.equal((await handle(req("/api/v2/pulse", { ip: "6.6.6.6", ua: "scraper" }))).status, 429, "and the visitor is blocked after it");
  } finally {
    globalThis.fetch = realFetch;
  }
});

test("the files in the repository are exactly what radar-v2 runs (a change needs a redeploy and a new pin)", async () => {
  const { readFileSync } = await import("node:fs");
  const { createHash } = await import("node:crypto");
  const pin = JSON.parse(readFileSync("radar-v2/edge/deployed.json", "utf8"));
  assert.equal(pin.function, "radar-v2");
  assert.equal(pin.verify_jwt, false, "the function does its own auth (cron secret, token check letters)");
  for (const [f, sha] of Object.entries(pin.files)) assert.equal(createHash("sha256").update(readFileSync(`radar-v2/${f}`)).digest("hex"), sha, `radar-v2/${f} differs from deployed version ${pin.version}: deploy it, then re-pin`);
  const imports = [...readFileSync("radar-v2/edge/index.js", "utf8").matchAll(/from "\.\/([a-z]+\.js)"/g)].map((m) => `edge/${m[1]}`);
  for (const f of imports) assert.ok(pin.files[f], `${f} is imported but not in the deployed set`);
  // Every file any deployed file imports is deployed too (a missing one fails at load time).
  for (const f of Object.keys(pin.files)) {
    const dir = f.split("/").slice(0, -1).join("/");
    for (const m of readFileSync(`radar-v2/${f}`, "utf8").matchAll(/from "(\.{1,2}\/[a-z/]+\.js)"/g)) {
      const target = new URL(m[1], `file:///${dir}/`).pathname.slice(1);
      assert.ok(pin.files[target], `${target} (imported by ${f}) is not in the deployed set`);
    }
  }
  // The running code's fingerprint (shown on /api/v2/pulse) is the repository's.
  const { codeFingerprint } = await import("../radar-v2/edge/fingerprint.js");
  assert.equal(await codeFingerprint(async (t) => createHash("sha256").update(t).digest("hex")), pin.build, "the pinned build fingerprint is the repository's code");
});
