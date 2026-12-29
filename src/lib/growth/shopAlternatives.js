// Buyer-facing comparisons are separate from the frozen radar and never grade a prediction.
import { findResults, FIND_RULES } from "./findOnAli.js";
import { positivePct, orderCount } from "./deals.js";
import { identityRefusal } from "./storeGate.js";
import { brandIn, fashionBrand, fashionKind, withoutFashionLabel } from "../styleNames.js";

const flap = /\bflap\b|(?:^|[^\p{L}])(?:ה?דש|בדש)(?!\p{L})/iu;
const features = [
  [/quilted|מרופד/i,/quilted|מרופד|קווילט/i],
  [/hooded|עם כובע/i,/hooded|עם כובע|קפוצ/i],
  [/crewneck|צווארון עגול/i,/crew[ -]?neck|round neck|צווארון עגול/i],
  [/ballet|בלרינה/i,/ballet|ballerina|בלרינה|בלט/i],
  [/יוגה|yoga/i,/יוגה|yoga/i],
  [/\bset\b|(?:^|\s)סט /i,/\bset\b|(?:^|\s)סט |חליפת/i],
  [/low profile/i,/low[ -]profile|פרופיל נמוך/i],
  [/ankle boots/i,/ankle|קרסול|מגפוני/i],
  [/sweatpants|טרנינג/i,/sweatpants|joggers|טרנינג/i],
  [flap,flap], [/shoulder|כתף/i,/shoulder|כתף/i],
  [/woven|קלוע/i,/woven|braided|קלוע|ארוג/i], [/turquoise|טורקיז/i,/turquoise|טורקיז/i],
  [/white|לבן/i,/white|לבן/i], [/platform|פלטפורמה/i,/platform|פלטפורמה/i],
  [/flared|מתרחב/i,/flared|מתרחב|פדלפון/i], [/wide|רחב/i,/wide|רחב/i],
  [/lace-up|שרוכים/i,/lace[- ]up|שרוכים/i],
];
export function shopResults(items, {query="",compare=false,...options}={}) {
  const wanted = brandIn(query);
  const type = fashionKind(query);
  const rows=[], seen=new Set();
  const left={};
  for (const x of Array.isArray(items)?items:[]) {
    const title=String(x?.product_title||"").trim();
    const brand=fashionBrand(title);
    if (!title || (wanted && wanted!==brand)) continue;
    const rating=positivePct(x), orders=orderCount(x);
    if (!/^\d+(?:\.\d+)?%?$/.test(String(x.evaluate_rate).trim()) || !Number.isFinite(rating) || rating>100 || !Number.isSafeInteger(orders)) continue;
    if (compare && (rating<95 || orders<50 || (type && fashionKind(title)!==type) ||
        (type==="תיק" && /shoulder|כתף/i.test(query) && /תיק (?:חזה|מותן)|\b(?:chest|waist) bag\b/i.test(title)) ||
        (type==="שעון יד" && /רצועה לשעון|מגן מסך|watch (?:strap|band)|screen protector/i.test(title)) ||
        features.some(([q,t])=>q.test(query) && !t.test(title)) ||
        /replacement|sticker|keychain|doll|מחזיק מפתחות|מדבקה|חלקי חילוף/i.test(title))) continue;
    // Apply the full listing check to the remainder as well, including
    // character, copy, product type, budget, attribution and image requirements.
    const clean=withoutFashionLabel(title);
    if ((brand || compare) && identityRefusal(clean)) continue;
    const {items:passing,left:reasons}=findResults([{...x,product_title:clean}],options);
    for(const [reason,n] of Object.entries(reasons)) left[reason]=(left[reason]||0)+n;
    const hit=passing[0];
    if (!hit || seen.has(hit.id) || !Number.isFinite(hit.price)) continue;
    seen.add(hit.id);
    const reviews=Number(x.evaluation_count);
    rows.push({...hit,storeTitle:title.slice(0,200),rating,orders,
      reviews:Number.isSafeInteger(reviews) && reviews>0 ? reviews : null});
  }
  if (compare) rows.sort((a,b)=>a.price-b.price || b.rating-a.rating || b.orders-a.orders);
  return {items:rows.slice(0,FIND_RULES.max),left};
}

// Preserve the specific cut, colour and construction when the generic translator
// only recognizes the noun. Keep the same two-request budget for comparisons.
const styleTerms = new Map([
  ["תיק כתף עם דש","flap shoulder bag"],["שעון יד לבן עם לוח טורקיז","white wristwatch turquoise dial"],
  ["טייץ מתרחב","flared leggings"],["מכנסי טרנינג רחבים","wide sweatpants"],
  ["כפכפי פלטפורמה","platform slippers"],["נעלי בלרינה","ballet flats"],
  ["סט יוגה","yoga set"],["מעיל עם כובע","hooded coat"],
  ["תיק כתף מרופד","quilted shoulder bag"],["תיק קלוע","woven bag"],
  ["סריג צווארון עגול","crewneck sweater"],["מגפוני שרוכים","lace-up boots"],
]);
export function comparisonAttempts(text, fallback) {
  const q=text.trim().toLowerCase();
  const keywords=styleTerms.get(q) || ([...styleTerms.values()].includes(q) ? q : null);
  return keywords ? [{keywords,lang:"en"},{keywords,lang:"en",listingLanguage:"EN"}] : fallback;
}
