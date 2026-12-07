// The shop's dupes: products that carry the look of a well-known item from the brands, sold under no brand name (the
// owner, 6.12, over Terminal X's "ON TREND" and "OUR BRANDS" rows: "instead of brands you can write dupes"; 7.12: "you
// didn't do it"). Pure and display only. A look is a fixed, reviewed list: its Hebrew name, and a rule read on the
// product's own title — each rule was checked by eye against the catalog on 7.12 (a word match alone put a splatter
// guard under "bubble candle" and earrings under "bag charm", so a look needs its own words, in its own order).
// The brand a look comes from is never named here or anywhere on the site (the brand-copy rule); a product whose own
// title names a brand never reaches the shop (storeGate.js identityRefusal).
export const DUPE_LOOKS = Object.freeze([
  { id: "tennis-bracelet", he: "צמיד טניס", en: "Tennis bracelet", re: /צמיד\s*טניס/ },
  { id: "ballet-flats", he: "נעלי בלרינה", en: "Ballet flats", re: /(בלרינ|נעלי\s*בלט)/ },
  { id: "fur-slippers", he: "כפכפי פרווה", en: "Fur slippers", re: /(כפכפ|נעלי\s*בית).{0,30}(פרוו|פלטפורמ|זמש)/ },
  { id: "cat-eye", he: "משקפי עין חתול", en: "Cat-eye sunglasses", re: /משקפי.{0,20}(חתול|עין\s*חתול)/ },
  { id: "hair-claw", he: "קליפס שיער", en: "Hair claw", re: /(קליפס|תפס|אטב).{0,10}שיער|שיער.{0,10}(קליפס|כריש)/ },
  { id: "pearl-earrings", he: "עגילי פנינה", en: "Pearl earrings", re: /עגיל.{0,20}פנינ/ },
  { id: "hoops", he: "עגילי חישוק", en: "Hoop earrings", re: /עגיל.{0,20}חישוק/ },
  { id: "mushroom-lamp", he: "מנורת פטרייה", en: "Mushroom lamp", re: /מנור.{0,20}פטרי/ },
  { id: "yoga-set", he: "סט יוגה", en: "Yoga set", re: /סט\s*יוגה/ },
  { id: "flare-leggings", he: "טייץ מתרחב", en: "Flared leggings", re: /טייץ.{0,20}מתרחב/ },
  { id: "wide-sweatpants", he: "מכנסי טרנינג רחבים", en: "Wide sweatpants", re: /מכנסי\s*טרנינג.{0,10}רחב/ },
  { id: "brush-set", he: "סט מברשות איפור", en: "Makeup brush set", re: /מברשות\s*איפור/ },
]);

const byId = new Map(DUPE_LOOKS.map((l) => [l.id, l]));
export const dupeLook = (id) => byId.get(String(id || "")) || null;

/** The look a product carries, by its own title (the first rule that reads it), or null. */
export function lookOfProduct(product) {
  const t = String(product?.title || "");
  if (!t) return null;
  return DUPE_LOOKS.find((l) => l.re.test(t))?.id || null;
}

/** The looks the shop holds, in the list's order, each with how many products carry it. */
export function dupeLooks(products = []) {
  const n = new Map();
  for (const p of Array.isArray(products) ? products : []) {
    const id = lookOfProduct(p);
    if (id) n.set(id, (n.get(id) || 0) + 1);
  }
  return DUPE_LOOKS.filter((l) => n.has(l.id)).map((l) => ({ id: l.id, he: l.he, en: l.en, count: n.get(l.id), to: `/products?look=${l.id}` }));
}
