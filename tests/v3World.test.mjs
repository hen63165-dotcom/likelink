// 🌍 Gate 5: the whole world, not one marketplace (radar-v3/lib/world.js, scripts/radar-v3/world.mjs).
// The owner, 5.12: "I asked that it be worldwide and not only AliExpress." Nothing is written down as a
// pick before the world was read for its name: Google's and YouTube's suggestions from every country
// of the main radar's world gap, the world's stores by name and the words of someone looking to buy.
// A world that could not be read is unread, never quiet. No key, no account: the public suggestion
// host only, after its own robots.txt.
import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { BUYING, ORIGINS, SHOP, STORES, WORLD, WORLD_IDS, cleanWorld, marketFacts, shopFacts, worldReading, worldVerdict, worldVerdictBare } from "../radar-v3/lib/world.js";
import { GATE, HUNTER, hunt, marketPasses, nameRow, picksOf, sheetText, worldMark } from "../radar-v3/lib/hunter.js";
import { GAP_CORE, GAP_COUNTRIES } from "../src/lib/growth/worldGap.js";
import { HUNTER_STATE, packVector, run } from "../scripts/radar-v3/run.mjs";
import { boxUrl, worldReader } from "../scripts/radar-v3/world.mjs";
import { openAny, stateKeys } from "../scripts/catalog/radar-state.mjs";

const TODAY = "2026-12-05";
const day = (n) => new Date(Date.parse(`${TODAY}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
const axis = (i, n = 12) => Array.from({ length: n }, (_, k) => (k === i ? 1 : 0));
/** Every country answered, Google and YouTube, with nothing. */
const quiet = () => WORLD_IDS.flatMap((id) => [{ id, yt: false, suggestions: [] }, { id, yt: true, suggestions: [] }]);
const withAnswer = (answers, id, yt, suggestions) => answers.map((a) => (a.id === id && a.yt === yt ? { ...a, suggestions } : a));

test("the countries are the main radar's own world gap, without Israel; the rules ask for no key", () => {
  assert.equal(WORLD_IDS.length, GAP_COUNTRIES.length - 1);
  assert.ok(!WORLD_IDS.includes("il") && ["us", "jp", "kr", "de", "br", "in", "tw"].every((id) => WORLD_IDS.includes(id)));
  assert.deepEqual([WORLD.perRun, WORLD.concurrency, WORLD.keepDays], [16, 4, 21]);
  const src = readFileSync("scripts/radar-v3/world.mjs", "utf8") + readFileSync("radar-v3/lib/world.js", "utf8");
  assert.ok(!/process\.env|API_KEY|TOKEN|SECRET|googleapis|youtube\.com/i.test(src), "the world's reader holds a key or asks an API");
  const u = new URL(boxUrl("frog pen holder", { gl: "de", video: true }));
  assert.deepEqual([u.host, u.pathname, u.searchParams.get("ds"), u.searchParams.get("gl"), u.searchParams.get("oe"), u.searchParams.get("q")], ["suggestqueries.google.com", "/complete/search", "yt", "de", "utf-8", "frog pen holder"]);
  assert.equal(new URL(boxUrl("x y")).searchParams.get("ds"), null);
  // 🛒 The shopping box is the same host and path, asked from the main radar's own thirteen countries.
  const sh = new URL(boxUrl("frog pen holder", { gl: "jp", shop: true }));
  assert.deepEqual([sh.host, sh.pathname, sh.searchParams.get("ds"), sh.searchParams.get("gl")], ["suggestqueries.google.com", "/complete/search", "sh", "jp"]);
  assert.deepEqual([SHOP.ids, SHOP.spreadFrom], [GAP_CORE.map((c) => c.id), 3]);
  assert.ok(SHOP.ids.every((id) => WORLD_IDS.includes(id)));
});

test("🛒 the shopping box can only hold a name back: a store beside it, or shoppers in three countries", () => {
  // In the shopping box "target" is the store and "nearby" a shop that stocks it; in the search box they are ordinary words.
  assert.deepEqual(shopFacts("frog pen holder", ["frog pen holder target", "frog pen holder nearby"]), { stores: ["target"], buy: true });
  assert.deepEqual(marketFacts("frog pen holder", ["frog pen holder target", "frog pen holder nearby"]), { stores: [], buy: false });
  const shopQuiet = () => SHOP.ids.map((id) => ({ id, sh: true, suggestions: [] }));
  const shopWith = (m) => SHOP.ids.map((id) => ({ id, sh: true, suggestions: m[id] ?? [] }));
  // Read and quiet everywhere, the shopping box too: before the world. Its answers never count as the world's.
  let w = worldReading({ phrase: "frog pen holder", answers: [...quiet(), ...shopQuiet()], d: TODAY });
  assert.deepEqual([w.state, w.asked, w.answered, w.shop, worldVerdict(w)], ["WORLD_QUIET", 102, 102, { asked: 13, answered: 13, where: [], stores: {}, buy: [] }, null]);
  // The US shopping box names a store beside it: sold in the world, though the search box and YouTube are quiet.
  w = worldReading({ phrase: "frog pen holder", answers: [...quiet(), ...shopWith({ us: ["frog pen holder target"] })], d: TODAY });
  assert.deepEqual([w.state, w.shop.stores, w.shop.where, worldVerdict(w), worldVerdictBare(w)], ["WORLD_QUIET", { target: ["us"] }, ["us"], "SOLD_IN_WORLD", null]);
  w = worldReading({ phrase: "frog pen holder", answers: [...quiet(), ...shopWith({ au: ["frog pen holder nearby"] })], d: TODAY });
  assert.deepEqual([w.shop.buy, worldVerdict(w)], [["au"], "SOLD_IN_WORLD"]);
  // Shoppers complete it in two countries: first signs, still before the world. In three: held back.
  w = worldReading({ phrase: "frog pen holder", answers: [...quiet(), ...shopWith({ us: ["frog pen holder set"], gb: ["cute frog pen holder"] })], d: TODAY });
  assert.deepEqual([w.shop.where, worldVerdict(w)], [["gb", "us"], null]);
  w = worldReading({ phrase: "frog pen holder", answers: [...quiet(), ...shopWith({ us: ["frog pen holder set"], gb: ["cute frog pen holder"], de: ["frog pen holder kawaii"] })], d: TODAY });
  assert.deepEqual([w.state, w.shop.where, worldVerdict(w), worldVerdictBare(w)], ["WORLD_QUIET", ["de", "gb", "us"], "SPREADING_WORLD", null]);
  // The name alone, or another thing, is no completion of it.
  w = worldReading({ phrase: "frog pen holder", answers: [...quiet(), ...shopWith({ us: ["frog pen holder", "pen holder target"], gb: ["frog pen holder"], de: ["frog pen holder"] })], d: TODAY });
  assert.deepEqual([w.shop.where, w.shop.stores, worldVerdict(w)], [[], {}, null]);
  // A shopping box that did not answer changes nothing; and it never makes an unread world read.
  w = worldReading({ phrase: "frog pen holder", answers: [...quiet(), ...SHOP.ids.map((id) => ({ id, sh: true, suggestions: null }))], d: TODAY });
  assert.deepEqual([w.shop.asked, w.shop.answered, worldVerdict(w)], [13, 0, null]);
  w = worldReading({ phrase: "frog pen holder", answers: [...quiet().map((a) => ({ ...a, suggestions: null })), ...shopQuiet()], d: TODAY });
  assert.deepEqual([w.state, w.answered, worldVerdict(w)], ["UNMEASURED", 0, "WORLD_UNREAD"]);
  // A country outside the thirteen is not a shopping answer; without the shopping box the reading is as before.
  w = worldReading({ phrase: "frog pen holder", answers: [...quiet(), { id: "nl", sh: true, suggestions: ["frog pen holder target"] }], d: TODAY });
  assert.deepEqual([w.shop, worldVerdict(w)], [undefined, null]);
  // What is kept holds numbers and country ids, never a completion's text.
  const kept = cleanWorld(worldReading({ phrase: "frog pen holder", answers: [...quiet(), ...shopWith({ us: ["frog pen holder target secretword"] })], d: TODAY }));
  assert.deepEqual([kept.shop, kept.why], [{ asked: 13, answered: 13, where: ["us"], stores: { target: ["us"] }, buy: [] }, "SOLD_IN_WORLD"]);
  assert.ok(!JSON.stringify(kept).includes("secretword"));
});

test("a store's name or a buying word beside the name: people there already look for it in a store", () => {
  assert.deepEqual(marketFacts("frog pen holder", ["frog pen holder amazon", "frog pen holder", "pen holder"]), { stores: ["amazon"], buy: false });
  assert.deepEqual(marketFacts("frog pen holder", ["frog pen holder temu", "cute frog pen holder shein", "frog pen holder kaufen"]), { stores: ["shein", "temu"], buy: true });
  // Another thing the box offers is not this thing, and a store's name inside the name itself is not a store beside it.
  assert.deepEqual(marketFacts("frog pen holder", ["frog costume amazon", "pen holder walmart"]), { stores: [], buy: false });
  assert.deepEqual(marketFacts("daiso style organizer", ["daiso style organizer", "daiso style organizer diy"]), { stores: [], buy: false });
  // A name with no spaces between its words (Japan), its own stores and "where is it sold".
  assert.deepEqual(marketFacts("ねこのペンおき", ["ねこのペンおき どこで売ってる", "ねこのペンおき ダイソー", "いぬのペンおき 楽天"]), { stores: ["daiso"], buy: true });
  assert.deepEqual(marketFacts("말랑이 테이프", ["말랑이 테이프 쿠팡", "말랑이 테이프 파는곳"]), { stores: ["coupang"], buy: true });
  assert.equal(marketFacts("frog pen holder", null), null);
  // Only names that are no ordinary word: "target", "wish", "action" and "bol" are never read as a store.
  for (const w of ["target", "wish", "action", "bol", "otto"]) assert.ok(!STORES.some(([, re]) => re.test(w)), w);
  assert.ok(BUYING.test("where to buy") && BUYING.test("どこで売ってる") && !BUYING.test("how to make"));
});

test("before the world: read everywhere, searched in at most two countries, no store and no buying word", () => {
  const q = worldReading({ phrase: "frog pen holder", answers: quiet(), d: TODAY });
  assert.deepEqual([q.state, q.measured, q.searched, q.asked, q.answered, worldVerdict(q)], ["WORLD_QUIET", 51, 0, 102, 102, null]);
  // Two countries complete it: first signs, still before the world.
  let a = withAnswer(withAnswer(quiet(), "jp", false, ["frog pen holder cute"]), "kr", true, ["frog pen holder diy"]);
  let w = worldReading({ phrase: "frog pen holder", answers: a, d: TODAY });
  assert.deepEqual([w.state, w.searched, w.where, worldVerdict(w)], ["FIRST_SIGNS", 2, ["jp", "kr"], null]);
  // Three: spreading. Never a pick.
  a = withAnswer(a, "de", false, ["frog pen holder set"]);
  w = worldReading({ phrase: "frog pen holder", answers: a, d: TODAY });
  assert.deepEqual([w.state, worldVerdict(w)], ["SPREADING", "SPREADING_WORLD"]);
  // One country's box names a store beside it: sold in the world, whatever one marketplace says.
  w = worldReading({ phrase: "frog pen holder", answers: withAnswer(quiet(), "br", false, ["frog pen holder mercado livre"]), d: TODAY });
  assert.deepEqual([w.stores, worldVerdict(w)], [{ "mercado libre": ["br"] }, "SOLD_IN_WORLD"]);
  w = worldReading({ phrase: "frog pen holder", answers: withAnswer(quiet(), "fr", true, ["frog pen holder où acheter"]), d: TODAY });
  assert.deepEqual([w.buy, worldVerdict(w)], [["fr"], "SOLD_IN_WORLD"]);
  // The main radar's own echo (TikTok, viral, trending): known.
  w = worldReading({ phrase: "frog pen holder", answers: withAnswer(quiet(), "us", false, ["frog pen holder tiktok"]), d: TODAY });
  assert.deepEqual([w.state, worldVerdict(w)], ["KNOWN", "KNOWN_WORLD"]);
});

test("a world that could not be read is unread, never quiet", () => {
  // Ten countries answered, the rest did not: under the main radar's own line of twelve.
  const few = quiet().map((a, k) => (k < 20 ? a : { ...a, suggestions: null }));
  const w = worldReading({ phrase: "frog pen holder", answers: few, d: TODAY });
  assert.deepEqual([w.state, w.answered, worldVerdict(w)], ["UNMEASURED", 20, "WORLD_UNREAD"]);
  assert.equal(worldVerdict(null), "WORLD_UNREAD");
  assert.equal(worldVerdict({}), "WORLD_UNREAD");
});

test("the place a thing was born may know it: one country more, and its own stores are never the world", () => {
  assert.deepEqual([ORIGINS.JP, ORIGINS.KR], [{ id: "jp", hl: "ja" }, { id: "kr", hl: "ko" }]);
  const origin = { id: "jp", phrase: "ねこのペンおき", suggestions: ["ねこのペンおき ダイソー", "ねこのペンおき どこで売ってる"], yt: [] };
  const w = worldReading({ phrase: "cat pen rest", answers: quiet(), origin, d: TODAY });
  assert.deepEqual([w.state, w.where, w.origin, w.stores, w.buy, worldVerdict(w)], ["FIRST_SIGNS", ["jp"], { id: "jp", n: 2, stores: ["daiso"], buy: true }, {}, [], null]);
  // What is kept and shown holds numbers and country ids, never a completion's text.
  const kept = JSON.stringify(cleanWorld(w));
  assert.ok(!kept.includes("ダイソー") && !kept.includes("どこで") && kept.includes('"why":null'));
});

test("gate 5 in the day's picks: unread waits, a name the world knows is never a pick, calls and controls alike", () => {
  assert.equal(GATE, 5);
  const o = (key, extra = {}) => ({ key, name: key, stores: 4, before: 2, orders: 120, families: [{ family: "factories" }], members: [], centre: axis(0), ...extra });
  const h = { candidates: [o("a b"), o("c d"), o("e f")], controlPool: [o("g h"), o("i j"), o("k l")] };
  const checks = Object.fromEntries(["a b", "c d", "e f", "g h", "i j", "k l"].map((k) => [k, { unknown: true, reason: "OK", similar: 10 }]));
  assert.ok(marketPasses(h.candidates[0], checks, {}) && !marketPasses(o("z z"), checks, {}));
  // Without the world's reading (a pure call, no runner): the market's answer alone, as before.
  assert.equal(picksOf(h, checks, TODAY).calls.length, 3);
  const read = { state: "WORLD_QUIET", searched: 0, measured: 51 };
  const world = { "a b": null, "c d": "SOLD_IN_WORLD", "g h": "KNOWN_WORLD", "i j": null, "k l": null };
  const got = picksOf(h, checks, TODAY, { extra: { world, worldRead: { "a b": read, "i j": read } } });
  assert.deepEqual(got.calls.map((p) => p.key), ["a b"]);
  assert.deepEqual(got.controls.map((p) => p.key), ["i j", "k l"]);
  assert.deepEqual(got.world, { "c d": "SOLD_IN_WORLD", "e f": "WORLD_UNREAD", "g h": "KNOWN_WORLD" });
  assert.deepEqual([got.calls[0].world, got.calls[0].gate], [read, 5]);
  // The pick's line on its sheet says the world it was written in.
  assert.ok(sheetText(TODAY, [{ ...got.calls[0], centre: undefined }]).includes("|world=WORLD_QUIET/0of51"));
  assert.deepEqual(nameRow("x y", { stores: 3, orders: 90, similar: 5 }, "launch", TODAY, { world: { state: "FIRST_SIGNS", searched: 1, measured: 50, where: ["jp"] } }).world, { state: "FIRST_SIGNS", searched: 1, measured: 50 });
  assert.equal(worldMark(null), null);
  assert.equal(HUNTER.minControls >= 1, true);
});

// A small pool: an object three stores sell inside the band (the control pool), and filler.
function pool() {
  const p = {}; const items = {}; const vectors = {};
  let id = 2000;
  const add = (title, vec, { shop, first, orders }) => { const k = String(++id); p[k] = { id: k, title, image: `https://ae01.alicdn.com/kf/${k}.jpg`, link: `https://s.click.aliexpress.com/e/${k}`, price: 20, category: "home", first, seen: TODAY, orders, shop: String(shop) }; items[k] = [[TODAY, orders]]; vectors[k] = vec; };
  add("cloud humidifier lamp desk seed", axis(0), { shop: 1, first: day(-20), orders: 60 });
  for (const s of [11, 12, 13]) add("magnetic spice rack fridge", axis(1), { shop: s, first: day(-10), orders: 30 });
  for (const s of [41, 42, 43]) add("bamboo drawer organizer tray", axis(5), { shop: s, first: day(-3), orders: 5 });
  return { pool: p, items, vectors };
}

test("a morning's run: the control is written only before the world, and says so on its line", async () => {
  const env = { AUTOPILOT_SECRET: "a-test-secret-of-its-own", ALIEXPRESS_APP_KEY: "k", ALIEXPRESS_APP_SECRET: "s", ALIEXPRESS_TRACKING_ID: "t" };
  const w = pool();
  const control = hunt(w, TODAY).controlPool[0];
  assert.ok(control?.name, "the spice rack is in the control pool");
  const go = async (box) => {
    const dir = mkdtempSync(join(tmpdir(), "hunter-in-"));
    const out = mkdtempSync(join(tmpdir(), "hunter-out-"));
    writeFileSync(join(dir, "fresh.json"), JSON.stringify(w.pool));
    writeFileSync(join(dir, "items.json"), JSON.stringify(w.items));
    writeFileSync(join(dir, "embeds.json"), JSON.stringify({ model: "test", vecs: Object.fromEntries(Object.entries(w.vectors).map(([k, v]) => [k, packVector(v)])) }));
    const asked = [];
    const net = async (url, init) => {
      if (init?.method === "POST") return { ok: true, status: 200, json: async () => ({ aliexpress_affiliate_product_query_response: { resp_result: { resp_code: 200, result: { total_record_count: 12, products: { product: [] } } } } }) };
      if (/robots\.txt$/.test(url)) return { status: 404, text: async () => "" };
      const u = new URL(url);
      // The world's reader asks in UTF-8 (its own address); the market's quiet check does not.
      if (u.host === "suggestqueries.google.com" && u.searchParams.get("oe") === "utf-8") { asked.push(u); return box(u); }
      return { status: 200, text: async () => JSON.stringify(["q", []]), arrayBuffer: async () => new ArrayBuffer(8) };
    };
    const logs = [];
    await run({ dir, out, env, fetchImpl: net, log: (l) => logs.push(l), mode: { seal: false, trial: [] } });
    const mine = JSON.parse(openAny(readFileSync(join(out, HUNTER_STATE)), stateKeys(env)).files["hunter.json"]);
    return { mine, logs, asked };
  };
  const answer = (list) => ({ status: 200, text: async () => JSON.stringify(["q", list]) });

  // A quiet world: written, with the world on its line; every country asked, Google's box and YouTube's.
  const a = await go(() => answer([]));
  const pick = a.mine.sheets[0].picks.find((p) => p.role === "control");
  assert.deepEqual([pick.key, pick.gate, pick.world], [control.key, 5, { state: "WORLD_QUIET", searched: 0, measured: 51 }]);
  assert.ok(a.mine.sheets[0].text.includes("|world=WORLD_QUIET/0of51"));
  const forControl = a.asked.filter((u) => u.searchParams.get("q") === control.name.toLowerCase());
  assert.deepEqual([forControl.length, new Set(forControl.map((u) => u.searchParams.get("gl"))).size, forControl.filter((u) => u.searchParams.get("ds") === "yt").length, forControl.filter((u) => u.searchParams.get("ds") === "sh").length], [115, 51, 51, 13]);
  assert.ok(a.logs.some((l) => /^the world, read for the names about to be written \(gate 5: 51 countries/.test(l)));
  assert.ok(a.logs.some((l) => /^the shopping box \(Google's own shopping search, the same public host, 13 countries; it can only hold a name back\): questions 13, answered 13 · names it was read for 1 · names it alone held back today .* 0$/.test(l)));
  assert.deepEqual(a.mine.world[control.name.toLowerCase()].shop, { asked: 13, answered: 13, where: [], stores: {}, buy: [] });
  assert.ok(a.logs.some((l) => /^gate 5, the world: .*written before the world: 0 call\(s\), 1 control\(s\)/.test(l)));

  // Brazil's box completes the name with a store: never written, and the reason is kept without a word of the box.
  const b = await go((u) => answer(u.searchParams.get("gl") === "br" && !u.searchParams.get("ds") ? [`${u.searchParams.get("q")} mercado livre`] : []));
  assert.equal(b.mine.sheets[0].picks.filter((p) => p.key === control.key).length, 0);
  assert.deepEqual([b.mine.world[control.name.toLowerCase()].why, b.mine.world[control.name.toLowerCase()].stores], ["SOLD_IN_WORLD", { "mercado libre": ["br"] }]);
  assert.ok(b.logs.some((l) => /the world held back: .*SOLD_IN_WORLD 1/.test(l)));

  // 🛒 Only the US shopping box names a store beside it: never written, and the log says the shopping box alone held it.
  const s = await go((u) => answer(u.searchParams.get("gl") === "us" && u.searchParams.get("ds") === "sh" ? [`${u.searchParams.get("q")} target`] : []));
  assert.equal(s.mine.sheets[0].picks.filter((p) => p.key === control.key).length, 0);
  assert.deepEqual([s.mine.world[control.name.toLowerCase()].why, s.mine.world[control.name.toLowerCase()].state, s.mine.world[control.name.toLowerCase()].shop.stores], ["SOLD_IN_WORLD", "WORLD_QUIET", { target: ["us"] }]);
  assert.ok(s.logs.some((l) => /^the shopping box .* names it alone held back today .* 1$/.test(l)));

  // The box does not answer: unread. Nothing is written, nothing is called quiet, and the reader stops asking.
  const c = await go(() => ({ status: 429, text: async () => "" }));
  assert.equal(c.mine.sheets[0].picks.length, 0);
  assert.equal(c.mine.world[control.name.toLowerCase()], undefined);
  // (The spark reader asks the same host for its own questions and stops the same way; these are the world's.)
  const worldAsked = c.asked.filter((u) => u.searchParams.get("q") === control.name.toLowerCase());
  assert.ok(worldAsked.length > 0 && worldAsked.length <= WORLD.maxFailures + WORLD.concurrency, "it went on asking a host that refuses");
  assert.ok(c.logs.some((l) => /stopped after too many unusable answers in a row/.test(l)));
  // No log of any of the three names a product.
  for (const r of [a, b, s, c]) assert.ok(!r.logs.join("\n").includes("spice"), "a product in the log");
});

test("the reader keeps a name's reading for the day and reads the place it was born by its own name", async () => {
  const asked = [];
  const net = async (url) => {
    if (/robots\.txt$/.test(url)) return { status: 404, text: async () => "" };
    const u = new URL(url);
    asked.push(u);
    const own = u.searchParams.get("hl") === "ja";
    return { status: 200, text: async () => JSON.stringify(["q", own && !u.searchParams.get("ds") ? ["ねこのペンおき ガチャ"] : []]) };
  };
  const mine = {};
  const door = worldReader({ mine, today: TODAY, fetchImpl: net });
  const first = await door.why("Cat Pen Rest", { country: "JP", own: "ねこのペンおき" });
  assert.deepEqual([first.why, first.world.state, first.world.where, first.world.origin], [null, "FIRST_SIGNS", ["jp"], { id: "jp", n: 1, stores: [], buy: false }]);
  assert.equal(asked.length, 117); // 51 countries twice, the shopping box from thirteen, its own name twice
  assert.deepEqual(asked.filter((u) => u.searchParams.get("hl") === "ja").map((u) => [u.searchParams.get("gl"), u.searchParams.get("q")]), [["jp", "ねこのペンおき"], ["jp", "ねこのペンおき"]]);
  // The same name again the same day: the kept reading, nothing asked.
  await door.why("cat pen rest");
  assert.equal(asked.length, 117);
  // Past the run's count the world is unread: the name waits.
  const small = worldReader({ mine: {}, today: TODAY, fetchImpl: net, rules: { ...WORLD, perRun: 1 } });
  await small.why("one thing");
  assert.equal((await small.why("another thing")).why, "WORLD_UNREAD");
});
