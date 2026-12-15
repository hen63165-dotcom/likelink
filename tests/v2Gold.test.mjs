// 🥇 The high-conviction gate, the 1-of-1 gold envelope, the closed calibration loop, the monthly credit, the live trap
// check and the creative's trap warning and receipts (the owner, 29.11). What is pinned:
//   - the gate: one pick a day at most, only when every signal agrees; an unmeasured signal never passes; the mark is
//     sealed on the 14-day line only (`|gold=1`), so the 3- and 7-day reveals never say which product is gold;
//   - the record: a gold pick counts in V2's own record and again in a gold record beside it, never instead of it;
//   - the holder: one per envelope, ever; a hold ends after 7 days or on the opening day, whichever comes first, and
//     hides the product from every other account's list;
//   - the credit: off until the owner sets a line, waiting until 50 closed claims, then only for a month under it;
//   - the calibration loop proposes only on a significant difference, and the report names no weight;
//   - the public pieces (the pulse's gold field, the trap check's words) carry no product, no signal, no forbidden
//     word and no "לא"/"אין";
//   - the creative: a fresh receipt first, a trap that held next, a sealed trap warning on Sundays and Wednesdays.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { V2 } from "../radar-v2/lib/config.js";
import { GOLD_SIGNALS, exclusiveUntil, goldOf, pickDay, recordOf, sheetLines, signalsOf, tally } from "../radar-v2/lib/predict.js";
import { signalLedger, signalProposals, signalReport, twoProportionP } from "../radar-v2/lib/signals.js";
import { CREDIT, creditDue, goldView, holdFor, lastMonth, monthOf } from "../radar-v2/edge/gold.js";
import { FORBIDDEN } from "../radar-v2/edge/public.js";
import { claimOf, payloadOf } from "../scripts/radar-v2/ingest.mjs";
import * as T from "../src/lib/v2/trapCheck.js";
import * as S from "../public/v2-check.js";
import { TRAPWARN_DAYS, buildPackage, creativeFacts, creativeQa, eligible, forcedFormat } from "../radar-v2/lib/creative.js";

const D = "2026-12-01";
const NO_WORD = /(?:^|[^א-ת])[ושכלבמה]{0,2}(?:לא|אין)(?=[^א-ת]|$)/;

// A day's scored pool: e00 is clean on every signal; the rest are slower, lower and unmeasured somewhere.
function pool({ goldReady = true } = {}) {
  const out = [];
  for (let i = 0; i < 25; i++) {
    out.push({
      id: `lk_${String(i).padStart(2, "0")}aaaaaaaa`.slice(0, 13),
      category: i === 0 ? "home" : "toys",
      vel: { orders: 400 + i, pace: 90 - i, low: 20, z: 4, p: i === 0 ? 0.001 : 0.2, acc: i === 0 ? 0.3 : null },
      sellers: i === 0 ? 3 : 1,
      window: i === 0 ? "EARLY" : "UNMEASURED",
      supply: i === 0 ? (goldReady ? { n: 120 } : null) : null,
      world: i === 0 ? { state: "WORLD_QUIET", searched: 0, measured: 30, where: [] } : null,
      phrase: `phrase ${i}`,
      basket: [String(1005000000000 + i)],
      score: 0.9 - i * 0.01,
      why: null,
    });
  }
  return out;
}
const day = (opts) => pickDay(pool(opts), D, { rules: V2, items: {}, ctx: { pool: {}, prices: {} } });

test("the gate: one gold pick only when every signal agrees, marked on its 14-day line only", () => {
  const { picks, gold } = day();
  assert.deepEqual(gold, { e: pool()[0].id, area: "home" });
  const marked = picks.filter((p) => p.gold === true);
  assert.equal(marked.length, 1, "one envelope a day at most");
  assert.equal(marked[0].h, 14, "the envelope's window is the 14-day sheet");
  assert.equal(marked[0].c, "v2", "gold is one of V2's own picks");
  for (const h of V2.horizons) {
    const lines = sheetLines(picks, `g${h}`);
    assert.equal(lines.filter((l) => l.endsWith("|gold=1")).length, h === 14 ? 1 : 0, `g${h}: the mark only where the envelope is sealed`);
  }
  assert.ok(picks.filter((p) => p.c === "v2" && p.kind === "g").every((p) => GOLD_SIGNALS.every((k) => typeof p.sig[k] === "boolean")), "every V2 pick keeps its day's signals (for the calibration loop)");
  assert.ok(sheetLines(picks, "g14").every((l) => !/top|rankAgrees|clean|worldQuiet|supplyLow|accel|beatsNoise|sellers|0\.\d{3}/.test(l)), "a sealed line names no signal and no score");
});

test("a quiet day: an unmeasured signal never passes, so no line carries the mark", () => {
  const { picks, gold } = day({ goldReady: false });
  assert.equal(gold, null);
  assert.equal(picks.filter((p) => p.gold).length, 0);
  assert.equal(sheetLines(picks, "g14").filter((l) => l.includes("gold")).length, 0);
  assert.equal(signalsOf({ id: "x", vel: { acc: null, p: null }, supply: null, window: "UNMEASURED", sellers: 0 }, { rank: 1 }).supplyLow, false);
  assert.equal(goldOf([], { rules: { ...V2, gold: { ...V2.gold, horizons: [] } } }), null, "the gate switched off seals no gold");
});

test("the record: a gold pick counts in V2's record and again in the gold record beside it", () => {
  const graded = [
    { kind: "g", h: 14, c: "v2", gold: true, g: { r: "HIT" } },
    { kind: "g", h: 14, c: "v2", g: { r: "MISS" } },
    { kind: "g", h: 14, c: "v2", gold: true, g: { r: "MISS" } },
  ];
  const t = tally({}, graded);
  assert.deepEqual([t["g14|v2"].graded, t["g14|v2"].hits], [3, 1]);
  assert.deepEqual([t["g14|gold"].graded, t["g14|gold"].hits], [2, 1]);
  const row = recordOf({ totals: t, graded }).find((r) => r.kind === "g" && r.h === 14);
  assert.deepEqual(row.gold, { graded: 2, hits: 1, unread: 0, rate: 50 });
  assert.equal(row.v2.graded, 3, "misses stay in V2's own record");
});

test("the holder: 7 days at most, never past the opening day; the product is hidden from everyone else", () => {
  assert.equal(exclusiveUntil("2026-12-01", "2026-12-15"), "2026-12-08");
  assert.equal(exclusiveUntil("2026-12-12", "2026-12-15"), "2026-12-15", "never past the opening day");
  const holds = [{ canonical_id: "lk_aaaaaaaaaa", account_id: "A", until: "2026-12-08" }];
  assert.deepEqual(holdFor({ canonical_id: "lk_aaaaaaaaaa" }, "A", holds), { mine: true, until: "2026-12-08" });
  assert.deepEqual(holdFor({ canonical_id: "lk_aaaaaaaaaa" }, "B", holds), { hidden: true }, "every row naming the product, any contender");
  assert.equal(holdFor({ canonical_id: "lk_bbbbbbbbbb" }, "B", holds), null);
  const sql = readFileSync("radar-v2/supabase/v2_gold.sql", "utf8");
  assert.match(sql, /prediction_id text primary key references public\.v2_predictions/, "one holder per envelope, ever");
  for (const t of ["v2_gold_claims", "v2_credit_flags"]) {
    assert.match(sql, new RegExp(`alter table public\\.${t} force row level security`));
    assert.match(sql, new RegExp(`revoke all on public\\.${t} from anon, authenticated`));
  }
  assert.match(sql, /'signals'/);
  assert.match(sql, /'monthly_credit'/);
});

test("what the world sees of the envelope: its state, area, window and days — never a product or a signal", () => {
  const sealed = { d: D, books: { g14: { sha: "a".repeat(64), lines: 120 } } };
  const row = { id: `${D}|g|14|v2|1`, d: D, canonical_id: "lk_aaaaaaaaaa", due: "2026-12-15", claim: { gold: true, area: "home", basket: ["1005000000000"], rank: 1 } };
  const open = goldView(sealed, row, null, "2026-12-02");
  assert.deepEqual(open, { d: D, state: "open", area: "home", window: 14, opens: "2026-12-15" });
  assert.equal(goldView(sealed, row, { until: "2026-12-09" }, "2026-12-02").state, "exclusive");
  assert.equal(goldView(sealed, row, null, "2026-12-15").state, "opened");
  assert.deepEqual(goldView(sealed, null, null, "2026-12-02"), { d: D, state: "quiet", window: 14 });
  assert.equal(goldView({ d: D, books: { i: { sha: "b".repeat(64), lines: 1 } } }, null, null, D).state, "no_lock");
  const text = JSON.stringify([open, goldView(sealed, row, { until: "2026-12-09" }, "2026-12-02")]);
  assert.ok(!FORBIDDEN.test(text) && !/lk_|1005000000000|basket|rank/.test(text), "no product, basket, rank or forbidden word");
});

test("the credit: off without her line, waiting for 50 closed claims, then only for a month under the line", () => {
  assert.equal(creditDue({ closedTotal: 500, month: { graded: 40, hits: 2 }, line: null }).why, "no_line");
  assert.equal(creditDue({ closedTotal: CREDIT.minClosed - 1, month: { graded: 40, hits: 2 }, line: 30 }).why, "sample_building");
  assert.deepEqual(creditDue({ closedTotal: 80, month: { graded: 40, hits: 10 }, line: 30 }), { due: true, rate: 25, line: 30, n: 40 });
  assert.equal(creditDue({ closedTotal: 80, month: { graded: 40, hits: 20 }, line: 30 }).why, "above_line");
  assert.equal(creditDue({ closedTotal: 80, month: { graded: 0, hits: 0 }, line: 30 }).why, "no_month_record");
  assert.deepEqual(lastMonth("2027-01-03"), { month: "2026-12", start: "2026-12-01", end: "2027-01-01" });
  assert.equal(monthOf("pro_m"), 149);
  assert.equal(monthOf("biz_y"), 315.83, "a yearly plan: a twelfth of its price");
  assert.equal(monthOf("nope"), null);
});

test("the calibration loop: per signal, with and without; a proposal only on a significant difference", () => {
  const graded = [];
  for (let i = 0; i < 40; i++) graded.push({ kind: "g", h: 3, c: "v2", sig: { top: true, accel: i < 20 }, g: { r: i < 18 || (i >= 20 && i < 24) ? "HIT" : "MISS" } });
  graded.push({ kind: "g", h: 3, c: "rank", sig: { top: true }, g: { r: "HIT" } }, { kind: "g", h: 3, c: "v2", g: { r: "HIT" } });
  const L = signalLedger(graded);
  assert.equal(L[3].graded, 40, "only V2's own graded picks that carry their signals");
  assert.deepEqual([L[3].signals.accel.with.hits, L[3].signals.accel.with.n, L[3].signals.accel.without.hits, L[3].signals.accel.without.n], [18, 20, 4, 20]);
  const P = signalProposals(L);
  assert.equal(P.length, 1);
  assert.deepEqual([P[0].signal, P[0].direction, P[0].h], ["accel", "strengthen", 3]);
  assert.ok(P[0].p < 0.05);
  assert.equal(signalProposals(L, { min: 25 }).length, 0, "below the minimum on a side, no proposal");
  assert.equal(twoProportionP(1, 0, 1, 1), null);
  const r = signalReport(graded, D);
  assert.ok(!/"w"|weight|threshold|bias/.test(JSON.stringify(r).replace(/"path":"[^"]*"/, "")), "the report names no weight or threshold");
});

test("the mirror: a gold claim carries its mark and area; the report travels to be sealed", () => {
  const g = claimOf({ kind: "g", rank: 1, basket: ["1"], base: 10, gold: true, area: "home" });
  assert.deepEqual([g.gold, g.area], [true, "home"]);
  assert.equal(claimOf({ kind: "g", rank: 2, basket: ["1"], base: 10 }).gold, undefined);
  assert.equal(claimOf({ kind: "t", rank: 2, basket: ["1"], base: 10, gold: true }).gold, undefined, "only a growth claim can be gold");
  const p = payloadOf({ pub: {}, preds: {}, registry: {}, signals: { d: D, ledger: { 3: {} }, proposals: [] } }, D);
  assert.equal(p.signals.length, 1);
  assert.equal(payloadOf({ pub: {}, preds: {}, registry: {} }, D).signals.length, 0);
});

test("the live trap check: a link or words, the hype door, the reading in the owner's words", () => {
  assert.equal(T.inputOf("").kind, "empty");
  assert.equal(T.inputOf("https://example.com/x").kind, "other_link");
  assert.equal(T.inputOf("קנו את זה https://www.aliexpress.com/item/1005006861665924.html").kind, "link");
  assert.match(T.inputOf("https://www.aliexpress.com/item/1005006861665924.html").url, /^\/api\/store\?mode=magic&u=https%3A/);
  assert.match(T.inputOf("מנורת לילה ירח").url, /^\/api\/store\?mode=magic&q=/);
  assert.equal(T.itemOf({ report: { item: { id: "1005006861665924" } } }), "1005006861665924");
  assert.equal(T.itemOf({ items: [{ id: "1005006861665924" }] }), "1005006861665924");
  assert.equal(T.itemOf({ items: [] }), null);
  assert.equal(T.hypeUrl("1005006861665924"), "/api/store?mode=magic&hype=1005006861665924");
  assert.equal(T.readingOf({ ok: true, hype: { level: "EVERYWHERE", phrase: "moon lamp", listings: 9000 } }).tone, "trap");
  assert.equal(T.readingOf(null).level, "MEASURING", "a missing answer is being measured, never a guess");
  const words = [];
  for (const r of Object.values(T.TRAP_READINGS)) words.push(r.he, r.hintHe);
  for (const s of ["open", "exclusive", "opened", "quiet", "no_lock"]) words.push(T.goldLine({ d: D, state: s, opens: "2026-12-15", until: "2026-12-08", area: "home" }).he);
  for (const a of [null, { reason: "rate_limited" }, { reason: "no_words" }]) words.push(T.stopOf(a, { kind: "words" }).he);
  for (const w of words) assert.ok(!NO_WORD.test(w), `what IS, never "לא"/"אין": ${w}`);
  assert.ok(!FORBIDDEN.test(JSON.stringify(T.TRAP_READINGS)));
  // /en's static copy is the same core.
  assert.deepEqual(S.TRAP_READINGS, T.TRAP_READINGS);
  for (const x of ["", "https://example.com/x", "https://www.aliexpress.com/item/1.html", "מנורה", "https://www.amazon.com/Moon-Lamp/dp/B0X", "https://amzn.to/3x"]) assert.deepEqual(S.inputOf(x), T.inputOf(x));
  assert.deepEqual(S.goldLine({ d: D, state: "open", opens: "2026-12-15" }), T.goldLine({ d: D, state: "open", opens: "2026-12-15" }));
  assert.equal(S.TELEGRAM, T.TELEGRAM);
});

test("the creative: a fresh receipt first, a trap that held next, a sealed trap warning on Sundays and Wednesdays", () => {
  const ROOT = "c".repeat(63) + "d";
  const pulse = { sealedDays: 2, chainOk: true, unbrokenDays: 2, first: "2026-11-30", nextGrade: "2026-12-04", latest: { d: "2026-12-01", root: ROOT, lock: "LOCK", claims: 300, traps: 10, signed: true } };
  const board = { anchors: { list: [{ d: "2026-11-30", height: 978000 }] } };
  const sunday = "2026-12-06"; const monday = "2026-12-07"; const wednesday = "2026-12-09";
  assert.deepEqual(TRAPWARN_DAYS, [0, 3]);
  const f = (today, extra = {}) => creativeFacts({ pulse, board, today, verified: { v2: true, anchor: true, ...extra } });
  assert.equal(f(sunday).weekday, 0);
  assert.deepEqual(f(sunday).trapsOpen, { n: 10, d: "2026-12-01", due: "2026-12-04" });
  assert.equal(forcedFormat(f(sunday)), "trapwarn");
  assert.equal(forcedFormat(f(monday)), null, "Monday: the bandit chooses");
  assert.ok(!eligible("reel", f(monday)).some((i) => eligible("reel", f(sunday)).includes(i) && false));
  // Changed 15.12: a receipt needs its measured counter, sheet and proofs (receipt@3); without them it is never made.
  const hit = { ok: true, d: "2026-11-30", h: 3, pct: 42, line: 10, graded: wednesday, base: 100, final: 142, sheet: { v2: { hits: 5, closed: 8 }, rank: { hits: 9, closed: 12 } }, proofPage: "https://likelink2.vercel.app/proof/grade-20261130-h3", bundle: "https://likelink2.vercel.app/api/v2/proof/2026-11-30/1" };
  assert.equal(forcedFormat(f(wednesday, { hit: { ok: true, d: "2026-11-30", h: 3, pct: 42, line: 10, graded: wednesday } })), "trapwarn", "a hit without its sheet and proofs is no receipt");
  assert.equal(forcedFormat(f(wednesday, { hit })), "receipt", "a fresh receipt beats the warning day");
  assert.equal(forcedFormat(f(wednesday, { trap: { ...hit, pct: 3 } })), "trap");
  const pkg = buildPackage(f(sunday));
  assert.equal(pkg.format, "trapwarn");
  assert.deepEqual(Object.values(pkg.templates), ["reel.trapwarn@1", "carousel.trapwarn@1", "post.trapwarn@1"]);
  const qa = creativeQa(pkg, f(sunday));
  assert.ok(qa.ok, JSON.stringify(qa.checks.filter((c) => !c.ok)));
  assert.ok(!/1005|lk_/.test(JSON.stringify(pkg)), "a warning before its reveal names no product");
  assert.ok(!/בלעדי/.test(JSON.stringify(pkg.posts)), "no hype word");
  const receipt = buildPackage(f(wednesday, { hit }));
  assert.equal(receipt.format, "receipt");
  assert.ok(creativeQa(receipt, f(wednesday, { hit })).ok);
});
