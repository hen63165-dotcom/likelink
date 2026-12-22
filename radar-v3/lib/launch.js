// 🚀 The launch door (דלת ההשקות; the owner, 9.12, over a viral reel of a luxury house's blue blush the radar never
// saw: "the radar must catch everything — when I see another post about anything, the radar already sealed it long
// ago"). Some of the biggest trends are born in a big house's launch, not in a factory: the radar's other doors
// (AliExpress orders, haul videos, search boxes) meet them only after the videos explode, and the radar never names a
// brand. This door reads the launches and seals the one thing the radar may say: "the look-alike is coming" — the
// product's look in plain words (a colour, a finish, a shape + the kind of thing), never the house's name.
//
//   1. Each morning the runner reads two open doors: the world's news of the last week (GDELT, free, no key; launch
//      words with beauty and fashion nouns) and Google's public search box after each house's name (robots.txt first).
//   2. A launch phrase is a title or completion that names a house (recognised here, never stored or printed) and a
//      kind of thing with at least one plain describing word before it: "blue blush", "jelly sandals". A bare noun
//      ("lipstick") is too wide to be a look and is left out. The phrase keeps only plain words; the house is gone.
//   3. A call is a phrase that at least two different sources named within 7 days (two news sites, or the news and the
//      box). The store's own count of AliExpress listings for the phrase is read that morning as the base; a phrase
//      already over the radar's saturation line (2,000 listings) is the market's already, never a call.
//   4. Beside the calls, a control of as many phrases (at least one) that only ONE source named, in the day's hash
//      order, read the same way. Calls and controls are sealed together (the day's SHA-256 in the public run log)
//      before any outcome.
//   5. The grade, written before the first sheet: at 14 and 28 days the listings for each phrase are read again; the
//      look-alike ARRIVED when they reached max(1.5 × base, base + 30). The door works only when, at a horizon, ≥ 20
//      calls and ≥ 20 controls are graded, the calls arrived in a larger share and a one-sided Fisher exact test
//      gives p ≤ 0.05. Every grade is kept as read, misses included; a reading 3 days past due is UNREAD, never quiet.
// Look only: the book lives in the hunter's encrypted files; nothing is posted or shown on the site. Pure: no network.
import { fisherGreater } from "./race.js";

export const LAUNCH = Object.freeze({
  version: "launch-1.0",
  windowDays: 7,
  minSources: 2,
  maxCalls: 6,
  maxControls: 6,
  saturated: 2000, // the radar's own saturation line (SATURATION.maxSimilar)
  horizons: Object.freeze([14, 28]),
  slack: 3,
  arriveRatio: 1.5,
  arrivePlus: 30,
  minGraded: 20,
  p: 0.05,
  keepDays: 120,
  watchEvery: 7, // after a seal, each phrase is read again every week until the market fills (the lead to saturation)
  watchDays: 90,
  // Google's box is asked in every country where trends start or land (the owner, 9.12: "worldwide, so we never see
  // such posts again before the radar"): the US every morning for every house, the others each morning for a quarter
  // of the houses in turn, so every house is asked in every country every four days.
  countries: Object.freeze(["us", "gb", "fr", "it", "de", "es", "kr", "jp", "br", "ae", "il", "au", "in"]),
  slices: 4,
  birthBase: 200, // a seal whose base is under this many listings was sealed at birth
});

// The houses whose launches the door reads. Recognised only: a house's name is never kept in a phrase, the book, the
// log or anything shown. Beauty, fashion, accessories and design houses whose launches the world copies.
export const HOUSES = Object.freeze([
  "dior", "chanel", "ysl", "saint laurent", "yves saint laurent", "prada", "miu miu", "gucci", "louis vuitton", "hermes", "hermès",
  "celine", "céline", "loewe", "bottega veneta", "balenciaga", "fendi", "valentino", "givenchy", "burberry", "versace", "jacquemus",
  "the row", "alaïa", "alaia", "coach", "michael kors", "tory burch", "marc jacobs", "tom ford", "armani", "lancome", "lancôme",
  "estee lauder", "estée lauder", "clinique", "mac cosmetics", "nars", "charlotte tilbury", "rare beauty", "fenty", "fenty beauty",
  "glossier", "rhode", "summer fridays", "sol de janeiro", "huda beauty", "benefit", "too faced", "urban decay", "kylie cosmetics",
  "laneige", "dyson", "stanley", "skims", "zara", "h&m", "mango", "uniqlo", "nike", "adidas", "new balance", "on running", "hoka",
  "lululemon", "alo yoga", "crocs", "ugg", "birkenstock", "pandora", "swarovski", "tiffany", "cartier", "van cleef", "rolex", "casio",
  "le creuset", "smeg", "apple", "samsung",
  // collectible and toy lines whose launches and collaborations go viral (the owner, 9.12: a fashion house's doll
  // collaboration). Their characters are never a dupe (storeGate characterRefusal); only a plain look is ever named.
  "cult gaia", "bratz", "barbie", "pop mart", "labubu", "jellycat", "sonny angel", "smiski", "squishmallows", "owala", "stanley cup",
].map((h) => h.toLowerCase()));

// The kinds of thing a look-alike can be made of (singular and plural forms read alike).
export const NOUNS = Object.freeze([
  "blush", "lipstick", "lip gloss", "lip oil", "lip balm", "lip liner", "mascara", "eyeliner", "eyeshadow", "palette", "highlighter",
  "bronzer", "foundation", "concealer", "primer", "setting spray", "nail polish", "perfume", "fragrance", "body mist", "serum",
  "cushion", "powder", "bag", "handbag", "tote", "clutch", "backpack", "wallet", "sneaker", "trainer", "loafer", "boot", "sandal",
  "slipper", "ballet flat", "mule", "heel", "clog", "sunglasses", "glasses", "watch", "bracelet", "necklace", "earring", "ring",
  "charm", "keychain", "hair clip", "claw clip", "headband", "scarf", "beanie", "cap", "hat", "jacket", "coat", "cardigan",
  "sweater", "hoodie", "dress", "skirt", "jeans", "trousers", "pants", "leggings", "tumbler", "bottle", "mug", "lamp", "candle",
  "phone case", "earbuds", "headphones", "doll", "bag charm", "plush", "figure", "blind box",
]);

// Plain describing words a look can be told by: colours, finishes, materials, shapes. A phrase keeps only these.
export const DESCRIBERS = Object.freeze([
  "blue", "ice", "icy", "baby", "pink", "red", "cherry", "burgundy", "wine", "plum", "purple", "lilac", "lavender", "green", "sage",
  "mint", "olive", "yellow", "butter", "orange", "coral", "peach", "nude", "brown", "chocolate", "mocha", "beige", "cream", "ivory",
  "white", "black", "grey", "gray", "silver", "gold", "golden", "chrome", "metallic", "holographic", "iridescent", "pearl", "pastel",
  "neon", "clear", "transparent", "jelly", "glossy", "matte", "shimmer", "glitter", "sparkly", "satin", "velvet", "suede", "leather",
  "patent", "quilted", "woven", "knit", "crochet", "fur", "faux fur", "shearling", "fluffy", "puffy", "padded", "mini", "micro",
  "oversized", "chunky", "slim", "square", "round", "oval", "heart", "bow", "star", "flower", "floral", "striped", "plaid", "leopard",
  "zebra", "cow", "animal print", "liquid", "cream", "stick", "balm", "gel", "tinted", "color changing", "colour changing", "ph",
  "mood", "glow", "dewy", "jelly", "cloud", "pillow", "platform", "wedge", "pointed", "slingback", "mesh", "strappy", "cargo", "wide",
  "barrel", "flared", "cropped", "pleated", "ribbed", "cable", "charm", "chain", "hoop", "pendant", "tennis", "signet", "stackable",
  "fuzzy", "furry", "plushie", "wooden", "bamboo", "rattan", "acrylic", "beaded",
  "newspaper", "print", "printed", "rosy", "rose", "blushing", "sheer", "frosted", "crystal", "studded", "beaded", "raffia", "straw",
]);

const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const HOUSE_RE = new RegExp(`(?<![\\p{L}\\d])(${[...HOUSES].sort((a, b) => b.length - a.length).map(esc).join("|")})(?![\\p{L}\\d])`, "iu");
const NOUN_RE = new RegExp(`(?<![\\p{L}\\d])(${[...NOUNS].sort((a, b) => b.length - a.length).map(esc).join("|")})(?:e?s)?(?![\\p{L}\\d])`, "iu");
const DESC = new Set(DESCRIBERS);
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const daysBetween = (a, b) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000);
const addDays = (d, n) => new Date(Date.parse(`${d}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

/** True when the text names one of the houses (the name itself is never returned). */
export function namesHouse(text = "") {
  return HOUSE_RE.test(String(text));
}

/**
 * The look's plain phrase in a launch title or completion: up to two describing words right before the kind of thing
 * ("color changing" and "faux fur" count as one), then the kind in the singular. Null when the text names no house,
 * no kind, or no describing word before the kind, or when the phrase itself would name a house.
 */
export function dupePhrase(text = "") {
  const s = String(text).toLowerCase().normalize("NFKC").replace(/[’'"“”‘]/g, "").replace(/[^\p{L}\p{N}&\s-]/gu, " ").replace(/\s+/g, " ").trim();
  if (!namesHouse(s)) return null;
  const m = NOUN_RE.exec(s);
  if (!m) return null;
  const noun = m[1].toLowerCase();
  const before = s.slice(0, m.index).trim().split(" ").filter(Boolean);
  const kept = [];
  let i = before.length - 1;
  while (i >= 0 && kept.length < 2) {
    const two = i >= 1 ? `${before[i - 1]} ${before[i]}` : null;
    if (two && DESC.has(two)) { kept.unshift(two); i -= 2; continue; }
    if (DESC.has(before[i])) { kept.unshift(before[i]); i -= 1; continue; }
    break;
  }
  if (!kept.length) return null;
  const phrase = `${kept.join(" ")} ${noun}`.replace(/\s+/g, " ").trim();
  return namesHouse(phrase) ? null : phrase;
}

/**
 * The morning's signals: news articles [{ title, domain, d }] and box answers [{ q, completions: [...], d }] → one
 * signal per (phrase, source, day). A news site is its own source; the search box is one source.
 */
export function launchSignals({ articles = [], boxes = [] } = {}) {
  const out = [];
  for (const a of Array.isArray(articles) ? articles : []) {
    const key = dupePhrase(a?.title);
    if (key && DAY.test(String(a?.d))) out.push({ key, source: `news:${String(a.domain || "?").toLowerCase()}`, d: a.d });
  }
  for (const b of Array.isArray(boxes) ? boxes : []) {
    for (const c of Array.isArray(b?.completions) ? b.completions : []) {
      const key = dupePhrase(c);
      // A completion that asks for a dupe is people already looking for the look-alike: its own source.
      // Each country's box is its own source, so the same look typed in two countries is two sources.
      const where = b?.gl && b.gl !== "us" ? `:${String(b.gl).toLowerCase()}` : "";
      if (key && DAY.test(String(b?.d))) out.push({ key, source: `${/\bdupes?\b/i.test(String(c)) ? "box-dupe" : "box"}${where}`, d: b.d });
    }
  }
  return out;
}

// 🗂️ The trend register (מרשם הטרנדים; the owner, 9.12: "remove that rule — every post like the ones I showed you
// must already be sealed on the radar"). Beside the graded study above, the hunter now keeps EVERY launch it reads,
// with its full name — the house included (a brand copy is never sold or posted; naming a trend is not copying it) —
// from ONE source up, with or without a describing word. Each name's first day is stamped once and never moved, and
// each morning's new names are sealed together (the day's SHA-256 in the public log, the names inside the encrypted
// book), so the owner can ask later "when did the radar have it?" and get a day nobody can move.

const HOUSE_ALL = new RegExp(HOUSE_RE.source, "giu");

/** A launch's full name: the houses it names (a collaboration keeps both) + its look or its kind. Null without both. */
export function trendName(text = "") {
  const s = String(text).toLowerCase().normalize("NFKC").replace(/[’'"“”‘]/g, "").replace(/[^\p{L}\p{N}&\s-]/gu, " ").replace(/\s+/g, " ").trim();
  const houses = [...new Set([...s.matchAll(HOUSE_ALL)].map((m) => m[1].toLowerCase()))];
  if (!houses.length) return null;
  const m = NOUN_RE.exec(s);
  if (!m) return null;
  const look = dupePhrase(s) || m[1].toLowerCase();
  return `${houses.join(" x ")} ${look}`.replace(/\s+/g, " ").trim();
}

/** Every name in the morning's reading, one source each (a news site, or a country's box). */
export function trendMentions({ articles = [], boxes = [] } = {}) {
  const out = [];
  for (const a of Array.isArray(articles) ? articles : []) {
    const name = trendName(a?.title);
    if (name && DAY.test(String(a?.d))) out.push({ name, look: dupePhrase(a.title), source: `news:${String(a.domain || "?").toLowerCase()}`, d: a.d });
  }
  for (const b of Array.isArray(boxes) ? boxes : []) {
    for (const c of Array.isArray(b?.completions) ? b.completions : []) {
      const name = trendName(c);
      if (name && DAY.test(String(b?.d))) out.push({ name, look: dupePhrase(c), source: `box:${String(b.gl || "us").toLowerCase()}`, d: b.d });
    }
  }
  return out;
}

/**
 * Adds today's mentions to the register { name: { first, sources: [..], look, last } }; a name's first day is never
 * moved. Returns the register and the names first seen today (sorted), which are sealed together.
 */
export function registerTrends(register = {}, mentions = [], today) {
  const out = { ...(register && typeof register === "object" ? register : {}) };
  const fresh = new Set();
  for (const m of Array.isArray(mentions) ? mentions : []) {
    const prev = out[m.name];
    if (!prev) { out[m.name] = { first: today, sources: [m.source], look: m.look || null, last: today }; fresh.add(m.name); continue; }
    const sources = prev.sources.includes(m.source) ? prev.sources : [...prev.sources, m.source].slice(-40);
    out[m.name] = { ...prev, sources, look: prev.look || m.look || null, last: today };
  }
  return { register: out, fresh: [...fresh].sort() };
}

/** The exact text sealed for a morning's new names. */
export function registerSealText(today, names = []) {
  return [`trends|${today}`, ...[...names].sort()].join("\n");
}

/** The owner's question "did the radar have it?": names holding every word asked, oldest first. */
export function findTrend(register = {}, words = "") {
  const want = String(words).toLowerCase().split(/\s+/).filter((w) => w.length >= 2);
  if (!want.length) return [];
  return Object.entries(register || {})
    .filter(([name]) => want.every((w) => name.includes(w)))
    .map(([name, r]) => ({ name, first: r.first, sources: r.sources.length, look: r.look, base: Number.isFinite(r.base) ? r.base : null }))
    .sort((a, b) => (a.first < b.first ? -1 : 1));
}

/** The houses a country's box is asked about today: all of them in the US, a rotating quarter elsewhere. */
export function housesFor(gl, today, { rules = LAUNCH, houses = HOUSES } = {}) {
  if (gl === "us") return [...houses];
  const day = Math.floor(Date.parse(`${today}T00:00:00Z`) / 86_400_000);
  const part = ((day % rules.slices) + rules.slices) % rules.slices;
  return houses.filter((_, i) => i % rules.slices === part);
}

/** Signals kept for the window (the book's `signals`), newest first, older than the window dropped. */
export function mergeSignals(kept = [], fresh = [], today, { rules = LAUNCH } = {}) {
  const seen = new Set();
  const out = [];
  for (const s of [...(Array.isArray(fresh) ? fresh : []), ...(Array.isArray(kept) ? kept : [])]) {
    if (!s?.key || !DAY.test(String(s.d)) || daysBetween(s.d, today) > rules.windowDays || daysBetween(s.d, today) < 0) continue;
    const id = `${s.key}|${s.source}|${s.d}`;
    if (seen.has(id)) continue;
    seen.add(id);
    out.push({ key: s.key, source: s.source, d: s.d });
  }
  return out;
}

/** FNV-1a 32-bit (the day's hash order for the control, the same as the hunter's other controls). */
function fnv(s) {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i += 1) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return h;
}

/**
 * Today's candidates: phrases named by ≥ minSources different sources in the window (calls, most sources first) and
 * phrases named by exactly one (the control pool, in the day's hash order). Phrases already in the book are skipped.
 */
export function launchCandidates(signals = [], book = {}, today, { rules = LAUNCH } = {}) {
  const taken = new Set(Object.values(book?.sheets || {}).flatMap((sh) => (sh.entries || []).map((e) => e.key)));
  const by = new Map();
  for (const s of Array.isArray(signals) ? signals : []) {
    if (!s?.key || taken.has(s.key)) continue;
    if (!by.has(s.key)) by.set(s.key, new Set());
    by.get(s.key).add(s.source);
  }
  const calls = [...by.entries()].filter(([, src]) => src.size >= rules.minSources)
    .sort((a, b) => b[1].size - a[1].size || (a[0] < b[0] ? -1 : 1)).slice(0, rules.maxCalls).map(([key, src]) => ({ key, sources: src.size }));
  const singles = [...by.entries()].filter(([, src]) => src.size === 1).map(([key]) => key)
    .sort((a, b) => fnv(`launch|${today}|${a}`) - fnv(`launch|${today}|${b}`));
  return { calls, singles };
}

/**
 * Today's sheet from the candidates and the base listing counts read this morning ({ phrase: count | null }). A phrase
 * whose base could not be read waits (left out today); one already over the saturation line is the market's already.
 */
export function launchSheet(today, { calls = [], singles = [] } = {}, bases = {}, { rules = LAUNCH } = {}) {
  const ok = (k) => Number.isFinite(Number(bases[k])) && bases[k] !== null && Number(bases[k]) <= rules.saturated;
  const entries = calls.filter((c) => ok(c.key)).map((c) => ({ key: c.key, role: "call", sources: c.sources, base: Number(bases[c.key]) }));
  const n = Math.max(1, Math.min(rules.maxControls, entries.length || 1));
  for (const k of singles) {
    if (entries.filter((e) => e.role === "control").length >= n) break;
    if (ok(k)) entries.push({ key: k, role: "control", sources: 1, base: Number(bases[k]) });
  }
  const saturated = calls.filter((c) => Number(bases[c.key]) > rules.saturated).length;
  const unread = calls.filter((c) => !(Number.isFinite(Number(bases[c.key])) && bases[c.key] !== null)).length;
  return { d: today, version: rules.version, entries, saturated, unread };
}

/** The exact text sealed for a sheet (its SHA-256 is printed in the public log before any outcome). */
export function launchSheetText(sheet) {
  return [`launch|${sheet.d}|${sheet.version}`, ...(sheet.entries || []).map((e) => `${e.role}|${e.key}|${e.base}`)].join("\n");
}

/** The phrases due for a reading today: each entry at each horizon, from its due day until the slack runs out. */
export function launchDue(book = {}, today, { rules = LAUNCH } = {}) {
  const out = new Set();
  for (const sh of Object.values(book?.sheets || {})) {
    for (const e of sh.entries || []) {
      for (const h of rules.horizons) {
        const due = addDays(sh.d, h);
        const late = daysBetween(due, today);
        if (late >= 0 && late <= rules.slack && !(e.grades && e.grades[h])) out.add(e.key);
      }
      // The weekly watch until the market fills: the day the listings cross the saturation line is the lead's end.
      const age = daysBetween(sh.d, today);
      const lastRead = e.lastRead || sh.d;
      if (!e.saturatedOn && age > 0 && age <= rules.watchDays && daysBetween(lastRead, today) >= rules.watchEvery) out.add(e.key);
    }
  }
  return [...out];
}

/** One entry's grade at a horizon from a listing count. */
export function launchGrade(e, listings, { rules = LAUNCH } = {}) {
  if (!(Number.isFinite(Number(listings)) && listings !== null)) return null;
  const line = Math.max(e.base * rules.arriveRatio, e.base + rules.arrivePlus);
  return Number(listings) >= line ? "ARRIVED" : "QUIET";
}

/** Grades the due entries from today's readings ({ phrase: count }); a horizon past its slack unread is UNREAD. */
export function gradeLaunches(book = {}, readings = {}, today, { rules = LAUNCH } = {}) {
  const sheets = {};
  for (const [d, sh] of Object.entries(book?.sheets || {})) {
    sheets[d] = { ...sh, entries: (sh.entries || []).map((e) => {
      const grades = { ...(e.grades || {}) };
      for (const h of rules.horizons) {
        if (grades[h]) continue;
        const due = addDays(sh.d, h);
        const late = daysBetween(due, today);
        if (late < 0) continue;
        const g = launchGrade(e, readings[e.key], { rules });
        if (g) grades[h] = { g, n: Number(readings[e.key]), d: today };
        else if (late > rules.slack) grades[h] = { g: "UNREAD", d: today };
      }
      const n = readings[e.key];
      const read = Number.isFinite(Number(n)) && n !== null;
      const saturatedOn = e.saturatedOn || (read && Number(n) > rules.saturated ? today : null);
      return { ...e, grades, ...(read ? { lastRead: today, last: Number(n) } : {}), ...(saturatedOn ? { saturatedOn } : {}) };
    }) };
  }
  return { ...book, sheets };
}

/** Drops sheets older than keepDays. */
export function pruneLaunches(book = {}, today, { rules = LAUNCH } = {}) {
  const sheets = Object.fromEntries(Object.entries(book?.sheets || {}).filter(([d]) => daysBetween(d, today) <= rules.keepDays));
  return { ...book, sheets };
}

/** The rule's tables per horizon: calls and controls graded and arrived, Fisher's one-sided p, and the verdict. */
export function launchTables(book = {}, { rules = LAUNCH } = {}) {
  const out = {};
  for (const h of rules.horizons) {
    const t = { call: { graded: 0, arrived: 0 }, control: { graded: 0, arrived: 0 } };
    for (const sh of Object.values(book?.sheets || {})) {
      for (const e of sh.entries || []) {
        const g = e.grades?.[h]?.g;
        if (g !== "ARRIVED" && g !== "QUIET") continue;
        t[e.role].graded += 1;
        if (g === "ARRIVED") t[e.role].arrived += 1;
      }
    }
    const p = t.call.graded && t.control.graded ? fisherGreater(t.call.arrived, t.call.graded, t.control.arrived, t.control.graded) : null;
    const enough = t.call.graded >= rules.minGraded && t.control.graded >= rules.minGraded;
    const larger = t.call.graded && t.control.graded && t.call.arrived / t.call.graded > t.control.arrived / t.control.graded;
    out[h] = { ...t, p, works: Boolean(enough && larger && p !== null && p <= rules.p), enough };
  }
  return out;
}

/**
 * The lead, measured: for every call sealed at birth (base under birthBase listings) whose phrase later crossed the
 * saturation line, the days from the seal to the first weekly reading over the line (a floor: the crossing happened
 * within the week before). Calls still under the line are counted apart, never given a lead.
 */
export function launchLeads(book = {}, { rules = LAUNCH } = {}) {
  const leads = [];
  let atBirth = 0;
  let open = 0;
  for (const sh of Object.values(book?.sheets || {})) {
    for (const e of sh.entries || []) {
      if (e.role !== "call" || !(Number(e.base) < rules.birthBase)) continue;
      atBirth += 1;
      if (e.saturatedOn) leads.push(daysBetween(sh.d, e.saturatedOn));
      else open += 1;
    }
  }
  leads.sort((a, b) => a - b);
  const median = leads.length ? (leads.length % 2 ? leads[(leads.length - 1) / 2] : (leads[leads.length / 2 - 1] + leads[leads.length / 2]) / 2) : null;
  return { atBirth, saturated: leads.length, open, median };
}

// ⏱️ The register's own clock (9.12, the owner: "make it happen from now"): a lead can only be measured after the
// market fills, so the more looks the radar follows, the sooner it is measured. Every look the register sealed with
// its base at or under the saturation line is read again every `everyDays` days (oldest first, ≤ `perRun` a morning,
// ≤ `days` after its seal), and the first day its listings pass the line is stamped once: the measured days the radar
// had it before the market filled. A look already over the line on its first day is never counted (it was late).
export const LOOK_WATCH = Object.freeze({ everyDays: 3, perRun: 25, days: 90, keepReads: 30 });

/** The looks to follow, from the register: { look: { first, base, reads: [{ d, n }], fullOn } }. */
export function syncLooks(looks = {}, register = {}, { rules = LAUNCH } = {}) {
  const out = { ...(looks && typeof looks === "object" ? looks : {}) };
  for (const v of Object.values(register || {})) {
    const look = v?.look;
    if (!look || out[look] || !Number.isFinite(Number(v.base)) || Number(v.base) > rules.saturated) continue;
    out[look] = { first: v.first, base: Number(v.base), reads: [], fullOn: null };
  }
  return out;
}

/** The looks due a reading today, oldest reading first. */
export function looksDue(looks = {}, today, { watch = LOOK_WATCH } = {}) {
  return Object.entries(looks || {})
    .filter(([, v]) => !v.fullOn && daysBetween(v.first, today) <= watch.days)
    .map(([look, v]) => ({ look, last: v.reads?.length ? v.reads[v.reads.length - 1].d : v.first }))
    .filter((x) => daysBetween(x.last, today) >= watch.everyDays)
    .sort((a, b) => (a.last < b.last ? -1 : a.last > b.last ? 1 : a.look.localeCompare(b.look)))
    .slice(0, watch.perRun)
    .map((x) => x.look);
}

/** Today's readings in; the crossing day stamped once. An unread look (null) waits for the next morning. */
export function recordLooks(looks = {}, counts = {}, today, { rules = LAUNCH, watch = LOOK_WATCH } = {}) {
  const out = { ...looks };
  for (const [look, n] of Object.entries(counts || {})) {
    const v = out[look];
    if (!v || !Number.isFinite(Number(n)) || n === null) continue;
    const reads = [...(v.reads || []).filter((r) => r.d !== today), { d: today, n: Number(n) }].slice(-watch.keepReads);
    out[look] = { ...v, reads, fullOn: v.fullOn || (Number(n) > rules.saturated ? today : null) };
  }
  return out;
}

/** The measured lead: looks followed, crossed (with the median days from the seal), still under, past the watch. */
export function lookLeads(looks = {}, today, { watch = LOOK_WATCH } = {}) {
  const days = [];
  let under = 0, ended = 0, read = 0;
  for (const v of Object.values(looks || {})) {
    if (v.reads?.length) read += 1;
    if (v.fullOn) days.push(daysBetween(v.first, v.fullOn));
    else if (daysBetween(v.first, today) > watch.days) ended += 1;
    else under += 1;
  }
  days.sort((a, b) => a - b);
  const median = days.length ? (days.length % 2 ? days[(days.length - 1) / 2] : (days[days.length / 2 - 1] + days[days.length / 2]) / 2) : null;
  return { followed: Object.keys(looks || {}).length, read, crossed: days.length, median, under, ended };
}

// 📒 The misses ledger (יומן הפספוסים): every trend the owner saw that the radar had not sealed, kept with the day she
// saw it, what the radar had, and the door that should have named it. A door is judged by the misses it would have
// caught, never only by its own picks. Data, read by the tests and the run's log.
export const MISSES = Object.freeze([
  Object.freeze({ seen: "2026-12-09", what: "a luxury house's blue blush, viral on Instagram", radar: "no sealed call; 15 plain blush listings, none blue or colour-changing", door: "launch" }),
  Object.freeze({ seen: "2026-12-09", what: "a fashion house's collaboration with a doll line: fuzzy fashion dolls sold as the next big collectible", radar: "no sealed call; no plain fashion-doll charm on AliExpress (8.12 search)", door: "launch (collaborations)" }),
  Object.freeze({ seen: "2026-12-07", what: "a watch every celebrity in Israel wore for weeks before a fan page called it a trend", radar: "no sealed call", door: "birth (Israel's boxes, 8.12)" }),
  Object.freeze({ seen: "2026-12-22", what: "a branded squishy stress ball Americans queue for, reported in Israel as the next craze after the collectible monster doll", radar: "no sealed call; 13 squishy kinds watched since 14.11, all already at their peak or steady; the name itself sealed nowhere", door: "scarcity (the search box after restock / where to buy, 22.12)" }),
]);
