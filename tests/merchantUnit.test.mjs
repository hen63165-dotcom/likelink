// The merchant unit (src/lib/merchant/merchantUnit.js, MerchantUnit.jsx; the owner, 6.12, over an AutoDS ad): the
// price solved from the merchant's own costs, the profit of one sale and the break-even ad cost, the ×2 rule beside
// it, the radar's timing and price record, and Shopify's and Wix's import files. Pure; no network.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DEFAULTS, SHOPIFY_COLUMNS, VAT_IL, buyMoment, endingNinety, importable, markupPrice, plainAnswer, planPrice, saleProfit, shopifyCsv, timingOf, wixPlannedCsv } from "../src/lib/merchant/merchantUnit.js";
import { WIX_COLUMNS } from "../src/lib/growth/radarExport.js";

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const case1 = { cost: 20, adPerSale: 25, feePct: 3, vat: true, marginPct: 30 };

test("the price is solved exactly: after VAT, fees and the ad cost of one sale, the target margin holds", () => {
  const p = planPrice(case1);
  assert.equal(p.ok, true);
  assert.equal(p.price, 79.9);
  assert.ok(p.price >= p.exact, "rounded up, never down");
  assert.equal(Math.round(p.price * 100) % 100, 90, "ends in .90");
  const back = saleProfit(p.price, { cost: 20, adPerSale: 25, feePct: 3, vatPct: VAT_IL });
  assert.deepEqual(back.profit, p.profit);
  assert.ok(p.marginPct >= 30);
  assert.equal(p.breakEvenAd, 45.31, "the most one sale may cost in ads before a loss");
  assert.equal(Math.round((p.breakEvenAd - p.profit) * 100) / 100, 25, "the break-even ad cost is the profit plus the ad already paid");
});

test("the ×2 rule beside it shows what a multiplier leaves once ads are paid", () => {
  const m = markupPrice(case1, 2);
  assert.equal(m.price, 40.9);
  assert.ok(m.profit < 0, "the same product at ×2 loses money per sale with ₪25 of ads");
  assert.ok(planPrice(case1).profit > 0);
});

test("an unreachable margin, a missing cost and the rounding are named, never guessed", () => {
  assert.deepEqual(planPrice({ cost: 10, marginPct: 90, feePct: 15, vat: true }), { ok: false, reason: "margin_unreachable" });
  assert.deepEqual(planPrice({}), { ok: false, reason: "no_cost" });
  assert.equal(endingNinety(48.2), 48.9);
  assert.equal(endingNinety(48.9), 48.9);
  assert.equal(endingNinety(48.95), 49.9);
  assert.equal(endingNinety(0), null);
  assert.deepEqual({ ...DEFAULTS, marginPct: 0 }, { marginPct: 0, feePct: 0, fixedFee: 0, shipping: 0, adPerSale: 0, vat: false }, "every cost starts at zero: the merchant's own numbers only");
});

const product = { id: "1005007010289305", title: 'Moissanite ring, "S925"', cost: 36.99, price: 99.9, image: "https://ae-pic-a1.aliexpress-media.com/kf/a.jpg", images: ["https://ae-pic-a1.aliexpress-media.com/kf/b.jpg", "https://evil.example/x.jpg"] };

test("Shopify's file: its own column names, a hidden draft, the cost per item, extra photo rows, never a 'before' price", () => {
  // The names as Shopify's help page lists them (read 6.12.2026), in its order.
  const page = ["Title", "URL handle", "Description", "Vendor", "Product category", "Type", "Tags", "Collection", "Published on online store", "Status", "SKU", "Barcodes", "Option1 name", "Option1 value", "Option1 LinkedTo", "Price", "Price / International", "Compare-at price", "Compare-at price / International", "Cost per item", "Charge tax", "Inventory tracker", "Inventory quantity", "Continue selling when out of stock", "Weight value (grams)", "Weight unit for display", "Packed product length", "Packed product width", "Packed product height", "Packed product dimension unit", "Requires shipping", "Fulfillment service", "Included / [Primary]", "Included / International", "Product image URL", "Image position", "Image alt text"];
  let last = -1;
  for (const c of SHOPIFY_COLUMNS) { const i = page.indexOf(c); assert.ok(i > last, `${c} is Shopify's and in its order`); last = i; }
  assert.ok(!SHOPIFY_COLUMNS.includes("Compare-at price"));
  const { csv, count } = shopifyCsv([product, { ...product, id: "bad" }]);
  assert.equal(count, 1);
  const lines = csv.trim().split("\r\n");
  assert.equal(lines[0], SHOPIFY_COLUMNS.join(","));
  assert.match(lines[1], /^"Moissanite ring, ""S925""",radar-1005007010289305,/);
  assert.match(lines[1], /,false,draft,AE-1005007010289305,Title,Default Title,99\.90,36\.99,true,https:\/\/ae-pic-a1\.aliexpress-media\.com\/kf\/a\.jpg,1,/);
  assert.equal(lines.length, 3, "one extra photo row; a photo off the store's hosts is dropped");
  assert.match(lines[2], /^,radar-1005007010289305,(,)+https:\/\/ae-pic-a1\.aliexpress-media\.com\/kf\/b\.jpg,2,$/);
});

test("Wix's file: the radar's Wix columns, hidden, with the planned price and the cost", () => {
  const { csv, count } = wixPlannedCsv([product]);
  assert.equal(count, 1);
  const [head, row] = csv.trim().split("\r\n");
  assert.equal(head, WIX_COLUMNS.join(","));
  const cells = row.split(/,(?=(?:[^"]*"[^"]*")*[^"]*$)/);
  assert.equal(cells[WIX_COLUMNS.indexOf("price")], "99.90");
  assert.equal(cells[WIX_COLUMNS.indexOf("cost")], "36.99");
  assert.equal(cells[WIX_COLUMNS.indexOf("visible")], "FALSE");
  assert.equal(importable({ ...product, price: 0 }), false);
});

test("the radar's timing and price record, in what-IS words, plural address", () => {
  assert.equal(timingOf({ gateWhy: "ok" }).tone, "go");
  for (const g of ["saturated", "fading", "world_known", "buzz", "israel_arrived", "world_spreading"]) assert.equal(timingOf({ gateWhy: g }).tone, "check", g);
  for (const g of ["unmeasured", "noise", "world_unmeasured"]) assert.equal(timingOf({ gateWhy: g }).tone, "wait", g);
  assert.equal(timingOf({ gateWhy: "stage" }).tone, "steady");
  assert.equal(buyMoment({ state: "REAL_LOW" }).tone, "go");
  assert.equal(buyMoment({ state: "RAISED" }).tone, "check");
  assert.equal(buyMoment({ state: "SHORT" }), null, "a short record says nothing");
  const a = plainAnswer(planPrice(case1));
  assert.match(a.he, /^אם תמכרו ב־₪79\.90, יישאר לכם ₪20\.31 על כל מכירה\./);
  const hebrew = [read("src/lib/merchant/merchantUnit.js"), read("src/components/discover/MerchantUnit.jsx")].join("\n").match(/[֐-׿][^"`<{}]*/g).join(" ");
  assert.doesNotMatch(hebrew, /(^|[\s(,.])(לא|אין|ללא)(?=[\s,.)]|$)/, "what IS");
  assert.doesNotMatch(hebrew, /תמכרי|השאירי|שאת משלמת|יישאר לך |עוסקת/, "plural address on the radar's pages");
});

test("the unit sits in the radar's product window and on a clean magic check only", () => {
  const drawer = read("src/components/discover/RadarSignals.jsx");
  assert.match(drawer, /<MerchantUnit product=\{\{ id: String\(r\.pick\.itemId\), title: r\.pick\.title, cost: Number\(r\.pick\.price\)/);
  assert.match(drawer, /signal=\{r\} live \/>/, "live in the radar's window: the store's price of the moment");
  const unit = read("src/components/discover/MerchantUnit.jsx");
  assert.match(unit, /fetch\(`\/api\/store\?mode=magic&u=\$\{encodeURIComponent\(link\)\}`/, "the magic button's own door");
  assert.match(unit, /String\(it\.id\) === String\(product\.id\) && it\.currency === "ILS" && it\.price > 0/, "only the same item, in shekels");
  assert.match(unit, /const row = plan\.ok && !flagged \?/, "a flagged item gets no store file");
  const magic = read("src/components/discover/magic.jsx");
  assert.match(magic, /report\.verdict === "OK" && report\.item\?\.id && report\.item\.currency === "ILS" && report\.item\.price > 0 \? \(\s*<div className="mt-4"><MerchantUnit/);
  assert.match(magic, /deal=\{state\.deal\?\.verdict \|\| null\}/);
  assert.match(read("src/components/discover/MerchantUnit.jsx"), /המספרים שהוזנו נשארים רק במכשיר שלכם/);
});

test("the deal's scale: measured facts with their source, judged only by the radar's own lines", async () => {
  const { dealScale, LINES } = await import("../src/lib/merchant/merchantUnit.js");
  const { SATURATION } = await import("../src/lib/growth/saturation.js");
  assert.equal(LINES.saturated, SATURATION.maxSimilar, "the radar's own saturation line, never a new one");
  const input = { cost: 20, adPerSale: 0, feePct: 3, vat: true, marginPct: 30 };
  const open = { demandPct: 34, supplyPct: 6, listings: 640, worldSearched: 1, worldMeasured: 51, israel: "GAP", gateWhy: "ok" };
  const a = dealScale({ signal: open, deal: { state: "LOWER" }, plan: planPrice(input), times2: markupPrice(input, 2), input });
  assert.ok(a.pros.length >= 6);
  assert.ok(a.pros.every((x) => ["radar", "prices", "math", "magic"].includes(x.src)), "every point names its source");
  assert.match(a.watch.map((x) => x.he).join(" "), /עלות פרסום של ₪0/, "a calculation without ads says so");
  const crowded = { demandPct: -8, listings: 9400, worldSearched: 30, worldMeasured: 51, israel: "ARRIVING", gateWhy: "saturated" };
  const b = dealScale({ signal: crowded, deal: { state: "RAISED" }, plan: planPrice({ ...input, adPerSale: 25 }), times2: markupPrice({ ...input, adPerSale: 25 }, 2), input: { ...input, adPerSale: 25 } });
  assert.equal(b.pros.length, 1, "only the math's profit stands for it");
  assert.equal(b.watch.filter((x) => /קו הרוויה/.test(x.he)).length, 1, "saturation said once, with the count");
  assert.ok(b.watch.some((x) => /יורדות 8%/.test(x.he)));
  assert.ok(b.watch.some((x) => /מפסידה/.test(x.he)), "the ×2 loss is on the scale");
  const none = dealScale({});
  assert.deepEqual(none.pros, [], "nothing measured, nothing claimed");
});

test("the decision: a yes only when every check passes and two readings agree; reasons and the way to a yes", async () => {
  const { decide, VERDICT_LABEL } = await import("../src/lib/merchant/merchantUnit.js");
  const input = { cost: 20, adPerSale: 25, feePct: 3, vat: true, marginPct: 30 };
  const plan = planPrice(input);
  assert.equal(decide({ signal: { gateWhy: "ok" }, plan, input, confirmed: true }).verdict, "GO");
  assert.equal(decide({ signal: { gateWhy: "ok" }, plan, input, confirmed: false }).verdict, "CHECK", "one reading is never a yes");
  assert.equal(decide({ signal: { gateWhy: "ok" }, plan, input: { ...input, adPerSale: 0 }, confirmed: true }).verdict, "CHECK", "a yes needs a real ad cost");
  assert.equal(decide({ signal: { gateWhy: "ok" }, deal: { state: "RAISED" }, plan, input, confirmed: true }).verdict, "CHECK");
  assert.equal(decide({ signal: { gateWhy: "noise" }, plan, input, confirmed: true }).verdict, "CHECK");
  assert.equal(decide({ signal: null, plan, input, confirmed: true }).verdict, "CHECK", "without the radar's kind, price and math alone");
  const sat = decide({ signal: { gateWhy: "saturated" }, plan, input, confirmed: true });
  assert.equal(sat.verdict, "WAIT");
  assert.match(sat.fix.he, /עברו את כל הבדיקות/);
  assert.equal(decide({ signal: { gateWhy: "ok" }, plan, input, flagged: true, confirmed: true }).verdict, "WAIT");
  const loss = decide({ signal: { gateWhy: "ok" }, plan: { ok: true, price: 40.9, profit: -50, breakEvenAd: -5 }, input: { ...input, adPerSale: 90 }, confirmed: true });
  assert.equal(loss.verdict, "WAIT");
  assert.match(loss.fix.he, /^מחיר מינימלי בלי הפסד: ₪\d+\.90\.$/);
  for (const v of ["GO", "CHECK", "WAIT"]) assert.ok(VERDICT_LABEL[v].he && VERDICT_LABEL[v].en);
  const unit = read("src/components/discover/MerchantUnit.jsx");
  assert.match(unit, /confirmed: Boolean\(now\) \|\| checkedNow/, "the store read of the moment confirms");
  assert.match(unit, /decision\.reasons\.slice\(0, 3\)/, "short: at most three reasons, the deciding ones first");
  assert.match(read("src/components/discover/magic.jsx"), /deal=\{state\.deal\?\.verdict \|\| null\} confirmed \/>/, "the magic check is itself the read of the moment");
});
