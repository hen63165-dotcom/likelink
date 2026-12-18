// One promotion kit for the existing Daily Edit, from the same trusted catalog
// copy and public graph as the site. No I/O, sends, new providers or schedules.
// A ready kit is copy, never a delivery receipt; a sender must recheck its
// expiry, actual product and own authorized channel before sending.
import { styleEdit } from "./styleEdit.js";
import { evidenceDay } from "../growth/dailyTrendEvidence.js";
import { quietNow } from "../growth/quietHours.js";
import { SITE_ORIGIN } from "../siteHosts.js";
import { productPath } from "../acquisition.js";

const networks = ["telegram", "whatsapp", "facebook", "instagram", "pinterest", "google_business", "x", "threads", "tiktok", "youtube"];
const money = n => Number(n).toFixed(2);
const titleOf = s => String(s ?? "").replace(/[\r\n\t\u0000-\u001f]/g," ").trim().slice(0,150);

function endOfWindow(now, day) {
  let lo = Math.floor(now), hi = lo + 26 * 3600_000;
  const open = t => evidenceDay(t) === day && !quietNow(t);
  while (hi - lo > 1) {
    const mid = Math.floor((lo + hi) / 2);
    if (open(mid)) lo = mid; else hi = mid;
  }
  return new Date(hi).toISOString();
}

function linkFor(row, day, network) {
  const u = new URL(productPath(row.id), SITE_ORIGIN);
  u.searchParams.set("utm_source", network);
  u.searchParams.set("utm_medium", "social");
  u.searchParams.set("utm_campaign", "daily_edit_" + day.replace(/-/g,""));
  u.searchParams.set("ref",row.product.marketerId);
  return u.href;
}

export function buildDailyEditShare(doc, products, {now = Date.now()} = {}) {
  const day = evidenceDay(now);
  const raw = doc?.keys?.["marketplace:products"], marketers = doc?.keys?.["marketplace:marketers"];
  const out = (status, extra = {}) => ({
    version: 1, day, generatedAt: day ? new Date(now).toISOString() : null,
    status, delivery: "NOT_SENT", validUntil: null, visible: 0, picks: [], ...extra
  });
  if (!day || !Array.isArray(raw) || !Array.isArray(marketers) || !Array.isArray(products)) return out("EVIDENCE_UNAVAILABLE");
  const owners = marketers.filter(m => m?.slug === "alyostyle" && typeof m.id === "string" && m.id);
  if (owners.length !== 1) return out("OWNER_UNVERIFIED");
  const rows = styleEdit(products,{now,max:12,proofProducts:raw,ownerId:owners[0].id});
  if (!rows.length) return out("NO_VERIFIED_PICKS");
  if (quietNow(now)) return out("QUIET_HOURS",{visible:rows.length});
  const picks = rows.map(row => {
    const title = titleOf(row.title);
    const median = row.reason.proof.medianILS;
    const pct = Math.floor((1 - Number(row.product.price) / median) * 100 + 1e-9);
    // Price is a dated reading, and the comparison is limited to checked listings.
    // No claim of a global hit, scarcity, personal experience or guaranteed quality.
    const he = [
      "#פרסומת · קישור שותפים",
      title,
      `מחיר שנמדד ב־${day}: ₪${money(row.product.price)}`,
      `${pct}% מתחת לחציון של ${row.reason.proof.compared} מודעות שנבדקו (₪${money(median)}).`,
      `${row.reason.proof.orders30d} הזמנות ב־30 יום · קצב עלייה שבועי מחושב +${row.reason.proof.weeklyRisePct.toFixed(1)}% · שביעות רצון 95%+ לפי דיווח החנות.`,
      "לצפייה בתמונות, למחיר העדכני ולפרטים באתר:"
    ];
    const en = [
      "#ad · affiliate link",
      row.label.en + " | " + (/^[\p{L}\p{N}]/u.test(title) && !/[\u0590-\u05ff]/.test(title) ? title : "See item details"),
      `Price read ${day}: ILS ${money(row.product.price)}`,
      `${pct}% below the median of ${row.reason.proof.compared} checked listings (ILS ${money(median)}).`,
      `${row.reason.proof.orders30d} orders in 30 days · estimated weekly growth +${row.reason.proof.weeklyRisePct.toFixed(1)}% · 95%+ store-reported satisfaction.`,
      "See the photos, latest price and details on our site:"
    ];
    return {
      id: row.id, title, images: row.images, priceILS: Number(row.product.price), checkedAt: row.reason.priceCheckedAt,
      medianILS: median, compared: row.reason.proof.compared, orders30d: row.reason.proof.orders30d, weeklyRisePct: row.reason.proof.weeklyRisePct, posts: Object.fromEntries(networks.map(net => {
        const url = linkFor(row,day,net);
        // X needs a compact caption. Keep the disclosure, the dated comparison
        // and the exact link; never shorten by removing the advertising label.
        const xHe = `#פרסומת · קישור שותפים | ${row.label.he} | ₪${money(row.product.price)} ב־${day}, ${pct}% מתחת לחציון שנבדק.
${url}`;
        const xEn = `#ad · affiliate link | ${row.label.en} | ILS ${money(row.product.price)} on ${day}, ${pct}% below checked median.
${url}`;
        return [net,{url,he:net === "x" ? xHe : [...he,url].join("\n"),en:net === "x" ? xEn : [...en,url].join("\n"),status:"PREPARED_NOT_SENT"}];
      }))
    };
  });
  return out("PREPARED",{visible:rows.length, validUntil:endOfWindow(now,day),picks});
}

/** At use time the date and quiet hours still matter, even on a cached page. */
export function usableDailyEditShare(kit, now = Date.now()) {
  if (!kit || !Number.isFinite(now) || !evidenceDay(now) || kit.status !== "PREPARED" || kit.day !== evidenceDay(now) || quietNow(now)) return false;
  const from = Date.parse(kit.generatedAt || ""), until = Date.parse(kit.validUntil || "");
  return Number.isFinite(from) && Number.isFinite(until) && from <= now && now < until && Array.isArray(kit.picks) && kit.picks.length > 0;
}
