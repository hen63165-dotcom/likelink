// The store in a big fashion store's line (the owner, 6.12, with Terminal X's pages: "the pictures are uneven, one big
// one small; the filter on the side; an ON SALE category; names that say what the thing is"). Pure; no network.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { NEW_DAYS, SHELF_FILTERS, hoverPicture, isNewOnShelf, isRealDeal, keepsFilter, shelfCounts } from "../src/lib/storeShelf.js";
import { editorialTitle } from "../src/lib/v2/editorial.js";

const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url), "utf8");
const DAY = 86_400_000;
const now = Date.parse("2026-12-06T12:00:00Z");

test("new on the site only by the product's own date, within 14 days; never a guess", () => {
  assert.equal(NEW_DAYS, 14);
  assert.equal(isNewOnShelf({ createdAt: now - 3 * DAY }, now), true);
  assert.equal(isNewOnShelf({ createdAt: now - 15 * DAY }, now), false);
  assert.equal(isNewOnShelf({ createdAt: new Date(now - DAY).toISOString() }, now), true, "an ISO date counts too");
  assert.equal(isNewOnShelf({}, now), false, "no date, no badge");
  assert.equal(isNewOnShelf({ createdAt: now + 30 * DAY }, now), false, "a date in the future is no date");
});

test("a deal only by the radar's own price record; the seller's list price is never a sale", () => {
  assert.equal(isRealDeal({ price: 80, originalPrice: 100, priceSource: "aliexpress_api" }), false);
  assert.equal(isRealDeal({ price: 80, priceSource: "aliexpress_api", priceTruth: { state: "LOWER", now: 80, usual: 100, since: "2026-11-20" } }), true);
  assert.equal(isRealDeal({ price: 80, priceTruth: { state: "RAISED", now: 80, usual: 100 } }), false);
});

test("the quick filters keep exactly what they say, and their counts match", () => {
  const withVideo = new Set(["v"]);
  const list = [
    { id: "d", price: 80, priceSource: "aliexpress_api", priceTruth: { state: "LOWER", now: 80, usual: 100, since: "2026-11-20" } },
    { id: "n", createdAt: now - DAY },
    { id: "v", createdAt: now - 60 * DAY },
    { id: "o", createdAt: now - 60 * DAY },
  ];
  assert.deepEqual(list.filter((p) => keepsFilter("deal", p, { withVideo, now })).map((p) => p.id), ["d"]);
  assert.deepEqual(list.filter((p) => keepsFilter("new", p, { withVideo, now })).map((p) => p.id), ["n"]);
  assert.deepEqual(list.filter((p) => keepsFilter("video", p, { withVideo, now })).map((p) => p.id), ["v"]);
  assert.equal(list.filter((p) => keepsFilter("", p)).length, 4);
  assert.deepEqual(shelfCounts(list, { withVideo, now }), { deal: 1, new: 1, video: 1 });
  assert.deepEqual(SHELF_FILTERS.map((f) => f.id), ["deal", "new", "video"]);
});

test("the hover picture is only a checked one, never a raw gallery photo and never the one already shown", () => {
  const raw = { id: "x-unchecked", image: "https://ae01.alicdn.com/kf/a.jpg", images: ["https://ae01.alicdn.com/kf/a.jpg", "https://ae01.alicdn.com/kf/b.jpg"] };
  assert.equal(hoverPicture(raw), null, "a gallery nobody checked gives no hover picture");
  const shown = "https://example.com/1.jpg";
  assert.equal(hoverPicture({ id: "y" }, shown), null);
});

test("names say what the thing is: a title's own opening words over a kind word found later in it", () => {
  assert.equal(editorialTitle({ title: "משקפי VR אוזניות תלת מימד מכשירי מציאות מדומה קסדה עדשות" }), "משקפי אוזניות תלת מימד", "VR glasses were named 'headphones'");
  assert.equal(editorialTitle({ title: "מתקן לשמן זית בקבוק פלסטיק למטבח" }), "מתקן לשמן זית בקבוק");
  assert.equal(editorialTitle({ title: "סט גימנסיה יוגה לנשים חגורת גבוהה" }), "סט גימנסיה יוגה לנשים", "a yoga set was named 'belt'");
  assert.equal(editorialTitle({ title: "תיק", storeTitle: "תיק כתף לנשים מעור PU איכותי, בעל קיבולת גדולה" }), "תיק כתף לנשים מעור");
  assert.equal(editorialTitle({ title: "תיק", storeTitle: "1 יחידה חדשה מאוד דקה מיני עור" }), "תיק", "a store title that does not open with the thing is left alone");
  assert.equal(editorialTitle({ title: "שלפוחיות נשים לבית חורף מפוארות" }).startsWith("נעלי בית"), true, "slippers, not blisters");
  assert.equal(editorialTitle({ title: "2 ב 1 לשפוך תרסיס מרסס מטגן אוויר שמן מנפק בקבוק זית" }), "מרסס שמן", "the earlier rule stands");
});

test("the store page: filters at the side (a sheet on a phone), the grid beside them, one even card", () => {
  const pages = read("src/components/discover/pages.jsx");
  const store = pages.slice(pages.indexOf("export function ProductsPage("), pages.indexOf("\nexport function ", pages.indexOf("export function ProductsPage(") + 20));
  assert.match(store, /<aside className=\{`tx-filters/);
  assert.match(store, /className="tx-open-filters"/);
  assert.match(store, /<option value="">\{L\("מומלצים", "Recommended"\)\}<\/option>/, "the default order is named for what it is");
  assert.match(store, /showcaseReady/, "every count is of what the shelf shows");
  const kit = read("src/components/discover/kit.jsx");
  const card = kit.slice(kit.indexOf("export function ProductCard("), kit.indexOf("\nexport function ", kit.indexOf("export function ProductCard(") + 20));
  assert.match(card, /ratio="3 \/ 4"/, "one tall, even picture for every card");
  assert.match(card, /hoverPicture\(product/);
  const css = read("src/components/discover/txStore.css");
  assert.match(css, /\.tx-catalog \.grid \{ grid-template-columns: repeat\(2, minmax\(0, 1fr\)\)/, "two a row on a phone");
  assert.match(css, /repeat\(4, minmax\(0, 1fr\)\)/, "four a row on a wide screen");
  const shell = read("src/components/discover/PublicShell.jsx");
  assert.match(shell, /function CategoryNav\(\{ graph \}\)/);
  assert.match(shell, /if \(products\.some\(\(p\) => isRealDeal\(p\)\)\) items\.push/, "'מבצעים' only when a real deal exists");
});
