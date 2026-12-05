// 🏷️ A story's product, named by the hunter itself (radar-v3). Until 4.12 a person wrote each launch's
// name by hand (launch-names.json); the owner asked for a hunter that works by itself. A press title
// is a sentence ("Red the Crab Holds Your Spoon and Stops Your Pot From Boiling Over"); the store is
// asked in product words ("crab spoon pot"). Three readings give the questions to ask the store:
//   • the title's words the picture agrees with: every content word of the title is held against the
//     story's own picture (the open picture model reads both), and the three it shows best are the
//     question, in the title's order. A sentence's grammar does not matter; what is in the picture does;
//   • the title's own product phrase: the words before the sentence goes on, when the title is one product;
//   • the picture's nearest kinds among the store's own product phrases, so a title in another
//     language, or a wrong cut, still asks about the right kind of thing.
// A maker's trade name (CamelCase, capitals, a model number) is never part of a question: the store
// does not list by it, and the hunter never asks for a brand's product by its name.
// A name is only the question. Which listings are the same object is decided by the picture
// (radar-v3/lib/eye.js); a question that brings back nothing of its kind is "unclear", never "absent".
// Pure: no I/O.
import { cosine } from "./eye.js";

const STOP = new Set("a an the this that these those and or but of for to in on at by from with without into onto over under up down out off about as is are was were be been being it its you your yours we our they their he she his her i my me not no all any each every more most some such than then there here just only also even still very too can could will would should may might must which who when while so because if actually really literally totally basically finally now already ever never exactly way right where what how why like think thing things one two three shaped inspired themed".split(" "));
// A sentence's verb: the product is what stands before it. Only forms that are never a product's own
// word (a "night light", "glow sticks" and "ice packs" keep theirs).
const VERBS = new Set("hides keeps lets makes comes brings gives puts has have gets takes does goes promises arrives debuts sells reveals unveils announces introduces releases wants needs offers helps holds stops turns wins became becomes smells adds get got moves flaps aims shapes sits turns lets shrinks conquer".split(" "));
const OPENERS = new Set("meet introducing introduce new now buy get check see watch grab say hello behold finally today todays hands-on first look official officially".split(" "));
// What a writer adds around the product's name.
const TAILS = new Set("review reviewed reviews hands-on unboxing video giveaway preview pics photos".split(" "));
const FILLER = new Set("best loudest biggest largest smallest worst funniest cutest coolest weirdest perfect ultimate original classic unofficial official legally own people everyone anyone someone family friend friends gift gifts gag year years time times day days home house office party world life love fun funny cool cute great good better pure real sad product products item items stuff going use used using next interesting most could would year release released launch launches version edition collection series range portfolio partnership design designs free easy".split(" "));
// A title that is not one product: a list, a review of many, a deal, a report, a person, a place, an event.
const NOT_ONE = /^\s*\d+\s+\w|\b(?:two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|\d+)\s+(?:[\w-]+\s+){0,3}(?:games|gifts|toys|tools|gadgets|things|picks|ideas|ways|designs|products|sets|finds|items|books|kits|puzzles)\b|\b(best|top \d+|deals?|sale|discounts?|coupon|black friday|cyber monday|prime day|gift guide|gift ideas|gifts for|round-?up|weekly|this week|daily wrap|news|report|interview|podcast|recap|awards?|winners?|trailer|teaser|episode|season \d|anime|album|single|streaming|theatrical|concert|review of the year|vs\.?|versus|how to|why |what |when |where |who |guide to|things (?:we|you)|giveaway|contest|exhibition|museum|architect|architecture|pavilion|installation|concept car|apartment|residence|hotel|restaurant|fashion week|collection for|collaboration|collab|teams up|partners with|partnership|licensing|acquires|raises|funding|ceo|earnings|recall|opens in|taste test|arrested|killed)\b/i;
const ACRONYMS = new Set("LED USB DIY EDC MIDI RGB UV AI TV PC DJ XL XXL".split(" "));

const words = (t) => String(t || "").toLowerCase().replace(/[’']s\b/g, "").replace(/[^a-z0-9\s-]/g, " ").split(/\s+/).map((w) => w.replace(/^-+|-+$/g, "")).filter(Boolean);
const isAscii = (t) => { const s = String(t || ""); return s.length > 0 && (s.match(/[\x20-\x7e]/g) || []).length / s.length > 0.9; };
// A title's leftover entities, read in ONE pass (a title is only ever cut into words here, never shown as
// markup): a numbered one becomes its character, a named one a space.
const point = (n) => { try { return n > 31 && n < 0x110000 ? String.fromCodePoint(n) : " "; } catch { return " "; } };
const unescape = (t) => String(t || "").replace(/&#(\d{1,7});|&#x([0-9a-f]{1,6});|&[a-z]{2,8};/gi, (_, dec, hex) => (dec ? point(Number(dec)) : hex ? point(parseInt(hex, 16)) : " ")).replace(/[\u2018\u2019]/g, "'").replace(/[\u201c\u201d]/g, '"');

/** A title without its site's tail, its brackets and its leftover entities ("… - Yanko Design", "(Video)", "&#8217;"). */
export function cleanTitle(title = "") {
  return unescape(title).replace(/^\s*(?:take a look at|check out|say hello to|here(?:'s| is| are)|feast your eyes on|get a load of)\s+/i, "").replace(/\s+[|–—-]\s+[^|–—-]{2,40}$/u, "").replace(/\((?:video|photos?|pics|review|updated?|sponsored|gen \d+)\)/gi, " ").replace(/\[[^\]]{0,30}\]/g, " ").replace(/\s+/g, " ").trim();
}

/** A title without its maker's trade names: CamelCase and capitals tokens, model numbers. */
export function withoutTradeNames(title = "") {
  return String(title || "").split(/\s+/).filter((tok) => {
    const w = tok.replace(/['’]s$/i, "").replace(/[^A-Za-z0-9]/g, "");
    if (!w) return false;
    if (ACRONYMS.has(w)) return true;
    if (/^[A-Z0-9]{3,}$/.test(w) && /[A-Z]/.test(w)) return false; // INVERX, PLIAVO, TT20
    if (/^[A-Z][a-z]+[A-Z]/.test(w) || /^[a-z]+[A-Z]/.test(w)) return false; // MetraTi, FermentPro, xTool
    if (/^[A-Z]?\d+[A-Za-z]*$/.test(w) || /^[A-Za-z]\d+$/.test(w)) return false; // 2, X2, L60
    return true;
  }).join(" ");
}

/**
 * The questions a title gives by its own grammar: the product phrase before the sentence goes on (at
 * most five words) and its last two words (its kind). `why` says why a title gives none.
 */
export function titleQueries(title = "") {
  const whole = cleanTitle(title);
  if (!isAscii(whole)) return { queries: [], why: "not_english" };
  if (NOT_ONE.test(whole)) return { queries: [], why: "not_one_product" };
  let w = words(withoutTradeNames(whole));
  while (w.length && (STOP.has(w[0]) || OPENERS.has(w[0]) || VERBS.has(w[0]))) w = w.slice(1);
  while (w.length && TAILS.has(w[w.length - 1])) w = w.slice(0, -1);
  // The product is what stands before the sentence goes on: its verb, or a word like "that", "for", "you".
  const cut = w.findIndex((x, k) => (k >= 1 && VERBS.has(x)) || (k >= 2 && STOP.has(x)));
  const head = (cut > 0 ? w.slice(0, cut) : w).filter((x) => !STOP.has(x) && !/^\d+$/.test(x)).slice(0, 5);
  if (head.length < 2) return { queries: [], why: "too_few_words" };
  const out = [head.join(" ")];
  if (head.length >= 3) out.push(head.slice(-2).join(" "));
  return { queries: out, why: null };
}

/** The words of a title that can name a thing: no grammar words, no verbs, no trade names, no numbers. */
export function contentWords(title = "") {
  const seen = new Set();
  return words(withoutTradeNames(cleanTitle(title))).filter((w) => w.length >= 3 && !STOP.has(w) && !VERBS.has(w) && !OPENERS.has(w) && !TAILS.has(w) && !FILLER.has(w) && !/^\d/.test(w) && !seen.has(w) && seen.add(w));
}

/**
 * The title's words the picture agrees with. `wordVecs`: word → the picture model's vector of
 * "a photo of a <word>". The `top` words nearest the story's picture, in the title's order; none
 * when fewer than two words were read.
 */
export function pictureWords(title = "", wordVecs = {}, storyVec = [], { top = 3 } = {}) {
  if (!storyVec?.length) return [];
  const scored = contentWords(title).map((w, k) => ({ w, k, sim: Array.isArray(wordVecs[w]) ? cosine(storyVec, wordVecs[w]) : null })).filter((x) => x.sim !== null);
  if (scored.length < 2) return [];
  return [...scored].sort((a, b) => b.sim - a.sim || a.k - b.k).slice(0, top).sort((a, b) => a.k - b.k).map((x) => x.w);
}

/** The picture's nearest kinds among the store's own product phrases (`vocab`: [{ phrase, v }]). */
export function pictureKinds(vec = [], vocab = [], { top = 2, min = 0.2 } = {}) {
  if (!vec?.length) return [];
  return vocab.filter((k) => Array.isArray(k?.v) && k.v.length === vec.length).map((k) => ({ phrase: k.phrase, sim: cosine(vec, k.v) })).filter((k) => k.sim >= min)
    .sort((a, b) => b.sim - a.sim || (a.phrase < b.phrase ? -1 : 1)).slice(0, top).map((k) => ({ phrase: k.phrase, sim: Math.round(k.sim * 1000) / 1000 }));
}

/**
 * The store's own product phrases, from the titles of the listings the radar reads: two-word phrases
 * (`phrasesOf`) that at least `min` listings share and that name a thing, the most shared first.
 */
export function kindVocab(titles = [], { phrasesOf, namesAThing, keyOf, min = 5, max = 1500 } = {}) {
  const count = new Map();
  for (const t of titles) for (const p of new Set(phrasesOf(t))) count.set(p, (count.get(p) || 0) + 1);
  const out = [];
  const seen = new Set();
  for (const [p, n] of [...count.entries()].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1))) {
    if (n < min || out.length >= max) break;
    const k = keyOf(p);
    if (!k || seen.has(k) || !namesAThing(k)) continue;
    seen.add(k);
    out.push(p);
  }
  return out;
}

/**
 * The questions for one story, in the order they are asked: a name written by hand (when a person
 * wrote one), a maker's own product name whole (`product`), the title's words the picture agrees with,
 * the title's own phrase, the picture's kinds.
 * `name` is what the pick is called; `named` says where it came from ("hand", "model", "picture-words",
 * "title", "kind"): a kind alone is too wide a question to call a product absent.
 */
export function questionsOf({ title = "", hand = null, model = null, product = false, words: chosen = [], kinds = [] } = {}, { max = 3 } = {}) {
  const t = titleQueries(title);
  const list = [];
  const add = (q, from) => { const s = String(q || "").trim().toLowerCase(); if (s && s.split(" ").length >= 2 && !list.some((x) => x.q === s)) list.push({ q: s, from }); };
  if (hand) add(hand, "hand");
  // A name the open naming model made from the product's own name in another language (`NAMER`).
  if (model) add(model, "model");
  // 🐣 A maker's own title IS the product's name (`product`): it is asked first, whole (its first five
  // words that can name a thing). The picture's choice of three words is for a headline; of a name it
  // drops the word that makes the product ("butterfly topper ballpoint pen" was asked as "topper
  // ballpoint pen", a kind, 5.12).
  if (product) add(contentWords(title).slice(0, 5).join(" "), "title");
  if (chosen.length >= 2) add(chosen.join(" "), "picture-words");
  if (t.queries[0]) add(t.queries[0], "title");
  for (const k of kinds) add(k.phrase, "kind");
  const took = list.slice(0, max);
  return { name: took[0]?.q || null, named: took[0]?.from || null, queries: took.map((x) => x.q), from: took.map((x) => x.from), why: t.why };
}

// 🔤 The open naming model (5.12). A product written about in Japanese needs English store words before
// the marketplace can be asked. Read fairly on a runner (scripts/radar-v3/names-eval.mjs, run 47457586727:
// 49 real titles, the product's own name handed first): the small instruction models invented (a
// jellyfish charm came back a clam, a crab, a sea slug; a frog box a kaleidoscope, a rabbit), and a
// model trained only to translate between Japanese and English stayed with the words it was given
// (jellyfish, frog, mushrooms and hamsters, snake cat) at about one second a name. So the hunter
// translates the product's own name and reads the translation as it reads an English title: the picture
// chooses its words. The answer is only a question: the store's own answer for it must hold things of
// the story's kind before it counts (`storyVerdict`, `kinOwn`), so a wrong name reads "unclear".
// Korean and Chinese have no model that was shown to name a product: such a story waits, counted.
export const NAMER = Object.freeze({
  model: "onnx-community/LFM2-350M-ENJP-MT-ONNX",
  dtypes: Object.freeze(["q8", "fp32", "q4"]),
  maxNew: 48,
  perRun: 60,
  system: "Translate to English.",
});
/** Japanese by its own letters (kana): the one language the naming model was shown to read. */
export const isJapanese = (t) => /[\u3040-\u30ff]/.test(String(t || ""));
/** A headline as a person reads it: its marks and pictographs dropped, its brackets and their words kept. */
export const plainTitle = (t) => String(t || "").replace(/&#0?124;|&#x7c;/gi, "|").replace(/&[a-z]{2,8};|&#\d{1,7};/gi, " ").replace(/[！!？?☆★♪♡◎●■□▼▲※〜~]+/gu, " ").replace(/\p{Extended_Pictographic}/gu, " ").replace(/\s+/g, " ").trim().slice(0, 160);
// Words a translation adds around a product's name that are no part of it.
const TRANSLATION_NOISE = new Set("variety various along kinds kind types type series version edition item items product products goods released release appears appeared".split(" "));
/** The question put to the naming model: the product's own name when the title carries one, else the headline. */
export const namerMessages = ({ own = null, title = "" } = {}, { rules = NAMER } = {}) => [{ role: "system", content: rules.system }, { role: "user", content: String(own || plainTitle(title)).slice(0, 160) }];
/**
 * The model's translation as store words: its first line, a transliterated trade name and the grammar's
 * words dropped (`contentWords`), at most six words in their order; null when fewer than two are left.
 */
export function tidyName(answer = "") {
  const line = String(answer || "").replace(/<think>[\s\S]*?<\/think>/g, " ").trim().split("\n")[0].replace(/^(?:translation|english|answer)\s*:\s*/i, "").replace(/[“”"「」『』【】\[\]()]/g, " ");
  const w = contentWords(line).filter((x) => !TRANSLATION_NOISE.has(x)).slice(0, 6);
  return w.length >= 2 ? w.join(" ") : null;
}
