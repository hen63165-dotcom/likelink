// 🇬🇧 The English radar page says everything in English (the owner, 2.12: "/en is all English, /radar is all
// Hebrew"). The frozen engine writes its labels and evidence lines in Hebrew only; src/lib/radar/english.js turns
// a copy of the board into English for the English page: fixed labels from a table, evidence lines from their
// templates with the same numbers and dates, and a line with no English template left out. Sealed texts are copied
// as they are, so the page's own browser check of the seals still matches.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DOOR_EN, HEBREW, LABELS, doorEn, enDay, englishBoard, toEnglish } from "../src/lib/radar/english.js";
import { NEXT_DOORS, SOURCES } from "../src/lib/growth/radarCore.js";
import { GAP_STATES } from "../src/lib/growth/israelGap.js";
import { WORLD_STATES } from "../src/lib/growth/worldPulse.js";
import { enCardTitle } from "../src/lib/heName.js";

const read = (f) => readFileSync(f, "utf8");
const hebrewLeft = (x, path = "", out = []) => {
  if (Array.isArray(x)) x.forEach((v, i) => hebrewLeft(v, `${path}[${i}]`, out));
  else if (x && typeof x === "object") for (const [k, v] of Object.entries(x)) hebrewLeft(v, `${path}.${k}`, out);
  else if (typeof x === "string" && HEBREW.test(x)) out.push(`${path}: ${x}`);
  return out;
};

const concept = {
  id: "mini-food-squishy", stage: "RISING", stageHe: "בעלייה", he: "סט סקווישי אוכל מיני", en: "mini food squishy set",
  accel: { state: "STARTING", he: "מתחיל לצמוח" }, lifecycleHe: "מתהווה", windowHe: "חלון פתוח", actionHe: "לעקוב",
  gap: { state: "GAP", he: "עוד לא מחפשים בעברית", confidenceHe: "ודאות גבוהה", evidence: [
    { k: "g", text: "גוגל בישראל, בעברית (״סקווישי אוכל״): אין עדיין השלמות לחיפוש (2.12)." },
    { k: "us", text: "גוגל בארה״ב, באנגלית: מחפשים את זה (2.12)." },
    { k: "x", text: "שורה חופשית בלי תבנית באנגלית." },
  ] },
  world: { state: "EARLY", he: "מתחילים לחפש בעולם", evidence: ["מחפשים את זה ב: ארה״ב, קנדה (2.12).", "לפני (30.11): ב־1 מקורות; היום: ב־1."] },
  evidence: [
    { k: "demand", text: "קצב ההזמנות בין 30.11 ל־2.12: +19% בשבוע (חציון של 3 פריטים שנמדדו בשני הימים)." },
    { k: "size", text: "הזמנות ב־30 הימים האחרונים ב־20 הפריטים המובילים: 4,340 ← 4,344." },
    { k: "supply", text: "מוכרים נכנסים: 75 מודעות חדשות בין 30.11 ל־2.12 (+13% בשבוע)." },
  ],
  alpha: { confidenceHe: "ודאות בינונית", components: {
    global: { evidence: "מתחיל לצמוח: +38.6% בשבוע בהזמנות של 30 יום (26.11–2.12, 7 מדידות, אליאקספרס)" },
    israel: { evidence: "בישראל: עוד לא מחפשים בעברית (ודאות גבוהה) — גוגל ויוטיוב בעברית" },
    private: { missing: "רק 2 אירועים באתר ב־30 יום (צריך 20)" },
  } },
  explain: { why: ["מתחיל לצמוח באליאקספרס: +38.6% בשבוע (26.11–2.12)."], risks: ["הקצב מאט."], now: [], missing: [], positioning: "מ־₪130.39 באליאקספרס, עם משלוח לישראל", angle: "זווית חופשית", audience: { text: "קהל", basis: "כלל" } },
  match: ["סקווישי אוכל"],
  opportunity: { checks: [{ id: "real", ok: true, he: "מוצר אמיתי מהחנות (מספר פריט ושם)" }, { id: "orders", ok: true, he: "300 הזמנות ומעלה ב־30 יום" }] },
  pick: { itemId: "1", title: "– מייבש כביסה נייד מתקפל", momentum: { state: "SLOW", he: "יציב", line: "הזמנות ב־30 יום של הפריט: 503 ב־25.11 ← 505 ב־2.12 (+0.4% בשבוע)." } },
};
const board = {
  at: "2026-12-02",
  concepts: [concept],
  globe: { countries: [{ id: "us", he: "ארה״ב" }], waves: [{ id: "mini-food-squishy", he: "סט סקווישי אוכל מיני", q: "סקווישי אוכל" }] },
  challenge: { open: null, recent: [{ id: "ch-1", radar: "mini-food-squishy", radarLabel: "סט סקווישי", options: [{ concept: "mini-food-squishy", label: "סט סקווישי" }, { concept: "pilates-bar", label: "מוט פילאטיס" }], winners: [], winnerLabels: [], text: "ch-1|2026-11-16|mini-food-squishy,pilates-bar|radar=mini-food-squishy|salt=x", seal: { sha256: "ab", text: "שורה חתומה בעברית" } }] },
  site: { hot: [{ id: "s1", he: "חם עכשיו", title: "איפור מברשות" }] },
  pool: { list: [{ id: "p1", title: "מכנסי קיץ", storeTitle: "מכנסי קיץ לנשים", words: "summer pants" }] },
  brain: { books: { fresh: { signals: [{ he: "מחיר עד ₪20" }, { he: "קצב של 80% או יותר בשבוע" }] } } },
  ledger: { text: "early=ab\nשורה", root: "cd" },
};

test("the English board has no Hebrew left, keeps every number, and copies sealed texts unchanged", () => {
  const e = englishBoard(board);
  // The sealed parts stay exactly as sealed (the page recomputes their hashes in the browser).
  assert.deepEqual(e.ledger, board.ledger);
  assert.equal(e.challenge.recent[0].seal, board.challenge.recent[0].seal);
  assert.equal(e.challenge.recent[0].text, board.challenge.recent[0].text);
  const { ledger, ...worded } = e;
  const { seal, ...ch } = e.challenge.recent[0];
  assert.deepEqual(hebrewLeft({ ...worded, challenge: { recent: [ch] } }), []);
  const c = e.concepts[0];
  assert.equal(c.stageHe, "Rising");
  assert.equal(c.gap.he, "Still quiet in Hebrew search");
  assert.equal(c.gap.evidence.length, 2, "a line with no English template is left out");
  assert.equal(c.evidence[0].text, "Order pace between Nov 30 and Dec 2: +19% a week (median of 3 items read on both days).");
  assert.equal(c.evidence[1].text, "Orders in the last 30 days across the top 20 items: 4,340 → 4,344.");
  assert.equal(c.world.evidence[0], "Searched in: US, Canada (Dec 2).");
  assert.equal(c.alpha.components.global.evidence, "Starting to grow: +38.6% a week in 30-day orders (Nov 26 – Dec 2, 7 readings, AliExpress)");
  assert.equal(c.pick.momentum.line, "The listing's 30-day orders: 503 on Nov 25 → 505 on Dec 2 (+0.4% a week).");
  assert.equal(c.pick.title, "AliExpress listing", "a seller's Hebrew title reads as what it is");
  assert.equal(e.pool.list[0].title, "summer pants", "the store's own English words when the record has them");
  assert.equal(e.globe.countries[0].he, "US");
  assert.deepEqual(e.challenge.recent[0].options.map((o) => o.label), [c.he, "Pilates bar"]);
  assert.deepEqual(c.match, []);
  assert.equal(c.explain.angle, "");
  // The original board is left as it was.
  assert.equal(board.concepts[0].gap.evidence.length, 3);
  assert.equal(board.concepts[0].stageHe, "בעלייה");
});

test("every fixed label the page can show has its English, and the English is positive", () => {
  for (const s of [...Object.values(GAP_STATES), ...Object.values(WORLD_STATES)]) assert.ok(LABELS[s.he], `English for ${s.he}`);
  for (const d of [...SOURCES, ...NEXT_DOORS]) assert.ok(DOOR_EN[d.door], `English for the door ${d.door}`);
  for (const v of [...Object.values(LABELS), ...Object.values(DOOR_EN)]) {
    assert.ok(!HEBREW.test(v), v);
    assert.doesNotMatch(v, /\b(not|no|never|doesn't|don't|isn't|without)\b/i, `positive English: ${v}`);
  }
  assert.equal(doorEn("API השותפים הרשמי"), "The official affiliate API");
  assert.equal(toEnglish("plain English"), "plain English");
  assert.equal(toEnglish("טקסט חופשי בלי תבנית"), null);
  assert.equal(enDay("2.12"), "Dec 2");
});

test("the English page reads the board through englishBoard, and its card titles are English", () => {
  const page = read("src/components/discover/radar.jsx");
  assert.match(page, /lang === "en" \? englishBoard\(displayBoard\(rawBoard, lang\)\) : displayBoard\(rawBoard, lang\)/);
  assert.match(page, /title=\{L\(cardTitle\(w\.title\), enCardTitle\(w\.title\)\)\}/);
  assert.match(page, /\{L\(x\.door, doorEn\(x\.door\)\)\}/);
  assert.equal(enCardTitle("Women Knit Hoodie Wide Pants Set"), "Hoodie");
  assert.equal(enCardTitle("2026 new boots for women"), "Boots");
  assert.equal(enCardTitle("Charger for watch"), "Charger");
  assert.equal(enCardTitle("xyz"), "New listing");
  const lib = read("src/lib/radar/english.js");
  for (const m of lib.matchAll(/^import .* from "([^"]+)";$/gm)) assert.match(m[1], /^(\.\.\/growth\/runReceipt\.js|\.\/signals\.js)$/, `read-only imports only: ${m[1]}`);
  const frozen = JSON.parse(read("tests/fixtures/v1-freeze.json"));
  const files = Object.keys(frozen.files || frozen);
  for (const f of ["src/lib/radar/english.js", "src/lib/heName.js"]) assert.ok(!files.includes(f), `${f} is outside V1's frozen files`);
});

test("a seller title that names a brand stays hidden on the takeoff list", () => {
  const page = read("src/components/discover/radar.jsx");
  assert.match(page, /!x\.brand && !identityRefusal\(x\.title\)/);
  assert.match(page, /x\.phrase && !x\.brand && !identityRefusal\(x\.title\) && !identityRefusal\(x\.phrase\)/);
});

test("/en/radar's first paint is an English document, and both radar addresses name each other", async () => {
  const { radarStaticMainEn, withRadarAlternates, withRadarMainEn } = await import("../src/lib/radar/staticEn.js");
  const shell = '<!doctype html>\n<html lang="he" dir="rtl">\n  <head>\n    <meta property="og:locale" content="he_IL" />\n    <meta property="og:locale:alternate" content="en_US" />\n  </head>\n  <body><div dir="rtl" lang="he" class="ll-first"><main><h1>ההמלצות של היוצרים</h1></main></div></body>\n</html>';
  const out = withRadarAlternates(withRadarMainEn(shell, board), "https://likelink2.vercel.app");
  assert.match(out, /<html lang="en" dir="ltr">/);
  assert.match(out, /<div dir="ltr" lang="en" class="ll-first">/);
  assert.match(out, /<meta property="og:locale" content="en_US" \/>/);
  assert.match(out, /hreflang="he" href="https:\/\/likelink2\.vercel\.app\/radar"/);
  assert.match(out, /hreflang="en" href="https:\/\/likelink2\.vercel\.app\/en\/radar"/);
  const main = out.slice(out.indexOf("<main>"), out.indexOf("</main>"));
  assert.ok(!HEBREW.test(main.replace(/<a href="\/radar" hreflang="he" lang="he">עברית<\/a>/, "")), "English only, the language link aside");
  assert.match(radarStaticMainEn(null), /LikeLink Radar: early supply and demand signals for ecommerce/);
  assert.doesNotMatch(radarStaticMainEn(null), /<h2>Today<\/h2>/, "without a board only the fixed facts");
  assert.doesNotMatch(main, /\b(not|never|no|only|first in the world|before everyone)\b/i);
  const pre = read("scripts/prerender-products.mjs");
  assert.match(pre, /page\.path === "\/en\/radar" \? withRadarMainEn\(head, radarBoard\)/);
});
