// 🧭 EXP-014, THE GENESIS TRUTH LEDGER (21.12; the owner, through "GENESIS ABSOLUTE / INFINITY": "define victory before
// the development; a truth state per capability: SUPERIORITY VERIFIED, PARITY VERIFIED, INFERIOR, INCONCLUSIVE,
// UNVERIFIED, BLOCKED; never fabricate victory, never conceal defeat"). Research only, pure: no node module, no network;
// nothing of a radar, the hunter, the site or the archive reads it or changes. It reads records that already exist (the
// public radar board's sealed duels and races, and the EXP files' own verdicts) and gives each capability one state by the
// rules below. It decides nothing and promotes nothing.
//
// THE PROTOCOL (research/experiments/EXP-014.json pins the hash of this block; written before the ledger was computed on
// any real record):
//   States       : SUPERIORITY_VERIFIED, PARITY_VERIFIED, INFERIOR, INCONCLUSIVE, UNVERIFIED, BLOCKED.
//   Duel rule    : a sealed, forward duel of a side against its yardstick, by mornings won / lost and the hit shares.
//                  decided = won + lost. decided < MIN_DECIDED (10) → UNVERIFIED (too few decided mornings).
//                  won > lost, two-sided sign test p <= ALPHA (0.05) and a higher hit share → SUPERIORITY_VERIFIED.
//                  lost > won and p <= ALPHA → INFERIOR.
//                  otherwise, when both sides have >= MIN_PICKS (100) graded picks and the 95% interval of the hit-share
//                  difference (Wald, in points) lies inside ±PARITY_MARGIN (5) → PARITY_VERIFIED; else INCONCLUSIVE.
//   Race rule    : a sealed call timed against an outside finish line (Google's own search, the trend companies' feeds).
//                  ahead = calls the outside line showed only after the seal; behind = on or before it; a call the
//                  line already showed at its first reading after the seal (late read) is neither, counted apart.
//                  ahead + behind < MIN_RACED (10) → UNVERIFIED. ahead > behind, sign p <= ALPHA → SUPERIORITY_VERIFIED;
//                  behind > ahead, sign p <= ALPHA → INFERIOR; otherwise INCONCLUSIVE.
//   Look back    : a result computed on history (any EXP read on the past) is never SUPERIORITY_VERIFIED. Its verdict
//                  NOT_PROVEN with the contender below its baseline reads INFERIOR (look back); any other reads
//                  INCONCLUSIVE (look back). Its forward record decides once it has decided mornings.
//   Not built    : a capability with no code connected to users, or needing a spend or a connection the owner has not
//                  approved, is BLOCKED with the exact reason; one that exists but was never measured against anyone is
//                  UNVERIFIED.
//   Nothing here : softens a frozen rule, edits a grade, or reads a record after the result to choose the rule.

export const STATES = Object.freeze([
  "SUPERIORITY_VERIFIED",
  "PARITY_VERIFIED",
  "INFERIOR",
  "INCONCLUSIVE",
  "UNVERIFIED",
  "BLOCKED",
]);

export const TRUTH = Object.freeze({
  ALPHA: 0.05,
  MIN_DECIDED: 10,
  MIN_PICKS: 100,
  PARITY_MARGIN: 5,
  MIN_RACED: 10,
});

function logChoose(n, k) {
  let s = 0;
  for (let i = 1; i <= k; i++) s += Math.log(n - k + i) - Math.log(i);
  return s;
}

/** Two-sided exact sign test on wins vs losses (ties left out). */
export function signP(wins, losses) {
  const n = wins + losses;
  if (!n) return null;
  const k = Math.min(wins, losses);
  let tail = 0;
  for (let i = 0; i <= k; i++) tail += Math.exp(logChoose(n, i) - n * Math.LN2);
  return Math.min(1, 2 * tail);
}

/** 95% Wald interval of p1 − p2, in percentage points. */
export function diffInterval(h1, n1, h2, n2) {
  if (!n1 || !n2) return null;
  const p1 = h1 / n1, p2 = h2 / n2;
  const se = Math.sqrt((p1 * (1 - p1)) / n1 + (p2 * (1 - p2)) / n2);
  const d = p1 - p2;
  return { diff: 100 * d, lo: 100 * (d - 1.96 * se), hi: 100 * (d + 1.96 * se) };
}

/** A sealed forward duel → one state. a = the side, b = its yardstick: { hits, of }; duel: { wins, losses }. */
export function duelState({ a, b, duel }) {
  const wins = duel?.wins ?? 0, losses = duel?.losses ?? 0;
  const decided = wins + losses;
  const p = signP(wins, losses);
  const ci = a && b ? diffInterval(a.hits, a.of, b.hits, b.of) : null;
  const base = { decided, wins, losses, ties: duel?.ties ?? 0, p, interval: ci };
  if (decided < TRUTH.MIN_DECIDED) return { state: "UNVERIFIED", why: "too_few_decided_mornings", ...base };
  const higher = ci ? ci.diff > 0 : false;
  if (wins > losses && p <= TRUTH.ALPHA && higher) return { state: "SUPERIORITY_VERIFIED", why: "sign_test", ...base };
  if (losses > wins && p <= TRUTH.ALPHA) return { state: "INFERIOR", why: "sign_test", ...base };
  if (ci && a.of >= TRUTH.MIN_PICKS && b.of >= TRUTH.MIN_PICKS && ci.lo >= -TRUTH.PARITY_MARGIN && ci.hi <= TRUTH.PARITY_MARGIN) {
    return { state: "PARITY_VERIFIED", why: "interval_inside_margin", ...base };
  }
  return { state: "INCONCLUSIVE", why: "not_decided", ...base };
}

/** Sealed calls timed against an outside finish line → one state. */
export function raceState({ ahead = 0, behind = 0, quiet = 0, unread = 0 } = {}) {
  const raced = ahead + behind;
  const p = signP(ahead, behind);
  const base = { ahead, behind, quiet, unread, p };
  if (raced < TRUTH.MIN_RACED) return { state: "UNVERIFIED", why: "too_few_raced_calls", ...base };
  if (ahead > behind && p <= TRUTH.ALPHA) return { state: "SUPERIORITY_VERIFIED", why: "sign_test", ...base };
  if (behind > ahead && p <= TRUTH.ALPHA) return { state: "INFERIOR", why: "sign_test", ...base };
  return { state: "INCONCLUSIVE", why: "not_decided", ...base };
}

/** A look-back verdict (history only) → INFERIOR or INCONCLUSIVE, never superior. */
export function lookBackState({ verdict, below = false } = {}) {
  if (verdict === "NOT_PROVEN" && below) return { state: "INFERIOR", why: "look_back_below_baseline" };
  return { state: "INCONCLUSIVE", why: "look_back_only" };
}

function horizon(board, h) {
  return (board?.versus?.horizons || []).find((x) => x.h === h) || null;
}

/** The ledger from records that already exist. board = the public radar board; exps = { "EXP-011": json, … }. */
export function truthLedger(board, exps = {}) {
  const rows = [];
  const add = (id, area, what, yardstick, r, source) => rows.push({ id, area, what, yardstick, source, ...r });

  for (const h of [3, 7]) {
    const x = horizon(board, h);
    if (!x) {
      add(`radar-pick-${h}d`, "early prediction", `the radar's sealed pick, ${h} days`, "the simple ranking",
        { state: "UNVERIFIED", why: "record_missing" }, "board.versus");
      continue;
    }
    add(`radar-pick-${h}d`, "early prediction", `the radar's sealed pick (the protocol's leader), ${h} days`,
      "the simple ranking", duelState({ a: x.leader, b: x.rank, duel: x.leaderDuel }), "board.versus");
    add(`radar-noise-${h}d`, "early prediction", `growth beyond the counting noise, ${h} days`,
      "the simple ranking", duelState({ a: x.noise, b: x.rank, duel: x.noiseDuel }), "board.versus");
  }

  const g = board?.googleRace?.all;
  add("before-google", "before the market", "sealed calls against Google's own search", "Google's search box and trending",
    g ? raceState({ ahead: g.ahead, behind: g.googleFirst, quiet: g.quiet, unread: g.unread })
      : { state: "UNVERIFIED", why: "record_missing" }, "board.googleRace");
  const rv = board?.rivals?.all;
  add("before-rivals", "before the market", "sealed calls against the trend companies' open feeds",
    "Trendalytics, FastMoss, Jungle Scout feeds",
    rv ? raceState({ ahead: rv.ahead, behind: rv.rivalFirst, quiet: rv.quiet }) : { state: "UNVERIFIED", why: "record_missing" },
    "board.rivals");

  const share = (t) => {
    const m = /(\d+)\/(\d+)/.exec(String(t || ""));
    return m ? { hits: +m[1], of: +m[2] } : null;
  };
  const looks = [
    ["EXP-009", "GENESIS (EXP-009)", (r) => [share(r.evaluation_precision?.genesis), share(r.evaluation_precision?.momentum), "momentum"]],
    ["EXP-011", "GENESIS NEXT (EXP-011), its chosen contender", (r) => [share(r.evaluation_once_per_listing?.accel), share(r.evaluation_once_per_listing?.radar), "the radar's rule"]],
  ];
  for (const [id, label, pick] of looks) {
    const e = exps[id];
    const r0 = Array.isArray(e?.results) ? e.results[e.results.length - 1] || {} : {};
    const [side, base, baseName] = e ? pick(r0) : [null, null, ""];
    const below = !!(side && base && side.hits / side.of < base.hits / base.of);
    add(`genesis-${id.toLowerCase()}`, "early prediction", `${label}, look back on the product memory`, baseName,
      e && side && base ? { ...lookBackState({ verdict: "NOT_PROVEN", below }), side, base } : { state: "UNVERIFIED", why: "record_missing" },
      `research/experiments/${id}.json`);
  }

  const blocked = [
    ["whatsapp-advisor", "customer value", "the WhatsApp shopping advisor", "PriceWhisper, NudgeIt (WhatsApp price bots)",
      "built in code, not connected: needs the owner's number, a Meta app and four secrets"],
    ["agentic-benchmark", "decision quality", "GENESIS on a public shopping-agent benchmark", "Visa Agentic Commerce Benchmark, EComAgentBench",
      "running a language-model agent on 662 tasks costs model calls the owner has not approved"],
    ["wholesale-sourcing", "coverage", "wholesale (factory) prices for bulk orders", "1688 buying agents",
      "1688's official API needs a Chinese merchant account; scraping is never used"],
  ];
  for (const [id, area, what, ys, why] of blocked) add(id, area, what, ys, { state: "BLOCKED", why }, "not built");

  const unmeasured = [
    ["deal-verdict", "factual accuracy", "'real or fake sale' verdicts from the sealed price record", "AliHelper, Keepa-style histories",
      "no independent audit of the verdicts against an outside price record yet"],
    ["customer-outcomes", "customer value", "users who return, pay or save money", "any competitor",
      "no measured cohort of real users yet"],
  ];
  for (const [id, area, what, ys, why] of unmeasured) add(id, area, what, ys, { state: "UNVERIFIED", why }, "not measured");

  const count = Object.fromEntries(STATES.map((s) => [s, rows.filter((r) => r.state === s).length]));
  return { protocol: "exp-014", rows, count, superiority: count.SUPERIORITY_VERIFIED > 0 };
}
