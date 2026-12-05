// 💸 A probe of the seller's own promotion money (the owner, 5.12 night: "find, from everything I wrote, the way
// ahead of everyone"; her text: whoever puts money into promotion decides what scales, so be before that money
// shows up as sales). On AliExpress a seller pays the affiliates who promote a product a commission it chooses
// per product (the category's usual rate, or more to be promoted harder); creators, coupon and cashback sites
// follow that money before the orders come. The owner's own affiliate API returns that rate for every item
// (aliexpress.affiliate.productdetail.get: commission_rate, and hot_product_commission_rate for a product in the
// platform's hot programme). The radar reads it every morning and keeps only "pays commission: yes/no".
// This probe learns only whether the door holds a signal at all: is the rate the same for every product of a
// category (no seller's choice to read), or do some sellers pay more, and how many. Read only, nothing kept;
// the log prints counts, rates and field names — never a product's name or number.
//   node scripts/radar-v3/money-probe.mjs [radar state dir]
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { aeCall, aeEnv } from "../../api/_utils/aliexpressAffiliate.mjs";
import { richFeatures } from "../../src/lib/growth/radarModels.js";
import { isSeasonal } from "../../src/lib/growth/freshRisers.js";

const readJson = (p, fallback) => { try { return JSON.parse(readFileSync(p, "utf8")); } catch { return fallback; } };
const list = (x) => (Array.isArray(x) ? x : x ? [x] : []);
const pct = (v) => { const n = parseFloat(String(v ?? "").replace("%", "")); return Number.isFinite(n) ? n : null; };
const median = (xs) => { const s = xs.filter(Number.isFinite).sort((a, b) => a - b); return s.length ? s[Math.floor(s.length / 2)] : null; };
const r1 = (x) => (x === null ? "-" : Math.round(x * 10) / 10);
const pause = (ms) => new Promise((r) => setTimeout(r, ms));

async function main() {
  const env = aeEnv(process.env);
  if (!env.ALIEXPRESS_APP_KEY || !env.ALIEXPRESS_APP_SECRET) { console.log("money: the store's keys are missing; nothing asked"); return; }
  const dir = process.argv[2] || "hunter-in";
  const pool = readJson(join(dir, "fresh.json"), {});
  const items = readJson(join(dir, "items.json"), {});
  const today = new Date().toISOString().slice(0, 10);
  // The race's own pool: this year's listings the radar measures, 10+ orders in 30 days and a pace.
  const rows = [];
  for (const [id, e] of Object.entries(pool)) {
    if (!e || isSeasonal(e.title)) continue;
    const f = richFeatures(items[id], today);
    if (!f || f.o < 10 || !Number.isFinite(f.pace)) continue;
    rows.push({ id, o: f.o, pace: f.pace });
  }
  console.log(`money: the race's pool ${rows.length} listings (of ${Object.keys(pool).length} in the radar's pool)`);
  const ids = rows.map((r) => r.id).sort();
  const read = new Map();
  let fields = null, calls = 0, refused = 0;
  for (let i = 0; i < ids.length; i += 20) {
    calls++;
    try {
      const res = await aeCall("aliexpress.affiliate.productdetail.get", { product_ids: ids.slice(i, i + 20).join(","), target_currency: "ILS", target_language: "EN", country: "IL", tracking_id: env.ALIEXPRESS_TRACKING_ID }, { env, now: Date.now() });
      const r = res?.aliexpress_affiliate_productdetail_get_response?.resp_result;
      if (Number(r?.resp_code) !== 200) { refused++; continue; }
      for (const x of list(r.result?.products?.product)) {
        if (!fields) fields = Object.keys(x).sort();
        const id = String(x?.product_id || "");
        if (!/^\d{6,20}$/.test(id)) continue;
        read.set(id, {
          rate: pct(x.commission_rate), hot: pct(x.hot_product_commission_rate), market: pct(x.relevant_market_commission_rate),
          cat: String(x.second_level_category_id || x.first_level_category_id || ""), cat1: String(x.first_level_category_id || ""),
        });
      }
    } catch { refused++; }
    await pause(120);
  }
  console.log(`money: ${calls} calls, ${refused} refused or failed, ${read.size} items read`);
  console.log(`money: a product's fields: ${fields ? fields.join(", ") : "-"}`);
  const vals = [...read.values()];
  const hist = (key) => {
    const h = new Map();
    for (const v of vals) { const k = v[key] === null ? "none" : String(Math.round(v[key] * 2) / 2); h.set(k, (h.get(k) || 0) + 1); }
    return [...h.entries()].sort((a, b) => b[1] - a[1]).slice(0, 16).map(([k, n]) => `${k}%:${n}`).join(" ");
  };
  console.log(`money: commission_rate: ${hist("rate")}`);
  console.log(`money: hot_product_commission_rate: ${hist("hot")}`);
  console.log(`money: relevant_market_commission_rate: ${hist("market")}`);

  // Is the rate a seller's choice? Within each category, the usual (most common) rate and who pays more.
  const byCat = new Map();
  for (const [id, v] of read) { if (!v.cat || v.rate === null) continue; if (!byCat.has(v.cat)) byCat.set(v.cat, []); byCat.get(v.cat).push({ id, ...v }); }
  let cats = 0, varied = 0, above = 0, at = 0, below = 0, inCats = 0;
  const aboveRows = [], atRows = [];
  const paceOf = new Map(rows.map((r) => [r.id, r]));
  for (const [, xs] of byCat) {
    if (xs.length < 10) continue;
    cats++; inCats += xs.length;
    const c = new Map(); for (const x of xs) c.set(x.rate, (c.get(x.rate) || 0) + 1);
    if (c.size > 1) varied++;
    const mode = [...c.entries()].sort((a, b) => b[1] - a[1] || a[0] - b[0])[0][0];
    for (const x of xs) {
      if (x.rate > mode) { above++; aboveRows.push(paceOf.get(x.id)); }
      else if (x.rate === mode) { at++; atRows.push(paceOf.get(x.id)); }
      else below++;
    }
  }
  console.log(`money: categories with 10+ read items ${cats} (${inCats} items) · with more than one rate ${varied} · items above their category's usual rate ${above}, at it ${at}, below it ${below}`);
  const desc = (xs) => `median orders ${median(xs.map((r) => r?.o))} · median weekly pace ${(() => { const m = median(xs.map((r) => r?.pace)); return m === null ? "-" : `${r1((Math.exp(m * 7) - 1) * 100)}%`; })()}`;
  console.log(`money: above the usual rate: ${desc(aboveRows)} · at it: ${desc(atRows)} (a description of today, never a result)`);
  const hotN = vals.filter((v) => v.hot !== null && v.hot > 0).length;
  console.log(`money: in the platform's hot programme (a hot rate) ${hotN} of ${vals.length} · a probe, nothing kept`);
}

main().catch((e) => { console.log(`money: stopped (${String(e.message).slice(0, 80)})`); });
