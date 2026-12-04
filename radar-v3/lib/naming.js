// 🏷️ A story's product, named by the hunter itself (radar-v3). Until 4.12 a person wrote each launch's
// name by hand (launch-names.json); the owner asked for a hunter that works by itself. A press title
// is a sentence ("This Chess Piece Puzzle Box Hides a Secret Compartment"); the store is asked in
// product words ("chess piece puzzle box"). Two readings give the questions to ask the store:
//   • the title's own product phrase: the words before the sentence's verb, without the writer's
//     opening words; refused when the title is not one product (a list, a review, a deal, a report);
//   • the picture's nearest kinds among the store's own product phrases (the open picture model),
//     so a title in another language, or a wrong cut, still asks about the right kind of thing.
// A name is only the question. Which listings are the same object is decided by the picture
// (radar-v3/lib/eye.js); a question that brings back nothing alike is "unclear", never "absent".
// Pure: no I/O.
import { cosine } from "./eye.js";

const STOP = new Set("a an the this that these those and or but of for to in on at by from with without into onto over under up down out off about as is are was were be been being it its you your yours we our they their he she his her i my me not no all any each every more most some such than then there here just only also even still very too can could will would should may might must which who when while so because if actually really literally totally basically finally now already ever never".split(" "));
// A sentence's verb: the product is what stands before it. Only forms that are never a product's own
// word (a "night light", "glow sticks" and "ice packs" keep theirs).
const VERBS = new Set("hides keeps lets makes comes brings gives puts has have gets takes does goes promises arrives debuts sells reveals unveils announces introduces releases wants needs offers helps".split(" "));
const OPENERS = new Set("meet introducing introduce new now buy get check see watch grab say hello behold finally today todays hands-on first look official officially".split(" "));
// What a writer adds after the product's name.
const TAILS = new Set("review reviewed reviews hands-on unboxing video giveaway preview".split(" "));
// A title that is not one product: a list, a review of many, a deal, a report, a person, a place, an event.
const NOT_ONE = /^\s*\d+\s+\w|\b(best|top \d+|deals?|sale|discounts?|coupon|black friday|cyber monday|prime day|gift guide|gift ideas|round-?up|weekly|this week|news|report|interview|podcast|recap|awards?|winners?|trailer|episode|season \d|review of the year|vs\.?|versus|how to|why |what |when |where |who |guide to|things (?:we|you)|giveaway|contest|exhibition|museum|architect|architecture|pavilion|installation|concept car|apartment|residence|hotel|restaurant|fashion week|collection for|collaboration|collab|teams up|partners with|acquires|raises|funding|ceo|earnings|recall)\b/i;

const words = (t) => String(t || "").toLowerCase().replace(/[’']s\b/g, "").replace(/[^a-z0-9\s-]/g, " ").split(/\s+/).map((w) => w.replace(/^-+|-+$/g, "")).filter(Boolean);
const isAscii = (t) => { const s = String(t || ""); return s.length > 0 && (s.match(/[\x20-\x7e]/g) || []).length / s.length > 0.9; };

/** A title without its site's tail and its brackets ("… - Yanko Design", "… | Core77", "(Video)"). */
export function cleanTitle(title = "") {
  return String(title || "").replace(/^\s*(?:take a look at|check out|say hello to|here(?:'s| is| are)|feast your eyes on|get a load of)\s+/i, "").replace(/\s+[|–—-]\s+[^|–—-]{2,40}$/u, "").replace(/\((?:video|photos?|review|updated?|sponsored)\)/gi, " ").replace(/\[[^\]]{0,30}\]/g, " ").replace(/\s+/g, " ").trim();
}

/**
 * The questions a title gives: the product phrase before the sentence's verb (at most five words), and
 * its shorter tails. `why` says why a title gives none: not English, not one product, or too few words.
 */
export function titleQueries(title = "") {
  const t = cleanTitle(title);
  if (!isAscii(t)) return { queries: [], why: "not_english" };
  if (NOT_ONE.test(t)) return { queries: [], why: "not_one_product" };
  let w = words(t);
  while (w.length && (STOP.has(w[0]) || OPENERS.has(w[0]) || VERBS.has(w[0]))) w = w.slice(1);
  while (w.length && TAILS.has(w[w.length - 1])) w = w.slice(0, -1);
  // The product is what stands before the sentence goes on: its verb, or a word like "that", "for", "you".
  const cut = w.findIndex((x, k) => k >= 2 && (VERBS.has(x) || STOP.has(x)));
  const head = (cut > 0 ? w.slice(0, cut) : w).filter((x) => !STOP.has(x) && !/^\d+$/.test(x)).slice(0, 5);
  if (head.length < 2) return { queries: [], why: "too_few_words" };
  // The whole phrase is the product; its last two words are its kind.
  const out = [head.join(" ")];
  if (head.length >= 3) out.push(head.slice(-2).join(" "));
  return { queries: out, why: null };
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
 * The questions for one story, in the order they are asked: the title's (most specific first), then
 * the picture's kinds. `name` is what the pick is called: the title's own phrase, else the nearest kind.
 */
export function questionsOf({ title = "", kinds = [] } = {}, { max = 3 } = {}) {
  const t = titleQueries(title);
  const fromTitle = t.queries.slice(0, 2);
  const fromPicture = kinds.map((k) => k.phrase).filter((p) => !fromTitle.includes(p));
  const queries = [...fromTitle, ...fromPicture].slice(0, max);
  return { name: fromTitle[0] || fromPicture[0] || null, named: fromTitle.length ? "title" : fromPicture.length ? "picture" : null, queries, why: t.why };
}
