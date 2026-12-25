import { GAIN, advanceGain, gainReport } from "../../radar-v3/lib/measuredGain.js";
import { TRIAL, advance, summary } from "../../radar-v3/lib/continuation.js";
// 🎓 The learn duel on the runner (radar-v3/lib/learnDuel.js): every morning seals the simple ranking's 20 and the
// learned order's 20 (made beside it by learn-eval.py from the radar's own readings, no network), and grades the
// sheets that are due. Its own encrypted file; the log prints the sheet's SHA-256 and counts, never an item.
//   python3 scripts/radar-v3/learn-eval.py sheet <radar state dir> <sheet file>
//   node scripts/radar-v3/learn-duel.mjs <radar state dir> <out dir> <sheet file>   (LEARN_DUEL_WRITE=1 keeps the file)
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { createHash } from "node:crypto";
import { openAny, sealStrong, stateKeys } from "../catalog/radar-state.mjs";
import { duelText, gradeBook, latestDay, pruneBook } from "../../radar-v3/lib/missDuel.js";
import { LEARN_DUEL, addSheet, cleanSheet, learnLines } from "../../radar-v3/lib/learnDuel.js";

const rules = LEARN_DUEL;

export const LEARN_DUEL_FILE = "learnduel.enc";
const readJson = (p, f) => { try { return JSON.parse(readFileSync(p, "utf8")); } catch { return f; } };

const digest=(sheet,rule)=>createHash("sha256").update(duelText(sheet,{rules:rule})).digest("hex");

// This release already has sealed mornings. A download outage must never
// turn into a fresh book and a successful --clobber of the only history.
export function checkHistory(book,day) {
  const days=Object.keys(book?.sheets??{}).sort();
  if(book?.v!==rules.version || !days.length || days.at(-1)>day) throw Error("missing or newer learn history");
  for(const d of days){
    const s=book.sheets[d];
    if(!cleanSheet(s,d) || digest(s,rules)!==s.hash) throw Error("invalid learn history");
  }
}

function main() {
  const [stateDir = "hunter-in", outDir = "hunter-out", sheetFile = "learn-sheet.json"] = process.argv.slice(2);
  const write = process.env.LEARN_DUEL_WRITE === "1";
  const publishing = write && process.env.GITHUB_ACTIONS==="true";
  const keys = stateKeys(process.env);
  const file = join(outDir, LEARN_DUEL_FILE);
  let book = {};
  if (existsSync(file)) {
    try { book=JSON.parse(openAny(readFileSync(file),keys).files["learnduel.json"]); }
    catch { throw Error("learn history did not open"); }
  }
  const items = readJson(join(stateDir, "items.json"), {});
  const day = latestDay(items);
  if (!day) throw Error("no radar readings");
  if (publishing) checkHistory(book,day);
  book = gradeBook(pruneBook(book, day, { rules }), items, { rules });
  if (book.sheets?.[day]) console.log(`learn duel: the sheet of ${day} already stands (sha256 ${book.sheets[day].hash})`);
  else {
    const sheet = cleanSheet(readJson(sheetFile, null), day);
    if (!sheet) console.log(`learn duel: no whole sheet for ${day}`);
    else {
      const hash = createHash("sha256").update(duelText(sheet, { rules })).digest("hex");
      book = addSheet(book, sheet, hash);
      console.log(`learn duel sealed ${day}: sha256 ${hash} · pool ${sheet.pool} · picks ${Object.values(sheet.sides).map((s) => s.length).join("/")}${write ? "" : " · a practice sheet: not a morning run, kept nowhere"}`);
    }
  }
  for (const l of learnLines(book)) console.log(l);
  if (!write) return;
  // Independent experiment, stored alongside the existing encrypted record.
  // A retry may grade existing sheets but can never backfill a prediction.
  let trialLog;
  try {
    const source=book.sheets?.[day];
    if(source && digest(source,rules)!==source.hash) throw Error("source mismatch");
    const today=new Date().toISOString().slice(0,10);
    const trial=advance(book.continuation,day===today?source:null,items,day,s=>digest(s,TRIAL));
    const hash=trial.sheets[day]?.hash;
    trialLog=`continuation-1 ${day} sha256 ${hash??"no new sheet"} · ${JSON.stringify(summary(trial,day))}`;
    book={...book,continuation:trial};
  } catch { console.log("continuation-1: check failed, no trial update"); }
  let gainLog;
  try {
    const source=book.sheets?.[day];
    if(source && digest(source,rules)!==source.hash) throw Error("source mismatch");
    const trial=advanceGain(book.measuredGain,source,readJson(sheetFile,null)?.measuredGain,
      items,day,new Date().toISOString().slice(0,10),s=>digest(s,GAIN));
    gainLog=GAIN.version+" "+day+" sha256 "+(trial.sheets[day]?.hash??"no sheet")+" "+JSON.stringify(gainReport(trial,day));
    book={...book,measuredGain:trial};
  } catch { console.log("measured-gain-v1: check failed, no trial update"); }
  const text = JSON.stringify(book);
  const sealed = sealStrong({ "learnduel.json": text }, keys[0].key);
  if (openAny(sealed, keys).files["learnduel.json"] !== text) throw new Error("learn duel file did not survive its own seal");
  writeFileSync(file, sealed);
  if(gainLog)console.log(gainLog);
  if(trialLog) console.log(trialLog);
  console.log(`learn duel: kept (${Object.keys(book.sheets || {}).length} sheets, encrypted)`);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  try { main(); }
  catch {
    console.error("learn duel: stopped before upload, check saved history and input readings");
    // The Actions shell uses -e. A failure skips release upload. The step
    // itself is continue-on-error so unrelated experiments still run.
    if(process.env.LEARN_DUEL_WRITE==="1") process.exitCode=1;
  }
}
