// 🧪 EXP-009, the GENESIS challenge (18.12, the owner: "prove on the real archive, with no future data, whether
// GENESIS beats the existing radar; if not, write NOT PROVEN"). Research only, pure but for node:crypto: nothing of a
// radar, the hunter, the site or the archive reads it or changes. It reuses EXP-004's morning (winnerStudy.morning)
// and the GENESIS modules exactly as built in PR 474.
//
// THE PROTOCOL (research/experiments/EXP-009.json pins the hash of this block; written before any real run):
//   Mornings     : every memory day d whose d + 7 is in the memory (winnerStudy.morning). Sorted by date; the earlier
//                  half (floor(n/2)) is DEVELOPMENT, the later half is EVALUATION. Every claim below is read on the
//                  EVALUATION half only; nothing is fitted on it.
//   Pool         : the same for every contender: the morning's listings with >= 10 orders on d (EXP-004).
//   Contenders   : top 20 of the pool each, ties by item number.
//                  genesis    : the GENESIS score of genesisShadow.shadowRank on the memory up to d (momentum x
//                               min(1, observations / 7)); a pool item without a GENESIS candidate row is not eligible.
//                  radar      : the simple ranking (pace7, d against d-7), the rule the radar's blind-test leader follows
//                               since 2.12 (EXP-004/007 `rank`). A reproduction from the memory, never V1's sealed picks.
//                  popularity : the most orders on d.
//                  momentum   : GENESIS's momentum alone (log growth per day between its last two readings).
//                  random     : the day's hash order (EXP-004 `random`).
//   Components   : dna        : Product DNA + Commercial DNA's opportunity rule (genesisOpportunity: growth3 > 0 and
//                               growth7 > 0, recent coverage >= 5/7, score min(log1p g3, log1p g7) x coverage), pool only.
//                  commercial : among GENESIS's eligible pool items, DEMAND_UP_PRICE_DOWN against DEMAND_UP_PRICE_NOT_DOWN
//                               (genesisCommercialDNA on the radar's own shekel prices): the hit share of each, Fisher.
//                  adaptive   : genesisLearning.chooseStrategy over the grades of genesis/popularity/momentum whose
//                               outcome day is before d (known that morning); its selected list, else it abstains.
//                  veto       : adaptive with genesisFailureMemory's veto on the same matured outcomes.
//                  hunter     : NOT TESTABLE on history: the archive's readings were not allocated by it. Its plan is
//                               made each morning and its observation yield is printed as a description only.
//                  evidence   : every evaluation morning's GENESIS sheet (genesisProtocol) is sealed, graded, then three
//                               tampered copies (a pick, a baseline, the protocol) must each be refused.
//   Outcome      : a pick is a HIT when its on-time reading on d + 7 doubled and added an order (EXP-004 line 100);
//                  a pick read late or never is UNREAD: never a hit, never a miss. Worst case counts UNREAD as a miss.
//   Measures     : precision (hits / graded), coverage (graded / picks), missing share, worst-case precision,
//                  stability (mean Jaccard of a contender's consecutive lists), lead (for a listing both genesis and
//                  radar listed and that was a hit for either, the first morning each listed it), store calls (0).
//   Decision     : a contender LEADS the radar only when, on the EVALUATION half, it won more mornings than it lost
//                  (morning precision, both sides with >= 10 graded picks; other mornings are UNREAD), two-sided sign
//                  test p <= 0.05, AND its pooled precision is higher. Otherwise NOT PROVEN (or BEHIND by the mirror).
//                  Failure memory improves only if veto beats adaptive by the same rule; else it is not an improvement.
//   Forward      : the same lists for the newest memory morning are sealed (sha256 printed in the public log, the
//                  sheets kept encrypted beside EXP-007's from main only) and graded by the same rule; the decision is
//                  read once at 20 counted mornings. Merging decides when it starts; nothing earlier counts.

import { createHash } from "node:crypto";
import { firstSeen, morning, signTest, WS } from "./winnerStudy.js";
import { shadowRank } from "./genesisShadow.mjs";
import { rowsFromMemory } from "./genesisMemory.mjs";
import { commercialDNA } from "./genesisCommercialDNA.mjs";
import { chooseStrategy } from "./genesisLearning.mjs";
import { failureMemory } from "./genesisFailureMemory.mjs";
import { planMeasurements } from "./genesisHunter.mjs";
import { prepareSheet, gradeSheet } from "./genesisProtocol.mjs";

export const GC = Object.freeze({ version: "genesis-challenge-1", top: 20, minRead: 10, alpha: 0.05 });
export const SIDES = Object.freeze(["genesis", "radar", "popularity", "momentum", "random", "dna"]);
const byId = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
const addDays = (d, n) => new Date(Date.parse(`${d}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10);

/** One-sided Fisher exact p (a/b larger share than c/d). */
export function fisherGreater(a, n1, c, n2) {
  if (!n1 || !n2) return null;
  const K = a + c, N = n1 + n2;
  const lf = (x) => { let s = 0; for (let i = 2; i <= x; i++) s += Math.log(i); return s; };
  const lc = (n, k) => lf(n) - lf(k) - lf(n - k);
  const den = lc(N, K);
  let p = 0;
  for (let x = a; x <= Math.min(n1, K); x++) if (K - x <= n2) p += Math.exp(lc(n1, x) + lc(n2, K - x) - den);
  return Math.min(1, p);
}

/** The lists of one morning (pure, uses nothing after d). `rows` = rowsFromMemory(byDay). */
export function listsOf(byDay, rows, d, { first, memStart, grades = [], failures = [], seed = "exp-009" } = {}) {
  const m = morning(byDay, d, { first, memStart });
  if (!m) return null;
  const pool = new Map(m.rows.map((r) => [r.id, r]));
  const pastRows = rows.filter((r) => r.day <= d);
  const sh = shadowRank(pastRows, d, 0);
  const gc = sh.candidates.filter((c) => pool.has(c.id));
  const top = (arr, key) => [...arr].sort((a, b) => b[key] - a[key] || byId(a.id, b.id)).slice(0, GC.top).map((x) => x.id);
  const pastDays = Object.fromEntries(Object.entries(byDay).filter(([x]) => x <= d));
  const profiles = commercialDNA(pastDays, d, { comparablePrices: true });
  const prof = new Map(profiles.map((p) => [p.id, p]));
  const dnaScore = (p) => Math.min(Math.log1p(p.growth3), Math.log1p(p.growth7)) * p.recentCoverage;
  const dnaPool = profiles.filter((p) => pool.has(p.id) && p.orders !== null && p.growth3 !== null && p.growth7 !== null && p.recentCoverage >= 5 / 7 && p.consistentGrowth).map((p) => ({ id: p.id, s: dnaScore(p) }));
  const lists = {
    genesis: top(gc, "score"),
    radar: m.lists.rank.map((r) => r.id),
    popularity: [...m.rows].sort((a, b) => b.base - a.base || byId(a.id, b.id)).slice(0, GC.top).map((r) => r.id),
    momentum: top(gc, "momentum"),
    random: m.lists.random.map((r) => r.id),
    dna: top(dnaPool, "s"),
  };
  const learning = chooseStrategy(grades, d);
  const memory = failureMemory(failures, d);
  const hist = memory.strategies.find((s) => s.strategy === learning.selected);
  const veto = Boolean(hist && hist.observations >= 20 && (hist.misses + hist.unknown) / hist.observations >= 0.8);
  lists.adaptive = learning.selected ? lists[learning.selected] : null;
  lists.veto = learning.selected && !veto ? lists[learning.selected] : null;
  const joint = new Map(gc.map((c) => [c.id, prof.get(c.id)?.jointSignal || "UNKNOWN"]));
  const plan = planMeasurements(profiles.filter((p) => pool.has(p.id)), { cutoff: d, budget: 24, seed });
  return { d, T: m.T, m, lists, learning: { selected: learning.selected, matureDays: learning.matureDays }, veto, joint, plan, eligibleGenesis: gc.length, pool: pool.size };
}

/** Grade a list against the morning's own on-time readings (pure). */
export function gradeList(m, ids) {
  if (!ids) return null;
  const rows = new Map(m.rows.map((r) => [r.id, r]));
  let hits = 0, graded = 0;
  const hitIds = [], gradedIds = [];
  for (const id of ids) { const r = rows.get(id); if (r?.obs !== "ON_TIME") continue; graded += 1; gradedIds.push(id); if (r.win) { hits += 1; hitIds.push(id); } }
  return { picks: ids.length, graded, hits, hitIds, gradedIds };
}

const share = (h, n) => (n ? h / n : null);
function duel(evals, side, other = "radar") {
  let won = 0, lost = 0, tied = 0, unread = 0, aH = 0, aG = 0, bH = 0, bG = 0;
  for (const e of evals) {
    const a = e.grades[side], b = e.grades[other];
    if (!a || !b || a.graded < GC.minRead || b.graded < GC.minRead) { unread += 1; continue; }
    aH += a.hits; aG += a.graded; bH += b.hits; bG += b.graded;
    const pa = a.hits / a.graded, pb = b.hits / b.graded;
    if (pa > pb) won += 1; else if (pa < pb) lost += 1; else tied += 1;
  }
  const p = signTest(won, lost);
  const verdict = won > lost && p <= GC.alpha && share(aH, aG) > share(bH, bG) ? "LEADS" : lost > won && p <= GC.alpha && share(aH, aG) < share(bH, bG) ? "BEHIND" : "NOT_PROVEN";
  return { side, other, counted: won + lost + tied, won, lost, tied, unread, p, precision: share(aH, aG), otherPrecision: share(bH, bG), fisher: fisherGreater(aH, aG, bH, bG), verdict };
}

const jaccard = (a, b) => { const A = new Set(a), B = new Set(b); const i = [...A].filter((x) => B.has(x)).length; const u = new Set([...A, ...B]).size; return u ? i / u : null; };

/** The whole look back (pure). */
export function challenge(byDay, { log = () => {} } = {}) {
  const rows = rowsFromMemory(byDay);
  const days = Object.keys(byDay).sort();
  const first = firstSeen(byDay), memStart = days[0];
  const all = days.filter((d) => byDay[addDays(d, WS.h)]);
  const evals = [];
  const grades = [], failures = [];
  const pending = []; // morning results not yet known to later mornings (released when outcome day < cutoff)
  for (const d of all) {
    const known = pending.filter((p) => p.outcomeDay < d);
    for (const k of known) { grades.push(k.grade); failures.push(...k.failures); pending.splice(pending.indexOf(k), 1); }
    const L = listsOf(byDay, rows, d, { first, memStart, grades, failures });
    if (!L) continue;
    const g = {};
    for (const [side, ids] of Object.entries(L.lists)) g[side] = gradeList(L.m, ids);
    const res = (name) => { const x = g[name]; return { hits: x.hits, misses: x.graded - x.hits, unknown: x.picks - x.graded, total: x.picks }; };
    pending.push({
      outcomeDay: L.T,
      grade: { status: "EXPERIMENTAL", outcomeDay: L.T, results: { genesis: res("genesis"), popularity: res("popularity"), momentum: res("momentum") } },
      failures: ["genesis", "popularity", "momentum"].flatMap((s) => L.lists[s].map((id) => { const r = L.m.rows.find((x) => x.id === id); return { strategy: s, id, outcomeDay: L.T, outcome: r?.obs !== "ON_TIME" ? "UNKNOWN" : r.win ? "HIT" : "MISS" }; })),
    });
    const rowOf = new Map(L.m.rows.map((r) => [r.id, r]));
    const winIds = new Set(L.m.rows.filter((r) => r.obs === "ON_TIME" && r.win).map((r) => r.id));
    const commercial = {};
    for (const [id, j] of L.joint) { const r = rowOf.get(id); if (r?.obs !== "ON_TIME") continue; const c = (commercial[j] ||= { graded: 0, hits: 0 }); c.graded += 1; if (r.win) c.hits += 1; }
    const yieldOf = (ids) => ids.filter((id) => rowOf.get(id)?.obs === "ON_TIME").length;
    evals.push({ d, lists: L.lists, grades: g, learning: L.learning, veto: L.veto, pool: L.pool, eligibleGenesis: L.eligibleGenesis, winners: winIds.size, commercial, hunter: { exploration: L.plan.exploration.length, exploitation: L.plan.exploitation.length, explorationRead: yieldOf(L.plan.exploration), exploitationRead: yieldOf(L.plan.exploitation) } });
    log(`genesis challenge morning ${d}: pool ${L.pool} · winners ${winIds.size} · genesis eligible ${L.eligibleGenesis} · learning ${L.learning.selected || "abstain"} (${L.learning.matureDays} matured)`);
  }
  for (const k of pending) { grades.push(k.grade); failures.push(...k.failures); }
  const half = Math.floor(evals.length / 2);
  const dev = evals.slice(0, half), test = evals.slice(half);
  const pooled = (list, side) => {
    let picks = 0, graded = 0, hits = 0, mornings = 0;
    for (const e of list) { const g = e.grades[side]; if (!g) continue; mornings += 1; picks += g.picks; graded += g.graded; hits += g.hits; }
    return { mornings, picks, graded, hits, precision: share(hits, graded), coverage: share(graded, picks), missing: share(picks - graded, picks), worstCase: share(hits, picks) };
  };
  const stability = (side) => { const j = []; for (let i = 1; i < evals.length; i++) { const a = evals[i - 1].lists[side], b = evals[i].lists[side]; if (a && b) { const v = jaccard(a, b); if (v !== null) j.push(v); } } return j.length ? j.reduce((s, x) => s + x, 0) / j.length : null; };
  const lead = (() => {
    const firstOn = (side) => { const f = new Map(); for (const e of evals) for (const id of e.lists[side] || []) if (!f.has(id)) f.set(id, e.d); return f; };
    const fg = firstOn("genesis"), fr = firstOn("radar");
    const hit = new Set(evals.flatMap((e) => [...(e.grades.genesis?.hitIds || []), ...(e.grades.radar?.hitIds || [])]));
    const diffs = [];
    let onlyG = 0, onlyR = 0;
    for (const id of hit) { const a = fg.get(id), b = fr.get(id); if (a && b) diffs.push((Date.parse(b) - Date.parse(a)) / 86400000); else if (a) onlyG += 1; else if (b) onlyR += 1; }
    diffs.sort((x, y) => x - y);
    return { hitListings: hit.size, both: diffs.length, genesisEarlier: diffs.filter((x) => x > 0).length, radarEarlier: diffs.filter((x) => x < 0).length, same: diffs.filter((x) => x === 0).length, medianDaysGenesisAhead: diffs.length ? diffs[Math.floor(diffs.length / 2)] : null, onlyGenesis: onlyG, onlyRadar: onlyR };
  })();
  const commercial = (() => {
    const t = {};
    for (const e of test) for (const [k, v] of Object.entries(e.commercial)) { const c = (t[k] ||= { graded: 0, hits: 0 }); c.graded += v.graded; c.hits += v.hits; }
    const a = t.DEMAND_UP_PRICE_DOWN || { graded: 0, hits: 0 }, b = t.DEMAND_UP_PRICE_NOT_DOWN || { graded: 0, hits: 0 };
    return { groups: t, priceDownShare: share(a.hits, a.graded), priceNotDownShare: share(b.hits, b.graded), fisher: fisherGreater(a.hits, a.graded, b.hits, b.graded) };
  })();
  const hunter = test.reduce((s, e) => ({ exploration: s.exploration + e.hunter.exploration, explorationRead: s.explorationRead + e.hunter.explorationRead, exploitation: s.exploitation + e.hunter.exploitation, exploitationRead: s.exploitationRead + e.hunter.exploitationRead }), { exploration: 0, explorationRead: 0, exploitation: 0, exploitationRead: 0 });
  const sidesAll = [...SIDES, "adaptive", "veto"];
  return {
    version: GC.version, mornings: evals.length, development: { from: dev[0]?.d ?? null, to: dev.at(-1)?.d ?? null, n: dev.length }, evaluation: { from: test[0]?.d ?? null, to: test.at(-1)?.d ?? null, n: test.length },
    pooled: Object.fromEntries(sidesAll.map((s) => [s, { development: pooled(dev, s), evaluation: pooled(test, s) }])),
    duels: Object.fromEntries(sidesAll.filter((s) => s !== "radar").map((s) => [s, duel(test, s)])),
    failureLearning: duel(test, "veto", "adaptive"),
    adaptiveSelected: Object.fromEntries(Object.entries(test.reduce((c, e) => { const k = e.learning.selected || "abstain"; c[k] = (c[k] || 0) + 1; return c; }, {}))),
    vetoFired: test.filter((e) => e.veto).length,
    stability: Object.fromEntries(SIDES.map((s) => [s, stability(s)])),
    lead, commercial, hunter: { ...hunter, testable: false, note: "the archive was not allocated by the plan; a description only" },
    storeCalls: 0, superiorityProven: false,
    evals,
    matured: { grades, failures },
  };
}

/** The forward lists of morning d (pure): the very listsOf of the look back, with an empty target day so the
 *  morning's pool exists before its outcome; learning and failure memory see only outcomes dated before d. */
export function forwardLists(byDay, rows, d, { grades = [], failures = [] } = {}) {
  if (byDay[addDays(d, WS.h)]) throw new Error("forward lists are for a morning whose outcome is not in the memory yet");
  const ghost = { ...byDay, [addDays(d, WS.h)]: { o: {}, p: {} } };
  const first = firstSeen(byDay), memStart = Object.keys(byDay).sort()[0];
  const known = grades.filter((g) => g.outcomeDay < d), fails = failures.filter((f) => f.outcomeDay < d);
  const L = listsOf(ghost, rows, d, { first, memStart, grades: known, failures: fails });
  if (!L) return null;
  const base = Object.fromEntries(L.m.rows.map((r) => [r.id, r.base]));
  return { d, outcomeDay: L.T, lists: { ...L.lists, next: null }, base, learning: L.learning, veto: L.veto };
}

/** Evidence verification on one morning (pure): seal, grade, and refuse three tampered copies. */
export function evidenceDrill(rows, d) {
  const sheet = prepareSheet(rows, d);
  const T = sheet.body.outcomeDay;
  const ok = (() => { try { gradeSheet(sheet, rows, { expectedSha: sheet.sha, observedThrough: T }); return true; } catch { return false; } })();
  const tamper = [
    (s) => { if (s.body.prediction.genesis.length) s.body.prediction.genesis[0] = "999999999999"; else s.body.prediction.genesis.push("999999999999"); },
    (s) => { if (s.body.baseline.length) s.body.baseline[0].orders += 1; else s.body.baseline.push({ id: "1", day: d, orders: 1 }); },
    (s) => { s.body.protocol = { ...s.body.protocol, growth: 0.1 }; },
  ];
  let refused = 0;
  for (const t of tamper) { const c = structuredClone(sheet); t(c); try { gradeSheet(c, rows, { expectedSha: sheet.sha, observedThrough: T }); } catch { refused += 1; } }
  return { d, sealed: sheet.sha, graded: ok, tampered: tamper.length, refused };
}

/** The sheet sealed for the forward test (pure): the newest morning with an on-d reading; text and sha. */
export function forwardSheet(byDay, rows, d) {
  const pool = Object.entries(byDay[d]?.o || {}).filter(([, b]) => Number.isFinite(b) && b >= WS.minOrders);
  if (!pool.length) return null;
  const poolIds = new Set(pool.map(([id]) => id));
  const sh = shadowRank(rows.filter((r) => r.day <= d), d, 0);
  const gc = sh.candidates.filter((c) => poolIds.has(c.id));
  const before = byDay[addDays(d, -7)]?.o || {};
  const top = (arr, key) => [...arr].sort((a, b) => b[key] - a[key] || byId(a.id, b.id)).slice(0, GC.top).map((x) => x.id);
  const paced = pool.filter(([id]) => Number.isFinite(before[id]) && before[id] > 0).map(([id, b]) => ({ id, pace: b / before[id], base: b }));
  const fnv = (s) => { let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; } return h; };
  const lists = {
    genesis: top(gc, "score"),
    radar: [...paced].sort((a, b) => b.pace - a.pace || b.base - a.base || byId(a.id, b.id)).slice(0, GC.top).map((x) => x.id),
    popularity: [...pool].sort((a, b) => b[1] - a[1] || byId(a[0], b[0])).slice(0, GC.top).map(([id]) => id),
    momentum: top(gc, "momentum"),
    random: [...pool].map(([id]) => id).sort((a, b) => fnv(`${d}|${a}`) - fnv(`${d}|${b}`)).slice(0, GC.top),
  };
  const base = Object.fromEntries(pool);
  const lines = [`genesis|${GC.version}|${d}`];
  for (const s of ["genesis", "radar", "popularity", "momentum", "random"]) lists[s].forEach((id, i) => lines.push(`${s}|${i + 1}|${id}|${base[id]}`));
  const text = lines.join("\n");
  return { d, lists, text, sha: createHash("sha256").update(text).digest("hex") };
}
