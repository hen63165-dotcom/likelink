// 🎨 The home and /en redesign (the owner, 30.11: "luxury minimalism, clear in one second, everything in one click").
// What is pinned: the headline is at most 7 words; the trust line says only what a fresh record backs; the traffic
// light maps every measured level and reads as measuring otherwise; the live example is a real listing on the site's
// own shelf; the home and /en share one core (the lights, the example, the trust rule); the three paths; one primary
// navigation for the dock and the menu; the raw customs and factory numbers in their own tab; every new public
// sentence says what IS (no "לא"/"אין"); and none of it touches the radar's logic or a frozen file.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { HOME, ROUTES, runningList, trustLine, homeStaticMain } from "../src/lib/v2Home.js";
import * as T from "../src/lib/v2/trapCheck.js";
import * as S from "../public/v2-check.js";

const read = (f) => readFileSync(f, "utf8");
const NO_WORD = /(?:^|[^א-ת])[ושכלבמה]{0,2}(?:לא|אין)(?=[^א-ת]|$)/;
const board = {
  at: "2026-11-29T14:30:47Z",
  receipt: { finished: "2026-11-29T15:00:28Z", sources: { aliexpress: { kept: 8086 } } },
  anchors: { list: [{ d: "2026-11-28", height: 977917 }] },
  envelopes: [{ book: "fresh", sealed: "2026-11-26", due: "2026-12-10", dayN: 3, change: 21.6 }],
};
const NOW = Date.parse("2026-11-30T10:00:00Z");

test("the headline: plain words, at most 7, with the English beside it", () => {
  assert.ok(HOME.title.split(/\s+/).length <= 7, HOME.title);
  assert.ok(HOME.titleEn.split(/\s+/).length <= 9);
  assert.match(read("public/en.html"), new RegExp(`<h1 id="title">${HOME.titleEn}</h1>`));
  assert.ok(homeStaticMain().includes(HOME.title), "the first paint says the same headline");
});

test("the trust line: only what a fresh record backs, rounded down, the same rule on / and /en", () => {
  const items = trustLine(board, NOW);
  assert.deepEqual(items.map((x) => x.id), ["bitcoin", "tracked"]);
  assert.equal(items[0].he, "מאומת יומית בביטקוין");
  assert.match(items[1].he, /8,000\+/);
  assert.match(items[1].he, /במעקב יומי/, "said as what it is: read once a day");
  assert.deepEqual(S.trustItems(board, NOW), items, "the static page's copy is the same rule");
  const stale = trustLine(board, Date.parse("2026-12-10T10:00:00Z"));
  assert.deepEqual(stale.map((x) => x.id), ["live"], "a stale count or block is left out, never shown as today's");
  assert.deepEqual(trustLine({}, NOW).map((x) => x.id), ["live"]);
  assert.deepEqual(trustLine({ ...board, receipt: { finished: board.receipt.finished, sources: { aliexpress: { kept: 400 } } } }, NOW).map((x) => x.id), ["bitcoin"], "a small count is never rounded up");
});

test("the traffic light: every measured level has a colour and a plain sentence; anything else reads as measuring", () => {
  for (const level of Object.keys(T.TRAP_READINGS)) assert.ok(T.LIGHTS[level], level);
  assert.equal(T.lightOf("EARLY").light, "green");
  assert.equal(T.lightOf("BUZZING").light, "yellow");
  assert.equal(T.lightOf("EVERYWHERE").light, "red");
  assert.equal(T.lightOf("KNOWN").light, "red");
  assert.equal(T.lightOf("nonsense").light, "grey");
  assert.deepEqual(S.LIGHTS, T.LIGHTS);
  assert.deepEqual(S.LIGHT_NAMES, T.LIGHT_NAMES);
  assert.equal(S.EXAMPLE_LINK, T.EXAMPLE_LINK);
  assert.match(T.EXAMPLE_LINK, /^https:\/\/www\.aliexpress\.com\/item\/\d{13,16}\.html$/);
  assert.ok(read("public/snapshot/kv.json").includes(T.EXAMPLE_LINK.match(/item\/(\d+)/)[1]), "the live example is a real listing on the site's own shelf");
  assert.equal(T.nextStepUrl("1005006861665924"), `/magic?u=${encodeURIComponent("https://www.aliexpress.com/item/1005006861665924.html")}`);
  assert.equal(T.nextStepUrl("x"), "/magic");
});

test("the three paths and what is running now", () => {
  assert.deepEqual(ROUTES.map((r) => r.id), ["buyers", "sellers", "proof"]);
  assert.deepEqual(ROUTES.map((r) => r.to), ["/magic", "/radar", "/v2"]);
  const env = runningList(board);
  assert.equal(env.mode, "envelopes");
  assert.equal(env.items[0].change, 21.6);
  assert.ok(!JSON.stringify(env).includes("title"), "an envelope never says what is inside");
  const watch = runningList({ fresh: { watch: [{ id: "1", title: "Moon lamp", exit: "RUNNING", progress: 34, dayN: 5 }, { id: "2", title: "X", exit: "EXIT", progress: -4 }] } });
  assert.equal(watch.mode, "watch");
  assert.deepEqual(watch.items.map((x) => x.tag[0]), ["עדיין רץ", "זמן לצאת"]);
});

test("one primary navigation: the dock and the top of the menu, the same five places in the same words", () => {
  const shell = read("src/components/discover/PublicShell.jsx");
  const tabs = shell.match(/const TABS = \[([\s\S]*?)\];/)[1];
  const labels = [...tabs.matchAll(/he: "([^"]+)"/g)].map((m) => m[1]);
  assert.deepEqual(labels, ["בית", "חנות", "בדיקה", "רדאר", "חשבון"]);
  assert.match(shell, /\{TABS\.map\(\(n\) => [({]/, "the menu's first group is the dock's own list");
  assert.doesNotMatch(read("src/components/discover/radarHome.css"), /\.lx-dock \{ display: none/, "the dock shows on the home too");
  const menu = shell.match(/const MENU = \[([\s\S]*?)\];/)[1];
  assert.doesNotMatch(menu, /"\/magic"|"\/radar"/, "no second, longer label for a place the dock already names");
});

test("the radar page: raw customs and factory numbers in their own tab; long explanations closed by default", () => {
  const page = read("src/components/discover/radar.jsx");
  assert.match(page, /\{ id: "research", he: "מחקר עומק", en: "Deep research" \}/);
  assert.match(page, /const RESEARCH = new Set\(\["research", "factories", "trade", "trade-uk", "trade-us", "shopwords"\]\)/);
  const today = page.slice(page.indexOf('id="rdr-panel-today"'), page.indexOf('id="rdr-panel-research"'));
  assert.doesNotMatch(today, /<Factories |<Trade |<ShopWords /, "the today tab carries the decisions, the research tab the raw numbers");
  const research = page.slice(page.indexOf('id="rdr-panel-research"'), page.indexOf('id="rdr-panel-proof"'));
  for (const c of ["<Factories ", "<Trade t={board.trade} />", "<ShopWords "]) assert.ok(research.includes(c), c);
  assert.match(page, /const TAB_OF = SECTION_TABS;/, "the radar's own map of sections is read as it is");
  for (const fn of ["function Prelaunch(", "function BeforeNoise("]) {
    const body = page.slice(page.indexOf(fn), page.indexOf("\nfunction ", page.indexOf(fn) + 10));
    assert.match(body, /<details className="lx-rdr-how mt-1">\s*<summary>\{L\("איך זה עובד\?"/, fn);
  }
});

test("every new public sentence says what IS", () => {
  const he = [HOME.title, HOME.how, ...ROUTES.flatMap((r) => [r.he, r.lineHe]), ...Object.values(T.LIGHTS).map((l) => l.he), ...trustLine(board, NOW).map((x) => x.he)];
  for (const t of he) assert.ok(!NO_WORD.test(t), t);
  const home = read("src/components/discover/radarHome.jsx");
  for (const fn of ["function HeroCheck(", "function Router(", "function Running(", "function HowItWorks(", "function GoldCard("]) {
    const body = home.slice(home.indexOf(fn), home.indexOf("\nfunction ", home.indexOf(fn) + 10));
    const strings = [...body.matchAll(/L\("((?:\\.|[^"\\])*)"/g)].map((m) => m[1]);
    for (const t of strings) assert.ok(!NO_WORD.test(t), `${fn} ${t}`);
  }
  const en = read("public/en.html");
  const top = en.slice(en.indexOf('<section class="hero"'), en.indexOf('<section aria-labelledby="now">'));
  assert.doesNotMatch(top, /\b(?:not|cannot|can't|doesn't|don't|never|no)\b/i, "the English opening says what IS too");
});

// The bank-grade pass (the owner, 30.11: "zero emojis anywhere in the UI", "zero jargon", plain everyday words).
const EMOJI = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{2B50}\u{2705}\u{274C}\u{23F3}\u{231B}]/u;
const JARGON = /(?:^|[^א-ת])[והבשל]{0,2}(?:רוויה|רווי|באז|מדד|מדדים)(?=[^א-ת]|$)/;
const visible = (src) => [...src.matchAll(/L\("((?:\\.|[^"\\])*)",\s*"((?:\\.|[^"\\])*)"\)/g)].flatMap((m) => [m[1], m[2]]);

test("zero emojis and zero jargon on the home, the check, the paths, the plans and the menu", () => {
  const home = read("src/components/discover/radarHome.jsx");
  for (const t of visible(home)) {
    assert.ok(!EMOJI.test(t), `an emoji on the home: ${t}`);
    assert.ok(!JARGON.test(t), `a word of jargon on the home: ${t}`);
  }
  const words = [HOME.title, HOME.titleEn, HOME.badge, ...ROUTES.flatMap((r) => [r.he, r.en, r.lineHe, r.lineEn]), ...Object.values(T.LIGHTS).flatMap((l) => [l.he, l.en]), ...Object.values(T.LIGHT_NAMES).flat(), ...Object.values(T.TRAP_READINGS).flatMap((r) => [r.he, r.en, r.hintHe, r.hintEn]), ...trustLine(board, NOW).flatMap((x) => [x.he, x.en])];
  for (const t of words) {
    assert.ok(!EMOJI.test(t), t);
    assert.ok(!JARGON.test(t), t);
  }
  const first = homeStaticMain().replace(/<[^>]+>/g, " ");
  assert.ok(!EMOJI.test(first) && !JARGON.test(first), "the first paint too");
  const en = read("public/en.html");
  const top = en.slice(en.indexOf("<body"), en.indexOf("</nav>", en.indexOf('<nav class="routes"')));
  assert.ok(!EMOJI.test(top), "the English opening and its paths");
  assert.match(top, /<svg [^>]*stroke-width="1\.5"/, "the paths carry thin line icons");
  const shell = read("src/components/discover/PublicShell.jsx");
  for (const m of shell.matchAll(/he: "([^"]+)"/g)) assert.ok(!EMOJI.test(m[1]), m[1]);
  assert.ok(!EMOJI.test(read("public/v2-account.html").replace(/<!--[\s\S]*?-->/g, "")), "the account page");
});

test("the plans: the middle plan stands out with its own mark; the check marks are drawn, never typed", () => {
  const home = read("src/components/discover/radarHome.jsx");
  assert.match(home, /className="v2h-plan-tag"/);
  assert.match(home, /<Check size=\{\d+\} strokeWidth=\{1\.5\}/);
  const css = read("src/components/discover/radarHome.css");
  assert.match(css, /\.v2h-plan\.is-mid \{[^}]*border: 2px solid/);
  assert.match(css, /--v2h-page: #F8F9FB/);
});

test("display only: nothing of the radar's logic or a frozen file changed", () => {
  const frozen = JSON.parse(read("tests/fixtures/v1-freeze.json"));
  const files = Object.keys(frozen.files || frozen);
  for (const f of ["src/components/discover/radarHome.jsx", "src/components/discover/radar.jsx", "src/components/discover/PublicShell.jsx", "src/lib/v2Home.js", "src/lib/v2/trapCheck.js", "public/v2-check.js", "public/en.html"]) assert.ok(!files.includes(f), `${f} is outside V1's frozen 86`);
});
