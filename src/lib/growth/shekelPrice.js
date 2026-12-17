// 🪙 One currency for every price comparison (17.12, an outside audit: the shelf asked AliExpress for shekels but
// fell back to `sale_price` without reading its currency, so a listing priced in another currency could enter a
// look's median beside shekel prices). Pure. The price is kept with its currency from the moment it is read; only
// a verified shekel price takes part in a median or in a "worthwhile" judgment. Unknown is never shekels.

/** A listing's price with its currency as the store answered it (pure): { price, currency } or { price: null }. */
export function shekelPrice(x = {}) {
  const pairs = [[x.target_sale_price, x.target_sale_price_currency], [x.sale_price, x.sale_price_currency]];
  for (const [p, c] of pairs) {
    const v = Number(p);
    if (Number.isFinite(v) && v > 0 && String(c || "").toUpperCase() === "ILS") return { price: v, currency: "ILS" };
  }
  return { price: null, currency: null };
}

/** True only for a positive price whose currency was read as shekels (pure). */
export const isShekel = (c = {}) => c?.currency === "ILS" && Number.isFinite(Number(c?.price)) && Number(c.price) > 0;
