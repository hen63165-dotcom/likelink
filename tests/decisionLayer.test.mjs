// The decision layer (the owner's directive, 13.12): one more search result never turns "open" into "saturated",
// a missing value never becomes a zero, a failed source never becomes a sign, and the title never contradicts
// the lights under it. The radar's own line (2,000 results) and its direction lines are read, never changed.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { hypeOf, measuredNumber, statusOf, demandOf, evidenceOf, HYPE, LIMITS, HYPE_LEVELS } from "../src/lib/growth/hypeMeter.js";
import { oneAnswer, marketLight, demandKnown } from "../src/lib/growth/oneAnswer.js";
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
  assert.deepEqual([demandOf(null), demandOf(""), demandOf(0), demandOf(299), demandOf(300)], ["NOT_MEASURED", "NOT_MEASURED", "FEW", "FEW", "BUYERS"]);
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

test("the results count alone never says open, saturated, crowded or late", () => {
  const BAD = /רווי|פתוח|צפוף|מאוחר|saturated|crowded|late\b|Room to enter|יש מקום להיכנס/;
  for (const n of AROUND) {
    for (const role of ["buy", "sell"]) {
      const m = marketLight(hype(n, null), { role });
      assert.doesNotMatch(m.label + m.text, BAD);
      assert.notEqual(m.tone, "warn");
      assert.match(m.text, /תוצאות חיפוש/);
    }
    const r = T.readingOf({ hype: hype(n, 500) });
    assert.notEqual(T.lightOf(r).light, "red");
    assert.doesNotMatch(T.lightOf(r).he + r.he + r.hintHe, BAD);
  }
  // Red needs two signs together: many results AND a search echo.
  assert.equal(T.lightOf(T.readingOf({ hype: hype(2000, 500, echo) })).light, "red");
  assert.equal(T.lightOf(T.readingOf({ hype: hype(1999, 500, echo) })).light, "yellow");
  assert.match(T.LIGHT_NAMES.red[0], /שני סימנים/);
});

test("the title never contradicts the lights under it", () => {
  const cases = [];
  for (const n of [0, 50, 1999, 2000, 50_000]) for (const orders of [null, 0, 100, 500]) for (const week of [null, -40, -5, 0, 9, 10, 80]) for (const sug of [quiet, echo]) cases.push([n, orders, week, sug]);
  for (const [n, orders, week, sug] of cases) {
    const a = sell(hype(n, orders, sug), week);
    const dir = a.lights.find((l) => l.id === "direction");
    const tag = `${n}/${orders}/${week}/${sug === echo ? "echo" : "quiet"} → ${a.title}`;
    if (dir.tone === "warn") assert.notEqual(a.tone, "good", tag); // falling orders never under a positive title
    if (a.tone === "good") assert.ok(demandKnown(hype(n, orders, sug), week), tag); // a positive title needs measured demand
    if (n >= HYPE.manyListings && week !== null && week >= 10 && sug === quiet) assert.equal(a.basis, "CONFLICTING_EVIDENCE", tag);
    assert.ok(["INFERENCE", "OBSERVED_SIGNAL", "CONFLICTING_EVIDENCE", "INSUFFICIENT_DATA"].includes(a.basis), tag);
    assert.ok(typeof a.next === "string" && a.next.length > 5, tag);
  }
});

test("the acceptance cases of the directive", () => {
  // demand rising, supply steady and low
  assert.equal(sell(hype(300, 500), 30).tone, "good");
  // demand falling, competition low
  assert.equal(sell(hype(40, 500), -30).title, "הביקוש נחלש");
  // competition high, demand accelerating: said as a contradiction, never "late"
  const c = sell(hype(40_000, 5000), 60);
  assert.equal(c.basis, "CONFLICTING_EVIDENCE");
  assert.match(c.line, /הביקוש גדל, וגם התחרות/);
  // a new product with no history, a real zero of orders: measured, and no positive conclusion
  const z = hype(12, 0);
  assert.equal(z.demand, "FEW");
  assert.equal(z.evidence.find((e) => e.id === "orders").status, "MEASURED_ZERO");
  assert.notEqual(sell(z).basis, "INSUFFICIENT_DATA");
  // no search sign: evidence says measured zero, never "no demand"
  assert.equal(z.evidence.find((e) => e.id === "buzz").status, "MEASURED_ZERO");
  // an older server answer (no `demand`): EARLY still implies measured buyers, KNOWN does not
  assert.equal(sell({ level: "EARLY", listings: 640 }).tone, "good");
  assert.equal(sell({ level: "KNOWN", listings: 18420 }).basis, "INSUFFICIENT_DATA");
  assert.equal(T.lightOf("KNOWN").light, "yellow");
  // a late update of the market data: the answer is pending until it arrives, then decided
  assert.equal(sell(null, 30).tone, "pending");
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
  for (const f of ["../public/v2-check.js", "../src/components/discover/radarHome.jsx"]) assert.match(readFileSync(new URL(f, import.meta.url), "utf8"), /lightOf\(r\)/, f);
});
