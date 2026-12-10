// 🕯️ The quiet hours of the site's own servers (src/lib/growth/quietHours.js; the owner's rule: nothing is
// posted on Saturday or on Friday from 15:00, Israel time). Found 3.12: the owner's channel engine had no
// such rule and posted on Saturday 21.11 at 18:44; a price flash and a launch post could reach her channel
// outside the engine's gate; and the Instagram package kept in the plan named a maker's brand and model.
// Every clock here is a fixed moment, so the suite reads the same on any day of the week.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DAYLIGHT, QUIET, QUIET_NOTE, israelClock, nextOpenSlot, quietNow } from "../src/lib/growth/quietHours.js";
import { instagramPackage, selectNext } from "../src/lib/growth/channelEngine.js";
import { identityRefusal, identityRefusalStrict } from "../src/lib/growth/storeGate.js";

const at = (iso) => Date.parse(iso);
const il = (t) => new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Jerusalem", weekday: "short", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date(t));

test("quiet on Saturday and on Friday from 15:00, Israel time; open the minute before and from Sunday 00:00", () => {
  // Winter (UTC+2).
  assert.equal(quietNow(at("2026-12-04T12:59:00Z")), false, "Friday 14:59");
  assert.equal(quietNow(at("2026-12-04T13:00:00Z")), true, "Friday 15:00");
  assert.equal(quietNow(at("2026-12-04T22:00:00Z")), true, "Saturday 00:00");
  assert.equal(quietNow(at("2026-12-05T08:00:00Z")), true, "Saturday 10:00");
  assert.equal(quietNow(at("2026-12-05T21:59:00Z")), true, "Saturday 23:59");
  assert.equal(quietNow(at("2026-12-05T22:00:00Z")), false, "Sunday 00:00");
  assert.equal(quietNow(at("2026-12-03T16:00:00Z")), false, "Thursday 18:00");
  // The post that went out: Saturday 21.11.2026 at 18:44, Israel time.
  assert.deepEqual(israelClock(at("2026-11-21T16:44:00Z")), { weekday: "Sat", hour: 18 });
  assert.equal(quietNow(at("2026-11-21T16:44:00Z")), true);
  // Summer (UTC+3): the zone decides, never a fixed offset.
  assert.equal(quietNow(at("2026-07-03T11:59:00Z")), false, "Friday 14:59 in July");
  assert.equal(quietNow(at("2026-07-03T12:00:00Z")), true, "Friday 15:00 in July");
  assert.equal(quietNow(at("2026-07-04T20:59:00Z")), true, "Saturday 23:59 in July");
  assert.equal(quietNow(at("2026-07-04T21:00:00Z")), false, "Sunday 00:00 in July");
  assert.equal(QUIET.fridayFrom, 15);
});

test("the next open slot: after the quiet hours and inside the posting hours", () => {
  // From Friday 15:00 the first posting hour is Sunday 09:00.
  assert.equal(il(nextOpenSlot(at("2026-12-04T13:00:00Z"), { daylight: DAYLIGHT })), "Sun, 06/12/2026, 09:00");
  // Friday 13:00 plus a three-hour interval lands at 16:00, inside the quiet hours → Sunday 09:00.
  assert.equal(il(nextOpenSlot(at("2026-12-04T11:00:00Z") + 180 * 60_000, { daylight: DAYLIGHT })), "Sun, 06/12/2026, 09:00");
  // Saturday night after the quiet hours end is still night for the scheduler → Sunday 09:00.
  assert.equal(il(nextOpenSlot(at("2026-12-05T22:00:00Z"), { daylight: DAYLIGHT })), "Sun, 06/12/2026, 09:00");
  // A weeknight waits for the morning; Friday morning is open.
  assert.equal(il(nextOpenSlot(at("2026-12-01T21:30:00Z"), { daylight: DAYLIGHT })), "Wed, 02/12/2026, 09:00");
  assert.equal(il(nextOpenSlot(at("2026-12-03T22:00:00Z"), { daylight: DAYLIGHT })), "Fri, 04/12/2026, 09:00");
  // An open moment is kept as it is; without posting hours only the quiet hours count.
  const open = at("2026-12-02T10:17:00Z");
  assert.equal(nextOpenSlot(open, { daylight: DAYLIGHT }), open);
  assert.equal(il(nextOpenSlot(at("2026-12-05T10:00:00Z"))), "Sun, 06/12/2026, 00:00");
  // Whatever the start, the slot found is never quiet (a week of half hours).
  for (let t = at("2026-11-29T00:00:00Z"); t < at("2026-12-06T00:00:00Z"); t += 30 * 60_000) {
    const slot = nextOpenSlot(t, { daylight: DAYLIGHT });
    assert.equal(quietNow(slot), false);
    const h = israelClock(slot).hour;
    assert.ok(h >= DAYLIGHT.from && h <= DAYLIGHT.to && slot >= t && slot - t <= 43 * 3_600_000, il(t));
  }
});

test("the owner's channel engine in the quiet hours: nothing is read, nothing is sent, the slot moves to Sunday", async () => {
  const calls = [];
  const realFetch = globalThis.fetch;
  globalThis.fetch = async (url) => { calls.push(String(url)); throw new Error("no network in the quiet hours"); };
  try {
    const { runChannelEngine } = await import("../api/autopilot.mjs");
    const cfg = { enabled: true, intervalMinutes: 180, channels: [{ type: "telegram", botToken: "BOT", chatId: "@chan" }], logs: [] };
    const board = { at: "2026-12-05T05:50:00Z", concepts: [] };
    const saturday = at("2026-12-05T16:44:00Z");
    const r = await runChannelEngine({ __products: [] }, "msd6go4kff49s5", cfg, "https://likelink2.vercel.app", board, { now: saturday });
    assert.deepEqual(r, { ok: false, error: "quiet_hours" });
    assert.equal(calls.length, 0, "not one request: no read, no store check, no send");
    assert.equal(il(cfg.nextRunAt), "Sun, 06/12/2026, 09:14", "half-hour steps from 18:44 reach the first posting hour");
    assert.equal(cfg.logs[0].detail, QUIET_NOTE);
    assert.equal(cfg.logs[0].ok, false);
    // Friday 15:00 the same; Friday 14:59 the engine goes on to its own checks (here: no Telegram channel).
    assert.equal((await runChannelEngine({ __products: [] }, "msd6go4kff49s5", { ...cfg, logs: [] }, "x", board, { now: at("2026-12-04T13:00:00Z") })).error, "quiet_hours");
    assert.equal((await runChannelEngine({ __products: [] }, "msd6go4kff49s5", { channels: [], logs: [] }, "x", board, { now: at("2026-12-04T12:59:00Z") })).error, "no_telegram_channel");
    assert.equal(calls.length, 0);
  } finally { globalThis.fetch = realFetch; }
});

test("every path of the site's servers that posts by itself asks the quiet hours first", () => {
  const src = readFileSync(new URL("../api/autopilot.mjs", import.meta.url), "utf8");
  const part = (from, to) => { const a = src.indexOf(from); assert.ok(a >= 0, from); const b = to ? src.indexOf(to, a) : a + 6000; assert.ok(b > a, to); return src.slice(a, b); };
  // The owner's engine: before any read and before the send.
  const engine = part("export async function runChannelEngine", "export async function runOne");
  assert.ok(engine.indexOf("if (quietNow(now)) return quietRun(cfg, now);") > 0);
  assert.ok(engine.indexOf("quietNow(now)") < engine.indexOf("kvReadVersioned("));
  assert.ok(engine.indexOf("quietNow(now)") < engine.indexOf("sendToChannel("));
  // The owner's channel in every channel mode ("hot", "looks" too).
  const one = part("export async function runOne", "export async function announcePriceDrop");
  assert.ok(one.indexOf("if (ownerChannel && quietNow()) return quietRun(cfg);") > 0);
  assert.ok(one.indexOf("quietNow()") < one.indexOf("return runChannelEngine("));
  assert.ok(one.indexOf("quietNow()") < one.indexOf("lookPool(pool, board)"));
  // The scheduled runs of every studio: a due slot is held, never run.
  const due = part("async function runDue", "return { ok: true, ran, budgetHit, quiet, held: held.length };");
  assert.match(due, /const quiet = quietNow\(\);/);
  assert.ok(due.indexOf("if (quiet) { cfg.nextRunAt = nextOpenSlot(Date.now(), { daylight: DAYLIGHT }); held.push(marketerId); continue; }") < due.indexOf("await runOne("));
  // The brand post: web-only in the quiet hours, whichever job asked.
  assert.match(part("export async function publishBrandPulse"), /const isWebOnly = Boolean\(opts\.webOnly\) \|\| quietNow\(\);/);
  // The scheduler's next slot is never a quiet one.
  assert.match(part("function nextSmartRun", "const isOwnerChannel"), /return nextOpenSlot\(now \+ iv, \{ daylight: DAYLIGHT \}\);/);
  // The two scheduler jobs that can reach an outside channel.
  const jobs = readFileSync(new URL("../src/lib/cloud/autonomousJobs.js", import.meta.url), "utf8");
  for (const id of ["distribution-autorun", "marketing-engine"]) {
    const job = jobs.slice(jobs.indexOf(`registerJob("${id}"`));
    const fn = job.slice(job.indexOf("async fn("), job.indexOf("async fn(") + 700);
    assert.match(fn, /if \(quietNow\(Number\(now\) \|\| Date\.now\(\)\)\) return \{ ok: true, cycle: "[a-z-]+", timestamp: now, outcome: "QUIET_HOURS", results: \[\] \};/, id);
    assert.ok(fn.indexOf("quietNow(") < fn.search(/\bimport\(/), `${id}: asked before anything is loaded`);
  }
});

test("the owner's channel has one door: a price flash and a launch post never reach it", () => {
  const src = readFileSync(new URL("../api/autopilot.mjs", import.meta.url), "utf8");
  const flash = src.slice(src.indexOf("export async function announcePriceDrop"), src.indexOf("async function announceNewProduct"));
  const owner = flash.indexOf('if (isOwnerChannel(marketerId)) return { ok: false, skipped: "owner_channel_engine_only" };');
  const quiet = flash.indexOf('if (quietNow()) return { ok: false, skipped: "quiet_hours" };');
  assert.ok(owner > 0 && quiet > owner);
  assert.ok(quiet < flash.indexOf("kvGet(KV_KEY)") && quiet < flash.indexOf("sendToChannel("), "before the store is read and before the send");
  const launch = src.slice(src.indexOf('if (product.status !== "approved") { json(res, { ok: true, skipped: "not_approved" }'));
  const door = launch.indexOf('if (isOwnerChannel(product.marketerId)) { json(res, { ok: true, skipped: "owner_channel_engine_only" }, 200, req); return; }');
  assert.ok(door > 0 && door < launch.indexOf("await announceNewProduct(store2"));
  assert.match(src, /const isOwnerChannel = \(marketerId\) => marketerId === \(process\.env\.MARKETPLACE_SINGLE_OWNER_ID \|\| "msd6go4kff49s5"\);/);
});

test("the Instagram package is prepared from the gated list: a maker's brand and model never reach it", () => {
  const src = readFileSync(new URL("../api/autopilot.mjs", import.meta.url), "utf8");
  const engine = src.slice(src.indexOf("export async function runChannelEngine"), src.indexOf("export async function runOne"));
  const gate = engine.indexOf("let ranked = plan.ranked.filter((c) => !gateOf(c) && !blocked.has(String(c.itemId)) && cleanPhotoOf(photos, c.itemId, { now }));");
  const pick = engine.indexOf('const ig = selectNext(ranked.filter((c) => !identityRefusalStrict(c.storeTitle || c.title)), [], { channel: "instagram", now });');
  assert.ok(gate > 0 && pick > gate, "picked after the store's gate, the block list and the checked photo");
  assert.ok(engine.indexOf("const gated = { ...plan, instagram: { ...ig, pkg: ig.pick ? instagramPackage(ig.pick) : null } };") > pick);
  assert.equal(engine.split("planProof(gated, {").length - 1, 3, "every plan kept as proof carries the gated package");
  assert.equal(engine.includes("planProof(plan, {"), false);
  // The same functions on the real case: the projector named by its maker and model, and a plain product behind it.
  const cand = (itemId, title, rank) => ({ itemId, productId: `ae-${itemId}`, title, storeTitle: title, keys: [`item:${itemId}`], rank, of: 2, source: "site_hot", link: `https://s.click.aliexpress.com/e/_${itemId}`, linkKind: "store", image: "https://ae01.alicdn.com/kf/a.jpg", trend: { key: `t${itemId}`, he: "טרנד" }, match: { label: "מוצר" }, heat: { score: 80 }, buy: { score: 80 }, evidence: { weekPct: 20, after: 900, before: 700, from: "2026-11-27", to: "2026-12-04" } });
  const projector = cand("1005006000000001", "Magcubic HY300 Pro Projector 4K Android 11", 1);
  const tiles = cand("1005006000000002", "Magnetic Building Tiles for Kids 60 Pieces", 2);
  assert.ok(identityRefusalStrict(projector.storeTitle), "the Instagram package keeps refusing the maker's brand and model (10.12: the channel shows the item without the label)");
  assert.equal(identityRefusal(tiles.storeTitle), null);
  const ranked = [projector, tiles].filter((c) => !identityRefusalStrict(c.storeTitle));
  const ig = selectNext(ranked, [], { channel: "instagram", now: at("2026-12-03T10:00:00Z") });
  assert.equal(ig.pick.itemId, tiles.itemId);
  assert.doesNotMatch(JSON.stringify(instagramPackage(ig.pick)), /magcubic|hy300/i);
  // With every candidate refused there is no package, and the reason is kept.
  const none = selectNext([], [], { channel: "instagram", now: at("2026-12-03T10:00:00Z") });
  assert.equal(none.pick ?? null, null);
  assert.ok(none.reason);
});
