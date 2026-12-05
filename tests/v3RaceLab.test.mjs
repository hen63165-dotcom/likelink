// 🎯 The race lab (radar-v3/lib/raceLab.js; the owner, 5.12: "aim it, then sharpen it… without lying, and give
// me one real report"): among the names nobody has heard of yet, which rule finds the ones that take off? These
// tests pin what an early name is (new, few stores of the pool listing it by that morning, a proxy said as one),
// that no morning sees its future (the learner included), that a rule is chosen on the earlier half and graded
// on the later half only, and that the log prints totals only.
import test from "node:test";
import assert from "node:assert/strict";
import { LAB_RULES, RACE_LAB, labLines, labRun, labTotals, labVerdict, morningRows, priceAt, sellersByName } from "../radar-v3/lib/raceLab.js";

const D0 = Date.parse("2026-11-01T00:00:00Z");
const day = (i) => new Date(D0 + i * 86_400_000).toISOString().slice(0, 10);
const series = (n, f) => Array.from({ length: n }, (_, i) => [day(i), Math.round(f(i))]);
const SECOND = ["Velvet", "Marble", "Linen", "Thistle", "Amber", "Coral", "Ivory", "Indigo", "Saffron", "Juniper", "Willow", "Hazel", "Basil", "Clover", "Fennel", "Garnet", "Opal", "Topaz", "Jasper", "Onyx", "Cobalt", "Russet", "Sienna", "Umber", "Ochre", "Teal", "Mauve", "Lilac", "Fawn", "Sable"];
const WORDS = ["Capybara", "Mochi", "Jellyfish", "Cloud", "Frog", "Bunny", "Tulip", "Mushroom", "Otter", "Panda", "Koala", "Sloth", "Turtle", "Lemon", "Cactus", "Comet", "Pebble", "Acorn", "Walrus", "Puffin", "Meerkat", "Quokka", "Narwhal", "Axolotl", "Hedgehog", "Lychee", "Peony", "Dahlia", "Orchid", "Maple"];

function world({ days = 40 } = {}) {
  const pool = {};
  const items = {};
  let n = 0;
  const add = (title, f, { first = 0, shop } = {}) => { const id = String(5_200_000_000 + n++); pool[id] = { id, title, first: day(first), shop: shop || `88${n}771` }; items[id] = series(days, f); return id; };
  const ids = { takeoff: [], plain: [], crowded: [], old: [] };
  // New names, each its own: a third take off (they start slow, then speed up from day 18: speeding sees it first).
  WORDS.forEach((w, s) => {
    const takes = s % 3 === 0;
    ids[takes ? "takeoff" : "plain"].push(add(`${w} ${SECOND[s]}`, (i) => (takes && i >= 18 ? 20 * 1.12 ** 18 * 1.3 ** (i - 18) : 20 * 1.12 ** Math.min(i, 18) * (1 + 0.004 * Math.max(0, i - 18)))));
  });
  // A crowded name: six stores list it (not early, whatever its pace).
  for (let s = 0; s < 6; s++) ids.crowded.push(add("Ribbed Sock Crew", (i) => 15 * 1.2 ** Math.min(i, 30)));
  // Old, big, fast listings: the simple ranking's picks, never new.
  for (let s = 0; s < 6; s++) ids.old.push(add(`Wireless Earbud Case ${s}`, (i) => 500 * 1.16 ** i));
  return { pool, items, ids };
}

test("an early name: new, a name few stores of the pool list by that morning; the proxy counts stores, never items", () => {
  const w = world();
  const names = sellersByName(w.pool);
  const crowded = names.nameOf.get(w.ids.crowded[0]);
  assert.ok(crowded);
  assert.equal(names.sellersAt(crowded, day(20)), 6);
  assert.equal(names.sellersAt(crowded, "2026-10-01"), 0, "a store listing after the morning does not count");
  const rows = morningRows(w, day(20), { h: 7, line: 100 }, names);
  const by = new Map(rows.map((r) => [r.id, r]));
  assert.ok(w.ids.takeoff.every((id) => by.get(id)?.early === true));
  assert.ok(w.ids.crowded.every((id) => by.get(id)?.early === false), "six stores: never early");
  assert.ok(w.ids.old.every((id) => by.get(id)?.early === false), "never new: never early");
});

test("no morning sees its future: changing what came after a morning leaves that morning as it was", () => {
  const w = world();
  const fake = () => null; // no learner: the test of the future is about the rows
  const a = labRun(w, day(39), { h: 7, line: 100 }, { learn: fake });
  const later = structuredClone(w);
  for (const id of Object.keys(later.items)) later.items[id] = later.items[id].map(([d, v]) => [d, d > day(25) ? v * 7 : v]);
  const b = labRun(later, day(39), { h: 7, line: 100 }, { learn: fake });
  const pick = (rows) => rows.filter((r) => r.d <= day(18)).map((r) => ({ d: r.d, nEarly: r.nEarly, picks: Object.fromEntries(LAB_RULES.filter((x) => x !== "learned").map((x) => [x, r.v[x].k])) }));
  assert.deepEqual(pick(a), pick(b));
  // The learner is asked only with the morning it may know.
  const seen = [];
  labRun(w, day(39), { h: 7, line: 100 }, { learn: (items, h, d) => { seen.push(d); return null; } });
  assert.ok(seen.length > 0);
  assert.ok(seen.every((d, i) => i === 0 || d > seen[i - 1]));
});

test("the walk-forward: chosen on the earlier half, graded on the later half against the early base rate", () => {
  const w = world();
  const rows = labRun(w, day(39), { h: 7, line: 100 }, { learn: () => null });
  assert.ok(rows.length >= 6);
  assert.ok(rows.every((r) => r.nEarly >= RACE_LAB.minEarly));
  const v = labVerdict(rows);
  assert.ok(LAB_RULES.includes(v.chosen));
  assert.ok(v.splitAt > v.from && v.splitAt <= v.to);
  const late = v.late.per[v.chosen];
  assert.equal(late.of, labTotals(rows.slice(Math.floor(rows.length / 2))).per[v.chosen].of);
  assert.equal(v.aims, late.p !== null && late.p <= 0.05);
  // Every hit is timed against the simple ranking: the same morning, later, or never.
  for (const part of [v.early, v.late]) for (const id of LAB_RULES) { const x = part.per[id]; assert.equal(x.vsRanking.same + x.vsRanking.later + x.vsRanking.never, x.hits); }
  // The simple ranking writes its five every morning from the whole pool, early or not.
  assert.equal(v.late.rank.of, RACE_LAB.k * (rows.length - Math.floor(rows.length / 2)));
  assert.ok(v.late.rank.early <= v.late.rank.of);
});

test("the log prints totals only, the proxy said as one", () => {
  const w = world();
  const rows = labRun(w, day(39), { h: 7, line: 100 }, { learn: () => null });
  const text = labLines("7 days doubled", rows, labVerdict(rows)).join("\n");
  assert.match(text, /a proxy: the real market and world check cannot be replayed/);
  assert.match(text, /chosen on the earlier half/);
  assert.doesNotMatch(text, /capybara|mochi|velvet|marble|sock|earbud/i);
  for (const id of Object.keys(w.pool)) assert.doesNotMatch(text, new RegExp(id));
  assert.deepEqual(labLines("x", [], labVerdict([])), ["race lab x: no morning with enough early names yet"]);
});

test("the four rules of 5.12: a price from the radar's own record that morning, never a later one; categories learned only from known outcomes", () => {
  assert.equal(priceAt({ 7: [[day(1), 30], [day(5), 20], [day(9), 10]] }, "7", day(6)), 20);
  assert.equal(priceAt({}, "7", day(6)), null);
  const w = world();
  // A price record: the takeoffs cheap, the plain ones dear (each its own price every morning).
  w.prices = {};
  for (const id of w.ids.takeoff) w.prices[id] = Array.from({ length: 40 }, (_, i) => [day(i), 9]);
  for (const id of w.ids.plain) w.prices[id] = Array.from({ length: 40 }, (_, i) => [day(i), 90]);
  const rows = labRun(w, day(39), { h: 7, line: 100 }, { learn: () => null });
  for (const r of rows) for (const id of ["cheap", "rated", "young", "kind-rate"]) assert.ok(r.v[id].k <= RACE_LAB.k, id);
  const v = labVerdict(rows);
  assert.ok(["cheap", "rated", "young", "kind-rate"].every((id) => LAB_RULES.includes(id)));
  assert.ok(v.late.per.cheap.hits >= v.late.per.pace.hits, "the cheap takeoffs come first when the price record says so");
  // No future price: changing the record after a morning leaves that morning's picks as they were.
  const later = structuredClone(w);
  for (const id of Object.keys(later.prices)) later.prices[id] = later.prices[id].map(([d, p]) => [d, d > day(25) ? 1 : p]);
  const a = labRun(w, day(39), { h: 7, line: 100 }, { learn: () => null }).filter((r) => r.d <= day(18)).map((r) => r.v.cheap);
  const b = labRun(later, day(39), { h: 7, line: 100 }, { learn: () => null }).filter((r) => r.d <= day(18)).map((r) => r.v.cheap);
  assert.deepEqual(a, b);
});
