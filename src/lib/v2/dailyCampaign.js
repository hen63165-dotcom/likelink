// Product-specific attribution for the daily verified catalog. The values fit
// the existing landingAttribution and storeWritePolicy fields, no new events.
import { SITE_ORIGIN } from "../siteHosts.js";
import { productPath } from "../acquisition.js";

export const DAILY_NETWORKS = Object.freeze(["telegram","whatsapp","facebook","instagram","pinterest","google_business","x","threads","tiktok","youtube"]);
const ASSET = /^[a-zA-Z0-9_-]{1,58}$/;
function dateCode(day) {
  if (typeof day !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(day)) return null;
  const d = new Date(day + "T00:00:00Z");
  return Number.isFinite(d.getTime()) && d.toISOString().slice(0,10) === day ? day.replace(/-/g,"") : null;
}
export function dailyCampaignLink(id, owner, day, network) {
  const code = dateCode(day);
  if (!code || typeof id !== "string" || !/^[a-zA-Z0-9_-]+$/.test(id) || !owner ||
      !(network === "daily_catalog" || DAILY_NETWORKS.includes(network))) throw new TypeError("invalid daily campaign link");
  const catalog = network === "daily_catalog";
  const u = new URL(productPath(id),SITE_ORIGIN);
  u.searchParams.set("utm_source",network);
  u.searchParams.set("utm_medium",catalog ? "referral" : "social");
  u.searchParams.set("utm_campaign",(catalog ? "daily_catalog_" : "daily_edit_")+code);
  // The existing click policy limits cnt to 60. Never truncate a product ID.
  if (ASSET.test(id)) u.searchParams.set("utm_content","p_"+id);
  u.searchParams.set("ref",owner);
  return u.href;
}

// URL tags are attribution hints supplied by visitors, never proof of delivery
// or of a sale. Reject inconsistent network/medium/date combinations.
export function readDailyCampaign(e) {
  if (!e || typeof e.camp !== "string") return null;
  const m = /^(daily_edit|daily_catalog)_(\d{4})(\d{2})(\d{2})$/.exec(e.camp);
  if (!m) return null;
  const day = [m[2],m[3],m[4]].join("-");
  const catalog = m[1] === "daily_catalog";
  if (!dateCode(day) || (catalog ? e.src !== "daily_catalog" || e.med !== "referral" : !DAILY_NETWORKS.includes(e.src) || e.med !== "social")) return null;
  const content = typeof e.cnt === "string" && e.cnt.startsWith("p_") ? e.cnt.slice(2) : null;
  return { network:e.src, day, asset:content && ASSET.test(content) ? content : null };
}
