// 🏷️ The deal gate (src/lib/growth/dealTruth.js; the owner, 5.12: "lead everyone to reliable deals… never offer
// people deals for nothing, without lying"): a product is a deal only by the radar's own daily price record, about
// the very price the visitor sees; the seller's "before" price never makes one. These tests pin that, the public
// file the deploy writes, and the words.
import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DEAL_TRUST, aeItemId, dealLine, priceTruthFor, radarPriced, siteTruth, trustedDeal, verdictOf } from "../src/lib/growth/dealTruth.js";
import { buildPublicGraph } from "../src/lib/publicDiscovery.js";
import { writeSiteTruth } from "../scripts/catalog/price-ledger.mjs";

const D0 = Date.parse("2026-11-20T00:00:00Z");
const day = (i) => new Date(D0 + i * 86_400_000).toISOString().slice(0, 10);
const flat = (n, p) => Array.from({ length: n }, (_, i) => [day(i), p]);
// Usual 100, once 85 on the first morning, 90 today: under the usual, above the lowest.
const lower = () => [[day(0), 85], ...flat(10, 100).slice(1), [day(10), 90]];

test("the item number: aliexpressId, the ae- id, or the store's item page", () => {
  assert.equal(aeItemId({ aliexpressId: "1005006861665924" }), "1005006861665924");
  assert.equal(aeItemId({ id: "ae-1005003711297938" }), "1005003711297938");
  assert.equal(aeItemId({ storeUrl: "https://www.aliexpress.com/item/1005008181803185.html" }), "1005008181803185");
  assert.equal(aeItemId({ id: "p-live-01" }), null);
});

test("the radar's verdict from its own record: lower, the lowest, a raise undone, too short", () => {
  assert.equal(verdictOf(lower()).state, "LOWER");
  assert.equal(verdictOf([...flat(10, 100), [day(10), 80]]).state, "REAL_LOW");
  const raised = [...flat(8, 60), [day(8), 100], [day(9), 100], [day(10), 60]];
  assert.equal(verdictOf(raised).state, "RAISED", "a sale that only undoes a raise the radar saw");
  assert.equal(verdictOf([[day(0), 100], [day(1), 90]]).state, "SHORT");
  assert.equal(verdictOf([]), null);
  const v = verdictOf(lower());
  assert.deepEqual(Object.keys(v).sort(), ["day", "held", "now", "readings", "since", "state", "usual", "low", "vsUsual"].sort());
});

test("the public file holds the site's own items only", () => {
  const ledger = { 111111111: lower(), 222222222: flat(11, 50), 333333333: flat(11, 9) };
  const t = siteTruth(ledger, ["111111111", "222222222", "999999999"]);
  assert.deepEqual(Object.keys(t.items).sort(), ["111111111", "222222222"]);
  assert.equal(t.items["111111111"].state, "LOWER");
  assert.equal(t.items["222222222"].state, "SAME");
  assert.equal(t.at, day(10));
});

test("a verdict is carried only for the price the visitor sees: the store's price, fresh, the same price", () => {
  const site = { items: { 111111111: { state: "LOWER", now: 90, usual: 100, low: 95, since: day(0), vsUsual: -10, readings: 10, day: day(10) } } };
  const now = Date.parse(`${day(10)}T12:00:00Z`);
  const good = { aliexpressId: "111111111", price: 90, priceSource: "aliexpress_api", priceCheckedAt: `${day(10)}T05:00:00Z` };
  assert.equal(priceTruthFor(good, site, { now }).state, "LOWER");
  assert.equal(priceTruthFor({ ...good, priceSource: "hand" }, site, { now }), null, "a price the store did not confirm");
  assert.equal(priceTruthFor({ ...good, priceCheckedAt: `${day(7)}T05:00:00Z` }, site, { now }), null, "a price checked more than 48 hours ago");
  assert.equal(priceTruthFor({ ...good, price: 85 }, site, { now }), null, "the shown price differs from the judged one");
  assert.equal(priceTruthFor(good, site, { now: Date.parse(`${day(14)}T12:00:00Z`) }), null, "a verdict older than two days");
  assert.equal(priceTruthFor({ ...good, aliexpressId: "222222222" }, site, { now }), null, "an item the radar has no record of");
  assert.equal(priceTruthFor(good, null, { now }), null, "the file unread: no deal");
});

test("the newest store price: the radar's morning reading replaces an older stored price, dated by its day; never an older one", () => {
  const site = { items: { 111111111: { state: "REAL_LOW", now: 36.99, usual: 42.59, low: 40.9, since: day(0), vsUsual: -13, readings: 19, day: day(10), held: 1 } } };
  const now = Date.parse(`${day(10)}T15:00:00Z`);
  // The live case of 5.12: the stored price was read a month earlier; the radar read the store this morning.
  const stale = { id: "ae-111111111", price: 40.79, priceSource: "aliexpress_api", priceCheckedAt: "2026-11-06T16:43:04.520Z" };
  const shown = radarPriced(stale, site, { now });
  assert.equal(shown.price, 36.99);
  assert.equal(shown.priceSource, "aliexpress_api");
  assert.equal(shown.priceCheckedAt, day(10));
  assert.equal(shown.priceReadBy, "radar");
  assert.deepEqual(shown.priceStored, { price: 40.79, priceSource: "aliexpress_api", priceCheckedAt: "2026-11-06T16:43:04.520Z" });
  assert.equal(stale.price, 40.79, "the product itself is never changed");
  const t = priceTruthFor(shown, site, { now });
  assert.equal(trustedDeal({ ...shown, priceTruth: t }).discountPct, 13, "the deal the stale price hid");
  // A price the store answered on the radar's day or later stays as it is (the verdict's 1% check then decides).
  const fresh = { ...stale, price: 38, priceCheckedAt: `${day(10)}T09:00:00Z` };
  assert.equal(radarPriced(fresh, site, { now }), fresh);
  // A reading older than two days, a future one, no reading, no item number: unchanged.
  assert.equal(radarPriced(stale, site, { now: Date.parse(`${day(14)}T12:00:00Z`) }), stale);
  assert.equal(radarPriced(stale, site, { now: Date.parse(`${day(7)}T12:00:00Z`) }), stale);
  assert.equal(radarPriced(stale, null, { now }), stale);
  assert.equal(radarPriced({ id: "p-live-05", price: 56.72 }, site, { now }).price, 56.72);
  // A hand-entered price on an AliExpress item gives way to the store's own price.
  assert.equal(radarPriced({ id: "ae-111111111", price: 25 }, site, { now }).price, 36.99);
});

test("a deal only for REAL_LOW or LOWER, under the usual price the radar recorded", () => {
  const p = (state, usual = 100) => ({ price: 80, priceTruth: { state, usual, since: day(0), readings: 9 } });
  for (const s of DEAL_TRUST.states) assert.equal(trustedDeal(p(s)).discountPct, 20);
  for (const s of ["RAISED", "DROPPED", "SAME", "HIGHER", "SHORT", "UNTRACKED"]) assert.equal(trustedDeal(p(s)), null, s);
  assert.equal(trustedDeal(p("LOWER", 80)), null, "never at or above the usual price");
  assert.equal(trustedDeal({ price: 80, originalPrice: 200 }), null, "the seller's list price is never a deal");
  const deep = (held) => ({ price: 40, priceTruth: { state: "REAL_LOW", usual: 100, since: day(0), held } });
  assert.equal(trustedDeal(deep(1)), null, "60% under the usual on one morning only: it waits for a second");
  assert.equal(trustedDeal(deep(2)).discountPct, 60);
  assert.equal(trustedDeal(deep(undefined)), null);
  assert.equal(verdictOf([...flat(10, 100), [day(10), 40]]).held, 1);
  assert.equal(verdictOf([...flat(9, 100), [day(9), 40], [day(10), 40.2]]).held, 2);
});

test("the words say what the radar recorded, and nothing it did not", () => {
  const he = dealLine({ discountPct: 20, was: 100, since: "2026-11-20", state: "LOWER" }, "he");
  assert.match(he, /20% מתחת למחיר הרגיל שהראדאר רשם מאז 20\.11/);
  assert.match(dealLine({ discountPct: 20, was: 100, since: "2026-11-20", state: "REAL_LOW" }, "he"), /הכי נמוך שהראדאר רשם/);
  assert.match(dealLine({ discountPct: 20, was: 100, since: "2026-11-20", state: "LOWER" }, "en"), /under the usual price the radar recorded since 20\.11/);
  for (const t of [he, dealLine({ discountPct: 5, was: 10, since: "2026-11-20", state: "REAL_LOW" }, "he")]) assert.doesNotMatch(t, /ירד מ|(^|\s)(לא|אין|ללא)(\s|$)|!/);
});

test("the catalog copy of 5.12: every product carried a seller's list price, and none is a deal without the radar's record", () => {
  const doc = JSON.parse(readFileSync("public/snapshot/kv.json", "utf8"));
  const raw = doc.keys["marketplace:products"];
  const products = Array.isArray(raw) ? raw : JSON.parse(raw);
  const marketers = (() => { const m = doc.keys["marketplace:marketers"]; return Array.isArray(m) ? m : JSON.parse(m || "[]"); })();
  assert.ok(products.filter((p) => Number(p.originalPrice) > Number(p.price)).length > 0);
  const g = buildPublicGraph({ products, marketers });
  assert.deepEqual(g.deals, [], "the seller's 'before' price makes no deal");
  assert.ok(g.products.every((p) => p.deal === null));
});

test("the deploy's file: the site's items' verdicts from the ledger, written beside the shards", async () => {
  const dir = mkdtempSync(join(tmpdir(), "site-truth-"));
  const src = join(dir, "prices-public.json");
  const snap = join(dir, "kv.json");
  writeFileSync(src, JSON.stringify({ ledger: { 1005000000000001: lower(), 1005000000000002: flat(11, 40) }, seals: {} }));
  writeFileSync(snap, JSON.stringify({ keys: { "marketplace:products": [{ id: "ae-1005000000000001" }, { id: "p-x", aliexpressId: "1005000000000002" }, { id: "p-y" }] } }));
  const t = await writeSiteTruth(src, dir, snap);
  const file = JSON.parse(readFileSync(join(dir, "site.json"), "utf8"));
  assert.deepEqual(file, t);
  assert.deepEqual(Object.keys(file.items).sort(), ["1005000000000001", "1005000000000002"]);
  assert.equal(file.items["1005000000000001"].state, "LOWER");
});

test("the site reads the verdicts before it draws a deal (kit.jsx useGraph)", () => {
  const kit = readFileSync("src/components/discover/kit.jsx", "utf8");
  assert.match(kit, /const q = radarPriced\(p, site, \{ now \}\); const t = priceTruthFor\(q, site, \{ now \}\)/);
  assert.match(kit, /\$\{PRICES_HOME\}\/site\.json/);
  const pd = readFileSync("src/lib/publicDiscovery.js", "utf8");
  assert.doesNotMatch(pd.slice(pd.indexOf("export function dealOf"), pd.indexOf("export function dealOf") + 400), /originalPrice/);
  const ed = readFileSync("src/lib/v2/editorial.js", "utf8");
  assert.doesNotMatch(ed.slice(ed.indexOf("export function dealBadge"), ed.indexOf("export function dealBadge") + 300), /originalPrice/);
});
