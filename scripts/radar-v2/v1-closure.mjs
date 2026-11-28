#!/usr/bin/env node
// 🔒 Radar V1's engine, file by file (the owner, 28.11: "STRICT ZERO-TOUCH POLICY — not one line of
// Radar V1 changes while its 30-morning test runs, 29.11–28.12"). Every file V1's morning workflow
// runs (trend-radar.yml's steps), every file they import, followed import by import, and the data
// files they read. tests/v2Isolation.test.mjs pins each one's SHA-256 (tests/fixtures/v1-freeze.json)
// until the report day, so a change to any of them fails the tests. A change that truly has to happen
// updates the pin in a commit that says so (node scripts/radar-v2/v1-closure.mjs --pin), and is
// published with its date — exactly like tests/blindTestFreeze.test.mjs.
import { createHash } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, normalize, relative } from "node:path";

export const V1_UNTIL = "2026-12-29";
// What trend-radar.yml runs, step by step.
export const V1_ENTRIES = Object.freeze([
  "scripts/catalog/radar-state.mjs",
  "scripts/catalog/trend-radar.mjs",
  "scripts/marketing/channel-preview.mjs",
  "scripts/catalog/push-archive.mjs",
  "scripts/catalog/push-board.mjs",
  "scripts/catalog/radar-alert.mjs",
]);
// What they read from the repository besides code.
export const V1_DATA = Object.freeze([
  ".github/workflows/trend-radar.yml",
  "scripts/catalog/radar-concepts.json",
  "scripts/catalog/radar-seed/momentum-2026-11-13.json",
  "public/lens/labels.json",
]);

const SPEC = /(?:\bimport\s[^;]*?\bfrom\s*|\bexport\s[^;]*?\bfrom\s*|\bimport\s*\(\s*|\bimport\s+)["'](\.{1,2}\/[^"']+)["']/g;

/** Every repository file V1's engine loads (sorted, repository-relative). */
export function v1Closure(root = ".") {
  const seen = new Set();
  const todo = [...V1_ENTRIES];
  while (todo.length) {
    const f = normalize(todo.pop());
    if (seen.has(f)) continue;
    const abs = join(root, f);
    if (!existsSync(abs)) throw new Error(`V1 file missing: ${f}`);
    seen.add(f);
    if (!/\.(m?js|jsx)$/.test(f)) continue;
    const src = readFileSync(abs, "utf8");
    for (const m of src.matchAll(SPEC)) {
      const next = relative(root, join(dirname(abs), m[1]));
      if (existsSync(join(root, next))) todo.push(next);
    }
  }
  for (const d of V1_DATA) if (existsSync(join(root, d))) seen.add(normalize(d));
  return [...seen].sort();
}

export function v1Hashes(root = ".") {
  return Object.fromEntries(v1Closure(root).map((f) => [f, createHash("sha256").update(readFileSync(join(root, f))).digest("hex")]));
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const files = v1Hashes(".");
  if (process.argv.includes("--pin")) {
    writeFileSync("tests/fixtures/v1-freeze.json", `${JSON.stringify({ until: V1_UNTIL, why: "Radar V1's 30-morning blind test (29.11–28.12.2026): its engine stays exactly as it was. Radar V2 is built beside it in new files only.", files }, null, 2)}\n`);
    console.log(`pinned ${Object.keys(files).length} V1 files until ${V1_UNTIL}`);
  } else console.log(Object.keys(files).join("\n"));
}
