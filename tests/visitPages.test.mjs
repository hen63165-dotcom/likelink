// 📊 Every section a visit opens, and the address it used (15.12, the owner: "check the visitor measurement… and the
// real use of the radar"). Until then only a visit's first page was recorded, so a visitor who came in on the home
// and went on to the radar was never counted there, and nothing said which of the site's addresses was used.
import test from "node:test";
import assert from "node:assert/strict";
import { FUNNEL_TYPES, SITE_HOSTS, sectionOf } from "../src/lib/funnel.js";
import { applyStoreWritePolicy } from "../api/_utils/storeWritePolicy.mjs";
import { growthMetrics } from "../src/lib/growth/metrics.js";

test("a path's section is its first part, the English pages keep their second", () => {
  assert.equal(sectionOf("/"), "/");
  assert.equal(sectionOf("/radar"), "/radar");
  assert.equal(sectionOf("/radar?tab=proof"), "/radar");
  assert.equal(sectionOf("/p/ae-1005007011405828"), "/p");
  assert.equal(sectionOf("/en/radar"), "/en/radar");
  assert.equal(sectionOf("/Magic"), "/magic");
  assert.equal(sectionOf("/<script>"), null);
  assert.ok(FUNNEL_TYPES.includes("page"));
});

test("the server keeps a page step and a known host, and drops any other host", () => {
  const ctx = { now: Date.now(), actor: null };
  const next = JSON.stringify([
    { id: "p1", type: "page", ts: Date.now(), place: "/radar", host: "likelink.ai" },
    { id: "p2", type: "landing", ts: Date.now(), place: "/", host: "evil.example", src: "instagram" },
  ]);
  const r = applyStoreWritePolicy("marketplace:funnel", "[]", next, ctx);
  assert.equal(r.ok, true);
  assert.deepEqual(r.value.find((e) => e.id === "p1"), { id: "p1", type: "page", ts: r.value.find((e) => e.id === "p1").ts, place: "/radar", host: "likelink.ai" });
  assert.equal("host" in r.value.find((e) => e.id === "p2"), false);
  for (const h of SITE_HOSTS) {
    const ok = applyStoreWritePolicy("marketplace:funnel", "[]", JSON.stringify([{ id: "h", type: "page", ts: Date.now(), place: "/", host: h }]), ctx);
    assert.equal(ok.value[0].host, h);
  }
});

test("the metrics count sections and addresses apart from visits; a section never counts as a visit", () => {
  const now = Date.parse("2026-12-16T12:00:00Z");
  const funnel = [
    { type: "landing", ts: now - 1000, place: "/", host: "likelink.ai" },
    { type: "landing", ts: now - 2000, place: "/" },
    { type: "page", ts: now - 900, place: "/" },
    { type: "page", ts: now - 800, place: "/radar" },
    { type: "page", ts: now - 700, place: "/radar" },
  ];
  const m = growthMetrics({ funnel, now });
  assert.equal(m.visits.d7, 2);
  assert.deepEqual(m.pages.d7.find((x) => x.key === "/radar"), { key: "/radar", count: 2 });
  assert.deepEqual(m.hosts, [{ key: "likelink.ai", count: 1 }, { key: "unrecorded", count: 1 }]);
  assert.ok(m.pages.since);
});
