// 🏢 The commercial surface of the data API (the owner, 14.12: "/product, /history, /forecast, /demand,
// /competition, /opportunities, /evidence, /alerts, /accuracy, /changes — one key to the whole commercial
// intelligence, each line only when the evidence exists"). Pure: every view is built from a record the server
// already holds (the product memory's passport, the radar's board as a visitor sees it, a check's measurement).
//
// Its rules, written before the first answer:
//   - nothing is invented. A part the system cannot answer yet is sent as status NOT_AVAILABLE with the reason and
//     what would make it available — never as zero, never as an empty success;
//   - every value says what it is (VERIFIED_FACT / OBSERVED_SIGNAL / INFERENCE / FORECAST) and when it was measured;
//   - the same code the site uses: no second conclusion for a key holder;
//   - accuracy shows every statement with its numbers, the ones that did not meet their bar included.
import { auditKit } from "../radar/auditKit.js";
import { GAP_COUNTRIES } from "../growth/worldGap.js";

import { markupPrice, planPrice } from "../merchant/merchantUnit.js";

export const COMMERCIAL = Object.freeze({
  version: "commercial-1",
  // Read from the product memory or the board only: no store reading, so they have their own daily allowance and
  // are answered during the radar's morning reading too.
  memory: Object.freeze(["product", "history", "demand", "changes", "profit", "lifecycle", "opportunities", "gap", "accuracy", "alerts", "forecast", "feedback"]),
  // Measured at the store at the moment of the call: the same allowance as a check.
  store: Object.freeze(["competition", "evidence"]),
  memoryPerDay: 1000,
});

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const NA = (why, when) => ({ status: "NOT_AVAILABLE", why, available_when: when });
const base = (endpoint, item) => ({ ok: true, endpoint, method: COMMERCIAL.version, ...(item ? { item: String(item) } : {}) });

/** /product — who this is. One listing by its store item number; the same product at another seller is not joined yet. */
export function productView(passport) {
  const p = passport || {};
  return {
    ...base("product", p.item),
    status: p.status === "IN_MEMORY" ? "AVAILABLE" : "NOT_IN_MEMORY",
    identity: p.identity || { by: "store_item_number", certainty: "EXACT_LISTING", merged: false },
    first_read_by_radar: p.first_read_by_radar || null,
    last_read_by_radar: p.last_read_by_radar || null,
    days_read: p.days_read ?? null,
    // Product DNA exists as its own engine and is held back by its quality gate until labelled pairs prove it.
    same_product_at_other_sellers: NA("The cross-seller identity (Product DNA) has not passed its quality gate: its precision is unmeasured until pairs are labelled by a person.", "after the gate passes (precision's 95% lower bound at 99% on a blind part)"),
    variants_and_versions: NA("Variants and improved versions are told apart by the same identity engine, which is behind its gate.", "after the identity gate passes"),
    countries: NA("The memory holds readings shipped to Israel from one marketplace.", "when a second market's readings are recorded"),
    limitations: p.limitations || [],
    memory: p.memory || null,
  };
}

/** /demand — the demand state and its change, from the memory (the store's own 30-day order count, as a state). */
export function demandView(passport) {
  const p = passport || {};
  const d = p.demand || null;
  return {
    ...base("demand", p.item),
    status: p.status === "IN_MEMORY" && d ? "AVAILABLE" : p.status === "IN_MEMORY" ? "NOT_MEASURED" : "NOT_IN_MEMORY",
    demand: d ? { state: d.state_at_last_reading, measured_on: d.last_day, readings: d.readings, change: d.change_between_first_and_last_reading || null, kind: d.kind, value_status: d.status } : null,
    acceleration: p.acceleration || NA(p.series ? "Fewer than 4 order readings over 6 days for this listing." : "The serving copy for this listing carries no day-by-day series yet.", p.series ? "when the listing has 4 order readings over 6 days" : "after the memory's next morning run"),
    versus_similar_products: NA("Needs the cross-seller identity, which is behind its gate.", "after the identity gate passes"),
    limitations: ["demand is the store's own 30-day order count for this listing, reported as a state and a change; it is not a count of unique buyers", "a day without a reading is unread, never zero", ...(p.limitations || []).slice(0, 2)],
    memory: p.memory || null,
  };
}

/** /changes — what changed since a day the caller names, from the memory's aggregates. */
export function changesView(passport, since) {
  const p = passport || {};
  if (!DAY.test(String(since || ""))) return { ok: false, error: "since_required" };
  if (p.status !== "IN_MEMORY") return { ...base("changes", p.item), status: "NOT_IN_MEMORY", since, changes: [], limitations: p.limitations || [] };
  const changes = [];
  const readSince = Boolean(p.last_read_by_radar && p.last_read_by_radar > since);
  const firstSince = Boolean(p.first_read_by_radar && p.first_read_by_radar > since);
  if (firstSince) changes.push({ id: "first_read", at: p.first_read_by_radar, kind: "VERIFIED_FACT", text: "The radar read this listing for the first time after that day." });
  const pr = p.price_ils;
  if (readSince && pr && Number.isFinite(pr.last) && Number.isFinite(pr.usual) && pr.usual > 0) {
    const pct = Math.round(((pr.last - pr.usual) / pr.usual) * 1000) / 10;
    changes.push({ id: "price_vs_usual", at: pr.last_day, kind: "VERIFIED_FACT", last: pr.last, usual: pr.usual, pct, text: pct === 0 ? "The last recorded price equals the usual recorded price." : `The last recorded price is ${Math.abs(pct)}% ${pct < 0 ? "under" : "over"} the usual recorded price.` });
  }
  const ch = p.demand?.change_between_first_and_last_reading;
  if (readSince && ch && Number.isFinite(ch.pct)) changes.push({ id: "demand_change", from: ch.from, to: ch.to, kind: "VERIFIED_FACT", pct: ch.pct, text: `The store's 30-day order count changed by ${ch.pct}% between the first and the last reading.` });
  return {
    ...base("changes", p.item),
    status: readSince ? "AVAILABLE" : "NO_READING_SINCE",
    since, read_since: readSince, last_read_by_radar: p.last_read_by_radar || null,
    changes,
    resolution: p.series ? "daily" : "aggregate",
    day_by_day: p.series ? dayByDay(p.series, since) : NA("The serving copy for this listing carries no day-by-day series yet.", "after the memory's next morning run"),
    limitations: ["NO_READING_SINCE means the radar has not read the listing after that day: it is not a statement that nothing changed", ...(p.limitations || []).slice(0, 3)],
    memory: p.memory || null,
  };
}

/** The days read after `since`, each with what changed against the reading before it (pure). */
function dayByDay(series, since) {
  const out = [];
  let lastP = null, lastS = null;
  for (const pt of series) {
    if (pt.day > since) {
      const row = { day: pt.day };
      if (pt.price_ils !== null && lastP !== null && pt.price_ils !== lastP) row.price = { from: lastP, to: pt.price_ils, pct: Math.round(((pt.price_ils - lastP) / lastP) * 1000) / 10 };
      if (pt.demand_state !== null && lastS !== null && pt.demand_state !== lastS) row.demand_state = { from: lastS, to: pt.demand_state };
      if (pt.demand_change_pct !== null && pt.demand_change_pct !== 0) row.demand_change_pct = pt.demand_change_pct;
      out.push({ ...row, changed: Object.keys(row).length > 1 });
    }
    if (pt.price_ils !== null) lastP = pt.price_ils;
    if (pt.demand_state !== null) lastS = pt.demand_state;
  }
  return { status: "AVAILABLE", days_read: out.length, days_changed: out.filter((d) => d.changed).length, days: out, kind: "VERIFIED_FACT", note: "A day missing from the list was not read; it is not a day without change." };
}

/** /competition — how many search results the name returns, against the radar's line (a check's measurement). */
export function competitionView(answer) {
  if (!answer || answer.ok !== true) return answer;
  const listings = answer.measured?.listings ?? null;
  return {
    ...base("competition"),
    input: answer.input,
    status: listings === null ? "NOT_MEASURED" : "AVAILABLE",
    search_results: listings === null ? null : { value: listings, from: "aliexpress", line: 2000, over_line: listings > 2000, kind: "OBSERVED_SIGNAL" },
    label: answer.market,
    search_signs: answer.measured?.buzz ?? null,
    seller_count: NA("Search results are listings; one seller can hold several. Sellers are not counted.", "when listings are joined by the identity engine"),
    price_erosion: NA("Needs the same product's prices across sellers.", "after the identity gate passes"),
    measuredAt: answer.measuredAt, remembered: answer.remembered,
    limitations: answer.limitations, usage: answer.usage,
  };
}

/** /evidence — every measurement behind the item's answer, with its source and time (the answer card's own rows). */
export function evidenceView(answer) {
  if (!answer || answer.ok !== true || answer.status !== "ANSWERED") return answer;
  return {
    ...base("evidence", answer.item),
    status: answer.support?.state === "FULL" ? "AVAILABLE" : answer.support?.state || "PARTIAL",
    support: answer.support,
    rows: answer.proofs,
    coverage: answer.evidence_coverage,
    stage: answer.stage,
    measuredAt: answer.measuredAt, limitations: answer.limitations, usage: answer.usage,
  };
}

/** /opportunities — the kinds that passed every one of the radar's checks this morning, as a visitor may see them. */
export function opportunitiesView(board, { locked = false, plans = "" } = {}) {
  if (!board) return { ...base("opportunities"), ...NA("The radar's board could not be read.", "on the next successful reading") };
  const gate = board.callGate || null;
  const tally = gate ? { day: gate.d, rising: gate.rising, passed_every_check: gate.called } : null;
  if (locked || !Array.isArray(board.concepts)) {
    return { ...base("opportunities"), status: "COUNTS_ONLY", board_day: board.d || null, tally, kinds: null, why: "The kinds that passed are for the radar's subscribers; the counts and the graded record are open.", plans, limitations: ["passing every check is a measurement of this morning, never a promise of a hit"] };
  }
  const kinds = board.concepts.filter((c) => c && c.gateWhy === "ok").map((c) => ({ id: c.id, name: c.he || c.en || c.id, stage: c.stage || null, kind: "INFERENCE" }));
  return {
    ...base("opportunities"), status: kinds.length ? "AVAILABLE" : "QUIET_MORNING", board_day: board.d || null, tally, kinds,
    note: kinds.length ? "Kinds whose demand is rising while the world, Israel and the market were read quiet this morning." : "No kind passed every check this morning. A quiet morning is said as quiet; nothing is filled in.",
    limitations: ["a kind is a kind of product on the radar's watch, not a single listing", "passing every check is a measurement of this morning, never a promise of a hit"],
  };
}

/** /gap — "already searched abroad, still quiet at home": the kinds the world's search boxes complete and one
 *  country's do not yet, from this morning's reading. A measurement of search suggestions, never sales, never a
 *  forecast. Israel is read in Hebrew by two sources (the radar's Israel reading); every other country is quiet
 *  only when all the countries answered that morning and it is absent from those that search the kind. */
export const GAP_VIEW = Object.freeze({ abroadMin: 3, recordMin: 20, countries: GAP_COUNTRIES.map((c) => c.id) });
export function gapCountry(raw) {
  const id = String(raw || "il").trim().toLowerCase();
  return GAP_VIEW.countries.includes(id) ? id : null;
}
export function gapView(board, { country = "il", locked = false, plans = "" } = {}) {
  const home = gapCountry(country);
  if (!home) return { ...base("gap"), status: "UNKNOWN_COUNTRY", countries: GAP_VIEW.countries };
  if (!board) return { ...base("gap"), ...NA("The radar's board could not be read.", "on the next successful reading") };
  const total = GAP_VIEW.countries.length;
  const limitations = [
    "a kind is a kind of product on the radar's watch, not a single listing",
    "the source is what Google's and YouTube's public search boxes complete in each country: interest, never sales and never a search volume",
    "quiet at home this morning is a measurement; it is never a promise of arrival",
  ];
  if (!Array.isArray(board.concepts)) return { ...base("gap"), country: home, ...NA("This morning's board carries no kinds.", "on the next successful reading") };
  const rows = [];
  let measured = 0, arrived = 0;
  for (const c of board.concepts) {
    const w = c?.worldGap;
    if (!w) continue;
    const where = (w.where || []).filter((id) => id !== home);
    if (where.length < GAP_VIEW.abroadMin) continue;
    let state = "UNMEASURED";
    if (home === "il") {
      const g = c.gap?.state;
      state = g === "GAP" || g === "QUIET" ? "QUIET" : g === "ARRIVING" ? "FIRST_SIGNS" : g === "ARRIVED" ? "SEARCHED" : "UNMEASURED";
      if (c.gap?.arrivedOn) arrived++;
    } else if ((w.where || []).includes(home)) state = "SEARCHED";
    else if (w.measured >= total) state = "QUIET";
    if (state === "UNMEASURED") continue;
    measured++;
    if (state === "QUIET" || state === "FIRST_SIGNS") rows.push({ id: c.id, name: c.he || c.en || c.id, name_en: c.en || null, home: state, searched_in_countries: where.length, countries_answered: w.measured, confidence: home === "il" ? c.gap?.confidence || null : w.confidence || null, read_on: w.d || null, kind: "OBSERVED_SIGNAL" });
  }
  rows.sort((a, b) => (a.home === b.home ? b.searched_in_countries - a.searched_in_countries : a.home === "QUIET" ? -1 : 1));
  const tally = { kinds_searched_abroad_and_read_at_home: measured, quiet_at_home: rows.filter((r) => r.home === "QUIET").length, first_signs_at_home: rows.filter((r) => r.home === "FIRST_SIGNS").length };
  const record = home === "il"
    ? { arrivals_observed_on_this_board: arrived, share_that_arrived: NA(`A share is given from ${GAP_VIEW.recordMin} observed arrivals; an arrival is a day the Hebrew reading turned from quiet to searched.`, `after ${GAP_VIEW.recordMin} observed arrivals`) }
    : NA("Arrivals per country are counted only for Israel so far.", "when a country's own arrivals are recorded");
  const out = { ...base("gap"), country: home, board_day: board.d || (typeof board.at === "string" ? board.at.slice(0, 10) : null), tally, record, limitations };
  if (locked) return { ...out, status: "COUNTS_ONLY", kinds: null, why: "The kinds are for the radar's subscribers while the radar is locked; the counts are open.", plans };
  return { ...out, status: rows.length ? "AVAILABLE" : "NONE_THIS_MORNING", kinds: rows.slice(0, 60) };
}

/** /accuracy — every statement of the radar with its numbers and its bar, the ones that did not meet it included. */
export function accuracyView(board, { now = Date.now() } = {}) {
  if (!board) return { ...base("accuracy"), ...NA("The radar's board could not be read.", "on the next successful reading") };
  const kit = auditKit(board, { generatedAt: new Date(now).toISOString() });
  return {
    ...base("accuracy"), status: kit.claims.length ? "AVAILABLE" : "NO_GRADED_RECORD",
    board_at: kit.boardAt, summary: kit.summary, bars: kit.bars,
    statements: kit.claims.map((c) => ({ id: c.id, status: c.status, horizon_days: c.h ?? null, statement: c.statement?.en || null, numbers: c.data || null, test: c.test || null, bar: c.bar || null })),
    read_as: { PROVEN: "met the bar written in advance", NOT_MET: "graded and below its bar", IN_TEST: "sealed and still being graded; no result is claimed", RAW: "a raw count shown as it is" },
    by_category: byCategoryView(board),
    by_country: NA("Every graded call is from one marketplace shipped to one country.", "when a second market's calls are graded"),
    time_advantage: NA("The lead time against an outside clock is registered as an experiment (EXP-003) and has no result yet.", "after its sealed reading day"),
    verify: kit.verify?.run || null,
    limitations: ["every bar was written before its result was read", "IN_TEST and NOT_MET are shown beside PROVEN; nothing is left out"],
  };
}

/** The new-product calls' record per shop category, raw. A rate is said only from 20 graded calls; under it the counts stand alone. */
export function byCategoryView(board, { min = 20 } = {}) {
  const rows = (Array.isArray(board?.fresh?.byCategory) ? board.fresh.byCategory : []).filter((c) => c && c.calls > 0);
  if (!rows.length) return NA("The board carries no per-category record (it is kept for the radar's new-product calls, and shown once calls exist).", "when the board carries graded new-product calls by category");
  return {
    status: rows.some((c) => c.graded > 0) ? "AVAILABLE" : "NO_GRADED_RECORD", book: "new products", rate_from_graded: min,
    categories: rows.map((c) => ({ category: c.category, calls: c.calls, graded: c.graded, hits: c.hits, hit_rate_pct: c.graded >= min ? Math.round((c.hits / c.graded) * 1000) / 10 : null })),
    note: `Counts as they are. A hit rate is printed only from ${min} graded calls in a category; a smaller sample proves nothing.`,
  };
}

/** /forecast — where the sealed forecasts are, and what a key may read of them today. */
export function forecastView({ plans = "" } = {}) {
  return {
    ...base("forecast"), status: "PAID_ONLY_NOT_ON_THIS_KEY",
    sealed_forecasts: { delivered_to: "the radar's paying subscribers, in their account", plans, on_api_key: NA("Delivering sealed forecasts through this key needs the key joined to a paid account; that join is not built.", "after the owner sets its terms and price") },
    public_record: "/api/v1/accuracy",
    limitations: ["a forecast is sealed before its outcome and graded in public, misses included", "no forecast is sent here in place of the sealed ones"],
  };
}

/** /alerts — the key's own webhook as it stands (GET), and how to set one. */
export function alertsView({ site = "", hook = null, ready = true } = {}) {
  return {
    ...base("alerts"),
    status: !ready ? "NOT_AVAILABLE" : hook ? "ACTIVE" : "NOT_SET",
    ...(ready ? {} : { why: "The server has no signing secret configured, so a delivery could not be signed.", available_when: "when the server's signing secret is set" }),
    webhook: hook ? { host: hook.host, items: hook.items, set_at: hook.at, paused: Boolean(hook.paused), failures_in_a_row: hook.fails || 0, last_delivery: hook.last || null, delivered: hook.delivered || 0 } : null,
    how: {
      set: { method: "POST", address: "/api/v1/alerts", body: { url: "https://your-server.example/hook", items: ["<item number>"] }, answer: "the signing secret, shown once" },
      remove: { method: "DELETE", address: "/api/v1/alerts" },
      delivery: `One POST per listing after the memory's morning run read it again: { event: "listing_read", item, changes }. Header X-LikeLink-Signature: sha256=<HMAC-SHA256 of the body with your secret>. Up to ${HOOKS.items} listings a key.`,
      when: "Once a day, right after the product memory's new copy is switched in. It is a daily alert, not a live one.",
      failure: `A delivery that fails is tried again at the next morning's run; after ${HOOKS.maxFails} failures in a row the webhook is paused until it is set again.`,
    },
    also: [{ way: "poll", address: "/api/v1/changes?item=<item>&since=<YYYY-MM-DD>", what: "what changed for one listing since a day" }, { way: "on the site", address: `${site}/watch`, what: "a phone alert when a followed product's price is really under its usual recorded price" }],
    limitations: ["an alert says the radar read the listing again and what differs; it is not advice", "only listings the radar reads are alerted; a listing it does not read stays silent, which says nothing about the product"],
  };
}

export const HOOKS = Object.freeze({ items: 20, maxFails: 5, perRun: 200, budgetMs: 15_000, timeoutMs: 4_000 });
const ITEM = /^\d{6,20}$/;

/** A webhook request, checked (pure): https, a public host name, the default port, no credentials; ≤ 20 item numbers. */
export function checkHook(body = {}) {
  let u;
  try { u = new URL(String(body?.url || "")); } catch { return { ok: false, why: "bad_url" }; }
  const h = u.hostname.toLowerCase();
  const named = /^(?=.{4,253}$)([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,24}$/.test(h);
  if (u.protocol !== "https:" || u.port || u.username || u.password || !named || /(^|\.)(localhost|local|internal|lan|home|corp|test|invalid|example)$/.test(h) || /(^|\.)supabase\.(co|in)$/.test(h)) return { ok: false, why: "bad_url" };
  const items = [...new Set((Array.isArray(body?.items) ? body.items : []).map((x) => String(x).trim()))];
  if (!items.length || items.length > HOOKS.items || !items.every((x) => ITEM.test(x))) return { ok: false, why: "bad_items" };
  return { ok: true, url: u.toString().slice(0, 500), host: h, items };
}

/** What one delivery carries for a listing, or null when the radar has not read it since the last delivery (pure). */
export function hookEvent(passport, sentDay) {
  const p = passport || {};
  if (p.status !== "IN_MEMORY" || !p.last_read_by_radar || (sentDay && p.last_read_by_radar <= sentDay)) return null;
  const since = sentDay || p.last_read_by_radar;
  const v = sentDay ? changesView(p, since) : null;
  return { event: "listing_read", item: p.item, read_on: p.last_read_by_radar, since: sentDay || null, changes: v ? v.changes : [], day_by_day: v && v.day_by_day?.status === "AVAILABLE" ? v.day_by_day.days : null, price_ils: p.price_ils || null, demand: p.demand || null, method: COMMERCIAL.version };
}

export const FEEDBACK = Object.freeze({ outcomes: Object.freeze(["stocked", "sold", "not_sold", "skipped"]), keep: 5000, note: 200 });

/** A partner's own report on a listing, checked (pure). */
export function checkFeedback(body = {}) {
  const item = String(body?.item || "").trim();
  const outcome = String(body?.outcome || "");
  if (!ITEM.test(item)) return { ok: false, why: "item_required" };
  if (!FEEDBACK.outcomes.includes(outcome)) return { ok: false, why: "bad_outcome" };
  const note = String(body?.note || "").replace(/[\u0000-\u001f]/g, " ").trim().slice(0, FEEDBACK.note);
  return { ok: true, item, outcome, note };
}

/** /feedback — what was recorded, and what it is used for today (nothing yet). */
export function feedbackView({ stored = null, mine = 0 } = {}) {
  return {
    ...base("feedback", stored?.item),
    status: stored ? "RECORDED" : "AVAILABLE",
    recorded: stored ? { item: stored.item, outcome: stored.outcome, at: stored.at, kind: "REPORTED_BY_PARTNER" } : null,
    reports_from_this_key: mine,
    outcomes: FEEDBACK.outcomes,
    used_for: "Kept as the partner's own report. No score, forecast or public number uses it today; a report is never shown as a measurement.",
    how: { method: "POST", address: "/api/v1/feedback", body: { item: "<item number>", outcome: FEEDBACK.outcomes.join(" | "), note: `optional, up to ${FEEDBACK.note} characters` } },
    limitations: ["a report is what the key holder says happened in their own business; the radar cannot verify it", "send no personal data in the note"],
  };
}

/**
 * /profit (15.12, the owner: "build everything as I wrote"): what one sale leaves, from the merchant's OWN costs sent
 * with the call and the store's shekel price the radar recorded for the listing. The server stores none of the
 * costs and invents none: a cost not sent is 0 and the answer names it. The merchant unit's own pure functions
 * (planPrice, markupPrice) do the arithmetic, the same ones the site's merchant unit runs on her device.
 */
export const PROFIT_INPUTS = Object.freeze(["shipping", "fee_pct", "fixed_fee", "ad_per_sale", "margin_pct", "vat"]);
export function profitInput(params) {
  const get = (k) => (params && typeof params.get === "function" ? params.get(k) : params?.[k]);
  const num = (k, max) => {
    const raw = get(k);
    if (raw == null || raw === "") return { v: 0, sent: false };
    const n = Number(raw);
    return Number.isFinite(n) && n >= 0 && n <= max ? { v: n, sent: true } : { bad: k };
  };
  const out = {}, sent = [], missing = [];
  for (const [k, max] of [["shipping", 100000], ["fee_pct", 100], ["fixed_fee", 100000], ["ad_per_sale", 100000], ["margin_pct", 95]]) {
    const r = num(k, max);
    if (r.bad) return { ok: false, why: "bad_cost", field: k };
    out[k] = r.v;
    (r.sent ? sent : missing).push(k);
  }
  if (!sent.includes("margin_pct")) out.margin_pct = 30;
  const vat = String(get("vat") ?? "").toLowerCase();
  out.vat = vat === "1" || vat === "true" || vat === "yes";
  return { ok: true, input: out, sent, missing: missing.filter((k) => k !== "margin_pct") };
}
export function profitView(passport, input = {}) {
  const p = passport || {};
  const out = { ...base("profit", p.item) };
  const price = p.price_ils || {};
  if (p.status !== "IN_MEMORY" || !(price.last > 0)) {
    return { ...out, status: p.status === "IN_MEMORY" ? "NO_PRICE" : "NOT_IN_MEMORY", plan: NA("The radar has no shekel price recorded for this listing.", "after the radar records the listing's price") };
  }
  const i = input.input || {};
  const costs = { shipping: i.shipping || 0, feePct: i.fee_pct || 0, fixedFee: i.fixed_fee || 0, adPerSale: i.ad_per_sale || 0, marginPct: i.margin_pct ?? 30, vat: Boolean(i.vat) };
  const at = (cost, label, day) => {
    const plan = planPrice({ cost, ...costs });
    const times2 = markupPrice({ cost, ...costs, vatPct: costs.vat ? undefined : 0 }, 2);
    return { cost_ils: cost, cost_is: label, ...(day ? { cost_day: day } : {}), planned: plan.ok ? { price_ils: plan.price, profit_per_sale_ils: plan.profit, margin_pct: plan.marginPct, break_even_ad_ils: plan.breakEvenAd } : { status: "NOT_REACHABLE", why: plan.reason }, at_twice_cost: times2 ? { price_ils: times2.price, profit_per_sale_ils: times2.profit, break_even_ad_ils: times2.breakEvenAd } : null };
  };
  return {
    ...out,
    status: "COMPUTED",
    from_last_price: at(price.last, "the store's price at the radar's last reading", price.last_day || null),
    ...(price.usual > 0 ? { from_usual_price: at(price.usual, "the usual price the radar recorded") } : {}),
    costs_used: { shipping_ils: costs.shipping, fee_pct: costs.feePct, fixed_fee_ils: costs.fixedFee, ad_per_sale_ils: costs.adPerSale, target_margin_pct: costs.marginPct, vat_included: costs.vat },
    costs_not_sent: input.missing || [],
    note: "Arithmetic on the costs you sent and the price the radar recorded; a cost you did not send counts as 0. Shipping to Israel, shekels. Nothing here is a sales forecast, and your costs are not stored.",
  };
}

// 🌱 /lifecycle — the listing's stage and its clocks (the owner, 14.12: "the product's life cycle… every stage change
// needs evidence; never assume every product moves in the same order"; and "keep the market's clocks apart").
// Pure, from the passport's public series only (prices as read, demand as a state and its day-to-day change; never an
// order count). A description of the record with the day each step was seen, never a forecast. Written before its
// first live answer: a window is the last 7 days of readings; a change of 5% or more over it is a rise or a fall;
// under 4 demand readings over 6 days the stage is UNKNOWN. What the memory cannot see (countries, sellers,
// competitors) is NOT_MEASURED by name.
export const LIFECYCLE = Object.freeze({ version: "lifecycle-1", windowDays: 7, movePct: 5, minReadings: 4, minSpan: 6 });
const compound = (pcts) => Math.round((pcts.reduce((m, p) => m * (1 + p / 100), 1) - 1) * 1000) / 10;
const daysBetween = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 86_400_000);
export function lifecycleView(passport) {
  const p = passport || {};
  const out = { ...base("lifecycle", p.item), method_version: LIFECYCLE.version };
  if (p.status !== "IN_MEMORY") return { ...out, status: "NOT_IN_MEMORY", stage: "UNKNOWN" };
  const s = Array.isArray(p.series) ? p.series : null;
  const notMeasured = {
    GEOGRAPHIC_SPREAD: NA("The memory reads one marketplace, shipped to Israel.", "when a second market's readings are recorded"),
    SELLER_EXPANSION: NA("Sellers of the same product are not joined: the identity engine is behind its quality gate.", "after the identity gate passes"),
    COMPETITION_GROWTH: NA("Needs the same product across sellers.", "after the identity gate passes"),
  };
  const clocksBase = { first_read_by_radar: { day: p.first_read_by_radar || null, kind: "VERIFIED_FACT" }, last_read_by_radar: { day: p.last_read_by_radar || null, kind: "VERIFIED_FACT" } };
  const unclocked = {
    radar_forecast_sealed: NA("A sealed race sheet is not joined to the memory by listing yet; opened sheets are public on /early.", "when the decision archive is joined to the memory"),
    simple_ranking_discovery: NA("Not recorded per listing.", "when the candidate pool is recorded outside the frozen race (after 29.12)"),
    external_index: NA("No outside index is read per listing.", "when an outside reference is registered for listings"),
  };
  if (!s) return { ...out, status: "NO_SERIES", stage: "UNKNOWN", why: "The serving copy for this listing carries no day-by-day series.", clocks: { ...clocksBase, ...unclocked }, not_measured: notMeasured, limitations: p.limitations || [], memory: p.memory || null };
  const d = s.filter((pt) => pt.demand_state !== null);
  const steps = [{ stage: "FIRST_OBSERVED", day: p.first_read_by_radar, evidence: "the radar's first reading of this listing", kind: "VERIFIED_FACT" }];
  const clocks = { ...clocksBase };
  let prev = null;
  for (const pt of d) {
    if (prev && prev.demand_state === "ZERO" && pt.demand_state !== "ZERO" && !clocks.first_orders) clocks.first_orders = { day: pt.day, kind: "VERIFIED_FACT", evidence: "the 30-day order count left zero" };
    if (prev && prev.demand_state !== "BUYERS" && pt.demand_state === "BUYERS" && !clocks.reached_buyers) clocks.reached_buyers = { day: pt.day, kind: "VERIFIED_FACT", evidence: "the 30-day order count reached the buyers line (300)" };
    if (pt.demand_change_pct > 0 && !clocks.first_rise) clocks.first_rise = { day: pt.day, kind: "VERIFIED_FACT", evidence: `the 30-day order count rose ${pt.demand_change_pct}% against the reading before` };
    prev = pt;
  }
  if (clocks.first_orders) steps.push({ stage: "EARLY_DEMAND", day: clocks.first_orders.day, evidence: clocks.first_orders.evidence, kind: "VERIFIED_FACT" });
  const span = d.length ? daysBetween(d[0].day, d.at(-1).day) : 0;
  if (d.length < LIFECYCLE.minReadings || span < LIFECYCLE.minSpan) {
    return { ...out, status: "TOO_SHORT", stage: "UNKNOWN", why: `${d.length} demand reading(s) over ${span} day(s); a stage needs ${LIFECYCLE.minReadings} over ${LIFECYCLE.minSpan}.`, steps, clocks: { ...clocks, ...unclocked }, not_measured: notMeasured, limitations: p.limitations || [], memory: p.memory || null };
  }
  const lastDay = d.at(-1).day;
  const win = (endDay) => d.filter((pt) => pt.day > new Date(Date.parse(endDay) - LIFECYCLE.windowDays * 86_400_000).toISOString().slice(0, 10) && pt.day <= endDay);
  const recent = win(lastDay);
  const recentPct = compound(recent.map((pt) => pt.demand_change_pct).filter((v) => v !== null));
  const earlierEnd = recent.length ? new Date(Date.parse(recent[0].day) - 86_400_000).toISOString().slice(0, 10) : null;
  const earlier = earlierEnd ? win(earlierEnd) : [];
  const earlierPct = earlier.length ? compound(earlier.map((pt) => pt.demand_change_pct).filter((v) => v !== null)) : null;
  const m = LIFECYCLE.movePct;
  const acc = p.acceleration || null;
  let stage, evidence;
  if (recentPct <= -m && earlierPct !== null && earlierPct <= -m) { stage = "DECLINE"; evidence = `the 30-day order count fell ${recentPct}% over the last 7 days of readings and ${earlierPct}% over the 7 before`; }
  else if (recentPct <= -m) { stage = "DECLINE"; evidence = `the 30-day order count fell ${recentPct}% over the last 7 days of readings`; }
  else if (recentPct >= m && earlierPct !== null && earlierPct <= -m) { stage = "RECOVERY"; evidence = `the count rose ${recentPct}% over the last 7 days of readings after falling ${earlierPct}% over the 7 before`; }
  else if (recentPct >= m && acc?.direction === "FASTER") { stage = "ACCELERATION"; evidence = `the count rose ${recentPct}% over the last 7 days of readings, and its weekly change sped up from ${acc.earlier.pct_per_week}% to ${acc.recent.pct_per_week}%`; }
  else if (recentPct >= m) { stage = "EARLY_GROWTH"; evidence = `the count rose ${recentPct}% over the last 7 days of readings`; }
  else if (d.at(-1).demand_state === "BUYERS") { stage = "MATURITY"; evidence = `at the buyers line and within ±${m}% over the last 7 days of readings (${recentPct}%)`; }
  else if (d.at(-1).demand_state === "FEW") { stage = "EARLY_DEMAND"; evidence = `few orders and within ±${m}% over the last 7 days of readings (${recentPct}%)`; }
  else { stage = "FIRST_OBSERVED"; evidence = "no orders in the store's 30-day count at the last reading"; }
  if (!["FIRST_OBSERVED", "EARLY_DEMAND"].includes(stage) || steps.at(-1).stage !== stage) steps.push({ stage, day: recent[0]?.day || lastDay, to: lastDay, evidence, kind: "VERIFIED_FACT" });
  // A rise that comes with a price cut: said as a caveat, never as a cause (the record cannot tell).
  const caveats = [];
  const priced = s.filter((pt) => pt.price_ils !== null && recent.length && pt.day >= recent[0].day);
  if (recentPct >= m && priced.length >= 2) {
    const cut = Math.round(((priced.at(-1).price_ils - priced[0].price_ils) / priced[0].price_ils) * 1000) / 10;
    if (cut <= -m) caveats.push({ id: "RISE_WITH_PRICE_CUT", kind: "OBSERVED_SIGNAL", text: `The rise came with a price cut of ${Math.abs(cut)}% in the same days; the record cannot tell whether the cut caused it.` });
  }
  if (!acc) caveats.push({ id: "ACCELERATION_UNMEASURED", kind: "INSUFFICIENT_DATA", text: "Too few order readings to say whether the change is speeding up." });
  if (stage === "DECLINE") clocks.decline_seen = { day: recent[0]?.day || lastDay, kind: "VERIFIED_FACT", evidence };
  if (stage === "ACCELERATION") clocks.acceleration_seen = { day: acc.recent.from, kind: "VERIFIED_FACT", evidence };
  return {
    ...out,
    status: "AVAILABLE",
    stage, stage_kind: "VERIFIED_FACT", evidence,
    window: { days: LIFECYCLE.windowDays, change_pct: recentPct, earlier_change_pct: earlierPct, readings: recent.length },
    steps, caveats,
    clocks: { ...clocks, ...unclocked },
    not_measured: notMeasured,
    observed_at: lastDay, freshness_days: p.memory?.last_day ? daysBetween(lastDay, p.memory.last_day) : null,
    note: "A description of this listing's record, stage by stage, with the day each was seen. It forecasts nothing: a listing can skip a stage or go back.",
    limitations: p.limitations || [],
    memory: p.memory || null,
  };
}
