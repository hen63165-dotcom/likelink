// An automatically rebuilt, read-only catalog for all qualifying categories.
// The public graph and the committed evidence copy are the only input.
// This module does not query providers, change the shelf or send messages.
import { styleEditReport, dailyCatalogGroups } from "./styleEdit.js";
import { evidenceDay } from "../growth/dailyTrendEvidence.js";
import { productPath } from "../acquisition.js";
import { SITE_ORIGIN } from "../siteHosts.js";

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
  return out(report.status, {examined:report.examined,verified:report.rows.length,rejected:report.rejected,
    groups:dailyCatalogGroups(report.rows),
    items: report.rows.map(r=>{
      const proof=r.reason.proof;
      const url=new URL(productPath(r.id),SITE_ORIGIN);
      url.searchParams.set("utm_source","daily_catalog");
      url.searchParams.set("utm_medium","referral");
      url.searchParams.set("utm_campaign","daily_catalog_"+day.replace(/-/g,""));
      url.searchParams.set("ref",r.product.marketerId);
      return {id:r.id,title:r.title,group:r.group,label:r.label,images:r.images,url:url.href,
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
