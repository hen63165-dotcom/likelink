// The public menu and shop show only what the catalog really has.
//
// 2026-10-22, the owner: "everything is messy in every category". The menu
// listed every section the code can draw even with five jewellery items and
// one creator, so most rows opened a near-empty page or the same five
// products. These tests pin src/lib/siteMap.js and its wiring.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { groupOfKind, productKind, shopGroups, shopKinds, visibleMenu } from "../src/lib/siteMap.js";

const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url), "utf8");

const P = (id, title, category = "Accessories") => ({ id, title, category });
const products = [
  P("r1", "טבעת כסף 925 קלאסית עם זרקון מרקיז"),
  P("b1", "צמיד טניס מואסניט Smyoue מצופה פלטינה"),
  P("b2", "צמיד טניס מואסניט ATTAGEMS מצופה זהב לבן"),
  P("h1", "שרשרת יד Smyoue מצופה 14K עם תליוני מואסניט"),
  P("e1", "עגילי Smyoue מואסניט ורודים 0.2-3 קראט"),
];
const MENU = [
  { to: "/products", type: "products", he: "חנות", en: "Shop", kinds: true, subs: [] },
  { to: "/reels", type: "reels", he: "סרטונים", en: "Videos" },
  { to: "/creators", type: "creators", he: "יוצרים", en: "Creators" },
  { to: "/collections", type: "collections", he: "אוספים", en: "Collections" },
  { to: "/trends", type: "trends", he: "טרנדים", en: "Trends" },
  { to: "/deals", type: "deals", he: "דילים", en: "Deals", sale: true },
  { to: "/size", type: "size", he: "מודד", en: "Size" },
];

test("the kind of item comes from its own name: a hand chain is a bracelet, earrings are not rings", () => {
  assert.equal(productKind(products[0]), "rings");
  assert.equal(productKind(products[3]), "bracelets", "שרשרת יד is worn on the wrist");
  assert.equal(productKind(products[4]), "earrings");
  assert.equal(productKind(P("x", "Gold earring set")), "earrings", "an English earring is never a ring");
  assert.equal(productKind(P("y", "משהו אחר", "Misc")), "");
});

test("the shop's kinds are only the ones the catalog has, with real counts", () => {
  const kinds = shopKinds(products);
  assert.deepEqual(kinds.map((k) => [k.id, k.count]), [["rings", 1], ["bracelets", 3], ["earrings", 1]]);
  assert.equal(kinds[1].to, "/products?kind=bracelets");
  assert.deepEqual(shopKinds([]), []);
});

test("the menu lists a section only when it has something to show; one creator is named", () => {
  const graph = { products, reels: [], creators: [{ slug: "alyostyle", name: "ALYOSTYLE" }], collections: [{ id: "c1" }], trends: [], deals: [{ id: "b1" }] };
  const menu = visibleMenu(MENU, graph);
  const types = menu.map((n) => n.type);
  assert.deepEqual(types, ["products", "creator", "deals", "size"], "no empty videos, one collection or no trends");
  // 6.12 (the owner): the shop by category, each with its kinds under it: תכשיטים → טבעות · עגילים · צמידים.
  assert.equal(menu[0].subs.map((s) => s.he).join(","), "תכשיטים");
  assert.equal(menu[0].subs[0].to, "/products?group=jewelry");
  assert.equal(menu[0].subs[0].subs.map((s) => s.he).join(","), "טבעות,עגילים,צמידים");
  assert.equal(menu[0].subs[0].subs[0].to, "/products?kind=rings");
  assert.equal(menu[1].to, "/u/alyostyle");
  assert.equal(menu[1].he, "החנות של ALYOSTYLE");
  const two = visibleMenu(MENU, { ...graph, creators: [{ slug: "a", name: "A" }, { slug: "b", name: "B" }], reels: [{ id: "v" }], collections: [{}, {}], trends: [{}] });
  assert.deepEqual(two.map((n) => n.type), ["products", "reels", "creators", "collections", "trends", "deals", "size"]);
  assert.deepEqual(visibleMenu(MENU, { ...graph, products: products.slice(0, 1) })[0].subs, [], "one kind is not a sub-menu");
  assert.equal(visibleMenu(MENU, null).length, MENU.length, "a page outside the catalog keeps the full menu");
});

test("the shell and the shop use it: menu, footer and dock; kind chips; no zero filter", () => {
  const shell = read("src/components/discover/PublicShell.jsx");
  assert.match(shell, /visibleMenu\(MENU, graph\)\.map/);
  assert.match(shell, /visibleMenu\(PUBLIC_NAV\.slice\(1\), graph\)/);
  assert.match(shell, /\{ to: "\/products", type: "products", icon: ShoppingBag, he: "חנות", en: "Shop" \}/, "the dock's second tab is the shop, not 'discover'");
  assert.match(read("src/components/discover/PublicSite.jsx"), /<PublicShell [^>]*graph=\{graph\}>/);
  const pages = read("src/components/discover/pages.jsx");
  assert.match(pages, /useQueryParam\("kind"\)/);
  assert.match(pages, /kinds\.length >= 2 \?/);
  assert.match(pages, /videoCount > 0 \|\| videoOnly \?/, "a 'with video' chip never says 0");
  // 30.11 (the owner): the store's five places (הכל · אופנה ונעליים · תיקים ואקססוריז · ביוטי וטיפוח · בית וגאדג'טים) replace
  // the per-category chip row on /products; the kinds row stays the second step.
  assert.match(pages, /className="ll-groups"/, "the store opens with its five places");
});

test("the shop's categories: jewellery is its own place, with ring, earrings, bracelets and necklaces under it (6.12)", () => {
  const mixed = [
    ...products,
    P("n1", "שרשרת תליון לב זהב"),
    P("bag", "תיק צד קטן מעור", "Bags"),
    P("w1", "שעון יד נשים מינימליסטי", "Watches"),
    P("s1", "נעלי בלט שטוחות", "Shoes"),
    P("o1", "מקליט קול דיגיטלי", "Other"),
  ];
  const groups = shopGroups(mixed);
  // A recorder is a gadget whatever its category (8.12, editorial.js DEVICE_WORDS).
  assert.deepEqual(groups.map((g) => [g.he, g.count]), [["תכשיטים", 6], ["אופנה ונעליים", 1], ["תיקים ואקססוריז", 2], ["בית וגאדג'טים", 1]]);
  assert.deepEqual(groups[0].kinds.map((k) => [k.he, k.count]), [["טבעות", 1], ["עגילים", 1], ["צמידים", 3], ["שרשראות", 1]], "the place's own order, real counts");
  assert.deepEqual(groups[2].kinds.map((k) => k.he), ["תיקים", "שעונים"], "bags and watches stay together, jewellery left");
  assert.equal(groupOfKind("rings"), "jewelry");
  assert.equal(groupOfKind("earrings"), "jewelry");
  assert.equal(groupOfKind("bags"), "accessories");
  assert.equal(groupOfKind(""), "");
  assert.deepEqual(shopGroups([]), []);
  // Every kind the shop knows sits in exactly one place, so no kind is left out of the menu.
  for (const k of shopKinds(mixed)) assert.ok(groupOfKind(k.id), k.id);
});

test("the store page and the menu draw the place first and its kinds under it", () => {
  const pages = read("src/components/discover/pages.jsx");
  const store = pages.slice(pages.indexOf("export function ProductsPage("), pages.indexOf("\nexport function ", pages.indexOf("export function ProductsPage(") + 20));
  assert.match(store, /g\.id === \(group \|\| groupOfKind\(kind\)\)/, "a kind's address opens inside its own place");
  assert.match(store, /const kinds = groupNow \? shopKinds\(inCategory\)/, "the kinds row only inside a place");
  assert.match(store, /L\(groupNow\.allHe, groupNow\.allEn\)/, "\"כל התכשיטים\" first");
  assert.match(store, /places\.map\(\(g\) =>/, "only the places that hold products");
  const shell = read("src/components/discover/PublicShell.jsx");
  assert.match(shell, /L\("החנות לפי קטגוריה", "The shop by category"\)/);
  assert.match(shell, /className="lx-dd-kinds"/);
  assert.doesNotMatch(shell, /החנות לפי סוג/);
  // The menu sheet is fixed from under the header to the bottom of the screen; a backdrop-filter on the header would
  // make the header its box (6.12: on a phone it shrank to 38px). The frost lives on the header's ::before instead.
  const css = read("src/public.css");
  const header = [...css.matchAll(/(^|\n)\.lx \.lx-top \{([^}]*)\}/g)].map((m) => m[2]);
  assert.ok(header.length, "the editorial header rule");
  for (const rule of header) assert.match(rule, /(?:^|;)\s*backdrop-filter: none;/, "the header itself is never frosted");
  assert.match(css, /\.lx \.lx-top::before \{[^}]*backdrop-filter: saturate\(1\.6\) blur\(22px\)/);
});

test("the menu is a side drawer: a close button, arrow rows, the current page in ink, the radar's seal at its foot (6.12)", () => {
  const shell = read("src/components/discover/PublicShell.jsx");
  assert.match(shell, /className="lx-dd-close" onClick=\{close\}/);
  assert.match(shell, /aria-modal="true"/);
  assert.match(shell, /const Arrow = he \? ArrowLeft : ArrowRight;/, "the arrow points the reading way");
  // The seal line says only what the pulse says: today's count when today's morning is sealed, else the last day.
  assert.match(shell, /const today = d === israelDay\(\) && pulse\.latest\.lock === "LOCK";/);
  assert.match(shell, /if \(!dm\(d\) \|\| !Number\.isFinite\(n\) \|\| n <= 0\) return null;/);
  const css = read("src/public.css");
  assert.match(css, /\.lx \.lx-dd \{ position: fixed; z-index: 3; top: 0; bottom: 0; inset-inline-start: 0;/);
  assert.match(css, /\.lx \.lx-dd \.lx-dd-primary \.lx-dd-link\[aria-current="page"\] \{ background: var\(--lx-ink\); color: var\(--lx-paper\); \}/);
  assert.match(css, /@media \(prefers-reduced-motion: reduce\) \{ \.lx \.lx-dd, \.lx \.lx-dd-scrim \{ animation: none; \} \}/);
});

test("a quiet gold day says how many forecasts the same morning sealed, from the pulse itself (6.12)", () => {
  const home = read("src/components/discover/radarHome.jsx");
  assert.match(home, /g\.state === "quiet" && Number\(pulse\?\.latest\?\.claims\) > 0 && pulse\?\.latest\?\.d === pulse\?\.gold\?\.d/);
  const NO = /(^|[^֐-׿])(?:ו|ש|וש|כש|ה|ב|ל)?(?:לא|אין|ללא)(?=[^֐-׿]|$)/;
  // 9.12: the owner's Gemini design (her approval to update this test) words the line differently.
  const line = home.match(/L\(`(נחתמת רק כשכל הסימנים מסכימים[^`]*)`/)[1];
  assert.doesNotMatch(line, NO, line);
});
