// The Radar Guardian (src/lib/guard/guardian.js, src/lib/cloud/guardRunner.js; the owner, 1.12: "a system that checks
// all the time, by itself, and fixes at once"). Every check, every fix and its limits, proven on the real shapes of the
// records it reads; the runner end to end against an in-memory catalog and store (no network).
import { test } from "node:test";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { GUARD, applyGuard, boardFindings, channelFindings, guardedProducts, identityVerdict, importFindings, itemOf, productVerdict, publicStatus, report, storeDecisions, withStoreReadings } from "../src/lib/guard/guardian.js";
import { runGuard } from "../src/lib/cloud/guardRunner.js";

const OWNER = "msd6go4kff49s5";
const p = (id, status = "approved", extra = {}) => ({ id: `ae-${id}`, marketerId: OWNER, status, title: "מוצר יפה לבית", ...extra });
const rising = [["2026-11-24", 1000], ["2026-12-01", 1300]];

test("the store verdict: the radar's own reads first, then the gate; missing data is never a reason to hide", () => {
  const f = { title: "Bubble candle aesthetic soy", orders: 1300 };
  // 📈 23.12 (the owner: "take the 'not saturated' rule off and keep only what rises strongly"): how many sellers list
  // a product hides nothing; its name, a dead link, cooling and a rise that stopped still do.
  assert.equal(GUARD.saturationHides, false);
  assert.equal(productVerdict(p(1), { facts: f, series: rising, boardMarket: { state: "SATURATED", similar: 42271 } }).ok, true);
  assert.equal(productVerdict(p(1), { facts: { ...f, orders: 13158 }, series: rising }).ok, true);
  assert.equal(productVerdict(p(1), { facts: f, series: rising }).ok, true, "rising: kept with no market read");
  assert.equal(productVerdict(p(1), { facts: f, boardState: "COOLING" }).rule, "cooling");
  assert.equal(productVerdict(p(1), { facts: f, series: [["2026-11-24", 1300], ["2026-12-01", 1300]] }).rule, "not_rising");
  assert.equal(productVerdict(p(1), { facts: { ...f, title: "Nike Air projector" }, series: rising }).rule, "brand_name");
  // The rule of 1.12, exactly as it was, behind its switch:
  const productVerdict0 = productVerdict;
  { const old = { ...GUARD, saturationHides: true }; const productVerdict = (x, o = {}) => productVerdict0(x, { ...o, rules: old });
  assert.equal(productVerdict(p(1), { facts: f, boardMarket: { state: "SATURATED", similar: 42271 } }).rule, "saturated_sellers");
  assert.equal(productVerdict(p(1), { facts: f, boardState: "COOLING" }).rule, "cooling");
  assert.equal(productVerdict(p(1), { facts: f, boardState: "HOT", boardMarket: { state: "OPEN" } }).ok, true);
  assert.equal(productVerdict(p(1), { facts: { ...f, orders: 13158 } }).rule, "saturated_mass");
  assert.equal(productVerdict(p(1), { facts: { ...f, title: "Nike Air projector" } }).rule, "brand_name");
  // 10.12 (the owner: "תפתח את סוג 2"): a maker's own label is no longer a refusal.
  assert.equal(productVerdict(p(1), { facts: { ...f, title: "Magcubic HY300 Pro projector" } }).rule === "brand_or_model", false);
  assert.equal(productVerdict(p(1), { facts: f, series: [["2026-12-01", 1300]] }).hold, true, "one reading: wait");
  assert.equal(productVerdict(p(1), { facts: f, series: [["2026-11-24", 1300], ["2026-12-01", 1300]] }).rule, "not_rising");
  assert.equal(productVerdict(p(1), { facts: f, series: rising }).rule, "market_read_due");
  assert.equal(productVerdict(p(1), { facts: f, series: rising, market: { phrase: "bubble candle", similar: 600, suggestions: [] } }).ok, true);
  assert.equal(productVerdict(p(1), { facts: f, series: rising, market: { phrase: "bubble candle", similar: 600, suggestions: null } }).rule, "market_unread");
  assert.equal(productVerdict(p(1), { facts: null, missed: 1 }).hold, true, "one miss may be the store's hiccup");
  assert.equal(productVerdict(p(1), { facts: null, missed: 2 }).rule, "store_not_returned", "twice in a row: a dead buy link");
  }
});

test("decisions: hide what fails and is listed, show again only what the guard itself hid", () => {
  const products = [p(1), p(2, "archived", { archivedBy: "guard" }), p(3, "archived", { archivedBy: "radar" }), p(4), p(5)];
  const v = new Map([["ae-1", { ok: false, rule: "saturated_mass" }], ["ae-2", { ok: true }], ["ae-3", { ok: true }], ["ae-4", { hold: true }], ["ae-5", { ok: true }]]);
  const old = { rules: { ...GUARD, identityOnly: false } };
  const d = storeDecisions(products, v, old);
  // 23.12, the owner: "do not hide anything any more, I mean all the products": only a name hides; the rest is shown again.
  assert.equal(GUARD.identityOnly, true);
  assert.deepEqual(storeDecisions(products, v).map((x) => `${x.id}:${x.action}`), ["ae-2:restore"]);
  assert.deepEqual(storeDecisions([p(1), p(2, "archived", { archivedBy: "guard" })], new Map([["ae-1", { ok: false, rule: "brand_name", name: true }], ["ae-2", { ok: false, rule: "cooling" }]])).map((x) => `${x.id}:${x.action}`), ["ae-1:archive", "ae-2:restore"]);
  assert.deepEqual(d.map((x) => `${x.id}:${x.action}`), ["ae-1:archive", "ae-2:restore"]);
  const { products: next, applied } = applyGuard(products, [...d, { id: "ae-3", action: "restore" }], { now: Date.parse("2026-12-01T10:00:00Z") });
  assert.equal(applied.length, 2, "a radar archive is never undone by the guard");
  assert.equal(next[0].status, "archived");
  assert.equal(next[0].archivedBy, "guard");
  assert.equal(next[0].archiveHistory.at(-1).by, "guard");
  assert.equal(next[1].status, "approved");
  assert.equal(next[2].status, "archived");
  assert.equal(next[2].archivedBy, "radar");
  assert.ok(storeDecisions(Array.from({ length: 200 }, (_, i) => p(i)), new Map(Array.from({ length: 200 }, (_, i) => [`ae-${i}`, { ok: false, rule: "cooling" }])), old).length <= GUARD.maxChanges);
});

test("the guard watches every product of the owner's, Studio-added too (a creator's product is never touched)", () => {
  const list = [p(1), { ...p(2), marketerId: "someone-else" }, { id: "p-live-01", marketerId: OWNER, status: "approved" }, p(3, "archived", { archivedBy: "person" }), { id: "mw7yue0xu25z0q", marketerId: OWNER, status: "archived", archivedBy: "guard" }];
  assert.deepEqual(guardedProducts(list, { ownerId: OWNER }).map((x) => x.id), ["ae-1", "p-live-01", "mw7yue0xu25z0q"]);
  assert.equal(itemOf(p(7)), "7");
  assert.equal(itemOf({ id: "mw7yue0xu25z0q" }), null);
});

test("a name needs no store read: a famous brand is hidden; since 10.12 a maker's own label is kept (its name is never printed); a clean one comes back", () => {
  const studio = (title, extra = {}) => ({ id: "mw7yue0xu25z0q", marketerId: OWNER, status: "approved", title, ...extra });
  // The five the site listed on 6.12 with a seller's label in the title.
  for (const t of ["HTMCK מתקן סבון קצף עם חיישן ללא מגע", "חליפת ג'קט בומבר בצבע אחיד לנשים מבית HH + מכנסי ולווט", "חולצת טי-שירט גדולה במיוחד Dukeen במשקל 280 גרם לגברים", "עגילי Smyoue מואסניט ורודים 0.2-3 קראט"]) {
    assert.equal(identityVerdict(studio(t)).ok, true, t);
  }
  assert.deepEqual(identityVerdict(studio("טבעת זירקון מרקיזה קלאסית מכסף סטרלינג 925 לנשים")), { ok: true, rule: null, unmeasured: "no_item_number" });
  assert.equal(identityVerdict(studio("")).ok, true, "no title is never a refusal of its own");
  assert.equal(identityVerdict(p(1)), null, "an item number: the store's read decides");
  assert.equal(identityVerdict(p(1, "approved", { storeTitle: "Nike moissanite tennis bracelet" })).rule, "brand_name", "a stored store title counts too");
  assert.equal(productVerdict(p(1, "approved", { title: "צמיד טניס מואסניט Nike מצופה פלטינה" }), { facts: null, missed: 0 }).rule, "brand_name", "the name is read before the store's answer");
  const hidden = studio("טבעת זירקון מרקיזה קלאסית", { status: "archived", archivedBy: "guard" });
  assert.deepEqual(storeDecisions([hidden], new Map([[hidden.id, identityVerdict(hidden)]])), [{ id: hidden.id, action: "restore", reason: "passes_the_gate" }]);
});

test("readings: one a day per item, a miss counted only when the store answered", () => {
  const r = withStoreReadings({ items: {}, misses: { 9: 1 } }, new Map([["9", { title: "x", orders: 500 }]]), "2026-12-01");
  assert.deepEqual(r.items["9"], [["2026-12-01", 500]]);
  assert.equal(r.misses["9"], undefined, "seen again: the miss is cleared");
});

test("the channel: a post that broke a rule is found and blocked from every later post", () => {
  const board = { pool: { list: [{ id: "1005012221786405", market: { state: "SATURATED" } }] } };
  const now = Date.parse("2026-11-30T00:00:00Z");
  const hist = [
    { state: "SENT", at: "2026-11-26T23:46:51Z", itemId: "1005013362909618", title: "נעלי Nike Air Max לריצה" },
    { state: "SENT", at: "2026-11-29T17:33:06Z", itemId: "1005012221786405", title: "שק אחסון לחוטי מדפסת תלת-ממד" },
    { state: "SENT", at: "2026-11-25T19:09:27Z", itemId: "1005009862347035", title: "טבעת" },
    { state: "SENT", at: "2026-10-01T00:00:00Z", itemId: "1", title: "Magcubic old" },
  ];
  const { findings, block } = channelFindings(hist, board, { now });
  assert.deepEqual(findings.map((f) => f.rule).sort(), ["brand_name", "name_unclear", "saturated_market"]);
  assert.deepEqual(block.sort(), ["1005009862347035", "1005012221786405", "1005013362909618"]);
});

test("a door reopened is critical; a stale board is found; the report and its public line hold counts only", () => {
  assert.equal(importFindings([], { at: "2026-12-02T08:00:00Z", imported: 6 })[0].severity, "critical");
  assert.equal(importFindings([], { at: "2026-11-30T08:00:00Z" }).length, 0);
  const now = Date.parse("2026-12-03T00:00:00Z");
  assert.equal(boardFindings({ at: "2026-12-01T10:00:00Z", callGate: {} }, { now })[0].rule, "board_stale");
  assert.equal(boardFindings(null)[0].severity, "critical");
  const r = report({ at: "2026-12-01T00:00:00Z", findings: [{ area: "store", rule: "cooling", severity: "high", fix: { applied: true } }, { area: "radar", rule: "board_stale", severity: "high" }], fixed: [{ id: "ae-1" }], checked: { store: 70, channel: 22 } });
  assert.equal(r.state, "ATTENTION");
  assert.equal(r.open.length, 1);
  const pub = publicStatus(r, { now: Date.parse("2026-12-01T00:30:00Z") });
  assert.deepEqual(Object.keys(pub).sort(), ["at", "checks", "fixed", "minutesAgo", "open", "state"]);
  assert.equal(pub.checks, 92);
  assert.equal(pub.minutesAgo, 30);
});

// ── The runner end to end: an in-memory kv (the REST shape the catalog writer reads) and the store's answers. ──
function world({ products, board, history = [] }) {
  const rows = new Map([["marketplace:products", { value: JSON.stringify(products), updated_at: "v1" }]]);
  const kv = new Map([["radar:board", board], [`channel:history:${OWNER}`, history]]);
  let version = 1;
  const fetchImpl = async (url, init = {}) => {
    const u = String(url);
    if (u.startsWith("https://db.test/rest/v1/kv")) {
      const key = decodeURIComponent((u.match(/key=eq\.([^&]+)/) || [])[1] || "");
      if ((init.method || "GET") === "GET") { const r = rows.get(key); return new Response(JSON.stringify(r ? [r] : []), { status: 200 }); }
      if (init.method === "PATCH") {
        const want = decodeURIComponent((u.match(/updated_at=eq\.([^&]+)/) || [])[1] || "");
        const r = rows.get(key);
        if (!r || r.updated_at !== want) return new Response("[]", { status: 200 });
        version++;
        const next = { value: JSON.parse(init.body).value, updated_at: `v${version}` };
        rows.set(key, next);
        return new Response(JSON.stringify([next]), { status: 200 });
      }
    }
    const host = (() => { try { return new URL(u).hostname; } catch { return ""; } })();
    if (/(^|\.)aliexpress\.(com|us)$/.test(host)) {
      const body = Object.fromEntries(new URLSearchParams(String(init.body)));
      if (body.method === "aliexpress.affiliate.productdetail.get") {
        const ids = body.product_ids.split(",");
        const titles = { 1: "Winter thick men socks warm", 2: "Bubble candle aesthetic soy", 3: "Nike Air projector" };
        const orders = { 1: 19370, 2: 1300, 3: 4400 };
        return new Response(JSON.stringify({ aliexpress_affiliate_productdetail_get_response: { resp_result: { resp_code: 200, result: { products: { product: ids.filter((i) => titles[i]).map((i) => ({ product_id: i, product_title: titles[i], lastest_volume: orders[i] })) } } } } }), { status: 200 });
      }
    }
    return new Response("", { status: 404 });
  };
  return { rows, kv, fetchImpl, kvGet: async (k, f) => (kv.has(k) ? kv.get(k) : f), kvSet: async (k, v) => { kv.set(k, v); } };
}
const env = { VITE_SUPABASE_URL: "https://db.test", SUPABASE_SERVICE_ROLE_KEY: "k", ALIEXPRESS_APP_KEY: "a", ALIEXPRESS_APP_SECRET: "b", ALIEXPRESS_TRACKING_ID: "c", MARKETPLACE_SINGLE_OWNER_ID: OWNER };

test("the runner hides what fails (saturated, a brand), keeps what waits, reads back, reports — and GUARD_FIX=0 only reports", async () => {
  const now = Date.parse("2026-12-01T06:00:00Z");
  const products = [p(1), p(2), p(3), p(4), { id: "mwm53l1ey92bmo", marketerId: OWNER, status: "approved", title: "HTMCK מתקן סבון קצף עם חיישן ללא מגע" }, { id: "mw7yvbflpnsz3a", marketerId: OWNER, status: "approved", title: "טבעת זירקון מרקיזה קלאסית מכסף סטרלינג 925 לנשים" }];
  const board = { at: "2026-11-30T17:23:30Z", callGate: {}, site: { hot: [], cooling: [] } };
  const dry = world({ products, board });
  const r0 = await runGuard({ kvGet: dry.kvGet, kvSet: dry.kvSet, env: { ...env, GUARD_FIX: "0" }, fetchImpl: dry.fetchImpl, now });
  assert.equal(r0.dryRun, true);
  assert.equal(r0.fixed.length, 0);
  assert.ok(JSON.parse(dry.rows.get("marketplace:products").value).every((x) => x.status === "approved"), "a dry run writes nothing");

  const w = world({ products, board });
  const r = await runGuard({ kvGet: w.kvGet, kvSet: w.kvSet, env, fetchImpl: w.fetchImpl, now });
  const stored = new Map(JSON.parse(w.rows.get("marketplace:products").value).map((x) => [x.id, x]));
  assert.equal(stored.get("ae-1").status, "approved", "23.12: 19,370 orders a month hides nothing by itself (rising only)");
  assert.equal(stored.get("ae-3").status, "archived", "a famous brand");
  assert.equal(stored.get("ae-2").status, "approved", "one reading: it waits for the next");
  assert.equal(stored.get("ae-4").status, "approved", "the store did not return it once: it waits");
  assert.equal(stored.get("mwm53l1ey92bmo").status, "approved", "since 10.12 a seller's own label is kept (the owner: 'תפתח את סוג 2')");
  assert.equal(stored.get("mw7yvbflpnsz3a").status, "approved", "a clean Studio product is kept");
  assert.deepEqual(r.fixed.map((f) => f.id).sort(), ["ae-3"]);
  assert.ok(w.kv.get(GUARD.reportKey)?.at, "the report is stored");
  // An hour later: the same verdicts, nothing to change, the store not read again.
  const r2 = await runGuard({ kvGet: w.kvGet, kvSet: w.kvSet, env, fetchImpl: w.fetchImpl, now: now + 3_600_000 });
  assert.equal(r2.fixed.length, 0);
});

test("the guard is wired: an hourly job, the doors, the channel reads its block list, the build follows its hides", () => {
  const jobs = readFileSync("src/lib/cloud/autonomousJobs.js", "utf8");
  assert.match(jobs, /registerJob\("radar-guard"/);
  const doors = readFileSync("api/_utils/marketingEngineHandler.mjs", "utf8");
  for (const op of ["guard-run", "guard-repo", "guard-status", "guard-report"]) assert.match(doors, new RegExp(`op === "${op}"`));
  assert.match(doors, /op === "guard-run" && cronAuthorized\(req\)/);
  assert.match(doors, /op === "guard-repo" && cronAuthorized\(req\)/);
  assert.match(readFileSync("api/autopilot.mjs", "utf8"), /guard:blocklist/);
  assert.match(readFileSync("scripts/catalog/live-catalog.mjs", "utf8"), /by === "guard"/);
  const wf = readFileSync(".github/workflows/radar-guardian.yml", "utf8");
  assert.match(wf, /cron: "47 \* \* \* \*"/);
  assert.match(wf, /scripts\/guard\/repo-check\.mjs/);
});

// 6.12, an outside audit: the run finished green while edge_bundle_current failed. Every failed check makes it red now,
// and the push-time lag of the host is waited out before site_serves_main is judged.
test("the guardian's repository run is green only when every check passed", () => {
  const src = readFileSync("scripts/guard/repo-check.mjs", "utf8");
  assert.match(src, /process\.exit\(failed\.length \? 1 : 0\);/);
  assert.match(src, /GITHUB_EVENT_NAME === "push" \? 8 \* 60_000 : 0/);
});

// 14.12, an outside audit: guardian run 49287422060 printed "failed: 1" (server_serves_main) and ended green. The
// check itself exits 1; the workflow piped it into tee and a step's default shell keeps only tee's exit code. This
// runs the workflow's own line, in that weaker shell, with a check that fails and with one that passes.
test("the guardian's workflow line ends red when the check fails and green when it passes, and a failure is an alert", () => {
  const wf = readFileSync(".github/workflows/radar-guardian.yml", "utf8");
  const line = /\n        run: (.*repo-check\.mjs.*)\n/.exec(wf)[1];
  assert.match(line, /^set -o pipefail; /);
  const dir = mkdtempSync(join(tmpdir(), "guard-"));
  const run = (code) => spawnSync("bash", ["-e", "-c", line.replace("node scripts/guard/repo-check.mjs", `node -e "console.log('GUARD_REPO {\\"passed\\":10,\\"failed\\":${code}}');process.exit(${code})"`)], { env: { ...process.env, RUNNER_TEMP: dir }, encoding: "utf8" });
  const bad = run(1);
  assert.equal(bad.status, 1, "a failed check fails the step");
  assert.match(readFileSync(join(dir, "guard.txt"), "utf8"), /"failed":1/, "and its output is still kept for the summary");
  assert.equal(run(0).status, 0, "a passing check passes it");
  // Without the fix the very same pipe swallows the failure: this is the bug, kept here as the proof.
  assert.equal(spawnSync("bash", ["-e", "-c", `node -e "process.exit(1)" | tee "${join(dir, "x.txt")}"`], { encoding: "utf8" }).status, 0);
  // Changed 14.12: the alert was one line and its ": " broke the file's YAML, so the workflow never loaded. It is a
  // block scalar now; the expectation follows the fix.
  assert.match(wf, /- name: A failed check is an alert\n        if: failure\(\)\n(?:        #.*\n)*        run: \|\n          echo "::error title=Radar guardian::/);
});

// 14.12: PR 408's alert line held ": " inside a one-line run value. YAML read it as a second key, GitHub refused the
// whole file, and the guardian was silent from 14:24 UTC. No YAML parser ships with the site, so this checks the one
// shape that broke it, in every workflow: a one-line plain value may not hold ": " or " #".
test("no workflow has a one-line run or name value that YAML would cut at a colon or a hash", () => {
  const dir = ".github/workflows";
  const bad = [];
  for (const f of readdirSync(dir).filter((n) => /\.ya?ml$/.test(n))) {
    readFileSync(join(dir, f), "utf8").split("\n").forEach((l, i) => {
      const m = /^\s*(?:- )?(run|name): (.*)$/.exec(l);
      if (!m) return;
      const v = m[2].trim();
      if (!v || /^[|>]/.test(v) || /^(".*"|'.*')$/.test(v)) return;
      if (/: | #|:$/.test(v)) bad.push(`${f}:${i + 1}`);
    });
  }
  assert.deepEqual(bad, []);
});
