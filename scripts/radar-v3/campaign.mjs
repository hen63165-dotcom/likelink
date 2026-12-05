// 🎪 The campaign study on the hunter's morning (radar-v3/lib/campaign.js): reads AliExpress's own dated campaigns
// (the owner's affiliate keys, the official API), follows the products of the ones starting within a week, reads
// their 30-day orders once a morning, and grades them against pace-matched twins from the radar's own readings.
// Look only: the result is the hunter's own encrypted file (campaign.enc), never public, never a pick.
// Only a morning run writes (CAMPAIGN_WRITE=1); any other run reads and logs counts, keeping nothing.
//   node scripts/radar-v3/campaign.mjs <radar state dir> <out dir>
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { aeCall, aeEnv } from "../../api/_utils/aliexpressAffiliate.mjs";
import { openAny, sealStrong, stateKeys } from "../catalog/radar-state.mjs";
import { CAMPAIGN, addReadings, campaignLines, campaignOf, pruneStudy, upcoming } from "../../radar-v3/lib/campaign.js";

export const CAMPAIGN_FILE = "campaign.enc";
const list = (x) => (Array.isArray(x) ? x : x ? [x] : []);
const readJson = (p, fallback) => { try { return existsSync(p) ? JSON.parse(readFileSync(p, "utf8")) : fallback; } catch { return fallback; } };

async function readOrders(ids, call) {
  const out = {};
  for (let i = 0; i < ids.length; i += 20) {
    try {
      const res = await call("aliexpress.affiliate.productdetail.get", { product_ids: ids.slice(i, i + 20).join(","), country: "IL" });
      const r = res?.aliexpress_affiliate_productdetail_get_response?.resp_result;
      if (Number(r?.resp_code) !== 200) continue;
      for (const x of list(r.result?.products?.product)) {
        const id = String(x?.product_id || "");
        const v = Number(x?.lastest_volume);
        if (/^\d{6,20}$/.test(id) && x?.lastest_volume !== "" && x?.lastest_volume !== null && Number.isFinite(v)) out[id] = v;
      }
    } catch { /* unread stays unread */ }
  }
  return out;
}

async function main() {
  const [stateDir = "hunter-in", outDir = "hunter-out"] = process.argv.slice(2);
  const write = process.env.CAMPAIGN_WRITE === "1";
  const env = aeEnv(process.env);
  const today = new Date().toISOString().slice(0, 10);
  const items = readJson(join(stateDir, "items.json"), {});
  const keys = stateKeys(process.env);
  let study = {};
  const file = join(outDir, CAMPAIGN_FILE);
  if (existsSync(file)) {
    try { study = JSON.parse(openAny(readFileSync(file), keys).files["campaign.json"] || "{}"); } catch (e) { console.log(`campaign: the earlier file did not open (${String(e.message).slice(0, 60)}); nothing written`); return; }
  }
  study = pruneStudy(study, today);
  if (!env.ALIEXPRESS_APP_KEY || !env.ALIEXPRESS_APP_SECRET) { console.log("campaign: the store's keys are missing; nothing asked"); for (const l of campaignLines(study, items, today)) console.log(l); return; }
  const call = (method, biz) => aeCall(method, { target_currency: "ILS", target_language: "EN", tracking_id: env.ALIEXPRESS_TRACKING_ID, ...biz }, { env, now: Date.now() });

  // 1. New campaigns starting within a week: their first pages of products.
  let names = [];
  try {
    const r = (await call("aliexpress.affiliate.featuredpromo.get", {}))?.aliexpress_affiliate_featuredpromo_get_response?.resp_result;
    names = list(r?.result?.promos?.promo).map((p) => String(p?.promo_name || "")).filter(Boolean);
  } catch (e) { console.log(`campaign: campaigns not read (${String(e.message).slice(0, 60)})`); }
  const fresh = upcoming(names, today).filter((c) => !study[c.name]);
  console.log(`campaign: ${names.length} campaigns listed, ${upcoming(names, today).length} dated and starting within ${CAMPAIGN.ahead} days, ${fresh.length} new to follow`);
  for (const c of fresh) {
    const orders = {};
    for (let page = 1; page <= CAMPAIGN.pages; page++) {
      try {
        const r = (await call("aliexpress.affiliate.featuredpromo.products.get", { promotion_name: c.name, page_no: String(page), page_size: String(CAMPAIGN.pageSize), country: "IL" }))?.aliexpress_affiliate_featuredpromo_products_get_response?.resp_result;
        const prods = list(r?.result?.products?.product);
        for (const x of prods) {
          const id = String(x?.product_id || "");
          const v = Number(x?.lastest_volume);
          if (/^\d{6,20}$/.test(id) && x?.lastest_volume !== "" && Number.isFinite(v)) orders[id] = v;
        }
        if (!prods.length || String(r?.result?.is_finished) === "true") break;
      } catch { break; }
    }
    // Every reading, the first included, is the same call by item number, so the days compare like with like.
    const byId = await readOrders(Object.keys(orders), call);
    study = addReadings(study, c, today, byId);
    console.log(`campaign: following ${c.name.slice(0, 48)} (${c.start}…${c.end}): ${Object.keys(orders).length} products listed, ${Object.keys(byId).length} read by item number`);
  }

  // 2. Every followed campaign read once this morning, by item number, until its last due day.
  for (const [name, entry] of Object.entries(study)) {
    if (entry.reads?.[today]) continue;
    const c = campaignOf(name, today);
    const lastDue = new Date(Date.parse(`${entry.start}T00:00:00Z`) + (Math.max(...CAMPAIGN.lines.map((l) => l.h)) + 1 + CAMPAIGN.slack) * 86_400_000).toISOString().slice(0, 10);
    if (!c || today > lastDue) continue;
    const orders = await readOrders(entry.ids, call);
    study = addReadings(study, c, today, orders);
    console.log(`campaign: ${name.slice(0, 48)} read this morning: ${Object.keys(orders).length} of ${entry.ids.length}`);
  }

  for (const l of campaignLines(study, items, today)) console.log(l);
  if (!write) { console.log("campaign: not a morning run, nothing kept"); return; }
  const text = JSON.stringify(study);
  const sealed = sealStrong({ "campaign.json": text }, keys[0].key);
  if (openAny(sealed, keys).files["campaign.json"] !== text) throw new Error("campaign file did not survive its own seal");
  writeFileSync(file, sealed);
  console.log(`campaign: kept (${Object.keys(study).length} campaigns, encrypted)`);
}

if (import.meta.url === `file://${process.argv[1]}`) main().catch((e) => { console.log(`campaign: stopped (${String(e.message).slice(0, 80)})`); });
