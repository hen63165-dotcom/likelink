// The reels feed served by GitHub Pages (scripts/reels-feed.mjs writes it at
// deploy time from the luna-reels release). Every host reads the same file:
// github.io reads its own copy; the main address reads it from github.io.
// The feed's videos are never written anywhere (not the cloud key, not local
// storage): they join the public graph only, each labelled by what made it.
import { BASE } from "./basePath.js";

export const REELS_FEED_HOME = "https://hen63165-dotcom.github.io/likelink/media/reels/index.json";
/**
 * A seller video is shown only when the listed item is its subject: the video
 * must match the product it is shown with. p-live-02 is a tennis bracelet, but
 * the seller's clip is a model wearing a necklace with the bracelet as a small
 * detail on her wrist (owner, 2026-10-11). scripts/reels-feed.mjs leaves these
 * out of the feed; feedToVideos drops them too, so an older feed can't show them.
 */
export const SELLER_SKIP = Object.freeze({ "p-live-02": "the clip features a necklace; the listing is a bracelet" });

/**
 * Seller clips a person checked frame by frame: the listed item is the
 * subject (productId → date). The media-matching skill (src/lib/skills)
 * calls a seller clip MATCHED only when it is here; any other seller clip is
 * UNCERTAIN until someone looks, and a clip in SELLER_SKIP is REJECTED.
 */
export const SELLER_REVIEWED = Object.freeze({
  "p-live-03": "2026-10-11", // moissanite tennis bracelet, on fabric
  "p-live-04": "2026-10-11", // 14K hand chain, on black
  "p-live-05": "2026-10-11", // moissanite stud earrings, close-up
});

/**
 * What made a feed entry, by its `look` (scripts/reels-feed.mjs writes it):
 * the style the site labels it with, whether it is AI-made, and the short
 * note posts carry. One table, so no reader guesses: an unknown look is Luna's
 * (AI), the strictest label. `rank` orders a product's videos for posts:
 * a person's footage, the seller's media in LikeLink2's edit, then Luna.
 */
export const FEED_LOOKS = Object.freeze({
  real: Object.freeze({ style: "real_ugc", kind: "own_footage", ai: false, rank: 5, note: "צילום אמיתי של המוצר." }),
  // The Creative Engine's lookbook (scripts/creative): the seller's model photos and its video.
  lookbook: Object.freeze({ style: "seller_lookbook", kind: "seller_media_edit", ai: false, rank: 4, note: "תמונות וסרטון המוצר: המוכר." }),
  lookbook_photos: Object.freeze({ style: "seller_photo_reel", kind: "seller_media_edit", ai: false, rank: 3.5, note: "תמונות המוצר: המוכר." }),
  seller: Object.freeze({ style: "seller_video", kind: "seller_video", ai: false, rank: 3, note: "צילום המוצר: המוכר." }),
  talking: Object.freeze({ style: "luna_talking", kind: "luna_animation", ai: true, rank: 2, note: "לונה היא דמות AI." }),
  story: Object.freeze({ style: "luna_story", kind: "luna_animation", ai: true, rank: 2, note: "הדמות בסיפור היא דמות AI." }),
  still: Object.freeze({ style: "luna_tip", kind: "luna_animation", ai: true, rank: 1, note: "לונה היא דמות AI." }),
});
export const SELLER_MEDIA_LOOKS = Object.freeze(["lookbook", "lookbook_photos"]);

/** The table row of a feed entry's look (an unknown look is labelled as Luna's AI). */
export function feedLook(look) {
  return FEED_LOOKS[String(look || "")] || FEED_LOOKS.still;
}

const FILE = /^[a-z0-9][a-z0-9-]{0,80}\.mp4$/;
const POSTER = /^[a-z0-9][a-z0-9-]{0,80}-(cover|preview)\.jpg$/;
const ID = /^[A-Za-z0-9_-]{1,80}$/;

export function reelsFeedUrl(base = BASE, origin = typeof location !== "undefined" ? location.origin : "") {
  return base && origin ? `${origin}${base}/media/reels/index.json` : REELS_FEED_HOME;
}

/**
 * Where to read the feed, in order: GitHub Pages itself first, so every video
 * then plays straight from github.io and never through the host's proxy (9.12:
 * Vercel blocked the account after 135 GB of transfer in 30 days, the free
 * limit 100 GB; the reels on the home played through its /media route); then
 * the site's own address (the host's route), for a browser that cannot read
 * github.io.
 */
export function reelsFeedUrls(base = BASE, origin = typeof location !== "undefined" ? location.origin : "") {
  const own = origin ? `${origin}${base}/media/reels/index.json` : "";
  return [...new Set([REELS_FEED_HOME, own].filter(Boolean))];
}

/** index.json → marketplace:videos-shaped records (synthetic, public, product-tagged). */
export function feedToVideos(doc, feedUrl = REELS_FEED_HOME) {
  const list = Array.isArray(doc?.reels) ? doc.reels : [];
  const out = [];
  for (const e of list) {
    if (!e || !ID.test(String(e.id)) || !ID.test(String(e.productId)) || !FILE.test(String(e.video))) continue;
    let videoUrl, poster = "";
    try {
      videoUrl = new URL(e.video, feedUrl).href;
      if (POSTER.test(String(e.poster || ""))) poster = new URL(e.poster, feedUrl).href;
    } catch {
      continue;
    }
    // What made it decides how it is labelled: the engine (AI animation), the
    // seller (its own video from the product page) or a person who filmed it (real UGC).
    const look = String(e.look || "");
    if (look === "seller" && SELLER_SKIP[String(e.productId)]) continue;
    const kind = look === "seller"
      ? { synthetic: false, source: "aliexpress_seller", videoProvider: "aliexpress_seller", style: "seller_video" }
      : SELLER_MEDIA_LOOKS.includes(look)
        // The media is the seller's; LikeLink2 only edited it (not a likelink_* render, which is animation).
        ? { synthetic: false, source: "aliexpress_seller", videoProvider: "aliexpress_seller", editedBy: "creative_engine", style: FEED_LOOKS[look].style }
      : look === "real"
        ? { synthetic: false, humanFilmed: true, source: "owner_footage", videoProvider: "owner_footage", style: "real_ugc", ...(ID.test(String(e.marketerId || "")) ? { marketerId: String(e.marketerId) } : {}) }
        : { synthetic: true, source: "likelink_luna_reels", videoProvider: "likelink_luna_reels", style: look === "talking" ? "luna_talking" : look === "story" ? "luna_story" : "luna_tip" };
    out.push({
      id: String(e.id),
      videoUrl,
      poster,
      public: true,
      ...kind,
      productTags: [{ productId: String(e.productId) }],
      title: String(e.title || "").slice(0, 120),
      createdAt: Number(e.createdAt) || 0,
    });
  }
  return out;
}

async function readFeed(url, fetchImpl) {
  try {
    const res = await fetchImpl(url, { cache: "no-cache" });
    if (!res.ok) return null;
    const doc = await res.json();
    return Array.isArray(doc?.reels) ? doc : null;
  } catch {
    return null; // an SPA fallback page (no proxy here) or a network error
  }
}

let pending = null;
/**
 * Loads the feed once per page view; an empty list when it cannot be read.
 * The media resolve against the address the feed was read from: on the main
 * host that is its own /media/reels/ (a project route decides where it comes
 * from, docs/ops/hosting.md), so the videos keep playing when GitHub Pages is
 * switched off (2026-11-14: every video on likelink2.vercel.app answered 404).
 */
export function loadReelsFeed(fetchImpl = typeof fetch === "function" ? fetch : null, urls = reelsFeedUrls()) {
  if (!fetchImpl) return Promise.resolve([]);
  if (!pending) {
    pending = (async () => {
      for (const url of urls) {
        const doc = await readFeed(url, fetchImpl);
        if (doc) return feedToVideos(doc, url);
      }
      return [];
    })();
  }
  return pending;
}
