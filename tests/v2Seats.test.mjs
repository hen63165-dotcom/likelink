// 🪑 Capacity-constrained alpha (the owner, 29.11): the Business seat cap, the crowding guard, the per-subscriber canary
// watermark (row order, basket order, a reference per CSV row — never a changed value) and the leak finder that reads
// a leaked list back to the account it came from. Everything here is pure or runs on an in-memory stand-in.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

process.env.AUTOPILOT_SECRET ||= "test-machine-secret";
process.env.SUPABASE_URL ||= "https://db.test";
process.env.SUPABASE_SERVICE_ROLE_KEY ||= "srk";

const S = await import("../radar-v2/edge/seats.js");
const { watermarkMac } = await import("../radar-v2/edge/io.js");
const { picksCsv } = await import("../radar-v2/edge/account.js");
const { publicError, leaks } = await import("../radar-v2/edge/public.js");

const A = "11111111-1111-4111-8111-111111111111";
const B = "22222222-2222-4222-8222-222222222222";
const picks = Array.from({ length: 12 }, (_, i) => ({ id: `2026-11-30|g|7|v2|${i + 1}`, basket: [`10050000000${String(i).padStart(2, "0")}1`, `10050000000${String(i).padStart(2, "0")}2`] }));

test("caps: her number when it is a sane integer, else the defaults (50 seats, 25 accounts a pick)", () => {
  assert.equal(S.capOf({ cap: 80 }), 80);
  assert.equal(S.capOf({ cap: 0 }), 50);
  assert.equal(S.capOf(null), 50);
  assert.equal(S.crowdOf({ cap: 3 }), 3);
  assert.equal(S.crowdOf({ cap: "x" }), 25);
  assert.deepEqual(S.seatsView(50, 52), { cap: 50, taken: 52, left: 0 });
  assert.equal(publicError("business_seats_full").error, "business_seats_full", "a fixed code, never a number");
  assert.equal(leaks(publicError("business_seats_full")), false);
});

test("the watermark: each account gets its own order of the same rows, the same every time; no value changes", async () => {
  const day = "2026-11-30";
  const a1 = await S.permute(picks, (p) => p.id, watermarkMac, A, day);
  const a2 = await S.permute(picks, (p) => p.id, watermarkMac, A, day);
  const b1 = await S.permute(picks, (p) => p.id, watermarkMac, B, day);
  assert.deepEqual(a1.map((p) => p.id), a2.map((p) => p.id), "deterministic");
  assert.notDeepEqual(a1.map((p) => p.id), b1.map((p) => p.id), "per account");
  assert.deepEqual([...a1].sort((x, y) => (x.id < y.id ? -1 : 1)), [...picks].sort((x, y) => (x.id < y.id ? -1 : 1)), "the same rows, untouched");
  const r1 = await S.refOf(watermarkMac, A, picks[0].id);
  assert.match(r1, /^r[0-9a-f]{8}$/);
  assert.notEqual(r1, await S.refOf(watermarkMac, B, picks[0].id));
});

test("the leak finder: a reference names its account exactly; without one, the order decides", async () => {
  const day = "2026-11-30";
  const orderOf = async (acc) => (await S.permute(picks, (p) => p.id, watermarkMac, acc, day)).flatMap((p) => p.basket);
  const refsOf = async (acc) => new Set(await Promise.all(picks.map((p) => S.refOf(watermarkMac, acc, p.id))));
  const candidates = [{ account: A, tier: "business", order: await orderOf(A), refs: await refsOf(A) }, { account: B, tier: "pro", order: await orderOf(B), refs: await refsOf(B) }];
  // A leaked CSV from B: its rows in B's order, with B's references.
  const leakedCsv = (await orderOf(B)).map((id, i) => `${id},${[...candidates[1].refs][Math.floor(i / 2)]}`).join("\n");
  const leak = S.readLeak(leakedCsv);
  assert.equal(leak.ids.length, 24);
  const m = S.findLeak(leak, candidates);
  assert.equal(m[0].account, B);
  assert.ok(m[0].refs > 0);
  // The same list with the reference column removed: the order still names B.
  const bare = S.readLeak((await orderOf(B)).join("\n"));
  const m2 = S.findLeak(bare, candidates);
  assert.equal(m2[0].account, B);
  assert.equal(m2[0].likeness, 1);
  assert.ok(m2[1].likeness < 1);
  assert.equal(S.orderLikeness(["a", "b", "c"], ["c", "b", "a"]), Math.round((1 / 3) * 1000) / 1000);
  assert.deepEqual(S.findLeak(S.readLeak("no ids here"), candidates), []);
});

test("the Business CSV carries each row's reference and never a pick held by the crowding guard", () => {
  const csv = picksCsv([
    { d: "2026-11-30", kind: "growth", h: 7, contender: "v2", due: "2026-12-07", rank: 1, items: [{ id: "1005000000001", url: "https://www.aliexpress.com/item/1005000000001.html" }], base: 120, ref: "rabcdef01" },
    { d: "2026-11-30", kind: "trap", h: 3, contender: "v2", due: "2026-12-03", capped: true },
  ]);
  assert.match(csv, /"ref"/);
  assert.match(csv, /"rabcdef01"/);
  assert.equal(csv.trim().split("\r\n").length, 2, "the header and one row: a held pick is never in the file");
});

test("the room's doors stay behind the owner's session, and the tab reads only the server's answers", () => {
  const owner = readFileSync("radar-v2/edge/owner.js", "utf8");
  const at = owner.indexOf("seatsRoom(req, path");
  assert.ok(at > owner.indexOf("if (!s) return nf(route)"), "after the owner's session check (a 404 like any unknown address before it)");
  const tab = readFileSync("src/components/admin/SeatsTab.jsx", "utf8");
  assert.ok(!/!/.test(tab.replace(/!==|!=|!\w|!\(|\/\/.*$/gm, "")), "no exclamation mark in her words");
  assert.match(readFileSync("radar-v2/supabase/v2_seats.sql", "utf8"), /force row level security/);
});
