// The radar home's doorway to the products (the owner, 4.12: "everything connected"). From 29.11 the home was the
// radar alone: reel visitors landed on "/" and no product page was viewed from 22.11 to 4.12. The shelf puts the
// products the reels show one tap away, each on its own page.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { homeShelf, SHELF_MAX } from "../src/lib/v2/homeShelf.js";
import { buildPublicGraph } from "../src/lib/publicDiscovery.js";
import { SHOWCASE_REJECT } from "../src/lib/v2/trendRank.js";

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const snap = JSON.parse(read("public/snapshot/kv.json"));
const src = snap.keys || snap;
const parse = (v) => (typeof v === "string" ? JSON.parse(v) : v);
const graph = buildPublicGraph({ products: parse(src["marketplace:products"]), marketers: parse(src["marketplace:marketers"]), collections: [], clicks: [], videos: [] });

test("the shelf lists only products the public graph lists, each to its own page, a picture never twice", () => {
  const items = homeShelf({ products: graph.products, reels: graph.reels, now: Date.parse("2026-12-05T10:00:00Z") });
  assert.ok(items.length > 0 && items.length <= SHELF_MAX);
  const listed = new Set(graph.products.map((p) => String(p.id)));
  for (const x of items) {
    assert.ok(listed.has(x.id), `${x.id} is listed`);
    assert.equal(x.to, `/p/${encodeURIComponent(x.id)}`, "its own page, never a store link from the home");
    assert.match(x.image, /^(?:https:\/\/|\/(?!\/))/);
    assert.ok(x.he && !/(?:^|\s)(?:לא|אין)(?:\s|$)/.test(x.he));
    assert.ok(!SHOWCASE_REJECT[x.id], "a picture a person rejected never leads");
  }
  assert.equal(new Set(items.map((x) => x.image)).size, items.length);
});

test("the products the videos show come first", () => {
  const ids = graph.products.map((p) => String(p.id));
  const last = ids[ids.length - 1];
  const items = homeShelf({ products: graph.products, reels: [{ id: "r1", productIds: [last] }], now: Date.parse("2026-12-05T10:00:00Z") });
  if (items.some((x) => x.id === last)) assert.equal(items[0].id, last);
});

test("a real deal by the radar's own price record leads the shelf, the deepest first; a seller's 'before' price never does", () => {
  const ps = graph.products.slice(0, 6).map((p, i) => ({ ...p, deal: i === 4 ? { discountPct: 22, state: "REAL_LOW" } : i === 2 ? { discountPct: 9, state: "LOWER" } : null, originalPrice: i === 0 ? 999 : p.originalPrice }));
  const items = homeShelf({ products: ps, reels: [{ id: "r1", productIds: [String(ps[0].id)] }], now: Date.parse("2026-12-05T10:00:00Z") });
  const shown = items.map((x) => x.id);
  const at4 = shown.indexOf(String(ps[4].id)), at2 = shown.indexOf(String(ps[2].id));
  if (at4 >= 0) assert.equal(at4, 0);
  if (at4 >= 0 && at2 >= 0) assert.ok(at4 < at2);
  const first = items.find((x) => x.id === String(ps[4].id));
  if (first) assert.deepEqual(first.deal, { pct: 22, state: "REAL_LOW" });
  const fromVideo = items.find((x) => x.id === String(ps[0].id));
  if (fromVideo) assert.equal(fromVideo.deal, null, "a seller's 'before' price is never a deal");
});

test("an empty catalog shows nothing (never an empty frame)", () => {
  assert.deepEqual(homeShelf({ products: [], reels: [] }), []);
  assert.deepEqual(homeShelf(), []);
});

test("the home's deals live in the storefront, in the store's own card; the older shelf left the home (7.12)", () => {
  // 7.12: the home showed "real deals" twice, the second time further down in an older card, and the owner asked for
  // one line on every page. The storefront (StoreFront.jsx) carries the deals and what is new in the store's card.
  const home = read("src/components/discover/radarHome.jsx");
  assert.doesNotMatch(home, /<Shelf \/>/);
  // 9.12: the radar half is drawn once (radarPart) and the switch places it; for buyers, the default, it comes after
  // the shop, so the storefront still opens the home.
  assert.ok(home.indexOf("<StoreFront />") > 0 && home.indexOf('{mode === "merchants" ? null : radarPart}') > home.indexOf("<StoreFront />"));
  assert.match(home, /<Router \/>/);
  const front = read("src/components/discover/StoreFront.jsx");
  assert.match(front, /id="txh-deals"/);
});

test("each shelf card says what the product is from its own title, never its category's name", async () => {
  const { storyName } = await import("../src/lib/v2/stories.js");
  // The real titles of 6.12's shelf (the snapshot's own records).
  const names = {
    "שקיות אחסון בוואקום ללא משאבה": "שקיות אחסון",
    "סגסוגת בסגנון סיני עתיק פרחים אלגנטיים מקל שיער ציצית": "מקל שיער",
    "מעמד טלפון לרכב אוניברסלי": "מעמד טלפון לרכב",
    "כיסוי ידית סיליקון למחבת": "כיסוי ידית",
    "סט של 3 מתלים מתקפלים עם 9 חורים": "מתלים",
    "נעלי בלט נשים בעיצוב מחרוזת רשת רקמה עם אבזם": "נעלי בלט",
    "חולצת יוגה עם כתפיים חשופות": "חולצת יוגה",
    "חליפת פעוטות לגילאי 0-4 שנים חורף פלנל": "חליפת פעוטות",
  };
  for (const [title, he] of Object.entries(names)) assert.equal(storyName({ title, kind: "home" }), he, title);
  // The deals row's heading lives in the storefront now (7.12): it shows only when the radar's record holds a deal.
  const front = read("src/components/discover/StoreFront.jsx");
  assert.match(front, /products=\{s\.deals\}/);
  assert.match(read("src/components/discover/StoreFront.jsx"), /if \(!products\.length\) return null;/, "an empty row is never drawn");
});

test("the store card: the kind its own title names, one foot under a hairline with the price and the button", async () => {
  const { circleOf } = await import("../src/lib/homeShowcase.js");
  // The card's kind reads the title first (kit.jsx cardKind): ballet shoes imported under "home" read as shoes.
  assert.equal(circleOf({ title: "נעלי בלט נשים בעיצוב מחרוזת" }).he, "נעליים");
  assert.equal(circleOf({ title: "שרשרת יד עדינה" }).he, "צמידים", "a hand chain is a bracelet");
  const kit = read("src/components/discover/kit.jsx");
  const card = kit.slice(kit.indexOf("export function ProductCard("), kit.indexOf("\nexport function ", kit.indexOf("export function ProductCard(") + 20));
  assert.match(kit, /function cardKind\(product\) \{\n  return circleOf\(\{ title: product\?\.displayTitle \|\| product\?\.title \|\| "" \}\) \|\| circleOf\(product\);/);
  assert.match(card, /kind && kind\.he !== title \? <span className="ll-card-kind">/, "the kind is never the name said twice");
  assert.match(card, /<div className="ll-card-foot">\s*<div className="ll-card-price mt-auto pt-1">/);
  assert.doesNotMatch(card, /line-through|anchorPrice|originalPrice/, "no struck-through 'before' price on a card");
});
