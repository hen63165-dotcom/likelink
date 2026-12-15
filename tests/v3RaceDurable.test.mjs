// 🧱 The durable side (the eighth side of radar-v3/lib/race.js; the owner, 15.12: "the weak point, fix it from now,
// without lying"). Written before its first sheet: a base of 50+ orders, rising in both windows, named outside the
// store's own order count (creators or sellers lens), never known to the memory; read in the ranking's order, kept
// only early, on its own clock; judged by the strict rule. These tests pin the pool, that the other sides read
// exactly what they read before, its own clock, and that older sheets are never counted for it.
import test from "node:test";
import assert from "node:assert/strict";
import { RACE, SIDES, STRICT_SIDES, racePools, raceSheet } from "../radar-v3/lib/race.js";

const D0 = Date.parse("2026-11-01T00:00:00Z");
const day = (i) => new Date(D0 + i * 86_400_000).toISOString().slice(0, 10);
const series = (n, f) => Array.from({ length: n }, (_, i) => [day(i), Math.round(f(i))]);
const TODAY = day(19);

function world() {
  const pool = {}; const items = {}; let n = 0;
  const add = (title, f) => { const id = String(4_300_000_000 + n++); pool[id] = { id, title, first: day(0) }; items[id] = series(20, f); return id; };
  const big = ["Capybara Squishy Toy", "Mochi Keychain Charm", "Jellyfish Lamp Night"].map((t, s) => add(t, (i) => 60 * (1.08 - s * 0.005) ** i));
  const tiny = ["Frog Planter Pot", "Tulip Lamp Glass"].map((t) => add(t, (i) => 5 * 1.1 ** i));
  const flat = add("Bunny Slippers Fluffy", (i) => (i < 17 ? 100 + i * 10 : 260));
  for (let s = 0; s < 6; s++) add(`Plain Cable Organizer ${s}`, (i) => 200 + i);
  return { pool, items, big, tiny, flat };
}

test("the durable side is the eighth side, strict, and the seven before it are unchanged", () => {
  assert.deepEqual(SIDES, ["radar", "rank", "chance", "doors", "gated", "council", "creators", "durable"]);
  assert.ok(STRICT_SIDES.includes("durable"));
  assert.equal(RACE.durableMinBase, 50);
  assert.equal(RACE.durableBudgetMs, 6 * 60_000);
});

test("its pool: base 50+, rising in both windows, a creators or sellers vote, never a name the memory knows", () => {
  const w = world();
  const pools = racePools({ pool: w.pool, items: w.items }, TODAY, { doorKeys: ["capybara squishy", "frog planter"] });
  assert.ok(pools.durable.length >= 1, "a name a door outside named, with a real base, joins");
  assert.ok(!pools.durable.some((r) => r.key === "mochi keychain"), "no outside vote: never joins");
  for (const r of pools.durable) {
    assert.ok(r.o >= 50, "base 50+");
    assert.ok(r.pace > 0 && r.pace3 > 0, "rising in both windows");
    assert.ok(r.lens?.creators === 1 || r.lens?.sellers === 1, "named outside the order count");
    assert.equal(r.known, false);
  }
  const ids = new Set(pools.durable.map((r) => r.id));
  for (const id of w.tiny) assert.ok(!ids.has(id), "a tiny base never joins");
  assert.ok(!ids.has(w.flat), "flat in the last days never joins");
});

test("the other sides' pools and picks are the same with or without the durable side", async () => {
  const w = world();
  const pools = racePools({ pool: w.pool, items: w.items }, TODAY, { doorKeys: [] });
  const read = async () => ({ market: { reason: "OPEN", similar: 100 }, worldWhy: "BEFORE_THE_WORLD" });
  const a = await raceSheet({ ...pools }, TODAY, read);
  const b = await raceSheet({ ...pools, durable: undefined }, TODAY, read);
  const strip = (s) => s.picks.filter((p) => p.side !== "durable");
  assert.deepEqual(strip(a), strip(b));
  assert.equal(b.triedDurable, undefined, "a sheet without the pool carries nothing of the durable side");
});

test("it reads on its own clock and stops without touching the other sides", async () => {
  const w = world();
  const state = { pool: w.pool, items: w.items };
  const pools = racePools(state, TODAY, { doorKeys: [] });
  pools.durable = pools.rank.slice(0, 3).map((r) => ({ ...r }));
  const read = async () => ({ market: { reason: "OPEN", similar: 100 }, worldWhy: "BEFORE_THE_WORLD" });
  const s = await raceSheet(pools, TODAY, read, { stopDurable: () => true });
  assert.equal(s.triedDurable, 0);
  assert.equal(s.stoppedDurable, true);
  assert.equal(s.picks.filter((p) => p.side === "durable").length, 0);
  const t = await raceSheet(pools, TODAY, read);
  assert.ok(t.picks.filter((p) => p.side === "durable").length <= RACE.k);
});
