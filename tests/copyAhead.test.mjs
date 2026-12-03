// The catalog copy is never ahead of the cloud: a pick the cloud refused must turn the run red
// (scripts/catalog/push-picks.mjs). Found 3.12: three picks of 30.11 were on the site from the copy
// alone, outside the guardian's reach, and the daily price sync had been red since 1.12.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { aheadOfCloud } from "../scripts/catalog/push-picks.mjs";

const kv = { keys: { "marketplace:products": [
  { id: "ae-1001", status: "approved" },
  { id: "ae-1002", status: "approved" },
  { id: "ae-1003", status: "archived" },
  { id: "p-live-01", status: "approved" },
] } };

test("a pick the copy lists and the cloud refused is named; one the cloud took, or the copy never listed, is not", () => {
  const report = [
    { id: "1001", status: "ADDED" },
    { id: "1002", status: "UNKNOWN_CATEGORY" },
    { id: "1003", status: "UNKNOWN_CATEGORY" },
    { id: "1004", status: "BRAND_NAME" },
    { id: "1001", status: "ALREADY_ON_SITE" },
  ];
  assert.deepEqual(aheadOfCloud(report, kv), [{ id: "1002", status: "UNKNOWN_CATEGORY" }]);
  assert.deepEqual(aheadOfCloud([], kv), []);
  assert.deepEqual(aheadOfCloud(null, null), []);
  assert.deepEqual(aheadOfCloud([{ id: "1002" }], kv), [{ id: "1002", status: "NO_STATUS" }]);
});

test("the run that leaves the copy ahead of the cloud ends red and says what to do", () => {
  const src = readFileSync("scripts/catalog/push-picks.mjs", "utf8");
  assert.match(src, /COPY_AHEAD_OF_CLOUD/);
  assert.match(src, /if \(ahead\.length\) process\.exitCode = 1;/);
});
