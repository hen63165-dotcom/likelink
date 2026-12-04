// 📊 The radar page for sellers, brands and importers (the owner, 2.12): one name per kind in the page's
// language, no tag that is not a product, one card per product, every card opening its drawer, the source
// named exactly and the Bitcoin lock as one badge. A display layer over the sealed board: nothing here may
// change a number, a rule or a seal of the frozen engine (FREEZE.md, until 29.12).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  EN_FIX, HE_FIX, KIND_LABELS, NAMES, NOT_A_PRODUCT, SAME_AS, dayLabel, displayBoard, displayName, filterSignals,
  indexLines, kindsOf, kpisOf, sealLine, sealOf, signalsOf, sourcesOf, whyOf,
} from "../src/lib/radar/signals.js";
import { parsePath } from "../src/utils/routing.js";
import { SECTION_SEO, sectionSeo } from "../src/lib/publicSeo.js";

const read = (f) => readFileSync(f, "utf8");
const HEB = /[֐-׿]/;
const LATIN = /[A-Za-z]/;
const series = (start, vals) => vals.map((v, i) => [`2026-11-${String(start + i).padStart(2, "0")}`, v]);

const concept = (o) => ({
  id: "x", he: "", en: "", kind: "", auto: false, stage: "STEADY", gateWhy: "stage",
  today: { orders: 100, listings: 50, price: 9.5 }, series: series(26, [90, 95, 100]), listings: series(26, [50, 50, 50]),
  supply: { state: "BALANCED", demandWeekPct: 5, supplyWeekPct: 4, gap: 1, orders: 100, listings: 50, perListing: 2, days: 2 },
  worldGap: { d: "2026-11-28", measured: 52, searched: 3 }, gap: { state: "QUIET" }, ...o,
});

const board = {
  at: "2026-11-28T03:00:00.000Z",
  concepts: [
    concept({ id: "leopard-print-skirt", he: "חצאית מנומרת", en: "leopard print midi skirt women", kind: "style", supply: { state: "UNDERSUPPLIED", demandWeekPct: 59.2, supplyWeekPct: 1.9, gap: 57.3, orders: 3025, listings: 900, perListing: 3.4, days: 4 }, today: { orders: 3025, listings: 900, price: 40 } }),
    concept({ id: "auto-watch-band", he: "watch band", en: "watch band", kind: "watches", auto: true, stage: "PEAK", supply: { state: "UNDERSUPPLIED", demandWeekPct: 116.8, supplyWeekPct: 0.1, gap: 116.7, orders: 232493, listings: 280709, perListing: 0.83, days: 4 }, today: { orders: 232493, listings: 280709, price: 8 } }),
    concept({ id: "auto-watch-strap", he: "watch strap", en: "watch strap", kind: "watches", auto: true, stage: "PEAK", supply: { state: "UNDERSUPPLIED", demandWeekPct: 73.6, supplyWeekPct: 0.1, gap: 73.5, orders: 231904, listings: 258245, perListing: 0.9, days: 4 }, today: { orders: 231904, listings: 258245, price: 8 } }),
    concept({ id: "auto-budget-friendly", he: "budget friendly", en: "budget friendly", auto: true, stage: "STEADY", supply: { state: "UNDERSUPPLIED", demandWeekPct: 90, supplyWeekPct: 1, gap: 89, orders: 9, listings: 9, perListing: 1, days: 4 } }),
    concept({ id: "auto-new-thing", he: "new thing", en: "new thing", kind: "home", auto: true }),
    concept({ id: "mini-food-squishy-set", he: "סט סקווישי אוכל מיני", en: "mini food squishy set", kind: "kids", stage: "RISING", gateWhy: "noise" }),
    concept({ id: "ear-cuff", he: "עגיל קאף בלי חור", en: "ear cuff no piercing", kind: "earrings", gateWhy: "ok", stage: "EMERGING", pick: { itemId: "1005001", title: "עגיל קאף כסוף", image: "https://ae01.alicdn.com/kf/a.jpg", price: 12, buy: "https://s.click.aliexpress.com/e/_x" } }),
  ],
  supply: {
    measured: 7, under: 4, over: 0, record: { calls: 3, graded: 0, nextDue: "2026-12-10", followPct: 15 },
    seal: { d: "2026-11-30", text: ["auto-watch-strap|2026-11-26|control|255849|2026-12-10|-", "auto-watch-band|2026-11-30|call|280306|2026-12-14|-", "leopard-print-skirt|2026-11-26|call|900|2026-12-10|-"].join("\n") },
  },
  record: { calls: 2, graded: 0, nextDue: "2026-12-05" },
  callGate: { rising: 1, called: 0 },
  anchors: { days: 9, list: [{ d: "2026-11-30", height: 978221, block: "0".repeat(64) }, { d: "2026-11-26", height: 977709, block: "1".repeat(64) }] },
  sourcesToday: { aliexpress: "OK", worldGap: "OK", trade: "OK", tradeUk: "OK", tradeUs: "FAILED" },
  receipt: { sources: { aliexpress: { asked: 10, answered: 9 }, youtube: { countries: ["us", "gb", "il"] }, suggest: { countries: ["il"] } } },
};

test("one name per kind in the page's language: Hebrew on /radar, English on /en/radar", () => {
  const he = signalsOf(board, "he").list.map((r) => r.name);
  const en = signalsOf(board, "en").list.map((r) => r.name);
  for (const n of he) assert.ok(HEB.test(n) && !LATIN.test(n), `Hebrew only: ${n}`);
  for (const n of en) assert.ok(!HEB.test(n), `English only: ${n}`);
  assert.equal(displayName(board.concepts[1], "he"), "רצועות לשעון");
  assert.equal(displayName(board.concepts[1], "en"), "Watch straps");
  assert.equal(displayName(board.concepts[0], "en"), "Leopard print midi skirt", "the store phrase without the gender word, capitalised");
  assert.equal(displayName(board.concepts[6], "he"), "עגיל קאף נצמד", "said as what it IS");
  assert.equal(displayName(board.concepts[6], "en"), "Clip-on ear cuff");
  for (const v of Object.values(NAMES)) { assert.ok(HEB.test(v.he) && !LATIN.test(v.he), v.he); assert.ok(!HEB.test(v.en), v.en); }
  for (const v of Object.values(HE_FIX)) assert.ok(HEB.test(v) && !LATIN.test(v), v);
  for (const v of Object.values(EN_FIX)) assert.ok(!HEB.test(v), v);
  for (const v of Object.values(KIND_LABELS)) { assert.ok(!LATIN.test(v.he), v.he); assert.ok(!HEB.test(v.en), v.en); }
});

test("a sealed name that is not a product, or a new kind without a name yet, waits off the list and is counted", () => {
  assert.ok(NOT_A_PRODUCT.has("auto-budget-friendly"));
  assert.equal(displayName(board.concepts[3], "he"), null);
  assert.equal(displayName(board.concepts[4], "en"), null, "a new kind is never translated by guess");
  const { list, waiting } = signalsOf(board, "he");
  assert.equal(waiting, 2);
  assert.ok(!list.some((r) => r.ids.includes("auto-budget-friendly") || r.ids.includes("auto-new-thing")));
  const shown = displayBoard(board, "he");
  assert.equal(shown.concepts.length, board.concepts.length, "the sealed board keeps every kind");
  assert.equal(shown.concepts.find((c) => c.id === "auto-budget-friendly").waits, true);
  assert.equal(shown.concepts.find((c) => c.id === "auto-watch-band").he, "רצועות לשעון");
  assert.equal(shown.concepts.find((c) => c.id === "auto-watch-band").storeWords, "watch band");
  assert.deepEqual(shown.concepts.find((c) => c.id === "auto-watch-band").supply, board.concepts[1].supply, "numbers untouched");
});

test("one product sealed under two names is one card, the bigger measurement leading and both kept", () => {
  assert.equal(SAME_AS["auto-watch-band"], SAME_AS["auto-watch-strap"]);
  const { list, merged } = signalsOf(board, "en");
  const w = list.filter((r) => r.name === "Watch straps");
  assert.equal(w.length, 1);
  assert.equal(merged, 1);
  assert.deepEqual(w[0].ids.sort(), ["auto-watch-band", "auto-watch-strap"]);
  assert.equal(w[0].orders, 232493);
  assert.equal(w[0].also[0].orders, 231904);
});

test("filters, sort and search work on the real fields", () => {
  const { list } = signalsOf(board, "he");
  assert.deepEqual(filterSignals(list, { sort: "gap" }).map((r) => r.id).slice(0, 2), ["auto-watch-band", "leopard-print-skirt"]);
  assert.equal(filterSignals(list, { sort: "volume" })[0].id, "auto-watch-band");
  assert.deepEqual(filterSignals(list, { market: "ahead" }).map((r) => r.id).sort(), ["auto-watch-band", "leopard-print-skirt"]);
  assert.deepEqual(filterSignals(list, { market: "rising" }).map((r) => r.id).sort(), ["ear-cuff", "mini-food-squishy-set"]);
  assert.deepEqual(filterSignals(list, { market: "passed" }).map((r) => r.id), ["ear-cuff"]);
  assert.deepEqual(filterSignals(list, { q: "מנומרת" }).map((r) => r.id), ["leopard-print-skirt"]);
  assert.deepEqual(filterSignals(list, { kind: "kids" }).map((r) => r.id), ["mini-food-squishy-set"]);
  assert.ok(kindsOf(list).every((k) => k.label && k.count > 0));
});

test("the Bitcoin badge names the locked day, the check day and the block only when the day is anchored", () => {
  const w = sealOf(board, ["auto-watch-band", "auto-watch-strap"]);
  assert.equal(w.role, "call", "a call wins over a comparison entry");
  assert.equal(w.day, "2026-11-30");
  assert.equal(w.anchor.height, 978221);
  assert.match(w.anchor.url, /^https:\/\/mempool\.space\/block\/0{64}$/);
  assert.equal(sealLine(w, "en"), "Verified on Bitcoin · locked Nov 30 · public check Dec 14 · block #978,221");
  assert.match(sealLine(w, "he"), /^מאומת בביטקוין · ננעל 30\.11 · הבדיקה הפומבית 14\.12 · בלוק/);
  // a day still ahead is never said in the past tense (the owner, 3.12: every label true to its data)
  assert.doesNotMatch(sealLine(w, "he"), /נבדק /);
  assert.doesNotMatch(sealLine(w, "en"), /\bchecked\b/);
  const pending = sealOf({ ...board, anchors: { list: [] } }, ["leopard-print-skirt"]);
  assert.equal(pending.anchor, null);
  assert.equal(sealLine(pending, "en"), "Locked Nov 26 · public check Dec 10 · Bitcoin timestamp on its way");
  assert.equal(sealOf(board, ["mini-food-squishy-set"]), null);
  assert.equal(dayLabel("2026-12-02", "en"), "Dec 2");
  assert.equal(dayLabel("2026-12-02", "he"), "2.12");
});

test("the drawer's facts come from the kind's own numbers", () => {
  const { list } = signalsOf(board, "he");
  const skirt = list.find((r) => r.id === "leopard-print-skirt");
  const why = whyOf(skirt, "he");
  assert.match(why[0], /59\.2%.*1\.9%.*57\.3 נקודות/);
  assert.match(whyOf(skirt, "en")[0], /Orders grow \+59\.2% a week while listings grow \+1\.9%: demand is ahead of supply by 57\.3 points\./);
  const lines = indexLines(skirt);
  assert.equal(lines.orders[0], 100);
  assert.equal(lines.listings.at(-1), 100);
  const cuff = list.find((r) => r.id === "ear-cuff");
  assert.equal(cuff.pick.itemId, "1005001", "an example only from a pick that names the kind and carries no brand");
  assert.equal(list.find((r) => r.id === "auto-watch-band").pick, null, "a kind the radar found by itself shows no example: its pick was never matched to the kind");
});

test("the hero's numbers: from the list when the kinds are open, from the board's counts behind the lock", () => {
  const { list } = signalsOf(board, "he");
  const open = kpisOf(board, list);
  assert.equal(open.kinds, list.length);
  assert.equal(open.ahead, 2);
  assert.equal(open.sealedCalls, 5);
  assert.equal(open.nextCheck, "2026-12-05");
  assert.equal(open.latest.height, 978221);
  const locked = kpisOf({ ...board, concepts: [] }, null);
  assert.equal(locked.kinds, 7);
  assert.equal(locked.ahead, 4);
  const src = sourcesOf(board);
  assert.deepEqual(src.store, { asked: 10, answered: 9 });
  assert.equal(src.searchCountries, 3);
  assert.equal(src.customs, 2, "only the doors the run read count");
  assert.equal(sourcesOf({ sourcesToday: { aliexpress: "FAILED" } }).store, null, "a source that failed is never named as read");
});

// Every visible sentence of the new files: Hebrew without "לא"/"אין"/"ללא" as a word, English positive,
// no promise or hype (the owner's rules of 16.11 and the radar's voice).
const pairs = (src) => [...src.matchAll(/L\(\s*(["`])((?:\\.|(?!\1)[\s\S])*)\1\s*,\s*(["`])((?:\\.|(?!\3)[\s\S])*)\3\s*\)/g)].map((m) => [m[2], m[4]]);
test("the new page speaks in what IS, in both languages, and promises nothing", () => {
  const jsx = read("src/components/discover/RadarSignals.jsx");
  const lib = read("src/lib/radar/signals.js");
  const ps = pairs(jsx);
  assert.ok(ps.length > 30, "the page's sentences were found");
  const libHe = [...lib.matchAll(/he: "([^"]+)"/g)].map((m) => m[1]);
  const libEn = [...lib.matchAll(/en: "([^"]+)"/g)].map((m) => m[1]);
  for (const h of [...ps.map((p) => p[0]), ...libHe]) {
    assert.doesNotMatch(h, /(^|[\s"`(״])(לא|אין|ללא)(?=[\s".,:)`״]|$)/, h);
    assert.doesNotMatch(h, /בטוח|מובטח|יהיה להיט|תחזית|היחיד|לפני כולם|!/, h);
  }
  for (const e of [...ps.map((p) => p[1]), ...libEn]) {
    assert.doesNotMatch(e, /\b(?:not|no|never|cannot|can't|don't|doesn't|guarantee|the only)\b/i, e);
    assert.doesNotMatch(e, /!|before everyone|before the market/i, e);
    assert.ok(!HEB.test(e), `English only: ${e}`);
  }
});

test("the radar page is for sellers, brands and importers: the consumer blocks live on their own pages", () => {
  const radar = read("src/components/discover/radar.jsx");
  const page = radar.slice(radar.indexOf("export function RadarPage("));
  for (const gone of ['to="/join"', "TelegramJoin", "<InviteBox", "<PicksBox", "<StoryStrip", "studio/add-product", "<Crowd ", "/magic?u=", "יוצרת או מוכרת", "כל יום מציאות חדשות", "כפתור הקסם\", \"✨"]) {
    assert.ok(!radar.includes(gone) || !page.includes(gone), `${gone} is off the radar page`);
  }
  assert.ok(!radar.includes("studio/add-product"), "no studio button on any radar card");
  assert.ok(!radar.includes("/magic?u="), "no magic-button link on any radar card");
  assert.match(page, /<SignalsHero board=\{board\} line=\{L\(RADAR_LINE\.he, RADAR_LINE\.en\)\}/);
  assert.match(page, /<SignalsExplorer board=\{board\} gated=\{gated\}/);
  assert.doesNotMatch(radar, /מקום לייצר|על פני \$\{|הבינה המלאכותית קוראת/, "the internal phrasings are gone");
  // The one affiliate note stays, for the store buttons the page still has.
  assert.equal((radar.match(/lx-rdr-footnote/g) || []).length, 1);
});

test("every card is a button that opens a dialog, with a visible arrow, and the drawer closes by Esc, button or backdrop", () => {
  const jsx = read("src/components/discover/RadarSignals.jsx");
  assert.match(jsx, /<button type="button" className="rs-card" onClick=\{\(\) => onOpen\(r\)\} aria-haspopup="dialog">/);
  assert.match(jsx, /className="rs-card-more">\{L\("צפייה בנתונים", "View data"\)\}<Arrow/);
  assert.match(jsx, /role="dialog" aria-modal="true" aria-labelledby="rs-drawer-title"/);
  assert.match(jsx, /e\.key === "Escape"/);
  assert.match(jsx, /aria-label=\{L\("סגירה", "Close"\)\}/);
  assert.match(jsx, /onMouseDown=\{\(e\) => \{ if \(e\.target === e\.currentTarget\) onClose\(\); \}\}/);
  assert.match(jsx, /<select value=\{sort\}/);
  assert.match(jsx, /<input type="search"/);
});

test("/radar is Hebrew and /en/radar is English, each with its own head", () => {
  assert.deepEqual(parsePath("/radar"), { type: "radar" });
  assert.deepEqual(parsePath("/en/radar"), { type: "radar", lang: "en" });
  const vercel = JSON.parse(read("vercel.json"));
  assert.ok(vercel.rewrites.some((r) => r.source === "/en/radar" && r.destination === "/"));
  assert.equal(SECTION_SEO.radarEn.path, "/en/radar");
  const en = sectionSeo("radarEn", { lang: "he" });
  assert.ok(!HEB.test(en.title) && !HEB.test(en.description), "the English page's head is English");
  assert.match(read("src/components/discover/PublicSite.jsx"), /routeLang=\{route\.lang === "en" \? "en" : "he"\}/);
  const page = read("src/components/discover/radar.jsx");
  assert.match(page, /setLang\(routeLang, \{ persist: false \}\)/, "the address sets the language without changing the visitor's saved choice");
});

test("the display layer never touches the frozen engine", () => {
  const frozen = JSON.parse(read("tests/fixtures/v1-freeze.json"));
  const files = Object.keys(frozen.files || frozen);
  for (const f of ["src/lib/radar/signals.js", "src/components/discover/RadarSignals.jsx", "src/components/discover/radarSignals.css"]) assert.ok(!files.includes(f), `${f} is outside V1's frozen files`);
  const lib = read("src/lib/radar/signals.js");
  assert.doesNotMatch(lib, /radar-v2\//, "V2 is never loaded here");
  for (const m of lib.matchAll(/^import .* from "([^"]+)";$/gm)) assert.match(m[1], /^\.\.\/growth\/(callGate|storeGate)\.js$/, `read-only imports only: ${m[1]}`);
});
