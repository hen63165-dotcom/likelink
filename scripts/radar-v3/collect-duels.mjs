import {readFileSync,readdirSync} from "node:fs";
import {join} from "node:path";
import {openAny} from "../catalog/radar-state.mjs";
import {monitor,validateSummary} from "../../public/radar-check/forward.js";

// Only aggregate counts can leave this module. Never include individual
// receipts, hashes, product IDs, raw readings or the private books.
export function collect(dir,keys){
  const records=readdirSync(dir).filter(f=>/^duel-check-\d{4}-\d\d-\d\d\.enc$/.test(f)).sort().map(f=>{
    const raw=openAny(readFileSync(join(dir,f)),keys).files["counts.json"];
    const data=JSON.parse(raw);
    if(f!=="duel-check-"+data.day+".enc")throw Error("day mismatch");
    return data;
  });
  const {latest,...counts}=monitor(records);
  const {day,run,duels}=latest;
  return validateSummary({latest:{day,run,duels},...counts});
}
