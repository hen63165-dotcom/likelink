// 🏹 The hunter (radar-v3): the owner's rule as numbers, the gate, supply velocity, the two-families
// rule, the sealed sheet and its grading — and the promises around it: it only reads the radar, it
// keeps nothing in the clear, and its public log never names a product.
import test from "node:test";
import assert from "node:assert/strict";
import { constants, createDecipheriv, generateKeyPairSync, privateDecrypt } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { GATE, IMPULSE, impulseRefusal, categoryNamesOf, RULE, addToSheet, markTrials, launchControlsWanted, launchPicks, nameRow, eyesTally, launchVerdict, replicasOf, LAUNCHES, mergeLaunches, unnamedLaunches, AHEAD, aheadPicks, aheadVerdict, gradeAhead, parseLaunches, customsLines, customsOf, OUTSIDE, isForBrand, makerMarks, HUNTER, ageDaysOf, boxReport, familiesOf, gradePick, headOf, hunt, idClock, indexSignals, isWeatherSeasonal, keysOf, nameOf, objectsOf, oldestOf, picksOf, publicLines, quietOf, recordOf, seasonOf, sheetText, storesNear } from "../radar-v3/lib/hunter.js";
import { HUNTER_STATE, VIEW_FILE, packVector, run, sealView, unpackVector } from "../scripts/radar-v3/run.mjs";
import { openAny, stateKeys } from "../scripts/catalog/radar-state.mjs";

const TODAY = "2026-12-04";
const day = (n) => new Date(Date.parse(`${TODAY}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
const axis = (i, n = 12) => Array.from({ length: n }, (_, k) => (k === i ? 1 : 0));

/** A small world: one object spreading across stores, a crowded one, a brand, a holiday, a cold one. */
function world() {
  const pool = {};
  const items = {};
  const vectors = {};
  let id = 1000;
  const add = (title, vec, { shop, first, orders, category = "home", was = null } = {}) => {
    const k = String(++id);
    pool[k] = { id: k, title, image: `https://ae01.alicdn.com/kf/${k}.jpg`, link: `https://s.click.aliexpress.com/e/${k}`, price: 20, category, first, seen: TODAY, orders, ...(shop ? { shop: String(shop) } : {}) };
    items[k] = was === null ? [[TODAY, orders]] : [[day(-7), was], [TODAY, orders]];
    vectors[k] = vec;
    return k;
  };
  // The area's first reading (its seed) was 20 days ago; two stores sold the lamp then.
  add("cloud humidifier lamp desk seed", axis(0), { shop: 1, first: day(-20), orders: 60, was: 30 });
  add("cloud humidifier lamp night seed", axis(0), { shop: 2, first: day(-20), orders: 50, was: 25 });
  // Four more stores this week.
  for (const s of [3, 4, 5, 6]) add("cloud humidifier lamp bedroom", axis(0), { shop: s, first: day(-2), orders: 40, was: 10 });
  // An object inside the band nobody else named (the control pool).
  for (const s of [11, 12, 13]) add("magnetic spice rack fridge", axis(1), { shop: s, first: day(-10), orders: 30 });
  // A crowded one: 41 stores.
  for (let s = 100; s < 141; s++) add("silicone ice tray mold", axis(2), { shop: s, first: day(-3), orders: 5 });
  // A brand, a holiday, a cold one, a sold one, a single listing.
  for (const s of [21, 22, 23]) add("lego compatible brick set", axis(3), { shop: s, first: day(-3), orders: 60 });
  for (const s of [31, 32, 33]) add("christmas tree ornament balls", axis(4), { shop: s, first: day(-3), orders: 60 });
  for (const s of [41, 42, 43]) add("bamboo drawer organizer tray", axis(5), { shop: s, first: day(-3), orders: 5 });
  for (const s of [51, 52, 53]) add("rotating makeup organizer stand", axis(6), { shop: s, first: day(-3), orders: 400 });
  add("folding laundry basket", axis(7), { shop: 61, first: day(-3), orders: 100 });
  // The "home" area's seed day must exist for the lamp's two old stores to count as before.
  return { pool, items, vectors };
}

/** The same world, with three creators showing the lamp this week (a world outside the marketplace). */
function seenOutside(w) {
  const lamp = hunt(w, TODAY).near[0];
  return { ...w, hauls: { [lamp.key]: { [day(-2)]: ["c1", "c2", "c3"] } } };
}

test("the owner's rule is the hunter's numbers (3–40 stores, 50–800 orders, two families in 14 days, graded after 14 days)", () => {
  assert.deepEqual(HUNTER.band, { min: 3, max: 40 });
  assert.deepEqual(HUNTER.orders, { min: 50, max: 800 });
  assert.equal(HUNTER.minFamilies, 2);
  assert.equal(HUNTER.windowDays, 14);
  assert.equal(HUNTER.gradeDays, 14);
  assert.equal(HUNTER.hitStores, 25);
});

test("an object is its listings by meaning; its stores are counted once each, this week against before", () => {
  const w = world();
  const objects = objectsOf(w.pool, w.items, w.vectors, TODAY);
  const lamp = objects.find((o) => o.name && o.name.includes("humidifier"));
  assert.ok(lamp, "the lamp is one object");
  assert.equal(lamp.n, 6);
  assert.equal(lamp.stores, 6);
  assert.equal(lamp.before, 2, "the two stores of the area's first reading are 'before'");
  assert.equal(lamp.fresh, 4);
  assert.equal(lamp.jumped, true, "2 stores → 6 is a jump");
  assert.equal(lamp.orders, 60 + 50 + 4 * 40);
  assert.ok(lamp.grew && lamp.grew.was === 95 && lamp.grew.now === 270);
  assert.equal(lamp.refusal, null);
  assert.equal(lamp.samples.length, 3);
});

test("the name is the most specific phrase its listings share, never one listing's quirk", () => {
  const df = new Map([["humidifier lamp", 6], ["cloud humidifier", 6], ["lamp bedroom", 4], ["led lamp", 400]]);
  assert.equal(nameOf(["led lamp cloud humidifier lamp", "cloud humidifier lamp bedroom", "cloud humidifier lamp desk"], df), "cloud humidifier");
  assert.equal(nameOf(["alpha beta"], new Map()), null, "one listing names nothing");
});

test("the gate: a brand, a holiday, a crowd, a cold or sold object and a lone listing never reach the sheet", () => {
  const w = world();
  const h = hunt(w, TODAY);
  const keys = [...h.candidates, ...h.controlPool].map((o) => o.name);
  assert.equal(h.tally.refused.brand, 1);
  assert.equal(h.tally.refused.seasonal, 1);
  assert.equal(h.tally.crowded, 1);
  assert.equal(h.tally.cold, 1);
  assert.equal(h.tally.sold, 1);
  assert.equal(h.tally.single, 1);
  assert.ok(!keys.some((k) => /lego|christmas|ice tray|drawer|makeup|laundry/.test(k)), keys.join(", "));
});

test("two worlds agree: a candidate needs two independent families inside 14 days; one family is the control pool", () => {
  const w = world();
  const h = hunt(w, TODAY);
  // The lamp: its stores jumped (factories) and its orders rose beyond the noise (buyers). Both are
  // the marketplace itself, one world: shown apart, never a candidate.
  assert.equal(h.candidates.length, 0);
  assert.equal(h.near.length, 1);
  assert.deepEqual(h.near[0].families.map((f) => f.family), ["factories", "buyers"]);
  assert.deepEqual([h.tally.twoWorlds, h.tally.oneWorld], [0, 1]);
  assert.deepEqual(OUTSIDE, ["creators", "shops", "customs"]);
  assert.equal(h.controlPool.length, 1, "the spice rack: inside the band, named by nobody");
  assert.equal(h.controlPool[0].families.length, 0);
  // The other doors count when the radar read them inside the window, and never when older.
  const rack = h.controlPool[0];
  const hauls = { [rack.name]: { [day(-3)]: ["c1", "c2"], [day(-1)]: ["c3"] } };
  const shopWords = { days: [day(-1)], w: { [rack.name]: { [day(-1)]: 2 } } };
  const idx = indexSignals({ hauls, shopWords }, TODAY);
  assert.deepEqual(familiesOf(rack, idx).map((f) => f.family), ["creators", "shops"]);
  const old = indexSignals({ hauls: { [rack.name]: { [day(-20)]: ["c1", "c2", "c3"] } } }, TODAY);
  assert.deepEqual(familiesOf(rack, old), []);
  const withDoors = hunt({ ...w, hauls, shopWords }, TODAY);
  assert.deepEqual(withDoors.candidates.map((o) => o.key), [rack.key], "creators and shop domains: two worlds");
  // The lamp joins once a world outside the marketplace names it too.
  const lampKey = h.near[0].key;
  const both = hunt({ ...w, hauls: { ...hauls, [lampKey]: { [day(-2)]: ["x1", "x2", "x3"] } }, shopWords }, TODAY);
  assert.deepEqual(both.candidates.map((o) => o.key).sort(), [lampKey, rack.key].sort());
});

test("only a market read quiet becomes a call; a control goes through the same check; unread waits", () => {
  const w = seenOutside(world());
  const h = hunt(w, TODAY);
  const lamp = h.candidates[0];
  const rack = h.controlPool[0];
  const quiet = (k) => ({ unknown: true, reason: "UNKNOWN", phrase: k, similar: 31, buzz: [] });
  assert.equal(quietOf(null), "UNMEASURED");
  assert.equal(quietOf({ unknown: false, reason: "NOT_CHECKED" }), "UNMEASURED");
  assert.equal(quietOf({ unknown: false, reason: "SATURATED", similar: 5000 }), "KNOWN");
  let p = picksOf(h, {}, TODAY);
  assert.deepEqual([p.calls.length, p.controls.length, p.unmeasured.length], [0, 0, 1]);
  p = picksOf(h, { [lamp.key]: { unknown: false, reason: "BUZZ", similar: 40, buzz: ["tiktok"] } }, TODAY);
  assert.deepEqual([p.calls.length, p.known.length], [0, 1]);
  p = picksOf(h, { [lamp.key]: quiet(lamp.key), [rack.key]: quiet(rack.key) }, TODAY);
  assert.equal(p.calls.length, 1);
  assert.equal(p.calls[0].role, "call");
  assert.equal(p.calls[0].due, day(14));
  assert.equal(p.calls[0].similar, 31);
  assert.equal(p.controls.length, 1);
  assert.equal(p.controls[0].role, "control");
});

test("the sheet's text is deterministic, sorted, and names its own rule", () => {
  const picks = [
    { key: "b thing", role: "control", at: TODAY, due: day(14), stores: 3, before: 3, orders: 90, families: [], similar: 12 },
    { key: "a thing", role: "call", at: TODAY, due: day(14), stores: 6, before: 2, orders: 270, families: ["factories", "buyers"], similar: 31 },
  ];
  const text = sheetText(TODAY, picks);
  assert.equal(text, sheetText(TODAY, [...picks].reverse()));
  const lines = text.split("\n");
  assert.equal(RULE, 2);
  assert.equal(lines[0], `hunter|v0|${TODAY}|hit=x2orders-or-25stores-or-noise|days=14`);
  assert.equal(lines[1], `a thing|call|${TODAY}|6|2|270|factories+buyers|31|${day(14)}`);
  assert.equal(lines[2], `b thing|control|${TODAY}|3|3|90|-|12|${day(14)}`);
  // The first rule (the trial sheet of 3.12) keeps its own header; a base is written on the pick's line.
  assert.equal(sheetText(TODAY, picks, { rule: 1 }).split("\n")[0], `hunter|v0|${TODAY}|hit=25stores-or-noise|days=14`);
  assert.ok(sheetText(TODAY, [{ ...picks[1], base: { stores: 7, orders: 300 } }]).endsWith(`|${day(14)}|base=7/300`));
});

test("a grade waits for its day, follows the sealed rule, and is never changed after", () => {
  const pick = { key: "a thing", role: "call", at: TODAY, due: day(14), stores: 6 };
  assert.equal(gradePick(pick, { stores: 30, listings: 30 }, day(13)).grade, undefined, "never before its day");
  const hit = gradePick(pick, { stores: 25, listings: 30 }, day(14));
  assert.deepEqual([hit.grade, hit.by, hit.storesAt], ["HIT", "stores", 25]);
  assert.equal(gradePick(pick, { stores: 8, listings: 9, check: { unknown: false, reason: "BUZZ" } }, day(14)).by, "buzz");
  assert.equal(gradePick(pick, { stores: 8, listings: 9, check: { unknown: false, reason: "SATURATED" } }, day(14)).by, "listings");
  assert.equal(gradePick(pick, { stores: 8, listings: 9 }, day(14)).grade, "MISS");
  assert.equal(gradePick(pick, { stores: 0, listings: 0, check: { unknown: true, reason: "UNKNOWN" } }, day(14)).grade, "MISS");
  assert.equal(gradePick(pick, { stores: 0, listings: 0 }, day(15)).grade, undefined, "unread waits three days");
  assert.equal(gradePick(pick, { stores: 0, listings: 0 }, day(18)).grade, "UNREAD");
  assert.equal(gradePick(hit, { stores: 0, listings: 0 }, day(20)), hit, "a grade is never edited");
  const rec = recordOf([{ picks: [hit, { ...pick, role: "control", grade: "MISS" }, { ...pick, grade: "UNREAD" }, pick] }], { gate: 1 });
  assert.deepEqual([rec.call.hits, rec.call.graded, rec.call.unread, rec.call.open, rec.control.graded, rec.edge], [1, 1, 1, 1, 1, null]);
});

test("the second rule (from 4.12): a hit is orders doubled by the same measurement, or stores reaching 25 from under it, or the noise", () => {
  const pick = { key: "a thing", role: "call", rule: 2, at: TODAY, due: day(14), stores: 6, orders: 250, base: { stores: 7, orders: 200 } };
  const hit = gradePick(pick, { stores: 9, listings: 9, orders: 400 }, day(14));
  assert.deepEqual([hit.grade, hit.by, hit.ordersAt], ["HIT", "orders", 400], "doubled against the base, never against the object's own count");
  const miss = gradePick(pick, { stores: 9, listings: 9, orders: 399 }, day(14));
  assert.deepEqual([miss.grade, miss.ordersAt, miss.storesAt], ["MISS", 399, 9]);
  assert.equal(gradePick(pick, { stores: 25, listings: 30, orders: 210 }, day(14)).by, "stores");
  // A pick that already had 25 stores or more is never a hit for having them.
  const wide = { ...pick, stores: 28, base: { stores: 28, orders: 300 } };
  assert.equal(gradePick(wide, { stores: 31, listings: 40, orders: 320 }, day(14)).grade, "MISS");
  assert.equal(gradePick(wide, { stores: 31, listings: 40, orders: 600 }, day(14)).by, "orders");
  assert.equal(gradePick(pick, { stores: 8, listings: 9, orders: 210, check: { unknown: false, reason: "BUZZ" } }, day(14)).by, "buzz");
  assert.equal(gradePick(pick, {}, day(15)).grade, undefined, "unread waits three days");
  assert.equal(gradePick(pick, {}, day(18)).grade, "UNREAD");
  // Without a base on its line (an older sheet) the pick's own numbers are the base.
  assert.equal(gradePick({ ...pick, base: undefined }, { stores: 9, listings: 9, orders: 500 }, day(14)).by, "orders");
});

test("🍬 the impulse gate: cheap, and never a thing bought by its specification, a sized garment or a part (the owner, 4.12)", () => {
  // The gates so far: 1 the first, 2 and 3 the impulse gate (4.12 morning), 4 the eye (4.12: a pick needs
  // the picture's word; tests/v3Eye.test.mjs), 5 the world (5.12: nothing is written before the world was
  // read for its name; tests/v3World.test.mjs). The impulse gate itself is unchanged under gates 4 and 5.
  assert.deepEqual([IMPULSE.maxPrice, GATE], [75, 5]);
  // Wigs and hair extensions passed the gate as first written (an eye over the morning's view): out.
  assert.equal(impulseRefusal({ name: "drawstring upgraded", titles: ["2026 New Short Straight Bob Wig, Glue-Free, Ready-to-Wear Real Hair"], price: 37.59 }), "wardrobe");
  assert.equal(impulseRefusal({ name: "hair bundles", price: 59.9 }), "wardrobe");
  assert.equal(impulseRefusal({ name: "piano color", price: 42.39, categoryNames: ["Human Wigs( For Black)", "Hair Extensions & Wigs"] }), "wardrobe");
  assert.equal(impulseRefusal({ name: "butterfly clip", titles: ["Butterfly Hair Clip Set"], price: 6 }), null, "a hair clip is no wig");
  const ok = (o) => impulseRefusal({ price: 20, ...o });
  // What was inside the band on the morning of 4.12, by the listings' own words and prices.
  assert.equal(ok({ name: "bookshelf cooperative", titles: ["2026 New Bookshelf Cooperative Stacking Game", "Bookshelf Collaborative Stacking Game Family Party"], price: 32.59 }), null);
  assert.equal(ok({ name: "hanging house", titles: ["Mini Bag Hanging Decoration, Cute House Bag"], price: 22.39 }), null);
  assert.equal(ok({ name: "zircon scroll", titles: ["925 Sterling Silver Sparkling Zircon Bracelet"], price: 9.69 }), null);
  assert.equal(ok({ name: "boxer briefs", titles: ["Mens Boxer Briefs with Large Pocket Cotton"], price: 23.29 }), "wardrobe");
  assert.equal(ok({ name: "cargo knee", titles: ["Cargo Knee Shorts Men Sports Casual Bermuda Shorts Plus Size"], price: 31.26 }), "wardrobe");
  assert.equal(ok({ name: "upgraded wired", titles: ["Wireless CarPlay Android Auto 2IN1 Wireless Adapter Smart Mini"], price: 55.19 }), "tech");
  assert.equal(ok({ name: "lace fabric", titles: ["Luxury African Sequins Beaded Lace Fabric"], price: 242.39 }), "parts");
  assert.equal(ok({ name: "press fountain", titles: ["Retractable Press Fountain Pen Fish Scale Pattern"], price: 83.99 }), "price");
  assert.equal(ok({ name: "lightweight capacity", titles: ["Japanese lightweight 35L Large Capacity Travel Bag"], price: 136.39 }), "price");
  // The line itself, and a price that was not read.
  assert.equal(ok({ name: "butter squishy", price: 75 }), null);
  assert.equal(ok({ name: "butter squishy", price: 75.01 }), "price");
  for (const price of [null, undefined, 0, NaN, -3]) assert.equal(impulseRefusal({ name: "butter squishy", price }), "unpriced");
  // The kind wins over the price, and is read from half the titles, never from one stray word.
  assert.equal(ok({ name: "magnetic stand", titles: ["Magnetic Phone Stand", "Magnetic Stand With Charger", "Magnetic Desk Stand"] }), null);
  assert.equal(ok({ name: "magnetic stand", titles: ["Magnetic Stand 10000mAh Power Bank", "Magnetic Stand With Charger"] }), "tech");
  // The store's own category names, and the board's own areas.
  const tree = [{ id: "26", name: "Toys & Hobbies", parent: null }, { id: "200003538", name: "Puzzles & Games", parent: "26" }, { id: "200000343", name: "Men's Clothing", parent: null }, { id: "200001865", name: "Underwear", parent: "200000343" }, { id: "44", name: "Consumer Electronics", parent: null }, { id: "100000308", name: "Speakers", parent: "44" }];
  assert.deepEqual(categoryNamesOf("world-200003538", tree), ["Puzzles & Games", "Toys & Hobbies"]);
  assert.deepEqual(categoryNamesOf("world-999", tree), []);
  assert.deepEqual(categoryNamesOf("rings", tree), []);
  assert.equal(ok({ name: "stacking game", categoryNames: categoryNamesOf("world-200003538", tree) }), null);
  assert.equal(ok({ name: "cotton pocket", categoryNames: categoryNamesOf("world-200001865", tree) }), "wardrobe");
  assert.equal(ok({ name: "mini cube", categoryNames: categoryNamesOf("world-100000308", tree) }), "tech");
  assert.equal(ok({ name: "cotton ribbed", area: "mentanks" }), "wardrobe");
  assert.equal(ok({ name: "tiny cube", area: "earbuds" }), "tech");
  assert.equal(ok({ name: "seat hook", area: "car" }), "parts");
  for (const area of ["rings", "kids", "home", "kitchen", "pets", "beauty", "squishy", "mensocks"]) assert.equal(ok({ name: "cute thing", area }), null, area);

  // In the hunt: the gate refuses before a row is made, so a call and a control are both impulse buys.
  const pool = {};
  const items = {};
  const vectors = {};
  let id = 7000;
  const add = (title, vec, shop, price, category = "home") => { const k = String(++id); pool[k] = { id: k, title, price, category, first: day(-3), seen: TODAY, orders: 40, shop: String(shop) }; items[k] = [[TODAY, 40]]; vectors[k] = vec; };
  for (const sh of [1, 2, 3]) add("squeeze dumpling stress toy", axis(0), sh, 9);
  for (const sh of [4, 5, 6]) add("wireless charger stand", axis(1), sh, 60);
  for (const sh of [7, 8, 9]) add("walnut desk organizer tray", axis(2), sh, 140);
  for (const sh of [10, 11, 12]) add("mens boxer briefs cotton pocket", axis(3), sh, 25);
  for (const sh of [13, 14, 15]) add("glitter sticker sheet", axis(4), sh, null);
  const h = hunt({ pool, items, vectors }, TODAY);
  assert.equal(h.tally.refused.not_impulse, 4);
  assert.deepEqual(h.tally.notImpulse, { price: 1, unpriced: 1, tech: 1, wardrobe: 1, parts: 0 });
  const through = [...h.candidates, ...h.near, ...h.controlPool];
  assert.deepEqual(through.map((o) => o.name).filter((n) => /squeeze|dumpling|stress/.test(n)).length, 1);
  assert.equal(through.length, 1);
  assert.equal(through[0].price, 9);
  const lines = publicLines({ tally: h.tally }).join("\n");
  assert.match(lines, /impulse gate \(price to ₪75; never tech, a thing worn by size or type, a part\): refused 4 · price 1 · no price read 1 · tech 1 · garments, shoes and wigs 1 · parts and tools 0/);
  assert.ok(!/squeeze|dumpling|charger|walnut/.test(lines));

  // A pick keeps the gate it was written under, and each gate has its own record.
  const old = { key: "semi solid power bank", role: "launch", grade: "HIT" };
  const wig = { key: "drawstring upgraded", role: "control", gate: 2, grade: "MISS" };
  const now = { key: "squeeze dumpling", role: "launch", gate: GATE, grade: "MISS" };
  const sheets = [{ d: day(-20), practice: true, picks: [old, wig, now] }];
  assert.deepEqual([recordOf(sheets, { practice: true }).launch.picks, recordOf(sheets, { practice: true }).launch.hits, recordOf(sheets, { practice: true }).control.picks], [1, 0, 0]);
  assert.deepEqual([recordOf(sheets, { practice: true, gate: 1 }).launch.picks, recordOf(sheets, { practice: true, gate: 1 }).launch.hits], [1, 1]);
  const earlier = recordOf(sheets, { practice: true, before: GATE });
  assert.deepEqual([earlier.launch.picks, earlier.launch.hits, earlier.control.picks], [1, 1, 1], "every pick of an earlier gate, the wig of gate 2 included");
  assert.match(publicLines({ earlier }).join("\n"), /picks written under an earlier gate \(before the impulse gate of 4\.12 or before the eye; kept, graded on their day, counted apart\): .*launches 1\/1/);
});

test("a launch becomes a pick only when measured early today, once; its controls are measured the same way; the practice record stays apart", () => {
  const m = { d: TODAY, stores: 9, orders: 601, listings: 14, similar: 255, quiet: "QUIET" };
  const rows = [
    { link: "https://www.makuake.com/project/a/", door: "makuake", name: "ergonomic keyboard screen", m, verdict: "EARLY" },
    { link: "https://www.makuake.com/project/b/", door: "makuake", name: "nano bubble shower", m: { ...m, orders: 46 }, verdict: "FEW_ORDERS" },
    { link: "https://www.makuake.com/project/c/", door: "makuake", name: "semi solid power bank", m: { ...m, d: day(-3) }, verdict: "EARLY" },
  ];
  const picks = launchPicks(rows, [], TODAY);
  assert.equal(picks.length, 1, "only the launch measured early today");
  assert.deepEqual([picks[0].role, picks[0].key, picks[0].rule, picks[0].due, picks[0].base], ["launch", "ergonomic keyboard screen", 2, day(14), { stores: 9, orders: 601 }]);
  assert.deepEqual(launchPicks(rows, [{ picks }], TODAY), [], "a launch is picked once");
  assert.deepEqual([0, 1, 2, 3, 9].map(launchControlsWanted), [0, 2, 2, 3, 4]);
  const control = nameRow("magnetic spice rack", m, "launch-control", TODAY);
  assert.deepEqual([control.role, control.families, control.link], ["launch-control", ["factories"], undefined]);

  // A practice sheet may gain picks during its day; what was written stays; a sealed sheet is never touched.
  const sheet = { d: TODAY, rule: 2, practice: true, text: sheetText(TODAY, picks), picks };
  const more = addToSheet(sheet, [picks[0], control]);
  assert.equal(more.picks.length, 2);
  assert.equal(more.picks[0], picks[0]);
  assert.equal(more.text, sheetText(TODAY, [picks[0], control]));
  assert.equal(addToSheet(more, [control]), more, "nothing new, nothing changed");
  const sealed = { d: TODAY, rule: 2, text: "x", picks };
  assert.equal(addToSheet(sealed, [control]), sealed);

  // The record: a practice sheet never counts in the sealed record, and the other way round.
  const g = (p, grade) => ({ ...p, grade });
  const sheets = [
    { d: day(-20), practice: true, picks: [g(picks[0], "HIT"), g(picks[0], "HIT"), g(picks[0], "MISS"), g(control, "MISS"), g(control, "MISS"), g(control, "HIT")] },
    { d: day(-19), picks: [g({ ...picks[0], role: "call" }, "HIT")] },
    { d: day(-18), trial: true, practice: true, picks: [g(picks[0], "HIT")] },
  ];
  const practice = recordOf(sheets, { practice: true });
  assert.deepEqual([practice.launch.hits, practice.launch.graded, practice.launchControl.hits, practice.launchControl.graded, practice.launchEdge, practice.call.picks], [2, 3, 1, 3, 33.4, 0]);
  const sealedRecord = recordOf(sheets);
  assert.deepEqual([sealedRecord.call.graded, sealedRecord.launch.picks, sealedRecord.launchEdge], [1, 0, null]);
  const lines = publicLines({ record: sealedRecord, practiceRecord: practice }).join("\n");
  assert.match(lines, /sealed record: calls 1\/1 graded/);
  assert.match(lines, /practice record \(kept and graded, never stamped\): .*launches 2\/3 \(0 open\) · their controls 1\/3 \(0 open\) · launch edge 33\.4/);
  assert.ok(!lines.includes("keyboard") && !lines.includes("spice"));
});

test("the stores near a pick's centre are counted from today's pool", () => {
  const w = world();
  const lamp = objectsOf(w.pool, w.items, w.vectors, TODAY).find((o) => o.name && o.name.includes("humidifier"));
  assert.deepEqual(storesNear(lamp.centre, w.pool, w.vectors), { stores: 6, listings: 6, orders: 270 });
  assert.deepEqual(unpackVector(packVector(axis(2))), axis(2));
});

test("the box report and the public lines are numbers only: never a title, a name or an item id", () => {
  const w = world();
  const box = boxReport({ ...w, prelaunch: { days: [day(-8), TODAY], ps: { "cloud humidifier": { 1: day(-1), 2: day(-1), 3: day(-1) } } } }, TODAY);
  assert.equal(box.pool, Object.keys(w.pool).length);
  assert.equal(box.prelaunch.stores3, 1);
  assert.equal(box.history.twoReadings, 6);
  const h = hunt(w, TODAY);
  const lines = publicLines({ box, tally: h.tally, picks: picksOf(h, {}, TODAY), record: recordOf([]), sha: "ab".repeat(32), ots: 2, reads: { asked: 2, read: 0, quiet: 0, known: 0, unread: 2 } }).join("\n");
  for (const e of Object.values(w.pool)) {
    assert.ok(!lines.includes(e.id), `item id ${e.id} in the public lines`);
    for (const word of e.title.split(" ").filter((x) => x.length > 5)) assert.ok(!lines.includes(word), `"${word}" in the public lines`);
  }
});

test("the morning run keeps only encrypted files, prints no product, and seals one sheet a day", async () => {
  const dir = mkdtempSync(join(tmpdir(), "hunter-in-"));
  const out = mkdtempSync(join(tmpdir(), "hunter-out-"));
  const w = world();
  writeFileSync(join(dir, "fresh.json"), JSON.stringify(w.pool));
  writeFileSync(join(dir, "items.json"), JSON.stringify(w.items));
  writeFileSync(join(dir, "embeds.json"), JSON.stringify({ model: "test", vecs: Object.fromEntries(Object.entries(w.vectors).map(([k, v]) => [k, packVector(v)])) }));
  const env = { AUTOPILOT_SECRET: "a-test-secret-of-its-own", HUNTER_NET: "0" };
  const logs = [];
  const boom = () => { throw new Error("the network was asked while it is off"); };
  const SEAL = { seal: true, trial: [] };
  const res = await run({ dir, out, env, fetchImpl: boom, log: (l) => logs.push(l), mode: SEAL });
  assert.equal(res.ok, true);
  assert.equal(res.today, TODAY);
  // 12.12 (the owner: "כן תבנה את הדף ותמזג"): beside the two encrypted files the run writes the early receipts,
  // the one file kept in the clear; a sheet's picks enter it only from its opening day, so on the sheet's own
  // morning it names no product and no item number.
  assert.deepEqual(readdirSync(out).sort(), ["early-public.json", HUNTER_STATE, VIEW_FILE].sort());
  const receipts = readFileSync(join(out, "early-public.json"), "utf8");
  assert.ok(!receipts.includes("humidifier") && !receipts.includes("spice"), "the receipts name a product before its opening day");
  for (const e of Object.values(w.pool)) assert.ok(!receipts.includes(e.id), "the receipts hold an item number before its opening day");
  assert.ok(JSON.parse(receipts).sheets.every((x) => x.opened === false && x.rows === undefined && x.text === undefined));
  const text = logs.join("\n");
  for (const e of Object.values(w.pool)) assert.ok(!text.includes(e.id) && !text.includes("humidifier") && !text.includes("spice"), "a product in the log");
  for (const f of [HUNTER_STATE, VIEW_FILE]) {
    const raw = readFileSync(join(out, f)).toString("latin1");
    assert.ok(!raw.includes("humidifier") && !raw.includes("spice rack"), `${f} holds a product in the clear`);
  }
  const mine = JSON.parse(openAny(readFileSync(join(out, HUNTER_STATE)), stateKeys(env)).files["hunter.json"]);
  assert.equal(mine.sheets.length, 1);
  assert.equal(mine.sheets[0].d, TODAY);
  assert.match(mine.sheets[0].sha, /^[0-9a-f]{64}$/);
  // Unread market → nothing is called: the candidate waits.
  assert.equal(mine.sheets[0].picks.length, 0);
  const again = await run({ dir, out, env, fetchImpl: boom, log: () => {}, mode: SEAL });
  assert.equal(again.sha, res.sha, "a second run the same day keeps the first sheet");
  assert.equal(JSON.parse(openAny(readFileSync(join(out, HUNTER_STATE)), stateKeys(env)).files["hunter.json"]).sheets.length, 1);
  // A wrong key opens nothing.
  assert.throws(() => openAny(readFileSync(join(out, HUNTER_STATE)), stateKeys({ AUTOPILOT_SECRET: "another-secret" })));
});

test("the view opens only with the viewing key's private half", () => {
  const { publicKey, privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048, publicKeyEncoding: { type: "spki", format: "pem" }, privateKeyEncoding: { type: "pkcs8", format: "pem" } });
  const box = JSON.parse(sealView({ hello: "מועמדים" }, publicKey).toString("utf8"));
  assert.ok(!JSON.stringify(box).includes("מועמדים"));
  const key = privateDecrypt({ key: privateKey, padding: constants.RSA_PKCS1_OAEP_PADDING, oaepHash: "sha256" }, Buffer.from(box.k, "base64"));
  const d = createDecipheriv("aes-256-gcm", key, Buffer.from(box.iv, "base64"));
  d.setAuthTag(Buffer.from(box.tag, "base64"));
  assert.deepEqual(JSON.parse(Buffer.concat([d.update(Buffer.from(box.body, "base64")), d.final()]).toString("utf8")), { hello: "מועמדים" });
  assert.match(readFileSync("radar-v3/view-key.pem", "utf8"), /^-----BEGIN PUBLIC KEY-----/, "only a public key is in the repository");
});

test("zero touch: nothing that exists loads the hunter, and the hunter writes nothing of the radar's", () => {
  const walk = (d) => (existsSync(d) ? readdirSync(d).flatMap((f) => { const p = join(d, f); return statSync(p).isDirectory() ? (f === "node_modules" ? [] : walk(p)) : [p]; }) : []);
  const others = [...walk("src"), ...walk("api"), ...walk("radar-v2"), ...walk("scripts/catalog"), ...walk("scripts/radar-v2"), ...walk("netlify")].filter((p) => /\.(m?js|jsx)$/.test(p));
  for (const p of others) assert.ok(!/radar-v3/.test(readFileSync(p, "utf8")), `${p} loads the hunter`);
  const runner = readFileSync("scripts/radar-v3/run.mjs", "utf8");
  assert.ok(!/\bpack\(|radar-state\.mjs["'] pack|writeFileSync\(join\(dir/.test(runner), "the runner writes into the radar's state");
  // The hunter never spends the radar's YouTube quota (the owner, 3.12): no file of its run names the
  // API's key, the API's host or any page of youtube.com. From gate 5 it asks the public suggestion host
  // for YouTube's own search box (no key, no quota, the host's robots.txt first): that is not the API.
  for (const p of [...walk("radar-v3/lib"), ...walk("scripts/radar-v3").filter((f) => /\/(?:run|look|eye|world|namer|sparks)\.mjs$/.test(f))]) {
    assert.ok(!/YOUTUBE_API_KEY|googleapis\.com|youtube\.com/i.test(readFileSync(p, "utf8")), `${p} could spend the radar's YouTube quota or read YouTube's pages`);
  }
  const wf = readFileSync(".github/workflows/radar-v3.yml", "utf8");
  assert.ok(!/YOUTUBE_API_KEY|SUPABASE|PAYPAL|TELEGRAM/.test(wf), "a key the hunter has no use for");
  assert.ok(!/release upload radar(?!-v3)/.test(wf) && !/radar-state\.mjs pack/.test(wf), "the workflow writes the radar's release");
  const uploads = [...wf.matchAll(/release upload radar-v3 ([^\n]+)/g)].flatMap((m) => m[1].split(/\s+/).filter((x) => x && !x.startsWith("--")));
  assert.ok(uploads.length > 0);
  // 12.12 (the owner: "כן תבנה את הדף ותמזג"): one file is kept in the clear, the early receipts, whose picks
  // enter it only from a sheet's opening day (tests/v3Receipts.test.mjs); from 24.12 also "the radar is sure", whose
  // open calls are counts until they are graded (tests/radarSure.test.mjs); every other upload stays encrypted.
  for (const f of uploads) assert.match(f, /\.enc$|^hunter-out\/(?:early|sure)-public\.json$/, `${f} would be uploaded in the clear`);
  // From main it starts only one way: after the two radars' morning runs (the owner, 3.12: "the radar does
  // everything by itself"). A push to main never starts it, and it has no clock of its own.
  assert.match(wf, /push:\n\s+branches: \["claude\/\*\*"\]/);
  assert.equal((wf.match(/branches:[^\n]*main/g) || []).length, 1, "main starts the hunter in a second way");
  assert.match(wf, /workflow_run:\n\s+workflows: \["Radar V2 \(shadow\)"\]/);
});

test("the gate reads every title: the first real run's drill by maker and model, and 'AAA original brand' watches, are refused (3.12)", () => {
  const pool = {};
  const items = {};
  const vectors = {};
  let id = 5000;
  const add = (title, vec, shop) => { const k = String(++id); pool[k] = { id: k, title, price: 18, category: "home", first: day(-3), seen: TODAY, orders: 40, shop: String(shop) }; items[k] = [[TODAY, 40]]; vectors[k] = vec; };
  add("'2026 New!' DEWALT DCD805 Brushless Compact Electric Screwdriver Impact Drill Hand Drill Power", axis(0), 1);
  add("NEW 2026 DEWALT DCD805 20V Lithium Battery Brushless Compact Electric Screwdriver Impact Drill", axis(0), 2);
  add("2026 New! DEWALT DCD805 20V Battery Cordless Brushless Compact Hammer Drill Driver", axis(0), 3);
  add("2026 New Top Quality Original Brand Watches For Mens Multifunction Chronograph Quartz WristWatch", axis(1), 4);
  add("2026 New AAA Original Brand Watches For Mens Multifunctional Chronograph Military Auto Date", axis(1), 5);
  add("2026 New Top Quality Geneve Style AAA Original Brand Watches For Mens Fashion Automatic", axis(1), 6);
  add("2026 new Anti-scald Clip Silicone Kitchen Anti Scald Plate Bowl Dish Pot Holder", axis(2), 7);
  add("2026 new Anti-scald Clip Silicone Kitchen Anti Scald Plate Bowl Dish Pot Holder Anti-hot Clip", axis(2), 8);
  add("2026 New Anti-Scald Clip Silicone Kitchen Anti Scald Plate Bowl Dish Pot Holder Anti-Hot", axis(2), 9);
  const h = hunt({ pool, items, vectors }, TODAY);
  assert.equal(h.tally.refused.brand, 2, "the drill and the watches");
  const through = [...h.candidates, ...h.controlPool];
  assert.equal(through.length, 1);
  assert.match(through[0].name, /scald|clip/);
});

test("look only until the owner says yes: nothing is sealed, nothing reaches the calendars, a trial sheet stays outside the record", async () => {
  // 8.12, the owner: "תבצע את 2 האפשרויות" — the hunter seals from then on; the look-only path below stays tested.
  assert.equal(JSON.parse(readFileSync("radar-v3/mode.json", "utf8")).seal, true, "sealing is on by the owner's yes of 8.12");
  // By itself it runs only on main, after both radars finished their morning (V2 starts when the radar
  // ends, the hunter when V2 ends), never on a clock of its own, and only to look: the sheet of such a
  // run is a practice sheet.
  const flow = readFileSync(".github/workflows/radar-v3.yml", "utf8");
  // 14.12 (the owner: "repair the hunter"; run 49227088225 ended green with no race sheet): the morning's hunt
  // still starts only after both radars ended. The two scheduled passes are recovery passes only, and the rule
  // this line guarded is kept in their first step: no pass while a radar runs or waits, none unless the reading
  // is today's and the day's result is still incomplete (scripts/radar-v3/recover.mjs, tests/v3Recovery.test.mjs).
  const crons = [...flow.matchAll(/^\s*- cron: "([^"]+)"/gm)].map((m) => m[1]);
  assert.deepEqual(crons, ["23 10 * * *", "23 14 * * *"], "the only clocks are the two recovery passes");
  const rec = flow.slice(flow.indexOf("- name: Recovery check"), flow.indexOf("- name: The open sentence model"));
  // Changed 14.12 (evening): GitHub fired neither scheduled pass, so the database may start one with the input
  // pass=recovery; that run takes the same first step (the check below), so the rule this line guards is kept.
  assert.match(rec, /if: \$\{\{ \(github\.event_name == 'schedule' \|\| inputs\.pass == 'recovery'\) \}\}/);
  assert.match(rec, /"Trend radar" or \.name == "Radar V2 \(shadow\)"\) and \.status != "completed"/, "a recovery pass never runs while a radar reads");
  assert.match(rec, /\|\| echo unreadable/, "an unreadable answer is no pass");
  for (const n of ["The hunt", "Keep (encrypted files only)"]) assert.ok(flow.slice(flow.indexOf(`- name: ${n}`)).split("- name:")[1].includes("steps.rec.outputs.skip != '1'"), n);
  assert.match(flow, /workflow_run:\n\s+workflows: \["Radar V2 \(shadow\)"\]\n\s+types: \[completed\]\n\s+branches: \[main\]/);
  assert.match(readFileSync(".github/workflows/radar-v2.yml", "utf8"), /workflow_run:\n\s+workflows: \["Trend radar"\]/, "V2 no longer follows the radar's run, so the hunter's place in the morning is gone");
  const dir = mkdtempSync(join(tmpdir(), "hunter-in-"));
  const out = mkdtempSync(join(tmpdir(), "hunter-out-"));
  const w = world();
  writeFileSync(join(dir, "fresh.json"), JSON.stringify(w.pool));
  writeFileSync(join(dir, "items.json"), JSON.stringify(w.items));
  writeFileSync(join(dir, "embeds.json"), JSON.stringify({ model: "test", vecs: Object.fromEntries(Object.entries(w.vectors).map(([k, v]) => [k, packVector(v)])) }));
  // The radar's unsold listings, read this morning: one name three stores list (the cohort book's).
  writeFileSync(join(dir, "prelaunch.json"), JSON.stringify({ days: [day(-1), TODAY], ps: { "jelly charm": { 1: day(-1), 2: day(-1), 3: TODAY } } }));
  const env = { AUTOPILOT_SECRET: "a-test-secret-of-its-own" };
  const asked = [];
  const net = async (url) => {
    asked.push(String(url));
    if (/robots\.txt$/.test(url)) return { status: 404, text: async () => "" };
    return { status: 200, text: async () => JSON.stringify(["q", []]), arrayBuffer: async () => new ArrayBuffer(8) };
  };
  const logs = [];
  const look = await run({ dir, out, env, fetchImpl: net, log: (l) => logs.push(l), mode: { seal: false, trial: [] } });
  assert.equal(look.sha, null);
  assert.ok(asked.length > 0, "the market was read");
  assert.ok(!asked.some((u) => /opentimestamps/.test(u)), "a hash went to the calendars in look-only mode");
  assert.ok(logs.some((l) => /look only/.test(l)));
  const open = (o = out) => JSON.parse(openAny(readFileSync(join(o, HUNTER_STATE)), stateKeys(env)).files["hunter.json"]);
  // The day is written down as a practice sheet: kept, graded on its day, never stamped, outside the sealed record.
  const first = open();
  assert.equal(first.sheets.length, 1);
  // The cohort book wrote the morning's unsold names once, and its log names none of them.
  assert.equal(first.cohort.sheets.length, 1);
  assert.deepEqual(first.cohort.sheets[0].rows.map((r) => r[0]), ["jelly charm"]);
  assert.ok(logs.some((l) => /^cohort book: today 1 unsold names inside the band/.test(l)));
  assert.ok(!logs.some((l) => /cohort/.test(l) && /jelly/.test(l)));
  assert.deepEqual([first.sheets[0].practice, first.sheets[0].ots, first.sheets[0].rule], [true, [], 2]);
  await run({ dir, out, env, fetchImpl: net, log: () => {}, mode: { seal: false, trial: [] } });
  assert.equal(open().sheets.length, 1, "one practice sheet a day");
  assert.equal(open().cohort.sheets.length, 1, "one cohort sheet a day");
  assert.ok(!asked.some((u) => /opentimestamps/.test(u)));
  // With the owner's yes a sheet is sealed and stamped; a day named a trial stays outside the record.
  const out2 = mkdtempSync(join(tmpdir(), "hunter-out-"));
  const sealed = await run({ dir, out: out2, env, fetchImpl: net, log: () => {}, mode: { seal: true, trial: [] } });
  assert.match(sealed.sha, /^[0-9a-f]{64}$/);
  assert.ok(asked.some((u) => /opentimestamps/.test(u)));
  await run({ dir, out: out2, env, fetchImpl: net, log: () => {}, mode: { seal: false, trial: [TODAY] } });
  const mine = open(out2);
  assert.equal(mine.sheets.length, 2, "the trial sheet and the day's practice sheet");
  assert.equal(mine.sheets[0].trial, true);
  assert.deepEqual([mine.sheets[1].practice, mine.sheets[1].trial], [true, undefined]);
  const hit = { key: "a b", role: "call", gate: GATE, grade: "HIT" };
  assert.equal(recordOf([{ trial: true, picks: [hit] }, { picks: [hit] }]).call.graded, 1);
  // The fault of 3.12: the day alone marked a sheet a trial, so the day's practice sheet was marked on
  // the next run and written again, once a run. A practice sheet is never a trial, and a day has one.
  for (let i = 0; i < 3; i++) await run({ dir, out: out2, env, fetchImpl: net, log: () => {}, mode: { seal: false, trial: [TODAY] } });
  const after = open(out2);
  assert.equal(after.sheets.length, 2, "a run wrote the day's practice sheet again");
  assert.deepEqual([after.sheets[0].trial, after.sheets[1].practice, after.sheets[1].trial], [true, true, undefined]);
});

test("the repair of 4.12: a day keeps its first practice sheet as written, the wrong trial mark comes off, the fault's copies go", () => {
  const P = (n, extra = {}) => ({ d: "2026-12-03", practice: true, text: `p${n}`, picks: [{ key: `k${n}`, role: "control" }], ...extra });
  const sealed = { d: "2026-12-03", text: "sealed", sha: "x", ots: ["a"], picks: [] };
  const state = [{ ...sealed, trial: true }, P(1, { trial: true }), P(2, { trial: true }), P(3, { trial: true }), { d: "2026-12-04", practice: true, text: "today", picks: [] }];
  const got = markTrials(state, ["2026-12-03"]);
  assert.deepEqual(got.repaired, { unmarked: 1, dropped: 2 });
  assert.deepEqual(got.sheets.map((s) => [s.d, s.text, Boolean(s.trial), Boolean(s.practice)]), [["2026-12-03", "sealed", true, false], ["2026-12-03", "p1", false, true], ["2026-12-04", "today", false, true]]);
  // Once repaired, nothing more happens; a sealed sheet of a trial day is marked, a practice sheet never.
  const again = markTrials(got.sheets, ["2026-12-03"]);
  assert.deepEqual(again.repaired, { unmarked: 0, dropped: 0 });
  assert.deepEqual(again.sheets, got.sheets);
  assert.equal(markTrials([sealed], ["2026-12-03"]).sheets[0].trial, true);
  // A copy that was already graded is never dropped.
  const graded = markTrials([P(1), P(2, { picks: [{ key: "k", role: "control", grade: "HIT" }] })], []);
  assert.deepEqual([graded.sheets.length, graded.repaired.dropped], [2, 0]);
});

test("by itself: a look-only morning writes its picks down, and fourteen days later they are graded with nobody looking", async () => {
  const dir = mkdtempSync(join(tmpdir(), "hunter-in-"));
  const out = mkdtempSync(join(tmpdir(), "hunter-out-"));
  const env = { AUTOPILOT_SECRET: "a-test-secret-of-its-own", ALIEXPRESS_APP_KEY: "k", ALIEXPRESS_APP_SECRET: "s", ALIEXPRESS_TRACKING_ID: "t" };
  const put = (w) => {
    writeFileSync(join(dir, "fresh.json"), JSON.stringify(w.pool));
    writeFileSync(join(dir, "items.json"), JSON.stringify(w.items));
    writeFileSync(join(dir, "embeds.json"), JSON.stringify({ model: "test", vecs: Object.fromEntries(Object.entries(w.vectors).map(([k, v]) => [k, packVector(v)])) }));
  };
  // The store answers every name: a dozen listings, none of the buzz words. Nothing else answers with data.
  const net = async (url, init) => {
    if (init?.method === "POST") return { ok: true, status: 200, json: async () => ({ aliexpress_affiliate_product_query_response: { resp_result: { resp_code: 200, result: { total_record_count: 12, products: { product: [] } } } } }) };
    if (/robots\.txt$/.test(url)) return { status: 404, text: async () => "" };
    return { status: 200, text: async () => JSON.stringify(["q", []]), arrayBuffer: async () => new ArrayBuffer(8) };
  };
  const w = world();
  put(w);
  const logs = [];
  await run({ dir, out, env, fetchImpl: net, log: (l) => logs.push(l), mode: { seal: false, trial: [] } });
  const open = () => JSON.parse(openAny(readFileSync(join(out, HUNTER_STATE)), stateKeys(env)).files["hunter.json"]);
  const sheet = open().sheets[0];
  assert.equal(sheet.practice, true);
  const control = sheet.picks.find((p) => p.role === "control");
  assert.ok(control, "the spice rack is inside the band, read quiet: a control");
  assert.deepEqual([control.rule, control.base, control.due], [2, { stores: 3, orders: 90 }, day(14)]);
  assert.ok(sheet.text.includes("|base=3/90"));
  // Fourteen days later the radar's own reading shows the control's listings sold twice as much.
  const later = { pool: {}, items: w.items, vectors: w.vectors };
  for (const [k, e] of Object.entries(w.pool)) later.pool[k] = { ...e, seen: day(14), orders: /spice/.test(e.title) ? e.orders * 2 : e.orders };
  put(later);
  const logs2 = [];
  const res = await run({ dir, out, env, fetchImpl: net, log: (l) => logs2.push(l), mode: { seal: false, trial: [] } });
  assert.equal(res.today, day(14));
  const graded = open().sheets[0].picks.find((p) => p.role === "control");
  assert.deepEqual([graded.grade, graded.by, graded.ordersAt, graded.gradedOn], ["HIT", "orders", 180, day(14)]);
  assert.ok(logs2.some((l) => /practice record \(kept and graded, never stamped\): .*controls 1\/1/.test(l)));
  assert.ok(![...logs, ...logs2].join("\n").includes("spice"), "a product in the log");
  // A run asked to wait for today's reading does nothing on a state that is not of today.
  const wait = { ...env, HUNTER_REQUIRE_TODAY: "1" };
  const waited = await run({ dir, out, env: wait, fetchImpl: net, log: () => {}, mode: { seal: false, trial: [] }, now: Date.parse(`${day(15)}T06:00:00Z`) });
  assert.equal(waited.skipped, true);
  const onTime = await run({ dir, out, env: wait, fetchImpl: net, log: () => {}, mode: { seal: false, trial: [] }, now: Date.parse(`${day(14)}T06:00:00Z`) });
  assert.equal(onTime.skipped, undefined);
});

test("a kind that returns every winter or summer is refused: by its words, and by the same month in earlier years", () => {
  assert.ok(isWeatherSeasonal("heated gloves for winter") && isWeatherSeasonal("women beach swimsuit") && !isWeatherSeasonal("cloud humidifier lamp"));
  const pool = {};
  const items = {};
  const vectors = {};
  [1, 2, 3].forEach((shop, i) => { const k = String(7000 + i); pool[k] = { id: k, title: "touch screen fleece gloves thermal", category: "fashion", first: day(-3), seen: TODAY, orders: 40, shop: String(shop) }; items[k] = [[TODAY, 40]]; vectors[k] = axis(0); });
  assert.equal(hunt({ pool, items, vectors }, TODAY).tally.refused.weather, 1);
  // The year-ago reading: December against each earlier full year's median month.
  const year = (y, dec, rest = 1000) => Array.from({ length: 12 }, (_, m) => [`${y}${String(m + 1).padStart(2, "0")}`, m === 11 ? dec : m === 10 || m === 0 ? rest * 1.3 : rest]);
  assert.deepEqual(seasonOf([...year(2024, 2100), ...year(2025, 1900), ["202601", 900]], TODAY), { state: "SEASONAL", years: 2, ratio: 1.9 });
  assert.equal(seasonOf([...year(2024, 1000), ...year(2025, 1050)], TODAY).state, "STEADY");
  assert.equal(seasonOf([...year(2024, 2100), ...year(2025, 1000)], TODAY).state, "STEADY", "one high December is no season");
  assert.equal(seasonOf(year(2025, 2100).slice(3), TODAY).state, "UNMEASURED", "a year with missing months says nothing");
  assert.equal(seasonOf([...year(2025, 30, 10)], TODAY).state, "UNMEASURED", "too few readers");
  assert.equal(seasonOf(year(2026, 5000), TODAY).state, "UNMEASURED", "this year never judges itself");
  assert.equal(headOf("cloud humidifier"), "humidifier");
});

test("the listing-number clock is used only when the pool's own days prove it, and dates the oldest listing that sells", () => {
  const pool = {};
  const put = (first, n, top) => { for (let i = 0; i < n; i++) { const id = `1005${String(Math.round((top - i * 1e-9) * 1e12)).padStart(12, "0")}`; pool[id] = { id, first }; } };
  for (let d = 0; d < 10; d++) put(day(-9 + d), 40, 0.0135 + d * 0.00001); // +0.00001 a day
  const clock = idClock(pool);
  assert.equal(clock.ok, true);
  assert.equal(clock.days, 10);
  assert.ok(Math.abs(clock.perDay - 0.00001) < 1e-9);
  assert.equal(ageDaysOf("1005013590000000", clock), 0, "the newest number is today's");
  assert.equal(ageDaysOf("1005009940000000", clock), 365);
  assert.equal(ageDaysOf("32991234567", clock), null, "another numbering is not read");
  // Days out of order prove nothing; few days prove nothing.
  const mixed = {};
  const putM = (first, top) => { for (let i = 0; i < 40; i++) { const id = `1005${String(Math.round((top - i * 1e-6) * 1e12)).padStart(12, "0")}`; mixed[id] = { id, first }; } };
  [0.02, 0.011, 0.019, 0.012, 0.018, 0.013, 0.017, 0.014, 0.016, 0.015].forEach((top, d) => putM(day(-9 + d), top));
  assert.equal(idClock(mixed).ok, false);
  assert.equal(ageDaysOf("1005009940000000", idClock(mixed)), null);
  assert.equal(idClock({ a: { id: "1005013500000000", first: day(-1) } }).ok, false);
  const got = oldestOf([
    { product_id: "1005013500000001", product_title: "Cloud Humidifier Lamp new", lastest_volume: 900 },
    { product_id: "1005008000000001", product_title: "cloud rain humidifier night light", lastest_volume: 120 },
    { product_id: "1005005000000001", product_title: "cloud humidifier old listing", lastest_volume: 3 },
    { product_id: "1005004000000001", product_title: "desk lamp", lastest_volume: 5000 },
  ], "cloud humidifier");
  assert.deepEqual(got, { matched: 3, oldest: { id: "1005008000000001", orders: 120 } }, "the oldest that still sells, among listings that hold the name");
});

test("the other doors may call the object by another pair of its words; a late refusal applies to calls and controls alike", () => {
  const titles = ["cloud humidifier lamp bedroom", "cloud humidifier lamp desk", "cloud humidifier lamp night"];
  const keys = keysOf(titles, "cloud humidifier");
  assert.ok(keys.includes("cloud humidifier") && keys.includes("humidifier lamp"), keys.join(", "));
  const o = { key: "cloud humidifier", keys, stores: 5, before: 5, jumped: false, grew: null };
  const idx = indexSignals({ hauls: { "humidifier lamps": { [day(-2)]: ["c1", "c2", "c3"] } } }, TODAY);
  assert.deepEqual(familiesOf(o, idx).map((f) => f.family), ["creators"]);
  assert.deepEqual(familiesOf({ ...o, keys: undefined }, idx), [], "its first name alone met nobody");
  const w = seenOutside(world());
  const h = hunt(w, TODAY);
  const quiet = (k) => ({ unknown: true, reason: "UNKNOWN", phrase: k, similar: 31, buzz: [] });
  const [lamp, rack] = [h.candidates[0], h.controlPool[0]];
  const checks = { [lamp.key]: quiet(lamp.key), [rack.key]: quiet(rack.key) };
  let p = picksOf(h, checks, TODAY, { extra: { season: { [lamp.key]: { state: "SEASONAL" } }, age: { [rack.key]: 400 } } });
  assert.deepEqual([p.calls.length, p.controls.length, p.seasonal, p.old], [0, 0, [lamp.key], [rack.key]]);
  p = picksOf(h, checks, TODAY, { extra: { season: { [lamp.key]: { state: "STEADY" } }, age: { [rack.key]: 200 } } });
  assert.deepEqual([p.calls.length, p.controls.length], [1, 1]);
});

test("a maker's label or model in capitals, and an accessory made for one brand, are refused (the second real run, 3.12)", () => {
  const drill = ["DSPIAE AT-MHD Mobius Hand Drill High Precision Spin-Lock Dual Bearing Hobby Tool for Model Assembly", "【2026 New】DSPIAE AT-MHD Mobius Hand Drill Hobby Tool with Spin-Lock Dual Bearing High Precision", "【2026 New】DSPIAE AT-MHD Mobius Hand Drill Hobby Tool with Spin-Lock Dual Bearing"];
  assert.equal(makerMarks(drill).get("DSPIAE"), 3);
  assert.equal(makerMarks(["2026 NEW Wireless CarPlay Android Auto 2IN1 Wireless Adapter Smart Mini Box", "NEW Plus Size Ultra Thin Over The Knee Lace Long Socks", "3XXXL Women's Plus Size White Lace Silk Stockings"]).size, 0, "shouted common words are no maker");
  assert.equal(makerMarks(["BEST HOT NEW DSPIAE DRILL TOOL FOR MODEL"]).size, 0, "a title shouted in capitals says nothing");
  assert.ok(isForBrand("For Tesla New Model Y 2026 RWD Standard Car Seat Cover") && isForBrand("Case for iPhone 17 Pro") && !isForBrand("Car Seat Cover Nappa Leather for women"));
  const pool = {};
  const items = {};
  const vectors = {};
  let id = 8000;
  const add = (title, vec, shop) => { const k = String(++id); pool[k] = { id: k, title, category: "x", first: day(-3), seen: TODAY, orders: 40, shop: String(shop) }; items[k] = [[TODAY, 40]]; vectors[k] = vec; };
  drill.forEach((t, i) => add(t, axis(0), i + 1));
  for (const s of [4, 5, 6]) add("YINHE SATURN S1 Table Tennis Rubber Sticky Ping Pong Rubber Sheet with Medium Dense Sponge", axis(1), s);
  // 7.12: Tesla joined the store gate's brand names (storeGate.js MORE_BRANDS), so a Tesla accessory is refused as a
  // brand; an accessory for a maker that list does not name keeps the "made for one brand" reason.
  for (const s of [7, 8, 9]) add("For Toyota Corolla 2026 Car Seat Cover Nappa Leather Anti Fouling", axis(2), s);
  const h = hunt({ pool, items, vectors }, TODAY);
  // Since 6.12 the store gate's identity check names the brand an accessory is made for (Tesla) itself,
  // so the seat cover is refused as a brand before the "for <brand>" rule is reached: refused all the same.
  assert.deepEqual([h.tally.refused.brand, h.tally.refused.for_brand, h.tally.inBand], [3, 0, 0]);
});

test("customs is a world outside the marketplace: a line that doubled, near the object's words, is a family", () => {
  const trade = { months: ["2026-09", "2026-08", "2026-07"], partners: [{ id: "CN", top: [{ code: "85437007", label: "Portable interactive electronic education devices primarily designed for children", valuePct: 132, kgPct: 52 }] }, { id: "KR", top: [{ code: "85437007", label: "Portable interactive electronic education devices primarily designed for children", valuePct: 90, kgPct: 60 }] }] };
  const tradeUk = { months: ["2026-09"], partners: [{ id: "CN", top: [{ code: "87116010", label: "Bicycles with pedal assistance, with an auxiliary electric motor", valuePct: 373, kgPct: 193 }] }] };
  const lines = customsLines({ trade, tradeUk, tradeUs: null });
  assert.deepEqual(lines.map((l) => [l.id, l.valuePct]), [["EU|85437007", 132], ["UK|87116010", 373]], "one row a market and line, its strongest partner");
  const w = world();
  const lamp = hunt(w, TODAY).near[0];
  // The lamp's words are near the first line (its own direction), far from the second.
  const vecs = { "EU|85437007": axis(0), "UK|87116010": axis(9) };
  assert.deepEqual(customsOf(lamp.centre, lines, vecs), { sim: 1, market: "EU", partner: "CN", code: "85437007", label: lines[0].label, valuePct: 132, months: trade.months });
  // Measured and shown, never counted: the real pairs read by eye on 3.12 were not reliable enough.
  assert.equal(HUNTER.customsCounts, false);
  const shown = hunt({ ...w, customs: { lines, vecs } }, TODAY);
  assert.equal(shown.candidates.length, 0);
  assert.equal(shown.near[0].customs.code, "85437007");
  assert.equal(shown.tally.customsLines, 2);
  // The rule itself, for the day a way of matching proves itself.
  const on = { ...HUNTER, customsCounts: true };
  const h = hunt({ ...w, customs: { lines, vecs } }, TODAY, { rules: on });
  assert.deepEqual(h.candidates.map((o) => o.key), [lamp.key], "sellers, buyers and customs: two worlds");
  assert.deepEqual(h.candidates[0].families.map((f) => f.family), ["factories", "buyers", "customs"]);
  // A line that only resembles it a little is no family.
  const far = hunt({ ...w, customs: { lines, vecs: { "EU|85437007": Array.from({ length: 12 }, (_, k) => (k === 0 ? 0.4 : k === 8 ? 0.9 : 0)), "UK|87116010": axis(9) } } }, TODAY, { rules: on });
  assert.equal(far.candidates.length, 0);
});

test("launches upstream: a site's own feed is read as title, link and day; each launch is kept once, for 180 days", () => {
  const xml = `<?xml version="1.0"?><rss><channel><title>Makuake</title>
    <item><title><![CDATA[雲の形の加湿器ライト &amp; アロマ]]></title><link>https://www.makuake.com/project/cloud-lamp/</link><pubDate>Thu, 03 Dec 2026 09:00:00 +0900</pubDate></item>
    <item><title>折りたたみ式ポータブル洗濯機</title><link>https://www.makuake.com/project/fold-wash/</link></item>
    <item><title>no link here</title><link>ftp://x</link></item></channel></rss>`;
  const got = parseLaunches(xml, TODAY);
  // An entity is decoded once: "&amp;lt;b&amp;gt;" is the text "&lt;b&gt;", never a tag.
  const twice = parseLaunches('<rss><item><title>Bag &amp;lt;b&amp;gt; &amp;amp; strap &amp; clip</title><link>https://www.makuake.com/project/x/</link></item></rss>', TODAY);
  assert.equal(twice[0].title, "Bag &lt;b&gt; &amp; strap & clip");
  assert.deepEqual(got, [
    { title: "雲の形の加湿器ライト & アロマ", link: "https://www.makuake.com/project/cloud-lamp/", d: "2026-12-03" },
    { title: "折りたたみ式ポータブル洗濯機", link: "https://www.makuake.com/project/fold-wash/", d: TODAY },
  ]);
  const a = mergeLaunches({}, "makuake", got, TODAY);
  assert.deepEqual([a.fresh, Object.keys(a.state.items).length, a.state.days], [2, 2, [TODAY]]);
  const b = mergeLaunches(a.state, "makuake", got, day(1));
  assert.equal(b.fresh, 0, "the same launch is never counted twice");
  assert.equal(b.state.items[got[0].link].seen, TODAY, "its first day stays");
  const later = mergeLaunches(b.state, "makuake", [], day(181));
  assert.equal(Object.keys(later.state.items).length, 0, "old launches leave");
  // The doors: a launch site and the design and gadget press whose own robots.txt left their feed open
  // (read from a runner on 3.12 and 4.12). Every one is an https site and a feed path, never a store's page.
  assert.deepEqual(LAUNCHES.doors.map((d) => d.id), ["makuake", "yankodesign", "designboom", "core77", "gadgeteer", "newatlas", "coolthings", "gizmodo-jp", "gigazine", "ifanr", "sspai", "shutupandtakemymoney", "thisiswhyimbroke", "theawesomer", "odditymall", "soranews24", "supercutekawaii", "toybook", "toyinsider", "toyworldmag",
    // 4.12, the doors of cheap fun things (probe run 47308150755).
    "iemone", "yomuno", "rocketnews24", "pouch", "hobbywatch", "buntobi", "kitan", "sota", "prtimes", "greenhead", "incrediblethings", "gadgetflow", "popinsider",
    // 🐣 Makers' own shops (5.12; tests/v3Makers.test.mjs).
    "monkeybusiness", "fred", "luckies", "doiy", "balvi", "mcphee", "funinmotion", "flyingtiger", "mustard", "tangle", "kaiko"]);
  // Open and left out after an eye over their first reading (4.12): grape's feed is lifestyle articles and
  // sale round-ups, Kawaii Kakkoii Sugoi's is anime and music news. Neither shows products.
  for (const id of ["grape", "kawaiikakkoiisugoi"]) assert.ok(!LAUNCHES.doors.some((d) => d.id === id));
  // A press wire carries every industry: its door keeps only the titles that name a cheap fun thing.
  const wire = LAUNCHES.doors.find((d) => d.id === "prtimes");
  assert.ok(wire.match.test("新作カプセルトイ「もちもちパンダ」12月発売") && !wire.match.test("第3四半期決算短信のお知らせ"));
  assert.equal(LAUNCHES.doors.filter((d) => d.match).length, 1);
  assert.deepEqual([LAUNCHES.doors[0].kind, LAUNCHES.doors[0].feed, LAUNCHES.doors[0].keepDays], ["launch", "/rss/", undefined]);
  for (const d of LAUNCHES.doors) { assert.match(d.site, /^https:\/\/[a-z0-9.-]+$/); assert.match(d.feed, /^\/[\w./-]*$/); assert.ok(!/amazon|temu|shein|aliexpress|tiktok|ebay|etsy|walmart/.test(d.site), `${d.id} is a store's own page`); }
  for (const d of LAUNCHES.doors.slice(1).filter((x) => x.kind !== "maker")) assert.deepEqual([d.kind, d.keepDays, d.perRead], ["press", 60, 30]);
  // 🐣 A maker's own shop: its products' feed, kept long (a shop lists what it sells for months).
  for (const d of LAUNCHES.doors.filter((x) => x.kind === "maker")) assert.deepEqual([d.feed, d.keepDays, d.perRead, d.trade instanceof RegExp], ["/collections/all.atom", 400, 30, true]);
  // A press door takes at most 30 entries a reading and keeps them 60 days; a launch stays 180.
  const many = Array.from({ length: 45 }, (_, k) => ({ title: `thing ${k}`, link: `https://www.yankodesign.com/p/${k}/`, d: TODAY }));
  const press = mergeLaunches({ items: { "https://www.makuake.com/project/old/": { t: "old launch", d: day(-100), seen: day(-100), door: "makuake" }, "https://www.yankodesign.com/p/old/": { t: "old story", d: day(-100), seen: day(-100), door: "yankodesign" } }, days: [day(-100)] }, "yankodesign", many, TODAY);
  assert.equal(press.fresh, 30);
  assert.ok(press.state.items["https://www.makuake.com/project/old/"], "a launch of 100 days ago left");
  assert.ok(!press.state.items["https://www.yankodesign.com/p/old/"], "a press story of 100 days ago stayed");
});

test("the reading list: a story stays in the view until it gets a name or three days pass, however many runs a morning has", () => {
  const st = { items: {
    "https://www.makuake.com/project/cloud-lamp/": { t: "雲の形の加湿器ライト", d: day(-1), seen: TODAY, door: "makuake" },
    "https://www.odditymall.com/squish/": { t: "A squishy stress cube", d: TODAY, seen: TODAY, door: "odditymall" },
    "https://www.toybook.com/named/": { t: "A named toy", d: TODAY, seen: TODAY, door: "toybook" },
    "https://www.gadgeteer.com/two-days/": { t: "Two days ago", d: day(-2), seen: day(-2), door: "gadgeteer" },
    "https://www.core77.com/old/": { t: "Four days ago", d: day(-4), seen: day(-4), door: "core77" },
  }, days: [TODAY] };
  const names = { "https://www.toybook.com/named/": "magnetic fidget toy" };
  const list = unnamedLaunches(st, names, TODAY);
  assert.deepEqual(list.map((x) => x.link), ["https://www.odditymall.com/squish/", "https://www.makuake.com/project/cloud-lamp/", "https://www.gadgeteer.com/two-days/"], "newest first; the named one and the old one are out");
  assert.deepEqual(list[0], { door: "odditymall", title: "A squishy stress cube", link: "https://www.odditymall.com/squish/", d: TODAY, seen: TODAY });
  // A second run on the same morning reads the same feeds: nothing is "new" any more, and the list still holds them.
  const again = mergeLaunches(st, "odditymall", [{ title: "A squishy stress cube", link: "https://www.odditymall.com/squish/", d: TODAY }], TODAY);
  assert.equal(again.fresh, 0);
  assert.equal(unnamedLaunches(again.state, names, TODAY).length, 3);
  assert.equal(unnamedLaunches(st, names, TODAY, { max: 2 }).length, 2);
  assert.deepEqual(unnamedLaunches({}, {}, TODAY), []);
  // The list is for the encrypted view only: the run puts it there and the public log never prints a title.
  const runSrc = readFileSync(new URL("../scripts/radar-v3/run.mjs", import.meta.url), "utf8");
  assert.match(runSrc, /unnamed: unnamedLaunches\(st, names, today\)/);
  assert.match(runSrc, /fresh: launches\.fresh\.slice\(0, 40\), unnamed: launches\.unnamed, checked:/);
  const lines = publicLines({ launches: { doors: [{ id: "odditymall", state: "OK", entries: 1, fresh: 1 }], kept: 5, days: 1, fresh: [], unnamed: list } }).join("\n");
  assert.match(lines, /launches upstream \(collected, not counted\): odditymall OK/);
  assert.doesNotMatch(lines, /squishy|加湿器|Two days ago/);
});

test("a launch on the marketplace: its replicas are the listings that hold its whole name; EARLY only inside the band and quiet", () => {
  const products = [
    { product_title: "Automatic Toilet Air Freshener Touchless", shop_id: "1101", lastest_volume: 40, target_sale_price: "31.50" },
    { product_title: "toilet freshener automatic spray", shop_id: "1102", lastest_volume: 30, target_sale_price: "28.00" },
    { product_title: "Automatic toilet freshener gel", shop_id: "1102", lastest_volume: 5, target_sale_price: "12.90" },
    { product_title: "toilet brush automatic", shop_id: "1103", lastest_volume: 900, target_sale_price: "9.00" },
    { product_title: "AUTOMATIC TOILET FRESHENER for home", shop_id: "1104", lastest_volume: 10, sale_price: "45" },
  ];
  assert.deepEqual(replicasOf(products, "automatic toilet freshener"), { listings: 4, stores: 3, orders: 85, price: 28 });
  const m = (o) => ({ name: "automatic toilet freshener", price: 28, similar: 60, listings: 4, stores: 3, orders: 85, quiet: "QUIET", ...o });
  // 🍬 The impulse gate on a launch: the two of 3.12 (a power bank, a keyboard with a screen) are tech
  // by their own names; a dear thing and a thing whose price was not read are never early either.
  assert.equal(launchVerdict(m({ name: "semi solid power bank", price: 60 })), "NOT_IMPULSE");
  assert.equal(launchVerdict(m({ name: "ergonomic keyboard screen", price: 60 })), "NOT_IMPULSE");
  assert.equal(launchVerdict(m({ price: 76 })), "NOT_IMPULSE");
  assert.equal(launchVerdict(m({ price: null })), "NOT_IMPULSE");
  assert.equal(launchVerdict(m({ price: undefined })), "NOT_IMPULSE");
  assert.equal(launchVerdict(m({})), "EARLY");
  assert.equal(launchVerdict(m({ quiet: "KNOWN" })), "KNOWN");
  assert.equal(launchVerdict(m({ quiet: "UNMEASURED" })), "UNREAD");
  assert.equal(launchVerdict(m({ listings: 0, stores: 0, orders: 0 })), "NOT_ON_THE_MARKET");
  assert.equal(launchVerdict(m({ stores: 2 })), "FEW_STORES");
  assert.equal(launchVerdict(m({ stores: 41 })), "MANY_STORES");
  assert.equal(launchVerdict(m({ orders: 49 })), "FEW_ORDERS");
  assert.equal(launchVerdict(m({ orders: 801 })), "MANY_ORDERS");
  assert.equal(launchVerdict(null), "UNREAD");
  const names = JSON.parse(readFileSync("radar-v3/launch-names.json", "utf8")).names;
  // A name is written only for a story one of the hunter's own doors brought (until 4.12 that was Makuake alone;
  // the press doors' stories are named by their own links, exactly as the door's feed gave them).
  const hostOf = (u) => new URL(u).hostname.replace(/^www\./, "");
  const doorHosts = new Set(LAUNCHES.doors.map((d) => hostOf(d.site)));
  for (const [link, name] of Object.entries(names)) {
    assert.match(link, /^https:\/\/[a-z0-9.-]+\/\S+$/);
    assert.ok(doorHosts.has(hostOf(link)), `${hostOf(link)} is one of the hunter's doors`);
    if (hostOf(link) === "makuake.com") assert.match(link, /^https:\/\/www\.makuake\.com\/project\/[a-z0-9_-]+\/$/);
    assert.match(name, /^[a-z]+( [a-z]+){1,3}$/, `"${name}": two to four plain words`);
  }
});

// 🥚 The owner, 4.12, over a pick three stores already sold: "we need it long before the stores, otherwise
// what is it worth". A story named from an outside door that the marketplace does not sell yet is written
// down that day; its grade is the day the stores arrive. The numbers are the real readings of 4.12.
test("before the first store: written while under three stores hold the name, graded the day they arrive", () => {
  const read = (over) => ({ d: TODAY, name: "opera mask sliding puzzle", similar: 0, listings: 0, stores: 0, orders: 0, price: null, quiet: "QUIET", pages: 1, ...over });
  assert.equal(aheadVerdict(read()), "AHEAD", "the store's search returns nothing for the name");
  assert.equal(aheadVerdict(read({ similar: 63, pages: 1 })), "INCOMPLETE", "63 matched and one page of 50 was read: under three is no count yet");
  assert.equal(aheadVerdict(read({ similar: 63, pages: 2 })), "AHEAD", "the whole answer was read");
  assert.equal(aheadVerdict(read({ similar: 892, pages: 3, listings: 2, stores: 2, orders: 47, price: 11.99 })), "INCOMPLETE", "a name the store matches 892 times is never counted from 150");
  assert.equal(aheadVerdict(read({ similar: 6, listings: 3, stores: 3, orders: 127, price: 11.19 })), "IN_STORES", "three stores already sell it: the pen of 4.12");
  assert.equal(aheadVerdict(read({ similar: 20, listings: 1, stores: 1, orders: 900, price: 20 })), "SELLING");
  assert.equal(aheadVerdict(read({ quiet: "KNOWN" })), "KNOWN");
  assert.equal(aheadVerdict(read({ quiet: "UNMEASURED" })), "UNREAD");
  assert.equal(aheadVerdict(read({ stores: null })), "UNREAD");
  assert.equal(aheadVerdict(read({ name: "semi solid power bank" })), "NOT_IMPULSE", "the kind decides when nothing is listed");
  assert.equal(aheadVerdict(read({ similar: 4, listings: 2, stores: 2, orders: 5, price: 180 })), "NOT_IMPULSE", "a listed price over the line");
  assert.equal(aheadVerdict(read({ similar: 4, listings: 2, stores: 2, orders: 5, price: 19 })), "AHEAD");
  assert.deepEqual([AHEAD.days, AHEAD.recheckDays, AHEAD.pages, AHEAD.pageSize], [30, 3, 3, 50]);

  const link = "https://www.yankodesign.com/2026/12/03/opera-masks/";
  const rows = [
    { link, door: "yankodesign", name: "opera mask sliding puzzle", a: read(), ahead: "AHEAD" },
    { link: "https://odditymall.com/x/", door: "odditymall", name: "wooden dragon automaton", a: read({ name: "wooden dragon automaton", similar: 63 }), ahead: "INCOMPLETE" },
    { link: "https://odditymall.com/y/", door: "odditymall", name: "old reading", a: read({ d: day(-2) }), ahead: "AHEAD" },
  ];
  const picks = aheadPicks(rows, [], TODAY);
  assert.equal(picks.length, 1, "only a name read today and ahead of the stores");
  const p = picks[0];
  assert.deepEqual([p.key, p.role, p.at, p.due, p.base, p.families, p.gate, p.link, p.door], ["opera mask sliding puzzle", "ahead", TODAY, day(30), { stores: 0, orders: 0 }, ["launch"], GATE, link, "yankodesign"]);
  assert.match(sheetText(TODAY, [p]), /\nopera mask sliding puzzle\|ahead\|.*\|base=0\/0\|hit=3stores-to-75ils-by-due$/, "the line names its own rule");
  assert.equal(aheadPicks(rows, [{ d: TODAY, practice: true, picks: [p] }], TODAY).length, 0, "one claim a story, ever");
  assert.equal(launchPicks([{ link, name: p.key, door: "yankodesign", verdict: "EARLY", m: read({ similar: 9, listings: 4, stores: 4, orders: 120, price: 20 }) }], [{ d: TODAY, practice: true, picks: [p] }], TODAY).length, 0, "and never a second claim once the stores came");

  // The grade: the first day three stores hold the name at an impulse price, with the lead in days.
  assert.equal(gradeAhead(p, { stores: 0, listings: 0, orders: 0, price: null }, TODAY), p, "never on its own day");
  assert.equal(gradeAhead(p, { stores: 2, listings: 2, orders: 9, price: 18 }, day(6)), p, "two stores: still open");
  const hit = gradeAhead(p, { stores: 4, listings: 5, orders: 60, price: 23.5 }, day(9));
  assert.deepEqual([hit.grade, hit.by, hit.storesAt, hit.ordersAt, hit.priceAt, hit.lead, hit.gradedOn], ["HIT", "stores", 4, 60, 23.5, 9, day(9)]);
  assert.equal(gradeAhead(hit, { stores: 0 }, day(30)), hit, "a grade is never edited");
  const dear = gradeAhead(p, { stores: 5, listings: 5, orders: 10, price: 240 }, day(12));
  assert.deepEqual([dear.grade, dear.by, dear.priceAt], ["MISS", "price", 240], "the stores came, and it is no impulse buy");
  assert.equal(gradeAhead(p, { stores: 3, listings: 3, orders: 2, price: null }, day(12)), p, "an unread price never passes; it waits");
  assert.deepEqual((({ grade, storesAt, gradedOn }) => [grade, storesAt, gradedOn])(gradeAhead(p, { stores: 1, listings: 1, orders: 0, price: 9 }, day(30))), ["MISS", 1, day(30)]);
  assert.equal(gradeAhead(p, null, day(31)), p, "unread on its day: it waits three days");
  assert.equal(gradeAhead(p, null, day(34)).grade, "UNREAD");
  assert.equal(gradeAhead({ ...p, role: "launch" }, { stores: 9, price: 10 }, day(9)).grade, undefined, "only an ahead pick is graded this way");

  // The record: its own side, no edge (no control stands beside it yet), the median lead of its hits.
  const miss = gradeAhead({ ...p, key: "b" }, { stores: 0, listings: 0, orders: 0, price: null }, day(30));
  const rec = recordOf([{ d: TODAY, practice: true, picks: [hit, miss, { ...p, key: "c" }, { ...hit, key: "d", lead: 21 }] }], { practice: true });
  assert.deepEqual([rec.ahead.picks, rec.ahead.graded, rec.ahead.hits, rec.ahead.open, rec.ahead.rate, rec.ahead.leadDays], [4, 3, 2, 1, 66.7, 9]);
  assert.equal(recordOf([], { practice: true }).ahead.leadDays, null);
  const lines = publicLines({ practiceRecord: rec, launches: { doors: [], kept: 0, days: 0, verdicts: {}, named: 3, measured: 3, ahead: { AHEAD: 1, INCOMPLETE: 1, IN_STORES: 1 } } }).join("\n");
  assert.match(lines, /before the first store, by their names alone \(the store's whole answer for the name, under 3 stores, quiet, an impulse kind; shown, a pick also needs the picture's word\): AHEAD 1 · INCOMPLETE 1 · IN_STORES 1/);
  assert.match(lines, /practice record .*before the first store 2\/3 \(1 open, median lead 9 days\)/);
  assert.doesNotMatch(lines, /opera|puzzle|dragon/);
});

// Gate 4 (the owner, 4.12: "the match to the marketplace was made by the name alone, never by the picture,
// so the 3 stores and 127 orders may be another pen altogether"): a story's pick needs two keys, its name
// AND its picture. Until 4.12 this test walked a pick written by the name alone to its grade; that walk now
// lives in tests/v3Eye.test.mjs, by name and picture. Here: by its name alone a story is shown and counted,
// and is never written down as a pick.
test("by its name alone a story is shown and never a pick: without the picture's word nothing is written before the first store", async () => {
  const dir = mkdtempSync(join(tmpdir(), "hunter-in-"));
  const out = mkdtempSync(join(tmpdir(), "hunter-out-"));
  const env = { AUTOPILOT_SECRET: "a-test-secret-of-its-own", ALIEXPRESS_APP_KEY: "k", ALIEXPRESS_APP_SECRET: "s", ALIEXPRESS_TRACKING_ID: "t" };
  const w = world();
  writeFileSync(join(dir, "fresh.json"), JSON.stringify(w.pool));
  writeFileSync(join(dir, "items.json"), JSON.stringify(w.items));
  writeFileSync(join(dir, "embeds.json"), JSON.stringify({ model: "test", vecs: Object.fromEntries(Object.entries(w.vectors).map(([k, v]) => [k, packVector(v)])) }));
  const names = JSON.parse(readFileSync("radar-v3/launch-names.json", "utf8")).names;
  const [storyLink, storyName] = Object.entries(names).find(([l]) => /yankodesign/.test(l));
  const feed = `<rss><channel><item><title>A story</title><link>${storyLink.replace(/&/g, "&amp;")}</link></item></channel></rss>`;
  const net = async (url, init) => {
    if (init?.method === "POST") {
      const body = String(init.body || "");
      const mine = body.includes(encodeURIComponent(storyName).replace(/%20/g, "+")) || body.includes(encodeURIComponent(storyName));
      return { ok: true, status: 200, json: async () => ({ aliexpress_affiliate_product_query_response: { resp_result: mine ? { resp_code: 405 } : { resp_code: 200, result: { total_record_count: 12, products: { product: [] } } } } }) };
    }
    if (/robots\.txt$/.test(url)) return { status: 404, text: async () => "" };
    if (/yankodesign\.com\/feed/.test(url)) return { status: 200, text: async () => feed };
    return { status: 200, text: async () => JSON.stringify(["q", []]), arrayBuffer: async () => new ArrayBuffer(8) };
  };
  const logs = [];
  // No picture model on the runner that day (`eye: null`).
  await run({ dir, out, env, fetchImpl: net, log: (l) => logs.push(l), mode: { seal: false, trial: [] }, eye: null });
  const mine = JSON.parse(openAny(readFileSync(join(out, HUNTER_STATE)), stateKeys(env)).files["hunter.json"]);
  assert.equal(mine.sheets[0].picks.filter((p) => p.role === "ahead" || p.role === "launch").length, 0, "a story was written down by its name alone");
  // By its name the store returns nothing for it: counted and shown as such, and said to be the name's word only.
  assert.ok(logs.some((l) => /before the first store, by their names alone \(.*a pick also needs the picture's word\): .*AHEAD 1/.test(l)));
  assert.ok(logs.some((l) => /the picture model is not on this runner/.test(l)));
  assert.ok(!logs.join("\n").includes(storyName), "a product in the log");
});

test("the owner's eye test is counted as she marks it, and no product is named in the marks file", () => {
  assert.deepEqual(eyesTally([{ mark: "wow" }, { mark: "wow" }, { mark: "known" }, { mark: "junk" }, { mark: "other" }]), { wow: 2, known: 1, junk: 1, all: 4, wowPct: 50, goalPct: 70 });
  assert.equal(eyesTally([]).wowPct, null);
  const file = JSON.parse(readFileSync("radar-v3/eyes.json", "utf8"));
  for (const m of file.marks) { assert.match(m.k, /^[0-9a-f]{64}$/); assert.ok(["wow", "known", "junk"].includes(m.mark)); assert.match(m.d, /^\d{4}-\d{2}-\d{2}$/); }
  assert.ok(existsSync("radar-v3/README.md"));
});
