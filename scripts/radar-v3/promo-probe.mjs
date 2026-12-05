// 🎪 A probe of a door the radar never read: AliExpress's own featured promotions (the owner, 5.12 night: "find a
// way to get ahead even of Meta, something that knows long before"). Before a seller pays for an ad, the platform
// itself decides which products to push in its campaigns (12.12 is a week away). Its official affiliate API names
// those campaigns (aliexpress.affiliate.featuredpromo.get) and their products (featuredpromo.products.get), with the
// owner's own affiliate keys, the same door as every store call. This probe only learns what the door returns:
// the campaigns and their sizes, the answer's field names (is a campaign's start ahead of today?), how small or
// big their products are, and how many of them the radar already measures day by day. Read only, nothing kept;
// the log prints campaign names, counts and field names — never a product's name or number.
//   node scripts/radar-v3/promo-probe.mjs [radar state dir]
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { aeCall, aeEnv } from "../../api/_utils/aliexpressAffiliate.mjs";

const readJson = (p, fallback) => { try { return JSON.parse(readFileSync(p, "utf8")); } catch { return fallback; } };
const list = (x) => (Array.isArray(x) ? x : x ? [x] : []);
const median = (xs) => { const s = xs.filter(Number.isFinite).sort((a, b) => a - b); return s.length ? s[Math.floor(s.length / 2)] : null; };
const DAYMS = 86_400_000;
const day = (t) => new Date(t).toISOString().slice(0, 10);
const stamp = (t) => new Date(t).toISOString().slice(0, 19).replace("T", " ");

function paceOf(series, today) {
  const s = list(series).filter((r) => Array.isArray(r) && Number.isFinite(r[1])).sort((a, b) => (a[0] < b[0] ? -1 : 1));
  const last = s.at(-1);
  if (!last || last[0] < day(Date.parse(today) - 3 * DAYMS)) return null;
  const back = s.filter((r) => r[0] <= day(Date.parse(last[0]) - 3 * DAYMS)).pop();
  if (!back || back[1] < 10) return null;
  const days = (Date.parse(last[0]) - Date.parse(back[0])) / DAYMS;
  return days > 0 ? (last[1] / back[1] - 1) * (7 / days) : null;
}

async function main() {
  const env = aeEnv(process.env);
  if (!env.ALIEXPRESS_APP_KEY || !env.ALIEXPRESS_APP_SECRET) { console.log("promo: the store's keys are missing; nothing asked"); return; }
  const dir = process.argv[2] || "hunter-in";
  const items = readJson(join(dir, "items.json"), {});
  const today = new Date().toISOString().slice(0, 10);
  const call = (method, biz) => aeCall(method, { target_currency: "ILS", target_language: "EN", tracking_id: env.ALIEXPRESS_TRACKING_ID, ...biz }, { env, now: Date.now() });

  let promos = [];
  try {
    const res = await call("aliexpress.affiliate.featuredpromo.get", {});
    const r = res?.aliexpress_affiliate_featuredpromo_get_response?.resp_result;
    console.log(`promo: campaigns answer code ${r?.resp_code ?? "-"} (${String(r?.resp_msg || "").slice(0, 40)})`);
    promos = list(r?.result?.promos?.promo);
    if (promos[0]) console.log(`promo: a campaign's fields: ${Object.keys(promos[0]).join(", ")}`);
  } catch (e) { console.log(`promo: campaigns not read (${String(e.message).slice(0, 60)})`); }
  console.log(`promo: ${promos.length} campaigns`);
  for (const p of promos.slice(0, 40)) console.log(`promo:   ${String(p?.promo_name || "-").slice(0, 60)} · products ${p?.product_num ?? "-"}`);

  // Pool-wide pace for comparison: every measured item with ≥ 10 orders three days back.
  const poolPaces = Object.values(items).map((s) => paceOf(s, today)).filter(Number.isFinite);
  console.log(`promo: the radar measures ${Object.keys(items).length} items, ${poolPaces.length} with a fresh 3-day pace (median weekly pace ${median(poolPaces) === null ? "-" : `${Math.round(median(poolPaces) * 1000) / 10}%`})`);

  const seen = new Set();
  for (const p of promos.slice(0, 12)) {
    const name = String(p?.promo_name || "");
    if (!name) continue;
    for (const [label, extra] of [["now", {}], ["starting in the next 14 days", { promotion_start_time: stamp(Date.now() + 1 * DAYMS), promotion_end_time: stamp(Date.now() + 30 * DAYMS) }]]) {
      try {
        const res = await call("aliexpress.affiliate.featuredpromo.products.get", { promotion_name: name, page_no: "1", page_size: "50", country: "IL", ...extra });
        const r = res?.aliexpress_affiliate_featuredpromo_products_get_response?.resp_result;
        const result = r?.result || {};
        const prods = list(result?.products?.product);
        if (label === "now" && prods[0]) console.log(`promo: ${name.slice(0, 40)} · a product's fields: ${Object.keys(prods[0]).join(", ")}`);
        if (label === "now") console.log(`promo: ${name.slice(0, 40)} · the answer's own fields: ${Object.keys(result).filter((k) => k !== "products").join(", ") || "-"}`);
        const vols = prods.map((x) => Number(x?.lastest_volume)).filter(Number.isFinite);
        const ids = prods.map((x) => String(x?.product_id || "")).filter((x) => /^\d{6,20}$/.test(x));
        const known = ids.filter((id) => items[id]);
        const paces = known.map((id) => paceOf(items[id], today)).filter(Number.isFinite);
        for (const id of ids) seen.add(id);
        console.log(`promo: ${name.slice(0, 40)} [${label}] code ${r?.resp_code ?? "-"} · ${prods.length} products on the first page (total ${result.total_record_count ?? result.current_record_count ?? "-"}) · orders in 30 days median ${median(vols) ?? "-"}, under 300: ${vols.filter((v) => v < 300).length}, under 30: ${vols.filter((v) => v < 30).length} · the radar measures ${known.length} of them, median weekly pace ${paces.length ? `${Math.round(median(paces) * 1000) / 10}%` : "-"} (${paces.length} with a fresh pace)`);
      } catch (e) { console.log(`promo: ${name.slice(0, 40)} [${label}] not read (${String(e.message).slice(0, 60)})`); }
    }
  }
  console.log(`promo: ${seen.size} different products seen across the campaigns read · a probe, nothing kept`);
}

main().catch((e) => { console.log(`promo: stopped (${String(e.message).slice(0, 80)})`); });
