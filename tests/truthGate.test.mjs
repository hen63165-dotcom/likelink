// The truth gate (the owner, 22.12): it looks for every way the yes could be wrong before it answers. Unread is
// never a pass; one refuter is enough for a no; a yes needs all of them read; the follow-up never edits an answer.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { QUESTIONS, followUp, truthGate } from "../src/lib/decision/truthGate.js";

const now = Date.UTC(2026, 11, 22, 8);

test("buy: a yes only with every refuter read and none refuting", () => {
  const yes = truthGate("buy", { identity: "CLEAN", priceAgeHours: 3, deal: "LOWER" }, { now, measuredAt: now - 3 * 3600e3 });
  assert.equal(yes.status, "RECOMMENDED");
  assert.equal(yes.certificate.read, 3);
  assert.equal(yes.certificate.recheckOn, "2026-12-23");
  assert.equal(yes.certificate.measuredAt, "2026-12-22T05:00:00.000Z");
});

test("one refuter is a no, and it is named with its instrument", () => {
  const no = truthGate("buy", { identity: "CLEAN", priceAgeHours: 3, deal: "HIGHER" }, { now });
  assert.equal(no.status, "NOT_RECOMMENDED");
  assert.deepEqual(no.because.map((b) => [b.id, b.source]), [["price_vs_usual", "price record"]]);
  assert.equal(truthGate("deal", { priceAgeHours: 1, deal: "RAISED" }, { now }).status, "NOT_RECOMMENDED");
  assert.equal(truthGate("sell", { identity: "CLEAN", market: "SATURATED", pace: "RISING", profit: "POSITIVE" }, { now }).status, "NOT_RECOMMENDED");
});

test("unread is never a pass: a short record, a stale price or a missing cost is MISSING_INFO, with the missing facts named", () => {
  const a = truthGate("buy", { identity: "CLEAN", priceAgeHours: 3, deal: "SHORT" }, { now });
  assert.equal(a.status, "MISSING_INFO");
  assert.deepEqual(a.certificate.missing, ["price_vs_usual"]);
  assert.equal(truthGate("buy", { identity: "CLEAN", priceAgeHours: 80, deal: "LOWER" }, { now }).status, "MISSING_INFO");
  const s = truthGate("sell", { identity: "CLEAN", market: "OPEN", pace: "RISING" }, { now });
  assert.equal(s.status, "MISSING_INFO");
  assert.deepEqual(s.certificate.missing, ["profit"]);
  assert.equal(truthGate("sell", {}, { now }).certificate.read, 0);
});

test("a refuter outranks a missing fact: a known no is said even when other facts are unread", () => {
  const r = truthGate("sell", { market: "BUZZ" }, { now });
  assert.equal(r.status, "NOT_RECOMMENDED");
  assert.deepEqual(r.because.map((b) => b.id), ["market_open"]);
});

test("exhaustive: over every combination of states, a yes never has an unread or refuting refuter", () => {
  const states = { identity: [undefined, "CLEAN", "REFUSED"], priceAgeHours: [undefined, 1, 100], deal: [undefined, "REAL_LOW", "LOWER", "SAME", "HIGHER", "RAISED", "DROPPED", "SHORT", "UNTRACKED"], market: [undefined, "OPEN", "SATURATED", "BUZZ", "UNMEASURED"], pace: [undefined, "RISING", "FLAT", "COOLING"], profit: [undefined, "POSITIVE", "LOSS"] };
  const keys = Object.keys(states);
  let n = 0, yes = 0;
  const walk = (i, f) => {
    if (i === keys.length) {
      for (const q of Object.keys(QUESTIONS)) {
        const r = truthGate(q, f, { now }); n++;
        const st = r.certificate.refuters.map((x) => x.state);
        if (r.status === "RECOMMENDED") { yes++; assert.ok(st.every((s) => s === "HOLDS")); }
        if (st.includes("REFUTES")) assert.equal(r.status, "NOT_RECOMMENDED");
        else if (st.includes("UNREAD")) assert.equal(r.status, "MISSING_INFO");
      }
      return;
    }
    for (const v of states[keys[i]]) walk(i + 1, v === undefined ? f : { ...f, [keys[i]]: v });
  };
  walk(0, {});
  assert.ok(n > 5000 && yes > 0);
});

test("the follow-up grades an answer by a later reading and never edits it", () => {
  const first = truthGate("deal", { priceAgeHours: 2, deal: "LOWER" }, { now });
  const frozen = JSON.stringify(first);
  const held = followUp(first, { priceAgeHours: 1, deal: "REAL_LOW" }, { now: now + 86400e3 });
  assert.equal(held.outcome, "HELD");
  const changed = followUp(first, { priceAgeHours: 1, deal: "HIGHER" }, { now: now + 86400e3 });
  assert.equal(changed.outcome, "CHANGED");
  assert.equal(changed.changedBy[0].id, "under_usual");
  assert.equal(followUp(first, {}, { now: now + 86400e3 }).outcome, "UNREAD");
  assert.equal(JSON.stringify(first), frozen);
});

test("a bad call is refused; the module measures nothing and holds no number of its own beyond the 48-hour freshness the site already uses", () => {
  assert.equal(truthGate("fly", {}, { now }).status, "INVALID");
  assert.equal(truthGate("buy", {}, {}).status, "INVALID");
  const src = fs.readFileSync("src/lib/decision/truthGate.js", "utf8");
  assert.ok(!/fetch\(|import .* from/.test(src));
});
