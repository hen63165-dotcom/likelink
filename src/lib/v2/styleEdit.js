// The Style Edit is a display-only view of the existing approved public catalog.
// No new searches, imports, writes, or brand/authenticity assertions. The daily
// trend shelf and guardian still determine which products enter the catalog.
import { groupOf, editorialTitle } from "./editorial.js";
import { rankTrending, showcaseReady } from "./trendRank.js";
import { picturesOf } from "./storeHome.js";
import { checkedDailyTrend, evidencePhotos } from "../growth/dailyTrendEvidence.js";
import { identityRefusal } from "../growth/storeGate.js";
import { IMAGE_PROVENANCE, imageProvenance, sharedAffiliateLinks } from "../discovery/catalogIntegrity.js";

const DAY = 86_400_000;

const MAX = 12;
// Additional spellings specifically for the style market; the store's own
// identity gate remains the authority, not a way to omit a brand from a title.
const EXTRA_BRANDS = /(?<![\p{L}\d])(?:rhode|rare\s*beauty|makeup\s*by\s*mario|by\s*mario|ugg|zara|bottega(?:\s*veneta)?|chanel|dr\.?\s*martens|רוד|רייר\s*ביוטי|מייקאפ\s*ביי\s*מריו|זארה|אגג+|אגס|בוטגה|בוטגה\s*ונטה|שאנל|דוקטור\s*מרטינס)(?![\p{L}\d])/iu;
const SAFE_IMAGE = /^(?:https:\/\/|\/(?!\/))[^\s"'<>]+$/;
const COPY_WORDS = /\b(?:replica|counterfeit|knockoff|fake|1\s*:\s*1)\b|רפליקה|זיוף|חיקוי|לוגו\s*מקורי|טיקט(?:ים)?\s*מקורי/iu;

const STYLES = Object.freeze([
  { id: "woven-bag", group: "accessories", he: "תיקים קלועים", en: "Woven bags", re: /תיק.{0,38}(?:קלוע|ארוג)|(?:קלוע|ארוג).{0,25}תיק|\bwoven\b.{0,35}\bbag\b|\bbag\b.{0,35}\bwoven\b/i },
  { id: "winter-boots", group: "fashion", he: "מגפי חורף", en: "Winter boots", re: /מגפ.{0,45}(?:חורף|שלג|זמש|פרוו|פלטפורמ)|(?:חורף|זמש).{0,30}מגפ|\b(?:winter|suede|snow|platform)\b.{0,30}\bboots?\b/i },
  { id: "combat-boots", group: "fashion", he: "מגפונים עם סוליה עבה", en: "Chunky ankle boots", re: /מגפונ.{0,45}(?:סולי|רוכסנ|שרוכ|צבא)|\b(?:combat|lace-up|chunky|zip-up)\b.{0,30}\bboots?\b/i },
  { id: "lined-jackets", group: "fashion", he: "מעילים וג׳קטים לחורף", en: "Winter jackets", re: /(?:מעיל|ג['׳]?קט).{0,50}(?:פרוו|זמש|חורף|פליז)|\b(?:shearling|faux fur|fleece)\b.{0,35}\b(?:coat|jacket)\b/i },
  { id: "lip-care", group: "beauty", he: "איפור שפתיים", en: "Lip makeup", re: /(?:באלם|שמן|גלוס|מבריק|עיפרון|שפתון).{0,20}שפתי|שפתיים.{0,20}(?:שמן|גלוס|באלם)|\b(?:lip oil|lip balm|lip gloss|lip liner)\b/i },
  { id: "makeup-brushes", group: "beauty", he: "מברשות איפור", en: "Makeup brushes", re: /מברש(?:ת|ות).{0,18}איפור|\bmakeup\s+brush(?:es)?\b/i },
  { id: "makeup-palette", group: "beauty", he: "פלטות איפור", en: "Makeup palettes", re: /פלט(?:ת|ה|ות).{0,18}(?:צלליות|איפור)|\b(?:eyeshadow|makeup)\s+palette\b/i },
  { id: "sport-style", group: "fashion", he: "סטייל ספורטיבי", en: "Athleisure", re: /(?:סט|חליפת|מכנסי|טייץ).{0,22}(?:יוגה|ספורט|מתרחב)|\b(?:yoga set|flare leggings|wide leg sweatpants)\b/i },
  { id: "jewelry", group: "jewelry", he: "תכשיטים", en: "Jewelry", re: /צמיד\s*טניס|עגיל.{0,20}(?:פנינ|חישוק)|טבעת.{0,15}(?:זרקון|אובל)|\b(?:tennis bracelet|pearl earrings|hoop earrings)\b/i },
]);

const GROUP_LABELS = Object.freeze({
  fashion: ["אופנה ונעליים", "Fashion & shoes"],
  accessories: ["תיקים ואקססוריז", "Bags & accessories"],
  beauty: ["ביוטי וטיפוח", "Beauty & care"],
  jewelry: ["תכשיטים", "Jewelry"],
  home: ["בית וגאדג׳טים", "Home & gadgets"],
  other: ["מציאות מכל הקטגוריות", "Finds across categories"],
});

function styleOf(p) {
  const t = [p?.title, p?.displayTitle, p?.storeTitle].filter(Boolean).join(" ");
  return STYLES.find((s) => s.re.test(t)) || null;
}

function safeIdentity(p) {
  const titles = [p?.title, p?.displayTitle, p?.storeTitle, p?.brand, p?.description].filter((s) => typeof s === "string" && s.trim());
  return !!titles.length && titles.every((t) => !identityRefusal(t) && !EXTRA_BRANDS.test(t) && !COPY_WORDS.test(t));
}

function photoOf(p, snapshot) {
  // The card may show only the product's own existing photos, not stock
  // imagery or a generated brand/product stand-in.
  const checked = new Set(evidencePhotos(snapshot.dailyTrendEvidence));
  const source = new Set([snapshot.image, ...(Array.isArray(snapshot.images) ? snapshot.images : [])].filter(u => checked.has(u)));
  return picturesOf(p).filter((u) => source.has(u) && SAFE_IMAGE.test(String(u)) &&
    ([IMAGE_PROVENANCE.MERCHANT, IMAGE_PROVENANCE.OWN].includes(imageProvenance(u)) ||
      /^\/(?!\/)(?:photos|lookbook|product|images|media)\//.test(u)));
}

function checkedPrice(p, now) {
  const when = Date.parse(p?.priceCheckedAt || "");
  return Number.isFinite(when) && when <= now + 60_000 && now - when <= 7 * DAY &&
    p?.priceSource === "aliexpress_api" && Number.isFinite(Number(p.price)) && Number(p.price) > 0 &&
    p.currency === "ILS";
}

function dailyEvidence(p, snapshot, now, ownerId) {
  // The evidence belongs to the static copy committed by the daily scanner,
  // never to a field from a browser-editable live record.
  if (!ownerId || p.marketerId !== ownerId || snapshot?.marketerId !== ownerId || !snapshot || snapshot.status !== "approved" || !safeIdentity(snapshot) ||
      String(snapshot.id) !== String(p.id) || snapshot.affiliateUrl !== p.affiliateUrl ||
      String(snapshot.aliexpressId || snapshot.id) !== String(p.aliexpressId || p.id) ||
      snapshot.image !== p.image || Number(snapshot.price) !== Number(p.price) ||
      snapshot.currency !== p.currency || (snapshot.storeTitle || snapshot.title) !== (p.storeTitle || p.title)) return null;
  const proof = checkedDailyTrend(snapshot, now);
  if (!proof) return null;
  return { priority: 1, he: "ביקוש עולה שנמדד", en: "Measured rising demand", proof, priceCheckedAt: snapshot.priceCheckedAt };
}
/** Up to twelve distinct, eligible public products with evidence from today.
 *  A new qualifying item competes automatically in the existing trend order.
 *  No absent evidence is converted into a claim about market popularity.
 */
export function styleEdit(products = [], { now = Date.now(), max = 4, proofProducts = [], ownerId = null } = {}) {
  if (!ownerId || !Array.isArray(products) || !Number.isFinite(now)) return [];
  const limit = Math.max(0, Math.min(MAX, Number.isFinite(max) ? Math.floor(max) : 4));
  if (!limit) return [];
  const shared = sharedAffiliateLinks(products);
  const proofById = new Map((Array.isArray(proofProducts) ? proofProducts : []).map(p => [String(p?.id), p]));
  const eligible = new Map();
  for (const p of products) {
    const look = styleOf(p);
    const titleText = [p?.title,p?.storeTitle,p?.displayTitle].join(' ');
    const homeItem = /מתקן סבון|מנורת|מגביר קליטה|\bsoap dispenser\b|\btable lamp\b/i.test(titleText);
    const group = look?.group || (homeItem ? 'home' : groupOf(p)) || 'other';
    if (!p?.id || p.status !== "approved" || !showcaseReady(p) || !safeIdentity(p)) continue;
    if (!/^https:\/\/s\.click\.aliexpress\.com\/[^\s"'<>]+$/.test(String(p.affiliateUrl || "")) || shared.has(String(p.affiliateUrl || "").trim())) continue;
    if (!checkedPrice(p, now)) continue;
    const snapshot = proofById.get(String(p.id));
    const reason = dailyEvidence(p, snapshot, now, ownerId);
    if (!reason) continue;
    const images = photoOf(p, snapshot);
    const title = editorialTitle(p);
    if (!images.length || !title) continue;
    const [he, en] = GROUP_LABELS[group] || GROUP_LABELS.other;
    eligible.set(String(p.id), { product: p, id: String(p.id), title, group, look: look?.id || group, label: look ? { he: look.he, en: look.en } : { he, en }, images, reason });
  }
  const ranked = rankTrending([...eligible.values()].map((r) => r.product), { now }).map((p) => eligible.get(String(p.id)));
  // Prefer the featured style families, retaining trend order within each.
  ranked.sort((a, b) => (a.product.price / a.reason.proof.medianILS) - (b.product.price / b.reason.proof.medianILS) || Number(b.look !== b.group) - Number(a.look !== a.group));
  const used = new Set(), firstImages = new Set(), groups = new Set(), looks = new Set();
  const result = [];
  // One of each style group first, then other distinct looks, then remaining
  // choices if the public catalog really holds fewer kinds. Never repeat a photo.
  const take = (row) => {
    if (used.has(row.id) || firstImages.has(row.images[0])) return;
    used.add(row.id); firstImages.add(row.images[0]); groups.add(row.group); looks.add(row.look);
    result.push(row);
  };
  for (const row of ranked) if (result.length < limit && !groups.has(row.group)) take(row);
  for (const row of ranked) if (result.length < limit && !looks.has(row.look)) take(row);
  for (const row of ranked) if (result.length < limit) take(row);
  return result;
}

// A failed download must not become a blank or duplicated card. Scope the
// failure to the same item, proof day and URL so a later receipt can retry.
export const editPhotoKey = (row, url) => JSON.stringify([row.id, row.reason.proof.day, row.reason.priceCheckedAt, url]);
export function visibleEditRows(rows, failed = new Set()) {
  return rows.map(row => ({...row, images:row.images.filter(url => !failed.has(editPhotoKey(row,url)))})).filter(row => row.images.length);
}
