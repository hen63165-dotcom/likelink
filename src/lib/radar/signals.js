// 📊 The radar page for sellers, brands and importers (the owner, 2.12: "a professional SaaS page:
// every card clickable, one language per page, no tag that is not a product, no duplicates, the source
// named exactly, the Bitcoin lock as one clickable badge"). A display layer only: it reads the board the
// run already sealed (radarBoard.js sanitizeBoard) and never changes a number, a rule or a seal — the
// frozen engine (FREEZE.md, until 29.12) is imported read only.
//
// What it decides, and only for the screen:
//   · the name a kind is shown under, in the page's language (`NAMES` for the kinds the radar found by
//     itself, whose sealed name is the sellers' English words; `HE_FIX`/`EN_FIX` for a few store phrases);
//   · which kinds wait off the list because their sealed name is not a product (`NOT_A_PRODUCT`) or has no
//     clear name yet — they stay in the sealed book and the record, and the page counts them;
//   · which kinds are one product under two sealed names (`SAME_AS`), shown once with both measured;
//   · the order, the filters and the drawer's facts, every one of them read from the board.
import { keptOut } from "../growth/callGate.js";
import { printableName } from "../growth/storeGate.js";

/** The shop area of a kind, in both languages. */
export const KIND_LABELS = Object.freeze({
  kids: { he: "ילדים", en: "Kids" },
  kitchen: { he: "מטבח", en: "Kitchen" },
  home: { he: "בית", en: "Home" },
  hair: { he: "שיער", en: "Hair" },
  makeup: { he: "איפור וטיפוח", en: "Beauty" },
  bracelets: { he: "צמידים", en: "Bracelets" },
  rings: { he: "טבעות", en: "Rings" },
  earrings: { he: "עגילים", en: "Earrings" },
  necklaces: { he: "שרשראות", en: "Necklaces" },
  bags: { he: "תיקים", en: "Bags" },
  gadgets: { he: "גאדג׳טים", en: "Gadgets" },
  car: { he: "לרכב", en: "Car" },
  pets: { he: "חיות מחמד", en: "Pets" },
  fitness: { he: "כושר", en: "Fitness" },
  clothing: { he: "בגדים", en: "Clothing" },
  watches: { he: "שעונים", en: "Watches" },
  style: { he: "אופנה", en: "Fashion" },
});

/**
 * The kinds the radar found by itself carry the sellers' English words as their sealed name. Each one
 * that names a product gets a clear name in both languages here; a new one waits off the list until it
 * is named (never a machine translation guessed on the page).
 */
export const NAMES = Object.freeze({
  "auto-wireless-charging": { he: "מטענים אלחוטיים", en: "Wireless chargers", kind: "gadgets" },
  "auto-key-ring": { he: "מחזיקי מפתחות", en: "Key rings" },
  "auto-shopping-bag": { he: "תיקי קניות", en: "Shopping bags" },
  "auto-rope-chain": { he: "צמידי שרשרת חבל", en: "Rope chain bracelets" },
  "auto-stud-earrings": { he: "עגילים צמודים", en: "Stud earrings" },
  "auto-sports-bra": { he: "חזיות ספורט", en: "Sports bras" },
  "auto-bluetooth-earphones": { he: "אוזניות בלוטות׳", en: "Bluetooth earphones" },
  "auto-acetate-hair": { he: "אביזרי שיער מאצטט", en: "Acetate hair accessories" },
  "auto-hair-bands": { he: "גומיות לשיער", en: "Hair ties" },
  "auto-storage-box": { he: "קופסאות אחסון", en: "Storage boxes" },
  "auto-storage-rack": { he: "מתלי אחסון", en: "Storage racks" },
  "auto-angel-wings": { he: "תליוני כנפי מלאך", en: "Angel wing pendants" },
  "auto-chain-necklace": { he: "שרשראות חוליות", en: "Chain necklaces" },
  "auto-snake-chain": { he: "שרשראות נחש", en: "Snake chain necklaces" },
  "auto-watch-band": { he: "רצועות לשעון", en: "Watch straps" },
  "auto-watch-strap": { he: "רצועות לשעון", en: "Watch straps" },
  "auto-cubic-zircon": { he: "טבעות זירקון", en: "Cubic zirconia rings" },
  "auto-cubic-zirconia": { he: "טבעות זירקון", en: "Cubic zirconia rings" },
});

/** Sealed names that describe a price, a style or a material rather than a product: kept off the list. */
export const NOT_A_PRODUCT = Object.freeze(new Set([
  "auto-budget-friendly",
  "auto-everyday-essentials",
  "auto-beauty-skincare",
  "auto-self-adhesive",
  "auto-hip-hop",
  "auto-headwear-hair",
]));

/** One product sealed under two names: shown once, both measurements kept in the drawer. */
export const SAME_AS = Object.freeze({
  "auto-watch-band": "watch-straps",
  "auto-watch-strap": "watch-straps",
  "auto-cubic-zircon": "zircon-rings",
  "auto-cubic-zirconia": "zircon-rings",
});

/** A few Hebrew names said as what the product IS (the owner's rule of 16.11). */
export const HE_FIX = Object.freeze({
  "ear-cuff": "עגיל קאף נצמד",
  "heatless-curls": "רולים רכים לתלתלים",
  "pilates-grip-socks": "גרבי פילאטיס עם אחיזה",
});

/** Store search phrases written as a product name in English. */
export const EN_FIX = Object.freeze({
  "ear-cuff": "Clip-on ear cuff",
  "oil-sprayer": "Kitchen oil sprayer",
  "mini-projector": "Portable mini projector",
  "nylon-crossbody-bag": "Small nylon crossbody bag",
  "bow-fur-boots": "Fur-lined mini snow boots with bows",
  "platform-suede-slippers": "Fur-lined platform suede slippers",
  "parachute-pants": "Wide-leg parachute pants",
  "wide-pleated-trousers": "High-waist pleated wide trousers",
  "wide-yoga-pants": "High-waist wide yoga pants",
  "fitted-long-sleeve-top": "Fitted long-sleeve crew top",
  "knit-hoodie-wide-pants-set": "Knit zip hoodie and wide pants set",
  "coconut-oil-squishy": "Clear mochi squishy",
  "fruit-squishy": "Slow-rising fruit squishy",
  "pudding-squishy": "Caramel pudding squishy",
  "ice-roller": "Face ice roller",
  "hair-bow": "Ribbon hair bow clip",
  "side-stripe-baggy-jeans": "Baggy side-stripe jeans",
  "structured-top-handle-bag": "Structured top-handle bag",
  "linen-shirt-men": "Men's linen short-sleeve shirt",
  "half-zip-pullover": "Half-zip fleece pullover",
  "smart-glasses": "Camera smart glasses",
  "bag-charm": "Bag charm keychain",
  "busy-board": "Activity busy board",
  "heatless-curls": "Heatless curling rod",
  "pilates-grip-socks": "Pilates grip socks",
  "cheese-squishy": "Cheese cube squishy",
  "butter-squishy": "Butter stick squishy",
  "car-seat-gap-filler": "Car seat gap filler",
  "magnetic-car-mount": "Magnetic car phone mount",
  "clip-earbuds": "Open-ear clip earbuds",
  "photo-keychain": "Digital photo keychain",
  "phone-charm": "Beaded phone charm",
  "kids-print-camera": "Kids instant print camera",
});

const GENDER = /\s+(?:women|womens|woman|men|mens)\b/gi;
const cap = (s) => (s ? s[0].toUpperCase() + s.slice(1) : s);

/** The English name of a kind: a fixed name, else its store phrase without the gender word, capitalised. */
function englishName(c) {
  if (NAMES[c.id]) return NAMES[c.id].en;
  if (EN_FIX[c.id]) return EN_FIX[c.id];
  const en = String(c.en || "").replace(GENDER, "").replace(/\s{2,}/g, " ").trim();
  return en ? cap(en) : null;
}

/** The name a kind is shown under in `lang`, or null while it waits off the list. */
export function displayName(c, lang = "he") {
  if (!c || typeof c !== "object") return null;
  if (NOT_A_PRODUCT.has(c.id)) return null;
  if (c.auto && !NAMES[c.id]) return null; // a new kind waits for its name
  if (lang === "en") return englishName(c);
  if (NAMES[c.id]) return NAMES[c.id].he;
  if (HE_FIX[c.id]) return HE_FIX[c.id];
  const he = String(c.he || "").trim();
  return he && /[֐-׿]/.test(he) ? he : null;
}

/**
 * The board as the page shows it in `lang`: every concept carries its display name in `he` (the field
 * every older panel reads) and `en`, the sealed store words in `storeWords`, and `waits: true` when it is
 * kept off the lists. Numbers, stages, gates and seals are untouched.
 */
export function displayBoard(board, lang = "he") {
  if (!board || !Array.isArray(board.concepts)) return board;
  const concepts = board.concepts.map((c) => {
    const name = displayName(c, lang);
    const en = displayName(c, "en");
    return { ...c, storeWords: c.en, sealedName: c.he, he: name || c.he, en: en || c.en, waits: !name };
  });
  return { ...board, concepts };
}

export const STAGE_LABELS = Object.freeze({
  EMERGING: { he: "מתחיל לצמוח", en: "Emerging", tone: "go" },
  RISING: { he: "בעלייה", en: "Rising", tone: "go" },
  PEAK: { he: "בשיא", en: "At peak", tone: "calm" },
  STEADY: { he: "יציב", en: "Steady", tone: "calm" },
  COOLING: { he: "מתקרר", en: "Cooling", tone: "warn" },
  UNVERIFIED: { he: "בתחילת מדידה", en: "Early readings", tone: "calm" },
});

/** Demand against supply (supplyGap.js states), in business words. */
export const MARKET_LABELS = Object.freeze({
  UNDERSUPPLIED: { he: "הביקוש מקדים את ההיצע", en: "Demand ahead of supply", tone: "go" },
  BALANCED: { he: "ביקוש והיצע מאוזנים", en: "Balanced supply and demand", tone: "calm" },
  OVERSUPPLIED: { he: "ההיצע מקדים את הביקוש", en: "Supply ahead of demand", tone: "warn" },
});

/** The call gate's answer for a kind (callGate.js gateWhy), as a short badge. */
export const GATE_LABELS = Object.freeze({
  ok: { he: "עבר את כל הבדיקות", en: "Passed every check", tone: "go" },
  stage: { he: "נתון שוק", en: "Market data", tone: "calm" },
  world_known: { he: "מוכר כבר בעולם", en: "Known worldwide", tone: "warn" },
  world_spreading: { he: "מתפשט בעולם", en: "Spreading worldwide", tone: "warn" },
  world_unmeasured: { he: "ממתין לקריאת העולם", en: "Awaiting the world reading", tone: "calm" },
  buzz: { he: "אזכור בהצעות חיפוש", en: "Appears in suggestions", tone: "warn" },
  israel_arrived: { he: "סימנים בישראל", en: "Signals in Israel", tone: "warn" },
  fading: { he: "הקצב נחלש", en: "Pace easing", tone: "warn" },
  unmeasured: { he: "ממתין למדידה", en: "Awaiting measurement", tone: "calm" },
  saturated: { he: "שוק רווי", en: "Saturated market", tone: "warn" },
  noise: { he: "בתוך טווח הרעש", en: "Within measurement noise", tone: "calm" },
});

/** Why the gate answered so, one sentence each, saying what IS. */
const GATE_WHY = Object.freeze({
  ok: { he: "עבר את ספי הרדאר לצמיחת הזמנות, לתחרות ולחשיפה בחיפושים.", en: "Order growth, competition and search visibility met the radar’s criteria." },
  stage: { he: "הרדאר חותם קביעה רק על סוג שמתחיל לצמוח או נמצא בעלייה. הסוג הזה מוצג כנתון שוק, עם המדידה המלאה.", en: "The radar seals a call only for a kind that is starting to grow or rising. This kind is shown as market data, with its full measurement." },
  world_known: { he: "החשיפה בחו״ל עברה את הסף לזיהוי מוקדם.", en: "International visibility exceeded the early detection threshold." },
  world_spreading: { he: "הביטוי הופיע בהצעות החיפוש בשלוש מדינות לפחות.", en: "The term appeared in suggestions in at least three countries." },
  world_unmeasured: { he: "חסרים נתונים על הצעות החיפוש בעולם.", en: "International search suggestion data is incomplete." },
  buzz: { he: "ההשלמות של גוגל כבר מצמידות אליו מילים כמו טיקטוק או ויראלי.", en: "Google's suggestions already pair it with words like TikTok or viral." },
  israel_arrived: { he: "הנתונים מישראל אינם עומדים בתנאים לזיהוי מוקדם.", en: "The data from Israel falls outside the early detection criteria." },
  fading: { he: "התאוצה של ההזמנות נחלשת בין חצי המדידות הראשון לשני.", en: "Order acceleration eases between the first and second half of the readings." },
  unmeasured: { he: "חסרים נתונים כדי להשלים את הבדיקה.", en: "More data is needed to complete the check." },
  saturated: { he: "מספר המודעות הדומות עובר את קו הרוויה של הרדאר (2,000).", en: "The number of similar listings is past the radar's saturation line (2,000)." },
  noise: { he: "עדיין קשה להבחין בין צמיחה לתנודה רגילה בהזמנות.", en: "It is too early to tell growth from ordinary fluctuations in orders." },
});

const num = (x) => (typeof x === "number" && Number.isFinite(x) ? x : null);
const count = (x) => Number.isSafeInteger(x) && x >= 0;

// Public supply aggregates only. A current snapshot and a cohort of earlier,
// completed observations have different denominators. Never combine the two.
export function marketSnapshot(board) {
  const { measured, under, over } = board?.supply || {};
  const day = typeof board?.at === "string" ? board.at.slice(0, 10) : "";
  const date = new Date(day + "T00:00:00Z");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || !Number.isFinite(date.getTime()) ||
      date.toISOString().slice(0, 10) !== day || ![measured, under, over].every(count) ||
      !measured || under + over > measured) return null;
  return { day, measured, under, over, rest: measured - under - over };
}

export function listingHistory(record) {
  if (!count(record?.gradeDays) || !record.gradeDays || !(num(record.followPct) > 0)) return null;
  const side = (s) => {
    if (!count(s?.graded) || !s.graded || !count(s.followed) || s.followed > s.graded) return null;
    const rate = Math.round(1000 * s.followed / s.graded) / 10;
    return rate === s.rate ? { graded: s.graded, followed: s.followed, rate } : null;
  };
  const calls = side(record);
  if (!calls || !count(record.calls) || !count(record.pending) ||
      calls.graded + record.pending > record.calls) return null;
  const control = side(record.control);
  return {
    calls, control, days: record.gradeDays, threshold: record.followPct,
    pending: record.pending, unread: record.calls - calls.graded - record.pending,
  };
}

// A suggestion is not a search volume. An absent reading is not zero countries.
export function countryEvidence(r) {
  return count(r.worldSearched) && count(r.worldMeasured) && r.worldMeasured > 0 &&
    r.worldSearched <= r.worldMeasured;
}
const lastDay = (s) => (Array.isArray(s) && s.length ? s[s.length - 1][0] : null);
const firstDay = (s) => (Array.isArray(s) && s.length ? s[0][0] : null);

/** One kind as a signal row (the drawer's whole model), or null. */
function rowOf(c, lang) {
  const name = displayName(c, lang);
  if (!name) return null;
  const s = c.supply || null;
  const kind = c.kind || NAMES[c.id]?.kind || null;
  const kindLabel = KIND_LABELS[kind]?.[lang === "en" ? "en" : "he"] || null;
  const pick = !c.auto && c.pick?.buy && c.pick.image && printableName(c.pick.title) ? c.pick : null;
  return {
    id: c.id,
    ids: [c.id],
    name,
    storeWords: c.storeWords || c.en || "",
    kind,
    kindLabel,
    stage: c.stage,
    supplyState: s?.state || null,
    demandPct: num(s?.demandWeekPct) ?? num(c.accel?.weekPct),
    supplyPct: num(s?.supplyWeekPct) ?? num(c.factory?.weekPct),
    gap: num(s?.gap),
    orders: num(c.today?.orders) ?? num(s?.orders),
    listings: num(c.today?.listings) ?? num(s?.listings),
    perListing: num(s?.perListing),
    price: num(c.today?.price),
    from: firstDay(c.series),
    to: lastDay(c.series) || c.measured || null,
    readings: Array.isArray(c.series) ? c.series.length : 0,
    series: Array.isArray(c.series) ? c.series : [],
    listingsSeries: Array.isArray(c.listings) ? c.listings : [],
    worldSearched: num(c.worldGap?.searched),
    worldMeasured: num(c.worldGap?.measured),
    worldDay: c.worldGap?.d || null,
    israel: c.gap?.state || null,
    gateWhy: c.gateWhy || null,
    passed: c.gateWhy === "ok",
    keptOut: keptOut(c),
    pick,
    also: [],
  };
}

/**
 * The page's list: every kind with a product name in `lang`, one row per product (`SAME_AS` joined, the
 * bigger measurement leads), and how many wait off the list.
 */
export function signalsOf(board, lang = "he") {
  const concepts = Array.isArray(board?.concepts) ? board.concepts : [];
  const groups = new Map();
  let waiting = 0;
  for (const c of concepts) {
    const row = rowOf(c, lang);
    if (!row) { waiting++; continue; }
    const key = SAME_AS[c.id] || c.id;
    const prev = groups.get(key);
    if (!prev) { groups.set(key, row); continue; }
    const [lead, other] = (row.orders ?? -1) > (prev.orders ?? -1) ? [row, prev] : [prev, row];
    lead.ids = [...new Set([...lead.ids, ...other.ids])];
    lead.also = [...lead.also, { id: other.id, storeWords: other.storeWords, orders: other.orders, listings: other.listings, demandPct: other.demandPct, supplyPct: other.supplyPct }, ...other.also];
    groups.set(key, lead);
  }
  const list = [...groups.values()];
  return { list, waiting, merged: concepts.length - waiting - list.length };
}

export const SORTS = Object.freeze(["gap", "growth", "volume"]);
export const MARKETS = Object.freeze(["all", "ahead", "rising", "passed"]);

const desc = (k) => (a, b) => (b[k] ?? -Infinity) - (a[k] ?? -Infinity) || String(a.name).localeCompare(String(b.name));
const searchText = (s) => String(s).toLowerCase().normalize("NFKD")
  .replace(/[\u0591-\u05bd\u05bf\u05c1\u05c2\u05c7'’״׳"]/g, "")
  .replace(/[-־–]/g, " ");

/** The list after the page's filters and order. */
export function filterSignals(list = [], { q = "", kind = "", market = "all", sort = "gap" } = {}) {
  const words = searchText(q || "").split(/\s+/).filter(Boolean);
  const hay = (r) => searchText([r.name, r.storeWords, r.kindLabel, ...(r.also || []).map((a) => a.storeWords)].join(" "));
  const out = list.filter((r) =>
    (!kind || r.kind === kind)
    && (market === "all"
      || (market === "ahead" && r.supplyState === "UNDERSUPPLIED")
      || (market === "rising" && (r.stage === "EMERGING" || r.stage === "RISING"))
      || (market === "passed" && r.passed))
    && (!words.length || matches(hay(r))));
  function matches(text) { return words.every((w) => text.includes(w)); }
  const key = sort === "growth" ? "demandPct" : sort === "volume" ? "orders" : "gap";
  return out.sort(desc(key));
}

/** The kinds' shop areas present in the list, in the page's language, biggest first. */
export function kindsOf(list = []) {
  const n = new Map();
  for (const r of list) if (r.kind && r.kindLabel) n.set(r.kind, (n.get(r.kind) || 0) + 1);
  return [...n.entries()].sort((a, b) => b[1] - a[1]).map(([kind, count]) => ({ kind, count, label: list.find((r) => r.kind === kind).kindLabel }));
}

/** The latest anchored Bitcoin block for a sealed day, or null. */
export function anchorOf(board, day) {
  const a = (board?.anchors?.list || []).find((x) => x?.d === day);
  return a ? { d: a.d, height: a.height, block: a.block, url: `https://mempool.space/block/${a.block}` } : null;
}

/**
 * The seal of a kind's "demand ahead of supply" entry (supplyGap.js supplySealText:
 * `id|day|call|control|listings|due|grade`): the day it was locked, its check day and its Bitcoin block.
 */
export function sealOf(board, ids = []) {
  const text = board?.supply?.seal?.text;
  if (typeof text !== "string" || !ids.length) return null;
  const want = new Set(ids);
  let best = null;
  for (const line of text.split("\n")) {
    const [id, day, role, listings, due, grade] = line.split("|");
    if (!want.has(id)) continue;
    const row = { id, day, role, listings: Number(listings), due, grade: grade === "-" ? null : grade };
    const better = !best || (role === "call" && best.role !== "call") || (role === best.role && day > best.day);
    if (better) best = row;
  }
  if (!best) return null;
  return { ...best, anchor: anchorOf(board, best.day), newest: board?.anchors?.list?.[0]?.d || null };
}

const MONTHS = Object.freeze(["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]);
/** A day as the page's language writes it: 30.11 in Hebrew, Nov 30 in English. */
export function dayLabel(x, lang = "he") {
  if (typeof x !== "string" || !/^\d{4}-\d{2}-\d{2}/.test(x)) return "";
  return lang === "en" ? `${MONTHS[Number(x.slice(5, 7)) - 1]} ${Number(x.slice(8, 10))}` : `${Number(x.slice(8, 10))}.${Number(x.slice(5, 7))}`;
}

/** The badge line for a seal: locked day, check day, block when anchored. */
export function sealLine(seal, lang = "he") {
  if (!seal) return null;
  const d = (x) => dayLabel(x, lang);
  if (lang === "en") {
    return seal.anchor
      ? `Verified on Bitcoin · locked ${d(seal.day)} · public check ${d(seal.due)} · block #${seal.anchor.height.toLocaleString("en-US")}`
      : `Locked ${d(seal.day)} · public check ${d(seal.due)} · Bitcoin timestamp on its way`;
  }
  // "the public check: <day>", true before the day and after it (never "checked" for a day still ahead).
  return seal.anchor
    ? `מאומת בביטקוין · ננעל ${d(seal.day)} · הבדיקה הפומבית ${d(seal.due)} · בלוק ⁦#${seal.anchor.height.toLocaleString("en-US")}⁩`
    : `ננעל ${d(seal.day)} · הבדיקה הפומבית ${d(seal.due)} · חותמת הביטקוין בדרך`;
}

/** A signed weekly percentage, e.g. +38.6%. */
export const pct = (x, lang = "he") => (x === null || x === undefined ? null : `${x > 0 ? "+" : ""}${x.toLocaleString(lang === "en" ? "en-US" : "he-IL")}%`);

/** Demand against supply in one line, in business words (supplyGap.js keeps its sealed wording). */
export function marketLine(s, lang = "he") {
  const m = s && MARKET_LABELS[s.state];
  if (!m) return null;
  const d = pct(s.demandWeekPct, lang);
  const l = pct(s.supplyWeekPct, lang);
  return lang === "en" ? `${m.en} · orders ${d} a week, listings ${l}` : `${m.he} · הזמנות \u2066${d}\u2069 בשבוע, מודעות \u2066${l}\u2069`;
}

/** Why a kind is on the list and what the gate said, in plain sentences built from its own numbers. */
export function whyOf(r, lang = "he") {
  const en = lang === "en";
  const out = [];
  if (num(r.demandPct) !== null && num(r.supplyPct) !== null) {
    const d = pct(r.demandPct, lang);
    const s = pct(r.supplyPct, lang);
    const measured = en ? `Weekly change: orders ${d}, listings ${s}.` : `שינוי שבועי: הזמנות ⁦${d}⁩, מודעות ⁦${s}⁩.`;
    const state = ["UNDERSUPPLIED", "OVERSUPPLIED", "BALANCED"].includes(r.supplyState) ? (r.supplyState === "UNDERSUPPLIED" && r.demandPct > r.supplyPct ? (en ? "Demand is ahead of supply." : "הביקוש מקדים את ההיצע.") : r.supplyState === "OVERSUPPLIED" && r.supplyPct > r.demandPct ? (en ? "Supply is ahead of demand." : "ההיצע מקדים את הביקוש.") : null) : null;
    const gap = Math.round((r.demandPct - r.supplyPct) * 10) / 10;
    if (r.supplyState === "UNDERSUPPLIED" && r.demandPct > 0 && r.supplyPct > 0 &&
        gap > 0 && num(r.gap) === gap) {
      out.push(en
        ? `Orders grow ${d} a week while listings grow ${s}: demand is ahead of supply by ${gap} points.`
        : `ההזמנות עלו ב־⁦${d}⁩ בשבוע ומספר המודעות עלה ב־⁦${s}⁩. הפער הוא ${gap} נקודות אחוז.`);
    } else {
      out.push(state ? measured + " " + state : measured);
    }
  }
  const st = STAGE_LABELS[r.stage];
  if (st) out.push(en ? `Market stage: ${st.en.toLowerCase()}.` : `שלב השוק: ${st.he}.`);
  if (countryEvidence(r)) {
    const day = dayLabel(r.worldDay, lang);
    out.push(en
      ? `Appeared in search suggestions in ${r.worldSearched} of ${r.worldMeasured} countries${day ? " on " + day : ""}.`
      : `הופיע בהצעות חיפוש ב־${r.worldSearched} מתוך ${r.worldMeasured} מדינות${day ? " ב־" + day : ""}.`);
  }
  const g = GATE_WHY[r.gateWhy];
  if (g) out.push(en ? g.en : g.he);
  return out;
}

/** The chart's two lines, each as an index (first reading = 100), on the days both were read. */
export function indexLines(r) {
  const orders = new Map(r.series || []);
  const listings = new Map(r.listingsSeries || []);
  const days = [...orders.keys()].filter((d) => listings.has(d) && orders.get(d) > 0 && listings.get(d) > 0).sort();
  if (days.length < 2) return null;
  const o0 = orders.get(days[0]);
  const l0 = listings.get(days[0]);
  return {
    days,
    orders: days.map((d) => Math.round((orders.get(d) / o0) * 1000) / 10),
    listings: days.map((d) => Math.round((listings.get(d) / l0) * 1000) / 10),
  };
}

/** The hero's numbers: from the list when the kinds are open, from the board's own counts behind the lock. */
export function kpisOf(board, list = null) {
  const open = Array.isArray(list) && list.length > 0;
  const record = board?.record || null;
  const sup = board?.supply?.record || null;
  // Every book of calls the page shows, so the hero's count and first check agree with the envelopes: the
  // trend calls and "room to make it", plus the new products, new kinds and early calls (from their own
  // records when the board is open, from the sealed envelopes behind the lock, never both).
  const sealed = Array.isArray(board?.envelopes) ? board.envelopes.filter((e) => e && typeof e.due === "string") : [];
  let extraCalls = 0;
  let extraGraded = 0;
  const dues = [record?.nextDue, sup?.nextDue];
  for (const book of ["fresh", "kinds", "early"]) {
    const rec = board?.[book]?.record;
    if (rec && typeof rec === "object" && num(rec.calls)) {
      extraCalls += num(rec.calls);
      extraGraded += num(rec.graded) || 0;
      dues.push(rec.nextDue);
    } else {
      const env = sealed.filter((e) => e.book === book);
      extraCalls += env.length;
      dues.push(...env.map((e) => e.due));
    }
  }
  const due = dues.filter((d) => typeof d === "string" && d).sort()[0] || null;
  const anchors = board?.anchors || null;
  return {
    kinds: open ? list.length : num(board?.supply?.measured),
    ahead: open ? list.filter((r) => r.supplyState === "UNDERSUPPLIED").length : num(board?.supply?.under),
    rising: open ? list.filter((r) => r.stage === "EMERGING" || r.stage === "RISING").length : num(board?.callGate?.rising),
    called: num(board?.callGate?.called),
    sealedCalls: (num(record?.calls) || 0) + (num(sup?.calls) || 0) + extraCalls,
    graded: (num(record?.graded) || 0) + (num(sup?.graded) || 0) + extraGraded,
    nextCheck: due,
    lockedDays: num(anchors?.days),
    latest: anchors?.list?.[0] ? { d: anchors.list[0].d, height: anchors.list[0].height, url: `https://mempool.space/block/${anchors.list[0].block}` } : null,
    readingDay: typeof board?.at === "string" ? board.at.slice(0, 10) : null,
  };
}

/** The sources the morning's run really read, as the run receipt counted them (never a source it did not ask). */
export function sourcesOf(board) {
  const st = board?.sourcesToday || {};
  const rc = board?.receipt?.sources || {};
  const countries = new Set([...(rc.youtube?.countries || []), ...(rc.suggest?.countries || []), ...(rc.worldSearch?.countries || [])]);
  return {
    store: st.aliexpress === "OK" ? { asked: num(rc.aliexpress?.asked), answered: num(rc.aliexpress?.answered) } : null,
    searchCountries: st.worldGap === "OK" || st.worldSearch === "OK" || st.suggest === "OK" ? countries.size || null : null,
    customs: ["trade", "tradeUk", "tradeUs"].filter((k) => st[k] === "OK").length || null,
  };
}
