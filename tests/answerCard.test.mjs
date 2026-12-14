// The answer card (14.12, the owner's drawing: a stage, the quality of the evidence, one sentence, history /
// proofs / follow, "and the same answer as data for an outside system that holds your key").
// What must hold: the page and the API read ONE function, so they can never say two conclusions; the "evidence
// coverage" is a count of measured readings, never a grade; a stage appears only when the radar measured the
// item's kind; the API sees the radar's board as a visitor without a subscription sees it; a second ask inside
// the remembered window reads the store nothing; nothing new decides anything.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { ANSWER, answerCard, answerLinks, evidenceCoverage, publicAnswer, stageOf } from "../src/lib/growth/answerCard.js";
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
  for (const role of ANSWER.roles) for (const [deal, hype, weekPct] of [[null, null, null], [DEAL_LOW, HYPE, 14], [DEAL_LOW, HYPE, -9], [{ state: "HIGHER", now: 30, usual: 25, vsUsual: 20, since: "2026-11-20" }, { ...HYPE, demand: "ZERO" }, null]]) {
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
  return { kv, calls, call, tick: (ms) => { clock += ms; } };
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
  assert.match(page, /import \{ answerCard \} from "\.\.\/\.\.\/lib\/growth\/answerCard\.js";/);
  assert.match(page, /const a = answerCard\(\{ verdict: report\.verdict, deal: deal \? deal\.verdict : null, hype, weekPct: pace, role, radar \}\);/);
  for (const mark of ['data-answer="stage"', 'data-answer="coverage"', 'data-answer="actions"', ">היסטוריה<", ">הוכחות<", ">מעקב<", 'id="magic-price-record"']) assert.ok(page.includes(mark), mark);
  const handler = readFileSync("api/_utils/keysHandler.mjs", "utf8");
  assert.match(handler, /publicAnswer\(answerCard\(\{ \.\.\.read, role \}\)/);
});
