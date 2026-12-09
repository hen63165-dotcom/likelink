// The Supabase free plan's 5 GB of egress (the owner, 3.12: "so we never reach 5 GB / a 402 before
// 15.12"). Supabase's logs that day: the 1 MB product list was read 211 times by headless browsers
// (our own checks, Vercel's deployment screenshots), 121 times by builds and 16 times by real
// visitors and search crawlers. These tests pin the three savings: automated browsers read the
// shipped copy and the radar's public file, a build reads the live catalog once, Netlify skips
// its builds. Real visitors and search crawlers keep the live path.
import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { automatedBrowser, cloudForced, sparesCloud } from "../src/lib/automation.js";
import { buildIdOf, loadLiveKeys, CACHE_FILE, CACHE_MS } from "../scripts/catalog/live-catalog.mjs";
import { resetSnapshotForTests, snapshotGet, servedFromSnapshot, snapshotTakenAt } from "../src/lib/catalogSnapshot.js";

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const memory = () => { const m = new Map(); return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)) }; };
const CHROME = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Safari/537.36";

test("a headless or webdriver browser is automated; a person and a search crawler are not", () => {
  assert.equal(automatedBrowser({ userAgent: CHROME, webdriver: false }), false);
  assert.equal(automatedBrowser({ userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 26_5 like Mac OS X) Instagram 456.0", webdriver: false }), false);
  assert.equal(automatedBrowser({ userAgent: CHROME, webdriver: true }), true, "Playwright and Selenium set webdriver");
  assert.equal(automatedBrowser({ userAgent: "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) HeadlessChrome/158.0 Safari/537.36", webdriver: false }), true, "a check that hides webdriver is still headless");
  for (const ua of ["Mozilla/5.0 (Linux; Android 6.0.1; Nexus 5X Build/MMB29P) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Mobile Safari/537.36 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)",
    "Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; bingbot/2.0) HeadlessChrome/140.0 Safari/537.36"]) {
    assert.equal(automatedBrowser({ userAgent: ua, webdriver: true }), false, "search engines index the live catalog, never the copy");
  }
  assert.equal(automatedBrowser(null), false, "no browser (a build, a test): nothing changes");
});

test("?cloud=1 asks for the live path on purpose and is kept for the tab", () => {
  const store = memory();
  const bot = { userAgent: CHROME, webdriver: true };
  assert.equal(sparesCloud(bot, { search: "" }, store), true);
  assert.equal(cloudForced({ search: "?cloud=1" }, store), true);
  assert.equal(sparesCloud(bot, { search: "" }, store), false, "the next page of the same tab keeps the live path");
  assert.equal(sparesCloud({ userAgent: CHROME, webdriver: false }, { search: "" }, memory()), false, "a person never spares anything");
});

test("the storage layer, the radar page and the ledger page spare the cloud only for automated browsers", () => {
  const storage = read("src/lib/storage.js");
  assert.match(storage, /if \(sparesCloud\(\)\) return snapshotFallback\(key, \{ quiet: true \}\);/);
  assert.ok(storage.indexOf("if (sparesCloud())") < storage.indexOf("return dedupe(inflight, key"), "before any request to the cloud");
  // The radar page's board loader lives in radarLoad.js (AURA phase 1: /magic loads without the
  // radar page's code); radar.jsx re-exports it, so the page reads the same function.
  assert.match(read("src/components/discover/radar.jsx"), /from "\.\/radarLoad\.js"/);
  for (const page of ["src/components/discover/radarLoad.js", "src/components/discover/openLedger.jsx"]) {
    const src = read(page);
    assert.match(src, /if \(!sparesCloud\(\)\) try \{\s*\n\s*const token = await getSessionToken/, `${page}: the server only for a person`);
    assert.match(src, /radar\/board\.json/, `${page}: the public file stays the fallback`);
  }
  for (const check of ["scripts/audit/e2e-product-video.mjs", "scripts/media/verify-production.mjs"]) {
    assert.match(read(check), /sessionStorage\.setItem\("ll\.cloud", "1"\)/, `${check} tests the live path on purpose`);
  }
});

test("a quiet copy read keeps the key read-only and shows no 'paused' notice", async () => {
  resetSnapshotForTests();
  const doc = { takenAt: "2026-12-01T00:00:00Z", keys: { "marketplace:products": [{ id: "p1" }] } };
  const fetchImpl = async () => ({ ok: true, json: async () => doc });
  assert.deepEqual(await snapshotGet("marketplace:products", { fetchImpl, quiet: true }), [{ id: "p1" }]);
  assert.equal(servedFromSnapshot("marketplace:products"), true, "never written back over the live rows");
  assert.equal(snapshotTakenAt(), null, "an automated check is not an outage");
  await snapshotGet("marketplace:products", { fetchImpl });
  assert.equal(snapshotTakenAt(), "2026-12-01T00:00:00Z", "a real outage still says it shows a copy");
  resetSnapshotForTests();
});

test("a build reads the live catalog once per 20 minutes and a preview build not at all", async () => {
  const dir = mkdtempSync(join(tmpdir(), "llcache-"));
  const cacheFile = join(dir, "live-catalog.json");
  let calls = 0;
  const rows = [{ key: "marketplace:products", value: [{ id: "p1" }] }, { key: "marketplace:marketers", value: [] }];
  const fetchImpl = async () => { calls += 1; return { ok: true, json: async () => rows }; };
  const cloud = { url: "https://x.supabase.co", anonKey: "anon" };
  const env = {};
  const a = await loadLiveKeys({ fetchImpl, cloud, cacheFile, env, now: 1_000_000 });
  const b = await loadLiveKeys({ fetchImpl, cloud, cacheFile, env, now: 1_000_000 + CACHE_MS - 1 });
  assert.equal(calls, 1, "the second reader of the same build reuses the first read");
  assert.equal(a.ok && b.ok && b.cached, true);
  assert.deepEqual(b.keys["marketplace:products"], [{ id: "p1" }]);
  await loadLiveKeys({ fetchImpl, cloud, cacheFile, env, now: 1_000_000 + CACHE_MS + 1 });
  assert.equal(calls, 2, "an old read is asked again");
  assert.deepEqual(await loadLiveKeys({ fetchImpl, cloud, cacheFile: null, env: { VERCEL_ENV: "preview" }, preview: true }), { ok: false, reason: "preview_build" });
  assert.equal(calls, 2, "a preview build asks nothing");
  const failed = await loadLiveKeys({ fetchImpl: async () => ({ ok: false, status: 402 }), cloud, cacheFile: join(dir, "x.json"), env, now: 5 });
  assert.deepEqual(failed, { ok: false, reason: "http_402" });
  assert.equal(existsSync(join(dir, "x.json")), false, "a failed read is never cached");
  assert.match(CACHE_FILE, /node_modules[\\/]\.cache[\\/]likelink[\\/]live-catalog\.json$/, "outside dist/: never shipped");
});

test("the catalog copy serves only the build that made it (6.12: a build reused the one before it)", async () => {
  const dir = mkdtempSync(join(tmpdir(), "llbuild-"));
  const cacheFile = join(dir, "live-catalog.json");
  let calls = 0;
  let price = 35.54;
  const fetchImpl = async () => { calls += 1; return { ok: true, json: async () => [{ key: "marketplace:products", value: [{ id: "p1", price }] }, { key: "marketplace:marketers", value: [] }] }; };
  const cloud = { url: "https://x.supabase.co", anonKey: "anon" };
  const first = { VERCEL_URL: "likelink2-aaa.vercel.app" };
  await loadLiveKeys({ fetchImpl, cloud, cacheFile, env: first, now: 1_000_000 });
  const again = await loadLiveKeys({ fetchImpl, cloud, cacheFile, env: first, now: 1_000_000 + 60_000 });
  assert.equal(calls, 1, "the same build's second reader reuses the read");
  assert.equal(again.cached, true);
  price = 45.59;
  const next = await loadLiveKeys({ fetchImpl, cloud, cacheFile, env: { VERCEL_URL: "likelink2-bbb.vercel.app" }, now: 1_000_000 + 7 * 60_000 });
  assert.equal(calls, 2, "the next build reads the cloud itself");
  assert.equal(next.keys["marketplace:products"][0].price, 45.59);
  assert.equal(buildIdOf({ VERCEL_DEPLOYMENT_ID: "dpl_1", VERCEL_URL: "x" }), "vercel:dpl_1");
  assert.equal(buildIdOf({ GITHUB_RUN_ID: "9", GITHUB_RUN_ATTEMPT: "2" }), "gh:9.2");
  assert.equal(buildIdOf({}), "", "a local build keeps the 20-minute rule");
});

// 9.12: Vercel blocked the account, so Netlify builds the site again (the owner's approval); one host builds.
test("Netlify builds the site (Vercel's account is blocked since 9.12)", () => {
  const toml = read("netlify.toml");
  assert.doesNotMatch(toml, /^\s*ignore = "exit 0"/m, "Netlify builds every push to main");
  assert.match(toml, /command = "npm run build"/);
  assert.match(toml, /publish = "dist"/);
});
