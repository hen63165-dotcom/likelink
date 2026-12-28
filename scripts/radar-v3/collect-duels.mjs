import {readFileSync,writeFileSync,readdirSync} from "node:fs";
import {join} from "node:path";
import {monitor} from "../../public/radar-check/forward.js";
const [dir,out]=process.argv.slice(2);
const records=readdirSync(dir).filter(f=>/^duel-check-\d{4}-\d\d-\d\d\.json$/.test(f)).sort().map(f=>{
  const data=JSON.parse(readFileSync(join(dir,f),"utf8"));
  if(f!=="duel-check-"+data.day+".json")throw Error("day mismatch");
  return data;
});
monitor(records);
writeFileSync(out,JSON.stringify(records));
