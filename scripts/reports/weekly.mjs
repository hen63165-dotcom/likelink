// 🗓️ The weekly report (src/lib/radar/weeklyReport.js): reads the radar's public board (GitHub Pages) and Radar 2's
// public proof manifest, writes one Hebrew Markdown page. Read only: no key, nothing written anywhere but the file.
// node scripts/reports/weekly.mjs <out-dir>
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { weeklyReport } from "../../src/lib/radar/weeklyReport.js";

const BOARD = "https://hen63165-dotcom.github.io/likelink/radar/board.json";
const MANIFEST = "https://likelink2.vercel.app/.well-known/likelink-proof.json";

async function json(url) {
  try {
    const r = await fetch(url, { signal: AbortSignal.timeout(20_000), headers: { accept: "application/json" } });
    if (!r.ok) { console.log(`read ${url}: HTTP ${r.status}`); return null; }
    return await r.json();
  } catch (e) { console.log(`read ${url}: ${e?.name || "error"}`); return null; }
}

const dir = process.argv[2] || "weekly-report";
const [board, manifest] = await Promise.all([json(BOARD), json(MANIFEST)]);
const today = new Date().toISOString();
const md = weeklyReport(board, { manifest, today });
mkdirSync(dir, { recursive: true });
const name = `weekly-${today.slice(0, 10)}.md`;
writeFileSync(join(dir, name), md);
writeFileSync(join(dir, "latest.md"), md);
console.log(md);
console.log(`board ${board ? "read" : "missing"}, manifest ${manifest ? "read" : "missing"} → ${join(dir, name)}`);
