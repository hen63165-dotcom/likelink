// 📜 The upgrade rule, written before the results (radar-v3/lib/upgradeRule.js, docs/radar/UPGRADE-RULE.md; the owner,
// 5.12: "if there is something that makes the radar even safer and stronger, upgrade it now"). The rule that will
// choose the radar's picking rule after the freeze is written now, before any result, so nobody can pick the winner
// after seeing it. These tests pin its bytes until the reading day, and what it decides: a contender is proven only
// at both 3 and 7 days (more mornings won than lost against the simple ranking, p ≤ 0.05, a higher hit share);
// with none proven the pick is the simple ranking itself; the early pick needs the race's own rule at 7 and 14 days.
import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { UPGRADE_RULE, decisionLines, provenAt, upgradeDecision } from "../radar-v3/lib/upgradeRule.js";

const PINNED = {
  "radar-v3/lib/upgradeRule.js": "63ed80fff9037b9c968eb1ab7f3e0950834367de41aad9058acf2a159587b915",
  "docs/radar/UPGRADE-RULE.md": "69d4af1ad6a8e92fe0aadad1f4de9837ba43ea4958e9434e6fd69df652aefc74",
};

test("the rule keeps its bytes until the reading day", () => {
  const today = new Date().toISOString().slice(0, 10);
  if (today > UPGRADE_RULE.readOn) return;
  for (const [file, sha] of Object.entries(PINNED)) {
    const now = createHash("sha256").update(readFileSync(new URL(`../${file}`, import.meta.url))).digest("hex");
    assert.equal(now, sha, `${file} changed before ${UPGRADE_RULE.readOn}: the rule was written before the results and stays as it is`);
  }
  assert.equal(UPGRADE_RULE.writtenOn, "2026-12-05");
  assert.equal(UPGRADE_RULE.readOn, "2026-12-29");
});

const row = (h, over = {}) => ({
  h,
  rank: { hits: 22, of: 80, rate: 27.5 },
  noise: { hits: 14, of: 40, rate: 35 }, noiseDuel: { wins: 1, losses: 0, ties: 1, p: 1 },
  pick: { hits: 20, of: 79, rate: 25.3 }, pickDuel: { wins: 0, losses: 2, ties: 2, p: 0.5 },
  leader: { hits: 6, of: 20, rate: 30 }, leaderDuel: { wins: 0, losses: 0, ties: 1, p: null },
  lps: { hits: 6, of: 20, rate: 30 }, lpsDuel: { wins: 0, losses: 0, ties: 1, p: null },
  learn: { hits: 10, of: 80, rate: 12.5 }, learnDuel: { wins: 0, losses: 2, ties: 2, p: 0.5 },
  radar: { hits: 15, of: 80, rate: 18.8 }, radarDuel: { wins: 0, losses: 3, ties: 1, p: 0.25 },
  ...over,
});

test("today's sealed record (5.12): nothing is proven, so the pick after the freeze would be the simple ranking itself", () => {
  const d = upgradeDecision({ versus: { horizons: [row(3), row(7, { noise: { hits: 0, of: 0, rate: null } })] } });
  assert.equal(d.pick, "rank");
  assert.equal(d.pickIsRanking, true);
  assert.deepEqual(d.proven, []);
  assert.equal(d.early, null);
  assert.match(decisionLines(d).join("\n"), /הדירוג הפשוט עצמו/);
});

test("proven only at BOTH horizons: more mornings won with p ≤ 0.05 AND a higher hit share", () => {
  const strong = { noise: { hits: 40, of: 100, rate: 40 }, noiseDuel: { wins: 8, losses: 1, ties: 3, p: 0.039 } };
  assert.equal(provenAt(row(3, strong), "noise"), true);
  assert.equal(provenAt(row(3, { ...strong, noiseDuel: { wins: 8, losses: 1, ties: 3, p: 0.07 } }), "noise"), false, "p above 0.05");
  assert.equal(provenAt(row(3, { ...strong, noise: { hits: 20, of: 100, rate: 20 } }), "noise"), false, "won mornings with a lower hit share");
  assert.equal(provenAt(row(3, { ...strong, noiseDuel: { wins: 3, losses: 3, ties: 6, p: 0.01 } }), "noise"), false, "as many losses as wins");
  assert.equal(provenAt(row(3, { noiseDuel: null }), "noise"), false, "unread is never proven");
  const once = upgradeDecision({ versus: { horizons: [row(3, strong), row(7)] } });
  assert.equal(once.pick, "rank", "proven at 3 days only is not enough");
  const both = upgradeDecision({ versus: { horizons: [row(3, strong), row(7, strong)] } });
  assert.equal(both.pick, "noise");
  assert.deepEqual(both.proven, ["noise"]);
});

test("of the proven, the most net mornings won; an exact tie goes to the simpler rule; random is never a candidate", () => {
  const a = { noise: { rate: 40 }, noiseDuel: { wins: 8, losses: 1, ties: 3, p: 0.039 }, leader: { rate: 41 }, leaderDuel: { wins: 9, losses: 0, ties: 3, p: 0.004 } };
  assert.equal(upgradeDecision({ versus: { horizons: [row(3, a), row(7, a)] } }).pick, "leader", "9-0 beats 8-1");
  const tie = { noise: { rate: 40 }, noiseDuel: { wins: 8, losses: 1, ties: 3, p: 0.039 }, leader: { rate: 41 }, leaderDuel: { wins: 8, losses: 1, ties: 3, p: 0.039 } };
  assert.equal(upgradeDecision({ versus: { horizons: [row(3, tie), row(7, tie)] } }).pick, "noise", "the simpler rule");
  const rnd = { random: { rate: 90 }, randomDuel: { wins: 12, losses: 0, ties: 0, p: 0.0005 } };
  assert.equal(upgradeDecision({ versus: { horizons: [row(3, rnd), row(7, rnd)] } }).pick, "rank");
  assert.ok(!UPGRADE_RULE.contenders.includes("random") && !UPGRADE_RULE.contenders.includes("rank"));
});

test("the early pick: the race's side that leads by its own rule at both 7 and 14 days, else nothing is named early", () => {
  const leads = (radar, gated) => ({ early: { wins: radar ? 6 : 0, losses: 0 }, leads: radar, gated: { wins: gated ? 7 : 0, losses: 0, leads: gated } });
  assert.equal(upgradeDecision({ race: { 7: leads(true, false), 14: leads(true, false) } }).early, "radar");
  assert.equal(upgradeDecision({ race: { 7: leads(false, true), 14: leads(false, true) } }).early, "gated");
  assert.equal(upgradeDecision({ race: { 7: leads(true, true), 14: leads(true, true) } }).early, "gated", "7 net mornings beat 6");
  assert.equal(upgradeDecision({ race: { 7: leads(true, false), 14: leads(false, false) } }).early, null, "one line only is not enough");
  assert.equal(upgradeDecision({ race: { 3: leads(true, true), 7: leads(false, false), 14: leads(false, false) } }).early, null, "the 3-day line is beside the rules");
  const council = (on) => ({ early: { wins: 0, losses: 0 }, leads: false, gated: { wins: 0, losses: 0, leads: false }, council: { wins: on ? 8 : 0, losses: 0, leads: on } });
  assert.equal(upgradeDecision({ race: { 7: council(true), 14: council(true) } }).early, "council", "the lens council can be the early pick by its own rule");
  assert.equal(upgradeDecision({ race: { 7: council(true), 14: council(false) } }).early, null);
  assert.deepEqual(UPGRADE_RULE.earlySides, ["radar", "gated", "council"]);
  assert.equal(upgradeDecision({}).early, null);
  assert.equal(upgradeDecision({}).measured, false);
});

test("the rule lives beside the radars: it imports nothing of them and writes nothing", () => {
  const src = readFileSync(new URL("../radar-v3/lib/upgradeRule.js", import.meta.url), "utf8");
  assert.doesNotMatch(src, /^import /m, "pure: no import at all");
  assert.doesNotMatch(src, /fetch\(|writeFile|process\.env/);
});
