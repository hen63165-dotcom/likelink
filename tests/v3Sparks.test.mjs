// ✨ Sparks at the first makers and unboxers, read from the search box (radar-v3/lib/sparks.js,
// scripts/radar-v3/sparks.mjs). The owner, 4.12: "early sparks at micro-creators"; 5.12: "why are you
// looking for keys from me again… find the way". YouTube's own pages and its channels' feeds are closed
// by its robots.txt (read on a runner, 5.12) and its API takes a key, so the hunter reads what the open
// suggestion host shows of the same event: what YouTube's own search box completes after a maker's or
// an unboxer's opening words. Not "views over followers"; the earliest thing the open box shows.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { SEEDS, SPARKS, sparkLang, tidyEnglish, mergeSeed, seedQueries, seedState, sparksOf, termOf } from "../radar-v3/lib/sparks.js";
import { sparkPass } from "../scripts/radar-v3/sparks.mjs";
import { namePass } from "../scripts/radar-v3/look.mjs";

const day = (n) => new Date(Date.parse("2026-12-05T00:00:00Z") + n * 86_400_000).toISOString().slice(0, 10);
const seed = (id) => SEEDS.find((s) => s.id === id);

test("the seeds: makers' and unboxers' opening words in the US, Korea and Japan; no key, never YouTube's API or pages", () => {
  assert.ok(SEEDS.length >= 10);
  assert.deepEqual([...new Set(SEEDS.map((s) => s.gl))].sort(), ["au", "br", "de", "es", "fr", "gb", "il", "in", "it", "jp", "kr", "mx", "us"]);
  for (const s of SEEDS) { assert.ok(s.stem.endsWith(" ") && s.letters.length >= 10, s.id); assert.equal(seedQueries(s).length, s.letters.length); }
  assert.equal(seedQueries(seed("en-make"))[1], "how to make a b");
  const src = readFileSync("scripts/radar-v3/sparks.mjs", "utf8") + readFileSync("radar-v3/lib/sparks.js", "utf8");
  assert.ok(!/process\.env|API_KEY|googleapis|youtube\.com/i.test(src), "the spark reader holds a key or asks YouTube itself");
  assert.deepEqual([SPARKS.seedDays, SPARKS.newDays, SPARKS.holdDays, SPARKS.perRun], [3, 3, 2, 40]);
});

test("the thing a completion names: its seed's words and the words of how and where are dropped", () => {
  assert.equal(termOf(seed("en-make"), "how to make a butter squishy out of paper"), "butter squishy paper");
  assert.equal(termOf(seed("en-make"), "how to make a nano tape bubble easy"), "nano tape bubble");
  assert.equal(termOf(seed("en-diy"), "DIY  Crunchy Squishy"), "crunchy squishy");
  assert.equal(termOf(seed("en-squishy"), "squishy asmr"), null, "only a word of how");
  assert.equal(termOf(seed("en-make"), "minecraft house"), null, "not this seed's completion");
  assert.equal(termOf(seed("en-make"), "how to make a very long sentence about many many things here"), null);
  assert.equal(termOf(seed("ko-squishy"), "말랑이 테이프 만들기"), "테이프");
  assert.equal(termOf(seed("ja-gacha"), "ガチャガチャ カエル 新作"), "カエル");
  assert.equal(termOf(seed("ja-gacha"), "ガチャガチャ 開封"), null);
});

test("a spark: a thing the box did not offer on any earlier morning, offered on two mornings; a seed's first mornings only fill its memory", () => {
  const s = seed("en-make");
  let m = null;
  // Three mornings of memory: nothing can be new yet.
  for (const n of [-5, -4, -3]) m = mergeSeed(s, m, day(n), ["how to make a paper airplane", "how to make a origami crane easy"]);
  assert.equal(seedState(m), "FILLING");
  assert.deepEqual(sparksOf(s, m, day(-3)), []);
  m = mergeSeed(s, m, day(-2), ["how to make a paper airplane"]);
  assert.equal(seedState(m), "READING");
  // A new thing, one morning: a flicker, not a spark.
  m = mergeSeed(s, m, day(-1), ["how to make a paper airplane", "how to make a nano tape bubble easy", "how to make a glow jar"]);
  assert.deepEqual(sparksOf(s, m, day(-1)), []);
  // Offered again the next morning, in other words: the same thing, a spark. The flicker is gone.
  m = mergeSeed(s, m, day(0), ["how to make a paper airplane", "how to make a nano tape bubble"]);
  assert.deepEqual(sparksOf(s, m, day(0)), [{ seed: "en-make", hl: "en", gl: "us", box: "yt", en: null, term: "nano tape bubble", first: day(-1), n: 2 }]);
  // What the box always offered is never a spark; a thing new a week ago is no longer new.
  assert.ok(!sparksOf(s, m, day(0)).some((x) => x.term === "paper airplane"));
  for (const n of [1, 2, 3, 4]) m = mergeSeed(s, m, day(n), ["how to make a paper airplane", "how to make a nano tape bubble"]);
  assert.deepEqual(sparksOf(s, m, day(4)), []);
  // The memory holds things and days, never a completion's own text.
  assert.ok(!JSON.stringify(m).includes("how to make"));
  // A thing first offered while the seed was still filling its memory is never new.
  let early = null;
  for (const n of [-2, -1, 0]) early = mergeSeed(s, early, day(n), n >= -1 ? ["how to make a slime"] : []);
  assert.deepEqual(sparksOf(s, early, day(0)), []);
});

test("one morning on the runner: every seed asked through the open box; a half-read seed is not remembered that morning", async () => {
  const asked = [];
  const box = (answer) => async (url) => {
    if (/robots\.txt$/.test(url)) return { status: 404, text: async () => "" };
    const u = new URL(url);
    asked.push(u);
    return answer(u);
  };
  const two = SEEDS.filter((s) => s.id === "en-make" || s.id === "ko-squishy");
  const mine = {};
  const logs = [];
  const got = await sparkPass({ mine, today: day(0), seeds: two, log: (l) => logs.push(l), fetchImpl: box((u) => ({ status: 200, text: async () => JSON.stringify(["q", [`${u.searchParams.get("q")}bc zzwobbler`]]) })) });
  assert.deepEqual([got.tally.read, got.tally.unread, got.tally.asked, got.tally.answered], [2, 0, 40, 40]);
  // YouTube's own box, from the seed's own country and language, in UTF-8; the public suggestion host only.
  assert.ok(asked.every((u) => u.host === "suggestqueries.google.com" && u.searchParams.get("ds") === "yt" && u.searchParams.get("oe") === "utf-8"));
  assert.deepEqual([...new Set(asked.map((u) => `${u.searchParams.get("hl")}-${u.searchParams.get("gl")}`))].sort(), ["en-us", "ko-kr"]);
  assert.deepEqual(mine.sparks.seeds["en-make"].days, [day(0)]);
  assert.ok(Object.keys(mine.sparks.seeds["en-make"].seen).length >= 20);
  assert.match(logs[0], /^sparks from Google's and YouTube's own search boxes .*seeds 2: read now 2, read earlier today 0, unread 0 .*seeds still filling their memory \(3 mornings\) 2 · new today 0$/);
  assert.ok(!logs.join("\n").includes("zzwobbler"), "a completion in the log");
  // The same morning again: nothing is asked.
  const n = asked.length;
  await sparkPass({ mine, today: day(0), seeds: two, fetchImpl: box(() => { throw new Error("asked again"); }) });
  assert.equal(asked.length, n);
  // The next morning the box answers one question in three: the seed is not remembered that morning.
  let k = 0;
  const half = await sparkPass({ mine, today: day(1), seeds: two, fetchImpl: box(() => (k++ % 3 === 0 ? { status: 200, text: async () => JSON.stringify(["q", ["x"]]) } : { status: 429, text: async () => "" })) });
  assert.ok(half.tally.unread >= 1);
  assert.ok(!mine.sparks.seeds["en-make"].days.includes(day(1)) || !mine.sparks.seeds["ko-squishy"].days.includes(day(1)));
  // A closed door: nothing is asked, nothing is remembered.
  const closed = await sparkPass({ mine: {}, today: day(0), seeds: two, fetchImpl: async (url) => (/robots\.txt$/.test(url) ? { status: 200, text: async () => "User-agent: *\nDisallow: /" } : (() => { throw new Error("asked a closed door"); })()) });
  assert.deepEqual([closed.tally.door, closed.tally.read, closed.tally.unread], [false, 0, 2]);
});

test("a spark has a name and no picture: the stores' own best seller stands where a story's picture stands", async () => {
  const P = "https://ae01.alicdn.com/kf/";
  const axis = (i, j = null, w = 0) => Array.from({ length: 12 }, (_, d) => (d === i ? 1 : d === j ? w : 0));
  const row = (id, title, shop, orders, img) => ({ id, title, shop: String(shop), orders, price: 18, image: `${P}${img}.jpg`, image2: "" });
  const pics = { a: axis(0), b: axis(0, 1, 0.1), c: axis(0, 2, 0.15), d: axis(0, 3, 0.2), other: axis(7) };
  const eye = {
    picture: async (url) => { const k = /kf\/(\w+)\.jpg/.exec(url)?.[1]; if (!pics[k]) throw new Error("unread"); return { v: pics[k], vs: [pics[k]], bytes: new Uint8Array(4) }; },
    texts: async (list) => list.map(() => axis(11)),
    small: async () => null,
  };
  const store = {
    "nano tape bubble": [row("1", "Nano Tape Bubble Kit DIY", 501, 60, "a"), row("2", "nano tape bubble toy", 502, 40, "b"), row("3", "Blow Nano Tape Bubble Set", 503, 30, "c"), row("4", "nano tape bubble craft", 504, 20, "d"), row("5", "double sided tape", 505, 900, "other")],
    "glow jar": [row("9", "mason jar lamp", 601, 50, "other")],
  };
  const measure = async (name, { suggest = false } = {}) => {
    const rows = store[name] || [];
    const held = rows.filter((r) => name.split(" ").every((w) => r.title.toLowerCase().includes(w)));
    return { similar: rows.length, rows, pages: 1, rep: { listings: held.length, stores: new Set(held.map((r) => r.shop)).size, orders: held.reduce((t, r) => t + r.orders, 0), price: held.length ? 18 : null }, check: suggest ? { unknown: true, reason: "OK" } : { unknown: false, reason: "NOT_CHECKED" } };
  };
  const mine = {};
  const got = await namePass({ mine, state: { pool: {} }, things: [{ key: "box:en-make:nano tape bubble", name: "nano tape bubble" }, { key: "box:en-make:glow jar", name: "glow jar" }], today: day(0), eye, measure });
  // Four stores hold the name and their photos show one object, inside the band, quiet: early.
  assert.deepEqual([got[0].verdict, got[0].p.named.stores, got[0].p.named.orders, got[0].m.quiet], ["EARLY", 4, 150, "QUIET"]);
  assert.ok(got[0].s?.v && got[0].queries[0] === "nano tape bubble");
  // No listing holds the name: shown as that, and never a pick (there is no picture to hold anything against).
  assert.deepEqual([got[1].verdict, got[1].similar, got[1].p], ["NO_LISTING_HOLDS_THE_NAME", 1, undefined]);
  // Without the eye there is no second key, so nothing is asked.
  assert.deepEqual(await namePass({ mine, things: [{ key: "k", name: "nano tape bubble" }], today: day(0), eye: null, measure }), []);
});

// 🔎 Google's web box in Israel and the world (the owner, 7.12: "like a baby just born, before the whole world").
test("Google's web box in Hebrew: every category's first word, the thing it adds, stores and 'how much' dropped", () => {
  const web = SEEDS.filter((s) => s.web);
  assert.ok(web.some((s) => s.gl === "il" && s.hl === "he") && web.some((s) => s.gl === "us" && s.hl === "en"));
  const watch = seed("he-web-שעון");
  assert.equal(seedQueries(watch).length, 22);
  assert.equal(termOf(watch, "שעון who cares"), "who cares");
  assert.equal(termOf(watch, "שעון דלולו מחיר"), "דלולו");
  assert.equal(termOf(watch, "שעון לבן לנשים זול"), "לבן");
  assert.equal(termOf(watch, "שעון מחיר"), null);
  assert.equal(termOf(watch, "תיק שחור"), null); // another category's completion is never this seed's
});

test("a web seed asks Google's own box, a video seed YouTube's", async () => {
  const asked = [];
  const fake = async (url) => { asked.push(String(url)); return String(url).includes("robots.txt") ? new Response("User-agent: *\nAllow: /", { status: 200 }) : new Response(JSON.stringify(["q", []]), { status: 200 }); };
  const two = SEEDS.filter((s) => s.id === "en-make" || s.id === "he-web-שעון");
  await sparkPass({ mine: {}, today: "2026-12-07", fetchImpl: fake, seeds: two });
  const box = asked.filter((u) => !u.includes("robots"));
  assert.ok(box.some((u) => u.includes("ds=yt") && u.includes("how+to+make")));
  assert.ok(box.some((u) => !u.includes("ds=") && u.includes("gl=il")));
});

test("Israel's sparks can meet the world's in the birth certificate (8.12, the watch): a category in English, Latin words kept", async () => {
  const { birthName, CATEGORY_EN } = await import("../radar-v3/lib/sparks.js");
  assert.equal(CATEGORY_EN["שעון"], "watch");
  assert.equal(birthName({ hl: "he", en: "watch", term: "casio vintage" }), "watch casio vintage");
  assert.equal(birthName({ hl: "he", en: "watch", term: "קסיו מוזהב" }), "watch קסיו מוזהב");
  assert.equal(birthName({ hl: "en", en: "watch", term: "casio vintage" }), "watch casio vintage");
  assert.equal(birthName({ hl: "en", en: null, term: "paper squishy" }), "paper squishy");
  const yt = SEEDS.filter((s) => s.id.startsWith("he-yt-"));
  assert.equal(yt.length, SEEDS.filter((s) => s.id.startsWith("he-web-")).length, "YouTube's box in Israel after the same words: a second Israeli door");
  for (const s of yt) assert.equal(s.web, false);
  const { birthsOf } = await import("../radar-v3/lib/birth.js");
  const D = "2026-12-08";
  const r = birthsOf([
    { name: birthName({ hl: "he", en: "watch", term: "casio vintage" }), door: "spark-web", country: "il", first: D },
    { name: birthName({ hl: "en", en: "watch", term: "casio vintage" }), door: "spark-web", country: "us", first: D },
  ], D, { rules: { ...(await import("../radar-v3/lib/birth.js")).BIRTH, vocabulary: 1e9 } });
  assert.equal(r.births.length, 1, "the same watch typed in Israel and in the US is one thing, born");
});

test("the whole world (8.12): Google's web box in 13 countries, each word to one English category, Latin languages cut into words", async () => {
  const { birthName, termOf } = await import("../radar-v3/lib/sparks.js");
  const web = SEEDS.filter((s) => s.web);
  assert.ok(new Set(web.map((s) => s.gl)).size >= 12);
  for (const s of web) if (!["trending", "viral"].includes(s.stem.trim()) && s.stem.trim() !== "טרנד") assert.ok(s.en, `${s.id} names its category in English`);
  const de = SEEDS.find((s) => s.id === "de-de-web-uhr");
  assert.equal(termOf(de, "uhr casio vintage damen"), "casio vintage", "who it is for is never the thing");
  assert.equal(birthName({ hl: "de", en: "watch", term: "casio vintage" }), "watch casio vintage", "meets the same watch typed in the US");
  const fr = SEEDS.find((s) => s.id === "fr-fr-web-montre");
  assert.equal(termOf(fr, "montre casio vintage pas cher"), "casio vintage");
  assert.equal(new Set(SEEDS.map((s) => s.id)).size, SEEDS.length, "every seed has its own id");
});

test("the shopping box is a third door (8.12, the watch): typed to buy in the same week as on the web is born in one country", async () => {
  const shop = SEEDS.filter((s) => s.shop);
  assert.ok(shop.some((s) => s.gl === "il") && shop.some((s) => s.gl === "us"));
  for (const s of shop) assert.ok(s.web && s.en, s.id);
  const { birthsOf, BIRTH } = await import("../radar-v3/lib/birth.js");
  const D = "2026-12-08";
  const r = birthsOf([
    { name: "watch casio vintage", door: "spark-web", country: "il", first: D },
    { name: "watch casio vintage", door: "spark-shop", country: "il", first: D },
  ], D, { rules: { ...BIRTH, vocabulary: 1e9 } });
  assert.equal(r.births.length, 1, "web and shopping box in Israel: two kinds of door");
  const sparksSrc = (await import("node:fs")).readFileSync("scripts/radar-v3/sparks.mjs", "utf8");
  assert.match(sparksSrc, /shop: Boolean\(seed\.shop\)/, "the shopping box is really asked");
});

// 19.12: Google's suggestion host refused (403) after ~4,100 questions on 17–19.12, after the spark seeds had asked
// ~3,700, so the sealed race sheet and the births' world readings waited for an evening pass. The pass now stops at
// its question budget; the seeds left are counted (never a failure) and read by the day's later pass.
test("the spark pass stops at its question budget and leaves the rest for the day's later pass", async () => {
  const box = async (url) => (/robots\.txt$/.test(url) ? { status: 404, text: async () => "" } : { status: 200, text: async () => JSON.stringify(["q", ["x y"]]) });
  const two = SEEDS.filter((s) => s.id === "en-make" || s.id === "ko-squishy");
  const per = two[0].letters.length;
  const mine = {};
  const got = await sparkPass({ mine, today: day(0), seeds: two, fetchImpl: box, rules: { ...SPARKS, maxAsks: per } });
  assert.equal(got.tally.read, 1); assert.equal(got.tally.deferred, 1); assert.equal(got.tally.unread, 0);
  assert.ok(got.tally.asked <= per);
  assert.deepEqual(mine.sparks.left, { d: day(0), n: 1 });
  const later = await sparkPass({ mine, today: day(0), seeds: two, fetchImpl: box });
  assert.equal(later.tally.already, 1); assert.equal(later.tally.read, 1);
  assert.deepEqual(mine.sparks.left, { d: day(0), n: 0 });
  assert.equal(SPARKS.maxAsks, 2400);
});

test("the seeds the budget leaves for later move every day", async () => {
  const box = async (url) => (/robots\.txt$/.test(url) ? { status: 404, text: async () => "" } : { status: 200, text: async () => JSON.stringify(["q", ["x y"]]) });
  const two = SEEDS.filter((s) => s.id === "en-make" || s.id === "ko-squishy");
  const readOn = async (d) => { const mine = {}; await sparkPass({ mine, today: d, seeds: two, fetchImpl: box, rules: { ...SPARKS, maxAsks: two[0].letters.length } }); return Object.keys(mine.sparks.seeds); };
  assert.notDeepEqual(await readOn("2026-12-19"), await readOn("2026-12-20"));
});

test("23.12: every spark's language is read in English, and only a clean 2-6 word name is asked about", () => {
  assert.deepEqual([SPARKS.perRun, SPARKS.askBudgetMs, SPARKS.translatePerRun], [40, 900_000, 120]);
  assert.equal(sparkLang("he"), "heb_Hebr");
  assert.equal(sparkLang("ko"), "kor_Hang");
  assert.equal(sparkLang("de"), "deu_Latn");
  assert.equal(sparkLang("xx"), null, "a language outside the list waits");
  for (const s of SEEDS) if (s.hl !== "en") assert.ok(sparkLang(s.hl), `seed ${s.id} has a language the model reads`);
  assert.equal(tidyEnglish("Smart Watch for Kids."), "smart watch for kids");
  assert.equal(tidyEnglish("watch"), null, "one word names nothing");
  assert.equal(tidyEnglish("a new product a new product a new product"), null, "too long");
  assert.equal(tidyEnglish("watch watch strap"), null, "a repeated word is the model stuttering");
  assert.equal(tidyEnglish("שעון חכם"), null, "an untranslated answer is no name");
  assert.equal(tidyEnglish(""), null);
});
