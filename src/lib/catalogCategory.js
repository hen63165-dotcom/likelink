// Narrow presentation corrections, based on explicit product-title evidence.
// No change to product identity, prices, purchase links, or acceptance gates.
const WOMEN = /\b(?:women(?:'s)?|womens|female|ladies)\b|לנשים|לאישה|לנשים בלבד/iu;
const MEN_OR_MIXED = /\b(?:men(?:'s)?|mens|male|unisex|boys?|girls?|kids|children|couples?)\b|לגברים|לגבר|יוניסקס|לילדים|לילדות|לנערות|לזוגות/iu;
const APPAREL = /\b(?:tank\s*top|camisole|vest|shirt|blouse|sweater|cardigan|jacket|coat|hoodie|dress|pants|leggings|socks)\b|גופי(?:יה|ה|ות)|חולצ|סריג|סוודר|קרדיגן|מעיל|ג['׳]?קט|מכנס|גרב|שמל|טייץ/iu;
const FACE_MASSAGE = /\b(?:facial\s+massag(?:e|er)|face\s+massag(?:e|er)|massag(?:e|er)\s+(?:for\s+)?(?:the\s+)?face)\b|(?:עיסוי|מעסה).{0,12}פנים|פנים.{0,12}עיסוי/iu;
const MAKEUP = /\b(?:makeup|foundation|concealer|blush|eyeshadow|mascara|lipstick)\b|איפור|מייקאפ|סומק|צלליות|מסקרה|שפתון/iu;

export function catalogPresentationCategory(product = {}) {
  const titles = [product.storeTitle, product.title].filter(t => typeof t === "string" && t.trim());
  if ((product.category === "Men" || product.kind === "men") &&
      titles.some(t => WOMEN.test(t) && APPAREL.test(t)) &&
      !titles.some(t => MEN_OR_MIXED.test(t))) {
    return { category: "Fashion", kind: "clothing" };
  }
  if (product.category === "Beauty" && product.kind === "makeup" &&
      titles.some(t => FACE_MASSAGE.test(t)) && !titles.some(t => MAKEUP.test(t))) {
    return { kind: "skincare" };
  }
  return {};
}
