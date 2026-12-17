// The edge's version-checked cache for the big kv rows (edge/kvCache.mjs, 16.12, after the 402
// restriction): it may only save a full read. A changed row, a failed probe, a failed read, a write
// or any other row goes through exactly as before.
import { test } from "node:test";
import assert from "node:assert/strict";
import { withKvCache, bigReadOf, MAX_AGE_MS } from "../edge/kvCache.mjs";

const U = "https://x.supabase.co";
const url = (k, sel = "value") => `${U}/rest/v1/kv?key=eq.${encodeURIComponent(k)}&select=${sel}`;
function db() {
  const rows = new Map([["marketplace:products", { value: "[1,2,3]", updated_at: "v1" }], ["keys:free", { value: "{}", updated_at: "k1" }]]);
  const calls = [];
  let down = false;
  const f = async (u, init) => {
    calls.push({ u, method: init?.method || "GET" });
    if (down) return new Response("no", { status: 402 });
    const m = /key=eq\.([^&]+)&select=([^&]+)$/.exec(u);
    const r = rows.get(decodeURIComponent(m[1]));
    if (!r) return Response.json([]);
    const sel = m[2].split(",");
    return Response.json([Object.fromEntries(sel.map((c) => [c, r[c]]))]);
  };
  return { f, rows, calls, setDown: (v) => { down = v; } };
}

test("only the listed rows, read in full by GET, are cached", () => {
  assert.ok(bigReadOf(url("marketplace:products")));
  assert.ok(bigReadOf(url("radar:board", "value,updated_at")));
  assert.equal(bigReadOf(url("keys:free")), null);
  assert.equal(bigReadOf(url("marketplace:products"), { method: "PATCH" }), null);
  assert.equal(bigReadOf(`${U}/rest/v1/kv?key=in.(a,b)&select=value`), null);
});

test("an unchanged row is answered from the cache; a changed one is read again", async () => {
  const d = db(); let t = 0;
  const c = withKvCache(d.f, { now: () => t });
  assert.deepEqual(await (await c.fetch(url("marketplace:products"))).json(), [{ value: "[1,2,3]" }]);
  assert.deepEqual(await (await c.fetch(url("marketplace:products"))).json(), [{ value: "[1,2,3]" }]);
  const full = () => d.calls.filter((x) => x.u.endsWith("select=value")).length;
  assert.equal(full(), 1, "the second read was only a version probe");
  d.rows.set("marketplace:products", { value: "[9]", updated_at: "v2" });
  assert.deepEqual(await (await c.fetch(url("marketplace:products"))).json(), [{ value: "[9]" }]);
  assert.equal(full(), 2);
  t += MAX_AGE_MS + 1;
  await c.fetch(url("marketplace:products"));
  assert.equal(full(), 3, "an old copy is read in full again even when unchanged");
});

test("failures pass through untouched, never answered from the cache", async () => {
  const d = db();
  const c = withKvCache(d.f);
  await c.fetch(url("marketplace:products"));
  d.setDown(true);
  const r = await c.fetch(url("marketplace:products"));
  assert.equal(r.status, 402, "a restricted database still reads as a failure");
  d.setDown(false);
  const other = await c.fetch(url("keys:free"));
  assert.deepEqual(await other.json(), [{ value: "{}" }]);
  assert.ok(!d.calls.some((x) => x.u.includes("keys%3Afree&select=updated_at")), "other rows are never probed");
});

test("the edge entry installs it", async () => {
  const { readFileSync } = await import("node:fs");
  assert.match(readFileSync("edge/entry.mjs", "utf8"), /installKvCache\(\)/);
});

test("a check build (CI, a Netlify preview) reads no live rows; production still does", async () => {
  const { loadLiveKeys } = await import("../scripts/catalog/live-catalog.mjs");
  const saved = globalThis.fetch; let asked = 0;
  globalThis.fetch = async () => { asked++; return new Response("[]", { status: 200 }); };
  try {
    assert.equal((await loadLiveKeys({ env: { LIVE_CATALOG_READ: "0" }, cacheFile: null })).reason, "test_build");
    assert.equal((await loadLiveKeys({ env: { CONTEXT: "deploy-preview" }, cacheFile: null })).reason, "test_build");
    assert.equal(asked, 0);
    // A production build must reach the database: exactly one read (its answer here holds no products).
    const live = await loadLiveKeys({ env: { CONTEXT: "production" }, cacheFile: null, preview: false });
    assert.equal(asked, 1, "the production build asked the live rows once");
    assert.equal(live.reason, "no_products");
  } finally { globalThis.fetch = saved; }
});
