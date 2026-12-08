// The store's shelf, the way a big fashion store lays it out (the owner, 6.12, with Terminal X's pages: "the filter
// on the side makes it easy for everyone; an ON SALE category; ordered, clear, accessible and familiar"). Pure and
// display only: it decides which products a filter shows and which second picture a card may show on hover. It never
// changes a product, a price, a deal or an order of the radar.
import { dealBadge } from "./v2/editorial.js";
import { PHOTO_PICKS } from "./v2/photoPicks.js";
import { EAR_CLOSEUPS, STORE_GALLERY_PICKS, cleanImage } from "./looks.js";

const DAY = 86_400_000;
/** "חדש באתר": the product joined the site in the last 14 days (its own createdAt), never a guess. */
export const NEW_DAYS = 14;

export function joinedAt(product) {
  const t = Number(product?.createdAt);
  if (Number.isFinite(t) && t > 0) return t;
  const p = Date.parse(product?.createdAt || "");
  return Number.isFinite(p) ? p : null;
}

export function isNewOnShelf(product, now = Date.now(), days = NEW_DAYS) {
  const t = joinedAt(product);
  return t != null && t <= now + DAY && now - t <= days * DAY;
}

/** A real deal only by the radar's own price record (dealTruth.js through editorial.js dealBadge). */
export function isRealDeal(product) {
  return !!dealBadge(product);
}

/** The shelf's quick filters, each with what it keeps. "video" needs the set of products with a playable video. */
export const SHELF_FILTERS = Object.freeze([
  { id: "deal", he: "מבצעים אמיתיים", en: "Real deals", tip: { he: "רק מחיר שנמוך לפחות ב־5% מהמחיר הרגיל שהרדאר רשם בכל בוקר", en: "Only a price at least 5% under the usual price the radar recorded every morning" } },
  { id: "new", he: "חדש באתר", en: "New on the site", tip: { he: `מוצרים שנוספו לאתר ב־${NEW_DAYS} הימים האחרונים`, en: `Products added to the site in the last ${NEW_DAYS} days` } },
  { id: "video", he: "עם סרטון", en: "With video", tip: { he: "מוצרים שיש להם סרטון שאפשר לצפות בו בעמוד המוצר", en: "Products with a video you can watch on the product page" } },
]);

export function keepsFilter(id, product, { withVideo = new Set(), now = Date.now() } = {}) {
  if (!id) return true;
  if (id === "deal") return isRealDeal(product);
  if (id === "new") return isNewOnShelf(product, now);
  if (id === "video") return withVideo.has(product?.id);
  return true;
}

/**
 * The second picture a card may show on hover: only a picture a person or the photo runner checked for this product
 * (PHOTO_PICKS, the clean look, the store-gallery picks), and never the one already on the card. A product without a
 * second checked picture keeps its one picture (a gentle zoom).
 */
export function hoverPicture(product, shown = null) {
  const own = [product?.image, ...(Array.isArray(product?.images) ? product.images : [])];
  const checked = [];
  const add = (u) => { const s = String(u || ""); if (/^https:\/\/[^\s"'<>]+$/.test(s) && !checked.includes(s)) checked.push(s); };
  const pick = PHOTO_PICKS[product?.id];
  if (pick && own.includes(pick)) add(pick);
  add(cleanImage(product)?.src);
  for (const p of STORE_GALLERY_PICKS[product?.id] || []) if (!EAR_CLOSEUPS.has(p.url)) add(p.url);
  const first = shown || checked[0] || product?.media?.image || product?.image || null;
  return checked.find((u) => u !== first) || null;
}

/** How many products each choice would show, so a filter never offers an empty shelf. */
export function shelfCounts(products, { withVideo = new Set(), now = Date.now() } = {}) {
  const out = { deal: 0, new: 0, video: 0 };
  for (const p of products || []) {
    if (isRealDeal(p)) out.deal++;
    if (isNewOnShelf(p, now)) out.new++;
    if (withVideo.has(p?.id)) out.video++;
  }
  return out;
}
