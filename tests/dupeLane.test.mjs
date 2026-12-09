// ✨ The dupe lane (src/lib/growth/dupeLane.js; the owner, 6.12: "כן למסלול דיופים בכל קטגוריה ומוצר שיש בעולם ורק
// ברמה הכי גבוהה שקיימת מבחינת כל פרמטר מכירתי פרסומי ויזואלי"). These tests pin: only look-alikes, only the ones
// the market check refused as saturated or buzzing (an open one goes through the main lane), every other gate of the
// engine kept, a bar above the engine's own, two a day, ≥ 95% satisfaction at send, and the wiring.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DUPE_LANE, dupePlan, dupeRejection, dupeSatisfied, dupesToday, isDupe } from "../src/lib/growth/dupeLane.js";
import { ENGINE, candidatesFrom } from "../src/lib/growth/channelEngine.js";
import { channelCard } from "../src/lib/growth/channelCard.js";

const NOW = Date.parse("2026-12-06T12:00:00Z");
const BUY = (k) => `https://s.click.aliexpress.com/s/${k}pyFri10M6ltAv61YZY9TfrxiDaaFXRre`;
const IMG = (f) => `https://ae-pic-a1.aliexpress-media.com/kf/${f}.jpg`;
const look = { id: "platform-fur-slippers", kind: "style", stage: "STEADY", he: "נעלי בית פלטפורמה עם פרווה", match: ["נעלי בית פרווה"], gap: { state: "ARRIVED", he: "כבר מחפשים בארץ", confidence: "HIGH" }, world: { state: "KNOWN" }, measured: "2026-12-06" };
const gadget = { id: "selfie-tripod", kind: "gadget", stage: "STEADY", he: "חצובת סלפי", match: ["חצובת סלפי"], gap: { state: "ARRIVED" }, world: { state: "KNOWN" }, measured: "2026-12-06" };
const SAT = { state: "SATURATED", similar: 48_000 };
const row = (id, kind, title, extra = {}) => ({
  id, kind, title, storeTitle: title, image: IMG(`S${id}xxxxxxxxxxxxxxxx`), buy: BUY(id), price: 39.9, orders: 2400, ordersBefore: 1500,
  from: "2026-11-30", to: "2026-12-06", weekPct: 42.9, compared: 6, hotSellers: 3, cheapest: 36.5, sat: "95+", market: SAT, words: 2, ...extra,
});
const board = (pool, waves = []) => ({ at: "2026-12-06T05:50:35.952Z", concepts: [look, gadget], record: {}, pool: { list: pool }, waves: { list: waves } });
const brandWave = (extra = {}) => ({
  token: "famousbrand", reason: "BRAND",
  alt: { id: "1005000000000777", title: "Women's Quilted Crossbody Bag Chain Strap", image: IMG("Squiltedbag000000000000001"), buy: BUY("q"), price: 49.9, orders: 3100, ordersBefore: 2100, from: "2026-11-30", to: "2026-12-06", weekPct: 34.6, market: { state: "BUZZ", similar: 900, buzz: ["tiktok"] }, ...extra },
});

test("a dupe is a look the radar measures, or a brand wave's legal look-alike — never a plain product", () => {
  const c = candidatesFrom(board([row("1005000000000001", look.id, "Women Platform Fur Slippers Winter Plush"), row("1005000000000002", gadget.id, "Phone Selfie Tripod Stand Bluetooth")]), [], { now: NOW });
  assert.equal(isDupe(c.find((x) => x.itemId === "1005000000000001")), true);
  assert.equal(isDupe(c.find((x) => x.itemId === "1005000000000002")), false);
  assert.equal(dupeRejection(c.find((x) => x.itemId === "1005000000000002"), { now: NOW }), "not_a_dupe");
});

test("the lane takes back exactly the look-alikes the market check refused, at a bar above the engine's", () => {
  const pass = row("1005000000000001", look.id, "Women Platform Fur Slippers Winter Plush");
  const plan = dupePlan(board([pass], [brandWave()]), [], { now: NOW });
  const ids = plan.ranked.map((c) => c.itemId).sort();
  assert.deepEqual(ids, ["1005000000000001", "1005000000000777"], "a saturated look and a buzzing brand look-alike");
  assert.ok(plan.ranked.every((c) => c.lane === "dupe" && ["SATURATED", "BUZZ"].includes(c.market.was)));
  assert.ok(DUPE_LANE.minWeekPct > ENGINE.hot.minWeekPct && DUPE_LANE.minOrders > ENGINE.hot.minOrders, "above the engine's own bar");
  const why = (extra) => dupeRejection(candidatesFrom(board([row("1005000000000003", look.id, "Women Platform Fur Slippers Winter Plush", extra)]), [], { now: NOW })[0], { now: NOW });
  assert.equal(why({ market: { state: "OPEN", similar: 800 } }), "main_lane", "an open look goes through the main lane");
  assert.equal(why({ market: null }), "market_unmeasured", "unmeasured never posts");
  assert.equal(why({ weekPct: 15, orders: 1725 }), "dupe_not_hot_enough");
  assert.equal(why({ orders: 420, ordersBefore: 260 }), "dupe_too_few_orders");
  assert.equal(why({ price: 59.9 }), "dupe_price_above_cheapest", "within 25% of the cheapest rising seller");
  assert.equal(why({ sat: "low" }), "low_satisfaction");
  assert.equal(why({ title: "Gucci Platform Fur Slippers", storeTitle: "Gucci Platform Fur Slippers" }), "brand_name", "the brand's name never posts");
  assert.equal(why({ to: "2026-12-01" }), "stale_measurement");
  assert.equal(why({ buy: "https://example.com/x" }), "no_own_affiliate_link");
  assert.equal(why({ visual: "MISMATCH" }), "photo_shows_another_kind");
});

test("two a day at most (Israel time), and ≥ 95% satisfaction read at send", () => {
  const at = (iso, lane = "dupe", state = "SENT") => ({ channel: "telegram", lane, state, at: iso });
  const h = [at("2026-12-06T07:00:00Z"), at("2026-12-06T09:00:00Z", "main"), at("2026-12-05T22:30:00Z"), at("2026-12-05T21:59:00Z", "dupe", "FAILED")];
  assert.equal(dupesToday(h, { now: NOW }), 2, "22:30 UTC on 5.12 is already 6.12 in Israel; a failed send counts nothing");
  // 9.12 (the owner: the channel is dupes only): up to four a day.
  assert.equal(DUPE_LANE.perDay, 4);
  assert.ok(dupesToday(h, { now: NOW }) < DUPE_LANE.perDay);
  assert.equal(dupesToday(h, { now: Date.parse("2026-12-07T08:00:00Z") }), 0);
  assert.equal(dupeSatisfied({ sat: "97+" }), true);
  assert.equal(dupeSatisfied({ sat: "95+" }), true);
  assert.equal(dupeSatisfied({ sat: null }), false, "an unread satisfaction never posts a dupe");
  assert.equal(dupeSatisfied({ sat: "low" }), false);
});

test("the post says it is a dupe, and nothing about the market being open", () => {
  const [pick] = dupePlan(board([row("1005000000000001", look.id, "Women Platform Fur Slippers Winter Plush", { storeTitle: "כפכפי פרווה פלטפורמה לנשים לחורף" })]), [], { now: NOW }).ranked;
  const card = channelCard({ ...pick, title: "כפכפי פרווה פלטפורמה לנשים לחורף" }, { price: 39.9, photo: IMG("Sclean0000000000000001"), buy: pick.link });
  assert.match(card.lines[0], /דיופ ללוק/);
  assert.doesNotMatch(card.lines.join("\n"), /פתוח|רווי|מודעות דומות/);
});

test("wired (9.12: dupes only, dupes first): the runner tries the lane before the main lane, marks the claim, checks satisfaction; the photo check reads dupes", () => {
  const run = readFileSync("api/autopilot.mjs", "utf8");
  assert.match(run, /import \{ DUPE_LANE, dupePlan, dupeSatisfied, dupesToday, isDupe \} from "\.\.\/src\/lib\/growth\/dupeLane\.js"/);
  assert.match(run, /let sel = dupes\.length \? selectNext\(dupes,/, "dupes first");
  assert.match(run, /if \(!sel\.pick && sel\.reason !== "too_soon"\)/, "never inside the 90-minute gap");
  assert.match(run, /ranked = ranked\.filter\(isDupe\);/, "the main lane holds only dupes");
  assert.match(run, /kvGet\("shelf:dupes"\)/, "the trend shelf's dupes of the morning");
  assert.match(run, /pick\.lane === "dupe" && !dupeSatisfied\(facts\) \? "dupe_satisfaction_at_send"/);
  assert.match(run, /lane: pick\.lane === "dupe" \? "dupe" : "main"/);
  assert.match(run, /dupesToday\(hist\.value, \{ now \}\) < DUPE_LANE\.perDay/);
  const door = readFileSync("api/_utils/marketingEngineHandler.mjs", "utf8");
  assert.match(door, /dupePlan\(board, mine, \{ now: now\(\) \}\)\.ranked/);
});
