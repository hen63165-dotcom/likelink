// ⚔️ The miss duel on the runner (radar-v3/lib/missDuel.js): every morning seals the simple ranking's 20 and the
// same order without its marked picks, from the radar's own readings (read only, no network), and grades the sheets
// that are due. Its own encrypted file; the log prints the sheet's SHA-256 and counts, never an item.
//   node scripts/radar-v3/miss-duel.mjs <radar state dir> <out dir>      (MISS_DUEL_WRITE=1 keeps the file)
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { createHash } from "node:crypto";
import { openAny, sealStrong, stateKeys } from "../catalog/radar-state.mjs";
import { cleanSheet } from "../../radar-v3/lib/learnDuel.js";
import { MISS_DUEL, addSheet, duelLines, duelSheet, duelText, gradeBook, latestDay, pruneBook } from "../../radar-v3/lib/missDuel.js";

export const MISS_DUEL_FILE = "missduel.enc";
const readJson = (p, f) => { try { return JSON.parse(readFileSync(p, "utf8")); } catch { return f; } };

// Existing production history must never be bootstrapped from an unsuccessful download.
export function checkMissHistory(book,day) {
  const dates=Object.keys(book?.sheets??{}).sort();
  if(book?.v!==MISS_DUEL.version || !dates.length || dates.at(-1)>day) throw Error("missing or newer history");
  for(const d of dates){
    const s=book.sheets[d];
    if(!cleanSheet(s,d,{rules:MISS_DUEL}) || createHash("sha256").update(duelText(s)).digest("hex")!==s.hash)
      throw Error("invalid miss sheet");
  }
}

function main() {
  const [stateDir = "hunter-in", outDir = "hunter-out"] = process.argv.slice(2);
  const write = process.env.MISS_DUEL_WRITE === "1";
  const keys = stateKeys(process.env);
  const file = join(outDir, MISS_DUEL_FILE);
  let book = {};
  if (existsSync(file)) {
    book=JSON.parse(openAny(readFileSync(file),keys).files["missduel.json"]);
  }
  const items = readJson(join(stateDir, "items.json"), {});
  const day = latestDay(items);
  if (!day) throw Error("missing readings");
  const publishing=write && process.env.GITHUB_ACTIONS==="true";
  if(publishing) checkMissHistory(book,day);
  book = gradeBook(pruneBook(book, day), items);
  if (book.sheets?.[day]) console.log(`miss duel: the sheet of ${day} already stands (sha256 ${book.sheets[day].hash})`);
  else {
    const sheet = duelSheet(items, day);
    if (!sheet) console.log(`miss duel: a thin morning (${day}); no sheet`);
    else {
      const hash = createHash("sha256").update(duelText(sheet)).digest("hex");
      book = addSheet(book, sheet, hash);
      console.log(`miss duel sealed ${day}: sha256 ${hash} · pool ${sheet.pool} · picks ${Object.values(sheet.sides).map((s) => s.length).join("/")}${write ? "" : " · a practice sheet: not a morning run, kept nowhere"}`);
    }
  }
  for (const l of duelLines(book)) console.log(l);
  if (!write) return;
  if(publishing) checkMissHistory(book,day);
  const text = JSON.stringify(book);
  const sealed = sealStrong({ "missduel.json": text }, keys[0].key);
  if (openAny(sealed, keys).files["missduel.json"] !== text) throw new Error("miss duel file did not survive its own seal");
  writeFileSync(file, sealed);
  console.log(`miss duel: kept (${Object.keys(book.sheets || {}).length} sheets, encrypted)`);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  try { main(); } catch {
    console.error("miss duel: stopped before upload, check saved history and readings");
    process.exitCode=1;
  }
}
