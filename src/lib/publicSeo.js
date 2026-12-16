// One source for the <head> of the public sections. The app sets it in the
// browser (PublicSite.jsx pageSEO) and the build writes it into each section's
// static HTML (scripts/prerender-products.mjs), so Google and link previews
// read the same title, description and canonical a person gets — never the
// home page's (a section whose HTML says canonical "/" reads as a copy of the
// home page and is left out of search).
//
// Pure and dependency-light: imported by the browser and by Node scripts.
import { CANONICAL_ORIGIN } from "./siteHosts.js";
import { SIZE_PAGE } from "./sizeTool.js";
import { GUIDE, guideCheck, guideCheckPath } from "./guide.js";
import { saleSeason, salePath, saleChecks } from "./saleSeason.js";
import { JOIN_PATH, JOIN_SEO } from "./growth/join.js";
import { MAGIC_FAQ, MAGIC_PATH } from "./growth/magic.js";
import { datasetJsonLd } from "./growth/radarOpenData.js";

export const SEO_SUFFIX = " | LikeLink";

// The FAQ JSON-LD is exactly the FAQ a person reads on /size.
const sizeJsonLd = (url) => [
  { "@context": "https://schema.org", "@type": "WebApplication", name: "המודד של לונה", url, applicationCategory: "UtilitiesApplication", operatingSystem: "Any", inLanguage: "he", description: SIZE_PAGE.seoDescription, offers: { "@type": "Offer", price: "0", priceCurrency: "ILS" } },
  { "@context": "https://schema.org", "@type": "FAQPage", mainEntity: SIZE_PAGE.faq.map((f) => ({ "@type": "Question", name: f.q.he, acceptedAnswer: { "@type": "Answer", text: f.a.he } })) },
];

/** The indexable public sections (no category or item): path, title (he/en), description, optional JSON-LD. */
export const SECTION_SEO = Object.freeze({
  discover: { path: "/discover", he: "גילוי מוצרים דרך יוצרים", en: "Discover products through creators", description: "פיד ויזואלי של מוצרים, יוצרים, אוספים וטרנדים בלייקלינק." },
  products: { path: "/products", he: "כל המוצרים שיוצרים בחרו", en: "Every product creators picked", description: "כל המוצרים שיוצרים בחרו בלייקלינק, לפי קטגוריה, עם קישור ישיר לחנות המקורית." },
  creators: { path: "/creators", he: "יוצרים והחנויות שלהם", en: "Creators and their shops", description: "יוצרים, החנויות והבחירות שלהם בלייקלינק." },
  reels: { path: "/reels", he: "סרטוני מוצר מהיוצרים", en: "Product reels from creators", description: "סרטונים וסיפורי מוצר מהיוצרים בלייקלינק, מסומנים בכנות." },
  trends: { path: "/trends", he: "טרנדים לפי צפיות וקליקים אמיתיים", en: "Trends from real views and clicks", description: "טרנדים שמבוססים על צפיות וקליקים שנרשמו בפועל." },
  collections: { path: "/collections", he: "אוספים של יוצרים", en: "Creator collections", description: "לוחות עריכה ואוספים של יוצרים בלייקלינק." },
  shop: { path: "/shop", he: "ההמלצות של היוצרים שאתם אוהבים, במקום אחד", en: "The picks of the creators you love, in one place", description: "יוצרים ויוצרות מראים בסרטון את המוצרים שהם בוחרים, ואתם קונים ישר בחנות המקורית, עם קישור ישיר וגילוי נאות. בלי להירשם ובלי תוספת למחיר." },
  deals: { path: "/deals", he: "ירידות מחיר אמיתיות", en: "Real price drops", description: "ירידות מחיר אמיתיות בלבד: מוצג רק מה שהמחיר שלו היום נמוך מהמחיר הרגיל שהרדאר רושם בעצמו כל בוקר." },
  guide: { path: "/guide", he: `המדריך החינמי: ${GUIDE.title.he}`, en: "Free guide: 8 checks before buying on AliExpress", description: "המדריך של לונה: כסף 925, מידת טבעת וצמיד, מואסניט, מתנות, מבצעים אמיתיים, בדיקת קישור והגנת קונה." },
  size: { path: "/size", he: SIZE_PAGE.seoTitle, en: "Ring and bracelet size meter, free, on your screen", description: SIZE_PAGE.seoDescription, jsonLd: sizeJsonLd },
  radarPro: { path: "/radar-pro", he: "רדאר הטרנדים: Basic ו־Pro, רשימת המתנה", en: "The trend radar: Basic and Pro, waitlist", description: "הרדאר של LikeLink כמוצר: לוח יומי מאליאקספרס, פער ישראל בגוגל וביוטיוב, ציון Alpha עם ודאות ובדיקה עצמית פומבית אחרי 14 יום. דוגמאות חיות מהלוח של היום. המחיר עוד לא נקבע; רשימת ההמתנה לא מחייבת." },
  radar: { path: "/radar", he: "הרדאר של LikeLink: אותות ביקוש והיצע מוקדמים למסחר המקוון", en: "LikeLink Radar: early supply and demand signals for e-commerce", description: "כל בוקר הרדאר של LikeLink מודד לכל סוג מוצר באליאקספרס כמה מהר גדלות ההזמנות מול המודעות החדשות, וקורא חיפושים בעשרות מדינות. כל קביעה ננעלת מראש בביטקוין ומקבלת ציון בפומבי, פגיעות והחטאות. לסוחרי איקומרס, למותגים וליבואנים בכל העולם.", jsonLd: (url) => [{ "@context": "https://schema.org", "@type": "WebApplication", name: "רדאר הטרנדים של LikeLink", url, applicationCategory: "ShoppingApplication", operatingSystem: "Any", inLanguage: "he", description: "סימנים מוקדמים לטרנדים מאליאקספרס: קצב ההזמנות, מוכרים חדשים ומחיר, נמדדים כל יום, עם בדיקה עצמית פומבית." }, datasetJsonLd(url)] },
  // The radar in English (/en/radar, the owner, 2.12: one language per page, for sellers, brands and importers).
  radarEn: { path: "/en/radar", he: "LikeLink Radar: early supply and demand signals for e-commerce", en: "LikeLink Radar: early supply and demand signals for e-commerce", description: "Every morning LikeLink Radar measures orders against listings for each product kind on AliExpress, reads searches in dozens of countries, locks every call in Bitcoin in advance and grades it in public, hits and misses. For e-commerce sellers, brands and importers.", jsonLd: (url) => [{ "@context": "https://schema.org", "@type": "WebApplication", name: "LikeLink Radar", url, applicationCategory: "BusinessApplication", operatingSystem: "Any", inLanguage: "en", description: "Early supply and demand signals for e-commerce: order growth against listing growth per product kind, every call locked in Bitcoin and graded in public." }, datasetJsonLd(url)] },
  // 📖 The open proof ledger (src/lib/standard/openLedger.js): every graded radar call, its seal day and its Bitcoin block.
  ledger: { path: "/ledger", he: "ספר ההוכחות הפתוח של LikeLink Radar: כל קביעה חתומה מראש ונבדקת בפומבי", en: "The open proof ledger of LikeLink Radar: every call sealed in advance and graded in public", description: "אחוז הפגיעה המאומת של הרדאר, ב־30 הימים האחרונים ומאז ההתחלה, זמן ההקדמה, וכל קביעה שקיבלה ציון עם יום החתימה שלה והבלוק בביטקוין שמחזיק את היום. כל מספר מחושב מהרשומות החתומות, וכל בלוק נבדק בדפדפן מול הבלוק עצמו." },
  magic: { path: MAGIC_PATH, he: "כפתור הקסם: בודקים מוצר מאליאקספרס לפני שקונים", en: "The magic button: check an AliExpress product before you buy", description: "מדביקים קישור מכל חנות ומכל אפליקציה: מאליאקספרס מקבלים מיד את המחיר בחנות עכשיו, מה לבדוק לפני שקונים ואזהרה כשזה כנראה חיקוי של מותג; מאמזון, מטמו, משיין ומכל חנות אחרת הרדאר קורא את שם המוצר מהכתובת ומודד אותו. בחינם ובלי הרשמה.", jsonLd: (url) => [{ "@context": "https://schema.org", "@type": "WebApplication", name: "כפתור הקסם של LikeLink", url, applicationCategory: "ShoppingApplication", operatingSystem: "Any", inLanguage: "he", description: "בדיקה של מוצר מאליאקספרס לפני שקונים: המחיר בחנות עכשיו, מה לבדוק, ואזהרה על חיקוי של מותג.", offers: { "@type": "Offer", price: "0", priceCurrency: "ILS" } }, { "@context": "https://schema.org", "@type": "FAQPage", mainEntity: MAGIC_FAQ.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })) }] },
  watch: { path: "/watch", he: "מבצע אמיתי או מזויף: מעקב מחירים עם התראה", en: "A real deal or a fake one: price watch with an alert", description: "מוסיפים מוצרים מאליאקספרס, והרדאר של LikeLink רושם את המחיר שלהם כל בוקר. התראה לטלפון מגיעה רק כשהמחיר באמת נמוך מהמחיר הרגיל שנרשם, לפי רישום המחירים היומי החתום. חינם, בלי מייל ובלי סיסמה." },
  apiKeys: { path: "/api-keys", he: "מפתח API חינמי ושרת MCP לסוכני AI", en: "A free API key and an MCP server for AI agents", description: "מפתח API מיידי בלי חשבון ובלי מייל: 50 בקשות ביום. שרת MCP בכתובת likelink.ai/mcp לסוכני AI (Claude, Cursor, ChatGPT): רוויית שוק, מבצע אמיתי או מזויף לפי רישום המחירים, ומוצרים שעולים והשוק שלהם עוד פתוח. 3 קריאות ביום בלי מפתח." },
  keys: { path: "/keys", he: "מפתח בדיקה חינמי: הרדאר עונה גם למערכת שלכם", en: "A free check key: the radar answers your system too", description: "מפתח אחד לכל חשבון, בחינם: שולחים שם של מוצר או קישור ומקבלים אם השוק פתוח, רווי או עם באז, לפי הכלל של הרדאר של LikeLink. עד 50 בדיקות ביום. התחזיות החתומות לפני שהן נפתחות: למנויים בתשלום." },
  join: { path: JOIN_PATH, he: JOIN_SEO.title, en: "A creator page on LikeLink: your link in bio, as a small shop", description: JOIN_SEO.description },
});

/** The head of one section: { path, title, description, canonical, jsonLd }, or null. */
export function sectionSeo(type, { lang = "he", origin = CANONICAL_ORIGIN } = {}) {
  const s = SECTION_SEO[type];
  if (!s) return null;
  const canonical = `${String(origin).replace(/\/+$/, "")}${s.path}`;
  return {
    path: s.path,
    title: `${lang === "en" ? s.en : s.he}${SEO_SUFFIX}`,
    description: s.description,
    canonical,
    jsonLd: s.jsonLd ? s.jsonLd(canonical) : null,
  };
}

/** One guide check's answer page (/guide/<id>): its question is the title, its
 *  answer the description, and the FAQ JSON-LD is exactly what the page shows. */
export function guideCheckSeo(id, { lang = "he", origin = CANONICAL_ORIGIN } = {}) {
  const c = guideCheck(id);
  if (!c) return null;
  const base = String(origin).replace(/\/+$/, "");
  const path = guideCheckPath(c.id);
  const canonical = `${base}${path}`;
  return {
    path,
    title: `${lang === "en" ? c.q.en : c.q.he}${SEO_SUFFIX}`,
    description: c.body.he,
    canonical,
    jsonLd: [
      { "@context": "https://schema.org", "@type": "FAQPage", mainEntity: [{ "@type": "Question", name: c.q.he, acceptedAnswer: { "@type": "Answer", text: c.body.he } }] },
      { "@context": "https://schema.org", "@type": "BreadcrumbList", itemListElement: [
        { "@type": "ListItem", position: 1, name: SECTION_SEO.guide.he, item: `${base}${SECTION_SEO.guide.path}` },
        { "@type": "ListItem", position: 2, name: c.q.he, item: canonical },
      ] },
    ],
  };
}

/** Every guide answer page, for the build and the sitemap. */
/** A sale-season page (/11-11): its title, the intro as description, and the FAQ
 *  JSON-LD of exactly the checks the page shows. */
export function saleSeo(id, { lang = "he", origin = CANONICAL_ORIGIN } = {}) {
  const season = saleSeason(id);
  if (!season) return null;
  const base = String(origin).replace(/\/+$/, "");
  const path = salePath(season.id);
  const canonical = `${base}${path}`;
  const checks = saleChecks(season);
  return {
    path,
    title: `${lang === "en" ? season.title.en : season.title.he}${SEO_SUFFIX}`,
    description: lang === "en" ? season.intro.en : season.intro.he,
    canonical,
    jsonLd: [
      { "@context": "https://schema.org", "@type": "FAQPage", mainEntity: checks.map((c) => ({ "@type": "Question", name: c.q.he, acceptedAnswer: { "@type": "Answer", text: c.body.he } })) },
      { "@context": "https://schema.org", "@type": "BreadcrumbList", itemListElement: [
        { "@type": "ListItem", position: 1, name: "LikeLink", item: `${base}/` },
        { "@type": "ListItem", position: 2, name: season.title.he, item: canonical },
      ] },
    ],
  };
}

export const GUIDE_CHECK_PATHS = Object.freeze(GUIDE.checks.map((c) => guideCheckPath(c.id)));
