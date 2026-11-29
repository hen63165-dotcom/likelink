// 🔗 The radar-v2 Edge Function's core (radar-v2/edge/core.js, prepared, not deployed): tokens that
// cannot be made up, AliExpress's own sub-tracking parameters, failover, the bandit, rates only from
// 30 real clicks, a proof view with no score or weight, honeypots and the rate limiter.
import test from "node:test";
import assert from "node:assert/strict";
import { createHmac, randomBytes } from "node:crypto";
import { GO, HONEYPOTS, chooseArm, isHoneypot, limiter, makeToken, pickDestination, rates, rng, tokenOk, verifyView, withTracking } from "../radar-v2/edge/core.js";

const hmac = async (t) => createHmac("sha256", "test-key").update(t).digest();

test("a token carries its own check letters: a made-up one is refused before any database read", async () => {
  const t = await makeToken((n) => randomBytes(n), hmac);
  assert.match(t, /^[a-z2-9]{12}$/);
  assert.equal(await tokenOk(t, hmac), true);
  const forged = t.slice(0, 10) + (t[10] === "a" ? "b" : "a") + t[11];
  assert.equal(await tokenOk(forged, hmac), false);
  assert.equal(await tokenOk("../../etc", hmac), false);
});

test("AliExpress's own sub-tracking parameters on store links only; anything else is refused", () => {
  const u = withTracking("https://s.click.aliexpress.com/e/_abc", { token: "abcdefghjk23", channel: "instagram" });
  const p = new URL(u).searchParams;
  assert.equal(p.get("af"), "instagram");
  assert.equal(p.get("dp"), "abcdefghjk23");
  assert.equal(p.get("cn"), GO.campaign);
  assert.equal(withTracking("https://evil.example/aliexpress.com", {}), null);
  assert.equal(withTracking("http://s.click.aliexpress.com/e/x", {}), null, "https only");
  assert.equal(withTracking("javascript:alert(1)", {}), null);
  assert.ok(withTracking("https://www.aliexpress.com/item/1005001.html", {}));
});

test("failover: the first destination still healthy; none → no redirect", () => {
  const list = [{ url: "https://s.click.aliexpress.com/e/a", state: "BROKEN" }, { url: "https://s.click.aliexpress.com/e/b", state: "PRICE_OVER_CEILING" }, { url: "https://s.click.aliexpress.com/e/c", state: "OK" }];
  assert.equal(pickDestination(list).url.endsWith("/c"), true);
  assert.equal(pickDestination([{ url: "https://s.click.aliexpress.com/e/a", state: "UNAVAILABLE" }]), null);
});

test("the bandit leans to the variant that converts, keeps exploring, and says no rate under 30 clicks", () => {
  const r = rng(7);
  const arms = [{ clicks: 400, conv: 8 }, { clicks: 400, conv: 40 }, { clicks: 400, conv: 12 }];
  const picks = Array.from({ length: 2000 }, () => chooseArm(arms, r));
  const share = picks.filter((i) => i === 1).length / picks.length;
  assert.ok(share > 0.8, `the best variant gets most of the traffic (${share})`);
  assert.ok(picks.includes(0) && picks.includes(2), "the others are still explored");
  assert.equal(chooseArm([], r), null);
  assert.deepEqual(rates({ clicks: 29, purchases: 3 }).cvr, null);
  assert.deepEqual(rates({ clicks: 100, purchases: 3, commission: 12 }), { clicks: 100, cvr: 3, epc: 0.12 });
});

test("the proof view: hashes, chain, signature and timestamps — never a score, a weight or a reason", () => {
  const entry = { d: "2026-11-30", root: "a".repeat(64), prev: "0".repeat(64), chain: "b".repeat(64), books: { g7: { sha: "c".repeat(64), lines: 80 }, w: { sha: "d".repeat(64), lines: 3 } }, sig: { alg: "Ed25519", kid: "0123456789abcdef", b64: "x" }, ots: [{ cal: "a.pool.opentimestamps.org", b64: "y" }], revealed: { w: "v2|2026-11-30|w|v1\nw|7|current|prior-1|" + "e".repeat(64) } };
  const v = verifyView(entry, { book: "g7", line: "g|7|v2|lk_x" });
  assert.equal(v.found, true);
  assert.equal(v.revealed, false, "an open sheet is not revealed");
  assert.ok(!("lineFound" in v));
  assert.ok(!/score|weight|bias|reason/i.test(JSON.stringify({ ...v, how: "" })), JSON.stringify(v));
  assert.equal(verifyView(null).found, false);
});

test("honeypots and the limiter: a scraper's pattern is blocked, a person's pace is not", () => {
  for (const p of HONEYPOTS) assert.equal(isHoneypot(p), true);
  assert.equal(isHoneypot("/go/abc"), false);
  const lim = limiter({ rate: 6, burst: 3 });
  const t0 = 1_000_000;
  assert.deepEqual([1, 2, 3].map(() => lim.take("v", t0).ok), [true, true, true]);
  assert.equal(lim.take("v", t0).ok, false, "a burst beyond 3 waits");
  assert.equal(lim.take("v", t0 + 20_000).ok, true, "10 seconds later there is room again");
  lim.block("v", t0 + 20_000);
  assert.equal(lim.take("v", t0 + 30_000).why, "blocked");
});
