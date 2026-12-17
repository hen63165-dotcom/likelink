// The pilot's report from an export of the server-only keys (node scripts/pilot/report.mjs <export.json>), where the
// export is { funnel, clicks, engagement, earnings } as stored. Counts per code only; prints no person.
import { readFileSync } from "node:fs";
import { pilotReport } from "../../src/lib/growth/pilot.js";
const doc = JSON.parse(readFileSync(process.argv[2], "utf8"));
const r = pilotReport(doc);
console.log(`pilot: started ${r.started ?? "—"} · active ${r.active} · returned ${r.returned} · checks ${r.checks} · exits ${r.exits} · shares ${r.shares} · saves ${r.saves} · bar ${r.bar}`);
console.log(`purchases: ${r.purchases.state} (account total over the period: ${JSON.stringify(r.purchases.accountTotal)})`);
for (const x of r.rows) console.log(`  ${x.code}: days ${x.days} · visits ${x.visits} · checks ${x.checks} · exits ${x.exits}${x.returned ? " · returned" : ""}`);
