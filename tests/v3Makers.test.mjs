// 🐣 Where a cheap fun thing is designed (radar-v3: the makers' doors, 5.12).
// The eye's first runs showed that a "new" product the press wrote about was already sold in thousands
// on the marketplace: a copy of a design house's own product. So the hunter reads the design houses,
// makers and small chains themselves: each shop's own products' feed (after its own robots.txt), and
// only the shops whose own terms of use hold no sentence against automated reading (read on a runner,
// Actions run 47456978209). A shop lists everything it sells, so its first reading only fills the
// memory; from then on a product is new the morning the hunter first sees it.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { LAUNCHES, MAKER, NAME_SOLD, SOLD_VERDICTS, STORY, doorRecord, feedPriceIls, makerTitle, mergeLaunches, parseLaunches, storyRefusal, storyVerdict } from "../radar-v3/lib/hunter.js";
import { sameObject } from "../radar-v3/lib/eye.js";
import { questionsOf } from "../radar-v3/lib/naming.js";
import { BORN } from "../scripts/radar-v3/doors-born.mjs";

const TODAY = "2026-12-05";
const day = (n) => new Date(Date.parse(`${TODAY}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
const entry = (handle, title, published, price = "12.00", cur = "USD") => `<entry><id>https://shop.example/products/${handle}</id><published>${published}T10:00:00+02:00</published><updated>${published}T10:00:00+02:00</updated><link rel="alternate" type="text/html" href="https://www.genuinefred.com/products/${handle}"/><title>${title}</title><s:type>Kitchen</s:type><s:vendor>Fred</s:vendor><summary type="html"><![CDATA[<table><tr><td><img width="600" src="https://cdn.shopify.com/s/files/1/0001/${handle}.jpg"></td><td>A small fun thing.</td></tr></table>]]></summary><s:variant><title>Default</title><s:price currency="${cur}">${price}</s:price></s:variant></entry>`;
const feedOf = (...entries) => `<?xml version="1.0"?><feed xmlns="http://www.w3.org/2005/Atom" xmlns:s="http://jadedpixel.com/-/spec/shopify">${entries.join("")}</feed>`;

test("the makers' doors: a shop's own products' feed, and never a shop whose own terms forbid automated reading", () => {
  const makers = LAUNCHES.doors.filter((d) => d.kind === "maker");
  assert.equal(makers.length, 11);
  for (const d of makers) {
    assert.equal(d.feed, "/collections/all.atom");
    assert.match(d.site, /^https:\/\/[a-z0-9.-]+$/);
    assert.ok(BORN.some(([, site]) => site === d.site), `${d.id} was probed (its robots.txt and its terms) before it was connected`);
  }
  // Their own terms of use forbid robots, spiders and automated collection (quoted in the run's log): never a door.
  // (Kikkerland's terms were not found at all: unread terms are not a yes.)
  // (BigMouth answered the probe and then refused the hunter's own run twice, HTTP 403: not asked again.)
  // A door is told by its own host, whole (never by a piece of its address).
  const hostOf = (d) => new URL(d.site).hostname.replace(/^www\./, "");
  const isDoor = (host) => LAUNCHES.doors.some((d) => hostOf(d) === host || hostOf(d).endsWith(`.${host}`));
  assert.ok(isDoor("genuinefred.com") && isDoor("monkeybusiness.co.il"));
  for (const closed of ["ototodesign.com", "peleg-design.com", "daisous.com", "notebooktherapy.com", "kikkerland.com", "bigmouthinc.com"]) assert.ok(!isDoor(closed), closed);
  assert.deepEqual([MAKER.freshDays, MAKER.maxOriginalIls], [3, 300]);
  // A shop that resells other makers' goods is not a place a thing is born (the owner, 5.12, over a keychain
  // of a famous bear: "isn't the market saturated already?"): connected for one morning, taken out the same day.
  for (const reseller of ["kawaiipenshop.com", "blippo.com", "stationerypal.com"]) assert.ok(!isDoor(reseller), reseller);
  // A shop that prints the buyer's name on plain goods is not one either (5.12, the history test's two
  // readings: eleven of its eleven products asked about were made-to-order gifts, none past the wow gate).
  assert.ok(!isDoor("animicausa.com"));
  for (const t of ["Personalized Scented Soy Wax Candle Thank You Candle", "Personalised King of Clubs Notebook", "Custom Name Necklace", "Monogrammed Tote", "Engraved Wooden Spoon", "Mug With Your Photo", "名入れ ボールペン"]) assert.equal(storyRefusal(t), "made_to_order", t);
  for (const t of ["Personalized Snowflake Ornament", "Gingerbread Man Spoon Rest", "Reindeer Tape Dispenser"]) assert.equal(storyRefusal(t), "seasonal", t);
  // …and ordinary words stay ordinary: a custom of a place, a person, a name tag for luggage.
  for (const t of ["Ravioli Pasta Shaped Spoon Rest", "Donkey Memo Holder", "Gummy Bear Pen Pot", "Luggage Name Tag Frog", "Customs Stamp Sticker Set"]) assert.equal(storyRefusal(t), null, t);
  // …and what such a door left in the memory leaves with it.
  const left = mergeLaunches({ items: { "https://kawaiipenshop.com/products/x": { t: "A bear keychain", d: TODAY, seen: TODAY, door: "kawaiipenshop" }, "https://www.genuinefred.com/products/y": { t: "Crab Spoon Rest", d: TODAY, seen: TODAY, door: "fred" } }, days: [TODAY] }, "fred", [], TODAY).state;
  assert.deepEqual(Object.keys(left.items), ["https://www.genuinefred.com/products/y"]);
  // The README says which shops are closed by their own words.
  assert.match(readFileSync("radar-v3/README.md", "utf8"), /OTOTO[\s\S]{0,200}terms/);
});

test("a shop's feed entry: the product's name without its maker's name, its picture, its day and its own price", () => {
  const got = parseLaunches(feedOf(entry("tea-rex", "Fred Tea Rex Tea Infuser", day(-1), "12.00"), entry("lamp", "Big Lamp", day(-200), "120.00", "GBP")), TODAY);
  assert.deepEqual(got[0], { title: "Fred Tea Rex Tea Infuser", link: "https://www.genuinefred.com/products/tea-rex", d: day(-1), img: "https://cdn.shopify.com/s/files/1/0001/tea-rex.jpg", p: 44 });
  assert.equal(got[1].p, 564);
  assert.equal(feedPriceIls("<s:price currency=\"XXX\">5</s:price>"), null);
  assert.equal(feedPriceIls("<title>no price</title>"), null);
  // The maker's own name is never part of the product's name.
  const st = mergeLaunches({}, "fred", got, TODAY).state;
  assert.equal(st.items["https://www.genuinefred.com/products/tea-rex"].t, "Tea Rex Tea Infuser");
});

test("a shop's first reading only fills the memory; from then on a product is new the morning it is first seen", () => {
  const first = parseLaunches(feedOf(entry("new-this-week", "Squish Dumpling Timer", day(-2)), entry("old-a", "Crab Spoon Rest", day(-200)), entry("old-b", "Dino Taco Holder", day(-30))), TODAY);
  const a = mergeLaunches({}, "fred", first, TODAY);
  // Published in the last days: new this morning. The rest: remembered as seen long ago, never asked about as news.
  assert.equal(a.fresh, 1);
  const it = a.state.items;
  assert.equal(it["https://www.genuinefred.com/products/new-this-week"].seen, TODAY);
  assert.equal(it["https://www.genuinefred.com/products/old-a"].seen, day(-200));
  assert.equal(it["https://www.genuinefred.com/products/old-b"].seen, day(-30));
  assert.deepEqual(a.state.seeded, { fred: TODAY });
  // The next morning a product appears that the shop dates long ago (a re-listing, a date the shop set itself):
  // it is new by the hunter's own first sight, whatever the shop's date says.
  const second = [...first, ...parseLaunches(feedOf(entry("just-added", "Wobble Penguin Stamp", day(-90))), day(1))];
  const b = mergeLaunches(a.state, "fred", second, day(1));
  assert.equal(b.fresh, 1);
  assert.equal(b.state.items["https://www.genuinefred.com/products/just-added"].seen, day(1));
  assert.equal(b.state.items["https://www.genuinefred.com/products/old-a"].seen, day(-200), "an old product stays old");
  assert.deepEqual(b.state.seeded, { fred: TODAY });
  // A press door is unchanged: its entries are news by their nature.
  const press = mergeLaunches({}, "yankodesign", [{ title: "A thing", link: "https://www.yankodesign.com/a/", d: day(-40) }], TODAY);
  assert.equal(press.state.items["https://www.yankodesign.com/a/"].seen, TODAY);
  assert.equal(press.state.seeded, undefined);
});

test("a name is a question only when the store's own answer for it holds things of the story's kind (5.12)", () => {
  const v = (x) => [x, 1 - x, 0];
  const rows = [
    // What the store answered for the NAME itself: nothing like the story.
    { id: "1", shop: "111", orders: 5, price: 10, vs: [[0, 1, 0]], named: false, own: true },
    // What it answered for a kind: three things of the story's kind.
    { id: "2", shop: "222", orders: 5, price: 10, vs: [v(0.7)], named: false },
    { id: "3", shop: "333", orders: 5, price: 10, vs: [v(0.7)], named: false },
    { id: "4", shop: "444", orders: 5, price: 10, vs: [v(0.7)], named: false },
  ];
  const p = sameObject([[1, 0, 0]], rows, { rules: { same: 0.99, near: 0.95, confirm: 0.9, kin: 0.6 } });
  assert.deepEqual([p.kin, p.kinOwn, p.ownRead], [3, 0, 1]);
  const none = { d: TODAY, name: "expert toys mark", similar: 0, listings: 0, stores: 0, orders: 0, price: null, quiet: "QUIET", pages: 1 };
  assert.equal(storyVerdict(none, none, { ...p, state: "READ", asked: 3 }, { named: "picture-words" }), "UNCLEAR");
  // The press word gate: a review is about a product someone already sells; "by <a person>" is a person's line.
  // Since 6.12 the store gate's identity check reads "CrunchLabs" (a capital inside a word) as the maker's label first.
  assert.equal(storyRefusal("Expert Review: Moose Toys' CrunchLabs by Mark Rober — The Crunchinator"), "brand");
  assert.equal(storyRefusal("Expert Review: The Crunchinator"), "not_a_thing");
  assert.equal(storyRefusal("Stacking Robot Game by Mark Rober"), "brand");
  assert.equal(storyRefusal("Wobble Penguin Stamp"), null);
});

test("what the makers' first real reading showed, replayed on its own titles (5.12, run 47459445343)", () => {
  // A shop writes "Kind - Variant": the variant is the product. Three new products had been asked about
  // as "ballpoint pen" and "pencil sharpener", because the dash's tail was dropped as a site's name.
  assert.equal(makerTitle("Ballpoint pen - Bendable flower"), "Bendable flower Ballpoint pen");
  assert.equal(makerTitle("Pencil sharpener - Tiger"), "Tiger Pencil sharpener");
  assert.equal(makerTitle("Press me toy - Dice"), "Dice Press me toy");
  // A note about a pack, a size or a language is no part of the name.
  assert.equal(makerTitle("Finger Pigs - Set of 4"), "Finger Pigs");
  assert.equal(makerTitle("Bird magnetic bookmarks - 4 pcs"), "Bird magnetic bookmarks");
  assert.equal(makerTitle("A6 book journal - English"), "A6 book journal");
  assert.equal(makerTitle("Sticker - Cat - 3 pcs"), "Cat Sticker");
  assert.equal(makerTitle("Tea Rex Tea Infuser"), "Tea Rex Tea Infuser");
  // The memory keeps the name read that way (a maker's door only; a press title's dash is its site's name).
  const got = mergeLaunches({}, "flyingtiger", parseLaunches(feedOf(entry("pen", "Ballpoint pen - Bendable flower", day(-1), "2.00", "EUR")), TODAY), TODAY).state;
  assert.equal(Object.values(got.items)[0].t, "Bendable flower Ballpoint pen");
  const press = mergeLaunches({}, "yankodesign", [{ title: "A lamp that folds - Yanko Design", link: "https://www.yankodesign.com/b/", d: day(-1) }], TODAY).state;
  assert.equal(Object.values(press.items)[0].t, "A lamp that folds - Yanko Design");

  // A keychain of a famous bear read "early" by the store and the eye, and only the world's reading held
  // it back; a pencil was asked about by its maker's brand. The small-goods shops' characters and the
  // stationery makers' own brands are refused by their words, in English and in Japanese.
  for (const t of ["Winnie the Pooh Triple Acrylic Keychain - Pooh & Piglet", "Winnie the Pooh Mini Ring Memo Pad", "Kokuyo Campus Magic Fit Mechanical Pencil", "Uni Posca PC-3M Shimmer Paint Markers Set", "The Powerpuff Girls B6 Ring Notebook", "Kuromi Pen Pouch", "Lilo & Stitch plush", "ガチャ「スポンジ・ボブ teary eyes」12月上旬発売"]) assert.equal(storyRefusal(makerTitle(t)), "brand", t);
  // Ordinary words that are also a name stay ordinary.
  for (const t of ["Campus notebook", "Mini Stitch Marker Set", "Frozen yogurt squishy", "Glitter Transparent Pull-Out Sticky Notes", "Corduroy Pop Up Pencil Case Pouch", "Dice Press me toy"]) assert.equal(storyRefusal(t), null, t);
});

test("a door's own record: a shop most of whose new products the marketplace already sells is asked last", () => {
  const asked = (door, verdict, n, extra = {}) => Object.fromEntries(Array.from({ length: n }, (_, k) => [`https://x.example/${door}/${verdict}/${k}`, { t: "a thing", door, seen: TODAY, auto: { d: TODAY, verdict, m: { stores: 1 }, ...extra } }]));
  const state = { items: { ...asked("resellerA", "KNOWN", 5), ...asked("resellerA", "MANY_ORDERS", 3), ...asked("resellerA", "EARLY", 2), ...asked("designB", "KNOWN", 3), ...asked("designB", "AHEAD", 4), ...asked("designB", "UNCLEAR", 3), ...asked("youngC", "KNOWN", 4), ...asked("handD", "KNOWN", 12, { hand: "a name" }) } };
  const r = doorRecord(state);
  assert.deepEqual(r.resellerA, { asked: 10, sold: 8, resold: true });
  assert.deepEqual(r.designB, { asked: 10, sold: 3, resold: false });
  // Too few stories asked to say anything; a story a person named says nothing about the door's own choice.
  assert.deepEqual(r.youngC, { asked: 4, sold: 4, resold: false });
  assert.equal(r.handD, undefined);
  // The picture alone is a doubt, never a fact (5.12, read by eye: of ten products whose listings the eye
  // called "surely the same object", one was): a door is judged by the name's own answers only.
  const byEye = doorRecord({ items: { ...asked("shopE", "LOOKS_SOLD", 5, { p: { stores: 7 } }), ...asked("shopE", "LOOKS_SELLING", 5) } });
  assert.deepEqual(byEye.shopE, { asked: 10, sold: 0, resold: false });
  assert.deepEqual(NAME_SOLD, ["KNOWN", "MANY_STORES", "MANY_ORDERS"]);
  assert.ok(SOLD_VERDICTS.includes("LOOKS_SOLD") && !SOLD_VERDICTS.includes("EARLY") && !SOLD_VERDICTS.includes("UNCLEAR"));
  // The story pass uses it for the order of asking only.
  const src = readFileSync("scripts/radar-v3/look.mjs", "utf8");
  assert.match(src, /resold\(x\) - resold\(y\) \|\| byMargin\(x, y\)/);
});

test("a maker's product is asked by its whole name, and a name most of whose listings show something else is a kind's name (5.12, dry run 47463194958)", () => {
  // The picture's choice of three words dropped the word that makes the product: a butterfly-topped pen was
  // asked as "topper ballpoint pen", and twelve other pens with toppers made it read "early".
  const q = questionsOf({ title: "Butterfly topper Ballpoint pen", product: true, words: ["topper", "ballpoint", "pen"], kinds: [{ phrase: "signature pen" }] });
  assert.deepEqual([q.name, q.named, q.queries], ["butterfly topper ballpoint pen", "title", ["butterfly topper ballpoint pen", "topper ballpoint pen", "signature pen"]]);
  assert.equal(questionsOf({ title: "Spiral notebook with sticky tabs and pen", product: true }).name, "spiral notebook sticky tabs pen");
  // A press headline is still read the old way (the picture chooses its words).
  assert.equal(questionsOf({ title: "This butterfly pen folds flat for travel", words: ["butterfly", "pen", "travel"] }).named, "picture-words");
  // The story pass and the history test ask a maker's door that way.
  assert.match(readFileSync("scripts/radar-v3/look.mjs", "utf8"), /product: MAKER_DOORS\.has\(x\.it\.door\)/);

  // The eye counts, of the read listings that hold the name, how many look like the story.
  const v = (x) => [x, Math.sqrt(1 - x * x), 0];
  const rows = [...Array.from({ length: 3 }, (_, k) => ({ id: `a${k}`, shop: String(500 + k), orders: 9, price: 9, vs: [v(0.72)], named: true, own: true })), ...Array.from({ length: 7 }, (_, k) => ({ id: `b${k}`, shop: String(600 + k), orders: 9, price: 9, vs: [v(0.5)], named: true, own: true }))];
  const p = sameObject([[1, 0, 0]], rows);
  assert.deepEqual([p.named.listings, p.named.stores, p.namedRead], [3, 3, 10]);

  // The morning's real numbers, replayed: 12 of the 40 listings that held the name looked a little like it.
  assert.equal(STORY.nameShare, 0.5);
  const m1 = { d: TODAY, name: "topper ballpoint pen", similar: 82, listings: 40, stores: 40, orders: 161, price: 14.9, quiet: "QUIET", pages: 1 };
  const p1 = { state: "READ", asked: 3, read: 55, unread: 0, listings: 0, stores: 0, orders: 0, price: null, maybeListings: 1, maybeStores: 1, maybeOrders: 13, named: { listings: 12, stores: 12, orders: 81, price: 10.79 }, namedRead: 40, kin: 51, kinOwn: 30, ownRead: 40, best: 0.749 };
  assert.equal(storyVerdict(m1, m1, p1, { named: "picture-words" }), "NAME_ONLY");
  // A name whose own listings look like the product stays early (29 of 30, the same morning).
  const m2 = { d: TODAY, name: "acrylic bear keychain", similar: 32, listings: 30, stores: 6, orders: 291, price: 7.19, quiet: "QUIET", pages: 1 };
  const p2 = { state: "READ", asked: 3, read: 55, unread: 0, listings: 15, stores: 4, orders: 179, price: 5.59, maybeListings: 21, maybeStores: 5, maybeOrders: 181, named: { listings: 29, stores: 6, orders: 267, price: 7.29 }, namedRead: 30, kin: 38, kinOwn: 31, ownRead: 31, best: 0.809 };
  assert.equal(storyVerdict(m2, m2, p2, { named: "picture-words" }), "EARLY");
  // A reading kept before the count existed is judged as it was then.
  assert.equal(storyVerdict(m1, m1, { ...p1, namedRead: undefined }, { named: "picture-words" }), "EARLY");
});
