// The answer card (14.12, the owner's drawing: a stage, the quality of the evidence, one sentence, history /
// proofs / follow, "and the same answer as data for an outside system that holds your key").
// What must hold: the page and the API read ONE function, so they can never say two conclusions; the "evidence
// coverage" is a count of measured readings, never a grade; a stage appears only when the radar measured the
// item's kind; the API sees the radar's board as a visitor without a subscription sees it; a second ask inside
// the remembered window reads the store nothing; nothing new decides anything.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { ANSWER, answerCard, answerLinks, evidenceCoverage, historyView, proofRows, publicAnswer, stageOf } from "../src/lib/growth/answerCard.js";
import { oneAnswer } from "../src/lib/growth/oneAnswer.js";
import { V1_PATHS, aboutV1, API_ORIGIN } from "../src/lib/keys/apiV1.js";
import { RADAR_PRICES } from "../src/lib/growth/radarPlans.js";
import { KEYS_KEY, USAGE_KEY, createKeysHandler, hashKey } from "../api/_utils/keysHandler.mjs";

const NOW = Date.parse("2026-12-14T10:00:00Z"); // outside the radar's morning window
const ITEM = "1005007382224504";
const KEY = `llf_${"k".repeat(43)}`;
const HYPE = { level: "KNOWN", phrase: "soap dispenser", listings: 5400, line: 2000, buzz: [], demand: "BUYERS", lines: [], measuredAt: new Date(NOW).toISOString() };
const DEAL_LOW = { state: "LOWER", now: 20, usual: 25, since: "2026-11-20", vsUsual: -20 };
const RADAR = { id: "c1", he: "מתקן סבון", stage: "RISING", stageHe: "עולה", match: "item", item: { weekPct: 14 } };

test("evidence coverage is a count of what was measured: five readings, a missing one never counted", () => {
  const none = evidenceCoverage({});
  assert.deepEqual([none.measured, none.of], [0, 5]);
  assert.deepEqual(none.parts.map((p) => p.id), ["price_record", "results", "search_signs", "demand", "direction"]);
  const all = evidenceCoverage({ deal: DEAL_LOW, hype: HYPE, weekPct: 14 });
  assert.deepEqual([all.measured, all.of], [5, 5]);
  assert.equal(all.he, "כיסוי הראיות: 5 מתוך 5 מדידות נמדדו");
  // A price the radar only started to record, a hype reading still on its way and a name shared with another
  // kind are not measurements.
  assert.equal(evidenceCoverage({ deal: { state: "SHORT" } }).measured, 0);
  assert.equal(evidenceCoverage({ deal: { state: "UNTRACKED" } }).measured, 0);
  assert.equal(evidenceCoverage({ hype: { level: "MEASURING", lines: [] } }).measured, 0);
  assert.equal(evidenceCoverage({ hype: { ...HYPE, level: "OTHER_KIND", demand: undefined } }).measured, 0);
  // A name check: results and search signs, nothing of the item's own.
  assert.equal(evidenceCoverage({ hype: { ...HYPE, demand: undefined } }).measured, 2);
  // No grade, score or quality word anywhere in it.
  assert.doesNotMatch(JSON.stringify(all), /score|grade|quality|ציון|איכות|בינונית|גבוהה|נמוכה/i);
});

test("the stage is the radar's own, and only when the radar measured the item's kind", () => {
  for (const r of [null, {}, { stage: "UNVERIFIED", stageHe: "נמדד" }, { stage: "RISING" }]) {
    const s = stageOf(r);
    assert.equal(s.measured, false);
    assert.equal(s.code, null);
    assert.equal(s.he, "השלב עוד בדרך למדידה");
  }
  const s = stageOf(RADAR);
  assert.deepEqual([s.measured, s.code, s.by, s.kind], [true, "RISING", "ITEM_ON_RADAR", "מתקן סבון"]);
  assert.equal(s.he, "שלב הסוג ברדאר: עולה (מתקן סבון)");
  const t = stageOf({ ...RADAR, match: "title" });
  assert.equal(t.by, "TITLE_WORDS");
  assert.ok(t.he.includes("לפי שם המוצר"));
});

test("the card is oneAnswer's conclusion, unchanged, for every role; a stopped item has no card", () => {
  // "agent" (18.12) is read from the buyer's and the seller's cards, never a conclusion of oneAnswer's own; it has its test below.
  for (const role of ANSWER.roles.filter((r) => r !== "agent")) for (const [deal, hype, weekPct] of [[null, null, null], [DEAL_LOW, HYPE, 14], [DEAL_LOW, HYPE, -9], [{ state: "HIGHER", now: 30, usual: 25, vsUsual: 20, since: "2026-11-20" }, { ...HYPE, demand: "ZERO" }, null]]) {
    const one = oneAnswer({ deal, hype, weekPct, role });
    const card = answerCard({ deal, hype, weekPct, role, radar: RADAR });
    for (const k of Object.keys(one)) assert.deepEqual(card[k], one[k], `${role}: ${k}`);
    assert.equal(card.role, role);
  }
  assert.equal(answerCard({ verdict: "STOP" }), null);
  assert.equal(answerCard({ role: "nonsense" }).role, "buy");
  assert.equal(publicAnswer(null, { itemId: ITEM }).status, "STOPPED");
});

test("the public words say what is: none of the new Hebrew lines holds a negative word, a promise or a grade", () => {
  const src = readFileSync("src/lib/growth/answerCard.js", "utf8");
  const hebrew = [...src.matchAll(/he: [`"]([^`"]+)[`"]/g)].map((m) => m[1]);
  assert.ok(hebrew.length >= 7);
  for (const line of hebrew) assert.doesNotMatch(line, /(^|[\s(])(לא|אין|ללא|בטוח|מובטח)([\s,.)]|$)/, line);
});

function harness({ locked = false, board = true, hypeFails = false, at = NOW } = {}) {
  const kv = new Map();
  const calls = { check: 0, hype: 0, shard: 0 };
  kv.set(KEYS_KEY, { [hashKey(KEY)]: { id: "fk_test", userId: "u1", createdAt: "2026-12-14T00:00:00Z" } });
  if (board) kv.set("radar:board", { at: "2026-12-14", record: {}, concepts: [{ id: "soap-dispenser", he: "מתקן סבון", stage: "RISING", stageHe: "עולה", items: [ITEM], hot: { [ITEM]: ["HOT", 14] }, match: ["מתקן סבון"] }] });
  if (locked) kv.set("marketplace:settings", { radarAccess: { trial: true, trialDays: 7, startedAt: "2026-11-01T00:00:00Z" }, radarBilling: { enabled: true, approvedPrices: RADAR_PRICES, approvedAt: "2026-11-15T00:00:00Z" } });
  let clock = at;
  const magic = {
    check: async (link) => { calls.check += 1; assert.equal(link, `https://www.aliexpress.com/item/${ITEM}.html`); return { body: { ok: true, report: { verdict: "OK", item: { id: ITEM, title: "מתקן סבון אוטומטי", price: 20, currency: "ILS" } } } }; },
    hype: async () => { calls.hype += 1; if (hypeFails) throw new Error("store"); return { ok: true, hype: HYPE }; },
  };
  const handler = createKeysHandler({
    kvGet: async (k) => (kv.has(k) ? structuredClone(kv.get(k)) : null),
    kvSet: async (k, v) => { kv.set(k, structuredClone(v)); },
    verifyToken: async () => null, env: {}, now: () => clock, magic,
    fetchImpl: async (url) => {
      // The item's price shard, and the index of sealed price lists (the proofs' seal).
      if (/\/radar\/prices\/index\.json$/.test(String(url))) return { ok: true, json: async () => ({ seals: { "2026-12-12": { sha256: "cd".repeat(32) } } }) };
      calls.shard += 1;
      assert.match(String(url), /\/radar\/prices\/04\.json$/);
      return { ok: true, json: async () => ({ [ITEM]: [["2026-12-01", 25], ["2026-12-03", 25], ["2026-12-05", 25], ["2026-12-08", 25], ["2026-12-12", 25]] }) };
    },
  });
  const call = async (query, { auth = KEY, method = "GET" } = {}) => {
    const req = { method, url: `/api/store?mode=keys&op=answer${query}`, headers: auth ? { authorization: `Bearer ${auth}` } : {} };
    const res = { code: 200, headers: {}, body: null, status(c) { this.code = c; return this; }, setHeader(k, v) { this.headers[k.toLowerCase()] = v; }, json(o) { this.body = o; }, end() {} };
    await handler(req, res);
    return res;
  };
  return { kv, calls, call, handler, tick: (ms) => { clock += ms; } };
}

test("the API sends the page's own card: the same title, line, lights, stage and coverage for the same readings", async () => {
  const h = harness();
  for (const role of ANSWER.roles) {
    const res = await h.call(`&item=${ITEM}&role=${role}`);
    assert.equal(res.code, 200, JSON.stringify(res.body));
    const b = res.body;
    assert.deepEqual([b.ok, b.status, b.item, b.role, b.method, b.language], [true, "ANSWERED", ITEM, role, "answer-1", "he"]);
    // What the page would draw from the same readings: the radar's own price verdict for this series, the hype
    // reading, the item's weekly pace and the kind's stage from the board.
    const page = answerCard({ verdict: "OK", deal: b.lights.find((l) => l.id === "price") && (await import("../src/lib/growth/realDeal.js")).dealVerdict([["2026-12-01", 25], ["2026-12-03", 25], ["2026-12-05", 25], ["2026-12-08", 25], ["2026-12-12", 25]], { price: 20, today: "2026-12-14" }), hype: HYPE, weekPct: 14, role, radar: { stage: "RISING", stageHe: "עולה", he: "מתקן סבון", match: "item" } });
    assert.equal(b.answer.title, page.title);
    assert.equal(b.answer.line, page.line);
    assert.equal(b.answer.tone, page.tone);
    assert.deepEqual(b.lights, page.lights.map((l) => ({ id: l.id, tone: l.tone, label: l.label, text: l.text })));
    assert.deepEqual(b.stage, page.stage);
    assert.deepEqual([b.evidence_coverage.measured, b.evidence_coverage.of], [5, 5]);
  }
  // The buyer's answer rests on the price record; the seller's on the direction.
  assert.equal((await h.call(`&item=${ITEM}`)).body.answer.title, "שווה לקנות עכשיו");
  assert.equal((await h.call(`&item=${ITEM}&role=sell`)).body.answer.code, "RISING");
  // The links are the three buttons.
  const links = (await h.call(`&item=${ITEM}`)).body.links;
  assert.deepEqual(links, answerLinks({ itemId: ITEM, site: API_ORIGIN, api: API_ORIGIN }));
  assert.ok(links.history.endsWith(`/api/v1/passport?item=${ITEM}`) && links.proofs.endsWith("/audit") && links.follow.includes("/watch?u="));
  // No orders, rating, commission, seller or tracked link leaves the server.
  assert.doesNotMatch(JSON.stringify((await h.call(`&item=${ITEM}&role=sell`)).body), /s\.click|commission|evaluate_rate|lastest_volume|"orders"/);
});

test("one store reading for the three roles: a remembered answer asks the store nothing and still counts the answer", async () => {
  const h = harness();
  const first = await h.call(`&item=${ITEM}`);
  assert.equal(first.body.remembered, false);
  const again = await h.call(`&item=https://www.aliexpress.com/item/${ITEM}.html&role=create`);
  assert.equal(again.body.remembered, true);
  assert.deepEqual(h.calls, { check: 1, hype: 1, shard: 1 });
  assert.equal(again.body.measuredAt, first.body.measuredAt);
  const usage = h.kv.get(USAGE_KEY);
  assert.deepEqual([usage.keys.fk_test, usage.total], [2, 1]);
  assert.equal(again.body.usage.today, 2);
});

test("a visitor's board: behind the radar's lock the stage and the pace stay unmeasured, never borrowed", async () => {
  const locked = (await harness({ locked: true }).call(`&item=${ITEM}&role=sell`)).body;
  assert.equal(locked.stage.measured, false);
  assert.equal(locked.evidence_coverage.parts.find((p) => p.id === "direction").measured, false);
  assert.equal(locked.answer.code, "BUYERS");
  const none = (await harness({ board: false }).call(`&item=${ITEM}&role=sell`)).body;
  assert.equal(none.stage.he, "השלב עוד בדרך למדידה");
});

test("an unread hype reading is said as on its way (as the page does) and is not remembered", async () => {
  const h = harness({ hypeFails: true });
  const res = await h.call(`&item=${ITEM}&role=sell`);
  assert.equal(res.body.answer.code, "PENDING_MARKET");
  assert.equal(res.body.evidence_coverage.parts.find((p) => p.id === "results").measured, false);
  await h.call(`&item=${ITEM}&role=sell`);
  assert.equal(h.calls.check, 2);
});

test("the door's refusals: no key, a wrong role, no item, another method, the radar's morning", async () => {
  const h = harness();
  assert.equal((await h.call(`&item=${ITEM}`, { auth: null })).body.error, "key_required");
  assert.equal((await h.call(`&item=${ITEM}`, { auth: `llf_${"z".repeat(43)}` })).body.error, "invalid_key");
  assert.deepEqual([(await h.call(`&item=${ITEM}&role=owner`)).code, (await h.call(`&item=${ITEM}&role=owner`)).body.error], [400, "role_invalid"]);
  assert.equal((await h.call("&item=shoes")).body.error, "item_required");
  assert.equal((await h.call(`&item=${ITEM}`, { method: "POST" })).code, 405);
  assert.deepEqual(h.calls, { check: 0, hype: 0, shard: 0 });
  const morning = harness({ at: Date.parse("2026-12-14T06:00:00Z") });
  const res = await morning.call(`&item=${ITEM}`);
  assert.deepEqual([res.code, res.body.error], [503, "radar_morning"]);
  assert.equal(morning.calls.check, 0);
});

test("one address, described: the rewrite, the description, and the page draws the same function", () => {
  const vercel = JSON.parse(readFileSync("vercel.json", "utf8"));
  assert.equal(vercel.rewrites.find((x) => x.source === V1_PATHS.answer).destination, "/api/store?mode=keys&op=answer");
  assert.ok(aboutV1(API_ORIGIN).endpoints.some((e) => e.id === "answer"));
  const page = readFileSync("src/components/discover/magic.jsx", "utf8");
  assert.match(page, /import \{ answerCard, historyView, proofRows \} from "\.\.\/\.\.\/lib\/growth\/answerCard\.js";/);
  assert.match(page, /const a = answerCard\(\{ verdict: report\.verdict, deal: deal \? deal\.verdict : null, hype, weekPct: pace, role, radar \}\);/);
  for (const mark of ['data-answer="stage"', 'data-answer="coverage"', 'data-answer="actions"', ">היסטוריה<", ">הוכחות<", ">מעקב<", 'id="magic-price-record"']) assert.ok(page.includes(mark), mark);
  const handler = readFileSync("api/_utils/keysHandler.mjs", "utf8");
  assert.match(handler, /publicAnswer\(answerCard\(\{ \.\.\.read, role \}\)/);
});

// 14.12, an outside audit of the live card: "proofs" led to the general audit page, "history" to the price
// summary, and the seller's and the creator's answers read the same.
test("history is the listing's own, from the product memory; a listing outside the memory and an unreachable memory say so", () => {
  const passport = { ok: true, status: "IN_MEMORY", first_read_by_radar: "2026-11-13", last_read_by_radar: "2026-12-14", days_read: 32, price_ils: { low: 20.65, high: 25, usual: 23, last: 24.17, last_day: "2026-12-14", readings: 32, status: "MEASURED_VALUE" }, demand: { state_at_last_reading: "BUYERS", last_day: "2026-12-14", readings: 30, change_between_first_and_last_reading: { from: "2026-11-13", to: "2026-12-14", pct: 6.6 } } };
  const h = historyView(passport);
  assert.equal(h.state, "IN_MEMORY");
  assert.deepEqual(h.rows.map((r) => r.id), ["first_read", "last_read", "days_read", "price_usual", "price_range", "price_last", "price_readings", "demand", "demand_change"]);
  assert.equal(h.rows.find((r) => r.id === "price_range").value, "₪20.65 עד ₪25");
  assert.equal(h.rows.find((r) => r.id === "demand_change").value, "+6.6%");
  assert.equal(h.limits.length, 4);
  assert.equal(historyView({ ok: true, status: "NOT_IN_MEMORY" }).state, "NOT_IN_MEMORY");
  assert.equal(historyView(null).state, "UNAVAILABLE");
  // The order count itself never appears: a state and a change only.
  assert.doesNotMatch(JSON.stringify(h), /"orders"|\b\d{3,} הזמנות/);
  for (const v of [h, historyView({ ok: true, status: "NOT_IN_MEMORY" }), historyView(null)]) for (const line of [v.he, ...v.limits.slice(0, 0)]) assert.doesNotMatch(line, /(^|[\s(])(לא|אין|ללא)([\s,.)]|$)/, line);
});

test("proofs are this answer's own: one row per measurement with its source, time and a way to check; an unmeasured one is listed as on its way", () => {
  const rows = proofRows({ item: { price: 20, checkedAt: "2026-12-14T10:00:00Z" }, deal: DEAL_LOW, seal: { d: "2026-12-12", sha256: "cd".repeat(32) }, hype: HYPE, weekPct: null, radar: null, boardDay: "2026-12-14", pricesHome: "https://example.org/prices" });
  assert.deepEqual(rows.map((r) => [r.id, r.measured]), [["price_now", true], ["price_record", true], ["results", true], ["search_signs", true], ["demand", true], ["direction", false], ["stage", false]]);
  const rec = rows.find((r) => r.id === "price_record");
  assert.equal(rec.link, "https://example.org/prices/days/2026-12-12.txt");
  assert.equal(rec.sha256, "cd".repeat(32));
  assert.ok(rec.check.includes("cdcdcdcdcdcdcdcd"));
  for (const r of rows) { assert.ok(r.source && r.check, r.id); assert.doesNotMatch(`${r.he} ${r.source} ${r.check}`, /(^|[\s(])(לא|אין|ללא)([\s,.)]|$)/, r.id); }
  assert.equal(rows.find((r) => r.id === "results").value, "5,400 לשם ״soap dispenser״");
  assert.equal(proofRows({}).every((r) => r.measured === false), true);
});

test("the API's answer carries the same history and proofs, and the visitor's history door needs no key, asks the store nothing and is limited", async () => {
  const h = harness();
  h.kv.set("memory:serve:index", { version: "memory-serve-1", slot: "a", items: 1, coverage: { firstDay: "2026-11-06", lastDay: "2026-12-14" } });
  const { groupOf } = await import("../memory/lib/serve.js");
  h.kv.set(`memory:serve:a:${groupOf(ITEM)}`, { [ITEM]: { f: "2026-11-13", l: "2026-12-14", n: 32, p: [20.65, 25, 23, 24.17, "2026-12-14", 32], o: ["2026-11-13", 300, "2026-12-14", 320, 30] } });
  const b = (await h.call(`&item=${ITEM}&role=create`)).body;
  assert.equal(b.history.state, "IN_MEMORY");
  assert.equal(b.proofs.length, 7);
  assert.equal(b.proofs.find((r) => r.id === "price_record").sha256, "cd".repeat(32));
  assert.ok(b.answer.angle && b.answer.line.endsWith(b.answer.angle), "the creator's own angle");
  assert.notEqual(b.answer.line, (await h.call(`&item=${ITEM}&role=sell`)).body.answer.line);
  const visit = async (item, ip = "1.1.1.1") => { const req = { method: "GET", url: `/api/store?mode=keys&op=item-history&item=${item}`, headers: { "x-forwarded-for": ip } }; const res = { code: 200, headers: {}, body: null, status(c) { this.code = c; return this; }, setHeader() {}, json(o) { this.body = o; }, end() {} }; await h.handler(req, res); return res; };
  const before = { ...h.calls };
  const got = await visit(ITEM);
  assert.deepEqual([got.code, got.body.status, got.body.days_read], [200, "IN_MEMORY", 32]);
  h.kv.set(`memory:serve:a:${groupOf("999999999999")}`, { ...(h.kv.get(`memory:serve:a:${groupOf("999999999999")}`) || {}) });
  assert.equal((await visit("999999999999")).body.status, "NOT_IN_MEMORY");
  // A group the server cannot read is "unavailable", never "the listing is unknown".
  assert.equal((await visit("123456")).body.error, groupOf("123456") === groupOf(ITEM) || groupOf("123456") === groupOf("999999999999") ? undefined : "memory_group_unavailable");
  assert.equal((await visit("shoes")).code, 400);
  assert.deepEqual(h.calls, before, "the store is asked nothing");
  let last; for (let i = 0; i < 12; i += 1) last = await visit(ITEM, "2.2.2.2");
  assert.equal(last.code, 429);
  const page = readFileSync("src/components/discover/magic.jsx", "utf8");
  for (const mark of ['data-answer="history"', 'data-answer="proofs"', "op=item-history", "proofRows({ item: report.item", "historyView("]) assert.ok(page.includes(mark), mark);
});

// 14.12 (late; the owner: "the radar must know when it lacks the information to answer"): what the answer rests on
// and what is missing are said apart, on the page and to a key holder, from the same object.
test("the answer says what it rests on and what is missing; a conclusion with a missing measurement is PARTIAL", async () => {
  const { supportOf, evidenceCoverage, stageOf } = await import("../src/lib/growth/answerCard.js");
  const hype = { level: "EARLY", listings: 300, buzz: [], orders: "BUYERS" };
  const full = answerCard({ deal: { state: "SAME" }, hype, weekPct: 12, radar: { stage: "RISING", stageHe: "בעלייה", he: "x", match: "item" } });
  assert.equal(full.support.state, "FULL");
  const partial = answerCard({ deal: null, hype, weekPct: 12, radar: null });
  assert.equal(partial.support.state, "PARTIAL");
  assert.deepEqual(partial.support.missing.map((m) => m.id), ["price_record", "kind_stage"]);
  assert.match(partial.support.he.join("\n"), /מה זוהה: .+\nעל מה זה נשען: .+\nמה עוד חסר: .+\nההמלצה כרגע: להמשיך לעקוב/);
  const none = supportOf({ title: "השוק נמדד עכשיו" }, evidenceCoverage({}), stageOf(null));
  assert.equal(none.state, "NOT_ENOUGH_DATA");
  // The same object reaches the key holder, with codes a program reads.
  const pub = publicAnswer(partial, { itemId: "1" });
  assert.deepEqual([pub.support.state, pub.support.missing], ["PARTIAL", ["price_record", "kind_stage"]]);
  assert.ok(pub.limitations.some((l) => /support\.state PARTIAL/.test(l)));
  const page = readFileSync("src/components/discover/magic.jsx", "utf8");
  assert.ok(page.includes('data-answer="support"'));
  // Public wording: what IS.
  assert.doesNotMatch([...full.support.he, ...partial.support.he, ...none.he].join(" "), /(^|\s)(לא|אין|ללא)(\s|$)/);
});

// 15.12 (the owner, 14.12: "one source of truth — the site and the API say the same"): the history panel shows the
// listing's lifecycle stage computed by the very function /api/v1/lifecycle answers with.
test("the site's lifecycle stage is the API's: one function, Hebrew words only on top", async () => {
  const { lifecycleView } = await import("../src/lib/keys/commercial.js");
  const { lifecycleHe, STAGE_HE } = await import("../src/lib/growth/answerCard.js");
  const day = (i) => new Date(Date.parse("2026-12-01") + i * 86_400_000).toISOString().slice(0, 10);
  const mk = (pcts, state = "BUYERS", prices = null) => ({
    ok: true, status: "IN_MEMORY", item: "1005000000000001", first_read_by_radar: day(0), last_read_by_radar: day(pcts.length - 1), days_read: pcts.length,
    price_ils: { status: "MEASURED_VALUE", usual: 20, low: 18, high: 22, last: 20, last_day: day(pcts.length - 1), readings: pcts.length },
    demand: { state_at_last_reading: state, last_day: day(pcts.length - 1) },
    series: pcts.map((p, i) => ({ day: day(i), price_ils: prices ? prices[i] : 20, demand_state: state, demand_change_pct: i ? p : null })),
    memory: { last_day: day(pcts.length - 1) },
  });
  const cases = [mk([0, 3, 3, 3, 3, 3, 3, 3, 3, 3]), mk([0, -2, -2, -2, -2, -2, -2, -2, -2, -2]), mk([0, 0, 1, 0, -1, 0, 1, 0, 0, 0]), mk([0, 1]), { ok: true, status: "NOT_IN_MEMORY" }];
  for (const p of cases) {
    const api = lifecycleView(p), site = lifecycleHe(p);
    assert.equal(site.stage, api.stage);
    assert.equal(site.status, api.status);
    assert.equal(site.he.includes(STAGE_HE[api.stage]) || api.status !== "AVAILABLE", true);
    for (const line of [site.he, site.note, ...site.caveats]) assert.doesNotMatch(line, /(^|[\s(])(לא|אין|ללא)([\s,.)]|$)/, line);
  }
  assert.equal(lifecycleHe(cases[0]).stage, "EARLY_GROWTH");
  assert.equal(lifecycleHe(cases[1]).stage, "DECLINE");
  assert.equal(lifecycleHe(cases[2]).stage, "MATURITY");
  assert.equal(lifecycleHe(cases[3]).status, "TOO_SHORT");
  // historyView carries it; the order count still never appears.
  const h = historyView(cases[0]);
  assert.equal(h.lifecycle.stage, "EARLY_GROWTH");
  assert.doesNotMatch(JSON.stringify(h), /"orders"/);
});

test("18.12 importer and AI agent: the same measurements, no verdict of their own; the buyer's advice carries its record", async () => {
  const { agentCard } = await import("../src/lib/growth/answerCard.js");
  const { ADVICE_RECORD } = await import("../src/lib/growth/adviceRecord.js");
  // Importer: the seller's decision with an importer's title and next step.
  const sell = oneAnswer({ deal: DEAL_LOW, hype: HYPE, weekPct: 14, role: "sell" });
  const imp = answerCard({ deal: DEAL_LOW, hype: HYPE, weekPct: 14, role: "import" });
  assert.equal(imp.code, sell.code);
  assert.equal(imp.title, "הביקוש צומח השבוע");
  // Agent: recommendable only with every measurement and a good price; partial says what is missing.
  const partial = answerCard({ deal: DEAL_LOW, hype: HYPE, weekPct: null, role: "agent" });
  assert.equal(partial.agent.recommendable, false);
  assert.ok(partial.missing.length > 0);
  assert.equal(answerCard({ role: "agent" }).agent.state, "NOT_ENOUGH_DATA");
  assert.equal(answerCard({ verdict: "LOOK", deal: DEAL_LOW, role: "agent" }).agent.state, "CHECK_FIRST");
  assert.equal(agentCard({ verdict: "STOP" }), null);
  const pub = publicAnswer(partial, { itemId: ITEM });
  assert.equal(pub.role, "agent");
  assert.equal(pub.agent.recommendable, false);
  // The buyer's record: shown for "wait" and for a real deal, labelled a look back, equal to EXP-008's newest result.
  const wait = answerCard({ deal: { state: "HIGHER", now: 30, usual: 25, vsUsual: 20, since: "2026-11-20" }, role: "buy" });
  assert.match(wait.record.he, /בדיקה לאחור/);
  assert.equal(answerCard({ deal: DEAL_LOW, role: "sell" }).record, undefined, "the record is the buyer's advice's only");
  const exp = JSON.parse(readFileSync("research/experiments/EXP-008.json", "utf8"));
  const last = exp.results.at(-1);
  assert.equal(last.run.split(" ")[0], ADVICE_RECORD.run);
  for (const k of ["all", "saved", "cost", "flat"]) assert.equal(last.WAIT[k], ADVICE_RECORD.wait[k], k);
  assert.equal(last.WAIT.no_reading, ADVICE_RECORD.wait.noReading);
  assert.equal(last.DEAL.rose_by_7d_pct, ADVICE_RECORD.deal.rosePct);
  assert.equal(last.DEAL.waiting_instead_median_cost_pct, ADVICE_RECORD.deal.waitingCostPct);
});
