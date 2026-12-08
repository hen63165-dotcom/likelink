// The home's storefront, laid out the way a big fashion store lays out its first page (the owner, 6.12, with eleven
// screenshots of Terminal X: a campaign picture across the top, the categories as big picture tiles, a row of what
// just landed, a jewellery collection with its kinds under it, ON SALE, and nothing on top that is not the shop; then
// 6.12 late: "why is there a circle with the radar and then a circle with earrings at the top — it is not what I
// asked"). Pure and display only: it arranges what the public graph already lists (buildPublicGraph: approved, own
// store link, a real photo; the store's gate and the guardian decide what is listed) and never changes a product, a
// price, a deal or an order of the radar.
//
// - Every picture is the product's own (editorial.js imageCandidates: a photo a person or the photo runner checked
//   first), and one picture is never shown twice on the page.
// - "חדש באתר" is the product's own createdAt within NEW_DAYS (storeShelf.js), never a guess.
// - "מבצעים אמיתיים" is only the radar's own price record (p.deal, publicDiscovery.dealOf), deepest first.
// - "המומלצים של החנות" is the store's own order (trendRank.js rankTrending), named for what it is.
import { rankTrending, showcaseReady } from "./trendRank.js";
import { groupOf, imageCandidates } from "./editorial.js";
import { PHOTO_PICKS } from "./photoPicks.js";
import { cleanImage, EAR_CLOSEUPS, STORE_GALLERY_PICKS } from "../looks.js";
import { isNewOnShelf, joinedAt, NEW_DAYS } from "../storeShelf.js";
import { productKind, shopGroups } from "../siteMap.js";
import { dupeLooks, lookOfProduct } from "../dupeLooks.js";

const SAFE_IMG = /^(?:https:\/\/|\/(?!\/))[^\s"'<>]+$/;
// Pictures kept off the storefront's big frames (the owner, 7.12: the close-up of an ear on the jewellery tile read as
// a body part, not a piece of jewellery: "find a more professional picture, one that gives a luxurious show").
// The product keeps them in its own gallery; the storefront takes the next picture or the next product.
export const SHOWCASE_SKIP = EAR_CLOSEUPS;
export const ROW_MAX = 10;
export const HERO_PICTURES = 3;
export const SLIDES = 4;
// A shop this small is one clean grid (8.12, the owner's screenshots of 7 products: a grey empty frame, categories of
// "one product", the same chopper three times, a recorder's packaging text across a whole screen). Below it the page
// shows every product once, in the shop's order; the campaign, banners and category tiles come back by themselves.
export const SMALL_SHOP = 24;
// A category gets a tile only with this many products.
export const MIN_PLACE = 4;

/** The product's pictures, cleanest first, only safe addresses. */
export function picturesOf(product) {
  // Earrings worn on the model are a close-up of an ear on a big frame (7.12): the held and laid-out photos go first.
  const worn = productKind(product) === "earrings"
    ? new Set((STORE_GALLERY_PICKS[product?.id] || []).filter((x) => x.kind === "worn").map((x) => x.url))
    : null;
  return imageCandidates(product).filter((u) => SAFE_IMG.test(String(u || "")) && !SHOWCASE_SKIP.has(u) && !(worn && worn.has(u)));
}

/** True when a person or the photo runner checked this product's first picture (a clean frame or a chosen photo). */
export function checkedPicture(product) {
  const own = [product?.image, ...(Array.isArray(product?.images) ? product.images : [])];
  const pick = PHOTO_PICKS[product?.id];
  return !!((pick && own.includes(pick)) || cleanImage(product)?.src);
}

const dealPct = (p) => Number(p?.deal?.discountPct) || 0;

/**
 * The storefront: { count, hero, places, fresh, jewelry, deals, picks }.
 * - hero: { kind: "new" | "all", count, to, tiles: [{ id, to, images }] } — up to three products' pictures.
 * - places: the shop's places that hold products, each with one picture { id, he, en, count, to, images }.
 * - fresh / deals / picks: products (the page draws each with the store's own card), at most ROW_MAX each.
 * - jewelry: { count, to, images, kinds: [{ id, he, en, count, to, images }] } when two or more kinds have a picture.
 * - dupes: the looks the shop carries (dupeLooks.js), each with one picture { id, he, en, count, to, images }, when
 *   three or more have one; else [].
 */
export function storeHome({ products = [], now = Date.now() } = {}) {
  const shown = (Array.isArray(products) ? products : []).filter((p) => p?.id && showcaseReady(p) && picturesOf(p).length);
  const ranked = rankTrending(shown, { now });
  if (shown.length < SMALL_SHOP) {
    const deals = ranked.filter((p) => dealPct(p) > 0);
    const maxDeal = deals.length ? Math.round(Math.max(...deals.map(dealPct))) : 0;
    return {
      count: shown.length, small: true,
      hero: { kind: "all", count: shown.length, to: "/products", tiles: [] }, campaign: null, banners: [],
      strip: deals.length ? { kind: "deal", count: deals.length, pct: maxDeal, to: "/products?only=deal" } : null,
      places: [], fresh: [], jewelry: null, dupes: [], deals: [], picks: ranked,
    };
  }
  const used = new Set();
  const usedIds = new Set();
  // One product, and one picture, shows once among the campaign, the tiles and the collection.
  const take = (p) => {
    if (usedIds.has(String(p.id))) return null;
    const images = picturesOf(p);
    const first = images.find((u) => !used.has(u));
    if (!first) return null;
    used.add(first);
    usedIds.add(String(p.id));
    return { id: String(p.id), to: `/p/${encodeURIComponent(String(p.id))}`, images: [first, ...images.filter((u) => u !== first)] };
  };

  const fresh = shown.filter((p) => isNewOnShelf(p, now)).sort((a, b) => (joinedAt(b) || 0) - (joinedAt(a) || 0));
  // The campaign picture: new products first, a checked picture before an unchecked one, and the places a campaign
  // picture is made of (fashion, jewellery, bags, beauty: 6.12's first photograph put a pair of wired earphones there)
  // whenever three of them have a picture.
  const WEARABLE = new Set(["fashion", "jewelry", "accessories", "beauty"]);
  const allPool = [...(fresh.length >= HERO_PICTURES ? fresh : []), ...ranked];
  const wearPool = allPool.filter((p) => WEARABLE.has(groupOf(p)));
  const heroPool = new Set(wearPool.map((p) => String(p.id))).size >= HERO_PICTURES ? wearPool : allPool;
  // The campaign across the whole screen is only a picture a person or the photo runner checked (8.12: a recorder's
  // packaging text filled a screen); without one the page opens on its words.
  const heroOrder = heroPool.filter(checkedPicture);
  const heroTiles = [];
  const heroIds = new Set();
  for (const p of heroOrder) {
    if (heroTiles.length >= HERO_PICTURES) break;
    if (heroIds.has(String(p.id))) continue;
    const t = take(p);
    if (t) { heroTiles.push(t); heroIds.add(t.id); }
  }
  const hero = fresh.length >= HERO_PICTURES
    ? { kind: "new", count: fresh.length, days: NEW_DAYS, to: "/products?only=new", tiles: heroTiles }
    : { kind: "all", count: shown.length, to: "/products", tiles: heroTiles };

  // The categories, each shown by its own best-placed product with a picture not yet on the page.
  const places = [];
  // A tile's picture: a checked picture first, then the place's own kinds in its order (a kids' set is never the picture
  // of "home & gadgets" while a lamp or a kitchen tool has one: 6.12's first photograph).
  const kindRank = (g, p) => { const i = (g.kinds || []).findIndex((k) => k.id === productKind(p)); return i < 0 ? 99 : i; };
  for (const g of shopGroups(shown)) {
    if (g.count < MIN_PLACE) continue;
    const inside = ranked.filter((p) => groupOf(p) === g.id)
      .map((p, i) => ({ p, i, c: checkedPicture(p) ? 0 : 1, k: kindRank(g, p) }))
      .sort((a, b) => a.c - b.c || a.k - b.k || a.i - b.i)
      .map((x) => x.p);
    let pic = null;
    for (const p of inside) { pic = take(p); if (pic) break; }
    if (pic) places.push({ id: g.id, he: g.he, en: g.en, count: g.count, to: g.to, images: pic.images, kinds: g.kinds });
  }

  // The dupes (Terminal X's ON TREND, with looks in place of brands): one tile per look, its best-placed product's picture.
  const dupes = [];
  for (const l of dupeLooks(shown)) {
    let pic = null;
    const inLook = ranked.filter((p) => lookOfProduct(p) === l.id);
    for (const p of [...inLook.filter(checkedPicture), ...inLook.filter((p) => !checkedPicture(p))]) { pic = take(p); if (pic) break; }
    if (pic) dupes.push({ ...l, images: pic.images });
  }

  // The jewellery collection: a wide picture, then its kinds (rings, earrings, bracelets, necklaces) as tiles.
  let jewelry = null;
  const jg = shopGroups(shown).find((g) => g.id === "jewelry");
  if (jg && jg.kinds.length >= 2) {
    const inJewelry = ranked.filter((p) => groupOf(p) === "jewelry");
    let banner = null;
    for (const p of [...inJewelry.filter(checkedPicture), ...inJewelry.filter((p) => !checkedPicture(p))]) { banner = take(p); if (banner) break; }
    const kinds = [];
    for (const k of jg.kinds) {
      let pic = null;
      for (const p of inJewelry.filter((x) => productKind(x) === k.id)) { pic = take(p); if (pic) break; }
      if (pic) kinds.push({ id: k.id, he: k.he, en: k.en, count: k.count, to: k.to, images: pic.images });
    }
    if (kinds.length >= 2) jewelry = { count: jg.count, to: jg.to, images: banner?.images || kinds[0].images, kinds };
  }

  const deals = ranked.filter((p) => dealPct(p) > 0).sort((a, b) => dealPct(b) - dealPct(a)).slice(0, ROW_MAX);
  const freshRow = fresh.slice(0, ROW_MAX);
  const inRows = new Set([...freshRow, ...deals].map((p) => String(p.id)));
  const picks = ranked.filter((p) => !inRows.has(String(p.id)) && !usedIds.has(String(p.id))).slice(0, ROW_MAX);

  // The big store's opening (the owner, 7.12, with Terminal X's first screens: "a crazy landing page like theirs, or
  // better"): one wide campaign picture, and full-width banners of the places that hold the most products. The campaign
  // is a person wearing it (fashion first, then accessories, jewellery, beauty), never a close-up of an ear (7.12's
  // screenshot) when a worn look exists; it is the first hero tile's product, so it is never a second picture.
  const ORDER = ["fashion", "accessories", "jewelry", "beauty"];
  const rankOf = (t) => { const p = shown.find((x) => String(x.id) === t.id); const i = ORDER.indexOf(groupOf(p)); return i < 0 ? 9 : i; };
  const campaignTile = [...heroTiles].sort((a, b) => rankOf(a) - rankOf(b))[0] || null;
  const campaign = campaignTile ? { ...campaignTile, group: groupOf(shown.find((x) => String(x.id) === campaignTile.id)) } : null;
  // Two banners of the wearable places beside the campaign's own, each with a picture of its own (never a tile's).
  const BANNER_ORDER = ["jewelry", "fashion", "accessories", "beauty", "home"];
  const banners = [];
  for (const id of BANNER_ORDER) {
    if (banners.length >= 2) break;
    if (campaign && id === campaign.group) continue;
    const g = places.find((x) => x.id === id);
    if (!g) continue;
    const inside = ranked.filter((p) => groupOf(p) === id);
    let pic = null;
    // A banner is a picture a person or the photo runner checked (7.12: a bag's store photo with its size lines drawn
    // on it filled a whole screen); a place without one has no banner.
    for (const p of inside.filter(checkedPicture)) { pic = take(p); if (pic) break; }
    if (pic) banners.push({ id: g.id, he: g.he, en: g.en, count: g.count, to: g.to, images: pic.images });
  }
  const maxDeal = deals.length ? Math.round(Math.max(...deals.map(dealPct))) : 0;
  const strip = deals.length
    ? { kind: "deal", count: deals.length, pct: maxDeal, to: "/products?only=deal" }
    : fresh.length ? { kind: "new", count: fresh.length, days: NEW_DAYS, to: "/products?only=new" } : null;

  // The rotating pictures (the owner, 7.12: "a square with pictures changing on it, like a video, like Terminal X"):
  // each big frame carries its own first picture and then up to SLIDES-1 more from the same place's products, checked
  // pictures first, each product's first picture only, never a picture already the first frame of another tile.
  const firstFrames = new Set([...heroTiles, ...places, ...banners, ...dupes].map((x) => x.images[0]));
  const slidesFrom = (pool, first) => {
    const out = [first];
    const seen = new Set(first);
    for (const p of [...pool.filter(checkedPicture), ...pool.filter((p) => !checkedPicture(p))]) {
      if (out.length >= SLIDES) break;
      const u = picturesOf(p)[0];
      if (!u || seen.has(u) || firstFrames.has(u)) continue;
      seen.add(u);
      out.push([u]);
    }
    return out;
  };
  const inGroup = (id) => ranked.filter((p) => groupOf(p) === id);
  if (campaign) {
    const pool = heroTiles.filter((t) => t.id !== campaign.id).map((t) => shown.find((p) => String(p.id) === t.id)).filter(Boolean);
    campaign.slides = [campaign.images, ...pool.map((p) => picturesOf(p)).filter((x) => x.length)].slice(0, SLIDES);
    if (campaign.slides.length < SLIDES) {
      const more = slidesFrom([...fresh, ...ranked].filter((p) => ["fashion", "accessories", "jewelry", "beauty"].includes(groupOf(p))), campaign.images);
      for (const sl of more.slice(1)) if (campaign.slides.length < SLIDES && !campaign.slides.some((x) => x[0] === sl[0])) campaign.slides.push(sl);
    }
  }
  for (const b of banners) b.slides = slidesFrom(inGroup(b.id), b.images);
  for (const g of places) g.slides = slidesFrom(inGroup(g.id), g.images).slice(0, 3);

  return { count: shown.length, hero, campaign, banners, strip, places, fresh: freshRow, jewelry, dupes: dupes.length >= 3 ? dupes : [], deals, picks };
}

/**
 * The trends page in the same line (the owner, 6.12: "look at the trends page"): the dupes first, every look the shop
 * carries, each with its own picture; then what just landed and the real deals, as on the home. Pure, display only.
 */
export function trendsFront({ products = [], now = Date.now() } = {}) {
  const shown = (Array.isArray(products) ? products : []).filter((p) => p?.id && showcaseReady(p) && picturesOf(p).length);
  const ranked = rankTrending(shown, { now });
  const used = new Set();
  const dupes = [];
  for (const l of dupeLooks(shown)) {
    const inLook = ranked.filter((p) => lookOfProduct(p) === l.id);
    for (const p of [...inLook.filter(checkedPicture), ...inLook.filter((p) => !checkedPicture(p))]) {
      const images = picturesOf(p);
      const first = images.find((u) => !used.has(u));
      if (!first) continue;
      used.add(first);
      dupes.push({ ...l, images: [first, ...images.filter((u) => u !== first)] });
      break;
    }
  }
  const inLooks = shown.filter((p) => lookOfProduct(p));
  const fresh = shown.filter((p) => isNewOnShelf(p, now)).sort((a, b) => (joinedAt(b) || 0) - (joinedAt(a) || 0)).slice(0, ROW_MAX);
  const deals = ranked.filter((p) => dealPct(p) > 0).sort((a, b) => dealPct(b) - dealPct(a)).slice(0, ROW_MAX);
  return { count: shown.length, dupes, dupeCount: inLooks.length, dupeProducts: rankTrending(inLooks, { now }).slice(0, ROW_MAX), fresh, deals };
}
