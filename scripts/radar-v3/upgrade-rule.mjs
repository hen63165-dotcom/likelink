// 📜 The upgrade rule on a board file (radar-v3/lib/upgradeRule.js): what it would choose if today were the reading
// day. Reads a board JSON (the public /radar/board.json or a saved copy), prints counts and rule names only.
//   node scripts/radar-v3/upgrade-rule.mjs <board.json> [race-tables.json]
import { readFileSync } from "node:fs";
import { decisionLines, upgradeDecision } from "../../radar-v3/lib/upgradeRule.js";

if (import.meta.url === `file://${process.argv[1]}`) {
  const board = JSON.parse(readFileSync(process.argv[2], "utf8"));
  const race = process.argv[3] ? JSON.parse(readFileSync(process.argv[3], "utf8")) : null;
  const d = upgradeDecision({ versus: board.versus, race });
  console.log(JSON.stringify({ ...d, versusSince: board.versus?.since ?? null, sheets: board.versus?.sheets ?? null }));
  for (const line of decisionLines(d)) console.log(line);
}
