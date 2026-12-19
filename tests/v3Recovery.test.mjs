// ⏱️ The hunter's planned recovery pass and its separate statuses (14.12, after run 49227088225: a green run with
// no race sheet, the suggestion host refusing after the spark questions, the pass 25 minutes later refused too).
// What must hold: the check only reads; a pass is asked only for today's reading and only while the business
// result is incomplete; an unread state is never "complete"; the order of the hunt itself is untouched (the race's
// candidates come after the sparks, as sealed); and a green run with something missing never reads as COMPLETE.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { recoveryOf } from "../scripts/radar-v3/recover.mjs";
import { businessText, statusLine, statusOf } from "../scripts/radar-v3/state-guard.mjs";

const NOW = Date.parse("2026-12-14T10:23:00Z");
const pool = (day) => ({ a: { seen: day }, b: { seen: "2026-12-01" } });
const sheetOf = (d) => ({ race: { sheets: [{ d, picks: [] }] } });

test("a recovery pass is asked only for today's reading and only while the day's result is incomplete", () => {
  assert.deepEqual([recoveryOf({ pool: pool("2026-12-14"), mine: { race: { sheets: [] } }, now: NOW }).need, recoveryOf({ pool: pool("2026-12-14"), mine: { race: { sheets: [] } }, now: NOW }).why], [true, "INCOMPLETE"]);
  const done = recoveryOf({ pool: pool("2026-12-14"), mine: sheetOf("2026-12-14"), now: NOW });
  assert.deepEqual([done.need, done.why], [false, "COMPLETE"]);
  // Yesterday's reading: the hunt waits for the morning's reading, a pass now would write yesterday's day.
  assert.equal(recoveryOf({ pool: pool("2026-12-13"), mine: { race: { sheets: [] } }, now: NOW }).why, "READING_NOT_TODAY");
  assert.equal(recoveryOf({ pool: {}, mine: null, now: NOW }).why, "NO_READING");
  // No hunter state is never read as an empty history to start from.
  assert.deepEqual([recoveryOf({ pool: pool("2026-12-14"), mine: null, now: NOW }).need, recoveryOf({ pool: pool("2026-12-14"), mine: null, now: NOW }).why], [false, "NO_HUNTER_STATE"]);
  // Israel's calendar counts too (a reading dated by the Israel day just after UTC midnight).
  assert.equal(recoveryOf({ pool: pool("2026-12-15"), mine: { race: { sheets: [] } }, now: Date.parse("2026-12-14T22:30:00Z") }).need, true);
});

test("the morning of 14.12 as the run wrote it: a green run, BLOCKED by the source, no sheet, nothing said as complete", () => {
  const b = { day: "2026-12-14", sheet: false, ordersDue: 1, worldDue: 0, birthsDue: 3, complete: false, box: { asked: 4163, answered: 4101, codes: { SOURCE_NOT_PERMITTED: 35 } }, store: { answered: 18, empty: 1, refused: {} } };
  const s = statusOf(b);
  assert.equal(s.TECHNICAL_STATUS, "COMPLETE");
  assert.equal(s.FORECAST_SHEET_STATUS, "BLOCKED");
  assert.equal(s.SOURCE_HEALTH, "BLOCKED");
  assert.equal(s.ORDERS_COVERAGE, "PARTIAL");
  assert.equal(s.WORLD_COVERAGE, "INCOMPLETE");
  assert.equal(s.SIGNATURE_STATUS, "NO_SHEET");
  assert.equal(s.BUSINESS_STATUS, "BLOCKED");
  assert.deepEqual(s.missing, ["today's race sheet", "1 order reading(s) due", "3 births' world reading(s) due"]);
  assert.equal(businessText(b).ok, false);
  assert.match(statusLine(b), /BUSINESS_STATUS BLOCKED .*missing: today's race sheet/);
});

test("complete for the pass, with an order reading still due, is PARTIAL and names it; nothing missing is COMPLETE", () => {
  const partial = statusOf({ sheet: true, ordersDue: 1, worldDue: 0, birthsDue: 0, complete: true, box: { codes: {} }, store: { refused: {} } });
  assert.deepEqual([partial.BUSINESS_STATUS, partial.ORDERS_COVERAGE, partial.DATA_COMPLETENESS, partial.SIGNATURE_STATUS], ["PARTIAL", "PARTIAL", "PARTIAL", "HASH_CREATED"]);
  assert.deepEqual(partial.missing, ["1 order reading(s) due"]);
  const full = statusOf({ sheet: true, ordersDue: 0, worldDue: 0, birthsDue: 0, complete: true, box: { codes: {} }, store: { refused: {} } });
  assert.deepEqual([full.BUSINESS_STATUS, full.DATA_COMPLETENESS, full.SOURCE_HEALTH], ["COMPLETE", "COMPLETE", "COMPLETE"]);
  assert.deepEqual(full.missing, []);
  // A timeout is a partial source, not a refusal.
  assert.equal(statusOf({ sheet: true, ordersDue: 0, worldDue: 0, birthsDue: 0, complete: true, box: { codes: { TIMEOUT: 2 } }, store: {} }).SOURCE_HEALTH, "PARTIAL");
  assert.equal(statusOf(null).BUSINESS_STATUS, "UNKNOWN");
});

test("the hunt's own order is as it was: due readings, then the sparks, then the doors, then the race", () => {
  const src = readFileSync("scripts/radar-v3/run.mjs", "utf8");
  const at = (s) => { const i = src.indexOf(s); assert.ok(i > 0, s); return i; };
  const order = [at("await raceDuePass("), at("await sparkPass("), at("await storyPass("), at("await racePass(")];
  assert.deepEqual(order, [...order].sort((a, b) => a - b));
  // The race still receives the doors' names the sparks feed (the sealed candidate pool).
  assert.match(src.slice(at("await racePass("), at("await racePass(") + 300), /doorNames/);
});

test("wired: two scheduled passes, the check first, the studies and the 25-minute pass stay the morning's", () => {
  const wf = readFileSync(".github/workflows/radar-v3.yml", "utf8");
  assert.match(wf, /schedule:\n\s+- cron: "23 10 \* \* \*"\n\s+- cron: "23 14 \* \* \*"/);
  // Changed 14.12 (evening): GitHub's schedule fired neither pass, so the database may start one with the input
  // pass=recovery (supabase/ops/hunter_recover.sql); such a run is treated exactly like a scheduled pass.
  assert.match(wf, /id: rec\n\s+if: \$\{\{ \(github\.event_name == 'schedule' \|\| inputs\.pass == 'recovery'\) \}\}/);
  assert.doesNotMatch(wf.replace(/\(github\.event_name [!=]= 'schedule' (\|\||&&) inputs\.pass [!=]= 'recovery'\)/g, ""), /github\.event_name [!=]= 'schedule'/, "no condition reads the schedule alone");
  assert.ok(wf.includes("node scripts/radar-v3/recover.mjs hunter-in hunter-out"));
  assert.ok(wf.includes('echo "skip=1" >> "$GITHUB_OUTPUT"; exit 0'), "a radar running, or an unreadable answer, is no pass");
  const step = (name) => wf.slice(wf.indexOf(`- name: ${name}`), wf.indexOf("- name:", wf.indexOf(`- name: ${name}`) + 10));
  for (const n of ["The hunt", "Keep (encrypted files only)", "The morning's business result"]) assert.ok(step(n).includes("steps.rec.outputs.skip != '1'"), n);
  for (const n of ["A second, quieter pass", "The campaign study", "The promotion-money study", "The launch door", "The customs echo"]) assert.ok(step(n).includes("(github.event_name != 'schedule' && inputs.pass != 'recovery')"), n);
  // The check reads only: no upload, no network source, no write but the step's own output.
  const rec = readFileSync("scripts/radar-v3/recover.mjs", "utf8");
  assert.doesNotMatch(rec, /fetch\(|writeFileSync|gh release|upload/);
});

// 14.12, an outside audit of run 49275476747: one line said "hunter business result: COMPLETE" and the next
// BUSINESS_STATUS PARTIAL (one order reading was still due). The word after the day is now statusOf's own, in the
// run's log, the report, the annotation and the control view; whether a second pass is needed is said apart.
test("one word for the business result: the line says BUSINESS_STATUS, and the second pass is a separate statement", () => {
  const b = { day: "2026-12-14", sheet: true, ordersDue: 1, worldDue: 0, birthsDue: 0, complete: true, box: { asked: 966, answered: 966, codes: {} }, store: { answered: 164, empty: 9, refused: {} } };
  const t = businessText(b);
  assert.equal(statusOf(b).BUSINESS_STATUS, "PARTIAL");
  assert.match(t.line, /^hunter business result 2026-12-14: PARTIAL · race sheet written · /);
  assert.match(t.line, / · second pass not needed$/);
  assert.doesNotMatch(t.line, /: COMPLETE/);
  assert.equal(t.ok, true, "nothing a second pass could complete");
  const full = businessText({ ...b, ordersDue: 0 });
  assert.match(full.line, /: COMPLETE · /);
  const none = businessText({ ...b, sheet: false, complete: false });
  assert.match(none.line, /: INCOMPLETE · race sheet NOT written .* · second pass needed$/);
  // The run's own log line is this same function's line.
  const run = readFileSync("scripts/radar-v3/run.mjs", "utf8");
  assert.match(run, /log\(businessText\(businessRecord\)\.line\);/);
  assert.doesNotMatch(run, /business\.complete \? "COMPLETE" : "INCOMPLETE"/);
});

// 19.12: spark seeds the pass's question budget left unread today keep the day incomplete, so the day's later
// (scheduled or recovery) pass reads them; seeds of another day never count.
test("spark seeds left for a later pass keep the day incomplete; another day's never count", async () => {
  const { businessOf } = await import("../scripts/radar-v3/run.mjs");
  const today = "2026-12-19";
  const base = { race: { sheets: [{ d: today, picks: [] }] }, birth: { book: {} } };
  assert.equal(businessOf({ ...base, sparks: { left: { d: today, n: 12 } } }, today).complete, false);
  assert.equal(businessOf({ ...base, sparks: { left: { d: today, n: 12 } } }, today).sparksLeft, 12);
  assert.equal(businessOf({ ...base, sparks: { left: { d: "2026-12-18", n: 12 } } }, today).complete, true);
  assert.equal(businessOf({ ...base, sparks: { left: { d: today, n: 0 } } }, today).complete, true);
});
