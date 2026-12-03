// 🗄️ The radar's point-in-time vault (scripts/ops/radar-vault.mjs, .github/workflows/radar-vault.yml): only sealed
// files are kept, one copy per digest, the index only grows, and the job holds no key.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { appendIndex, planCopies, vaultName, SOURCES } from "../scripts/ops/radar-vault.mjs";

const sha = (c) => c.repeat(64);

test("a sealed file is copied once per digest, under its day; a plaintext one never", () => {
  assert.equal(vaultName("v1-state", "2026-12-03T06:02:43Z", sha("a")), "v1-state-2026-12-03-aaaaaaaaaaaa.enc");
  const found = [
    { kind: "v1-state", sealed: true, sha256: sha("a"), updatedAt: "2026-12-03T06:02:43Z" },
    { kind: "v1-state", sealed: false, sha256: sha("b"), updatedAt: "2026-12-03T06:30:00Z" },
  ];
  assert.deepEqual(planCopies(found).map((c) => c.file), ["v1-state-2026-12-03-aaaaaaaaaaaa.enc"]);
  assert.deepEqual(planCopies(found, ["v1-state-2026-12-02-aaaaaaaaaaaa.enc"]), [], "the same digest is kept once");
  const index = [{ file: "v1-state-2026-12-02-cccccccccccc.enc" }];
  assert.deepEqual(appendIndex(index, [{ file: "x" }, { file: "x" }, { file: index[0].file }]).map((e) => e.file), [index[0].file, "x"]);
  assert.deepEqual(SOURCES.map((s) => s.asset), ["state.enc"]);
});

test("the vault job runs on main after the radar runs, with no key in its environment", () => {
  const wf = readFileSync(".github/workflows/radar-vault.yml", "utf8");
  assert.match(wf, /workflows: \["Trend radar"\]/);
  assert.match(wf, /branches: \[main\]/);
  assert.doesNotMatch(wf, /secrets\./);
  assert.doesNotMatch(readFileSync("scripts/ops/radar-vault.mjs", "utf8"), /STATE_KEY|AUTOPILOT_SECRET|decrypt|createDecipher/);
});
