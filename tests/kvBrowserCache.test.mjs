// The browser's version-checked read of the big public rows (src/lib/kvBrowserCache.js, 16.12): a copy is used
// only when its version equals the one the database just gave; a failed version check stays a failure.
import { test } from "node:test";
import assert from "node:assert/strict";
import { versionedRead, cdnPathOf } from "../src/lib/kvBrowserCache.js";
import { cdnFileOf } from "../scripts/catalog/live-catalog.mjs";

function mem() { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) }; }
const KEY = "marketplace:products";

test("the build's file name and the browser's path agree", () => {
  assert.equal(cdnPathOf(KEY), `/kv/${cdnFileOf(KEY)}`);
});

test("CDN copy of the same version → no full read; the browser keeps it for the next visit", async () => {
  const ls = mem(); let fulls = 0;
  const deps = { probe: async () => "v1", full: async () => { fulls++; return { value: "[1]", v: "v1" }; }, cdn: async () => ({ key: KEY, v: "v1", value: "[cdn]" }), ls };
  assert.deepEqual(await versionedRead(KEY, deps), { value: "[cdn]", from: "cdn" });
  assert.deepEqual(await versionedRead(KEY, { ...deps, cdn: async () => null }), { value: "[cdn]", from: "browser" });
  assert.equal(fulls, 0);
});

test("a changed row is read in full; an older copy is never served", async () => {
  const ls = mem(); let fulls = 0;
  const r = await versionedRead(KEY, { probe: async () => "v2", full: async () => { fulls++; return { value: "[new]", v: "v2" }; }, cdn: async () => ({ key: KEY, v: "v1", value: "[old]" }), ls });
  assert.deepEqual(r, { value: "[new]", from: "database" });
  assert.equal(fulls, 1);
});

test("a failed version check is a failure (the breaker decides), a missing row is null", async () => {
  await assert.rejects(versionedRead(KEY, { probe: async () => { throw new Error("402"); }, full: async () => ({}), cdn: async () => null, ls: mem() }));
  assert.equal(await versionedRead(KEY, { probe: async () => null, full: async () => ({}), cdn: async () => null, ls: mem() }), null);
});
