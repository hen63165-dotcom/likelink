// 👁️ The hunter's eye and its own naming (radar-v3/lib/eye.js, naming.js; scripts/radar-v3/look.mjs).
// The owner, 4.12: "the match to the marketplace was made by the name alone, never by the picture… there
// is no mechanism that looks at a product and says there is a twist here… an automatic hunter".
// These tests pin what decides: the same object is the picture's word, never the name's; the wow gate is
// believed only on a day it tells known hits from plain goods; a title gives a name only when it is one
// product; a question that brings back nothing alike is unclear, never absent; and nothing of a picture
// leaves the encrypted view.
import { test } from "node:test";
import assert from "node:assert/strict";
import { EYE, WOW_KNOWN, WOW_LABELS, aucOf, cosine, sameObject, unitVec, wowOf, wowSelfCheck } from "../radar-v3/lib/eye.js";
import { cleanTitle, kindVocab, pictureKinds, questionsOf, titleQueries } from "../radar-v3/lib/naming.js";
import { imageOf, parseLaunches } from "../radar-v3/lib/hunter.js";
import { lookPass, packVec, unpackVec } from "../scripts/radar-v3/look.mjs";
import { isStorePhoto, storeThumb } from "../scripts/radar-v3/eye.mjs";
import { phrasesOf } from "../src/lib/growth/radarDiscovery.js";
import { keyOf, namesAThing } from "../src/lib/growth/beforeNoise.js";

const TODAY = "2026-12-04";
const DIMS = 16;
const axis = (k, also = null, w = 0) => unitVec(Array.from({ length: DIMS }, (_, i) => (i === k ? 1 : i === also ? w : 0)));

test("the same object is decided by the picture: only listings whose photo shows it count as its stores, orders and price", () => {
  const story = axis(0);
  const rows = [
    { id: "1", shop: "1001", orders: 60, price: 20, v: axis(0, 1, 0.1) }, // the same thing, another angle
    { id: "2", shop: "1002", orders: 40, price: 30, v: axis(0, 2, 0.2) },
    { id: "3", shop: "1002", orders: 10, price: 25, v: axis(0) }, // the same store again
    { id: "4", shop: "1003", orders: 900, price: 12, v: axis(0, 3, 1.0) }, // a lookalike: near, never counted
    { id: "5", shop: "1004", orders: 5000, price: 9, v: axis(5) }, // another thing under the same words
    { id: "6", shop: "1005", orders: 70, price: 22, v: null }, // its photo could not be read
  ];
  const s = sameObject(story, rows);
  assert.deepEqual([s.state, s.read, s.unread, s.listings, s.stores, s.orders, s.price, s.near], ["READ", 5, 1, 3, 2, 110, 25, 1]);
  assert.equal(s.top[0].id, "3");
  assert.ok(cosine(story, rows[3].v) >= EYE.near && cosine(story, rows[3].v) < EYE.same, "the lookalike sits between the two lines");
  // The pen of 4.12: three stores held the name; whether they sell the same pen is the picture's word.
  const otherPen = sameObject(axis(7), rows);
  assert.deepEqual([otherPen.listings, otherPen.stores, otherPen.orders], [0, 0, 0], "the name's stores are not the object's stores");
  assert.equal(sameObject([], rows).state, "NO_PICTURE");
  assert.equal(sameObject(story, [{ id: "9", shop: "1", orders: 1, price: 1, v: null }]).state, "UNREAD");
  // A store id is counted only when it is one.
  assert.equal(sameObject(story, [{ id: "1", shop: "", orders: 5, price: 5, v: axis(0) }, { id: "2", shop: "undefined", orders: 5, price: 5, v: axis(0) }]).stores, 0);
});

test("the two lines of the eye and its reading budget are the ones read by eye on 4.12", () => {
  assert.equal(EYE.model, "Xenova/mobileclip_s0");
  assert.ok(EYE.near < EYE.same && EYE.same <= 0.95 && EYE.near >= 0.5);
  assert.ok(EYE.wow > 0 && EYE.wow < 1);
  assert.equal(WOW_LABELS.filter((l) => l.kind === "wow").length, WOW_LABELS.filter((l) => l.kind === "plain").length, "the two families are of one size");
  for (const l of WOW_LABELS) assert.ok(!/\b(tiktok|viral|trend|hit|best)\b/i.test(l.text), "a description says what a thing is, never that it will sell");
  assert.equal(new Set([...WOW_KNOWN.hits, ...WOW_KNOWN.plain]).size, 40);
  // The owner's own examples of a basic product (3.12): a scarf, socks, an ordinary clip, a laptop.
  for (const w of ["scarf", "socks", "clip", "laptop"]) assert.ok(WOW_KNOWN.plain.some((n) => n.includes(w)), w);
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
  assert.deepEqual([japanese.name, japanese.named, japanese.queries, japanese.why], ["night light", "picture", ["night light"], "not_english"]);
  assert.deepEqual(questionsOf({ title: "The 10 Best Gadgets of 2026" }).queries, []);
  // The store's own product phrases: shared by enough listings, each naming a thing, once.
  const titles = [...Array.from({ length: 6 }, () => "2026 New Cute Capybara Night Light Bedroom Lamp Gift"), ...Array.from({ length: 5 }, () => "Silicone Soap Dish Drain Holder Bathroom"), "One Lonely Listing Title"];
  const v = kindVocab(titles, { phrasesOf, namesAThing, keyOf, min: 5 });
  assert.ok(v.length > 0 && v.every((p) => p.split(" ").length === 2));
  assert.ok(!v.some((p) => /lonely/.test(p)));
});

test("the eye's pass: every picture is read once, the state holds vectors and numbers only, and the log names nothing", async () => {
  const items = {
    "https://www.odditymall.com/cube/": { t: "A squishy stress cube", d: TODAY, seen: TODAY, door: "odditymall", img: "https://www.odditymall.com/cube.jpg" },
    "https://www.core77.com/chair/": { t: "An office chair", d: TODAY, seen: TODAY, door: "core77", img: "https://www.core77.com/chair.jpg" },
    "https://toybook.com/no-picture/": { t: "Fidget toy of the year", d: TODAY, seen: TODAY, door: "toybook" },
    "https://www.makuake.com/project/old/": { t: "old", d: "2026-11-01", seen: "2026-11-01", door: "makuake", img: "https://www.makuake.com/old.jpg" },
  };
  const mine = { launches: { items } };
  const pictures = { "https://www.odditymall.com/cube.jpg": axis(0), "https://www.core77.com/chair.jpg": axis(2), "https://ae01.alicdn.com/kf/same.jpg_350x350.jpg": axis(0, 1, 0.1), "https://ae01.alicdn.com/kf/other.jpg_350x350.jpg": axis(6) };
  const asked = [];
  const eye = {
    model: "test-eye",
    picture: async (url) => { asked.push(url); if (!pictures[url]) throw new Error("http_404"); return { v: pictures[url], bytes: new Uint8Array([1, 2, 3]) }; },
    texts: async (list) => list.map((s) => (/squish|fidget|slime|toy|pop|capsule|blind|plush|glow|magnetic|puzzle|kawaii|novelty|trick|craft|sticky|wind|bath|party|desk decoration|stationery|gadget with|pet toy/.test(s) ? axis(0) : axis(2))),
    small: async () => "c21hbGw=",
  };
  const lc = { rows: [{ link: "https://www.odditymall.com/cube/", door: "odditymall", title: "A squishy stress cube", name: "squishy stress cube", a: { similar: 2, pages: 1, listings: 2, stores: 2, orders: 70 } }], listed: new Map([["https://www.odditymall.com/cube/", [{ id: "11", title: "squishy stress cube toy", shop: "501", orders: 50, price: 12, image: "//ae01.alicdn.com/kf/same.jpg" }, { id: "12", title: "stress cube squishy keychain", shop: "502", orders: 20, price: 9, image: "https://ae01.alicdn.com/kf/other.jpg" }, { id: "13", title: "not the store's own host", shop: "503", orders: 1, price: 1, image: "https://example.com/x.jpg" }]]]) };
  const lines = [];
  const look = await lookPass({ mine, lc, today: TODAY, eye, log: (s) => lines.push(s) });
  assert.equal(look.on, true);
  // The story's own picture decides: of the two listings that hold the name, one shows the same object.
  assert.deepEqual([items["https://www.odditymall.com/cube/"].p.state, items["https://www.odditymall.com/cube/"].p.listings, items["https://www.odditymall.com/cube/"].p.stores, items["https://www.odditymall.com/cube/"].p.orders, items["https://www.odditymall.com/cube/"].p.whole], ["READ", 1, 1, 50, true]);
  assert.ok(!asked.includes("https://example.com/x.jpg"), "a listing photo outside the store's own hosts was asked");
  assert.ok(!asked.includes("https://www.makuake.com/old.jpg"), "a story older than 14 days was read");
  // The wow share of each story, by its picture, or by its English title when its feed carries none.
  const by = Object.fromEntries(look.stories.map((s) => [s.link, s]));
  assert.ok(by["https://www.odditymall.com/cube/"].wow.pass && !by["https://www.core77.com/chair/"].wow.pass);
  assert.ok(by["https://toybook.com/no-picture/"].byTitle && by["https://toybook.com/no-picture/"].wow.pass);
  // A second pass reads no story's picture again.
  const before = asked.length;
  await lookPass({ mine, lc: { rows: [], listed: new Map() }, today: TODAY, eye, log: () => {} });
  assert.equal(asked.length, before);
  // The state: vectors and numbers. No picture bytes, no small copy; those are the view's alone.
  const kept = JSON.stringify(mine);
  assert.ok(!kept.includes("c21hbGw="), "a small copy of a picture is in the hunter's state");
  assert.deepEqual(unpackVec(packVec(axis(3))).map((x) => Math.round(x)), axis(3).map((x) => Math.round(x)));
  assert.equal(look.pairs[0].thumb, "c21hbGw=");
  // The log: counts only.
  for (const l of lines) assert.ok(!/squishy|stress cube|chair|odditymall|core77|https?:/i.test(l), `the log names something: ${l}`);
  // Without the model nothing is read and nothing changes.
  const off = await lookPass({ mine: { launches: { items: {} } }, lc, today: TODAY, eye: null, log: () => {} });
  assert.deepEqual(off, { on: false });
});
