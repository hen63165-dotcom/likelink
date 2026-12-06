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
    { h: 3, rank: { hits: 22, of: 80 }, random: { hits: 2, of: 80 }, radar: { hits: 15, of: 80 }, radarDuel: { wins: 0, losses: 3, ties: 1 } },
    { h: 7, rank: { hits: 4, of: 19 }, random: { hits: 0, of: 20 }, radar: { hits: 3, of: 19 }, radarDuel: { wins: 0, losses: 1, ties: 0 } },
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
  assert.equal(p.data.direction, "behind");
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
  assert.match(html, /python3 audit\.py https:\/\/likelink2\.vercel\.app\/audit\.json/);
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
  assert.ok(llms.includes("https://likelink2.vercel.app/audit.py") && llms.includes("https://likelink2.vercel.app/audit.json"));
  const v = JSON.parse(read("vercel.json"));
  const page = v.headers.find((h) => h.source === "/audit");
  assert.match(page.headers.find((x) => x.key === "Content-Security-Policy").value, /script-src 'none'/);
  assert.ok(v.headers.find((h) => h.source === "/audit.(json|py)"));
  assert.match(read("src/components/discover/radar.jsx"), /href="\/audit"/);
  if (hasPython) execFileSync("python3", ["-c", "import ast,sys; ast.parse(open(sys.argv[1]).read())", new URL("../public/audit.py", import.meta.url).pathname]);
});
