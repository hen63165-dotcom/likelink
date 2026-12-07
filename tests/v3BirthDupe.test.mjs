// 👶→🛍️ From a birth to its dupe (radar-v3/lib/birthDupe.js; the owner, 7.12: "the connection for every product in
// the world"): a clean look-alike only (no brand, maker, model or copy claim), well rated and selling, and offered to the
// channel only once its orders were measured rising over days.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { BIRTH_DUPE, dupeQueryOf, pickDupes, readyDupes, trackDupes, weekPctOf } from "../radar-v3/lib/birthDupe.js";
import { channelCandidate } from "../src/lib/growth/birthDupeLane.js";

const row = (id, title, o = {}) => ({ product_id: id, product_title: title, target_sale_price: "49.9", product_main_image_url: "//ae01.alicdn.com/kf/x.jpg", evaluate_rate: "97.1%", lastest_volume: 800, ...o });

test("the search: a birth's Latin words; a Hebrew-only name waits", () => {
  assert.equal(dupeQueryOf("care watch who"), "care watch who");
  assert.equal(dupeQueryOf("שעון לבן"), null);
  assert.equal(dupeQueryOf("care שעון watch"), "care watch");
});

test("only clean, well-rated, selling look-alikes, best first, three at most", () => {
  const rows = [
    row("1005000000000001", "White ceramic octagon watch who cares dial", { lastest_volume: 2000 }),
    row("1005000000000002", "Patek Philippe style white watch", { lastest_volume: 9000 }),
    row("1005000000000003", "1:1 replica ceramic watch"),
    row("1005000000000004", "White silicone watch", { evaluate_rate: "91%" }),
    row("1005000000000005", "White sports watch", { lastest_volume: 120 }),
    row("1005000000000006", "Minimal white watch", { lastest_volume: 900 }),
    row("1005000000000007", "Square white watch", { lastest_volume: 700 }),
    row("1005000000000008", "Round white watch", { lastest_volume: 600 }),
  ];
  const kept = pickDupes(rows);
  assert.deepEqual(kept.map((k) => k.itemId), ["1005000000000001", "1005000000000006", "1005000000000007"]);
  assert.ok(kept.every((k) => k.image.startsWith("https://")));
});

test("ready only once its orders rose ≥ 20% a week over 3+ days", () => {
  let book = trackDupes({}, [{ itemId: "1", birth: "b", title: "t", image: null, orders: 1000 }], {}, "2026-12-07");
  assert.deepEqual(readyDupes(book, "2026-12-07"), []);
  book = trackDupes(book, [], { 1: 1100 }, "2026-12-09");
  assert.equal(weekPctOf(book["1"].reads), null); // 2 days apart: too soon
  book = trackDupes(book, [], { 1: 1200 }, "2026-12-10");
  assert.equal(weekPctOf(book["1"].reads), 46.7);
  assert.equal(readyDupes(book, "2026-12-10")[0].itemId, "1");
  const flat = trackDupes(trackDupes({}, [{ itemId: "2", orders: 1000 }], {}, "2026-12-07"), [], { 2: 1010 }, "2026-12-14");
  assert.deepEqual(readyDupes(flat, "2026-12-14"), []);
  assert.deepEqual(trackDupes(flat, [], {}, "2027-02-01"), {});
});

test("a ready dupe becomes the channel's candidate: a dupe lane pick with its own trend and the store link", () => {
  const c = channelCandidate({ itemId: "1005000000000001", title: "White ceramic watch", birth: "care watch who", weekPct: 46.7, orders: 1200 });
  assert.equal(c.lane, "dupe");
  assert.equal(c.source, "birth_dupe");
  assert.deepEqual(c.keys, ["item:1005000000000001"]);
  assert.equal(c.trend.key, "birth:care watch who");
  assert.equal(c.linkKind, "store");
  assert.equal(channelCandidate({ itemId: "x" }), null);
});

test("the channel reads them under the dupe lane's cap, identity check and clean photo; the queue is written from main only", () => {
  const auto = readFileSync("api/autopilot.mjs", "utf8");
  assert.match(auto, /if \(dupeRoom\) \{\s*\n\s*const \{ channelCandidate \}/);
  assert.match(auto, /identityRefusal\(c\.title\)/);
  const pass = readFileSync("scripts/radar-v3/birthDupes.mjs", "utf8");
  assert.match(pass, /env\.GITHUB_REF === "refs\/heads\/main"/);
  assert.equal(BIRTH_DUPE.minWeekPct, 20);
});
