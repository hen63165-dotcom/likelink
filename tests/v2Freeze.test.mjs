// 🧊 The owner's freeze (1.12.2026): "from here on, no more moving dates and no more changing rules; an absolute
// freeze on Radar V2 and on the blind test's rules until 29.12". docs/radar-v2/FREEZE.md is the one fixed file: the
// three milestones (3.12, 4–5.12, 29.12) and their exact pass/fail rule against the simple ranking. Through
// 2026-12-29 this test holds, in CI, that the file and V2's algorithm, scoring and proof code keep the bytes they had
// when the freeze began, that the release stays 2.4.1 and that the morning run never changes the weights in use.
// After 29.12 the test passes by itself and the pins are history. Changing a pin here during the freeze breaks the
// owner's order: a security fault stops the work and goes to her first.
import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";

export const FREEZE = Object.freeze({ from: "2026-12-01", until: "2026-12-29", release: "2.4.1" });
const PINNED = {
  "docs/radar-v2/FREEZE.md": "ccb3591e88e2c406b8b85afb363b4080c342f1e3fed4309666d13008a312ade8",
  "radar-v2/lib/audit.js": "8e40148c22c8f53a16046e34bbbe19e4cd600a13fa8a1f8ab71410c36f8925af",
  "radar-v2/lib/backtest.js": "310ac4a1ec2163bb02f861802df849bd9677157991d345f913d32408b3b470f4",
  "radar-v2/lib/bundle.js": "6a3f623244eb80e2cf75672713f30ca2d148a26967bdf53e2ba3f3d1cffed64f",
  "radar-v2/lib/calibrate.js": "e08ae62b3dca04a37e97deca7eec5363b7075c22656b09b2705c1bb6ef5d003f",
  "radar-v2/lib/config.js": "a5c1d01f538e98fbb49b3871ca3b08accf4f8a063ad622175cebd5c69c52b380",
  "radar-v2/lib/context.js": "22de667b327daeadc9d2de90b60d6bf97b007d0a3f2fa7f69f1364ddbfa38b60",
  "radar-v2/lib/entities.js": "183397c04baf972666d21b859436471b76e74fbd4217bf006ccd3918a45a6cb3",
  "radar-v2/lib/gate.js": "1be483a31a4b9b0cd48e0f1e827e1dbcd63f01aa62b931adf14d3618b5840e14",
  "radar-v2/lib/leadlag.js": "34c5bba9ff2086685cf8f99061a3721126bdbd1795214489cc6c187eee11a861",
  "radar-v2/lib/ledger.js": "3ceaf74b79853a8b174822936c79a7316e566cf239d9f74ee5c7afdba8dc2d5c",
  "radar-v2/lib/merkle.js": "ddd630602149cbada4a8a0284fc19ff6efdd22c088c621de8ab8816f86456f02",
  "radar-v2/lib/predict.js": "afe7289237c6d8031b2ab1cd5af77719ab9f7bd67dc9fb9ab2e45011b7e86fe7",
  "radar-v2/lib/registry.js": "97042f4631b222a05e7ae7de97e0f4b807120ff5ff3c4812a38ce40a777deb64",
  "radar-v2/lib/score.js": "faba3270697b2758235ee4d3c674d4ab8e700cffdf06805fabe089595b0efd3a",
  "radar-v2/lib/signals.js": "fcf12c23813c9965b400b8240e1c1b7ed4da774236aa03c488a59d7ce3c633d1",
  "scripts/radar-v2/run.mjs": "f631b232edbebe67d6a70bd6438e3b5cd708223c58e3d11f053c225e3aecebe3",
  "radar-v2/edge/anchors.js": "f67a3af592f6eadb75caf51cff7d054bbaae723ef8f7827c86ea6bce2d38ec5f",
  "radar-v2/edge/manifest.js": "4e6bbae0917d916247263b1e96dee4dcdf122a3bd87bc66c145a38ced96904ff",
  "radar-v2/edge/core.js": "6a5a85e3d62ef2b36353392c2466b89172d988c8de260919d11ba8f1d71ca2c7"
};

const frozenNow = () => new Date().toISOString().slice(0, 10) <= FREEZE.until;
const sha = (f) => createHash("sha256").update(readFileSync(new URL(`../${f}`, import.meta.url))).digest("hex");

test("the freeze file, V2's algorithm, scoring and proof code keep their bytes until 29.12", () => {
  if (!frozenNow()) return;
  for (const [file, pin] of Object.entries(PINNED)) assert.equal(sha(file), pin, `${file} changed during the owner's freeze (${FREEZE.from}–${FREEZE.until}): docs/radar-v2/FREEZE.md`);
});

test("no new version during the freeze, and the run never swaps the weights in use", async () => {
  const { RELEASE } = await import("../radar-v2/lib/registry.js");
  if (frozenNow()) assert.equal(RELEASE.engine, FREEZE.release, "the release stays as it was when the freeze began");
  const { FREEZE_UNTIL } = await import("../scripts/radar-v2/run.mjs");
  assert.equal(FREEZE_UNTIL, FREEZE.until);
  const run = readFileSync(new URL("../scripts/radar-v2/run.mjs", import.meta.url), "utf8");
  assert.match(run, /const frozen = today <= FREEZE_UNTIL;/);
  assert.match(run, /if \(!c \|\| frozen\) continue;/, "no canary is promoted or rolled back while frozen");
  assert.match(run, /if \(!frozen && env\.V2_CALIBRATE !== "0"/, "no calibration makes a new candidate while frozen");
});

test("the freeze file names the three milestones and the rule against the simple ranking", () => {
  const doc = readFileSync(new URL("../docs/radar-v2/FREEZE.md", import.meta.url), "utf8");
  for (const d of ["3.12.2026", "4.12–5.12.2026", "29.12.2026"]) assert.ok(doc.includes(d), d);
  assert.match(doc, /6f6f753964bd6b5a9975bf585ed0ffab2f468ca4855b292efc38b4c2223c2b40/, "the sealed protocol of the blind test");
  assert.match(doc, /p ≤ 0\.05/);
  assert.match(doc, /הדירוג הפשוט/);
});
