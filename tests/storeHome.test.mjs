// The home's storefront in a big fashion store's line (the owner, 6.12, with Terminal X's pages; src/lib/v2/storeHome.js,
// src/components/discover/StoreFront.jsx). It arranges only what the public graph lists: every picture is the product's
// own and none is shown twice, "new" is the product's own createdAt, a deal only the radar's price record, and the
// story circles are off the home.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { storeHome, ROW_MAX, SHOWCASE_SKIP, SMALL_SHOP, MIN_PLACE } from "../src/lib/v2/storeHome.js";
import { NEW_DAYS } from "../src/lib/storeShelf.js";

const read = (f) => readFileSync(f, "utf8");
const NOW = Date.parse("2026-12-06T20:00:00Z");
const DAY = 86_400_000;
const kv = JSON.parse(read("public/snapshot/kv.json"));
const raw = kv.keys["marketplace:products"];
const catalog = (typeof raw === "string" ? JSON.parse(raw) : raw).filter((p) => p.status === "approved");

const product = (id, extra = {}) => ({ id, title: "טבעת כסף עדינה", image: `https://ae-pic-a1.aliexpress-media.com/kf/${id}.jpg`, images: [`https://ae-pic-a1.aliexpress-media.com/kf/${id}-2.jpg`], category: "jewelry", createdAt: NOW - 40 * DAY, ...extra });

// A shop big enough for the full storefront: the products under test plus older plain ones (SMALL_SHOP).
const padded = (ps) => [...ps, ...Array.from({ length: SMALL_SHOP }, (_, i) => product(`pad${i}`))];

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
  const old = padded([product("a"), product("b"), product("c")]);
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
  const s = storeHome({ products: padded(ps), now: NOW });
  assert.deepEqual(s.deals.map((p) => p.id), ["b", "a"], "a seller's list price is never a deal");
  for (const p of s.picks) assert.ok(!s.deals.includes(p));
});

test("nothing to show without products or pictures", () => {
  assert.equal(storeHome().count, 0);
  assert.equal(storeHome({ products: [{ id: "x", title: "טבעת" }] }).count, 0);
});

test("the home opens with the shop: the storefront first, the radar's check after it, no story circles", () => {
  const home = read("src/components/discover/radarHome.jsx");
  // 9.12 (the owner's Gemini design, her approval to update this test): one half at a time. Buyers, the default,
  // get the collection; the radar half (its check first) only in its own mode. One h1 in each half.
  // 9.12 later (the owner: "where are all the trends and products?"): buyers open on the whole storefront, then the collection.
  assert.ok(home.indexOf('mode === "buyers"') > 0 && home.indexOf("<StoreFront />") > home.indexOf('mode === "buyers"'), "buyers open on the storefront");
  assert.ok(home.indexOf("<Collection sub") > home.indexOf("<StoreFront />"), "the collection follows the storefront");
  assert.ok(home.indexOf("<HeroCheck />") > home.indexOf("<Collection "), "the check opens the radar half");
  assert.match(home, /modeOf|useHomeMode/);
  assert.doesNotMatch(home, /<StoryStrip /);
  assert.equal((home.match(/<h1 /g) || []).length, 1, "the radar half's one h1");
  assert.equal((read("src/components/discover/HomeUpgrade.jsx").match(/<h1 /g) || []).length, 1, "the collection's one h1");
  const front = read("src/components/discover/StoreFront.jsx");
  // The file holds the home's storefront and the trends page's front (7.12): one h1 in each.
  const front1 = front.slice(front.indexOf("export function StoreFront"));
  const trends = front.slice(front.indexOf("export function TrendsFront"), front.indexOf("export function StoreFront"));
  // Two branches that never render together (the small shop's grid, the full storefront): one h1 each.
  assert.equal((front1.match(/<h1 /g) || []).length, 2);
  assert.equal((trends.match(/<h1 /g) || []).length, 1);
  assert.match(front, /<ProductCard /, "a product looks the same here and on /products");
  // Public words: what IS, never "לא"/"אין"/"ללא" (the owner, 16.11).
  for (const t of [...front.matchAll(/L\("((?:\\.|[^"\\])*)"/g)].map((m) => m[1])) assert.doesNotMatch(t, /(^|[\s(])(לא|אין|ללא)([\s,.)]|$)/, t);
  assert.match(front, /#פרסומת · כל קישור לחנות הוא קישור שותפים/);
});

test("the dupes: fixed looks read on the product's own title, no brand named, one picture each (7.12)", async () => {
  const { DUPE_LOOKS, dupeLooks, lookOfProduct } = await import("../src/lib/dupeLooks.js");
  const { MORE_BRANDS } = await import("../src/lib/growth/storeGate.js");
  const { hasBrandName } = await import("../src/lib/growth/deals.js");
  for (const l of DUPE_LOOKS) {
    assert.ok(!hasBrandName(l.he) && !hasBrandName(l.en) && !MORE_BRANDS.test(l.he) && !MORE_BRANDS.test(l.en), `a look names no brand: ${l.id}`);
    assert.doesNotMatch(l.he, /(^|\s)(לא|אין|ללא)(\s|$)/);
  }
  // The rules that misread by words alone on 7.12 stay out.
  assert.equal(lookOfProduct({ title: "נירוסטה שמן עמיד רשת בישול נגד התזות מגן" }), null);
  assert.equal(lookOfProduct({ title: "עגילים · תליון" }), null);
  assert.equal(lookOfProduct({ title: "צמיד טניס · זרקון · קריסטלים" }), "tennis-bracelet");
  assert.equal(lookOfProduct({ title: "עגילים · פנינים · חישוק · מינימליסטי" }), "pearl-earrings", "one look per product, in the list's order");
  const looks = dupeLooks(catalog);
  assert.ok(looks.length >= 3, "the catalog copy carries three looks or more");
  for (const l of looks) assert.match(l.to, /^\/products\?look=[a-z-]+$/);
  const s = storeHome({ products: catalog, now: NOW });
  assert.ok(s.dupes.length >= 3);
  const firsts = [...s.hero.tiles, ...s.places, ...s.dupes, ...(s.jewelry ? s.jewelry.kinds : [])].map((t) => t.images[0]);
  assert.equal(new Set(firsts).size, firsts.length, "a dupe's picture is shown once on the page");
});

test("the trends page is the store's line: dupes, new, deals; the old empty box and old categories are gone", async () => {
  const { trendsFront } = await import("../src/lib/v2/storeHome.js");
  const t = trendsFront({ products: catalog, now: NOW });
  assert.ok(t.dupes.length >= 3 && t.dupeCount >= t.dupes.length);
  const pages = read("src/components/discover/pages.jsx");
  const trends = pages.slice(pages.indexOf("export function TrendsPage"), pages.indexOf("/* -------------------------------------------------------------- collections */"));
  assert.match(trends, /<TrendsFront>/);
  assert.doesNotMatch(trends, /EmptyState|לא טרנדים|אין מספיק/);
  assert.match(pages, /const \[look, setLook\] = useQueryParam\("look"\)/, "a dupe tile opens its own products");
  const shell = read("src/components/discover/PublicShell.jsx");
  assert.match(shell, /to: "\/trends", he: "דיופים"/);
  const css = read("src/components/discover/txStore.css");
  assert.match(css, /\.lx \.tx-catnav \{ display: block;/, "the category row shows on a phone too");
});

test("the big store's opening (7.12): one worn campaign picture, two wearable banners, a true strip", () => {
  const s = storeHome({ products: catalog, now: NOW });
  assert.ok(s.campaign && s.campaign.images.length, "a campaign picture");
  assert.equal(s.campaign.id, s.hero.tiles.find((t) => t.id === s.campaign.id)?.id, "the campaign is one of the hero's own products");
  assert.ok(["fashion", "accessories", "jewelry", "beauty"].includes(s.campaign.group), "a worn look leads the page");
  assert.ok(s.banners.length >= 1 && s.banners.length <= 2);
  for (const b of s.banners) assert.notEqual(b.id, s.campaign.group);
  const firsts = [...s.hero.tiles, ...s.places, ...s.banners].map((x) => x.images[0]);
  assert.equal(new Set(firsts).size, firsts.length, "a banner never repeats a tile's picture");
  if (s.strip) assert.ok(s.strip.kind === "deal" ? s.deals.length > 0 : s.fresh.length > 0, "the strip says only what the rows hold");
  const front = read("src/components/discover/StoreFront.jsx");
  assert.match(front, /className="txh-strip"/);
  assert.match(front, /className="txh-campaign"/);
  assert.match(front, /className="txh-overlay-grid"/);
});

test("the rotating pictures (7.12): each big frame starts with its own picture, a few more after it, none repeated", () => {
  const s = storeHome({ products: catalog, now: NOW });
  const frames = [s.campaign, ...s.banners, ...s.places].filter(Boolean);
  for (const f of frames) {
    assert.ok(Array.isArray(f.slides) && f.slides.length >= 1 && f.slides.length <= 4);
    assert.equal(f.slides[0][0], f.images[0], "the frame's own picture comes first");
    const firsts = f.slides.map((x) => x[0]);
    assert.equal(new Set(firsts).size, firsts.length);
  }
  for (const f of frames) for (const sl of f.slides) for (const u of sl) assert.ok(!SHOWCASE_SKIP.has(u), "the ear close-up stays off the big frames");
  const front = read("src/components/discover/StoreFront.jsx");
  assert.match(front, /prefers-reduced-motion: reduce/, "still for reduce motion");
  assert.match(front, /new IntersectionObserver/, "runs only on the screen");
});

test("an ear close-up never opens a store card, a hover picture or a clean image (the owner, 7.12)", async () => {
  const { EAR_CLOSEUPS, cleanImage, STORE_GALLERY_PICKS } = await import("../src/lib/looks.js");
  const { imageCandidates } = await import("../src/lib/v2/editorial.js");
  const { hoverPicture } = await import("../src/lib/storeShelf.js");
  for (const id of ["p-live-01", "p-live-05"]) {
    const images = STORE_GALLERY_PICKS[id].map((x) => x.url);
    const product = { id, title: "עגילים", image: images[0], images, media: { images } };
    assert.ok(!EAR_CLOSEUPS.has(imageCandidates(product)[0]), `${id}: the card opens on the earrings`);
    assert.ok(!EAR_CLOSEUPS.has(cleanImage(product)?.src), `${id}: the clean image`);
    assert.ok(!EAR_CLOSEUPS.has(hoverPicture(product)), `${id}: the hover picture`);
    assert.ok(imageCandidates(product).some((u) => EAR_CLOSEUPS.has(u)), `${id}: the photo stays in the gallery, last`);
  }
});

test("a share preview never opens on an ear close-up (the owner, 7.12)", async () => {
  const { EAR_CLOSEUPS } = await import("../src/lib/looks.js");
  const { canonicalProduct } = await import("../src/lib/discovery/surfaces.js");
  const ear = [...EAR_CLOSEUPS][2];
  const other = "https://ae-pic-a1.aliexpress-media.com/kf/Sa4800bae5e614986a5701ccd3e482ca4h.jpg";
  const c = canonicalProduct({ id: "p-live-05", title: "עגילים", image: ear, images: [ear, other], status: "approved" });
  assert.equal(c.image, other);
});

test("a small shop is one clean grid (the owner, 8.12): every product once, no tiles, no campaign, no empty frame", () => {
  const ps = [product("r1"), product("r2", { deal: { discountPct: 12 } }), product("cam", { title: "מצלמת כיס מיני עם מסך", category: "Fashion" }), product("rec", { title: "מקליט קול דיגיטלי", category: "Tech" })];
  const s = storeHome({ products: ps, now: NOW });
  assert.equal(s.small, true);
  assert.equal(s.campaign, null);
  assert.deepEqual([s.places.length, s.banners.length, s.dupes.length, s.fresh.length, s.deals.length], [0, 0, 0, 0, 0]);
  assert.equal(s.jewelry, null);
  assert.deepEqual(s.picks.map((p) => p.id).sort(), ["cam", "r1", "r2", "rec"], "every product, once");
  assert.equal(s.strip.kind, "deal", "a real deal still says so");
  const front = read("src/components/discover/StoreFront.jsx");
  assert.match(front, /if \(s\.small\)/);
  assert.match(front, /className="txh-small-grid"/);
});

test("a device is a gadget whatever category it was imported under (8.12: two cameras under fashion)", async () => {
  const { groupOf } = await import("../src/lib/v2/editorial.js");
  assert.equal(groupOf({ title: "מצלמת מיני WiFi החדשה ביותר", category: "Fashion" }), "home");
  assert.equal(groupOf({ title: "מצלמת כיס מיני עם מסך, מקליט נייד", category: "Fashion" }), "home");
  assert.equal(groupOf({ title: "מקליט קול מקצועי דיגיטלי", category: "Tech" }), "home");
  assert.equal(groupOf({ title: "טבעת זירקון מרקיזה קלאסית", category: "Fashion" }), "jewelry");
});

test("a category gets a tile only with enough products, and the campaign only a checked picture (8.12)", () => {
  const s = storeHome({ products: catalog, now: NOW });
  for (const g of s.places) assert.ok(g.count >= MIN_PLACE, g.id);
  const src = read("src/lib/v2/storeHome.js");
  assert.match(src, /const heroOrder = heroPool\.filter\(checkedPicture\);/);
});

test("a seller's long title becomes a short name that does not hang (8.12, the live shop's names)", async () => {
  const { editorialTitle } = await import("../src/lib/v2/editorial.js");
  const name = (title) => editorialTitle({ title });
  assert.equal(name("מצלמת מיני WiFi החדשה ביותר לשנת 2026. כולל צפייה חיה מרחוק"), "מצלמת מיני");
  assert.equal(name("קוצץ  קסם למטבח לכל סוגי הירקות שום בצל מקציף"), "קוצץ קסם למטבח");
  assert.equal(name("380ML חשמלי ננו כחול אור כחול תרסיס קיטור K5 אלחוטי"), "תרסיס קיטור");
  assert.equal(name("מצלמת כיס מיני עם מסך, מקליט נייד, הקלטת אודיו ווידאו"), "מצלמת כיס מיני עם מסך");
});
