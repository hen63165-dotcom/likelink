// Public receipt fields only. No search phrases, lists of products or seller data.
const count = n => Number.isSafeInteger(n) && n > 0;
const open = n => count(n) && n <= 2000;
const validId = id => typeof id === "string" && /^\d{6,20}$/.test(id);

export function timingProof(value, itemId, day) {
  if (!value || !validId(itemId) || value.itemId !== itemId || value.day !== day || !/^\d{4}-\d\d-\d\d$/.test(day)) return null;
  const { state, similar, countries, measured, listings } = value;
  if (state === "crowded" && count(similar) && similar > 2000) return { itemId, day, state, similar };
  if (state !== "signal" || !open(similar) || !open(listings) || !count(countries) || countries < 2 ||
      !count(measured) || measured < 12 || measured > 52 || countries * 2 >= measured) return null;
  return { itemId, day, state, similar, countries, measured, listings };
}

// All monetary operations use agorot. Unknown charges are never treated as zero.
export function agorot(raw) {
  const text = String(raw ?? "").trim().replace(",", ".");
  if (!/^\d{1,7}(\.\d{1,2})?$/.test(text)) return null;
  const [whole, fraction=""] = text.split(".");
  return Number(whole)*100 + Number(fraction.padEnd(2,"0"));
}
export function checkout(price, comparison, fees) {
  const cost=agorot(price), limit=agorot(comparison), extra=agorot(fees);
  if (!cost || !limit) return null;
  const total=extra===null ? null : cost+extra;
  return { breakEvenExtra:limit-cost, total, difference:total===null ? null : limit-total };
}
