// 15.12, the owner: two public links answered 404 (/l/cr-20261215-r.ig before its package was approved, and
// /api/v2/f/grade-20261212-h3 whose /proof page the 6-hourly pages run had not saved yet). The link is now active
// from the gate, lands on its own evidence, and nothing is sent while that evidence is not public.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { judge, plan } from "../scripts/ops/link-check.mjs";
import { evidencePath, evidenceLive } from "../radar-v2/edge/creative.js";

test("a 200 is a pass only with the page's own content (the app shell answers 200 for any path)", () => {
  assert.equal(judge({ status: 404, body: "" }, ["x"]).ok, false);
  assert.equal(judge({ status: 200, body: "<html>shell</html>" }, ["grade-20261212-h3"]).ok, false);
  assert.equal(judge({ status: 200, body: "<title>grade-20261212-h3</title>" }, ["grade-20261212-h3"]).ok, true);
});

test("the plan opens every feed post's link and its proof page, and the fixed evidence pages", () => {
  const p = plan("https://s", [{ id: "grade-20261212-h3" }, { id: "../x" }]);
  assert.ok(p.some((l) => l.url === "https://s/api/v2/f/grade-20261212-h3" && l.must.includes("grade-20261212-h3")));
  assert.ok(p.some((l) => l.url === "https://s/proof/grade-20261212-h3"));
  assert.ok(!p.some((l) => l.url.includes("../x")));
  for (const n of ["ledger", "early receipts", "audit kit", "proof manifest", "V2 sitemap"]) assert.ok(p.some((l) => l.name === n));
});

test("a package's evidence: a receipt's grade page, else its V2 seal page, a V1 subject the ledger", () => {
  assert.equal(evidencePath({ hit: { d: "2026-12-12", h: 3 }, subject: { system: "V2", d: "2026-12-15" } }), "/proof/grade-20261212-h3");
  assert.equal(evidencePath({ subject: { system: "V2", d: "2026-12-15" } }), "/proof/seal-20261215");
  assert.equal(evidencePath({ subject: { system: "V1", d: "2026-12-15" } }), "/radar#ledger");
});

test("evidence is live only at 200 with the page's own id", async () => {
  const f = (status, body) => async () => ({ status, text: async () => body });
  assert.deepEqual(await evidenceLive("/proof/seal-20261215", f(404, "")), { ok: false, why: "http_404" });
  assert.deepEqual(await evidenceLive("/proof/seal-20261215", f(200, "<html>app</html>")), { ok: false, why: "not_the_page" });
  assert.deepEqual(await evidenceLive("/proof/seal-20261215", f(200, "<a href=\"/proof/seal-20261215\">")), { ok: true });
  assert.deepEqual(await evidenceLive("/proof/x", async () => { throw new Error("down"); }), { ok: false, why: "unreachable" });
});

test("nothing goes out while the evidence is not public; the clean link is active from the gate, counted once published", () => {
  const cr = readFileSync("radar-v2/edge/creative.js", "utf8");
  assert.match(cr, /const ev = await evidenceLive\(evidencePath\(row\.facts\)\);\n  if \(!ev\.ok\) return \{ deferred: `evidence_\$\{ev\.why\}` \};\n  await growthRows\(row\);/);
  assert.match(cr, /status=in\.\(PENDING,APPROVED,PUBLISHED\)/);
  assert.match(cr, /if \(p && person\) \{ try \{ await db\("rpc\/v2_feed_step"/);
  const fd = readFileSync("radar-v2/edge/feed.js", "utf8");
  assert.match(fd, /const ev = await evidenceLive\(`\/proof\/\$\{p\.id\}`\);\n    if \(!ev\.ok\) \{ res\.skipped\.push/);
  assert.match(readFileSync(".github/workflows/radar-v2-pages.yml", "utf8"), /cron: "27 \* \* \* \*"/);
});

test("the numbers: a graded post must equal the day's public claims, and the manifest its own counters", async () => {
  const { claimCheck, manifestCheck } = await import("../scripts/ops/link-check.mjs");
  const claims = [
    ...Array.from({ length: 8 }, (_, i) => ({ contender: "v2", kind: "g", h: 3, result: i < 5 ? "HIT" : "MISS" })),
    ...Array.from({ length: 12 }, (_, i) => ({ contender: "rank", kind: "g", h: 3, result: i < 9 ? "HIT" : "MISS" })),
    ...Array.from({ length: 8 }, (_, i) => ({ contender: "v2", kind: "t", h: 3, result: i < 2 ? "HIT" : "MISS" })),
  ];
  const good = { id: "grade-20261212-h3", text: "x\nצמיחה · רדאר V2: 5 מתוך 8\nצמיחה · הדירוג הפשוט: 9 מתוך 12\nמלכודות של רדאר V2 (נשארו מתחת לקו): 2 מתוך 8" };
  assert.equal(claimCheck(good, claims).ok, true);
  assert.equal(claimCheck({ id: "grade-20261212-h3", text: "רדאר V2: 7 מתוך 16" }, claims).ok, false, "the 12.12 mixed line is caught");
  assert.equal(claimCheck({ id: "grade-20261212-h3", text: "צמיחה · רדאר V2: 7 מתוך 16" }, claims).ok, false);
  const measures = { growth_closed: 349, trap_closed: 178, arrival_closed: 78, growth_vs_ranking_points: -39.6 };
  assert.equal(manifestCheck({ trap_closed: 178, sample_size_closed: 605, verified_alpha_spread_vs_ranking: -39.6, measures }).ok, true);
  assert.equal(manifestCheck({ trap_closed: 106, sample_size_closed: 343, verified_alpha_spread_vs_ranking: -43.6, measures }).ok, false, "the 1,000-row cut is caught");
});
