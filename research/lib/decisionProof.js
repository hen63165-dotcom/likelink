// ⚖️ The decision proof (17.12; the owner: "the proof that people make better decisions with the radar"). Pure but
// for node:crypto. Research only: nothing of a radar reads it or changes. It takes the advice the site really gives a
// shopper — the frozen price verdict (src/lib/growth/realDeal.js dealVerdict, imported read only, its rules unchanged)
// — and grades it by what the price did afterwards, against what the same shopper would have done without it.
//
// THE PROTOCOL (research/experiments/EXP-008.json pins the hash of this block):
//   Decision           : an item with a price on morning d, judged by dealVerdict on its own prices up to d (nothing
//                        later). REAL_LOW or LOWER = the advice "a real deal, buy now"; HIGHER = "above the usual price,
//                        you can wait"; SAME = the usual price (the control: the radar says nothing about timing).
//                        RAISED, DROPPED, SHORT and UNTRACKED are left out of the test and counted.
//   Outcome            : the item's price on d + 7 (the nearest reading on d+6 … d+8, the earlier first); none = UNREAD,
//                        never counted. A move of 1% or more is a move; less is flat.
//   Following the wait : on a HIGHER morning the shopper waits and buys on the first later morning (d+1 … d+14) whose
//                        verdict, from that morning's own prices, is no longer HIGHER, else at the last price read by
//                        d+14; graded only when that day was read. The baseline buys on d.
//   One decision each  : per item, per advice, per half, only its first morning counts (items repeat across days).
//   Halves             : the mornings with an outcome are split in two by date; the earlier half is shown, the later
//                        half decides. Nothing is fitted: the rules are the frozen verdict's own.
//   Claim WAIT         : on HIGHER mornings the price fell by d+7 more often than on SAME mornings (one-sided Fisher
//                        p <= 0.01, at least 30 decisions a side), AND following the wait saved money in more
//                        decisions than it cost, with a positive median saving.
//   Claim DEAL         : on REAL_LOW/LOWER mornings the price rose by d+7 more often than on SAME mornings (the deal
//                        was a moment that passed; one-sided Fisher p <= 0.01, at least 30 decisions a side).
//   Answer             : each claim SUPPORTED, NOT_SUPPORTED or TOO_FEW on the later half, numbers as they are. A
//                        look back on the memory is labelled as one; only the sealed forward sheets (decision-sheets
//                        .enc, their SHA-256 printed in the run log the morning they are made) are independent.
//   Amendment decide-2 (17.12, before any sealed morning was graded; an outside review): the sealed sheets are read once,
//                        on the first 20 mornings with a graded outcome by date, all of them as one decision set (no
//                        halves: nothing is fitted); later mornings are printed apart and never change the answer.
//   Amendment decide-3 (18.12, before any sealed morning was graded; a second outside review):
//                        * final only: a decision is graded only once its whole window is in the memory (d + 8 for the
//                          move, d + 7 for the wait); before that it is PENDING, never counted and never re-graded.
//                        * one window: the wait follows the advice for 7 days, the same week the move is read on; it
//                          buys on the first morning d+1 … d+7 whose verdict is no longer HIGHER, else at the last price
//                          read in d+1 … d+7 (as written above), and is NO_READING when no price was read in that week.
//                        * every decision counted: the wait claim also holds in the worst case, every NO_READING counted
//                          as money lost (saved > cost + no reading); the report prints saved, cost, flat and no reading
//                          over all wait decisions, never a share of the read ones alone.
//                        * the other way: for a deal, what waiting a week instead would have cost (median, percent).
import { createHash } from "node:crypto";
import { dealVerdict } from "../../src/lib/growth/realDeal.js";

export const DP = Object.freeze({ version: "decision-1", decision: "decide-3", minMornings: 20, h: 7, slack: 1, wait: 7, move: 0.01, minSide: 30, alpha: 0.01 });
const DAY = 86_400_000;
const addDays = (d, n) => new Date(Date.parse(`${d}T00:00:00Z`) + n * DAY).toISOString().slice(0, 10);
const sha = (s) => createHash("sha256").update(s).digest("hex");
const ADVICE = { REAL_LOW: "deal", LOWER: "deal", HIGHER: "wait", SAME: "same" };
const median = (xs) => { const s = [...xs].sort((a, b) => a - b); return s.length ? (s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2) : null; };

/** Every item's price series from the memory (pure): { id: [[day, price], …] } sorted by day. */
export function priceSeries(byDay) {
  const out = {};
  for (const d of Object.keys(byDay).sort()) for (const [id, p] of Object.entries(byDay[d]?.p || {})) if (p > 0) (out[id] ||= []).push([d, p]);
  return out;
}

const upto = (s, d) => s.filter((r) => r[0] <= d);
const verdictOn = (s, d, p) => dealVerdict(upto(s, d), { today: d, price: p }).state;
const priceOn = (s, d) => s.find((r) => r[0] === d)?.[1] ?? null;

/** The advice on morning d for every priced item (pure), read from prices on or before d only. */
export function adviceOf(series, d) {
  const out = [], skipped = {};
  for (const [id, s] of Object.entries(series)) {
    const p = priceOn(s, d);
    if (!p) continue;
    const state = verdictOn(s, d, p);
    const advice = ADVICE[state];
    if (advice) out.push({ id, state, advice, price: p });
    else skipped[state] = (skipped[state] || 0) + 1;
  }
  return { list: out.sort((a, b) => (a.id < b.id ? -1 : 1)), skipped };
}

/** What happened after one decision (pure), graded only once its whole window is in the memory (decide-3). */
export function outcomeOf(s, d, price, advice, lastDay = null) {
  const closed = (k) => !lastDay || lastDay >= addDays(d, k);
  if (!closed(DP.h + DP.slack)) return { status: "PENDING", later: null, move: null, paid: null, waited: null, follow: null };
  let later = null;
  for (const k of [DP.h, DP.h - DP.slack, DP.h + DP.slack]) { const p = priceOn(s, addDays(d, k)); if (p) { later = p; break; } }
  const move = later == null ? null : later >= price * (1 + DP.move) ? "up" : later <= price * (1 - DP.move) ? "down" : "flat";
  let paid = null, waited = null, follow = null;
  if (advice === "wait") {
    let last = null;
    for (let k = 1; k <= DP.wait; k++) {
      const e = addDays(d, k), p = priceOn(s, e);
      if (!p) continue;
      last = [p, k];
      if (verdictOn(s, e, p) !== "HIGHER") { paid = p; waited = k; break; }
    }
    if (paid == null && last) [paid, waited] = last;
    follow = paid == null ? "NO_READING" : paid <= price * (1 - DP.move) ? "saved" : paid >= price * (1 + DP.move) ? "cost" : "flat";
  }
  return { status: "FINAL", later, move, paid, waited, follow };
}

const fisherGreater = (a, n1, b, n2) => {
  // One-sided: P(X >= a) for X ~ hypergeometric with the margins fixed (side 1 has n1 cases, a successes).
  const K = a + b, N = n1 + n2;
  const lf = (n) => { let s = 0; for (let i = 2; i <= n; i++) s += Math.log(i); return s; };
  const lc = (n, k) => lf(n) - lf(k) - lf(n - k);
  let p = 0;
  for (let x = a; x <= Math.min(K, n1); x++) p += Math.exp(lc(n1, x) + lc(n2, K - x) - lc(N, K));
  return Math.min(1, p);
};

/** The whole look back (pure): every morning's advice, graded, one decision per item per advice per half. */
export function decisionStudy(byDay) {
  const series = priceSeries(byDay);
  const days = Object.keys(byDay).sort();
  const lastDay = days.at(-1);
  const rows = [], skipped = {};
  for (const d of days) {
    const { list, skipped: sk } = adviceOf(series, d);
    for (const [k, n] of Object.entries(sk)) skipped[k] = (skipped[k] || 0) + n;
    for (const a of list) {
      const o = outcomeOf(series[a.id], d, a.price, a.advice, lastDay);
      rows.push({ d, ...a, ...o });
    }
  }
  return judge(rows, skipped);
}

/** Judges graded decisions (pure): the halves, the two claims, the numbers as they are. */
export function judge(rows, skipped = {}, { single = false } = {}) {
  const final = rows.filter((r) => r.status !== "PENDING");
  const graded = final.filter((r) => r.move);
  const mornings = [...new Set(final.map((r) => r.d))].sort();
  const cut = single ? mornings[0] || null : mornings[Math.floor(mornings.length / 2)] || null;
  const half = (r) => (cut && r.d >= cut ? "decision" : "development");
  const out = { version: DP.version, decision: DP.decision, mornings: mornings.length, cut, decisions: rows.length, pending: rows.length - final.length, unread: final.length - graded.length, skipped, halves: {} };
  for (const h of ["development", "decision"]) {
    const seen = new Set(), pick = [];
    for (const r of final.filter((x) => half(x) === h).sort((a, b) => (a.d < b.d ? -1 : a.d > b.d ? 1 : 0))) {
      const key = `${r.id}|${r.advice}`;
      if (seen.has(key)) continue;
      seen.add(key); pick.push(r);
    }
    const side = (a) => pick.filter((r) => r.advice === a);
    const count = (xs, m) => xs.filter((r) => r.move === m).length;
    const [dealAll, waitAll, sameAll] = ["deal", "wait", "same"].map(side);
    const [deal, wait, same] = [dealAll, waitAll, sameAll].map((xs) => xs.filter((r) => r.move));
    const followed = waitAll.filter((r) => r.paid != null);
    const savings = followed.map((r) => (r.price - r.paid) / r.price);
    const f = (k) => waitAll.filter((r) => r.follow === k).length;
    const saved = f("saved"), cost = f("cost"), flat = f("flat"), noReading = f("NO_READING");
    const pWait = fisherGreater(count(wait, "down"), wait.length, count(same, "down"), same.length);
    const pDeal = fisherGreater(count(deal, "up"), deal.length, count(same, "up"), same.length);
    const enough = (a) => a.length >= DP.minSide && same.length >= DP.minSide;
    const medSave = median(savings);
    const ignore = median(deal.map((r) => (r.later - r.price) / r.price));
    out.halves[h] = {
      same: { n: same.length, unread: sameAll.length - same.length, down: count(same, "down"), up: count(same, "up") },
      wait: { all: waitAll.length, n: wait.length, unread: waitAll.length - wait.length, down: count(wait, "down"), up: count(wait, "up"), followed: followed.length, saved, cost, flat, noReading, medianSavingPct: medSave == null ? null : Math.round(medSave * 1000) / 10, shekelsSaved: Math.round(followed.reduce((t, r) => t + (r.price - r.paid), 0)), medianWaitDays: median(followed.map((r) => r.waited)), p: pWait },
      deal: { all: dealAll.length, n: deal.length, unread: dealAll.length - deal.length, down: count(deal, "down"), up: count(deal, "up"), ignoreCostPct: ignore == null ? null : Math.round(ignore * 1000) / 10, p: pDeal },
      claims: {
        // decide-3: the worst case — every wait with no reading counted as money lost.
        WAIT: !enough(wait) ? "TOO_FEW" : pWait <= DP.alpha && saved > cost + noReading && medSave > 0 ? "SUPPORTED" : "NOT_SUPPORTED",
        DEAL: !enough(deal) ? "TOO_FEW" : pDeal <= DP.alpha ? "SUPPORTED" : "NOT_SUPPORTED",
      },
    };
  }
  return out;
}

/** The sheet of morning d (pure): every advice of that morning, one line each `item|STATE|price`. */
export function decisionSheet(byDay, d) {
  const { list } = adviceOf(priceSeries(Object.fromEntries(Object.entries(byDay).filter(([x]) => x <= d))), d);
  if (!list.length) return null;
  const text = [`decision|${DP.version}|${d}`, ...list.map((a) => `${a.id}|${a.state}|${a.price}`)].join("\n");
  return { d, list: list.map(({ id, state, price }) => ({ id, state, price })), sha: sha(text), text };
}

/** Seals the newest memory day once (pure). */
export function sealDecisions(book = {}, byDay) {
  const d = Object.keys(byDay).sort().at(-1);
  if (!d || book[d]) return { book, sealed: null };
  const s = decisionSheet(byDay, d);
  if (!s) return { book, sealed: null };
  return { book: { ...book, [d]: { sha: s.sha, list: s.list } }, sealed: s };
}

/** Grades the sealed sheets by the memory (pure): the same judge, only what each sheet said that morning. */
export function gradeSheets(book, byDay) {
  const series = priceSeries(byDay);
  const lastDay = Object.keys(byDay).sort().at(-1);
  const rows = [];
  for (const [d, sheet] of Object.entries(book)) for (const a of sheet.list || []) {
    const advice = ADVICE[a.state];
    if (advice && series[a.id]) rows.push({ d, id: a.id, state: a.state, advice, price: a.price, ...outcomeOf(series[a.id], d, a.price, advice, lastDay) });
  }
  // decide-2: the first 20 mornings with a graded outcome decide, once; later mornings are counted apart.
  const mornings = [...new Set(rows.filter((r) => r.status === "FINAL").map((r) => r.d))].sort();
  const last = mornings[DP.minMornings - 1];
  const r = judge(rows.filter((x) => !last || x.d <= last), {}, { single: true });
  r.decided = mornings.length >= DP.minMornings;
  r.decidedOn = r.decided ? mornings[DP.minMornings - 1] : null;
  r.afterMornings = Math.max(0, mornings.length - DP.minMornings);
  if (!r.decided) for (const h of Object.values(r.halves)) h.claims = { WAIT: "IN_TEST", DEAL: "IN_TEST" };
  return r;
}

/** Log lines (pure): counts, shares and p-values only, never an item number. */
export function decisionLines(r, label = "") {
  const pct = (a, n) => (n ? `${Math.round((a / n) * 1000) / 10}%` : "—");
  const lines = [`${label}decision proof ${r.version}${r.decided === undefined ? "" : ` (${DP.decision}: ${r.decided ? `decided on ${r.decidedOn}, kept; ${r.afterMornings} mornings after it, never counted` : `${r.mornings} of ${DP.minMornings} mornings`})`}: ${r.mornings} mornings graded · ${r.decisions} decisions · ${r.pending} pending (window still open, never counted) · ${r.unread} with no reading at +${DP.h}d · left out ${JSON.stringify(r.skipped)}`];
  for (const h of ["development", "decision"]) {
    const x = r.halves[h];
    if (!x || (!x.same.n && !x.wait.n && !x.deal.n && h === "development")) continue;
    lines.push(`${label}  ${h} half (from ${h === "decision" ? r.cut : "start"}): usual price ${x.same.n} (fell ${pct(x.same.down, x.same.n)}, rose ${pct(x.same.up, x.same.n)})`);
    lines.push(`${label}    WAIT ${x.claims.WAIT}: above usual ${x.wait.all} decisions · price read at +7d ${x.wait.n}: fell ${pct(x.wait.down, x.wait.n)} vs usual ${pct(x.same.down, x.same.n)} (p ${x.wait.p.toPrecision(2)})`);
    lines.push(`${label}      following the wait, of all ${x.wait.all}: saved ${x.wait.saved} (${pct(x.wait.saved, x.wait.all)}) · cost ${x.wait.cost} (${pct(x.wait.cost, x.wait.all)}) · flat ${x.wait.flat} (${pct(x.wait.flat, x.wait.all)}) · no reading ${x.wait.noReading} (${pct(x.wait.noReading, x.wait.all)}) · worst case (no reading = lost): saved ${x.wait.saved} vs ${x.wait.cost + x.wait.noReading} · median ${x.wait.medianSavingPct}% · ₪${x.wait.shekelsSaved} in all · median wait ${x.wait.medianWaitDays} days`);
    lines.push(`${label}    DEAL ${x.claims.DEAL}: real deals ${x.deal.all} decisions · read at +7d ${x.deal.n}: rose ${pct(x.deal.up, x.deal.n)} vs usual ${pct(x.same.up, x.same.n)} (p ${x.deal.p.toPrecision(2)}) · waiting a week instead would have cost a median ${x.deal.ignoreCostPct}%`);
  }
  return lines;
}
