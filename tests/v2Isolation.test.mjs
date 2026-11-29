// 🔒 Radar V2 stays in the shadow (the owner, 28.11: "STRICT ZERO-TOUCH POLICY"): Radar V1's engine
// is pinned file by file until its report day, V2 never writes a V1 file or release, never asks the
// sources whose quotas are V1's, and nothing outside V2 loads V2.
import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdtempSync, readFileSync, readdirSync, statSync, writeFileSync, mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { V1_UNTIL, v1Hashes } from "../scripts/radar-v2/v1-closure.mjs";

const today = new Date().toISOString().slice(0, 10);

test("Radar V1's engine is exactly as pinned until its report day (every file it runs, imports or reads)", { skip: today > V1_UNTIL ? `the freeze ended on ${V1_UNTIL}` : false }, () => {
  const pin = JSON.parse(readFileSync("tests/fixtures/v1-freeze.json", "utf8"));
  assert.equal(pin.until, V1_UNTIL);
  const now = v1Hashes(".");
  assert.deepEqual(Object.keys(now), Object.keys(pin.files), "V1's engine loads the same files (none added, none removed)");
  for (const [f, sha] of Object.entries(pin.files)) assert.equal(now[f], sha, `${f} changed during Radar V1's blind test (29.11–28.12): build it in V2 instead, or re-pin in a commit that says why`);
  assert.ok(Object.keys(pin.files).length >= 60, "the pin covers V1's whole engine");
  for (const f of ["scripts/catalog/trend-radar.mjs", ".github/workflows/trend-radar.yml", "src/lib/growth/radarVersus.js", "src/lib/growth/radarBacktest.js", "src/lib/growth/radarModels.js"]) assert.ok(pin.files[f], f);
});

function walk(dir, out = []) {
  for (const n of readdirSync(dir)) {
    const p = join(dir, n);
    if (n === "node_modules" || n.startsWith(".git") || n === "dist") continue;
    if (statSync(p).isDirectory()) walk(p, out); else if (/\.(m?js|jsx|ya?ml)$/.test(n)) out.push(p);
  }
  return out;
}

test("nothing outside V2 loads V2 (the site, the API and V1 stay as they were)", () => {
  const v2Own = (p) => p.startsWith("radar-v2/") || p.startsWith("scripts/radar-v2/") || p.startsWith("tests/") || /^\.github\/workflows\/radar-v2(-[a-z0-9]+)?\.yml$/.test(p);
  const offenders = [...walk("src"), ...walk("api"), ...walk("scripts"), ...walk(".github/workflows")].filter((p) => !v2Own(p) && /radar-v2/.test(readFileSync(p, "utf8").replace(/likelink2-radar-v2\|/g, "")));
  // (The sealed texts' own namespace, "likelink2-radar-v2|…", is a format the browser recomputes, never a load of V2.)
  assert.deepEqual(offenders, []);
});

test("V2 never writes into V1: its own release only, none of V1's keys or quotas", () => {
  const wf = readFileSync(".github/workflows/radar-v2.yml", "utf8");
  for (const m of wf.matchAll(/gh release (upload|create|delete|edit)\s+(\S+)/g)) assert.match(m[2], /^("?\$RELEASE"?|radar-v2(-preview)?)$/, `V2 touches release ${m[2]}`);
  assert.match(wf, /RELEASE=radar-v2-preview/);
  assert.match(wf, /RELEASE=radar-v2\b/);
  assert.match(wf, /gh release download radar --dir v1-state --pattern state\.enc/, "V1's state is downloaded, read only");
  assert.ok(!/YOUTUBE_API_KEY|ALIEXPRESS_|META_ADLIB|PINTEREST_TOKEN|IG_ACCESS_TOKEN|CENSUS_API_KEY|BRAND_TELEGRAM|SUPABASE_SERVICE_ROLE/.test(wf), "V2 gets none of the keys whose quotas or powers are V1's");
  assert.ok(!/push-board|radar-board|mode=|api\/store/.test(wf), "V2 calls none of the site's API");
  assert.match(wf, /workflows: \["Trend radar"\]/);
  assert.match(wf, /conclusion == 'success'/);
  for (const f of readdirSync("scripts/radar-v2")) {
    const src = readFileSync(join("scripts/radar-v2", f), "utf8");
    assert.ok(!/writeFileSync\(\s*join\(\s*v1Dir/.test(src), `${f} writes into V1's directory`);
    assert.ok(!/aliexpress\.affiliate|aeCall|googleapis\.com\/youtube|functions\/v1\/api|SUPABASE/.test(src), `${f} asks a door V2 must not ask`);
    // Stage 6 (the owner's go-live yes, 29.11): V2 may reach its OWN Edge Function and nothing else there.
    for (const m of src.matchAll(/functions\/v1\/([a-z0-9-]+)/g)) assert.equal(m[1], "radar-v2", `${f} reaches the Edge Function ${m[1]}`);
  }
  for (const wfName of ["radar-v2.yml", "radar-v2-sentinel.yml"]) {
    const w = readFileSync(join(".github/workflows", wfName), "utf8");
    assert.ok(!/SUPABASE_SERVICE_ROLE|gh release (upload|create|delete|edit) radar\b(?!-v2)/.test(w), `${wfName} holds no database key and never writes V1's release`);
  }
  assert.match(readFileSync(".github/workflows/radar-v2-sentinel.yml", "utf8"), /permissions:\s*\n\s*contents: read/, "the sentinel only reads the repository");
});

test("a V2 run leaves V1's state byte for byte as it was", async () => {
  const { runV2 } = await import("../scripts/radar-v2/run.mjs");
  const root = mkdtempSync(join(tmpdir(), "v2iso-"));
  const v1 = join(root, "v1"); const v2 = join(root, "v2");
  mkdirSync(v1);
  const day = (n) => new Date(Date.parse("2026-11-20T00:00:00Z") + n * 86_400_000).toISOString().slice(0, 10);
  const items = {}; const pool = {};
  for (let i = 0; i < 40; i++) {
    const id = String(1005000000100 + i);
    items[id] = Array.from({ length: 11 }, (_, d) => [day(d), Math.round((40 + i * 7) * Math.pow(1.03 + (i % 5) / 100, d))]);
    pool[id] = { id, title: `new gadget model ${i}`, image: "https://ae01.alicdn.com/x.jpg", link: "https://s.click.aliexpress.com/e/x", price: 20, category: "home", first: day(0), seen: day(10), orders: items[id].at(-1)[1] };
  }
  writeFileSync(join(v1, "items.json"), JSON.stringify(items));
  writeFileSync(join(v1, "fresh.json"), JSON.stringify(pool));
  writeFileSync(join(v1, "board.json"), JSON.stringify({ at: `${day(10)}T05:40:00Z`, ledger: { d: day(10), sha256: "b".repeat(64) } }));
  const snap = () => Object.fromEntries(readdirSync(v1).map((f) => [f, createHash("sha256").update(readFileSync(join(v1, f))).digest("hex")]));
  const before = snap();
  const fetchImpl = async () => { throw new Error("no network in this test"); };
  const out = await runV2(v1, v2, { env: { V2_WORLD: "0" }, fetchImpl, today: "2026-11-30" });
  assert.deepEqual(snap(), before, "V1's files are untouched");
  assert.ok(out.sealed, "V2 sealed its own day");
  assert.ok(readdirSync(v2).every((f) => /^v2-[a-z0-9-]+\.json$/.test(f)), "V2 writes only its own v2-* files");
});
