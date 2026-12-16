// The home's upgrade from the owner's prototype (8.12, "LikeLink · UI Upgrade Prototype", then 9.12: "build it"):
// one switch at the top (buyers / the radar and merchants), the black trust strip, one collection with tabs, a quick
// look at a product, and the hottest envelope's timeline. The prototype's own products, results and timeline points
// were samples; here every list, number and line comes from the public graph, the public board and the pulse, and a
// part with nothing real to show is left out. Pure and display only: nothing of either radar is read beyond what the
// page already reads, and nothing is written but the visitor's own choice of switch (on her device).
import { rankTrending, showcaseReady } from "./trendRank.js";
import { groupOf } from "./editorial.js";
import { shopGroups } from "../siteMap.js";
import { isNewOnShelf, joinedAt } from "../storeShelf.js";
import { picturesOf, MIN_PLACE } from "./storeHome.js";

export const HOME_MODES = Object.freeze(["buyers", "merchants"]);
export const MODE_KEY = "ll.home.mode";
export const COLLECTION_MAX = 24;
const ISO = /^\d{4}-\d{2}-\d{2}$/;

/** The switch's value: "buyers" only when chosen, the radar otherwise (16.12, the owner: a first visit opens on the
 *  radar; the shop is one press away and on /shop). */
export function modeOf(value) {
  return value === "buyers" ? "buyers" : "merchants";
}

const dealPct = (p) => Number(p?.deal?.discountPct) || 0;

/**
 * The collection's tabs, each with its own products, in the shop's own order: every product, what is new on the site
 * (the product's own createdAt), the real deals (the radar's own price record only), then every place with at least
 * MIN_PLACE products. A tab with nothing in it is left out, so a tab never opens empty.
 */
export function collectionTabs({ products = [], now = Date.now(), max = COLLECTION_MAX } = {}) {
  const shown = (Array.isArray(products) ? products : []).filter((p) => p?.id && showcaseReady(p) && picturesOf(p).length);
  if (!shown.length) return [];
  const ranked = rankTrending(shown, { now });
  const tabs = [{ id: "all", he: "הכול", en: "All", items: ranked.slice(0, max), count: ranked.length, to: "/products" }];
  const fresh = ranked.filter((p) => isNewOnShelf(p, now)).sort((a, b) => (joinedAt(b) || 0) - (joinedAt(a) || 0));
  if (fresh.length) tabs.push({ id: "new", he: "חדש באתר", en: "New in", items: fresh.slice(0, max), count: fresh.length, to: "/products?only=new" });
  const deals = ranked.filter((p) => dealPct(p) > 0).sort((a, b) => dealPct(b) - dealPct(a));
  if (deals.length) tabs.push({ id: "deal", he: "מבצעים אמיתיים", en: "Real deals", items: deals.slice(0, max), count: deals.length, to: "/products?only=deal" });
  for (const g of shopGroups(shown)) {
    if (g.count < MIN_PLACE) continue;
    const inside = ranked.filter((p) => groupOf(p) === g.id);
    if (inside.length) tabs.push({ id: g.id, he: g.he, en: g.en, items: inside.slice(0, max), count: inside.length, to: g.to });
  }
  return tabs;
}

const daysAgo = (d, now) => Math.floor((now - Date.parse(`${d}T00:00:00Z`)) / 86_400_000);

/**
 * The black strip at the very top: only what is true this morning. The day's lock in Bitcoin only when the pulse names
 * an anchored day at most four days old; the morning price reading only when the board is at most three days old; the
 * disclosure always.
 */
export function trustStrip({ pulse = null, board = null, now = Date.now() } = {}) {
  const out = [];
  const a = pulse?.anchor;
  if (a && ISO.test(String(a.d)) && Number(a.height) > 0 && daysAgo(a.d, now) <= 4) {
    out.push({ id: "bitcoin", he: "החותם היומי מעוגן בבלוקצ'יין של ביטקוין", en: "The daily seal is anchored in Bitcoin's blockchain" });
  }
  const at = String(board?.at || "").slice(0, 10);
  if (ISO.test(at) && daysAgo(at, now) <= 3) out.push({ id: "prices", he: "המחירים נקראים כל בוקר", en: "Prices are read every morning" });
  out.push({ id: "ad", he: "#פרסומת · קישורי שותפים", en: "#ad · affiliate links" });
  return out;
}

/**
 * The hottest envelope's timeline, in three real stops: the day it was sealed (0% by definition, the sealed base), the
 * latest measurement (its change and day N of 14), and the day it opens to everyone. No point in between is drawn: the
 * public board carries no daily readings of a sealed envelope, and a drawn point would be invented.
 */
export function envelopeTimeline(env, measuredOn = null) {
  if (!env || !ISO.test(String(env.sealed || "")) || !Number.isFinite(Number(env.change))) return null;
  const stops = [{ id: "sealed", d: env.sealed, change: 0 }];
  stops.push({ id: "now", d: ISO.test(String(measuredOn || "")) ? measuredOn : null, change: Number(env.change), dayN: Number.isFinite(Number(env.dayN)) ? Number(env.dayN) : null });
  if (ISO.test(String(env.due || ""))) stops.push({ id: "opens", d: env.due, change: null });
  return stops;
}
