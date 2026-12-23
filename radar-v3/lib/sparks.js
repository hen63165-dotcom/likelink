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
// The category word in English, so a thing typed in Israel and the same thing typed in the world can meet in the
// birth certificate (8.12, the owner: "the watch — check it is connected as we spoke, not left in the air"): Hebrew
// words never meet English ones, so an Israeli spark is named by its category in English and the Latin words the
// box completed (a brand-free model or look written in Latin letters), else its Hebrew words as they are.
// 🌍 The whole world (8.12, the owner: "these are births from the world, not from Israel"): Google's web box after
// each country's own category words in Europe, Latin America, Asia and India, beside the US and Israel. Every word
// maps to the same English category, so the same thing typed in two countries meets in the birth certificate.
const WEB_WORLD = Object.freeze([
  { cc: "gb", hl: "en", words: { watch: "watch", bag: "bag", trainers: "shoes", necklace: "necklace", earrings: "earrings", toy: "toy", lamp: "lamp", mug: "cup" } },
  { cc: "in", hl: "en", words: { watch: "watch", bag: "bag", shoes: "shoes", necklace: "necklace", earrings: "earrings", toy: "toy", lamp: "lamp" } },
  { cc: "au", hl: "en", words: { watch: "watch", bag: "bag", sneakers: "shoes", necklace: "necklace", toy: "toy", lamp: "lamp" } },
  { cc: "de", hl: "de", words: { uhr: "watch", tasche: "bag", schuhe: "shoes", kette: "necklace", ohrringe: "earrings", spielzeug: "toy", lampe: "lamp", becher: "cup" } },
  { cc: "fr", hl: "fr", words: { montre: "watch", sac: "bag", chaussures: "shoes", collier: "necklace", "boucles d'oreilles": "earrings", jouet: "toy", lampe: "lamp", tasse: "cup" } },
  { cc: "es", hl: "es", words: { reloj: "watch", bolso: "bag", zapatillas: "shoes", collar: "necklace", pendientes: "earrings", juguete: "toy", "lámpara": "lamp", taza: "cup" } },
  { cc: "it", hl: "it", words: { orologio: "watch", borsa: "bag", scarpe: "shoes", collana: "necklace", orecchini: "earrings", giocattolo: "toy", lampada: "lamp", tazza: "cup" } },
  { cc: "br", hl: "pt", words: { "relógio": "watch", bolsa: "bag", "tênis": "shoes", colar: "necklace", brinco: "earrings", brinquedo: "toy", "luminária": "lamp", copo: "cup" } },
  { cc: "mx", hl: "es", words: { reloj: "watch", bolsa: "bag", tenis: "shoes", collar: "necklace", aretes: "earrings", juguete: "toy", "lámpara": "lamp", termo: "cup" } },
  { cc: "kr", hl: "ko", words: { "시계": "watch", "가방": "bag", "신발": "shoes", "목걸이": "necklace", "귀걸이": "earrings", "장난감": "toy", "조명": "lamp", "텀블러": "cup" } },
  { cc: "jp", hl: "ja", words: { "時計": "watch", "バッグ": "bag", "スニーカー": "shoes", "ネックレス": "necklace", "ピアス": "earrings", "おもちゃ": "toy", "ライト": "lamp", "マグカップ": "cup" } },
]);

export const CATEGORY_EN = Object.freeze({ "שעון": "watch", "תיק": "bag", "נעלי": "shoes", "צמיד": "bracelet", "שרשרת": "necklace", "עגילי": "earrings", "טבעת": "ring", "משקפי": "glasses", "כובע": "hat", "מעיל": "coat", "סוודר": "sweater", "פיג'מה": "pajamas", "צעצוע": "toy", "מנורה": "lamp", "כוס": "cup", "בושם": "perfume", "דיופ": "dupe", watch: "watch", bag: "bag", shoes: "shoes", necklace: "necklace", earrings: "earrings", toy: "toy", lamp: "lamp", cup: "cup", dupe: "dupe" });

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
  ...WEB_HE.map((w) => ({ id: `he-web-${w}`, hl: "he", gl: "il", stem: `${w} `, letters: HE, web: true, en: CATEGORY_EN[w] || null })),
  ...WEB_EN.map((w) => ({ id: `en-web-${w}`, hl: "en", gl: "us", stem: `${w} `, letters: EN, web: true, en: CATEGORY_EN[w] || null })),
  // YouTube's box in Israel after the same Hebrew words: a second door in Israel that knows nothing of Google's web
  // box (what people look for to watch, not to buy), so one thing typed into both in the same week can be born.
  ...WEB_HE.map((w) => ({ id: `he-yt-${w}`, hl: "he", gl: "il", stem: `${w} `, letters: HE, web: false, en: CATEGORY_EN[w] || null })),
  // 🛒 Google's shopping box (8.12, the owner: "so it never happens again like the watch"): what people type when they
  // already look to BUY it — a third door beside the web box and YouTube's, in Israel and the US after the same
  // category words. A thing typed into the web box and the shopping box in the same week is born even in one country.
  ...WEB_HE.filter((w) => CATEGORY_EN[w]).map((w) => ({ id: `he-sh-${w}`, hl: "he", gl: "il", stem: `${w} `, letters: HE, web: true, shop: true, en: CATEGORY_EN[w] })),
  ...WEB_EN.filter((w) => CATEGORY_EN[w]).map((w) => ({ id: `en-sh-${w}`, hl: "en", gl: "us", stem: `${w} `, letters: EN, web: true, shop: true, en: CATEGORY_EN[w] })),
  ...WEB_WORLD.flatMap((c) => Object.entries(c.words).map(([w, en]) => ({ id: `${c.hl}-${c.cc}-web-${w}`, hl: c.hl, gl: c.cc, stem: `${w} `, letters: c.hl === "ko" ? KO : c.hl === "ja" ? JA : EN, web: true, en }))),
].map(Object.freeze));

export const SPARKS = Object.freeze({
  seedDays: 3, // mornings a seed is only remembered before anything of it can be new
  newDays: 3, // a completion first offered within this many days is new
  holdDays: 2, // …and it must be offered on this many different mornings (one morning's flicker is not a spark)
  keepDays: 45,
  // 23.12 (the owner: "open it now"): of 175 new sparks that morning 131 waited for an English name (only Japanese was
  // named), 12 were asked and 8 of those ran out of the pass's 3 minutes. From then: every spark's language is read
  // in English by the open translation model on the runner (`sparkLang`, `tidyEnglish`), 40 are asked a run, on
  // their own 15-minute clock. Look only, as before: a spark named in another language is shown, never picked.
  perRun: 40, // sparks asked about on the marketplace a run
  askBudgetMs: 900_000,
  translatePerRun: 120,
  concurrency: 4,
  pauseMs: 300,
  maxFailures: 25,
  // ⏳ The pass's question budget (19.12): Google's suggestion host answered 403 after about 4,100 questions a
  // morning on 17, 18 and 19.12 — the spark seeds asked ~3,700 first, so the sealed race sheet and the births'
  // world readings that come after them got nothing and waited for an evening pass. The spark pass now stops
  // asking at this many questions; the seeds left are read by any later pass that day, the starting seed moves every
  // day so none is left out two mornings running, a seed is never asked twice a day, and the host is never asked
  // around its refusal.
  maxAsks: 2400,
});

const norm = (s) => String(s || "").toLowerCase().normalize("NFKC").replace(/\s+/g, " ").trim();
const daysBetween = (a, b) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000);

/** The questions of one seed: its opening words and each first letter. */
export const seedQueries = (seed) => seed.letters.map((l) => `${seed.stem}${l}`);

// Languages written in Latin letters: their completions are cut into words like English ones.
const LATIN_HL = new Set(["en", "de", "fr", "es", "it", "pt"]);
// Words that say for whom, how much or where to buy, in those languages, and the big stores' names (never a thing).
const FILLER_LATIN = new Set("damen herren kinder günstig kaufen preis billig original femme homme enfant prix pas cher acheter mujer hombre niña niño niños barato precio comprar donna uomo bambini prezzo economico comprare feminino masculino infantil barata preço comprar onde amazon shein temu aliexpress zara primark decathlon mercado livre mercadolibre ikea action lidl flipkart myntra meesho walmart target kmart rakuten coupang musinsa daiso".split(" "));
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
  if (LATIN_HL.has(seed.hl)) {
    const words = rest.split(/[^\p{L}0-9']+/u).filter((w) => w && !FILLER_EN.has(w) && !FILLER_LATIN.has(w) && !/^\d+$/.test(w));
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
    out.push({ seed: seed.id, hl: seed.hl, gl: seed.gl, box: seed.shop ? "shop" : seed.web ? "web" : "yt", en: seed.en || null, term, first: v.first, n: v.n });
  }
  return out.sort((a, b) => b.n - a.n || (a.term < b.term ? -1 : 1));
}

/** How far a seed's memory is: still filling, or reading. */
export const seedState = (memory, { rules = SPARKS } = {}) => ((memory?.days || []).length > rules.seedDays ? "READING" : "FILLING");

/**
 * A spark's name for the birth certificate: the category in English with the Latin words the box completed
 * ("שעון" + "casio vintage" → "watch casio vintage", meeting the same thing typed in the US), else the category with
 * its own words ("watch קסיו מוזהב": it meets only the same Hebrew words, from YouTube's box in Israel). A spark with
 * no category is its own words.
 */
export function birthName(spark) {
  const term = String(spark?.term || "").trim();
  if (!term) return "";
  if (!spark.en) return term;
  const latin = term.split(/\s+/).filter((w) => /^[a-z0-9][a-z0-9'-]*$/i.test(w) && /[a-z]/i.test(w));
  return `${spark.en} ${spark.hl === "he" && latin.length ? latin.join(" ") : term}`;
}

// 🔤 A spark's own language, for the open translation model (NLLB-200's language codes). Japanese keeps the naming
// model first; a language outside this list waits.
const NLLB = Object.freeze({ he: "heb_Hebr", ko: "kor_Hang", ja: "jpn_Jpan", de: "deu_Latn", fr: "fra_Latn", es: "spa_Latn", it: "ita_Latn", pt: "por_Latn", zh: "zho_Hans" });
export const sparkLang = (hl) => NLLB[String(hl || "").toLowerCase().slice(0, 2)] || null;

/**
 * A translated spark as a name to ask the store about: lower case, Latin letters and digits only, 2–6 words, none
 * repeated side by side. Anything else is no name (the spark waits), never a guess.
 */
export function tidyEnglish(text) {
  const t = String(text || "").toLowerCase().replace(/["'`.,;:!?()\[\]{}]/g, " ").replace(/\s+/g, " ").trim();
  if (!t || /[^a-z0-9 &+\/-]/.test(t)) return null;
  const words = t.split(" ").filter((w) => /[a-z]/.test(w));
  if (words.length < 2 || words.length > 6) return null;
  if (words.some((w, i) => i && w === words[i - 1])) return null;
  return words.join(" ");
}
