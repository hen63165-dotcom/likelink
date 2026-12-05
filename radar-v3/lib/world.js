// 🌍 The whole world, not one marketplace (the owner, 5.12: "I asked that it be worldwide and not only
// AliExpress"). Until gate 5 "not known yet" was one store's answer and Google's suggestions from the US.
// From gate 5 nothing is written down as a pick before the world was read for its name:
//   • Google's and YouTube's public suggestions from every country of the main radar's world gap
//     (its own countries and its own rule, read only: src/lib/growth/worldGap.js), asked by the hunter
//     itself after both radars finished;
//   • in those same completions, the world's stores by their names (Amazon, Temu, Shein, eBay, Etsy,
//     Walmart, Rakuten, Mercari, Coupang, Daiso, Mercado Libre, Shopee, Lazada, Flipkart, Allegro…) and
//     the words of someone looking to buy it ("where to buy", "kaufen", "どこで売ってる", "파는곳"): when a
//     country's search box completes the name with one of them, people there already look for it in a
//     store, whatever one marketplace's own search says;
//   • a story from another country also by its own name in its own language from its own country (the
//     place a thing is born may know it; that is the first sign, never the world);
//   • 🛒 the shopping box (5.12): the same public host's completions of Google's own shopping search
//     (`ds=sh`), from the thirteen countries the main radar reads every morning. It is what shoppers
//     type when they already look for the thing in a store, and it names the stores that stock it
//     ("… target", "… nearby"). It can only hold a pick back, never make one; a shopping box that did
//     not answer changes nothing (the search box and YouTube still decide whether the world was read).
// Pure: no network here. A reading that could not be made is "unread", never "quiet".
import { GAP, GAP_CORE, GAP_COUNTRIES, suggestFacts, worldGapOf } from "../../src/lib/growth/worldGap.js";

export const WORLD = Object.freeze({
  perRun: 16, // names read a run (each: every country, Google and YouTube)
  budgetMs: 300_000,
  concurrency: 4,
  pauseMs: 300,
  keepDays: 21,
  freshDays: 1, // a reading older than this is made again before a pick is written
  maxFailures: 25, // unusable answers in a row that stop the reading for the day
});

/** The countries asked (the main radar's world gap without Israel: a new thing has no Hebrew words yet). */
export const WORLD_IDS = Object.freeze(GAP_COUNTRIES.filter((c) => c.id !== "il").map((c) => c.id));

/** The world's stores, by the names people type beside a product. Only names that are no ordinary word. */
export const STORES = Object.freeze([
  ["amazon", /amazon|アマゾン|아마존|亚马逊|亞馬遜/i],
  ["temu", /\btemu\b|테무/i],
  ["shein", /\bshein\b|쉬인/i],
  ["aliexpress", /ali\s?express|알리익스프레스|アリエク|速卖通/i],
  ["alibaba", /\balibaba\b|1688|阿里巴巴/i],
  ["ebay", /\bebay\b/i],
  ["etsy", /\betsy\b/i],
  ["walmart", /\bwalmart\b/i],
  ["tiktok shop", /tik\s?tok\s?shop/i],
  ["rakuten", /\brakuten\b|楽天/i],
  ["mercari", /\bmercari\b|メルカリ/i],
  ["coupang", /\bcoupang\b|쿠팡/i],
  ["daiso", /\bdaiso\b|ダイソー|다이소|大創/i],
  ["100-yen shops", /セリア|キャンドゥ|スリーコインズ|3coins|100均|百均/i],
  ["mercado libre", /mercado\s?li[bv]re/i],
  ["shopee", /\bshopee\b/i],
  ["lazada", /\blazada\b/i],
  ["flipkart", /\bflipkart\b|\bmeesho\b/i],
  ["allegro", /\ballegro\b/i],
  ["taobao", /\btaobao\b|淘宝|淘寶/i],
  ["costco", /\bcostco\b|코스트코|コストコ/i],
  ["kmart", /\bkmart\b/i],
  ["five below", /five below|dollar tree|poundland/i],
  ["argos", /\bargos\b|\bkaufland\b|\bcdiscount\b/i],
].map(Object.freeze));
/** Someone looking to buy it. */
export const BUYING = /\b(?:near me|where to buy|where can i buy|buy online|for sale|price|kaufen|acheter|comprar|comprare|kopen|köpa|kupi[ćt]|satın al|onde comprar|d[oó]nde comprar|où acheter)\b|買う|買える|購入|通販|販売|売ってる|売り場|どこで|値段|구매|파는\s?곳|판매|가격|哪裡買|哪里买|購買/i;

/**
 * 🛒 The shopping box: the countries it is asked from (the main radar's own thirteen), and from how many
 * countries completing the name there shoppers already look for it (the world gap's own "spreading" line).
 */
export const SHOP = Object.freeze({ ids: Object.freeze(GAP_CORE.map((c) => c.id)), spreadFrom: GAP.spreadFrom });
/** A store whose name is an ordinary word in the search box and a store in the shopping box. */
const SHOP_STORES = Object.freeze([["target", /\btarget\b/i]].map(Object.freeze));
/** The shopping box's own way of saying a shop near the shopper stocks it. */
const SHOP_BUYING = /\b(?:nearby|in store|in stores|in stock)\b/i;

const norm = (s) => String(s || "").toLowerCase().normalize("NFKC").replace(/\s+/g, " ").trim();
const wordsOf = (s) => norm(s).split(/[^\p{L}\p{N}]+/u).filter(Boolean);

/**
 * What one country's completions say about buying the thing: the stores named beside it and whether a
 * buying word stands beside it. Only a completion that holds every word of the name counts (the box
 * also offers other things). null when the answer is not a valid list.
 */
export function marketFacts(phrase, suggestions, { moreStores = [], moreBuying = null } = {}) {
  if (!Array.isArray(suggestions)) return null;
  const q = wordsOf(phrase);
  if (!q.length) return null;
  const stores = new Set();
  let buy = false;
  const compact = norm(phrase).replace(/\s+/g, "");
  for (const s of suggestions) {
    const t = norm(s);
    const tw = new Set(wordsOf(t));
    // Latin names word by word; a name without spaces between its words (Japanese, Chinese) as one run.
    const holds = q.every((w) => tw.has(w)) || (compact.length >= 2 && t.replace(/\s+/g, "").includes(compact));
    if (!holds) continue;
    let rest = t;
    for (const w of q) rest = rest.replace(w, " ");
    rest = rest.replace(compact, " ");
    for (const [id, re] of STORES) if (re.test(rest)) stores.add(id);
    for (const [id, re] of moreStores) if (re.test(rest)) stores.add(id);
    if (BUYING.test(rest) || (moreBuying && moreBuying.test(rest))) buy = true;
  }
  return { stores: [...stores].sort(), buy };
}

/** The same, for one country's shopping box: there "target" is the store and "nearby" a shop that stocks it. */
export const shopFacts = (phrase, suggestions) => marketFacts(phrase, suggestions, { moreStores: SHOP_STORES, moreBuying: SHOP_BUYING });

/**
 * One name's reading of the world from the answers of every country.
 * `answers`: [{ id, yt, suggestions }] (suggestions: a list, or null when the country did not answer);
 *   an answer of the shopping box is { id, sh: true, suggestions } and is kept apart (`shop`): it never
 *   counts toward whether the world was read, and can only hold a name back.
 * `origin`: { id, phrase, suggestions, yt } — the story's own name from its own country, when it has one.
 */
export function worldReading({ phrase, answers = [], origin = null, d = null } = {}, { rules = GAP } = {}) {
  const counts = {};
  const yt = {};
  const echo = [];
  const stores = {};
  const buy = [];
  let asked = 0;
  let answered = 0;
  const shop = { asked: 0, answered: 0, where: [], stores: {}, buy: [] };
  for (const a of Array.isArray(answers) ? answers : []) {
    if (!a || !WORLD_IDS.includes(a.id)) continue;
    if (a.sh) {
      if (!SHOP.ids.includes(a.id)) continue;
      shop.asked++;
      const f = suggestFacts(phrase, a.suggestions);
      if (!f) continue;
      shop.answered++;
      if (f.n >= rules.faint && !shop.where.includes(a.id)) shop.where.push(a.id);
      const sm = shopFacts(phrase, a.suggestions);
      for (const s of sm?.stores || []) (shop.stores[s] ||= []).includes(a.id) || shop.stores[s].push(a.id);
      if (sm?.buy && !shop.buy.includes(a.id)) shop.buy.push(a.id);
      continue;
    }
    asked++;
    const facts = suggestFacts(phrase, a.suggestions);
    if (!facts) continue;
    answered++;
    const side = a.yt ? yt : counts;
    side[a.id] = Math.max(side[a.id] ?? 0, facts.n);
    if (facts.echo && !echo.includes(a.id)) echo.push(a.id);
    const m = marketFacts(phrase, a.suggestions);
    for (const s of m?.stores || []) (stores[s] ||= []).includes(a.id) || stores[s].push(a.id);
    if (m?.buy && !buy.includes(a.id)) buy.push(a.id);
  }
  // The place it was born, by its own name: a searched origin is one country more that searches it.
  let born = null;
  if (origin?.id && WORLD_IDS.includes(origin.id) && origin.phrase) {
    const lists = [origin.suggestions, origin.yt].filter(Array.isArray);
    if (lists.length) {
      const n = Math.max(...lists.map((l) => suggestFacts(origin.phrase, l)?.n ?? 0));
      const m = lists.map((l) => marketFacts(origin.phrase, l)).filter(Boolean);
      born = { id: origin.id, n, stores: [...new Set(m.flatMap((x) => x.stores))].sort(), buy: m.some((x) => x.buy) };
      if (n >= rules.faint) counts[origin.id] = Math.max(counts[origin.id] ?? 0, n);
    }
  }
  const g = worldGapOf({ counts, yt, echo, d }, { rules });
  for (const k of Object.keys(stores)) stores[k].sort();
  for (const k of Object.keys(shop.stores)) shop.stores[k].sort();
  shop.where.sort();
  shop.buy.sort();
  return { ...g, phrase: norm(phrase), asked, answered, stores, buy: buy.sort(), ...(shop.asked ? { shop } : {}), ...(born ? { origin: born } : {}) };
}

/**
 * Why a name is not "before the world" today, or null when it is: the world was read, at most two
 * countries search it, no country's box names a store or a buying word beside it, and the shopping box
 * names no store beside it and completes it in fewer than three countries.
 * (The place it was born naming its own stores is where it is sold first, never the world.)
 */
export function worldVerdict(w) {
  if (!w || w.state === "UNMEASURED" || !w.state) return "WORLD_UNREAD";
  if (Object.keys(w.stores || {}).length || (w.buy || []).length) return "SOLD_IN_WORLD";
  if (Object.keys(w.shop?.stores || {}).length || (w.shop?.buy || []).length) return "SOLD_IN_WORLD";
  if (w.state === "KNOWN") return "KNOWN_WORLD";
  if (w.state === "SPREADING") return "SPREADING_WORLD";
  if ((w.shop?.where || []).length >= SHOP.spreadFrom) return "SPREADING_WORLD";
  return null;
}

/** What the reading says with the shopping box left out (to count what the shopping box alone held back). */
export const worldVerdictBare = (w) => worldVerdict(w ? { ...w, shop: null } : w);

/** A reading as it is kept and shown: numbers and country ids only, never a completion's text. */
export function cleanWorld(w) {
  if (!w || typeof w !== "object") return null;
  return {
    d: w.d || null, phrase: String(w.phrase || "").slice(0, 80), state: w.state, measured: w.measured, searched: w.searched, where: (w.where || []).slice(0, 60),
    echo: (w.echo || []).slice(0, 60), stores: Object.fromEntries(Object.entries(w.stores || {}).slice(0, 30).map(([k, v]) => [k, v.slice(0, 60)])), buy: (w.buy || []).slice(0, 60),
    asked: w.asked, answered: w.answered, confidence: w.confidence, ...(w.yt ? { yt: w.yt } : {}), ...(w.origin ? { origin: w.origin } : {}),
    ...(w.shop ? { shop: { asked: w.shop.asked, answered: w.shop.answered, where: (w.shop.where || []).slice(0, 20), stores: Object.fromEntries(Object.entries(w.shop.stores || {}).slice(0, 30).map(([k, v]) => [k, v.slice(0, 20)])), buy: (w.shop.buy || []).slice(0, 20) } } : {}),
    why: worldVerdict(w),
  };
}

/** The line a pick carries on its sheet about the world it was written in. */
export const worldTag = (w) => (w ? `world=${w.state}/${w.searched}of${w.measured}` : "world=unread");

/** The language and country a story's own name is asked in (its door's country). */
export const ORIGINS = Object.freeze({ JP: { id: "jp", hl: "ja" }, KR: { id: "kr", hl: "ko" }, CN: { id: "tw", hl: "zh-TW" }, TW: { id: "tw", hl: "zh-TW" }, DE: { id: "de", hl: "de" }, FR: { id: "fr", hl: "fr" }, IT: { id: "it", hl: "it" }, ES: { id: "es", hl: "es" } });
