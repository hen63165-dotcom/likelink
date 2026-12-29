import { styleTitle } from "../styleNames.js";
import { outfitNote } from "./whatsappKit.js";
// 🛍️ The channel's post in a deals group's voice (the owner, 7.12, with seven screenshots of a WhatsApp deals group
// she follows for three years: "it must look exactly like this, the writing and the dupes… only without the name and
// the brand, so people see and understand it is the same look, at the highest selling level there is today, and the
// most reliable: high rating, real recommendations"). What it takes from that group, and what it never does:
//
//   takes: an album of the product's own store photos (worn, every colour, close up; up to 6, each checked clean by
//          the channel-photos runner), a personal, excited opening line, two short lines on the look and what it goes
//          with, the store's own proof dated (the buyers' satisfaction and the orders of the last 30 days, read from
//          the store at send time), the price, "לרכישה 👇" and the link, the channel's join link;
//   never: a brand's name, logo or model name (the group writes "UGG", "Ralph Lauren", "YSL" and shows their logos:
//          that is a counterfeit claim under Israel's trademark law and against AliExpress's affiliate terms — the
//          store's identity check and the photo check keep both out before this file sees the item), "1:1" / "אחד
//          לאחד" / "מקורי" / "רפליקה" (refused here too), a size tip the store did not say (the group's "ממליצה לקחת
//          מידה אחת מעל" is written only when the store's own title says the sizes run small), and a word that is
//          "לא" / "אין" / "ללא" (her rule of 16.11, `positive`).
// The disclosure "#פרסומת · קישור שותפים" closes every post (the law asks for it; the group leaves it out).
// Pure (no network); the sender is api/autopilot.mjs.
import { withoutMaker } from "./storeGate.js";
import { featuresOf, hebrewName } from "./channelEngine.js";
import { CARD, NEGATION, positive } from "./channelCard.js";

export const DEALS_POST = Object.freeze({
  version: "deals-1.0",
  maxPhotos: 6,
  maxCaption: 1024, // Telegram's caption limit on the album's first photo
  maxName: 40,
  // Words a post never says: a copy claim, in Hebrew or English.
  copyClaim: /(?:1\s*[:×x]\s*1|אחד\s*לאחד|מקורי|אוריגינל|רפליק|העתק|replica|original|super\s*copy|mirror\s*quality|AAA)/i,
  // The store's own title saying the sizes run small (the only ground for the size tip).
  runsSmall: /(?:runs?\s+small|small\s+siz(?:e|ing)|size\s+up|one\s+size\s+(?:up|larger|bigger)|please\s+choose\s+(?:a\s+)?(?:one|1)\s+size\s+(?:up|larger|bigger))/i,
  hooks: Object.freeze(["מה כדאי לבדוק לפני שבוחרים?", "מה כדאי לדעת לפני ההזמנה?", "למה כדאי לשים לב בהזמנה?" ]),
});

const tidy = (s) => String(s || "").replace(/[\s,.·:;\-–—]+$/u, "").trim() || null;
const fmtInt = (n) => Math.round(Number(n)).toLocaleString("en-US");
const dayOf = (ms) => new Intl.DateTimeFormat("he-IL", { timeZone: "Asia/Jerusalem", day: "numeric", month: "numeric" }).format(new Date(ms));

/** The product's short Hebrew name: the dupe's look, else the store's Hebrew title cut at a word. */
export function shortName(pick = {}, { max = DEALS_POST.maxName } = {}) {
  const raw = pick.match?.label === "DUPE" && pick.match.look ? pick.match.look : hebrewName(pick) || pick.trend?.he || "";
  const name = styleTitle({title:raw}) || tidy(positive(withoutMaker(raw)));
  if (!name) return null;
  if (name.length <= max) return name;
  const cut = tidy(name.slice(0, max).replace(/\s+\S*$/u, ""));
  return cut && cut.split(/\s+/).length >= 2 ? cut : null;
}

/** One opening line, the same for an item on the same day (no randomness: a re-run says the same). */
export function hookLine(pick = {}, name, { now = Date.now() } = {}) {
  const seed = `${pick.itemId || name}|${dayOf(now)}`;
  let h = 0;
  for (const ch of seed) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return `${name}, ${DEALS_POST.hooks[h % DEALS_POST.hooks.length]}`;
}

/** The dupe line or the radar's measured rise (never both, never a promise). */
export function whyLine(pick = {}) {
  if (pick.match?.label === "DUPE" || pick.source === "brand_look" || pick.lane === "dupe") return "חלופה בסגנון דומה · קישור לפריט שבתמונות";
  const wk = Number(pick.evidence?.weekPct);
  if (Number.isFinite(wk) && wk >= CARD.rise) return `🔥 נמדד בראדאר: עלייה של ${Math.round(wk)}% בהזמנות בשבוע`;
  return null;
}

/** The store's own proof, dated: satisfaction (its bucket) and the orders of the last 30 days. */
export function proofLine(facts = {}, { now = Date.now() } = {}) {
  const parts = [];
  if (facts.sat === "97+") parts.push("⭐ מעל 97% שביעות רצון מהקונים");
  else if (facts.sat === "95+") parts.push("⭐ מעל 95% שביעות רצון מהקונים");
  if (Number(facts.orders) >= 100) parts.push(`${fmtInt(facts.orders)} הזמנות בחודש האחרון`);
  if (!parts.length) return null;
  return `${parts.join(" · ")} (נבדק באליאקספרס ${dayOf(now)})`;
}

/**
 * The whole post: { photos, caption, lines } or { refused }. `facts` is the store's reading at send time
 * (aliexpressItemFacts: price, sat, orders, title); `photos` the clean photos the runner passed, best first.
 */
export function dealsPost(pick = {}, { facts = {}, photos = [], buy = pick.link, join = CARD.join, now = Date.now() } = {}) {
  const name = shortName(pick);
  if (!name) return { refused: "name_unclear" };
  const price = Number(facts.price);
  if (!(price > 0)) return { refused: "no_store_price" };
  if (!/^https:\/\//.test(String(buy || ""))) return { refused: "no_link" };
  const pics = [...new Set((Array.isArray(photos) ? photos : []).filter((u) => /^https:\/\//.test(String(u || ""))))].slice(0, DEALS_POST.maxPhotos);
  if (!pics.length) return { refused: "photo_unchecked" };
  const proof = proofLine(facts, { now });
  if (!proof) return { refused: "store_proof_missing" };

  const title = String(facts.title || pick.storeTitle || pick.title || "");
  const feats = featuresOf(title).filter(f=>!/נעים|רך|מחמם|איכות|עמיד|מחטב/.test(f)).map(positive).filter(Boolean).filter((f) => !name.includes(f)).slice(0, 2);
  const [, idea, tip] = outfitNote(name);
  const lines = [
    hookLine(pick, name, { now }),
    "",
    whyLine(pick),
    idea || null,
    tip,
    feats.length ? feats.join(" · ") : null,
    "",
    proof,
    `${Number.isInteger(price) ? price : price.toFixed(2)} ₪ · משלוח לישראל`,
    DEALS_POST.runsSmall.test(title) ? "ממליצה לקחת מידה אחת מעל (לפי החנות)" : null,
    "",
    "לרכישה 👇",
    buy,
    "",
    /^https:\/\//.test(String(join || "")) ? `📡 עוד מציאות בערוץ: ${join}` : null,
    CARD.disclosure,
  ].filter((l) => l !== null);
  // Collapse doubled blank lines left by a missing line.
  const clean = lines.filter((l, i) => !(l === "" && (i === 0 || lines[i - 1] === "")));
  const text = clean.join("\n");
  for (const l of clean) {
    if (l === buy || l.startsWith("📡")) continue;
    if (NEGATION.test(l)) return { refused: "negative_word" };
    if (DEALS_POST.copyClaim.test(l)) return { refused: "copy_claim" };
  }
  if (text.length > DEALS_POST.maxCaption) return { refused: "caption_too_long" };
  return { photos: pics, caption: text, lines: clean, version: DEALS_POST.version };
}

/** Every clean photo of an item from the channel-photos map ({ id: { url, urls, at } }), fresh within `days`. */
export function cleanPhotosOf(map, itemId, { now = Date.now(), days = 14 } = {}) {
  const e = map && typeof map === "object" ? map[String(itemId || "")] : null;
  if (!e) return [];
  const at = Date.parse(e.at || "");
  if (!(Number.isFinite(at) && now - at <= days * 86_400_000)) return [];
  const list = [...(Array.isArray(e.urls) ? e.urls : []), e.url].filter((u) => /^https:\/\//.test(String(u || "")));
  return [...new Set(list)].slice(0, DEALS_POST.maxPhotos);
}
