import { styleTitle } from "../styleNames.js";
// The site-wide editorial layer (the owner, 30.11: "every image on the site cohesive and magazine-grade; clean,
// trademark-safe Hebrew titles; five clear categories"). Pure and display-only: it chooses how a product that is
// already on the shelf is named, grouped and pictured. It never changes what is stored, sealed, imported or graded.
import { trustedDeal } from "../growth/dealTruth.js";
import { PHOTO_PICKS } from "./photoPicks.js";
import { circleOf } from "../homeShowcase.js";
import { cleanImage, EAR_CLOSEUPS, STORE_GALLERY_PICKS } from "../looks.js";

const NEGATIVE = /^[ושכלבמה]{0,2}(?:לא|אין)$/;
// Registered luxury and sportswear houses, as Israelis write them in Hebrew. A Latin word never reaches a title.
const BRANDS_HE = ["נייקי", "נייק", "אדידס", "גוצ'י", "גוצי", "שאנל", "זארה", "פולו", "דיור", "פראדה", "ורסאצ'ה", "בלנסיאגה", "קרוקס", "פנדי", "ולנטינו", "בורברי", "הרמס", "קרטייה", "רולקס", "פנדורה", "סברובסקי", "לוי'ס", "פומה", "ריבוק", "אסיקס", "וואנס", "קונברס", "סמסונג", "אפל"];
const BRAND_PAIRS = ["ראלף לורן", "ניו באלאנס", "ניו בלאנס", "איב סן לורן", "לואי ויטון", "דוקטור מרטינס", "מייקל קורס", "קלווין קליין", "טומי הילפיגר", "מיו מיו"];
const UNITS = new Set(["קראט", "ס\"מ", "מ\"מ", "מ\"ל", "גרם", "ליטר", "יחידות", "יח'"]);
const BEFORE_NUMBER = new Set(["לשנת", "שנת", "דגם", "מידה", "גודל", "גרסה", "מודל", "בתקן"]);
// Words that leave a name hanging when it ends on them ("קוצץ קסם למטבח לכל", "מצלמת מיני החדשה ביותר כולל": 8.12).
const HANGING = new Set(["לכל", "כולל", "ביותר", "הקטן", "הגדול", "החדש", "החדשה", "החדשים", "בעולם", "לשנת", "מקצועי", "סוגי"]);
const CONNECTORS = new Set(["עם", "של", "את", "על", "או", "גם", "עבור", "בשביל", "ו", "ב", "ל", "מ", "ה", "בסגנון", "בצבע", "בעיצוב", "בגודל", "מסוג", "בדגם"]);

// What a product is, as people say it (the start of a clean title, or the whole name when the seller's words wander).
export const PHRASES = Object.freeze([
  ["צמיד טניס", "צמיד טניס"], ["שרשרת יד", "שרשרת יד"], ["מרסס שמן", "מרסס שמן"], ["מתקן סבון", "מתקן סבון"], ["עגילי חישוק", "עגילי חישוק"],
  ["עגילים", "עגילים"], ["עגילי", "עגילים"], ["עגיל", "עגילים"], ["צמיד", "צמיד"], ["שרשרת", "שרשרת"], ["טבעת", "טבעת"], ["תליון", "תליון"],
  ["שעון", "שעון"], ["תיק", "תיק"], ["ארנק", "ארנק"], ["נעליים", "נעליים"], ["נעלי", "נעליים"], ["סניקרס", "סניקרס"], ["מגפיים", "מגפיים"], ["מגפוני", "מגפונים"],
  ["כובע", "כובע"], ["צעיף", "צעיף"], ["קרדיגן", "קרדיגן"], ["סוודר", "סוודר"], ["חגורה", "חגורה"], ["חגורת", "חגורה"], ["משקפי שמש", "משקפי שמש"],
  ["מרסס", "מרסס שמן"], ["מנורה", "מנורה"], ["בקבוק", "בקבוק"], ["ספל", "ספל"], ["כרית", "כרית"], ["צעצועי", "צעצועים"], ["צעצוע", "צעצוע"],
  ["אוזניות", "אוזניות"], ["מטען", "מטען"], ["כיסוי", "כיסוי"], ["קרם", "קרם"], ["סרום", "סרום"], ["שפתון", "שפתון"], ["מברשת", "מברשת"], ["מסרק", "מסרק"], ["תרסיס קיטור", "תרסיס קיטור"],
]);

const hebrewWord = (w) => /^[א-ת][א-ת"״׳'־]*$/.test(w) && w.length >= 2;

/** The product's own Hebrew words, cleaned: no Latin word, no number, no unit, no brand, cut before a negative word. */
export function titleWords(raw) {
  let text = ` ${String(raw || "")} `;
  for (const pair of BRAND_PAIRS) text = text.split(` ${pair} `).join(" ");
  const out = [];
  let prevNumber = false;
  const toks = text.split(/[\s,/|()·:;]+/).filter(Boolean);
  for (let i = 0; i < toks.length; i++) {
    const tok = toks[i];
    if (BEFORE_NUMBER.has(tok) && /\d/.test(toks[i + 1] || "")) continue; // "לשנת 2026", "דגם X7": the label of a number
    if (NEGATIVE.test(tok)) break; // "ללא מגע" would change the meaning if only the word were dropped
    const isNumber = /\d/.test(tok);
    if (isNumber) { prevNumber = true; continue; }
    if (!hebrewWord(tok)) { prevNumber = false; continue; }
    if (BRANDS_HE.includes(tok) || UNITS.has(tok) || (prevNumber && /^(?:חלקים|זוגות|יחידות)$/.test(tok))) { prevNumber = false; continue; }
    prevNumber = false;
    out.push(tok);
  }
  return out;
}

function phraseAt(words) {
  const text = ` ${words.join(" ")} `;
  let best = null;
  for (const [find, say] of PHRASES) {
    const at = text.indexOf(` ${find} `);
    if (at >= 0 && (!best || at < best.at || (at === best.at && find.length > best.len))) best = { at, len: find.length, say, first: at === 0 };
  }
  return best;
}

/**
 * A clean, trademark-safe Hebrew title of 2–5 words for a product card. A title the importer already built as
 * "kind · look" stays as it is; a title that opens with what the thing is keeps its first words; otherwise the
 * thing's name alone. Never a brand, a Latin word, a number, a unit or a negative word.
 */
// Words that name a thing by themselves at the start of a seller's title ("מתקן לשמן זית…", "סט יוגה…", "משקפי…"):
// the title's own opening words then read better than a kind word found later in it (6.12, the owner: "what is
// 'תיק', what is this?" — VR glasses read "אוזניות", an olive-oil dispenser "בקבוק", a car-seat organiser "כרית").
const LEADS = new Set(["משקפי", "מתקן", "מארגן", "סט", "מעמד", "מחזיק", "מכשיר", "מכשירי", "קופסת", "ערכת", "מגש", "מדף", "מנורת", "מנקה", "כיסוי"]);
// A store's machine translation that names another thing (slippers came out as "blisters").
const MISTRANSLATED = [["שלפוחיות", "נעלי בית"]];
const untangle = (t) => MISTRANSLATED.reduce((x, [bad, good]) => x.split(bad).join(good), String(t || ""));

export function editorialTitle(product) {
  const readable = styleTitle(product);
  if (readable) return readable;
  let raw = untangle(product?.displayTitle || product?.title || "");
  // A seller's long title is a sentence; its name is the first clause ("מצלמת מיני WiFi החדשה ביותר לשנת 2026. כולל…").
  const clause = raw.split(/[.,]\s/)[0];
  if (clause !== raw && titleWords(clause).length >= 2) raw = clause;
  // A bare kind word ("תיק") says nothing: the store's own fuller title is used when it opens with what the thing is.
  if (titleWords(raw).length <= 1 && product?.storeTitle) {
    const store = untangle(product.storeTitle);
    const sw = titleWords(store);
    if (sw.length >= 2 && (phraseAt(sw)?.first || LEADS.has(sw[0]))) raw = store;
  }
  if (raw.includes("·")) {
    const parts = [];
    let count = 0;
    for (const part of raw.split("·")) {
      const words = titleWords(part).slice(0, 3);
      if (!words.length) continue;
      if (count + words.length > 5) break;
      parts.push(words.join(" "));
      count += words.length;
    }
    if (parts.length) return parts.join(" · ");
  }
  const words = titleWords(raw);
  const found = phraseAt(words);
  if (found && !found.first && LEADS.has(words[0])) {
    let pick = words.slice(0, 4);
    while (pick.length > 2 && CONNECTORS.has(pick[pick.length - 1])) pick = pick.slice(0, -1);
    return pick.join(" ");
  }
  if (found?.first || (words.length && !found)) {
    let pick = words.slice(0, 5);
    while (pick.length > 2 && (CONNECTORS.has(pick[pick.length - 1]) || HANGING.has(pick[pick.length - 1]) || /י$/.test(pick[pick.length - 1]) && pick.length > 3)) pick = pick.slice(0, -1);
    if (pick.length >= 2) return pick.join(" ");
    if (pick.length === 1 && !found) return pick[0];
  }
  // The thing named later in the title ("חשמלי ננו כחול… תרסיס קיטור אלחוטי"): its own words from there, else its kind.
  if (found && !found.first && found.say === words[words.indexOf(found.say)]) {
    let pick = words.slice(words.indexOf(found.say), words.indexOf(found.say) + 3);
    while (pick.length > 1 && (CONNECTORS.has(pick[pick.length - 1]) || HANGING.has(pick[pick.length - 1]))) pick = pick.slice(0, -1);
    if (pick.length >= 2) return pick.join(" ");
  }
  if (found) return found.say;
  return circleOf(product)?.he || "מוצר מהמדף";
}

// The places to browse (the owner, 30.11), each with the kinds of item under it (6.12, the owner: "where it says only
// ring, earrings, make it a category, jewellery, and under it ring, earrings"). A product sits where its own kind
// says; everything sits in "הכל". The kinds are listed in the order a shopper reads them (src/lib/siteMap.js shopGroups).
export const CATEGORY_GROUPS = Object.freeze([
  { id: "all", he: "הכל", en: "All" },
  { id: "jewelry", he: "תכשיטים", en: "Jewelry", allHe: "כל התכשיטים", allEn: "All jewelry", kinds: ["Rings", "Earrings", "Bracelets", "Necklaces"], words: ["תכשיט", "jewel"] },
  { id: "fashion", he: "אופנה ונעליים", en: "Fashion & shoes", allHe: "כל האופנה והנעליים", allEn: "All fashion & shoes", kinds: ["Shoes", "Dresses", "Clothing", "Men", "Fitness"], words: ["אופנה", "בגד", "חולצ", "שמל", "סוודר", "קרדיגן", "נעל", "סניקרס", "מגפ", "fashion", "clothing", "shoes", "apparel"] },
  { id: "accessories", he: "תיקים ואקססוריז", en: "Bags & accessories", allHe: "כל התיקים והאקססוריז", allEn: "All bags & accessories", kinds: ["Bags", "Watches"], words: ["תיק", "חגור", "משקפ", "accessor", "bag", "watch"] },
  { id: "beauty", he: "ביוטי וטיפוח", en: "Beauty & care", allHe: "כל הביוטי והטיפוח", allEn: "All beauty & care", kinds: ["Makeup", "Skincare", "Hair"], words: ["איפור", "טיפוח", "שיער", "beauty", "makeup", "skincare", "hair"] },
  { id: "home", he: "בית וגאדג'טים", en: "Home & gadgets", allHe: "כל הבית והגאדג'טים", allEn: "All home & gadgets", kinds: ["Kitchen", "Home", "Gadgets", "Headphones", "Car", "Pets", "Kids", "Gaming"], words: ["מטבח", "בית", "גאדג", "kitchen", "home", "gadget", "electronic"] },
]);

const DEVICE_WORDS = /מצלמ|מקליט|רמקול|מטען|סוללה ניידת|\bcamera|\bwebcam|recorder|speaker|power ?bank|charger/i;

/** The group a product belongs to (by its own kind, else its category's words), or null (then only "הכל"). */
export function groupOf(product) {
  const kind = circleOf(product)?.en;
  if (kind) {
    const g = CATEGORY_GROUPS.find((x) => x.kinds?.includes(kind));
    if (g) return g.id;
  }
  // A device is a gadget whatever category it was imported under (8.12, the owner's screenshots: two mini cameras
  // imported as "Fashion" made the fashion tile a camera).
  if (DEVICE_WORDS.test(`${product?.title || ""} ${product?.displayTitle || ""}`)) return "home";
  const cat = ` ${String(product?.category || "")} ${String(product?.kind || "")} `.toLowerCase();
  const g = CATEGORY_GROUPS.find((x) => x.words?.some((w) => cat.includes(w.toLowerCase())));
  return g ? g.id : null;
}

/**
 * The pictures to try for a product, cleanest first: a frame or photo a person checked by eye (looks.js), then the
 * store gallery picks checked by eye (worn, then flat, then held), then the product's own photo, then its gallery.
 * The page keeps the first one that loads at a real size and shape (EditorialProductImage); none is ever a stand-in.
 */
const PICK_ORDER = { worn: 0, flat: 1, held: 2 };
export function imageCandidates(product) {
  const out = [];
  const add = (u) => { const s = String(u || ""); if (/^(?:https:\/\/|\/)[^\s"'<>]+$/.test(s) && !out.includes(s)) out.push(s); };
  // The owner, 30.11: "natural, normal, clear photos, like everyone uploads". The store's own photo a runner chose for
  // this product (no text over it, no collage, sharp, the product large; scripts/media/studio-look/studio.py) comes
  // first, but only while it is still one of the product's own store photos.
  const pick = PHOTO_PICKS[product?.id];
  const own = [product?.image, ...(Array.isArray(product?.images) ? product.images : [])];
  if (pick && own.includes(pick)) add(pick);
  const look = cleanImage(product);
  add(look?.src);
  const picks = (STORE_GALLERY_PICKS[product?.id] || []).slice().sort((a, b) => (PICK_ORDER[a.kind] ?? 3) - (PICK_ORDER[b.kind] ?? 3));
  for (const p of picks) add(p.url);
  add(product?.media?.image);
  add(product?.image);
  for (const u of Array.isArray(product?.images) ? product.images : []) add(u);
  // A close-up of an ear never opens a card (7.12): it stays in the gallery, last.
  return [...out.filter((u) => !EAR_CLOSEUPS.has(u)), ...out.filter((u) => EAR_CLOSEUPS.has(u))];
}

/** "מבצע פעיל" only from the store's own previous price, checked by the store sync; never a guessed discount. */
// A sale badge only by the radar's own price record (src/lib/growth/dealTruth.js, 5.12): never the seller's list price.
export function dealBadge(product) {
  const d = trustedDeal(product);
  return d && d.discountPct >= 5 ? { he: "מבצע אמיתי", en: "Real deal", pct: d.discountPct } : null;
}

// Story covers a person checked by eye (30.11): the seller's photos as LikeLink2 edited them, on a person, in light.
// A raw seller-video frame (a dim hand shot, a glove on green cloth, burned-in text) is never a showcase picture.
export const EDITORIAL_STYLES = Object.freeze(["seller_lookbook", "seller_photo_reel", "real_ugc"]);
