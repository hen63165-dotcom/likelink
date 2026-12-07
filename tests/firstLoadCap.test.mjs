// The first paint is never held forever (7.12: the owner opened the site from Instagram and it stayed on "טוען…"):
// the load releases `loading` in a finally block, and the public site is released after LOAD_CAP_MS.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const src = readFileSync(new URL("../src/context/MarketplaceContext.jsx", import.meta.url), "utf8");

test("first load: a cap and a finally release the spinner", () => {
  assert.match(src, /export const LOAD_CAP_MS = \d+;/);
  const cap = Number(src.match(/LOAD_CAP_MS = (\d+)/)[1]);
  assert.ok(cap > 0 && cap <= 8000, "the public site waits at most 8 s");
  assert.match(src, /const cap = setTimeout\(\(\) => setLoading\(false\)/);
  assert.match(src, /} finally {\s*clearTimeout\(cap\);\s*setLoading\(false\);/);
  assert.match(src, /return \(\) => clearTimeout\(cap\);/);
});
