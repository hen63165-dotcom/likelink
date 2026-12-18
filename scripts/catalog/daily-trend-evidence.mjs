// Read only artifacts the *existing* main Trend shelf run already produced.
// No provider requests, no new schedule, no writes. Fail closed if a receipt
// cannot be constructed, but never interrupt the ordinary catalog import.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { DAILY_PRICE_FRACTION, evidenceDay } from "../../src/lib/growth/dailyTrendEvidence.js";
import { photosOf } from "./logo-check.mjs";
import { isShekel } from "../../src/lib/growth/shekelPrice.js";

export function dailyShelfReceipts(candidates = {}, picks = [], {now = Date.now()} = {}) {
  const day = evidenceDay(now);
  if (!day || evidenceDay(Date.parse(candidates?.at || "")) !== day || !Array.isArray(picks) || !Array.isArray(candidates?.picks)) return new Map();
  const out = new Map();
  for (const p of picks) {
    if (!/^\d{6,20}$/.test(String(p?.id || "")) || !p.look || p.screen?.clean !== true ||
        !Number.isFinite(p.positive) || p.positive < 95 || p.positive > 100 ||
        !Number.isFinite(p.orders) || p.orders < 300 || !Number.isFinite(p.rise) || p.rise <= 0 ||
        !isShekel(p)) continue;
    const screenedImages = photosOf(p);
    if (!screenedImages.length) continue;
    // The selected item must be the actual candidate, including the screened image sequence.
    const matched = candidates.picks.some(c => String(c?.id) === String(p.id) && c.look === p.look && c.price === p.price &&
      JSON.stringify(photosOf(c)) === JSON.stringify(screenedImages));
    if (!matched) continue;
    const distinct = new Map(), conflicting = new Set();
    for (const c of candidates.picks) {
      if (c.look === p.look && /^\d{6,20}$/.test(String(c.id)) && isShekel(c) &&
          Number.isFinite(c.positive) && c.positive >= 95 && c.positive <= 100) {
        const id = String(c.id);
        if (distinct.has(id) && distinct.get(id) !== c.price) conflicting.add(id);
        distinct.set(id, c.price);
      }
    }
    for (const id of conflicting) distinct.delete(id);
    if (!distinct.has(String(p.id)) || distinct.get(String(p.id)) !== p.price || distinct.size < 3) continue;
    const sorted = [...distinct.values()].sort((a,b)=>a-b);
    const m = sorted.length >> 1;
    const medianILS = Math.round((sorted.length % 2 ? sorted[m] : (sorted[m-1]+sorted[m])/2) * 100)/100;
    if (!(p.price <= medianILS * DAILY_PRICE_FRACTION)) continue;
    out.set(String(p.id), {source:"trend_shelf", itemId:String(p.id), day, satisfactionFloor:95,
      rising:true, orders30d:p.orders, weeklyRisePct:p.rise, photoScreened:true, screenedImages, compared:distinct.size, medianILS, readPriceILS:p.price});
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
  const receipts = dailyShelfReceipts(c,p,{now});
  return { status: !p.length ? "NO_SELECTED" : receipts.size ? "ATTESTABLE" : "NONE_QUALIFIED", selected: p.length, receipts };
}

export function readDailyShelfReceipts(env = process.env, now = Date.now()) {
  return readDailyShelfReceiptReport(env, now).receipts;
}
