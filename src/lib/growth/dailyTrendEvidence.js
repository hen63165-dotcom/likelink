// A receipt is an additive public summary of the existing daily shelf's checks.
// It grants no permission to import a product, and never claims worldwide demand.
const fmt = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jerusalem", year: "numeric", month: "2-digit", day: "2-digit" });
export const evidenceDay = (now) => Number.isFinite(now) && Number.isFinite(new Date(now).getTime()) ? fmt.format(now) : null;
export const DAILY_PRICE_FRACTION = 0.9;
const idOf = (p) => String(p?.aliexpressId || p?.id || "").replace(/^ae-/, "");
export const evidencePhotos = (r) => Array.isArray(r?.screenedImages) && r.screenedImages.length >= 1 && r.screenedImages.length <= 5 && r.screenedImages.every(u => typeof u === "string" && /^https:\/\/[^\s"'<>]+$/.test(u)) && new Set(r.screenedImages).size === r.screenedImages.length ? r.screenedImages : [];
const positiveNumber = (n) => typeof n === "number" && Number.isFinite(n) && n > 0;
const shape = (r, id, now) => r?.source === "trend_shelf" && r.itemId === id && r.day === evidenceDay(now) &&
  r.satisfactionFloor === 95 && r.rising === true && Number.isFinite(r.orders30d) && r.orders30d >= 300 && Number.isFinite(r.weeklyRisePct) && r.weeklyRisePct > 0 && r.photoScreened === true && evidencePhotos(r).length > 0 &&
  Number.isInteger(r.compared) && r.compared >= 3 && positiveNumber(r.medianILS) &&
  positiveNumber(r.readPriceILS) && r.readPriceILS <= r.medianILS * DAILY_PRICE_FRACTION;

/** Revalidate against the same detail response the existing import already reads. */
export function attestDailyTrend(receipt, { id, price, currency, positive, image, detailImages, now = Date.now() } = {}) {
  if (!shape(receipt, String(id), now) || currency !== "ILS" || !positiveNumber(price) ||
      !Array.isArray(detailImages) || !detailImages.includes(image) || !evidencePhotos(receipt).includes(image) ||
      price > receipt.medianILS * DAILY_PRICE_FRACTION || !Number.isFinite(positive) || positive < 95 || positive > 100) return null;
  return { source: "trend_shelf", itemId: String(id), day: receipt.day, satisfactionFloor: 95,
    rising: true, orders30d: receipt.orders30d, weeklyRisePct: receipt.weeklyRisePct, photoScreened: true, screenedImages: evidencePhotos(receipt).filter(u => detailImages.includes(u)), compared: receipt.compared, medianILS: receipt.medianILS, readPriceILS: receipt.readPriceILS };
}

/** Site price can change: a newer price above the bar removes the card. */
export function checkedDailyTrend(p, now = Date.now()) {
  const r = p?.dailyTrendEvidence;
  const checked = Date.parse(p?.priceCheckedAt || "");
  if (!shape(r, idOf(p), now) || !evidencePhotos(r).includes(p.image) || p.currency !== "ILS" || p.priceSource !== "aliexpress_api" ||
      !positiveNumber(Number(p.price)) || Number(p.price) > r.medianILS * DAILY_PRICE_FRACTION ||
      !Number.isFinite(checked) || checked > now + 60_000 || evidenceDay(checked) !== r.day) return null;
  return r;
}
