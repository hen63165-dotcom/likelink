// 🏁 The lead lab (radar-v3/lib/leadLab.js; the owner, 5.12: "it has not been proven that it finds a product
// before everyone"): who named the products that later took off first — the radar's doors upstream of the
// orders, or the simple ranking? These tests pin how a winner, a door's day and the ranking's day are read,
// that precision is measured against the share of every name, and that the runner prints counts only.
import test from "node:test";
import assert from "node:assert/strict";
import { LEAD, binomTail, doorDays, leadRun, nameOf, rankingDays, winnersOf } from "../radar-v3/lib/leadLab.js";
import { leadLines } from "../scripts/radar-v3/edge-eval.mjs";

const D0 = Date.parse("2026-11-01T00:00:00Z");
const day = (i) => new Date(D0 + i * 86_400_000).toISOString().slice(0, 10);
const series = (n, f) => Array.from({ length: n }, (_, i) => [day(i), Math.round(f(i))]);

function world() {
  const pool = {};
  const items = {};
  let n = 0;
  const add = (title, f, first = 0) => { const id = String(3_000_000 + n++); pool[id] = { id, title, first: day(first), shop: `77${n}991` }; items[id] = series(20, f); return id; };
  // The winner: 20 orders, flat, then from day 10 it runs to well over 300.
  const win = add("Mini Capybara Squishy Toy", (i) => (i < 10 ? 20 : 20 * 1.6 ** (i - 9)));
  // Forty steady listings that race a little every day (they fill the ranking's top early on).
  for (let s = 0; s < 40; s++) add(`Plain Cable Organizer ${s}`, (i) => 150 + i * (5 + s));
  // Twenty quiet listings of other names.
  for (let s = 0; s < 20; s++) add(`Quiet Desk Lamp ${s}`, () => 60);
  const prelaunch = { ps: { "capybara squishy": { "1110001": day(2), "1110002": day(3), "1110003": day(4) }, "quiet desk": { "1110004": day(1), "1110005": day(2), "1110006": day(3) } } };
  const hauls = { "capybara squishy": { [day(6)]: ["c1"] } };
  const shopWords = { w: { "capybara squishy": { [day(12)]: 1 } } };
  return { pool, items, prelaunch, hauls, shopWords, win };
}

test("a winner, the day each door named it, and the day the simple ranking noticed it", () => {
  const w = world();
  const winners = winnersOf(w.pool, w.items);
  assert.deepEqual(winners.map((x) => x.id), [w.win]);
  assert.equal(winners[0].key, nameOf("Mini Capybara Squishy Toy"));
  const T = winners[0].T;
  assert.ok(T > day(10));
  const doors = doorDays(w);
  assert.equal(doors.get("capybara squishy").stores, day(4), "the third different store's day");
  assert.equal(doors.get("capybara squishy").creators, day(6));
  assert.equal(doors.get("capybara squishy").shops, day(12));
  const ranked = rankingDays(w.pool, w.items);
  assert.ok(ranked.get(w.win) > day(9), "the ranking sees it only once its orders move");
});

test("the reading: the stores door named the winner days before the takeoff and before the ranking; precision against the base", () => {
  const w = world();
  const r = leadRun(w);
  assert.equal(r.winners, 1);
  assert.equal(r.doors.stores.named, 1);
  assert.equal(r.doors.stores.beforeT, 1);
  assert.ok(r.doors.stores.leadT >= 7);
  assert.equal(r.doors.stores.beforeR, 1);
  // It named two pool names (the winner's and the lamp's), one of which won, against 1 winner name of 3.
  assert.equal(r.doors.stores.namesNamed, 2);
  assert.equal(r.doors.stores.namesWon, 1);
  assert.equal(r.doors.stores.basePct, Math.round((1 / r.poolNames) * 1000) / 10);
  assert.ok(r.doors.shops.beforeR <= r.doors.shops.named);
});

test("the one-sided binomial tail", () => {
  assert.equal(binomTail(0, 10, 0.1), 1);
  assert.ok(Math.abs(binomTail(1, 1, 0.25) - 0.25) < 1e-12);
  assert.ok(Math.abs(binomTail(2, 2, 0.5) - 0.25) < 1e-12);
  assert.ok(binomTail(5, 10, 0.1) < 0.002);
});

test("the runner prints counts only: never an item, a store or a name", () => {
  const w = world();
  const text = leadLines(leadRun(w)).join("\n");
  assert.doesNotMatch(text, /capybara|squishy|cable|lamp|desk/i);
  for (const id of Object.keys(w.pool)) assert.doesNotMatch(text, new RegExp(id));
  assert.match(text, new RegExp(`top ${LEAD.k}`));
});
