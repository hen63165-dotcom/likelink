// 🚦🧾🔔 Radar V2's Phase Final (the owner, 29.11): the input circuit-breaker (a partial or stale morning reading is
// sealed as NO_LOCK, with no sheet, no new forecast and no grade), the verification manifest for AI agents
// (/.well-known/likelink-proof.json: commitments and graded measures only, nulls until a record carries them) and
// the Genesis Lock card (the sentinel's live word, the countdown to the next seal, a one-shot browser alert).
import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

process.env.AUTOPILOT_SECRET ||= "test-machine-secret";
process.env.SUPABASE_URL ||= "https://db.test";
process.env.SUPABASE_SERVICE_ROLE_KEY ||= "srk";

const G = await import("../radar-v2/lib/gate.js");
const L = await import("../radar-v2/lib/ledger.js");
const M = await import("../radar-v2/edge/manifest.js");
const W = await import("../radar-v2/edge/watch.js");
const { pulseView, leaks } = await import("../radar-v2/edge/public.js");
const H = await import("../src/lib/v2Home.js");
const sha = (t) => createHash("sha256").update(t).digest("hex");
const shaA = async (t) => sha(t);
const day = (n) => new Date(Date.parse("2026-11-20T00:00:00Z") + n * 86_400_000).toISOString().slice(0, 10);

function v1State(dir, { todayItems = 40 } = {}) {
  mkdirSync(dir, { recursive: true });
  const items = {}; const pool = {};
  for (let i = 0; i < 40; i++) {
    const id = String(1005000000100 + i);
    items[id] = Array.from({ length: 11 }, (_, d) => [day(d), Math.round((40 + i * 7) * Math.pow(1.03 + (i % 5) / 100, d))]).filter(([d]) => d < day(10) || i < todayItems);
    pool[id] = { id, title: `new gadget model ${i}`, image: "https://ae01.alicdn.com/x.jpg", link: "https://s.click.aliexpress.com/e/x", price: 20, category: "home", first: day(0), seen: day(10), orders: items[id].at(-1)[1] };
  }
  writeFileSync(join(dir, "items.json"), JSON.stringify(items));
  writeFileSync(join(dir, "fresh.json"), JSON.stringify(pool));
  writeFileSync(join(dir, "board.json"), JSON.stringify({ at: `${day(10)}T05:40:00Z`, ledger: { d: day(10), sha256: "b".repeat(64) } }));
}

test("the gate: a complete, current reading locks; a partial or stale one does not, and says which kind only", () => {
  const items = {};
  for (let i = 0; i < 100; i++) items[i] = [["2026-11-25", 5], ["2026-11-26", 6], ["2026-11-27", 7], ["2026-11-28", 8], ...(i < 70 ? [["2026-11-29", 9]] : [])];
  const board = { at: "2026-11-29T05:50:00Z", ledger: { sha256: "a".repeat(64) } };
  assert.equal(G.inputGate({ board, items, pool: { x: 1 }, today: "2026-11-29" }).lock, true, "70% of the usual readings passes");
  const thin = {}; for (let i = 0; i < 100; i++) thin[i] = items[i].filter(([d]) => d < "2026-11-29" || i < 50);
  const g = G.inputGate({ board, items: thin, pool: { x: 1 }, today: "2026-11-29" });
  assert.deepEqual([g.lock, g.code, g.why], [false, "partial_input", ["partial_readings"]]);
  assert.equal(G.gateLine(g), "i|NO_LOCK|partial_input", "the public line names the kind of failure, never a number");
  assert.equal(G.inputGate({ board, items, pool: { x: 1 }, today: "2026-11-29", now: Date.parse("2026-12-01T12:00:00Z") }).code, "stale_input", "an old board on the real clock");
  assert.equal(G.inputGate({ board: { at: board.at }, items, pool: { x: 1 }, today: "2026-11-29" }).code, "stale_input", "V1 did not seal its day");
  assert.equal(G.inputGate({ board, items, pool: {}, today: "2026-11-29" }).why.includes("no_pool"), true);
  assert.equal(G.inputGate({ board, items: {}, pool: { x: 1 }, today: "2026-11-29" }).why.includes("no_readings"), true);
  assert.deepEqual(G.gateOfText("v2|2026-11-29|i|v1\ni|LOCK"), { lock: "LOCK", code: null });
  assert.deepEqual(G.gateOfText("v2|2026-11-29|i|v1\ni|NO_LOCK|stale_input"), { lock: "NO_LOCK", code: "stale_input" });
  assert.equal(G.gateOfText("i|MAYBE"), null);
});

test("a NO_LOCK morning is sealed in the chain with its input book only: no sheet, no new forecast, no grade", async () => {
  const { runV2 } = await import("../scripts/radar-v2/run.mjs");
  const fetchImpl = async () => { throw new Error("no network in this test"); };
  const root = mkdtempSync(join(tmpdir(), "v2gate-"));
  v1State(join(root, "v1"), { todayItems: 12 });
  const out = await runV2(join(root, "v1"), join(root, "v2"), { env: { V2_WORLD: "0", V2_BACKTEST: "0", V2_CALIBRATE: "0" }, fetchImpl, today: "2026-11-30" });
  assert.equal(out.sealed, true, "the day is sealed");
  assert.equal(out.lock, false);
  assert.equal(out.gate, "partial_input");
  const ledger = JSON.parse(readFileSync(join(root, "v2", "v2-ledger.json"), "utf8"));
  const e = ledger.days.at(-1);
  assert.equal(L.lockOf(e.books), "NO_LOCK");
  assert.ok(!Object.keys(e.books).some((b) => /^[gat]\d+$/.test(b)), "no sheet book");
  assert.equal(ledger.texts["2026-11-30"].i, "v2|2026-11-30|i|v2\ni|NO_LOCK|partial_input");
  const preds = JSON.parse(readFileSync(join(root, "v2", "v2-predictions.json"), "utf8"));
  assert.equal(preds.open.length, 0, "no forecast opened");
  assert.equal(L.verifyLedger(L.publicLedger(ledger, "2026-11-30"), sha).ok, true, "the chain stays whole");
  assert.ok(out.log.some((l) => l.startsWith("input gate: NO_LOCK (partial_input")));

  const ok = mkdtempSync(join(tmpdir(), "v2gate-"));
  v1State(join(ok, "v1"));
  const full = await runV2(join(ok, "v1"), join(ok, "v2"), { env: { V2_WORLD: "0", V2_BACKTEST: "0", V2_CALIBRATE: "0" }, fetchImpl, today: "2026-11-30" });
  assert.equal(full.lock, true);
  const l2 = JSON.parse(readFileSync(join(ok, "v2", "v2-ledger.json"), "utf8"));
  assert.equal(L.lockOf(l2.days.at(-1).books), "LOCK");
  assert.equal(l2.texts["2026-11-30"].i, "v2|2026-11-30|i|v2\ni|LOCK");
});

test("the pulse counts records that do not recompute and names the newest day's lock", async () => {
  let ledger = {};
  const a = L.sealDay("2026-11-30", { g7: "v2|2026-11-30|g7|v1\nx", i: "v2|2026-11-30|i|v2\ni|LOCK" }, L.GENESIS, sha);
  ({ ledger } = L.appendDay(ledger, a));
  const b = L.sealDay("2026-12-01", { i: "v2|2026-12-01|i|v1\ni|NO_LOCK|partial_input" }, a.entry.chain, sha);
  ({ ledger } = L.appendDay(ledger, b));
  const p = await pulseView(ledger.days, shaA, { gates: { "2026-12-01": ledger.texts["2026-12-01"].i } });
  assert.deepEqual([p.sealedDays, p.tampered, p.chainOk, p.noLockDays, p.latest.lock, p.latest.lockCode, p.latest.claims], [2, 0, true, 1, "NO_LOCK", "partial_input", 0]);
  const bad = ledger.days.map((e, i) => (i === 0 ? { ...e, root: sha("other") } : e));
  const q = await pulseView(bad, shaA);
  assert.equal(q.chainOk, false);
  assert.equal(q.tampered, 1, "the changed day fails; the next still links to its recorded chain");
  const empty = await pulseView([], shaA);
  assert.deepEqual([empty.sealedDays, empty.tampered, empty.chainOk], [0, 0, null]);
});

test("the manifest: commitments and graded measures only, null until a record carries them", () => {
  const empty = M.manifestOf({ pulse: { sealedDays: 0, tampered: 0, chainOk: null, latest: null }, now: Date.parse("2026-11-29T12:00:00Z") });
  for (const k of ["public_key_ed25519", "latest_date", "latest_sha256_root", "ots_proof_url", "verified_lead_time_days", "rolling_brier_score"]) assert.equal(empty[k], null, k);
  assert.equal(empty.tampered_records_count, 0);
  assert.equal(leaks(empty), false, JSON.stringify(empty));
  const pub = "A".repeat(43) + "=";
  const m = M.manifestOf({
    pulse: { sealedDays: 3, tampered: 0, chainOk: true, first: "2026-11-30", latest: { d: "2026-12-02", root: "c".repeat(63) + "1", chain: "d".repeat(63) + "2", lock: "LOCK" } },
    keyText: `v2|2026-11-30|k|v1\nk|Ed25519|0123456789abcdef|${pub}|since=2026-11-29`, keyDay: "2026-11-30",
    leads: [{ lead_days: 4 }, { lead_days: 9 }, { lead_days: 6 }],
    board: { promise: { chanceSince: "2026-11-01", chance: [{ h: 3, n: 361, brier: 0.0361 }] } },
    latestOts: 2, now: Date.parse("2026-12-02T12:00:00Z"),
  });
  assert.deepEqual([m.public_key_ed25519, m.public_key_kid, m.public_key_sealed_on, m.latest_date, m.latest_lock, m.sealed_days, m.chain_ok], [pub, "0123456789abcdef", "2026-11-30", "2026-12-02", "LOCK", 3, true]);
  assert.equal(m.ots_proof_url, "https://likelink2.vercel.app/api/v2/ots/2026-12-02/0.ots");
  assert.equal(m.verified_lead_time_days, 6);
  assert.equal(m.rolling_brier_score, 0.036);
  assert.equal(leaks(m), false, JSON.stringify(m));
  assert.equal(M.brierOf({ promise: { chanceSince: "2026-11-25", chance: [{ h: 3, n: 361, brier: 0.03 }] } }, Date.parse("2026-11-29T00:00:00Z")).value, null, "under 10 days of grades");
  assert.equal(M.brierOf({ promise: { chanceSince: "2026-11-01", chance: [{ h: 3, n: 50, brier: 0.03 }] } }, Date.parse("2026-11-29T00:00:00Z")).value, null, "under 100 graded chances");
  assert.deepEqual([...M.otsBytes({ ots: [{ cal: "a", b64: Buffer.from([0, 79, 112]).toString("base64") }] }, 0)], [0, 79, 112]);
  assert.equal(M.otsBytes({ ots: [] }, 0), null);
});

test("the watchers: a known browser push service over https only; the site serves the manifest and the worker", () => {
  assert.ok(W.watchEndpoint("https://fcm.googleapis.com/fcm/send/abc123"));
  assert.ok(W.watchEndpoint("https://web.push.apple.com/QK2x"));
  assert.ok(W.watchEndpoint("https://updates.push.services.mozilla.com/wpush/v2/gAAA"));
  for (const bad of ["http://fcm.googleapis.com/x", "https://evil.example/x", "https://user:pw@fcm.googleapis.com/x", `https://fcm.googleapis.com/${"a".repeat(1100)}`, ""]) assert.equal(W.watchEndpoint(bad), null, bad);
  const vercel = JSON.parse(readFileSync("vercel.json", "utf8"));
  assert.equal(vercel.rewrites.find((r) => r.source === "/.well-known/likelink-proof.json")?.destination, "https://vjitiuirqfysexsxdxqx.supabase.co/functions/v1/radar-v2/api/v2/manifest");
  const robots = readFileSync("public/robots.txt", "utf8");
  assert.equal((robots.match(/^Allow: \/\.well-known\/likelink-proof\.json$/gm) || []).length, (robots.match(/^Allow: \/api\/v2\/verify\/$/gm) || []).length, "open wherever the verify records are");
  assert.match(readFileSync("public/llms.txt", "utf8"), /\/\.well-known\/likelink-proof\.json/);
  const sw = readFileSync("public/v2-watch-sw.js", "utf8");
  assert.match(sw, /\/api\/v2\/pulse/);
  assert.match(sw, /unsubscribe\(\)/, "one alert per request");
  const sql = readFileSync("radar-v2/supabase/v2_watchers.sql", "utf8");
  assert.match(sql, /force row level security/);
  assert.match(sql, /revoke all on public\.v2_watchers from public, anon, authenticated/);
});

test("the Genesis Lock card: the countdown to the morning run, the sentinel's live word, which card to show", () => {
  const n = H.nextLock(Date.parse("2026-11-29T21:00:00Z"));
  assert.deepEqual([n.state, n.d], ["countdown", "2026-11-30"]);
  assert.equal(H.countdown(n.at, Date.parse("2026-11-29T21:00:00Z")), "08:37:00");
  assert.equal(H.ilTime(n.at), "07:37");
  assert.equal(H.nextLock(Date.parse("2026-11-30T06:10:00Z")).state, "due", "after the run's time, before its seal");
  // GitHub has started the 05:37 UTC schedule 9–11 hours late (24–28.11): the card never says the seal lands at 07:37.
  assert.match(H.GENESIS.next, /מתוזמנת/);
  assert.match(H.GENESIS.late, /באיחור/);
  assert.match(H.GENESIS.due, /באיחור/);
  assert.equal(H.nextLock(Date.parse("2026-11-30T06:10:00Z"), "2026-11-30").d, "2026-12-01", "today sealed: tomorrow's run");
  assert.equal(H.nextLock(Date.parse("2026-11-20T06:10:00Z")).d, "2026-11-30", "never before V2's first day");
  const now = Date.parse("2026-11-29T12:00:00Z");
  assert.equal(H.liveLine({ watch: { at: "2026-11-29T11:20:00Z", ok: true }, tampered: 0 }, now).he, "מערכת חיה · 0 רשומות ערוכות בדיעבד");
  assert.equal(H.liveLine({ watch: { at: "2026-11-29T07:20:00Z", ok: true }, tampered: 0 }, now).ok, false, "a stale word is never called live");
  assert.equal(H.liveLine({ watch: { at: "2026-11-29T11:20:00Z", ok: true }, tampered: 1 }, now).ok, false);
  assert.equal(H.liveLine({}, now).ok, false);
  assert.deepEqual([H.genesisOf({ sealedDays: 0 }), H.genesisOf({ sealedDays: 1, graded: false }), H.genesisOf({ sealedDays: 1, graded: true }), H.genesisOf(null)], ["seal", "grade", null, null]);
  const page = readFileSync("src/components/discover/radarHome.jsx", "utf8");
  assert.match(page, /GenesisCard/);
  assert.match(page, /\/v2-watch-sw\.js/);
  assert.doesNotMatch(page, /localStorage|sessionStorage/);
});

// (A day already past on any clock the tests run on: the routes never show a day after today.)
test("the routes: the manifest answers from the rows, a watch needs the site's own page, an unsealed day has no .ots", async () => {
  const { handle } = await import("../radar-v2/edge/index.js");
  let ledger = {};
  const a = L.sealDay("2026-11-20", { g7: "v2|2026-11-20|g7|v1\nx", i: "v2|2026-11-20|i|v1\ni|LOCK" }, L.GENESIS, sha);
  ({ ledger } = L.appendDay(ledger, a));
  const row = { ...ledger.days[0], ots: [{ cal: "a.pool.opentimestamps.org", b64: Buffer.from([0, 79, 112, 101]).toString("base64") }] };
  const writes = [];
  const realFetch = globalThis.fetch;
  globalThis.fetch = async (u, init = {}) => {
    const url = new URL(String(u));
    const p = url.pathname + url.search;
    const json = (x) => new Response(JSON.stringify(x), { status: 200 });
    if (url.hostname === "hen63165-dotcom.github.io") return json({ promise: { chanceSince: "2026-11-01", chance: [{ h: 3, n: 361, brier: 0.036 }] } });
    if (p.startsWith("/rest/v1/v2_flags")) return json([]);
    if (p.startsWith("/rest/v1/v2_ledger_reveals?book=eq.i")) return json([{ d: "2026-11-20", text: "v2|2026-11-20|i|v1\ni|LOCK" }]);
    if (p.startsWith("/rest/v1/v2_ledger_reveals?book=eq.k")) return json([]);
    if (p.startsWith("/rest/v1/v2_ledger?d=eq.2026-11-20")) return json([row]);
    if (p.startsWith("/rest/v1/v2_ledger?d=eq.")) return json([]);
    if (p.startsWith("/rest/v1/v2_ledger?select")) return json([row]);
    if (p.startsWith("/rest/v1/v2_outcomes")) return json([]);
    if (p.startsWith("/rest/v1/v2_watchers")) { if (init.method === "POST") writes.push(JSON.parse(init.body)); return json([]); }
    return new Response("", { status: 201 });
  };
  try {
    const req = (path, init = {}) => new Request(`https://x.supabase.co/functions/v1/radar-v2${path}`, { method: init.method || "GET", headers: { "user-agent": "test-genesis", "x-forwarded-for": init.ip || "7.7.7.1", ...(init.headers || {}) }, body: init.body });
    const m = await handle(req("/api/v2/manifest", { ip: "7.7.7.2" }));
    assert.equal(m.status, 200);
    const mb = JSON.parse(await m.text());
    assert.deepEqual([mb.latest_date, mb.latest_lock, mb.tampered_records_count, mb.chain_ok, mb.rolling_brier_score], ["2026-11-20", "LOCK", 0, true, 0.036]);
    assert.equal(mb.ots_proof_url, "https://likelink2.vercel.app/api/v2/ots/2026-11-20/0.ots");
    assert.equal(leaks(mb), false);
    const ots = await handle(req("/api/v2/ots/2026-11-20/0.ots", { ip: "7.7.7.3" }));
    assert.equal(ots.status, 200);
    assert.equal(ots.headers.get("content-type"), "application/octet-stream");
    assert.deepEqual([...new Uint8Array(await ots.arrayBuffer())], [0, 79, 112, 101]);
    assert.equal((await handle(req("/api/v2/ots/2026-12-05/0.ots", { ip: "7.7.7.4" }))).status, 404);
    const body = JSON.stringify({ endpoint: "https://fcm.googleapis.com/fcm/send/abc", topic: "seal" });
    assert.equal((await handle(req("/api/v2/watch", { method: "POST", ip: "7.7.7.5", body, headers: { "content-type": "application/json" } }))).status, 404, "another site's page cannot add a watcher");
    const ok = await handle(req("/api/v2/watch", { method: "POST", ip: "7.7.7.6", body, headers: { "content-type": "application/json", origin: "https://likelink2.vercel.app" } }));
    assert.equal(ok.status, 200);
    assert.deepEqual(writes.at(-1), { endpoint: "https://fcm.googleapis.com/fcm/send/abc", topic: "seal" }, "the address and the topic only");
    const badTopic = await handle(req("/api/v2/watch", { method: "POST", ip: "7.7.7.7", body: JSON.stringify({ endpoint: "https://fcm.googleapis.com/fcm/send/abc", topic: "everything" }), headers: { "content-type": "application/json", origin: "https://likelink2.vercel.app" } }));
    assert.equal(badTopic.status, 400);
  } finally {
    globalThis.fetch = realFetch;
  }
});
