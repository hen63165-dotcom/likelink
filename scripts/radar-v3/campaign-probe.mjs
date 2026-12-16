// 🎪 Probe (look only): what are AliExpress's own standing campaign lists, how big, and how fast do products
// enter them? The campaign study (radar-v3/lib/campaign.js) follows only DATED campaigns, one every few weeks;
// if the standing lists change every day, a product ENTERING a list is a daily event that can be tested against
// pace-matched twins — many more cases, so an answer in weeks instead of months.
//   node scripts/radar-v3/campaign-probe.mjs <out dir> [previous snapshot.json]
// Prints counts and list names only; writes the snapshot (list → item numbers) for the next day's comparison.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { aeCall, aeEnv } from "../../api/_utils/aliexpressAffiliate.mjs";

const [outDir = "probe-out", prevPath] = process.argv.slice(2);
const list = (x) => (Array.isArray(x) ? x : x ? [x] : []);
const env = aeEnv(process.env);
if (!env.ALIEXPRESS_APP_KEY) { console.log("probe: the store's keys are missing"); process.exit(0); }
const call = (method, biz) => aeCall(method, { target_currency: "ILS", target_language: "EN", tracking_id: env.ALIEXPRESS_TRACKING_ID, ...biz }, { env, now: Date.now() });

const r = (await call("aliexpress.affiliate.featuredpromo.get", {}))?.aliexpress_affiliate_featuredpromo_get_response?.resp_result;
const promos = list(r?.result?.promos?.promo);
console.log(`probe: ${promos.length} lists; fields: ${Object.keys(promos[0] || {}).join(", ")}`);
const snap = { at: new Date().toISOString(), lists: {} };
const PAGES = 4;
let asked = 0;
for (const p of promos) {
  const name = String(p?.promo_name || "");
  if (!name) continue;
  const ids = [], vols = [];
  let total = null;
  for (let page = 1; page <= PAGES; page++) {
    asked++;
    try {
      const res = (await call("aliexpress.affiliate.featuredpromo.products.get", { promotion_name: name, page_no: String(page), page_size: "50", country: "IL" }))?.aliexpress_affiliate_featuredpromo_products_get_response?.resp_result;
      total ??= Number(res?.result?.total_record_count) || null;
      const prods = list(res?.result?.products?.product);
      for (const x of prods) { const id = String(x?.product_id || ""); if (/^\d{6,20}$/.test(id)) { ids.push(id); vols.push(Number(x?.lastest_volume) || 0); } }
      if (!prods.length || String(res?.result?.is_finished) === "true") break;
    } catch { break; }
  }
  vols.sort((a, b) => a - b);
  snap.lists[name] = { total, ids, desc: String(p?.promo_desc || "").slice(0, 80), n: Number(p?.product_num) || null };
  console.log(`probe list: ${name.slice(0, 60)} · listed ${total ?? "-"} (product_num ${p?.product_num ?? "-"}) · first ${PAGES} pages ${ids.length} · median orders ${vols.length ? vols[vols.length >> 1] : "-"}`);
}
console.log(`probe: ${asked} list pages asked`);

if (prevPath && existsSync(prevPath)) {
  const prev = JSON.parse(readFileSync(prevPath, "utf8"));
  let entered = 0, left = 0, same = 0, lists = 0;
  for (const [name, now] of Object.entries(snap.lists)) {
    const before = prev.lists?.[name];
    if (!before) continue;
    lists++;
    const a = new Set(before.ids), b = new Set(now.ids);
    for (const id of b) (a.has(id) ? same++ : entered++);
    for (const id of a) if (!b.has(id)) left++;
  }
  console.log(`probe churn since ${prev.at}: ${lists} lists in both · entered ${entered} · left ${left} · stayed ${same}`);
}
mkdirSync(outDir, { recursive: true });
writeFileSync(join(outDir, "snapshot.json"), JSON.stringify(snap));
