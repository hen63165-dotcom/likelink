// Presentation only. The catalog and price ledger stay untouched.
import { priceState, PRICE_SOURCES } from "../../lib/skills/catalogRules.js";

export function visiblePrices(products, now) {
  let nextChange = Infinity;
  const rows = (Array.isArray(products) ? products : []).map(p => {
    if (p?.priceSource !== "aliexpress_api") return p;
    if (priceState(p, now).state !== "FRESH") {
      return { ...p, price:null, originalPrice:null, compareAtPrice:null, oldPrice:null,
        priceSource:null, priceCheckedAt:null, priceTruth:null, deal:null, priceFrom:false };
    }
    nextChange = Math.min(nextChange, Date.parse(p.priceCheckedAt) + PRICE_SOURCES.aliexpress_api.maxAgeHours * 3600000 + 1);
    return p;
  });
  return {rows, nextChange};
}
