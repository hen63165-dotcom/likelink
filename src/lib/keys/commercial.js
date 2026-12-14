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

export const COMMERCIAL = Object.freeze({
  version: "commercial-1",
  // Read from the product memory or the board only: no store reading, so they have their own daily allowance and
  // are answered during the radar's morning reading too.
  memory: Object.freeze(["product", "history", "demand", "changes", "opportunities", "accuracy", "alerts", "forecast"]),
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
    acceleration: NA("Only the first and the last reading are served; the daily series stays in the memory's files.", "when the daily series is served"),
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
    resolution: "aggregate",
    day_by_day: NA("The served copy holds each listing's first, last and usual values; the day-by-day series stays in the memory's files.", "when the daily series is served"),
    limitations: ["NO_READING_SINCE means the radar has not read the listing after that day: it is not a statement that nothing changed", ...(p.limitations || []).slice(0, 3)],
    memory: p.memory || null,
  };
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

/** /accuracy — every statement of the radar with its numbers and its bar, the ones that did not meet it included. */
export function accuracyView(board, { now = Date.now() } = {}) {
  if (!board) return { ...base("accuracy"), ...NA("The radar's board could not be read.", "on the next successful reading") };
  const kit = auditKit(board, { generatedAt: new Date(now).toISOString() });
  return {
    ...base("accuracy"), status: kit.claims.length ? "AVAILABLE" : "NO_GRADED_RECORD",
    board_at: kit.boardAt, summary: kit.summary, bars: kit.bars,
    statements: kit.claims.map((c) => ({ id: c.id, status: c.status, horizon_days: c.h ?? null, statement: c.statement?.en || null, numbers: c.data || null, test: c.test || null, bar: c.bar || null })),
    read_as: { PROVEN: "met the bar written in advance", NOT_MET: "graded and below its bar", IN_TEST: "sealed and still being graded; no result is claimed", RAW: "a raw count shown as it is" },
    by_category_and_country: NA("The graded record is not yet split by category or country: the samples are too small to split.", "when a category holds enough graded calls"),
    time_advantage: NA("The lead time against an outside clock is registered as an experiment (EXP-003) and has no result yet.", "after its sealed reading day"),
    verify: kit.verify?.run || null,
    limitations: ["every bar was written before its result was read", "IN_TEST and NOT_MET are shown beside PROVEN; nothing is left out"],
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

/** /alerts — what exists today, said as it is. */
export function alertsView({ site = "" } = {}) {
  return {
    ...base("alerts"), ...NA("Push delivery to an outside system (a webhook) is not built.", "when webhook delivery is built"),
    today: [{ way: "poll", address: "/api/v1/changes?item=<item>&since=<YYYY-MM-DD>", what: "what changed for one listing since a day" }, { way: "on the site", address: `${site}/watch`, what: "a phone alert when a followed product's price is really under its usual recorded price" }],
  };
}
