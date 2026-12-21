// 🔁 Check it yourself (radarVerify.js): the visitor's browser recomputes every book against the root and
// grades every graded call again from the open evidence. A changed byte, a moved grade, a missing reading:
// each is caught and named, never counted as checked.
import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { BOOK_SEALS, regradeCall, regradeEvidence, sha256Hex, verifyBooks } from "../src/lib/growth/radarVerify.js";
import { ledgerText } from "../src/lib/growth/radarLedger.js";
import { evidenceOf } from "../src/lib/growth/radarEvidence.js";
import { BOOKS } from "../src/lib/growth/radarCore.js";

const sha = (t) => createHash("sha256").update(t).digest("hex");

test("the browser's hash is SHA-256, the same as the run's", async () => {
  assert.equal(await sha256Hex("radar"), sha("radar"));
  assert.deepEqual(Object.keys(BOOK_SEALS).filter((k) => !BOOKS.includes(k)), [], "every checked book is a book of the root");
});

test("every book against its fingerprint and the root; a changed byte is named", async () => {
  const fresh = "1005|2026-11-20|82|2026-12-04|-";
  const luck = `cat|2026-11-20|900|2026-12-04|-|${"a".repeat(64)}`;
  const root = ledgerText({ luck: sha(luck), fresh: sha(fresh), baseline: sha("x") });
  const board = { ledger: { d: "2026-11-26", sha256: sha(root), text: root }, fresh: { seal: { sha256: sha(fresh), text: fresh } }, luck: { seal: { sha256: sha(luck), text: luck } }, baseline: { seal: { sha256: sha("x"), text: null } } };
  const ok = await verifyBooks(board);
  assert.equal(ok.root.ok, true);
  assert.equal(ok.checked, 2);
  assert.equal(ok.matched, 2);
  assert.deepEqual(ok.broken, []);
  assert.deepEqual(ok.unpublished, ["baseline"], "a text too long to publish is said so, never counted as checked");
  const tampered = await verifyBooks({ ...board, fresh: { seal: { sha256: sha(fresh), text: fresh.replace("82", "83") } } });
  assert.deepEqual(tampered.broken, ["fresh"]);
  const moved = await verifyBooks({ ...board, ledger: { ...board.ledger, text: root.replace(sha(fresh), sha("other")) } });
  assert.equal(moved.root.ok, false, "the root's own text must hash to its seal");
  assert.deepEqual(moved.broken, ["fresh"], "a book whose fingerprint is off the root is named");
});

test("every graded call is graded again from the store's readings, by the file's own rule", () => {
  assert.deepEqual(regradeCall({ base: 100, due: "2026-12-04", readings: [["2026-12-01", 140], ["2026-12-05", 151], ["2026-12-04", 149]] }, 50), { state: "GRADED", result: "MISS", growth: 49, on: "2026-12-04" });
  assert.equal(regradeCall({ base: 100, due: "2026-12-04", readings: [["2026-12-01", 200]] }, 50).state, "UNREADABLE");
  const items = { 1000001: [["2026-11-20", 82], ["2026-12-04", 200]], 1000002: [["2026-11-20", 100], ["2026-12-04", 110]], 2000001: [["2026-11-20", 50], ["2026-12-04", 90]] };
  const ev = evidenceOf({
    freshCalls: [{ id: "1000001", at: "2026-11-20", due: "2026-12-04", base: 82, result: "HIT", growth: 143.9 }, { id: "1000002", at: "2026-11-20", due: "2026-12-04", base: 100, result: "HIT", growth: 10 }],
    items, today: "2026-12-04",
    baseline: { naive: [{ id: "2000001", at: "2026-11-20", due: "2026-12-04", base: 50, result: "HIT", rebuilt: "2026-11-26" }], random: [] },
  });
  assert.equal(ev.baseline.naive[0].rebuilt, "2026-11-26", "a rebuilt pick says so in the evidence");
  const r = regradeEvidence(ev);
  assert.equal(r.hitPct, 50);
  assert.deepEqual(r.books.fresh, { graded: 2, matched: 1, differ: ["1000002"], unreadable: 0, hits: 2 }, "a grade the readings do not support is named");
  assert.deepEqual(r.books.naive, { graded: 1, matched: 1, differ: [], unreadable: 0, hits: 1 });
  assert.equal(regradeEvidence({ calls: [] }), null, "no rule in the file: nothing is graded");
});

test("the page runs it in the proof tab and the deploy publishes the evidence next to the board", () => {
  const page = readFileSync("src/components/discover/radar.jsx", "utf8");
  assert.match(page, /<VerifyYourself board=\{board\} \/>/);
  assert.match(page, /id="verify"/);
  const deploy = readFileSync(".github/workflows/deploy-frontend.yml", "utf8");
  assert.match(deploy, /evidence-public\.json dist\/radar\/evidence\.json/);
  const state = readFileSync("scripts/catalog/radar-state.mjs", "utf8");
  assert.match(state, /baseline: files\["baseline\.json"\]/);
});

test("a matching label is distinct from reproducible growth, starting count and exact timing", () => {
  const at = "2026-11-20", due = "2026-12-04", later = "2026-12-05";
  const call = { at, due, gradedAt: due, base: 100, readings: [[at, 100], [due, 160]], result: "HIT", growth: 60 };
  const ev = { at: later, rule: { hitPct: 50, gradeDays: 14 }, calls: [call],
    baseline: { naive: [{ ...call, growth: 62 }, { ...call, readings: [[at, 99], [due, 160]] }],
      random: [{ ...call, gradedAt: later, readings: [[at, 100], [later, 160]] }] } };
  const before = structuredClone(ev);
  assert.deepEqual(regradeEvidence(ev).audit, {
    graded: 4, matched: 4, late: 1, unreadable: 0, baseChecked: 4, baseDiff: 1,
    growthChecked: 4, growthDiff: 1, exact: 1,
  });
  assert.equal(regradeEvidence({ ...ev, rule: { ...ev.rule, gradeDays: 7 } }).audit.exact, 0);
  assert.deepEqual(ev, before);
});

test("an absent or conflicting value never becomes a measured zero or a later result", () => {
  const due = "2026-12-04", later = "2026-12-05";
  const grade = (readings, gradedAt = later) => regradeCall({ base: 100, due, readings, gradedAt }, 50);
  for (const value of [null, "", false, -1, "150", Infinity, 2.5]) {
    assert.equal(grade([[due, value], [later, 200]]).state, "UNREADABLE");
  }
  assert.equal(grade([[due, 150], [due, 149]]).state, "UNREADABLE");
  assert.equal(grade([[later, 160]], due).state, "UNREADABLE");
  assert.equal(grade([[later, 160], [due, 0], [due, 0]]).growth, -100);
  assert.equal(grade([[later, 160], [due, 150]]).result, "HIT");
  const ev = { at: due, rule: { hitPct: 50 }, calls: [{ due, result: "HIT", base: 100, readings: [[later, 200]] }] };
  assert.equal(regradeEvidence(ev).audit.unreadable, 1);
  for (const hitPct of [null, "", 0, -1, "50"]) assert.equal(regradeEvidence({ ...ev, rule: { hitPct } }), null);
  assert.equal(regradeEvidence({ ...ev, at: "2026-02-30" }), null);
});

test("a book cannot count as fully verified without a matching daily record and membership", async () => {
  const text = "published text";
  const root = ledgerText({ luck: sha(text) });
  const board = { ledger: { text: root, sha256: sha(root) }, fresh: { seal: { text, sha256: sha(text) } } };
  const absent = await verifyBooks(board);
  assert.deepEqual(absent.unlinked, ["fresh"]);
  assert.equal(absent.matched, 0);
  const altered = await verifyBooks({ ledger: { text: root, sha256: sha("other") }, luck: board.fresh });
  assert.equal(altered.root.ok, false);
  assert.equal(altered.matched, 0);
});

test("a reproduced miss counts for agreement but never for successful forecasts", () => {
  const at = "2026-12-01", due = "2026-12-15";
  const miss = { at, due, gradedAt: due, result: "MISS", base: 100, growth: 20, readings: [[at, 100], [due, 120]] };
  const hit = { ...miss, result: "HIT", growth: 50, readings: [[at, 100], [due, 150]] };
  const r = regradeEvidence({ at: due, rule: { hitPct: 50, gradeDays: 14 }, calls: [hit, miss, { result: null }], baseline: { random: [miss] } });
  assert.equal(r.gradeDays, 14);
  assert.equal(r.books.fresh.graded, 2);
  assert.equal(r.books.fresh.hits, 1);
  assert.equal(r.books.random.hits, 0);
  assert.equal(r.audit.matched, 3);
  assert.equal(r.audit.exact, 3);
});

test("the public hit count includes late hits, while the on-time result requires matching numbers", () => {
  const at = "2026-11-20", due = "2026-12-04", later = "2026-12-06";
  const hit = { at, due, gradedAt:due, result:"HIT", base:100, growth:50, readings:[[at,100],[due,150]] };
  const miss = { ...hit, result:"MISS", growth:25, readings:[[at,100],[due,125]] };
  const late = { ...hit, gradedAt:later, readings:[[at,100],[later,150]] };
  const ev = { at:later, rule:{hitPct:50,gradeDays:14}, calls:[hit,miss,late],
    baseline:{ naive:[{...hit,rebuilt:"2026-11-25"}], random:[hit] } };
  const result = regradeEvidence(ev);
  assert.equal(result.books.fresh.hits, 2);
  assert.deepEqual(result.timing, {onTime:2, onTimeHits:1, lateHits:1, sharedDays:0});
  ev.calls.push({...late, growth:51}, {...hit,readings:[]}, {...hit,result:"MISS"}, {...hit,base:99});
  assert.deepEqual(regradeEvidence(ev).timing, result.timing);
});

test("only distinct common dates count and all three groups need verified unreconstructed results", () => {
  const at = "2026-11-20", due = "2026-12-04", later = "2026-12-05";
  const hit = { at, due, gradedAt:due, result:"HIT", base:100, growth:50, readings:[[at,100],[due,150]] };
  const other = { ...hit, at:"2026-11-21", due:later, gradedAt:later, readings:[["2026-11-21",100],[later,150]] };
  const shared = (naive,random=[hit]) => regradeEvidence({ at:later, rule:{hitPct:50,gradeDays:14},
    calls:[hit,hit,other], baseline:{naive,random} }).timing.sharedDays;
  assert.equal(shared([hit,hit]), 1);
  assert.equal(shared([other]), 0);
  assert.equal(shared([hit,other],[hit,other]), 2);
  for (const patch of [{rebuilt:later},{gradedAt:later},{gradedAt:null},{growth:51},{readings:[]}])
    assert.equal(shared([{...hit,...patch}]), 0);
  assert.equal(shared([hit],[]), 0);
});
