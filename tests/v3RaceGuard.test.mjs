// 🚪 The race never keeps a saturated, buzzing or world-known name on a choosing side (the owner, 15.12: "the radar is
// aimed only at its goal"). Every side that chooses (the radar's way, the doors, the gated ranking, the council, the
// creators) keeps a name only when the market was read open AND the world was read quiet; anything else, unread
// included, stays out. The ranking and chance are yardsticks: they are written as they are and marked not early.
import test from "node:test";
import assert from "node:assert/strict";
import { earlyOf, racePools, raceSheet } from "../radar-v3/lib/race.js";

const D0 = Date.parse("2026-11-01T00:00:00Z");
const day = (i) => new Date(D0 + i * 86_400_000).toISOString().slice(0, 10);
const series = (n, f) => Array.from({ length: n }, (_, i) => [day(i), Math.round(f(i))]);
const TODAY = day(19);

function state() {
  const pool = {}; const items = {}; let n = 0;
  const add = (t, f) => { const id = String(4_400_000_000 + n++); pool[id] = { id, title: t, first: day(0) }; items[id] = series(20, f); };
  ["Capybara Squishy Toy", "Mochi Keychain Charm", "Jellyfish Lamp Night", "Cloud Humidifier Desk", "Frog Planter Pot", "Tulip Lamp Glass"].forEach((t, s) => add(t, (i) => 20 * (1.15 - s * 0.01) ** i));
  ["Wireless Earbuds Bluetooth", "Phone Holder Magnetic", "Ring Light Tripod"].forEach((t, s) => add(t, (i) => 400 * (1.1 - s * 0.01) ** i));
  return { pool, items };
}

const BAD = [
  { market: { reason: "SATURATED", unknown: false, similar: 5000 }, worldWhy: null },
  { market: { reason: "BUZZ", unknown: false, similar: 300 }, worldWhy: null },
  { market: { reason: "OPEN", unknown: true, similar: 300 }, worldWhy: "KNOWN_WORLD" },
  { market: { reason: "OPEN", unknown: true, similar: 300 }, worldWhy: "SPREADING_WORLD" },
  { market: { reason: "OPEN", unknown: true, similar: 300 }, worldWhy: "SOLD_IN_WORLD" },
  { market: { reason: "NOT_CHECKED" }, worldWhy: null },
  { market: { reason: "OPEN", unknown: true, similar: 300 }, worldWhy: "WORLD_UNREAD" },
];

test("only an open market and a quiet world is early; everything else is not, unread is never early", () => {
  for (const g of BAD) assert.notEqual(earlyOf(g.market, g.worldWhy), true, JSON.stringify(g));
  assert.equal(earlyOf({ reason: "OPEN", unknown: true }, null), true);
});

for (const [i, g] of BAD.entries()) {
  test(`no choosing side keeps a name read as ${g.market.reason}/${g.worldWhy}`, async () => {
    const pools = racePools(state(), TODAY, { doorKeys: ["capybara squishy", "mochi keychain"] });
    pools.doors = pools.rank.slice(0, 3).map((r) => ({ ...r, door: "story" }));
    const sheet = await raceSheet(pools, TODAY, async () => g);
    const kept = sheet.picks.filter((p) => !["rank", "chance"].includes(p.side));
    assert.deepEqual(kept, [], `case ${i}: ${kept.map((p) => p.side).join(",")}`);
    for (const p of sheet.picks) assert.notEqual(p.early, true);
  });
}

test("the guard is not empty: an open market and a quiet world does keep names", async () => {
  const pools = racePools(state(), TODAY, { doorKeys: ["capybara squishy", "mochi keychain"] });
  const sheet = await raceSheet(pools, TODAY, async () => ({ market: { reason: "OPEN", unknown: true, similar: 300 }, worldWhy: null }));
  assert.ok(sheet.picks.some((p) => !["rank", "chance"].includes(p.side) && p.early === true));
});
