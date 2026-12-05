// 🚀 The ranking gated early (radar-v3/lib/race.js, the fifth side; the owner, 5.12 evening: "find a verified plan
// that works now, a breakthrough, without harming anything"). The sealed duels say what grows now keeps growing, so
// this side rides the simple ranking's own order over the whole pool and keeps only the names read early. These
// tests pin how it picks, that the other four sides read exactly what they read before, its strict rule written
// before its first sheet (its hits against ALL the ranking's hits, never only the ranking's early ones), that a
// sheet written before the side existed never counts for or against it, its own reading clock, and the practice
// sheet that is kept nowhere.
import test from "node:test";
import assert from "node:assert/strict";
import { RACE, SIDES, raceLines, racePools, raceSheet, raceTables, sheetLines, worldTables } from "../radar-v3/lib/race.js";
import { racePass } from "../scripts/radar-v3/race.mjs";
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
  const old = ["Wireless Earbuds Bluetooth", "Phone Holder Magnetic", "Ring Light Tripod", "Laptop Stand Aluminum", "Car Charger Fast", "Desk Organizer Wooden", "Bamboo Bath Tray", "Linen Napkin Set"]
    .map((t, s) => add(t, (i) => 400 * (1.25 - s * 0.005) ** i));
  const fresh = ["Capybara Squishy Toy", "Mochi Keychain Charm", "Jellyfish Lamp Night", "Cloud Humidifier Desk", "Frog Planter Pot", "Bunny Slippers Fluffy"]
    .map((t, s) => add(t, (i) => 20 * (1.17 - s * 0.006) ** i));
  for (let s = 0; s < 10; s++) add(`Plain Cable Organizer ${s}`, (i) => 200 + i);
  return { pool, items, old, fresh };
}

test("its pool: the simple ranking's own order over the whole pool, old listings and new alike", () => {
  const w = world();
  const p = racePools(w, TODAY);
  assert.ok(SIDES.includes("gated"));
  assert.deepEqual(p.gated.slice(0, 5).map((r) => r.id), p.rank.map((r) => r.id), "it starts where the ranking starts");
  assert.ok(p.gated.some((r) => !r.isNew), "older listings are in it");
  assert.ok(p.gated.some((r) => r.isNew), "new listings are in it");
  assert.ok(p.gated.length <= RACE.tries && p.gated.every((r) => r.key));
});

test("the sheet: the gated ranking keeps the first five read early; the other sides read exactly what they read before", async () => {
  const w = world();
  const pools = racePools(w, TODAY);
  const known = new Set(pools.rank.map((r) => r.key)); // the ranking's five: saturated and known to the world
  const read = async (r) => (known.has(r.key)
    ? { market: { unknown: false, reason: "SATURATED", similar: 9000 }, worldWhy: "KNOWN_WORLD" }
    : { market: { unknown: true, reason: "UNKNOWN", similar: 300 }, worldWhy: null });
  const calls = [];
  const s = await raceSheet(pools, TODAY, async (r) => { calls.push(r.key); return read(r); });
  const gated = s.picks.filter((p) => p.side === "gated");
  assert.equal(gated.length, RACE.k);
  assert.ok(gated.every((p) => p.early === true));
  assert.deepEqual(gated.map((p) => p.id), pools.gated.filter((r) => !known.has(r.key)).slice(0, RACE.k).map((r) => r.id), "the ranking's order, the known names left out");
  assert.ok(gated.some((p) => w.old.includes(p.id)), "an older listing read early is kept: the radar's way would never see it");
  assert.equal(s.triedGated, 10);
  assert.deepEqual(s.readGated, { SATURATED: 5, EARLY: 5 });
  assert.equal(new Set(calls).size, calls.length, "a name is read once a morning, whichever side asks");
  // The other sides: the same picks as a sheet made without the fifth side.
  const { gated: _g, ...before } = pools;
  const s0 = await raceSheet(before, TODAY, read);
  const sideIds = (sh, side) => sh.picks.filter((p) => p.side === side).map((p) => p.id);
  for (const side of ["radar", "rank", "chance"]) assert.deepEqual(sideIds(s, side), sideIds(s0, side), side);
  assert.equal(s0.triedGated, undefined);
});

test("its own reading clock: when it runs out the side keeps what it read and says so; the other sides are untouched", async () => {
  const w = world();
  const pools = racePools(w, TODAY);
  let n = 0;
  const s = await raceSheet(pools, TODAY, async () => ({ market: { unknown: false, reason: "SATURATED" }, worldWhy: null }), { stopGated: () => ++n > 3 });
  assert.equal(s.triedGated, 3);
  assert.equal(s.stoppedGated, true);
  assert.equal(s.stopped, undefined, "the race's own budget did not run out");
  assert.match(sheetLines(s).join("\n"), /gated: the ranking's order over the whole pool read 3 names and kept 0 early · why SATURATED 3 · its own reading clock ran out/);
});

const pick = (side, id, base, early, at = {}) => ({ side, id, name: null, base, pace: 0.1, early, market: "UNKNOWN", similar: 100, world: "BEFORE_THE_WORLD", at });

test("its strict rule: its hits against ALL the ranking's hits, early or not; a sheet without the side never counts", () => {
  const sheets = [];
  for (let i = 0; i < 6; i++) {
    const d = day(i + 7);
    sheets.push({ d: day(i), v: 2, n: 40, nNew: 8, tried: 4, triedGated: 8, readGated: { EARLY: 2 }, picks: [
      // The ranking: one hit on a known name (not early). The gated ranking: two early hits.
      pick("rank", `${i}01`, 100, false, { 7: { d, orders: 300 } }), pick("rank", `${i}02`, 100, false, { 7: { d, orders: 120 } }),
      pick("gated", `${i}03`, 40, true, { 7: { d, orders: 90 } }), pick("gated", `${i}04`, 40, true, { 7: { d, orders: 85 } }),
      pick("radar", `${i}05`, 10, true, { 7: { d, orders: 25 } }),
    ] });
  }
  // A sheet written before the side existed: the ranking hits, the side has nothing; it must not count as a loss.
  const d0 = day(-3);
  sheets.unshift({ d: day(-10), v: 1, n: 40, nNew: 8, tried: 4, picks: [pick("rank", "x1", 100, false, { 7: { d: d0, orders: 300 } })] });
  const t = raceTables({ sheets }, day(40))[7];
  assert.equal(t.mornings, 7);
  assert.equal(t.gated.mornings, 6, "the sheet before the side is left out");
  assert.deepEqual([t.gated.wins, t.gated.losses, t.gated.ties], [6, 0, 0]);
  assert.equal(t.gated.p, 0.0313);
  assert.equal(t.gated.leads, true);
  assert.deepEqual(t.gated.pooled, { hits: 12, of: 12, rank: 6, rankOf: 12, p: t.gated.pooled.p });
  assert.deepEqual(t.gated.vsRadar, { wins: 6, losses: 0, ties: 0 });
  // The same mornings when the ranking hits as often: no lead, whatever its early count says.
  const even = sheets.map((s) => ({ ...s, picks: s.picks.map((p) => (p.side === "rank" ? { ...p, at: { 7: { d: p.at[7].d, orders: 300 } } } : p)) }));
  const te = raceTables({ sheets: even }, day(40))[7];
  assert.deepEqual([te.gated.wins, te.gated.losses, te.gated.ties], [0, 0, 6]);
  assert.equal(te.gated.leads, false, "early hits beside the ranking's known hits are no lead");
  assert.equal(te.side.rank.earlyHits, 0, "the ranking's early hits were zero: the weak rule would have read a lead");
  // A morning it kept nothing is its zero.
  const quiet = sheets.slice(1).map((s) => ({ ...s, picks: s.picks.filter((p) => p.side !== "gated") }));
  const tq = raceTables({ sheets: quiet }, day(40))[7];
  assert.deepEqual([tq.gated.wins, tq.gated.losses], [0, 6]);
  // The world's table counts it only on its own sheets too.
  const w = worldTables({ sheets }, day(40));
  assert.ok(w[7].against.gated.wins + w[7].against.gated.losses + w[7].against.gated.ties <= 6);
});

test("the log: its rule's line on every horizon, counts only", () => {
  const t = raceTables({ sheets: [] }, TODAY);
  const lines = raceLines(null, t);
  assert.equal(lines.length, RACE.horizons.length);
  assert.match(lines[0], /the ranking gated early \(its order over the whole pool, kept only early\) 0\/0 hits/);
  assert.match(lines[0], /the ranking gated early against ALL the ranking's hits, mornings 0-0-0 \(p -\) · pooled 0\/0 against 0\/0 \(Fisher p -\) · against the radar's way 0-0-0 · the gated ranking: no lead shown/);
});

function fakeNet() {
  const f = async (url, init = {}) => {
    const u = String(url);
    if (u === `${SUGGEST_HOST}/robots.txt`) return new Response("", { status: 404 });
    if (u.startsWith(`${SUGGEST_HOST}/complete/search`)) return new Response(JSON.stringify([new URL(u).searchParams.get("q"), []]), { status: 200 });
    if (init.method === "POST") return new Response(JSON.stringify({ aliexpress_affiliate_productdetail_get_response: { resp_result: { resp_code: 200, result: { products: { product: [] } } } } }), { status: 200 });
    return new Response("", { status: 404 });
  };
  return f;
}

test("the practice sheet: made again on the real pool when today's sheet exists, logged as counts, kept nowhere", async () => {
  const w = world();
  const env = { ALIEXPRESS_APP_KEY: "k", ALIEXPRESS_APP_SECRET: "s", ALIEXPRESS_TRACKING_ID: "t" };
  const measure = async (name) => ({ check: { unknown: true, reason: "UNKNOWN", phrase: name, similar: 120 } });
  const mine = {};
  await racePass({ mine, state: w, today: TODAY, net: true, env, fetchImpl: fakeNet(), log: () => {}, measure });
  const kept = JSON.stringify(mine.race);
  assert.ok(mine.race.sheets[0].picks.some((p) => p.side === "gated"), "a new morning's sheet carries the fifth side");
  const logs = [];
  await racePass({ mine, state: w, today: TODAY, net: true, env, fetchImpl: fakeNet(), log: (l) => logs.push(l), measure, practice: true });
  assert.equal(JSON.stringify(mine.race), kept, "the practice sheet changes nothing in the book");
  const text = logs.join("\n");
  assert.match(text, /practice, kept nowhere: race 2026-11-20 gated: the ranking's order over the whole pool read \d+ names and kept 5 early/);
  assert.doesNotMatch(text, /capybara|squishy|mochi|earbuds|organizer|napkin/i);
  for (const id of Object.keys(w.pool)) assert.ok(!text.includes(id), "no item number in the log");
  // Without practice a second pass on the same day makes nothing at all.
  const quiet = [];
  await racePass({ mine, state: w, today: TODAY, net: true, env, fetchImpl: fakeNet(), log: (l) => quiet.push(l), measure });
  assert.doesNotMatch(quiet.join("\n"), /practice/);
});

test("the 3-day line (the existing radar's duel line, +10%): read and graded three days after a sheet, printed beside the rules, never read as a lead", async () => {
  assert.deepEqual(RACE.horizons, [3, 7, 14]);
  assert.deepEqual(RACE.ruled, [7, 14], "the rules stay at 7 and 14 days, as written before the first sheet");
  assert.equal(RACE.line[3], 10);
  const { addSheet, dueIds, gradeOf, recordReadings } = await import("../radar-v3/lib/race.js");
  const s1 = { d: "2026-11-01", v: 2, n: 10, nNew: 3, tried: 3, triedGated: 2, picks: [pick("gated", "21", 100, true), pick("rank", "22", 100, false)] };
  let book = addSheet({}, s1);
  assert.deepEqual(dueIds(book, "2026-11-03"), []);
  assert.deepEqual(dueIds(book, "2026-11-04").sort(), ["21", "22"], "three days on, both are read by item number");
  book = recordReadings(book, { 21: 111, 22: 105 }, "2026-11-04");
  assert.equal(gradeOf(book.sheets[0].picks[0], s1.d, 3, "2026-11-04"), "HIT", "+10% in 3 days");
  assert.equal(gradeOf(book.sheets[0].picks[1], s1.d, 3, "2026-11-04"), "MISS");
  // Six mornings the gated side wins at 3 days: printed, never a lead.
  const sheets = [];
  for (let i = 0; i < 6; i++) {
    const d = day(i + 3);
    sheets.push({ d: day(i), v: 2, n: 40, nNew: 8, tried: 4, triedGated: 6, picks: [
      pick("gated", `${i}31`, 100, true, { 3: { d, orders: 120 } }), pick("rank", `${i}32`, 100, false, { 3: { d, orders: 101 } }),
    ] });
  }
  const t = raceTables({ sheets }, day(20))[3];
  assert.equal(t.ruled, false);
  assert.deepEqual([t.gated.wins, t.gated.losses], [6, 0]);
  assert.equal(t.gated.leads, false);
  assert.equal(t.leads, false);
  assert.match(raceLines(null, raceTables({ sheets }, day(20)))[0], /^race 3 days \(\+10%\) \[beside the rules: no lead is read from this line\]/);
});
