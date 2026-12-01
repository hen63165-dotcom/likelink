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
