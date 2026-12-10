// 🏹 The hunter (radar-v3, v0). The owner, 3.12.2026: "everything united, now, on tomorrow's
// reading, with nothing that exists touched".
//
// One pass over the readings the radar already keeps (its encrypted state, opened read only on the
// runner), under her four layers:
//   1. where a product is born    — the doors the radar reads: new listings and their stores, the
//                                    stores listing a name nobody has bought yet, first creators
//                                    (haul videos), new shop domains;
//   2. supply velocity            — how many DIFFERENT stores sell the same object this week against
//                                    a week earlier (an object = listings whose titles mean the same);
//   3. the clean gate             — a physical thing with a name, never a brand, a maker's label, a
//                                    model code, a holiday or an unlisted kind;
//   4. two worlds agree           — at least two independent families of signals inside 14 days, the
//                                    object sold by 3–40 stores, still 50–800 orders together, and
//                                    the market read quiet (few listings for its name, no buzz).
// Every morning's picks are a sealed sheet with a control drawn beside them, graded 14 days later by
// one rule written here before the first morning. Nothing here writes to the radar: it only reads.
// Pure and deterministic; the runner (scripts/radar-v3/run.mjs) does the reading and the sealing.
import { groupByMeaning, kindLabel } from "../../src/lib/growth/newKinds.js";
import { growthOverDays, isSeasonal, listingAge } from "../../src/lib/growth/freshRisers.js";
import { keyOf, namesAThing } from "../../src/lib/growth/beforeNoise.js";
import { identityRefusalStrict as identityRefusal } from "../../src/lib/growth/storeGate.js";
import { hasBrandName, isNotListedKind } from "../../src/lib/growth/deals.js";
import { covered, phrasesOf } from "../../src/lib/growth/radarDiscovery.js";

export const HUNTER = Object.freeze({
  v: 0,
  sim: 0.86, // titles this alike are the same object (a kind's 0.8 is wider on purpose)
  band: Object.freeze({ min: 3, max: 40 }), // different stores selling the object
  orders: Object.freeze({ min: 50, max: 800 }), // its 30-day orders together
  weekDays: 7,
  windowDays: 14,
  jump: 2, // the stores at least doubled against a week earlier
  minNewStores: 3, // stores the radar first saw selling it this week
  minChannels: 3, // different channels showing it in haul videos
  minShopDomains: 2, // new domains named after it
  buyersP: 0.01, // the orders' rise beyond counting noise (against a +10% week)
  minFamilies: 2,
  gradeDays: 14,
  hitStores: 25,
  unreadDays: 3,
  show: 12,
  minControls: 3,
  maxControls: 6,
  quietReads: 20, // market reads a morning, picks and controls together
  // The same calendar month in earlier full years against that year's median month (readers of the
  // kind's own Wikipedia article): a kind that comes back every winter or summer is never a find.
  season: Object.freeze({ ratio: 1.3, topMonths: 3, minViews: 300 }),
  // The listing-number clock: AliExpress numbers its listings as they are made, so the oldest
  // well-selling listing of an object dates the object. Used only while the pool's own readings show
  // the numbers rise day by day (`clockSteps`), and only as an estimate.
  clock: Object.freeze({ minDays: 8, minPerDay: 30, steps: 0.8, oldDays: 365, minOrders: 50 }),
  sharedBy: 0.8, // a phrase nearly all of an object's listings share also names it at the other doors
  // Customs (the owner, 3.12: "we read Europe's and America's customs, remember"): the lines the radar
  // already found at least doubled in the EU's, the UK's and the US's own records. A line is a kind of
  // goods, months old, never one product: it is the world outside the marketplace saying "more of this
  // kind is shipped". An object belongs to a line when their words mean alike (the same open model).
  customsSim: 0.5,
  // Read by eye on the real data the night it was connected (3.12): at 0.5 the pairs were a mix of the
  // right kind (wigs with false hair), the wrong one (stockings with leather boots, a dress with
  // shorts), and the truest pair of the night (a kids' learning tablet with "education devices for
  // children") stood under the line at 0.47. So the nearness is measured and shown, and never counts
  // as a family until a way of matching proves itself.
  customsCounts: false,
});
export const FAMILIES = Object.freeze(["factories", "buyers", "creators", "shops"]);
export const REFUSALS = Object.freeze(["unnamed", "not_a_thing", "brand", "for_brand", "unlisted", "seasonal", "weather", "watched", "not_impulse"]);

// 🍬 The impulse gate (the owner, 4.12: the two launches of 3.12, a power bank and a keyboard with a
// screen, "are niche gadgets, not an impulse hit like the squishy… only impulse hits, as I defined
// from the start"). An impulse buy is cheap and needs no thinking: no size to choose, no device it
// must fit, no specification to compare. Three measured conditions, for calls, controls and launches
// alike; a price that was not read never passes:
//   • the price: the median shekel price of its listings is at most 75 (about $20);
//   • never a kind bought by its specification (electronics, computing, phone and car accessories);
//   • never a thing worn by its size or type (a garment, a shoe, a wig), and never a part, a material or a tool.
// The kind is read from the store's own category name (and its parent's) and from the listings' own
// words: the name, or at least half of the titles. GATE counts the gates a pick was written under:
// 1 until 4.12; 2 the impulse gate as first written (one control was written under it, a wig, and an
// eye over what passed showed wigs and hair extensions still inside: they are chosen by length and
// type, never on impulse); 3 from the same morning, with them out. A pick keeps its gate; the record
// counts the current gate, and the earlier picks are graded and counted apart.
// 4 (4.12, the eye): a story's pick needs the picture's word. Its stores, orders and price are those
// of the listings whose photo shows the same object as the story's own picture (radar-v3/lib/eye.js);
// a story with no picture, or a question the store answered with nothing alike, is never a pick.
// 5 (5.12, the world; the owner: "worldwide, not only AliExpress"): nothing is written down before the
// world was read for its name (radar-v3/lib/world.js): Google's and YouTube's suggestions from every
// country of the main radar's world gap, and in them the world's stores by name and the words of
// someone looking to buy it. A name the world already searches, or already looks for in a store, is
// never a pick; a world that could not be read is unread, never quiet. Calls and controls alike.
export const GATE = 5;
export const IMPULSE = Object.freeze({ maxPrice: 75, share: 0.5 });
const KIND_WORDS = Object.freeze({
  tech: /\b(?:power ?banks?|chargers?|charging (?:cable|dock|station)s?|adapters?|adaptors?|usb|type-?c|hdmi|docking|ssd|hdd|hard drives?|memory cards?|routers?|wi-?fi|keyboards?|mouse|monitors?|laptops?|tablets?|computers?|motherboards?|gpu|cpu|projectors?|drones?|printers?|scanners?|smart ?watch(?:es)?|earbuds?|earphones?|headphones?|headsets?|microphones?|amplifiers?|carplay|android auto|dash ?cams?|obd2?|walkie|inverters?|solar panels?|generators?|tv box|gimbals?|\d+ ?mah|\d+ ?(?:gb|tb))\b/i,
  wardrobe: /\b(?:t-?shirts?|shirts?|singlets?|tank tops?|vests?|hoodies?|sweaters?|sweatshirts?|cardigans?|jackets?|coats?|blazers?|suits?|dress(?:es)?|gowns?|skirts?|pants|trousers|jeans|shorts|leggings|bras?|panties|briefs|boxers?|underwear|lingerie|pajamas?|sleepwear|swimsuits?|swimwear|bikinis?|sneakers|shoes|boots|sandals|heels|loafers|plus size|wigs?|hair (?:bundles?|extensions?|weaves?|closures?)|lace front)\b/i,
  parts: /\b(?:fabrics?|yarn|zippers?|rivets?|screws?|bolts?|bearings?|gaskets?|valves?|pumps?|motors?|nozzles?|replacement|spare parts?|repair (?:kit|tool)s?|drills?|saws?|wrench(?:es)?|pliers|screwdrivers?|soldering|multimeters?|welding|grinders?|sanders?|faucets?|pipe fittings?|hoses?)\b/i,
});
const KIND_CATEGORIES = Object.freeze({
  tech: /\b(?:electronics?|computers?|phones?|telecommunications|electronic components|security & protection)\b/i,
  wardrobe: /\b(?:clothing|apparel|underwear|sleepwear|shoes|outerwear|suits|dresses|wigs?|hair extensions?)\b/i,
  parts: /\b(?:tools?|home improvement|hardware|automobiles?|motorcycles?|industrial|machinery|business & industrial|furniture)\b/i,
});
// The board's own areas (TREND_CATEGORIES and the fashion and wave areas) that are one of those kinds.
const KIND_AREAS = Object.freeze({ tech: ["tech", "smartwatch", "earbuds"], wardrobe: ["men", "clothing", "mentanks", "shoes"], parts: ["car"] });
const medianOf = (xs) => { const v = xs.map(Number).filter((x) => Number.isFinite(x) && x > 0).sort((a, b) => a - b); return v.length ? v[Math.floor((v.length - 1) / 2)] : null; };

/**
 * Why a thing is not an impulse buy, or null: "unpriced" (no price was read), "price", or the kind it
 * is bought as ("tech", "wardrobe", "parts"). `categoryNames` are the store's own names for its
 * category and that category's parent; `area` is the board's own area key when it has one.
 */
export function impulseRefusal({ name = "", titles = [], price = null, categoryNames = [], area = "" } = {}, { rules = IMPULSE } = {}) {
  for (const kind of ["tech", "wardrobe", "parts"]) {
    const words = KIND_WORDS[kind];
    if (KIND_AREAS[kind].includes(String(area))) return kind;
    if (categoryNames.some((c) => KIND_CATEGORIES[kind].test(String(c || "")))) return kind;
    if (words.test(String(name || "")) || (titles.length > 0 && titles.filter((t) => words.test(String(t || ""))).length >= titles.length * rules.share)) return kind;
  }
  if (!(Number.isFinite(price) && price > 0)) return "unpriced";
  return price > rules.maxPrice ? "price" : null;
}
/** The store's own names for a pool category ("world-<id>") and its parent, from its category tree. */
export function categoryNamesOf(category, tree = []) {
  const id = /^world-(\d+)$/.exec(String(category || ""))?.[1];
  if (!id) return [];
  const byId = new Map((Array.isArray(tree) ? tree : []).map((c) => [String(c.id), c]));
  const c = byId.get(id);
  return c ? [c.name, c.parent ? byId.get(String(c.parent))?.name : null].filter(Boolean) : [];
}
// A signal from outside the marketplace. Sellers and buyers are two sides of one market (more sellers
// bring more orders), so by the owner's rule ("two worlds") a call needs at least one of these.
export const OUTSIDE = Object.freeze(["creators", "shops", "customs"]);

// The second real run (3.12) drew a hobby drill and a table-tennis rubber sold under their makers'
// names and models ("DSPIAE AT-MHD", "YINHE SATURN S1"): no list knows every maker. A maker's label or
// a model is written in capitals inside an ordinary title, so a capitals token most of an object's
// listings carry refuses it. A heuristic, not a dictionary: common shouted words are left out.
const CAPS_STOP = new Set("NEW HOT SALE FREE BEST GIFT GIFTS SETS PACK PIECE PIECES WITH FROM THIS THAT DIY LED USB RGB LCD OLED AMOLED WIFI WI-FI GPS NFC HDMI UHD FHD PVC ABS EVA TPU TWS ANC IPX CARPLAY ANDROID BLUETOOTH TYPE-C USB-C MINI PLUS ULTRA XXXL XXL SIZE COLOR STYLE WOMEN WOMENS MENS KIDS BABY FASHION ORIGINAL QUALITY HIGH HOME AUTO SMART PORTABLE WIRELESS UPGRADED UPGRADE ARRIVAL ARRIVALS SELLING YEAR SPRING".split(" "));
const CAPS = /(?<![A-Za-z0-9])[A-Z][A-Z0-9]*(?:-[A-Z0-9]+)*(?![A-Za-z0-9])/g;
export function makerMarks(titles = []) {
  const count = new Map();
  for (const t of titles) {
    const words = String(t || "").split(/\s+/).filter(Boolean);
    const caps = new Set((String(t || "").match(CAPS) || []).filter((x) => x.length >= 4 && (x.match(/[A-Z]/g) || []).length >= 2 && !CAPS_STOP.has(x)));
    if (!caps.size || caps.size * 5 > words.length * 2) continue; // a title shouted in capitals says nothing
    for (const c of caps) count.set(c, (count.get(c) || 0) + 1);
  }
  return count;
}
// An accessory made for one brand's product lives and dies with that brand: never the hunter's find.
const FOR_BRAND = /\bfor\s+(?:the\s+)?(?:new\s+)?(?:tesla|bmw|audi|mercedes|benz|toyota|honda|ford|volkswagen|vw|hyundai|kia|nissan|mazda|byd|volvo|jeep|porsche|lexus|subaru|chevrolet|peugeot|renault|skoda|iphone|ipad|samsung|galaxy|xiaomi|redmi|huawei|macbook|apple|airpods|ps5|playstation|xbox|nintendo|switch|dji|gopro)\b/i;
export const isForBrand = (title = "") => FOR_BRAND.test(String(title || ""));

// Winter and summer come back every year (the owner's rule: "a product that jumps every winter or
// every summer is refused on the spot"). Words only; the year-ago reading is `seasonOf`.
// (4.12, gate 4: "plush" alone was in this list as a winter fabric, so every plush toy and plush keychain,
// one of the impulse kinds everyone knows, was refused as a winter thing. From gate 4 it is winter only
// with what it lines or covers: plush slippers, a plush blanket, plush-lined boots.)
const WEATHER = /\b(winter|autumn|fall season|thermal|fleece|heated|heating|heater|snow|ski|skiing|scarf|scarves|gloves?|mittens?|beanie|earmuffs?|wool|woolen|plush (?:lined|lining|slippers?|pajamas?|pyjamas?|blankets?|coats?|jackets?|hoodies?|robes?|socks?|gloves?|boots?|leggings|pants|bedding|throws?)|warm|warmer|warmth|down jacket|puffer|parka|hot water bottle|hand warmer|electric blanket|summer|beach|swim|swimwear|swimsuit|bikini|cooling|neck fan|sunscreen|sun hat|sandals?|flip flops?|ice cream|pool float|inflatable pool)\b/i;
export const isWeatherSeasonal = (title = "") => WEATHER.test(String(title || ""));

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const addDays = (d, n) => new Date(Date.parse(`${d}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
const gap = (a, b) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000);
const seriesOf = (s) => (Array.isArray(s) ? s : []).filter((r) => Array.isArray(r) && DAY.test(String(r[0])) && Number.isFinite(Number(r[1]))).map((r) => [String(r[0]), Number(r[1])]).sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));

/** FNV-1a, for an order nobody chooses (the controls). */
export function fnv(text = "") {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return h >>> 0;
}

const dot = (a, b) => { let s = 0; for (let i = 0; i < a.length; i++) s += a[i] * b[i]; return s; };
const unit = (v) => { const n = Math.sqrt(dot(v, v)) || 1; return Array.from(v, (x) => x / n); };

/**
 * The object's own name: among the two-word phrases at least half its listings share, first those
 * nearly all of them share (four in five: a phrase of some listings only is their quirk), then the
 * one the fewest of the pool's titles hold (the most specific), then the one that comes first in
 * the titles. Else the phrase most of them share.
 */
export function nameOf(titles = [], df = new Map()) {
  const count = new Map();
  const place = new Map();
  for (const t of titles) [...new Set(phrasesOf(t))].forEach((p, i) => { count.set(p, (count.get(p) || 0) + 1); place.set(p, (place.get(p) || 0) + i); });
  const need = Math.max(2, Math.ceil(titles.length / 2));
  const shared = [...count.entries()].filter(([, n]) => n >= need);
  if (!shared.length) return titles.length >= 2 ? kindLabel(titles) : null;
  const most = (n) => (n * 5 >= titles.length * 4 ? 0 : 1);
  const at = (p) => place.get(p) / count.get(p);
  shared.sort((a, b) => most(a[1]) - most(b[1]) || (df.get(a[0]) ?? 1e9) - (df.get(b[0]) ?? 1e9) || b[1] - a[1] || at(a[0]) - at(b[0]) || (a[0] < b[0] ? -1 : 1));
  return shared[0][0];
}

/**
 * Every name the object answers to at the other doors: its own key, and each two-word phrase nearly
 * all of its listings share that names a thing (the first run, 3.12: no object met a second door,
 * because creators and shops may call it by another pair of its words).
 */
export function keysOf(titles = [], key = null, { rules = HUNTER } = {}) {
  const count = new Map();
  for (const t of titles) for (const p of new Set(phrasesOf(t))) count.set(p, (count.get(p) || 0) + 1);
  const out = new Set(key ? [key] : []);
  for (const [p, n] of count) {
    if (titles.length < 2 || n < Math.max(2, Math.ceil(titles.length * rules.sharedBy))) continue;
    const k = keyOf(p);
    if (k && namesAThing(k)) out.add(k);
  }
  return [...out].sort();
}

/** Why an object never becomes a candidate, or null. */
export function refusalOf({ name, key, titles = [], price = null, categoryNames = [], area = "" } = {}, { concepts = [], impulse = true } = {}) {
  if (!name || !key) return "unnamed";
  if (!namesAThing(key)) return "not_a_thing";
  const id = identityRefusal(name);
  // The first real run (3.12) let through a drill sold by its maker's name and model and watches
  // titled "AAA original brand": the name's two words were clean, the listings' titles were not.
  // So every title is read: a brand name in any of them, or a maker's label, a model code or a copy
  // claim in at least half of them, refuses the object.
  const marked = titles.filter((t) => { const r = identityRefusal(t); return r === "brand_or_model" || r === "copy_claim"; }).length;
  if (id === "brand_name" || id === "licensed_character" || id === "brand_or_model" || id === "copy_claim" || titles.some((t) => hasBrandName(t)) || (titles.length > 0 && marked * 2 >= titles.length)) return "brand";
  if (titles.length >= 2 && [...makerMarks(titles).values()].some((n) => n * 2 >= titles.length)) return "brand";
  if (titles.length > 0 && titles.filter((t) => isForBrand(t)).length * 2 >= titles.length) return "for_brand";
  if (id === "unlisted_kind" || titles.some((t) => isNotListedKind(t))) return "unlisted";
  if (isSeasonal(name) || titles.filter((t) => isSeasonal(t)).length * 2 >= titles.length) return "seasonal";
  if (isWeatherSeasonal(name) || (titles.length > 0 && titles.filter((t) => isWeatherSeasonal(t)).length * 2 >= titles.length)) return "weather";
  if (covered(name, concepts)) return "watched";
  if (impulse && impulseRefusal({ name, titles, price, categoryNames, area })) return "not_impulse";
  return null;
}

/**
 * Every object in the pool: listings whose titles mean the same, with the stores selling it.
 * A store is "before" when it sold the object a week ago or at its area's first reading (its age is
 * then unknown), "fresh" when the radar first saw it selling the object this week.
 */
export function objectsOf(pool = {}, items = {}, vectors = {}, today, { rules = HUNTER, concepts = [], df = null, tree = [] } = {}) {
  const all = Object.values(pool || {}).filter((e) => e?.id && e.title);
  const start = {};
  for (const e of all) if (DAY.test(String(e.first || "")) && (!start[e.category] || e.first < start[e.category])) start[e.category] = e.first;
  const counts = df instanceof Map ? df : (() => { const m = new Map(); for (const e of all) for (const p of new Set(phrasesOf(e.title))) m.set(p, (m.get(p) || 0) + 1); return m; })();
  const rows = all.filter((e) => Array.isArray(vectors?.[e.id]) && vectors[e.id].length).sort((a, b) => (Number(b.orders) || 0) - (Number(a.orders) || 0) || (a.id < b.id ? -1 : 1));
  const groups = groupByMeaning(rows.map((e) => vectors[e.id]), { sim: rules.sim });
  const weekAgo = addDays(today, -rules.weekDays);
  const windowAgo = addDays(today, -rules.windowDays);
  const out = [];
  for (const g of groups) {
    const members = g.map((i) => rows[i]);
    const shops = new Map();
    for (const m of members) {
      if (!m.shop) continue;
      const seed = !DAY.test(String(m.first || "")) || m.first === start[m.category];
      const was = shops.get(m.shop);
      shops.set(m.shop, { first: was && was.first < m.first ? was.first : m.first, seed: Boolean(was?.seed) || seed });
    }
    const per = [...shops.values()];
    const stores = per.length;
    const before = per.filter((s) => s.seed || s.first <= weekAgo).length;
    const in14 = per.filter((s) => !s.seed && s.first > windowAgo).length;
    let orders = 0;
    let was = 0;
    let now = 0;
    const spans = [];
    for (const m of members) {
      const s = seriesOf(items?.[m.id]);
      const last = s.length ? s[s.length - 1] : null;
      const cur = last ? last[1] : Number(m.orders);
      if (Number.isFinite(cur)) orders += cur;
      if (!last) continue;
      const older = s.filter((r) => { const d = gap(r[0], last[0]); return d >= 3 && d <= 14; }).sort((a, b) => Math.abs(gap(a[0], last[0]) - 7) - Math.abs(gap(b[0], last[0]) - 7))[0];
      if (older) { was += older[1]; now += last[1]; spans.push(gap(older[0], last[0])); }
    }
    const days = spans.length ? spans.reduce((s, d) => s + d, 0) / spans.length : 0;
    const ev = was > 0 && now > 0 && days > 0 ? growthOverDays({ before: was, after: now, days }) : null;
    const titles = members.map((m) => m.title);
    const name = nameOf(titles, counts);
    const key = name ? keyOf(name) : null;
    const sum = new Array(vectors[members[0].id].length).fill(0);
    for (const m of members) { const v = unit(vectors[m.id]); for (let k = 0; k < sum.length; k++) sum[k] += v[k]; }
    const cats = new Map();
    for (const m of members) cats.set(m.category, (cats.get(m.category) || 0) + 1);
    const category = [...cats.entries()].sort((a, b) => b[1] - a[1] || (String(a[0]) < String(b[0]) ? -1 : 1))[0]?.[0] ?? "";
    const price = medianOf(members.map((m) => m.price));
    const categoryNames = categoryNamesOf(category, tree);
    const notImpulse = impulseRefusal({ name, titles, price, categoryNames, area: category });
    out.push({
      key,
      keys: keysOf(titles, key, { rules }),
      name,
      n: members.length,
      members: members.map((m) => m.id).sort(),
      stores,
      before,
      fresh: stores - before,
      in14,
      jumped: stores - before >= rules.minNewStores && stores >= rules.jump * Math.max(1, before),
      orders,
      grew: ev ? { was, now, days: Math.round(days * 10) / 10, p: ev.p, lowWeekPct: ev.lowWeekPct } : null,
      category,
      categoryNames,
      price,
      notImpulse,
      first: members.map((m) => m.first).filter((d) => DAY.test(String(d || ""))).sort()[0] || null,
      refusal: refusalOf({ name, key, titles, price, categoryNames, area: category }, { concepts }),
      samples: [...members].sort((a, b) => (Number(b.orders) || 0) - (Number(a.orders) || 0) || (a.id < b.id ? -1 : 1)).slice(0, 3).map((m) => ({ id: m.id, title: m.title, image: m.image, orders: Number(m.orders) || 0, price: m.price ?? null })),
      centre: unit(sum),
    });
  }
  return out;
}

/** The other doors, by object key: what the radar already read, inside the window. */
export function indexSignals({ noise = {}, prelaunch = {}, hauls = {}, shopWords = {} } = {}, today, { rules = HUNTER } = {}) {
  const since = addDays(today, -rules.windowDays);
  const inWindow = (d) => DAY.test(String(d || "")) && d > since && d <= today;
  const pre = new Map();
  for (const [ph, per] of Object.entries(prelaunch?.ps || {})) {
    const k = keyOf(ph);
    if (!k) continue;
    const set = pre.get(k) || new Set();
    for (const [shop, d] of Object.entries(per || {})) if (inWindow(d)) set.add(shop);
    if (set.size) pre.set(k, set);
  }
  const creators = new Map();
  for (const [ph, days] of Object.entries(hauls || {})) {
    const k = keyOf(ph);
    if (!k || !days || typeof days !== "object") continue;
    const set = creators.get(k) || new Set();
    for (const [d, list] of Object.entries(days)) if (inWindow(d)) for (const c of Array.isArray(list) ? list : []) set.add(c);
    if (set.size) creators.set(k, set);
  }
  const shops = new Map();
  for (const [w, per] of Object.entries(shopWords?.w || {})) {
    if (!String(w).includes(" ")) continue;
    const k = keyOf(w);
    if (!k) continue;
    let n = 0;
    for (const [d, c] of Object.entries(per || {})) if (inWindow(d)) n += Number(c) || 0;
    if (n) shops.set(k, (shops.get(k) || 0) + n);
  }
  const doors = new Map();
  for (const [k, per] of Object.entries(noise?.sig || {})) {
    const live = {};
    for (const [door, v] of Object.entries(per || {})) if (inWindow(v?.last)) live[door] = Number(v.n) || 1;
    if (Object.keys(live).length) doors.set(k, live);
  }
  return { pre, creators, shops, doors };
}

/** The customs lines that at least doubled, from the radar's three records (its own rule decided them). */
export function customsLines({ trade = null, tradeUk = null, tradeUs = null } = {}) {
  const out = new Map();
  for (const [market, t] of [["EU", trade], ["UK", tradeUk], ["US", tradeUs]]) {
    for (const p of Array.isArray(t?.partners) ? t.partners : []) {
      for (const r of Array.isArray(p?.top) ? p.top : []) {
        const label = String(r?.label || "").replace(/\s+/g, " ").trim();
        if (!label || !r.code) continue;
        const id = `${market}|${r.code}`;
        const was = out.get(id);
        const row = { id, market, partner: String(p.id || ""), code: String(r.code), label, valuePct: Number(r.valuePct) || 0, kgPct: Number.isFinite(Number(r.kgPct)) ? Number(r.kgPct) : null, months: Array.isArray(t.months) ? t.months : [] };
        if (!was || row.valuePct > was.valuePct) out.set(id, row);
      }
    }
  }
  return [...out.values()].sort((a, b) => (a.id < b.id ? -1 : 1));
}

/** The customs line an object's words are nearest to, with how near (cosine). */
export function customsOf(centre = [], lines = [], vecs = {}) {
  let best = null;
  for (const l of lines) {
    const v = vecs?.[l.id];
    if (!Array.isArray(v) || v.length !== centre.length) continue;
    const sim = dot(unit(v), centre);
    if (!best || sim > best.sim) best = { sim, line: l };
  }
  return best ? { sim: Math.round(best.sim * 1000) / 1000, market: best.line.market, partner: best.line.partner, code: best.line.code, label: best.line.label, valuePct: best.line.valuePct, months: best.line.months } : null;
}

/** The independent families that named the object inside the window, each with what it rests on. */
export function familiesOf(o, idx, { rules = HUNTER } = {}) {
  const out = [];
  const keys = Array.isArray(o.keys) && o.keys.length ? o.keys : [o.key];
  const d = {};
  const unsold = new Set();
  const channels = new Set();
  let dom = 0;
  for (const k of keys) {
    Object.assign(d, idx?.doors?.get(k) || {});
    for (const x of idx?.pre?.get(k) || []) unsold.add(x);
    for (const x of idx?.creators?.get(k) || []) channels.add(x);
    dom += idx?.shops?.get(k) || 0;
  }
  if (o.jumped || unsold.size >= rules.minNewStores || d.prelaunch) out.push({ family: "factories", stores: o.stores, before: o.before, unsold: unsold.size });
  if ((o.grew && o.grew.p <= rules.buyersP) || d.listings) out.push({ family: "buyers", was: o.grew?.was ?? null, now: o.grew?.now ?? null, lowWeekPct: o.grew?.lowWeekPct ?? null });
  if (channels.size >= rules.minChannels) out.push({ family: "creators", channels: channels.size });
  if (dom >= rules.minShopDomains || d.shops) out.push({ family: "shops", domains: dom });
  return out;
}

/**
 * The morning's hunt, before the market is read: the objects that pass the gate, sit inside the
 * band and were named by two families (candidates), and those inside the band that one family or
 * none named (the control pool, in an order seeded by the day).
 */
export function hunt(state = {}, today, { rules = HUNTER, concepts = [] } = {}) {
  const objects = objectsOf(state.pool, state.items, state.vectors, today, { rules, concepts, tree: state.categoryTree || [] });
  const idx = indexSignals(state, today, { rules });
  const tally = { objects: objects.length, single: 0, refused: Object.fromEntries(REFUSALS.map((r) => [r, 0])), notImpulse: { price: 0, unpriced: 0, tech: 0, wardrobe: 0, parts: 0 }, thin: 0, crowded: 0, cold: 0, sold: 0, inBand: 0, twins: 0, families: { 0: 0, 1: 0, 2: 0, 3: 0, 4: 0 }, jumped: 0, twoWorlds: 0, oneWorld: 0, customs: { 0.3: 0, 0.4: 0, 0.5: 0, 0.6: 0 }, customsLines: state.customs?.lines?.length || 0 };
  const rows = [];
  const seen = new Set();
  for (const o of objects) {
    if (o.n < 2) { tally.single++; continue; }
    if (o.stores < rules.band.min) { tally.thin++; continue; }
    if (o.stores > rules.band.max) { tally.crowded++; continue; }
    if (o.refusal) { tally.refused[o.refusal]++; if (o.refusal === "not_impulse") tally.notImpulse[o.notImpulse] = (tally.notImpulse[o.notImpulse] || 0) + 1; continue; }
    if (!(o.orders >= rules.orders.min)) { tally.cold++; continue; }
    if (o.orders > rules.orders.max) { tally.sold++; continue; }
    if (seen.has(o.key)) { tally.twins++; continue; }
    seen.add(o.key);
    const families = familiesOf(o, idx, { rules });
    const customs = state.customs?.lines?.length ? customsOf(o.centre, state.customs.lines, state.customs.vecs) : null;
    if (customs) {
      for (const cut of [0.3, 0.4, 0.5, 0.6]) if (customs.sim >= cut) tally.customs[cut] += 1;
      if (rules.customsCounts && customs.sim >= rules.customsSim) families.push({ family: "customs", market: customs.market, code: customs.code, valuePct: customs.valuePct, sim: customs.sim });
    }
    o.customs = customs;
    tally.inBand++;
    tally.families[Math.min(4, families.length)]++;
    if (o.jumped) tally.jumped++;
    rows.push({ ...o, families });
  }
  const order = (a, b) => b.families.length - a.families.length || b.stores / Math.max(1, b.before) - a.stores / Math.max(1, a.before) || b.fresh - a.fresh || a.orders - b.orders || (a.key < b.key ? -1 : 1);
  const outside = (r) => r.families.some((f) => OUTSIDE.includes(f.family));
  const many = rows.filter((r) => r.families.length >= rules.minFamilies);
  // Two worlds: at least one family from outside the marketplace. Two families of the marketplace
  // alone (its sellers and its buyers) are one world: shown apart, never a call.
  const strong = many.filter(outside).sort(order);
  const near = many.filter((r) => !outside(r)).sort(order);
  tally.twoWorlds = strong.length;
  tally.oneWorld = near.length;
  const controlPool = rows.filter((r) => r.families.length < rules.minFamilies)
    .sort((a, b) => fnv(`hunter|${today}|${a.key}`) - fnv(`hunter|${today}|${b.key}`) || (a.key < b.key ? -1 : 1));
  return { tally, candidates: strong.slice(0, rules.show), near: near.slice(0, rules.show), waiting: Math.max(0, strong.length - rules.show), controlPool };
}

/**
 * Does the kind come back every year in this month? `rows` are an article's monthly readers
 * ([["YYYYMM", views]…]). In every earlier full year, this calendar month is among the year's top
 * months and well above its median month → SEASONAL; measured and not so → STEADY; else UNMEASURED.
 */
export function seasonOf(rows = [], today, { rules = HUNTER } = {}) {
  if (!DAY.test(String(today || ""))) return { state: "UNMEASURED" };
  const month = today.slice(5, 7);
  const years = new Map();
  for (const r of Array.isArray(rows) ? rows : []) {
    const ym = String(r?.[0] || "");
    const v = Number(r?.[1]);
    if (!/^\d{6}$/.test(ym) || !Number.isFinite(v)) continue;
    if (!years.has(ym.slice(0, 4))) years.set(ym.slice(0, 4), new Map());
    years.get(ym.slice(0, 4)).set(ym.slice(4, 6), v);
  }
  const checks = [];
  for (const [y, per] of years) {
    if (y >= today.slice(0, 4) || per.size < 12 || !per.has(month)) continue;
    const sorted = [...per.values()].sort((a, b) => a - b);
    const median = (sorted[5] + sorted[6]) / 2;
    if (!(median >= rules.season.minViews)) continue;
    const mine = per.get(month);
    checks.push({ y, ratio: mine / median, rank: [...per.values()].filter((v) => v > mine).length + 1 });
  }
  if (!checks.length) return { state: "UNMEASURED" };
  const seasonal = checks.every((c) => c.ratio >= rules.season.ratio && c.rank <= rules.season.topMonths);
  return { state: seasonal ? "SEASONAL" : "STEADY", years: checks.length, ratio: Math.round(Math.min(...checks.map((c) => c.ratio)) * 100) / 100 };
}

/** The name's head (its last word, singular through keyOf): the kind whose year is read. */
export const headOf = (key = "") => String(key || "").split(" ").pop() || null;

const scaled = (id) => (/^1005\d{12}$/.test(String(id)) ? (Number(String(id).slice(4)) / 1e12) : null);

/**
 * The listing-number clock, measured from the pool itself: the newest listing number first seen each
 * day. When it rises day after day the numbers are a clock, and `perDay` is its pace. Counts only.
 */
export function idClock(pool = {}, { rules = HUNTER } = {}) {
  const days = new Map();
  for (const e of Object.values(pool || {})) {
    const x = scaled(e?.id);
    if (x === null || !DAY.test(String(e.first || ""))) continue;
    if (!days.has(e.first)) days.set(e.first, []);
    days.get(e.first).push(x);
  }
  const rows = [...days.entries()].filter(([, v]) => v.length >= rules.clock.minPerDay).map(([d, v]) => [d, Math.max(...v), v.length]).sort((a, b) => (a[0] < b[0] ? -1 : 1));
  if (rows.length < rules.clock.minDays) return { ok: false, days: rows.length, why: "few_days" };
  let up = 0;
  let best = rows[0][1];
  for (let i = 1; i < rows.length; i++) { if (rows[i][1] >= best) up++; best = Math.max(best, rows[i][1]); }
  const span = gap(rows[0][0], rows[rows.length - 1][0]);
  const perDay = span > 0 ? (rows[rows.length - 1][1] - rows[0][1]) / span : 0;
  const steps = up / (rows.length - 1);
  return { ok: steps >= rules.clock.steps && perDay > 0, days: rows.length, steps: Math.round(steps * 100) / 100, perDay, frontier: best, from: rows[0][0], to: rows[rows.length - 1][0], first: rows[0][1] };
}

/** About how many days ago a listing was made, by the clock (null while the clock is not proven). */
export function ageDaysOf(id, clock) {
  const x = scaled(id);
  if (x === null || !clock?.ok) return null;
  return Math.max(0, Math.round((clock.frontier - x) / clock.perDay));
}

/**
 * The object's oldest listing that sells, among the store's best sellers for its name (the same
 * answer that counts its listings): the listing must hold both of the name's words.
 */
export function oldestOf(products = [], name = "", { rules = HUNTER } = {}) {
  const w = String(name || "").toLowerCase().split(" ").filter(Boolean);
  let best = null;
  let matched = 0;
  for (const p of Array.isArray(products) ? products : []) {
    const t = String(p?.product_title || "").toLowerCase();
    if (!w.length || !w.every((x) => t.includes(x))) continue;
    matched++;
    const orders = Number(p.lastest_volume);
    const id = String(p.product_id || "");
    if (!(orders >= rules.clock.minOrders) || scaled(id) === null) continue;
    if (!best || scaled(id) < scaled(best.id)) best = { id, orders };
  }
  return { matched, oldest: best };
}

// 🇯🇵 Launches upstream of the marketplace (the owner, 3.12: "a product exists before TikTok in four
// places"; the doors were read from a runner that night: Kickstarter, Indiegogo and zeczec refuse a
// reader outright, Reddit, Xiaohongshu, 1688's product pages, Google News' feed and the EU's design
// search are closed by their own robots.txt; Makuake, Japan's largest crowdfunding site, publishes a
// feed of its new projects and its robots.txt allows it). A feed is what a site offers automated
// readers. Collected only: nothing here makes a call until a way of tying a launch to an object on
// the marketplace has been read by eye and proves itself.
// 4.12 ("why only AliExpress, what about every site in the world?"): a second reading from a runner
// (scripts/radar-v3/doors-world.mjs, Actions run 47283577605) found the feeds below open by their own
// robots.txt: the design and gadget press of the West, Japan and China, which writes about a product
// when it is first shown. A press door is kept 60 days and at most 30 entries a reading (they publish
// far more than a launch site, and most of it is not a product).
const door = (id, site, feed, country, kind = "press", match = null) => Object.freeze({ id, site, feed, country, kind, ...(kind === "press" ? { keepDays: 60, perRead: 30 } : {}), ...(kind === "maker" ? { keepDays: 400, perRead: 30 } : {}), ...(match ? { match } : {}) });
// 🐣 A maker's own shop (5.12): a design house, a maker of small fun things or a small chain that lists
// its own new products in its shop's public feed (/collections/all.atom, after its own robots.txt).
// `trade`: the maker's own name, never part of a product's name or of a question.
const maker = (id, site, country, trade = null) => Object.freeze({ ...door(id, site, "/collections/all.atom", country, "maker"), ...(trade ? { trade } : {}) });
/**
 * A maker's own title for a product, read as its name. A shop writes "Kind - Variant" ("Ballpoint pen -
 * Bendable flower"): the variant is what makes the product, so it is read first ("Bendable flower
 * Ballpoint pen"). A note after the dash about a pack, a size, a colour count or a language is no part
 * of the name. (5.12, the first reading: the dash's tail was dropped as a site's name, and three new
 * products were asked about as "ballpoint pen" and "pencil sharpener".)
 */
const PACK_NOTE = /^(?:set of \d+|\d+\s*(?:pcs?|pieces?|pack|pk|ct|count|sheets?|colou?rs?|designs?|styles?)\b.*|(?:pack|box|bag) of \d+.*|english|german|french|spanish|dutch|limited(?: drop| edition| release)?|assorted(?: (?:colou?rs?|designs?|styles?))?|(?:extra )?(?:small|medium|large)|mini|xs|s|m|l|xl|xxl|one size|\d+(?:\.\d+)?\s?(?:cm|mm|in|inch|inches|ml|oz|g|kg)\b.*|[a-z]\d{1,2})$/i;
export function makerTitle(title = "") {
  const t = String(title || "").replace(/\s+/g, " ").trim();
  const m = /^(.{2,80}?)\s+[-–—]\s+(.{1,60})$/.exec(t);
  if (!m) return t;
  const [, head, tail] = m;
  if (PACK_NOTE.test(tail.trim())) return head.trim();
  // A second dash inside the tail ("Kind - Variant - 4 pcs"): the same rule once more on the tail.
  const inner = makerTitle(tail);
  return `${inner} ${head}`.replace(/\s+/g, " ").trim();
}
/** A maker's door: what counts as new, and the dearest original still worth a look (the copy is what is cheap). */
export const MAKER = Object.freeze({ freshDays: 3, maxOriginalIls: 300 });
// A press wire carries every industry: only the releases whose own title names a cheap fun thing are kept.
const WIRE_JA = /ガチャ|カプセルトイ|スクイーズ|ぷにぷに|もちもち|文具|文房具|おもちゃ|玩具|雑貨|ぬいぐるみ|キーホルダー|マスコット|食玩|ストレス解消|知育|100円|100均|ダイソー|セリア|スリーコインズ|3COINS/;
export const LAUNCHES = Object.freeze({
  keepDays: 180,
  doors: Object.freeze([
    door("makuake", "https://www.makuake.com", "/rss/", "JP", "launch"),
    door("yankodesign", "https://www.yankodesign.com", "/feed/", "US"),
    door("designboom", "https://www.designboom.com", "/feed/", "IT"),
    door("core77", "https://www.core77.com", "/rss.xml", "US"),
    door("gadgeteer", "https://the-gadgeteer.com", "/feed/", "US"),
    door("newatlas", "https://newatlas.com", "/index.rss", "AU"),
    door("coolthings", "https://www.coolthings.com", "/feed/", "US"),
    door("gizmodo-jp", "https://www.gizmodo.jp", "/index.xml", "JP"),
    door("gigazine", "https://gigazine.net", "/news/rss_2.0/", "JP"),
    door("ifanr", "https://www.ifanr.com", "/feed", "CN"),
    door("sspai", "https://sspai.com", "/feed", "CN"),
    // The press of cheap fun things, where an impulse hit is written about first (probed 4.12, run 47285407113).
    door("shutupandtakemymoney", "https://www.shutupandtakemymoney.com", "/feed/", "US"),
    door("thisiswhyimbroke", "https://www.thisiswhyimbroke.com", "/feed/", "US"),
    door("theawesomer", "https://theawesomer.com", "/feed/", "US"),
    door("odditymall", "https://odditymall.com", "/feed", "US"),
    door("soranews24", "https://soranews24.com", "/feed/", "JP"),
    door("supercutekawaii", "https://www.supercutekawaii.com", "/feed/", "UK"),
    door("toybook", "https://toybook.com", "/feed/", "US"),
    door("toyinsider", "https://www.thetoyinsider.com", "/feed/", "US"),
    door("toyworldmag", "https://toyworldmag.co.uk", "/feed/", "UK"),
    // Where a cheap fun thing is shown first in Japan (100-yen shops, capsule toys and their makers,
    // stationery) and the West's novelty finds (probed 4.12, Actions run 47308150755: each feed open by
    // its own robots.txt and carrying entries that day).
    door("iemone", "https://iemone.jp", "/feed", "JP"),
    door("yomuno", "https://yomuno.jp", "/feed", "JP"),
    door("rocketnews24", "https://rocketnews24.com", "/feed/", "JP"),
    door("pouch", "https://youpouch.com", "/feed/", "JP"),
    door("hobbywatch", "https://hobby.watch.impress.co.jp", "/data/rss/1.0/hbw/feed.rdf", "JP"),
    door("buntobi", "https://www.buntobi.com", "/rss", "JP"),
    door("kitan", "https://kitan.jp", "/feed/", "JP"),
    door("sota", "https://so-ta.com", "/feed/", "JP"),
    door("prtimes", "https://prtimes.jp", "/index.rdf", "JP", "press", WIRE_JA),
    door("greenhead", "https://www.thegreenhead.com", "/rss", "US"),
    door("incrediblethings", "https://incrediblethings.com", "/feed/", "US"),
    door("gadgetflow", "https://thegadgetflow.com", "/feed/", "US"),
    door("popinsider", "https://thepopinsider.com", "/feed/", "US"),
    // 🐣 Where a cheap fun thing is designed (probed 5.12, Actions run 47456978209): each shop's own
    // products' feed, open by its own robots.txt, and its own terms of use read on the runner with no
    // sentence against automated reading. Never read, by their own terms: OTOTO, Peleg Design, Daiso US,
    // Notebook Therapy. Not read while its terms are not found: Kikkerland.
    // BigMouth's feed answered the probe and then refused the hunter's own run twice (HTTP 403, runs
    // 47459445343 and 47460797332): a shop that refuses is not asked again.
    // Kawaii Pen Shop, Blippo and Stationery Pal were connected for one morning (5.12) and taken out the
    // same day (the owner, over a keychain of a famous bear: "what is this, isn't the market saturated
    // already?"). They resell other makers' goods: their new products that morning were licensed
    // characters, makers' brands and the factories' own goods (the one true match of the history test was
    // theirs). A shop that resells is not a place a thing is born, so it is not a door.
    // Animi Causa was connected the same morning and taken out after the history test's two readings
    // (5.12): every one of its eleven products the test asked about was a made-to-order gift with a name
    // printed on it (candles, notebooks, cards, gift sets), none passed the wow gate, and a plain lined
    // notebook of its read "early". A shop that prints names on plain goods is not a place a thing is born.
    maker("monkeybusiness", "https://www.monkeybusiness.co.il", "IL", /\bmonkey business\b/gi),
    maker("fred", "https://www.genuinefred.com", "US", /\b(?:genuine )?fred(?: (?:&|and) friends)?\b/gi),
    maker("luckies", "https://luckies.co.uk", "GB", /\bluckies(?: of london)?\b/gi),
    maker("doiy", "https://doiydesign.com", "ES", /\bdoiy\b/gi),
    maker("balvi", "https://balvi.com", "ES", /\bbalvi\b/gi),
    maker("mcphee", "https://mcphee.com", "US", /\b(?:archie )?mcphee\b/gi),
    maker("funinmotion", "https://funinmotiontoys.com", "US", /\bfun in motion\b/gi),
    maker("flyingtiger", "https://flyingtiger.com", "DK", /\bflying tiger(?: copenhagen)?\b/gi),
    // Their terms were read at a shop's standard address (run 47459445354): no sentence against automated reading.
    maker("mustard", "https://www.justmustard.com", "GB", /\bmustard\b/gi),
    maker("tangle", "https://www.tanglecreations.com", "US", /\btangle(?: creations)?\b/gi),
    maker("kaiko", "https://kaikofidgets.com", "AU", /\bkaiko(?: fidgets)?\b/gi),
  ]),
});
// The ampersand is decoded last: "&amp;lt;" is the text "&lt;", never a "<" (decoded once, not twice).
const unxml = (t) => String(t || "").replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1").replace(/<[^>]+>/g, " ").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();

/**
 * The picture a feed entry carries in the feed itself (never from the story's page): its media or
 * enclosure address, else the first picture inside its text. An https address of a picture file only.
 */
export function imageOf(block = "") {
  const b = String(block || "");
  const pick = (re) => (b.match(re) || [])[1] || "";
  const raw = pick(/<media:(?:content|thumbnail)[^>]*\burl="([^"]+)"/i) || pick(/<enclosure[^>]*\burl="([^"]+)"[^>]*\btype="image\//i) || pick(/<enclosure[^>]*\btype="image\/[^"]*"[^>]*\burl="([^"]+)"/i)
    || pick(/<img[^>]*\bsrc=["']([^"']+)["']/i) || pick(/&lt;img[^&]*?\bsrc=(?:&quot;|["'])(.+?)(?:&quot;|["'])/i);
  // One pass: "&amp;#38;" is the text "&#38;", never an ampersand read twice.
  const url = raw.replace(/&amp;|&#0?38;/g, "&").trim();
  if (!/^https:\/\/[a-z0-9.-]+\/[^\s"'<>]{1,500}$/i.test(url)) return null;
  // A tracking pixel, an emoji or an avatar is not the product's picture.
  if (/gravatar|\/emoji\/|feedburner|pixel\.wp|\/avatar|1x1|spacer\.gif|\.svg(?:\?|$)/i.test(url)) return null;
  return url;
}

/** A feed's entries: title, link and day (RSS items or Atom entries). A feed without dates gets `today`. An entry that carries a picture in the feed keeps its address (`img`). */
export function parseLaunches(xml = "", today = null) {
  const out = [];
  for (const b of String(xml || "").match(/<item[\s>][\s\S]*?<\/item>|<entry[\s>][\s\S]*?<\/entry>/g) || []) {
    const tag = (t) => (b.match(new RegExp(`<${t}[^>]*>([\\s\\S]*?)<\\/${t}>`)) || [])[1] || "";
    const title = unxml(tag("title")).slice(0, 200);
    const link = (unxml(tag("link")) || (b.match(/<link[^>]*href="([^"]+)"/) || [])[1] || "").trim().slice(0, 300);
    const when = Date.parse(unxml(tag("pubDate") || tag("published") || tag("updated") || tag("dc:date")));
    const d = Number.isFinite(when) ? new Date(when).toISOString().slice(0, 10) : today;
    if (!title || !/^https:\/\//.test(link) || !DAY.test(String(d || ""))) continue;
    const img = imageOf(b);
    const p = feedPriceIls(b);
    out.push({ title, link, d, ...(img ? { img } : {}), ...(p !== null ? { p } : {}) });
  }
  return out;
}

// A shop's feed names each product's own price and currency; in shekels by round fixed rates (a coarse gate).
const CURRENCY = { USD: 3.7, EUR: 4, GBP: 4.7, ILS: 1, CAD: 2.7, AUD: 2.4, JPY: 0.024, DKK: 0.54, SEK: 0.35, NOK: 0.34, CHF: 4.2, HKD: 0.47, CNY: 0.51, KRW: 0.0027 };
/** The price a shop's feed entry names for its product (its first variant), in shekels, or null. */
export function feedPriceIls(block = "") {
  const m = /<s:price\b[^>]*\bcurrency="([A-Z]{3})"[^>]*>\s*([\d.,]+)\s*<\/s:price>/.exec(String(block || ""));
  if (!m || !CURRENCY[m[1]]) return null;
  const x = Number(m[2].replace(/,/g, ""));
  return Number.isFinite(x) && x > 0 ? Math.round(x * CURRENCY[m[1]]) : null;
}

/** The launches kept: each link once, with the day it was first read; old ones leave (a door may keep fewer days, and take fewer entries a reading). */
export function mergeLaunches(state = {}, door, entries = [], today, { rules = LAUNCHES } = {}) {
  const keepOf = (id) => rules.doors?.find((d) => d.id === id)?.keepDays || rules.keepDays;
  const cut = addDays(today, -rules.keepDays);
  // A story of a door that is no longer a door leaves the memory with it (it is never asked about again).
  const isDoor = new Set((rules.doors || []).map((d) => d.id));
  const items = Object.fromEntries(Object.entries(state?.items || {}).filter(([, v]) => v?.seen > addDays(today, -keepOf(v?.door)) && (!v?.door || !isDoor.size || isDoor.has(v.door))));
  const def = rules.doors?.find((d) => d.id === door);
  const perRead = def?.perRead || Infinity;
  // 🐣 A maker's shop lists everything it sells. Its first reading only fills the memory: a product is new
  // that morning only when the shop's own feed says it was published in the last days; from then on a
  // product is new the morning the hunter first sees it. (A press door's entries are news by their nature.)
  const isMaker = def?.kind === "maker";
  const seeded = { ...(state?.seeded || {}) };
  const first = isMaker && !seeded[door];
  const freshFrom = addDays(today, -MAKER.freshDays);
  let fresh = 0;
  for (const e of entries.slice(0, perRead)) {
    // A story kept before pictures were read (until 4.12) gains its picture while its feed still carries it.
    if (items[e.link]) { if (e.img && !items[e.link].img) items[e.link] = { ...items[e.link], img: e.img }; continue; }
    const bare = def?.trade ? String(e.title).replace(def.trade, " ").replace(/\s+/g, " ").replace(/^[\s|:–—-]+|[\s|:–—-]+$/g, "").trim() : e.title;
    const title = isMaker ? makerTitle(bare) : bare;
    if (!title) continue;
    const old = first && !(e.d >= freshFrom && e.d <= today);
    // An old product of a first reading is remembered as seen long ago (its own day, never later than the fresh window).
    const seen = old ? (e.d < freshFrom ? e.d : addDays(freshFrom, -1)) : today;
    if (old && seen <= addDays(today, -keepOf(door))) continue; // too old to remember at all
    items[e.link] = { t: title, d: e.d, seen, door, ...(e.img ? { img: e.img } : {}), ...(Number.isFinite(e.p) ? { p: e.p } : {}) };
    if (!old) fresh++;
  }
  if (isMaker && entries.length) seeded[door] ||= today;
  const days = [...new Set([...(state?.days || []), today])].filter((d) => d > cut).sort();
  return { state: { items, days, ...(Object.keys(seeded).length ? { seeded } : {}) }, fresh };
}

/** The verdicts that say the marketplace already sells the thing a story shows. */
export const SOLD_VERDICTS = Object.freeze(["KNOWN", "LOOKS_SOLD", "LOOKS_SELLING", "MANY_STORES", "MANY_ORDERS"]);
/** …and those among them that rest on the name's own answer (the market knows the name; many stores hold it). */
export const NAME_SOLD = Object.freeze(["KNOWN", "MANY_STORES", "MANY_ORDERS"]);
/**
 * Each door's own record, from the stories the hunter asked about by itself: how many it asked, and how
 * many of them the marketplace was already selling that morning. A door most of whose new products are
 * already sold there is a shop that resells the factories' goods, not a place a thing is born: its
 * stories are asked last (`resold`), never dropped. Counted only from `min` stories asked.
 */
export function doorRecord(state = {}, { min = 8, share = 0.75 } = {}) {
  const by = {};
  for (const it of Object.values(state?.items || {})) {
    const v = it?.auto?.verdict;
    if (!it?.door || !v || !it.auto.m || it.auto.hand) continue;
    const r = (by[it.door] ||= { asked: 0, sold: 0 });
    r.asked++;
    // Sold by the name's own answer only. The picture alone is a doubt, never a fact: read by eye on 5.12, of ten
    // products whose listings the eye called "surely the same object" one was (the history test, README).
    if (NAME_SOLD.includes(v)) r.sold++;
  }
  for (const r of Object.values(by)) r.resold = r.asked >= min && r.sold / r.asked >= share;
  return by;
}

/**
 * The reading list: the stories first read in the last `days` days that have no hand-written name yet,
 * newest first. A story is "new in this run" only once, so a second run on the same morning (or a view
 * nobody opened that day) would lose it; this list keeps it in the view until it is named or three days pass.
 */
export function unnamedLaunches(state = {}, names = {}, today, { days = 3, max = 200 } = {}) {
  const from = addDays(today, -days);
  return Object.entries(state?.items || {})
    .filter(([link, v]) => v?.seen > from && !names?.[link])
    .map(([link, v]) => ({ door: v.door || null, title: v.t || "", link, d: v.d || null, seen: v.seen }))
    .sort((x, y) => String(y.seen).localeCompare(String(x.seen)) || String(y.d || "").localeCompare(String(x.d || "")) || x.link.localeCompare(y.link))
    .slice(0, max);
}

/**
 * A launch's product on the marketplace: among the store's best sellers for its name, the listings
 * that hold every word of the name, the different stores selling them and their orders together.
 */
export function replicasOf(products = [], name = "") {
  const w = String(name || "").toLowerCase().split(/\s+/).filter((x) => x.length >= 3);
  const stores = new Set();
  const prices = [];
  let listings = 0;
  let orders = 0;
  for (const p of Array.isArray(products) ? products : []) {
    const t = String(p?.product_title || "").toLowerCase();
    if (!w.length || !w.every((x) => t.includes(x))) continue;
    listings++;
    if (/^\d{3,20}$/.test(String(p.shop_id ?? ""))) stores.add(String(p.shop_id));
    const o = Number(p.lastest_volume);
    if (Number.isFinite(o)) orders += o;
    prices.push(Number(p.target_sale_price ?? p.sale_price));
  }
  return { listings, stores: stores.size, orders, price: medianOf(prices) };
}

/**
 * Two worlds for one product: it was launched upstream (a crowdfunding site in Japan), and on the
 * marketplace it is sold by a few stores, still with few orders, while the market reads quiet.
 * EARLY: inside the hunter's own band and quiet. Otherwise why it is not: nobody sells it yet, too
 * few or too many stores, too few or too many orders, known to the market, or unread.
 */
export function launchVerdict(m, { rules = HUNTER } = {}) {
  if (!m || !Number.isFinite(m.stores) || !Number.isFinite(m.similar)) return "UNREAD";
  if (m.quiet === "KNOWN") return "KNOWN";
  if (m.quiet !== "QUIET") return "UNREAD";
  if (m.listings === 0) return "NOT_ON_THE_MARKET";
  if (m.stores < rules.band.min) return "FEW_STORES";
  if (m.stores > rules.band.max) return "MANY_STORES";
  if (m.orders < rules.orders.min) return "FEW_ORDERS";
  if (m.orders > rules.orders.max) return "MANY_ORDERS";
  // The impulse gate, by the name and the price of the listings that hold it.
  if (impulseRefusal({ name: m.name, price: m.price })) return "NOT_IMPULSE";
  return "EARLY";
}

// 🥚 Before the first store (the owner, 4.12, over a pick that three stores already sold: "we need it long
// before the stores, otherwise what is it worth"). A launch or a story from a door outside the marketplace
// whose name the marketplace does not sell yet: the store's WHOLE answer for the name was read (at most
// `pages` pages of 50, its best sellers first) and fewer than three different stores hold the name, the
// market reads quiet, and the thing is an impulse kind by its name (a price is asked only when a listing
// has one). It is written down that day with what was read; its grade is the day the stores arrive:
// three or more different stores holding the name at an impulse price, by its day (30 days). Read again
// every `recheckDays` days, so the lead is measured in days. No control stands beside it yet: its proof is
// the timing itself (under three stores on the written day, three or more on a later one), and a name is
// only the sellers' words, never a picture — both said wherever the record is shown.
export const AHEAD = Object.freeze({ days: 30, recheckDays: 3, pages: 3, pageSize: 50, perRun: 20 });

/** Why a named launch or story is ahead of the stores ("AHEAD"), or why not. */
export function aheadVerdict(m, { rules = HUNTER } = {}) {
  if (!m || !Number.isFinite(m.stores) || !Number.isFinite(m.similar)) return "UNREAD";
  if (m.quiet === "KNOWN") return "KNOWN";
  if (m.quiet !== "QUIET") return "UNREAD";
  // The count is whole only when everything the store matched was on the pages that were read.
  if (m.similar > (m.pages || 1) * AHEAD.pageSize) return "INCOMPLETE";
  if (m.stores >= rules.band.min) return "IN_STORES";
  if (m.orders > rules.orders.max) return "SELLING";
  // With nothing listed there is no price to read: the kind alone decides, and the price is asked on the grade's day.
  if (impulseRefusal({ name: m.name, price: m.listings > 0 ? m.price : 1 })) return "NOT_IMPULSE";
  return "AHEAD";
}

// 👁️ The picture's word (the owner, 4.12: "the match was made by the name alone, never by the picture, so
// the 3 stores and 127 orders may be another pen altogether"). From gate 4 a story's pick needs two keys.
// `m` is the by-name reading of the story's name (first page), `a` its whole reading (launchChecks),
// `p` what the eye read (radar-v3/lib/eye.js sameObject) over the listings the store answered for all of
// the story's questions (its name, its title's phrase, its picture's kinds).
//   EARLY  — by its name the product is inside the band and quiet (launchVerdict), AND the listings that
//            hold the name show the same object: at least three stores, their orders inside the band,
//            an impulse price. A name whose listings show something else is NAME_ONLY, never a pick;
//   AHEAD  — by its name fewer than three stores hold it in the store's whole answer (aheadVerdict), AND
//            nothing the store answered looks like it: fewer than three stores even "may" show it, and
//            what may show it sells little. A product sold under other words reads LOOKS_SOLD or
//            LOOKS_SELLING; listings whose photos could not be read leave it UNREAD.
// Every other answer is the by-name verdict itself, as before.
export function pictureVerdict(m, a, p, { rules = HUNTER } = {}) {
  const byName = launchVerdict(m, { rules });
  const ahead = aheadVerdict(a, { rules });
  if (byName === "UNREAD" || byName === "KNOWN") return byName;
  if (!p || p.state === "NO_PICTURE") return "NO_PICTURE";
  if (byName === "EARLY") {
    if (p.state !== "READ") return "UNREAD";
    const n = p.named || {};
    if (!((n.stores || 0) >= rules.band.min)) return "NAME_ONLY";
    // 5.12 (dry run 47463194958, read by eye): "topper ballpoint pen" read early on twelve listings that held the
    // name and looked a little like a butterfly-topped pen; they were other pens with toppers. A name most of
    // whose listings show something else is a kind's name: the product's own listings look like the product.
    if (Number.isFinite(p.namedRead) && p.namedRead > 0 && (n.listings || 0) / p.namedRead < STORY.nameShare) return "NAME_ONLY";
    if (n.stores > rules.band.max) return "MANY_STORES";
    if (n.orders < rules.orders.min) return "FEW_ORDERS";
    if (n.orders > rules.orders.max) return "MANY_ORDERS";
    return impulseRefusal({ name: m.name, price: n.price }) ? "NOT_IMPULSE" : "EARLY";
  }
  if (ahead === "AHEAD") {
    // With nothing listed for the name there is no photo to read: the name's whole (empty) answer stands
    // only when the store was also asked by the picture's own kinds and those photos were read.
    if (p.state !== "READ") return a?.similar === 0 && p.asked > 1 ? "UNCLEAR" : "UNREAD";
    // "Nothing looks like it" is a count only when nearly every photo the store answered was read.
    if ((p.unread || 0) > Math.max(2, 0.1 * (p.read || 0))) return "UNREAD";
    if ((p.maybeStores || 0) >= rules.band.min) return "LOOKS_SOLD";
    if ((p.maybeOrders || 0) > rules.orders.max) return "LOOKS_SELLING";
    return "AHEAD";
  }
  return byName === "NOT_ON_THE_MARKET" || byName === "FEW_STORES" ? ahead : byName;
}

/**
 * A story's verdict when the hunter made the question itself. "Not sold yet" is only as good as the
 * question (4.12's first real readings: a machine's translation gave "going use product" for a plush
 * wrist rest, and a TV segment about many toys gave "hottest holiday toys"; the store returned nothing
 * for either, which proved nothing). So AHEAD stands only when:
 *   - the name is a product's own (a person's, the title's phrase, or the title's words its picture
 *     agrees with), never a kind alone, and never words made from a translation unless a person wrote them;
 *   - for a name the hunter made itself, the store understood the question: its own answer for that
 *     name holds at least `kinMin` things of the story's kind (photos at the `kin` line or nearer), and
 *     none of them is it.
 * Otherwise the story is UNCLEAR: shown with the nearest photos, for a person's eye. EARLY from a kind
 * alone is UNCLEAR too (its listings hold the kind's words, not the product's).
 */
// `nameShare`: of the read listings that hold a name, the share whose photos must agree with the story's picture
// before the name counts as this product's own (the calibration of 4.12: a pair that shows the same object
// reaches the `confirm` line 96 times in 100, a pair that shows different things 14 times in 100).
export const STORY = Object.freeze({ kinMin: 3, nameShare: 0.5 });
export function storyVerdict(m, a, p, { named = null, hand = false, translated = false } = {}, { rules = HUNTER } = {}) {
  const v = pictureVerdict(m, a, p, { rules });
  if (named === "kind" && (v === "AHEAD" || v === "EARLY")) return "UNCLEAR";
  if (v !== "AHEAD") return v;
  // A name a person wrote is a question a person vouches for; the guards are for the hunter's own.
  if (hand) return "AHEAD";
  // 5.12 (a dry run's false "not sold yet": a review's headline gave the name "expert toys mark", the
  // store answered nothing for it, and four toys it answered for a kind made it look understood): the
  // store understood a name only when ITS OWN answer for that name holds things of the story's kind.
  // A name the store answers with nothing, or with other kinds of things, is no question at all.
  // (A reading kept before 5.12 has no `kinOwn` and reads UNCLEAR until it is taken again.)
  if ((p?.kinOwn || 0) < STORY.kinMin) return "UNCLEAR";
  // Words a translation model made: only a name's model (`named: "model"`, the open instruction model
  // that reads the product's own name) may stand, and only on the store's own answer above.
  if (translated && named !== "model") return "UNCLEAR";
  return "AHEAD";
}

// 📰 A press story before anything is asked about it (4.12, after an eye over the doors' first reading:
// most of what the press of fun things writes is a famous character's merchandise, a holiday joke,
// a rude gag, food, an event). By its title's own words alone, why a story is never the hunter's find:
//   "brand"    — a brand, a famous character or franchise, a maker's model, a collaboration;
//   "unlisted" — an unlisted kind (the store gate's own list), a rude or adult joke, alcohol;
//   "seasonal" — a holiday or a season;
//   "not_impulse" — bought by its specification, worn by its size, a part or a tool;
//   "not_a_thing" — food and drink, an event, a place, a notice (the Japanese doors' daily bread).
const FAMOUS = /\b(?:mario|nintendo|pok[eé]mon|pikachu|zelda|kirby|sonic|minecraft|roblox|fortnite|disney|pixar|marvel|avengers|star wars|darth|harry potter|hogwarts|lego|barbie|hot wheels|mattel|hasbro|monopoly|play-doh|nerf|transformers|voltron|tamagotchi|bandai|sanrio|hello kitty|ghibli|totoro|snoopy|peanuts|shrek|polly pocket|dune|stranger things|squid game|labubu|pop mart|funko|squishmallows?|needoh|kodak|polaroid|ikea|starbucks|kfc|mcdonald'?s|coca-cola|elf on the shelf|dr\.? squatch|hallmark|hatsune miku|godzilla|doraemon|moomin|miffy|gundam|one piece|naruto|demon slayer|jujutsu|chiikawa|sumikko|rilakkuma|monchhichi|angry birds|toad plush|x-men|batman|superman|spider-?man|dc comics|netflix|playstation|xbox)\b/i;
// 5.12, the makers' doors read for the first time: a keychain of a famous bear read "early" by the store
// and the eye (the world's reading held it back), and a pencil by its maker's brand was asked about.
// The characters the small-goods shops carry, and the stationery makers' own brands.
const FAMOUS_MORE = /\b(?:winnie(?:[ -]the[ -]pooh)?|pooh|piglet|tigger|eeyore|mickey|minnie|donald duck|lilo (?:and|&) stitch|disney'?s? stitch|elsa|toy story|buzz lightyear|powerpuff|sponge ?bob|care bears?|my little pony|paw patrol|bluey|peppa|cocomelon|sesame street|elmo|looney tunes|tom (?:and|&) jerry|scooby|garfield|simpsons|rick (?:and|&) morty|minions?|kuromi|my melody|cinnamoroll|pompompurin|pochacco|keroppi|gudetama|badtz|little twin stars|hangyodon|mofusand|san-x|kakao friends|line friends|bt21|bts|blackpink|shin-?chan|detective conan|sailor moon|dragon ball|studio ghibli|kiki'?s delivery|esther bunny|molang|pusheen|smiski|sonny angel|sylvanian|calico critters|jellycat|tokidoki|peter rabbit|paddington|little prince|barbapapa|pingu|shaun the sheep|teletubbies|care ?bear|strawberry shortcake|rainbow high|l\.?o\.?l\.? surprise|bratz|furby|beyblade|yu-?gi-?oh|digimon|evangelion|attack on titan|haikyu+|spy ?x ?family|chainsaw man|hunter ?x ?hunter|bluelock|blue lock|genshin|honkai|zelda|among us|five nights|fnaf|hello ?kitty|kokuyo|mildliner|sarasa|frixion|juice up|uni-?ball|uni posca|posca|pentel|tombow|pigma|gelly roll|kuretake|hobonichi|traveler'?s (?:notebook|company)|muji|stabilo|faber-?castell|staedtler|lamy|crayola|sharpie|paper ?mate|lihit lab|kutsuwa|sun-?star|king jim|raymay|kanmido|shachihata|iwako|kaweco|rotring|moleskine|leuchtturm|rhodia|copic|ohuhu|deli stationery|m&g)\b/i;
const FAMOUS_JA = /サンリオ|ハローキティ|キティ|ポケモン|ピカチュウ|ディズニー|ミッキー|ジブリ|トトロ|ドラえもん|スヌーピー|ゴジラ|マリオ|任天堂|ちいかわ|すみっコ|リラックマ|ムーミン|ミッフィー|鬼滅|呪術|ワンピース|ガンダム|ウルトラマン|仮面ライダー|プリキュア|たまごっち|シルバニア|レゴ|バービー|ミニオン|スター・?ウォーズ|マーベル|ハリー・?ポッター|モンチッチ|コラボ|アシェット|スポンジ・?ボブ|プーさん|くまのプー|ミニー|スティッチ|トイ・?ストーリー|クロミ|マイメロ|シナモロール|ポムポムプリン|ポチャッコ|ぐでたま|モフサンド|クレヨンしんちゃん|名探偵コナン|セーラームーン|ドラゴンボール|エヴァンゲリオン|進撃の巨人|ハイキュー|スパイファミリー|チェンソーマン|原神|パウ・?パトロール|ピーターラビット|パディントン|バーバパパ|ピングー|ソニーエンジェル|スミスキー|ジェリーキャット|たべっ子|おぱんちゅ|んぽちゃむ|しかのこ|ブルーロック|ヱヴァ|エヴァ|一番くじ|プラモデル|\d\/\d+スケール|あみあみ|劇場版|アズールレーン|スパロボ|ホロライブ|にじさんじ|初音ミク|ウマ娘|ブルーアーカイブ|東方Project/;
const RUDE = /\b(?:f+u+c+k\w*|sh[i1]t\w*|shart\w*|fart\w*|poop\w*|penis|cock|dick\w*|boobs?|tits|jugs|nsfw|sexy?|naked|weed|cannabis|bong|vibrator|condoms?|bourbon|whiske?y|vodka|tequila|beer|wine|liquor|booze|decanter|shot glass(?:es)?|cocktail)\b/i;
const NOT_A_THING_JA = /おせち|福袋|福箱|ケーキ|スイーツ|菓子|チョコ|フィナンシェ|サブレ|かすてら|デニッシュ|ラーメン|うどん|カレー|つけ麺|カフェ|ランチ|オープン|開催|イベント|予約|セール|ブラックフライデー|レシピ|食べ|飲|酒|ビール|ワイン|香水|スキンケア|コスメ|メイク|POP ?UP|お知らせ|お詫び|発刊|電子版|ランキング|\d+選|4コマ|連載|ホテル|温泉|みやげ|土産|限定メニュー|フラペチーノ|アフタヌーンティー|米|レポ/;
// Tech, tools and gear the press of gadgets writes about, a trade paper's business news, and a title that
// names its own price over the impulse line (round fixed rates: a coarse gate, never a measurement).
const PRESS_TECH = /\b(?:a\.?i\.?|hardware|software|apps?|smartphones?|cameras?|mirrorless|lens(?:es)?|e-?readers?|chronographs?|recorders?|wearables?|coffee makers?|espresso|distillers?|lasers?|3d print(?:ers?|s|ing)?|e-?bikes?|scooters?|turntables?|consoles?|flashlights?|kni(?:fe|ves)|multi-?tools?|pocket tools?|pry bars?|edc|titanium|robots?|robotic|grippers?)\b|(?<=\S\s)watch(?:es)?\b/i;
const TRADE_NEWS = /\b(?:revenue|earnings|partnership|partners with|teams? up|joins? forces|expands?|helpline|supply chain|exclusive:|from the editor|talking shop|insights|appoints?|acquires?|nationwide|gift guide|etsy picks|preorder|discounts?|podcast|interview|shopping|delivery|retailers?|walmart|target|costco|amazon|hottest|hot toys|must-haves?|best-?sell(?:ing|ers?)|top-?rated|of the year|on (?:the today show|ktla|ctv|cbs|nbc|abc|fox|great day live)(?: \d+)?)\b|早报|晚报|周报|日报|快讯|专访|评测|发布会|融资|财报|ニュース|発表会|決算|インタビュー|まとめ/i;
const RATES = [[/(?:US)?\$\s?([\d,]+(?:\.\d+)?)/g, 3.7], [/([\d,]+(?:\.\d+)?)\s?(?:美元|dollars?|USD)/gi, 3.7], [/€\s?([\d,]+(?:\.\d+)?)/g, 4], [/£\s?([\d,]+(?:\.\d+)?)/g, 4.7], [/[¥￥]\s?([\d,]+)/g, 0.024], [/([\d,]+)\s?円/g, 0.024], [/([\d,]+(?:\.\d+)?)\s?(?:元|RMB)/gi, 0.51]];
/** The dearest price a title names, in shekels by round fixed rates, or null. */
export function titlePriceIls(title = "") {
  let top = null;
  for (const [re, rate] of RATES) for (const m of String(title || "").matchAll(re)) { const x = Number(m[1].replace(/,/g, "")) * rate; if (Number.isFinite(x) && x > 0) top = Math.max(top ?? 0, x); }
  return top === null ? null : Math.round(top);
}
const MADE_TO_ORDER = /\b(?:personali[sz]ed?|personali[sz]able|customi[sz]ed|customi[sz]able|custom[- ](?:name|photo|text|made|engraved|printed)|monogram(?:med)?|engraved|made[- ]to[- ]order|(?:your|add a|with) (?:own )?(?:name|photo|text|initials?))\b|名入れ|オーダーメイド/i;
export function storyRefusal(title = "") {
  const t = String(title || "");
  const id = identityRefusal(t);
  if (hasBrandName(t) || id === "brand_name" || id === "licensed_character" || id === "brand_or_model" || id === "copy_claim" || FAMOUS.test(t) || FAMOUS_MORE.test(t) || FAMOUS_JA.test(t) || /\b[\w'’.!-]+\s+[x×]\s+[A-Z]/.test(t)) return "brand";
  if (id === "unlisted_kind" || isNotListedKind(t) || RUDE.test(t)) return "unlisted";
  if (isSeasonal(t) || isWeatherSeasonal(t) || /クリスマス|お正月|年賀|干支|バレンタイン|ハロウィン|\b(?:stocking stuffers?|ugly sweater|advent|xmas|menorah|holidays?|secret santa|black friday|cyber monday|snowflakes?|snowm[ae]n|reindeers?|nutcrackers?|gingerbread|tree ornaments?)\b/i.test(t)) return "seasonal";
  // A thing made to order with the buyer's own name or photo on it is a print shop's service, never a new object.
  if (MADE_TO_ORDER.test(t)) return "made_to_order";
  // A review of a product is about a product someone already sells; "by <a person's name>" is a person's own line.
  if (/\b(?:expert|hands-on|full|video|our|the) review\b|\breview:|^review\b/i.test(t)) return "not_a_thing";
  if (/\bby [A-Z][a-z]+ [A-Z][a-z]+\b/.test(t)) return "brand";
  if (NOT_A_THING_JA.test(t) || TRADE_NEWS.test(t)) return "not_a_thing";
  if (impulseRefusal({ name: t, price: 1 }) || PRESS_TECH.test(t) || (titlePriceIls(t) ?? 0) > IMPULSE.maxPrice) return "not_impulse";
  return null;
}

/** A pick written by the picture's word: its numbers are the same object's, and it says so (`via`, on its sheet line too). */
export function pictureRow(name, m, p, role, today, { rules = HUNTER, link = null, door = null, v = null, queries = null, world = null } = {}) {
  // What the grade will measure again: the listings that hold the name and show the object, or (a product
  // sold under other words) those that surely show it, whichever has more stores.
  const base = pictureBase(p);
  return { ...nameRow(name, { stores: base.stores, orders: base.orders, similar: m?.similar ?? null }, role, today, { rules, link, door, world }), via: "picture", ...(v ? { v } : {}), ...(queries ? { queries } : {}) };
}
/** The stores, orders and price a picture reading stands on: name and picture together, or the picture alone. */
export function pictureBase(p) {
  const n = p?.named || {};
  const sure = { stores: Number(p?.stores) || 0, orders: Number(p?.orders) || 0, price: p?.price ?? null, listings: Number(p?.listings) || 0 };
  const both = { stores: Number(n.stores) || 0, orders: Number(n.orders) || 0, price: n.price ?? null, listings: Number(n.listings) || 0 };
  return both.stores >= sure.stores ? both : sure;
}

/** The owner's eye test in numbers: how many of each mark, and the share she called wow. */
export function eyesTally(marks = []) {
  const t = { wow: 0, known: 0, junk: 0 };
  for (const m of Array.isArray(marks) ? marks : []) if (m && Object.hasOwn(t, m.mark)) t[m.mark]++;
  const all = t.wow + t.known + t.junk;
  return { ...t, all, wowPct: all ? Math.round((t.wow / all) * 1000) / 10 : null, goalPct: 70 };
}

/** The market's answer for a name, in the hunter's words. */
export const quietOf = (check) => (!check || check.reason === "NOT_CHECKED" ? "UNMEASURED" : check.unknown ? "QUIET" : "KNOWN");

/**
 * The morning's picks after the market was read (`checks`: key → the radar's own unknown check):
 * a candidate the market read quiet is a call; beside the calls, as many controls (at least
 * `minControls`) from the control pool, through the same check. Unread ones wait for tomorrow.
 */
export function picksOf(h, checks = {}, today, { rules = HUNTER, extra = null } = {}) {
  const due = addDays(today, rules.gradeDays);
  // 🌍 Gate 5: `extra.world` (key → why it is not before the world, or null when it is) and
  // `extra.worldRead` (key → the reading). When the runner read the world, a name without a reading
  // waits (unread) and a name the world knows is never a pick, a call and a control alike.
  const worldOn = Boolean(extra?.world && typeof extra.world === "object");
  const row = (o, role) => ({ ...(worldOn && extra.worldRead?.[o.key] ? { world: worldMark(extra.worldRead[o.key]) } : {}), key: o.key, name: o.name, role, rule: RULE, gate: GATE, at: today, due, stores: o.stores, before: o.before, orders: o.orders, families: o.families.map((f) => f.family), similar: Number.isFinite(checks[o.key]?.similar) ? checks[o.key].similar : null, members: o.members, centre: o.centre });
  const calls = [];
  const known = [];
  const unmeasured = [];
  const seasonal = [];
  const old = [];
  // After the market's own answer: a kind that returns every year in this month, and an object whose
  // oldest selling listing is over about a year old by the clock, are never a find (calls and controls alike).
  const late = (o) => {
    if (extra?.season?.[o.key]?.state === "SEASONAL") { seasonal.push(o.key); return true; }
    const age = extra?.age?.[o.key];
    if (Number.isFinite(age) && age >= rules.clock.oldDays) { old.push(o.key); return true; }
    return false;
  };
  const world = {};
  // Before the world (gate 5)? Unread waits; known, spreading or sold in the world is never a pick.
  const beforeWorld = (o) => {
    if (!worldOn) return true;
    const why = Object.hasOwn(extra.world, o.key) ? extra.world[o.key] : "WORLD_UNREAD";
    if (why) { world[o.key] = why; return false; }
    return true;
  };
  for (const o of h.candidates || []) {
    const q = quietOf(checks[o.key]);
    if (q === "KNOWN") known.push(o.key); else if (q !== "QUIET") unmeasured.push(o.key); else if (!late(o) && beforeWorld(o)) calls.push(row(o, "call"));
  }
  const want = Math.min(rules.maxControls, Math.max(rules.minControls, calls.length));
  const controls = [];
  for (const o of h.controlPool || []) {
    if (controls.length >= want) break;
    if (quietOf(checks[o.key]) === "QUIET" && !late(o) && beforeWorld(o)) controls.push(row(o, "control"));
  }
  return { calls, controls, known, unmeasured, seasonal, old, world };
}

/** The world a pick was written in, as it is kept on the pick: its state and how many countries searched it of those read. */
export const worldMark = (w) => (w && w.state ? { state: String(w.state), searched: Number(w.searched) || 0, measured: Number(w.measured) || 0 } : null);
/** Would this object be a pick by the market's own answer (quiet, not a yearly kind, not an old listing)? The world is read only for these. */
export function marketPasses(o, checks = {}, extra = null, { rules = HUNTER } = {}) {
  if (quietOf(checks[o.key]) !== "QUIET") return false;
  if (extra?.season?.[o.key]?.state === "SEASONAL") return false;
  const age = extra?.age?.[o.key];
  return !(Number.isFinite(age) && age >= rules.clock.oldDays);
}

// The grading rule every pick of a sheet is graded by, written into the sheet before its first day.
//   1 (the trial sheet of 3.12): the stores reached 25, or the market stopped being quiet.
//   2 (from 4.12): its 30-day orders, measured the same way as on the sheet's day, at least doubled;
//     or its stores reached 25 when it had fewer; or the market stopped being quiet.
export const RULE = 2;
const RULE_TEXT = { 1: `hit=${HUNTER.hitStores}stores-or-noise`, 2: `hit=x2orders-or-${HUNTER.hitStores}stores-or-noise` };

/** The sheet's text: one line a pick, sorted, under a header that names the rule. */
export function sheetText(day, picks = [], { rule = RULE } = {}) {
  const lines = picks.map((p) => `${p.key}|${p.role}|${p.at}|${p.stores}|${p.before ?? ""}|${p.orders}|${p.families.join("+") || "-"}|${p.similar ?? ""}|${p.due}${p.base ? `|base=${p.base.stores}/${p.base.orders}` : ""}${p.role === "ahead" ? `|hit=${HUNTER.band.min}stores-to-${IMPULSE.maxPrice}ils-by-due` : ""}${p.via === "picture" ? "|via=name+picture" : ""}${p.world ? `|world=${p.world.state}/${p.world.searched}of${p.world.measured}` : ""}`).sort();
  return [`hunter|v${HUNTER.v}|${day}|${RULE_TEXT[rule] || RULE_TEXT[RULE]}|days=${HUNTER.gradeDays}`, ...lines].join("\n");
}

/** A pick measured by its name on the marketplace (a launch, or a control measured the same way). */
export function nameRow(name, m, role, today, { rules = HUNTER, link = null, door = null, world = null } = {}) {
  const families = role === "launch" ? ["launch", "factories"] : role === "ahead" ? ["launch"] : ["factories"];
  return { ...(worldMark(world) ? { world: worldMark(world) } : {}), key: name, name, role, rule: RULE, gate: GATE, ...(link ? { link } : {}), ...(door ? { door } : {}), at: today, due: addDays(today, role === "ahead" ? AHEAD.days : rules.gradeDays), stores: m.stores, before: null, orders: m.orders, families, similar: m.similar, base: { stores: m.stores, orders: m.orders } };
}

/**
 * The launches that become picks: launched upstream and, on the marketplace, inside the band and
 * quiet (launchVerdict EARLY). One pick a launch, never again while it is open or was picked before.
 */
export function launchPicks(rows = [], sheets = [], today, { rules = HUNTER } = {}) {
  // A story written down before the stores is never picked a second time once they arrive: one claim a story.
  const had = new Set(sheets.flatMap((s) => s.picks || []).filter((p) => p.role === "launch" || p.role === "ahead").map((p) => p.link));
  return rows.filter((r) => r.verdict === "EARLY" && r.m && r.m.d === today && !had.has(r.link))
    .map((r) => nameRow(r.name, r.m, "launch", today, { rules, link: r.link, door: r.door }))
    .sort((a, b) => (a.key < b.key ? -1 : 1));
}

/**
 * The stories that become "before the first store" picks: named from an outside door and, by the whole
 * reading of the marketplace today, ahead of the stores (aheadVerdict AHEAD). One pick a story, ever.
 */
export function aheadPicks(rows = [], sheets = [], today, { rules = HUNTER } = {}) {
  const had = new Set(sheets.flatMap((s) => s.picks || []).filter((p) => p.role === "ahead" || p.role === "launch").map((p) => p.link));
  return rows.filter((r) => r.ahead === "AHEAD" && r.a && r.a.d === today && !had.has(r.link))
    .map((r) => nameRow(r.name, r.a, "ahead", today, { rules, link: r.link, door: r.door }))
    .sort((a, b) => (a.key < b.key ? -1 : 1));
}

/**
 * An ahead pick's grade, never edited after. HIT the first day the same reading finds three or more
 * different stores holding its name at an impulse price (`lead`: the days since it was written). MISS
 * when the stores came at a price over the line, or when its day came and they had not. Open while its
 * day has not come; UNREAD when nothing could be read three days past it.
 */
export function gradeAhead(pick, m = null, today, { rules = HUNTER } = {}) {
  if (!pick || pick.grade || pick.role !== "ahead" || !DAY.test(String(today || "")) || today <= pick.at) return pick;
  const read = m && Number.isFinite(m.stores);
  const lead = Math.round((Date.parse(`${today}T00:00:00Z`) - Date.parse(`${pick.at}T00:00:00Z`)) / 86_400_000);
  if (read && m.stores >= rules.band.min) {
    if (Number.isFinite(m.price) && m.price > 0 && m.price <= IMPULSE.maxPrice) return { ...pick, grade: "HIT", by: "stores", storesAt: m.stores, ordersAt: Number.isFinite(m.orders) ? m.orders : null, priceAt: m.price, lead, gradedOn: today };
    if (Number.isFinite(m.price) && m.price > IMPULSE.maxPrice) return { ...pick, grade: "MISS", by: "price", storesAt: m.stores, priceAt: m.price, gradedOn: today };
  }
  if (today < pick.due) return pick;
  if (read) return { ...pick, grade: "MISS", storesAt: m.stores, gradedOn: today };
  return today > addDays(pick.due, rules.unreadDays) ? { ...pick, grade: "UNREAD", gradedOn: today } : pick;
}

/**
 * Which sheets are trial sheets, and the repair of 4.12. A trial sheet is a SEALED sheet of a day the
 * owner named (stamped before she saw any output); a practice sheet is never one. Until 4.12 the day
 * alone decided, so the practice sheet of 3.12 was marked a trial on the next run and written again,
 * once a run. The repair keeps each day's first practice sheet as it was written, takes the wrong mark
 * off it, and drops the copies the fault wrote after it (none of them graded). Returns what it did.
 */
export function markTrials(sheets = [], trialDays = []) {
  const days = new Set(trialDays);
  const firstPractice = new Set();
  const out = [];
  const repaired = { unmarked: 0, dropped: 0 };
  for (const s of sheets) {
    if (!s.practice) { out.push(days.has(s.d) && !s.trial ? { ...s, trial: true } : s); continue; }
    if (firstPractice.has(s.d)) {
      // A second practice sheet of a day exists only through the fault; a graded one is never dropped.
      if ((s.picks || []).some((p) => p.grade)) out.push(s); else repaired.dropped++;
      continue;
    }
    firstPractice.add(s.d);
    if (s.trial) { const { trial, ...rest } = s; out.push(rest); repaired.unmarked++; } else out.push(s);
  }
  return { sheets: out, repaired };
}

/** How many controls, measured by name, stand beside a day's launch picks. */
export const launchControlsWanted = (launches) => (launches > 0 ? Math.min(4, Math.max(2, launches)) : 0);

/**
 * A practice sheet may gain picks during its own day (a later run the same day that measured a new
 * launch); a pick once written is never changed or removed. A sealed sheet is never touched.
 */
export function addToSheet(sheet, more = []) {
  if (!sheet || !sheet.practice) return sheet;
  const have = new Set((sheet.picks || []).map((p) => `${p.role}|${p.key}`));
  const fresh = more.filter((p) => p && !have.has(`${p.role}|${p.key}`) && have.add(`${p.role}|${p.key}`));
  if (!fresh.length) return sheet;
  const picks = [...sheet.picks, ...fresh];
  return { ...sheet, picks, text: sheetText(sheet.d, picks, { rule: sheet.rule || RULE }) };
}

/** How many different stores sell, today, what a pick's centre describes. */
export function storesNear(centre = [], pool = {}, vectors = {}, { rules = HUNTER } = {}) {
  const shops = new Set();
  let listings = 0;
  let orders = 0;
  for (const e of Object.values(pool || {})) {
    const v = vectors?.[e?.id];
    if (!Array.isArray(v) || !v.length || dot(unit(v), centre) < rules.sim) continue;
    listings++;
    if (e.shop) shops.add(e.shop);
    if (Number.isFinite(Number(e.orders))) orders += Number(e.orders);
  }
  return { stores: shops.size, listings, orders };
}

/**
 * A pick's grade on its day, never edited after: HIT when the stores selling it reached the line or
 * the market stopped being quiet (its name passed the saturation line, or the buzz arrived); MISS
 * when it was read and neither happened; UNREAD when nothing could be read three days past due.
 */
export function gradePick(pick, { stores = null, listings = 0, orders = null, check = null } = {}, today, { rules = HUNTER } = {}) {
  if (!pick || pick.grade || !DAY.test(String(today || "")) || today < pick.due) return pick;
  const q = quietOf(check);
  const two = (pick.rule || 1) >= 2;
  // The base is what the same measurement read on the sheet's day (written on the sheet's line).
  const base = pick.base || { stores: pick.stores, orders: pick.orders };
  if (two && listings > 0 && Number.isFinite(orders) && base.orders > 0 && orders >= 2 * base.orders) return { ...pick, grade: "HIT", by: "orders", ordersAt: orders, storesAt: Number.isFinite(stores) ? stores : null, gradedOn: today };
  if (Number.isFinite(stores) && stores >= rules.hitStores && (!two || base.stores < rules.hitStores)) return { ...pick, grade: "HIT", by: "stores", storesAt: stores, gradedOn: today };
  if (q === "KNOWN") return { ...pick, grade: "HIT", by: check.reason === "BUZZ" ? "buzz" : "listings", storesAt: Number.isFinite(stores) ? stores : null, gradedOn: today };
  if (listings > 0 || q === "QUIET") return { ...pick, grade: "MISS", storesAt: Number.isFinite(stores) ? stores : null, ...(two && Number.isFinite(orders) ? { ordersAt: orders } : {}), gradedOn: today };
  return today > addDays(pick.due, rules.unreadDays) ? { ...pick, grade: "UNREAD", gradedOn: today } : pick;
}

/**
 * The record, each side apart: calls against controls (both measured in the radar's own pool), and
 * launches against their own controls (both measured by name on the marketplace). An edge only once
 * both of its sides have three grades.
 */
export function recordOf(sheets = [], { practice = false, gate = GATE, before = null } = {}) {
  // A trial sheet (sealed before the owner saw any output) is kept and graded, and stays outside the record.
  // A pick counts in the record of the gate it was written under (a pick without one is of gate 1).
  const counted = sheets.filter((s) => !s.trial && Boolean(s.practice) === practice);
  const side = (role) => {
    const all = counted.flatMap((s) => s.picks || []).filter((p) => p.role === role && (before ? (p.gate || 1) < before : (p.gate || 1) === gate));
    const graded = all.filter((p) => p.grade === "HIT" || p.grade === "MISS");
    const hits = graded.filter((p) => p.grade === "HIT").length;
    return { picks: all.length, graded: graded.length, hits, unread: all.filter((p) => p.grade === "UNREAD").length, open: all.filter((p) => !p.grade).length, rate: graded.length ? Math.round((hits / graded.length) * 1000) / 10 : null };
  };
  const call = side("call");
  const control = side("control");
  const launch = side("launch");
  const launchControl = side("launch-control");
  // Before the first store: no control yet, so no edge; the median lead of its hits, in days.
  const ahead = side("ahead");
  const leads = counted.flatMap((s) => s.picks || []).filter((p) => p.role === "ahead" && p.grade === "HIT" && Number.isFinite(p.lead) && (before ? (p.gate || 1) < before : (p.gate || 1) === gate)).map((p) => p.lead).sort((x, y) => x - y);
  ahead.leadDays = leads.length ? leads[Math.floor((leads.length - 1) / 2)] : null;
  const edgeOf = (a, b) => (a.graded >= 3 && b.graded >= 3 ? Math.round((a.rate - b.rate) * 10) / 10 : null);
  return { call, launch, control, launchControl, ahead, edge: edgeOf(call, control), launchEdge: edgeOf(launch, launchControl) };
}

/**
 * What is inside the box, in counts only (the audit of 3.12: "6,000 on paper is still a black box").
 */
export function boxReport({ pool = {}, items = {}, vectors = {}, prelaunch = {}, hauls = {}, shopWords = {}, noise = {} } = {}, today, { rules = HUNTER } = {}) {
  const all = Object.values(pool || {}).filter((e) => e?.id);
  const weekAgo = addDays(today, -rules.weekDays);
  const firsts = all.map((e) => e.first).filter((d) => DAY.test(String(d || ""))).sort();
  const withShop = all.filter((e) => e.shop);
  let two = 0, isNew = 0, established = 0, noHistory = 0, grew = 0, fell = 0;
  for (const e of all) {
    const s = seriesOf(items?.[e.id]);
    if (!s.length) { noHistory++; continue; }
    const age = listingAge(s);
    if (age?.state === "NEW") isNew++; else established++;
    if (s.length < 2) continue;
    two++;
    const a = s[0][1];
    const b = s[s.length - 1][1];
    if (b >= a * 1.1 && b > a) grew++; else if (b <= a * 0.9 && b < a) fell++;
  }
  const ps = Object.values(prelaunch?.ps || {}).map((per) => Object.keys(per || {}).length);
  const sig = Object.values(noise?.sig || {});
  return {
    day: today,
    pool: all.length,
    since: firsts[0] || null,
    firstDays: new Set(firsts).size,
    areas: new Set(all.map((e) => e.category)).size,
    seenThisWeek: all.filter((e) => DAY.test(String(e.first || "")) && e.first > weekAgo).length,
    withStore: withShop.length,
    storeSince: withShop.map((e) => e.first).filter((d) => DAY.test(String(d || ""))).sort()[0] || null,
    stores: new Set(withShop.map((e) => e.shop)).size,
    withVector: all.filter((e) => Array.isArray(vectors?.[e.id]) && vectors[e.id].length).length,
    history: { none: noHistory, newAtFirstReading: isNew, establishedAtFirstReading: established, twoReadings: two, grew, fell },
    refusedAlone: { identity: all.filter((e) => identityRefusal(e.title)).length, seasonal: all.filter((e) => isSeasonal(e.title)).length },
    prelaunch: { days: (prelaunch?.days || []).length, since: (prelaunch?.days || [])[0] || null, names: ps.length, stores3: ps.filter((n) => n >= rules.band.min).length, inBand: ps.filter((n) => n >= rules.band.min && n <= rules.band.max).length },
    hauls: { names: Object.keys(hauls || {}).length },
    shopWords: { days: (shopWords?.days || []).length, pairs: Object.keys(shopWords?.w || {}).filter((w) => w.includes(" ")).length },
    doors: { names: sig.length, two: sig.filter((per) => Object.keys(per || {}).length >= 2).length },
  };
}

/** The lines the public log may print: numbers and dates, never a name, a title or an id. */
export function publicLines({ box, tally, picks, record, sha = null, ots = null, reads = null, sealing = true, clock = null, season = null, launches = null, eyes = null, practiceRecord = null, earlier = null } = {}) {
  const out = [];
  if (box) {
    out.push(`box: ${box.pool} listings since ${box.since} over ${box.firstDays} days, ${box.areas} areas · first seen this week ${box.seenThisWeek}`);
    out.push(`box: with a store id ${box.withStore} (since ${box.storeSince}), ${box.stores} stores · with a title vector ${box.withVector}`);
    out.push(`box: order history none ${box.history.none} · new at first reading ${box.history.newAtFirstReading} · already selling ${box.history.establishedAtFirstReading} · two readings ${box.history.twoReadings} (grew ${box.history.grew}, fell ${box.history.fell})`);
    out.push(`box: refused alone: brand/label/model/kind ${box.refusedAlone.identity} · holiday ${box.refusedAlone.seasonal}`);
    out.push(`box: unsold listings: ${box.prelaunch.days} days since ${box.prelaunch.since}, ${box.prelaunch.names} names, ${box.prelaunch.stores3} with 3+ stores, ${box.prelaunch.inBand} inside the band`);
    out.push(`box: haul names ${box.hauls.names} · shop-domain pairs ${box.shopWords.pairs} over ${box.shopWords.days} days · names from the radar's doors ${box.doors.names} (two doors ${box.doors.two})`);
  }
  if (tally) {
    out.push(`hunt: ${tally.objects} objects · one listing ${tally.single} · under 3 stores ${tally.thin} · over 40 stores ${tally.crowded}`);
    out.push(`hunt: refused: ${REFUSALS.map((r) => `${r} ${tally.refused[r]}`).join(" · ")} · under 50 orders ${tally.cold} · over 800 orders ${tally.sold} · same name twice ${tally.twins}`);
    out.push(`hunt: inside the band ${tally.inBand} · stores jumped ${tally.jumped} · families 0/1/2/3/4: ${[0, 1, 2, 3, 4].map((k) => tally.families[k]).join("/")}`);
    out.push(`hunt: two worlds (a family from outside the marketplace) ${tally.twoWorlds} · two families of the marketplace alone ${tally.oneWorld}`);
    if (tally.customs) out.push(`customs (measured, shown, not counted as a family): ${tally.customsLines} lines that doubled (EU, UK, US) · objects inside the band whose words are near a line: ≥0.3 ${tally.customs[0.3]} · ≥0.4 ${tally.customs[0.4]} · ≥0.5 ${tally.customs[0.5]} · ≥0.6 ${tally.customs[0.6]}`);
  }
  if (reads) out.push(`market: read ${reads.read} of ${reads.asked} · quiet ${reads.quiet} · known ${reads.known} · unread ${reads.unread}`);
  if (clock) out.push(clock.days >= 2 && Number.isFinite(clock.steps) ? `listing-number clock: ${clock.ok ? "proven" : "not proven"} · ${clock.days} days ${clock.from} → ${clock.to} · rose on ${Math.round(clock.steps * 100)}% of the steps · pace ${Math.round(clock.perDay * 1e5) / 1e5} a day` : `listing-number clock: not measured (${clock.days} days)`);
  if (season) out.push(season.trusted === false ? "year-ago reading: failed its own self-check today, so it is not used" : `year-ago reading: asked ${season.asked} · comes back every year ${season.seasonal} · steady ${season.steady} · unmeasured ${season.unmeasured}`);
  if (launches) out.push(`launches upstream (collected, not counted): ${launches.doors.map((d) => `${d.id} ${d.state}${d.state === "OK" ? ` · ${d.entries} in the feed, ${d.fresh} new` : ""}`).join(" · ")} · kept ${launches.kept} over ${launches.days} days`);
  if (launches?.verdicts) out.push(`launches on the marketplace, by their names alone (shown; from gate 4 a pick also needs the picture's word): named ${launches.named} · measured ${launches.measured} · ${Object.entries(launches.verdicts).map(([k, n]) => `${k} ${n}`).join(" · ") || "-"}`);
  if (launches?.ahead) out.push(`before the first store, by their names alone (the store's whole answer for the name, under ${HUNTER.band.min} stores, quiet, an impulse kind; shown, a pick also needs the picture's word): ${Object.entries(launches.ahead).map(([k, n]) => `${k} ${n}`).join(" · ") || "-"}`);
  if (eyes) out.push(`the owner's eye test: marked ${eyes.all} · wow ${eyes.wow} · known ${eyes.known} · junk ${eyes.junk} · wow share ${eyes.wowPct ?? "-"}% (her goal ${eyes.goalPct}%)`);
  if (picks && (picks.seasonal || picks.old)) out.push(`refused after the market: returns every year ${picks.seasonal.length} · old on the market by the clock ${picks.old.length}`);
  if (picks) out.push(`${sealing ? "sheet" : "look only, nothing sealed"}: calls ${picks.calls.length} · controls ${picks.controls.length} · known to the market ${picks.known.length} · waiting for a reading ${picks.unmeasured.length}`);
  if (sha) out.push(`sheet sha256: ${sha}${ots === null ? "" : ` · calendars ${ots}`}`);
  const rec = (r) => `calls ${r.call.hits}/${r.call.graded} graded (${r.call.open} open) · controls ${r.control.hits}/${r.control.graded} (${r.control.open} open) · edge ${r.edge ?? "-"} · launches ${r.launch.hits}/${r.launch.graded} (${r.launch.open} open) · their controls ${r.launchControl.hits}/${r.launchControl.graded} (${r.launchControl.open} open) · launch edge ${r.launchEdge ?? "-"}${r.ahead ? ` · before the first store ${r.ahead.hits}/${r.ahead.graded} (${r.ahead.open} open${r.ahead.leadDays === null ? "" : `, median lead ${r.ahead.leadDays} days`})` : ""}`;
  if (tally?.notImpulse) out.push(`impulse gate (price to ₪${IMPULSE.maxPrice}; never tech, a thing worn by size or type, a part): refused ${tally.refused.not_impulse} · price ${tally.notImpulse.price} · no price read ${tally.notImpulse.unpriced} · tech ${tally.notImpulse.tech} · garments, shoes and wigs ${tally.notImpulse.wardrobe} · parts and tools ${tally.notImpulse.parts}`);
  if (record) out.push(`sealed record: ${rec(record)}`);
  if (practiceRecord) out.push(`practice record (kept and graded, never stamped): ${rec(practiceRecord)}`);
  if (earlier) out.push(`picks written under an earlier gate (before the impulse gate of 4.12 or before the eye; kept, graded on their day, counted apart): ${rec(earlier)}`);
  return out;
}
