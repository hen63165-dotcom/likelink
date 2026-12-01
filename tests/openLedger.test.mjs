// 📖 The open proof ledger (/ledger, src/lib/standard/openLedger.js + anchorCheck.js + sha256.js, the page
// src/components/discover/openLedger.jsx). What it pins:
//   · every number comes from the radar's own records: today's real public board (tests/fixtures/ledger, the
//     locked board of 30.11.2026) gives a hit rate of null with its first grade day, never an invented number;
//   · on graded records made by the radar's own producer (radarEvidence.js evidenceOf), the hit rate (all time
//     and the last 30 days), the lead time to the measured surge and the re-grade are computed exactly;
//   · the certificate says "ננעל ראשון ב־LikeLink Radar · X ימים לפני הזינוק · מאומת בביטקוין" only for a graded
//     hit whose seal day is anchored in a Bitcoin block, and a sealed call shows no product behind the lock;
//   · the one-click Bitcoin check reads the real .ots proofs of 20–29.11.2026 offline and accepts a block only
//     when its Merkle root matches (the block explorer is a stub: no network in this file);
//   · every Hebrew word the page prints is free of "לא"/"אין"/"ללא" and the English copy is positive;
//   · the page is wired (route, rewrite, head) and the site keeps exactly 12 Vercel functions.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { createHash, randomBytes } from "node:crypto";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { sanitizeBoard } from "../src/lib/growth/radarBoard.js";
import { evidenceOf } from "../src/lib/growth/radarEvidence.js";
import { sha256Sync } from "../src/lib/standard/sha256.js";
import { checkAnchor, readAnchor } from "../src/lib/standard/anchorCheck.js";
import {
  COPY, TREND_BOOKS, allHebrew, bitcoinOfDay, cleanAnchor, constantBrier, fastestArea, hitCertificate, leadHe, ledgerSummary, marketPulse,
  mergeAnchors, otherRecords, resolvedRows, sealCertificate, shareText, spotlight, surgeOf, v2Status, weeklyPace, whyLine,
} from "../src/lib/standard/openLedger.js";
import { parsePath } from "../src/utils/routing.js";
import { SECTION_SEO } from "../src/lib/publicSeo.js";

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const json = (p) => JSON.parse(read(p));
const BOARD = sanitizeBoard(json("tests/fixtures/ledger/board-2026-11-30.json"));
const EVIDENCE = json("tests/fixtures/ledger/evidence-2026-11-30.json");
const PULSE = json("tests/fixtures/ledger/v2-pulse-2026-11-30.json");
const ANCHORS = mergeAnchors(BOARD.anchors.list);

// No test here may reach the network: any call to the global fetch fails the test that made it.
let realFetch;
before(() => { realFetch = globalThis.fetch; globalThis.fetch = () => { throw new Error("network_used_in_test"); }; });
after(() => { globalThis.fetch = realFetch; });

test("sha256Sync equals node:crypto on every block boundary", () => {
  for (const n of [0, 1, 3, 55, 56, 63, 64, 65, 119, 120, 1000]) {
    const buf = randomBytes(n);
    assert.equal(Buffer.from(sha256Sync(new Uint8Array(buf))).toString("hex"), createHash("sha256").update(buf).digest("hex"), `length ${n}`);
  }
  assert.equal(Buffer.from(sha256Sync("abc")).toString("hex"), "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
});

test("the real Bitcoin anchors of 20–29.11.2026 are read offline, each to its own block", () => {
  assert.equal(ANCHORS.length, 10);
  assert.deepEqual([ANCHORS.at(-1).d, ANCHORS[0].d], ["2026-11-20", "2026-11-29"]);
  for (const a of ANCHORS) {
    const r = readAnchor(a);
    assert.equal(r.state, "READ", a.d);
    assert.equal(r.height, a.height, a.d);
  }
  // The Merkle roots the proofs arrive at, as mempool.space reports blocks 978,087 and 977,779.
  assert.equal(readAnchor(ANCHORS.find((a) => a.d === "2026-11-29")).merkleHex, "e7299313443306e3ee977d00653b37a44b29340c98d87e2a0705f47d22f38230");
  assert.equal(readAnchor(ANCHORS.find((a) => a.d === "2026-11-27")).merkleHex, "5e22732c7135c7f936dd3a5dd4fbceb153091438c6d97dae81e3fd71786abe6f");
  // A proof of another root never passes as this day's.
  assert.equal(readAnchor({ ...ANCHORS[0], sha256: "0".repeat(63) + "1" }).state, "DIGEST_MISMATCH");
  assert.equal(readAnchor({ ...ANCHORS[0], b64: "AAAA" }).state, "UNREADABLE");
});

test("the one-click check accepts a block only when its own Merkle root matches", async () => {
  const a = ANCHORS.find((x) => x.d === "2026-11-29");
  const asked = [];
  const explorer = (merkle, height = a.height) => async (url) => { asked.push(url); return { ok: true, json: async () => ({ id: a.block, height, merkle_root: merkle, timestamp: 1795966367 }) }; };
  const ok = await checkAnchor(a, { fetchImpl: explorer("e7299313443306e3ee977d00653b37a44b29340c98d87e2a0705f47d22f38230") });
  assert.equal(ok.state, "VERIFIED");
  assert.equal(ok.height, 978087);
  assert.equal(asked[0], `https://mempool.space/api/block/${a.block}`);
  assert.equal((await checkAnchor(a, { fetchImpl: explorer("f".repeat(64)) })).state, "ROOT_MISMATCH");
  assert.equal((await checkAnchor(a, { fetchImpl: explorer("e7299313443306e3ee977d00653b37a44b29340c98d87e2a0705f47d22f38230", 1) })).state, "ROOT_MISMATCH");
  assert.equal((await checkAnchor(a, { fetchImpl: async () => { throw new Error("offline"); } })).state, "EXPLORER_ERROR");
});

test("today's real record: no graded trend call yet, so no hit rate and no lead time, only the first grade day", () => {
  const s = ledgerSummary({ board: BOARD, evidence: EVIDENCE, today: "2026-11-30" });
  assert.deepEqual(s.allTime, { graded: 0, hits: 0, rate: null });
  assert.equal(s.rolling.rate, null);
  assert.equal(s.lead.mean, null);
  assert.equal(s.lead.n, 0);
  assert.equal(s.open, 9); // 3 rising calls + 6 new-product envelopes, as the board printed them
  assert.equal(s.firstGrade, "2026-12-04");
  assert.equal(s.rows.length, 0);
});

test("today's real pulse and the sealed spotlight: counts from the board, no product behind the lock", () => {
  const p = marketPulse(BOARD, { locked: true });
  assert.equal(p.readDay, "2026-11-30");
  assert.equal(p.flaggedToday, 0);
  assert.equal(p.rising, 3);
  assert.equal(p.passed, 0);
  assert.deepEqual(p.keptOut, { world: 1, israel: 2, saturated: 0, fading: 0, noise: 0 });
  assert.equal(p.firstListings, 46);
  assert.equal(p.stores, 42);
  assert.equal(p.demandFaster, 20);
  assert.equal(p.supplyMeasured, 118);
  assert.equal(p.kindsRead, 125);
  assert.equal(p.fastest, null);
  assert.equal(p.fastestLocked, true);
  const sp = spotlight(BOARD, "he", { locked: true });
  assert.equal(sp.mode, "SEALED");
  assert.equal(sp.items.length, 6);
  for (const it of sp.items) for (const k of ["title", "id", "image", "buy"]) assert.equal(it[k], undefined, `an envelope never carries ${k}`);
  // A full board read while locked still shows envelopes only.
  const leaky = { ...BOARD, fresh: { risers: [{ id: "1005001", title: "secret item", image: "https://ae01.alicdn.com/x.jpg", buy: "https://s.click.aliexpress.com/e/x", called: "2026-11-30" }] } };
  assert.equal(spotlight(leaky, "he", { locked: true }).mode, "SEALED");
  assert.ok(!JSON.stringify(spotlight(leaky, "he", { locked: true })).includes("secret item"));
});

test("a seal certificate for a real open call: its day, its Bitcoin block and its grading day", () => {
  const sp = spotlight(BOARD, "he", { locked: true });
  const c = sealCertificate(sp.items[0], 0, { anchors: ANCHORS, board: BOARD });
  assert.equal(c.he, "ננעל ב־LikeLink Radar ב־26.11.2026 · מאומת בביטקוין, בלוק 977,709 · הציון בפומבי ב־10.12.2026");
  assert.equal(c.url, "https://likelink2.vercel.app/ledger?c=seal-fresh-2026-11-26-0#cert");
  const text = shareText(c, "he");
  assert.match(text, /יום 4 מתוך 14/);
  assert.ok(text.endsWith(c.url));
  // Today's root is on its way to a block; an older day outside the anchors names the day's root.
  assert.equal(bitcoinOfDay("2026-11-30", ANCHORS, BOARD).state, "SEALED");
  assert.equal(bitcoinOfDay("2026-11-01", ANCHORS, BOARD).state, "ROOT_OF_DAY");
});

// Graded records as the radar's own producer writes them (radarEvidence.js evidenceOf).
function gradedEvidence() {
  const freshCalls = [
    { id: "1005000000000001", title: "Item A", at: "2026-11-20", due: "2026-12-04", base: 100, result: "HIT", growth: 80, gradedAt: "2026-12-04" },
    { id: "1005000000000002", title: "Item B", at: "2026-11-21", due: "2026-12-05", base: 200, result: "HIT", growth: 65, gradedAt: "2026-12-05" },
    { id: "1005000000000003", title: "Item C", at: "2026-11-22", due: "2026-12-06", base: 50, result: "MISS", growth: 10, gradedAt: "2026-12-06" },
    { id: "1005000000000004", title: "Item D", at: "2026-10-20", due: "2026-11-03", base: 100, result: "MISS", growth: -10, gradedAt: "2026-11-03" },
  ];
  const items = {
    "1005000000000001": [["2026-11-20", 100], ["2026-11-21", 120], ["2026-11-22", 140], ["2026-11-23", 155], ["2026-12-04", 180]],
    "1005000000000002": [["2026-11-21", 200], ["2026-11-25", 260], ["2026-11-28", 310], ["2026-12-05", 330]],
    "1005000000000003": [["2026-11-22", 50], ["2026-12-06", 55]],
    "1005000000000004": [["2026-10-20", 100], ["2026-11-03", 90]],
  };
  return evidenceOf({ freshCalls, items, open: false, today: "2026-12-10" });
}

test("graded records: hit rate all time and in the last 30 days, lead time to the measured surge, re-grade", () => {
  const ev = gradedEvidence();
  const s = ledgerSummary({ board: BOARD, evidence: ev, today: "2026-12-10" });
  assert.deepEqual(s.allTime, { graded: 4, hits: 2, rate: 50 });
  assert.equal(s.rolling.from, "2026-11-11");
  assert.deepEqual([s.rolling.graded, s.rolling.hits, s.rolling.rate], [3, 2, 66.7]);
  assert.deepEqual(s.lead, { n: 2, mean: 5, median: 5, hits: 2 });
  assert.deepEqual(s.regrade, { match: 4, differs: [], unreadable: 0 });
  const a = s.rows.find((r) => r.id === "1005000000000001");
  assert.deepEqual(surgeOf(a), { day: "2026-11-23", days: 3, orders: 155, line: 150 });
  assert.equal(s.rows[0].id, "1005000000000003", "newest grade first");
  // A grade that its own readings contradict is named, never hidden.
  const bad = gradedEvidence();
  bad.calls[2] = { ...bad.calls[2], result: "HIT" };
  assert.deepEqual(ledgerSummary({ board: BOARD, evidence: bad, today: "2026-12-10" }).regrade.differs, ["fresh-1005000000000003-2026-11-22"]);
});

test("the hit certificate: the exact words, only for a graded hit, and Bitcoin only when its day is anchored", () => {
  const rows = resolvedRows({ board: BOARD, evidence: gradedEvidence() });
  const a = hitCertificate(rows.find((r) => r.id === "1005000000000001"), { anchors: ANCHORS, board: BOARD });
  assert.equal(a.he, "ננעל ראשון ב־LikeLink Radar · 3 ימים לפני הזינוק · מאומת בביטקוין");
  assert.equal(a.btc.height, 976711);
  const b = hitCertificate(rows.find((r) => r.id === "1005000000000002"), { anchors: ANCHORS, board: BOARD });
  assert.equal(b.he, "ננעל ראשון ב־LikeLink Radar · 7 ימים לפני הזינוק · מאומת בביטקוין");
  assert.equal(hitCertificate(rows.find((r) => r.id === "1005000000000003"), { anchors: ANCHORS }), null, "a miss has no hit certificate");
  const pending = hitCertificate(rows.find((r) => r.id === "1005000000000001"), { anchors: [] });
  assert.equal(pending.he, "ננעל ראשון ב־LikeLink Radar · 3 ימים לפני הזינוק · חותמת הזמן בדרך לבלוק ביטקוין");
  const text = shareText(a, "he");
  assert.match(text, /הזמנות בחנות ב־30 יום: 100 ביום החתימה → 180 ביום הציון/);
  assert.match(text, /ההזמנות עברו את קו ההצלחה ב־23\.11\.2026/);
  assert.ok(text.endsWith("https://likelink2.vercel.app/ledger?c=fresh-1005000000000001-2026-11-20#cert"));
  assert.deepEqual([leadHe(1), leadHe(2), leadHe(9)], ["יום אחד", "יומיים", "9 ימים"]);
});

test("rows from the board itself: rising calls and before-everyone calls, and a capped list marks the window partial", () => {
  const board = { ...BOARD, record: { ...BOARD.record, graded: 20, hits: 9, recent: [{ concept: "cloud-slippers", result: "HIT", at: "2026-11-20", gradedAt: "2026-12-04", growth: 22 }] }, early: { ...BOARD.early, ledger: [{ concept: "ribbon-bag", at: "2026-11-21", due: "2026-12-05", result: "MISS", growth: 4, firsts: {} }] } };
  const s = ledgerSummary({ board, evidence: EVIDENCE, today: "2026-12-10" });
  const stage = s.rows.find((r) => r.book === "stages");
  assert.equal(stage.title, "cloud slippers");
  assert.equal(s.rows.find((r) => r.book === "early").result, "MISS");
  assert.deepEqual(s.rolling.partial, ["stages"]);
  assert.equal(s.allTime.graded, 20);
});

test("the market's pulse on a full board: the fastest area by the median weekly pace of 2+ kinds", () => {
  assert.equal(weeklyPace([["2026-11-23", 100], ["2026-11-30", 150]]), 50);
  assert.equal(weeklyPace([["2026-11-29", 100], ["2026-11-30", 150]]), null, "under 3 days apart is no pace");
  const concepts = [
    { id: "a", kind: "kitchen", series: [["2026-11-23", 100], ["2026-11-30", 130]] },
    { id: "b", kind: "kitchen", series: [["2026-11-23", 100], ["2026-11-30", 110]] },
    { id: "c", kind: "home", series: [["2026-11-23", 100], ["2026-11-30", 400]] },
    { id: "d", kind: "kids", series: [["2026-11-23", 100], ["2026-11-30", 105]] },
    { id: "e", kind: "kids", series: [["2026-11-23", 100], ["2026-11-30", 103]] },
  ];
  assert.deepEqual(fastestArea(concepts), { key: "kitchen", he: "מטבח", en: "Kitchen", medianWeekPct: 20, kinds: 2 });
  const p = marketPulse({ ...BOARD, concepts, fresh: { risers: [{ id: "1", called: "2026-11-30" }, { id: "2", called: "2026-11-30" }] } }, { locked: false });
  assert.equal(p.fastest.key, "kitchen");
  assert.equal(p.flaggedToday, 2);
});

test("before everyone, open: one plain line of why, from the facts on the card", () => {
  const r = { id: "1005", title: "A thing", age: { state: "NEW", firstDay: "2026-11-21", firstOrders: 40 }, weekPct: 60, known: { similar: 350, world: { measured: 51, searched: 0 } }, called: "2026-11-30", due: "2026-12-14" };
  assert.equal(whyLine(r, "he"), "נקרא לראשונה ב־21.11 עם 40 הזמנות · קצב הזמנות ⁦+60%⁩ בשבוע · 350 מודעות דומות בכל אליאקספרס");
  const sp = spotlight({ fresh: { risers: [r] } }, "he", { locked: false });
  assert.equal(sp.mode, "OPEN");
  assert.equal(sp.items[0].title, "A thing");
});

test("the other graded books, each by its own definition, shown under its level too", () => {
  const o = otherRecords(BOARD);
  const by = Object.fromEntries(o.map((x) => [x.id, x]));
  assert.deepEqual([by["range-3-90"].n, by["range-3-90"].rate, by["range-3-90"].atLevel], [1102, 90.4, true]);
  assert.deepEqual([by["range-7-80"].rate, by["range-7-80"].atLevel], [71.2, false]);
  assert.deepEqual([by["chance-3"].brier, by["chance-3"].constant], [0.036, 0.058]);
  assert.ok(by["chance-7"].brier > by["chance-7"].constant, "the 7-day chance is weaker than a constant guess and stays listed");
  assert.deepEqual(by["versus-3"].radar, { hits: 0, of: 20 });
  assert.equal(constantBrier(50), 0.25);
});

test("V2's pulse: only what it says", () => {
  assert.deepEqual(v2Status(PULSE), { sealedDays: 1, first: "2026-11-30", latest: "2026-11-30", claims: 356, lock: "LOCK", chainOk: true, tampered: 0, bitcoin: 2, graded: false, nextGrade: "2026-12-03" });
  assert.equal(v2Status(null), null);
});

test("the anchors archive: the seed is the real board's 10 days, one per day, the archive's first proof kept", () => {
  const seed = json("public/ledger/anchors.json");
  assert.equal(seed.list.length, 10);
  for (const a of seed.list) assert.ok(cleanAnchor(a), a.d);
  assert.deepEqual(seed.list.map((a) => a.d), ANCHORS.map((a) => a.d));
  const older = { ...seed.list[0], height: seed.list[0].height + 1 };
  const merged = mergeAnchors([older], seed.list);
  assert.equal(merged.length, 10);
  assert.equal(merged[0].height, older.height, "a day already in the archive keeps its first published proof");
  assert.match(read(".github/workflows/deploy-frontend.yml"), /node scripts\/ledger\/anchors-archive\.mjs dist\/radar\/board\.json dist\/ledger\/anchors\.json/);
});

// ───────────────────────── The page's words ─────────────────────────
// "לא", "אין", "ללא" as words, also with a joined prefix (ו, ש, כש, ה, מ): the owner's rule of 16.11.
const NEGATION = /(^|[^֐-׿])(?:ו|ש|וש|כש|ה|מ)?(?:לא|אין|ללא)(?=[^֐-׿]|$)/;
const EN_NEGATION = /\b(?:no|not|never|none|nothing|without|cannot)\b|n't\b/i;
// Comments are code notes, never shown: only the literals the code can print are read.
const literals = (src) => [...src.replace(/^\s*\/\/.*$/gm, "").replace(/\/\*[\s\S]*?\*\//g, "").matchAll(/"((?:[^"\\\n]|\\.)*)"|`((?:[^`\\]|\\.)*)`/g)].map((m) => m[1] ?? m[2]);

test("every Hebrew word on the page is free of לא / אין / ללא, and the English copy is positive", () => {
  const files = ["src/components/discover/openLedger.jsx", "src/lib/standard/openLedger.js"];
  const hebrew = [...allHebrew(), SECTION_SEO.ledger.he, SECTION_SEO.ledger.description];
  const english = [SECTION_SEO.ledger.en, ...Object.values(COPY).map((c) => c.en), ...Object.values(TREND_BOOKS).flatMap((b) => [b.en, b.ruleEn])];
  for (const f of files) {
    for (const s of literals(read(f))) {
      if (/[֐-׿]/.test(s)) hebrew.push(s);
      else if (/[a-z]{3,} [a-z]{3,}/i.test(s) && !/^(?:\.|#|https?:|lgr|v2h|lx-)/.test(s) && !/className|=>|\(\)/.test(s)) english.push(s);
    }
  }
  assert.ok(hebrew.length > 80, `the scan read the page's Hebrew (${hebrew.length})`);
  for (const s of hebrew) assert.ok(!NEGATION.test(s), `negation in: ${s}`);
  for (const s of english) assert.ok(!EN_NEGATION.test(s), `negative English in: ${s}`);
  // Certificates and share texts, both languages.
  const rows = resolvedRows({ board: BOARD, evidence: gradedEvidence() });
  const certs = [...rows.map((r) => hitCertificate(r, { anchors: ANCHORS })).filter(Boolean), ...spotlight(BOARD, "he", { locked: true }).items.map((e, i) => sealCertificate(e, i, { anchors: ANCHORS, board: BOARD }))];
  for (const c of certs) {
    assert.ok(!NEGATION.test(c.he) && !NEGATION.test(shareText(c, "he")), c.he);
    assert.ok(!EN_NEGATION.test(c.en) && !EN_NEGATION.test(shareText(c, "en")), c.en);
  }
  // Trademark-safe and hype-free: no exclamation mark, no "the only", "best", "guarantee", "number one".
  const all = [...hebrew, ...english].join("\n");
  assert.ok(!/!|היחיד|הכי טוב|מובטח|מספר אחת|\bthe only\b|\bbest\b|guarantee|number one/i.test(all), "hype word");
});

test("the page is wired: route, rewrite, public page, its own head; exactly 12 Vercel functions", () => {
  assert.deepEqual(parsePath("/ledger"), { type: "ledger" });
  const vercel = JSON.parse(read("vercel.json"));
  assert.ok((vercel.rewrites || []).some((r) => r.source === "/ledger" && r.destination === "/"));
  assert.match(read("src/App.jsx"), /PUBLIC_TYPES = new Set\(\[[^\]]*"ledger"/);
  assert.equal(SECTION_SEO.ledger.path, "/ledger");
  assert.match(read("src/components/discover/PublicSite.jsx"), /lazy\(\(\) => import\("\.\/openLedger\.jsx"\)\)/);
  const count = (dir) => readdirSync(dir).reduce((n, f) => {
    const p = join(dir, f);
    if (statSync(p).isDirectory()) return f.startsWith("_") ? n : n + count(p);
    return /\.(mjs|js)$/.test(f) ? n + 1 : n;
  }, 0);
  assert.equal(count(new URL("../api", import.meta.url).pathname), 12);
});
