// 💎 Value for money, from evidence only (16.12, the owner: "an evidence-based value engine from the positive
// feedback, the price history, the orders and the demand trend; say plainly what is missing"; then: "separate buyer
// value, product demand and seller competition rather than one misleading score").
//
// Three readings, each with its own source, day and state, never blended:
//   buyer_value  — decided ONLY by the price against the radar's own sealed daily record, the store's
//                  positive-feedback share and its 30-day orders (the store deal gate's bars: 95% / 300).
//   demand       — the weekly order growth (the radar's HOT line +10% a week, COOLING at −5%); it describes the
//                  product and does not change buyer_value.
//   competition  — similar listings for the item's phrase (the radar's saturation line, 2,000); it describes the
//                  sellers' market and does not change buyer_value.
// A store figure is used only while fresh (read within VALUE.freshDays of its day) and inside its valid range; a
// star rating and a review count are always named unavailable (AliExpress's affiliate API sends neither), and the
// positive-feedback share is never turned into stars.

export const VALUE = Object.freeze({
  minPositivePct: 95, minOrders: 300, // the store's deal gate (deals.js dealCheck)
  risingWeekPct: 10, coolingWeekPct: -5, // the radar's HOT / COOLING lines (radarOpportunity.js itemMomentum)
  maxSimilar: 2000, // the radar's saturation line (SATURATION.maxSimilar)
  freshDays: 2,
  goodPrice: ["REAL_LOW", "LOWER"], badPrice: ["HIGHER", "RAISED"],
});

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const num = (x) => (x === null || x === undefined || x === "" ? null : Number.isFinite(Number(x)) ? Number(x) : null);
const inRange = (x, lo, hi) => (x !== null && x >= lo && x <= hi ? x : null);
const daysBetween = (a, b) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000);

/** The store's figures of one open-list entry, each checked for range and freshness: { rate, orders, week, listings, day, stale }. */
export function storeFacts(entry, { listDay = null, today = null } = {}) {
  const day = DAY.test(String(listDay || "")) ? listDay : null;
  const stale = !day || (today && DAY.test(today) ? daysBetween(day, today) > VALUE.freshDays : false);
  const f = {
    rate: inRange(num(entry?.rate), 0.1, 100),
    orders: inRange(num(entry?.orders), 0, 1e9),
    week: inRange(num(entry?.weekPct), -100, 100000),
    listings: inRange(num(entry?.listings), 0, 1e9),
    shop: /^\d{3,20}$/.test(String(entry?.shop ?? "")) ? String(entry.shop) : null,
    day, stale: Boolean(entry) && stale,
  };
  return f;
}

/**
 * verdict: dealVerdict(...) (state, now, usual, vsUsual, readings); entry: the item's open-list row or null;
 * listDay: that list's day; today: YYYY-MM-DD. Returns { buyer_value, demand, competition, unavailable, brand }.
 */
export function valueOf({ verdict = null, entry = null, listDay = null, today = null } = {}) {
  const f = storeFacts(entry, { listDay, today });
  const use = entry && !f.stale;
  const source = (what) => ({ source: what, measured_on: f.day });
  const unavailable = {
    star_rating: "Not provided by AliExpress's affiliate API; the positive-feedback share is a different measure and is not converted.",
    review_count: "Not provided by AliExpress's affiliate API.",
    comparable_products: "Same-product matching across sellers is not verified yet (the Product DNA gate has not passed), so no price comparison is claimed.",
    shipping_cost: "Not read: the price is the store's ILS 'from' price shipped to Israel as the API reports it.",
  };
  if (!entry) unavailable.store_figures = "Read only for items on the morning's open list.";
  else if (f.stale) unavailable.store_figures = `The open list holding this item is from ${f.day || "an unknown day"}, older than ${VALUE.freshDays} days: its figures are not used.`;

  // ── buyer value: price record + feedback + orders, nothing else ──
  const state = verdict?.state && verdict.state !== "UNTRACKED" ? verdict.state : null;
  const rate = use ? f.rate : null;
  const orders = use ? f.orders : null;
  const reasons = [];
  let bv;
  if (state && VALUE.badPrice.includes(state)) {
    bv = "NOT_A_DEAL_NOW";
    reasons.push(state === "RAISED" ? "The 'sale' only undoes a price rise the radar recorded." : "The price is above the usual price the radar recorded.");
  } else if (state && VALUE.goodPrice.includes(state)) {
    reasons.push("The price is under the usual price the radar recorded.");
    if (rate === null || orders === null) {
      bv = "PRICE_GOOD_QUALITY_UNMEASURED";
      reasons.push("The store's feedback share and orders were not read (or are stale) for this item.");
    } else {
      const okRate = rate >= VALUE.minPositivePct;
      const okOrders = orders >= VALUE.minOrders;
      bv = okRate && okOrders ? "GOOD_VALUE_BY_EVIDENCE" : "PRICE_GOOD_QUALITY_SIGNALS_WEAK";
      reasons.push(okRate ? `Positive feedback ${rate}% (bar ${VALUE.minPositivePct}%).` : `Positive feedback ${rate}% is under the ${VALUE.minPositivePct}% bar.`);
      reasons.push(okOrders ? `${orders} orders in 30 days (bar ${VALUE.minOrders}).` : `${orders} orders in 30 days is under the ${VALUE.minOrders} bar.`);
    }
  } else {
    bv = "INSUFFICIENT_EVIDENCE";
    reasons.push(state ? "The price is at its usual level or the record is too short for a verdict." : "No price record yet.");
  }
  const buyer_value = {
    verdict: bv, reasons,
    decided_by: ["price_vs_usual", "positive_feedback_pct", "orders_30d"],
    price_vs_usual: state ? { state, now_ils: num(verdict.now), usual_ils: num(verdict.usual), vs_usual_pct: num(verdict.vsUsual), readings: num(verdict.readings), source: "the radar's daily sealed price record" } : null,
    positive_feedback_pct: rate !== null ? { value: rate, ...source("the store's own figure, morning open-list scan") } : null,
    orders_30d: orders !== null ? { value: orders, ...source("the store's 30-day order count, morning open-list scan") } : null,
    bars: { positive_feedback_pct: VALUE.minPositivePct, orders_30d: VALUE.minOrders },
  };

  // ── demand: described, never part of buyer_value ──
  const week = use ? f.week : null;
  const demand = week === null
    ? { state: "UNMEASURED" }
    : { state: week >= VALUE.risingWeekPct ? "RISING" : week <= VALUE.coolingWeekPct ? "COOLING" : "STEADY", weekly_order_growth_pct: week, lines: { rising: VALUE.risingWeekPct, cooling: VALUE.coolingWeekPct }, ...source("the radar's own order readings") };

  // ── competition: described, never part of buyer_value ──
  const listings = use ? f.listings : null;
  const competition = listings === null
    ? { state: "UNMEASURED" }
    : { state: listings <= VALUE.maxSimilar ? "OPEN" : "CROWDED", similar_listings: listings, line: VALUE.maxSimilar, ...source("AliExpress search count for the item's own phrase") };

  const brand = {
    store_id: f.shop,
    official_store: "UNVERIFIED",
    note: "The source gives a store id, never an official-store or brand-authorization flag. Nothing here says a product is original or fake; a store name or id proves neither.",
  };
  return { buyer_value, demand, competition, unavailable, brand };
}
