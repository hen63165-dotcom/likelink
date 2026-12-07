// 🛍️ A ready store from the radar (the owner, 6.12, over a creator's reel for AutoDS, "a whole store in a few clicks
// with AI": "stronger than that, helping everyone"). AutoDS fills a store with "winning products", which by the
// radar's own rules are mostly products the market already knows. Here the store fills only from the kinds that
// passed every one of the radar's checks that morning (callGate.js gateWhy "ok": demand growing, the world still
// quiet, a rise beyond counting noise, room in the market), each priced from the merchant's own costs by the merchant
// unit (merchantUnit.js planPrice), with its decision and its reasons, and all of them in one file for Shopify and
// one for Wix (hidden drafts). A quiet morning fills nothing and says so. Pure: no network, no storage.
import { decide, planPrice, shopifyCsv, wixPlannedCsv } from "./merchantUnit.js";

export const PACK_MAX = 12;

const productOf = (r) => ({
  id: String(r.pick.itemId),
  title: r.pick.title,
  cost: Number(r.pick.price),
  image: r.pick.image,
  checkedAt: r.pick.checkedAt || null,
  kind: r.kind || "",
});

/** The store from the radar's rows (signals.js signalsOf(board).list) and one set of the merchant's costs. */
export function packOf(list = [], costs = {}) {
  const rows = Array.isArray(list) ? list : [];
  const passed = rows.filter((r) => r?.passed === true && r.pick?.itemId && Number(r.pick.price) > 0);
  const items = passed.slice(0, PACK_MAX).map((r) => {
    const product = productOf(r);
    const input = { ...costs, cost: product.cost };
    const plan = planPrice(input);
    // The pack reads the morning's price only: the yes waits for the live read in the kind's own window.
    const decision = decide({ signal: r, plan, input, confirmed: false });
    return { r, product, plan, decision, row: plan.ok && plan.profit > 0 ? { ...product, price: plan.price } : null };
  });
  return {
    items,
    measured: rows.length,
    passed: passed.length,
    rows: items.map((x) => x.row).filter(Boolean),
  };
}

/** The two store files for every product the pack can price (hidden drafts, the same columns as the unit's). */
export function packFiles(pack) {
  const rows = pack?.rows || [];
  if (!rows.length) return null;
  return { shopify: shopifyCsv(rows).csv, wix: wixPlannedCsv(rows).csv, count: rows.length };
}

/** The merchant's costs, one setting for the whole store and every unit on the page (kept on the device only). */
export const COSTS_KEY = "ll.merchant.costs";
export const COST_FIELDS = Object.freeze(["marginPct", "shipping", "adPerSale", "feePct"]);
export function cleanCosts(x = {}) {
  const out = { marginPct: 30, shipping: 0, adPerSale: 0, feePct: 0, vat: false };
  for (const k of COST_FIELDS) {
    const v = Number(x?.[k]);
    if (Number.isFinite(v) && v >= 0 && v < (k === "marginPct" || k === "feePct" ? 100 : 100000)) out[k] = v;
  }
  out.vat = x?.vat === true;
  return out;
}
