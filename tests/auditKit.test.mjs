// The reviewer's kit (src/lib/radar/auditKit.js, public/audit.py; the owner, 6.12): every statement of the radar with
// its numbers, the bar written in advance and its status, and a Python script any reviewer runs to recompute it all,
// the day's Ed25519 signature included. Pure except the Python runs, which use the local python3 when present.
import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { PINNED_KEY, auditHtml, auditKit, signTest, skillFromBrier } from "../src/lib/radar/auditKit.js";

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const ROOT = JSON.parse(read("tests/fixtures/radar-root-20261205.json"));

// A board shaped like the sanitized public one, with the counts of 5.12 and edge cases around every bar.
const board = {
  at: "2026-12-05T05:50:39.384Z",
  versus: { horizons: [
    // `radar` is the retired low-end rule (it orders nothing since 28.11): the kit must never read it as the pick.
    { h: 3, rank: { hits: 22, of: 80 }, random: { hits: 2, of: 80 }, radar: { hits: 15, of: 80 }, radarDuel: { wins: 0, losses: 3, ties: 1 }, leader: { hits: 10, of: 40, rate: 25 }, leaderDuel: { wins: 0, losses: 1, ties: 1 }, pick: { hits: 20, of: 80 }, pickDuel: { wins: 0, losses: 2, ties: 2 }, leads: ["2026-11-29:lps", "2026-12-02:rank"] },
    { h: 7, rank: { hits: 4, of: 19 }, random: { hits: 0, of: 20 }, radar: { hits: 3, of: 19 }, radarDuel: { wins: 0, losses: 1, ties: 0 }, pick: { hits: 4, of: 19 }, pickDuel: { wins: 0, losses: 0, ties: 1 } },
  ] },
  promise: {
    coverage: [
      { h: 3, level: 80, n: 1724, held: 1432 }, { h: 3, level: 90, n: 1724, held: 1558 },
      { h: 7, level: 80, n: 1178, held: 896 }, { h: 7, level: 90, n: 1178, held: 1003 },
      { h: 14, level: 90, n: 0, held: 0 },
    ],
    chance: [
      { h: 3, n: 1381, skill: 27.2, brier: 0.037, baseRate: 5.4, line: 10, bins: [{ from: 60, n: 6, happened: 83.3 }, { from: 70, n: 14, happened: 100 }] },
      { h: 7, n: 829, skill: null, brier: 0.043, baseRate: 1.9, line: 25, bins: [{ from: 90, n: 35, happened: 8.6 }] },
      { h: 14, n: 0, skill: null, brier: null, baseRate: null, line: 50, bins: [] },
    ],
  },
  googleRace: { all: { calls: 10, read: 10, ahead: 0, googleFirst: 0, quiet: 5, lateRead: 5, unread: 0 } },
  rivals: { all: { calls: 10, compared: 2, ahead: 0, rivalFirst: 0, quiet: 2, beforeTracking: 8 } },
  ledger: { d: ROOT.d, sha256: ROOT.sha256, count: ROOT.count, text: ROOT.text, sig: ROOT.sig },
  anchors: { list: [{ d: "2026-12-04", sha256: "694abfeb43352c385dfae2b753cab2f0e9d2fa3d7bbf370adeb8afeca9aced31", height: 978720, block: "0000000000000000000125f710030928e2e224b6fdbec4c49d02f58c36c7afa7" }] },
};
const kit = auditKit(board, { generatedAt: "2026-12-06T18:00:00Z" });
const byId = Object.fromEntries(kit.claims.map((c) => [c.id, c]));

test("every claim's status follows its bar written in advance", () => {
  assert.equal(byId["momentum-3"].status, "PROVEN", "22/80 against 2/80, Fisher p far under 0.01");
  assert.ok(byId["momentum-3"].test.p < 1e-4);
  assert.equal(byId["momentum-7"].status, "IN_TEST", "under 50 graded a side");
  assert.equal(byId["range-3-90"].status, "PROVEN");
  assert.equal(byId["range-3-80"].status, "PROVEN");
  assert.equal(byId["range-7-80"].status, "NOT_MET", "76.1% under its 78% bar");
  assert.equal(byId["range-7-90"].status, "NOT_MET");
  assert.equal(byId["range-14-90"].status, "IN_TEST");
  assert.equal(byId["chance-3"].status, "PROVEN");
  assert.deepEqual(byId["chance-3"].data.likelyCalls, { n: 20, hits: 19 });
  assert.equal(byId["race-google"].status, "RAW");
  assert.equal(byId["race-trend-blogs"].status, "RAW");
  assert.deepEqual(kit.summary, { PROVEN: 4, NOT_MET: 3, IN_TEST: 5, RAW: 2 });
});

test("a failing chance reads as below its bar even when the public board dropped its negative skill", () => {
  const c = byId["chance-7"];
  assert.equal(c.status, "NOT_MET");
  assert.equal(c.data.skillFrom, "brier_and_base_rate");
  assert.ok(c.data.skill < 0);
  assert.equal(skillFromBrier(0.037, 5.4), 27.6);
  assert.equal(skillFromBrier(null, 5), null);
});

test("the radar's own pick stays in test until the blind test's reading day, its direction printed as it is", () => {
  const p = byId["radar-pick-3"];
  assert.equal(p.status, "IN_TEST");
  assert.equal(p.data.rule, "leader", "the sealed protocol's pick: the leader");
  assert.deepEqual(p.data.radar, { hits: 10, of: 40 }, "never the retired low-end row");
  assert.deepEqual(p.data.mornings, { wins: 0, losses: 1, ties: 1 });
  assert.equal(p.data.direction, "behind");
  const p7 = byId["radar-pick-7"];
  assert.equal(p7.data.rule, "pick", "before the leader has a graded morning, the v1 sheets' pick (as the 30-day report)");
  assert.equal(p7.data.direction, "even");
  assert.equal(p.bar.readOn, "2026-12-29");
  assert.equal(signTest(0, 3), 0.25);
  assert.equal(signTest(0, 4), 0.125);
  assert.equal(signTest(0, 0), null);
});

test("the seal carries the signed root and the pinned key; the signature verifies with Node's own Ed25519", async () => {
  const { createPublicKey, verify } = await import("node:crypto");
  assert.equal(kit.seal.rootSha256, ROOT.sha256);
  assert.equal(kit.seal.signature.message, `likelink2-radar|root|v1|${ROOT.d}|${ROOT.sha256}`);
  const pinned = JSON.parse(read("public/radar-key.json"));
  assert.equal(PINNED_KEY.pub, pinned.pub, "the kit's pinned key is the radar's published key");
  assert.equal(PINNED_KEY.kid, pinned.kid);
  const spki = Buffer.concat([Buffer.from("302a300506032b6570032100", "hex"), Buffer.from(pinned.pub, "base64")]);
  const key = createPublicKey({ key: spki, format: "der", type: "spki" });
  assert.ok(verify(null, Buffer.from(kit.seal.signature.message), key, Buffer.from(ROOT.sig.b64, "base64")));
});

const hasPython = spawnSync("python3", ["--version"]).status === 0;
function runPy(k) {
  const dir = mkdtempSync(join(tmpdir(), "audit-"));
  const file = join(dir, "audit.json");
  writeFileSync(file, JSON.stringify(k));
  return spawnSync("python3", ["-I", new URL("../public/audit.py", import.meta.url).pathname, file], { encoding: "utf8" });
}

test("audit.py recomputes the same statuses and verifies the radar's real signature (pure-Python Ed25519)", { skip: !hasPython && "python3 is missing" }, () => {
  const r = runPy(kit);
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.match(r.stdout, /SHA-256 of the root text equals the root/);
  assert.match(r.stdout, /Ed25519 VERIFIES with key 8bf2d5afd249affc \(the radar's pinned key\)/);
  assert.match(r.stdout, /PROVEN +momentum-3/);
  assert.match(r.stdout, /NOT_MET +chance-7 .*computed here from Brier/);
  assert.match(r.stdout, /summary: PROVEN 4, IN_TEST 5, NOT_MET 3, RAW 2/);
  assert.doesNotMatch(r.stdout, /MISMATCH/);
});

test("audit.py refuses a changed root, a forged signature and a status the counts do not support", { skip: !hasPython && "python3 is missing" }, () => {
  const tampered = JSON.parse(JSON.stringify(kit));
  tampered.seal.rootText = tampered.seal.rootText.replace(/^stages=./, "stages=0");
  const a = runPy(tampered);
  assert.equal(a.status, 2);
  assert.match(a.stdout, /DIFFERS FROM the root/);
  const forged = JSON.parse(JSON.stringify(kit));
  forged.seal.rootSha256 = "0".repeat(64);
  forged.seal.rootText = null;
  const b = runPy(forged);
  assert.equal(b.status, 2);
  assert.match(b.stdout, /Ed25519 FAILS/);
  const inflated = JSON.parse(JSON.stringify(kit));
  inflated.claims.find((c) => c.id === "range-7-90").status = "PROVEN";
  const c = runPy(inflated);
  assert.equal(c.status, 2);
  assert.match(c.stdout, /NOT_MET +range-7-90 .*MISMATCH \(kit says PROVEN\)/);
});

test("the page is static, says what IS in Hebrew, and carries every claim and the way to recompute", () => {
  const html = auditHtml(kit);
  assert.doesNotMatch(html, /<script/i, "no script on the page");
  for (const c of kit.claims) assert.ok(html.includes(`id="${c.id}"`), c.id);
  // 16.12: the kit names the address people see (likelink.ai); likelink2.vercel.app/audit.json still serves the same file.
  assert.match(html, /python3 audit\.py https:\/\/likelink\.ai\/audit\.json/);
  assert.match(html, /<time datetime="2026-12-06" data-updated>/);
  const src = read("src/lib/radar/auditKit.js");
  const hebrew = (src.match(/he: [`"][^`"]*[`"]/g) || []).join(" ") + " " + (src.match(/[֐-׿][^<"`]*/g) || []).join(" ");
  assert.doesNotMatch(hebrew, /(^|[\s(,.])(לא|אין|ללא)(?=[\s,.)]|$)/, "public Hebrew says what IS");
});

test("the build writes the kit, the sitemap lists /audit, llms.txt points to it, the page is locked down", () => {
  assert.match(read("scripts/prerender-products.mjs"), /writeFileSync\(join\(ROOT, "dist\/audit\.json"\)/);
  assert.match(read("scripts/prerender-products.mjs"), /writeFileSync\(join\(ROOT, "dist\/audit\.html"\), auditHtml\(kit\)\)/);
  assert.match(read("scripts/seo/sitemap-pages.mjs"), /path: "\/audit", file: "audit\.html"/);
  const llms = read("public/llms.txt");
  assert.ok(llms.includes("https://likelink.ai/audit.py") && llms.includes("https://likelink.ai/audit.json"));
  const v = JSON.parse(read("vercel.json"));
  const page = v.headers.find((h) => h.source === "/(audit|five|early|edge|decisions)"); // 9.12: the five conditions share its locked-down policy; 12.12: the early receipts too; 16.12: the edge loop too
  assert.match(page.headers.find((x) => x.key === "Content-Security-Policy").value, /script-src 'none'/);
  assert.ok(v.headers.find((h) => h.source === "/(audit.json|audit.py|five.json|early.json|edge.json|decisions.json)"));
  assert.match(read("src/components/discover/radar.jsx"), /href="\/audit"/);
  if (hasPython) execFileSync("python3", ["-c", "import ast,sys; ast.parse(open(sys.argv[1]).read())", new URL("../public/audit.py", import.meta.url).pathname]);
});

// ── One door for both radars (the owner, 6.12): Radar 2's manifest and bundle inside the same kit ──
const BUNDLE = JSON.parse(read("tests/fixtures/v2-bundle-20261206.json"));
const MANIFEST = {
  latest_date: "2026-12-06", latest_sha256_root: BUNDLE.entry.root, latest_chain: BUNDLE.entry.chain, first_date: "2026-11-30",
  sealed_days: 7, unbroken_chain_days: 7, chain_ok: true, tampered_records_count: 0, latest_lock: "LOCK", engine_version: "2.4.1",
  public_key_kid: "c6149feaa7faac2c", public_key_ed25519: "wY6ZTXH7LhwMhyvVdlV+6ZYs6INE5NTtQ0CPOa5yRvI=", public_key_sealed_on: "2026-11-30",
  sample_size_closed: 66, sample_min: 50, sample_status: "building", verified_alpha_spread: null, verified_alpha_spread_vs_ranking: null,
  trap_closed: 26, trap_accuracy: null, verified_lead_time_days: 1, verified_lead_time_n: 3,
  bitcoin_anchor: { d: "2026-12-06", height: 978986, block: "0000000000000000000146de9b132eec88a198f6f70795e6c6aa50fa591ff042" },
};
const kit2 = auditKit(board, { generatedAt: "2026-12-06T18:00:00Z", v2: MANIFEST, v2Bundle: BUNDLE });

test("Radar 2 joins the kit: its chain, its pinned key and its statements in test until the blind test's reading day", async () => {
  assert.equal(kit2.radar2.latestDay, "2026-12-06");
  assert.equal(kit2.radar2.key.pinned, true);
  assert.equal(kit2.radar2.sealedDays, 7);
  assert.ok(kit2.radar2.bundle, "the day's bundle is carried");
  const ids = Object.fromEntries(kit2.claims.map((c) => [c.id, c]));
  assert.equal(ids["radar2-picks"].status, "IN_TEST");
  assert.equal(ids["radar2-picks"].bar.readOn, "2026-12-29");
  assert.equal(ids["radar2-traps"].status, "IN_TEST");
  assert.equal(ids["radar2-lead"].status, "RAW");
  assert.deepEqual(kit2.summary, { PROVEN: 4, NOT_MET: 3, IN_TEST: 7, RAW: 3 });
  // Radar 2's own offline verifier passes the very bundle the kit carries (tests may load it; the site never does).
  const { verifyBundle } = await import("../scripts/radar-v2/verify-bundle.mjs");
  assert.equal(verifyBundle(kit2.radar2.bundle).ok, true);
  // A bundle of another day, or one whose root is not the manifest's, is left out.
  assert.equal(auditKit(board, { v2: { ...MANIFEST, latest_date: "2026-12-07" }, v2Bundle: BUNDLE }).radar2.bundle, null);
  assert.equal(auditKit(board, { v2: { ...MANIFEST, latest_sha256_root: "0".repeat(64) }, v2Bundle: BUNDLE }).radar2.bundle, null);
  assert.equal(auditKit(board, { v2: null }).radar2, null);
});

test("the public words say what Radar 2 is: live, sealed every morning, read on 29.12 (no 'shadow' anywhere a visitor reads)", () => {
  const text = JSON.stringify(kit2.limits) + auditHtml(kit2) + read("public/v1-benchmark.html");
  assert.doesNotMatch(text, /shadow|צל(?=[\s,.)]|$)/i);
  assert.match(auditHtml(kit2), /רדאר 2: השרשרת החתומה/);
});

test("audit.py verifies Radar 2's chain itself and refuses a changed link, another key or a kit that disagrees with its bundle", { skip: !hasPython && "python3 is missing" }, () => {
  const r = runPy(kit2);
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.match(r.stdout, /radar 2: every chain link from the genesis \(7 days\) PASSES/);
  assert.match(r.stdout, /radar 2: the Ed25519 signature PASSES/);
  assert.match(r.stdout, /radar 2: the key is Radar 2's pinned key PASSES/);
  assert.match(r.stdout, /radar 2: the OpenTimestamps proofs commit to the day's chain \(2\) PASSES/);
  assert.match(r.stdout, /IN_TEST +radar2-picks/);
  const link = JSON.parse(JSON.stringify(kit2));
  link.radar2.bundle.chain[2].root = "f".repeat(64);
  const a = runPy(link);
  assert.equal(a.status, 2);
  assert.match(a.stdout, /every chain link from the genesis \(7 days\) FAILS/);
  const key = JSON.parse(JSON.stringify(kit2));
  key.radar2.bundle.key.pub = PINNED_KEY.pub;
  const b = runPy(key);
  assert.equal(b.status, 2);
  assert.match(b.stdout, /the key is Radar 2's pinned key FAILS/);
  const kitSays = JSON.parse(JSON.stringify(kit2));
  kitSays.radar2.sealedDays = 9;
  const c = runPy(kitSays);
  assert.equal(c.status, 2);
  assert.match(c.stdout, /7 sealed days in the chain recomputed here, the kit says 9 \(DIFFERS\)/);
});

test("the build reads Radar 2's manifest and its own bundle address only", () => {
  const src = read("scripts/prerender-products.mjs");
  assert.match(src, /\/\.well-known\/likelink-proof\.json/);
  assert.match(src, /startsWith\(`\$\{PRODUCTION_ORIGIN\}\/api\/v2\/bundle\/`\)/);
  assert.match(src, /auditKit\(radarBoard, \{ v2, v2Bundle \}\)/);
});
