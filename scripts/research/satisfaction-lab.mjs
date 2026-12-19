// EXP-012 on the radar's unpacked state (read only; counts only, never an item number).
//   node scripts/research/satisfaction-lab.mjs <unpacked state dir>
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { createHash } from "node:crypto";
import { satisfactionLab, satLines } from "../../research/lib/satisfactionLab.mjs";
const dir = process.argv[2] || "lab-state";
const src = readFileSync(new URL("../../research/lib/satisfactionLab.mjs", import.meta.url), "utf8");
console.log(`EXP-012 protocol sha256 ${createHash("sha256").update(src.slice(0, src.indexOf("import {"))).digest("hex")}`);
const r = satisfactionLab(JSON.parse(readFileSync(join(dir, "fresh.json"), "utf8")), JSON.parse(readFileSync(join(dir, "items.json"), "utf8")));
for (const l of satLines(r)) console.log(l);
