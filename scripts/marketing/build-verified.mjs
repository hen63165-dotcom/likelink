// Build from the bundled public snapshot only. Never invoke the live drop.
import {readFileSync,mkdirSync,writeFileSync} from "node:fs";
import {listedFromSnapshot} from "../prerender-products.mjs";
import {buildDailyEditShare} from "../../src/lib/v2/dailyEditShare.js";
import {verifiedSharePage} from "./daily-drop.mjs";
let kit={status:"EVIDENCE_UNAVAILABLE"};
try{
  const doc=JSON.parse(readFileSync("dist/snapshot/kv.json","utf8"));
  kit=buildDailyEditShare(doc,listedFromSnapshot(doc).products.map(x=>x.product),{now:Date.now()});
}catch{console.warn("Verified kit: snapshot unavailable");}
mkdirSync("dist/drop",{recursive:true});
writeFileSync("dist/drop/verified.html",verifiedSharePage(kit));
console.log("Verified kit",kit.status);
