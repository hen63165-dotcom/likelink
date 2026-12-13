// The decision layer (the owner's directive, 13.12): one more search result never turns "open" into "saturated",
// a missing value never becomes a zero, a failed source never becomes a sign, and the title never contradicts
// the lights under it. The radar's own line (2,000 results) and its direction lines are read, never changed.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { hypeOf, measuredNumber, statusOf, demandOf, evidenceOf, HYPE, LIMITS, HYPE_LEVELS } from "../src/lib/growth/hypeMeter.js";
import { oneAnswer, marketLight } from "../src/lib/growth/oneAnswer.js";
import * as T from "../src/lib/v2/trapCheck.js";
import * as S from "../public/v2-check.js";

const quiet = ["soap dispenser refill"];
const echo = ["soap dispenser tiktok"];
const hype = (listings, orders, suggestions = quiet) => hypeOf({ phrase: "soap dispenser", suggestions, listings, orders });
const sell = (h, weekPct = null) => oneAnswer({ hype: h, weekPct, role: "sell" });
const AROUND = [1998, 1999, 2000, 2001, 2002];

test("a missing value is never a zero", () => {
  for (const v of [null, undefined, "", "  ", NaN, "abc", true, false]) assert.equal(measuredNumber(v), null, String(v));
  assert.equal(measuredNumber(0), 0);
  assert.equal(measuredNumber("0"), 0);
  assert.equal(measuredNumber("1500"), 1500);
  assert.deepEqual([statusOf(null), statusOf(""), statusOf(0), statusOf(7)], ["NOT_MEASURED", "NOT_MEASURED", "MEASURED_ZERO", "MEASURED_VALUE"]);
  assert.deepEqual([demandOf(null), demandOf(""), demandOf(0), demandOf(1), demandOf(299), demandOf(300)], ["NOT_MEASURED", "NOT_MEASURED", "ZERO", "FEW", "FEW", "BUYERS"]);
  // The server reads the store's fields through measuredNumber, never through a bare Number().
  const server = readFileSync(new URL("../api/_utils/magicHandler.mjs", import.meta.url), "utf8");
  assert.match(server, /orders: measuredNumber\(x\?\.lastest_volume\)/);
  assert.doesNotMatch(server, /(?<!measured)Number\(x\?\.lastest_volume\)/);
  assert.doesNotMatch(server, /listings = Number\(/);
});

test("a source that did not answer is no sign either way", () => {
  assert.equal(hype(null, 500).level, "MEASURING");
  assert.equal(hypeOf({ phrase: "soap dispenser", suggestions: null, listings: 100, orders: 500 }).level, "MEASURING");
  const ev = evidenceOf({ buzz: null, listings: null, orders: null });
  assert.deepEqual(ev.map((e) => e.status), ["NOT_MEASURED", "NOT_MEASURED", "NOT_MEASURED"]);
  assert.equal(sell(hype(null, 500)).basis, "INSUFFICIENT_DATA");
  assert.equal(sell(null).tone, "pending");
});

test("scenarios 1 and 2: demand never measured — the same answer on both sides of the line, and no conclusion", () => {
  const titles = new Set();
  for (const n of AROUND) for (const orders of [null, undefined, ""]) {
    const a = sell(hype(n, orders));
    titles.add(a.title);
    assert.equal(a.basis, "INSUFFICIENT_DATA");
    assert.equal(a.tone, "pending");
    assert.ok(a.missing.length >= 1 && a.next);
    assert.equal(T.lightOf(T.readingOf({ hype: hype(n, orders) })).light, "yellow", `home light at ${n}`);
  }
  assert.deepEqual([...titles], ["חסר מידע להכרעה"]);
});

test("scenarios 3 and 4: 500 orders falling 20% — the title follows the fall on both sides of the line", () => {
  for (const n of AROUND) {
    const a = sell(hype(n, 500), -20);
    assert.equal(a.title, "הביקוש נחלש");
    assert.equal(a.tone, "warn");
    assert.match(a.line, /-20%/);
    assert.equal(a.lights.find((l) => l.id === "direction").tone, "warn");
  }
});

test("the results count alone never says open, saturated, crowded or late, and never colours anything", () => {
  const BAD = /רווי|פתוח|צפוף|מאוחר|saturated|crowded|late\b|Room to enter|יש מקום להיכנס/;
  for (const n of AROUND) for (const sug of [quiet, echo]) {
    for (const role of ["buy", "sell"]) {
      const m = marketLight(hype(n, null, sug), { role });
      assert.doesNotMatch(m.label + m.text, BAD);
      assert.equal(m.tone, "fair");
      assert.match(m.text, /תוצאות חיפוש/);
    }
    const r = T.readingOf({ hype: hype(n, 500, sug) });
    assert.equal(T.lightOf(r).light, "yellow");
    assert.doesNotMatch(T.lightOf(r).he + r.he + r.hintHe, BAD);
  }
});

// The outside audit of 14.12 (4,400 simulated scenarios on the production functions) found three faults after the
// first fix. Each is pinned here over a wider grid than the audit's.
const GRID = { listings: [0, 1, 10, 500, 1998, 1999, 2000, 2001, 5000, 60_000], orders: [null, "", 0, 1, 100, 299, 300, 500, 9000], week: [null, -60, -20, -5, -4, 0, 9, 10, 30, 200], sug: [quiet, echo], deal: [null, { state: "REAL_LOW", now: 5, usual: 9, since: "2026-11-16" }, { state: "HIGHER", now: 9, usual: 5, vsUsual: 80, since: "2026-11-16" }] };

test("audit 1: zero orders are never said as orders, on any surface", () => {
  const SAYS_ORDERS = /יש הזמנות|נמדד ביקוש|מדווחת על הזמנות|reports orders|Orders exist|Orders are rising/;
  let n = 0;
  for (const listings of GRID.listings) for (const sug of GRID.sug) for (const week of GRID.week) for (const deal of GRID.deal) {
    const h = hype(listings, 0, sug);
    assert.equal(h.demand, "ZERO");
    const a = oneAnswer({ hype: h, weekPct: week, deal, role: "sell" });
    const l = T.lightOf(T.readingOf({ hype: h }), { weekPct: week });
    const tag = `${listings}/${week}`;
    assert.doesNotMatch(`${a.title} ${a.line} ${h.he} ${h.hint}`, SAYS_ORDERS, tag);
    if (week === null) assert.equal(a.title, "אפס הזמנות ב־30 יום", tag);
    if (l.light !== "red") assert.doesNotMatch(`${l.he} ${l.en}`, SAYS_ORDERS, tag);
    assert.notEqual(l.light, "green", tag);
    n += 1;
  }
  assert.ok(n >= 600);
});

test("audit 2: 1,999 against 2,000 results changes no tone, title, basis or light", () => {
  let n = 0;
  for (const [lo, hi] of [[1999, 2000], [1998, 2001], [0, 60_000], [10, 5000]]) for (const orders of GRID.orders) for (const sug of GRID.sug) for (const week of GRID.week) for (const role of ["buy", "sell"]) for (const deal of GRID.deal) {
    const A = hype(lo, orders, sug), B = hype(hi, orders, sug);
    const a = oneAnswer({ hype: A, weekPct: week, deal, role }), b = oneAnswer({ hype: B, weekPct: week, deal, role });
    const tag = `${lo}→${hi} orders ${orders} week ${week} ${role}`;
    assert.equal(a.title, b.title, tag);
    assert.equal(a.tone, b.tone, tag);
    assert.equal(a.basis, b.basis, tag);
    assert.deepEqual(a.lights.map((x) => x.tone), b.lights.map((x) => x.tone), tag);
    assert.equal(T.lightOf(T.readingOf({ hype: A }), { weekPct: week }).light, T.lightOf(T.readingOf({ hype: B }), { weekPct: week }).light, tag);
    n += 1;
  }
  assert.ok(n >= 4000);
});

test("audit 3: nothing green stands beside a weakening demand, and nothing good without a rising week", () => {
  let n = 0;
  for (const listings of GRID.listings) for (const orders of GRID.orders) for (const sug of GRID.sug) for (const week of GRID.week) for (const deal of GRID.deal) {
    const h = hype(listings, orders, sug);
    const a = oneAnswer({ hype: h, weekPct: week, deal, role: "sell" });
    const l = T.lightOf(T.readingOf({ hype: h }), { weekPct: week });
    const tag = `${listings}/${orders}/${week}`;
    if (week !== null && week <= -5) {
      assert.equal(a.title, "הביקוש נחלש", tag);
      assert.equal(a.tone, "warn", tag);
      assert.ok(a.lights.every((x) => x.tone !== "good"), tag);
      assert.equal(l.light, "red", tag);
    }
    if (a.tone === "good") assert.ok(week !== null && week >= 10, tag);
    if (l.light === "green") { assert.ok(week !== null && week >= 10, tag); assert.equal(h.demand, "BUYERS", tag); }
    if (a.tone === "warn") assert.ok(a.lights.some((x) => x.tone === "warn"), tag);
    assert.ok(["INFERENCE", "OBSERVED_SIGNAL", "INSUFFICIENT_DATA"].includes(a.basis), tag);
    assert.ok(typeof a.next === "string" && a.next.length > 5, tag);
    n += 1;
  }
  assert.ok(n >= 5000);
});

test("the acceptance cases of the directive", () => {
  assert.equal(sell(hype(300, 500), 30).tone, "good"); // demand rising, few results
  assert.equal(sell(hype(40, 500), -30).title, "הביקוש נחלש"); // demand falling, few results
  const c = sell(hype(40_000, 5000), 60); // many results and demand accelerating: both said, never "late"
  assert.equal(c.title, "ההזמנות עולות השבוע");
  assert.match(c.line, /הרבה תוצאות חיפוש לשם/);
  const z = hype(12, 0); // a new listing: a real zero is measured, and said as zero
  assert.equal(z.evidence.find((e) => e.id === "orders").status, "MEASURED_ZERO");
  assert.equal(sell(z).title, "אפס הזמנות ב־30 יום");
  assert.equal(z.evidence.find((e) => e.id === "buzz").status, "MEASURED_ZERO"); // no search sign is a measured zero, no more
  assert.equal(sell(hype(12, 40)).title, "מעט הזמנות למוצר");
  assert.equal(sell(hype(12, 500)).tone, "fair"); // orders with the direction unread: never "good"
  assert.equal(sell({ level: "KNOWN", listings: 18420 }).basis, "INSUFFICIENT_DATA"); // an older server answer
  assert.equal(sell(null, 30).tone, "pending"); // the market data arrives late
});

test("what each number is, is written beside it", () => {
  assert.match(LIMITS.listings.he, /מוכר אחד יכול להופיע בכמה תוצאות/);
  assert.match(LIMITS.orders.he, /שונה ממספר קונים/);
  for (const l of Object.values(HYPE_LEVELS)) assert.doesNotMatch(l.hint + l.he, /מוכרים/, l.he);
  const h = hype(1500, 500);
  assert.equal(h.method, "hype-2");
  assert.equal(h.line, HYPE.manyListings);
  assert.equal(h.evidence.find((e) => e.id === "orders").value, null, "the order count stays on the server");
  const page = readFileSync(new URL("../src/components/discover/magic.jsx", import.meta.url), "utf8");
  for (const mark of ['data-answer="missing"', 'data-answer="next"', 'data-answer="evidence"']) assert.ok(page.includes(mark), mark);
});

test("the browser copy of the home check decides the same way", () => {
  assert.deepEqual(S.LIGHTS, T.LIGHTS);
  assert.deepEqual(S.LIGHT_NAMES, T.LIGHT_NAMES);
  assert.deepEqual(S.TRAP_READINGS, T.TRAP_READINGS);
  for (const n of AROUND) for (const orders of [null, 500]) {
    const a = { hype: hype(n, orders) };
    assert.deepEqual(S.lightOf(S.readingOf(a)), T.lightOf(T.readingOf(a)));
  }
  for (const f of ["../public/v2-check.js", "../src/components/discover/radarHome.jsx"]) assert.match(readFileSync(new URL(f, import.meta.url), "utf8"), /lightOf\(r[,)]/, f);
});

// 14.12, the outside audit's main finding: a Montessori toy shaped as a tissue box was measured by the name
// "tissue box", so the count and the search signs belonged to plain tissue boxes. The store's own categories now
// decide which name is the item's; a name of another kind is said as such and its count is never reported.
import { phraseCandidates, identityOf } from "../src/lib/growth/hypeMeter.js";

test("identity: the most specific name is tried first, and the store's categories decide", () => {
  assert.deepEqual(phraseCandidates("Montessori Baby Tissue Box Toy Sensory Pull Along"), ["montessori tissue box", "tissue box sensory", "tissue box"]);
  assert.deepEqual(phraseCandidates("Gold Hoop Earrings for Women"), ["hoop earrings"]);
  assert.deepEqual(phraseCandidates(""), []);
  assert.ok(phraseCandidates("Montessori Baby Tissue Box Toy Sensory Pull Along", { max: 1 }).length === 1);
  const toy = { c1: "26", c2: "200001383" };
  const same = (n) => Array.from({ length: n }, () => ({ c1: "26", c2: "200001383" }));
  const other = (n) => Array.from({ length: n }, () => ({ c1: "15", c2: "405" }));
  assert.deepEqual(identityOf(toy, [...same(15), ...other(5)]), { state: "CONFIRMED", same: 15, of: 20, by: "store_subcategory" });
  assert.equal(identityOf(toy, [...same(2), ...other(18)]).state, "OTHER_KIND");
  assert.equal(identityOf(toy, [...same(10), ...other(10)]).state, "OTHER_KIND", "exactly half is no majority");
  assert.equal(identityOf(toy, []).state, "NOT_CHECKED");
  assert.equal(identityOf({}, same(20)).state, "NOT_CHECKED", "no category on the item is never a confirmation");
  assert.equal(identityOf({ c1: "26", c2: "" }, [{ c1: "26", c2: "x" }, { c1: "26", c2: "y" }]).by, "store_category");
});

test("identity: another kind's count never reaches the answer, on any surface", () => {
  const h = hypeOf({ phrase: "tissue box", suggestions: echo, listings: 45594, orders: 500, identity: { state: "OTHER_KIND", same: 2, of: 20, by: "store_subcategory" } });
  assert.equal(h.level, "OTHER_KIND");
  assert.equal(h.listings, null);
  assert.deepEqual(h.buzz, []);
  assert.equal(h.demand, "BUYERS", "the item's own orders are still the item's");
  assert.doesNotMatch(JSON.stringify([h.lines, h.he, h.hint]), /45/);
  for (const role of ["buy", "sell"]) {
    const m = marketLight(h, { role });
    assert.equal(m.tone, "pending");
    assert.doesNotMatch(m.text + m.label, /45|הרבה תוצאות|מעט תוצאות/);
  }
  const a = sell(h);
  assert.equal(a.title, "יש הזמנות למוצר");
  assert.match(a.line, /משותף לסוגי מוצר אחרים/);
  assert.doesNotMatch(a.line, /הרבה תוצאות|מעט תוצאות|סימן עקיף/);
  assert.equal(sell(h, -20).title, "הביקוש נחלש");
  const blind = sell(hypeOf({ phrase: "tissue box", suggestions: quiet, listings: 45594, orders: null, identity: { state: "OTHER_KIND", same: 2, of: 20 } }));
  assert.equal(blind.basis, "INSUFFICIENT_DATA");
  assert.ok(blind.missing.includes("שם שמזהה את המוצר הזה בלבד"));
  const r = T.readingOf({ hype: h });
  assert.equal(r.level, "OTHER_KIND");
  assert.equal(T.lightOf(r).light, "yellow");
  assert.match(T.lightOf(r).he, /משותף לסוגי מוצר אחרים/);
  assert.deepEqual(S.lightOf(S.readingOf({ hype: h })), T.lightOf(r));
  const ok = hypeOf({ phrase: "montessori tissue box", suggestions: quiet, listings: 312, orders: 500, identity: { state: "CONFIRMED", same: 17, of: 20, by: "store_subcategory" } });
  assert.equal(ok.level, "EARLY");
  assert.match(ok.lines.at(-1), /17 מתוך 20/);
  const server = readFileSync(new URL("../api/_utils/magicHandler.mjs", import.meta.url), "utf8");
  assert.match(server, /for \(const cand of candidates\)/);
  assert.match(server, /if \(id\.state === "CONFIRMED"\) break;/);
  assert.match(server, /identity\?\.state !== "OTHER_KIND" \? await suggestionsFor/);
});
