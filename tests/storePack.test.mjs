// 🛍️ The ready store from the radar (src/lib/merchant/storePack.js): only the kinds that passed every check, each
// priced from the merchant's costs with its decision, one file for Shopify and one for Wix; a quiet morning fills
// nothing. The panel (StorePack.jsx) says what IS in Hebrew and English, in the site's editorial line.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PACK_MAX, cleanCosts, packFiles, packOf } from "../src/lib/merchant/storePack.js";

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const row = (id, passed, price = 9.9, gateWhy = passed ? "ok" : "stage") => ({
  id, passed, gateWhy, kind: "jewelry",
  pick: { itemId: 1005000000000 + id.length, title: `Item ${id}`, price, image: "https://ae01.alicdn.com/kf/x.jpg", checkedAt: "2026-12-06T05:50:00Z", buy: "https://s.click.aliexpress.com/e/_x" },
});

test("the store fills only from kinds that passed every check, never from the rest", () => {
  const list = [row("a", true), row("bb", false), row("ccc", true), row("dddd", false, 9.9, "saturated")];
  const p = packOf(list, { marginPct: 30, shipping: 5, adPerSale: 10 });
  assert.equal(p.measured, 4);
  assert.equal(p.passed, 2);
  assert.deepEqual(p.items.map((x) => x.r.id), ["a", "ccc"]);
  for (const it of p.items) {
    assert.ok(it.plan.ok && it.plan.price > it.product.cost, "priced from the costs");
    assert.equal(it.decision.verdict, "CHECK", "the morning's price alone never makes a yes: the live read does");
  }
  assert.equal(p.rows.length, 2);
});

test("a quiet morning fills nothing, and a product that loses money stays out of the files", () => {
  assert.deepEqual(packOf([row("a", false), row("b", false)]).items, []);
  assert.equal(packFiles(packOf([row("a", false)])), null);
  const loss = packOf([row("a", true, 50)], { marginPct: 98, feePct: 3 });
  assert.equal(loss.rows.length, 0);
  assert.equal(packFiles(loss), null);
});

test("one file for Shopify and one for Wix, every priced product in each, as hidden drafts", () => {
  const p = packOf([row("a", true), row("bb", true)], { marginPct: 30, adPerSale: 5 });
  const f = packFiles(p);
  assert.equal(f.count, 2);
  assert.match(f.shopify.split("\r\n")[0], /^Title,URL handle/);
  assert.equal((f.shopify.match(/AE-1005/g) || []).length, 2);
  assert.equal((f.shopify.match(/,false,draft,/g) || []).length, 2, "every product a hidden draft");
  assert.equal(f.wix.trim().split("\r\n").length, 3, "a header and one row a product");
  assert.match(f.wix, /FALSE/);
});

test("at most twelve products, and the costs are cleaned before they are used", () => {
  const many = Array.from({ length: 20 }, (_, i) => row("x".repeat(i + 1), true));
  assert.equal(packOf(many).items.length, PACK_MAX);
  assert.deepEqual(cleanCosts({ marginPct: "40", shipping: -3, adPerSale: "abc", feePct: 150, vat: "yes" }), { marginPct: 40, shipping: 0, adPerSale: 0, feePct: 0, vat: false });
});

test("the panel and the unit speak in the site's own line: its tokens, its theme switch, no lone colour", () => {
  const css = read("src/components/discover/merchantUnit.css");
  assert.doesNotMatch(css, /--lx-card|--lx-muted|prefers-color-scheme/, "only tokens the site defines; dark mode by data-theme, as the site does");
  assert.match(css, /\.lx\[data-theme="dark"\] \.mu-btn/);
  const jsx = read("src/components/discover/StorePack.jsx");
  const hebrew = (jsx.match(/L\(\s*[`"]([^`"]*)[`"]/g) || []).join(" ");
  assert.doesNotMatch(hebrew, /(^|[\s(,."`])(לא|אין|ללא)(?=[\s,.)"`]|$)/, "public Hebrew says what IS");
  assert.match(read("src/components/discover/RadarSignals.jsx"), /<StorePack /);
});
