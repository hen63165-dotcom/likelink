// ⏱️ The hunter's recovery check (14.12; the owner: "repair the hunter"). On 14.12 the morning run ended green
// with no race sheet: after the spark questions the suggestion host answered nothing for the rest of the run and
// for the pass 25 minutes later (run 49227088225). The race's own rule already says "the day's next run writes
// it", and on 13.12 the next run was GitHub's late evening duplicate, by luck. This makes the next run a planned
// one: the workflow's two scheduled passes ask here first whether today's business result is still incomplete.
//   node scripts/radar-v3/recover.mjs <radar state dir> <hunter out dir>
// It reads only (the radar's unpacked state and the hunter's own encrypted state), asks no source, changes no
// rule, no candidate and no sheet: a pass that follows is the same run.mjs, which keeps every reading already
// made, asks no spark seed twice and never rewrites a sealed sheet.
import { existsSync, readFileSync, appendFileSync } from "node:fs";
import { join } from "node:path";
import { openAny, stateKeys } from "../catalog/radar-state.mjs";
import { HUNTER_STATE, businessOf, loadState, readingDay } from "./run.mjs";

/** Pure: does today still need a pass? { need, why, day, business } */
export function recoveryOf({ pool, mine, now = Date.now() }) {
  const day = readingDay(pool || {});
  const calendar = [new Date(now).toISOString().slice(0, 10), new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jerusalem" }).format(new Date(now))];
  if (!day) return { need: false, why: "NO_READING", day: null, business: null };
  if (!calendar.includes(day)) return { need: false, why: "READING_NOT_TODAY", day, business: null };
  if (!mine) return { need: false, why: "NO_HUNTER_STATE", day, business: null };
  const business = businessOf(mine, day);
  return business.complete ? { need: false, why: "COMPLETE", day, business } : { need: true, why: "INCOMPLETE", day, business };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const [dir = "hunter-in", out = "hunter-out"] = process.argv.slice(2);
  let res;
  try {
    const state = loadState(dir);
    const file = join(out, HUNTER_STATE);
    const mine = existsSync(file) ? JSON.parse(openAny(readFileSync(file), stateKeys(process.env)).files["hunter.json"]) : null;
    res = recoveryOf({ pool: state.pool, mine });
  } catch (e) {
    // Unreadable is never "complete": the pass is skipped and the reason is said.
    console.log(`::warning title=Hunter recovery::the check could not read the state (${String(e.message).slice(0, 80)}): no pass`);
    res = { need: false, why: "UNREADABLE" };
  }
  const b = res.business;
  console.log(`hunter recovery check: ${res.why}${res.day ? ` · reading of ${res.day}` : ""}${b ? ` · race sheet ${b.sheet ? "written" : "NOT written"} · race world grades still due ${b.worldDue} · births' world readings still due ${b.birthsDue} · race orders still due ${b.ordersDue} · spark seeds left ${b.sparksLeft ?? 0}` : ""} → ${res.need ? "one recovery pass now" : "no pass"}`);
  if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `skip=${res.need ? "0" : "1"}\n`);
}
