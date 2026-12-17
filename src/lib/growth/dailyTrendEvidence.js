// A receipt is an additive public summary of the existing daily shelf's checks.
// It grants no permission to import a product, and never claims worldwide demand.
const fmt = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jerusalem", year: "numeric", month: "2-digit", day: "2-digit" });
export const evidenceDay = (now) => Number.isFinite(now) && Number.isFinite(new Date(now).getTime()) ? fmt.format(now) : null;
export const DAILY_PRICE_FRACTION = 0.9;
const idOf = (p) => String(p?.aliexpressId || p?.id || "").replace(/^ae-/, "");
const positiveNumber = (n) => typeof n === "number" && Number.isFinite(n) && n > 0;
const shape = (r, id, now) => r?.source === "trend_shelf" && r.itemId === id && r.day === evidenceDay(now) &&
  r.satisfactionFloor === 95 && r.rising === true && r.photoScreened === true &&
  Number.isInteger(r.compared) && r.compared >= 3 && positiveNumber(r.medianILS) &&
  positiveNumber(r.readPriceILS) && r.readPriceILS <= r.medianILS * DAILY_PRICE_FRACTION;

/** Revalidate against the same detail response the existing import already reads. */
export function attestDailyTrend(receipt, { id, price, currency, positive, now = Date.now() } = {}) {
  if (!shape(receipt, String(id), now) || currency !== "ILS" || !positiveNumber(price) ||
      price > receipt.medianILS * DAILY_PRICE_FRACTION || !Number.isFinite(positive) || positive < 95 || positive > 100) return null;
  return { source: "trend_shelf", itemId: String(id), day: receipt.day, satisfactionFloor: 95,
    rising: true, photoScreened: true, compared: receipt.compared, medianILS: receipt.medianILS, readPriceILS: receipt.readPriceILS };
}

/** Site price can change: a newer price above the bar removes the card. */
export function checkedDailyTrend(p, now = Date.now()) {
  const r = p?.dailyTrendEvidence;
  const checked = Date.parse(p?.priceCheckedAt || "");
  if (!shape(r, idOf(p), now) || p.currency !== "ILS" || p.priceSource !== "aliexpress_api" ||
      !positiveNumber(Number(p.price)) || Number(p.price) > r.medianILS * DAILY_PRICE_FRACTION ||
      !Number.isFinite(checked) || checked > now + 60_000 || evidenceDay(checked) !== r.day) return null;
  return r;
}
