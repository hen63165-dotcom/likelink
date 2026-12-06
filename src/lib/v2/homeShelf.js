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

/** The shelf's items: { id, to, image, images, he, status, deal }, at most `max`. First the products whose price the
 *  radar's own daily record calls a real deal today (`p.deal`, publicDiscovery.dealOf: REAL_LOW or LOWER for the very
 *  price the visitor sees), the deepest first; then the products the videos show; then the rest in the store's order.
 *  (6.12, the owner over the shelf's first item, a toddler's winter suit from an early import: "what is this?" It led
 *  only because it had a seller's video; nothing the radar measured put it there.) The pictures are the shop's own
 *  chain (editorial.js imageCandidates), so the shelf shows what the product's card shows. */
export function homeShelf({ products = [], reels = [], now = Date.now(), max = SHELF_MAX } = {}) {
  const withVideo = new Set();
  for (const r of Array.isArray(reels) ? reels : []) for (const id of Array.isArray(r?.productIds) ? r.productIds : []) withVideo.add(String(id));
  const ranked = rankTrending(Array.isArray(products) ? products : [], { now });
  const deals = ranked.filter((p) => Number(p?.deal?.discountPct) > 0).sort((a, b) => b.deal.discountPct - a.deal.discountPct);
  const rest = ranked.filter((p) => !(Number(p?.deal?.discountPct) > 0));
  const ordered = [...deals, ...rest.filter((p) => withVideo.has(String(p?.id))), ...rest.filter((p) => !withVideo.has(String(p?.id)))];
  const out = [];
  const pictures = new Set();
  for (const p of ordered) {
    if (out.length >= max) break;
    const images = imageCandidates(p).filter((u) => SAFE_IMG.test(String(u || "")));
    const image = images.find((u) => !pictures.has(String(u)));
    const he = storyName(p);
    if (!p?.id || !image || !he) continue;
    pictures.add(String(image));
    out.push({ id: String(p.id), to: `/p/${encodeURIComponent(String(p.id))}`, image, images: [image, ...images.filter((u) => u !== image)], he, status: storyStatus(p), video: withVideo.has(String(p.id)), deal: Number(p?.deal?.discountPct) > 0 ? { pct: p.deal.discountPct, state: p.deal.state } : null });
  }
  return out;
}
