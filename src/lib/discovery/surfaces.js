// One product → many discovery surfaces, from ONE canonical source of truth.
//
// Every derivative (product page SEO, JSON-LD, Open Graph, share asset, content
// drafts, tracking link, Merchant evaluation, channel payloads) is computed
// from `canonicalProduct()` and carries its provenance: which product
// fingerprint it was built from. Only fields that really exist on the product
// are used — no invented features, prices, reviews, endorsements or claims.
import {
  DEFAULT_BASE_URL, isAbsoluteHttpUrl, isDirectMerchantProduct, toNumber, toText,
} from "../googleFeed.js";
import { isPublicCatalogProduct } from "../cloud/catalog.js";
import { productMediaTruth, MEDIA_TRUTH } from "./mediaTruth.js";
import { INDEX_ROBOTS, isIndexable } from "../../constants/seo.js";
import { EAR_CLOSEUPS } from "../looks.js";

// The picture a share preview, JSON-LD and the static page show: never an ear close-up (the owner, 7.12); the
// product's next store photo takes its place.
function shownImage(product) {
  const all = [product?.image, ...(Array.isArray(product?.images) ? product.images : [])].map((u) => String(u || "").trim()).filter((u) => isAbsoluteHttpUrl(u));
  return all.find((u) => !EAR_CLOSEUPS.has(u)) || all[0] || "";
}

const VIDEO_LABEL_HE = { [MEDIA_TRUTH.SYNTHETIC_ANIMATION]: "אנימציה ממוחשבת של המוצר — לא צילום", [MEDIA_TRUTH.REAL_VIDEO]: "סרטון של המוצר" };

/** The product's playable video (mediaTruth), with its truth label — or null. */
function productVideo(product) {
  const truth = productMediaTruth(product, []);
  if (truth.state !== MEDIA_TRUTH.SYNTHETIC_ANIMATION && truth.state !== MEDIA_TRUTH.REAL_VIDEO) return null;
  if (!isAbsoluteHttpUrl(truth.url)) return null;
  const ts = Number(String(product.videoAssetId || "").match(/_(\d{13})$/)?.[1]) || Number(product.videoUpdatedAt) || null;
  return {
    url: truth.url,
    poster: isAbsoluteHttpUrl(product.videoPoster) ? String(product.videoPoster) : "",
    truth: truth.state,
    label: VIDEO_LABEL_HE[truth.state],
    uploadDate: ts ? new Date(ts).toISOString() : null,
    type: /\.webm(\?|#|$)/i.test(truth.url) ? "video/webm" : "video/mp4",
  };
}

export const ORIGIN = DEFAULT_BASE_URL;

const clean = (v) => String(v ?? "").replace(/\s+/g, " ").trim();

function clip(text, max) {
  const t = clean(text);
  if (t.length <= max) return t;
  const cut = t.slice(0, max - 1);
  const at = cut.lastIndexOf(" ");
  return `${(at > max * 0.6 ? cut.slice(0, at) : cut).replace(/[\s,.;:–—-]+$/, "")}…`;
}

/** FNV-1a 32-bit → base36. Deterministic, dependency-free, browser-safe. */
export function stableHash(value) {
  const s = typeof value === "string" ? value : JSON.stringify(value);
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(36);
}

/** The single source of truth every surface is derived from. */
export function canonicalProduct(product = {}, marketer = null, origin = ORIGIN) {
  const base = String(origin || ORIGIN).replace(/\/+$/, "");
  const price = toNumber(product.price, 0);
  const canonical = {
    id: String(product.id || ""),
    title: clean(product.title),
    description: clean(product.description),
    price: price > 0 ? price : null,
    currency: toText(product.currency, "ILS"),
    image: shownImage(product),
    category: clean(product.category),
    brand: clean(product.brand),
    affiliateUrl: isAbsoluteHttpUrl(product.affiliateUrl) ? String(product.affiliateUrl).trim() : "",
    status: String(product.status || ""),
    updatedAt: Number(product.updatedAt || product.createdAt || 0) || null,
    creator: marketer
      ? { id: String(marketer.id), name: clean(marketer.name), slug: clean(marketer.slug || marketer.id) }
      : null,
    origin: base,
  };
  // The attached creative (not part of the fingerprint: media changes do not
  // rebuild the share pack).
  canonical.video = productVideo(product);
  // How the sale happens: a direct checkout on the site, or an affiliate
  // hand-off to an external merchant (which requires a disclosure).
  canonical.saleModel = isDirectMerchantProduct(product, base) ? "direct" : (canonical.affiliateUrl ? "affiliate" : "none");
  // A real stock source (direct checkout only) — never inferred.
  const stockRaw = product.stock ?? (typeof product.inStock === "boolean" ? (product.inStock ? 1 : 0) : null);
  canonical.stock = stockRaw === null || stockRaw === "" || !Number.isFinite(Number(stockRaw)) ? null : Number(stockRaw);
  canonical.fingerprint = stableHash({
    id: canonical.id, title: canonical.title, description: canonical.description, price: canonical.price,
    currency: canonical.currency, image: canonical.image, category: canonical.category,
    affiliateUrl: canonical.affiliateUrl, status: canonical.status, creator: canonical.creator,
  });
  return canonical;
}

export function productPageUrl(c) {
  return `${c.origin}/p/${encodeURIComponent(c.id)}`;
}

export function creatorPageUrl(c) {
  return c.creator?.slug ? `${c.origin}/u/${encodeURIComponent(c.creator.slug)}` : "";
}

/** Tracked outbound link — /r resolves the STORED affiliateUrl by pid and logs a real click. */
export function trackingLink(c, source = "luna") {
  if (!c.affiliateUrl) return "";
  const params = new URLSearchParams({ pid: c.id, src: source });
  if (c.creator?.id) params.set("mid", c.creator.id);
  return `${c.origin}/r?${params.toString()}`;
}

const formatPrice = (c) => (c.price ? `₪${Number.isInteger(c.price) ? c.price : c.price.toFixed(2)}` : "");

/**
 * Product page SEO, built from real fields only. Used by api/og.mjs to render
 * /p/:id and by the engine to audit it — the audit checks what is served.
 */
export function buildProductSeo(c) {
  const url = productPageUrl(c);
  const title = clip(c.title ? `${c.title}${c.creator?.name ? ` · ${c.creator.name}` : ""}` : "LikeLink", 70);
  const facts = [
    c.price ? `מחיר ${formatPrice(c)}` : "",
    c.creator?.name ? `מומלץ על ידי ${c.creator.name}` : "",
  ].filter(Boolean).join(" · ");
  const lead = c.description || c.title;
  const description = clip(facts ? `${clip(lead, 160 - facts.length - 3)} · ${facts}` : lead, 160);
  const jsonLd = c.title
    ? {
      "@context": "https://schema.org",
      "@type": "Product",
      name: c.title,
      // Google Search Console (2026-11-16, merchant listings): "missing field description" is a
      // critical issue, so a product without its own description gets the page's own true summary
      // (its title, the store price and who recommends it), never invented text.
      description: c.description || description,
      ...(c.image ? { image: c.image } : {}),
      url,
      ...(c.category ? { category: c.category } : {}),
      // Only a real brand — the recommending creator is not the brand.
      ...(c.brand ? { brand: { "@type": "Brand", name: c.brand } } : {}),
      ...(c.price ? { offers: agentOffer(c, url) } : {}),
      // The product's video, described as what it is (an animation is never "footage").
      ...(c.video?.uploadDate && (c.video.poster || c.image)
        ? { subjectOf: { "@type": "VideoObject", name: c.title, description: `${c.video.label} · ${c.title}`, thumbnailUrl: c.video.poster || c.image, contentUrl: c.video.url, uploadDate: c.video.uploadDate } }
        : {}),
      // Agent-commerce readiness: facts an agent needs, stated plainly —
      // how the sale happens, the disclosure, who recommends it.
      additionalProperty: [
        { "@type": "PropertyValue", name: "sale_model", value: c.saleModel },
        c.saleModel === "affiliate" ? { "@type": "PropertyValue", name: "affiliate_disclosure", value: AFFILIATE_DISCLOSURE_HE } : null,
        c.creator?.name ? { "@type": "PropertyValue", name: "recommended_by", value: c.creator.name } : null,
      ].filter(Boolean),
    }
    : null;
  return {
    title,
    description,
    canonical: url,
    robots: c.status === "approved" && c.creator ? INDEX_ROBOTS : "noindex,nofollow",
    og: { title, description, image: c.image || `${c.origin}/icons/icon-512.webp`, url, type: "product", ...(c.video ? { video: { url: c.video.url, type: c.video.type, width: 720, height: 1280 } } : {}) },
    jsonLd,
    provenance: { productId: c.id, fingerprint: c.fingerprint },
  };
}

const TWO_LEVEL_SUFFIXES = new Set(["co.il", "org.il", "net.il", "co.uk", "org.uk", "com.au", "co.jp", "com.br", "com.tr", "com.cn"]);

/** The merchant's registrable domain (s.click.aliexpress.com → aliexpress.com). */
export function merchantHost(c) {
  let host = "";
  try { host = c?.affiliateUrl ? new URL(c.affiliateUrl).hostname.toLowerCase().replace(/^www\./, "") : ""; } catch { return ""; }
  const parts = host.split(".").filter(Boolean);
  if (parts.length <= 2) return host;
  const lastTwo = parts.slice(-2).join(".");
  return TWO_LEVEL_SUFFIXES.has(lastTwo) ? parts.slice(-3).join(".") : lastTwo;
}

/**
 * The Offer, truthfully: the seller is the merchant who actually sells it
 * (the external store for affiliate products, LikeLink for direct checkout).
 * Availability is stated only when LikeLink has a real stock source — a
 * merchant's stock is never claimed.
 */
function agentOffer(c, url) {
  const host = merchantHost(c);
  const seller = c.saleModel === "direct"
    ? { "@type": "Organization", name: "LikeLink", url: c.origin }
    : host ? { "@type": "Organization", name: host, url: `https://${host}` } : null;
  const availability = c.saleModel === "direct" && Number.isFinite(c.stock)
    ? (c.stock > 0 ? "https://schema.org/InStock" : "https://schema.org/OutOfStock")
    : null;
  return {
    "@type": "Offer",
    priceCurrency: c.currency,
    price: String(c.price),
    url,
    ...(seller ? { seller } : {}),
    ...(availability ? { availability } : {}),
  };
}

/**
 * Agent-commerce READINESS (preparation for agent-to-agent commerce — not a
 * claim of any protocol integration): does the served JSON-LD carry every
 * fact an agent needs, all of them true?
 */
export function agentCommerceReadiness(c, seo = buildProductSeo(c)) {
  const j = seo?.jsonLd || null;
  const o = j?.offers || null;
  const props = new Set((j?.additionalProperty || []).map((x) => x.name));
  const checks = [
    { id: "name", he: "שם מוצר", ok: Boolean(j?.name) },
    { id: "description", he: "תיאור", ok: Boolean(j?.description) },
    { id: "image", he: "תמונה", ok: Boolean(j?.image) },
    { id: "price", he: "מחיר ומטבע", ok: Boolean(o?.price && o?.priceCurrency) },
    { id: "seller", he: "מוכר", ok: Boolean(o?.seller?.name) },
    { id: "offer_url", he: "כתובת ההצעה", ok: Boolean(o?.url) },
    { id: "sale_model", he: "מודל מכירה", ok: props.has("sale_model") },
    { id: "disclosure", he: "גילוי נאות", ok: c.saleModel !== "affiliate" || props.has("affiliate_disclosure") },
    c.saleModel === "direct"
      ? { id: "availability", he: "זמינות מלאי", ok: Boolean(o?.availability) }
      : null,
  ].filter(Boolean);
  const missing = checks.filter((x) => !x.ok);
  return {
    ready: missing.length === 0,
    passed: checks.length - missing.length,
    total: checks.length,
    missing: missing.map((x) => ({ id: x.id, he: x.he })),
    availability: c.saleModel === "direct" ? (o?.availability ? "stated_from_stock" : "missing") : "not_stated_merchant_stock_unverified",
  };
}

/** Explainable SEO checks over the SEO that /p/:id actually serves. */
export function auditSeo(c, seo, { duplicateTitle = false, inSitemap = false } = {}) {
  const checks = [
    { id: "title", he: "כותרת עמוד", ok: seo.title.length >= 15 && seo.title.length <= 70, evidence: `${seo.title.length} תווים` },
    { id: "description", he: "תיאור העמוד בתוצאות החיפוש", ok: seo.description.length >= 50 && seo.description.length <= 160, evidence: `${seo.description.length} תווים` },
    { id: "canonical", he: "כתובת קנונית", ok: seo.canonical.startsWith(`${c.origin}/p/`), evidence: seo.canonical },
    { id: "indexable", he: "פתוח לאינדוקס", ok: isIndexable(seo.robots), evidence: seo.robots },
    { id: "structured_data", he: "נתונים מובנים (Product)", ok: Boolean(seo.jsonLd && seo.jsonLd.name && seo.jsonLd.image && seo.jsonLd.offers), evidence: seo.jsonLd ? Object.keys(seo.jsonLd).filter((k) => !k.startsWith("@")).join(", ") : "אין" },
    { id: "open_graph", he: "תצוגה בשיתוף (Open Graph)", ok: Boolean(c.image && seo.og.title && seo.og.description), evidence: c.image ? "תמונת מוצר אמיתית" : "אין תמונת מוצר — תמונת ברירת מחדל" },
    { id: "unique_title", he: "כותרת ייחודית", ok: !duplicateTitle, evidence: duplicateTitle ? "כותרת זהה למוצר אחר" : "ייחודית בקטלוג" },
    { id: "sitemap", he: "כלול ב-sitemap", ok: Boolean(inSitemap), evidence: inSitemap ? "/sitemap.xml" : "לא כלול" },
    { id: "internal_link", he: "קישור פנימי מעמוד היוצר", ok: Boolean(c.creator?.slug), evidence: c.creator?.slug ? creatorPageUrl(c) : "אין עמוד יוצר" },
  ];
  return { checks, passed: checks.filter((x) => x.ok).length, total: checks.length };
}

/**
 * Google Merchant evaluation — the SAME rule chain as collectFeedItems()
 * (src/lib/googleFeed.js), reported with the first real blocking reason.
 */
export function merchantStatus(product = {}, marketers = [], origin = ORIGIN) {
  const reasons = [];
  if (product.status !== "approved") reasons.push({ id: "not_approved", he: "המוצר לא אושר לפרסום" });
  if (!isDirectMerchantProduct(product, origin)) {
    reasons.push({
      id: "not_direct_checkout",
      he: "מוצר שותפים — הרכישה מתבצעת באתר חיצוני. Google Merchant מקבל רק מוצרים שנמכרים ישירות באתר",
    });
  }
  const known = (marketers || []).some((m) => m && m.id === product.marketerId);
  if (!product.marketerId || !known) reasons.push({ id: "no_attribution", he: "המוצר לא משויך ליוצר מאומת" });
  if (!toText(product.title)) reasons.push({ id: "no_title", he: "חסרה כותרת" });
  if (!(toNumber(product.price, 0) > 0)) reasons.push({ id: "no_price", he: "חסר מחיר" });
  if (!toText(product.description)) reasons.push({ id: "no_description", he: "חסר תיאור" });
  if (!isAbsoluteHttpUrl(product.image)) reasons.push({ id: "no_image", he: "חסרה תמונה" });
  // Merchant Readiness Score — weights over the real feed requirements only.
  const WEIGHTS = { not_approved: 10, no_attribution: 10, no_title: 10, no_price: 15, no_description: 10, no_image: 15, not_direct_checkout: 30 };
  const lost = reasons.reduce((sum, r) => sum + (WEIGHTS[r.id] || 0), 0);
  return {
    eligible: reasons.length === 0,
    reasons,
    requiresOwner: reasons.some((r) => r.id === "not_direct_checkout"),
    readiness: {
      score: Math.max(0, 100 - lost),
      met: Object.keys(WEIGHTS).filter((k) => !reasons.some((r) => r.id === k)),
      missing: reasons.map((r) => r.id),
      remediation: reasons.map((r) => ({
        not_approved: "לאשר את המוצר בסטודיו",
        no_attribution: "לשייך את המוצר ליוצר מאומת",
        no_title: "להוסיף כותרת למוצר",
        no_price: "להוסיף מחיר",
        no_description: "להוסיף תיאור",
        no_image: "להוסיף תמונת מוצר",
        not_direct_checkout: "להפעיל מכירה ישירה באתר (החלטת בעלים) — אחרת המוצר נשאר מוצר שותפים",
      }[r.id] || r.he)),
    },
  };
}

/** Content drafts from real fields only — every item is labelled a draft. */
export function buildContentDrafts(c) {
  if (!c.title) return null;
  const price = formatPrice(c);
  const creator = c.creator?.name || "";
  const excerpt = clip(c.description, 140);
  return {
    status: "DRAFT",
    he: {
      hook: price ? `${c.title} — ${price}` : c.title,
      story: excerpt || c.title,
      creatorAngle: creator ? `הבחירה של ${creator}: ${c.title}` : "",
      social: [c.title, excerpt, price ? `מחיר: ${price}` : "", "לפרטים ולרכישה בלינק 👇"].filter(Boolean).join("\n"),
      seo: clip(`${c.title}${c.category ? ` · ${c.category}` : ""}${excerpt ? ` — ${excerpt}` : ""}`, 160),
      reelConcept: c.image
        ? `רילס מתמונת המוצר: פתיחה על "${c.title}", ${price ? `מחיר ${price}, ` : ""}סיום עם הלינק. דורש יצירת סרטון אמיתי בסטודיו הווידאו.`
        : "",
    },
    en: {
      hook: price ? `${c.title} — ${price}` : c.title,
      social: [c.title, price ? `Price: ${price}` : "", "Details and purchase at the link 👇"].filter(Boolean).join("\n"),
    },
    provenance: { productId: c.id, fingerprint: c.fingerprint, fields: ["title", "description", "price", "category", "creator"].filter((f) => (f === "creator" ? c.creator : c[f])) },
  };
}

/**
 * Share asset: a ready-to-use message + tracked link + share intents. Share
 * intents (WhatsApp / Telegram share URLs) are user-initiated — nothing is
 * posted on anyone's behalf.
 */
/** Share-pack format — v2 adds the affiliate disclosure (stored packs of an older format are rebuilt). */
export const SHARE_FORMAT = 2;
export const AFFILIATE_DISCLOSURE_HE = "גילוי נאות: קישור שותפים — היוצרת עשויה לקבל עמלה על רכישה, בלי עלות נוספת לך.";
export const AFFILIATE_DISCLOSURE_SHORT = "גילוי נאות: קישור שותפים";

/** The sale model of a raw catalog product (for UI that has no canonical object). */
export function saleModelOf(product = {}, origin = ORIGIN) {
  if (isDirectMerchantProduct(product, origin)) return "direct";
  return isAbsoluteHttpUrl(product.affiliateUrl) ? "affiliate" : "none";
}

export function buildShareAsset(c, drafts = buildContentDrafts(c)) {
  if (!c.title) return null;
  const link = productPageUrl(c);
  const disclosure = c.saleModel === "affiliate" ? `\n${AFFILIATE_DISCLOSURE_SHORT}` : "";
  const text = drafts ? `${drafts.he.social.replace(/\n?לפרטים ולרכישה בלינק 👇$/, "")}\n${link}` : `${c.title}\n${link}`;
  const shared = text + disclosure;
  return {
    text: shared,
    url: link,
    image: c.image || "",
    whatsappUrl: `https://wa.me/?text=${encodeURIComponent(shared)}`,
    telegramUrl: `https://t.me/share/url?url=${encodeURIComponent(link)}&text=${encodeURIComponent(c.title)}`,
    provenance: { productId: c.id, fingerprint: c.fingerprint },
  };
}

/** Publish once → a payload per channel, all from the same canonical object. */
export function buildChannelPayloads(c, share, channels = []) {
  if (!share) return [];
  return (channels || []).map((ch) => {
    let payload;
    if (ch.provider === "web") payload = { url: share.url, title: c.title, image: share.image };
    else if (ch.provider === "telegram") payload = { text: share.text, disable_web_page_preview: false };
    else if (ch.provider === "webhook") payload = { type: "product", id: c.id, title: c.title, url: share.url, image: share.image, price: c.price, currency: c.currency };
    else payload = { text: share.text, url: share.url };
    return { provider: ch.provider, state: ch.state, payload, provenance: { productId: c.id, fingerprint: c.fingerprint } };
  });
}

/**
 * A second share variant (price-first framing) for a first-party A/B test.
 * Each variant has its own tracking source, so /r attributes real clicks.
 */
export function buildShareVariants(c, share) {
  if (!share) return [];
  const link = productPageUrl(c);
  const disclosure = c.saleModel === "affiliate" ? `\n${AFFILIATE_DISCLOSURE_SHORT}` : "";
  const b = [formatPrice(c) ? `${formatPrice(c)} · ${c.title}` : c.title, c.creator?.name ? `המלצה של ${c.creator.name}` : "", link].filter(Boolean).join("\n") + disclosure;
  return [
    { id: "a", he: "גרסה א׳ — הסיפור", text: share.text, trackingLink: trackingLink(c, "luna_share_a") },
    { id: "b", he: "גרסה ב׳ — המחיר קודם", text: b, trackingLink: trackingLink(c, "luna_share_b") },
  ];
}

/**
 * The native commerce route: how a real product reaches a buyer, from real
 * records only. Price/availability at the merchant are never claimed — the
 * catalog price is labelled as such and stock is UNVERIFIED.
 */
export function commerceRoute(c, { clicks = [], sales = [] } = {}) {
  const host = merchantHost(c);
  const outbound = (clicks || []).filter((x) => x && String(x.productId) === c.id && x.type === "outbound_click");
  const bySource = {};
  for (const x of outbound) { const k = String(x.source || "affiliate"); bySource[k] = (bySource[k] || 0) + 1; }
  const own = (sales || []).filter((x) => x && String(x.productId) === c.id);
  const verified = own.filter((x) => x.source === "paypal_checkout" && x.captureId).length;
  return {
    productId: c.id,
    model: c.saleModel,
    merchant: host ? { host } : null,
    creator: c.creator ? { id: c.creator.id, name: c.creator.name, slug: c.creator.slug } : null,
    canonicalPage: productPageUrl(c),
    trackedRoute: trackingLink(c, "luna_route") || null,
    disclosure: c.saleModel === "affiliate" ? { required: true, he: AFFILIATE_DISCLOSURE_HE } : { required: false, he: null },
    price: c.price ? { amount: c.price, currency: c.currency, source: "catalog", verifiedAtMerchant: false } : null,
    availability: { listed: c.status === "approved", merchantStock: "UNVERIFIED" },
    tracking: { outboundClicks: outbound.length, bySource },
    conversion: { verified, selfReported: own.length - verified, evidence: verified ? "PayPal capture" : own.length ? "self-reported, signed" : "none" },
  };
}

/** Real connections between public products (no new pages): same creator, same category, shared collections. */
export function productConnections(c, { products = [], marketers = [], collections = [], limit = 6 } = {}) {
  const pool = (products || []).filter((p) => p && String(p.id) !== c.id && isPublicProduct(p, marketers));
  const sameCreator = c.creator ? pool.filter((p) => String(p.marketerId) === c.creator.id).map((p) => String(p.id)).slice(0, limit) : [];
  const cat = String(c.category || "").toLowerCase();
  const sameCategory = cat ? pool.filter((p) => String(p.category || "").toLowerCase() === cat).map((p) => String(p.id)).slice(0, limit) : [];
  const inCollections = (collections || []).filter((col) => Array.isArray(col?.productIds) && col.productIds.map(String).includes(c.id));
  const viaCollections = [...new Set(inCollections.flatMap((col) => col.productIds.map(String)).filter((id) => id !== c.id))].slice(0, limit);
  return { sameCreator, sameCategory, viaCollections, collections: inCollections.map((col) => String(col.id)) };
}

const HTML_ESC = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (ch) => HTML_ESC[ch]);

/**
 * The crawler-served /p/:id body — the same real content a person sees
 * (title, description, price, creator, disclosure), escaped. No extra
 * crawler-only links (no cloaking).
 */
export function renderProductBody(c) {
  const parts = [
    `<h1 style="font-size:22px;margin:0 0 8px">${esc(c.title)}</h1>`,
    c.price ? `<p style="font-size:20px;font-weight:700;margin:0 0 8px">${esc(formatPrice(c))}</p>` : "",
    c.description ? `<p style="margin:0 0 12px;line-height:1.6">${esc(clip(c.description, 400))}</p>` : "",
    c.creator ? `<p style="margin:0 0 12px">מומלץ על ידי <a href="${esc(creatorPageUrl(c))}">${esc(c.creator.name)}</a></p>` : "",
    c.video ? `<figure style="margin:0 0 12px"><video src="${esc(c.video.url)}"${c.video.poster ? ` poster="${esc(c.video.poster)}"` : ""} controls playsinline muted preload="metadata" style="width:100%;max-width:360px;border-radius:12px"></video><figcaption style="font-size:12px;opacity:.8">${esc(c.video.label)}</figcaption></figure>` : "",
    c.saleModel === "affiliate" ? `<p style="font-size:12px;opacity:.8;margin:0">${esc(AFFILIATE_DISCLOSURE_HE)}</p>` : "",
  ];
  return parts.filter(Boolean).join("");
}

export function isPublicProduct(product, marketers) {
  return isPublicCatalogProduct(product, marketers);
}
