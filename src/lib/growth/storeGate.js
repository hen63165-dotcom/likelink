// 🚪 The store's gate (the owner, 1.12: "check again and again, 100%, that the radar's rules hold — never a product
// the market is saturated with, in any form; only hot trends, only hot hits on the site"). One gate for every product
// LikeLink adds or posts outside the radar's own sealed discoveries: the trend shelf and the owner's channel.
//
// It applies the radar's own rules, exactly as the radar applies them, and adds no threshold of its own:
//   • hot now — the item's 30-day orders rose ≥ +10% a week against a reading 3–14 days older, with ≥ 300 orders
//     (radarOpportunity.js itemMomentum, HOT); one reading is UNVERIFIED, never hot;
//   • a rise beyond counting noise — p ≤ 0.05 against a flat week (freshRisers.js growthEvidence, as the channel
//     engine asks it);
//   • not saturated — under 5,000 orders in 30 days (saturation.js isMass), and the store's listings for the item's
//     own most specific name ≤ 2,000 with no tiktok / viral / trending / amazon in Google's US suggestions
//     (freshRisers.js unknownCheck); a check that could not be read is never open;
//   • never a brand, a character, an unlisted kind or a copy claim (deals.js; the owner's rule of 27.11: the look,
//     never the name, the logo or "1:1").
//
// One gap the audit of 1.12 found, closed here: a listing named by its maker's brand and model ("Magcubic HY300 Pro",
// "QCY Crossky C50i") has the model as its most specific name, and few sellers write a model, so a projector sold by
// thousands read as 17 similar listings and was posted on 26.11. A brand or model code in the title is refused
// before the market is read (`brand_or_model`), the same way a famous brand is.
import { hasBrandName, isNotListedKind } from "./deals.js";
import { isMass, SATURATION } from "./saturation.js";
import { distinctPhrase, growthEvidence, phraseCounts, unknownCheck } from "./freshRisers.js";
import { HOT, itemMomentum } from "./radarOpportunity.js";

export const STORE_GATE = Object.freeze({
  noiseP: 0.05, // channelEngine.js ENGINE.noiseP
  minOrders: HOT.minOrders,
  risingWeek: HOT.risingWeek,
  massOrders: SATURATION.massOrders,
  maxSimilar: SATURATION.maxSimilar,
});

// A copy claim, in English or Hebrew ("1:1", "replica", "original", "אחד לאחד"): a counterfeit, never listed.
export const COPY_CLAIM = /(?<![\p{L}\d])(1\s*:\s*1|replica|copy|dupe|original|authentic|designer|luxury\s*brand|top\s*quality\s*brand|aaa|super\s*copy|mirror\s*quality|אחד\s*לאחד|רפליקה|העתק|מקורי)(?![\p{L}\d])/iu;

// Makers' own brands that AliExpress listings carry in the title (electronics, watches, cameras). They are real brands,
// not imitations, but a post never names a brand, and their model is the only "most specific name" the market check
// would read. Lower case; Latin and the Hebrew spellings the store's translation used.
const MAKER_BRANDS = /(?<![\p{L}\d])(magcubic|qcy|crossky|baseus|ugreen|anker|soundcore|haylou|soundpeats|edifier|hoco|remax|joyroom|orico|vention|essager|toocki|blitzwolf|colmi|kospet|zeblaze|kieslect|mibro|imilab|lige|curren|naviforce|poedagar|skmei|olevs|pagani\s*design|cadisen|benyar|megir|transpeed|wanbo|hongtop|dreame|roborock|ecovacs|ulanzi|neewer|godox|boya|insta360|dji|hollyland|jisulife|tinsol|thinkplus|awei|tronsmart|bluedio|havit|onikuma|aula|redragon|royal\s*kludge|epomaker|ajazz|machenike|fifine|maono|lenovo|מגקוביק|תינסול|לנובו)(?![\p{L}\d])/iu;

// A model code: letters then digits ("HY300", "LP40", "AX210"), two letters or more with two digits or more, or three
// digits or more. Material, safety and socket codes every seller writes are never a model.
const CODE = /(?<![\p{L}\d.])([A-Za-z]{1,4})(\d{2,5})([A-Za-z]{0,3})(?![\p{L}\d])/gu;
const NOT_A_MODEL = /^(dc\d+v?|ac\d+v?|kn\d{2}|ffp\d|eu\d{2}|us\d{1,2}|uk\d{1,2}|uv\d+|ip\d{2}|ipx\d+|s9\d\d|cr\d{4}|lr\d{2}|ag\d{1,2}|sr\d{3}|pd\d{2}w?|qc\d+|gu\d{2}|mr\d{2}|rj\d{2}|sus\d{3}|aisi\d{3}|iso\d+|smd\d+|ws\d{4}|rgb\d+|usb\d+|hdmi\d+|ddr\d+|pm\d+|n\d{2}|m\d{2}|g\d{2}|e\d{2}|h\d{2}|t\d{2}|a\d{2}|cm\d*|mm\d*|ml\d*|kg\d*|pcs\d*|w\d{2,4}|v\d{2})$/i;

/** The maker's brand word in a title (lower case), or null. */
export function makerBrand(title = "") {
  const m = String(title || "").match(MAKER_BRANDS);
  return m ? m[1].toLowerCase().replace(/\s+/g, " ") : null;
}

/** The first model code in a title ("HY300"), or null. */
export function modelCode(title = "") {
  for (const m of String(title || "").matchAll(CODE)) {
    const [whole, letters, digits] = m;
    if (NOT_A_MODEL.test(whole)) continue;
    if ((letters.length >= 2 && digits.length >= 2) || digits.length >= 3) return whole;
  }
  return null;
}

// A seller's own label is no name for a kind of product (the audit of 1.12: "EILIECK 316L … heart pendant" read as
// "eilieck thin", 5 listings; "IYEAL Children's …" as "iyeal children's", 225; "Lnngy Certified …" as "lnngy
// certified", 315 — each a saturated kind measured by its seller's label). Before the market read, a word written in
// capitals (four letters or more) and a title's first word that no other title in the pool uses are taken out.
const LEAD = /^\s*(?:\d+\s*(?:pcs|pc|pieces|piece|set|sets|pairs?)?\s*[,:-]?\s*)?([A-Za-z][A-Za-z'’]+)/i;
const latinWords = (t) => String(t || "").toLowerCase().match(/[a-z][a-z'’]+/g) || [];

/** Pure: how many pool titles use each Latin word (each title counted once). */
export function wordCounts(titles = []) {
  const df = new Map();
  for (const t of Array.isArray(titles) ? titles : []) for (const w of new Set(latinWords(t))) df.set(w, (df.get(w) || 0) + 1);
  return df;
}

/** A store title without its seller's label (capitals, or a first word no other title uses). */
export function withoutSellerLabel(title = "", words = new Map()) {
  let t = String(title || "").replace(/(?<![\p{L}\d])[A-Z]{4,}(?![\p{L}\d])/gu, " ");
  const lead = LEAD.exec(t)?.[1];
  if (lead && lead.length >= 4 && /^[A-Z]/.test(lead) && (words.get(lead.toLowerCase()) || 0) < 2) t = t.replace(lead, " ");
  return t.replace(/\s+/g, " ").trim();
}

/** Pure: the pool's word and phrase counts, seller labels taken out first (for `marketPhrase`). */
export function marketPool(titles = []) {
  const words = wordCounts(titles);
  return { words, df: phraseCounts((Array.isArray(titles) ? titles : []).map((t) => withoutSellerLabel(t, words))) };
}

/** The name the market is read by: the radar's most specific phrase (freshRisers.js distinctPhrase) of the title
 * without its seller's label, against a pool of titles. Null when no product phrase is left (then unread, never open). */
export function marketPhrase(title = "", pool = marketPool([])) {
  return distinctPhrase(withoutSellerLabel(title, pool.words), pool.df);
}

/** Why a title can never be listed or posted, or null: brand, maker's brand or model, unlisted kind, copy claim. */
// Licensed characters by their Hebrew names, and by the store's own word-for-word machine translations of them
// (6.12: the channel posted a "Chainsaw Man" figure titled "דמות 'שרשרת איש' – מלאך ושטן, דגם PVC": the English name is
// in deals.js, its Hebrew translation was in no list). Collectible PVC figures are character merchandise almost always,
// so a figure word beside PVC, "collectible" or anime/manga words refuses the title too.
export const CHARACTER_HE = /(שרשרת\s*איש|איש\s*(ה)?מסור|צ'?יינסו|נארוטו|נרוטו|וואן\s*פיס|חתיכה\s*אחת|דרגון\s*בול|כדור\s*(ה)?דרקון|גוקו|לופי|קוטל(י)?\s*(ה)?שדים|מתקפ(ה|ת)\s*(על\s*)?(ה)?טיטאנ(ים|ים)?|ג'וג'וטסו|ג'וג'וצו|גוג'ו|דמון\s*סלייר|האנטר\s*x|ספיי\s*x|ג'נשין|זלדה|סופר\s*מריו|מריו\s*ולואיג'י|סוניק|מיינקראפט|קירבי|טוטורו|ג'יבלי|סיילור\s*מון|אוונגליון|באטמן|סופרמן|ספיידר\s*מן|איירון\s*מן|הענק\s*הירוק|אוונג'רס|מארוול|הארי\s*פוטר|הוגוורטס|מלחמת\s*הכוכבים|יודה|מנדלוריאן|מיניונ(ים|ז)|בובספוג|ספוג\s*בוב|סנופי|גארפילד|פו\s*הדב|צעצוע\s*של\s*סיפור|באז\s*שנות\s*אור|לילו\s*וסטיץ'|סטיץ'|אלזה|מיקי|מיני\s*מאוס|בלואי|קוקומלון|משחק(י)?\s*(ה)?דיונון|ריזה|אטלייה\s*ריזה|פוקימון|פיקאצ'ו|לבובו|פופ\s*מארט|סנריו|הלו\s*קיטי|קורומי|מיי\s*מלודי|סינמורול|פומפומפורין|צ'יקאווה)/;
const FIGURE = /(דמות|פסלון|פסלונים|פיגור(ה|ות)?|figure|figurine|nendoroid|נדורואיד)/i;
const FIGURE_MARK = /(\bpvc\b|אספנות|אספנים|collect|anime|אנימה|מנגה|manga|\bgk\b|action\s*figure)/i;
export function characterRefusal(title = "") {
  const t = String(title || "");
  if (CHARACTER_HE.test(t)) return "licensed_character";
  if (FIGURE.test(t) && FIGURE_MARK.test(t)) return "licensed_character";
  return null;
}

// Brand and trademark names the frozen list in deals.js (pinned until 29.12) does not hold. 7.12: the channel's first
// candidate was "a custom Spotify music player keychain" and an "ipad pro" glass kit; a name here refuses an item the
// same way the frozen list does. Whole words only, so a plain word ("vans" for vans, "coach" for a bus) is never one.
export const MORE_BRANDS = /(?<![\p{L}\d])(spotify|ipad|imac|ipod|apple\s*watch|iwatch|airtags?|magsafe|tesla|bmw|mercedes(?:-?benz)?|porsche|ferrari|lamborghini|maserati|bugatti|coca-?\s*cola|pepsi|netflix|red\s*bull|harley(?:-?davidson)?|air\s*jordan|yeezy|moncler|canada\s*goose|valentino|givenchy|dolce\s*(?:&|and)?\s*gabbana|armani|hugo\s*boss|montblanc|mont\s*blanc|kate\s*spade|marc\s*jacobs|vivienne\s*westwood|golden\s*goose|timberland|dr\.?\s*martens|alexander\s*mcqueen|goyard|bape|chrome\s*hearts|carhartt|patagonia|salomon|swatch|tag\s*heuer|cartier|polo\s*ralph|ספוטיפיי|אייפד|אפל\s*ווטש|טסלה|מרצדס|פורשה|פרארי|למבורגיני|קוקה\s*קולה|פפסי|נטפליקס|רד\s*בול|ג'ורדן|מונקלר|ולנטינו|ארמני|מונבלאן|טימברלנד|ד"ר\s*מרטינס|דוקטור\s*מרטינס)(?![\p{L}\d])/iu;

export function identityRefusal(title = "") {
  const t = String(title || "");
  if (!t.trim()) return "no_title";
  if (hasBrandName(t) || MORE_BRANDS.test(t)) return "brand_name";
  if (characterRefusal(t)) return "licensed_character";
  if (makerBrand(t) || modelCode(t)) return "brand_or_model";
  if (isNotListedKind(t)) return "unlisted_kind";
  if (COPY_CLAIM.test(t)) return "copy_claim";
  return null;
}

/** The item's momentum by the radar's rule, and whether its rise beats counting noise. */
export function riseOf(series = [], { rules = STORE_GATE } = {}) {
  const m = itemMomentum(series);
  if (m.state !== "HOT" || !(m.weekPct >= rules.risingWeek) || !(m.orders >= rules.minOrders)) return { ok: false, momentum: m, reason: m.state === "UNVERIFIED" ? "measured_once" : m.state === "COOLING" ? "cooling" : "not_rising" };
  const ev = growthEvidence({ ordersBefore: m.ordersBefore, orders: m.orders, from: m.from, to: m.to }, { nullWeekPct: 0 });
  if (!ev) return { ok: false, momentum: m, reason: "growth_unmeasured" };
  if (!(ev.p <= rules.noiseP)) return { ok: false, momentum: m, reason: "growth_within_noise", p: ev.p };
  return { ok: true, momentum: m, p: ev.p };
}

/** The market check's verdict for one item: OPEN only when read and under both lines. */
export function marketVerdict({ orders = null, phrase = null, similar = null, suggestions = null } = {}) {
  if (isMass(orders)) return { state: "SATURATED", reason: "saturated_mass", orders: Number(orders) };
  const c = unknownCheck({ phrase, similar, suggestions });
  if (c.reason === "SATURATED") return { state: "SATURATED", reason: "saturated_sellers", phrase: c.phrase, similar: c.similar };
  if (c.reason === "BUZZ") return { state: "BUZZ", reason: "already_buzzing", phrase: c.phrase, similar: c.similar, buzz: c.buzz };
  if (c.reason === "UNKNOWN") return { state: "OPEN", reason: null, phrase: c.phrase, similar: c.similar };
  return { state: "UNMEASURED", reason: "market_unread", phrase: c.phrase, similar: c.similar };
}

/**
 * Everything but the market read, in the order the gate asks it (cheapest first): identity, mass, hot now, noise.
 * Returns { ok, reason, momentum }. Only an `ok` item is worth the two market reads.
 */
export function beforeMarket({ title = "", orders = null, series = [] } = {}, { rules = STORE_GATE } = {}) {
  const id = identityRefusal(title);
  if (id) return { ok: false, reason: id };
  if (isMass(orders)) return { ok: false, reason: "saturated_mass" };
  const r = riseOf(series, { rules });
  return r.ok ? { ok: true, reason: null, momentum: r.momentum, p: r.p } : { ok: false, reason: r.reason, momentum: r.momentum };
}

/**
 * The kind's own market, by the call gate's rule (callGate.js: a kind is saturated when its matching listings counted
 * today are over SATURATION.maxSimilar; unread is never open). On the shelf the kind is the look, read by its own
 * search words. The audit of 1.12 showed why both are needed: the item's most specific phrase can be an incidental
 * pair ("cold snowy" for a faux-fur bucket hat, 340 listings) while the look itself counts 2,313.
 */
export function kindVerdict(kindListings, { rules = STORE_GATE } = {}) {
  if (kindListings === undefined) return null; // no kind given: the item's own read decides
  if (!Number.isFinite(kindListings)) return { state: "UNMEASURED", reason: "kind_unread" };
  if (kindListings > rules.maxSimilar) return { state: "SATURATED", reason: "kind_saturated", similar: kindListings };
  return null;
}

/** The whole gate: `beforeMarket`, the kind's market, then the item's market. `ok` only for a hot, open, nameless item. */
export function storeVerdict(item = {}, market = {}, { rules = STORE_GATE } = {}) {
  const pre = beforeMarket(item, { rules });
  if (!pre.ok) return pre;
  const kind = kindVerdict(item.kindListings, { rules });
  if (kind) return { ok: false, reason: kind.reason, momentum: pre.momentum, market: kind };
  const mv = marketVerdict({ orders: item.orders, ...market });
  return mv.state === "OPEN" ? { ok: true, reason: null, momentum: pre.momentum, p: pre.p, market: mv } : { ok: false, reason: mv.reason, momentum: pre.momentum, market: mv };
}

/** Counts of refusals by reason (the run's report), never a title. */
export function tally(verdicts = []) {
  const out = {};
  for (const v of verdicts) { const k = v?.ok ? "passed" : v?.reason || "unknown"; out[k] = (out[k] || 0) + 1; }
  return out;
}
