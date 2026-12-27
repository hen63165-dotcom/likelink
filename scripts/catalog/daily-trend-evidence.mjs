// Read only artifacts the *existing* main Trend shelf run already produced.
// No provider requests, no new schedule, no writes. Fail closed if a receipt
// cannot be constructed, but never interrupt the ordinary catalog import.
import { shelfTiming } from "./deal-timing.mjs";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { evidenceDay } from "../../src/lib/growth/dailyTrendEvidence.js";
import { photosOf } from "./logo-check.mjs";
import { dailyPricePool, screenOK } from "./daily-price-pool.mjs";
import { STORE_GATE } from "../../src/lib/growth/storeGate.js";
import { DUPE_LANE } from "../../src/lib/growth/dupeLane.js";

export function dailyShelfReceipts(candidates = {}, picks = [], options = {}) {
  return collect(candidates,picks,options);
}
function collect(candidates,picks,{now = Date.now()} = {},signals) {
  const day = evidenceDay(now);
  if (!day || Date.parse(candidates?.at || "") > now || evidenceDay(Date.parse(candidates?.at || "")) !== day || !Array.isArray(picks) || !Array.isArray(candidates?.picks)) return new Map();
  const out = new Map();
  const compare = dailyPricePool(candidates.picks);
  const seen = new Set();
  for (const p of picks) {
    const id = String(p?.id);
    if (seen.has(id)) { out.delete(id); continue; }
    seen.add(id);
    const b = compare(p);
    if (!screenOK(p) || p.orders >= STORE_GATE.massOrders ||
        !Number.isFinite(p.rise) || p.rise < STORE_GATE.risingWeek ||
        (p.lane === "dupe" && (p.orders < DUPE_LANE.minOrders || p.rise < DUPE_LANE.minWeekPct))) continue;
    const screenedImages = photosOf(p);
    if (!screenedImages.length) continue;
    // The selected item must be the actual candidate, including the screened image sequence.
    const matched = candidates.picks.some(c => String(c?.id) === String(p.id) && c.look === p.look && c.price === p.price &&
      c.currency === p.currency && c.orders === p.orders && c.positive === p.positive &&
      JSON.stringify(photosOf(c)) === JSON.stringify(screenedImages));
    if (!matched) continue;
    if (!b) {
      if (signals && /^\d{6,20}$/.test(id) && picks.filter(q=>String(q?.id)===id).length===1 &&
          Number.isSafeInteger(p.orders) && p.orders>=300 && p.rise>=10 && p.rise<=10000)
        signals.set(id,{source:"shelf_orders",day,itemId:id,orders30d:p.orders,weeklyRisePct:p.rise});
      continue;
    }
    const timing = shelfTiming(p,day);
    out.set(String(p.id), {source:"trend_shelf", itemId:String(p.id), day, satisfactionFloor:95,
      rising:true, orders30d:p.orders, weeklyRisePct:p.rise, photoScreened:true, screenedImages, ...b, readPriceILS:p.price, ...(timing ? {timing} : {})});
  }
  return out;
}

/** Internal diagnostics only: distinguish an unread input from a quiet/filtered shelf. */
export function readDailyShelfReceiptReport(env = process.env, now = Date.now()) {
  const empty = (status) => ({ status, selected: null, receipts: new Map() });
  if (env.GITHUB_WORKFLOW !== "Trend shelf" || env.GITHUB_REF !== "refs/heads/main") return empty("NOT_MAIN_SHELF");
  if (!env.RUNNER_TEMP) return empty("MISSING_RUNNER_TEMP");
  let c, p;
  try { c = JSON.parse(readFileSync(join(env.RUNNER_TEMP,"looks","candidates.json"),"utf8")); }
  catch { return empty("CANDIDATES_UNREAD"); }
  try { p = JSON.parse(readFileSync(env.SHELF_OUT || "shelf-picks.json","utf8")); }
  catch { return empty("PICKS_UNREAD"); }
  if (!Array.isArray(c?.picks) || !Array.isArray(p)) return empty("INVALID_ARTIFACT");
  if (!evidenceDay(now) || evidenceDay(Date.parse(c.at || "")) !== evidenceDay(now)) return { ...empty("CANDIDATES_NOT_TODAY"), selected: p.length };
  if (Date.parse(c.at) > now) return { ...empty("CANDIDATES_IN_FUTURE"), selected: p.length };
  const signals = new Map();
  const receipts = collect(c,p,{now},signals);
  return { status: !p.length ? "NO_SELECTED" : receipts.size ? "ATTESTABLE" : "NONE_QUALIFIED", selected: p.length, receipts, ...(signals.size ? {signals} : {}) };
}

export function readDailyShelfReceipts(env = process.env, now = Date.now()) {
  return readDailyShelfReceiptReport(env, now).receipts;
}
