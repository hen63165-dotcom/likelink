// 🎥 The creators' side of the early race (radar-v3/lib/race.js; the owner, 8.12: "כן תתחיל עם הכל בלי לשקר"),
// written before its first sheet and before any grade: only names a creator's haul video showed or a door outside
// the marketplace named (the creators lens votes 1), fastest first, kept only early, up to twenty a morning, on its
// own reading clock. Its rule: its SHARE of hits against the simple ranking's share of ALL its hits, never a raw
// count (twenty picks against five would win by size alone).
import test from "node:test";
import assert from "node:assert/strict";
import { RACE, SIDES, SHARE_SIDES, STRICT_SIDES, racePools, raceSheet, raceTables } from "../radar-v3/lib/race.js";

const D0 = Date.parse("2026-11-01T00:00:00Z");
const day = (i) => new Date(D0 + i * 86_400_000).toISOString().slice(0, 10);
const series = (n, f) => Array.from({ length: n }, (_, i) => [day(i), Math.round(f(i))]);
const TODAY = day(19);

function world() {
  const pool = {}, items = {};
  let n = 0;
  const add = (title, f) => { const id = String(4_200_000_000 + n++); pool[id] = { id, title, first: day(0) }; items[id] = series(20, f); return id; };
  ["Wireless Earbuds Bluetooth", "Phone Holder Magnetic", "Ring Light Tripod", "Laptop Stand Aluminum", "Car Charger Fast", "Desk Organizer Wooden"].forEach((t, s) => add(t, (i) => 400 * (1.25 - s * 0.005) ** i));
  ["Capybara Squishy Toy", "Mochi Keychain Charm", "Jellyfish Lamp Night", "Cloud Humidifier Desk"].forEach((t, s) => add(t, (i) => 20 * (1.17 - s * 0.006) ** i));
  for (let s = 0; s < 10; s++) add(`Plain Cable Organizer ${s}`, (i) => 200 + i);
  return { pool, items };
}

test("the creators' side is a strict side judged by its share, with its own constants", () => {
  assert.ok(SIDES.includes("creators"));
  assert.ok(STRICT_SIDES.includes("creators"));
  assert.deepEqual([...SHARE_SIDES], ["creators"]);
  assert.equal(RACE.creatorsK, 20);
  assert.ok(RACE.creatorsBudgetMs > 0);
});

test("its pool: only names the creators lens voted for, fastest first; nothing without a creator's name", () => {
  const w = world();
  assert.equal(racePools(w, TODAY).creators.length, 0, "no haul and no door: an empty side, never a guess");
  const all = racePools(w, TODAY);
  const keys = [all.gated.find((r) => /jellyfish/i.test(r.name || ""))?.key, all.gated.find((r) => /earbuds/i.test(r.name || ""))?.key].filter(Boolean);
  assert.equal(keys.length, 2);
  const p = racePools(w, TODAY, { doorKeys: keys });
  assert.equal(p.creators.length, 2);
  assert.ok(p.creators.every((r) => r.lens.creators === 1));
  assert.ok(p.creators[0].pace >= p.creators[1].pace, "fastest first");
});

test("the sheet keeps only early names, up to twenty, on its own clock", async () => {
  const w = world();
  const all = racePools(w, TODAY);
  const keys = all.gated.map((r) => r.key);
  const pools = racePools(w, TODAY, { doorKeys: keys });
  const early = async () => ({ market: { unknown: true, reason: "UNKNOWN", similar: 40 }, worldWhy: null });
  const sheet = await raceSheet(pools, TODAY, early);
  const mine = sheet.picks.filter((p) => p.side === "creators");
  assert.ok(mine.length > RACE.k && mine.length <= RACE.creatorsK, "more than the ranking's five, never past twenty");
  assert.ok(mine.every((p) => p.early === true));
  assert.equal(sheet.triedCreators, mine.length);
  let calls = 0;
  const stopped = await raceSheet(pools, TODAY, early, { stopCreators: () => ++calls > 2 });
  assert.equal(stopped.triedCreators, 2);
  assert.equal(stopped.stoppedCreators, true);
  assert.ok(stopped.picks.filter((p) => p.side === "rank").length === RACE.k, "the other sides read what they read before");
});

test("its rule counts the share of hits, so picking more never wins by size", () => {
  const d = day(0);
  const pick = (side, id, base, early = true) => ({ side, id, base, early, at: {}, w: {} });
  // The ranking: 5 picks, 2 hits (40%). The creators: 20 picks, 4 hits (20%): more hits, a lower share.
  const picks = [...Array.from({ length: 5 }, (_, i) => pick("rank", `r${i}`, 100, false)), ...Array.from({ length: 20 }, (_, i) => pick("creators", `c${i}`, 100))];
  const hit = new Set(["r0", "r1", "c0", "c1", "c2", "c3"]);
  for (const p of picks) p.at = { 7: { d: day(7), orders: hit.has(p.id) ? 250 : 100 } };
  const book = { sheets: [{ d, v: 2, triedCreators: 20, picks }] };
  const t = raceTables(book, day(10));
  assert.equal(t[7].creators.pooled.hits, 4);
  assert.equal(t[7].creators.losses, 1, "a lower share is a lost morning, whatever the count");
  assert.equal(t[7].creators.leads, false);
});

test("the magic check shows an item's calibrated chance only from the board's proven record, on a clean check", async () => {
  const { readFileSync } = await import("node:fs");
  const src = readFileSync(new URL("../src/components/discover/magic.jsx", import.meta.url), "utf8");
  assert.match(src, /report\.verdict === "OK" \? <ProvenChance item=\{report\.item\} \/> : null/);
  assert.match(src, /chanceOf\(b, item\?\.id\)/, "the same reading the watch list uses: the item's own card, its record proven");
  const { chanceOf } = await import("../src/lib/growth/watchlist.js");
  assert.equal(chanceOf({ fresh: { all: [{ id: "1", promise: { h: 3, chance: { p: 61, line: 10 } } }] } }, "1"), null, "no proven record, no chance");
  assert.deepEqual(chanceOf({ fresh: { all: [{ id: "1", promise: { h: 3, chance: { p: 61, line: 10, rec: { n: 1724 } } } }] } }, "1"), { h: 3, line: 10, p: 61, rec: { n: 1724 } });
});

test("the race sheet's sealed text: every pick by side, item number, base and early, never a name", async () => {
  const { raceSheetText } = await import("../radar-v3/lib/race.js");
  const t = raceSheetText({ d: "2026-12-09", v: 2, picks: [{ side: "rank", id: "1", name: "secret name", base: 40, early: false }, { side: "doors", key: "capybara|squishy", base: null, early: true }, { side: "chance", id: "2", base: 12, early: null }] });
  assert.equal(t, "race|2026-12-09|v2\nrank|1|40|not\ndoors|k:capybara|squishy||early\nchance|2|12|unread");
  assert.doesNotMatch(t, /secret name/);
  const src = (await import("node:fs")).readFileSync(new URL("../scripts/radar-v3/race.mjs", import.meta.url), "utf8");
  assert.match(src, /race sealed \$\{today\}: sha256 \$\{sha\}/, "printed in the public log the morning it is made");
  assert.match(src, /if \(seal && typeof stamp === "function"\)/, "sent to the calendars only when the hunter seals");
});
