import test from "node:test";
import assert from "node:assert/strict";
import { pilotReport, pilotCodes, pilotLink, PILOT } from "../src/lib/growth/pilot.js";

const D = 86_400_000, t0 = Date.parse("2026-12-20T10:00:00Z");
test("pilot codes and links: a code names a link, the link carries it", () => {
  const codes = pilotCodes(Uint8Array.from({ length: 400 }, (_, i) => (i * 37) % 256), 20);
  assert.equal(codes.length, 20);
  for (const c of codes) assert.match(c, /^pl_[a-z0-9]{8}$/);
  assert.equal(pilotLink("pl_abcd2345"), "https://likelink.ai/?cid=pl_abcd2345&utm_source=pilot");
  assert.equal(pilotLink("someone@x"), null);
});

test("pilot report: repeat use by Israel day, checks and exits per code, purchases never per participant", () => {
  const funnel = [
    { type: "landing", cid: "pl_aaaaaa11", ts: t0 }, { type: "magic_check", cid: "pl_aaaaaa11", ts: t0 + 60_000 },
    { type: "landing", cid: "pl_aaaaaa11", ts: t0 + 2 * D },
    { type: "landing", cid: "pl_bbbbbb22", ts: t0 },
    { type: "landing", cid: "x_other", ts: t0 }, { type: "landing", ts: t0 },
  ];
  const clicks = [{ productId: "p1", cid: "pl_bbbbbb22", ts: t0 + 1000 }, { productId: "p1", type: "view", cid: "pl_bbbbbb22", ts: t0 }];
  const r = pilotReport({ funnel, clicks, earnings: { paid: 0, confirmed: 0 }, now: t0 + 3 * D });
  assert.equal(r.active, 2);
  assert.equal(r.returned, 1);
  assert.equal(r.checks, 1);
  assert.equal(r.exits, 1, "a view is not an exit");
  assert.equal(r.purchases.state, "NOT_PER_PARTICIPANT");
  assert.equal(r.bar, "RUNNING");
  assert.equal(pilotReport({ now: t0 }).bar, "NOT_STARTED");
  const late = pilotReport({ funnel, clicks, now: t0 + (PILOT.days + 1) * D });
  assert.equal(late.bar, "MISSED", "the bar written in advance is reported as missed, never moved");
});

test("the pilot code stays on the device and is carried by later visits (attribution.js)", async () => {
  const store = new Map(), sess = new Map();
  globalThis.localStorage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) };
  globalThis.sessionStorage = { getItem: (k) => sess.get(k) ?? null, setItem: (k, v) => sess.set(k, v) };
  globalThis.document = { referrer: "" };
  const { landingAttribution, PILOT_KEY } = await import("../src/lib/attribution.js");
  globalThis.window = { location: { search: "?cid=pl_abcd2345&utm_source=pilot" } };
  assert.equal(landingAttribution().cid, "pl_abcd2345");
  assert.equal(store.get(PILOT_KEY), "pl_abcd2345");
  sess.clear();
  globalThis.window = { location: { search: "" } };
  assert.deepEqual(landingAttribution(), { src: "pilot", cid: "pl_abcd2345" }, "a later visit without the link still counts");
  globalThis.window = { location: { search: "?utm_source=instagram" } };
  assert.equal(landingAttribution().src, "instagram", "a newer source of this visit wins");
  delete globalThis.window; delete globalThis.document; delete globalThis.localStorage; delete globalThis.sessionStorage;
});
