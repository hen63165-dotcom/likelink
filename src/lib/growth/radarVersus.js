// ⚔️ The sealed head-to-head, every morning (the owner, 26.11: "make it start now, so we can know, and
// not always wait"). The backtest (radarBacktest.js) shows the past; this seals the future. Each run
// takes a fixed sample of up to `perDay` measured items (a public hash of the day and the item id) and
// seals four picks of `k` items each, before anything happens:
//   • pick  — the radar's pick: confirmed momentum, fast both over the last week and the last three days
//            (min of the two paces), chosen in the lab (radarLab.js) on 17–19.11 and checked on 20–22.11;
//   • learn — the radar's learning model (radarModels.js), one pick per horizon;
//   • radar — the radar's noise-checked order (the growth at the low end of a 95% Poisson bound);
//   • noise — from v2 (27.11): the order by the growth that beats the counting noise (the z of a Poisson
//            test against a +20% week, freshRisers.js growthOverDays), the takeoff's own order; the lab
//            on the real history (run 45983480740, 27.11, the later half of the tested days) had it at or
//            above the simple ranking at 3 days (30% vs 29.2%), at 7 days (18.7% vs 17.3%) and in all 5
//            takeoff settings, small margins: it joins the duel so the sealed mornings decide;
//   • rank  — the simple ranking by last week's order growth;
//   • random — the first `k` of the day's public hash order (chosen by nobody);
//   • lps   — from v3 (28.11): the learning model on pace and size only, the lab's best learner on the
//            real history (run 46191680947: it led the walk-forward at 3 days from 21.11);
//   • leader — from v3 (28.11, an outside audit: "the radar's ordering lags the simple ranking"): the
//            radar's pick is the rule whose graded record is the best so far in the backtest's walk-forward
//            (radarBacktest.js leaderOf), among rank, pick, noise, lps, learn and radar; when the simple
//            ranking leads, the radar takes it. The rule chosen is sealed on the sheet (`lead|h|rule`).
//            The lab, the same day: 3 days won, 0 lost, 9 tied against the simple ranking over 12 days.
// The day's sheet (the sample and every pick, item numbers only) is the book `versus` under the daily
// root. After 3 and 7 days each pick is graded by the store's own 30-day orders: it grew when they
// reached the chance line (+10% in 3 days, +25% in 7) and at least one more order, from 10 orders
// up (at 0 orders every item "grows"), the same rule as the backtest; an item the
// radar could not read within `unreadDays` of its due day is left out, never counted. A grade is never
// edited. The first 3-day grades arrive three days after the first sheet, then every morning. Pure.

import { PROMISE, featuresAt, targetAt } from "./radarPromise.js";
import { growthOverDays } from "./freshRisers.js";
import { learnOn, learnOnCols, predictCols, predictLogistic, richFeatures, xRich } from "./radarModels.js";
import { signTest } from "./radarBacktest.js";

export const VERSUS = Object.freeze({ version: 3, horizons: [3, 7], k: 20, perDay: 400, unreadDays: 3, keepDays: 60 });
export const CONTENDERS = Object.freeze(["pick", "learn", "radar", "noise", "rank", "random", "lps", "leader"]);
/** The contenders measured against the simple ranking, day by day. */
export const DUELLISTS = Object.freeze(["pick", "learn", "radar", "noise", "lps", "leader"]);
// 📜 The blind test's protocol, written before its first morning (28.11, an outside audit: "the next
// important check is a 30–60 day blind test in which the radar, the competitors and a simple ranking get
// the same data, every forecast sealed in advance and checked against what happened"). Its SHA-256 is a
// line of every v3 sheet, so the daily Bitcoin root carries it each morning: changing a word changes the
// hash, and every earlier morning shows the text it ran under. The competitors' own picks are closed
// and paid, so the yardsticks are the simple ranking and chance; the field table names each company.
export const VERSUS_PROTOCOL = `LikeLink2 radar - the sealed blind test - protocol v1
Primary test: 30 mornings, 2026-11-29 to 2026-12-28. The result is read once, on 2026-12-29, and published that day. The test then continues every morning under the same rules, and a second reading on 2027-01-27 (60 mornings) is published apart.
During the 30 mornings the code that makes and grades the picks stays as it is on 2026-11-29; any change to it is published with its date.
Every morning, before anything happens, the radar seals a sheet: one public sample of up to 400 AliExpress listings with at least 10 orders in their last 30 days, chosen by a hash of the day and the item number, and from it 20 picks for each contender.
Contenders: the radar's pick (each morning the rule with the best graded record so far, in a walk-forward backtest that sees only days already graded; the simple ranking when it leads), the simple ranking (fastest order growth over the last week), a random pick (the first 20 of the hash order), and the other rules the radar tests (confirmed momentum, growth beyond the counting noise, the low end of the growth, two learning models).
Grading: by the store's own 30-day order count. After 3 days a pick grew when it reached +10% and at least one more order; after 7 days, +25%. A pick the radar could not read within 3 days of its due day is left out. No grade is ever edited.
Result: the radar's pick against the simple ranking, mornings won and lost, with a two-sided sign test, at 3 days and at 7 days. The radar leads only with more mornings won than lost and p <= 0.05. Every result is published, a loss included.`;
export const PROTOCOL_DAYS = Object.freeze({ from: "2026-11-29", to: "2026-12-28", report: "2026-12-29", second: "2027-01-27" });

/** The rules the leader can be (radarBacktest.js LEADER_POOL). */
export const LEADS = Object.freeze(["rank", "pick", "noise", "lps", "learn", "radar"]);

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const ID = /^\d{6,20}$/;
const dayNum = (d) => Math.round(Date.parse(`${d}T00:00:00Z`) / 86_400_000);
const addDays = (d, n) => new Date((dayNum(d) + n) * 86_400_000).toISOString().slice(0, 10);
const fnv = (s) => { let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; } return h; };
const r1 = (x) => (Number.isFinite(x) ? Math.round(x * 10) / 10 : null);

/** Today's sheet: the sample and every contender's pick, from readings up to today only. */
export function versusSheet(items = {}, today, { rules = VERSUS, promise = PROMISE, leaders = {}, protocol = null } = {}) {
  if (!DAY.test(String(today || ""))) return null;
  const ids = Object.keys(items || {}).filter((id) => ID.test(id) && (featuresAt(items[id], today, { rules: promise })?.o ?? -1) >= promise.minOrders).sort((a, b) => fnv(`${today}|${a}`) - fnv(`${today}|${b}`) || (a < b ? -1 : 1)).slice(0, rules.perDay);
  if (ids.length < rules.k * 5) return null;
  const rows = ids.map((id) => {
    const f = featuresAt(items[id], today, { rules: promise });
    const before = Math.round((f.o + 1) / Math.exp(f.pace * f.span) - 1);
    const g = growthOverDays({ before, after: f.o, days: f.span });
    const rf = richFeatures(items[id], today, { promise });
    return { id, o: f.o, pace: f.pace, low: g ? g.lowWeekPct : -1e9, z: g && Number.isFinite(g.z) ? g.z : -1e9, confirmed: rf ? Math.min(rf.pace, rf.pace3) : f.pace };
  });
  const top = (score) => [...rows].sort((a, b) => score(b) - score(a) || b.pace - a.pace || (a.id < b.id ? -1 : 1)).slice(0, rules.k).map((r) => r.id);
  const picks = {};
  const lead = {};
  for (const h of rules.horizons) {
    const lm = learnOn(items, h, today, promise.chanceLine[h], { promise });
    const pl = lm ? new Map(rows.map((r) => { const rf = richFeatures(items[r.id], today, { promise }); return [r.id, rf ? predictLogistic(lm, xRich(rf, h)) : 0]; })) : null;
    const ps = learnOnCols(items, h, today, promise.chanceLine[h], undefined, { promise });
    const psScore = ps ? new Map(rows.map((r) => [r.id, predictCols(ps, richFeatures(items[r.id], today, { promise }), h)])) : null;
    picks[h] = { pick: top((r) => r.confirmed), learn: pl ? top((r) => pl.get(r.id)) : [], radar: top((r) => r.low), noise: top((r) => r.z), rank: top((r) => r.pace), random: ids.slice(0, rules.k) };
    if (rules.version >= 3) {
      picks[h].lps = psScore ? top((r) => psScore.get(r.id)) : [];
      const want = LEADS.includes(leaders?.[h]) ? leaders[h] : "rank";
      lead[h] = picks[h][want]?.length ? want : "rank";
      picks[h].leader = [...picks[h][lead[h]]];
    }
  }
  const picked = new Set(Object.values(picks).flatMap((p) => Object.values(p).flat()));
  return { d: today, v: rules.version, pool: [...ids].sort(), base: Object.fromEntries(rows.filter((r) => picked.has(r.id)).map((r) => [r.id, r.o])), picks, ...(rules.version >= 3 ? { lead } : {}), ...(rules.version >= 3 && /^[0-9a-f]{64}$/.test(String(protocol || "")) ? { protocol } : {}) };
}

/** The state after today's sheet: the first sheet of a day stands; old days leave. */
export function recordVersus(state = {}, sheet, today, { rules = VERSUS } = {}) {
  const days = { ...(state?.days || {}) };
  if (sheet && !days[sheet.d]) days[sheet.d] = { ...sheet, graded: {} };
  const cut = addDays(today, -rules.keepDays);
  for (const d of Object.keys(days)) if (d < cut) delete days[d];
  return { ...state, since: state?.since || sheet?.d || null, days };
}

/** The item numbers due for a reading today (picks whose grade is still open), for the run's re-read. */
export function versusDueIds(state = {}, today, { rules = VERSUS } = {}) {
  const out = new Set();
  for (const [d, s] of Object.entries(state?.days || {})) for (const h of rules.horizons) {
    if (s.graded?.[h] || addDays(d, h) > today) continue;
    for (const c of CONTENDERS) for (const id of s.picks?.[h]?.[c] || []) out.add(id);
  }
  return [...out];
}

/** Grades every pick whose day has come; waits up to `unreadDays` for a missing reading. */
export function gradeVersus(state = {}, items = {}, today, { rules = VERSUS, promise = PROMISE } = {}) {
  const days = { ...(state?.days || {}) };
  for (const [d, s] of Object.entries(days)) {
    const graded = { ...(s.graded || {}) };
    for (const h of rules.horizons) {
      const due = addDays(d, h);
      if (graded[h] || due > today) continue;
      const line = promise.chanceLine[h];
      const res = {};
      let unread = 0;
      for (const c of CONTENDERS) {
        let hits = 0, of = 0;
        for (const id of s.picks?.[h]?.[c] || []) {
          const y = targetAt(items[id], due, { rules: promise });
          const o = s.base?.[id];
          if (!y || !Number.isFinite(o)) { unread++; continue; }
          of++;
          if (y.v + 1e-9 >= o * (1 + line / 100) && y.v >= o + 1) hits++;
        }
        res[c] = { hits, of };
      }
      if (unread && addDays(due, rules.unreadDays) > today) continue;
      graded[h] = { at: today, ...res };
    }
    days[d] = { ...s, graded };
  }
  return { ...state, days };
}

/** The record per horizon: every contender's hit share, days won against the simple ranking, the next grade. */
export function versusRecord(state = {}, today, { rules = VERSUS } = {}) {
  const out = { since: state?.since || null, sheets: Object.keys(state?.days || {}).length, horizons: [] };
  for (const h of rules.horizons) {
    const tot = Object.fromEntries(CONTENDERS.map((c) => [c, { hits: 0, of: 0 }]));
    const duel = Object.fromEntries(DUELLISTS.map((c) => [c, { wins: 0, losses: 0, ties: 0 }]));
    let days = 0;
    let next = null;
    for (const [d, s] of Object.entries(state?.days || {}).sort()) {
      const g = s.graded?.[h];
      if (!g) { const due = addDays(d, h); if (!next || due < next) next = due; continue; }
      days++;
      for (const c of CONTENDERS) { tot[c].hits += g[c]?.hits || 0; tot[c].of += g[c]?.of || 0; }
      const rate = (c) => (g[c]?.of ? g[c].hits / g[c].of : null);
      for (const c of DUELLISTS) {
        if (rate(c) === null || rate("rank") === null) continue;
        if (rate(c) > rate("rank")) duel[c].wins++; else if (rate(c) < rate("rank")) duel[c].losses++; else duel[c].ties++;
      }
    }
    out.horizons.push({
      h, days, nextDue: next,
      ...Object.fromEntries(CONTENDERS.map((c) => [c, { ...tot[c], rate: tot[c].of ? r1((tot[c].hits / tot[c].of) * 100) : null }])),
      pickDuel: { ...duel.pick, p: signTest(duel.pick.wins, duel.pick.losses) },
      learnDuel: { ...duel.learn, p: signTest(duel.learn.wins, duel.learn.losses) },
      radarDuel: { ...duel.radar, p: signTest(duel.radar.wins, duel.radar.losses) },
      noiseDuel: { ...duel.noise, p: signTest(duel.noise.wins, duel.noise.losses) },
      lpsDuel: { ...duel.lps, p: signTest(duel.lps.wins, duel.lps.losses) },
      leaderDuel: { ...duel.leader, p: signTest(duel.leader.wins, duel.leader.losses) },
      leads: Object.entries(state?.days || {}).sort().map(([d, s]) => (s.lead?.[h] ? `${d}:${s.lead[h]}` : null)).filter(Boolean).slice(-30),
    });
  }
  return out;
}

/** The day's sealed sheet: the sample and every pick, item numbers only. */
export function versusSealText(sheet) {
  if (!sheet || !DAY.test(String(sheet.d || ""))) return null;
  const lines = [`versus|${sheet.d}|v${sheet.v}`, `pool|${(sheet.pool || []).join(",")}`];
  // A sheet sealed before a contender joined (v1 has no "noise") keeps exactly the lines it was sealed with.
  for (const h of Object.keys(sheet.picks || {}).sort()) for (const c of CONTENDERS) if (c in (sheet.picks[h] || {})) lines.push(`${h}|${c}|${(sheet.picks[h][c] || []).join(",")}`);
  // v3: which rule the radar's pick followed that morning, per horizon.
  for (const h of Object.keys(sheet.lead || {}).sort()) if (LEADS.includes(sheet.lead[h])) lines.push(`lead|${h}|${sheet.lead[h]}`);
  if (/^[0-9a-f]{64}$/.test(String(sheet.protocol || ""))) lines.push(`protocol|${sheet.protocol}`);
  return lines.join("\n");
}
export const VERSUS_LINE = "(?:versus\\|\\d{4}-\\d{2}-\\d{2}\\|v\\d+|pool\\|(?:\\d{6,20}(?:,\\d{6,20})*)?|(?:3|7)\\|(?:pick|learn|radar|noise|rank|random|lps|leader)\\|(?:\\d{6,20}(?:,\\d{6,20})*)?|lead\\|(?:3|7)\\|(?:rank|pick|noise|lps|learn|radar)|protocol\\|[0-9a-f]{64})";

/** The browser's copy: the record only (the sheet is in the sealed book). */
export function cleanVersus(b) {
  if (!b || typeof b !== "object" || !Array.isArray(b.horizons)) return null;
  const n = (x) => (typeof x === "number" && Number.isFinite(x) && x >= 0 && x <= 1e7 ? x : null);
  const d = (x) => (DAY.test(String(x || "")) ? x : null);
  const side = (x) => ({ hits: n(x?.hits) ?? 0, of: n(x?.of) ?? 0, rate: n(x?.rate) });
  const duel = (x) => ({ wins: n(x?.wins) ?? 0, losses: n(x?.losses) ?? 0, ties: n(x?.ties) ?? 0, p: n(x?.p) });
  return {
    since: d(b.since), sheets: n(b.sheets) ?? 0, today: d(b.today),
    protocol: b.protocol && /^[0-9a-f]{64}$/.test(String(b.protocol.sha || "")) && b.protocol.text === VERSUS_PROTOCOL ? { sha: b.protocol.sha, text: VERSUS_PROTOCOL, ...PROTOCOL_DAYS } : null,
    horizons: b.horizons.filter((x) => [3, 7].includes(x?.h)).map((x) => ({ h: x.h, days: n(x.days) ?? 0, nextDue: d(x.nextDue), ...Object.fromEntries(CONTENDERS.map((c) => [c, side(x[c])])), pickDuel: duel(x.pickDuel), learnDuel: duel(x.learnDuel), radarDuel: duel(x.radarDuel), noiseDuel: duel(x.noiseDuel), lpsDuel: duel(x.lpsDuel), leaderDuel: duel(x.leaderDuel), leads: (Array.isArray(x.leads) ? x.leads : []).filter((v) => new RegExp(`^\\d{4}-\\d{2}-\\d{2}:(${LEADS.join("|")})$`).test(String(v))).slice(-30) })),
  };
}
