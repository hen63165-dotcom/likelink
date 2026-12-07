// ✨ Sparks at the first makers and unboxers, read from the search box (the owner, 4.12: "early sparks
// at micro-creators"; 5.12: "why are you looking for keys from me again… find the way").
// What a small creator's jump looks like from outside, with no key: a few days after makers and
// unboxers begin to show a thing, viewers begin to type it, and YouTube's own search box begins to
// complete it. The hunter asks the public suggestion host (after its own robots.txt; never YouTube's
// API, its key or its pages) what the box completes after a maker's or an unboxer's opening words
// ("how to make a …", "말랑이 …", "ガチャガチャ …") in the US, Korea and Japan, every first letter in turn,
// keeps what it saw each morning, and a completion the box did not offer on any earlier morning is a spark.
// It is not "views over followers" (that number lives behind YouTube's API): it is the earliest thing
// the open box shows of the same event. A seed's first mornings only fill its memory.
// Pure: no network here.

const EN = "abcdefghijklmnopqrstuvwxyz".split("");
const KO = "가나다라마바사아자차카타파하".split("");
const JA = "あかさたなはまやらわ".split("");
const HE = "אבגדהוזחטיכלמנסעפצקרשת".split("");

// 🔎 Google's own search box, in Israel and the world (the owner, 7.12, over a watch every celebrity in Israel wore
// for weeks before a fan page called it a trend: "the radar must know it was born, like a baby just out of the
// hospital, long before the whole world — every product, every category"). A thing people start to type shows in the
// box's completions days before anyone writes about it; the same open host, Google's web box (never YouTube's
// alone), after each category's opening word, every first letter in turn. The first word only names a category: the
// thing is what the box adds after it.
const WEB_HE = ["שעון", "תיק", "נעלי", "צמיד", "שרשרת", "עגילי", "טבעת", "משקפי", "כובע", "מעיל", "סוודר", "פיג'מה", "צעצוע", "מנורה", "כוס", "בושם", "טרנד", "דיופ"];
const WEB_EN = ["trending", "viral", "watch", "bag", "shoes", "necklace", "earrings", "toy", "lamp", "cup", "dupe"];

/** A maker's or an unboxer's opening words, per country. `kind`: what the completion's rest is expected to name. */
export const SEEDS = Object.freeze([
  { id: "en-make", hl: "en", gl: "us", stem: "how to make a ", letters: EN },
  { id: "en-diy", hl: "en", gl: "us", stem: "diy ", letters: EN },
  { id: "en-squishy", hl: "en", gl: "us", stem: "squishy ", letters: EN },
  { id: "en-fidget", hl: "en", gl: "us", stem: "fidget ", letters: EN },
  { id: "en-unbox", hl: "en", gl: "us", stem: "unboxing ", letters: EN },
  { id: "ko-squishy", hl: "ko", gl: "kr", stem: "말랑이 ", letters: KO },
  { id: "ko-daiso", hl: "ko", gl: "kr", stem: "다이소 ", letters: KO },
  { id: "ko-keyring", hl: "ko", gl: "kr", stem: "키링 ", letters: KO },
  { id: "ja-gacha", hl: "ja", gl: "jp", stem: "ガチャガチャ ", letters: JA },
  { id: "ja-squeeze", hl: "ja", gl: "jp", stem: "スクイーズ ", letters: JA },
  { id: "ja-handmade", hl: "ja", gl: "jp", stem: "手作り ", letters: JA },
  { id: "ja-100yen", hl: "ja", gl: "jp", stem: "100均 ", letters: JA },
  ...WEB_HE.map((w) => ({ id: `he-web-${w}`, hl: "he", gl: "il", stem: `${w} `, letters: HE, web: true })),
  ...WEB_EN.map((w) => ({ id: `en-web-${w}`, hl: "en", gl: "us", stem: `${w} `, letters: EN, web: true })),
].map(Object.freeze));

export const SPARKS = Object.freeze({
  seedDays: 3, // mornings a seed is only remembered before anything of it can be new
  newDays: 3, // a completion first offered within this many days is new
  holdDays: 2, // …and it must be offered on this many different mornings (one morning's flicker is not a spark)
  keepDays: 45,
  perRun: 12, // sparks asked about on the marketplace a run
  concurrency: 4,
  pauseMs: 300,
  maxFailures: 25,
});

const norm = (s) => String(s || "").toLowerCase().normalize("NFKC").replace(/\s+/g, " ").trim();
const daysBetween = (a, b) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000);

/** The questions of one seed: its opening words and each first letter. */
export const seedQueries = (seed) => seed.letters.map((l) => `${seed.stem}${l}`);

// Words that say how or where, never what.
const FILLER_EN = new Set("easy at home step by tutorial for kids beginners video videos shorts short real cheap simple quick fast best new with without out of only and the a an in on to from asmr diy how make making made that works work no glue free ideas idea 2025 2026 2027".split(" "));
const FILLER_KO = /만들기|만드는\s?법|방법|영상|추천|후기|리뷰|종류|가격|파는\s?곳|구매|쇼츠|asmr/gi;
// A Hebrew completion's words that say how, where or for whom (never what), and the stores' names (a store is not a thing).
const FILLER_HE = /(?:^|\s)(?:מחיר|מחירים|זול|זולים|זולה|איפה|לקנות|קונים|באינטרנט|ביקורות|המלצות|המלצה|לנשים|לגברים|לילדים|לילדות|לבנות|לבנים|מקורי|מקוריים|יד\s?שניה|אליאקספרס|עלי\s?אקספרס|שיין|טמו|אמזון|זארה|במבצע|מבצע|חנות|חנויות|סניפים|ב?תל\s?אביב|ב?ירושלים|ב?חיפה|20\d\d)(?=\s|$)/g;
const FILLER_JA = /作り方|作ってみた|やり方|方法|動画|おすすめ|レビュー|種類|値段|売ってる|どこ|買ってみた|開封|新作|一覧|20\d\d|asmr/gi;

/**
 * The thing a completion names beyond its seed's opening words, or null when it names none:
 * "how to make a paper squishy easy" → "paper squishy". Latin words keep their order; a word that says
 * how or where is dropped.
 */
export function termOf(seed, completion) {
  const c = norm(completion);
  const stem = norm(seed.stem);
  if (!c.startsWith(stem) || c.length <= stem.length) return null;
  let rest = c.slice(stem.length).trim();
  if (seed.hl === "en") {
    const words = rest.split(/[^a-z0-9']+/).filter((w) => w && !FILLER_EN.has(w) && !/^\d+$/.test(w));
    if (!words.length || words.length > 4 || !words.some((w) => w.length >= 3)) return null;
    return words.join(" ");
  }
  rest = rest.replace(seed.hl === "ko" ? FILLER_KO : seed.hl === "he" ? FILLER_HE : FILLER_JA, " ").replace(/\s+/g, " ").trim();
  if (rest.length < 2 || rest.length > 24) return null;
  return rest;
}

/**
 * One morning's reading of one seed joins its memory. `completions`: every completion the box offered
 * for the seed's questions that morning (a seed that could not be read that morning is not passed).
 * The memory is kept by the thing a completion names, never by the completion's own text:
 * { days: [..], seen: { thing: { first, last, n } } } (n: the mornings it was offered).
 */
export function mergeSeed(seed, memory, today, completions = [], { rules = SPARKS } = {}) {
  const m = { days: [...new Set([...(memory?.days || []), today])].sort().slice(-rules.keepDays), seen: { ...(memory?.seen || {}) } };
  for (const term of new Set(completions.map((c) => termOf(seed, c)).filter(Boolean))) {
    const had = m.seen[term];
    m.seen[term] = had ? { first: had.first, last: today, n: had.last === today ? had.n : had.n + 1 } : { first: today, last: today, n: 1 };
  }
  for (const [k, v] of Object.entries(m.seen)) if (daysBetween(v.last, today) > rules.keepDays) delete m.seen[k];
  return m;
}

/**
 * The seed's sparks today: things the box first offered within `newDays`, offered on at least
 * `holdDays` different mornings and again today, after the seed itself had `seedDays` mornings of
 * memory before the thing's first day.
 */
export function sparksOf(seed, memory, today, { rules = SPARKS } = {}) {
  const days = memory?.days || [];
  const out = [];
  for (const [term, v] of Object.entries(memory?.seen || {})) {
    if (v.last !== today || v.n < rules.holdDays || daysBetween(v.first, today) > rules.newDays) continue;
    if (days.filter((d) => d < v.first).length < rules.seedDays) continue; // the seed was still filling its memory
    out.push({ seed: seed.id, hl: seed.hl, gl: seed.gl, term, first: v.first, n: v.n });
  }
  return out.sort((a, b) => b.n - a.n || (a.term < b.term ? -1 : 1));
}

/** How far a seed's memory is: still filling, or reading. */
export const seedState = (memory, { rules = SPARKS } = {}) => ((memory?.days || []).length > rules.seedDays ? "READING" : "FILLING");
