// 🖱️ The channel's real clicks (src/lib/growth/clickLedger.js, api/_utils/outHandler.mjs; the owner, 9.12: "count real
// clicks before the purchase, on condition the count is real and never inflated").
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { addPress, channelResults, countable, forwardable, postIdOf } from "../src/lib/growth/clickLedger.js";
import { createOutHandler } from "../api/_utils/outHandler.mjs";

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const ID = "telegram_mxftpgm0_xw90y7";
const PHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148";
const V1 = "a".repeat(24), V2 = "b".repeat(24);

test("a press is counted once per visitor per post per day; a second visitor counts", () => {
  const t = Date.parse("2026-12-09T10:00:00Z");
  let r = addPress({}, { postId: ID, visitor: V1, now: t });
  assert.equal(r.counted, true);
  r = addPress(r.ledger, { postId: ID, visitor: V1, now: t + 60_000 });
  assert.equal(r.counted, false, "the same person pressing again the same day is never counted twice");
  r = addPress(r.ledger, { postId: ID, visitor: V2, now: t + 60_000 });
  assert.equal(r.counted, true);
  r = addPress(r.ledger, { postId: ID, visitor: V1, now: t + 86_400_000 });
  assert.equal(r.counted, true, "the next day is a new press");
  assert.equal(r.ledger.posts[ID].presses.length, 3);
  assert.equal(addPress({}, { postId: "../evil", visitor: V1 }).counted, false);
});

test("bots, link previews and prefetches are never counted", () => {
  assert.equal(countable({ ua: PHONE }), true);
  for (const ua of ["TelegramBot (like TwitterBot)", "WhatsApp/2.23", "facebookexternalhit/1.1", "curl/8.0", "Googlebot/2.1", ""]) assert.equal(countable({ ua }), false, ua);
  assert.equal(countable({ ua: PHONE, purpose: "prefetch" }), false);
  assert.equal(countable({ ua: PHONE, method: "HEAD" }), false);
});

test("the door forwards only to the store link the post itself sent; anything else is 404", async () => {
  assert.equal(forwardable("https://s.click.aliexpress.com/e/_c3ABcd"), "https://s.click.aliexpress.com/e/_c3ABcd");
  assert.equal(forwardable("https://www.aliexpress.com/item/1005010285569235.html"), "https://www.aliexpress.com/item/1005010285569235.html");
  for (const bad of ["https://evil.com/e/x", "http://s.click.aliexpress.com/e/x", "javascript:alert(1)", ""]) assert.equal(forwardable(bad), null, bad);
  assert.equal(postIdOf(ID), ID);
  assert.equal(postIdOf("x?p=https://evil.com"), null);

  const history = [{ id: ID, state: "SENT", at: "2026-12-09T07:45:16.632Z", out: "https://s.click.aliexpress.com/e/_c3ABcd" }, { id: "telegram_aaaa1111_bbbb22", state: "SENT", out: "https://evil.com/" }];
  let store = { value: null, version: null };
  const h = createOutHandler({
    kvGet: async () => history,
    read: async () => ({ ok: true, value: store.value, version: store.version }),
    swap: async (_k, v) => { store = { value: v, version: String(Date.now()) }; return true; },
    env: { AUTOPILOT_SECRET: "s" },
  });
  const call = async (p, ua = PHONE) => {
    const res = { statusCode: 0, headers: {}, setHeader(k, v) { this.headers[k.toLowerCase()] = v; }, end() {} };
    await h({ url: `/api/store?mode=out&p=${encodeURIComponent(p)}`, method: "GET", headers: { "user-agent": ua, "x-forwarded-for": "1.2.3.4" } }, res);
    return res;
  };
  const ok = await call(ID);
  assert.equal(ok.statusCode, 302);
  assert.equal(ok.headers.location, "https://s.click.aliexpress.com/e/_c3ABcd");
  assert.equal(store.value.posts[ID].presses.length, 1);
  await call(ID); // the same visitor again
  assert.equal(store.value.posts[ID].presses.length, 1);
  await call(ID, "TelegramBot (like TwitterBot)");
  assert.equal(store.value.posts[ID].presses.length, 1, "a preview is forwarded, never counted");
  assert.equal((await call("telegram_aaaa1111_bbbb22")).statusCode, 404, "a record whose link is not the store's is never forwarded");
  assert.equal((await call("telegram_zzzz9999_none00")).statusCode, 404);
  assert.ok(!JSON.stringify(store.value).includes("1.2.3.4"), "the address is never kept");
});

test("the results: presses at 1/3/7 days, visitors, hours to the first press, the item's orders in the store's report", () => {
  const at = Date.parse("2026-12-09T07:45:00Z");
  const ledger = { posts: { [ID]: { first: at + 3_600_000, presses: [[at + 3_600_000, V1], [at + 2 * 86_400_000, V2], [at + 5 * 86_400_000, V1]] } } };
  const [row] = channelResults([{ id: ID, state: "SENT", at: new Date(at).toISOString(), itemId: "1005010379628059", title: "x", out: "https://s.click.aliexpress.com/e/_c" }], ledger, { items: { "1005010379628059": { orders: 2, estimatedCommission: 0.5 } } }, { now: at + 6 * 86_400_000 });
  assert.deepEqual(row.presses, { d1: 1, d3: 2, d7: 3, all: 3 });
  assert.equal(row.visitors, 2);
  assert.equal(row.hoursToFirst, 1);
  assert.equal(row.counted, true);
  assert.deepEqual(row.itemOrders30d, { orders: 2, estimatedCommission: 0.5 });
});

test("wiring: the channel's buy button is the site's /out door, the store link kept on the post; the routes and the owner's report exist", () => {
  const ap = read("api/autopilot.mjs");
  assert.match(ap, /const outLink = forwardable\(storeLink\) \? `\$\{CARD\.site\}\/out\/\$\{claim\.id\}` : null;/);
  assert.match(ap, /if \(outLink\) claim\.out = storeLink;/);
  assert.match(read("api/store.mjs"), /get\('mode'\) === 'out'/);
  const v = JSON.parse(read("vercel.json"));
  assert.ok(v.rewrites.some((r) => r.source === "/out/:id" && r.destination.endsWith("/functions/v1/api/store?mode=out&p=:id")));
  assert.match(read("public/_redirects"), /^\/out\/\*\s+https:\/\/vjitiuirqfysexsxdxqx\.supabase\.co\/functions\/v1\/api\/store\?mode=out&p=:splat\s+200$/m);
  assert.match(read("api/_utils/marketingEngineHandler.mjs"), /op === "channel-results"/);
});
