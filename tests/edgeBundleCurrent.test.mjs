// The committed Edge bundle must be the build of the code it ships (15.12: PR 421 changed answerCard.js, which the
// API imports, without a rebuild; the guardian on main went red twice on edge_bundle_current and the live API kept
// the older code). The same check the guardian runs, now in every PR's own tests: rebuild into a temporary folder and
// compare with the committed sha256. To fix a failure, run `node scripts/edge/build.mjs` and commit edge/bundle.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

test("the committed Edge bundle is the build of the current code", () => {
  const dir = mkdtempSync(join(tmpdir(), "edge-"));
  try {
    execFileSync("node", ["scripts/edge/build.mjs"], { env: { ...process.env, EDGE_OUT_DIR: dir }, stdio: "pipe" });
    const built = readFileSync(join(dir, "api.sha256"), "utf8").trim();
    const committed = readFileSync("edge/bundle/api.sha256", "utf8").trim();
    assert.equal(built, committed, "edge/bundle is older than the code: run `node scripts/edge/build.mjs` and commit edge/bundle");
    assert.equal(readFileSync(join(dir, "api.id"), "utf8").trim(), readFileSync("edge/bundle/api.id", "utf8").trim());
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
