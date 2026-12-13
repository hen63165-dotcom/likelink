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
  assert.match(items[1].he, /קריאות מוצרים בסריקה האחרונה/, "said as what it is: the readings the latest scan kept (1.12: never \"tracked daily\", which counted pre-launch listings read once)");
  assert.deepEqual(S.trustItems(board, NOW), items, "the static page's copy is the same rule");
  const stale = trustLine(board, Date.parse("2026-12-10T10:00:00Z"));
  assert.deepEqual(stale.map((x) => x.id), ["live"], "a stale count or block is left out, never shown as today's");
  assert.deepEqual(trustLine({}, NOW).map((x) => x.id), ["live"]);
  assert.deepEqual(trustLine({ ...board, receipt: { finished: board.receipt.finished, sources: { aliexpress: { kept: 400 } } } }, NOW).map((x) => x.id), ["bitcoin"], "a small count is never rounded up");
});

test("the traffic light: every measured level has a colour and a plain sentence; anything else reads as measuring", () => {
  for (const level of Object.keys(T.TRAP_READINGS)) assert.ok(T.LIGHTS[level], level);
  // 14.12 (an outside audit): the colour follows the direction of the orders; with the direction unread every
  // measured level is yellow, whatever the results count. Green and red need the radar's weekly pace.
  assert.equal(T.lightOf("EARLY").light, "yellow");
  assert.equal(T.lightOf({ level: "EARLY", demand: "BUYERS" }, { weekPct: 30 }).light, "green");
  assert.equal(T.lightOf({ level: "EARLY", demand: "BUYERS" }, { weekPct: -20 }).light, "red");
  assert.equal(T.lightOf("BUZZING").light, "yellow");
  assert.equal(T.lightOf("EVERYWHERE").light, "yellow");
  // 13.12: the results count alone never turns the light red (1,999 against 2,000 read as two markets); red needs
  // two signs together, so KNOWN is yellow and EVERYWHERE stays red.
  assert.equal(T.lightOf("KNOWN").light, "yellow");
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
  assert.deepEqual(watch.items.map((x) => x.tag[0]), ["מזנק עכשיו", "יורד בביקוש"]);
  assert.deepEqual(watch.items.map((x) => x.badge.tone), ["green", "red"]);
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
  assert.match(page, /\{ id: "research", he: "מחקר עומק", en: "Deep research"(?:, short: "מחקר עומק", shortEn: "Research")? \}/);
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
  // 9.12: the owner's Gemini design (her approval to update this test) keeps this one sentence as she wrote it.
  const KEPT = new Set(["הדביקו קישור או שם מוצר וקבלו תוך שנייה מצב שוק ברור: מוקדם, בצמיחה או רווי מדי."]);
  for (const t of visible(home)) {
    assert.ok(!EMOJI.test(t), `an emoji on the home: ${t}`);
    assert.ok(KEPT.has(t) || !JARGON.test(t), `a word of jargon on the home: ${t}`);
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
  assert.match(css, /\.v2h \{[^}]*background: #FFFFFF/); // the owner's Gemini design, 9.12 (her approval to update this test)
});

test("display only: nothing of the radar's logic or a frozen file changed", () => {
  const frozen = JSON.parse(read("tests/fixtures/v1-freeze.json"));
  const files = Object.keys(frozen.files || frozen);
  for (const f of ["src/components/discover/radarHome.jsx", "src/components/discover/radar.jsx", "src/components/discover/PublicShell.jsx", "src/lib/v2Home.js", "src/lib/v2/trapCheck.js", "public/v2-check.js", "public/en.html"]) assert.ok(!files.includes(f), `${f} is outside V1's frozen 86`);
});

// The 0.5-second pass (the owner, 30.11: Heebo + Inter, bars that never cover a card, plain status words, quick-tap
// samples, the frosted envelope, an emoji-free radar page drawn from the same frozen data).
test("one typeface system: Heebo and Inter served by the site itself, on the app and the static pages", () => {
  const css = read("public/fonts/fonts.css");
  for (const f of ["inter-latin.woff2", "heebo-hebrew.woff2", "heebo-latin.woff2"]) {
    assert.ok(css.includes(`./${f}`), f);
    assert.ok(readFileSync(`public/fonts/${f}`).length > 5000, `${f} ships with the site`);
  }
  assert.match(css, /font-family: "Inter";[^}]*unicode-range: U\+0000-00FF/, "Inter carries Latin and the digits");
  assert.match(css, /font-family: "Heebo";[^}]*unicode-range: U\+0307-0308,U\+0590-05FF/, "Heebo carries Hebrew");
  assert.match(read("public/fonts/OFL.txt"), /SIL OPEN FONT LICENSE/i);
  assert.match(read("index.html"), /<link rel="stylesheet" href="\/fonts\/fonts\.css">/);
  for (const f of ["public/en.html", "public/v2.html", "public/v2-account.html", "public/v2-terms.html", "public/v2-privacy.html"]) assert.match(read(f), /href="\/fonts\/fonts\.css"/, f);
  assert.match(read("src/public.css"), /--lx-ui: "Inter", "Heebo"/);
  assert.match(read("src/public.css"), /\.lx \{ line-height: 1\.5; font-variant-numeric: tabular-nums;/);
});

test("the header and the dock never cover a card: room for both bars and the phone's safe areas", () => {
  const css = read("src/public.css");
  assert.match(css, /\.lx-main \{ padding-bottom: calc\(112px \+ env\(safe-area-inset-bottom\)\); \}/);
  assert.match(css, /\.lx \[id\] \{ scroll-margin-top: 92px;/);
  assert.match(read("src/components/discover/PublicShell.jsx"), /<main id="lx-main" className=\{immersive \? "" : "lx-main"\}>/);
});

test("the quick-tap samples: real listings on the site's own shelf, pictures the site ships, the same on / and /en", () => {
  assert.deepEqual(S.SAMPLES, T.SAMPLES);
  assert.equal(T.SAMPLES.length, 3);
  const shelf = JSON.parse(read("public/snapshot/kv.json")).keys["marketplace:products"];
  for (const s of T.SAMPLES) {
    const p = shelf.find((x) => x.id === s.from);
    assert.equal(p?.status, "approved", s.from);
    const ids = [...JSON.stringify(p).matchAll(/item\/(\d{13,16})/g)].map((m) => m[1]);
    assert.ok(ids.some((id) => id === s.item || (BigInt(id) - 2n ** 51n).toString() === s.item), `${s.from} is item ${s.item}`);
    assert.ok(readFileSync(`public${s.img}`).length > 2000, s.img);
    assert.equal(T.sampleLink(s.item), `https://www.aliexpress.com/item/${s.item}.html`);
  }
  const en = read("public/en.html");
  for (const s of T.SAMPLES) assert.ok(en.includes(`data-sample="${s.item}"`) && en.includes(`src="${s.img}"`), s.item);
  assert.match(read("src/components/discover/radarHome.jsx"), /L\("לחיצה אחת לניסיון:", "Tap for a quick check:"\)/); // the owner's Gemini design, 9.12 (her approval to update this test)
});

test("plain status words: one badge per product, and an exit for crowding never says demand fell", async () => {
  const { STATUS_BADGES, statusBadge } = await import("../src/lib/v2Home.js");
  assert.equal(statusBadge("RUNNING").he, "מזנק עכשיו");
  assert.equal(statusBadge("SLOWING").he, "בשיא שלו");
  assert.equal(statusBadge("EXIT", "cooling").he, "יורד בביקוש");
  assert.equal(statusBadge("EXIT", "window").he, "השוק צפוף");
  assert.equal(statusBadge("EXIT", "closing").he, "השוק מתמלא");
  assert.equal(statusBadge("nonsense").he, "בבדיקה");
  for (const b of Object.values(STATUS_BADGES)) assert.ok(!NO_WORD.test(b.he) && !EMOJI.test(b.he), b.he);
  const radar = read("src/components/discover/radar.jsx");
  assert.match(radar, /statusBadge\(w\.exit, w\.why\)/, "the radar page's list uses the same words");
  assert.doesNotMatch(radar, /EXIT_LABELS\[w\.exit\]/);
});

test("the frosted envelope: the biggest measured change since a seal, never what is inside, never a product picture", async () => {
  const { hottestEnvelope } = await import("../src/lib/v2Home.js");
  const two = { envelopes: [{ book: "fresh", sealed: "2026-11-26", due: "2026-12-10", dayN: 3, change: 21.6 }, { book: "fresh", sealed: "2026-11-25", due: "2026-12-09", dayN: 4, change: 49.4 }] };
  assert.equal(hottestEnvelope(two).change, 49.4);
  assert.equal(hottestEnvelope({}), null);
  const home = read("src/components/discover/radarHome.jsx");
  const card = home.slice(home.indexOf("function EnvelopeCard("), home.indexOf("\nfunction ", home.indexOf("function EnvelopeCard(") + 10));
  // 9.12: the owner's Gemini design (her approval to update this test) draws the envelope as a solid ink card.
  assert.match(card, /v2h-env-surge/);
  assert.doesNotMatch(card, /<img|\.image\b|\.title\b|<Img/, "the card draws an abstract glow, never the sealed product");
  // 1.12 (an outside audit: "the home shows only the best of six"): the count and the median stand beside the hottest.
  const { envelopeSummary } = await import("../src/lib/v2Home.js");
  const six = { envelopes: [77.8, 55.4, 67.2, 39.7, 20, -50.3].map((change, i) => ({ book: "fresh", sealed: "2026-11-25", due: "2026-12-09", dayN: 6, change, i })) };
  assert.deepEqual(envelopeSummary(six), { count: 6, median: 47.6, below: 1 });
  assert.equal(envelopeSummary({}), null);
  assert.match(card, /envelopeSummary\(board\)/);
});

test("the radar page draws its frozen words without emojis, with thin line icons in the headings", async () => {
  const { plain, ICON_OF } = await import("../src/components/discover/radarDisplay.jsx").catch(() => ({}));
  const radar = read("src/components/discover/radar.jsx");
  assert.doesNotMatch(radar, /[^.]useL\(\)/, "every component on the radar page uses the emoji-free helper");
  const heads = [...radar.matchAll(/<h[23][^>]*>\{(?:[^{}<>]*?\? )?L\([`"]([^\sא-תA-Za-z0-9`"]+)/g)];
  assert.equal(heads.length, 0, "every heading that opened with an emoji now opens with a line icon");
  assert.ok((radar.match(/<RIcon e="/g) || []).length >= 40);
  const disp = read("src/components/discover/radarDisplay.jsx");
  assert.match(disp, /strokeWidth=\{1\.5\}/);
  if (plain) {
    assert.equal(plain("🆕 מוצרים חדשים"), "מוצרים חדשים");
    assert.equal(plain("🇬🇧 בריטניה"), "בריטניה");
    assert.equal(plain("A → B"), "A → B");
    assert.equal(plain(7), 7);
    assert.ok(ICON_OF["🏭"]);
  }
});

// The feed pass (the owner, 30.11: stories like LTK and Terminal X, large editorial cards, calm between cards, a
// minimal header, tabs that fit a phone). Display only; no network in these tests.
test("the stories: the radar's own story first (a number, never the sealed product), then one video per product", async () => {
  const { storiesOf, storyName } = await import("../src/lib/v2/stories.js");
  const board = { envelopes: [{ book: "fresh", sealed: "2026-11-25", due: "2026-12-09", dayN: 4, change: 49.4 }] };
  const products = [{ id: "p1", title: "צמיד טניס מואסניט ATTAGEMS", image: "https://ae-pic-a1.aliexpress-media.com/kf/a.jpg" }, { id: "p2", title: "טבעת כסף 925 קלאסית", image: "https://ae-pic-a1.aliexpress-media.com/kf/b.jpg" }];
  const reels = [
    { id: "v-a", url: "/media/reels/a.mp4", poster: "/media/reels/a-cover.jpg", style: "luna_talking", productIds: ["p1"], createdAt: 2 },
    { id: "v-b", url: "/media/reels/b.mp4", poster: "/media/reels/b-cover.jpg", style: "seller_lookbook", productIds: ["p1"], createdAt: 1 },
    { id: "v-c", url: "/media/reels/c.mp4", poster: "", style: "seller_photo_reel", productIds: ["p2"], createdAt: 1 },
    { id: "v-r", url: "/media/reels/r.mp4", poster: "/media/reels/r-cover.jpg", style: "seller_video", productIds: ["p2"], createdAt: 9 },
    { id: "v-x", url: "javascript:alert(1)", poster: "/x.jpg", style: "seller_lookbook", productIds: ["p2"] },
  ];
  const s = storiesOf({ reels, products, board });
  assert.deepEqual(s.map((x) => x.id), ["radar", "v-b", "v-c"], "the radar first; one story per product; only edited covers (a raw seller frame or Luna never leads); an unsafe address never");
  assert.equal(s[0].change, 49.4);
  assert.equal(s[0].to, "/radar#envelopes");
  assert.ok(!("cover" in s[0]) && !("url" in s[0]) && !("title" in s[0]), "the radar's story carries no picture, video or name");
  assert.equal(s[1].to, "/p/p1");
  assert.equal(s[1].ctaHe, "לפרטים");
  assert.equal(s[2].cover, products[1].image, "a video without a cover shows the product's own picture");
  assert.equal(storyName(products[0]), "צמיד טניס");
  assert.deepEqual(storiesOf({}), []);
  const strip = read("src/components/discover/StoryStrip.jsx");
  for (const t of [...strip.matchAll(/L\("((?:\\.|[^"\\])*)"/g)].map((m) => m[1])) assert.ok(!NO_WORD.test(t) && !EMOJI.test(t), t);
  assert.match(strip, /aria-modal="true"/);
  assert.match(strip, /aria-label=\{L\("סגירה", "Close"\)\}/);
  assert.match(strip, /const truth = storyLabel\(s\);/, "every video story shows its truth label");
  // The home opens with the shop since 6.12 (the owner, with Terminal X's pages: "why is there a circle with the radar
  // and then a circle with earrings at the top — it is not what I asked"); the radar page is for sellers (2.12).
  assert.doesNotMatch(read("src/components/discover/radarHome.jsx"), /<StoryStrip /);
  assert.doesNotMatch(read("src/components/discover/radar.jsx"), /<StoryStrip /);
});

test("a Hebrew name from a fixed list of what things are, skipping what an accessory fits; the seller's words in the drawer", async () => {
  const { heName, cardTitle } = await import("../src/lib/heName.js");
  assert.equal(heName("2 in 1 Oil Sprayer Bottle for Air Fryer, Kitchen Glass Oil Dispenser"), "מרסס שמן");
  assert.equal(heName("Moissanite Tennis Bracelet, Platinum Plated"), "צמיד טניס");
  assert.equal(heName("Women Hoop Earrings"), "עגילים", "an earring is never a ring");
  assert.equal(heName("Silicone Case for Phone 15"), null, "unknown stays unknown, never a guess");
  assert.equal(cardTitle("Silicone Case for Phone 15", "מטבח"), "מטבח");
  assert.equal(cardTitle("zzz"), "מוצר חדש");
  const radar = read("src/components/discover/radar.jsx");
  const fresh = radar.slice(radar.indexOf("function FreshRisers("), radar.indexOf("\nfunction ", radar.indexOf("function FreshRisers(") + 10));
  assert.match(fresh, /<EditorialCard/);
  // The Hebrew page draws the Hebrew name; the English page (/en/radar, 2.12) the same dictionary's English noun.
  assert.match(fresh, /title=\{L\(cardTitle\(r\.title, AREA_HE\[r\.category\]\), enCardTitle\(r\.title\)\)\}/);
  assert.match(fresh, /<p className="lx-ed-seller">[^\n]*<span dir="ltr">\{r\.title\}<\/span>/, "the seller's English words live inside the drawer");
  assert.doesNotMatch(fresh, /כפתור החנות הוא קישור שותפים|השם הוא המילים של המוכר|קצב של שבוע הוא הסימן המוקדם/, "no repeated lines between the cards");
  assert.match(fresh, /className="lx-ed-cta">\{L\("לחנות", "Store"\)\}<span className="lx-ed-ad">\{L\("פרסומת", "Ad"\)\}<\/span>/, "the store button still says it is an ad, next to the link");
  assert.equal((radar.match(/lx-rdr-footnote/g) || []).length, 1, "one affiliate note for the whole page");
  const watch = radar.slice(radar.indexOf("function FindsWatch("), radar.indexOf("\nfunction ", radar.indexOf("function FindsWatch(") + 10));
  assert.match(watch, /<EditorialCard/);
  assert.doesNotMatch(watch, /RIcon e="📦"/, "a product without a picture gets the branded cover, never a box icon");
  const disp = read("src/components/discover/radarDisplay.jsx");
  assert.match(disp, /export function CoverFallback\(\)[\s\S]*strokeWidth="1\.5"/);
  const css = read("src/public.css");
  assert.match(css, /\.lx-ed-media \{ position: relative;[^}]*border-radius: 16px 16px 0 0;/, "the picture is rounded on top");
  assert.match(css, /\.lx-ed-media \{ height: auto; aspect-ratio: 4 \/ 3; min-height: 190px; background: #F5F5F7; \}/, "a 4:3 studio frame, at least 190 px tall");
  assert.match(css, /\.lx-ed-fallback \{[^}]*linear-gradient\(135deg, #E9D8B4/);
});

test("a calm header and radar tabs that fit a phone", () => {
  const shell = read("src/components/discover/PublicShell.jsx");
  const bar = shell.slice(shell.indexOf('<header className="lx-top">'), shell.indexOf("<MenuPanel", shell.indexOf('<header className="lx-top">')));
  assert.doesNotMatch(bar, /פתיחת סטודיו|STUDIO_SIGNUP/, "the sticky bar carries the logo, the search and the menu");
  assert.match(shell, /L\("פתיחת סטודיו בחינם", "Open a free Studio"\)/, "the menu still opens a Studio");
  const radar = read("src/components/discover/radar.jsx");
  assert.match(radar, /\{ id: "plans", he: "מסלולים ומחיר", en: "Plans & pricing", short: "מחירים", shortEn: "Pricing" \}/);
  assert.match(read("src/public.css"), /\.lx \.lx-rdr-tablist \{ display: grid; grid-template-columns: repeat\(5, minmax\(0, 1fr\)\);/);
});

// The quiet-luxury pass (the owner, 30.11 evening): stories bound to one product each, a clean player with a tiny
// truth pill, SmartTip on the key labels, calm type, studio tiles, editorial 4:3 cards. No network in any of these.
test("every story is bound to one product: its own picture, its own video, its own name; a picture is never shown twice", async () => {
  const { storiesOf, storyName } = await import("../src/lib/v2/stories.js");
  const shelf = JSON.parse(read("public/snapshot/kv.json")).keys["marketplace:products"].filter((p) => p.status === "approved").slice(0, 60);
  // Every shelf product gets a reel with its own cover; a few share one cover and one reel names two products.
  const reels = shelf.map((p, k) => ({ id: `v-${p.id}`, url: `/media/reels/${k}.mp4`, poster: k % 7 === 3 ? "/media/reels/shared-cover.jpg" : `/media/reels/${k}-cover.jpg`, style: "seller_lookbook", state: "REAL_VIDEO", productIds: [p.id], createdAt: k }));
  reels.push({ id: "v-two", url: "/media/reels/two.mp4", poster: "/media/reels/two-cover.jpg", style: "seller_lookbook", productIds: [shelf[0].id, shelf[1].id] });
  const stories = storiesOf({ reels, products: shelf, max: 40 }).filter((x) => x.kind === "reel");
  assert.ok(stories.length >= 3);
  const covers = stories.map((x) => x.cover);
  assert.equal(new Set(covers).size, covers.length, "no two circles show the same picture");
  assert.equal(new Set(stories.map((x) => x.productId)).size, stories.length, "one story per product");
  for (const x of stories) {
    const reel = reels.find((r) => r.id === x.id);
    const product = shelf.find((p) => p.id === x.productId);
    assert.deepEqual(reel.productIds, [x.productId], "the video is the reel tagged with exactly this product");
    assert.equal(x.url, reel.url);
    assert.ok(x.cover === reel.poster || x.cover === product.image, "the picture is this reel's cover or this product's own photo");
    assert.equal(x.he, storyName(product), "the name is this product's");
    assert.ok(x.he.split(/\s+/).length <= 4, x.he);
    assert.ok(!NO_WORD.test(x.he) && !EMOJI.test(x.he), x.he);
    if (x.status) assert.ok(!NO_WORD.test(x.status.he), x.status.he);
  }
  assert.ok(!stories.some((x) => x.id === "v-two"), "a reel that names two products is never a story");
  assert.equal(storyName({ title: "מתקן סבון קצף עם חיישן ללא מגע HTMCK" }), "מתקן סבון", "the seller's long title never reaches the story");
  assert.ok(!NO_WORD.test(` ${storyName({ title: "ללא חוטים אוזניות" })} `));
});

test("the story player: a tiny frosted truth pill in the corner, a short name, one status line, one button", async () => {
  const { storyLabel, storyStatus } = await import("../src/lib/v2/stories.js");
  const { REEL_STYLE_LABELS } = await import("../src/lib/publicDiscovery.js");
  for (const style of [...Object.keys(REEL_STYLE_LABELS), "", "unknown"]) {
    for (const synthetic of [true, false]) {
      const label = storyLabel({ kind: "reel", style, synthetic });
      assert.ok(label?.he && label?.en, `a truth label for ${style || "(none)"}`);
      assert.ok(!NO_WORD.test(label.he), label.he);
    }
  }
  assert.equal(storyLabel({ kind: "reel", style: "seller_video" }).he, REEL_STYLE_LABELS.seller_video.he, "the seller's video keeps the site's own words");
  assert.equal(storyLabel({ kind: "radar" }), null);
  assert.match(storyStatus({ price: 55.74, priceSource: "aliexpress_api", priceCheckedAt: "2026-11-29T14:10:33Z" }).he, /^מ־₪55\.74 בחנות · נבדק ב־29\.11$/);
  assert.equal(storyStatus({ price: 9, priceSource: "hand" }), null, "a price is shown only from the store, with its day");
  const strip = read("src/components/discover/StoryStrip.jsx");
  assert.doesNotMatch(strip, /s\.title|lx-st-title/, "the seller's raw title never reaches the player");
  assert.match(strip, /className="lx-st-truth"/);
  assert.match(strip, /className="lx-st-name"/);
  assert.match(strip, /className="lx-st-status"/);
  const css = read("src/components/discover/storyStrip.css");
  assert.match(css, /\.lx-st-truth \{[^}]*background: rgba\(15, 23, 42, 0\.55\);[^}]*backdrop-filter: blur\(8px\);[^}]*font-size: 11px;/);
  assert.match(css, /html body \.lx \.lx-st-face img \{ width: 64px !important; height: 64px !important;/);
  assert.match(css, /\.lx \.lx-st-label \{[^}]*white-space: nowrap; font-size: 11px; font-weight: 500;/);
  assert.match(css, /\.lx \.lx-st-ring \{[^}]*padding: 1\.5px;/);
});

test("SmartTip: hover or focus on a computer, a tap on the ⓘ on a phone, Escape or an outside tap closes it; every sentence positive", async () => {
  const { TIPS } = await import("../src/lib/v2/tips.js");
  const all = [TIPS.verified, TIPS.envelope, TIPS.sample, ...Object.values(TIPS.status), ...Object.values(TIPS.light)];
  for (const t of all) {
    assert.ok(t.he && t.en, JSON.stringify(t));
    assert.ok(!NO_WORD.test(t.he) && !EMOJI.test(t.he), t.he);
    assert.doesNotMatch(t.en, /\b(?:not|no|never|cannot|can't|don't|doesn't)\b/i, t.en);
    assert.ok((t.he.match(/[.:]/g) || []).length <= 2, `one sentence: ${t.he}`);
  }
  const tip = read("src/components/discover/SmartTip.jsx");
  assert.match(tip, /role="tooltip"/);
  assert.match(tip, /e\.key === "Escape"/);
  assert.match(tip, /"pointerdown"/);
  assert.match(tip, /\(hover: hover\) and \(pointer: fine\)/);
  assert.match(tip, /createPortal\(/);
  const css = read("src/components/discover/smartTip.css");
  assert.match(css, /background: #0F172A; color: #FFFFFF;/);
  assert.match(css, /max-width: 240px;/);
  assert.match(css, /border-radius: 10px;/);
  assert.match(css, /12\.5px/);
  assert.match(css, /animation: ll-tip-in 0\.15s/);
  const home = read("src/components/discover/radarHome.jsx");
  for (const k of ["TIPS.verified", "TIPS.light["]) assert.ok(home.includes(k), k); // the owner's Gemini design, 9.12 (her approval to update this test)
  assert.match(read("src/components/discover/radarDisplay.jsx"), /statusTip\(status\)/, "every radar card's status explains itself");
  const env = home.slice(home.indexOf("function EnvelopeCard("), home.indexOf("\nfunction ", home.indexOf("function EnvelopeCard(") + 10));
  assert.doesNotMatch(env, /<a className="v2h-env"/, "the card is a box with one link inside, so its ⓘ is a real button");
});

test("quiet type and studio surfaces: a 24/34 px headline, 18 px sections, studio tiles, three editorial columns on a computer", () => {
  const home = read("src/components/discover/radarHome.css");
  // 9.12: the owner's Gemini design (her approval to update this test): a light headline, quiet sections, stone tiles.
  assert.match(home, /\.v2h-hero-h \{[^}]*font-size: clamp\(26px, 4\.5vw, 44px\);[^}]*font-weight: 300;/);
  assert.match(home, /\.v2h-h2 \{[^}]*font-weight: 300;/);
  assert.match(home, /\.v2h-sample \{[^}]*background: #F7F7F5;/);
  const css = read("src/public.css");
  assert.match(css, /@media \(min-width: 1024px\) \{ \.lx-ed-grid \{ grid-template-columns: repeat\(3, minmax\(0, 1fr\)\); max-width: 1120px; margin-inline: auto; \} \}/);
  assert.match(css, /html body \.lx \.lx-ed-media img \{ filter: contrast\(1\.03\) saturate\(1\.04\); transition: transform 0\.3s ease-out; \}/);
  assert.match(css, /\.lx-ed:hover \.lx-ed-media img \{ transform: scale\(1\.03\); \}/);
});

// The site-wide editorial pass (the owner, 30.11 evening). Display only; no network.
test("one picture stage for the whole site: cleanest picture first, a broken or tiny one is skipped, never a grey box", async () => {
  const comp = read("src/components/discover/EditorialImage.jsx");
  assert.match(comp, /onError=\{next\}/);
  assert.match(comp, /usable\(e\.currentTarget, minWidth\) \? setReady\(true\) : next\(\)/, "a picture that decodes tiny or misshapen is skipped too");
  assert.match(comp, /naturalWidth/);
  assert.match(comp, /!ready \? \(cover === "plain" \? <span className="ll-ed-loading"/, "until a picture is ready a quiet stone shimmer (or the branded cover) shows, never grey");
  const css = read("src/components/discover/editorialImage.css");
  assert.match(css, /\.ll-ed-stage \{[^}]*background: #F4F2EE;/);
  assert.match(css, /filter: brightness\(1\.02\) contrast\(1\.03\) saturate\(0\.98\);/);
  assert.match(css, /box-shadow: inset 0 0 0 1px rgba\(15, 23, 42, 0\.04\);/);
  assert.match(css, /transform: scale\(1\.03\);/);
  const stageRules = (css.match(/\.ll-ed-(?:stage|cover)[^{]*\{[^}]*\}/g) || []).join("\n");
  assert.doesNotMatch(stageRules, /#[cC][bB][dD]5[eE]1|#94A3B8|#E2E8F0|#F1F5F9/, "no grey placeholder colour on the stage or its cover");
  for (const f of ["src/components/discover/kit.jsx", "src/components/discover/radarDisplay.jsx", "src/components/discover/StoryStrip.jsx", "src/components/discover/radarHome.jsx"]) assert.match(read(f), /<EditorialProductImage /, `${f} uses the shared stage`);
  const strip = read("src/components/discover/StoryStrip.jsx");
  assert.match(strip, /onGiveUp=\{\(\) => drop\(s\.id\)\}/, "a story whose picture fails leaves the strip");
  const { imageCandidates } = await import("../src/lib/v2/editorial.js");
  const c = imageCandidates({ id: "p-live-02", image: "https://ae-pic-a1.aliexpress-media.com/kf/x.jpg", media: { image: "https://ae-pic-a1.aliexpress-media.com/kf/x.jpg" }, images: ["https://ae-pic-a1.aliexpress-media.com/kf/y.jpg", "javascript:alert(1)"] });
  assert.equal(new Set(c).size, c.length, "each candidate once");
  assert.ok(c.indexOf("https://ae-pic-a1.aliexpress-media.com/kf/x.jpg") > 0, "a picture checked by eye comes before the store's first photo");
  assert.ok(!c.some((u) => u.startsWith("javascript")));
});

test("clean trademark-safe Hebrew titles: no brand, no Latin word, no number, no negative word, 2–5 words", async () => {
  const { editorialTitle } = await import("../src/lib/v2/editorial.js");
  const cases = {
    "צמיד טניס מואסניט ATTAGEMS מצופה זהב לבן": "צמיד טניס מואסניט מצופה זהב",
    "2 ב 1 לשפוך תרסיס מרסס מטגן אוויר שמן מנפק בקבוק זית": "מרסס שמן",
    "HTMCK מתקן סבון קצף עם חיישן ללא מגע, מתקן קיר": "מתקן סבון קצף עם חיישן",
    "סניקרס נייקי רטרו עבות": "סניקרס רטרו עבות",
    "סט טרנינג טרנדי לשנת 2026": "סט טרנינג טרנדי",
  };
  for (const [raw, want] of Object.entries(cases)) assert.equal(editorialTitle({ title: raw }), want, raw);
  const shelf = JSON.parse(read("public/snapshot/kv.json")).keys["marketplace:products"];
  const BRANDS = /nike|adidas|alo|ugg|ysl|new balance|polo|dr\.? ?martens|gucci|chanel|zara|נייקי|אדידס|גוצ'י|שאנל|זארה|ראלף לורן|ניו באלאנס/i;
  for (const p of shelf) {
    const t = editorialTitle(p);
    assert.ok(t && !/[A-Za-z0-9]/.test(t), `${p.id}: ${t}`);
    assert.ok(!BRANDS.test(t), `${p.id}: ${t}`);
    assert.ok(!NO_WORD.test(` ${t} `), `${p.id}: ${t}`);
    assert.ok(t.replace(/·/g, " ").split(/\s+/).filter(Boolean).length <= 6, `${p.id}: ${t}`);
  }
  assert.match(read("src/components/discover/kit.jsx"), /const title = editorialTitle\(product\);/, "every product card uses the clean title");
});

test("the store's five places and its words: one row of pills, a real deal only by the radar's record, ratings never shown", async () => {
  const { CATEGORY_GROUPS, groupOf, dealBadge } = await import("../src/lib/v2/editorial.js");
  assert.deepEqual(CATEGORY_GROUPS.map((g) => g.he), ["הכל", "תכשיטים", "אופנה ונעליים", "תיקים ואקססוריז", "ביוטי וטיפוח", "בית וגאדג'טים"]);
  assert.equal(groupOf({ title: "צמיד טניס מואסניט" }), "jewelry", "6.12: jewellery is its own place");
  assert.equal(groupOf({ title: "תיק צד קטן" }), "accessories");
  for (const g of CATEGORY_GROUPS.slice(1)) assert.ok(g.allHe?.startsWith("כל ה") && g.allEn?.startsWith("All "), g.id);
  assert.equal(groupOf({ title: "סוודר נשים סרוג" }), "fashion");
  assert.equal(groupOf({ title: "x", category: "Kitchen" }), "home");
  // 5.12: a sale badge only by the radar's own price record (dealTruth.js), never the seller's list price.
  assert.equal(dealBadge({ price: 80, originalPrice: 100, priceSource: "aliexpress_api" }), null, "the seller's list price alone is never a sale");
  assert.deepEqual(dealBadge({ price: 80, priceSource: "aliexpress_api", priceTruth: { state: "LOWER", now: 80, usual: 100, since: "2026-11-20" } }), { he: "מבצע אמיתי", en: "Real deal", pct: 20 });
  assert.equal(dealBadge({ price: 80, priceTruth: { state: "RAISED", now: 80, usual: 100 } }), null, "a sale that only undoes a raise is never a sale");
  const pages = read("src/components/discover/pages.jsx");
  const store = pages.slice(pages.indexOf("export function ProductsPage("), pages.indexOf("\nexport function ", pages.indexOf("export function ProductsPage(") + 20));
  assert.match(store, /className="ll-groups"/);
  for (const t of [...store.matchAll(/L\("((?:\\.|[^"\\])*)"/g)].map((m) => m[1])) assert.ok(!NO_WORD.test(` ${t} `), t);
  const kit = read("src/components/discover/kit.jsx");
  const card = kit.slice(kit.indexOf("export function ProductCard("), kit.indexOf("\nexport function ", kit.indexOf("export function ProductCard(") + 20));
  assert.match(card, /L\("לפרטים ולרכישה", "Details & buy"\)/);
  assert.doesNotMatch(card, /rating|evaluate|★/i, "the store's rating chooses products on the server and is never shown (the owner's rule, 26.10)");
});

test("the quick-tap products are the sellers' own photos as LikeLink2 edited them, checked by eye", () => {
  const T = read("src/lib/v2/trapCheck.js");
  for (const f of ["look-p-live-01.jpg", "look-p-live-04.jpg", "look-p-live-02.jpg"]) {
    assert.ok(T.includes(`/samples/${f}`), f);
    assert.ok(readFileSync(`public/samples/${f}`).length > 8000, `${f} ships with the site`);
  }
  assert.doesNotMatch(T, /ae-1005007011405828\.jpg|samples\/p-live-03\.jpg/, "the dim hand shot and the glove on green cloth are out");
});

// The store fixes and the evergreen engine (the owner, 30.11, two commands merged). Pure; no network.
test("the evergreen store order: fresh finds rise, what lingers rotates down, real attention and a real deal count", async () => {
  const { trendScore, rankTrending } = await import("../src/lib/v2/trendRank.js");
  const now = Date.parse("2027-03-10T12:00:00+02:00");
  const day = 86_400_000;
  const base = { title: "תיק כתף", priceSource: "aliexpress_api", price: 50 };
  const fresh = trendScore({ ...base, id: "a", createdAt: now - 1 * day }, { now }).score;
  const older = trendScore({ ...base, id: "b", createdAt: now - 30 * day }, { now }).score;
  const stale = trendScore({ ...base, id: "c", createdAt: now - 60 * day }, { now });
  assert.ok(fresh > older && older > stale.score, "newer on the shelf ranks higher, all else equal");
  assert.equal(stale.parts.linger, -0.3, "past 45 days with no attention it rotates down");
  const seen = trendScore({ ...base, id: "d", createdAt: now - 60 * day, attention: { views: 20, clicks: 5 } }, { now });
  assert.equal(seen.parts.linger, 0, "attention keeps an older product in play");
  assert.ok(seen.score > stale.score);
  // 5.12: only a real deal by the radar's own price record lifts a product; the seller's list price does not.
  const listed = trendScore({ ...base, id: "e", createdAt: now - 30 * day, originalPrice: 100 }, { now }).score;
  assert.equal(listed, older, "the seller's list price alone lifts nothing");
  const onSale = trendScore({ ...base, id: "e", createdAt: now - 30 * day, priceTruth: { state: "LOWER", now: 50, usual: 60, since: "2027-02-20" } }, { now }).score;
  assert.ok(onSale > older, "a real deal on the radar's record lifts a product");
});

test("variety: no two neighbours of the same kind when another is waiting, at most two of a kind in the first six", async () => {
  const { rankTrending } = await import("../src/lib/v2/trendRank.js");
  const now = Date.parse("2027-03-10T12:00:00+02:00");
  const mk = (id, title, ageDays) => ({ id, title, createdAt: now - ageDays * 86_400_000 });
  const list = [mk("r1", "טבעת כסף", 1), mk("r2", "טבעת זהב", 1), mk("r3", "טבעת עדינה", 1), mk("r4", "טבעת פנינה", 2), mk("b1", "תיק כתף", 9), mk("s1", "סוודר סרוג", 9), mk("e1", "עגילים", 9), mk("h1", "שעון יד", 9)];
  const out = rankTrending(list, { now }).map((p) => p.id);
  const kind = (id) => id[0];
  for (let i = 1; i < 6; i++) assert.notEqual(kind(out[i]), kind(out[i - 1]), out.join(","));
  assert.ok(out.slice(0, 6).filter((id) => kind(id) === "r").length <= 2, out.join(","));
  assert.equal(out.length, list.length, "nothing is lost, only reordered");
});

test("every season and every year, computed from the date: no year is written in the engine or the sale calendar", async () => {
  const { seasonOf, wavesOn, hanukkahStart, trendScore } = await import("../src/lib/v2/trendRank.js");
  const { activeSeasons, seasonWindow, SALE_SEASONS } = await import("../src/lib/saleSeason.js");
  const at = (iso) => Date.parse(`${iso}T12:00:00+02:00`);
  assert.equal(seasonOf(at("2027-01-15")).id, "winter");
  assert.equal(seasonOf(at("2031-07-15")).id, "summer");
  assert.equal(seasonOf(at("2029-10-15")).id, "autumn");
  assert.equal(seasonOf(at("2030-04-15")).id, "spring");
  assert.ok(wavesOn(at("2027-11-26")).some((w) => w.id === "black-friday"), "Black Friday 2027 is 26.11");
  assert.ok(wavesOn(at("2032-02-10")).some((w) => w.id === "valentines"));
  assert.equal(new Date(hanukkahStart(2027)).toISOString().slice(0, 10), "2027-12-25");
  assert.equal(new Date(hanukkahStart(2030)).toISOString().slice(0, 10), "2030-12-21");
  assert.deepEqual(seasonWindow(SALE_SEASONS["black-friday"], 2027), { from: "2027-11-12", to: "2027-11-29" });
  assert.deepEqual(activeSeasons(at("2028-01-01")).map((s) => s.id), ["hanukkah-gifts"], "Hanukkah 2027 runs into January 2028");
  const winterSweater = trendScore({ id: "w", title: "סוודר סרוג", createdAt: at("2027-01-10") }, { now: at("2027-01-15") }).parts.inSeason;
  const summerSweater = trendScore({ id: "w", title: "סוודר סרוג", createdAt: at("2027-07-10") }, { now: at("2027-07-15") }).parts.inSeason;
  assert.ok(winterSweater > summerSweater, "a sweater rises in winter, rests in summer");
  for (const f of ["src/lib/v2/trendRank.js", "src/lib/saleSeason.js"]) {
    const code = read(f).replace(/\/\/[^\n]*/g, "").replace(/\/\*[\s\S]*?\*\//g, "");
    assert.doesNotMatch(code, /["'`]20\d\d-\d\d-\d\d|\b20[2-9]\d\b/, `${f}: no year written in the code`);
  }
  for (const w of [...wavesOn(at("2027-11-26")), ...wavesOn(at("2027-02-10")), ...wavesOn(at("2027-08-20"))]) assert.ok(!NO_WORD.test(` ${w.he} `), w.he);
});

test("pictures rejected by eye never lead: the watermarked heart pendant, the dim hand shot, the glove on green cloth", async () => {
  const { SHOWCASE_REJECT, rankTrending, showcaseReady } = await import("../src/lib/v2/trendRank.js");
  const { storiesOf } = await import("../src/lib/v2/stories.js");
  for (const id of ["ae-1005007822533405", "ae-1005007011405828", "p-live-03"]) assert.ok(SHOWCASE_REJECT[id], id);
  const list = [{ id: "ae-1005007822533405", title: "שרשרת · נירוסטה · לב" }, { id: "x1", title: "תיק כתף" }];
  assert.deepEqual(rankTrending(list).map((p) => p.id), ["x1"]);
  assert.equal(showcaseReady({ id: "p-live-03" }), false);
  const reels = [{ id: "v1", url: "/r/1.mp4", poster: "/r/1-cover.jpg", style: "seller_lookbook", productIds: ["ae-1005007822533405"] }, { id: "v2", url: "/r/2.mp4", poster: "/r/2-cover.jpg", style: "seller_lookbook", productIds: ["x1"] }];
  assert.deepEqual(storiesOf({ reels, products: list }).map((s) => s.id), ["v2"]);
  const T = read("src/lib/v2/trapCheck.js");
  for (const id of Object.keys(SHOWCASE_REJECT)) assert.ok(!T.includes(`from: "${id}"`), `${id} is never a quick-tap tile`);
});

test("the store card: heart top-left, sale top-right, one clean price line, no label over the picture, no line repeated per card", () => {
  const kit = read("src/components/discover/kit.jsx");
  const card = kit.slice(kit.indexOf("export function ProductCard("), kit.indexOf("\nexport function ", kit.indexOf("export function ProductCard(") + 20));
  assert.match(card, /className="ll-card-heart"/);
  assert.match(card, /className="ll-card-sale"/);
  assert.doesNotMatch(card, /<MediaBadge/, "the media-truth badge lives where the video plays, never over a card's photo");
  assert.doesNotMatch(card, /עמלה ליוצר|קישור שותפים/, "the affiliate line is said once, in the page's footer");
  assert.doesNotMatch(card, /product\.merchant/, "no source or shop name squeezed beside the price");
  assert.match(card, /<div className="ll-card-price mt-auto pt-1">\s*<PriceLine product=\{product\} \/>\s*<\/div>/);
  assert.match(card, /onGiveUp=\{giveUp\}/, "a card whose picture fails leaves the grid");
  assert.match(card, /if \(!product \|\| noPicture\) return null;/);
  const css = read("src/components/discover/editorialImage.css");
  assert.match(css, /\.ll-card-heart \{ position: absolute; top: 8px; left: 8px; right: auto;/);
  assert.match(css, /\.ll-card-sale \{ position: absolute; top: 8px; right: 8px;/);
  assert.match(css, /\.ll-card-price \{ white-space: nowrap;/);
  const pages = read("src/components/discover/pages.jsx");
  assert.equal((pages.match(/ll-store-note/g) || []).length, 1, "one affiliate note for the store page");
  assert.match(pages, /rankTrending\(/);
  const disp = read("src/components/discover/radarDisplay.jsx");
  assert.match(disp, /lx-ed is-compact/, "a radar card without a picture is a compact row, never a blank box");
});
