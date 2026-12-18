// PR 475 on the shelf's real files of the day (shadow, read only): the receipt diagnosis and the recovery plan of the
// day's picks, counts only, never an item number. It reads two local files, calls nothing, writes nothing, and the
// existing receipt function stays the only authority (dailyShelfReceipts).
//   node scripts/catalog/evidence-diagnose.mjs <candidates.json> <shelf-picks.json>
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { diagnoseReceipts } from "./evidence-recovery.mjs";
import { recoveryPlan } from "./evidence-recovery-plan.mjs";

export function diagnoseFiles(candidatesPath, picksPath, { now = Date.now(), read = (p) => readFileSync(p, "utf8") } = {}) {
  let candidates, picks;
  try { candidates = JSON.parse(read(candidatesPath)); } catch { return { status: "CANDIDATES_UNREAD" }; }
  try { picks = JSON.parse(read(picksPath)); } catch { return { status: "PICKS_UNREAD" }; }
  const diagnostic = diagnoseReceipts(candidates, picks, { now });
  if (diagnostic.status !== "DIAGNOSTIC_ONLY") return { status: diagnostic.status };
  const plan = recoveryPlan(diagnostic);
  const tally = (xs) => xs.reduce((t, k) => ((t[k] = (t[k] || 0) + 1), t), {});
  return { status: "DIAGNOSTIC_ONLY", picks: diagnostic.items.length, verified: diagnostic.items.filter((x) => x.status === "VERIFIED").length, reasons: tally(diagnostic.items.flatMap((x) => x.reasons)), actions: tally(plan.items.map((x) => x.action)), callsMade: 0 };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) console.log(`EVIDENCE_DIAGNOSTIC ${JSON.stringify(diagnoseFiles(process.argv[2], process.argv[3] || "shelf-picks.json"))}`);
