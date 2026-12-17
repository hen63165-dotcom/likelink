// The trend shelf's daily choice (the owner, 30.11: "only the hottest dupes, always upgrading itself"; 1.12: "only hot
// trends, never a product the market is saturated with"). The gate itself is pinned in tests/storeGate.test.mjs.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { choose, SHELF } from "../scripts/catalog/shelf-pick.mjs";

const c = (id, look, rise, orders = 800) => ({ id, look, rise, orders });

test("the shelf takes the fastest rise of each look (never the best seller), new to the shop, no words on its photo, at most 8 a day", () => {
  const cands = [c("1", "hair-claw", 40, 900), c("2", "hair-claw", 12, 4900), c("3", "pearl-studs", 15, 500), c("4", "pearl-studs", 30, 400), c("5", "seamless-set", 90), c("6", "cat-eye", 80)];
  const picks = choose(cands, { onSite: new Set(["5"]), withText: new Set(["6"]) });
  assert.deepEqual(picks.map((p) => p.id), ["1", "4"]);
  const many = Array.from({ length: 20 }, (_, i) => c(String(i), `look-${i}`, 50 - i));
  assert.equal(choose(many).length, SHELF.perDay);
});

test("shoes and bags wait for her eye (a logo is likelier there); every look is brand-free in the search words", () => {
  const picks = choose([c("1", "chunky-sneakers", 90), c("2", "half-moon-bag", 80), c("3", "mini-boots", 70), c("4", "home-lamp", 11)]);
  assert.deepEqual(picks.map((p) => p.id), ["4"]);
  const src = readFileSync(new URL("../scripts/catalog/look-candidates.mjs", import.meta.url), "utf8");
  const queries = [...src.matchAll(/q: "([^"]+)"/g)].map((m) => m[1]);
  assert.ok(queries.length >= 20);
  for (const q of queries) assert.doesNotMatch(q, /ugg|adidas|new balance|nike|gucci|miu ?miu|chanel|prada|lululemon|alo yoga|celine|bottega|puma|salomon|tiffany/i, q);
  assert.match(src, /import \{ COPY_CLAIM \} from "..\/..\/src\/lib\/growth\/storeGate\.js"/);
});

test("the shelf adds from main only, never on Saturday, through the same checks as Add trend products", () => {
  const wf = readFileSync(new URL("../.github/workflows/trend-shelf.yml", import.meta.url), "utf8");
  assert.match(wf, /date \+%u\)" = "6"/);
  assert.match(wf, /MAIN: \$\{\{ github\.ref == 'refs\/heads\/main'/);
  assert.match(wf, /trend-finder\.mjs --add/);
  assert.match(wf, /run: npm test/);
});

// The owner's iron rule of 1.12: shoes and bags open, by the exact look only — zero logos, zero brand names, zero
// "1:1" / "original" in the photos and the titles — at a worthwhile price.
import { lookMedians, worthwhile } from "../scripts/catalog/shelf-pick.mjs";
import { LOGO, logoShare, photosOf, wordsRefuse } from "../scripts/catalog/logo-check.mjs";

test("shoes and bags join only when the image model screened every photo; others as before", () => {
  const cands = [
    { id: "1", look: "mini-boots", rise: 90, screen: { marks: "checked", clean: true } },
    { id: "2", look: "half-moon-bag", rise: 80, screen: { marks: "unavailable", clean: true } },
    { id: "3", look: "home-lamp", rise: 20 },
  ];
  assert.deepEqual(choose(cands).map((x) => x.id), ["1", "3"]);
});

test("a worthwhile price: at or under the median of the same look's listings; unknown is never worthwhile", () => {
  // 17.12: candidates carry the currency read at intake (shekelPrice.js); the fixtures say ILS for that reason.
  const s = (look, price) => ({ look, price, currency: "ILS" });
  const m = lookMedians([s("a", 30), s("a", 50), s("a", 70), s("b", 10), s("b", 20)]);
  assert.equal(m.get("a"), 50);
  assert.equal(m.get("b"), 15);
  assert.equal(worthwhile(s("a", 49.9), m), true);
  assert.equal(worthwhile(s("a", 50), m), true);
  assert.equal(worthwhile(s("a", 51), m), false);
  assert.equal(worthwhile(s("c", 5), m), false);
  assert.equal(worthwhile({ look: "a", currency: "ILS" }, m), false);
});

test("17.12: only shekel prices join a median or pass as worthwhile; another or a missing currency never does", async () => {
  const { shekelPrice } = await import("../src/lib/growth/shekelPrice.js");
  assert.deepEqual(shekelPrice({ target_sale_price: "29.9", target_sale_price_currency: "ILS" }), { price: 29.9, currency: "ILS" });
  assert.deepEqual(shekelPrice({ target_sale_price: "4.2", target_sale_price_currency: "USD", sale_price: "1200", sale_price_currency: "JPY" }), { price: null, currency: null });
  assert.deepEqual(shekelPrice({ sale_price: "15" }), { price: null, currency: null }, "a price without its currency is never shekels");
  assert.deepEqual(shekelPrice({ target_sale_price: "0", target_sale_price_currency: "ILS", sale_price: "18", sale_price_currency: "ILS" }), { price: 18, currency: "ILS" });
  const m = lookMedians([{ look: "a", price: 30, currency: "ILS" }, { look: "a", price: 40, currency: "ILS" }, { look: "a", price: 50, currency: "ILS" }, { look: "a", price: 5000, currency: "JPY" }, { look: "a", price: 1 }]);
  assert.equal(m.get("a"), 40, "the yen and the unknown price stay out of the median");
  assert.equal(worthwhile({ look: "a", price: 20, currency: "JPY" }, m), false);
  assert.equal(worthwhile({ look: "a", price: 20 }, m), false);
  assert.equal(worthwhile({ look: "a", price: 20, currency: "ILS" }, m), true);
  const src = readFileSync("scripts/catalog/look-candidates.mjs", "utf8");
  assert.doesNotMatch(src, /target_sale_price \|\| x\.sale_price/, "no fallback to a price whose currency was not read");
});

test("the logo screen: every photo (main + gallery, https, unique), and the model's logo share against the line", () => {
  assert.deepEqual(photosOf({ image: "//ae01.alicdn.com/kf/a.jpg", images: ["https://ae01.alicdn.com/kf/a.jpg", "https://ae01.alicdn.com/kf/b.jpg", "http://x/c.jpg"] }), ["https://ae01.alicdn.com/kf/a.jpg", "https://ae01.alicdn.com/kf/b.jpg"]);
  assert.ok(photosOf({ image: "https://x/1.jpg", images: Array.from({ length: 9 }, (_, i) => `https://x/${i + 2}.jpg`) }).length <= LOGO.photos);
  const ans = [{ label: LOGO.labels[0], score: 0.31 }, { label: LOGO.labels[1], score: 0.24 }, { label: LOGO.labels[2], score: 0.45 }];
  assert.equal(Math.round(logoShare(ans) * 100), 55);
  assert.ok(logoShare(ans) >= LOGO.max, "a share at the line refuses the photo");
  assert.equal(logoShare([{ label: LOGO.labels[2], score: 0.9 }]), 0);
  const src = readFileSync(new URL("../scripts/catalog/logo-check.mjs", import.meta.url), "utf8");
  assert.match(src, /photo_unread/, "an unread photo refuses the listing");
  assert.match(src, /words_on_photo/);
});

test("words on photos: any word refuses the main photo; on the gallery only a brand, a copy claim or 'logo'", () => {
  assert.equal(wordsRefuse(["Soft", "shoe", "upper"], { main: true }), "words_on_photo");
  assert.equal(wordsRefuse(["Size", "chart", "cm"], { main: false }), null, "a size chart is no logo");
  assert.equal(wordsRefuse(["GUCCI"], { main: false }), "brand_words_on_photo");
  assert.equal(wordsRefuse(["original", "quality"], { main: false }), "brand_words_on_photo");
  assert.equal(wordsRefuse(["with", "logo"], { main: false }), "brand_words_on_photo");
  assert.equal(wordsRefuse([], { main: true }), null);
});
