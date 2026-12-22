// EXP-014: the GENESIS truth ledger, read only. node scripts/research/genesis-truth.mjs <board-public.json> [--json]
// Reads the public radar board and research/experiments/*.json; prints one state per capability. Writes nothing.
import { readFileSync, readdirSync } from "node:fs";
import { truthLedger } from "../../research/lib/genesisTruth.mjs";

const [boardPath, flag] = process.argv.slice(2);
if (!boardPath) { console.error("usage: genesis-truth.mjs <board-public.json> [--json]"); process.exit(2); }
const board = JSON.parse(readFileSync(boardPath, "utf8"));
const exps = {};
for (const f of readdirSync("research/experiments")) if (f.endsWith(".json")) exps[f.replace(/\.json$/, "")] = JSON.parse(readFileSync(`research/experiments/${f}`, "utf8"));
const L = truthLedger(board, exps);
if (flag === "--json") { console.log(JSON.stringify(L, null, 2)); process.exit(0); }
console.log(`EXP-014 truth ledger · board ${board.at || "?"} · ${Object.entries(L.count).map(([k, v]) => `${k} ${v}`).join(" · ")}`);
for (const r of L.rows) {
  const ev = r.decided != null ? ` · mornings ${r.wins}-${r.losses}-${r.ties} p ${r.p == null ? "-" : r.p.toFixed(4)}${r.interval ? ` · diff ${r.interval.diff.toFixed(1)} pts [${r.interval.lo.toFixed(1)}, ${r.interval.hi.toFixed(1)}]` : ""}`
    : r.ahead != null ? ` · ahead ${r.ahead} behind ${r.behind} quiet ${r.quiet}` : r.side ? ` · ${r.side.hits}/${r.side.of} vs ${r.base.hits}/${r.base.of}` : "";
  console.log(`${r.state.padEnd(20)} ${r.id} — ${r.what} vs ${r.yardstick} (${r.why})${ev}`);
}
