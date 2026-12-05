// 🏁 The early race on the runner (radar-v3/lib/race.js): every morning the radar's way, the simple ranking and
// chance each write five listings from the radar's pool; every pick is read the same way that day — the market
// (the store's listings for its own name and Google's US suggestions: the radar's unknown check) and the world
// (Google's search box from the main radar's 13 countries) — and graded later by the store's own 30-day
// orders, read by its item number. Look only: kept in the hunter's own encrypted state; the log prints counts.
import { GAP_CORE } from "../../src/lib/growth/worldGap.js";
import { worldReading, worldVerdict } from "../../radar-v3/lib/world.js";
import { RACE, addSheet, dueIds, raceLines, racePools, raceSheet, raceTables, recordReadings } from "../../radar-v3/lib/race.js";
import { aeCall, aeEnv } from "../../api/_utils/aliexpressAffiliate.mjs";
import { askBox, boxDoor } from "./world.mjs";

const DETAIL = "aliexpress.affiliate.productdetail.get";
const pause = (ms) => new Promise((r) => setTimeout(r, ms));
export const CORE_IDS = Object.freeze(GAP_CORE.map((c) => c.id));

/** 30-day orders by item number, 20 at a time (productdetail.get); a failed batch reads nothing. */
export async function readOrders(ids, { env, fetchImpl }) {
  const e = aeEnv(env);
  const out = {};
  if (!e.ALIEXPRESS_APP_KEY || !e.ALIEXPRESS_APP_SECRET) return out;
  for (let i = 0; i < ids.length; i += 20) {
    try {
      const res = await aeCall(DETAIL, { product_ids: ids.slice(i, i + 20).join(","), target_currency: "ILS", target_language: "EN", country: "IL", tracking_id: e.ALIEXPRESS_TRACKING_ID }, { env: e, fetchImpl, now: Date.now() });
      const r = res?.aliexpress_affiliate_productdetail_get_response?.resp_result;
      if (Number(r?.resp_code) !== 200) continue;
      const raw = r.result?.products?.product;
      for (const x of Array.isArray(raw) ? raw : raw ? [raw] : []) {
        const id = String(x?.product_id || "");
        const v = Number(x?.lastest_volume);
        if (/^\d{6,20}$/.test(id) && x?.lastest_volume !== "" && x?.lastest_volume !== null && Number.isFinite(v)) out[id] = v;
      }
    } catch { /* unread stays unread */ }
  }
  return out;
}

/** The world for a name from the 13 core countries (Google's search box), or null when too few answered. */
export async function readCore(fetchImpl, key, today, { polite = 300 } = {}) {
  const answers = [];
  const ids = [...CORE_IDS];
  const worker = async () => {
    while (ids.length) {
      const id = ids.shift();
      answers.push({ id, yt: false, suggestions: await askBox(fetchImpl, key, { hl: "en", gl: id }) });
      if (polite) await pause(polite);
    }
  };
  await Promise.all([worker(), worker(), worker(), worker()]);
  const w = worldReading({ phrase: key, answers, d: today });
  return w.state === "UNMEASURED" ? null : w;
}

/** The morning's race: readings for the due picks, today's sheet (once a reading day), the record. */
export async function racePass({ mine, state, today, net, env, fetchImpl, log, measure, race = RACE }) {
  let book = mine.race && Array.isArray(mine.race.sheets) ? mine.race : { v: race.v, sheets: [] };
  if (net) {
    const ids = dueIds(book, today, { race });
    if (ids.length) {
      const orders = await readOrders(ids, { env, fetchImpl });
      book = recordReadings(book, orders, today, { race });
      log(`race: picks due today ${ids.length}, read by item number ${Object.keys(orders).length}`);
    }
  }
  let sheet = null;
  if (net && measure && !book.sheets.some((s) => s.d === today)) {
    if (!(await boxDoor(fetchImpl))) log("race: the suggestion host's own rules are closed or unread: no sheet today");
    else {
      const polite = fetchImpl === globalThis.fetch ? 300 : 0;
      const read = async (r) => {
        const m = await measure(r.name, { suggest: true });
        const w = await readCore(fetchImpl, r.key, today, { polite });
        return { market: m?.check ?? null, worldWhy: w ? worldVerdict(w) : "WORLD_UNREAD" };
      };
      sheet = await raceSheet(racePools(state, today, { race }), today, read, { race });
      book = addSheet(book, sheet, { race });
    }
  } else if (!book.sheets.some((s) => s.d === today)) log(`race: no sheet today (${!net ? "network off" : "the store's keys are missing"})`);
  mine.race = book;
  const tables = raceTables(book, today, { race });
  for (const line of raceLines(sheet, tables, { race })) log(line);
  return tables;
}
