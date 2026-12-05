// The radar home's doorway to the products (the owner, 4.12: "everything connected"). Since the home became Radar V2
// on 29.11, a visitor who came from a reel landed on the radar with no way to the products the reel showed: the
// site recorded landings on "/" only, and no product page view from 22.11 to 4.12. This shelf puts those products
// one tap away, each on its own page (/p/<id>: the disclosure, the store's price and the store link live there).
//
// Pure: it only arranges what the public graph already lists (buildPublicGraph: approved, own store link, a real
// photo; the store's gate and the guardian decide what is listed). The store's own order (rankTrending: pictures a
// person rejected stay out, the kinds spread), products with a video first (what the reels showed), one picture
// never twice, a short Hebrew name from the product's own title (storyName), the store's dated price (storyStatus).
import { rankTrending } from "./trendRank.js";
import { storyName, storyStatus } from "./stories.js";
import { imageCandidates } from "./editorial.js";

const SAFE_IMG = /^(?:https:\/\/|\/(?!\/))[^\s"'<>]+$/;

export const SHELF_MAX = 8;

/** The shelf's items: { id, to, image, images, he, status }, at most `max`, products from the videos first. The
 *  pictures are the shop's own chain (editorial.js imageCandidates: the photo a runner chose, the worn or video
 *  frame, the checked gallery, the store's photo), so the shelf shows what the product's card shows. */
export function homeShelf({ products = [], reels = [], now = Date.now(), max = SHELF_MAX } = {}) {
  const withVideo = new Set();
  for (const r of Array.isArray(reels) ? reels : []) for (const id of Array.isArray(r?.productIds) ? r.productIds : []) withVideo.add(String(id));
  const ranked = rankTrending(Array.isArray(products) ? products : [], { now });
  const ordered = [...ranked.filter((p) => withVideo.has(String(p?.id))), ...ranked.filter((p) => !withVideo.has(String(p?.id)))];
  const out = [];
  const pictures = new Set();
  for (const p of ordered) {
    if (out.length >= max) break;
    const images = imageCandidates(p).filter((u) => SAFE_IMG.test(String(u || "")));
    const image = images.find((u) => !pictures.has(String(u)));
    const he = storyName(p);
    if (!p?.id || !image || !he) continue;
    pictures.add(String(image));
    out.push({ id: String(p.id), to: `/p/${encodeURIComponent(String(p.id))}`, image, images: [image, ...images.filter((u) => u !== image)], he, status: storyStatus(p), video: withVideo.has(String(p.id)) });
  }
  return out;
}
