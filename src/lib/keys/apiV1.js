// 📘 LikeLink data API v1: one description of what the key API answers, read by the server (GET /api/v1), by the
// developers' section of /keys, by the OpenAPI file (public/developers/openapi.json, written from here and pinned
// by a test) and by the owner's control view. Pure: no node module, no network.
//
// What v1 is, exactly: the free check key's three addresses under one versioned path. It adds no new measurement
// and no new data: /api/v1/check is the check, /api/v1/passport the listing's passport from the product memory,
// /api/v1/forecasts the paid-only notice. The older /api/keys/* addresses keep working.

import { mirrorHealth } from "../../../supabase/ops/mirror/health.js";
import { controlLights } from "./controlLights.js";
import { COMMERCIAL } from "./commercial.js";
import { FREE_KEY, KEY_TERMS, LIMITATIONS, PLANS_URL } from "./freeKey.js";

export const API_V1 = Object.freeze({
  version: "v1",
  base: "/api/v1",
  docs: "/keys#developers",
  openapi: "/developers/openapi.json",
});

/** The API's public origin: the one the key's own plans link already names. */
export const API_ORIGIN = new URL(PLANS_URL).origin;

export const V1_PATHS = Object.freeze({
  about: "/api/v1",
  check: "/api/v1/check",
  passport: "/api/v1/passport",
  answer: "/api/v1/answer",
  forecasts: "/api/v1/forecasts",
  product: "/api/v1/product",
  history: "/api/v1/history",
  demand: "/api/v1/demand",
  competition: "/api/v1/competition",
  opportunities: "/api/v1/opportunities",
  gap: "/api/v1/gap",
  evidence: "/api/v1/evidence",
  alerts: "/api/v1/alerts",
  feedback: "/api/v1/feedback",
  accuracy: "/api/v1/accuracy",
  changes: "/api/v1/changes",
  profit: "/api/v1/profit",
  lifecycle: "/api/v1/lifecycle",
  forecast: "/api/v1/forecast",
});

/** Every error code a v1 address answers, with its HTTP status and what the caller does next. */
export const V1_ERRORS = Object.freeze([
  { code: "key_required", status: 401, next: "Send the key: Authorization: Bearer llf_…" },
  { code: "invalid_key", status: 401, next: "Create a new key on /keys; a replaced or revoked key stops at once." },
  { code: "rate_limited", status: 429, next: "Wait the seconds in Retry-After (10 requests a minute per key)." },
  { code: "daily_limit", status: 429, next: "The key's daily allowance is used; it starts again at resetsAt (Israel midnight)." },
  { code: "service_busy", status: 503, next: "All free keys together reached the day's store readings; remembered answers still work." },
  { code: "radar_morning", status: 503, next: "The radar's morning reading holds the store account until `until`; remembered answers still work." },
  { code: "no_words", status: 400, next: "Send q=<a product's name or a product link>." },
  { code: "short_link", status: 400, next: "Send the full product address or the product's name." },
  { code: "social_link", status: 400, next: "A video or post link names no product; send the product's name." },
  { code: "store_not_returned", status: 404, next: "The store did not return this item; check the link." },
  { code: "store_connection_required", status: 503, next: "The store connection is being set up; try later." },
  { code: "role_invalid", status: 400, next: "Send role=buy, sell, create, import or agent (buy when left out)." },
  { code: "memory_daily_limit", status: 429, next: "Reads from the memory have their own daily allowance; wait until resetsAt." },
  { code: "since_required", status: 400, next: "Send since=<YYYY-MM-DD>." },
  { code: "bad_cost", status: 400, next: "Send each cost as a number from 0 (fee_pct up to 100, margin_pct up to 95)." },
  { code: "bad_url", status: 400, next: "Send an https url with a public host name, no port and no credentials." },
  { code: "bad_items", status: 400, next: "Send items: 1 to 20 AliExpress item numbers." },
  { code: "bad_outcome", status: 400, next: "Send outcome: stocked, sold, not_sold or skipped." },
  { code: "alerts_not_ready", status: 503, next: "The server cannot sign deliveries yet; try later." },
  { code: "item_required", status: 400, next: "Send item=<AliExpress item number or item page link>." },
  { code: "memory_not_published", status: 503, next: "The product memory has not reached the server yet; try later." },
  { code: "memory_group_unavailable", status: 503, next: "A part of the product memory cannot be read right now; this says nothing about the listing. Try later." },
  { code: "forecasts_paid_only", status: 402, next: "Sealed forecasts before they open are for paying subscribers." },
  { code: "origin_not_allowed", status: 403, next: "Call from a server, without an Origin header." },
]);

/** What an AI agent or a developer reads first (GET /api/v1, no key). Facts only. */
/** The running server's bundle id (set by the Edge build; null in tests and on any host that runs the sources). */
export const serverBundle = () => { try { return typeof __LL_BUNDLE_ID__ === "string" && /^[0-9a-f]{16}$/.test(__LL_BUNDLE_ID__) ? __LL_BUNDLE_ID__ : null; } catch { return null; } };

export function aboutV1(origin = "") {
  const at = (p) => `${origin}${p}`;
  return {
    ok: true,
    name: "LikeLink data API",
    version: API_V1.version,
    auth: { type: "bearer", header: "Authorization: Bearer llf_…", getKey: at("/keys"), terms: KEY_TERMS.version },
    limits: { perDay: FREE_KEY.perDay, perMinute: FREE_KEY.perMinute, rememberedMinutes: FREE_KEY.memoryMinutes, morningUtc: FREE_KEY.morning, memoryReadsPerDay: COMMERCIAL.memoryPerDay, note: "perDay counts measurements made at the store; reads from the memory (reads: memory) have their own allowance and are answered during the morning window too" },
    endpoints: [
      { id: "check", method: "GET", path: at(V1_PATHS.check), params: { q: "a product's name or a product link" }, answers: "the radar's reading of the name: AliExpress search results against the radar's line, the search signs in Google's US suggestions, the demand state when an item link was sent, and what can be concluded" },
      { id: "passport", method: "GET", path: at(V1_PATHS.passport), params: { item: "an AliExpress item number or item page link" }, answers: "what the radar's memory holds of one listing: first and last reading, days read, the recorded shekel price range, and the demand state and its change" },
      { id: "answer", method: "GET", path: at(V1_PATHS.answer), params: { item: "an AliExpress item number or item page link", role: "buy | sell | create | import | agent (buy when left out)" }, answers: "the answer card the site's check page shows for the item, made by the same code: the conclusion, its three lights, the kind's stage when the radar measured it, and how many of the five measurements were measured" },
      // The commercial surface (commercial.js): each answers only from records the server holds; a part that cannot
      // be answered yet is sent as NOT_AVAILABLE with its reason, never as zero.
      { id: "product", method: "GET", path: at(V1_PATHS.product), params: { item: "an AliExpress item number or item page link" }, reads: "memory", answers: "the listing's identity and how long the radar has read it; the same product at other sellers is NOT_AVAILABLE until the identity gate passes" },
      { id: "history", method: "GET", path: at(V1_PATHS.history), params: { item: "an AliExpress item number or item page link" }, reads: "memory", answers: "the listing's passport: days read, the recorded price range, the demand state and its change, and the day-by-day series once the memory's serving copy carries it" },
      { id: "demand", method: "GET", path: at(V1_PATHS.demand), params: { item: "an AliExpress item number or item page link" }, reads: "memory", answers: "the demand state at the last reading and its change since the first" },
      { id: "changes", method: "GET", path: at(V1_PATHS.changes), params: { item: "an AliExpress item number or item page link", since: "YYYY-MM-DD" }, reads: "memory", answers: "what the radar recorded as changed for the listing since that day; NO_READING_SINCE when it has not read it since" },
      { id: "profit", method: "GET", path: at(V1_PATHS.profit), params: { item: "an AliExpress item number or item page link", shipping: "₪ per sale (optional)", fee_pct: "payment/platform % (optional)", fixed_fee: "₪ per sale (optional)", ad_per_sale: "₪ (optional)", margin_pct: "target margin % (default 30)", vat: "1 to include 18% VAT" }, reads: "memory", answers: "the price that keeps your margin and what one sale leaves, from your costs and the price the radar recorded; a cost not sent is 0 and is named" },
      { id: "lifecycle", method: "GET", path: at(V1_PATHS.lifecycle), params: { item: "an AliExpress item number or item page link" }, reads: "memory", answers: "the listing's stage from its own record (first observed, early demand, early growth, acceleration, maturity, decline, recovery or unknown), each step with its day and evidence, its clocks, a caveat when a rise came with a price cut, and what is not measured; a description, never a forecast" },
      { id: "competition", method: "GET", path: at(V1_PATHS.competition), params: { q: "a product's name or a product link" }, reads: "store", answers: "search results for the name against the radar's line of 2,000; sellers are not counted" },
      { id: "evidence", method: "GET", path: at(V1_PATHS.evidence), params: { item: "an AliExpress item number or item page link", role: "buy | sell | create | import | agent" }, reads: "store", answers: "every measurement behind the item's answer, with its source and time, and which are missing" },
      { id: "opportunities", method: "GET", path: at(V1_PATHS.opportunities), params: {}, reads: "memory", answers: "the kinds that passed every one of the radar's checks this morning, as a visitor may see them: the kinds while the radar is open, the counts otherwise" },
      { id: "gap", method: "GET", path: at(V1_PATHS.gap), params: { country: "a two-letter country code the radar reads (default il)" }, reads: "memory", answers: "the kinds the world's search boxes already complete and this country's do not yet, from this morning's reading: the kinds while the radar is open, the counts otherwise; interest, never sales" },
      { id: "accuracy", method: "GET", path: at(V1_PATHS.accuracy), params: {}, reads: "memory", answers: "every statement of the radar with its numbers and its bar written in advance: PROVEN, NOT_MET, IN_TEST or RAW" },
      { id: "forecast", method: "GET", path: at(V1_PATHS.forecast), params: {}, reads: "memory", answers: "where the sealed forecasts are delivered; they are not sent on this key" },
      { id: "alerts", method: "GET", path: at(V1_PATHS.alerts), params: {}, reads: "memory", answers: "the key's own webhook as it stands, and how to set one" },
      { id: "alerts_set", method: "POST", path: at(V1_PATHS.alerts), params: { url: "an https address of your server", items: "1 to 20 AliExpress item numbers" }, reads: "memory", answers: "sets the key's webhook and shows its signing secret once; one signed POST per listing after each morning the radar read it again (DELETE removes it)" },
      { id: "feedback", method: "POST", path: at(V1_PATHS.feedback), params: { item: "an AliExpress item number", outcome: "stocked | sold | not_sold | skipped", note: "optional, up to 200 characters" }, reads: "memory", answers: "records the key holder's own report on a listing as REPORTED_BY_PARTNER; no score uses it today (GET says how many this key sent)" },
      { id: "forecasts", method: "GET", path: at(V1_PATHS.forecasts), params: {}, answers: "402: sealed forecasts before they open are for paying subscribers", plans: PLANS_URL },
    ],
    evidenceKinds: ["VERIFIED_FACT", "OBSERVED_SIGNAL", "INFERENCE", "FORECAST", "INSUFFICIENT_DATA"],
    valueStates: ["MEASURED_VALUE", "MEASURED_ZERO", "NOT_MEASURED"],
    limitations: [...LIMITATIONS, "one listing by its store item number; the same product at another seller is another passport", "AliExpress only; prices in shekels shipped to Israel"],
    errors: V1_ERRORS.map((e) => ({ code: e.code, status: e.status })),
    openapi: at(API_V1.openapi),
    docs: at(API_V1.docs),
    server: { bundle: serverBundle() },
  };
}

const errorRef = (codes) => ({
  description: codes.join(" | "),
  content: { "application/json": { schema: { $ref: "#/components/schemas/Error" } } },
});
const byStatus = (codes) => {
  const out = {};
  for (const e of V1_ERRORS.filter((x) => codes.includes(x.code))) (out[e.status] ||= []).push(e.code);
  return Object.fromEntries(Object.entries(out).map(([s, list]) => [s, errorRef(list)]));
};

/** The OpenAPI 3.1 document of v1 (pure; the committed file is exactly this for PRODUCTION_ORIGIN). */
export function openApiDoc(origin) {
  const evidence = { type: "object", properties: { id: { type: "string" }, type: { type: "string" }, kind: { type: "string", enum: ["VERIFIED_FACT", "OBSERVED_SIGNAL"] }, source: { type: "string" }, status: { type: "string", enum: ["MEASURED_VALUE", "MEASURED_ZERO", "NOT_MEASURED"] }, value: {} } };
  const usage = { type: "object", properties: { today: { type: "integer" }, perDay: { type: "integer" }, resetsAt: { type: "string", format: "date-time" } } };
  const text2 = { type: "object", properties: { he: { type: "string" }, en: { type: "string" } } };
  return {
    openapi: "3.1.0",
    info: {
      title: "LikeLink data API",
      version: "1.0.0",
      description: "Readings of the LikeLink radar for one product name or one AliExpress listing. Every value says what it is (a verified fact, an observed signal) and whether it was measured. A results count is a count of search results, never a count of sellers; demand is a state, never a number of buyers; a missing reading is NOT_MEASURED, never zero. No score, no forecast, no advice.",
    },
    servers: [{ url: origin }],
    security: [{ freeKey: [] }],
    paths: {
      [V1_PATHS.about]: { get: { operationId: "about", summary: "What this API answers, its limits and its error codes", security: [], responses: { 200: { description: "The API's own description", content: { "application/json": { schema: { type: "object" } } } } } } },
      [V1_PATHS.check]: {
        get: {
          operationId: "checkProductName",
          summary: "The radar's reading of a product name or link, measured now",
          parameters: [{ name: "q", in: "query", required: true, schema: { type: "string", maxLength: 300 }, description: "A product's name (English, or Hebrew the radar's dictionary knows) or a product link from any store" }],
          responses: { 200: { description: "The reading", content: { "application/json": { schema: { $ref: "#/components/schemas/Check" } } } }, ...byStatus(["key_required", "invalid_key", "rate_limited", "daily_limit", "service_busy", "radar_morning", "no_words", "short_link", "social_link", "store_not_returned", "store_connection_required"]) },
        },
      },
      [V1_PATHS.passport]: {
        get: {
          operationId: "listingPassport",
          summary: "What the radar's memory holds of one AliExpress listing",
          parameters: [{ name: "item", in: "query", required: true, schema: { type: "string" }, description: "An AliExpress item number, or a link to the item's page" }],
          responses: { 200: { description: "The passport (status IN_MEMORY or NOT_IN_MEMORY)", content: { "application/json": { schema: { $ref: "#/components/schemas/Passport" } } } }, ...byStatus(["key_required", "invalid_key", "rate_limited", "daily_limit", "item_required", "memory_not_published", "memory_group_unavailable"]) },
        },
      },
      [V1_PATHS.answer]: {
        get: {
          operationId: "answerCard",
          summary: "The answer card the site's check page shows for one AliExpress listing, as data",
          parameters: [
            { name: "item", in: "query", required: true, schema: { type: "string" }, description: "An AliExpress item number, or a link to the item's page" },
            { name: "role", in: "query", required: false, schema: { type: "string", enum: ["buy", "sell", "create", "import", "agent"], default: "buy" }, description: "Who asks: a buyer, a seller, a creator who films the product, an importer, or an AI agent asking whether the evidence is enough to recommend" },
          ],
          responses: { 200: { description: "The answer card (status ANSWERED, or STOPPED for a kind the site does not list)", content: { "application/json": { schema: { $ref: "#/components/schemas/Answer" } } } }, ...byStatus(["key_required", "invalid_key", "rate_limited", "daily_limit", "service_busy", "radar_morning", "item_required", "role_invalid", "store_not_returned", "store_connection_required"]) },
        },
      },
      [V1_PATHS.forecasts]: { get: { operationId: "sealedForecasts", summary: "Sealed forecasts before they open: paying subscribers only", security: [], responses: byStatus(["forecasts_paid_only"]) } },
      [V1_PATHS.product]: { get: { operationId: "product", summary: "A listing's identity", parameters: [{ name: "item", in: "query", required: true, schema: { type: "string", maxLength: 300 }, description: "An AliExpress item number or item page link" }], responses: { 200: { description: "The view; a part that cannot be answered yet has status NOT_AVAILABLE with why and available_when", content: { "application/json": { schema: { $ref: "#/components/schemas/View" } } } }, ...byStatus(["key_required", "invalid_key", "rate_limited", "memory_daily_limit", "item_required", "memory_not_published", "memory_group_unavailable"]) } } },
      [V1_PATHS.history]: { get: { operationId: "history", summary: "A listing's history from the product memory", parameters: [{ name: "item", in: "query", required: true, schema: { type: "string", maxLength: 300 }, description: "An AliExpress item number or item page link" }], responses: { 200: { description: "The view; a part that cannot be answered yet has status NOT_AVAILABLE with why and available_when", content: { "application/json": { schema: { $ref: "#/components/schemas/View" } } } }, ...byStatus(["key_required", "invalid_key", "rate_limited", "memory_daily_limit", "item_required", "memory_not_published", "memory_group_unavailable"]) } } },
      [V1_PATHS.demand]: { get: { operationId: "demand", summary: "A listing's demand state and its change", parameters: [{ name: "item", in: "query", required: true, schema: { type: "string", maxLength: 300 }, description: "An AliExpress item number or item page link" }], responses: { 200: { description: "The view; a part that cannot be answered yet has status NOT_AVAILABLE with why and available_when", content: { "application/json": { schema: { $ref: "#/components/schemas/View" } } } }, ...byStatus(["key_required", "invalid_key", "rate_limited", "memory_daily_limit", "item_required", "memory_not_published", "memory_group_unavailable"]) } } },
      [V1_PATHS.competition]: { get: { operationId: "competition", summary: "Search results for a name against the radar's line", parameters: [{ name: "q", in: "query", required: true, schema: { type: "string", maxLength: 300 } }], responses: { 200: { description: "The view; a part that cannot be answered yet has status NOT_AVAILABLE with why and available_when", content: { "application/json": { schema: { $ref: "#/components/schemas/View" } } } }, ...byStatus(["key_required", "invalid_key", "rate_limited", "daily_limit", "service_busy", "radar_morning", "no_words", "short_link", "social_link", "store_not_returned", "store_connection_required"]) } } },
      [V1_PATHS.opportunities]: { get: { operationId: "opportunities", summary: "The kinds that passed every check this morning", responses: { 200: { description: "The view; a part that cannot be answered yet has status NOT_AVAILABLE with why and available_when", content: { "application/json": { schema: { $ref: "#/components/schemas/View" } } } }, ...byStatus(["key_required", "invalid_key", "rate_limited", "memory_daily_limit"]) } } },
      [V1_PATHS.gap]: { get: { operationId: "gap", summary: "Searched abroad, still quiet in one country, this morning", parameters: [{ name: "country", in: "query", required: false, schema: { type: "string", minLength: 2, maxLength: 2 } }], responses: { 200: { description: "The view; a part that cannot be answered yet has status NOT_AVAILABLE with why and available_when", content: { "application/json": { schema: { $ref: "#/components/schemas/View" } } } }, ...byStatus(["key_required", "invalid_key", "rate_limited", "memory_daily_limit"]) } } },
      [V1_PATHS.evidence]: { get: { operationId: "evidence", summary: "Every measurement behind an item's answer", parameters: [{ name: "item", in: "query", required: true, schema: { type: "string", maxLength: 300 }, description: "An AliExpress item number or item page link" }], responses: { 200: { description: "The view; a part that cannot be answered yet has status NOT_AVAILABLE with why and available_when", content: { "application/json": { schema: { $ref: "#/components/schemas/View" } } } }, ...byStatus(["key_required", "invalid_key", "rate_limited", "daily_limit", "service_busy", "radar_morning", "item_required", "role_invalid", "store_not_returned", "store_connection_required"]) } } },
      [V1_PATHS.alerts]: { get: { operationId: "alerts", summary: "The key's webhook as it stands", responses: { 200: { description: "The view; a part that cannot be answered yet has status NOT_AVAILABLE with why and available_when", content: { "application/json": { schema: { $ref: "#/components/schemas/View" } } } }, ...byStatus(["key_required", "invalid_key", "rate_limited", "memory_daily_limit"]) } }, post: { operationId: "alertsSet", summary: "Set the key's webhook (one signed POST per listing after each morning's reading)", requestBody: { required: true, content: { "application/json": { schema: { type: "object", required: ["url", "items"], properties: { url: { type: "string", maxLength: 500 }, items: { type: "array", maxItems: 20, items: { type: "string" } } } } } } }, responses: { 200: { description: "The view", content: { "application/json": { schema: { $ref: "#/components/schemas/View" } } } }, ...byStatus(["key_required", "invalid_key", "rate_limited", "memory_daily_limit", "bad_url", "bad_items", "alerts_not_ready"]) } }, delete: { operationId: "alertsRemove", summary: "Remove the key's webhook", responses: { 200: { description: "The view", content: { "application/json": { schema: { $ref: "#/components/schemas/View" } } } }, ...byStatus(["key_required", "invalid_key", "rate_limited", "memory_daily_limit"]) } } },
      [V1_PATHS.feedback]: { get: { operationId: "feedback", summary: "How many reports this key sent, and what a report is used for", responses: { 200: { description: "The view", content: { "application/json": { schema: { $ref: "#/components/schemas/View" } } } }, ...byStatus(["key_required", "invalid_key", "rate_limited", "memory_daily_limit"]) } }, post: { operationId: "feedbackSend", summary: "Record the key holder's own report on a listing", requestBody: { required: true, content: { "application/json": { schema: { type: "object", required: ["item", "outcome"], properties: { item: { type: "string" }, outcome: { type: "string", enum: ["stocked", "sold", "not_sold", "skipped"] }, note: { type: "string", maxLength: 200 } } } } } }, responses: { 200: { description: "The view", content: { "application/json": { schema: { $ref: "#/components/schemas/View" } } } }, ...byStatus(["key_required", "invalid_key", "rate_limited", "memory_daily_limit", "item_required", "bad_outcome"]) } } },
      [V1_PATHS.accuracy]: { get: { operationId: "accuracy", summary: "The radar's graded record, every statement with its bar", responses: { 200: { description: "The view; a part that cannot be answered yet has status NOT_AVAILABLE with why and available_when", content: { "application/json": { schema: { $ref: "#/components/schemas/View" } } } }, ...byStatus(["key_required", "invalid_key", "rate_limited", "memory_daily_limit"]) } } },
      [V1_PATHS.changes]: { get: { operationId: "changes", summary: "What changed for a listing since a day", parameters: [...[{ name: "item", in: "query", required: true, schema: { type: "string", maxLength: 300 }, description: "An AliExpress item number or item page link" }], { name: "since", in: "query", required: true, schema: { type: "string", pattern: "^\\d{4}-\\d{2}-\\d{2}$" } }], responses: { 200: { description: "The view; a part that cannot be answered yet has status NOT_AVAILABLE with why and available_when", content: { "application/json": { schema: { $ref: "#/components/schemas/View" } } } }, ...byStatus([...["key_required", "invalid_key", "rate_limited", "memory_daily_limit", "item_required", "memory_not_published", "memory_group_unavailable"], "since_required"]) } } },
      [V1_PATHS.profit]: { get: { operationId: "profit", summary: "What one sale leaves, from your costs", parameters: [{ name: "item", in: "query", required: true, schema: { type: "string", maxLength: 300 }, description: "An AliExpress item number or item page link" }, { name: "shipping", in: "query", required: false, schema: { type: "number", minimum: 0 } }, { name: "fee_pct", in: "query", required: false, schema: { type: "number", minimum: 0 } }, { name: "fixed_fee", in: "query", required: false, schema: { type: "number", minimum: 0 } }, { name: "ad_per_sale", in: "query", required: false, schema: { type: "number", minimum: 0 } }, { name: "margin_pct", in: "query", required: false, schema: { type: "number", minimum: 0 } }, { name: "vat", in: "query", required: false, schema: { type: "string", enum: ["0", "1"] } }], responses: { 200: { description: "The view (COMPUTED, NO_PRICE or NOT_IN_MEMORY)", content: { "application/json": { schema: { $ref: "#/components/schemas/View" } } } }, ...byStatus(["key_required", "invalid_key", "rate_limited", "memory_daily_limit", "item_required", "bad_cost", "memory_not_published", "memory_group_unavailable"]) } } },
      [V1_PATHS.lifecycle]: { get: { operationId: "lifecycle", summary: "The listing's stage and clocks, from its own record", parameters: [{ name: "item", in: "query", required: true, schema: { type: "string", maxLength: 300 }, description: "An AliExpress item number or item page link" }], responses: { 200: { description: "The view (AVAILABLE, TOO_SHORT, NO_SERIES or NOT_IN_MEMORY)", content: { "application/json": { schema: { $ref: "#/components/schemas/View" } } } }, ...byStatus(["key_required", "invalid_key", "rate_limited", "memory_daily_limit", "item_required", "memory_not_published", "memory_group_unavailable"]) } } },
      [V1_PATHS.forecast]: { get: { operationId: "forecast", summary: "Where the sealed forecasts are delivered", responses: { 200: { description: "The view; a part that cannot be answered yet has status NOT_AVAILABLE with why and available_when", content: { "application/json": { schema: { $ref: "#/components/schemas/View" } } } }, ...byStatus(["key_required", "invalid_key", "rate_limited", "memory_daily_limit"]) } } },
    },
    components: {
      securitySchemes: { freeKey: { type: "http", scheme: "bearer", description: `A free key from ${origin}/keys (${FREE_KEY.perDay} answers a day, ${FREE_KEY.perMinute} a minute)` } },
      schemas: {
        View: { type: "object", required: ["ok", "endpoint", "method"], description: "One commercial view. Read `status` first: AVAILABLE, or the reason it is not. A nested part with status NOT_AVAILABLE carries `why` and `available_when`.", properties: { ok: { const: true }, endpoint: { type: "string" }, method: { type: "string" }, status: { type: "string" }, item: { type: "string" }, limitations: { type: "array", items: { type: "string" } } } },
        Error: { type: "object", required: ["ok", "error"], properties: { ok: { const: false }, error: { type: "string", enum: V1_ERRORS.map((e) => e.code) }, message: text2, resetsAt: { type: "string" }, retryAfter: { type: "integer" } } },
        Check: {
          type: "object",
          required: ["ok", "market", "conclusion", "demand", "evidence", "limitations"],
          properties: {
            ok: { const: true },
            input: { type: "object", properties: { kind: { type: "string", enum: ["name", "store_link", "aliexpress"] }, phrase: { type: ["string", "null"] } } },
            market: { type: "string", enum: ["OPEN", "SATURATED", "BUZZ", "UNMEASURED"], description: "The results count against the radar's line, then the search signs. A label of two measurements, not a business conclusion." },
            verdict: text2,
            conclusion: { type: "object", properties: { state: { type: "string", enum: ["OBSERVED_SIGNAL", "INSUFFICIENT_DATA"] }, he: { type: "string" }, en: { type: "string" } } },
            demand: { type: "string", enum: ["BUYERS", "FEW", "ZERO", "NOT_MEASURED"] },
            evidence: { type: "array", items: evidence },
            method: { type: ["string", "null"] },
            limitations: { type: "array", items: { type: "string" } },
            measuredAt: { type: "string", format: "date-time" },
            remembered: { type: "boolean" },
            forecasts: { const: "paid_only" },
            usage,
          },
        },
        Answer: {
          type: "object",
          required: ["ok", "item", "method", "status"],
          description: "The same conclusion the site's check page shows, made by the same code. Sentences are Hebrew; programs read the codes beside them.",
          properties: {
            ok: { const: true },
            item: { type: "string" },
            method: { type: "string" },
            status: { type: "string", enum: ["ANSWERED", "STOPPED"] },
            role: { type: "string", enum: ["buy", "sell", "create", "import", "agent"] },
            language: { const: "he" },
            answer: { type: "object", properties: { tone: { type: "string", enum: ["good", "warn", "fair", "pending"] }, code: { type: ["string", "null"] }, basis: { type: ["string", "null"], enum: ["INFERENCE", "OBSERVED_SIGNAL", "INSUFFICIENT_DATA", null] }, title: { type: "string" }, line: { type: "string" }, missing: { type: "array", items: { type: "string" } }, next: { type: ["string", "null"] } } },
            lights: { type: "array", items: { type: "object", properties: { id: { type: "string", enum: ["price", "market", "direction"] }, tone: { type: "string" }, label: { type: "string" }, text: { type: "string" } } } },
            stage: { type: "object", description: "The radar's stage of the item's kind; measured false when the radar did not measure that kind", properties: { measured: { type: "boolean" }, code: { type: ["string", "null"] }, he: { type: "string" }, en: { type: "string" }, kind: { type: ["string", "null"] }, by: { type: ["string", "null"], enum: ["ITEM_ON_RADAR", "TITLE_WORDS", null] } } },
            support: { type: ["object", "null"], description: "What the answer rests on and what is still missing. PARTIAL or NOT_ENOUGH_DATA: do not read the title as a whole conclusion.", properties: { state: { type: "string", enum: ["FULL", "PARTIAL", "NOT_ENOUGH_DATA"] }, based_on: { type: "array", items: { type: "string" } }, missing: { type: "array", items: { type: "string" } }, he: { type: "array", items: { type: "string" } } } },
            evidence_coverage: { type: "object", description: "A count of the measurements that were measured, not a grade of their quality", properties: { measured: { type: "integer" }, of: { type: "integer" }, he: { type: "string" }, en: { type: "string" }, parts: { type: "array", items: { type: "object", properties: { id: { type: "string" }, measured: { type: "boolean" } } } } } },
            links: { type: "object", properties: { history: { type: "string" }, proofs: { type: "string" }, follow: { type: "string" }, page: { type: "string" } } },
            limitations: { type: "array", items: { type: "string" } },
            measuredAt: { type: ["string", "null"], format: "date-time" },
            remembered: { type: "boolean" },
            usage,
          },
        },
        Passport: {
          type: "object",
          required: ["ok", "item", "status", "limitations"],
          properties: {
            ok: { const: true },
            item: { type: "string" },
            status: { type: "string", enum: ["IN_MEMORY", "NOT_IN_MEMORY"] },
            identity: { type: "object", properties: { by: { const: "store_item_number" }, certainty: { const: "EXACT_LISTING" }, merged: { const: false } } },
            first_read_by_radar: { type: "string", format: "date" },
            last_read_by_radar: { type: "string", format: "date" },
            days_read: { type: "integer" },
            price_ils: { type: ["object", "null"], properties: { low: { type: "number" }, high: { type: "number" }, usual: { type: "number" }, last: { type: "number" }, last_day: { type: "string" }, readings: { type: "integer" }, kind: { const: "VERIFIED_FACT" }, status: { type: "string" } } },
            demand: { type: ["object", "null"], properties: { state_at_last_reading: { type: "string", enum: ["BUYERS", "FEW", "ZERO"] }, readings: { type: "integer" }, change_between_first_and_last_reading: { type: ["object", "null"] }, kind: { const: "VERIFIED_FACT" }, status: { type: "string" } } },
            memory: { type: "object", properties: { first_day: { type: "string" }, last_day: { type: "string" }, updated_at: { type: "string" } } },
            limitations: { type: "array", items: { type: "string" } },
            usage,
          },
        },
      },
    },
  };
}

const HOUR = 3_600_000;

// The hunter's own eight statuses as the run reports them (state-guard.mjs statusOf). The server keeps only these
// words and a few counts: never a name, an item number or a log line.
export const HUNTER_STATUS_KEYS = Object.freeze(["TECHNICAL_STATUS", "FORECAST_SHEET_STATUS", "ORDERS_COVERAGE", "WORLD_COVERAGE", "SOURCE_HEALTH", "SIGNATURE_STATUS", "DATA_COMPLETENESS", "BUSINESS_STATUS"]);
const STATUS_WORD = /^[A-Z_]{2,24}$/;
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const count = (n) => (Number.isSafeInteger(n) && n >= 0 && n < 1e7 ? n : null);
/** What the hunter's run may report (pure): the cleaned record, or null when it is not one. */
export function cleanHunterStatus(body, { now = Date.now() } = {}) {
  if (!body || typeof body !== "object" || !DAY.test(String(body.day || ""))) return null;
  const st = {};
  for (const k of HUNTER_STATUS_KEYS) { const v = String(body.statuses?.[k] || ""); if (!STATUS_WORD.test(v)) return null; st[k] = v; }
  const run = /^\d{6,14}$/.test(String(body.run || "")) ? String(body.run) : null;
  return {
    day: body.day, statuses: st, run, event: /^[a-z_]{3,20}$/.test(String(body.event || "")) ? body.event : null,
    sheet: body.sheet === true, ordersDue: count(body.ordersDue), worldDue: count(body.worldDue), birthsDue: count(body.birthsDue),
    box: { asked: count(body.box?.asked), answered: count(body.box?.answered) },
    reportedAt: new Date(now).toISOString(),
  };
}

const ageHours = (iso, now) => { const t = Date.parse(iso || ""); return Number.isFinite(t) ? Math.round(((now - t) / HOUR) * 10) / 10 : null; };
/**
 * The owner's control view (pure): four areas apart — the key API, the product memory, the hunter's last morning,
 * and the backups with the running version. There is no single score: each area says its own state, and a
 * missing record is MISSING or NOT_REPORTED, never zero and never green.
 */
export function controlView({ keys = null, usage = null, index = null, hunter = null, mirror = null, restore = null, bundle = serverBundle(), now = Date.now() } = {}) {
  const list = keys && typeof keys === "object" ? Object.values(keys).filter(Boolean) : null;
  const live = list ? list.filter((k) => !k.revokedAt) : null;
  const updated = Date.parse(index?.coverage?.updatedAt || "");
  const ageH = Number.isFinite(updated) ? Math.round(((now - updated) / HOUR) * 10) / 10 : null;
  const memoryState = !index ? "MISSING" : ageH === null ? "UNKNOWN" : ageH <= 30 ? "FRESH" : "STALE";
  const used = usage?.keys && typeof usage.keys === "object" ? Object.values(usage.keys).reduce((a, n) => a + (Number(n) || 0), 0) : 0;
  const hAge = ageHours(hunter?.reportedAt, now);
  const hunterView = hunter?.statuses ? { state: hAge !== null && hAge <= 30 ? "REPORTED" : "STALE", day: hunter.day, statuses: hunter.statuses, sheet: hunter.sheet === true, ordersDue: hunter.ordersDue ?? null, worldDue: hunter.worldDue ?? null, birthsDue: hunter.birthsDue ?? null, box: hunter.box || null, run: hunter.run || null, reportedAt: hunter.reportedAt, ageHours: hAge } : { state: "NOT_REPORTED" };
  // The backups: four answers apart (supabase/ops/mirror/health.js) — is the report fresh, did the source's listings
  // answer, is every promised file in the second home, and what has a restore really proven. No count is cut.
  const backups = mirrorHealth({ status: mirror, restore, now });
  const business = hunterView.statuses?.BUSINESS_STATUS;
  const view = controlBody();
  // One light per area with its evidence; no score for all (controlLights.js).
  return { ...view, ...controlLights(view, { now }) };
  function controlBody() { return {
    ok: true,
    at: new Date(now).toISOString(),
    keys: list ? { live: live.length, revoked: list.length - live.length, usedLast24h: live.filter((k) => now - Date.parse(k.lastUsedAt || "") < 24 * HOUR).length } : { state: "NONE_CREATED", live: 0, revoked: 0, usedLast24h: 0 },
    usageToday: { day: usage?.day || null, answers: used, storeReadings: Number(usage?.total) || 0, storeReadingsCap: FREE_KEY.globalPerDay, perKeyCap: FREE_KEY.perDay },
    memory: index ? { state: memoryState, listings: Number(index.items) || 0, firstDay: index.coverage?.firstDay || null, lastDay: index.coverage?.lastDay || null, updatedAt: index.coverage?.updatedAt || null, ageHours: ageH, slot: index.slot || null, previousSlot: index.previousSlot || null } : { state: "MISSING" },
    hunter: hunterView,
    backups,
    versions: { serverBundle: bundle || null, api: API_V1.version },
    attention: [
      ...(memoryState === "STALE" ? ["memory_stale: the product memory was last sent more than 30 hours ago"] : []),
      ...(memoryState === "MISSING" ? ["memory_missing: the serving copy of the product memory is absent"] : []),
      ...((Number(usage?.total) || 0) >= FREE_KEY.globalPerDay ? ["store_readings_cap_reached"] : []),
      ...(hunterView.state === "NOT_REPORTED" ? ["hunter_not_reported: the hunter's run has not reported its result to the server yet"] : []),
      ...(hunterView.state === "STALE" ? ["hunter_stale: the hunter's last report is older than 30 hours"] : []),
      ...(business && business !== "COMPLETE" && business !== "PARTIAL" ? [`hunter_${business.toLowerCase()}: the hunter's last morning did not complete`] : []),
      ...backups.attention,
    ],
  }; }
}
