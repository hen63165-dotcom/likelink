// 🔗 Every link, from anywhere (the owner, 1.12, over the home check's "שם מוצר או קישור מאליאקספרס": "גם זה אמור
// להיות כל קישור בכל מקום מכל מקום"). What it pins, with no network:
//   · an AliExpress item link is checked by its item, as before;
//   · any other store's product address gives the product's own name from its path or search words (Amazon, Temu,
//     Shein, Etsy, eBay, Walmart, a Shopify shop, a Hebrew shop's encoded name, a search page) — nothing is opened;
//   · a short or shared link goes to the server's `link=` door, which asks only the short-link hosts, robots.txt first,
//     reads only the redirect's address (never a page, never the place it ends), and answers the name or the item;
//   · a video or a post asks for the product's name; words typed beside such a link are used;
//   · the same core on the home page, /en, /magic, site search and WhatsApp; every stop line says what IS.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as T from "../src/lib/v2/trapCheck.js";
import * as S from "../public/v2-check.js";
import { resolveShortLink } from "../api/_utils/magicHandler.mjs";
import { intentOf, WA_HELP, WA_OTHER_LINK } from "../src/lib/growth/whatsappBot.js";

const NO_WORD = /(^|[^֐-׿])(?:ו|ש|וש|כש|ה|ב|ל)?(?:לא|אין|ללא)(?=[^֐-׿]|$)/;
const q = (a) => decodeURIComponent(String(a?.url || "").split("q=")[1] || "");
const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");

test("any store's product address names the product; nothing is opened to read it", () => {
  const cases = {
    "https://www.amazon.com/Magnetic-Tiles-Building-Toddlers-Montessori/dp/B0C9XYZ123?ref=abc": "magnetic tiles building toddlers montessori",
    "https://www.temu.com/il/kids-magnetic-tiles-building-blocks-g-601099512345678.html": "kids magnetic tiles building blocks",
    "https://il.shein.com/Women-Ribbed-Knit-Sweater-p-12345678.html": "women ribbed knit sweater",
    "https://www.etsy.com/listing/123456789/handmade-baroque-pearl-earrings": "handmade baroque pearl earrings",
    "https://www.walmart.com/ip/Magnetic-Tiles-60pcs/12345": "magnetic tiles",
    "https://shop.example.co.il/products/squishy": "squishy",
    "https://www.zara.com/il/he/%D7%A9%D7%9E%D7%9C%D7%AA-%D7%9E%D7%99%D7%93%D7%99-p01234567.html": "שמלת מידי",
    "https://www.amazon.com/s?k=moon+lamp": "moon lamp",
    "https://www.aliexpress.com/w/wholesale-magnetic-tiles.html": "magnetic tiles",
  };
  for (const [link, words] of Object.entries(cases)) {
    const a = T.inputOf(link);
    assert.equal(a.kind, "words", link);
    assert.equal(q(a), words, link);
    assert.equal(a.named, words);
    assert.match(a.url, /^\/api\/store\?mode=magic&q=/);
  }
  assert.equal(T.linkWords("https://www.amazon.com/dp/B0C9XYZ123").kind, "none", "an address of codes only names nothing");
  assert.equal(T.linkWords("javascript:alert(1)").kind, "bad");
  assert.equal(T.linkWords("https://www.ebay.com/itm/123456789").kind, "none");
});

test("an AliExpress item link is still checked by its item", () => {
  const a = T.inputOf("קנו את זה https://www.aliexpress.com/item/1005006861665924.html");
  assert.equal(a.kind, "link");
  assert.match(a.url, /^\/api\/store\?mode=magic&u=https%3A%2F%2Fwww\.aliexpress\.com%2Fitem%2F1005006861665924\.html$/);
});

test("a short link goes to the server; a video asks for the name; words beside a link are used", () => {
  const s = T.inputOf("https://amzn.to/3xyzABC");
  assert.equal(s.kind, "short_link");
  assert.equal(s.url, "/api/store?mode=magic&link=https%3A%2F%2Famzn.to%2F3xyzABC");
  assert.equal(T.inputOf("https://www.instagram.com/reel/Cxyz123/").social, true);
  assert.equal(T.inputOf("https://vm.tiktok.com/ZMabc/").kind, "other_link");
  assert.equal(q(T.inputOf("מנורת ירח https://vm.tiktok.com/ZMabc/")), "מנורת ירח");
  assert.equal(T.inputOf("https://example.com/x").kind, "other_link");
  assert.deepEqual(T.askAfterLink({ ok: true, ali: "https://www.aliexpress.com/item/1005006861665924.html" }).kind, "link");
  assert.equal(q(T.askAfterLink({ ok: true, words: "moon lamp", host: "amazon.com" })), "moon lamp");
  assert.equal(T.askAfterLink({ ok: true, ali: "https://evil.example/item/1.html" }), null, "only an AliExpress item page");
  assert.equal(T.askAfterLink({ ok: false, reason: "no_name" }), null);
});

test("the server reads only a short host's redirect address, robots.txt first, never a page", async () => {
  const asked = [];
  const H = (loc, status = 301) => ({ status, headers: { get: (k) => (k === "location" ? loc : null) }, body: { cancel() {} }, text: async () => { throw new Error("a body is never read"); } });
  const map = {
    "https://amzn.to/3x": H("https://www.amazon.com/Moon-Lamp-Night-Light/dp/B0X1Y2Z3"),
    "https://temu.to/m/u1": H("https://share.temu.com/abc"),
    "https://share.temu.com/abc": H("https://www.temu.com/kids-magnetic-tiles-g-6010995.html"),
    "https://bit.ly/ali": H("https://s.click.aliexpress.com/e/_x?item=1"),
    "https://bit.ly/ali2": H("https://www.aliexpress.com/item/1005006861665924.html?spm=x"),
    "https://bit.ly/inner": H("http://169.254.169.254/latest/meta-data/"),
  };
  const fetchImpl = async (u) => { asked.push(u); return map[u] || H("", 200); };
  assert.deepEqual(await resolveShortLink("https://amzn.to/3x", { fetchImpl }), { ok: true, words: "moon lamp night light", host: "amazon.com" });
  assert.deepEqual(await resolveShortLink("https://temu.to/m/u1", { fetchImpl }), { ok: true, words: "kids magnetic tiles", host: "temu.com" });
  assert.deepEqual(await resolveShortLink("https://bit.ly/ali2", { fetchImpl }), { ok: true, ali: "https://www.aliexpress.com/item/1005006861665924.html" });
  assert.equal((await resolveShortLink("https://bit.ly/inner", { fetchImpl })).ok, false);
  assert.ok(!asked.some((u) => /169\.254|amazon\.com|temu\.com\/kids|aliexpress\.com\/item/.test(u)), `only short hosts are asked: ${asked.join(" ")}`);
  asked.length = 0;
  assert.equal((await resolveShortLink("https://example.com/a", { fetchImpl })).reason, "no_name");
  assert.equal(asked.length, 0, "a host outside the short-link list is never asked");
  assert.deepEqual(await resolveShortLink("https://amzn.to/3x", { fetchImpl, robotsOk: async () => false }), { ok: false, reason: "robots" });
  const src = read("api/_utils/magicHandler.mjs");
  assert.match(src, /async function shortRobots\(u\)/, "each host's robots.txt is read");
  assert.match(src, /resolveShortLink\(link, \{ fetchImpl, robotsOk: shortRobots \}\)/);
  assert.match(src, /limiter\(`link\|\$\{clientIp\(req\)\}`\)/, "the door has its own rate limit");
});

test("one core everywhere: the home page, /en, /magic, site search and WhatsApp", () => {
  for (const x of ["https://www.amazon.com/Moon-Lamp/dp/B0X", "https://amzn.to/3x", "https://www.instagram.com/p/x/", "https://www.aliexpress.com/item/1005006861665924.html", "מנורה"]) assert.deepEqual(S.inputOf(x), T.inputOf(x));
  assert.deepEqual(S.linkWords("https://il.shein.com/Women-Ribbed-Knit-Sweater-p-1.html"), T.linkWords("https://il.shein.com/Women-Ribbed-Knit-Sweater-p-1.html"));
  assert.deepEqual(S.SHORT_HOSTS, T.SHORT_HOSTS);
  const home = read("src/components/discover/radarHome.jsx");
  assert.match(home, /askAfterLink\(await getJson\(ask\.url\)\)/);
  assert.match(home, /שם מוצר או קישור מכל חנות/);
  // 9.12: the owner's Gemini design names AliExpress in the placeholder; the field's label still says any store.
  assert.match(read("public/en.html"), /placeholder="A product name or a link from any store"/);
  assert.match(read("public/v2-check.js"), /askAfterLink\(await getJson\(ask\.url\)\)/);
  const magic = read("src/components/discover/magic.jsx");
  assert.match(magic, /linkInputOf\(String\(raw \|\| ""\)\)/);
  assert.match(magic, /setTab\("find"\)/);
  assert.doesNotMatch(read("src/components/discover/pages.jsx"), /link && isStoreLink\(link\)\) navigate/);
  assert.deepEqual(intentOf("https://www.amazon.com/Moon-Lamp-Night-Light/dp/B0X"), { kind: "find", words: "moon lamp night light" });
  assert.equal(intentOf("https://amzn.to/3x").kind, "short_link");
  assert.equal(intentOf("https://www.aliexpress.com/item/1005006861665924.html").kind, "check");
});

test("every stop line says what IS", () => {
  const lines = [WA_OTHER_LINK, WA_HELP];
  for (const ask of [{ kind: "empty" }, { kind: "other_link" }, { kind: "other_link", social: true }, { kind: "short_link" }]) { const s = T.stopOf(null, ask); lines.push(s.he); }
  for (const l of lines) assert.doesNotMatch(l, NO_WORD, l);
  assert.doesNotMatch(T.stopOf(null, { kind: "empty" }).he, /מאליאקספרס/);
});

test("the product measured is the product typed: another one never gets a light (1.12, an outside audit)", () => {
  // The audit typed "moon lamp"; the first search answer was a wall lamp, read red as "the market is crowded".
  const ans = { items: [{ id: "1005006097742074", title: "מנורת קיר מודרנית בעלת תאורה LED", storeTitle: "מנורת קיר" }, { id: "1005007171008633", title: "מתנה פסטיבל usb led אור הלילה", storeTitle: "מנורת כדור הארץ 3d ירח" }] };
  const en = T.inputOf("moon lamp");
  assert.equal(T.matchOf({ phrase: "wall lamp" }, en), false, "a wall lamp is not a moon lamp");
  assert.equal(T.matchOf({ phrase: "moon lamp" }, en), true);
  assert.equal(T.matchOf({ phrase: "moon lamps" }, T.inputOf("https://www.amazon.com/Moon-Lamp-Night-Light/dp/B0X")), true, "plural and singular are one word");
  const he = T.inputOf("מנורת ירח");
  assert.deepEqual(T.measuredOf(ans, he), { id: "1005007171008633", title: "מתנה פסטיבל usb led אור הלילה", sure: true }, "the answer sharing the typed words is measured");
  assert.equal(T.measuredOf(ans, T.inputOf("כרית יוגה")).sure, false, "no answer shares the words: unsure, no light");
  assert.equal(T.measuredOf({ report: { item: { id: "1005006861665924", title: "עגילים" } } }, T.inputOf("https://www.aliexpress.com/item/1005006861665924.html")).sure, true);
  assert.equal(T.measuredOf({ items: [] }, en), null);
  assert.doesNotMatch(T.otherProductLine(T.measuredOf(ans, en), { phrase: "wall lamp" }).he, NO_WORD);
  for (const f of ["src/components/discover/radarHome.jsx", "public/v2-check.js"]) assert.match(read(f), /m\.sure === false \|\| matchOf\(/, `${f}: another product gets no light`);
  assert.deepEqual(S.measuredOf(ans, he), T.measuredOf(ans, he));
  assert.equal(T.TRAP_READINGS.BUZZING.he, "סימני עניין בחיפוש", "BUZZING says what is measured (words typed into search), never a rise and never talk on a network");
  for (const f of ["src/components/discover/radarHome.jsx", "public/v2-check.js"]) assert.doesNotMatch(read(f), /נבדק עכשיו/, "a reading can be up to half an hour old (the cache)");
});

test("a name is measured by itself: its own phrase, sellers and buzz, never another product's (1.12, second round)", async () => {
  const { namePhrase } = await import("../api/_utils/magicHandler.mjs");
  assert.equal(namePhrase("moon lamp night light kids"), "moon lamp");
  assert.equal(namePhrase("עגילי זהב"), "gold earrings", "Hebrew through the dictionary, Hebrew order reversed");
  assert.equal(namePhrase("צמיד פנינים"), "pearl bracelet");
  assert.equal(namePhrase("squishy"), "squishy");
  assert.equal(namePhrase("מנורת ירח"), null, "a word the dictionary lacks is never guessed: the store's search answers instead");
  assert.equal(namePhrase("x"), null);
  const a = T.inputOf("https://www.amazon.com/Moon-Lamp-Night-Light/dp/B0X");
  assert.equal(T.nameUrl(a), "/api/store?mode=magic&name=moon%20lamp%20night%20light");
  assert.equal(T.nameStepUrl(a), "/magic?q=moon%20lamp%20night%20light");
  assert.equal(T.nameUrl(T.inputOf("https://www.aliexpress.com/item/1005006861665924.html")), null, "an item link keeps its item");
  // FEW: few sellers, quiet networks; buyers belong to an item and are never said for a name.
  assert.equal(T.lightOf("FEW").light, "yellow");
  assert.doesNotMatch(T.LIGHTS.FEW.he + T.TRAP_READINGS.FEW.hintHe, /מעט קונים|יש קונים/);
  assert.doesNotMatch(T.LIGHTS.FEW.he + T.TRAP_READINGS.FEW.hintHe, NO_WORD);
  assert.equal(T.readingOf({ ok: true, hype: { level: "FEW", phrase: "moon lamp", listings: 812, buzz: [] } }).level, "FEW");
  const src = read("api/_utils/magicHandler.mjs");
  assert.match(src, /hypeOf\(\{ phrase, suggestions, listings, orders: null \}\)/, "a name has no buyers to measure");
  assert.match(src, /h\.level === "QUIET" \|\| h\.level === "EARLY" \? "FEW"/);
  assert.match(src, /limiter\(`name\|\$\{clientIp\(req\)\}`\)/);
  for (const f of ["src/components/discover/radarHome.jsx", "public/v2-check.js"]) assert.match(read(f), /nameUrl\(ask\) \? await getJson\(nameUrl\(ask\)\)/, f);
  assert.deepEqual(S.LIGHTS, T.LIGHTS);
});
