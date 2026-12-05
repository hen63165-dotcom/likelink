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
import { LAUNCHES, MAKER, feedPriceIls, mergeLaunches, parseLaunches, storyRefusal, storyVerdict } from "../radar-v3/lib/hunter.js";
import { sameObject } from "../radar-v3/lib/eye.js";
import { BORN } from "../scripts/radar-v3/doors-born.mjs";

const TODAY = "2026-12-05";
const day = (n) => new Date(Date.parse(`${TODAY}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
const entry = (handle, title, published, price = "12.00", cur = "USD") => `<entry><id>https://shop.example/products/${handle}</id><published>${published}T10:00:00+02:00</published><updated>${published}T10:00:00+02:00</updated><link rel="alternate" type="text/html" href="https://www.genuinefred.com/products/${handle}"/><title>${title}</title><s:type>Kitchen</s:type><s:vendor>Fred</s:vendor><summary type="html"><![CDATA[<table><tr><td><img width="600" src="https://cdn.shopify.com/s/files/1/0001/${handle}.jpg"></td><td>A small fun thing.</td></tr></table>]]></summary><s:variant><title>Default</title><s:price currency="${cur}">${price}</s:price></s:variant></entry>`;
const feedOf = (...entries) => `<?xml version="1.0"?><feed xmlns="http://www.w3.org/2005/Atom" xmlns:s="http://jadedpixel.com/-/spec/shopify">${entries.join("")}</feed>`;

test("the makers' doors: a shop's own products' feed, and never a shop whose own terms forbid automated reading", () => {
  const makers = LAUNCHES.doors.filter((d) => d.kind === "maker");
  assert.equal(makers.length, 16);
  for (const d of makers) {
    assert.equal(d.feed, "/collections/all.atom");
    assert.match(d.site, /^https:\/\/[a-z0-9.-]+$/);
    assert.ok(BORN.some(([, site]) => site === d.site), `${d.id} was probed (its robots.txt and its terms) before it was connected`);
  }
  // Their own terms of use forbid robots, spiders and automated collection (quoted in the run's log): never a door.
  // (Kikkerland's terms were not found at all: unread terms are not a yes.)
  for (const closed of ["ototodesign.com", "peleg-design.com", "daisous.com", "notebooktherapy.com", "kikkerland.com"]) assert.ok(!LAUNCHES.doors.some((d) => d.site.includes(closed)), closed);
  assert.deepEqual([MAKER.freshDays, MAKER.maxOriginalIls], [3, 300]);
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
  assert.equal(storyRefusal("Expert Review: Moose Toys' CrunchLabs by Mark Rober — The Crunchinator"), "not_a_thing");
  assert.equal(storyRefusal("Stacking Robot Game by Mark Rober"), "brand");
  assert.equal(storyRefusal("Wobble Penguin Stamp"), null);
});
