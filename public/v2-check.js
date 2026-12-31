// The live trap check for the static pages (/en): the same pure core as src/lib/v2/trapCheck.js (a test keeps
// them equal), plus a small mount that asks the magic button's existing door and prints the reading. CSP-safe: a
// same-origin module, no inline script, no third party. A measurement of this moment, never a sealed forecast.
export const TELEGRAM = "https://t.me/likelink_deals";

export const TRAP_READINGS = Object.freeze({
  EVERYWHERE: Object.freeze({
    tone: "trap",
    he: "הרבה תוצאות לשם, וסימני עניין בחיפוש",
    en: "Many results for the name, and signs of interest in search",
    hintHe: "שני סימנים יחד: הרבה תוצאות חיפוש לשם בחנות, ובחיפושי גוגל בארה״ב מצרפים לשם שלו טיקטוק, ויראלי או אמזון (סימן עקיף).",
    hintEn: "Two signs together: many search results for the name in the store, and Google searches in the US add TikTok, viral or Amazon to its name (an indirect sign).",
  }),
  BUZZING: Object.freeze({
    tone: "hype",
    he: "סימני עניין בחיפוש",
    en: "Signs of interest in search",
    hintHe: "בחיפושי גוגל בארה״ב מצרפים לשם שלו טיקטוק, ויראלי או אמזון (סימן עקיף), ועוד יחסית מעט תוצאות לשם בחנות. מומלץ לעקוב לפני הזמנת מלאי.",
    hintEn: "Google searches in the US add TikTok, viral or Amazon to its name (an indirect sign), with relatively few results for the name in the store. Worth watching before you order stock.",
  }),
  KNOWN: Object.freeze({
    tone: "saturated",
    he: "הרבה תוצאות לשם",
    en: "Many results for the name",
    hintHe: "הרבה תוצאות חיפוש לשם הזה בחנות. המספר הוא חלק מהתמונה: מוכר אחד יכול להופיע בכמה תוצאות, והביקוש נבדק בנפרד.",
    hintEn: "Many search results for this name in the store. The number is one part of the picture: one seller can appear in several results, and demand is checked apart.",
  }),
  EARLY: Object.freeze({
    tone: "early",
    he: "יש הזמנות, ומעט תוצאות לשם",
    en: "Orders exist, few results for the name",
    hintHe: "החנות מדווחת על הזמנות למוצר, יש מעט תוצאות חיפוש לשם, וחיפושי גוגל בארה״ב עוד שקטים סביבו.",
    hintEn: "The store reports orders for the item, few search results for the name, and US Google searches are still quiet around it.",
  }),
  QUIET: Object.freeze({
    tone: "quiet",
    he: "עוד מוקדם",
    en: "Still early",
    hintHe: "מעט תוצאות חיפוש לשם, והביקוש עוד קטן או בדרך למדידה.",
    hintEn: "Few search results for the name, and demand is still small or yet to be measured.",
  }),
  // A name measured by itself (mode=magic&name=): few sellers use it and the networks are quiet; buyers belong to an
  // item, so nothing is said about them here.
  FEW: Object.freeze({
    tone: "quiet",
    he: "מעט תוצאות לשם הזה",
    en: "Few results for this name",
    hintHe: "מעט תוצאות חיפוש באליאקספרס לשם הזה, וחיפושי גוגל בארה״ב שקטים סביבו. כמה קונים יש, רואים בבדיקה המלאה.",
    hintEn: "Few AliExpress search results for this name, and US Google searches are quiet around it. How many buyers there are shows in the full check.",
  }),
  // The name measured belongs mostly to another kind of product in the store: no count is said of this item.
  OTHER_KIND: Object.freeze({
    tone: "quiet",
    he: "השם משותף לסוגי מוצר אחרים",
    en: "The name is shared with other kinds of product",
    hintHe: "רוב התוצאות לשם הקצר של המוצר שייכות לקטגוריה אחרת בחנות, ולכן הספירה נשארת מחוץ לתשובה.",
    hintEn: "Most results for the item's short name sit in another store category, so the count stays out of the answer.",
  }),
  MEASURING: Object.freeze({
    tone: "measuring",
    he: "הבדיקה נמשכת",
    en: "Still checking",
    hintHe: "חלק מהבדיקה עוד בדרך. נסו שוב בעוד דקה.",
    hintEn: "Part of the check is on its way. Try again in a minute.",
  }),
});

const LINK = /^https?:\/\/[^\s]*aliexpress\.[a-z.]+\/\S*$/i;
// An AliExpress search or category page names words, never one item: it is read like any other store's address.
const ALI_WORDS = /aliexpress\.[a-z.]+\/(?:w|wholesale|af|category|gcp|ssr)\//i;
const MAX_WORDS = 80;

// Every link, from anywhere (the owner, 1.12: "כל קישור בכל מקום מכל מקום"). An AliExpress item link is checked by its
// item. Any other store's product address carries the product's own name in its path — Amazon /<name>/dp/…, Temu
// /<name>-g-….html, Shein /<name>-p-….html, Etsy /listing/<id>/<name>, eBay /itm/<name>/…, Walmart /ip/<name>/…, a
// Shopify shop /products/<name>, a Hebrew shop's encoded name — and those words are read from the address alone (the
// store's page is never opened), then the radar finds and measures the same kind of product. A short or shared link
// (amzn.to, temu.to, vm.tiktok.com…) hides the name: the server reads only its redirect's address (mode=magic&link=,
// only these hosts, robots.txt first). A video or a post carries the video, so the visitor's own words decide.
export const SHORT_HOSTS = Object.freeze(["amzn.to", "amzn.eu", "amzn.asia", "a.co", "temu.to", "share.temu.com", "app.temu.com", "onelink.shein.com", "shein.top", "api-shein.shein.com", "vm.tiktok.com", "vt.tiktok.com", "pin.it", "bit.ly", "tinyurl.com", "ebay.us", "etsy.me", "walmrt.us", "tgt.biz", "shope.ee", "spr.ly", "rebrand.ly", "is.gd", "cutt.ly", "shorturl.at"]);
export const SOCIAL_HOSTS = Object.freeze(["tiktok.com", "instagram.com", "facebook.com", "fb.watch", "fb.com", "youtube.com", "youtu.be", "x.com", "twitter.com", "threads.net", "threads.com", "snapchat.com", "t.me", "telegram.me", "whatsapp.com", "wa.me", "linkedin.com", "reddit.com"]);
const MARKERS = new Set(["dp", "gp", "product", "products", "item", "items", "itm", "ip", "listing", "listings", "p", "pd", "goods", "detail", "details", "sku", "prod", "produit", "produkt", "artikel", "shop"]);
const SKIP = new Set([...MARKERS, "ref", "www", "com", "html", "htm", "php", "aspx", "jsp", "web", "en", "he", "il", "us", "uk", "de", "fr", "es", "it", "eu", "int", "ww", "search", "index", "default", "home", "collections", "collection", "category", "categories", "cat", "catalog", "store", "stores", "buy", "sale", "new", "hot", "free", "shipping", "official", "original", "wholesale", "the", "and", "for", "with", "of", "in", "to", "from", "by", "on", "at", "an", "or", "amp", "utm", "source", "medium", "campaign", "share", "shared", "app", "mobile", "page", "view", "title", "img", "image", "video", "pcs", "pc", "pack", "lot", "piece", "pieces", "set", "sets", "inch", "cm", "mm", "kids", "women", "men", "womens", "mens", "girls", "boys", "gift", "gifts"].filter((w) => !["kids", "women", "men", "set", "gift"].includes(w)));
const QUERY_KEYS = ["k", "q", "keyword", "keywords", "query", "search_query", "st", "_nkw", "text", "searchTerm", "term", "SearchText"];

const host0 = (u) => u.hostname.toLowerCase().replace(/^(?:www|m|mobile)\./, "");
const hostIn = (h, list) => list.some((x) => h === x || h.endsWith(`.${x}`));
const decode = (s) => { try { return decodeURIComponent(String(s || "").replace(/\+/g, " ")); } catch { return String(s || ""); } };
/** The product words of one piece of an address: letters only (Latin or Hebrew), never an id, a code or a size. */
function wordsIn(piece) {
  const raw = decode(piece).replace(/\.(?:html?|php|aspx?|jsp)$/i, "").toLowerCase().split(/[\s\-_+.,/|:;()[\]]+/);
  return raw
    .map((w) => w.replace(/['’`]s$/, "").replace(/^['’`"]+|['’`"]+$/g, ""))
    .filter((w) => (/^[a-z]{2,}$/.test(w) || /^[א-ת'"׳״]{2,}$/.test(w)) && !SKIP.has(w));
}

/**
 * The product's name in a link's own address (pure, nothing is opened): { host, kind, words } — kind "words" when
 * the address names the product, "short" for a short or shared link (the server reads its redirect), "social" for a
 * video or a post, "none" for an address with only codes, "bad" for anything but http(s).
 */
export function linkWords(link) {
  let u;
  try { u = new URL(String(link || "").trim()); } catch { return { host: "", kind: "bad", words: "" }; }
  if (!/^https?:$/.test(u.protocol)) return { host: "", kind: "bad", words: "" };
  const host = host0(u);
  if (hostIn(host, SOCIAL_HOSTS)) return { host, kind: "social", words: "" };
  if (hostIn(host, SHORT_HOSTS)) return { host, kind: "short", words: "" };
  const pieces = [];
  for (const k of QUERY_KEYS) { const v = u.searchParams.get(k); if (v) pieces.push({ text: v, marked: true }); }
  const parts = u.pathname.split("/").filter(Boolean);
  parts.forEach((p, i) => pieces.push({ text: p, marked: i > 0 && MARKERS.has(decode(parts[i - 1]).toLowerCase()) }));
  let best = [];
  for (const piece of pieces) {
    const w = [...new Set(wordsIn(piece.text))];
    const ok = w.length >= 2 || (w.length === 1 && piece.marked && w[0].length >= 4);
    if (ok && w.length > best.length) best = w;
  }
  return best.length ? { host, kind: "words", words: best.slice(0, 8).join(" ") } : { host, kind: "none", words: "" };
}

const askWords = (words, extra = {}) => {
  const text = String(words).replace(/\s+/g, " ").trim().slice(0, MAX_WORDS);
  return { kind: "words", url: `/api/store?mode=magic&q=${encodeURIComponent(text)}`, text, ...extra };
};

/**
 * What the visitor typed: an AliExpress item link (checked by its item), any other link (its address's own product
 * words, or its redirect read by the server), words (found first), or nothing usable. Words typed beside a link that
 * hides the name are used instead ("מנורת ירח https://vm.tiktok.com/…").
 */
export function inputOf(text) {
  const t = String(text || "").trim();
  if (!t) return { kind: "empty" };
  const link = t.split(/\s+/).find((w) => /^https?:\/\/\S+$/i.test(w));
  if (link) {
    if (LINK.test(link) && !ALI_WORDS.test(link)) return { kind: "link", url: `/api/store?mode=magic&u=${encodeURIComponent(link)}` };
    const lw = linkWords(link);
    if (lw.kind === "words") return askWords(lw.words, { from: lw.host, named: lw.words });
    const rest = t.split(/\s+/).filter((w) => w !== link && !/^https?:\/\//i.test(w)).join(" ").trim();
    if (/[א-תa-z]{2,}/i.test(rest)) return askWords(rest);
    if (lw.kind === "short") return { kind: "short_link", url: `/api/store?mode=magic&link=${encodeURIComponent(link)}`, from: lw.host };
    return { kind: "other_link", from: lw.host, social: lw.kind === "social" };
  }
  return askWords(t);
}

/** The next ask after the server read a short link's redirect: its AliExpress item, or the words its address names. */
export function askAfterLink(answer) {
  const ali = String(answer?.ali || "");
  if (/^https:\/\/www\.aliexpress\.com\/item\/\d{6,20}\.html$/.test(ali)) return { kind: "link", url: `/api/store?mode=magic&u=${encodeURIComponent(ali)}` };
  const words = typeof answer?.words === "string" ? answer.words.trim() : "";
  if (answer?.ok && words) return askWords(words, { from: String(answer.host || ""), named: words });
  return null;
}

/** The item a first answer points at (the check's report, or the first item found for the words), else null. */
export function itemOf(answer) {
  const id = String(answer?.report?.item?.id || answer?.items?.[0]?.id || "");
  return /^\d{6,20}$/.test(id) ? id : null;
}

// The product really measured (the owner, 1.12: "what the radar says is really what happens"; an outside audit typed
// "moon lamp" and the first search answer was a wall lamp, read red as "the market is crowded"). From the words
// search, the answer whose store title shares the most of the typed Hebrew words is measured (else the first, marked
// unsure); after the hype door, the measured phrase must be made of the typed English words, or no light is shown.
const HE_PREFIX = /^[הובלמש](?=[א-ת]{3,})/;
const heWordsOf = (t) => String(t || "").replace(/[\u0591-\u05C7]/g, "").split(/[^א-ת]+/).filter((w) => w.length >= 2).map((w) => w.replace(HE_PREFIX, ""));
const enWordsOf = (t) => String(t || "").toLowerCase().split(/[^a-z]+/).filter((w) => w.length >= 3).map((w) => w.replace(/(?:es|s)$/, ""));

/** The item a first answer points at, with its store title and whether it matches what was typed. */
export function measuredOf(answer, ask = {}) {
  const item = answer?.report?.item;
  if (item && /^\d{6,20}$/.test(String(item.id || ""))) return { id: String(item.id), title: String(item.title || "").slice(0, 120), sure: true };
  const items = (Array.isArray(answer?.items) ? answer.items : []).filter((x) => /^\d{6,20}$/.test(String(x?.id || "")));
  if (!items.length) return null;
  const typed = [...new Set(heWordsOf(ask.text))];
  let best = items[0], score = 0;
  if (typed.length) {
    for (const x of items) {
      const title = heWordsOf(`${x.title || ""} ${x.storeTitle || ""}`).join(" ");
      const n = typed.filter((w) => title.includes(w)).length;
      if (n > score) { best = x; score = n; }
    }
  }
  return { id: String(best.id), title: String(best.title || "").slice(0, 120), sure: typed.length ? score >= Math.min(2, typed.length) : null };
}

/** Does the measured phrase name what was typed? true / false from English words; null when it cannot be told. */
export function matchOf(reading, ask = {}) {
  const want = new Set(enWordsOf(ask.text || ask.named));
  const got = enWordsOf(reading?.phrase);
  if (!want.size || !got.length) return null;
  return got.every((w) => want.has(w));
}

/** What the visitor reads when the product measured is another one (no light is shown then). */
export function otherProductLine(m, reading) {
  const title = String(m?.title || "").trim();
  const phrase = String(reading?.phrase || "").trim();
  return {
    he: `נמצא מוצר קרוב: ${title ? `„${title}”` : "מוצר אחר"}${phrase ? `, שנמדד לפי „${phrase}”` : ""}. לבדיקה של המוצר שלך, הדביקו את הקישור שלו או כתבו את שמו המלא.`,
    en: `A nearby product was found: ${title ? `"${title}"` : "another product"}${phrase ? `, measured as "${phrase}"` : ""}. To check your product, paste its link or type its full name.`,
  };
}

/** The name's own measurement (mode=magic&name=): the typed words, or the words a link's address names. */
export const nameUrl = (ask) => (ask?.kind === "words" && ask.text ? `/api/store?mode=magic&name=${encodeURIComponent(String(ask.text).slice(0, MAX_WORDS))}` : null);

/** The full check of a name: "מצאי לי באלי" on /magic with the same words. */
export const nameStepUrl = (ask) => `/magic?q=${encodeURIComponent(String(ask?.text || "").slice(0, MAX_WORDS))}`;

export const hypeUrl = (id) => `/api/store?mode=magic&hype=${encodeURIComponent(id)}`;

/** The reading the page shows for the hype door's answer (a missing or malformed answer reads as being measured). */
export function readingOf(answer) {
  const h = answer?.hype;
  const level = Object.prototype.hasOwnProperty.call(TRAP_READINGS, h?.level) ? h.level : "MEASURING";
  const r = TRAP_READINGS[level];
  return {
    level,
    ...r,
    phrase: typeof h?.phrase === "string" ? h.phrase.slice(0, 80) : null,
    listings: Number.isFinite(h?.listings) ? h.listings : null,
    demand: ["BUYERS", "FEW", "ZERO", "NOT_MEASURED"].includes(h?.demand) ? h.demand : null,
    measuredAt: typeof h?.measuredAt === "string" ? h.measuredAt.slice(0, 30) : null,
    networks: Array.isArray(h?.buzz) ? h.buzz.filter((x) => typeof x === "string").slice(0, 6) : [],
  };
}

/** Why a check could not finish, in the owner's words (what to do next). */
export function stopOf(answer, input) {
  if (input?.kind === "empty") return { he: "כתבי שם של מוצר או הדביקי קישור מכל חנות ומכל אפליקציה.", en: "Type a product name or paste a link from any store or app." };
  if (input?.kind === "other_link" && input.social) return { he: "זה קישור לסרטון או לפוסט. כתבי את שם המוצר שראית בו, והרדאר יבדוק אותו תוך שניות.", en: "This is a link to a video or a post. Type the name of the product you saw in it, and the radar checks it in seconds." };
  if (input?.kind === "other_link" || input?.kind === "short_link") return { he: "בכתובת הזאת שם המוצר מוסתר. כתבי את שם המוצר, והרדאר יבדוק אותו תוך שניות.", en: "This address keeps the product's name hidden. Type the product's name, and the radar checks it in seconds." };
  if (answer?.reason === "rate_limited") return { he: "הרבה בדיקות בדקה האחרונה. אפשר לנסות שוב בעוד דקה.", en: "Many checks in the last minute. Try again in a minute." };
  if (answer?.reason === "no_words") return { he: "המילים האלה חסרות במילון של הבדיקה. נסי שם אחר או הדביקי קישור.", en: "These words are missing from the check's dictionary. Try another name or paste a link." };
  return { he: "החנות עוד מחזירה תשובה. אפשר לנסות שוב בעוד רגע.", en: "The store is still answering. Try again in a moment." };
}

// The traffic light (the owner, 30.11: "a clear coloured mark, one everyday sentence, one next step"): each measured
// level → green / yellow / red (grey while measuring) and the bottom line in plain words. Measured now, never a forecast.
export const LIGHTS = Object.freeze({
  RISING: Object.freeze({ light: "green", he: "החנות מדווחת על הזמנות למוצר, והרדאר מודד שהן עולות השבוע.", en: "The store reports orders for the item, and the radar measures them rising this week." }),
  FALLING: Object.freeze({ light: "red", he: "הרדאר מודד שההזמנות של המוצר יורדות השבוע. זה הנתון שמכריע כאן.", en: "The radar measures the item's orders falling this week. This is the reading that decides here." }),
  EARLY: Object.freeze({ light: "yellow", he: "החנות מדווחת על הזמנות למוצר, ויש מעט תוצאות חיפוש לשם. כיוון ההזמנות נבדק בבדיקה המלאה.", en: "The store reports orders for the item, and there are few search results for the name. The direction of the orders is checked in the full check." }),
  KNOWN_BUYERS: Object.freeze({ light: "yellow", he: "החנות מדווחת על הזמנות למוצר, ויש הרבה תוצאות חיפוש לשם: כדאי לבדוק מחיר ובידול. כיוון ההזמנות נבדק בבדיקה המלאה.", en: "The store reports orders for the item, and there are many search results for the name: check price and what sets you apart. The direction of the orders is checked in the full check." }),
  QUIET: Object.freeze({ light: "yellow", he: "מעט תוצאות חיפוש לשם, והביקוש עוד קטן או בדרך למדידה: כדאי לעקוב לפני שמזמינים מלאי.", en: "Few search results for the name, and demand is still small or yet to be measured: worth watching before you order stock." }),
  KNOWN: Object.freeze({ light: "yellow", he: "הרבה תוצאות חיפוש לשם הזה, והביקוש עוד קטן או בדרך למדידה: כדאי לבדוק את הביקוש ואת הבידול בבדיקה המלאה.", en: "Many search results for this name, and demand is still small or yet to be measured: check demand and what sets you apart in the full check." }),
  BUZZING: Object.freeze({ light: "yellow", he: "סימני עניין בחיפושי גוגל בארה״ב (סימן עקיף), ועוד יחסית מעט תוצאות לשם: מומלץ לעקוב לפני הזמנת מלאי.", en: "Signs of interest in US Google searches (an indirect sign), with relatively few results for the name so far: worth watching before you order stock." }),
  EVERYWHERE: Object.freeze({ light: "yellow", he: "סימני עניין בחיפושי גוגל בארה״ב (סימן עקיף), ויש הרבה תוצאות חיפוש לשם: כדאי לבדוק במה המוצר שלכם שונה.", en: "Signs of interest in US Google searches (an indirect sign), and many search results for the name: check what sets your product apart." }),
  FEW: Object.freeze({ light: "yellow", he: "מעט תוצאות חיפוש לשם הזה וחיפושי גוגל בארה״ב שקטים סביבו. כמה קונים יש, רואים בבדיקה המלאה.", en: "Few search results for this name and US Google searches are quiet around it. How many buyers there are shows in the full check." }),
  OTHER_KIND: Object.freeze({ light: "yellow", he: "השם הקצר של המוצר משותף לסוגי מוצר אחרים בחנות, ולכן ספירת התוצאות נשארת מחוץ לתשובה. הבדיקה המלאה מראה את ההזמנות ואת המחיר של המוצר עצמו.", en: "The item's short name is shared with other kinds of product in the store, so the results count stays out of the answer. The full check shows the item's own orders and price." }),
  MEASURING: Object.freeze({ light: "grey", he: "הבדיקה עוד נמשכת. נסו שוב בעוד דקה.", en: "The check is still running. Try again in a minute." }),
});
// The colour follows the direction of the item's orders, the one reading that can say go or stop (14.12, an outside
// audit: a green light stood beside "the demand weakens", and one more search result changed the colour). Green =
// orders measured and rising this week; red = falling; yellow = everything measured with the direction unread, a
// small or unmeasured demand, or only an indirect search sign. The results count changes the sentence, never the colour.
export const LIGHT_NAMES = Object.freeze({ green: ["ההזמנות עולות", "Orders are rising"], yellow: ["כדאי לעקוב", "Worth watching"], red: ["הביקוש נחלש", "Demand weakens"], grey: ["בבדיקה", "Checking"] });
// The radar's own direction lines (oneAnswer.js directionLight): +10% a week rising, -5% falling.
export const WEEK_LINES = Object.freeze({ rising: 10, falling: -5 });

/**
 * The light for a reading, or for a bare level (a level the table lacks reads as measuring). `weekPct` is the item's
 * weekly order pace when the radar follows it; without it the light is never green or red.
 */
export const lightOf = (reading, { weekPct = null } = {}) => {
  const level = typeof reading === "string" ? reading : reading?.level;
  const demand = typeof reading === "string" ? null : reading?.demand;
  let key = level;
  if (level === "KNOWN" && demand === "BUYERS") key = "KNOWN_BUYERS";
  if (level === "EARLY" && demand && demand !== "BUYERS") key = "QUIET";
  const measured = Object.prototype.hasOwnProperty.call(LIGHTS, key) && key !== "MEASURING";
  const week = typeof weekPct === "number" && Number.isFinite(weekPct) ? weekPct : null;
  if (measured && week !== null && week <= WEEK_LINES.falling) key = "FALLING";
  else if (measured && week !== null && week >= WEEK_LINES.rising && (demand === "BUYERS" || key === "EARLY" || key === "KNOWN_BUYERS")) key = "RISING";
  return LIGHTS[Object.prototype.hasOwnProperty.call(LIGHTS, key) ? key : "MEASURING"];
};

/** "Try a live example": a real listing on the site's own shelf, checked live like any other link. */
export const EXAMPLE_LINK = "https://www.aliexpress.com/item/1005007382224504.html";

/**
 * The quick-tap samples under the check (the owner, 30.11: "three small real product pictures; a tap runs the
 * live check"): real listings on the site's own shelf, each with a picture the site ships itself (the seller's
 * own photo or video frame; never a picture made by us), checked live like any pasted link.
 */
export const SAMPLES = Object.freeze([
  Object.freeze({ item: "1005012172715734", from: "p-live-01", img: "/samples/look-p-live-01.jpg", he: "טבעת", en: "Ring" }),
  Object.freeze({ item: "1005009615326128", from: "p-live-04", img: "/samples/look-p-live-04.jpg", he: "שרשרת יד", en: "Hand chain" }),
  Object.freeze({ item: "1005003988491408", from: "p-live-02", img: "/samples/look-p-live-02.jpg", he: "צמיד טניס", en: "Tennis bracelet" }),
]);
export const sampleLink = (item) => `https://www.aliexpress.com/item/${item}.html`;

/** The one next step after a reading: the full check of the same item on the magic button. */
export const nextStepUrl = (id) => (/^\d{6,20}$/.test(String(id || "")) ? `/magic?u=${encodeURIComponent(`https://www.aliexpress.com/item/${id}.html`)}` : "/magic");

/** The gold envelope's line for the home page, from the pulse's `gold` field (never a product, never a signal). */
export function goldLine(g, dmy = (d) => d) {
  if (!g || typeof g !== "object") return null;
  const area = typeof g.area === "string" && g.area ? g.area : null;
  if (g.state === "open") return { state: "open", he: `מעטפת הזהב של ${dmy(g.d)} פתוחה לבלעדיות · נפתחת לציבור ב־${dmy(g.opens)}`, en: `The gold envelope of ${g.d} is open for exclusivity · it opens to everyone on ${g.opens}`, area };
  if (g.state === "exclusive") return { state: "exclusive", he: `מעטפת הזהב של ${dmy(g.d)} ננעלה בלעדית עד ${dmy(g.until)} · נפתחת לציבור ב־${dmy(g.opens)}`, en: `The gold envelope of ${g.d} is held exclusively until ${g.until} · it opens to everyone on ${g.opens}`, area };
  if (g.state === "opened") return { state: "opened", he: `מעטפת הזהב של ${dmy(g.d)} נפתחה ב־${dmy(g.opens)}, והציון שלה בספר ההוכחות`, en: `The gold envelope of ${g.d} opened on ${g.opens}; its grade is in the proof book`, area };
  if (g.state === "quiet") return { state: "quiet", he: "היום עוד שקט · מעטפת הזהב הבאה נחתמת כשכל הסימנים מסכימים", en: "A quiet day · the next gold envelope is sealed when every signal agrees", area: null };
  if (g.state === "no_lock") return { state: "no_lock", he: "בוקר NO-LOCK: הקלט היה חלקי, ומעטפת הזהב הבאה נחתמת בבוקר שלם", en: "A NO-LOCK morning: the input was partial; the next gold envelope is sealed on a complete morning", area: null };
  return null;
}

export function readingSummary(reading, en, byName = false) {
  const parts = [];
  const phrase = reading.phrase;
  if (phrase && (!en || !/[א-ת]/.test(phrase))) parts.push(phrase);
  if (Number.isFinite(reading.listings)) {
    const n = new Intl.NumberFormat(en ? "en-US" : "he-IL").format(reading.listings);
    parts.push(en ? n + (byName ? " AliExpress listings for this name" : " similar AliExpress listings")
      : n + (byName ? " מודעות באליאקספרס לשם הזה" : " מודעות דומות באליאקספרס"));
  }
  const time = Date.parse(reading.measuredAt);
  if (Number.isFinite(time) && time <= Date.now()) {
    parts.push((en ? "Measured " : "נמדד ב־") + new Date(time).toISOString().slice(0,16).replace("T"," ") + " UTC");
  } else parts.push(en ? "Measurement time unavailable" : "מועד המדידה חסר");
  return parts.join(" · ");
}

function englishListing(item, reading) {
  const label = [item.title, reading.phrase].find(t => t && /[a-z]/i.test(t) && !/[א-ת]/.test(t));
  return [label, `AliExpress item ${item.id}`].filter(Boolean).join(" · ");
}

const el = (tag, attrs = {}, ...kids) => {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
  for (const k of kids) n.append(k);
  return n;
};
const getJson = async (url) => {
  const r = await fetch(url, { headers: { accept: "application/json" }, credentials: "same-origin", cache: "no-store" });
  try { return await r.json(); } catch { return null; }
};

/** The trust line from the public board (the same rule as src/lib/v2Home.js trustLine; a test keeps them equal). */
export function trustItems(board, now = Date.now()) {
  const iso = /^\d{4}-\d{2}-\d{2}$/;
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jerusalem" }).format(new Date(now));
  const ago = (d) => Math.floor((Date.parse(`${today}T00:00:00Z`) - Date.parse(`${d}T00:00:00Z`)) / 86_400_000);
  const items = [];
  const a = Array.isArray(board?.anchors?.list) ? board.anchors.list.find((x) => iso.test(String(x?.d)) && Number(x?.height) > 0) : null;
  if (a && ago(a.d) <= 4) items.push({ id: "bitcoin", he: "מאומת יומית בביטקוין", en: "Verified daily in Bitcoin" });
  const kept = Number(board?.receipt?.sources?.aliexpress?.kept);
  const d = String(board?.receipt?.finished || board?.at || "").slice(0, 10);
  if (Number.isFinite(kept) && kept >= 1000 && iso.test(d) && ago(d) <= 3) {
    const n = new Intl.NumberFormat("en-US").format(Math.floor(kept / 1000) * 1000);
    items.push({ id: "tracked", he: `\u2066${n}+\u2069 קריאות מוצרים בסריקה האחרונה`, en: `${n}+ product readings in the latest scan` });
  }
  if (!items.length) items.push({ id: "live", he: "בדיקה חיה, תוך שניות", en: "A live check, in seconds" });
  return items;
}

/** Mounts the check on every [data-trap-check] box of the page (English on an lang="en" page, else Hebrew). */
export function mountTrapCheck(doc = document) {
  const en = doc.documentElement.lang === "en";
  const T = (he, eng) => (en ? eng : he);
  function nextAction(url, reading, item = "") {
    if (!en) return el("a", { class: "next", href: url }, "לבדיקה המלאה");
    const tip = reading.demand === "BUYERS"
      ? "Compare the same variant and delivery cost before deciding how much to spend."
      : "Check recent orders for the exact item before buying stock.";
    return el("div", {},
      el("p", { class: "light-meta" }, tip),
      el("a", { class: "next", href: item ? `/deal-check?lang=en&item=${item}` : "/deal-check?lang=en" }, "Calculate break-even with your costs"),
      el("p", { class: "light-meta" }, item ? "Use your own sale price and costs. Order history is available only for published picks." : "The calculator opens a separate example. Enter your own figures."),
      el("a", { href: url, hreflang: "he" }, "Full check in Hebrew"));
  }
  // A page that imports only the helpers (the account page) asks nothing.
  if (!doc.querySelector("[data-trap-check], [data-trust]")) return;
  let gold = null;
  getJson("/api/v2/pulse").then((p) => { gold = goldLine(p?.gold); }).catch(() => {});
  getJson("/radar/board.json").then((b) => {
    for (const t of doc.querySelectorAll("[data-trust-text]")) t.textContent = trustItems(b).map((x) => en && x.id === "bitcoin" ? "Forecast records timestamped on Bitcoin" : T(x.he, x.en)).join(" · ");
  }).catch(() => {});
  for (const box of doc.querySelectorAll("[data-trap-check]")) {
    const form = box.querySelector("form");
    const input = box.querySelector("input");
    const out = box.querySelector("[data-trap-out]");
    const btn = box.querySelector("button[type=submit]");
    let revision = 0;
    const prefill = new URLSearchParams(doc.location?.search).get("item");
    if (en && /^\d{6,20}$/.test(prefill || "")) input.value = sampleLink(prefill);
    input.addEventListener("input", () => {
      revision++;
      out.replaceChildren();
      btn.disabled = false;
      btn.textContent = T("בדיקה", "Check");
      for (const b of box.querySelectorAll("[data-sample]")) b.setAttribute("aria-pressed", "false");
    });
    const next = () => {
      const links = el("p", { class: "trap-links" });
      if (gold) links.append(`${T(gold.he, gold.en)} · `);
      if (gold?.state === "open") links.append(el("a", { href: "/v2-account#gold" }, T("לפתוח את מעטפת הזהב", "Open the gold envelope")), " · ");
      links.append(el("a", { href: TELEGRAM, rel: "noopener" }, T("עדכוני הבוקר בטלגרם", "Morning updates on Telegram")));
      return links;
    };
    const run = async (value) => {
      const request = ++revision;
      const show = (...kids) => { if (request === revision) out.replaceChildren(...kids); };
      out.replaceChildren();
      btn.disabled = false;
      btn.textContent = T("בדיקה", "Check");
      let ask = inputOf(value);
      if (ask.kind !== "link" && ask.kind !== "words" && ask.kind !== "short_link") { const s = stopOf(null, ask); show(el("p", {}, T(s.he, s.en))); return; }
      btn.disabled = true;
      btn.textContent = T("בודקת…", "Checking…");
      try {
        // A short link: the server reads only its redirect's address, then the check runs on what it names.
        if (ask.kind === "short_link") {
          const after = askAfterLink(await getJson(ask.url));
          if (!after) { const s = stopOf(null, ask); show(el("p", {}, T(s.he, s.en))); return; }
          ask = after;
        }
        // A name is measured by itself first (its own phrase: sellers and buzz); the store's search is the fallback.
        const byName = nameUrl(ask) ? await getJson(nameUrl(ask)) : null;
        if (byName?.ok && byName.hype) {
          const r = readingOf(byName);
          const light = lightOf(r);
          const meta = readingSummary(r, en, true);
          show(el("div", { class: `light is-${light.light}` },
            el("span", { class: "verdict" }, el("span", { class: "dot", "aria-hidden": "true" }), T(LIGHT_NAMES[light.light][0], LIGHT_NAMES[light.light][1])),
            ...(ask.named ? [el("p", { class: "light-meta" }, T(`השם מהקישור${ask.from ? ` (${ask.from})` : ""}: ${ask.named}`, `The name in the link${ask.from ? ` (${ask.from})` : ""}: ${ask.named}`))] : []),
            el("p", { class: "light-line" }, T(light.he, light.en)),
            el("p", { class: "light-meta" }, meta),
            nextAction(nameStepUrl(ask), r)),
          next());
          return;
        }
        const first = await getJson(ask.url);
        const m = measuredOf(first, ask);
        if (!m) { const s = stopOf(first, ask); show(el("p", {}, T(s.he, s.en)), next()); return; }
        const id = m.id;
        const details = await getJson(hypeUrl(id));
        if (!details?.ok || !details.hype) {
          const message = stopOf(details, ask);
          show(el("p", {}, T(message.he, message.en)));
          return;
        }
        const r = readingOf(details);
        // A reading of another product than the one typed gets no light: the visitor reads what was found instead.
        if (m.sure === false || matchOf(r, ask) === false) { const s = otherProductLine(en ? { title: englishListing(m, r) } : m, r); show(el("p", {}, T(s.he, s.en)), next()); return; }
        const light = lightOf(r);
        const meta = readingSummary(en ? { ...r, phrase: null } : r, en);
        show(el("div", { class: `light is-${light.light}` },
          el("span", { class: "verdict" }, el("span", { class: "dot", "aria-hidden": "true" }), T(LIGHT_NAMES[light.light][0], LIGHT_NAMES[light.light][1])),
          ...(en ? [el("p", { class: "light-meta" }, englishListing(m, r))]
            : m.title ? [el("p", { class: "light-meta" }, `המוצר שנמדד: ${m.title}`)] : []),
          ...(ask.named ? [el("p", { class: "light-meta" }, T(`השם מהקישור${ask.from ? ` (${ask.from})` : ""}: ${ask.named}`, `The name in the link${ask.from ? ` (${ask.from})` : ""}: ${ask.named}`))] : []),
          el("p", { class: "light-line" }, T(light.he, light.en)),
          el("p", { class: "light-meta" }, meta),
          nextAction(nextStepUrl(id), r, id)),
        next());
      } catch { const s = stopOf(null, ask); show(el("p", {}, T(s.he, s.en))); }
      finally { if (request === revision) { btn.disabled = false; btn.textContent = T("בדיקה", "Check"); } }
    };
    form?.addEventListener("submit", (e) => { e.preventDefault(); run(input.value); });
    box.querySelector("[data-paste]")?.addEventListener("click", async () => {
      try { const t = await navigator.clipboard.readText(); if (t) { input.value = t.slice(0, 600); run(t); return; } } catch { /* the visitor pastes herself */ }
      input.focus();
    });
    box.querySelector("[data-example]")?.addEventListener("click", () => { input.value = EXAMPLE_LINK; run(EXAMPLE_LINK); });
    for (const b of box.querySelectorAll("[data-sample]")) {
      b.addEventListener("click", () => {
        const s = SAMPLES.find((x) => x.item === b.getAttribute("data-sample"));
        if (!s) return;
        for (const o of box.querySelectorAll("[data-sample]")) o.setAttribute("aria-pressed", String(o === b));
        input.value = sampleLink(s.item);
        run(input.value);
      });
    }
  }
}

if (typeof document !== "undefined") {
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", () => mountTrapCheck());
  else mountTrapCheck();
}
