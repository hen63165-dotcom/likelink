// The home page (src/components/discover/luxe.jsx, src/lib/homeShowcase.js,
// src/lib/looks.js): only footage of the real product plays there (a
// person's own clip, then the seller's video), each named by whose it is;
// Luna's AI reels never become the home video or a product's image; the clean
// images ship with the site and are always named as the seller's; no counters.
import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, statSync } from "node:fs";
import { curatedProducts, footageByProduct, MIN_CIRCLES, SHOP_CIRCLES, shopCircles, spotlight } from "../src/lib/homeShowcase.js";
import { CLEAN_STORE_PHOTOS, cleanImage, LOOKS, lookLabel, lookOf } from "../src/lib/looks.js";
import { feedToVideos, SELLER_SKIP } from "../src/lib/reelsFeed.js";
import { frameArgs, plan } from "../scripts/media/look-frames.mjs";
import { loadReelsFeed, reelsFeedUrls, REELS_FEED_HOME } from "../src/lib/reelsFeed.js";

const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url), "utf8");
const reel = (id, productId, style) => ({ id, productIds: [productId], style, createdAt: 1 });
const product = (id, image = "https://ae01.alicdn.com/kf/x.jpg") => ({ id, media: { image } });

test("only real footage plays on the home page: a person's clip beats the seller's video; AI reels never count", () => {
  const f = footageByProduct([
    reel("v-luna-a", "p-live-01", "luna_talking"),
    reel("v-seller-02", "p-live-02", "seller_video"),
    reel("v-own-02", "p-live-02", "real_ugc"),
    reel("v-seller-05", "p-live-05", "seller_video"),
    reel("v-anim", "p-live-04", "cinematic3d"),
  ]);
  assert.deepEqual([...f.keys()].sort(), ["p-live-02", "p-live-05"]);
  assert.equal(f.get("p-live-02").id, "v-own-02");
});

test("every image matches its product: the home page shows only products with a clean image of the item itself", () => {
  const products = ["p-live-01", "p-live-02", "p-live-03", "p-live-04", "p-live-05"].map((id) => product(id));
  const ids = curatedProducts(products).map((p) => p.id);
  assert.ok(!ids.includes("p-live-02"), "p-live-02's seller clip shows a necklace; its bracelet has no clean image yet");
  assert.ok(ids.includes("p-live-01") && CLEAN_STORE_PHOTOS.includes("p-live-01"), "a store photo checked by eye counts");
  assert.ok(!("p-live-02" in LOOKS));
  assert.equal(cleanImage(product("p-live-02")), null);
  assert.equal(cleanImage(product("p-live-01")).source, "", "a store photo is the store's, not a video frame");
  assert.deepEqual(curatedProducts([]), []);
  const footage = footageByProduct([reel("v-seller-p-live-05", "p-live-05", "seller_video"), reel("v-seller-p-live-02", "p-live-02", "seller_video")]);
  assert.equal(spotlight(products, footage).id, "p-live-05", "the featured video is footage of a product whose image matches");
});

test("a seller video that doesn't show the listed item never reaches the site, even from an older feed", () => {
  assert.ok(SELLER_SKIP["p-live-02"]);
  const list = feedToVideos({ reels: [
    { id: "seller-p-live-02", productId: "p-live-02", video: "seller-p-live-02.mp4", look: "seller" },
    { id: "seller-p-live-05", productId: "p-live-05", video: "seller-p-live-05.mp4", look: "seller" },
    { id: "luna-silver-925", productId: "p-live-02", video: "silver-925.mp4", look: "talking" },
  ] });
  assert.deepEqual(list.map((v) => v.id), ["seller-p-live-05", "luna-silver-925"], "Luna's labelled tip reel stays; the mismatched seller clip goes");
});

test("every clean image ships with the site, is a real JPEG and is named as the seller's", () => {
  for (const [, spec, file] of plan()) {
    const path = new URL(`../public/looks/${file}`, import.meta.url);
    assert.ok(existsSync(path), `public/looks/${file}`);
    assert.ok(statSync(path).size > 10_000, `${file} is a real image`);
    assert.deepEqual([...readFileSync(path).subarray(0, 2)], [0xff, 0xd8], `${file} is a JPEG`);
    assert.equal(spec.source, "seller_video");
  }
  assert.equal(lookOf("p-live-05", "").src, "/looks/p-live-05.jpg");
  assert.equal(lookOf("p-live-05", "/likelink").src, "/likelink/looks/p-live-05.jpg");
  assert.equal(lookOf("unknown"), null);
  assert.equal(lookLabel("seller_video"), "מתוך סרטון המוכר");
  assert.doesNotMatch(lookLabel("seller_video"), /אמיתי|UGC/);
  const args = frameArgs({ at: 2.5, crop: "1080:1350:0:285" }, "in.mp4", "out.jpg");
  assert.ok(args.includes("crop=1080:1350:0:285,scale=900:1125:flags=lanczos"));
  assert.ok(frameArgs({ at: 0.2, crop: "1000:1250:50:300", sharpen: true }, "in.mp4", "out.jpg").includes("crop=1000:1250:50:300,scale=900:1125:flags=lanczos,unsharp=5:5:0.6"));
});

test("the reels feed is read from the site's own address first, then GitHub Pages", async () => {
  // 9.12: github.io first, so the videos never pass through the host's proxy (Vercel's transfer limit); the host's route second.
  assert.deepEqual(reelsFeedUrls("", "https://likelink2.vercel.app"), [REELS_FEED_HOME, "https://likelink2.vercel.app/media/reels/index.json"]);
  assert.deepEqual(reelsFeedUrls("/likelink", "https://hen63165-dotcom.github.io"), [REELS_FEED_HOME]);
  assert.match(read("public/_redirects"), /^\/media\/reels\/\*\s+https:\/\/hen63165-dotcom\.github\.io\/likelink\/media\/reels\/:splat\s+200$/m);
  const asked = [];
  const doc = { reels: [{ id: "seller-p-live-05", productId: "p-live-05", video: "seller-p-live-05.mp4", poster: "seller-p-live-05-cover.jpg", look: "seller" }] };
  // The own address answers the SPA page (no proxy) → falls through to GitHub Pages; media resolve there.
  const own = "https://own.example/media/reels/index.json";
  const fetchImpl = async (url) => {
    asked.push(url);
    if (url === own) return { ok: true, json: async () => { throw new SyntaxError("html"); } };
    return { ok: true, json: async () => doc };
  };
  const list = await loadReelsFeed(fetchImpl, [own, REELS_FEED_HOME]);
  assert.deepEqual(asked, [own, REELS_FEED_HOME]);
  assert.equal(list[0].videoUrl, "https://hen63165-dotcom.github.io/likelink/media/reels/seller-p-live-05.mp4");
});

test("the reels' media come from the address that answered the feed (GitHub Pages can be off)", async () => {
  const { loadReelsFeed: freshLoad } = await import(`../src/lib/reelsFeed.js?own=${Date.now()}`);
  const doc = { reels: [{ id: "seller-p-live-05", productId: "p-live-05", video: "seller-p-live-05.mp4", poster: "seller-p-live-05-cover.jpg", look: "seller" }] };
  const own = "https://likelink2.vercel.app/media/reels/index.json";
  const asked = [];
  const list = await freshLoad(async (url) => { asked.push(url); return { ok: true, json: async () => doc }; }, [own, REELS_FEED_HOME]);
  assert.deepEqual(asked, [own], "the own address answered, so GitHub Pages is not asked");
  assert.equal(list[0].videoUrl, "https://likelink2.vercel.app/media/reels/seller-p-live-05.mp4");
  assert.equal(list[0].poster, "https://likelink2.vercel.app/media/reels/seller-p-live-05-cover.jpg");
  assert.doesNotMatch(read("src/lib/reelsFeed.js"), /feedToVideos\(doc, REELS_FEED_HOME\)/);
});

test("the home page names whose video and image it is, keeps the disclosure and shows no counters", () => {
  const luxe = read("src/components/discover/luxe.jsx");
  assert.match(luxe, /styleLabel\(reel\.style, lang\)/, "the featured video names whose it is");
  // Every video tile is a shared ReelCard post, which names whose video it is under the footage.
  assert.match(luxe, /<ReelCard key=\{r\.id\} reel=\{r\} graph=\{graph\} shoppable/, "every video tile is a shoppable post");
  assert.match(read("src/components/discover/kit.jsx"), /const source = REEL_STYLE_LABELS\[reel\.style\]\?\.\[lang\]/, "every video tile names whose it is");
  assert.match(luxe, /lookLabel\(/, "a clean image is named as the seller's");
  assert.match(luxe, /קישור שותפים/);
  assert.doesNotMatch(luxe, /heCount|enCount|attention|\.views|\.clicks|TREND_/, "no counters on the home page");
  assert.doesNotMatch(luxe, /luna_talking|luna_tip/, "Luna's AI reels never play on the home page");
  const kit = read("src/components/discover/kit.jsx");
  assert.match(kit, /lookLabel\(look\.source, lang\)/, "product cards name the clean image's source too");
  const pages = read("src/components/discover/pages.jsx");
  assert.match(pages, /<LuxeHome graph=\{graph\}/);
  assert.match(pages, /trackSiteEvent\("landing_view"/);
});

test("the phone mockups show whose video it is on the footage and the product only under it", () => {
  const luxe = read("src/components/discover/luxe.jsx");
  const phoneVideo = luxe.slice(luxe.indexOf("function PhoneVideo"), luxe.indexOf("/* ------------------------------------------------------------------- hero"));
  const onFootage = phoneVideo.slice(phoneVideo.indexOf('<span className="lx-phone-video">'), phoneVideo.indexOf('<span className="lx-phone-product">'));
  assert.ok(onFootage.length > 0);
  assert.match(onFootage, /styleLabel\(reel\.style, lang\)/, "whose video it is");
  assert.doesNotMatch(onFootage, /displayTitle|creator|\.name\b/, "no product or creator name printed over the footage");
  assert.match(phoneVideo.slice(phoneVideo.indexOf('<span className="lx-phone-product">')), /product\.displayTitle/, "the product sits under the video");
  // The site carries every category creators publish: the hero never names one.
  const hero = luxe.slice(luxe.indexOf("function Hero("), luxe.indexOf("/* --------------------------------------------------- how it works"));
  assert.match(hero, /ההמלצות של היוצרים שאתם אוהבים, במקום אחד\./);
  assert.doesNotMatch(hero, /תכשיט|jewelry/i, "the headline speaks to every category");
  assert.doesNotMatch(read("index.html"), /<h1>[^<]*תכשיט/, "the first paint too");
  // The screens are drawn from the same real records: curated images only, no counters.
  assert.match(luxe, /function CreatorScreen[\s\S]*cleanImage\(p\)\?\.src/);
  assert.match(luxe, /function FindScreen[\s\S]*cleanImage\(p\)\.src/);
});

test("the header offers search, Studio sign-up and log-in into the Studio's form, and a menu that says buying needs no account", () => {
  const shell = read("src/components/discover/PublicShell.jsx");
  assert.match(shell, /export const STUDIO_SIGNUP = "\/studio\?auth=signup"/);
  assert.match(shell, /export const STUDIO_LOGIN = "\/studio\?auth=login"/);
  // 30.11 (the owner): the sticky bar stays minimal (logo, search, menu); opening a Studio lives in the menu.
  const top = shell.slice(shell.indexOf('<header className="lx-top">'), shell.indexOf("</header>"));
  assert.doesNotMatch(top.slice(0, top.indexOf("<MenuPanel")), /STUDIO_SIGNUP/, "the header bar carries no Studio button");
  // 7.12 (the owner): "כניסה / הרשמה" like Google's, on phones too, opens /signin (the Studio's e-mail and the passkey).
  assert.match(shell, /<Go to="\/signin" className="lx-top-btn lx-top-btn-line lx-top-signin"/);
  assert.match(shell, /<HeaderSearch navigate=\{navigate\} graph=\{graph\} \/>/);
  assert.match(shell, /<Go to="\/search" className="lx-top-round"/);
  // Product pages have no dock, so the phone's round search button is never hidden on a narrow screen.
  const css = read("src/public.css");
  for (const [, rule] of css.matchAll(/@media \(max-width: \d+px\)[^{]*\{([^@]*?)\n?\}/g)) {
    assert.doesNotMatch(rule, /\.lx-top-round\s*\{[^}]*display:\s*none/, "search stays on phones of every width");
  }
  assert.match(shell, /כדי לקנות לא צריך להירשם/, "sign-up is for the creators' Studio, never a condition for buying");
  assert.match(shell, /\{ to: "\/deals", type: "deals", he: "דילים", en: "Deals", sale: true \}/);
  assert.match(shell, /<Go to=\{STUDIO_SIGNUP\} onClick=\{onClose\} className="lx-dd-link"><CirclePlus[^>]*\/> \{L\("פתיחת סטודיו בחינם"/, "the menu opens a Studio, LTK-style with a round icon");
  assert.match(shell, /<Go to=\{STUDIO_LOGIN\} onClick=\{onClose\} className="lx-dd-link"><CircleUserRound/);
  assert.match(shell, /subs: \[/, "pages sit indented under their section, like LTK's menu");
  assert.match(read("src/components/discover/luxe.jsx"), /<Go to=\{STUDIO_SIGNUP\} className="lx-luxe-btn lx-luxe-btn-dark">/, "the creators panel opens a Studio");
  const entrance = read("src/components/studio/StudioEntrance.jsx");
  assert.match(entrance, /get\("auth"\) === "login" \? "login" : "signup"/, "log-in opens the form on the sign-in tab");
  assert.match(entrance, /initialMode=\{authMode\}/);
  assert.match(read("src/components/sell/AuthGate.jsx"), /useState\(initialMode === "login" \? "login" : "signup"\)/);
});

test("round category pictures: one real product per kind, by its own name only, no counts, never fewer than two", () => {
  const named = (id, displayTitle, category = "Accessories") => ({ ...product(id), displayTitle, category });
  const circles = shopCircles([
    named("p-live-01", "טבעת כסף 925 קלאסית"),
    named("p-live-03", "צמיד טניס מואסניט"),
    named("p-live-05", "Smyoue earrings, pink moissanite"),
    named("p-live-04", "שרשרת יד מצופה 14K"),
    named("x-no-image", "שעון יד"), // no clean picture → no circle
  ]);
  assert.deepEqual(circles.map((c) => c.he), ["טבעות", "צמידים", "עגילים", "שרשראות"]);
  assert.equal(circles.find((c) => c.he === "עגילים").productId, "p-live-05", "an earring is not a ring");
  for (const c of circles) {
    assert.equal(c.image, cleanImage({ id: c.productId, media: { image: "https://ae01.alicdn.com/kf/x.jpg" } }).src, "the circle shows that product's own clean picture");
    assert.match(c.to, /^\/search\?q=/);
    assert.equal(Object.keys(c).some((k) => /count|total|views|clicks/i.test(k)), false, "no counters");
  }
  assert.equal(new Set(circles.map((c) => c.productId)).size, circles.length, "one product per circle");
  assert.deepEqual(shopCircles([named("p-live-01", "טבעת כסף")]), [], `fewer than ${MIN_CIRCLES} kinds → no section`);
  assert.deepEqual(shopCircles([named("p-live-01", "מעמד", "Home"), named("p-live-03", "מתקן")]), [], "a passing word in a description never makes a circle");
  assert.ok(SHOP_CIRCLES.some((c) => c.he === "גיימינג") && SHOP_CIRCLES.some((c) => c.he === "ילדים"), "every kind of shop, not only jewellery");
  const luxe = read("src/components/discover/luxe.jsx");
  assert.match(luxe, /<Circles products=\{graph\.products\} \/>/);
  assert.match(luxe, /title=\{L\("מה מחפשים היום\?"/);
});

test("posts read like LTK's: a swipeable row on phones, the affiliate-link line right above the product; the hero phone is the app without counts", () => {
  const kit = read("src/components/discover/kit.jsx");
  assert.match(kit, /\{product && shoppable \? <p className="lx-post-links">\{L\("קישור שותפים", "Affiliate link"\)\}<\/p> : null\}/);
  const luxe = read("src/components/discover/luxe.jsx");
  assert.match(luxe, /className="lx-posts lx-posts-rail"/);
  assert.match(luxe, /<PhoneVideo product=\{featured\} reel=\{reel\} app \/>/);
  const phone = luxe.slice(luxe.indexOf("function PhoneVideo"), luxe.indexOf("/* ----", luxe.indexOf("function PhoneVideo")));
  assert.match(phone, /lx-pa-search/);
  assert.match(phone, /lx-pa-tabs/);
  assert.doesNotMatch(phone, /\d+(\.\d+)?[KkM]\b|likes|לייקים|צפיות/, "no like or view counts on the phone");
  assert.match(phone, /"קישור שותפים"/);
  const css = read("src/public.css");
  assert.match(css, /\.lx-posts\.lx-posts-rail \{ grid-template-columns: none; grid-auto-flow: column;/);
});

// 2026-10-17, the owner on /u/alyostyle: "6 מוצרים, 40 סרטונים — לא מקצועי".
// A storefront shows one post per product (LTK's unit is the post): the
// product's best video, real footage before Luna, a video the site serves
// before a cloud file (the Studio reels were not copied to the new cloud and
// answered 404 as empty grey cards). A post whose video does not load hides.
test("storefront: one post per product, its best video, footage first, site-served before cloud files", async () => {
  const { storefrontPosts } = await import("../src/lib/homeShowcase.js");
  const v = (id, pid, style, url, createdAt = 1) => ({ id, productIds: [pid], style, url, createdAt });
  const feed = (n) => `https://hen63165-dotcom.github.io/likelink/media/reels/${n}.mp4`;
  const cloud = (n) => `https://likelink2.vercel.app/api/og?mode=media&path=reels%2Fm1%2F${n}.mp4`;
  const posts = storefrontPosts([
    v("luna-01a", "p1", "luna_talking", feed("a")),
    v("luna-01b", "p1", "luna_tip", feed("b"), 5),
    v("look-01", "p1", "seller_lookbook", feed("c")),
    v("studio-02", "p2", "ugc_style", cloud("d"), 9),
    v("luna-02", "p2", "luna_tip", feed("e")),
    v("luna-03", "p3", "luna_talking", feed("f")),
    v("cut-04", "p4", "seller_video", feed("g")),
    v("other", "p9", "seller_video", feed("h")),
  ], ["p1", "p2", "p3", "p4"]);
  assert.deepEqual(posts.map((p) => p.id), ["look-01", "cut-04", "luna-02", "luna-03"]);
  const pages = read("src/components/discover/pages.jsx");
  const page = pages.slice(pages.indexOf("export function CreatorPage"), pages.indexOf("export function ProductPage"));
  assert.match(page, /storefrontPosts\(graph\.reels\.filter\(\(r\) => r\.creatorId === creator\.id && !failed\.has\(r\.id\)\), creator\.productIds\)/,
    "a post whose video did not load leaves before the choice: the product's next video takes its place, the counts and tabs follow");
  assert.match(page, /onBroken=\{dropReel\}/);
  const kit = read("src/components/discover/kit.jsx");
  const card = kit.slice(kit.indexOf("export function ReelCard"), kit.indexOf("export function Spinner"));
  assert.match(card, /if \(broken\) return null;/, "a post whose video does not load is not shown");
  assert.match(card, /onVideoError=\{\(\) => \{ setBroken\(true\); onBroken\?\.\(reel\.id\); \}\}/);
  assert.match(kit, /onError=\{onVideoError\}/);
});

// /reels opened on an empty grey frame: a Studio reel whose file stayed in the
// old cloud. The feed now leads with every product's best post, then the other
// videos (footage first, site-served before cloud files), and a video that does
// not load leaves the feed.
test("reels feed: best post per product first, cloud files last, a failed video leaves", async () => {
  const { reelsFeedOrder } = await import("../src/lib/homeShowcase.js");
  const v = (id, pid, style, url, createdAt = 1) => ({ id, productIds: pid ? [pid] : [], style, url, createdAt });
  const feed = (n) => `https://hen63165-dotcom.github.io/likelink/media/reels/${n}.mp4`;
  const cloud = (n) => `https://likelink2.vercel.app/api/og?mode=media&path=reels%2Fm1%2F${n}.mp4`;
  const order = reelsFeedOrder([
    v("studio-01", "p1", "street_story", cloud("a"), 99),
    v("luna-01", "p1", "luna_talking", feed("b")),
    v("look-01", "p1", "seller_lookbook", feed("c")),
    v("luna-02", "p2", "luna_tip", feed("d")),
    v("studio-x", "", "", cloud("e"), 50),
    v("cut-01", "p1", "seller_video", feed("f")),
  ], ["p1", "p2"]).map((r) => r.id);
  assert.deepEqual(order, ["look-01", "luna-02", "cut-01", "luna-01", "studio-01", "studio-x"]);
  const pages = read("src/components/discover/pages.jsx");
  const page = pages.slice(pages.indexOf("export function ReelsPage"));
  assert.match(page, /reelsFeedOrder\(graph\.reels\.filter\(\(r\) => !failed\.has\(r\.id\)\), graph\.products\.map\(\(p\) => p\.id\)\)/);
  assert.match(page, /onVideoError=\{kind === "reel" \? \(\) => dropReel\(reel\.id\) : undefined\}/);
  // Scroll snapping kept the first-painted (failing) video in view when the feed
  // arrived, so /reels opened on Luna: until the visitor scrolls, the top stays the top.
  assert.match(page, /if \(target \|\| touched\.current\) return;\s*scroller\.current\?\.scrollTo\?\.\(\{ top: 0 \}\);\s*\}, \[firstKey, target\]\);/);
});
