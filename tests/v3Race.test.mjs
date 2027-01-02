// 🏁 The early race (radar-v3/lib/race.js, scripts/radar-v3/race.mjs; the owner, 5.12: "why again and again…
// bring it to a real, verified gap at every stage, without lying"): who finds products that take off while the
// world is still quiet — the radar's way, the simple ranking, or chance? These tests pin how each side picks,
// that every pick of every side is read the same way on its day, how a pick is graded by the store later, the
// rule written before the first sheet (the radar leads only when its early hits beat the ranking's early hits on
// more mornings, sign test p ≤ 0.05, a quiet morning counted as its zero), and that the log prints counts only.
import test from "node:test";
import assert from "node:assert/strict";
import { RACE, addSheet, doorPool, fisherGreater, dueIds, earlyOf, gradeOf, raceLines, racePools, raceSheet, raceTables, reasonOf, recordReadings, recordWorld, worldDue, worldGradeOf, worldTables } from "../radar-v3/lib/race.js";
import { CORE_IDS, racePass } from "../scripts/radar-v3/race.mjs";
import { SUGGEST_HOST } from "../src/lib/growth/israelGap.js";

const D0 = Date.parse("2026-11-01T00:00:00Z");
const day = (i) => new Date(D0 + i * 86_400_000).toISOString().slice(0, 10);
const series = (n, f) => Array.from({ length: n }, (_, i) => [day(i), Math.round(f(i))]);
const TODAY = day(19);

function world() {
  const pool = {};
  const items = {};
  let n = 0;
  const add = (title, f) => { const id = String(4_100_000_000 + n++); pool[id] = { id, title, first: day(0) }; items[id] = series(20, f); return id; };
  const old = ["Wireless Earbuds Bluetooth", "Phone Holder Magnetic", "Ring Light Tripod", "Laptop Stand Aluminum", "Car Charger Fast", "Desk Organizer Wooden"]
    .map((t, s) => add(t, (i) => 400 * (1.25 - s * 0.005) ** i));
  const fresh = ["Capybara Squishy Toy", "Mochi Keychain Charm", "Jellyfish Lamp Night", "Cloud Humidifier Desk", "Frog Planter Pot", "Bunny Slippers Fluffy", "Tulip Lamp Glass", "Mushroom Lamp Mini"]
    .map((t, s) => add(t, (i) => 20 * (1.17 - s * 0.006) ** i));
  for (let s = 0; s < 10; s++) add(`Plain Cable Organizer ${s}`, (i) => 200 + i);
  add("Christmas Tree Ornament Ball", (i) => 20 * 1.2 ** i); // a holiday listing is never in the pool
  return { pool, items, old, fresh };
}

test("the pools: the ranking's fastest five, the radar's order of new listings, chance in the day's hash order", () => {
  const w = world();
  const p = racePools(w, TODAY);
  assert.equal(p.n, 24, "the holiday listing is left out");
  assert.equal(p.nNew, 8);
  assert.deepEqual(p.rank.map((r) => r.id), w.old.slice(0, 5), "the fastest weekly pace, no checks");
  assert.deepEqual(p.radar.map((r) => r.id), w.fresh, "new listings only, fastest first");
  assert.ok(p.radar.every((r) => r.isNew && r.key));
  assert.equal(p.chance.length, RACE.k);
  assert.deepEqual(racePools(w, TODAY).chance, p.chance, "the same morning draws the same five");
  assert.notDeepEqual(racePools(w, TODAY).chance.map((r) => r.id), racePools(w, day(18)).chance.map((r) => r.id));
  // A listing first read after the morning is not in that morning's pool.
  const later = { ...w, pool: { ...w.pool, 9999999999: { id: "9999999999", title: "Future Thing Gadget", first: day(25) } }, items: { ...w.items, 9999999999: series(20, () => 999) } };
  assert.equal(racePools(later, TODAY).n, 24);
});

test("early at the seal: the market open and the world quiet; unread is never early", () => {
  assert.equal(earlyOf({ unknown: true, reason: "UNKNOWN" }, null), true);
  assert.equal(earlyOf({ unknown: false, reason: "SATURATED" }, null), false);
  assert.equal(earlyOf({ unknown: true, reason: "UNKNOWN" }, "KNOWN_WORLD"), false);
  assert.equal(earlyOf({ unknown: false, reason: "NOT_CHECKED" }, null), null);
  assert.equal(earlyOf(null, null), null);
  assert.equal(earlyOf({ unknown: true, reason: "UNKNOWN" }, "WORLD_UNREAD"), null);
  assert.equal(reasonOf({ market: { unknown: true, reason: "UNKNOWN" }, worldWhy: null }), "EARLY");
  assert.equal(reasonOf({ market: { unknown: false, reason: "SATURATED" }, worldWhy: null }), "SATURATED");
  assert.equal(reasonOf({ market: { unknown: true, reason: "UNKNOWN" }, worldWhy: "SOLD_IN_WORLD" }), "SOLD_IN_WORLD");
  assert.equal(reasonOf({ market: { unknown: false, reason: "NOT_CHECKED" }, worldWhy: null }), "MARKET_UNREAD", "a fault is never a refusal");
  assert.equal(reasonOf({ market: { unknown: true, reason: "UNKNOWN" }, worldWhy: "WORLD_UNREAD" }), "WORLD_UNREAD");
});

test("the sheet: every side read the same way; the radar's way keeps only names read early, up to five", async () => {
  const w = world();
  const pools = racePools(w, TODAY);
  const saturated = pools.radar[0].key;
  const calls = [];
  const read = async (r) => {
    calls.push(r.key);
    if (r.key === saturated) return { market: { unknown: false, reason: "SATURATED", similar: 5400 }, worldWhy: null };
    if (pools.rank.some((x) => x.key === r.key)) return { market: { unknown: false, reason: "SATURATED", similar: 9000 }, worldWhy: "KNOWN_WORLD" };
    return { market: { unknown: true, reason: "UNKNOWN", similar: 300 }, worldWhy: null };
  };
  const s = await raceSheet(pools, TODAY, read);
  const radar = s.picks.filter((p) => p.side === "radar");
  assert.equal(radar.length, RACE.k);
  assert.ok(radar.every((p) => p.early === true));
  assert.ok(!radar.some((p) => p.id === pools.radar[0].id), "the saturated name is read and left out");
  assert.equal(s.tried, 6);
  assert.deepEqual(s.read, { SATURATED: 1, EARLY: 5 }, "why each name read was or was not early");
  const rank = s.picks.filter((p) => p.side === "rank");
  assert.equal(rank.length, RACE.k);
  assert.ok(rank.every((p) => p.early === false && p.market === "SATURATED" && p.world === "KNOWN_WORLD"));
  assert.equal(s.picks.filter((p) => p.side === "chance").length, RACE.k);
  assert.equal(new Set(calls).size, calls.length, "a name is read once a morning, whichever side picked it");
  assert.ok(s.picks.every((p) => Number.isFinite(p.base) && p.base >= RACE.minOrders && JSON.stringify(p.at) === "{}"));
});

const pick = (side, id, base, early, at = {}) => ({ side, id, name: null, base, pace: 0.1, early, market: "UNKNOWN", similar: 100, world: "BEFORE_THE_WORLD", at });

test("the book: once a morning, due picks read within their slack, a grade by the store's own orders", () => {
  // The 7- and 14-day schedule as written before the first sheet; the 3-day line added on 5.12 evening (beside the
  // rules) is pinned on its own in tests/v3RaceGated.test.mjs.
  const race = { ...RACE, horizons: [7, 14] };
  const s1 = { d: "2026-11-01", v: 1, n: 10, nNew: 3, tried: 3, picks: [pick("radar", "11", 10, true), pick("rank", "12", 50, false)] };
  let book = addSheet({}, s1, { race });
  book = addSheet(book, { ...s1, picks: [] }, { race });
  assert.equal(book.sheets.length, 1, "one sheet a morning");
  assert.deepEqual(dueIds(book, "2026-11-07", { race }), []);
  assert.deepEqual(dueIds(book, "2026-11-08", { race }).sort(), ["11", "12"]);
  book = recordReadings(book, { 11: 21 }, "2026-11-08", { race });
  assert.deepEqual(dueIds(book, "2026-11-09", { race }), ["12"], "a pick read once is not asked again");
  assert.deepEqual(dueIds(book, "2026-11-12", { race }), [], "past its slack a pick is left out");
  book = recordReadings(book, { 11: 999 }, "2026-11-09", { race });
  assert.equal(book.sheets[0].picks[0].at[7].orders, 21, "a reading is never written over");
  assert.equal(gradeOf(book.sheets[0].picks[0], "2026-11-01", 7, "2026-11-09"), "HIT", "doubled at 7 days");
  assert.equal(gradeOf({ base: 10, at: { 7: { d: "2026-11-08", orders: 19 } } }, "2026-11-01", 7, "2026-11-20"), "MISS");
  assert.equal(gradeOf({ base: 10, at: { 7: { d: "2026-11-05", orders: 99 } } }, "2026-11-01", 7, "2026-11-20"), "UNREAD", "a reading before the due day never grades");
  assert.equal(gradeOf({ base: 10, at: {} }, "2026-11-01", 7, "2026-11-10"), "OPEN", "still within its slack");
  assert.equal(gradeOf({ base: 10, at: {} }, "2026-11-01", 7, "2026-11-12"), "UNREAD");
  assert.equal(gradeOf({ base: 10, at: { 14: { d: "2026-11-15", orders: 15 } } }, "2026-11-01", 14, "2026-11-20"), "HIT", "+50% at 14 days");
  const old = addSheet(book, { ...s1, d: "2027-01-15" });
  assert.deepEqual(old.sheets.map((s) => s.d), ["2027-01-15"], "sheets past their days are dropped");
});

test("the rule: early hits against the ranking's early hits per morning, a quiet morning is the radar's zero", () => {
  const sheets = [];
  for (let i = 0; i < 6; i++) {
    const d = day(i + 7);
    // The radar's way: one early hit and one early miss. The ranking: two hits on names already known (not early).
    sheets.push({ d: day(i), v: 1, n: 40, nNew: 8, tried: 4, picks: [
      pick("radar", `${i}01`, 10, true, { 7: { d, orders: 25 } }), pick("radar", `${i}02`, 10, true, { 7: { d, orders: 11 } }),
      pick("rank", `${i}03`, 100, false, { 7: { d, orders: 300 } }), pick("rank", `${i}04`, 100, false, { 7: { d, orders: 250 } }),
      pick("chance", `${i}05`, 30, null, { 7: { d, orders: 30 } }),
    ] });
  }
  const t = raceTables({ sheets }, day(30))[7];
  assert.equal(t.mornings, 6);
  assert.deepEqual([t.early.wins, t.early.losses, t.early.ties], [6, 0, 0]);
  assert.equal(t.early.p, 0.0313, "two-sided: 2 × (1/2)^6");
  assert.equal(t.leads, true);
  assert.deepEqual([t.raw.wins, t.raw.losses], [0, 6], "its raw hits lost every morning, and that is printed too");
  assert.equal(t.side.radar.earlyHits, 6);
  assert.equal(t.side.rank.earlyHits, 0);
  assert.equal(t.side.rank.hits, 12);
  // Mornings the radar's way kept nothing while the ranking caught an early hit: each is a loss.
  const quiet = [...sheets, ...[6, 7, 8, 9, 10, 11, 12].map((i) => ({ d: day(i), v: 1, n: 40, nNew: 8, tried: 15, picks: [pick("rank", `${i}03`, 100, true, { 7: { d: day(i + 7), orders: 300 } })] }))];
  const q = raceTables({ sheets: quiet }, day(40))[7];
  assert.equal(q.mornings, 13);
  assert.deepEqual([q.early.wins, q.early.losses], [6, 7]);
  assert.equal(q.leads, false);
  // Before its due day a morning waits; an unread pick is left out and never counted as a miss.
  const open = raceTables({ sheets }, day(6))[7];
  assert.equal(open.mornings, 0);
  assert.ok(open.side.radar.open > 0);
  const unread = raceTables({ sheets: [{ ...sheets[0], picks: sheets[0].picks.map((p) => ({ ...p, at: {} })) }] }, day(20))[7];
  assert.equal(unread.side.radar.unread, 2);
  assert.equal(unread.side.radar.graded, 0);
  assert.equal(unread.mornings, 0);
});

// A network that answers the suggestion host (quiet everywhere, except the names it is told are searched) and the
// store's item reading.
function fakeNet({ searched = [], orders = {} } = {}) {
  const seen = { box: 0, store: 0 };
  const f = async (url, init = {}) => {
    const u = String(url);
    if (u === `${SUGGEST_HOST}/robots.txt`) return new Response("", { status: 404 });
    if (u.startsWith(`${SUGGEST_HOST}/complete/search`)) {
      seen.box++;
      const q = new URL(u).searchParams.get("q");
      const list = searched.includes(q) ? [`${q} tiktok`, `${q} amazon`, `${q} for kids`, `${q} set`] : [];
      return new Response(JSON.stringify([q, list]), { status: 200 });
    }
    if (init.method === "POST") {
      seen.store++;
      const ids = String(new URLSearchParams(String(init.body)).get("product_ids") || "").split(",");
      const product = ids.filter((id) => id in orders).map((id) => ({ product_id: id, lastest_volume: orders[id] }));
      return new Response(JSON.stringify({ aliexpress_affiliate_productdetail_get_response: { resp_result: { resp_code: 200, result: { products: { product } } } } }), { status: 200 });
    }
    return new Response("", { status: 404 });
  };
  return { f, seen };
}

test("the morning's pass: one sheet a day, read in the market and the world; later the due picks by item number; counts only in the log", async () => {
  const w = world();
  const env = { ALIEXPRESS_APP_KEY: "k", ALIEXPRESS_APP_SECRET: "s", ALIEXPRESS_TRACKING_ID: "t" };
  const pools = racePools(w, TODAY);
  const known = pools.radar[1].key;
  const net1 = fakeNet({ searched: [known] });
  const measure = async (name) => ({ check: { unknown: true, reason: "UNKNOWN", phrase: name, similar: 120 } });
  const logs = [];
  const mine = {};
  const t1 = await racePass({ mine, state: w, today: TODAY, net: true, env, fetchImpl: net1.f, log: (l) => logs.push(l), measure });
  assert.equal(mine.race.sheets.length, 1);
  const sheet = mine.race.sheets[0];
  const radar = sheet.picks.filter((p) => p.side === "radar");
  assert.equal(radar.length, RACE.k);
  assert.ok(!radar.some((p) => p.id === pools.radar[1].id), "a name the world searches is not the radar's pick");
  for (const p of sheet.picks.filter((x) => x.id === pools.radar[1].id)) assert.equal(p.early, false, "another side may hold it, never as early");
  assert.ok(net1.seen.box >= CORE_IDS.length, "the world is read from the main radar's core countries");
  assert.equal(t1[7].mornings, 0);
  await racePass({ mine, state: w, today: TODAY, net: true, env, fetchImpl: net1.f, log: () => {}, measure });
  assert.equal(mine.race.sheets.length, 1, "one sheet a morning");

  // Seven days on: the due picks are read by their item number (no new sheet without the store's measure).
  // One reading per item number: the radar's picks tripled, every other item flat (another side may hold the same
  // listing, from 5.12 evening the lens council often does, and must not overwrite the radar's reading).
  const orders = {};
  for (const p of sheet.picks) if (p.side === "radar") orders[p.id] = p.base * 3;
  for (const p of sheet.picks) if (!(p.id in orders)) orders[p.id] = p.base;
  const net2 = fakeNet({ orders });
  const t2 = await racePass({ mine, state: w, today: day(26), net: true, env, fetchImpl: net2.f, log: (l) => logs.push(l), measure: null });
  assert.equal(net2.seen.store, 1, "fifteen item numbers or fewer: one store call");
  assert.equal(t2[7].mornings, 1);
  assert.equal(t2[7].side.radar.earlyHits, RACE.k);
  assert.deepEqual([t2[7].early.wins, t2[7].early.losses], [1, 0]);
  assert.equal(t2[7].leads, false, "one morning is no lead");

  const text = logs.join("\n");
  assert.match(text, /race 2026-11-20: pool 24 listings \(8 new\)/);
  assert.match(text, /no lead shown/);
  assert.match(text, /race 2026-11-20 why: the radar's way's names EARLY 5, SOLD_IN_WORLD 1 · the ranking's picks/);
  assert.doesNotMatch(text, /capybara|squishy|mochi|jellyfish|earbuds|organizer|lamp|slipper/i);
  for (const id of Object.keys(w.pool)) assert.doesNotMatch(text, new RegExp(id));
});

test("without the network or the store's keys nothing is asked and no sheet is written", async () => {
  const w = world();
  const mine = {};
  const logs = [];
  await racePass({ mine, state: w, today: TODAY, net: false, env: {}, fetchImpl: async () => { throw new Error("no network"); }, log: (l) => logs.push(l), measure: null });
  assert.deepEqual(mine.race.sheets, []);
  assert.match(logs.join("\n"), /no sheet today \(network off\)/);
  const lines = raceLines(null, raceTables(mine.race, TODAY));
  assert.equal(lines.length, RACE.horizons.length);
});

// 🌍 Worldwide, not only AliExpress (the owner, 5.12): the doors outside the marketplace race too, and every early
// pick is graded by the world's own search box, without any marketplace.
test("the doors' pool: names seen in the last 7 days, one per name, newest first, at most sixty", () => {
  const names = [
    { name: "Tide Pool Lamp", door: "maker:shop-a", seen: day(18) },
    { name: "tide pool lamp", door: "story:press", seen: day(19) },
    { name: "Moss Ball Planter", door: "spark", seen: day(19) },
    { name: "Old Thing", door: "maker", seen: day(5) },
    { name: "One", door: "maker", seen: day(19) },
    { name: "Future Gadget Box", door: "maker", seen: day(25) },
  ];
  const p = doorPool(names, TODAY);
  assert.deepEqual(p.map((r) => r.key), ["moss ball planter", "tide pool lamp"]);
  assert.equal(p.find((r) => r.key === "tide pool lamp").door, "story", "the newest sighting, by its kind of door only");
  assert.ok(p.every((r) => r.id === null && r.o === null));
  const many = Array.from({ length: 90 }, (_, i) => ({ name: `Thing Number ${i}`, door: "maker", seen: TODAY }));
  assert.equal(doorPool(many, TODAY).length, RACE.tries);
  assert.equal(RACE.tries, 60);
});

test("the doors' side: read the same way, kept only early, graded by the world only (no item number)", async () => {
  const w = world();
  const pools = { ...racePools(w, TODAY), doors: doorPool([{ name: "Moss Ball Planter", door: "spark", seen: TODAY }, { name: "Tide Pool Lamp", door: "maker", seen: TODAY }], TODAY) };
  const read = async (r) => (r.key === "tide pool lamp" ? { market: { unknown: false, reason: "BUZZ", similar: 300 }, worldWhy: null } : { market: { unknown: true, reason: "UNKNOWN", similar: 40 }, worldWhy: null });
  const s = await raceSheet(pools, TODAY, read);
  const doors = s.picks.filter((p) => p.side === "doors");
  assert.deepEqual(doors.map((p) => p.key), ["moss ball planter"]);
  assert.equal(doors[0].id, null);
  assert.equal(doors[0].base, null);
  assert.deepEqual(s.readDoors, { EARLY: 1, BUZZ: 1 });
  const book = addSheet({}, s);
  assert.ok(!dueIds(book, day(26)).includes(null), "a door's name is never asked of the store");
  const t = raceTables(book, day(40))[7];
  assert.equal(t.side.doors.graded, 0);
});

test("the world's grade: an early pick reached the world when 3+ of the 13 countries complete it; the record per side", () => {
  const sheets = [];
  for (let i = 0; i < 7; i++) {
    sheets.push({ d: day(i), v: 1, n: 40, nNew: 8, tried: 3, picks: [
      { ...pick("doors", null, null, true), key: `door ${i}`, w: { 7: { d: day(i + 7), searched: 4, measured: 13 } } },
      { ...pick("radar", `${i}1`, 10, true), key: `radar ${i}`, w: { 7: { d: day(i + 7), searched: 1, measured: 13 } } },
      { ...pick("rank", `${i}2`, 100, false), key: `rank ${i}` },
    ] });
  }
  const book = { sheets };
  assert.equal(worldGradeOf(sheets[0].picks[0], day(0), 7, day(9)), "REACHED");
  assert.equal(worldGradeOf(sheets[0].picks[1], day(0), 7, day(9)), "QUIET");
  assert.equal(worldGradeOf(sheets[0].picks[2], day(0), 7, day(9)), "NOT_EARLY", "a name the world already knew is never counted");
  assert.equal(worldGradeOf(sheets[0].picks[0], day(0), 14, day(9)), "OPEN");
  assert.equal(worldGradeOf({ ...sheets[0].picks[0], w: {} }, day(0), 7, day(12)), "UNREAD");
  assert.equal(worldGradeOf({ ...sheets[0].picks[0], w: { 7: { d: day(3), searched: 9 } } }, day(0), 7, day(12)), "UNREAD", "a reading before the due day never grades");
  const t = worldTables(book, day(30))[7];
  assert.equal(t.mornings, 7);
  assert.equal(t.side.doors.reached, 7);
  assert.equal(t.side.radar.reached, 0);
  assert.equal(t.side.rank.early, 0);
  assert.deepEqual([t.against.doors.wins, t.against.doors.losses], [7, 0]);
  assert.equal(t.against.doors.leads, true);
  assert.equal(t.against.radar.leads, false);
  // Due names, then readings kept on the early picks only, within their slack.
  const fresh = { sheets: [{ d: day(0), v: 1, picks: [{ ...pick("radar", "9", 10, true), key: "moss ball planter", name: "moss ball planter" }, { ...pick("rank", "8", 100, false), key: "phone case", name: "phone case" }] }] };
  assert.deepEqual(worldDue(fresh, day(6)), []);
  assert.deepEqual(worldDue(fresh, day(7)), [{ key: "moss ball planter", name: "moss ball planter" }]);
  const after = recordWorld(fresh, { "moss ball planter": { searched: 5, measured: 13, state: "SPREADING" }, "phone case": { searched: 13 } }, day(7));
  assert.equal(after.sheets[0].picks[0].w[7].searched, 5);
  assert.equal(after.sheets[0].picks[1].w, undefined, "a pick that was not early is never read for the world");
  assert.deepEqual(worldDue(after, day(8)), []);
  // A pick of the first sheet, written before picks kept their key, is read by its name's key.
  const first = { sheets: [{ d: day(0), v: 1, picks: [{ ...pick("radar", "9", 10, true), name: "moss planters" }] }] };
  assert.deepEqual(worldDue(first, day(7)), [{ key: "moss planter", name: "moss planters" }]);
});

test("the morning's pass, worldwide: the doors race, and seven days on the early names are read again from the 13 countries", async () => {
  const w = world();
  const env = { ALIEXPRESS_APP_KEY: "k", ALIEXPRESS_APP_SECRET: "s", ALIEXPRESS_TRACKING_ID: "t" };
  const measure = async (name) => ({ check: { unknown: true, reason: "UNKNOWN", phrase: name, similar: 120 } });
  const doorNames = [{ name: "Moss Ball Planter", door: "maker", seen: TODAY }, { name: "Tide Pool Lamp", door: "spark", seen: TODAY }];
  const mine = {};
  const logs = [];
  await racePass({ mine, state: w, today: TODAY, net: true, env, fetchImpl: fakeNet().f, log: (l) => logs.push(l), measure, doorNames });
  const doors = mine.race.sheets[0].picks.filter((p) => p.side === "doors");
  assert.equal(doors.length, 2);
  // Seven days on, Google's box completes one door name in every country: it reached the world.
  const net2 = fakeNet({ searched: ["moss ball planter"] });
  const t = await racePass({ mine, state: w, today: day(26), net: true, env, fetchImpl: net2.f, log: (l) => logs.push(l), measure: null, doorNames });
  assert.equal(t.world[7].side.doors.reached, 1);
  assert.equal(t.world[7].side.doors.graded, 2);
  assert.equal(t.world[7].mornings, 1);
  const text = logs.join("\n");
  assert.match(text, /race 2026-11-20 doors: names seen in 7 days 2 · read 2 and kept 2 early \(maker 1, spark 1\)/);
  assert.match(text, /race world 7 days \(searched in 3\+ of the 13 countries\)/);
  assert.doesNotMatch(text, /moss|planter|tide|lamp/i);
});

// 🔭 Version 2 (from 6.12, before any grade): more names a morning, the world only for an open market, a time
// budget, and a pooled reading beside the rule (never instead of it).
test("v2: the world's 13 countries are asked only for a name the market reads open", async () => {
  const w = world();
  const env = { ALIEXPRESS_APP_KEY: "k", ALIEXPRESS_APP_SECRET: "s", ALIEXPRESS_TRACKING_ID: "t" };
  const net = fakeNet();
  const measure = async (name) => ({ check: { unknown: false, reason: "SATURATED", phrase: name, similar: 9000 } });
  const mine = {};
  await racePass({ mine, state: w, today: TODAY, net: true, env, fetchImpl: net.f, log: () => {}, measure });
  assert.equal(net.seen.box, 0, "every market closed: no country asked");
  const s = mine.race.sheets[0];
  assert.ok(s.picks.every((p) => p.early === false && p.world === "MARKET_CLOSED"));
  assert.deepEqual(s.read, { SATURATED: 8 }, "the radar's way read its whole order and kept none");
  assert.equal(s.picks.filter((p) => p.side === "radar").length, 0);
});

test("v2: the sheet stops at its time budget and keeps what was read", async () => {
  const w = world();
  const pools = racePools(w, TODAY);
  let n = 0;
  const s = await raceSheet(pools, TODAY, async () => ({ market: { unknown: true, reason: "UNKNOWN" }, worldWhy: null }), { stop: () => ++n > 2 });
  assert.equal(s.stopped, true);
  assert.equal(s.tried, 2);
  assert.match(raceLines(s, raceTables({ sheets: [s] }, TODAY)).join("\n"), /time budget ran out/);
});

test("v2: the pooled reading beside the rule, Fisher's exact test one-sided", () => {
  assert.equal(fisherGreater(0, 10, 0, 10), 1);
  assert.ok(Math.abs(fisherGreater(3, 3, 0, 3) - 0.05) < 1e-9, "3 of 3 against 0 of 3: 1/20");
  assert.ok(fisherGreater(5, 20, 0, 20) < 0.03);
  assert.equal(fisherGreater(1, 0, 0, 5), null);
  const sheets = [{ d: day(0), v: 2, picks: [pick("radar", "1", 10, true, { 7: { d: day(7), orders: 30 } }), pick("rank", "2", 100, false, { 7: { d: day(7), orders: 300 } })] }];
  const t = raceTables({ sheets }, day(20))[7];
  assert.deepEqual([t.pooled.radar, t.pooled.of, t.pooled.rank, t.pooled.rankOf], [1, 1, 0, 1]);
  assert.equal(t.leads, false, "the pooled reading never decides the lead");
  assert.deepEqual(t.vsRanking, { same: 0, later: 0, medianDays: null, never: 1 });
  // Timing: the radar's early hit of day 0 enters the ranking's five on day 3.
  const timed = [...sheets, { d: day(3), v: 2, picks: [pick("rank", "1", 20, false)] }];
  assert.deepEqual(raceTables({ sheets: timed }, day(20))[7].vsRanking, { same: 0, later: 1, medianDays: 3, never: 0 });
});

test("v2: the world's reading asks the shopping box too; a name the world's stores sell is not early", async () => {
  const w = world();
  const env = { ALIEXPRESS_APP_KEY: "k", ALIEXPRESS_APP_SECRET: "s", ALIEXPRESS_TRACKING_ID: "t" };
  const pools = racePools(w, TODAY);
  const sold = pools.radar[0].key;
  // The search box is quiet everywhere; the shopping box names a store beside one name in every country.
  const shops = [];
  const f = async (url, init = {}) => {
    const u = String(url);
    if (u === `${SUGGEST_HOST}/robots.txt`) return new Response("", { status: 404 });
    if (u.startsWith(`${SUGGEST_HOST}/complete/search`)) {
      const q = new URL(u).searchParams.get("q");
      const sh = new URL(u).searchParams.get("ds") === "sh";
      if (sh) shops.push(q);
      return new Response(JSON.stringify([q, sh && q === sold ? [`${q} walmart`, `${q} target`] : []]), { status: 200 });
    }
    return new Response("{}", { status: 200 });
  };
  const measure = async (name) => ({ check: { unknown: true, reason: "UNKNOWN", phrase: name, similar: 50 } });
  const mine = {};
  await racePass({ mine, state: w, today: TODAY, net: true, env, fetchImpl: f, log: () => {}, measure });
  const radar = mine.race.sheets[0].picks.filter((p) => p.side === "radar");
  assert.ok(shops.length >= 13, "the shopping box asked from the 13 countries");
  assert.ok(!radar.some((p) => p.key === sold), "sold in the world's stores: not early");
  assert.equal(mine.race.sheets[0].read.SOLD_IN_WORLD, 1);
});

test("a morning the store answered none of the names writes no sheet (a failed reading is never a quiet morning)", async () => {
  const w = world();
  const env = { ALIEXPRESS_APP_KEY: "k", ALIEXPRESS_APP_SECRET: "s", ALIEXPRESS_TRACKING_ID: "t" };
  const net1 = fakeNet();
  const measure = async () => ({ check: { unknown: false, reason: "NOT_CHECKED" } });
  const logs = [];
  const mine = {};
  await racePass({ mine, state: w, today: TODAY, net: true, env, fetchImpl: net1.f, log: (l) => logs.push(l), measure });
  assert.equal(mine.race.sheets.length, 0, "no sheet from a reading that failed everywhere");
  // 13.12: the line names the source that failed (here the store: no listing count came back), never "the store"
  // for a failure of the suggestion host (tests/v3Reliability.test.mjs).
  assert.ok(logs.some((l) => /no usable market reading for any of the \d+ names/.test(l) && /STORE_UNAVAILABLE \d+/.test(l)));
  const ok = async (name) => ({ check: { unknown: true, reason: "UNKNOWN", phrase: name, similar: 120 } });
  await racePass({ mine, state: w, today: TODAY, net: true, env, fetchImpl: net1.f, log: () => {}, measure: ok });
  assert.equal(mine.race.sheets.length, 1, "the day's next run writes it");
});

test("order reader keeps real zero, leaves disputed and invalid counts due, and logs counts only", async () => {
  const { readOrders } = await import("../scripts/radar-v3/race.mjs");
  const env = { ALIEXPRESS_APP_KEY: "k", ALIEXPRESS_APP_SECRET: "s", ALIEXPRESS_TRACKING_ID: "t" };
  const ids = Array.from({ length: 23 }, (_, i) => String(1000000+i));
  const logs = [], calls = [];
  const fetchImpl = async (_url, init) => {
    const batch = new URLSearchParams(init.body).get("product_ids").split(",");
    calls.push(batch.length);
    if (calls.length === 2) throw Error("private response");
    const product = ["0", " 12 ", false, "", null, " ", "1e3", -1, 2.5, [], "9007199254740992", 8, 2]
      .map((lastest_volume, i) => ({ product_id: ids[i], lastest_volume }));
    product.push({product_id: ids[11], lastest_volume: 9}, {product_id: ids[12], lastest_volume: "2"},
      {product_id: ids[20], lastest_volume: 45}, {product_id: 9999999, lastest_volume: 4});
    return Response.json({aliexpress_affiliate_productdetail_get_response:{resp_result:{resp_code:200,result:{products:{product}}}}});
  };
  const result = await readOrders([...ids, ids[0]], {env, fetchImpl, log: line => logs.push(line)});
  assert.deepEqual(result, {1000000:0, 1000001:12, 1000012:2});
  assert.deepEqual(calls, [20,3]);
  assert.equal(logs.length, 1);
  assert.deepEqual(JSON.parse(logs[0].slice("race: unread orders ".length)), {
    invalidId:0, unavailable:0, failed:3, rejected:0, omitted:7, invalid:9, conflict:1
  });
  assert.doesNotMatch(logs[0], /private|1000000|9999999/);
});

test("order recovery isolates confirmed omissions, preserves earlier grades and reconciles deadlines by slot and ID", async () => {
  const { dueReadings } = await import("../scripts/radar-v3/race.mjs");
  const ids = Array.from({ length: 53 }, (_, i) => String(7000000+i));
  const calls = [], logs = [], omissions = new Set();
  const opts = {
    today: "2027-01-02", log: line => logs.push(line),
    env: { ALIEXPRESS_APP_KEY: "k", ALIEXPRESS_APP_SECRET: "s" },
    fetchImpl: async (_url, init) => {
      const batch = new URLSearchParams(init.body).get("product_ids").split(",");
      calls.push(batch);
      const product = batch.filter(id => calls.length <= 3 ? ids.indexOf(id) % 4 !== 0 : id !== ids[52])
        .map(product_id => ({ product_id, lastest_volume: calls.length <= 3 ? 12 : 0 }));
      return Response.json({aliexpress_affiliate_productdetail_get_response:{resp_result:{resp_code:200,result:{products:{product}}}}});
    }
  };
  const book = { sheets: [
    { d:"2026-12-27", picks:ids.map(id => ({id})) },
    { d:"2026-12-26", picks:[{id:ids[52]}] },
    { d:"2026-12-15", picks:[{id:"9999999"}] }
  ] };
  const first = await dueReadings(book, { ...opts, omissions });
  assert.equal(omissions.size,14);
  const second = await dueReadings(first, { ...opts, retryOf:omissions });
  assert.deepEqual(calls.map(b => b.length),[20,20,13,7,7]);
  assert.deepEqual(calls.slice(3).flat(), [...omissions]);
  assert.equal(second.sheets[0].picks[0].at[3].orders,0);
  assert.equal(second.sheets[0].picks[1].at[3].orders,12);
  assert.equal(second.sheets[0].picks[52].at[3],undefined);
  const prefix = "race: order coverage ";
  assert.deepEqual(JSON.parse(logs.find(l => l.startsWith(prefix)).slice(prefix.length)), {
    day: opts.today, retryDue:14, recovered:13, pending:1, lastDay:1,
    slots:{3:{pending:1,lastDay:1},7:{pending:1,lastDay:0},14:{pending:0,lastDay:0}}
  });
  assert.doesNotMatch(logs.join(" "),/70000|9999999/);
});

test("no split on an absent, invalid or failed source, and no follow-up after refusal of a split", async () => {
  const { readOrders } = await import("../scripts/radar-v3/race.mjs");
  const ids = ["7100000","7100001","7100002"];
  const env = { ALIEXPRESS_APP_KEY: "k", ALIEXPRESS_APP_SECRET: "s" };
  for (const product of [null, undefined, [{product_id:ids[0],lastest_volume:""}], [{product_id:"9999999",lastest_volume:10}]]) {
    const omissions = new Set();
    await readOrders(ids, { env, omissions, fetchImpl: async () =>
      Response.json({aliexpress_affiliate_productdetail_get_response:{resp_result:{resp_code:200,result:{products:{product}}}}}) });
    assert.equal(omissions.size,0);
  }
  for (const status of [429,200]) {
    const logs = [];
    let calls = 0;
    const out = await readOrders(ids, { env, retryOf:new Set(ids), log:l => logs.push(l), fetchImpl:async () => {
      calls++;
      return Response.json({aliexpress_affiliate_productdetail_get_response:{resp_result:{resp_code:403}}},{status});
    }});
    assert.deepEqual(out,{});
    assert.equal(calls,1);
    assert.match(logs.at(-1),/"deferred":1/);
  }
});

test("explicit empty product array gets one bounded split, no orders invented",async()=>{
  const {dueReadings}=await import("../scripts/radar-v3/race.mjs");
  const picks=Array.from({length:14},(_,i)=>({id:String(8000000+i)}));
  const calls=[], logs=[], omissions=new Set();
  const opts={today:"2027-01-02",log:s=>logs.push(s),env:{ALIEXPRESS_APP_KEY:"k",ALIEXPRESS_APP_SECRET:"s"},
    fetchImpl:async (_,init)=>{
      calls.push(new URLSearchParams(init.body).get("product_ids").split(",").length);
      return Response.json({aliexpress_affiliate_productdetail_get_response:{resp_result:{resp_code:200,result:{products:{product:[]}}}}});
    }};
  const first=await dueReadings({sheets:[{d:"2026-12-30",picks}]},{...opts,omissions});
  const second=await dueReadings(first,{...opts,retryOf:omissions});
  assert.deepEqual(calls,[14,7,7]);
  assert.ok(second.sheets[0].picks.every(p=>!p.at[3]));
  assert.match(logs.join(" "),/"due":14,"pending":14,"eligibleForSplit":14/);
  assert.match(logs.join(" "),/"recovered":0,"pending":14/);
});
