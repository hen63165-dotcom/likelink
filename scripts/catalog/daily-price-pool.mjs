// Preselection and final evidence share the same local comparison. A price
// match is only a priority hint. It never replaces demand, market or photo checks.
import { STORE_GATE } from "../../src/lib/growth/storeGate.js";
import { dailyDiscount } from "../../src/lib/growth/dailyTrendEvidence.js";
import { isShekel } from "../../src/lib/growth/shekelPrice.js";

export const MARKS_REQUIRED = /boots|slippers|sneaker|flats|loafers|mary-janes|bag|sneakerina/i;
export const screenOK = p => p?.screen?.clean === true &&
  (!MARKS_REQUIRED.test(p.look) || p.screen.marks === "checked");

function comparable(c) {
  return /^\d{6,20}$/.test(String(c?.id ?? "")) && typeof c.look === "string" && c.look.trim() &&
    typeof c.price === "number" && isShekel(c) && Number.isSafeInteger(Math.round(c.price * 100)) &&
    Math.round(c.price * 100) / 100 === c.price &&
    Number.isSafeInteger(c.orders) && c.orders >= STORE_GATE.minOrders &&
    Number.isFinite(c.positive) && c.positive >= 95 && c.positive <= 100;
}

export function dailyPricePool(rows) {
  const looks = new Map();
  for (const c of rows) {
    if (!/^\d{6,20}$/.test(String(c?.id ?? "")) || typeof c.look !== "string" || !c.look.trim()) continue;
    const id = String(c.id);
    if (!looks.has(c.look)) looks.set(c.look, new Map());
    const byId = looks.get(c.look);
    const prior = byId.get(id);
    if (!comparable(c)) { byId.set(id, null); continue; }
    // Never use the most favourable of two inconsistent observations.
    if (!byId.has(id)) byId.set(id, c);
    else if (prior && (prior.price !== c.price || prior.orders !== c.orders ||
      prior.positive !== c.positive)) byId.set(id, null);
  }
  const benchmarks = new Map();
  for (const [look, byId] of looks) {
    const prices = [...byId.values()].filter(Boolean).map(c => Math.round(c.price * 100)).sort((a,b)=>a-b);
    const n = prices.length;
    if (n < 3) continue;
    // Half an agora rounds down so a borderline item cannot gain eligibility.
    const medianILS = Math.floor((prices[(n-1)>>1] + prices[n>>1]) / 2) / 100;
    benchmarks.set(look, { compared: n, medianILS });
  }
  return c => {
    if (!comparable(c)) return null;
    const row = looks.get(c.look)?.get(String(c.id));
    const b = benchmarks.get(c.look);
    return b && row && row.price === c.price && row.positive === c.positive &&
      row.orders === c.orders && dailyDiscount(c.price,b.medianILS) ? b : null;
  };
}
