// 🧾 The receipt, version 3 (the owner, 15.12): a package about one product says what was measured (a rolling 30-day
// order counter), from what to what, over which window, the lock and check days, the whole sheet's growth result and
// the simple ranking's under the same conditions, and links that product's own proof (pinned comment and DM only).
// The case is the real 12.12 claim at 3 days: base 100, +21%, sheet V2 5 of 8, the ranking 9 of 12.
import test from "node:test";
import assert from "node:assert/strict";
import { buildPackage, creativeFacts, creativeQa, FORMATS, TEMPLATES } from "../radar-v2/lib/creative.js";
import { receiptFacts } from "../scripts/radar-v2/creative.mjs";

const ROOT = "30d31d0afd8a2b67abe9fbef0a887b9c24a6b309256c1a7516e895d9a174ed3e";
const board = { ledger: { d: "2026-12-14", sha256: ROOT, count: 13 }, anchors: { list: [{ d: "2026-12-13", height: 980000 }] } };
const verified1 = { v1Root: true, v1Sig: true, anchor: true };

// The proofs list of 12.12 as /api/v2/proofs/<d> gives it (growth claims at 3 days, closed).
const LIST = [
  ...Array.from({ length: 8 }, (_, i) => ({ i: 80 + i, contender: "v2", kind: "g", h: 3, result: i < 5 ? "HIT" : "MISS" })),
  ...Array.from({ length: 12 }, (_, i) => ({ i: 200 + i, contender: "rank", kind: "g", h: 3, result: i < 9 ? "HIT" : "MISS" })),
  ...Array.from({ length: 8 }, (_, i) => ({ i: 300 + i, contender: "v2", kind: "t", h: 3, result: i < 2 ? "HIT" : "MISS" })),
];
const BUNDLE = { claim: { line: "g|3|v2|lk_ax4zfcthi3|1005013585721887|100|2026-12-15" }, grade: { pct: 21, graded_on: "2026-12-15" } };

test("the runner reads the counter from the sealed line and the sheet from the same day's growth claims", () => {
  const r = receiptFacts(BUNDLE, { i: 85, h: 3 }, LIST, "2026-12-12");
  assert.equal(r.base, 100);
  assert.equal(r.final, 121);
  assert.deepEqual(r.sheet, { v2: { hits: 5, closed: 8 }, rank: { hits: 9, closed: 12 } }, "traps never join the growth sheet");
  assert.equal(r.proofPage, "https://likelink2.vercel.app/proof/grade-20261212-h3");
  assert.equal(r.bundle, "https://likelink2.vercel.app/api/v2/proof/2026-12-12/85");
});

function facts(extra = {}) {
  const hit = { ok: true, d: "2026-12-12", h: 3, pct: 21, line: 10, graded: "2026-12-15", ...receiptFacts(BUNDLE, { i: 85, h: 3 }, LIST, "2026-12-12"), ...extra };
  return creativeFacts({ board, today: "2026-12-15", verified: { ...verified1, hit } });
}

test("the package says what was measured, the window, both days, the sheet beside the ranking, and passes the gate", () => {
  const f = facts();
  assert.ok(FORMATS.receipt(f));
  const pkg = buildPackage(f);
  assert.equal(pkg.format, "receipt");
  // Changed 17.12: reel.receipt@3 retired (its sheet caption passed 28 letters at two-digit counts); @4 says each side on its own line.
  assert.deepEqual(pkg.templates, { reel: "reel.receipt@4", carousel: "carousel.receipt@3", post: "post.receipt@3" });
  const all = [...pkg.reel.scenes.flatMap((s) => [s.caption, s.say]), ...pkg.carousel.slides.flatMap((s) => [s.title, s.body]), pkg.posts.telegram].join("\n");
  for (const want of ["21%", "100", "121", "30 יום", "12.12", "15.12", "5 מתוך 8", "9 מתוך 12", "הדירוג הפשוט"]) assert.ok(all.includes(want), want);
  assert.match(all, /נמדד פעמיים בהפרש של 3 ימים/, "a counter read twice, never sales in 3 days");
  assert.doesNotMatch(all, /21 מכירות|מכירות/);
  assert.equal(pkg.carousel.slides.length, 6);
  assert.match(pkg.pinned.proof, /api\/v2\/proof\/2026-12-12\/85/);
  assert.match(pkg.dm, /proof\/grade-20261212-h3/);
  assert.deepEqual(pkg.claim.sheet, { v2: { hits: 5, closed: 8 }, rank: { hits: 9, closed: 12 } });
  const qa = creativeQa(pkg, f);
  assert.ok(qa.ok, JSON.stringify(qa.checks.filter((c) => !c.ok)));
});

test("without its sheet or its proof the receipt is never made, and the retired receipts stay retired", () => {
  assert.equal(FORMATS.receipt(facts({ sheet: null })), false);
  assert.equal(FORMATS.receipt(facts({ proofPage: "https://evil.example/x" })), false);
  assert.equal(FORMATS.receipt(facts({ final: 300 })), false, "a final that disagrees with the measured rise is refused");
  for (const kind of ["reel", "carousel", "post"]) assert.ok(TEMPLATES[kind].find((t) => t.id === `${kind}.receipt@2`).retired);
});

test("17.12: two- and three-digit sheet counts still fit the reel's two short caption lines", () => {
  for (const sheet of [{ v2: { hits: 12, closed: 30 }, rank: { hits: 15, closed: 30 } }, { v2: { hits: 120, closed: 300 }, rank: { hits: 150, closed: 300 } }]) {
    const f = facts({ sheet });
    const pkg = buildPackage(f);
    const cap = pkg.reel.scenes.find((s) => s.key === "sheet").caption;
    const lines = cap.split("\n");
    assert.equal(lines.length, 2);
    for (const l of lines) assert.ok([...l].length <= 28, l);
    assert.ok(cap.includes(`${sheet.v2.hits} מתוך ${sheet.v2.closed}`) && cap.includes(`${sheet.rank.hits} מתוך ${sheet.rank.closed}`));
    const qa = creativeQa(pkg, f);
    assert.ok(qa.checks.find((c) => c.id === "captions_short")?.ok, JSON.stringify(qa.checks.filter((c) => !c.ok)));
  }
});
