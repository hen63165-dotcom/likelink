// The stories strip on the home and the radar (the owner, 30.11: "a row of round stories like LTK and Terminal X;
// a tap opens a full-screen preview with one button"). Pure: it only arranges what the site already has.
//
// - The first story is the radar's own: the biggest measured change in orders since a seal among its open
//   envelopes (v2Home.js hottestEnvelope). It shows that number and the day; never what is inside, never a picture
//   of the sealed product (the page draws an abstract cover).
// - Then one story per product that has a playable video on the site (the public graph's reels, which already
//   carry their truth label: the seller's video, LikeLink2's edit, or an AI character), the strongest kind first
//   (own footage, the seller's edited media, the seller's video, then Luna). A product appears once.
// The button opens the product's own page, never an affiliate link straight from the story.
import { hottestEnvelope } from "../v2Home.js";

const RANK = Object.freeze({ real_ugc: 5, seller_lookbook: 4, seller_photo_reel: 3.5, seller_video: 3, luna_talking: 2, luna_story: 2, luna_tip: 1 });
const SAFE_URL = /^(?:https:\/\/|\/)[^\s"'<>]+$/;

/** A short Hebrew name for a product's story: its first Hebrew words (never a brand or a number), else null. */
export function storyName(product, count = 2) {
  const words = String(product?.displayTitle || product?.title || "")
    .split(/[\s,/·|()\-–—]+/)
    .filter((w) => /^[א-ת][א-ת"״׳']+$/.test(w));
  const name = words.slice(0, count).join(" ");
  return name.length >= 2 ? name.slice(0, 24) : null;
}

/** The stories, in order: the radar's own first (when it has an open envelope), then the products' videos. */
export function storiesOf({ reels = [], products = [], board = null, max = 8 } = {}) {
  const out = [];
  const hot = hottestEnvelope(board);
  if (hot) {
    out.push({
      id: "radar",
      kind: "radar",
      he: "מהרדאר",
      en: "Radar",
      change: hot.change,
      dayN: hot.dayN,
      due: hot.due,
      to: "/radar#envelopes",
      ctaHe: "גלו מה ננעל היום",
      ctaEn: "See what was sealed today",
    });
  }
  const byId = new Map((Array.isArray(products) ? products : []).map((p) => [String(p?.id), p]));
  const seen = new Set();
  const playable = (Array.isArray(reels) ? reels : [])
    .filter((r) => r && SAFE_URL.test(String(r.url || "")) && Array.isArray(r.productIds) && r.productIds.length)
    .slice()
    .sort((a, b) => (RANK[b.style] || 0) - (RANK[a.style] || 0) || (Number(b.createdAt) || 0) - (Number(a.createdAt) || 0));
  for (const r of playable) {
    if (out.length >= max) break;
    const pid = String(r.productIds[0]);
    const p = byId.get(pid);
    if (!p || seen.has(pid)) continue;
    const cover = [r.poster, p.image].find((u) => SAFE_URL.test(String(u || ""))) || null;
    if (!cover) continue;
    seen.add(pid);
    // Two products with the same short name get one more word each, so no two circles read the same.
    let name = storyName(p);
    if (name && out.some((x) => x.he === name)) name = storyName(p, 3) || name;
    out.push({
      id: String(r.id),
      kind: "reel",
      he: name || "מוצר מהמדף",
      en: "Product",
      cover,
      url: String(r.url),
      style: String(r.style || ""),
      synthetic: r.state === "SYNTHETIC_ANIMATION",
      title: String(r.title || "").slice(0, 90),
      productId: pid,
      to: `/p/${encodeURIComponent(pid)}`,
      ctaHe: "לפרטים",
      ctaEn: "Details",
    });
  }
  return out;
}
