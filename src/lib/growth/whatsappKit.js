import { styleTitle, fashionBrand, fashionKind, sellerLabel } from "../styleNames.js";
// The WhatsApp group kit (the owner, 2026-11-19: "the posts should look exactly like that deals group").
// Every day: the posts she sends to her own WhatsApp group or channel, in the format the Israeli deals
// groups use — a collage of the product's photos, a few short lines, "לרכישה 👇" and a link — but true
// and legal: only products the site lists (her own affiliate link, a real store photo, no brand name),
// the radar's HOT products first (its keep list), then the items added in the last days; the disclosure
// in every post; a store price only when the store gave one, with its date; the link to the product page
// with utm_source=whatsapp so her visits are counted.
//
// No program may post into a WhatsApp group (WhatsApp blocks numbers driven by unofficial bots), so the
// page (scripts/marketing/whatsapp-kit.mjs) sends each post with one tap through the phone's own share
// sheet: she picks the group, WhatsApp sends it. Pure; tested (tests/whatsappKit.test.mjs).
import { HOOK_FORBIDDEN } from "./likeloop.js";
import { hasBrandName, isNotListedKind } from "./deals.js";
import { PRODUCTION_ORIGIN } from "../../constants/domain.js";

export const WA_AD = "#פרסומת · קישור שותפים";
export const WA_BUY = "לרכישה 👇";
// Never "original", "1:1", "replica": the look is the store's own item, never presented as a brand's.
export const WA_FORBIDDEN = /(רק היום|נשאר|אחרונ|מהרו|לזמן מוגבל|הכי זול|הכי טוב|מקורי|אחד לאחד|1:1|רפליקה|העתק|זהה ל)/;
// Styling suggestions, never first-hand reviews or claims about stock or fit.
const NOTES = [
  [/מכנסי טרנינג/, "מה לובשים עם מכנסיים רחבים?", "נסי לשלב חולצה קצרה או גופייה צמודה עם סניקרס.", "בדקי את אורך המכנסיים ואת היקף המותניים בטבלת המידות."],
  [/צמיד טניס/, "צמיד אחד או שילוב עם שעון?", "אפשר לענוד אותו לבד או לצד שעון עם רצועה דקה.", "מדדי את היקף פרק היד והשווי לאורך הצמיד בחנות."],
  [/משקפי/, "איך בוחרים מסגרת?", "הניחי לידך משקפיים שנוחים לך והשווי את רוחב המסגרת.", "בדקי גם את רוחב הגשר ואת אורך המוטות."],
  [/מברשות איפור/, "מה כלול בערכה?", "בדקי אם יש בה מברשת גדולה לפנים ומברשת קטנה לעיניים.", "השווי את מספר המברשות באפשרות שבחרת לתמונה."],
  [/צעיף|מטפחת/, "שלוש דרכים לקשור צעיף 🤎", "אפשר לקשור בצד הצוואר, לאסוף איתו את השיער או ללפף סביב הידית של תיק חלק.", "כדאי לבדוק את אורך הצלע לפני שבוחרים איך לקשור."],
  [/שעון חכם/, "מה חשוב לבדוק לפני שבוחרים שעון חכם? ⌚", "ליום עמוס, שווה להתחיל בגודל המסך ובאופן שבו רואים התראות.", "בדקו התאמה לדגם הטלפון ולשפת התפריטים לפני ההזמנה."],
  [/שעון/, "הפרט הקטן שמשנה את הלוק ⌚", "עם חולצה לבנה ושרוול מקופל, השעון מקבל את כל הבמה.", "השוו את קוטר השעון ואת אורך הרצועה לשעון שיושב עליכם טוב."],
  [/קליפס|תפס שיער/, "חצי אסוף או פקעת נמוכה? ✨", "עם שביל באמצע וקצוות משוחררים ליד הפנים, גם תסרוקת פשוטה נראית מושקעת.", "לשיער עבה כדאי לבדוק את אורך הקליפס ואת רוחב הפתיחה."],
  [/מגפ|סניקר|נעל|כפכפ/, "עם ג׳ינס ישר או חצאית מידי? 👟", "אם בא לך שהנעליים יבלטו, נסי מכפלת שמסתיימת קצת מעל הקרסול.", "מדדי את אורך כף הרגל בס״מ והשווי לטבלה של הדגם."],
  [/מעיל|ג[׳']?קט|ז׳קט/, "שכבה אחת וסגרת לוק 🧥", "נסי מעל טי חלקה וג׳ינס רחב, או עם מכנסיים מחויטים ונעל שטוחה.", "אם את מתכננת ללבוש סריג מתחת, בדקי גם היקף חזה ורוחב כתפיים."],
  [/טייץ|יוגה/, "מהאימון לקפה ☕", "עם סווטשירט רחב וסניקרס בהירות מתקבל לוק ספורטיבי גם מחוץ לסטודיו.", "השווי את היקפי המותניים והירכיים לטבלת המידות של הדגם."],
  [/(^| )תיק(ים)?( |$)/, "איך לשלב אותו בלי להעמיס? 👜", "נסי עם חולצה חלקה ומכנסיים באותו גוון כדי לתת לתיק לבלוט.", "בדקי את מידות התיק מול הטלפון והארנק שלך."],
  [/שרשרת|תליון/, "מעל טי חלקה או בתוך צווארון פתוח? ✨", "אפשר לענוד לבד או לשלב עם שרשרת קצרה יותר.", "כדאי למדוד את האורך הרצוי ולבדוק אם השרשרת כלולה."],
  [/עגיל/, "עם שיער אסוף רואים כל פרט ✨", "נסי עם חולצה חלקה ובלי שרשרת כדי לתת לעגילים לבלוט.", "שימי לב למידות ולשאלה אם המחיר ליחידה או לזוג."],
  [/סריג|סוודר|חולצה|גופיי?ה/, "עם דנים ביום, עם מכנסיים מחויטים בערב 🤍", "אפשר להוסיף חגורה דקה ונעליים שטוחות.", "השווי את האורך ורוחב החזה לפריט דומה שכבר יש לך."]
];
export function outfitNote(title, kind) {
  const note=NOTES.find(([re])=>re.test(title));
  if(note)return note.slice(1);
  if(["clothing","fitness","men"].includes(kind))return ["איך לבחור מידה? 📏", "הניחו פריט דומה על משטח ישר ומדדו את הרוחב והאורך.", "השוו לטבלת המידות של הדגם בחנות."];
  return ["לפני שמזמינים 👇", "", "בחרו את הדגם הרצוי ובדקו את המחיר עם המשלוח בקופה."];
}
const OWN_LINK = /^https:\/\/s\.click\.aliexpress\.com\/\S+$/;
const HTTPS_IMG = /^https:\/\/\S+$/;
const DAY_MS = 86_400_000;
// A store price is printed only while its check is fresh (19.11: posts said "נבדק ב־26.10").
export const PRICE_FRESH_DAYS = 2;

const clean = (s) => String(s ?? "").replace(/\s+/g, " ").trim();
const ymd = (ms) => new Date(ms).toISOString().slice(0, 10).replace(/-/g, "");
const dm = (iso) => {
  const t = Date.parse(iso);
  if (!Number.isFinite(t)) return "";
  const d = new Date(t);
  return `${d.getUTCDate()}.${d.getUTCMonth() + 1}`;
};

/** A product the group may get: listed, her own store link, a real photo, a name, no brand or unlisted kind. */
export function waEligible(p = {}) {
  if (!p || p.status !== "approved") return false;
  if (!OWN_LINK.test(String(p.affiliateUrl || ""))) return false;
  if (!HTTPS_IMG.test(String(p.image || ""))) return false;
  if (p.imageProvenance === "stock_photo") return false;
  const title = clean(p.title);
  if (!title || WA_FORBIDDEN.test(title) || HOOK_FORBIDDEN.test(title)) return false;
  const words = `${title} ${p.storeTitle || ""}`;
  const brand = fashionBrand(p.storeTitle);
  const aligned = brand && fashionKind(p.title) === fashionKind(p.storeTitle) && (!hasBrandName(p.title) || fashionBrand(p.title) === brand);
  return (!hasBrandName(words) || Boolean(aligned)) && !isNotListedKind(words);
}

// The group is about the looks (the owner, 19.11: "מועדון הדיופים"): fashion, beauty and accessories first.
export const LOOK_KINDS = Object.freeze(new Set(["clothing", "fitness", "bags", "hair", "makeup", "beauty", "earrings", "rings", "necklaces", "bracelets", "watches", "men", "shoes"]));
const isLook = (p) => LOOK_KINDS.has(String(p?.kind || ""));
// The looks she chose herself (the trend board / her own links), as against the server's daily deals import.
const OWNER_PICK = /^aliexpress-(trend-board|owner-link)$/;
export const OWNER_PICK_DAYS = 7;

/**
 * Today's products: the radar's HOT looks, then the looks added in the last `days`, then the radar's other
 * HOT products (its keep list order, newest first for the added ones).
 */
export function pickKit({ products = [], keepIds = [], now = Date.now(), days = 3, max = 12, looksOnly = false } = {}) {
  const byId = new Map((Array.isArray(products) ? products : []).map((p) => [p?.id, p]));
  const out = [];
  const add = (p, why) => {
    if (p && waEligible(p) && !out.some((x) => x.product.id === p.id) && out.length < max) out.push({ product: p, why });
  };
  const hot = (Array.isArray(keepIds) ? keepIds : []).map((id) => byId.get(id)).filter(Boolean);
  const since = now - days * DAY_MS;
  const fresh = [...byId.values()]
    .filter((p) => Number(p?.createdAt) >= since && /^aliexpress-(trend-board|owner-link|deals)$/.test(String(p?.importSource || "")))
    .sort((a, b) => Number(b.createdAt) - Number(a.createdAt));
  if (looksOnly) {
    // מועדון הדיופים (19.11): the looks she chose come first (a week), then the radar's HOT looks, and the
    // server's automatic daily imports last (20.11: football socks and basic tees went out before her looks).
    const chosen = [...byId.values()]
      .filter((p) => Number(p?.createdAt) >= now - OWNER_PICK_DAYS * DAY_MS && OWNER_PICK.test(String(p?.importSource || "")))
      .sort((a, b) => Number(b.createdAt) - Number(a.createdAt));
    for (const p of chosen.filter(isLook)) add(p, "new");
    for (const p of hot.filter(isLook)) add(p, "hot");
    for (const p of fresh.filter(isLook)) add(p, "new");
    return out;
  }
  for (const p of hot.filter(isLook)) add(p, "hot");
  for (const p of fresh.filter(isLook)) add(p, "new");
  for (const p of hot) add(p, "hot");
  for (const p of fresh) add(p, "new");
  return out;
}

const DANGLING = /^(עם|ללא|בלי|של|עבור|על|ב|ל|מ|ו|·|-|–)$/;

/** A short name for the hook: the first words of the product's own title. */
export function shortName(title = "") {
  const words = clean(title).split("·")[0].replace(/[,.!?:;()"]/g, " ").split(/\s+/).filter(Boolean);
  const out = [];
  let counted = 0;
  for (const w of words) {
    if (counted >= 3 || (out.join(" ") + " " + w).trim().length > 26) break;
    out.push(w);
    if (!/^(\d+|ב|x)$/i.test(w)) counted += 1; // "2 ב 1 מרסס…": the numbers ride along
    if (/^ל(נשים|גברים|ילדים|בנות|תינוקות)$/.test(w)) break; // "כפכפי פרווה לנשים", not "…לנשים מתאימים"
  }
  // A short name never ends on a word that needs the next one ("כפכפי נשים עם", "סט ספורט ללא", 19.11).
  while (out.length > 1 && DANGLING.test(out[out.length - 1])) out.pop();
  return out.join(" ");
}

// What a photo can show (cut, shape, details) may be said plainly; what only the seller can claim
// (soft, warm, quality, lifts, slims, materials like silver/gold/cotton) is left out of the post.
const SELLER_CLAIM = /(איכות|במיוחד|גמיש|מחטב|מפחית|מחליק|החלקה|אוניברסלי|חדש|רך|רכה|רכים|רכות|נעים|נעימ|עמיד|נושם|נושמ|ייבוש|מהיר|חם|חמה|חמים|חמות|מחמם|מקורי|נגד|מונע|הרמ|מרזה|מרזים|שליטה|תמיכה|אורתופד|אורגני|כותנה|סאטן|נירוסטה|פוליאסטר|משי|קשמיר|צמר|עור אמיתי|כסף|זהב|925|יוקרה|יוקרתי|%|\d+\s*(?:ס"מ|מ"מ|cm|mm))/;
// Marketplace titles also include alternate uses, materials and search keywords.
const VISUAL_DETAIL = /(?:פפיון|מותן|שרוול|מחשוף|כיסים|רוכסן|כפתורים|כתפיות|פסים|נקודות|משבצות|הדפס|גזרה|מתרחב|אבזם|צווארון|קפלים|רצועה|ידיות|פרנזים)/;
const DETAIL_WORDS = 6;

/** The look in a line: the store title's later phrases that describe what the photos show. */
export function lookLine(p) {
  const phrases = clean(p.storeTitle).replace(/[.!]+$/, "").split(/[,،]+/).map((x) => x.trim()).filter(Boolean).slice(1)
    .filter((x) => VISUAL_DETAIL.test(x) && !SELLER_CLAIM.test(x) && !WA_FORBIDDEN.test(x) && !HOOK_FORBIDDEN.test(x) && !hasBrandName(x))
    .filter((x) => x.split(/\s+/).length <= DETAIL_WORDS)
    .slice(0, 2);
  return phrases.join(", ");
}

/**
 * One post in the deals groups' format (the owner's examples, 19.11): the hook, the seller's own words,
 * a tip, the dated store price, "לרכישה 👇" and the link, then the disclosure on its own line; up to 5 photos.
 */
export function waPost(p, { now = Date.now(), origin = PRODUCTION_ORIGIN, i = 0, why = "new" } = {}) {
  const day = ymd(now);
  // Short, like the groups' links: the product page and where the visit came from.
  const link = `${origin}/p/${encodeURIComponent(p.id)}?utm_source=whatsapp&utm_medium=group`;
  const name = clean(p.title).replace(/\s*·\s*/g, " · ");
  const [intro, styling, tip] = outfitNote(name,p.kind);
  const hook = styleTitle(p) || shortName(name) || name;
  const price = Number(p.price);
  const checked = Date.parse(p.priceCheckedAt);
  const fresh = Number.isFinite(checked) && now - checked <= PRICE_FRESH_DAYS * DAY_MS && checked <= now;
  const priceLine = Number.isFinite(price) && price > 0 && p.priceSource === "aliexpress_api" && fresh && dm(p.priceCheckedAt)
    ? `מחיר בחנות: מ־₪${Math.round(price * 100) / 100} (נבדק ב־${dm(p.priceCheckedAt)})`
    : "המחיר המעודכן מופיע בחנות";
  const detail = lookLine(p);
  const look = detail && !name.includes(detail) && !/^(?:קליפסים לשיער|אביזרי שיער לנשים)$/.test(detail) ? detail : "";
  const maker = sellerLabel(p);
  const lines = [hook, ...(maker ? [`לפי המוכר · ${maker} · שיוך המותג לא אומת`] : []), ...(look ? [look] : []), "", intro, ...(styling ? [styling] : []), "", tip, priceLine, "", WA_BUY, link, "", WA_AD];
  const images = [p.image, ...(Array.isArray(p.images) ? p.images : [])]
    .map((u) => String(u || "").trim())
    .filter((u, k, a) => HTTPS_IMG.test(u) && a.indexOf(u) === k)
    .slice(0, 5);
  return { id: p.id, day, why, title: styleTitle(p) || clean(p.title), text: lines.join("\n"), link, images, safe: waSafe(`${intro} ${styling}\n${look}\n${tip}`) };
}

/** The lines we write ourselves pass the hook rules and this kit's own list. */
export function waSafe(text) {
  return !HOOK_FORBIDDEN.test(text) && !WA_FORBIDDEN.test(text);
}

/** The day's kit. */
export function kitOf({ products = [], keepIds = [], now = Date.now(), origin = PRODUCTION_ORIGIN, max = 12 } = {}) {
  // "מועדון הדיופים" (19.11): the group gets the looks only — fashion, beauty, bags, shoes, jewellery.
  const picks = pickKit({ products, keepIds, now, max, looksOnly: true });
  // Keep owner picks and measured picks ahead of imports. Within each
  // group, make room for different looks before repeating a product type.
  const seen = new Set();
  const order = picks.map((row,i)=>{
    const {product:p,why}=row;
    const key=shortName(p.title).split(" ")[0];
    const repeat=seen.has(key);
    seen.add(key);
    const priority=OWNER_PICK.test(p.importSource)?0:why==="hot"?1:2;
    return {row,priority,repeat,watch:key==="שעון",i};
  }).sort((a,b)=>a.priority-b.priority||Number(a.repeat)-Number(b.repeat)||Number(a.watch)-Number(b.watch)||a.i-b.i);
  const posts = order.map(x=>x.row).map(({ product, why }, i) => waPost(product, { now, origin, i, why })).filter((x) => x.safe && x.images.length);
  return { day: ymd(now), posts };
}
