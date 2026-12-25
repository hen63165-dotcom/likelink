// 🧾 The early receipts' files (radar-v3/lib/receipts.js; the owner, 12.12).
//   writeReceipts(book, today, dir)  — called by the hunter's run: writes early-public.json beside its encrypted
//                                      files (a sheet's picks only from its opening day; younger sheets as counts).
//   node scripts/radar-v3/receipts.mjs page <early.json> <early.html>  — the static page, for the site's deploy.
import { readFileSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { buildRecords, recordsCsv } from "../../public/radar-records.mjs";
import { dirname, join } from "node:path";
import { pathToFileURL } from "node:url";
import { receiptsHtml, receiptsOf } from "../../radar-v3/lib/receipts.js";

export const RECEIPTS_FILE = "early-public.json";

export function writeReceipts(book, today, dir) {
  const r = receiptsOf(book, today);
  writeFileSync(join(dir, RECEIPTS_FILE), `${JSON.stringify(r)}\n`);
  return r;
}

if (import.meta.url === pathToFileURL(process.argv[1] || "").href) {
  const [cmd, src, out] = process.argv.slice(2);
  if (cmd !== "page" || !src || !out) { console.error("usage: receipts.mjs page <early.json> <early.html>"); process.exit(2); }
  const r = JSON.parse(readFileSync(src, "utf8"));
  if (r?.kind !== "likelink-early-receipts/1" || !Array.isArray(r.sheets)) { console.error("receipts: this is another file"); process.exit(1); }
  writeFileSync(out, receiptsHtml(r));
  // Same snapshot as /early. The additional exports cannot block the official page.
  try {
    const data = await buildRecords(r, text => createHash("sha256").update(text).digest("hex"));
    const dir = dirname(src);
    writeFileSync(join(dir, "radar-records.csv"), recordsCsv(data));
    writeFileSync(join(dir, "radar-records.json"), JSON.stringify(data)+"\n");
    console.log(`radar records: ${data.records.length} rows, ${data.withheld_sheets} sheets withheld`);
  } catch { console.warn("::warning::Radar records unavailable for this snapshot"); }
  console.log(`receipts page: ${r.sheets.length} sealed sheets, ${r.sheets.filter((s) => s.opened).length} opened`);
}
