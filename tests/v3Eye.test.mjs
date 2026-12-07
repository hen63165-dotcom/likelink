// 👁️ The hunter's eye and its own naming (radar-v3/lib/eye.js, naming.js; scripts/radar-v3/look.mjs).
// The owner, 4.12: "the match to the marketplace was made by the name alone, never by the picture… there
// is no mechanism that looks at a product and says there is a twist here… an automatic hunter".
// These tests pin what decides: the same object is the picture's word, never the name's; the wow gate is
// believed only on a day it tells known hits from plain goods; a title gives a name only when it is one
// product; a question that brings back nothing alike is unclear, never absent; and nothing of a picture
// leaves the encrypted view.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { EYE, WOW_KNOWN, WOW_LABELS, aucOf, nearness, sameObject, unitVec, wowOf, wowSelfCheck } from "../radar-v3/lib/eye.js";
import { cleanTitle, contentWords, kindVocab, pictureKinds, pictureWords, questionsOf, titleQueries, withoutTradeNames } from "../radar-v3/lib/naming.js";
import { GATE, imageOf, isWeatherSeasonal, parseLaunches, pictureBase, pictureRow, pictureVerdict, sheetText, STORY, storyRefusal, storyVerdict, titlePriceIls } from "../radar-v3/lib/hunter.js";
import { controlPass, lookPass, packVec, readingsOf, storyPass, unpackVec } from "../scripts/radar-v3/look.mjs";
import { isStorePhoto, ogImage, storeThumb } from "../scripts/radar-v3/eye.mjs";
import { HUNTER_STATE, cleanForeign, run } from "../scripts/radar-v3/run.mjs";
import { openAny, stateKeys } from "../scripts/catalog/radar-state.mjs";
import { phrasesOf } from "../src/lib/growth/radarDiscovery.js";
import { keyOf, namesAThing } from "../src/lib/growth/beforeNoise.js";

const TODAY = "2026-12-04";
const DIMS = 16;
const axis = (k, also = null, w = 0) => unitVec(Array.from({ length: DIMS }, (_, i) => (i === k ? 1 : i === also ? w : 0)));

test("the same object is decided by the picture: three counts, each with its stores, orders and price", () => {
  const story = [axis(0)];
  // cos(axis(0), axis(0, k, w)) = 1 / sqrt(1 + w²): 0.1 → 0.995 · 0.87 → 0.754 · 0.95 → 0.725 · 1.2 → 0.640
  const rows = [
    { id: "1", shop: "1001", orders: 60, price: 20, named: true, vs: [axis(0, 1, 0.1)] }, // the same thing, another angle
    { id: "2", shop: "1002", orders: 40, price: 30, named: true, vs: [axis(0, 2, 0.2)] },
    { id: "3", shop: "1002", orders: 10, price: 25, named: false, vs: [axis(0)] }, // the same store again, under other words
    { id: "4", shop: "1003", orders: 900, price: 12, named: false, vs: [axis(0, 3, 0.87)] }, // may be it: against "absent", never for "sold"
    { id: "5", shop: "1004", orders: 30, price: 15, named: true, vs: [axis(0, 4, 0.95)] }, // holds the name, and its photo confirms it
    { id: "6", shop: "1005", orders: 5000, price: 9, named: true, vs: [axis(5)] }, // another thing under the same words
    { id: "7", shop: "1006", orders: 70, price: 22, named: true, vs: null }, // its photo could not be read
    { id: "8", shop: "1007", orders: 3, price: 8, named: false, vs: [axis(5), axis(0, 6, 0.3)] }, // its second photo shows it
  ];
  const s = sameObject(story, rows);
  assert.deepEqual([s.state, s.read, s.unread], ["READ", 7, 1]);
  assert.deepEqual([s.listings, s.stores, s.orders, s.price], [4, 3, 113, 20], "surely the same object");
  assert.deepEqual([s.maybeListings, s.maybeStores, s.maybeOrders], [5, 4, 1013], "may be the same object");
  assert.deepEqual(s.named, { listings: 3, stores: 3, orders: 130, price: 20 }, "holds the name and the photo confirms it");
  assert.deepEqual([s.kin, s.best, s.top[0].id], [6, 1, "3"]);
  assert.ok(nearness(story, rows[3].vs) >= EYE.near && nearness(story, rows[3].vs) < EYE.same);
  assert.ok(nearness(story, rows[4].vs) >= EYE.confirm && nearness(story, rows[4].vs) < EYE.near);
  // A picture's readings (whole, centre) against a photo's: the best pair decides.
  assert.equal(Math.round(nearness([axis(5), axis(0)], [axis(7), axis(0, 1, 0.1)]) * 1000), 995);
  // The pen of 4.12: three stores held the name; whether they sell the same pen is the picture's word.
  const otherPen = sameObject([axis(7)], rows);
  assert.deepEqual([otherPen.listings, otherPen.stores, otherPen.maybeStores, otherPen.named.stores], [0, 0, 0, 0], "the name's stores are not the object's stores");
  assert.equal(sameObject([], rows).state, "NO_PICTURE");
  assert.equal(sameObject(story, [{ id: "9", shop: "1", orders: 1, price: 1, vs: null }]).state, "UNREAD");
  // A store id is counted only when it is one.
  assert.equal(sameObject(story, [{ id: "1", shop: "", orders: 5, price: 5, vs: [axis(0)] }, { id: "2", shop: "undefined", orders: 5, price: 5, vs: [axis(0)] }]).stores, 0);
});

test("the eye's four lines are the ones measured on 216 real pairs marked by eye (4.12), and its budget", () => {
  // The model and the lines were chosen by a reading (README, "the calibration of the eye"): CLIP ViT-B/16,
  // each picture whole and by its centre, a listing also by its second photo. Same-object pairs reach
  // `same` in 89% and `near` in 96%; different pairs reach `same` in 2.7%, `near` in 5.3%, `confirm` in 14%.
  // A change to any of these is a rule change: it is said in the README with its own measurement.
  assert.equal(EYE.model, "Xenova/clip-vit-base-patch16");
  assert.deepEqual([EYE.same, EYE.near, EYE.confirm, EYE.kin, EYE.second, EYE.crop], [0.77, 0.74, 0.7, 0.62, 0.55, 0.7]);
  assert.ok(EYE.second < EYE.kin && EYE.kin < EYE.confirm && EYE.confirm < EYE.near && EYE.near < EYE.same);
  assert.ok(EYE.stories <= 20 && EYE.perRun <= 2000 && EYE.budgetMs <= 600_000);
  assert.equal(WOW_LABELS.filter((l) => l.kind === "wow").length, WOW_LABELS.filter((l) => l.kind === "plain").length, "the two families are of one size");
  for (const l of WOW_LABELS) assert.ok(!/\b(tiktok|viral|trend|hit|best)\b/i.test(l.text), "a description says what a thing is, never that it will sell");
  assert.equal(new Set([...WOW_KNOWN.hits, ...WOW_KNOWN.plain]).size, 40);
  // The owner's own examples of a basic product (3.12): a scarf, socks, an ordinary clip, a laptop.
  for (const w of ["scarf", "socks", "clip", "laptop"]) assert.ok(WOW_KNOWN.plain.some((n) => n.includes(w)), w);
});

test("two keys: a story's pick needs its name AND its picture (the owner, 4.12: 'the 3 stores and 127 orders may be another pen altogether')", () => {
  const early = { d: TODAY, name: "squishy stress cube", similar: 40, listings: 6, stores: 5, orders: 127, price: 20, quiet: "QUIET", pages: 1 };
  const read = (over = {}) => ({ state: "READ", asked: 3, read: 40, unread: 0, listings: 0, stores: 0, orders: 0, price: null, maybeListings: 0, maybeStores: 0, maybeOrders: 0, named: { listings: 0, stores: 0, orders: 0, price: null }, kin: 9, best: 0.6, ...over });
  // By its name: five stores, 127 orders, quiet. The listings that hold the name show another thing.
  assert.equal(pictureVerdict(early, early, read()), "NAME_ONLY");
  assert.equal(pictureVerdict(early, early, read({ named: { listings: 4, stores: 3, orders: 110, price: 20 } })), "EARLY");
  assert.equal(pictureVerdict(early, early, read({ named: { listings: 4, stores: 3, orders: 20, price: 20 } })), "FEW_ORDERS");
  assert.equal(pictureVerdict(early, early, read({ named: { listings: 4, stores: 3, orders: 110, price: 120 } })), "NOT_IMPULSE", "an impulse price, by the listings that show it");
  assert.equal(pictureVerdict(early, early, { ...read(), state: "UNREAD" }), "UNREAD");
  assert.equal(pictureVerdict(early, early, { state: "NO_PICTURE" }), "NO_PICTURE");
  assert.equal(pictureVerdict({ ...early, quiet: "KNOWN" }, early, read()), "KNOWN");
  // Before the first store: the name's whole answer holds under three stores AND nothing the store answered looks like it.
  const none = { d: TODAY, name: "squishy stress cube", similar: 0, listings: 0, stores: 0, orders: 0, price: null, quiet: "QUIET", pages: 1 };
  assert.equal(pictureVerdict(none, none, read()), "AHEAD");
  assert.equal(pictureVerdict(none, none, read({ maybeListings: 4, maybeStores: 3, maybeOrders: 90 })), "LOOKS_SOLD", "sold under other words");
  assert.equal(pictureVerdict(none, none, read({ maybeListings: 1, maybeStores: 1, maybeOrders: 900 })), "LOOKS_SELLING");
  assert.equal(pictureVerdict(none, none, read({ read: 20, unread: 10 })), "UNREAD", "'nothing looks like it' is a count only when the photos were read");
  assert.equal(pictureVerdict(none, none, { ...read({ asked: 1 }), state: "UNREAD" }), "UNREAD", "an empty answer for one name proves nothing");
  assert.equal(pictureVerdict(none, none, { ...read({ asked: 3 }), state: "UNREAD" }), "UNCLEAR");
  // A story the hunter asked about by itself: "not sold yet" also needs a product's own name (never a
  // kind alone, never words made from a translation) and a store that understood the question.
  // (5.12: the things of its kind must be in the store's own answer for the NAME, `kinOwn`.)
  const ok = read({ kin: 6, kinOwn: 4 });
  assert.equal(storyVerdict(none, none, ok, { named: "picture-words" }), "AHEAD");
  assert.equal(storyVerdict(none, none, ok, { named: "title" }), "AHEAD");
  assert.equal(storyVerdict(none, none, ok, { named: "kind" }), "UNCLEAR");
  assert.equal(storyVerdict(none, none, ok, { named: "picture-words", translated: true }), "UNCLEAR", "4.12: 'going use product' for a plush wrist rest");
  assert.equal(storyVerdict(none, none, read({ kin: 1 }), { named: "picture-words" }), "UNCLEAR", "4.12: 'hottest holiday toys', and nothing of any kind came back");
  // 5.12, a dry run's false "not sold yet": a review's headline gave the name "expert toys mark"; the store
  // answered NOTHING for it, and four toys it answered for a kind ("stacking game") made it look understood.
  assert.equal(storyVerdict(none, none, read({ kin: 4, kinOwn: 0 }), { named: "picture-words" }), "UNCLEAR", "the name's own answer held nothing of its kind");
  assert.equal(storyVerdict(none, none, read({ kin: 6 }), { named: "title" }), "UNCLEAR", "a reading kept before 5.12 has no kinOwn: unclear until taken again");
  // A name the open instruction model made from the product's own name may stand, on the store's own answer only.
  assert.equal(storyVerdict(none, none, ok, { named: "model", translated: true }), "AHEAD");
  assert.equal(storyVerdict(none, none, read({ kin: 6, kinOwn: 2 }), { named: "model", translated: true }), "UNCLEAR");
  assert.equal(STORY.kinMin, 3);
  // A name a person wrote is a question a person vouches for.
  assert.equal(storyVerdict(none, none, read({ kin: 0 }), { named: "hand", hand: true, translated: true }), "AHEAD");
  // Found sold is found sold, whoever made the question.
  assert.equal(storyVerdict(early, early, read({ named: { listings: 4, stores: 3, orders: 110, price: 20 } }), { named: "picture-words", translated: true }), "EARLY");
  assert.equal(storyVerdict(early, early, read({ named: { listings: 4, stores: 3, orders: 110, price: 20 } }), { named: "kind" }), "UNCLEAR");
  assert.equal(storyVerdict(none, none, read({ maybeListings: 4, maybeStores: 3, maybeOrders: 90 }), { named: "kind" }), "LOOKS_SOLD");
  // The pick says how it was made, on its sheet line too, and carries what its grade will read again.
  const row = pictureRow("squishy stress cube", early, read({ named: { listings: 4, stores: 3, orders: 110, price: 20 } }), "launch", TODAY, { link: "https://x.example/a", door: "odditymall", v: { v: "AA==" }, queries: ["squishy stress cube", "stress cube"] });
  assert.deepEqual([row.via, row.base, row.stores, row.orders, row.gate, row.queries.length], ["picture", { stores: 3, orders: 110 }, 3, 110, GATE, 2]);
  assert.ok(sheetText(TODAY, [row]).includes("|via=name+picture"));
  // The base is the name and the picture together, or the picture alone when that shows more stores.
  assert.deepEqual(pictureBase(read({ listings: 5, stores: 4, orders: 300, price: 18, named: { listings: 2, stores: 2, orders: 60, price: 20 } })), { stores: 4, orders: 300, price: 18, listings: 5 });
});

test("the press, before anything is asked: a famous name, a holiday, a rude gag, food and tech are never the hunter's find", () => {
  for (const [t, why] of [["Pikachu squishy toy", "brand"], ["ハローキティのスクイーズ", "brand"], ["Dumpling Squishy x Sanrio", "brand"], ["Christmas tree squishy", "seasonal"], ["Fart putty in a can", "unlisted"], ["おせち風のスクイーズ", "not_a_thing"], ["Wireless earbuds with noise cancelling", "not_impulse"]]) assert.equal(storyRefusal(t), why, t);
  for (const t of ["Squishy dumpling stress toy", "A tiny frog soap dish", "雲の形のスクイーズ", "Watch This Squishy Cat Bounce", "Squishy dumpling toy for $5", "ぬいぐるみのリストレスト 1,980円"]) assert.equal(storyRefusal(t), null, t);
  // What 4.12's first real reading let through: tech and gear, a trade paper's news, a morning digest,
  // and a title that names its own price over the impulse line. (Since 6.12 the watch reads as a brand first: "Noise ALT" is its maker and model.)
  for (const [t, why] of [["This $299 key button could be the most interesting AI hardware next year", "not_impulse"], ["Otacle 2 Mini Pry Bar + Bottle Opener", "not_impulse"], ["Noise ALT Watch 1 Lets You Scroll", "brand"], ["ミニサーマルプリンタ 12,800円", "not_impulse"], ["早报｜防范量子计算破解密码", "not_a_thing"], ["Smyths Toys records €2.75b in revenue", "not_a_thing"], ["Hot Toys for $25 or Less on Great Day Live", "not_a_thing"]]) assert.equal(storyRefusal(t), why, t);
  // …and what the second reading let through: a robot, a retailer's notice, a TV segment about many toys, a list in words.
  // (Since 6.12 a station's call letters, "KTLA", read as a name in capitals first.)
  for (const [t, why] of [["This Cable Robot Moves a Gripper Around Your Room From Above", "not_impulse"], ["Conquer Last-Minute Holiday Shopping with Walmart’s Express Delivery", "seasonal"], ["The Hottest Holiday Toys on CBS 4 Miami", "seasonal"], ["The Hottest Toys of the Year on KTLA Los Angeles", "brand"], ["The Hottest Toys of the Year", "not_a_thing"]]) assert.equal(storyRefusal(t), why, t);
  assert.equal(titleQueries("Everyone Wins or Loses Together in These Four Cooperative Board Games").why, "not_one_product");
  assert.deepEqual([titlePriceIls("a toy for $5"), titlePriceIls("299 美元"), titlePriceIls("1,980円"), titlePriceIls("no price here")], [19, 1106, 48, null]);
  // "Plush" is a winter thing only with what it lines or covers; a plush toy is one of the impulse kinds
  // everyone knows (until gate 4 the bare word refused every plush toy as a winter kind).
  for (const t of ["capybara plush keychain", "Plush wrist rest like a stuffed snake cat", "plush toy"]) assert.equal(isWeatherSeasonal(t), false, t);
  for (const t of ["plush slippers for women", "plush lined boots", "warm plush blanket", "knitted winter scarf"]) assert.equal(isWeatherSeasonal(t), true, t);
});

test("the wow gate: the share on the impulse family, and a gate that is believed only when it tells known hits from plain goods", () => {
  const labels = [{ id: "w0", kind: "wow", text: "a squishy toy", v: axis(0) }, { id: "w1", kind: "wow", text: "a fidget toy", v: axis(1) }, { id: "p0", kind: "plain", text: "a garment", v: axis(2) }, { id: "p1", kind: "plain", text: "a device", v: axis(3) }];
  const toy = wowOf(axis(0, 2, 0.1), labels);
  const shirt = wowOf(axis(2, 0, 0.1), labels);
  assert.ok(toy.pass && toy.share > 0.9 && toy.wow.text === "a squishy toy");
  assert.ok(!shirt.pass && shirt.share < 0.1 && shirt.plain.text === "a garment");
  assert.equal(wowOf(axis(0), []).state, "UNSEEN");
  assert.equal(wowOf(axis(0), labels.filter((l) => l.kind === "wow")).pass, false, "one family alone decides nothing");
  assert.equal(aucOf([0.9, 0.8], [0.1, 0.2]), 1);
  assert.equal(aucOf([0.1], [0.9]), 0);
  // The self-check: every known hit near the impulse family and every plain thing near the other → trusted.
  const vecs = {};
  WOW_KNOWN.hits.forEach((n, k) => { vecs[n] = axis(k % 2, 2, 0.05); });
  WOW_KNOWN.plain.forEach((n, k) => { vecs[n] = axis(2 + (k % 2), 0, 0.05); });
  const good = wowSelfCheck(vecs, labels);
  assert.deepEqual([good.trusted, good.auc, good.hitsPassed, good.plainLeaked], [true, 1, 20, 0]);
  // A gate that calls plain goods wow is not believed that day.
  const blind = {};
  for (const n of [...WOW_KNOWN.hits, ...WOW_KNOWN.plain]) blind[n] = axis(0);
  assert.equal(wowSelfCheck(blind, labels).trusted, false);
  assert.equal(wowSelfCheck({}, labels).trusted, false, "an unread list proves nothing");
});

test("a feed entry keeps the picture its own feed carries, and nothing else passes for one", () => {
  assert.equal(imageOf('<item><media:content url="https://cdn.x.com/a.jpg?w=600&amp;h=400" medium="image"/></item>'), "https://cdn.x.com/a.jpg?w=600&h=400");
  assert.equal(imageOf('<item><description>&lt;p&gt;&lt;img width="300" src="https://i0.wp.com/x.com/b.png?resize=1" /&gt;</description></item>'), "https://i0.wp.com/x.com/b.png?resize=1");
  assert.equal(imageOf('<item><content:encoded><![CDATA[<img class="x" src="https://x.com/wp-content/c.webp">]]></content:encoded></item>'), "https://x.com/wp-content/c.webp");
  assert.equal(imageOf('<item><enclosure url="https://x.com/d.jpg" length="1" type="image/jpeg"/></item>'), "https://x.com/d.jpg");
  for (const bad of ['<item><enclosure url="https://x.com/f.mp3" type="audio/mpeg"/></item>', '<item><description>&lt;img src=&quot;https://secure.gravatar.com/avatar/1&quot;&gt;</description></item>', '<item><media:content url="http://x.com/plain-http.jpg"/></item>', '<item><media:thumbnail url="javascript:alert(1)"/></item>', "<item><title>no picture</title></item>"]) assert.equal(imageOf(bad), null, bad);
  const got = parseLaunches('<rss><item><title>A squishy cube</title><link>https://www.odditymall.com/a/</link><enclosure url="https://www.odditymall.com/a.jpg" type="image/jpeg"/></item><item><title>No picture</title><link>https://www.odditymall.com/b/</link></item></rss>', TODAY);
  assert.deepEqual(got, [{ title: "A squishy cube", link: "https://www.odditymall.com/a/", d: TODAY, img: "https://www.odditymall.com/a.jpg" }, { title: "No picture", link: "https://www.odditymall.com/b/", d: TODAY }]);
  // A story whose feed carries no picture: the picture its own page names as its own, and only that.
  assert.equal(ogImage('<html><head><meta property="og:image" content="https://odditymall.com/img/a.jpg?w=1200&amp;h=630"></head>', "https://odditymall.com/a/"), "https://odditymall.com/img/a.jpg?w=1200&h=630");
  assert.equal(ogImage('<meta content="/img/b.png" name="twitter:image">', "https://x.example/story/"), "https://x.example/img/b.png");
  for (const bad of ['<meta property="og:image" content="http://x.example/plain-http.jpg">', '<meta property="og:image" content="https://x.example/logo.png">', '<meta property="og:title" content="https://x.example/a.jpg">', '<img src="https://x.example/body.jpg">', ""]) assert.equal(ogImage(bad, "https://x.example/"), null, bad);
  // A listing photo is asked only from the store's own picture hosts, at its small size.
  assert.equal(storeThumb("//ae01.alicdn.com/kf/S1.jpg"), "https://ae01.alicdn.com/kf/S1.jpg_350x350.jpg");
  assert.ok(isStorePhoto("https://ae-pic-a1.aliexpress-media.com/kf/S1.jpg") && isStorePhoto("https://ae01.alicdn.com/kf/S1.jpg"));
  for (const u of ["https://evil.example/alicdn.com/x.jpg", "http://ae01.alicdn.com/x.jpg", "https://alicdn.com.evil.example/x.jpg", ""]) assert.ok(!isStorePhoto(u), u);
});

test("the hunter names a story itself: the product before the sentence's verb, and never a list, a deal or a report", () => {
  const q = (t) => titleQueries(t).queries;
  assert.deepEqual(q("This Chess Piece Puzzle Box Hides a Secret Compartment"), ["chess piece puzzle box", "puzzle box"]);
  assert.deepEqual(q("Crab Spoon Holder Keeps Your Utensils Off the Counter"), ["crab spoon holder", "spoon holder"]);
  assert.deepEqual(q("You Can Now Buy a Tiny Capybara Night Light That Glows"), ["tiny capybara night light", "night light"], "a night light keeps its light");
  assert.deepEqual(q("A Mini Claw Machine You Can Keep on Your Desk"), ["mini claw machine", "claw machine"]);
  assert.deepEqual(q("Soft Twist Gel Pen Review"), ["soft twist gel pen", "gel pen"]);
  assert.deepEqual(q("Meet the Opera Mask Sliding Puzzle - Yanko Design"), ["opera mask sliding puzzle", "sliding puzzle"]);
  assert.deepEqual(q("Take a Look at This Tiny Frog Soap Dish"), ["tiny frog soap dish", "soap dish"]);
  assert.deepEqual(q("Wooden Dragon Automaton"), ["wooden dragon automaton", "dragon automaton"]);
  for (const [t, why] of [["The 10 Best Gadgets of 2026", "not_one_product"], ["LEGO teams up with Nike", "not_one_product"], ["Giant Inflatable Costume Is Back for Black Friday", "not_one_product"], ["Toy Fair 2027 Awards: The Winners", "not_one_product"], ["雲の形の加湿器ライト", "not_english"], ["Butter", "too_few_words"]]) assert.deepEqual([titleQueries(t).queries.length, titleQueries(t).why], [0, why], t);
  assert.equal(cleanTitle("Squishy Dumpling Stress Toy | Odditymall"), "Squishy Dumpling Stress Toy");
  // The picture's kinds, from the store's own product phrases: asked after the title's, and alone when the title gives none.
  const vocab = [{ phrase: "night light", v: axis(0) }, { phrase: "soap dish", v: axis(1) }, { phrase: "phone case", v: axis(2) }];
  assert.deepEqual(pictureKinds(axis(0, 1, 0.4), vocab).map((k) => k.phrase), ["night light", "soap dish"]);
  assert.deepEqual(pictureKinds([], vocab), []);
  const both = questionsOf({ title: "You Can Now Buy a Tiny Capybara Night Light That Glows", kinds: pictureKinds(axis(0, 1, 0.4), vocab) });
  assert.deepEqual([both.name, both.named, both.queries], ["tiny capybara night light", "title", ["tiny capybara night light", "night light", "soap dish"]]);
  const japanese = questionsOf({ title: "雲の形の加湿器ライト", kinds: pictureKinds(axis(0), vocab, { top: 1 }) });
  assert.deepEqual([japanese.name, japanese.named, japanese.queries, japanese.why], ["night light", "kind", ["night light"], "not_english"]);
  assert.deepEqual(questionsOf({ title: "The 10 Best Gadgets of 2026" }).queries, []);
  // A sentence's grammar does not name a thing; what its picture shows does. The crab of 4.12:
  const crab = "Red the Crab Holds Your Spoon and Stops Your Pot From Boiling Over";
  assert.deepEqual(q(crab), ["red crab"], "by its grammar alone the title gives a colour and an animal");
  assert.deepEqual(contentWords(crab), ["red", "crab", "spoon", "pot", "boiling"]);
  const wordVecs = { red: axis(9), crab: axis(0, 9, 0.3), spoon: axis(0, 8, 0.5), pot: axis(0, 7, 0.8), boiling: axis(6) };
  assert.deepEqual(pictureWords(crab, wordVecs, axis(0)), ["crab", "spoon", "pot"], "the three words the picture shows best, in the title's order");
  assert.deepEqual(pictureWords(crab, { crab: axis(0) }, axis(0)), [], "one word read is no question");
  const asked = questionsOf({ title: crab, words: ["crab", "spoon", "pot"], kinds: [{ phrase: "spoon rest", sim: 0.5 }] });
  assert.deepEqual([asked.name, asked.named, asked.queries], ["crab spoon pot", "picture-words", ["crab spoon pot", "red crab", "spoon rest"]]);
  // A name a person wrote stays the first question; a maker's trade name is never part of one.
  assert.equal(questionsOf({ title: crab, hand: "crab spoon holder", words: ["crab", "spoon", "pot"] }).named, "hand");
  assert.deepEqual(q("INVERX FermentPro Kitchen Timer Shaped Like an Egg"), ["kitchen timer"]);
  assert.equal(withoutTradeNames("INVERX FermentPro X2 Kitchen Timer with LED"), "Kitchen Timer with LED");
  assert.equal(cleanTitle("Sarah&#8217;s Squishy &amp; Soft Toy (Video)"), "Sarah's Squishy Soft Toy");
  // The store's own product phrases: shared by enough listings, each naming a thing, once.
  const titles = [...Array.from({ length: 6 }, () => "2026 New Cute Capybara Night Light Bedroom Lamp Gift"), ...Array.from({ length: 5 }, () => "Silicone Soap Dish Drain Holder Bathroom"), "One Lonely Listing Title"];
  const v = kindVocab(titles, { phrasesOf, namesAThing, keyOf, min: 5 });
  assert.ok(v.length > 0 && v.every((p) => p.split(" ").length === 2));
  assert.ok(!v.some((p) => /lonely/.test(p)));
});

// A stand-in for the picture model: pictures by their address, descriptions by their words.
function fakeEye(pictures, { kinds = /$^/, words = {} } = {}) {
  const asked = [];
  const wordOf = (t) => /^a photo of a (\S+)$/.exec(t)?.[1];
  return {
    asked,
    model: "test-eye",
    picture: async (url) => { asked.push(url); const v = pictures[url]; if (!v) throw new Error("http_404"); const vs = Array.isArray(v[0]) ? v : [v]; return { v: vs[0], vs, bytes: new Uint8Array([1, 2, 3]) }; },
    // A title's word by what the test says the picture shows; the "wow" descriptions and toy names on axis 0;
    // the store's kinds this story looks like near it; everything else on axis 2.
    texts: async (list) => list.map((t) => (wordOf(t) ? words[wordOf(t)] || axis(2) : kinds.test(t) ? axis(0, 12, 1) : /squish|fidget|slime|toy|pop|capsule|blind|plush|glow|magnetic balls|puzzle|kawaii|novelty|trick|craft|sticky|wind up|bath|party|desk decoration|stationery|keychain|silicone gadget|eraser|kinetic|infinity|stress|beads|slap|wacky|spinner/.test(t) ? axis(0) : axis(2))),
    small: async () => "c21hbGw=",
  };
}

test("the eye's pass: every story's picture is read once, the state holds vectors and numbers only, and the log names nothing", async () => {
  const items = {
    "https://www.odditymall.com/cube/": { t: "A squishy stress cube", d: TODAY, seen: TODAY, door: "odditymall", img: "https://www.odditymall.com/cube.jpg" },
    "https://www.core77.com/chair/": { t: "An office chair", d: TODAY, seen: TODAY, door: "core77", img: "https://www.core77.com/chair.jpg" },
    "https://toybook.com/no-picture/": { t: "Fidget toy of the year", d: TODAY, seen: TODAY, door: "toybook" },
    "https://www.makuake.com/project/old/": { t: "old", d: "2026-11-01", seen: "2026-11-01", door: "makuake", img: "https://www.makuake.com/old.jpg" },
    "https://kitan.jp/closed/": { t: "閉じた写真", d: TODAY, seen: TODAY, door: "kitan", img: "https://kitan.jp/closed.jpg" },
  };
  const mine = { launches: { items } };
  const eye = fakeEye({ "https://www.odditymall.com/cube.jpg": [axis(0), axis(0, 1, 0.1)], "https://www.core77.com/chair.jpg": axis(2) });
  const lines = [];
  const look = await lookPass({ mine, today: TODAY, eye, log: (l) => lines.push(l) });
  assert.equal(look.on, true);
  assert.ok(!eye.asked.includes("https://www.makuake.com/old.jpg"), "a story older than 14 days was read");
  // The wow margin of each story, by its picture, or by its English title when its feed carries none.
  const by = Object.fromEntries(look.stories.map((x) => [x.link, x]));
  assert.ok(by["https://www.odditymall.com/cube/"].wow.pass && by["https://www.odditymall.com/cube/"].wow.margin > 0.5);
  assert.ok(!by["https://www.core77.com/chair/"].wow.pass && by["https://www.core77.com/chair/"].wow.margin < 0);
  assert.ok(by["https://toybook.com/no-picture/"].byTitle && by["https://toybook.com/no-picture/"].wow.pass);
  // A picture that could not be read is counted with its reason, by door, and is never read as "plain".
  assert.deepEqual(look.fails, { kitan: { http_404: 1 } });
  assert.equal(by["https://kitan.jp/closed/"], undefined);
  // Both readings of a picture are kept (the whole picture and its centre).
  assert.equal(readingsOf(mine.eye.stories["https://www.odditymall.com/cube/"]).length, 2);
  // A second pass reads no story's picture again.
  const before = eye.asked.length;
  await lookPass({ mine, today: TODAY, eye, log: () => {} });
  assert.equal(eye.asked.length, before);
  // Without real photos of known hits and plain goods the gate was not checked, so it is not believed.
  assert.equal(look.trusted, false);
  // The state: vectors and numbers. No picture bytes, no small copy; those are the view's alone.
  assert.ok(!JSON.stringify(mine).includes("c21hbGw="), "a small copy of a picture is in the hunter's state");
  assert.deepEqual(unpackVec(packVec(axis(3))).map((x) => Math.round(x)), axis(3).map((x) => Math.round(x)));
  // The log: counts only.
  for (const l of lines) assert.ok(!/squishy|stress cube|chair|odditymall|core77|toybook|https?:/i.test(l), `the log names something: ${l}`);
  // Without the model nothing is read and nothing changes.
  assert.deepEqual(await lookPass({ mine: { launches: { items: {} } }, today: TODAY, eye: null, log: () => {} }), { on: false });
});

test("the wow bar sets itself once a week from real photos of known hits and plain goods, and a gate that cannot tell them apart is not believed", async () => {
  const P = "https://ae01.alicdn.com/kf/";
  const hit = new Set(WOW_KNOWN.hits);
  // The store's five best sellers for each labelled name; a photo of a known hit sits near the "wow"
  // descriptions (axis 0), a plain good's near the plain ones (axis 2). `blur` moves hits toward plain.
  const world = (blur) => {
    const pictures = {};
    const measure = async (name) => ({ rows: Array.from({ length: 5 }, (_, k) => { const id = `${name.replace(/\W+/g, "-")}-${k}`; pictures[`${P}${id}.jpg_350x350.jpg`] = hit.has(name) ? axis(0, 2, blur + k * 0.05) : axis(2, 0, 0.2 + k * 0.05); return { id, title: name, shop: "9001", orders: 10, price: 9, image: `${P}${id}.jpg` }; }) });
    return { eye: fakeEye(pictures), measure };
  };
  const good = world(0.2);
  const mine = { launches: { items: {} } };
  const lines = [];
  const look = await lookPass({ mine, today: TODAY, eye: good.eye, measure: good.measure, log: (l) => lines.push(l) });
  assert.deepEqual([look.check.hits, look.check.plain, look.check.auc, look.trusted], [100, 100, 1, true]);
  // The bar: the margin nine in ten of the plain goods' photos stay under; every known hit's photo passes it.
  assert.ok(look.bar > look.check.plainQ[2] - 0.002 && look.bar >= EYE.wowMargin);
  assert.deepEqual([look.check.hitsPassed, look.check.plainLeaked <= 20], [100, true]);
  assert.ok(lines.some((l) => /the gate on real photos .* believed$/.test(l)));
  // Kept for a week: the next morning asks the store nothing for it.
  let asked = 0;
  await lookPass({ mine, today: TODAY, eye: good.eye, measure: async (n) => { asked++; return good.measure(n); }, log: () => {} });
  assert.equal(asked, 0);
  // A gate whose hits look like plain goods is not believed, and says so.
  const bad = world(3);
  const lines2 = [];
  const blind = await lookPass({ mine: { launches: { items: {} } }, today: TODAY, eye: bad.eye, measure: bad.measure, log: (l) => lines2.push(l) });
  assert.equal(blind.trusted, false);
  assert.ok(lines2.some((l) => /not believed today: the hunter asks about nothing by itself/.test(l)));
  for (const l of [...lines, ...lines2]) for (const n of [...WOW_KNOWN.hits, ...WOW_KNOWN.plain]) assert.ok(!l.includes(n), `the log names a thing: ${l}`);
});

test("the hunter asks about a story by itself: its gates, its own name, the store's photos beside its picture, the two-key verdict", async () => {
  const P = "https://ae01.alicdn.com/kf/";
  const items = {
    // Its listings hold its name and show it: three stores.
    "https://odditymall.com/crab/": { t: "Red the Crab Holds Your Spoon and Stops Your Pot From Boiling Over", d: TODAY, seen: TODAY, door: "odditymall", img: "https://odditymall.com/crab.jpg" },
    // The pen of 4.12: three stores hold its name, and their photos show another pen.
    "https://www.core77.com/pen/": { t: "Squishy Twist Gel Pen Hides a Trick", d: TODAY, seen: TODAY, door: "core77", img: "https://www.core77.com/pen.jpg" },
    // Refused before anything is asked.
    "https://toybook.com/pika/": { t: "Pikachu Squishy Toy Arrives", d: TODAY, seen: TODAY, door: "toybook", img: "https://toybook.com/pika.jpg" },
    "https://toybook.com/list/": { t: "The 10 Best Fidget Toys of 2026", d: TODAY, seen: TODAY, door: "toybook", img: "https://toybook.com/list.jpg" },
    "https://www.core77.com/chair/": { t: "Folding Wooden Chair Stands Alone", d: TODAY, seen: TODAY, door: "core77", img: "https://www.core77.com/chair.jpg" },
    "https://toybook.com/old/": { t: "Squishy Dumpling Toy Pops Open", d: "2026-11-25", seen: "2026-11-25", door: "toybook", img: "https://toybook.com/old.jpg" },
  };
  const mine = { launches: { items } };
  const eye = fakeEye({
    "https://odditymall.com/crab.jpg": axis(0), "https://www.core77.com/pen.jpg": axis(0, 3, 0.2), "https://toybook.com/pika.jpg": axis(0), "https://toybook.com/list.jpg": axis(0), "https://www.core77.com/chair.jpg": axis(2), "https://toybook.com/old.jpg": axis(0),
    [`${P}crab1.jpg_350x350.jpg`]: axis(0, 1, 0.1), [`${P}crab2.jpg_350x350.jpg`]: axis(0, 4, 0.2), [`${P}crab3.jpg_350x350.jpg`]: axis(0, 5, 0.95), [`${P}pot.jpg_350x350.jpg`]: axis(6),
    [`${P}pen1.jpg_350x350.jpg`]: axis(7), [`${P}pen2.jpg_350x350.jpg`]: axis(7, 8, 0.2), [`${P}pen3.jpg_350x350.jpg`]: axis(8),
  }, { words: { crab: axis(0), spoon: axis(0, 1, 0.3), pot: axis(0, 1, 0.6), squishy: axis(0), twist: axis(0, 1, 0.3), pen: axis(0, 1, 0.6) } });
  const listing = (id, title, shop, orders, img) => ({ id, title, shop: String(shop), orders, price: 19, image: `${P}${img}.jpg`, image2: "" });
  const store = {
    // The picture chose "crab spoon pot" from the title's words; the store's answer for it:
    "crab spoon pot": { similar: 4, rows: [listing("1", "Red crab spoon rest for pot steam", 501, 60, "crab1"), listing("2", "Cute crab pot spoon holder silicone", 502, 45, "crab2"), listing("3", "Crab shaped spoon pot clip kitchen", 503, 30, "crab3"), listing("4", "Pot lid spoon rack crab free", 504, 90, "pot")] },
    "squishy twist pen": { similar: 3, rows: [listing("5", "Squishy twist gel pen cute", 601, 50, "pen1"), listing("6", "Twist squishy pen kawaii", 602, 40, "pen2"), listing("7", "Squishy pen twist ball", 603, 37, "pen3")] },
  };
  const asked = [];
  const measure = async (name, { suggest = false } = {}) => {
    asked.push(name);
    const got = store[name] || { similar: 0, rows: [] };
    const held = got.rows.filter((r) => name.split(" ").every((w) => r.title.toLowerCase().includes(w)));
    return { similar: got.similar, rows: got.rows, pages: 1, rep: { listings: held.length, stores: new Set(held.map((r) => r.shop)).size, orders: held.reduce((t, r) => t + r.orders, 0), price: held.length ? 19 : null }, check: suggest ? { unknown: true, reason: "OK" } : { unknown: false, reason: "NOT_CHECKED" } };
  };
  const lines = [];
  const look = await lookPass({ mine, today: TODAY, eye, log: (l) => lines.push(l) });
  // The gate is believed only on a day it was checked on real photos; the test says it was.
  const sp = await storyPass({ mine, state: { pool: {} }, names: {}, today: TODAY, eye, look: { ...look, trusted: true, bar: 0 }, measure, log: (l) => lines.push(l) });
  assert.deepEqual(sp.tally.refused, { brand: 1 });
  assert.deepEqual([sp.tally.stories, sp.tally.notOneProduct, sp.tally.underTheBar, sp.tally.asked], [5, 1, 1, 2], "a story older than three days is not asked about");
  const by = Object.fromEntries(sp.rows.map((r) => [r.link, r]));
  const crab = by["https://odditymall.com/crab/"];
  assert.deepEqual([crab.name, crab.named, crab.verdict], ["crab spoon pot", "picture-words", "EARLY"]);
  assert.deepEqual([crab.m.stores, crab.m.orders], [4, 225], "by its name: four stores");
  assert.deepEqual(crab.p.named, { listings: 3, stores: 3, orders: 135, price: 19 }, "the pot rack that holds the words and shows another thing is not counted");
  const pen = by["https://www.core77.com/pen/"];
  assert.deepEqual([pen.name, pen.m.stores, pen.m.orders, pen.p.named.stores, pen.verdict], ["squishy twist pen", 3, 127, 0, "NAME_ONLY"], "three stores and 127 orders by the name; the picture says it is another pen");
  // Asked once: the next run keeps the reading for a week.
  const n = asked.length;
  await storyPass({ mine, state: { pool: {} }, names: {}, today: TODAY, eye, look: { ...look, trusted: true, bar: 0 }, measure, log: () => {} });
  assert.equal(asked.length, n);
  // A day the gate was not checked: nothing is asked by the hunter itself (a hand-written name still is).
  const cold = { launches: { items: JSON.parse(JSON.stringify(items)) } };
  for (const it of Object.values(cold.launches.items)) delete it.auto;
  const look2 = await lookPass({ mine: cold, today: TODAY, eye, log: () => {} });
  const off = await storyPass({ mine: cold, state: { pool: {} }, names: { "https://www.core77.com/chair/": "folding wooden chair" }, today: TODAY, eye, look: look2, measure, log: () => {} });
  assert.deepEqual([off.tally.gateNotTrusted, off.tally.asked, off.rows.map((r) => r.named)], [2, 1, ["hand"]]);
  // The view (encrypted, for the owner's eyes) carries small copies; the state and the log never do.
  assert.equal(sp.view[0].thumb, "c21hbGw=");
  assert.ok(sp.view[0].top.length > 0 && sp.view[0].top[0].thumb === "c21hbGw=");
  assert.ok(!JSON.stringify(mine).includes("c21hbGw="));
  for (const l of lines) assert.ok(!/crab|pen\b|pikachu|chair|odditymall|core77|toybook|https?:/i.test(l), `the log names something: ${l}`);
});

test("a story in another language: the naming model's words are the question, and they count only when the store's own answer holds things of its kind", async () => {
  const P = "https://ae01.alicdn.com/kf/";
  const link = "https://www.buntobi.com/articles/entry/news/1/";
  const items = { [link]: { t: "【新製品】ぬいぐるみのようなリストレスト「へびねこ」", d: TODAY, seen: TODAY, door: "buntobi", img: "https://www.buntobi.com/a.jpg" } };
  // k1..k3: things of the story's kind (nearer than the `kin` line, under the `near` line), never the same object.
  const eye = fakeEye({ "https://www.buntobi.com/a.jpg": axis(0), [`${P}w1.jpg_350x350.jpg`]: axis(0, 1, 0.1), [`${P}w2.jpg_350x350.jpg`]: axis(0, 2, 0.2), [`${P}w3.jpg_350x350.jpg`]: axis(0, 3, 0.2), [`${P}gel.jpg_350x350.jpg`]: axis(9), [`${P}k1.jpg_350x350.jpg`]: axis(0, 4, 1.1), [`${P}k2.jpg_350x350.jpg`]: axis(0, 5, 1.1), [`${P}k3.jpg_350x350.jpg`]: axis(0, 6, 1.1) }, { words: { plush: axis(0), wrist: axis(0, 1, 0.3), rest: axis(0, 1, 0.6), snake: axis(0, 1, 0.5) } });
  assert.equal(cleanForeign(items[link].t), "ぬいぐるみのようなリストレスト へびねこ", "the bracketed tag and the quotes are taken off before the model reads it");
  const listing = (id, title, shop, img) => ({ id, title, shop: String(shop), orders: 30, price: 21, image: `${P}${img}.jpg`, image2: "" });
  // The store's answer for the model's words (and for the same words a person wrote): one gel pad, which
  // neither holds the name nor shows the thing.
  let store = { "plush snake wrist rest": [listing("9", "gel wrist rest mouse pad", 899, "gel")], "plush wrist rest": [listing("9", "gel wrist rest mouse pad", 899, "gel")] };
  const measure = async (name, { suggest = false } = {}) => { const rows = store[name] || []; const held = rows.filter((r) => name.split(" ").every((w) => r.title.toLowerCase().includes(w))); return { similar: rows.length, rows, pages: 1, rep: { listings: held.length, stores: new Set(held.map((r) => r.shop)).size, orders: held.length * 30, price: held.length ? 21 : null }, check: suggest ? { unknown: true, reason: "OK" } : { unknown: false, reason: "NOT_CHECKED" } }; };
  // The naming model's answer: store words, not a sentence (radar-v3/lib/naming.js NAMER).
  const translate = async () => "plush snake wrist rest";
  const pass = async (mine) => { const look = await lookPass({ mine, today: TODAY, eye, log: () => {} }); return storyPass({ mine, state: { pool: {} }, names: {}, today: TODAY, eye, look: { ...look, trusted: true, bar: 0 }, measure, translate, log: () => {} }); };
  // Nothing the store answered holds the name or looks like it. From a person's name that reads "before
  // the first store"; from a model's words it is unclear: the store did not answer the name with
  // anything of the story's kind, so the name may simply be wrong.
  const a = await pass({ launches: { items: JSON.parse(JSON.stringify(items)) } });
  assert.deepEqual([a.rows[0].name, a.rows[0].named, a.rows[0].english, a.rows[0].verdict, a.rows[0].p.kinOwn], ["plush snake wrist rest", "model", "plush snake wrist rest", "UNCLEAR", 0]);
  // The same answer for the same words written by a person: before the first store.
  const byHand = await (async () => { const mine = { launches: { items: JSON.parse(JSON.stringify(items)) } }; const look = await lookPass({ mine, today: TODAY, eye, log: () => {} }); return storyPass({ mine, state: { pool: {} }, names: { [link]: "plush wrist rest" }, today: TODAY, eye, look: { ...look, trusted: true, bar: 0 }, measure, translate, log: () => {} }); })();
  assert.deepEqual([byHand.rows[0].named, byHand.rows[0].verdict], ["hand", "AHEAD"]);
  // Three stores hold those words and their photos show it: found by both keys, whatever language the story was in.
  store = { "plush snake wrist rest": [listing("1", "plush wrist rest snake cat", 801, "w1"), listing("2", "cute snake plush wrist rest", 802, "w2"), listing("3", "wrist rest plush snake toy", 803, "w3")] };
  const b = await pass({ launches: { items: JSON.parse(JSON.stringify(items)) } });
  assert.deepEqual([b.rows[0].verdict, b.rows[0].p.named.stores], ["EARLY", 3]);
  // 5.12: the store answers the model's words with three things of the story's kind (other wrist rests, by
  // their photos), no listing holds the name and none shows this object: the question was understood,
  // and the thing itself is not sold yet. A model's name may say so, on the store's own answer.
  store = { "plush snake wrist rest": [listing("11", "bear wrist rest pad", 811, "k1"), listing("12", "cat paw wrist rest", 812, "k2"), listing("13", "cloud wrist support", 813, "k3")] };
  const d = await pass({ launches: { items: JSON.parse(JSON.stringify(items)) } });
  assert.deepEqual([d.rows[0].named, d.rows[0].verdict, d.rows[0].p.kinOwn, d.rows[0].p.maybeStores], ["model", "AHEAD", 3, 0]);
  // A translation that names a famous character or a price over the line is refused by its English words.
  const c = await (async () => { const mine = { launches: { items: JSON.parse(JSON.stringify(items)) } }; const look = await lookPass({ mine, today: TODAY, eye, log: () => {} }); return storyPass({ mine, state: { pool: {} }, names: {}, today: TODAY, eye, look: { ...look, trusted: true, bar: 0 }, measure, translate: async () => "Pikachu plush wrist rest", log: () => {} }); })();
  assert.deepEqual([c.tally.refused, c.tally.asked], [{ brand: 1 }, 0]);
});

test("a story whose feed carries no picture: its own page is read once for the picture it names, only when its words pass the gates", async () => {
  const items = {
    "https://odditymall.com/dragon/": { t: "This Wooden Dragon Automaton Flaps Its Wings Above Your Desk", d: TODAY, seen: TODAY, door: "odditymall" },
    "https://odditymall.com/list/": { t: "The 10 Best Desk Toys of 2026", d: TODAY, seen: TODAY, door: "odditymall" },
    "https://toybook.com/pika/": { t: "Pikachu Squishy Toy Arrives", d: TODAY, seen: TODAY, door: "toybook" },
    "https://coolthings.com/closed/": { t: "Tiny Frog Soap Dish Sits on Your Sink", d: TODAY, seen: TODAY, door: "coolthings" },
  };
  const mine = { launches: { items } };
  const eye = fakeEye({ "https://odditymall.com/img/dragon.jpg": axis(0) });
  const pagesAsked = [];
  eye.pageImage = async (link) => { pagesAsked.push(link); if (/closed/.test(link)) throw new Error("closed_by_its_rules"); return "https://odditymall.com/img/dragon.jpg"; };
  const lines = [];
  const look = await lookPass({ mine, today: TODAY, eye, log: (l) => lines.push(l) });
  assert.deepEqual(pagesAsked.sort(), ["https://coolthings.com/closed/", "https://odditymall.com/dragon/"], "a list and a famous character's page are never read");
  assert.deepEqual([look.tally.pages, look.tally.pageFails], [1, 1]);
  assert.ok(mine.eye.stories["https://odditymall.com/dragon/"].v && mine.eye.stories["https://odditymall.com/dragon/"].page);
  assert.deepEqual(look.fails, { coolthings: { closed_by_its_rules: 1 } });
  // One try a story: the next morning asks no page again.
  await lookPass({ mine, today: TODAY, eye, log: () => {} });
  assert.equal(pagesAsked.length, 2);
  for (const l of lines) assert.ok(!/dragon|frog|odditymall|coolthings|https?:/i.test(l), `the log names something: ${l}`);
});

test("the controls beside the story picks are measured the same way: an object's own best seller's photo, its name, both keys", async () => {
  const P = "https://ae01.alicdn.com/kf/";
  const eye = fakeEye({ [`${P}rack.jpg_350x350.jpg`]: axis(0), [`${P}r1.jpg_350x350.jpg`]: axis(0, 1, 0.1), [`${P}r2.jpg_350x350.jpg`]: axis(0, 2, 0.2), [`${P}r3.jpg_350x350.jpg`]: axis(0, 3, 0.3), [`${P}mat.jpg_350x350.jpg`]: axis(5), [`${P}m1.jpg_350x350.jpg`]: axis(9) });
  const row = (id, title, shop, img) => ({ id, title, shop: String(shop), orders: 40, price: 22, image: `${P}${img}.jpg`, image2: "" });
  const store = { "magnetic spice rack": [row("1", "magnetic spice rack fridge", 511, "r1"), row("2", "spice rack magnetic shelf", 512, "r2"), row("3", "fridge magnetic spice rack", 513, "r3")], "bamboo bath mat": [row("4", "bamboo bath mat", 521, "m1"), row("5", "bath mat bamboo wood", 522, "m1"), row("6", "bamboo mat bath", 523, "m1")] };
  const measure = async (name, { suggest = false } = {}) => { const rows = store[name] || []; return { similar: rows.length, rows, pages: 1, rep: { listings: rows.length, stores: new Set(rows.map((r) => r.shop)).size, orders: rows.length * 40, price: rows.length ? 22 : null }, check: suggest ? { unknown: true, reason: "OK" } : { unknown: false, reason: "NOT_CHECKED" } }; };
  const lines = [];
  const got = await controlPass({ mine: {}, state: { pool: {} }, objects: [{ name: "bamboo bath mat", image: `${P}mat.jpg` }, { name: "magnetic spice rack", image: `${P}rack.jpg` }, { name: "not a store photo", image: "https://example.com/x.jpg" }], want: 2, today: TODAY, eye, measure, log: (l) => lines.push(l) });
  // The mat's three stores hold its name and show another thing: not a control. The rack's show it.
  assert.deepEqual(got.map((c) => [c.name, c.verdict, c.p.named.stores, c.named]), [["magnetic spice rack", "EARLY", 3, "hand"]]);
  assert.ok(!eye.asked.includes("https://example.com/x.jpg"));
  assert.deepEqual(lines, ["controls for the story picks, measured by name and picture: asked 2 · kept 1"]);
  assert.deepEqual(await controlPass({ mine: {}, objects: [{ name: "x", image: `${P}rack.jpg` }], want: 0, today: TODAY, eye, measure }), []);
});

test("before the first store, by name and picture: written down, read again the same way, and graded the day three stores sell the same object", async () => {
  const dir = mkdtempSync(join(tmpdir(), "hunter-in-"));
  const out = mkdtempSync(join(tmpdir(), "hunter-out-"));
  // This test counts every store question that names the story, to pin when the AHEAD pick is read again; the
  // early race (tests/v3Race.test.mjs) reads the doors' names each morning on its own, so it is off here.
  const env = { AUTOPILOT_SECRET: "a-test-secret-of-its-own", ALIEXPRESS_APP_KEY: "k", ALIEXPRESS_APP_SECRET: "s", ALIEXPRESS_TRACKING_ID: "t", HUNTER_RACE: "0" };
  const day = (n) => new Date(Date.parse(`${TODAY}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
  const P = "https://ae01.alicdn.com/kf/";
  // The radar's pool that morning: one crowded kind (its words become the store's own kinds the eye knows).
  const at = (n) => {
    const pool = {};
    for (let k = 0; k < 41; k++) pool[String(2000 + k)] = { id: String(2000 + k), title: "silicone ice tray mold", image: `${P}tray${k}.jpg`, link: `https://s.click.aliexpress.com/e/${k}`, price: 20, category: "home", first: day(-3), seen: day(n), orders: 5, shop: String(100 + k) };
    writeFileSync(join(dir, "fresh.json"), JSON.stringify(pool));
    writeFileSync(join(dir, "items.json"), JSON.stringify(Object.fromEntries(Object.keys(pool).map((k) => [k, [[day(n), 5]]]))));
    writeFileSync(join(dir, "embeds.json"), JSON.stringify({ model: "test", vecs: {} }));
  };
  const names = JSON.parse(readFileSync("radar-v3/launch-names.json", "utf8")).names;
  const [storyLink, storyName] = Object.entries(names).find(([l]) => /yankodesign/.test(l));
  const feed = `<rss><channel><item><title>A story</title><link>${storyLink.replace(/&/g, "&amp;")}</link><enclosure url="https://www.yankodesign.com/story.jpg" type="image/jpeg"/></item></channel></rss>`;
  const product = (id, title, shop, price, img) => ({ product_id: id, product_title: title, shop_id: String(shop), lastest_volume: 7, target_sale_price: String(price), product_main_image_url: `${P}${img}.jpg` });
  const trays = [product("31", "silicone ice tray mold round", 701, 9, "trayA"), product("32", "ice tray mold with lid", 702, 11, "trayB"), product("33", "ice cube tray mold", 703, 8, "trayC")];
  let market = { total: 0, products: [] };
  const asked = [];
  const net = async (url, init) => {
    if (init?.method === "POST") {
      const body = decodeURIComponent(String(init.body || "").replace(/\+/g, " "));
      const mine = body.includes(storyName);
      if (mine) asked.push(/page_no=(\d+)/.exec(body)?.[1] || "1");
      const r = mine ? market : /keywords=(?:ice tray|tray mold)&/.test(`${body}&`) ? { total: 3, products: trays } : { total: 12, products: [] };
      return { ok: true, status: 200, json: async () => ({ aliexpress_affiliate_product_query_response: { resp_result: r.total === 0 ? { resp_code: 405 } : { resp_code: 200, result: { total_record_count: r.total, products: { product: r.products } } } } }) };
    }
    if (/robots\.txt$/.test(url)) return { status: 404, text: async () => "" };
    if (/yankodesign\.com\/feed/.test(url)) return { status: 200, text: async () => feed };
    return { status: 200, text: async () => JSON.stringify(["q", []]), arrayBuffer: async () => new ArrayBuffer(8) };
  };
  const t = (name) => `${P}${name}.jpg_350x350.jpg`;
  const eye = fakeEye({ "https://www.yankodesign.com/story.jpg": axis(0), [t("trayA")]: axis(6), [t("trayB")]: axis(6, 7, 0.2), [t("trayC")]: axis(7), [t("same1")]: axis(0, 1, 0.1), [t("same2")]: axis(0, 4, 0.2), [t("same3")]: axis(0, 5, 0.3), [t("other")]: axis(9) }, { kinds: /ice tray|tray mold/ });
  const open = () => JSON.parse(openAny(readFileSync(join(out, HUNTER_STATE)), stateKeys(env)).files["hunter.json"]);
  const go = async (logs = []) => { await run({ dir, out, env, fetchImpl: net, log: (l) => logs.push(l), mode: { seal: false, trial: [] }, eye }); return logs; };
  const ahead = () => open().sheets[0].picks.find((p) => p.role === "ahead");

  // The morning it is written: the store returns nothing for its name, and nothing of the kinds its picture
  // looks like (the store's own words for them) shows it.
  at(0);
  const logs = await go();
  const pick = ahead();
  assert.ok(pick, "nothing by its name, nothing that looks like it: written down before the first store");
  assert.deepEqual([pick.key, pick.via, pick.named, pick.at, pick.due, pick.base, pick.grade], [storyName, "picture", "hand", TODAY, day(30), { stores: 0, orders: 0 }, undefined]);
  assert.deepEqual(pick.queries, [storyName, "ice tray", "tray mold"], "what its grade will ask again");
  assert.ok(open().sheets[0].text.includes(`${storyName}|ahead|`) && open().sheets[0].text.includes("|via=name+picture"));
  assert.ok(logs.some((l) => /stories by name and picture: AHEAD 1/.test(l)));

  // Two days later: too soon to read again.
  asked.length = 0;
  at(2);
  await go();
  assert.equal(asked.length, 0, "not read again before three days passed");

  // Four days later three stores hold its NAME, and one of them shows another thing: by the name alone
  // that would be the day the stores arrived. By the picture two stores sell it; the pick stays open.
  market = { total: 3, products: [product("41", `New ${storyName} toy`, 1001, 24, "same1"), product("42", `${storyName} for kids`, 1002, 26, "same2"), product("43", `${storyName} game`, 1003, 22, "other")] };
  at(4);
  await go();
  assert.equal(ahead().grade, undefined, "three stores hold the name; two sell the object");
  assert.deepEqual((({ d, stores }) => [d, stores])(open().aheadReads[storyName]), [day(4), 2]);

  // Nine days after it was written a third store sells the same object at an impulse price: a hit, nine days ahead.
  market = { total: 4, products: [...market.products, product("44", `${storyName} wooden`, 1004, 22, "same3")] };
  at(9);
  const logs9 = await go();
  const hit = ahead();
  assert.deepEqual([hit.grade, hit.by, hit.via, hit.storesAt, hit.priceAt, hit.lead, hit.gradedOn], ["HIT", "stores", "picture", 3, 24, 9, day(9)]);
  assert.ok(logs9.some((l) => /practice record .*before the first store 1\/1 \(0 open, median lead 9 days\)/.test(l)));
  assert.ok(![...logs, ...logs9].join("\n").includes(storyName), "a product in the log");
  // The state keeps vectors and numbers; a picture's small copy lives only in the encrypted view.
  assert.ok(!JSON.stringify(open()).includes("c21hbGw="));
});

test("the naming model: the one that stayed with the words it was given, read fairly on 49 real titles (5.12, run 47457586727)", async () => {
  const { NAMER, isJapanese, namerMessages, tidyName } = await import("../radar-v3/lib/naming.js");
  // A model trained only to translate between Japanese and English: the instruction models invented
  // (a jellyfish charm came back a clam, a crab, a sea slug).
  assert.equal(NAMER.model, "onnx-community/LFM2-350M-ENJP-MT-ONNX");
  // The product's own name is the question when the title carries one.
  assert.deepEqual(namerMessages({ own: "きれいなクラゲ マーカーチャーム", title: "【きれいなクラゲ マーカーチャーム】ツヤツヤ、キラキラ" }), [{ role: "system", content: "Translate to English." }, { role: "user", content: "きれいなクラゲ マーカーチャーム" }]);
  // Its real answers of that run, as store words: the grammar and a transliterated trade name dropped.
  assert.equal(tidyName("The beautiful jellyfish, the Marker Charm."), "beautiful jellyfish marker charm");
  assert.equal(tidyName("A variety of mushrooms and hamsters, along with a marker charm."), "mushrooms hamsters marker charm");
  assert.equal(tidyName("The walk-around frog Fit jewelry box."), "walk-around frog fit jewelry box");
  assert.equal(tidyName("EstherBunny The Plush Bag 2"), "plush bag");
  assert.equal(tidyName("The snake cat."), "snake cat");
  assert.equal(tidyName("Clarute"), null, "one transliterated word is no name");
  // Japanese by its own letters; Korean and Chinese have no model that was shown to name a product, so they wait.
  assert.deepEqual([isJapanese("きれいなクラゲ"), isJapanese("ガチャ"), isJapanese("말랑이 테이프"), isJapanese("漢字"), isJapanese("squishy")], [true, true, false, false, false]);
  const src = (await import("node:fs")).readFileSync("scripts/radar-v3/namer.mjs", "utf8");
  assert.match(src, /!isJapanese\(own \|\| title\)\) return null/);
  // A tag in brackets is a tag, never the product's name; a show's licensed merchandise is refused by its words.
  const { productNameIn } = await import("../scripts/radar-v3/run.mjs");
  const { storyRefusal } = await import("../radar-v3/lib/hunter.js");
  assert.equal(productNameIn("【アンコール】冷却×15W急速充電。スマホホルダー"), null);
  assert.equal(productNameIn("【きれいなクラゲ マーカーチャーム】ツヤツヤ"), "きれいなクラゲ マーカーチャーム");
  assert.equal(storyRefusal("「一番くじ ヱヴァンゲリヲン新劇場版：破」本日より順次発売"), "brand");
  assert.equal(storyRefusal("「スパロボOG」シリーズよりプラモデル「HG アルトアイゼン・リーゼ」本日発売"), "brand");
});
