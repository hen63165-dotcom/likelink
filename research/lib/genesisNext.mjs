// 🧪 EXP-011, GENESIS NEXT (18.12; the owner: "a better predictor, proven, by a meaningful margin; find out why the
// lead vanished in EXP-010; test every component on its own; a product's own behaviour change, early acceleration,
// false trends, learning from real outcomes; NOT PROVEN when the targets are not met"). Research only, pure: no node
// module, no network, nothing of a radar, the hunter, the site or the archive reads it or changes. It reuses EXP-004's
// morning (winnerStudy.morning) and its outcome rule; EXP-009 and EXP-010 are not changed.
//
// THE PROTOCOL (research/experiments/EXP-011.json pins the hash of this block; written before any EXP-011 contender
// was run on real data):
//   Mornings     : every memory day d whose d + 7 is in the memory; earlier half DEVELOPMENT, later half EVALUATION
//                  (the same split as EXP-009). Known limit: EXP-009/010 already read the radar's, GENESIS's and the
//                  baselines' results on this evaluation half; the EXP-011 contenders below were never run on it.
//   Pool, budget : EXP-004's pool (>= 10 orders on d); every contender names 20 a morning; 0 store calls.
//   Outcome      : EXP-004's: an on-time reading on d + 7 that doubled and added an order is a HIT; late or missing is
//                  UNREAD (never a hit, never a miss).
//   Features     : only readings on or before d, of the listing itself: b = orders(d); b3, b7, b10 = orders 3, 7, 10
//                  days before (when read); pace7 = b / b7; rate3 = ln(b / b3) / 3; prior = ln(b3 / b10) / 7;
//                  accel = rate3 − prior (its own behaviour change); rises = readings in d−7..d higher than the reading
//                  before; jump = the largest single rise / (b − b7) when b > b7 (one jump carrying the week reads as a
//                  false trend); z = (b − b7) / sqrt(b7 + 1); price(d) and a cut of >= 5% since d−7.
//   Baselines    : radar      — the existing radar's rule (pace7 descending, EXP-004 `rank`), as it runs;
//                  radarFresh — the same rule without listings it named on any of its previous 7 mornings;
//                  momentum3  — rate3 descending; z — z descending; random — EXP-004's hash order.
//   Contenders   : accel  — accel descending among rate3 > 0 (a listing speeding up against its own past);
//                  steady — the radar's order among pace7 > 1 with rises >= 3 and jump <= 0.6 (false trends out);
//                  learn  — a logistic model (L2 0.01, standardised, Newton) on [ln b, has7, ln pace7, has3, rate3,
//                           has10, accel, rises, jump, ln(1+price), cut], trained each morning ONLY on pool rows of
//                           mornings whose outcome day is before d (read on time), abstaining below 20 positives;
//                           every positive kept, negatives capped at 20,000 by hash order (a fixed, outcome-blind cut);
//                  learnSteady — learn's order with steady's false-trend filter (rises >= 3, jump <= 0.6).
//                  Each contender also runs FRESH (without listings it named on its previous 7 mornings): 8 in all.
//   Counting     : EXP-010 showed repeats made the earlier lead. Every claim counts a listing ONCE per strategy, at
//                  its first on-time-graded pick in the half read (once-precision = hits / listings).
//   Choice       : ONE contender, chosen on DEVELOPMENT alone: the highest once-precision among those with >= 30
//                  graded listings there (ties to the earlier in the list above). Nothing is chosen on EVALUATION.
//   Decision     : on EVALUATION, the chosen contender is PROVEN only if ALL hold:
//                  (1) once-precision >= 1.5 × the radar's, one-sided Fisher p <= 0.05;
//                  (2) higher than each strong baseline (radarFresh, momentum3, z) and Fisher p <= 0.05 against the
//                      best of them;
//                  (3) higher than the radar in each half of the evaluation period (its own two sub-periods);
//                  (4) coverage: distinct hit listings it caught >= 0.9 × the radar's;
//                  (5) lead: among hit listings both named, the median of (radar's first day − its first day) >= 2.
//                  Otherwise NOT PROVEN, with every criterion's own result printed. A look back proves nothing about
//                  the future; the forward test below decides.
//   Ablation     : learn with each feature group left out (pace, speed: rate3/prior/accel, false trend: rises/jump,
//                  price, size) and each rule against its parent (steady vs radar, FRESH vs raw), once-precision on
//                  EVALUATION, printed as diagnostics only; nothing is chosen from them.
//   Commercial   : per once-counted graded pick: orders added (y − b) and shekels added ((y − b) × price(d)); the
//                  commission each would earn is not in the memory and is said so.
//   Forward      : the chosen contender's list for the newest memory morning is sealed with EXP-009's eight (as
//                  `next`), graded by EXP-004's rule; read once at 20 counted mornings: more mornings won than lost
//                  against the radar (both >= 10 graded), sign test p <= 0.05, and a higher once-precision.

import { firstSeen, morning, signTest, WS } from "./winnerStudy.js";

export const GN = Object.freeze({ version: "genesis-next-1", maxNeg: 20000, top: 20, freshDays: 7, minDev: 30, minPos: 20, l2: 0.01, lift: 1.5, steadyRises: 3, steadyJump: 0.6, alpha: 0.05, coverage: 0.9, leadDays: 2 });
export const CONTENDERS = Object.freeze(["accel", "steady", "learn", "learnSteady"]);
export const BASELINES = Object.freeze(["radar", "radarFresh", "momentum3", "z", "random"]);
export const FEATURES = Object.freeze(["lnb", "has7", "lnPace7", "has3", "rate3", "has10", "accel", "rises", "jump", "lnPrice", "cut"]);
export const GROUPS = Object.freeze({ pace: ["has7", "lnPace7"], speed: ["has3", "rate3", "has10", "accel"], falseTrend: ["rises", "jump"], price: ["lnPrice", "cut"], size: ["lnb"] });
const DAY = 86_400_000;
const addDays = (d, n) => new Date(Date.parse(`${d}T00:00:00Z`) + n * DAY).toISOString().slice(0, 10);
const byId = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
const num = (v) => (Number.isFinite(v) ? v : null);

/** One-sided Fisher exact p (a/n1 larger share than c/n2). */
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

/** A listing's own features at d (pure; reads only days <= d). */
export function featuresOf(byDay, id, d) {
  const at = (k) => num(byDay[addDays(d, -k)]?.o?.[id]);
  const b = at(0), b3 = at(3), b7 = at(7), b10 = at(10);
  const pace7 = b7 && b7 > 0 ? b / b7 : null;
  const rate3 = b3 && b3 > 0 && b > 0 ? Math.log(b / b3) / 3 : null;
  const prior = b3 && b10 && b10 > 0 && b3 > 0 ? Math.log(b3 / b10) / 7 : null;
  const accel = rate3 != null && prior != null ? rate3 - prior : null;
  let rises = 0, prev = null, big = 0;
  for (let k = 7; k >= 0; k--) { const v = at(k); if (v == null) continue; if (prev != null && v > prev) { rises += 1; big = Math.max(big, v - prev); } prev = v; }
  const jump = b7 != null && b > b7 ? big / (b - b7) : null;
  const z = b7 != null ? (b - b7) / Math.sqrt(b7 + 1) : null;
  const p1 = num(byDay[d]?.p?.[id]), p0 = num(byDay[addDays(d, -7)]?.p?.[id]);
  const cut = p1 != null && p0 != null && p1 < p0 * 0.95 ? 1 : 0;
  return { b, b3, b7, b10, pace7, rate3, prior, accel, rises, jump, z, price: p1, cut };
}

export function vectorOf(f) {
  return {
    lnb: Math.log(f.b), has7: f.pace7 != null ? 1 : 0, lnPace7: f.pace7 != null ? Math.log(f.pace7) : 0, has3: f.rate3 != null ? 1 : 0, rate3: f.rate3 ?? 0,
    has10: f.accel != null ? 1 : 0, accel: f.accel ?? 0, rises: f.rises, jump: f.jump ?? 0, lnPrice: f.price != null ? Math.log1p(f.price) : 0, cut: f.cut,
  };
}

/** L2 logistic regression by Newton steps on standardised columns (pure). Returns a scorer or null. */
export function fitLogistic(X, y, { l2 = GN.l2, iters = 8 } = {}) {
  const n = X.length, k = X[0]?.length || 0;
  if (!n || !k) return null;
  const mu = Array(k).fill(0), sd = Array(k).fill(0);
  for (const r of X) for (let j = 0; j < k; j++) mu[j] += r[j] / n;
  for (const r of X) for (let j = 0; j < k; j++) sd[j] += (r[j] - mu[j]) ** 2 / n;
  for (let j = 0; j < k; j++) sd[j] = Math.sqrt(sd[j]) || 1;
  const Z = X.map((r) => [1, ...r.map((v, j) => (v - mu[j]) / sd[j])]);
  const K = k + 1;
  let w = Array(K).fill(0);
  for (let it = 0; it < iters; it++) {
    const g = Array(K).fill(0), H = Array.from({ length: K }, () => Array(K).fill(0));
    for (let i = 0; i < n; i++) {
      const z = Z[i]; let s = 0; for (let j = 0; j < K; j++) s += w[j] * z[j];
      const p = 1 / (1 + Math.exp(-s)), q = p * (1 - p);
      for (let j = 0; j < K; j++) { g[j] += (p - y[i]) * z[j]; for (let l = j; l < K; l++) H[j][l] += q * z[j] * z[l]; }
    }
    for (let j = 0; j < K; j++) { for (let l = 0; l < j; l++) H[j][l] = H[l][j]; if (j) { g[j] += l2 * n * w[j]; H[j][j] += l2 * n; } H[j][j] += 1e-9; }
    const step = solve(H, g);
    if (!step) break;
    w = w.map((v, j) => v - step[j]);
    if (Math.max(...step.map(Math.abs)) < 1e-6) break;
  }
  return (r) => { let s = w[0]; for (let j = 0; j < k; j++) s += w[j + 1] * (r[j] - mu[j]) / sd[j]; return s; };
}
function solve(A, b) {
  const n = b.length, M = A.map((r, i) => [...r, b[i]]);
  for (let c = 0; c < n; c++) {
    let p = c; for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r;
    if (Math.abs(M[p][c]) < 1e-12) return null;
    [M[c], M[p]] = [M[p], M[c]];
    for (let r = 0; r < n; r++) if (r !== c) { const f = M[r][c] / M[c][c]; for (let j = c; j <= n; j++) M[r][j] -= f * M[c][j]; }
  }
  return M.map((r, i) => r[n] / r[i]);
}

const steadyOk = (f) => f.pace7 != null && f.pace7 > 1 && f.rises >= GN.steadyRises && f.jump != null && f.jump <= GN.steadyJump;

/** Every list of one morning (pure). `train` = rows of earlier mornings whose outcome day is before d. */
export function nextLists(byDay, d, { first, memStart, train = [], recent = {}, cols = FEATURES } = {}) {
  const m = morning(byDay, d, { first, memStart });
  if (!m) return null;
  const rows = m.rows.map((r) => { const f = featuresOf(byDay, r.id, d); return { ...r, f, v: vectorOf(f) }; });
  const take = (arr) => arr.slice(0, GN.top).map((r) => r.id);
  const order = (arr, key) => [...arr].sort((a, b) => key(b) - key(a) || b.base - a.base || byId(a.id, b.id));
  const pos = train.reduce((s, r) => s + r.y, 0);
  const model = (keep) => {
    if (pos < GN.minPos || train.length - pos < GN.minPos) return null;
    const idx = keep.map((c) => FEATURES.indexOf(c));
    const fit = fitLogistic(train.map((r) => idx.map((i) => r.x[i])), train.map((r) => r.y));
    return fit ? (row) => fit(idx.map((i) => row.x[i])) : null;
  };
  const withX = rows.map((r) => ({ ...r, x: FEATURES.map((c) => r.v[c]) }));
  const scoreLearn = model(cols);
  const ordered = {
    radar: order(withX.filter((r) => r.f.pace7 != null), (r) => r.f.pace7),
    momentum3: order(withX.filter((r) => r.f.rate3 != null), (r) => r.f.rate3),
    z: order(withX.filter((r) => r.f.z != null), (r) => r.f.z),
    accel: order(withX.filter((r) => r.f.accel != null && r.f.rate3 > 0), (r) => r.f.accel),
    steady: order(withX.filter((r) => steadyOk(r.f)), (r) => r.f.pace7),
    learn: scoreLearn ? order(withX, scoreLearn) : null,
    learnSteady: scoreLearn ? order(withX.filter((r) => steadyOk(r.f)), scoreLearn) : null,
  };
  const lists = { random: m.lists.random.map((r) => r.id) };
  for (const [k, arr] of Object.entries(ordered)) lists[k] = arr ? take(arr) : null;
  const fresh = (k, arr) => { if (!arr) return null; const seen = recent[k] || new Set(); return take(arr.filter((r) => !seen.has(r.id))); };
  lists.radarFresh = fresh("radarFresh", ordered.radar);
  for (const c of CONTENDERS) lists[`${c}Fresh`] = fresh(`${c}Fresh`, ordered[c]);
  // Ablation lists: learn without each feature group (diagnostic only).
  const ablation = {};
  for (const [g, drop] of Object.entries(GROUPS)) { const s = model(cols.filter((c) => !drop.includes(c))); ablation[`learn-${g}`] = s ? take(order(withX, s)) : null; }
  return { m, rows: withX, lists, ablation, trainRows: train.length, trainPos: pos };
}

/** Training rows of a morning (pure): its pool's on-time rows with their outcome, available once T < cutoff. */
const trainOf = (L) => L.rows.filter((r) => r.obs === "ON_TIME").map((r) => ({ x: r.x, y: r.win ? 1 : 0, h: fnv(`${L.m.d}|${r.id}`), T: L.m.T }));
const fnv = (s) => { let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; } return h; };
/** Every positive, and negatives capped at GN.maxNeg by hash order (pure, outcome-blind among negatives). */
export function capTrain(rows, max = GN.maxNeg) {
  const neg = rows.filter((r) => !r.y);
  if (neg.length <= max) return rows;
  const keep = new Set([...neg].sort((a, b) => a.h - b.h).slice(0, max));
  return rows.filter((r) => r.y || keep.has(r));
}

export const ALL = Object.freeze([...BASELINES, ...CONTENDERS, ...CONTENDERS.map((c) => `${c}Fresh`)]);

/** The whole look back (pure). Returns per-morning grades and the decision. */
export function genesisNext(byDay, { log = () => {} } = {}) {
  const days = Object.keys(byDay).sort();
  const first = firstSeen(byDay), memStart = days[0];
  const all = days.filter((d) => byDay[addDays(d, WS.h)]);
  const evals = [], train = [], pending = [];
  const history = {}; // strategy → [{d, ids}]
  for (const d of all) {
    for (const p of pending.filter((x) => x.T < d)) { train.push(...p.rows); pending.splice(pending.indexOf(p), 1); }
    const recent = {};
    for (const [k, h] of Object.entries(history)) recent[k] = new Set(h.filter((x) => x.d < d && x.d >= addDays(d, -GN.freshDays)).flatMap((x) => x.ids));
    const L = nextLists(byDay, d, { first, memStart, train: capTrain(train), recent });
    if (!L) continue;
    for (const [k, ids] of Object.entries(L.lists)) if (ids) (history[k] ||= []).push({ d, ids });
    pending.push({ T: L.m.T, rows: trainOf(L) });
    const rowOf = new Map(L.rows.map((r) => [r.id, r]));
    const picks = {};
    for (const [k, ids] of Object.entries({ ...L.lists, ...L.ablation })) {
      picks[k] = ids ? ids.map((id) => { const r = rowOf.get(id); return { id, on: r.obs === "ON_TIME", win: r.obs === "ON_TIME" && r.win, added: r.obs === "ON_TIME" ? r.y - r.base : null, price: r.f.price }; }) : null;
    }
    evals.push({ d, picks, trainRows: L.trainRows, trainPos: L.trainPos, winners: L.rows.filter((r) => r.obs === "ON_TIME" && r.win).length, pool: L.rows.length });
    log(`genesis next morning ${d}: pool ${L.rows.length} · train rows ${L.trainRows} (${L.trainPos} hits)`);
  }
  const half = Math.floor(evals.length / 2);
  const dev = evals.slice(0, half), test = evals.slice(half);
  for (const p of pending) train.push(...p.rows);
  const out = { version: GN.version, mornings: evals.length, development: span(dev), evaluation: span(test), ...decide(dev, test), evals };
  Object.defineProperty(out, "state", { value: { train, history, first, memStart }, enumerable: false });
  return out;
}

/** The forward list of one contender for morning d (pure): the same lists as the look back, with an empty target
 *  day so the morning's pool exists before its outcome; training only on outcomes dated before d, FRESH memory only
 *  of that contender's own earlier look-back mornings. Null when the contender abstains or is not named. */
export function nextForward(byDay, d, contender, state) {
  if (!contender) return null;
  if (byDay[addDays(d, WS.h)]) throw new Error("forward lists are for a morning whose outcome is not in the memory yet");
  const ghost = { ...byDay, [addDays(d, WS.h)]: { o: {}, p: {} } };
  const train = state.train.filter((r) => r.T < d);
  const recent = {};
  for (const [k, h] of Object.entries(state.history)) recent[k] = new Set(h.filter((x) => x.d < d && x.d >= addDays(d, -GN.freshDays)).flatMap((x) => x.ids));
  const L = nextLists(ghost, d, { first: state.first, memStart: state.memStart, train: capTrain(train), recent });
  return L ? L.lists[contender] ?? null : null;
}
const span = (l) => ({ from: l[0]?.d ?? null, to: l.at(-1)?.d ?? null, n: l.length });

/** Once-per-listing grading of a strategy over a list of mornings (pure). */
export function once(list, k) {
  const seen = new Map();
  for (const e of list) for (const p of e.picks[k] || []) if (p.on && !seen.has(p.id)) seen.set(p.id, { ...p, d: e.d });
  const v = [...seen.values()];
  const hits = v.filter((p) => p.win).length;
  const added = v.reduce((s, p) => s + Math.max(0, p.added), 0);
  const shekels = v.reduce((s, p) => s + (p.price != null ? Math.max(0, p.added) * p.price : 0), 0);
  let picks = 0, graded = 0;
  for (const e of list) for (const p of e.picks[k] || []) { picks += 1; if (p.on) graded += 1; }
  return { listings: v.length, hits, precision: v.length ? hits / v.length : null, picks, graded, repeat: v.length ? graded / v.length : null, ordersAdded: added, shekelsAdded: Math.round(shekels), perListingOrders: v.length ? added / v.length : null, hitIds: v.filter((p) => p.win).map((p) => p.id) };
}

const firstDays = (list, k) => { const f = new Map(); for (const e of list) for (const p of e.picks[k] || []) if (!f.has(p.id)) f.set(p.id, e.d); return f; };

/** The choice on development and the decision on evaluation (pure). */
export function decide(dev, test) {
  const keys = [...BASELINES, ...CONTENDERS, ...CONTENDERS.map((c) => `${c}Fresh`)];
  const devT = Object.fromEntries(keys.map((k) => [k, once(dev, k)]));
  const candidates = [...CONTENDERS, ...CONTENDERS.map((c) => `${c}Fresh`)];
  let chosen = null;
  for (const c of candidates) { const t = devT[c]; if (t.listings < GN.minDev) continue; if (!chosen || t.precision > devT[chosen].precision) chosen = c; }
  const evalT = Object.fromEntries(keys.map((k) => [k, once(test, k)]));
  const ablation = Object.fromEntries(Object.keys(GROUPS).map((g) => [`learn-${g}`, once(test, `learn-${g}`)]));
  if (!chosen) return { chosen: null, developmentTable: devT, evaluationTable: evalT, ablation, criteria: null, verdict: "NOT_PROVEN", reason: "no contender reached 30 graded listings on development" };
  const c = evalT[chosen], r = evalT.radar;
  const strong = ["radarFresh", "momentum3", "z"].map((k) => [k, evalT[k]]).sort((a, b) => (b[1].precision ?? -1) - (a[1].precision ?? -1));
  const [bestName, best] = strong[0];
  const mid = Math.floor(test.length / 2);
  const parts = [test.slice(0, mid), test.slice(mid)].map((l) => ({ from: l[0]?.d ?? null, to: l.at(-1)?.d ?? null, chosen: once(l, chosen), radar: once(l, "radar") }));
  const fc = firstDays(test, chosen), fr = firstDays(test, "radar");
  const hitIds = new Set([...c.hitIds, ...r.hitIds]);
  const diffs = [];
  for (const id of hitIds) { const a = fc.get(id), b = fr.get(id); if (a && b) diffs.push((Date.parse(b) - Date.parse(a)) / DAY); }
  diffs.sort((x, y) => x - y);
  const lead = { both: diffs.length, ahead: diffs.filter((x) => x > 0).length, behind: diffs.filter((x) => x < 0).length, same: diffs.filter((x) => x === 0).length, median: diffs.length ? diffs[Math.floor(diffs.length / 2)] : null, onlyChosen: [...hitIds].filter((id) => fc.has(id) && !fr.has(id)).length, onlyRadar: [...hitIds].filter((id) => fr.has(id) && !fc.has(id)).length };
  const pR = fisherGreater(c.hits, c.listings, r.hits, r.listings), pB = fisherGreater(c.hits, c.listings, best.hits, best.listings);
  const gt = (a, b) => a.precision != null && b.precision != null && a.precision > b.precision;
  const criteria = {
    lift: { ratio: r.precision ? c.precision / r.precision : null, fisher: pR, met: r.precision != null && c.precision != null && c.precision >= GN.lift * r.precision && pR != null && pR <= GN.alpha },
    strong: { best: bestName, fisher: pB, met: strong.every(([, t]) => gt(c, t)) && pB != null && pB <= GN.alpha },
    periods: { met: parts.every((p) => gt(p.chosen, p.radar)), parts: parts.map((p) => ({ from: p.from, to: p.to, chosen: p.chosen.precision, radar: p.radar.precision, chosenN: p.chosen.listings, radarN: p.radar.listings })) },
    coverage: { chosenHits: c.hits, radarHits: r.hits, met: c.hits >= GN.coverage * r.hits },
    lead: { ...lead, met: lead.median != null && lead.median >= GN.leadDays },
  };
  const proven = Object.values(criteria).every((x) => x.met);
  return { chosen, developmentTable: devT, evaluationTable: evalT, ablation, criteria, sign: morningDuel(test, chosen), verdict: proven ? "PROVEN" : "NOT_PROVEN" };
}

/** Morning duel against the radar (both >= 10 graded), for the record (pure). */
export function morningDuel(list, k, other = "radar") {
  let won = 0, lost = 0, tied = 0, unread = 0;
  for (const e of list) {
    const a = (e.picks[k] || []).filter((p) => p.on), b = (e.picks[other] || []).filter((p) => p.on);
    if (a.length < 10 || b.length < 10) { unread += 1; continue; }
    const pa = a.filter((p) => p.win).length / a.length, pb = b.filter((p) => p.win).length / b.length;
    if (pa > pb) won += 1; else if (pa < pb) lost += 1; else tied += 1;
  }
  return { won, lost, tied, unread, p: signTest(won, lost) };
}

/** Why EXP-010's lead vanished (pure, descriptive): repeats and overlap in EXP-009's evaluation lists. */
export function repeatDiagnosis(evals, { from, to, sides = ["genesis", "radar", "momentum", "popularity"] } = {}) {
  const test = evals.filter((e) => e.d >= from && e.d <= to);
  const out = {};
  const distinct = {};
  for (const s of sides) {
    let graded = 0, hits = 0;
    const per = new Map();
    for (const e of test) { const g = e.grades[s]; if (!g) continue; graded += g.graded; hits += g.hits; for (const id of g.gradedIds || []) per.set(id, (per.get(id) || 0) + 1); }
    const hitSet = new Set(test.flatMap((e) => e.grades[s]?.hitIds || []));
    const hitPicks = test.reduce((n, e) => n + (e.grades[s]?.hits || 0), 0);
    distinct[s] = new Set(per.keys());
    out[s] = { graded, distinct: per.size, repeat: per.size ? graded / per.size : null, hitPicks: hits, hitListings: hitSet.size, hitRepeat: hitSet.size ? hitPicks / hitSet.size : null, maxTimesOneListing: Math.max(0, ...per.values()) };
  }
  const inter = [...(distinct.genesis || [])].filter((id) => distinct.radar?.has(id)).length;
  return { sides: out, overlapGenesisRadar: inter };
}

/** Log lines (pure): counts and shares only, never an item number. */
export function nextLines(r) {
  const pct = (x) => (x == null ? "—" : `${(100 * x).toFixed(1)}%`);
  const L = [`genesis next ${r.version}: ${r.mornings} mornings · development ${r.development.from}…${r.development.to} (${r.development.n}) · evaluation ${r.evaluation.from}…${r.evaluation.to} (${r.evaluation.n}) · chosen on development: ${r.chosen ?? "none"}`];
  for (const [k, t] of Object.entries(r.evaluationTable)) L.push(`  ${k.padEnd(16)} evaluation once ${t.hits}/${t.listings} ${pct(t.precision)} · repeat ×${t.repeat == null ? "—" : t.repeat.toFixed(2)} · orders added ${t.ordersAdded} · ₪ added ${t.shekelsAdded} | development once ${r.developmentTable[k].hits}/${r.developmentTable[k].listings} ${pct(r.developmentTable[k].precision)}`);
  for (const [k, t] of Object.entries(r.ablation)) L.push(`  ablation ${k.padEnd(16)} evaluation once ${t.hits}/${t.listings} ${pct(t.precision)}`);
  if (r.criteria) {
    const c = r.criteria;
    L.push(`  criteria: lift ×${c.lift.ratio == null ? "—" : c.lift.ratio.toFixed(2)} (Fisher ${c.lift.fisher?.toPrecision(3) ?? "—"}) ${c.lift.met ? "MET" : "NOT MET"} · strong baselines (best ${c.strong.best}, Fisher ${c.strong.fisher?.toPrecision(3) ?? "—"}) ${c.strong.met ? "MET" : "NOT MET"} · periods ${c.periods.parts.map((p) => `${pct(p.chosen)} vs ${pct(p.radar)}`).join(" / ")} ${c.periods.met ? "MET" : "NOT MET"} · coverage ${c.coverage.chosenHits} vs ${c.coverage.radarHits} ${c.coverage.met ? "MET" : "NOT MET"} · lead median ${c.lead.median ?? "—"} d (both ${c.lead.both}, ahead ${c.lead.ahead}, behind ${c.lead.behind}, same ${c.lead.same}, only chosen ${c.lead.onlyChosen}, only radar ${c.lead.onlyRadar}) ${c.lead.met ? "MET" : "NOT MET"}`);
    L.push(`  morning duel vs radar (record only): won ${r.sign.won} lost ${r.sign.lost} tied ${r.sign.tied} unread ${r.sign.unread} · p ${r.sign.p?.toPrecision(3) ?? "—"}`);
  }
  L.push(`  EXP-011 verdict (look back): ${r.verdict}${r.reason ? ` (${r.reason})` : ""} · commission per pick: not in the memory`);
  return L;
}
