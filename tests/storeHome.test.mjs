// The home's storefront in a big fashion store's line (the owner, 6.12, with Terminal X's pages; src/lib/v2/storeHome.js,
// src/components/discover/StoreFront.jsx). It arranges only what the public graph lists: every picture is the product's
// own and none is shown twice, "new" is the product's own createdAt, a deal only the radar's price record, and the
// story circles are off the home.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { storeHome, ROW_MAX } from "../src/lib/v2/storeHome.js";
import { NEW_DAYS } from "../src/lib/storeShelf.js";

const read = (f) => readFileSync(f, "utf8");
const NOW = Date.parse("2026-12-06T20:00:00Z");
const DAY = 86_400_000;
const kv = JSON.parse(read("public/snapshot/kv.json"));
const raw = kv.keys["marketplace:products"];
const catalog = (typeof raw === "string" ? JSON.parse(raw) : raw).filter((p) => p.status === "approved");

const product = (id, extra = {}) => ({ id, title: "טבעת כסף עדינה", image: `https://ae-pic-a1.aliexpress-media.com/kf/${id}.jpg`, images: [`https://ae-pic-a1.aliexpress-media.com/kf/${id}-2.jpg`], category: "jewelry", createdAt: NOW - 40 * DAY, ...extra });

test("on the real catalog copy: a campaign picture, the five places, what is new, the jewellery kinds", () => {
  const s = storeHome({ products: catalog, now: NOW });
  assert.ok(s.count > 100);
  assert.ok(s.hero.tiles.length >= 1 && s.hero.tiles.length <= 3);
  assert.ok(s.places.length >= 3, "the places that hold products");
  for (const g of s.places) assert.match(g.to, /^\/products\?group=/);
  assert.ok(s.jewelry && s.jewelry.kinds.length >= 2);
  for (const k of s.jewelry.kinds) assert.match(k.to, /^\/products\?kind=/);
  for (const row of [s.fresh, s.deals, s.picks]) assert.ok(row.length <= ROW_MAX);
});

test("one picture is never shown twice among the campaign, the tiles and the collection", () => {
  const s = storeHome({ products: catalog, now: NOW });
  const firsts = [...s.hero.tiles, ...s.places, ...(s.jewelry ? s.jewelry.kinds : [])].map((t) => t.images[0]);
  assert.equal(new Set(firsts).size, firsts.length);
  for (const u of firsts) assert.match(u, /^(https:\/\/|\/)/);
});

test("new is the product's own createdAt within the window; the hero says so only with three new products", () => {
  const old = [product("a"), product("b"), product("c")];
  let s = storeHome({ products: old, now: NOW });
  assert.equal(s.fresh.length, 0);
  assert.equal(s.hero.kind, "all");
  assert.equal(s.hero.to, "/products");
  const fresh = [product("d", { createdAt: NOW - 1 * DAY }), product("e", { createdAt: NOW - 2 * DAY }), product("f", { createdAt: NOW - (NEW_DAYS - 1) * DAY })];
  s = storeHome({ products: [...old, ...fresh], now: NOW });
  assert.deepEqual(s.fresh.map((p) => p.id), ["d", "e", "f"], "newest first");
  assert.equal(s.hero.kind, "new");
  assert.equal(s.hero.count, 3);
  assert.equal(s.hero.to, "/products?only=new");
});

test("a deal only from the radar's price record, deepest first; the picks leave out what the rows above hold", () => {
  const ps = [product("a", { deal: { discountPct: 8 } }), product("b", { deal: { discountPct: 21 } }), product("c", { originalPrice: 99, price: 10 }), product("d")];
  const s = storeHome({ products: ps, now: NOW });
  assert.deepEqual(s.deals.map((p) => p.id), ["b", "a"], "a seller's list price is never a deal");
  for (const p of s.picks) assert.ok(!s.deals.includes(p));
});

test("nothing to show without products or pictures", () => {
  assert.equal(storeHome().count, 0);
  assert.equal(storeHome({ products: [{ id: "x", title: "טבעת" }] }).count, 0);
});

test("the home opens with the shop: the storefront first, the radar's check after it, no story circles", () => {
  const home = read("src/components/discover/radarHome.jsx");
  const shop = home.indexOf("<StoreFront />");
  const check = home.indexOf('className="v2h-wrap v2h-hero"');
  assert.ok(shop > 0 && check > shop, "the shop comes before the radar's check");
  assert.doesNotMatch(home, /<StoryStrip /);
  assert.equal((home.match(/<h1 /g) || []).length, 0, "the page's one h1 is the storefront's");
  const front = read("src/components/discover/StoreFront.jsx");
  assert.equal((front.match(/<h1 /g) || []).length, 1);
  assert.match(front, /<ProductCard /, "a product looks the same here and on /products");
  // Public words: what IS, never "לא"/"אין"/"ללא" (the owner, 16.11).
  for (const t of [...front.matchAll(/L\("((?:\\.|[^"\\])*)"/g)].map((m) => m[1])) assert.doesNotMatch(t, /(^|[\s(])(לא|אין|ללא)([\s,.)]|$)/, t);
  assert.match(front, /#פרסומת · כל קישור לחנות הוא קישור שותפים/);
});
