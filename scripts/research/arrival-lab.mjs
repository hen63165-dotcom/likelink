// EXP-019 runner: node scripts/research/arrival-lab.mjs <state dir>. Reads the radar's state read only; counts only.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { arrivalLab, arrivalLines } from "../../research/lib/arrivalLab.mjs";
const dir = process.argv[2];
const read = (f) => JSON.parse(readFileSync(join(dir, f), "utf8"));
console.log(arrivalLines(arrivalLab(read("awareness.json"), read("readings.json"))).join("\n"));
