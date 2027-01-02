// The morning's open list: the simple ranking's order, only open markets kept, niches, margins said as margins,
// outcomes a week later (losses included), and the page's words (what IS only, no promise).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { OPEN_LIST, candidates, chooseOpen, marginOf, nicheOf, outcomesOf, withToday } from "../radar-v3/lib/openList.js";
import { cleanOpenList, openHeadline, cardFacts, quickMargin, isFull, outcomeLine } from "../src/lib/growth/openListView.js";

const T = "2026-12-16";
const series = (a, b) => [["2026-12-09", a], [T, b]];
const entry = (id, title, category) => ({ id, title, image: "https://ae01.alicdn.com/kf/x.jpg", link: "https://s.click.aliexpress.com/e/_abc", price: 12.4, category });
const pool = {
  "1005000000001": entry("1005000000001", "Silicone Kitchen Sink Strainer Basket", "kitchen"),
  "1005000000002": entry("1005000000002", "Magnetic Phone Holder Car Mount", "car"),
  "1005000000003": entry("1005000000003", "Christmas Tree Ornament Ball Set", "home"),
  "1005000000004": entry("1005000000004", "Kids Drawing Tablet Board", "kids"),
  "1005000000005": entry("1005000000005", "Bamboo Bath Mat Rug", "home"),
};
const items = {
  "1005000000001": series(100, 200),   // +100%
  "1005000000002": series(100, 150),   // +50%
  "1005000000003": series(100, 300),   // seasonal: out
  "1005000000004": series(100, 105),   // +5%: under the rising line
  "1005000000005": series(1000, 6000), // 6,000 orders: saturated by size
};

test("candidates: rising, sized, clean, in the simple ranking's order", () => {
  const c = candidates(pool, items, T);
  assert.deepEqual(c.map((x) => x.id), ["1005000000001", "1005000000002"]);
  assert.equal(c[0].niche, "home");
  assert.equal(nicheOf("earbuds"), "gadgets");
  assert.equal(nicheOf("unknown"), "more");
});

test("only open markets are kept; the tally counts every reading", () => {
  const c = candidates(pool, items, T);
  const r = chooseOpen(c, { "1005000000001": { unknown: true, reason: "OPEN", similar: 340 }, "1005000000002": { unknown: false, reason: "SATURATED", similar: 9100 } });
  assert.deepEqual(r.tally, { read: 2, open: 1, saturated: 1, buzz: 0, unread: 0 });
  assert.equal(r.open[0].listings, 340);
  assert.equal(r.open[0].margin, Math.round((Math.ceil(12.4 * 2.5) - 0.1 - 12.4) * 10) / 10);
  const unread = chooseOpen(c, { "1005000000001": { unknown: false, reason: "NOT_CHECKED", similar: null } });
  assert.equal(unread.tally.unread, 1);
  assert.equal(unread.open.length, 0);
});

test("at most 3 per niche and 12 in all", () => {
  const many = Array.from({ length: 20 }, (_, i) => ({ id: String(1006000000000 + i), niche: i < 10 ? "home" : "kids", price: 10 }));
  const rd = Object.fromEntries(many.map((m) => [m.id, { unknown: true, reason: "OPEN", similar: 10 }]));
  const r = chooseOpen(many, rd);
  assert.equal(r.open.filter((o) => o.niche === "home").length, OPEN_LIST.perNiche);
  assert.equal(r.open.length, 6);
});

test("a week later every item is read again; unread stays unread", () => {
  const hist = withToday([], "2026-12-09", [{ id: "1005000000001", title: "A", orders: 100 }, { id: "1005000000002", title: "B", orders: 100 }]);
  const out = outcomesOf(hist, { "1005000000001": [["2026-12-16", 140]], "1005000000002": [] }, T);
  assert.equal(out[0].read, 1);
  assert.equal(out[0].grew, 1);
  assert.equal(out[0].rows[1].unread, true);
  assert.equal(outcomesOf(hist, {}, "2026-12-15").length, 0);
  assert.equal(marginOf(null).margin, null);
});

const doc = {
  d: T, rising: 60, read: 60, saturated: 46, buzz: 4, unread: 2,
  niches: { home: "בית" }, rules: { grewPct: 25, outcomeDays: 7 },
  open: [{ id: "1005000000001", titleHe: "סל סינון לכיור", image: "https://ae01.alicdn.com/kf/x.jpg", link: "https://s.click.aliexpress.com/e/_abc", niche: "home", weekPct: 100, orders: 200, listings: 340, cost: 12.4, sale: 30.9, margin: 18.5, markup: 2.5 },
    { id: "1005000000009", title: "bad link", image: "https://ae01.alicdn.com/kf/x.jpg", link: "https://evil.example/x", niche: "home" }],
  outcomes: [{ d: "2026-12-09", due: T, read: 3, grew: 2, rows: [] }],
};

test("the page keeps only clean items and says the morning's work, what IS only", () => {
  const l = cleanOpenList(doc);
  assert.equal(l.open.length, 1);
  const h = openHeadline(l);
  assert.match(h.work, /עברנו על 60 מוצרים/);
  assert.match(h.work, /50 מהם כבר עמוסים/);
  assert.match(h.now, /המוצר היחיד/);
  assert.match(cardFacts(l.open[0]).join(" "), /מרווח לפני פרסום ומשלוח ₪18.5/);
  assert.equal(outcomeLine(l.outcomes[0]), "רשימת 9.12: 2 מתוך 3 עלו ב־25% ויותר עד 16.12");
  assert.match(openHeadline({ ...l, open: [] }).now, /הרשימה הבאה נבנית מחר בבוקר/);
  assert.equal(cleanOpenList({ d: "x" }), null);
});

test("the quick margin and a full market", () => {
  assert.deepEqual(quickMargin(10, 2.5), { cost: 10, sale: 24.9, margin: 14.9, markup: 2.5 });
  assert.equal(quickMargin(0), null);
  assert.equal(isFull({ listings: 2500 }), true);
  assert.equal(isFull({ listings: 300, level: "EARLY" }), false);
});

test("the words promise nothing and use no negative word", () => {
  const files = ["src/lib/growth/openListView.js", "src/components/discover/OpenList.jsx"].map((f) => readFileSync(new URL(`../${f}`, import.meta.url), "utf8"));
  const hebrew = files.join("\n").match(/["`][^"`]*[֐-׿][^"`]*["`]/g) || [];
  for (const s of hebrew) {
    assert.doesNotMatch(s, /(^|[\s"`])(לא|אין|ללא)(?=[\s,.:!?"`]|$)/u, s);
    assert.doesNotMatch(s, /מובטח|בטוח|הכי טוב|תרוויח/u, s);
  }
});

test("one listing per name: two sellers of the same thing are one product", () => {
  const two = [{ id: "1007000000001", niche: "more", phrase: "fishing line", price: 16 }, { id: "1007000000002", niche: "more", phrase: "fishing line", price: 16 }];
  const r = chooseOpen(two, Object.fromEntries(two.map((m) => [m.id, { unknown: true, reason: "OPEN", similar: 240 }])));
  assert.equal(r.open.length, 1);
});

test("the store's long /s/ affiliate links are kept (16.12: the first published list had only those)", async () => {
  const { cleanOpenList } = await import("../src/lib/growth/openListView.js");
  const o = { id: "1005012888999453", title: "x", link: `https://s.click.aliexpress.com/s/${"pyFri10M6l".repeat(80)}`, image: "https://ae-pic-a1.aliexpress-media.com/kf/S1.jpg" };
  assert.equal(cleanOpenList({ d: "2026-12-16", open: [o] }).open.length, 1);
  assert.equal(cleanOpenList({ d: "2026-12-16", open: [{ ...o, link: "https://evil.example/s/abc" }] }).open.length, 0);
});

const freight = {
  ...entry("1005013802194769", "Freight link Don't place an order casually thanks", "more"),
  titleHe: "שירות משלוחים אנא אל תבצעו הזמנה באופן שרירותי תודה",
  orders: 203, weekPct: 150.7, listings: 1066, cost: 349.7, sale: 874.9, margin: 525.2, markup: 2.5,
};
const realWithShipping = {
  ...entry("1005013802194770", "Silicone Kitchen Sink Strainer Basket Free Shipping", "kitchen"),
  titleHe: "סל סינון לכיור עם משלוח חינם", orders: 200, weekPct: 100, listings: 0,
  cost: null, sale: null, margin: null, markup: null, niche: "home",
};

test("non-product freight/payment listings never reach market recommendations; genuine free-shipping products survive", async () => {
  const { isNonProductListing } = await import("../src/lib/growth/openListEligibility.js");
  for (const title of [freight.title, "Additional Shipping Fee", "Payment link for the difference", "Price difference", "Freight-link", "קישור לתשלום משלוח"]) {
    assert.equal(isNonProductListing({ title }), true, title);
  }
  assert.equal(isNonProductListing({ title: "Product", titleHe: freight.titleHe }), true);
  for (const title of [realWithShipping.title, realWithShipping.titleHe, "Free shipping cotton shirt", "Shipping container toy model"]) {
    assert.equal(isNonProductListing({ title }), false, title);
  }
  const products = { [freight.id]: freight, [realWithShipping.id]: realWithShipping };
  const daily = { [freight.id]: series(80, 203), [realWithShipping.id]: series(100, 200) };
  assert.deepEqual(candidates(products, daily, T).map(o => o.id), [realWithShipping.id]);
  const readings = Object.fromEntries(Object.keys(products).map(id => [id, { unknown: true, reason: "OPEN", similar: 10 }]));
  assert.deepEqual(chooseOpen(Object.values(products), readings).open.map(o => o.id), [realWithShipping.id]);
  assert.deepEqual(cleanOpenList({ d: T, open: Object.values(products) }).open.map(o => o.id), [realWithShipping.id]);
});

test("the public-copy gate excludes the exact freight row without rewriting historical evidence or measurements", async () => {
  const { publicOpenList } = await import("../src/lib/growth/openListEligibility.js");
  const raw = { d: "2027-01-02", read: 1, saturated: 0, buzz: 0, shown: 1, open: [freight],
    history: [{ d: "2027-01-01", items: [{ id: freight.id, title: freight.titleHe, orders: 188 }] }],
    outcomes: [{ d: "2026-12-26", read: 1, grew: 0 }] };
  const before = structuredClone(raw);
  const safe = publicOpenList(raw);
  assert.deepEqual(raw, before);
  assert.deepEqual(safe.history, before.history);
  assert.deepEqual(safe.outcomes, before.outcomes);
  assert.deepEqual(safe.open, []);
  assert.equal(safe.shown, 0);
  assert.equal(safe.excludedNonProduct, 1);
  assert.deepEqual(publicOpenList(safe), safe);
  const clean = cleanOpenList(safe);
  assert.equal(clean.openCount, 0);
  assert.equal(clean.excludedNonProduct, 1);
  assert.match(openHeadline(clean).now, /ריקה לאחר הבדיקה והסינון/);
  assert.match(openHeadline(clean, "en").now, /No eligible recommendations/);
  assert.doesNotMatch(openHeadline(clean).now, /כל המוצרים/);
  assert.doesNotMatch(openHeadline(clean, "en").now, /All the listings/);
  assert.throws(() => publicOpenList({ d: T, open: null }));
});

test("null, blank, boolean and missing offer fields stay unknown; measured zero is preserved", () => {
  const unknown = { ...realWithShipping, orders: null, listings: null, cost: "", sale: null, margin: false, markup: undefined };
  const zero = { ...realWithShipping, id: "1005013802194771", orders: 0, listings: "0", cost: 0, sale: 0, margin: 0, markup: 2.5 };
  const [a,b] = cleanOpenList({ d: T, open: [unknown,zero] }).open;
  for (const f of ["orders","listings","cost","sale","margin","markup"]) assert.equal(a[f], null, f);
  for (const f of ["orders","listings","cost","sale","margin"]) assert.equal(b[f], 0, f);
  assert.doesNotMatch(cardFacts(a).join(" "), /₪0|מוכרים דומים/);
  assert.doesNotMatch(cardFacts(a,"en").join(" "), /₪0|Similar listings/);
  assert.match(cardFacts(a,"en").join(" "), /unknown/);
  assert.match(cardFacts(b,"en").join(" "), /Similar listings on AliExpress: 0/);
  const empty = cleanOpenList({ d: T, read: 0, open: [] });
  assert.match(openHeadline(empty).now,/ריקה/);
  assert.match(openHeadline(empty,"en").now,/No eligible/);
});

test("open list accepts true image subdomains and rejects misleading hosts and invalid snapshots", () => {
  const row = entry("1005013802194775", "Canvas Shoulder Bag", "style");
  const doc = { d: T, open: [row] };
  assert.equal(cleanOpenList(doc).open.length, 1);
  for (const image of ["https://notalicdn.com/x", "https://fake-aliexpress.com/x", "https://alicdn.com.other.example/x", [row.image]]) {
    assert.equal(cleanOpenList({ ...doc, open: [{...row, image}] }).open.length, 0);
  }
  assert.equal(cleanOpenList({ ...doc, open: null }), null);
  assert.equal(cleanOpenList({ ...doc, d: "2026-02-30" }), null);
  assert.equal(cleanOpenList({ ...doc, open: [] }).openCount, 0);
});
