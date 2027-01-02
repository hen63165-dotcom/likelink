// 🏁 The early race on the runner (radar-v3/lib/race.js): every morning the radar's way, the simple ranking and
// chance each write five listings from the radar's pool; every pick is read the same way that day — the market
// (the store's listings for its own name and Google's US suggestions: the radar's unknown check) and the world
// (Google's search box from the main radar's 13 countries) — and graded later by the store's own 30-day
// orders, read by its item number. Look only: kept in the hunter's own encrypted state; the log prints counts.
import { createHash } from "node:crypto";
import { GAP_CORE } from "../../src/lib/growth/worldGap.js";
import { worldReading, worldVerdict } from "../../radar-v3/lib/world.js";
import { israelLines, israelOf, israelTables } from "../../radar-v3/lib/race.js";
import { RACE, addSheet, doorPool, dueIds, dueOrderSlots, lensRecord, raceLines, racePools, raceSheet, raceSheetText, raceTables, recordReadings, recordWorld, sheetLines, worldDue, worldTables } from "../../radar-v3/lib/race.js";
import { LENS, lensLines, lensWeights, rememberReads } from "../../radar-v3/lib/lenses.js";
import { keyOf } from "../../src/lib/growth/beforeNoise.js";
import { aeCall, aeEnv } from "../../api/_utils/aliexpressAffiliate.mjs";
import { askBox, boxDoor, boxDown, boxRecover } from "./world.mjs";

const DETAIL = "aliexpress.affiliate.productdetail.get";
const pause = (ms) => new Promise((r) => setTimeout(r, ms));
export const CORE_IDS = Object.freeze(GAP_CORE.map((c) => c.id));

// Only accept exact order counts. A missing or disputed value stays due.
function orderCount(value) {
  if (typeof value === "string" && /^\d+$/.test(value.trim())) value = Number(value);
  return Number.isSafeInteger(value) && value >= 0 ? value : null;
}

/** Counts only in the diagnostic output. Split only a single retry batch of confirmed omissions. */
export async function readOrders(ids, { env, fetchImpl, log = () => {}, omissions, retryOf }) {
  const e = aeEnv(env);
  const out = {};
  const requested = [...new Set(ids.map(String))];
  const stats = { invalidId: 0, unavailable: 0, failed: 0, rejected: 0, omitted: 0, invalid: 0, conflict: 0 };
  const valid = requested.filter(id => /^\d{6,20}$/.test(id));
  stats.invalidId = requested.length - valid.length;
  if (!e.ALIEXPRESS_APP_KEY || !e.ALIEXPRESS_APP_SECRET) stats.unavailable = valid.length;
  // At most one additional request, with no provider retries on either half.
  const split = valid.length >= 2 && valid.length <= 20 && valid.every(id => retryOf?.has(id));
  const size = split ? Math.ceil(valid.length / 2) : 20;
  if (split && !stats.unavailable) log("race: split omitted order retry, items " + valid.length);
  for (let i = 0; !stats.unavailable && i < valid.length; i += size) {
    const batch = valid.slice(i, i + size);
    let r;
    try {
      const res = await aeCall(DETAIL, { product_ids: batch.join(","), target_currency: "ILS", target_language: "EN", country: "IL", tracking_id: e.ALIEXPRESS_TRACKING_ID }, { env: e, fetchImpl, now: Date.now(), retries: split ? 0 : 1 });
      r = res?.aliexpress_affiliate_productdetail_get_response?.resp_result;
    } catch {
      stats.failed += batch.length;
      if (split) {
        stats.deferred = valid.length - i - batch.length;
        break;
      }
      continue;
    }
    if (Number(r?.resp_code) !== 200) {
      stats.rejected += batch.length;
      if (split) {
        stats.deferred = valid.length - i - batch.length;
        break;
      }
      continue;
    }
    const raw = r.result?.products?.product;
    const counts = new Map(batch.map(id => [id, new Set()]));
    for (const row of Array.isArray(raw) ? raw : raw ? [raw] : []) {
      const id = row?.product_id;
      if (typeof id !== "string" && !Number.isSafeInteger(id)) continue;
      counts.get(String(id))?.add(orderCount(row?.lastest_volume));
    }
    // An explicit empty list differs from missing data, an error or foreign rows.
    const empty = Array.isArray(raw) && raw.length === 0;
    const productive = [...counts.values()].some(v => v.size === 1 && !v.has(null));
    if (empty) log("race: explicit empty order list, requested " + batch.length);
    for (const [id, values] of counts) {
      if (!values.size) {
        stats.omitted++;
        // A malformed or absent product list is not evidence of a selective omission.
        if (empty || productive) omissions?.add(id);
      } else if (values.has(null)) stats.invalid++;
      else if (values.size > 1) stats.conflict++;
      else out[id] = values.values().next().value;
    }
  }
  if (Object.keys(out).length < requested.length) log("race: unread orders " + JSON.stringify(stats));
  return out;
}

/**
 * The world for a name from the 13 core countries — Google's search box and, from v2 (5.12), Google's shopping
 * box (a store or a buying word beside the name anywhere, or shoppers completing it in three countries, is the
 * world selling it: hunter world.js SHOP) — or null when too few countries answered the search box.
 */
export async function readCore(fetchImpl, key, today, { polite = 300, shop = true } = {}) {
  const answers = [];
  const jobs = [...CORE_IDS.map((id) => ({ id, sh: false })), ...(shop ? CORE_IDS.map((id) => ({ id, sh: true })) : [])];
  const worker = async () => {
    while (jobs.length) {
      const j = jobs.shift();
      const suggestions = await askBox(fetchImpl, key, { hl: "en", gl: j.id, shop: j.sh });
      answers.push(j.sh ? { id: j.id, sh: true, suggestions } : { id: j.id, yt: false, suggestions });
      if (polite) await pause(polite);
    }
  };
  await Promise.all([worker(), worker(), worker(), worker()]);
  const w = worldReading({ phrase: key, answers, d: today });
  return w.state === "UNMEASURED" ? null : w;
}

/** 🇮🇱 Google's search box and shopping box asked from Israel with the name (race.js israelOf), or null. */
export async function readIsrael(fetchImpl, key, today) {
  const web = await askBox(fetchImpl, key, { hl: "he", gl: "il" });
  const shop = await askBox(fetchImpl, key, { hl: "he", gl: "il", shop: true });
  return israelOf(key, web, shop, today);
}

/**
 * ⏰ The readings that are due today, before anything else asks the same sources (13.12): the store's orders
 * by item number, then the world's grade of the early picks. A reading made is kept and never asked again
 * (dueIds / worldDue leave it out), so a second call the same morning asks only what is still missing.
 * The suggestion host failing several times in a row stops the loop after one bounded wait: the rest stay
 * unread for the day's next run, inside their slack; unread is never quiet.
 */
export async function dueReadings(book, { today, env, fetchImpl, omissions, retryOf, log = () => {}, race = RACE, polite = 300, boxOpen = () => boxDoor(fetchImpl), recover = boxRecover } = {}) {
  const ids = dueIds(book, today, { race });
  if (ids.length) {
    const orders = await readOrders(ids, { env, fetchImpl, log, omissions, retryOf });
    book = recordReadings(book, orders, today, { race });
    log(`race: picks due today ${ids.length}, read by item number ${Object.keys(orders).length}`);
  }
  if (omissions) log("race: initial order coverage " + JSON.stringify({day:today, due:ids.length,
    pending:dueIds(book,today,{race}).length, eligibleForSplit:omissions.size}));
  if (retryOf) {
    const remaining = new Set(), expiring = new Set();
    const slots = Object.fromEntries(race.horizons.map(h => [h, { pending: 0, lastDay: 0 }]));
    for (const { id, h, deadline } of dueOrderSlots(book, today, { race })) {
      remaining.add(id);
      slots[h].pending++;
      if (deadline === today) {
        expiring.add(id);
        slots[h].lastDay++;
      }
    }
    log("race: order coverage " + JSON.stringify({ day: today, retryDue: ids.length,
      recovered: ids.length - remaining.size, pending: remaining.size, lastDay: expiring.size, slots }));
  }
  // 🌍 The world's grade: every early pick due today, read again from the same 13 countries.
  const due = worldDue(book, today, { race });
  if (due.length && (await boxOpen())) {
    const readings = {};
    let stopped = false;
    for (const x of due) {
      if (boxDown() && !(await recover(fetchImpl, { log })).ok) { stopped = true; break; }
      const w = await readCore(fetchImpl, x.key, today, { polite, shop: false });
      if (w) readings[x.key] = { searched: w.searched, measured: w.measured, state: w.state, il: await readIsrael(fetchImpl, x.key, today) };
    }
    book = recordWorld(book, readings, today, { race });
    log(`race: early names due for the world's grade today ${due.length}, read from the 13 countries ${Object.keys(readings).length}${stopped ? " · WORLD_UNMEASURED for the rest: SUGGESTIONS_UNAVAILABLE (the day's next run reads them, inside their slack)" : ""}`);
  } else if (due.length) log(`race: early names due for the world's grade today ${due.length}: the suggestion host's own rules are closed or unread, read again tomorrow within their slack`);
  return book;
}

/** The same, on the hunter's own state, before the morning's discovery passes. */
export async function raceDuePass({ mine, today, net, env, fetchImpl, log, omissions, race = RACE }) {
  if (!net || !mine.race || !Array.isArray(mine.race.sheets)) return;
  mine.race = await dueReadings(mine.race, { omissions, today, env, fetchImpl, log, race, polite: fetchImpl === globalThis.fetch ? 300 : 0 });
}

/** Why a name's market stayed unread: the store's listings or the suggestion host (unknownCheck keeps `similar`). */
export const unreadSource = (check) => (!check ? "STORE_UNAVAILABLE" : check.reason !== "NOT_CHECKED" ? null : Number.isFinite(check.similar) ? "SUGGESTIONS_UNAVAILABLE" : "STORE_UNAVAILABLE");

/**
 * The morning's race: readings for the due picks (the store's orders by item number; the world's search box
 * for the early ones), today's sheet (once a reading day), the record. `doorNames`: [{ name, door, seen }]
 * from the hunter's own doors outside the marketplace (makers' shops, the press, YouTube's box).
 */
export async function racePass({ mine, state, today, retryOf, net, env, fetchImpl, log, measure, doorNames = null, race = RACE, practice = false, seal = false, stamp = null }) {
  let book = mine.race && Array.isArray(mine.race.sheets) ? mine.race : { v: race.v, sheets: [] };
  const polite = fetchImpl === globalThis.fetch ? 300 : 0;
  let door = null;
  const boxOpen = async () => (door ??= await boxDoor(fetchImpl));
  if (net) book = await dueReadings(book, { retryOf, today, env, fetchImpl, log, race, polite, boxOpen });
  let sheet = null;
  // A practice sheet (a working branch, HUNTER_RACE_PRACTICE=1): when today's sheet is already written, the whole
  // morning's reading is made again on the real pool and only its counts are logged; it is kept nowhere.
  const has = book.sheets.some((s) => s.d === today);
  if (net && measure && (!has || practice)) {
    if (!(await boxOpen())) log("race: the suggestion host's own rules are closed or unread: no sheet today (SOURCE_NOT_PERMITTED or unread)");
    else if (boxDown() && !(await boxRecover(fetchImpl, { log })).ok) log("race: no sheet written this run: SUGGESTIONS_UNAVAILABLE (the suggestion host answers nothing; the store was not asked for the sheet); the day's next run writes it");
    else {
      // The market first; the world's 13 countries only for a name the market reads open (v2).
      const unreadWhy = {};
      const read = async (r) => {
        const m = await measure(r.name, { suggest: true });
        const src = unreadSource(m?.check);
        if (src) unreadWhy[src] = (unreadWhy[src] || 0) + 1;
        if (m?.check?.unknown !== true) return { market: m?.check ?? null, worldWhy: m?.check && m.check.reason !== "NOT_CHECKED" ? "MARKET_CLOSED" : "WORLD_UNREAD" };
        const w = await readCore(fetchImpl, r.key, today, { polite });
        const worldWhy = w ? worldVerdict(w) : "WORLD_UNREAD";
        // 🇮🇱 An early name is also read in Israel on its sheet day (race.js israelOf).
        const il = worldWhy === null ? await readIsrael(fetchImpl, r.key, today) : null;
        return { market: m.check, worldWhy, searched: Number.isFinite(w?.searched) ? w.searched : null, ...(il ? { il } : {}) };
      };
      const deadline = Date.now() + race.budgetMs;
      // The ranking gated early reads on its own clock, started at its first name, so the other sides read what they read before.
      let gatedEnd = null;
      const stopGated = () => { gatedEnd ??= Date.now() + race.gatedBudgetMs; return Date.now() > gatedEnd; };
      let councilEnd = null;
      const stopCouncil = () => { councilEnd ??= Date.now() + race.councilBudgetMs; return Date.now() > councilEnd; };
      let creatorsEnd = null;
      const stopCreators = () => { creatorsEnd ??= Date.now() + race.creatorsBudgetMs; return Date.now() > creatorsEnd; };
      // 🔭 The lenses' weights from their graded record so far (1 until each has enough grades).
      const weights = lensWeights(lensRecord(book, today, { race }));
      const doorKeys = (Array.isArray(doorNames) ? doorNames : []).map((x) => keyOf(String(x?.name || ""))).filter(Boolean);
      const pools = racePools(state, today, { race, weights, doorKeys, memory: book.memory || {} });
      if (Array.isArray(doorNames)) pools.doors = doorPool(doorNames, today, { race });
      // 🧠 Every name any side reads this morning is remembered with its market (the council skips the saturated
      // ones on the next mornings); a practice sheet remembers nothing.
      const reads = {};
      const readKept = async (r) => { const g = await read(r); if (r.key && g?.market) reads[r.key] = g.market; return g; };
      const made = await raceSheet(pools, today, readKept, { race, stop: () => Date.now() > deadline, stopGated, stopCouncil, stopCreators });
      // 🔏 The sheet's fingerprint, printed before any outcome; sent to the Bitcoin calendars when the hunter seals.
      const sha = createHash("sha256").update(raceSheetText(made)).digest("hex");
      // A morning with no usable market reading for any name (the store or the suggestion host) is a failed reading, never a quiet one: no sheet is
      // written, and the day's next run writes it (9.12's sheet was sealed with every pick's market unread).
      const unreadAll = made.picks.length > 0 && made.picks.every((p) => p.market === "NOT_CHECKED");
      if (!has && unreadAll) log(`race: no usable market reading for any of the ${made.picks.length} names read this morning: no sheet written; the day's next run writes it · why, by source: ${Object.entries(unreadWhy).map(([k, v]) => `${k} ${v}`).join(", ") || "INSUFFICIENT_DATA"} · names read per side: ${Object.entries(made.picks.reduce((t, p) => ({ ...t, [p.side]: (t[p.side] || 0) + 1 }), {})).map(([k, v]) => `${k} ${v}`).join(", ")}`);
      else if (!has) {
        made.sha = sha;
        if (seal && typeof stamp === "function") {
          let proofs = [];
          try { proofs = await stamp(sha); } catch { proofs = []; }
          made.ots = proofs;
        }
        const ilRead = made.picks.filter((p) => p.early === true && p.il);
        log(`race israel ${today}: early picks ${made.picks.filter((p) => p.early === true).length}, read in Israel ${ilRead.length}, already searched or shopped there ${ilRead.filter((p) => p.il.has).length}`);
        log(`race sealed ${today}: sha256 ${sha} · ${made.picks.length} picks · ${seal ? `bitcoin calendars answered ${(made.ots || []).length}` : "fingerprint only (the hunter is look only)"}`);
        sheet = made;
        book = addSheet(book, sheet, { race });
        book = { ...book, memory: rememberReads(book.memory, reads, today) };
        const mem = Object.values(book.memory);
        log(`race memory: ${mem.length} names read in ${LENS.memDays} days, ${mem.filter((v) => v.reason !== "UNKNOWN").length} of them saturated or buzzing (the council skips those)`);
      } else {
        for (const line of sheetLines(made, { race })) log(`practice, kept nowhere: ${line}`);
        { const e = made.picks.filter((p) => p.early === true), r = e.filter((p) => p.il); log(`practice, kept nowhere: israel: early ${e.length}, read in Israel ${r.length}, already searched or shopped there ${r.filter((p) => p.il.has).length} (web ${r.filter((p) => p.il.web).length}, shopping ${r.filter((p) => p.il.shop).length})`); }
        log(`practice, kept nowhere: this sheet would be sha256 ${sha} (today's kept sheet: ${book.sheets.find((x) => x.d === today)?.sha || "made before fingerprints"})`);
        const would = rememberReads(book.memory, reads, today);
        log(`practice, kept nowhere: race memory would hold ${Object.keys(would).length} names, ${Object.values(would).filter((v) => v.reason !== "UNKNOWN").length} saturated or buzzing`);
        // The next morning's council, looked at today: this morning's readings as if they were yesterday's memory,
        // the council's side alone read again (its own clock). Counts only, kept nowhere.
        const yesterday = new Date(Date.parse(`${today}T00:00:00Z`) - 86_400_000).toISOString().slice(0, 10);
        const asIfYesterday = rememberReads(book.memory, reads, yesterday);
        const next = racePools(state, today, { race, weights, doorKeys, memory: asIfYesterday });
        let nextEnd = null;
        const nextSheet = await raceSheet({ ...next, rank: [], chance: [], radar: [], doors: undefined, gated: undefined, creators: undefined }, today, read, { race, stop: () => false, stopCouncil: () => { nextEnd ??= Date.now() + race.councilBudgetMs; return Date.now() > nextEnd; } });
        const fresh = nextSheet.picks.filter((p) => p.side === "council");
        log(`practice, kept nowhere: with this morning's readings as memory the council skips ${next.councilSkipped} names, reads ${nextSheet.triedCouncil} others, ${nextSheet.councilEarly ?? 0} early, kept ${fresh.length} · why ${Object.entries(nextSheet.readCouncil || {}).map(([k, v]) => `${k} ${v}`).join(", ") || "-"}`);
      }
    }
  } else if (!has) log(`race: no sheet today (${!net ? "network off" : "the store's keys are missing"})`);
  mine.race = book;
  const tables = raceTables(book, today, { race });
  const world = worldTables(book, today, { race });
  for (const line of raceLines(sheet, tables, { race, world })) log(line);
  for (const line of israelLines(israelTables(book, today, { race }))) log(line);
  const rec = lensRecord(book, today, { race });
  for (const line of lensLines(rec, lensWeights(rec))) log(line);
  return { ...tables, world };
}
