// 🔦 What is the hot list really? (24.12: the exposure study's first practice sheet held 0 listings with 10+ orders.)
// For each way of asking hotproduct.query: the order counts it returns, and the same listings' orders by item number.
// Read only, counts only, under a minute.   node scripts/radar-v3/hotlist-probe.mjs <radar state dir>
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { aeCall, aeEnv } from "../../api/_utils/aliexpressAffiliate.mjs";
const list = (x) => (Array.isArray(x) ? x : x ? [x] : []);
const env = aeEnv(process.env);
let items = {}; try { items = JSON.parse(readFileSync(join(process.argv[2] || "hunter-in", "items.json"), "utf8")); } catch { /* counts only */ }
const base = { target_currency: "ILS", target_language: "EN", ship_to_country: "IL", tracking_id: env.ALIEXPRESS_TRACKING_ID };
const ask = async (m, p) => { try { const r = await aeCall(m, { ...base, ...p }, { env, now: Date.now() }); const k = Object.keys(r || {}).find((x) => /_response$/.test(x)); const y = r?.[k]?.resp_result; return Number(y?.resp_code) === 200 ? list(y.result?.products?.product) : null; } catch { return null; } };
const q = (xs) => { const s = xs.filter(Number.isFinite).sort((a, b) => a - b); return s.length ? `min ${s[0]} median ${s[s.length >> 1]} max ${s.at(-1)}, 10+ ${s.filter((x) => x >= 10).length}` : "none numeric"; };
const WAYS = { "no sort (the study's)": {}, "most orders first": { sort: "LAST_VOLUME_DESC" }, "jewellery, no sort": { category_ids: "1509" }, "jewellery, most orders": { category_ids: "1509", sort: "LAST_VOLUME_DESC" }, "home, no sort": { category_ids: "15" } };
for (const [n, p] of Object.entries(WAYS)) {
  const rows = [];
  for (const page_no of [1, 2]) rows.push(...(await ask("aliexpress.affiliate.hotproduct.query", { ...p, page_no, page_size: 50 }) || []));
  const ids = [...new Set(rows.map((x) => String(x.product_id)))];
  const det = []; for (let i = 0; i < Math.min(ids.length, 60); i += 20) det.push(...(await ask("aliexpress.affiliate.productdetail.get", { product_ids: ids.slice(i, i + 20).join(","), country: "IL" }) || []));
  console.log(`hotlist · ${n}: listings ${ids.length} · its own order counts: ${q(rows.map((x) => (x.lastest_volume === "" || x.lastest_volume == null ? NaN : Number(x.lastest_volume))))} · by item number (${det.length} read): ${q(det.map((x) => Number(x.lastest_volume)))} · the radar measures ${ids.filter((i) => items[i]).length}`);
}
