// 🔭 The lens council (radar-v3/lib/lenses.js, the sixth side of radar-v3/lib/race.js; the owner, 5.12: "check how all
// the giants work, unite them into one method nobody thought of, put it in the radar"). Every giant's lens votes on
// every name (1, 0, or null when it could not read), the council reads names in the fusion's order (the pace times every voting lens's lift),
// keeps only the early ones and names the five the lenses agree on most; each lens's weight is its graded lift on
// the race's own picks. These tests pin the votes, the weights (and that a morning never sees its own future), the
// council's picks, its strict rule, that the other sides read what they read before, and the log (counts only).
import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { LENS, LENSES, UNREAD_LENSES, lensContext, lensLines, fusionScore, lensScore, lensWeights, localVotes, memoryOf, netVotes, rememberReads } from "../radar-v3/lib/lenses.js";
import { SATURATION } from "../src/lib/growth/saturation.js";
import { RACE, SIDES, STRICT_SIDES, addSheet, lensRecord, racePools, raceSheet, raceTables, sheetLines, worldTables } from "../radar-v3/lib/race.js";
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
  const add = (title, f) => { const id = String(4_200_000_000 + n++); pool[id] = { id, title, first: day(0) }; items[id] = series(20, f); return id; };
  const old = ["Wireless Earbuds Bluetooth", "Phone Holder Magnetic", "Ring Light Tripod", "Laptop Stand Aluminum", "Car Charger Fast", "Desk Organizer Wooden"]
    .map((t, s) => add(t, (i) => 400 * (1.25 - s * 0.005) ** i));
  const fresh = ["Capybara Squishy Toy", "Mochi Keychain Charm", "Jellyfish Lamp Night", "Cloud Humidifier Desk", "Frog Planter Pot", "Bunny Slippers Fluffy", "Tulip Lamp Glass", "Mushroom Lamp Mini"]
    .map((t, s) => add(t, (i) => 20 * (1.17 - s * 0.006) ** i));
  for (let s = 0; s < 10; s++) add(`Plain Cable Organizer ${s}`, (i) => 200 + i);
  return { pool, items, old, fresh };
}

test("every giant's lens is named with who works that way, and the one unread lens says why", () => {
  assert.deepEqual(LENSES.map((l) => l.id), ["momentum", "microtest", "creators", "sellers", "open", "firstSigns"]);
  for (const l of LENSES) assert.ok(l.mirrors.length > 10);
  assert.deepEqual(UNREAD_LENSES.map((l) => l.id), ["ads"]);
  assert.match(UNREAD_LENSES[0].why, /token/);
  assert.ok(SIDES.includes("council") && STRICT_SIDES.includes("council"));
  const doc = readFileSync(new URL("../docs/research/giants-lens-council.md", import.meta.url), "utf8");
  for (const name of ["Shein", "Zara", "Amazon Movers & Shakers", "Jungle Scout", "Heuritech", "Black Swan", "Spate", "WGSN", "Good Judgment", "Minea", "Temu", "Tmall Innovation Center", "Google Trends", "Exploding Topics", "TikTok Creative Center", "Product Opportunity Explorer", "Particl", "Trend Hunter", "Stylumia", "Similarweb", "EDITED"]) assert.ok(doc.includes(name), `the research names ${name}`);
  assert.match(doc, /checked 2026-12-05/);
});

test("the votes: 1 / 0 from what was read, null when a lens could not read, never a guessed 0", () => {
  const ctx = { cut: 0.2, creators: new Set(["capybara squishy"]), sellers: new Set(["mochi keychain"]) };
  assert.deepEqual(localVotes({ key: "capybara squishy", pace: 0.3, pace3: 0.1, isNew: true }, ctx), { momentum: 1, microtest: 1, creators: 1, sellers: 0 });
  assert.deepEqual(localVotes({ key: "mochi keychain", pace: 0.1, pace3: -0.05, isNew: true }, ctx), { momentum: 0, microtest: 0, creators: 0, sellers: 1 });
  assert.deepEqual(localVotes({ key: null, pace: 0.5, pace3: 0.5, isNew: false }, ctx), { momentum: 1, microtest: 0, creators: null, sellers: null });
  assert.deepEqual(netVotes({ market: { similar: 320 }, searched: 1 }), { open: 1, firstSigns: 1 });
  assert.deepEqual(netVotes({ market: { similar: 1500 }, searched: 0 }), { open: 0, firstSigns: 0 });
  assert.deepEqual(netVotes({ market: { similar: null }, searched: null }), { open: null, firstSigns: null });
  assert.deepEqual(netVotes({ market: { similar: 200 }, searched: 3 }), { open: 1, firstSigns: 0 }, "3 countries is spreading, never a first sign");
  assert.equal(lensScore({ momentum: 1, microtest: 1, open: null, creators: 0 }, { momentum: 0.5 }), 1.5);
  assert.equal(fusionScore({ momentum: 1, creators: 1, open: 0 }, { momentum: 2, creators: 1.5, open: 3 }, 0.2), 0.2 * 2 * 1.5, "the pace times the lift of every lens that voted for it");
  assert.equal(fusionScore({ momentum: 1 }, { momentum: 3 }, -0.1), -0.1, "a pace at or under zero stays as it is");
  assert.equal(fusionScore({}, {}, 0.3), 0.3, "no vote: the pace alone");
});

test("the context: creators from the radar's haul videos in 14 days and the hunter's doors; sellers from the radar's doors this week", () => {
  const state = {
    hauls: { "capybara squishy toy haul": { [day(10)]: ["c1"] }, "frog planter": { [day(15)]: ["c2", "c3"] }, "old thing gadget": { [day(1)]: ["c4"] } },
    noise: { sig: { "mochi keychain": { prelaunch: { first: day(14), last: day(17) } }, "tulip lamp": { shops: { first: day(5), last: day(9) } } } },
  };
  const ctx = lensContext(state, TODAY, { paces: [0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1.0], doorKeys: ["jellyfish lamp"] });
  assert.equal(ctx.cut, 1.0, "the fastest tenth");
  assert.ok(ctx.creators.has("frog planter") && ctx.creators.has("jellyfish lamp"));
  assert.ok(!ctx.creators.has("old thing"), "a creator older than 14 days is out");
  assert.ok(ctx.sellers.has("mochi keychain"));
  assert.ok(!ctx.sellers.has("tulip lamp"), "sellers older than a week are out");
});

test("the weights: 1 until a lens has enough grades with and without its vote, then its lift, never below 0 or above 3", () => {
  assert.deepEqual(lensWeights({}), Object.fromEntries(LENSES.map((l) => [l.id, 1])));
  const w = lensWeights({ creators: { with: { n: 20, hits: 8 }, without: { n: 40, hits: 4 } }, momentum: { with: { n: 9, hits: 9 }, without: { n: 50, hits: 1 } }, open: { with: { n: 30, hits: 0 }, without: { n: 30, hits: 10 } } });
  assert.equal(w.creators, Math.round(((9 / 22) / (5 / 42)) * 1000) / 1000 > LENS.maxWeight ? LENS.maxWeight : Math.round(((9 / 22) / (5 / 42)) * 1000) / 1000);
  assert.equal(w.momentum, 1, "nine grades with its vote is not enough");
  assert.ok(w.open < 0.1, "a lens whose names missed weighs little");
  assert.ok(Object.values(w).every((x) => x >= 0 && x <= LENS.maxWeight));
});

test("the record counts each graded listing once per sheet, skips open, unread and unread votes, and never sees the future", () => {
  const due = (d) => ({ 7: { d: day(d + 7), orders: 0 } });
  const p = (side, id, lens, orders, d) => ({ side, id, base: 10, early: true, lens, at: { 7: { d: day(d + 7), orders } } });
  const sheets = [
    { d: day(0), picks: [p("council", "1", { momentum: 1, creators: null }, 25, 0), p("gated", "1", { momentum: 1, creators: null }, 25, 0), p("rank", "2", { momentum: 0, creators: 0 }, 11, 0)] },
    { d: day(10), picks: [p("council", "3", { momentum: 1 }, 30, 10)] },
  ];
  const r = lensRecord({ sheets }, day(8));
  assert.deepEqual(r.momentum, { with: { n: 1, hits: 1 }, without: { n: 1, hits: 0 } }, "listing 1 once, though two sides held it; sheet 2 is not due yet");
  assert.deepEqual(r.creators, { with: { n: 0, hits: 0 }, without: { n: 1, hits: 0 } }, "a null vote is skipped");
  assert.equal(due(0)[7].orders, 0);
});

test("the pools: the council orders names by the fusion, the pace times every voting lens's lift", () => {
  const w = world();
  const p = racePools(w, TODAY, { doorKeys: [] });
  assert.ok(p.council.length > 0);
  for (let i = 1; i < p.council.length; i++) assert.ok(p.council[i - 1].fscore >= p.council[i].fscore);
  assert.deepEqual(p.council.map((r) => r.id), p.gated.filter((r) => r.key).map((r) => r.id).slice(0, p.council.length), "with every weight at 1 the fusion is the pace's own order");
  const heavy = racePools(w, TODAY, { weights: { microtest: 3, momentum: 0 } });
  assert.ok(heavy.council[0].isNew, "a lens's weight changes the order");
  assert.deepEqual(p.rank.map((r) => r.id), racePools(w, TODAY, { weights: { momentum: 0 } }).rank.map((r) => r.id), "weights never touch the ranking");
});

test("the sheet: the council keeps the early names with the highest fusion; every pick carries its votes; the other sides read what they read before", async () => {
  const w = world();
  const pools = racePools(w, TODAY);
  const known = new Set(pools.rank.map((r) => r.key));
  const read = async (r) => (known.has(r.key)
    ? { market: { unknown: false, reason: "SATURATED", similar: 9000 }, worldWhy: "KNOWN_WORLD", searched: 9 }
    : { market: { unknown: true, reason: "UNKNOWN", similar: r.isNew ? 200 : 1500 }, worldWhy: null, searched: r.isNew ? 1 : 0 });
  const s = await raceSheet(pools, TODAY, read);
  const council = s.picks.filter((p) => p.side === "council");
  assert.equal(council.length, RACE.k);
  assert.ok(council.every((p) => p.early === true && p.lens && Number.isFinite(p.score)));
  for (let i = 1; i < council.length; i++) assert.ok(council[i - 1].score >= council[i].score);
  assert.ok(council.every((p) => p.lens.open !== undefined && p.lens.firstSigns !== undefined), "the network lenses voted too");
  assert.ok(s.picks.filter((p) => p.side === "rank").every((p) => p.lens && p.lens.open === 0), "the ranking's picks carry their votes for the record");
  assert.equal(s.councilEarly >= RACE.k, true);
  assert.deepEqual(s.weights, pools.weights);
  const { council: _c, ...before } = pools;
  const s0 = await raceSheet(before, TODAY, read);
  for (const side of ["radar", "rank", "chance", "gated"]) assert.deepEqual(s.picks.filter((p) => p.side === side).map((p) => p.id), s0.picks.filter((p) => p.side === side).map((p) => p.id), side);
  assert.equal(s0.triedCouncil, undefined);
  let n = 0;
  const stopped = await raceSheet(pools, TODAY, read, { stopCouncil: () => ++n > 2 });
  assert.equal(stopped.triedCouncil, 2);
  assert.match(sheetLines(stopped).join("\n"), /council: read 2 names .* its own reading clock ran out/);
});

const pick = (side, id, base, early, at = {}) => ({ side, id, name: null, base, pace: 0.1, early, market: "UNKNOWN", similar: 100, world: "BEFORE_THE_WORLD", at });

test("its strict rule: its hits against ALL the ranking's hits; a sheet before the side never counts", () => {
  const sheets = [];
  for (let i = 0; i < 6; i++) {
    const d = day(i + 7);
    sheets.push({ d: day(i), v: 2, n: 40, nNew: 8, tried: 4, triedGated: 3, triedCouncil: 9, picks: [
      pick("rank", `${i}01`, 100, false, { 7: { d, orders: 300 } }),
      pick("council", `${i}02`, 40, true, { 7: { d, orders: 90 } }), pick("council", `${i}03`, 40, true, { 7: { d, orders: 85 } }),
    ] });
  }
  sheets.unshift({ d: day(-10), v: 1, n: 40, nNew: 8, tried: 4, picks: [pick("rank", "x1", 100, false, { 7: { d: day(-3), orders: 300 } })] });
  const t = raceTables({ sheets }, day(40))[7];
  assert.equal(t.council.mornings, 6);
  assert.deepEqual([t.council.wins, t.council.losses], [6, 0]);
  assert.equal(t.council.leads, true);
  assert.equal(t.gated.mornings, 6);
  assert.deepEqual([t.gated.wins, t.gated.losses, t.gated.ties], [0, 6, 0], "the gated ranking kept nothing these mornings: its zero against the ranking's hit");
  const w = worldTables({ sheets }, day(40));
  assert.ok(w[7].against.council.wins + w[7].against.council.losses + w[7].against.council.ties <= 6);
  assert.equal(raceTables({ sheets }, day(40))[3].council.leads, false, "the 3-day line is beside the rules");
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

test("the morning's pass writes the council and the lenses' record into the log, counts only", async () => {
  const w = world();
  const env = { ALIEXPRESS_APP_KEY: "k", ALIEXPRESS_APP_SECRET: "s", ALIEXPRESS_TRACKING_ID: "t" };
  const measure = async (name) => ({ check: { unknown: true, reason: "UNKNOWN", phrase: name, similar: 120 } });
  const mine = {};
  const logs = [];
  await racePass({ mine, state: w, today: TODAY, net: true, env, fetchImpl: fakeNet(), log: (l) => logs.push(l), measure, doorNames: [{ name: "Moss Ball Planter", door: "spark", seen: TODAY }] });
  const sheet = mine.race.sheets[0];
  assert.ok(sheet.picks.some((p) => p.side === "council"));
  assert.ok(sheet.weights && Object.keys(sheet.weights).length === LENSES.length);
  const text = logs.join("\n");
  assert.match(text, /race 2026-11-20 council: read \d+ names in the fusion's order/);
  assert.match(text, /race lenses at 7 days \(graded picks of every side\): momentum 0\/0 with/);
  assert.match(text, /unread: ads \(Meta's Ad Library needs the owner's own token\)/);
  assert.doesNotMatch(text, /capybara|squishy|mochi|earbuds|organizer|jellyfish/i);
  for (const id of Object.keys(w.pool)) assert.ok(!text.includes(id), "no item number in the log");
  assert.equal(lensLines({}, {}).length, 1);
  assert.ok(existsSync(new URL("../radar-v3/lib/lenses.js", import.meta.url)));
  assert.equal(addSheet({}, sheet).sheets.length, 1);
});

test("the white space from memory: the radar's own market readings this week, by item and by name; unread stays unread", () => {
  assert.equal(LENS.line, SATURATION.maxSimilar, "the radar's own saturation line, never a new threshold");
  const state = {
    saturation: {
      "111": { d: day(17), reason: "SATURATED", phrase: "capybara squishy", similar: 4100 },
      "222": { d: day(18), reason: "OPEN", phrase: "mochi keychain", similar: 320 },
      "333": { d: day(5), reason: "SATURATED", phrase: "frog planter", similar: 9000 },
      "444": { d: day(16), reason: "BUZZ", phrase: "tulip lamp", similar: 800 },
    },
    window: { hist: { "p:jellyfish+lamp": { r: [[day(14), 2600], [day(18), 2400]] }, "p:cloud+humidifier": { r: [[day(17), 450]] }, "p:bunny+slippers": { r: [[day(2), 9000]] } } },
  };
  const ctx = lensContext(state, TODAY, { paces: [0.1] });
  assert.equal(memoryOf({ id: "111" }, ctx).notEarly, true);
  assert.equal(memoryOf({ id: "444" }, ctx).notEarly, true, "buzz is not early either");
  assert.equal(memoryOf({ id: "333" }, ctx), null, "a reading older than a week is no memory");
  assert.equal(memoryOf({ id: "999", key: "jellyfish lamp" }, ctx).notEarly, true, "by name: the newest reading within the week");
  assert.equal(memoryOf({ id: "999", key: "bunny slippers" }, ctx), null);
  assert.equal(localVotes({ id: "222", key: "mochi keychain", pace: 0.1, pace3: 0.1, isNew: true }, ctx).open, 1, "little competition: the open vote before today's reading");
  assert.equal(localVotes({ id: "998", key: "cloud humidifier", pace: 0.1, pace3: 0.1, isNew: true }, ctx).open, 1);
  assert.equal(localVotes({ id: "111", key: "capybara squishy", pace: 0.1, pace3: 0.1, isNew: true }, ctx).open, 0);
  assert.equal("open" in localVotes({ id: "997", key: "unknown thing", pace: 0.1, pace3: 0.1, isNew: true }, ctx), false, "no memory, no vote");
});

test("the council spends no reading on a name the radar measured saturated this week; every other side reads what it read before", () => {
  const w = world();
  const [a, b] = w.old;
  const state = { pool: w.pool, items: w.items, saturation: { [a]: { d: day(18), reason: "SATURATED", similar: 5000 }, [b]: { d: day(18), reason: "BUZZ", similar: 900 } } };
  const plain = racePools({ pool: w.pool, items: w.items }, TODAY);
  const mem = racePools(state, TODAY);
  assert.ok(plain.council.some((r) => r.id === a), "without memory the council would read it");
  assert.ok(!mem.council.some((r) => r.id === a || r.id === b));
  assert.equal(mem.councilSkipped, 2);
  for (const side of ["rank", "radar", "gated", "chance"]) assert.deepEqual(mem[side].map((r) => r.id), plain[side].map((r) => r.id), `${side} is unchanged`);
});

test("the sheet and the log say how many names the memory saved the council (counts only)", async () => {
  const w = world();
  const [a] = w.old;
  const pools = racePools({ pool: w.pool, items: w.items, saturation: { [a]: { d: day(18), reason: "SATURATED", similar: 5000 } } }, TODAY);
  const sheet = await raceSheet(pools, TODAY, async () => ({ market: { unknown: false, reason: "SATURATED", similar: 5000 }, worldWhy: null, searched: 0 }));
  assert.equal(sheet.councilSkipped, 1);
  const text = sheetLines(sheet).join("\n");
  assert.match(text, /skipped 1 the radar itself measured saturated or buzzing this week/);
  assert.doesNotMatch(text, new RegExp(a));
});

test("the hunter's own memory: every name its race read, kept a week, never today's, never an unread market", () => {
  let mem = rememberReads({}, { "capybara squishy": { reason: "SATURATED", similar: 4100 }, "mochi keychain": { reason: "UNKNOWN", similar: 300 }, "frog planter": { reason: "NOT_CHECKED", similar: null }, "tulip lamp": { reason: "BUZZ", similar: 900 } }, day(12));
  assert.deepEqual(Object.keys(mem).sort(), ["capybara squishy", "mochi keychain", "tulip lamp"], "an unread market is never remembered");
  mem = rememberReads(mem, { "jellyfish lamp": { reason: "SATURATED", similar: 3000 } }, day(18));
  assert.ok("capybara squishy" in mem, "six days old: still remembered");
  assert.ok(!("capybara squishy" in rememberReads(mem, {}, day(20))), "older than a week leaves");
  const ctx = lensContext({}, TODAY, { paces: [0.1], memory: mem });
  assert.equal(memoryOf({ key: "jellyfish lamp" }, ctx).notEarly, true);
  assert.equal(memoryOf({ key: "tulip lamp" }, ctx).notEarly, true);
  assert.equal(memoryOf({ key: "mochi keychain" }, ctx).notEarly, false);
  assert.equal(localVotes({ key: "mochi keychain", pace: 0.1, pace3: 0.1, isNew: true }, ctx).open, 1);
  const same = lensContext({}, day(18), { paces: [0.1], memory: mem });
  assert.equal(memoryOf({ key: "jellyfish lamp" }, same), null, "a morning never reads its own readings as memory");
  const big = Object.fromEntries(Array.from({ length: LENS.memMax + 50 }, (_, i) => [`thing${i} widget`, { reason: "SATURATED", similar: 3000 }]));
  assert.equal(Object.keys(rememberReads({}, big, TODAY)).length, LENS.memMax, "bounded");
});

test("the race pass remembers what every side read on a real sheet, and nothing on a practice sheet", async () => {
  const w = world();
  const logs = [];
  const fetchImpl = async (url) => {
    const u = String(url);
    if (u.includes("robots.txt")) return new Response("User-agent: *\nAllow: /", { status: 200 });
    if (u.includes(SUGGEST_HOST)) return new Response(JSON.stringify(["x", []]), { status: 200, headers: { "content-type": "application/json" } });
    return new Response("{}", { status: 200, headers: { "content-type": "application/json" } });
  };
  const measure = async (name) => ({ check: { unknown: false, reason: "SATURATED", phrase: name, similar: 5000, buzz: [] } });
  const mine = {};
  await racePass({ mine, state: { pool: w.pool, items: w.items }, today: TODAY, net: true, env: {}, fetchImpl, log: (l) => logs.push(l), measure });
  const mem = mine.race.memory || {};
  assert.ok(Object.keys(mem).length > 0, "the names read are remembered");
  assert.ok(Object.values(mem).every((v) => v.d === TODAY && v.reason === "SATURATED"));
  assert.ok(logs.some((l) => /^race memory: \d+ names read in 7 days/.test(l)));
  const before = JSON.stringify(mine.race.memory);
  await racePass({ mine, state: { pool: w.pool, items: w.items }, today: TODAY, net: true, env: {}, fetchImpl, log: (l) => logs.push(l), measure, practice: true });
  assert.equal(JSON.stringify(mine.race.memory), before, "a practice sheet changes no memory");
  const look = logs.find((l) => /with this morning's readings as memory the council skips/.test(l));
  assert.ok(look, "the practice shows the next morning's council");
  assert.match(look, /skips [1-9]\d* names/, "this morning's saturated names are skipped the next morning");
  for (const l of logs.filter((x) => /memory/.test(x))) assert.doesNotMatch(l, /capybara|mochi|earbuds/i, "counts only");
});
