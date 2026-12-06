// The stories strip on the home and the radar (the owner, 30.11: "a row of round stories like LTK and Terminal X;
// a tap opens a full-screen preview with one button"). Pure: it only arranges what the site already has.
//
// - The first story is the radar's own: the biggest measured change in orders since a seal among its open
//   envelopes (v2Home.js hottestEnvelope). It shows that number and the day; never what is inside, never a picture
//   of the sealed product (the page draws an abstract cover).
// - Then one story per kind of product that has a playable video on the site (the public graph's reels, which
//   already carry their truth label: the seller's video, LikeLink2's edit, or an AI character), the strongest kind of
//   video first (own footage, the seller's edited media, the seller's video, then Luna).
// - Every story is bound to ONE product by its id: the circle's picture is that reel's own cover or that product's
//   own photo, the name is that product's, the video is the reel tagged with that product. A picture is never
//   shown in two circles.
// The button opens the product's own page, never an affiliate link straight from the story.
import { hottestEnvelope } from "../v2Home.js";
import { circleOf } from "../homeShowcase.js";
import { REEL_STYLE_LABELS } from "../publicDiscovery.js";
import { EDITORIAL_STYLES } from "./editorial.js";
import { showcaseReady } from "./trendRank.js";

const RANK = Object.freeze({ real_ugc: 5, seller_lookbook: 4, seller_photo_reel: 3.5, seller_video: 3, luna_talking: 2, luna_story: 2, luna_tip: 1 });
const SAFE_URL = /^(?:https:\/\/|\/)[^\s"'<>]+$/;
const NEGATIVE = /(?:^|[^א-ת])[ושכלבמה]{0,2}(?:לא|אין)(?=[^א-ת]|$)/;

// What a product is, as people say it: found in the product's own Hebrew title, the longest phrase first.
const PHRASES = Object.freeze([
  // Clothes and sets (4.12: a toddler's fleece suit whose import put it under "home" read as "עיצוב הבית").
  ["חליפת פעוטות", "חליפת פעוטות"], ["בגדי ילדים", "בגדי ילדים"], ["לבגדי ילדים", "בגדי ילדים"], ["בגדי תינוקות", "בגדי תינוקות"], ["חליפת", "חליפה"], ["סט תכשיטים", "סט תכשיטים"], ["אביזרי שיער", "אביזרי שיער"],
  ["צמיד טניס", "צמיד טניס"], ["שרשרת יד", "שרשרת יד"], ["מרסס שמן", "מרסס שמן"], ["מתקן סבון", "מתקן סבון"], ["עגילי חישוק", "עגילי חישוק"],
  ["עגילים", "עגילים"], ["עגילי", "עגילים"], ["עגיל", "עגילים"], ["צמיד", "צמיד"], ["שרשרת", "שרשרת"], ["טבעת", "טבעת"], ["תליון", "תליון"],
  ["שעון", "שעון"], ["תיק", "תיק"], ["ארנק", "ארנק"], ["נעליים", "נעליים"], ["כובע", "כובע"], ["צעיף", "צעיף"], ["משקפי שמש", "משקפי שמש"],
  ["מרסס", "מרסס שמן"], ["מנורה", "מנורה"], ["בקבוק", "בקבוק"], ["ספל", "ספל"], ["כרית", "כרית"], ["צעצועי", "צעצועים"], ["צעצוע", "צעצוע"],
  ["אוזניות", "אוזניות"], ["מטען", "מטען"], ["כיסוי", "כיסוי"], ["קרם", "קרם"], ["סרום", "סרום"], ["שפתון", "שפתון"],
  // 6.12: the shelf's real deals read as their category ("עיצוב הבית", "שיער", "גאדג'טים", "ספורט וכושר"), and a pair
  // of ballet shoes imported under "home" read as home design. Each says what it is, from its own title.
  ["שקיות אחסון", "שקיות אחסון"], ["שקיות ואקום", "שקיות אחסון"], ["מקל שיער", "מקל שיער"], ["סיכת שיער", "סיכת שיער"], ["קליפס שיער", "קליפס שיער"],
  ["מעמד טלפון לרכב", "מעמד טלפון לרכב"], ["מעמד טלפון", "מעמד טלפון"], ["מחזיק טלפון", "מעמד טלפון"], ["כיסוי ידית", "כיסוי ידית"], ["מתלים", "מתלים"], ["קולבים", "קולבים"], ["מארגן", "מארגן"],
  ["נעלי בלט", "נעלי בלט"], ["נעלי", "נעליים"], ["חולצת יוגה", "חולצת יוגה"], ["חולצת", "חולצה"], ["שמלת", "שמלה"], ["שמלה", "שמלה"], ["מכנסי", "מכנסיים"],
  ["גרביים", "גרביים"], ["גרבי", "גרביים"], ["מגבת", "מגבת"], ["מברשת", "מברשת"], ["מראה", "מראה"], ["שטיח", "שטיח"], ["קופסת", "קופסה"],
]);

/** A short Hebrew name (2–4 words at most) for a product's story, from its own title; never a brand, a number or a negative word. */
export function storyName(product) {
  const title = ` ${String(product?.displayTitle || product?.title || "")} `;
  let best = null;
  for (const [find, say] of PHRASES) {
    const at = title.search(new RegExp(`(?:^|[\\s·,(])${find}(?=[\\s·,)]|$)`));
    if (at >= 0 && (!best || at < best.at || (at === best.at && find.length > best.len))) best = { at, len: find.length, say };
  }
  if (best) return best.say;
  const kind = circleOf(product);
  if (kind) return kind.he;
  const words = title.split(/[\s,/·|()\-–—]+/).filter((w) => /^[א-ת][א-ת"״׳']+$/.test(w) && !NEGATIVE.test(` ${w} `));
  const name = words.slice(0, 2).join(" ");
  return name.length >= 2 ? name : null;
}

const dm = (iso) => (/^\d{4}-\d{2}-\d{2}/.test(String(iso || "")) ? `${Number(iso.slice(8, 10))}.${Number(iso.slice(5, 7))}` : "");

/** The one-line status under a product's story: the store's own "from" price with the day it was read, else its kind. */
export function storyStatus(product) {
  const price = Number(product?.price);
  if (product?.priceSource === "aliexpress_api" && Number.isFinite(price) && price > 0 && dm(product.priceCheckedAt)) {
    const p = price >= 100 ? Math.round(price).toString() : price.toFixed(2).replace(/\.00$/, "");
    return { he: `מ־₪${p} בחנות · נבדק ב־${dm(product.priceCheckedAt)}`, en: `From ₪${p} at the store · read ${dm(product.priceCheckedAt)}` };
  }
  const kind = circleOf(product);
  return kind ? { he: kind.he, en: kind.en } : null;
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
  const shown = new Set();
  const kinds = new Set();
  const covers = new Set();
  const playable = (Array.isArray(reels) ? reels : [])
    // Showcase standard (30.11): only covers a person checked as editorial (the sellers' photos as LikeLink2 edited
    // them, or real footage); a raw seller-video frame or an unchecked store photo never leads a story.
    .filter((r) => r && EDITORIAL_STYLES.includes(r.style) && SAFE_URL.test(String(r.url || "")) && Array.isArray(r.productIds) && r.productIds.length === 1)
    .slice()
    .sort((a, b) => (RANK[b.style] || 0) - (RANK[a.style] || 0) || (Number(b.createdAt) || 0) - (Number(a.createdAt) || 0));
  for (const r of playable) {
    if (out.length >= max) break;
    const pid = String(r.productIds[0]);
    const p = byId.get(pid);
    if (!p || shown.has(pid) || !showcaseReady(p)) continue;
    // The circle's picture is this reel's own cover, else this product's own photo; never one already shown.
    const cover = [r.poster, p.image].find((u) => SAFE_URL.test(String(u || "")) && !covers.has(String(u))) || null;
    if (!cover) continue;
    const kind = circleOf(p)?.en || `id:${pid}`;
    if (kinds.has(kind)) continue; // one story per kind of product: a ring, a bracelet, earrings, the kitchen…
    const name = storyName(p);
    if (!name) continue;
    shown.add(pid);
    kinds.add(kind);
    covers.add(String(cover));
    out.push({
      id: String(r.id),
      kind: "reel",
      he: name,
      en: "Product",
      cover,
      url: String(r.url),
      style: String(r.style || ""),
      synthetic: r.state === "SYNTHETIC_ANIMATION",
      status: storyStatus(p),
      productId: pid,
      to: `/p/${encodeURIComponent(pid)}`,
      ctaHe: "לפרטים",
      ctaEn: "Details",
    });
  }
  return out;
}

// Every video story says what made it (the media-truth rule), in one small pill in the top corner. Two of the site's
// labels say it with a negative word; the story says the same fact positively. A style with no label of its own
// falls back to what the media itself is.
const LABEL_SAID_POSITIVELY = Object.freeze({
  ugc_style: { he: "UGC סינתטי · ממוחשב כולו", en: "UGC-style · fully computer-made" },
  ai_ugc: { he: "יוצרת וירטואלית (AI) · דמות ממוחשבת · המוצר בתמונה אמיתית", en: "Virtual AI creator · a computer-made character · real product photo" },
});
export function storyLabel(s) {
  if (!s || s.kind !== "reel") return null;
  return LABEL_SAID_POSITIVELY[s.style] || REEL_STYLE_LABELS[s.style] || (s.synthetic ? { he: "אנימציה ממוחשבת", en: "Computer animation" } : { he: "סרטון המוצר", en: "The product's video" });
}
