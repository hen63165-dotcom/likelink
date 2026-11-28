// 📋 The 30-day report, built before the test begins (the owner, 28.11, with ChatGPT's plan: "29.11–28.12
// a real test; measure how many products the radar identified before the competitors, how many of its
// forecasts came true, how much lead time it gave, whether it spotted gaps in Israel before the products
// arrived, and whether it is better than Google Trends and simple rankings; if it fails some, improve
// them, never hide the results"). Each of the five questions is answered only from what today's board
// measured, with a state that never flatters: MEASURING until the record is large enough, LEADS or
// BEHIND only from counts that say so. Pure: the page and the report day read the same function.

import { PROTOCOL_DAYS } from "./radarVersus.js";

export const SCORECARD = Object.freeze({ minRace: 3, minGraded: 10, minArrivals: 3, p: 0.05 });
const DAY = 86_400_000;
const dayNum = (d) => Math.round(Date.parse(`${d}T00:00:00Z`) / DAY);
const n = (x) => (Number.isFinite(Number(x)) ? Number(x) : 0);

/** Which morning of the 30 today is (0 before the start, 30 after the last morning). */
export function testDay(today, days = PROTOCOL_DAYS) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(today || ""))) return 0;
  const k = dayNum(today) - dayNum(days.from) + 1;
  const total = dayNum(days.to) - dayNum(days.from) + 1;
  return Math.max(0, Math.min(total, k));
}

/** The five questions, answered from the board as it stands. */
export function scorecard(board = {}, today, { rules = SCORECARD } = {}) {
  const b = board || {};
  const rows = [];
  // 1. Before the competitors: the open blog feeds' race (calls sealed before tracking never count).
  const rv = b.rivals?.all || null;
  rows.push({
    id: "rivals", value: rv ? { compared: n(rv.compared), ahead: n(rv.ahead), rivalFirst: n(rv.rivalFirst), quiet: n(rv.quiet) } : null,
    state: !rv || n(rv.ahead) + n(rv.rivalFirst) < rules.minRace ? "MEASURING" : n(rv.ahead) > n(rv.rivalFirst) ? "LEADS" : n(rv.ahead) < n(rv.rivalFirst) ? "BEHIND" : "EVEN",
  });
  // 2. Forecasts that came true: the sealed calls graded so far (hit = the store's own orders grew as called).
  const rec = b.record || null;
  rows.push({
    id: "record", value: rec ? { graded: n(rec.graded), hits: n(rec.hits), accuracy: rec.accuracy ?? null, pending: n(rec.pending), nextDue: rec.nextDue || null } : null,
    state: !rec || n(rec.graded) < rules.minGraded ? "MEASURING" : "MEASURED",
  });
  // 3. Lead time: days between the seal and Google's own search showing the call (the low end of the range).
  const g = b.googleRace?.all || null;
  rows.push({
    id: "lead", value: g ? { read: n(g.read), ahead: n(g.ahead), googleFirst: n(g.googleFirst), quiet: n(g.quiet), medianDays: g.medianAheadMinDays ?? null } : null,
    state: !g || n(g.ahead) + n(g.googleFirst) < rules.minRace ? "MEASURING" : n(g.ahead) > n(g.googleFirst) ? "LEADS" : n(g.ahead) < n(g.googleFirst) ? "BEHIND" : "EVEN",
  });
  // 4. Gaps in Israel before the products arrived: arrivals observed after a radar call, and the typical lead.
  const c = b.clock || null;
  rows.push({
    id: "israel", value: c ? { arrivals: n(c.observed), typicalDays: c.typicalDays ?? null } : null,
    state: !c || n(c.observed) < rules.minArrivals ? "MEASURING" : "MEASURED",
  });
  // 5. Better than a simple ranking: the sealed duel, the radar's pick against the simple ranking, per horizon.
  const duel = (b.versus?.horizons || []).map((h) => {
    const d = h.leaderDuel?.wins + h.leaderDuel?.losses + h.leaderDuel?.ties > 0 ? h.leaderDuel : h.pickDuel;
    const w = n(d?.wins), l = n(d?.losses), t = n(d?.ties);
    const p = Number.isFinite(d?.p) ? d.p : null;
    return { h: h.h, days: n(h.days), wins: w, losses: l, ties: t, p, radar: h.leader?.rate ?? h.pick?.rate ?? null, rank: h.rank?.rate ?? null,
      state: !h.days ? "MEASURING" : p !== null && p <= rules.p ? (w > l ? "LEADS" : w < l ? "BEHIND" : "EVEN") : "NOT_YET_SIGNIFICANT" };
  });
  rows.push({ id: "duel", value: duel, state: duel.length && duel.every((x) => x.state === "LEADS") ? "LEADS" : duel.some((x) => x.state === "BEHIND") ? "BEHIND" : duel.some((x) => x.days) ? "NOT_YET_SIGNIFICANT" : "MEASURING" });
  return { from: PROTOCOL_DAYS.from, to: PROTOCOL_DAYS.to, report: PROTOCOL_DAYS.report, day: testDay(today), of: testDay(PROTOCOL_DAYS.to), rows };
}
