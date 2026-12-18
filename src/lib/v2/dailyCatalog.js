// An automatically rebuilt, read-only catalog for all qualifying categories.
// The public graph and the committed evidence copy are the only input.
// This module does not query providers, change the shelf or send messages.
import { styleEditReport, dailyCatalogGroups } from "./styleEdit.js";
import { evidenceDay } from "../growth/dailyTrendEvidence.js";
import { dailyCampaignLink } from "./dailyCampaign.js";

// The existing gates in styleEditReport run in a fixed order: the commercial ones first (an approved owner item, a
// unique id, identity and showcase, its own unshared affiliate link, the store's API price in ILS read within 7 days),
// then the day's demand receipt. A product rejected only at the receipt has passed every commercial check; it is
// counted here apart and labelled, never shown or posted as verified, and its demand stays NOT_ESTABLISHED.
export const COMMERCIAL_GATES = Object.freeze(["NOT_APPROVED_OWNER_ITEM", "AMBIGUOUS_ID", "IDENTITY_OR_SHOWCASE", "INVALID_AFFILIATE_LINK", "SHARED_AFFILIATE_LINK", "PRICE_MISSING_STALE_OR_CURRENCY"]);
export function commercialChecks(report) {
  if (!Number.isInteger(report?.examined)) return null;
  const failed = COMMERCIAL_GATES.reduce((s, k) => s + (report.rejected?.[k] || 0), 0);
  return { passed: report.examined - failed, failed, priceWindowDays: 7, demand: "NOT_ESTABLISHED", note: "identity, own affiliate link and a store ILS price within 7 days; not a demand claim" };
}

export function buildDailyCatalog(doc, products, {now = Date.now()} = {}) {
  const day = evidenceDay(now);
  const raw = doc?.keys?.["marketplace:products"];
  const marketers = doc?.keys?.["marketplace:marketers"];
  const out = (status, extra = {}) => ({
    version: 1, day, generatedAt: day ? new Date(now).toISOString() : null,
    status, scope: "daily_shelf_checked_listings", delivery: "NOT_SENT",
    approvedInCopy: Array.isArray(raw) ? raw.filter(p=>p?.status==="approved").length : null,
    approvedWithTodayReceiptField: Array.isArray(raw) && day ? raw.filter(p=>p?.status==="approved" && p.dailyTrendEvidence?.day===day).length : null,
    examined: null, verified: 0, rejected: {}, groups: [], items: [], ...extra
  });
  if (!day || !Array.isArray(raw) || !Array.isArray(marketers) || !Array.isArray(products)) return out("EVIDENCE_UNAVAILABLE");
  const owners = marketers.filter(m=>m?.slug==="alyostyle" && typeof m.id==="string" && m.id);
  if (owners.length!==1) return out("OWNER_UNVERIFIED");
  const report = styleEditReport(products,{now,proofProducts:raw,ownerId:owners[0].id});
  return out(report.status, {examined:report.examined,verified:report.rows.length,rejected:report.rejected,commercialChecks:commercialChecks(report),
    groups:dailyCatalogGroups(report.rows),
    items: report.rows.map(r=>{
      const proof=r.reason.proof;
      const url=dailyCampaignLink(r.id,r.product.marketerId,day,"daily_catalog");
      return {id:r.id,title:r.title,group:r.group,label:r.label,images:r.images,url,
        priceILS:Number(r.product.price),checkedAt:r.reason.priceCheckedAt,
        compared:proof.compared,medianILS:proof.medianILS,
        orders30d:proof.orders30d,weeklyRisePct:proof.weeklyRisePct,
        priceBelowMedianPct:Math.floor((1-Number(r.product.price)/proof.medianILS)*100+1e-9),
        satisfactionFloor:proof.satisfactionFloor,source:proof.source};
    })});
}

// A cache from yesterday (or one with a clock in the future) is never current.
export function currentDailyCatalog(catalog, now = Date.now()) {
  return Boolean(catalog?.status==="VERIFIED" && evidenceDay(now) && catalog.day===evidenceDay(now) &&
    Number.isFinite(Date.parse(catalog.generatedAt)) && Date.parse(catalog.generatedAt)<=now &&
    Array.isArray(catalog.items) && catalog.items.length>0 && catalog.verified===catalog.items.length);
}
