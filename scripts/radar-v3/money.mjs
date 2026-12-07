// 💸 The promotion-money study on the hunter's morning (radar-v3/lib/money.js): reads the race's pool by item
// number with the owner's own affiliate keys (orders, the commission the seller chose, the platform's hot rate,
// the category), pairs the items whose seller pays more than its category's usual rate — and those in the
// platform's hot programme — with pace-matched twins, and grades them by the store's own orders after 3 and 7
// days. Look only: the result is the hunter's own encrypted file (money.enc), never public, never a pick.
// Only a morning run writes (MONEY_WRITE=1); any other run reads and logs counts, keeping nothing.
//   node scripts/radar-v3/money.mjs <radar state dir> <out dir>
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { createHash } from "node:crypto";
import { aeCall, aeEnv } from "../../api/_utils/aliexpressAffiliate.mjs";
import { openAny, sealStrong, stateKeys } from "../catalog/radar-state.mjs";
import { richFeatures } from "../../src/lib/growth/radarModels.js";
import { isSeasonal } from "../../src/lib/growth/freshRisers.js";
import { MONEY, addDuel, addSheet, duelText, duelDueIds, duelSheet, dueIds, recordDuel, lastHot, moneyLines, moneySheet, pruneBook, rateOf, recordOutcomes, rememberHot } from "../../radar-v3/lib/money.js";

export const MONEY_FILE = "money.enc";
const list = (x) => (Array.isArray(x) ? x : x ? [x] : []);
const readJson = (p, fallback) => { try { return existsSync(p) ? JSON.parse(readFileSync(p, "utf8")) : fallback; } catch { return fallback; } };
const pause = (ms) => new Promise((r) => setTimeout(r, ms));

/** Orders, rate, hot rate and category by item number, 20 at a time; a failed batch reads nothing. */
export async function readMoney(ids, call) {
  const out = {};
  for (let i = 0; i < ids.length; i += 20) {
    try {
      const res = await call("aliexpress.affiliate.productdetail.get", { product_ids: ids.slice(i, i + 20).join(","), country: "IL" });
      const r = res?.aliexpress_affiliate_productdetail_get_response?.resp_result;
      if (Number(r?.resp_code) !== 200) continue;
      for (const x of list(r.result?.products?.product)) {
        const id = String(x?.product_id || "");
        const v = Number(x?.lastest_volume);
        if (!/^\d{6,20}$/.test(id) || x?.lastest_volume === "" || x?.lastest_volume === null || !Number.isFinite(v)) continue;
        out[id] = {
          o: v, rate: rateOf(x.commission_rate), hot: rateOf(x.hot_product_commission_rate),
          cat: String(x.second_level_category_id || ""), cat1: String(x.first_level_category_id || ""),
        };
      }
    } catch { /* unread stays unread */ }
    await pause(100);
  }
  return out;
}

async function main() {
  const [stateDir = "hunter-in", outDir = "hunter-out"] = process.argv.slice(2);
  const write = process.env.MONEY_WRITE === "1";
  const env = aeEnv(process.env);
  const today = new Date().toISOString().slice(0, 10);
  const keys = stateKeys(process.env);
  const file = join(outDir, MONEY_FILE);
  let book = {};
  if (existsSync(file)) {
    try { book = JSON.parse(openAny(readFileSync(file), keys).files["money.json"] || "{}"); } catch (e) { console.log(`money: the earlier file did not open (${String(e.message).slice(0, 60)}); nothing written`); return; }
  }
  book = pruneBook(book, today);
  if (!env.ALIEXPRESS_APP_KEY || !env.ALIEXPRESS_APP_SECRET) { console.log("money: the store's keys are missing; nothing asked"); for (const l of moneyLines(book, today)) console.log(l); return; }
  const call = (method, biz) => aeCall(method, { target_currency: "ILS", target_language: "EN", tracking_id: env.ALIEXPRESS_TRACKING_ID, ...biz }, { env, now: Date.now() });

  // 1. The pairs that are due today: read by item number.
  const due = [...new Set([...dueIds(book, today), ...duelDueIds(book, today)])].sort();
  if (due.length) {
    const r = await readMoney(due, call);
    const orders = {}, rates = {};
    for (const [id, x] of Object.entries(r)) { orders[id] = x.o; if (Number.isFinite(x.rate)) rates[id] = x.rate; }
    book = recordDuel(recordOutcomes(book, orders, today, { rates }), orders, today);
    console.log(`money: ${due.length} items due, ${Object.keys(r).length} read`);
  }

  // 2. This morning's sheet, once a day: the race's pool read by item number.
  if (!book.sheets?.[today]) {
    const pool = readJson(join(stateDir, "fresh.json"), {});
    const items = readJson(join(stateDir, "items.json"), {});
    const paces = {}, zs = {};
    for (const [id, e] of Object.entries(pool)) {
      if (!e || !/^\d{4}-\d{2}-\d{2}$/.test(String(e.first || "")) || e.first > today || isSeasonal(e.title)) continue;
      const f = richFeatures(items[id], today);
      if (!f || f.o < MONEY.minOrders || !Number.isFinite(f.pace)) continue;
      paces[id] = f.pace;
      if (Number.isFinite(f.z)) zs[id] = f.z;
    }
    const max = Number(process.env.MONEY_READ_MAX) || Infinity; // a push reads a small practice sample only
    // The whole pool is read every morning: "joined" needs each item's hot rate on the morning before.
    const ids = Object.keys(paces).sort().slice(0, max);
    const reads = await readMoney(ids, call);
    const prev = lastHot(book, today);
    const sheet = moneySheet(today, reads, paces, book.seen || {}, { prev });
    book = rememberHot(addSheet(book, sheet), reads, today);
    // 🥊 The money duel's sheet, the same reads (the whole pool, the same morning).
    if (!book.duel?.[today] && Object.keys(reads).length >= MONEY.duel.wide) {
      const ds = duelSheet(reads, paces, { zs, day: today });
      // ⚖️ Sealed before any outcome: the sheet's SHA-256 is printed in this public log; the text stays encrypted
      // in the hunter's state and is revealed with the grades, so anyone can recompute the hash.
      const hash = createHash("sha256").update(duelText(today, ds)).digest("hex");
      book = addDuel(book, today, { ...ds, hash });
      console.log(`money duel sealed ${today}: sha256 ${hash} · sides ${["rank", "money", "noise", "noiseMoney", "random"].filter((k) => Array.isArray(ds[k])).join(", ")} · pool ${ds.pool}`);
    }
    const c = (t) => sheet.counts[t] || { items: 0, twins: 0, pairs: 0 };
    const hot = Object.values(reads).filter((r) => Number.isFinite(r.hot) && r.hot > 0).length;
    const more = Object.values(reads).filter((r) => Number.isFinite(r.hot) && Number.isFinite(r.rate) && r.hot > r.rate).length;
    console.log(`money: sheet ${today}: the pool ${Object.keys(paces).length}, read ${Object.keys(reads).length} of ${ids.length}, a hot rate ${hot}, above the ordinary rate ${more}, read the morning before ${Object.keys(prev).length} · joined: ${c("joined").items} just joined, ${c("joined").twins} outside it on both readings, ${c("joined").pairs} pairs · more: ${c("more").items} pay more, ${c("more").twins} pay none, ${c("more").pairs} pairs`);
  }

  for (const l of moneyLines(book, today)) console.log(l);
  if (!write) { console.log("money: not a morning run, nothing kept"); return; }
  const text = JSON.stringify(book);
  const sealed = sealStrong({ "money.json": text }, keys[0].key);
  if (openAny(sealed, keys).files["money.json"] !== text) throw new Error("money file did not survive its own seal");
  writeFileSync(file, sealed);
  console.log(`money: kept (${Object.keys(book.sheets || {}).length} sheets, encrypted)`);
}

if (import.meta.url === `file://${process.argv[1]}`) main().catch((e) => { console.log(`money: stopped (${String(e.message).slice(0, 80)})`); });
