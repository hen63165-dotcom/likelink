#!/usr/bin/env node
// EXP-018 reader: node scripts/research/early-right.mjs <early-public.json>. Counts only.
import fs from "node:fs";
import { earlyRight, earlyRightLines, ER } from "../../research/lib/earlyRight.mjs";
const doc = JSON.parse(fs.readFileSync(process.argv[2], "utf8"));
for (const h of [3, 7]) console.log(earlyRightLines(earlyRight(doc, { h })).join("\n"));
console.log("look back (sheets before the test, never counted):");
for (const h of [3, 7]) console.log(earlyRightLines({ ...earlyRight(doc, { h, from: "2026-01-01" }), verdict: "LOOK_BACK" }).join("\n"));
