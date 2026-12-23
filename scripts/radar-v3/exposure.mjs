// 🔦 The exposure study on the runner (radar-v3/lib/exposure.js): every morning reads the marketplace's own hot list for
// Israel and 24 more destination countries through the official affiliate account, seals who stands in it (the
// sheet's SHA-256 is printed before any outcome), and reads the due listings again by item number. Its own encrypted
// file; counts only, never an item.   node scripts/radar-v3/exposure.mjs <radar state dir> <out dir>   (EXPOSURE_WRITE=1 keeps)
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { createHash } from "node:crypto";
import { aeCall, aeEnv } from "../../api/_utils/aliexpressAffiliate.mjs";
import { openAny, sealStrong, stateKeys } from "../catalog/radar-state.mjs";
import { EXPOSURE, exposureDue, exposureLines, exposureSheet, exposureText, exposureVerdict, gradeExposure, pruneExposure, seenBefore } from "../../radar-v3/lib/exposure.js";
import { MISS, missMorning, rowsOf, dayNum } from "../../radar-v3/lib/missLab.js";

export const EXPOSURE_FILE = "exposure.enc";
const list = (x) => (Array.isArray(x) ? x : x ? [x] : []);
const readJson = (p, f) => { try { return JSON.parse(readFileSync(p, "utf8")); } catch { return f; } };
const pause = (ms) => new Promise((r) => setTimeout(r, ms));

async function main() {
  const [stateDir = "hunter-in", outDir = "hunter-out"] = process.argv.slice(2);
  const write = process.env.EXPOSURE_WRITE === "1";
  const env = aeEnv(process.env);
  const keys = stateKeys(process.env);
  const today = new Date().toISOString().slice(0, 10);
  const file = join(outDir, EXPOSURE_FILE);
  let book = {};
  if (existsSync(file)) {
    try { book = JSON.parse(openAny(readFileSync(file), keys).files["exposure.json"] || "{}"); } catch (e) { console.log(`exposure study: the earlier file did not open (${String(e.message).slice(0, 60)}); nothing written`); return; }
  }
  book = pruneExposure(book, today);
  if (!env.ALIEXPRESS_APP_KEY || !env.ALIEXPRESS_APP_SECRET) { console.log("exposure study: the store's keys are missing; nothing asked"); return; }
  const call = (method, biz) => aeCall(method, { target_currency: "ILS", target_language: "EN", tracking_id: env.ALIEXPRESS_TRACKING_ID, ...biz }, { env, now: Date.now() });
  let asked = 0, refused = 0;
  // 1. The due listings, read again by item number.
  const due = exposureDue(book, today);
  const readings = {};
  for (let i = 0; i < due.length; i += 20) {
    asked++;
    try {
      const r = (await call("aliexpress.affiliate.productdetail.get", { product_ids: due.slice(i, i + 20).join(","), country: "IL" }))?.aliexpress_affiliate_productdetail_get_response?.resp_result;
      if (Number(r?.resp_code) !== 200) { refused++; continue; }
      for (const x of list(r.result?.products?.product)) { const v = Number(x?.lastest_volume); if (x?.lastest_volume !== "" && x?.lastest_volume !== null && Number.isFinite(v)) readings[String(x.product_id)] = v; }
    } catch { refused++; }
    await pause(120);
  }
  book = gradeExposure(book, readings, today);
  console.log(`exposure study: due listings ${due.length}, read ${Object.keys(readings).length}`);
  // 2. Today's sheet, once.
  if (book.sheets?.[today]) console.log(`exposure study: the sheet of ${today} already stands (sha256 ${book.sheets[today].hash})`);
  else {
    const lists = {};
    for (const c of EXPOSURE.countries) {
      const rows = [];
      let ok = false;
      for (let p = 1; p <= EXPOSURE.pages; p++) {
        asked++;
        try {
          const r = (await call("aliexpress.affiliate.hotproduct.query", { page_no: p, page_size: 50, ship_to_country: c }))?.aliexpress_affiliate_hotproduct_query_response?.resp_result;
          if (Number(r?.resp_code) !== 200) { refused++; continue; }
          ok = true;
          for (const x of list(r.result?.products?.product)) rows.push({ id: String(x.product_id || ""), vol: Number(x.lastest_volume) });
        } catch { refused++; }
        await pause(120);
      }
      if (ok) lists[c] = rows;
    }
    const sheet = exposureSheet(lists, today, seenBefore(book, today), Object.keys(book.sheets || {}).length);
    if (!sheet || sheet.answered < 5) console.log(`exposure study: the hot lists answered for ${Object.keys(lists).length} countries; no sheet (a failed reading is never a quiet morning)`);
    else {
      const hash = createHash("sha256").update(exposureText(sheet)).digest("hex");
      book = { ...book, sheets: { ...(book.sheets || {}), [today]: { ...sheet, hash } } };
      console.log(`exposure sealed ${today}: sha256 ${hash} · countries answered ${sheet.answered} · listings ${sheet.rows.length} (with 10+ orders ${sheet.rows.filter((r) => r[1] >= EXPOSURE.minOrders).length}, in 5+ countries ${sheet.rows.filter((r) => r[2] >= EXPOSURE.wide).length}, entered today ${sheet.rows.filter((r) => r[3]).length})${write ? "" : " · a practice sheet: not a morning run, kept nowhere"}`);
    }
  }
  console.log(`exposure study: store asks ${asked}, refused ${refused}`);
  // 3. The simple ranking's own 20 of every sealed morning, from the radar's readings (read only).
  const items = readJson(join(stateDir, "items.json"), {});
  const index = Object.entries(items).map(([id, s]) => [id, rowsOf(s)]).filter(([, r]) => r.length >= 2);
  const ranking = {};
  for (const d of Object.keys(book.sheets || {})) { ranking[d] = {}; for (const h of EXPOSURE.horizons) { const m = missMorning(index, dayNum(d), h, { rules: MISS }); if (m) ranking[d][h] = m.sides.ranking; } }
  for (const l of exposureLines(book, exposureVerdict(book, ranking))) console.log(l);
  if (!write) return;
  const text = JSON.stringify(book);
  const sealed = sealStrong({ "exposure.json": text }, keys[0].key);
  if (openAny(sealed, keys).files["exposure.json"] !== text) throw new Error("exposure file did not survive its own seal");
  writeFileSync(file, sealed);
  console.log(`exposure study: kept (${Object.keys(book.sheets || {}).length} sheets, encrypted)`);
}
if (import.meta.url === `file://${process.argv[1]}`) main().catch((e) => console.log(`exposure study: stopped (${String(e?.message || e).slice(0, 80)})`));
