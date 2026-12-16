// The home's upgrade from the owner's prototype (9.12; src/lib/v2/homeUpgrade.js, HomeUpgrade.jsx): the prototype's
// products, results and timeline points were samples, so here every tab, line and stop comes from the site's own
// records, an empty tab is left out, and the public words follow the site's rules (no "לא"/"אין", no claim).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { collectionTabs, envelopeTimeline, modeOf, trustStrip, COLLECTION_MAX } from "../src/lib/v2/homeUpgrade.js";

const read = (f) => readFileSync(f, "utf8");
const NOW = Date.parse("2026-12-09T08:00:00Z");
const kv = JSON.parse(read("public/snapshot/kv.json"));
const raw = kv.keys["marketplace:products"];
const catalog = (typeof raw === "string" ? JSON.parse(raw) : raw).filter((p) => p.status === "approved");

// 16.12, the owner: the first screen is the radar; the shop opens when chosen and lives on /shop.
test("the switch opens on the radar unless the shop was chosen", () => {
  assert.equal(modeOf(null), "merchants");
  assert.equal(modeOf("x"), "merchants");
  assert.equal(modeOf("buyers"), "buyers");
});

test("the collection's tabs on the real catalog: all first, every tab with products, none over the cap", () => {
  const tabs = collectionTabs({ products: catalog, now: NOW });
  assert.equal(tabs[0].id, "all");
  for (const t of tabs) {
    assert.ok(t.items.length > 0 && t.items.length <= COLLECTION_MAX, t.id);
    assert.ok(t.count >= t.items.length);
    assert.match(t.to, /^\/products/);
  }
  const deal = tabs.find((t) => t.id === "deal");
  if (deal) for (const p of deal.items) assert.ok(Number(p.deal?.discountPct) > 0, "a deal tab holds only the radar's real deals");
  assert.deepEqual(collectionTabs({ products: [] }), []);
});

test("the trust strip says only what is true this morning", () => {
  const fresh = trustStrip({ pulse: { anchor: { d: "2026-12-08", height: 979250 } }, board: { at: "2026-12-09T06:00:00Z" }, now: NOW }).map((x) => x.id);
  assert.deepEqual(fresh, ["bitcoin", "prices", "ad"]);
  const stale = trustStrip({ pulse: { anchor: { d: "2026-11-20", height: 1 } }, board: { at: "2026-11-20" }, now: NOW }).map((x) => x.id);
  assert.deepEqual(stale, ["ad"]);
});

test("the envelope's timeline has only real stops: sealed at 0, measured now, opens", () => {
  const s = envelopeTimeline({ sealed: "2026-12-01", change: 42.5, dayN: 8, due: "2026-12-15" }, "2026-12-09");
  assert.deepEqual(s.map((x) => x.id), ["sealed", "now", "opens"]);
  assert.equal(s[0].change, 0);
  assert.equal(s[1].change, 42.5);
  assert.equal(s[2].change, null);
  assert.equal(envelopeTimeline({ sealed: "bad", change: 1 }), null);
  assert.equal(envelopeTimeline(null), null);
});

test("the public words: no 'לא'/'אין', no sample, no promise", () => {
  const src = read("src/components/discover/HomeUpgrade.jsx") + read("src/lib/v2/homeUpgrade.js");
  const he = [...src.matchAll(/"([^"]*[֐-׿][^"]*)"|`([^`]*[֐-׿][^`]*)`/g)].map((m) => m[1] || m[2]);
  for (const w of he) {
    assert.doesNotMatch(w, /(^|[\s"'(])(לא|אין|ללא)(?=[\s,.:;!?"')]|$)/, w);
    assert.doesNotMatch(w, /דוגמה|מובטח|הכי זול|עמיד במים/, w);
  }
});
