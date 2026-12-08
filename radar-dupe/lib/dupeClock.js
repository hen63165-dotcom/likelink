// ⏱️ The dupe clock (שעון הדיופ), a radar of its own (the owner, 8.12, over a fashion post of a bamboo cage bag
// with fur doll charms hanging on it: "a separate radar only for this, it does not touch the radar"). Nothing here
// reads or writes Radar V1, V2 or the hunter; it has its own files, state, release, workflow and page.
//
// What it reads: the fashion press's own feeds (RSS/Atom, each after its robots.txt), every morning. What it keeps:
// only the LOOK a story names — up to two plain lowercase words before a kind of thing ("bamboo cage bag",
// "plush bag charm") — never a brand, a character or a person: a capitalised word is a name and stops the look, and
// the site's brand lists refuse the rest. A look is born when at least two different outlets name it within a week
// and none named it before (after a week of memory). That morning it is sealed with the number of AliExpress
// listings for its own words (a SHA-256 printed in the public run log and sent to the OpenTimestamps calendars),
// shown on the site first (open when ≤ 2,000 listings, the owner's saturation line), and graded at 7 and 14 days:
// FILLED when its listings grew ≥ 25% (the sellers piled in after the press), else STAYED.
//
// THE RULE, written before the first sheet: beside each morning's born looks it seals a control — looks only one
// outlet named that week, in the day's hash order, as many as the calls (at least one) — measured and graded the
// same way. The clock leads only when its looks filled more often than the control on more graded mornings than
// they lost, two-sided sign test p ≤ 0.05. Every miss is kept. Pure: no network, no file.
import { signTest } from "../../src/lib/growth/radarBacktest.js";
import { brandWord } from "../../src/lib/growth/deals.js";
import { MORE_BRANDS, moreBrandName } from "../../src/lib/growth/storeGate.js";

export const DUPE = Object.freeze({
  v: 1,
  minOutlets: 2, // different outlets naming the look within the window
  windowDays: 7,
  warmupDays: 7, // memory before a look can be called new
  memoryDays: 90,
  maxCalls: 8, // looks sealed a morning
  open: 2000, // the owner's saturation line: listings at or under it read open
  lines: Object.freeze({ 7: 25, 14: 25 }), // % growth of the look's listings that reads FILLED
  horizons: Object.freeze([7, 14]),
  slack: 3, // days past due a reading still grades
  minBase: 20, // a base under this is read as this (a jump from 2 to 3 listings says nothing)
  alpha: 0.05,
  keepSheets: 120,
});

const DAY = /^\d{4}-\d{2}-\d{2}$/;
export const addDays = (d, n) => new Date(Date.parse(`${d}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

// Kinds of things people wear and carry (singular). Two-word kinds first.
const KIND2 = ["bag charm", "phone charm", "key ring", "claw clip", "hair clip", "ballet flat", "mary jane", "maxi skirt", "mini skirt", "bucket hat", "tote bag", "shoulder bag", "crossbody bag", "belt bag", "tennis bracelet", "hoop earring", "cargo pant", "track pant", "puffer jacket", "trench coat", "slip dress"];
const KIND1 = ["charm", "keychain", "keyring", "handbag", "bag", "tote", "clutch", "purse", "backpack", "pouch", "wallet", "sneaker", "trainer", "boot", "loafer", "flat", "mule", "sandal", "slipper", "heel", "clog", "earring", "necklace", "bracelet", "ring", "anklet", "choker", "brooch", "pendant", "barrette", "headband", "scrunchie", "bow", "scarf", "hat", "beanie", "cap", "balaclava", "sunglass", "belt", "jacket", "coat", "cardigan", "sweater", "hoodie", "skirt", "dress", "jean", "pant", "trouser", "legging", "corset", "vest", "blazer", "shirt", "bikini", "swimsuit", "pajama", "sock", "glove", "mitten", "plush", "doll", "lamp", "mug", "candle", "case"];
const KINDS2 = new Set(KIND2);
const KINDS1 = new Set(KIND1);
// Words that describe nothing of the look.
// "-ing" words that do describe a look.
const LOOK_ING = new Set(["sparkling", "shimmering", "quilted"]);
const STOP = new Set(["additional", "free", "gorgeous", "little", "brand", "make", "five", "six", "seven", "eight", "nine", "ten", "three", "four", "matching", "chic", "pretty", "beautiful", "stunning", "amazing", "lovely", "nice", "fancy", "fabulous", "elegant", "comfortable", "comfy", "cozy", "warm", "everyday", "practical", "functional", "versatile", "timeless", "essential", "simple", "basic", "favourite", "fave", "cute", "sexy", "hot", "cold", "old", "young", "real", "true", "full", "half", "whole", "entire", "extra", "special", "unique", "rare", "different", "similar", "certain", "several", "few", "lot", "lots", "plenty", "enough", "less", "least", "minimal", "maximal", "dream", "dreamy", "ultimate", "ideal", "smart", "clever", "easy", "hard", "quick", "fast", "slow", "high", "low", "long", "short", "wide", "narrow", "thick", "thin", "heavy", "light", "large", "huge", "tiny", "giant", "the", "a", "an", "new", "this", "that", "these", "those", "best", "our", "your", "my", "and", "or", "with", "for", "of", "in", "on", "to", "its", "her", "his", "their", "every", "more", "most", "perfect", "favorite", "favourite", "top", "latest", "viral", "trendy", "trending", "it", "is", "are", "be", "was", "one", "two", "all", "any", "some", "just", "very", "so", "big", "small", "good", "great", "next", "first", "last", "only", "own", "same", "other", "such", "cool", "fun", "how", "why", "what", "who", "which", "s", "season", "fall", "spring", "summer", "winter", "holiday", "christmas", "gift", "gifts", "designer", "luxury", "cheap", "affordable", "under", "over", "about", "from", "as", "at", "by", "also", "like", "go", "it's", "we", "you", "they", "if", "has", "have", "had", "get", "got", "wear", "wearing", "worn", "shop", "shopping", "buy", "sale", "deal", "deals", "editor", "editors", "celebrity", "celebrities", "star", "stars", "street", "style", "styles", "look", "looks", "outfit", "outfits", "trend", "trends", "item", "items", "piece", "pieces", "collection", "collab", "collaboration", "launch", "drop", "dropped", "release", "limited", "edition", "official", "original", "dupe", "dupes", "fake", "real", "inspired", "version", "classic", "iconic", "signature", "staple", "musthave", "must", "have", "everyone", "everybody", "people", "women", "woman", "men", "man", "kids", "girls", "boys", "her", "his", "say", "says", "said", "see", "seen", "will", "can", "could", "would", "should", "not", "no", "never", "into", "out", "up", "down", "back", "off", "now", "then", "than", "too", "much", "many", "even", "still", "yet", "ever", "really", "already", "always", "again", "here", "there", "where", "when", "while"]);

const singular = (w) => {
  if (w.length > 4 && w.endsWith("ies")) return `${w.slice(0, -3)}y`;
  if (w.length > 4 && /(ches|shes|sses|xes)$/.test(w)) return w.slice(0, -2);
  if (w === "glasses" || w === "sunglasses") return w.replace(/glasses$/, "glass");
  if (w.length > 3 && w.endsWith("s") && !w.endsWith("ss")) return w.slice(0, -1);
  return w;
};
const plain = (s) => String(s || "").replace(/<[^>]*>/g, " ").replace(/&[a-z#0-9]+;/gi, " ");

/** A look is never a brand, a character or a copy claim (the site's own lists, read only). */
export const nameless = (phrase = "") => !brandWord(phrase) && !moreBrandName(phrase) && !MORE_BRANDS.test(phrase) && !/\b(?:replica|1:1|original|authentic|labubu|pop ?mart|sanrio|hello kitty|disney|pokemon|barbie|lego|marvel)\b/i.test(phrase);

/**
 * The looks a story names: up to two plain lowercase modifier words right before a kind of thing. A word written
 * with a capital letter inside a sentence is a name (a brand, a designer, a character) and stops the look, so
 * "Cult Gaia's bamboo cage bag" keeps "bamboo cage bag" and "Labubu charms" keeps nothing. → [phrase].
 */
export function looksOf(text = "") {
  const out = new Set();
  for (const sentence of plain(text).split(/[.!?;:\n|•·–—()"“”]+/)) {
    const here = new Set();
    const toks = sentence.split(/[\s,/]+/).map((w) => w.replace(/^[^A-Za-z]+|[^A-Za-z'’]+$/g, "")).filter(Boolean);
    for (let i = 0; i < toks.length; i++) {
      const lo = toks[i].toLowerCase().replace(/['’]s$/, "");
      let kind = null, start = i;
      if (i > 0) {
        const two = `${singular(toks[i - 1].toLowerCase())} ${singular(lo)}`;
        if (KINDS2.has(two) && toks[i - 1] === toks[i - 1].toLowerCase()) { kind = two; start = i - 1; }
      }
      if (!kind && KINDS1.has(singular(lo)) && toks[i] === toks[i].toLowerCase()) kind = singular(lo);
      if (!kind) continue;
      const mods = [];
      for (let j = start - 1; j >= 0 && mods.length < 2; j--) {
        const w = toks[j];
        // A capital inside a sentence is a name, a possessive is someone's: the look ends there. The sentence's own
        // first word is capitalised by grammar, so it may stay (the brand lists still refuse a known name).
        if ((w !== w.toLowerCase() && j > 0) || /['’]/.test(w)) break;
        const s = w.toLowerCase();
        if (s.length < 3 || STOP.has(s) || !/^[a-z]+$/.test(s)) break;
        // A verb ("including", "choosing"), an adverb ("mostly"), a superlative ("chicest") or another kind in the
        // plural ("cocktail rings handbag") describes no look.
        if ((/ing$/.test(s) && !LOOK_ING.has(s)) || /ly$/.test(s) || (s.length > 5 && /est$/.test(s)) || (s.endsWith("s") && KINDS1.has(singular(s)))) break;
        mods.unshift(s);
      }
      if (!mods.length) continue;
      const phrase = `${mods.join(" ")} ${kind}`;
      if (nameless(phrase)) here.add(phrase);
    }
    // "fuzzy plush bag charm" names the thing; "fuzzy plush" and "fuzzy plush bag" inside it are its parts.
    for (const p of here) if (![...here].some((q) => q !== p && q.startsWith(`${p} `))) out.add(p);
  }
  return [...out];
}

/** The memory: per look, the outlets that named it on each day. */
export function remember(memory = {}, day, outlet, looks = [], { rules = DUPE } = {}) {
  const m = { started: memory.started && memory.started < day ? memory.started : day, looks: { ...(memory.looks || {}) } };
  for (const k of looks) {
    const e = m.looks[k] ? { ...m.looks[k], days: { ...m.looks[k].days } } : { first: day, days: {} };
    const set = new Set(e.days[day] || []);
    set.add(String(outlet));
    e.days[day] = [...set].sort();
    if (day < e.first) e.first = day;
    m.looks[k] = e;
  }
  const from = addDays(day, -rules.memoryDays);
  for (const [k, e] of Object.entries(m.looks)) {
    const days = Object.fromEntries(Object.entries(e.days).filter(([d]) => d >= from));
    if (Object.keys(days).length) m.looks[k] = { ...e, days }; else delete m.looks[k];
  }
  return m;
}

const outletsIn = (e, from, to) => new Set(Object.entries(e.days || {}).filter(([d]) => d >= from && d <= to).flatMap(([, o]) => o));
const fnv = (s) => { let h = 0x811c9dc5; for (const c of String(s)) { h ^= c.charCodeAt(0); h = Math.imul(h, 0x01000193) >>> 0; } h ^= h >>> 16; h = Math.imul(h, 0x85ebca6b) >>> 0; h ^= h >>> 13; return h >>> 0; };

/** Is the memory old enough to call a look new? */
export const warm = (memory = {}, today, { rules = DUPE } = {}) => Boolean(memory.started) && addDays(memory.started, rules.warmupDays) <= today;

/**
 * This morning's born looks and their control: born = first named within the window by ≥ minOutlets outlets, never
 * named before the window, never sealed before; control = named by one outlet only within the window. → { calls, controls }.
 */
export function bornToday(memory = {}, today, sealed = new Set(), { rules = DUPE } = {}) {
  if (!warm(memory, today, { rules })) return { calls: [], controls: [], warming: true };
  const from = addDays(today, -(rules.windowDays - 1));
  const born = [], single = [];
  for (const [k, e] of Object.entries(memory.looks || {})) {
    if (sealed.has(k) || e.first < from || e.first < addDays(memory.started, rules.warmupDays)) continue;
    const n = outletsIn(e, from, today).size;
    if (n >= rules.minOutlets) born.push({ look: k, outlets: n });
    else if (n === 1) single.push({ look: k, outlets: 1 });
  }
  born.sort((a, b) => b.outlets - a.outlets || (a.look < b.look ? -1 : 1));
  const calls = born.slice(0, rules.maxCalls);
  const controls = single.sort((a, b) => fnv(`dupe|${today}|${a.look}`) - fnv(`dupe|${today}|${b.look}`) || (a.look < b.look ? -1 : 1)).slice(0, calls.length ? Math.max(1, calls.length) : 0);
  return { calls, controls, warming: false };
}

/** The sheet's exact text, whose SHA-256 is printed and sealed the morning it is made. */
export const sheetText = (s) => [`dupe|${s.d}|v${s.v}`, ...s.calls.map((c) => `call|${c.look}|${c.base ?? "unread"}`), ...s.controls.map((c) => `control|${c.look}|${c.base ?? "unread"}`)].join("\n");

/** A reading of a look's listings on day d: kept on its entry for grading. */
export function recordListings(book = {}, look, day, n) {
  if (!Number.isFinite(n)) return book;
  const listings = { ...(book.listings || {}) };
  listings[look] = { ...(listings[look] || {}), [day]: n };
  return { ...book, listings };
}

const growthOf = (book, look, base, due, rules) => {
  const r = Object.entries(book.listings?.[look] || {}).filter(([d]) => d >= due && d <= addDays(due, rules.slack)).sort()[0];
  if (!r || !Number.isFinite(base)) return null;
  return (r[1] / Math.max(base, rules.minBase) - 1) * 100;
};

/** Every entry's grade at every horizon, read from the kept listings. FILLED / STAYED / OPEN / UNREAD. */
export function gradeOf(book, entry, d, h, today, { rules = DUPE } = {}) {
  const due = addDays(d, h);
  if (today < due) return "OPEN";
  if (!Number.isFinite(entry.base)) return "UNREAD";
  const g = growthOf(book, entry.look, entry.base, due, rules);
  if (g === null) return today > addDays(due, rules.slack) ? "UNREAD" : "OPEN";
  return g >= rules.lines[h] ? "FILLED" : "STAYED";
}

/** The record by the rule written before the first sheet. */
export function verdict(book = {}, today, { rules = DUPE } = {}) {
  const out = {};
  for (const h of rules.horizons) {
    let wins = 0, losses = 0, ties = 0, mornings = 0;
    const call = { n: 0, filled: 0 }, control = { n: 0, filled: 0 };
    for (const s of book.sheets || []) {
      const side = (list) => { const t = { n: 0, filled: 0 }; for (const e of list) { const g = gradeOf(book, e, s.d, h, today, { rules }); if (g === "FILLED" || g === "STAYED") { t.n++; if (g === "FILLED") t.filled++; } } return t; };
      const a = side(s.calls || []), b = side(s.controls || []);
      call.n += a.n; call.filled += a.filled; control.n += b.n; control.filled += b.filled;
      if (!a.n || !b.n) continue;
      mornings++;
      const x = a.filled / a.n, y = b.filled / b.n;
      if (x > y) wins++; else if (x < y) losses++; else ties++;
    }
    const p = signTest(wins, losses);
    out[h] = { mornings, wins, losses, ties, p, call, control, leads: mornings > 0 && wins > losses && p !== null && p <= rules.alpha };
  }
  return out;
}

/** Adds this morning's sheet (once a day) and keeps the newest sheets. */
export function addSheet(book = {}, sheet, { rules = DUPE } = {}) {
  const sheets = (book.sheets || []).filter((s) => s.d !== sheet.d).concat(sheet).sort((a, b) => (a.d < b.d ? -1 : 1)).slice(-rules.keepSheets);
  return { ...book, sheets };
}

/** The looks every graded or open sheet still needs read today: (look, base day) pairs whose horizon is due. */
export function dueLooks(book = {}, today, { rules = DUPE } = {}) {
  const need = new Set();
  for (const s of book.sheets || []) for (const e of [...(s.calls || []), ...(s.controls || [])]) {
    for (const h of rules.horizons) { const due = addDays(s.d, h); if (today >= due && today <= addDays(due, rules.slack) && gradeOf(book, e, s.d, h, today, { rules }) === "OPEN") need.add(e.look); }
  }
  return [...need];
}

/**
 * What the site shows, first: every sealed look (newest first) with its day, outlets, listings at the seal, open or
 * full, and its grades; the record by the rule; the seals. Looks only — no story, no outlet's text, no brand.
 */
export function publicView(book = {}, memory = {}, today, { rules = DUPE } = {}) {
  const looks = [];
  for (const s of [...(book.sheets || [])].reverse()) {
    for (const c of s.calls || []) {
      looks.push({ look: c.look, d: s.d, outlets: c.outlets, base: Number.isFinite(c.base) ? c.base : null, open: Number.isFinite(c.base) ? c.base <= rules.open : null, g7: gradeOf(book, c, s.d, 7, today, { rules }), g14: gradeOf(book, c, s.d, 14, today, { rules }), due7: addDays(s.d, 7), due14: addDays(s.d, 14) });
    }
  }
  return {
    v: rules.v,
    updated: today,
    started: memory.started || null,
    warmUntil: memory.started ? addDays(memory.started, rules.warmupDays) : null,
    looksKnown: Object.keys(memory.looks || {}).length,
    looks: looks.slice(0, 60),
    record: verdict(book, today, { rules }),
    seals: (book.sheets || []).slice(-30).map((s) => ({ d: s.d, sha: s.sha || null, ots: Array.isArray(s.ots) ? s.ots.length : 0, calls: (s.calls || []).length, controls: (s.controls || []).length })),
    rules: { minOutlets: rules.minOutlets, windowDays: rules.windowDays, open: rules.open, line: rules.lines[14] },
  };
}
