// 🕰️ The age lab on the runner (radar-v3/lib/ageLab.js): does the item number keep the listing order?
// Read only, no network; the log prints totals only, never an item.
//   node scripts/radar-v3/age-eval.mjs <radar state dir>
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { ageRows, ageVerdict } from "../../radar-v3/lib/ageLab.js";

const readJson = (p, f) => { try { return JSON.parse(readFileSync(p, "utf8")); } catch { return f; } };
const dir = process.argv[2] || "hunter-in";
const v = ageVerdict(ageRows(readJson(join(dir, "fresh.json"), {}), readJson(join(dir, "items.json"), {})));
console.log(`age: listings first seen after the pool's first days ${v.n} · rank correlation of the item number with the first-seen day ${v.rho ?? "-"}`);
console.log(`age: born small (under 10 orders at the first reading) ${v.small.n} · rank correlation ${v.small.rho ?? "-"}`);
for (const w of v.weeks) console.log(`age: week ${w.week}: ${w.n} listings, median item number (millions) ${w.median}`);
console.log(`age: the weekly median ${v.weeksRising ? "rises every week" : "does not rise every week"}`);
console.log(v.line ? `age: a line on the earlier half (${v.line.on}, ${v.line.trained}) checked on the later half (${v.line.tested}): median error ${v.line.medianErrDays} days, within 3 days ${v.line.within3}%` : "age: too few days for the line");
