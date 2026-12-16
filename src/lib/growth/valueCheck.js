// 💎 Value for money, from evidence only (16.12, the owner: "an evidence-based value engine from the positive
// feedback, the price history, the orders and the demand trend; say plainly what is missing").
//
// Inputs are what the radar already holds: the price verdict from its own sealed daily record (realDeal.js
// dealVerdict) and, when the item is on the morning's open list, the store's own numbers read that morning
// (positive-feedback share, 30-day orders, weekly order growth, similar listings, the store's id). Nothing is
// guessed: a missing input is named under `unavailable`, a star rating and a review count are always named there
// (AliExpress's affiliate API sends neither), and the positive-feedback share is never turned into stars.

/** The bars, the same as the store's deal gate (deals.js: ≥ 95% satisfaction, ≥ 300 orders) and the price record's. */
export const VALUE = Object.freeze({ minPositivePct: 95, minOrders: 300, goodPrice: ["REAL_LOW", "LOWER"], badPrice: ["HIGHER", "RAISED"] });

const n = (x) => (Number.isFinite(Number(x)) && x !== null && x !== "" ? Number(x) : null);

/**
 * verdict: dealVerdict(...) result (state, vsUsual, usual, now, readings); entry: an open-list item or null.
 * Returns { value_verdict, reasons, evidence, unavailable, brand } — every reason names its measurement.
 */
export function valueOf({ verdict = null, entry = null } = {}) {
  const evidence = {};
  const unavailable = {
    star_rating: "Not provided by AliExpress's affiliate API; the positive-feedback share is a different measure and is not converted.",
    review_count: "Not provided by AliExpress's affiliate API.",
    comparable_products: "Same-product matching across sellers is not verified yet (the Product DNA gate has not passed), so no price comparison is claimed.",
    shipping_cost: "Not read: the price is the store's ILS 'from' price shipped to Israel as the API reports it.",
  };
  const state = verdict?.state || null;
  if (state && state !== "UNTRACKED") evidence.price_vs_usual = { state, now_ils: n(verdict.now), usual_ils: n(verdict.usual), vs_usual_pct: n(verdict.vsUsual), readings: n(verdict.readings), source: "the radar's daily sealed price record" };
  else unavailable.price_history = "The radar has no price record for this item yet.";
  const rate = n(entry?.rate);
  if (rate !== null) evidence.positive_feedback_pct = { value: rate, source: "the store's own figure, read on the morning's open-list scan" };
  else unavailable.positive_feedback_pct = "Read only for items on the morning's open list.";
  const orders = n(entry?.orders);
  if (orders !== null) evidence.orders_30d = { value: orders, source: "the store's 30-day order count, morning scan" };
  else unavailable.orders_30d = "Read only for items on the morning's open list.";
  const week = n(entry?.weekPct);
  if (week !== null) evidence.weekly_order_growth_pct = { value: week, source: "the radar's own readings" };
  const listings = n(entry?.listings);
  if (listings !== null) evidence.similar_listings = { value: listings, source: "AliExpress search count for the item's own phrase" };

  const reasons = [];
  let verdictOut;
  if (state && VALUE.badPrice.includes(state)) {
    verdictOut = "NOT_A_DEAL_NOW";
    reasons.push(state === "RAISED" ? "The 'sale' only undoes a price rise the radar recorded." : "The price is above the usual price the radar recorded.");
  } else if (state && VALUE.goodPrice.includes(state) && rate !== null && orders !== null) {
    const okRate = rate >= VALUE.minPositivePct;
    const okOrders = orders >= VALUE.minOrders;
    verdictOut = okRate && okOrders ? "GOOD_VALUE_BY_EVIDENCE" : "PRICE_GOOD_QUALITY_SIGNALS_WEAK";
    reasons.push("The price is under the usual price the radar recorded.");
    reasons.push(okRate ? `Positive feedback ${rate}% (bar ${VALUE.minPositivePct}%).` : `Positive feedback ${rate}% is under the ${VALUE.minPositivePct}% bar.`);
    reasons.push(okOrders ? `${orders} orders in 30 days (bar ${VALUE.minOrders}).` : `${orders} orders in 30 days is under the ${VALUE.minOrders} bar.`);
  } else if (state && VALUE.goodPrice.includes(state)) {
    verdictOut = "PRICE_GOOD_QUALITY_UNMEASURED";
    reasons.push("The price is under the usual price the radar recorded; the store's feedback and orders were not read for this item.");
  } else {
    verdictOut = "INSUFFICIENT_EVIDENCE";
    reasons.push(state ? "The price is at its usual level or the record is too short for a verdict." : "No price record yet.");
  }
  const brand = {
    store_id: entry?.shop ? String(entry.shop) : null,
    official_store: "UNVERIFIED",
    note: "The source gives a store id, never an official-store or brand-authorization flag. Nothing here says a product is original or fake; a store name proves neither.",
  };
  return { value_verdict: verdictOut, reasons, evidence, unavailable, brand, bars: { positive_feedback_pct: VALUE.minPositivePct, orders_30d: VALUE.minOrders } };
}
