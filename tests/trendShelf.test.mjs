// The trend shelf's daily choice (the owner, 30.11: "only the hottest dupes, always upgrading itself").
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { choose, SHELF } from "../scripts/catalog/shelf-pick.mjs";

const c = (id, look, orders) => ({ id, look, orders });

test("the shelf takes the best seller of each look, new to the shop, no words on its photo, at most 8 a day", () => {
  const cands = [c("1", "hair-claw", 900), c("2", "hair-claw", 3000), c("3", "pearl-studs", 500), c("4", "pearl-studs", 400), c("5", "seamless-set", 800), c("6", "cat-eye", 700)];
  const picks = choose(cands, { onSite: new Set(["5"]), withText: new Set(["6"]) });
  assert.deepEqual(picks.map((p) => p.id), ["2", "3"]);
  const many = Array.from({ length: 20 }, (_, i) => c(String(i), `look-${i}`, 1000 - i));
  assert.equal(choose(many).length, SHELF.perDay);
});

test("shoes and bags wait for her eye (a logo is likelier there); every look is brand-free in the search words", () => {
  const picks = choose([c("1", "chunky-sneakers", 9000), c("2", "half-moon-bag", 8000), c("3", "mini-boots", 7000), c("4", "home-lamp", 100)]);
  assert.deepEqual(picks.map((p) => p.id), ["4"]);
  const src = readFileSync(new URL("../scripts/catalog/look-candidates.mjs", import.meta.url), "utf8");
  const queries = [...src.matchAll(/q: "([^"]+)"/g)].map((m) => m[1]);
  assert.ok(queries.length >= 20);
  for (const q of queries) assert.doesNotMatch(q, /ugg|adidas|new balance|nike|gucci|miu ?miu|chanel|prada|lululemon|alo yoga|celine|bottega|puma|salomon|tiffany/i, q);
  assert.match(src, /COPY_CLAIM = \/\\b\(1\\s\*:\\s\*1\|replica\|copy\|dupe\|original/);
});

test("the shelf runs from main only, never on Saturday, through the same checks as Add trend products", () => {
  const wf = readFileSync(new URL("../.github/workflows/trend-shelf.yml", import.meta.url), "utf8");
  assert.match(wf, /date \+%u\)" = "6"/);
  assert.match(wf, /ref: main/);
  assert.match(wf, /trend-finder\.mjs --add/);
  assert.match(wf, /run: npm test/);
});
