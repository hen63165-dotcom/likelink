// 📣 The channel's card (the owner, 1.12: "make the Telegram channel look like a luxury, converting brand"). Every
// product post is four short lines and one clean photo, with the links as buttons under it — never a wall of text
// and never a bare link in the body:
//   1. the product's name in clear Hebrew (the store's own Hebrew title, shortened; a dupe says so);
//   2. its price in shekels and "משלוח לישראל" (the store's own price at send time, shipping to Israel);
//   3. one radar line, true by its source: "ננעל בראדאר" only for a sealed find (a new product the radar called),
//      "נמדד בראדאר" for a listing it measured; "זינוק" only at ≥ +40% orders a week (a riser's own line), else
//      "עלייה", always with the measured number and its period;
//   4. #פרסומת · קישור שותפים.
// Buttons: buy (her affiliate link), the compass and the item's check on the site (/magic?u=<the item's page>:
// the store's price, the price memory, the hype meter, the radar's reading and the deal compass), and joining the
// channel, so every forward brings followers. Every word positive (the owner, 16.11: "המילה לא כבר מרחיקה"): a store
// title's "ללא"/"לא"/"אין" is turned into what it is, or cut. Pure (no network); the sender is api/autopilot.mjs.
import { withoutMaker } from "./storeGate.js";
import { featuresOf, hebrewName } from "./channelEngine.js";

export const CARD = Object.freeze({
  site: "https://likelink.ai",
  join: "https://t.me/likelink_deals",
  maxName: 48,
  jump: 40, // a weekly rise in orders called "זינוק" (the new products' riser line)
  rise: 10, // the radar's HOT line
  disclosure: "#פרסומת · קישור שותפים",
  buttons: Object.freeze({ buy: "לרכישה במחיר המשתלם ↗", compass: "למצפן העסקה והאימות בראדאר ↗", join: "להצטרפות לערוץ הראדאר ↗" }),
});

// "לא" / "אין" / "ללא" as a word, with the prefixes Hebrew glues to it. Never מ: "מלא" is "full" (her own pinned
// text: "ובאימות מלא"), and "סט מלא" in a store title is a whole set, never a negation.
export const NEGATION = /(^|[^א-ת])(?:ו|ש|וש|כש|ה|ב|ל)?(?:לא|אין|ללא)(?=[^א-ת]|$)/;
const POSITIVE = Object.freeze([
  [/ללא\s+חוטים/g, "אלחוטי"],
  [/(?:^|\s)לא\s+מחליק(?:ה|ים|ות)?/g, " נגד החלקה"],
  [/ללא\s+(?:ריח|חומרים)\s+\S+/g, ""],
  [/ללא\s+BPA/gi, "BPA free"],
  [/ללא\s+כאבים/g, "בנוחות"],
  [/ללא\s+מאמץ/g, "בקלות"],
  [/ללא\s+צורך\s+ב\S*/g, ""],
  [/לא\s+מתקמט(?:ת|ים|ות)?/g, "שומר על מראה חלק"],
  [/אל[\s-]?חלד/g, "אל־חלד"],
]);

/** A line said positively: known phrases turned into what they are, anything still negative cut before its word. */
export function positive(text) {
  let s = String(text || "").replace(/\s+/g, " ").trim();
  for (const [re, to] of POSITIVE) s = s.replace(re, to);
  s = s.replace(/\s+/g, " ").trim();
  const m = s.match(NEGATION);
  if (m) s = s.slice(0, m.index + m[1].length).replace(/[\s,·:;\-–—]+$/u, "").trim();
  return s || null;
}

// A name never ends on a comma, a dot or a dash (a store title cut at its first clause: "…בקופסת פח מתכתית,").
const tidy = (s) => String(s || "").replace(/[\s,.·:;\-–—]+$/u, "").trim() || null;
const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const pct = (x) => `${Math.round(Math.abs(x))}%`;

/** Line 1: the product's name (the store's Hebrew title), a dupe said plainly, a feature when it fits. */
export function nameLine(pick = {}, { max = CARD.maxName } = {}) {
  const name = tidy(positive(withoutMaker(hebrewName(pick) || pick.trend?.he || "")));
  if (!name) return null;
  const fit = (s) => tidy(s.length <= max ? s : s.slice(0, max).replace(/\s+\S*$/u, ""));
  const look = pick.match?.label === "DUPE" && pick.match.look ? positive(`דיופ ללוק ${pick.match.look}`) : pick.source === "brand_look" ? "דיופ ללוק שכולן רוצות" : null;
  if (look) {
    // A dupe is always said (the owner, 6.12: the dupe lane): the look's own name when it fits, else the short
    // words, the product's name cut at a word to make room (two words at least).
    const short = "דיופ ללוק שכולן רוצות";
    for (const l of [look, short]) if (`${name} · ${l}`.length <= max) return `${name} · ${l}`;
    const cut = tidy(name.slice(0, max - short.length - 3).replace(/\s+\S*$/u, ""));
    if (cut && cut.split(/\s+/).length >= 2) return `${cut} · ${short}`;
    return fit(name);
  }
  const feat = featuresOf(pick.storeTitle || pick.verified?.title || pick.title).map(positive).filter(Boolean).find((f) => !name.includes(f));
  if (feat && `${name} · ${feat}`.length <= max) return `${name} · ${feat}`;
  return fit(name);
}

/** Line 2: the store's shekel price at send time and shipping to Israel. */
export function priceLine(price) {
  const p = Number(price);
  if (!(p > 0)) return null;
  return `${Number.isInteger(p) ? p : p.toFixed(2)} ₪ · משלוח לישראל`;
}

/** Line 3: one radar line, true by the pick's source and its measured weekly rise in orders. */
export function radarLine(pick = {}) {
  const verb = pick.source === "fresh_riser" ? "ננעל בראדאר" : "נמדד בראדאר";
  const wk = Number(pick.evidence?.weekPct);
  if (Number.isFinite(wk) && wk >= CARD.jump) return `${verb} · זינוק של ${pct(wk)} בהזמנות בשבוע`;
  if (Number.isFinite(wk) && wk >= CARD.rise) return `${verb} · עלייה של ${pct(wk)} בהזמנות בשבוע`;
  return verb;
}

/** The site's check of the item (/magic) with its compass; the radar page when no item is known. */
export function compassLink(pick = {}, { site = CARD.site } = {}) {
  const utm = "utm_source=telegram&utm_medium=channel&utm_campaign=compass";
  const id = String(pick.itemId || "").replace(/\D/g, "");
  if (id) return `${site}/magic?u=${encodeURIComponent(`https://www.aliexpress.com/item/${id}.html`)}&${utm}`;
  return `${site}/radar?${utm}`;
}

/** The inline buttons under a post, one per row (Hebrew labels read whole on a phone). */
export function cardMarkup({ buy, compass, join = CARD.join } = {}) {
  const rows = [];
  if (/^https:\/\//.test(String(buy || ""))) rows.push([{ text: CARD.buttons.buy, url: buy }]);
  if (/^https:\/\//.test(String(compass || ""))) rows.push([{ text: CARD.buttons.compass, url: compass }]);
  if (/^https:\/\//.test(String(join || ""))) rows.push([{ text: CARD.buttons.join, url: join }]);
  return { inline_keyboard: rows };
}

/**
 * The whole post: { lines, caption (Telegram HTML), photo, reply_markup } or { refused } when a line cannot be said.
 * `price` is the store's price at send time; `photo` is the one clean photo the channel-photos check passed.
 */
export function channelCard(pick = {}, { price = pick.verified?.price ?? pick.price?.value, photo = null, buy = pick.link, join = CARD.join, site = CARD.site } = {}) {
  const l1 = nameLine(pick);
  const l2 = priceLine(price);
  const l3 = radarLine(pick);
  if (!l1) return { refused: "name_unclear" };
  if (!l2) return { refused: "no_store_price" };
  if (!/^https:\/\//.test(String(photo || ""))) return { refused: "photo_unchecked" };
  if (!/^https:\/\//.test(String(buy || ""))) return { refused: "no_link" };
  const lines = [l1, l2, l3, CARD.disclosure];
  const caption = [`<b>${esc(l1)}</b>`, esc(l2), esc(l3), `<i>${esc(CARD.disclosure)}</i>`].join("\n");
  return { lines, caption, photo, reply_markup: cardMarkup({ buy, compass: compassLink(pick, { site }), join }) };
}

/** The pinned welcome (the owner's own words, 1.12; "לפני כולם" became "כשהם רק מתחילים לרוץ" on her yes, 1.12:
 *  nothing sealed proves "before everyone" yet) and its two buttons. */
export function pinnedCard({ site = CARD.site, join = CARD.join } = {}) {
  const text = [
    "ברוכים הבאים ל־LikeLink Radar 📡",
    "כאן עולים המוצרים, הדיופים והטרנדים שהראדאר מזהה כשהם רק מתחילים לרוץ — במחירים משתלמים ובאימות מלא.",
    "כדי לתפוס את הגל בזמן: השאירו את ההתראות פתוחות 🔔",
  ].join("\n");
  const share = `https://t.me/share/url?url=${encodeURIComponent(join)}&text=${encodeURIComponent("הראדאר של LikeLink: מוצרים, דיופים וטרנדים במחירים משתלמים")}`;
  return {
    text,
    reply_markup: { inline_keyboard: [
      [{ text: "לראדאר ולמצפן העסקה באתר ↗", url: `${site}/radar?utm_source=telegram&utm_medium=pinned&utm_campaign=welcome` }],
      [{ text: "שיתוף הערוץ עם חברים ↗", url: share }],
    ] },
  };
}

/** The checked photo for an item from the channel-photos map ({ itemId: { url, at } }), fresh within `days`. */
export function cleanPhotoOf(map, itemId, { now = Date.now(), days = 14 } = {}) {
  const e = map && typeof map === "object" ? map[String(itemId || "")] : null;
  if (!e || !/^https:\/\//.test(String(e.url || ""))) return null;
  const at = Date.parse(e.at || "");
  return Number.isFinite(at) && now - at <= days * 86_400_000 ? e.url : null;
}
