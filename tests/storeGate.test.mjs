// The store's gate (src/lib/growth/storeGate.js) and the trend shelf's choice (scripts/catalog/shelf-pick.mjs):
// the owner, 1.12 — "only hot trends, never a product the market is saturated with, in any form". The audit that
// day found the shelf picking the best seller of each look with no market check, the daily import adding steady items
// by rotation, and a branded projector (Magcubic HY300 Pro, 4,445 orders a month) posted because its model name read
// as 17 similar listings. These tests pin the gate to the radar's own numbers; no network.
import { test } from "node:test";
import assert from "node:assert/strict";
import { COPY_CLAIM, STORE_GATE, beforeMarket, identityRefusal, makerBrand, marketPhrase, marketPool, marketVerdict, modelCode, riseOf, storeVerdict, tally, withoutSellerLabel, withoutMaker } from "../src/lib/growth/storeGate.js";
import { SATURATION } from "../src/lib/growth/saturation.js";
import { HOT } from "../src/lib/growth/radarOpportunity.js";
import { SHELF, choose, readOrder, withReadings } from "../scripts/catalog/shelf-pick.mjs";
import { readFileSync } from "node:fs";

const series = (pairs) => pairs.map(([d, v]) => [d, v]);
const rising = series([["2026-11-23", 1000], ["2026-11-30", 1300]]); // +30% a week, far beyond noise
const flat = series([["2026-11-23", 1000], ["2026-11-30", 1020]]);

test("the gate uses the radar's own numbers, never looser ones", () => {
  assert.equal(STORE_GATE.massOrders, SATURATION.massOrders);
  assert.equal(STORE_GATE.maxSimilar, SATURATION.maxSimilar);
  assert.equal(STORE_GATE.risingWeek, HOT.risingWeek);
  assert.equal(STORE_GATE.minOrders, HOT.minOrders);
  assert.equal(STORE_GATE.massOrders, 5000);
  assert.equal(STORE_GATE.maxSimilar, 2000);
});

test("a maker's own brand or model code passes the gate, and its name is never printed (10.12, the owner: 'תפתח את סוג 2')", () => {
  // Until 10.12 these were refused (the Magcubic HY300 post of 26.11). A maker's label is no counterfeit: the item now
  // passes identity, and every name the site and the channel show drops the label (withoutMaker).
  assert.equal(identityRefusal("Magcubic 2026 Upgraded HY300 Pro Mini Projector 8K"), null);
  assert.equal(identityRefusal("QCY Crossky C50i Open Ear Bluetooth Earphones"), null);
  assert.equal(identityRefusal("T800 Ultra Smart Watch"), null);
  assert.equal(withoutMaker("Magcubic 2026 Upgraded HY300 Pro Mini Projector 8K").includes("Magcubic"), false);
  assert.equal(withoutMaker("Magcubic 2026 Upgraded HY300 Pro Mini Projector 8K").includes("HY300"), false);
  assert.equal(makerBrand("Magcubic projector"), "magcubic");
  assert.equal(modelCode("HY300 Pro"), "HY300");
  // A named fashion listing may pass. Device model impersonation is still refused.
  assert.equal(identityRefusal("Nike Air running shoes"), null);
  assert.equal(identityRefusal("Nike replica running shoes"), "brand_name");
  assert.equal(identityRefusal("IVMI 2026 New 18 Pro Max Global Version Smartphone"), "brand_name");
});

test("material, safety, size and socket codes every seller writes are never a model", () => {
  for (const t of ["Women Cat Eye Sunglasses UV400 Y2K", "S925 Sterling Silver Tennis Bracelet", "IP68 Waterproof Solar Lamp E27", "Women Platform Sneakers EU35-42", "PD20W Fast Charger", "KN95 mask cover", "DC12V LED strip", "SUS304 oil sprayer", "Portable magnetic tiles set in metal tin", "Faux fur bucket hat women"]) {
    assert.equal(modelCode(t), null, t);
  }
});

test("famous brands, unlisted kinds and copy claims are refused", () => {
  assert.equal(identityRefusal("Gucci style horsebit loafers"), "brand_name");
  assert.equal(identityRefusal("1:1 replica bag"), "unlisted_kind");
  assert.equal(identityRefusal("Mirror quality bag"), "copy_claim");
  assert.ok(COPY_CLAIM.test("תיק אחד לאחד"));
  assert.ok(COPY_CLAIM.test("original quality"));
  assert.equal(identityRefusal(""), "no_title");
});

test("5,000 orders a month is saturated with no question asked", () => {
  assert.equal(beforeMarket({ title: "chunky knit blanket", orders: 5000, series: rising }).reason, "saturated_mass");
  assert.equal(marketVerdict({ orders: 13158 }).reason, "saturated_mass");
});

test("hot means two readings at least 3 days apart, ≥ +10% a week, ≥ 300 orders and beyond the noise", () => {
  assert.equal(riseOf([["2026-11-30", 900]]).reason, "measured_once");
  assert.equal(riseOf(flat).reason, "not_rising");
  assert.equal(riseOf(series([["2026-11-23", 1000], ["2026-11-30", 800]])).reason, "cooling");
  assert.equal(riseOf(series([["2026-11-23", 200], ["2026-11-30", 260]])).reason, "not_rising", "under 300 orders");
  // +12% a week on small counts: within what counting noise explains.
  assert.equal(riseOf(series([["2026-11-23", 300], ["2026-11-30", 336]])).reason, "growth_within_noise");
  const r = riseOf(rising);
  assert.equal(r.ok, true);
  assert.equal(r.momentum.state, "HOT");
  assert.ok(r.p <= STORE_GATE.noiseP);
});

test("the market read: over 2,000 listings or buzz is never open, and unread is never open", () => {
  const ok = { phrase: "bubble candle", similar: 640, suggestions: ["bubble candle mold", "bubble candle diy"] };
  assert.equal(marketVerdict({ orders: 900, ...ok }).state, "OPEN");
  assert.equal(marketVerdict({ orders: 900, ...ok, similar: 2001 }).reason, "saturated_sellers");
  assert.equal(marketVerdict({ orders: 900, ...ok, suggestions: ["bubble candle tiktok"] }).reason, "already_buzzing");
  assert.equal(marketVerdict({ orders: 900, ...ok, similar: null }).reason, "market_unread");
  assert.equal(marketVerdict({ orders: 900, ...ok, suggestions: null }).reason, "market_unread");
  assert.equal(marketVerdict({ orders: 900, phrase: null, similar: 10, suggestions: [] }).reason, "market_unread");
});

test("the whole gate passes only a hot, open, nameless item", () => {
  const item = { title: "Bubble candle aesthetic soy", orders: 1300, series: rising };
  const open = { phrase: "bubble candle", similar: 640, suggestions: [] };
  assert.equal(storeVerdict(item, open).ok, true);
  assert.equal(storeVerdict({ ...item, series: flat }, open).ok, false);
  assert.equal(storeVerdict(item, { ...open, similar: 42271 }).reason, "saturated_sellers");
  assert.equal(storeVerdict({ ...item, title: "Nike Air projector" }, open).reason, "brand_name");
  assert.deepEqual(tally([{ ok: true }, { ok: false, reason: "saturated_mass" }, { ok: false, reason: "saturated_mass" }]), { passed: 1, saturated_mass: 2 });
});

test("the shelf keeps its own history: one reading a day, old items dropped", () => {
  let h = withReadings({}, [{ id: "1", orders: 1000 }, { id: "2", orders: 50 }], "2026-11-30");
  h = withReadings(h, [{ id: "1", orders: 1300 }], "2026-12-07");
  assert.deepEqual(h.items["1"], [["2026-11-30", 1000], ["2026-12-07", 1300]]);
  assert.ok(h.items["2"]);
  h = withReadings(h, [{ id: "1", orders: 1400 }], "2026-12-30");
  assert.equal(h.items["2"], undefined, "unseen for three weeks");
  assert.equal(h.items["1"].at(-1)[1], 1400);
});

test("the shelf chooses the fastest rise, never the biggest seller; one per look; shoes and bags wait for her eye", () => {
  const passed = [
    { id: "a", look: "home-vase", rise: 18, orders: 4000 },
    { id: "b", look: "home-vase", rise: 40, orders: 600 },
    { id: "c", look: "hair-claw", rise: 25, orders: 900 },
    { id: "d", look: "mini-boots", rise: 90, orders: 700 },
  ];
  const out = choose(passed);
  assert.deepEqual(out.map((x) => x.id), ["b", "c"]);
  assert.equal(choose(passed, { onSite: new Set(["b"]) })[0].id, "c");
  assert.ok(SHELF.perDay <= 8);
  const order = readOrder([...passed, { id: "e", look: "home-vase", rise: 99 }]);
  assert.deepEqual(order.map((x) => x.id).slice(0, 3), ["e", "d", "c"], "one look at a time before a second of the same look");
});

test("the shelf no longer picks by orders, and its workflow adds only from main", () => {
  const src = readFileSync("scripts/catalog/shelf-pick.mjs", "utf8");
  assert.ok(!/b\.orders \|\| 0\) - \(a\.orders/.test(src), "never the best seller first");
  assert.ok(/storeVerdict/.test(src) && /beforeMarket/.test(src));
  const looks = readFileSync("scripts/catalog/look-candidates.mjs", "utf8");
  assert.ok(!/\.slice\(0, 4\)/.test(looks), "every listing of a look, not the top sellers");
  assert.ok(/target_language: "EN"/.test(looks), "English titles: the market check reads English phrases");
  const wf = readFileSync(".github/workflows/trend-shelf.yml", "utf8");
  assert.ok(/MAIN: \$\{\{ github\.ref == 'refs\/heads\/main' && github\.event_name != 'push' \}\}/.test(wf));
  for (const step of ["Add them", "Commit the updated catalog copy", "Add the same picks to the cloud catalog", "Keep the shelf's history"]) {
    const i = wf.indexOf(`name: ${step}`);
    assert.ok(i > 0, step);
    assert.ok(/env\.MAIN == 'true'/.test(wf.slice(i, i + 400)), `${step} runs from main only`);
  }
});

test("no blind daily import, and the owner's channel passes the identity gate before every post", () => {
  const job = readFileSync("src/lib/cloud/autonomousJobs.js", "utf8");
  const door = readFileSync("api/_utils/marketingEngineHandler.mjs", "utf8");
  for (const src of [job, door]) {
    assert.ok(!/await dailyAffiliateImport\(/.test(src), "the daily rotation import is not called");
    assert.ok(/SHELF_GATE_ONLY/.test(src));
  }
  const auto = readFileSync("api/autopilot.mjs", "utf8");
  const run = auto.slice(auto.indexOf("export async function runChannelEngine"), auto.indexOf("export async function runChannelEngine") + 3000);
  assert.ok(/identityRefusal\(c\.storeTitle \|\| c\.title\)/.test(run), "every ranked candidate is checked for a brand or model");
  assert.ok(/name_unclear/.test(run), "a one-word name (a claw machine titled 'טבעת') is never posted");
  assert.ok(!/attempt === 0 \? plan\.telegram/.test(run), "the first pick comes from the gated list, never the ungated plan");
});

test("a seller's label is never the name the market is read by (EILIECK, IYEAL, Lnngy, HISTELLO read as open on 1.12)", () => {
  const titles = [
    "EILIECK 316L Stainless Steel Gold Color Thin Chain Mini Heart Pendant Necklace",
    "Gold Heart Pendant Necklace Women Thin Chain",
    "Lnngy Certified 0.5ct Moissanite Necklace Sparkling Solitaire",
    "Moissanite Necklace Solitaire Pendant Women",
    "2 Pcs HISTELLO Halter Top Strappy Bra Shorts Set Women Yoga",
    "Sports Halter Top Strappy Bra Shorts Set Women Seamless Yoga",
  ];
  const pool = marketPool(titles);
  for (const t of titles) {
    const p = marketPhrase(t, pool);
    assert.ok(p, t);
    assert.doesNotMatch(p, /eilieck|lnngy|histello|certified/i, t);
  }
  assert.equal(marketPhrase(titles[2], pool), "moissanite necklace");
  assert.equal(withoutSellerLabel("LED USB Desk Lamp", pool.words), "LED USB Desk Lamp", "three-letter capitals are product words");
});

test("the kind's own market decides too (the call gate's rule): a saturated look adds nothing, however rare the item's phrase", () => {
  const item = { title: "Winter fluffy faux fur bucket hat cold snowy", orders: 1300, series: rising };
  const open = { phrase: "cold snowy", similar: 340, suggestions: [] };
  assert.equal(storeVerdict({ ...item, kindListings: 2313 }, open).reason, "kind_saturated");
  assert.equal(storeVerdict({ ...item, kindListings: null }, open).reason, "kind_unread");
  assert.equal(storeVerdict({ ...item, kindListings: 1995 }, open).ok, true);
  const src = readFileSync("scripts/catalog/shelf-pick.mjs", "utf8");
  assert.match(src, /kindListings: Number\.isFinite\(c\.listings\)/);
});

// 6.12: the channel posted a "Chainsaw Man" figure whose Hebrew title was the store's word-for-word translation
// ("שרשרת איש"); deals.js knew the English name only. Characters by their Hebrew names and translations, and
// collectible PVC figures, are refused by the identity check every door shares (the channel, the shelf, the guardian).
test("licensed characters in Hebrew, and collectible PVC figures, are refused", async () => {
  const { characterRefusal } = await import("../src/lib/growth/storeGate.js");
  const posted = "דמות \"שרשרת איש\" – מלאך ושטן, דגם PVC בגובה 8 ס\"מ, סדרת \"ריזה ארק\", פסלון אספנות";
  assert.equal(identityRefusal(posted), "licensed_character");
  for (const t of ["פסלון נארוטו לאוהבי אנימה", "בובת פיקאצ'ו רכה", "מחזיק מפתחות לבובו", "Anime girl PVC figure 20cm collectible", "חולצת הארי פוטר", "דמות אספנות PVC 15 ס\"מ"]) {
    assert.ok(["brand_name", "licensed_character"].includes(identityRefusal(t)), t);
    assert.equal(characterRefusal(t), "licensed_character", t);
  }
  for (const t of ["עגילי חישוק זהב עבים", "חצאית מנומרת", "מנורת לילה בצורת ירח", "סט דמויות עץ לגן ילדים", "משקפי שמש עין חתול"]) {
    assert.equal(characterRefusal(t), null, t);
  }
});

test("brand names the frozen list lacks are refused too (7.12: a Spotify keychain and an iPad kit led the channel's queue)", async () => {
  const { identityRefusal, MORE_BRANDS } = await import("../src/lib/growth/storeGate.js");
  for (const t of ["מחזיק מפתחות מותאם אישית של Spotify Music Player תמונה", "ערכת יישור זכוכית מחוסמת עבור ipad pro 11", "מכשירי איתור Airtag Bluetooth עמידים במים", "Magsafe wireless charger case", "כיסוי לאפל ווטש"]) {
    assert.equal(identityRefusal(t), "brand_name", t);
  }
  // Whole words only: a plain word that happens to share letters is never a brand.
  for (const t of ["Vans for kids", "coach bus toy", "Silver tag necklace", "טבעת כסף עדינה", "צמיד פנינים"]) assert.doesNotMatch(t, MORE_BRANDS, t);
});

test("Bratz is a brand, in English and Hebrew, and the magic button warns on it (the owner, 8.12)", async () => {
  const { moreBrandName, identityRefusal } = await import("../src/lib/growth/storeGate.js");
  assert.equal(moreBrandName("Bratz Charmz fashion doll"), "bratz");
  assert.ok(identityRefusal("סדרת ברץ צ'ארמז מקורית בובת אופנה"));
  const src = (await import("node:fs")).readFileSync(new URL("../api/_utils/magicHandler.mjs", import.meta.url), "utf8");
  assert.match(src, /hasBrandName\(brandTitle\(title\)\) \|\| Boolean\(moreBrandName\(title\)\)/);
});
