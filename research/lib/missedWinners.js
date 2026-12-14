// 🎯 Missed winners and error classes (14.12; the owner: "a brain that learns from every success, mistake and
// miss"). Pure: no node module, no network. Research only: it reads the hunter's sealed race sheets and the
// product memory's daily order readings, changes neither, and promotes nothing.
//
// THE PROTOCOL (written before the first run on real data; research/experiments/EXP-001.json pins its hash):
//   Population of a sealed morning d : every listing the product memory read on day d with at least `minOrders`
//                                      orders in 30 days (the race's own pool line). Defined by the memory's
//                                      reading alone, never by an outcome.
//   Outcome day                      : d + h (h = 7, the race's first ruled horizon).
//   Winner                           : the store's 30-day orders on the outcome day are at least base × (1 + line%)
//                                      and at least base + 1 (the race's own hit rule, RACE.line[h]).
//   Observation                      : ON_TIME when the memory read the listing exactly on d + h; LATE when its
//                                      first reading is 1..slack days after; UNOBSERVABLE otherwise. A late
//                                      reading is reported apart and never mixed into the on-time numbers.
//   A pick                           : a side's pick on the sheet of d that carries an item number.
//   Recall of a side                 : winners (on time) that the side picked ÷ all winners (on time) of the
//                                      population. It is recall WITHIN THIS POPULATION, never of the world.
//   Baseline                         : the population's own winner share (what a random pick expects).
//   Evidence line                    : under `minGraded` graded picks a side's numbers are INSUFFICIENT_EVIDENCE.
// Error classes use only what is recorded. The race's candidate pool (which names each side read and rejected) is
// not recorded outside the frozen run, so WHY a winner was not picked stays UNKNOWN: it is counted, not guessed.

export const MW = Object.freeze({ version: "missed-winners-1", h: 7, minGraded: 20 });
const addDays = (d, n) => new Date(Date.parse(`${d}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

/** Wilson's 95% interval for k of n (pure): [low, high] in 0..1, or null for n = 0. */
export function wilson(k, n, z = 1.96) {
  if (!n) return null;
  const p = k / n, d = 1 + (z * z) / n, c = p + (z * z) / (2 * n), m = z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n));
  return [Math.max(0, (c - m) / d), Math.min(1, (c + m) / d)];
}

const isWin = (base, y, line) => y + 1e-9 >= base * (1 + line / 100) && y >= base + 1;

/**
 * One sealed morning (pure). `ordersOf(day)` → { id: orders } as the memory read that day, or null when the
 * memory holds no reading of that day at all.
 */
export function morningOf(sheet, ordersOf, { h = MW.h, line = 100, minOrders = 10, slack = 3, today = null } = {}) {
  const d = sheet.d, target = addDays(d, h);
  const baseDay = ordersOf(d);
  if (!baseDay) return { d, state: "NO_BASE_READING" };
  if (today && today < target) return { d, state: "NOT_DUE", target };
  const lateDays = Array.from({ length: slack }, (_, i) => addDays(target, i + 1));
  const onTime = ordersOf(target);
  const population = Object.entries(baseDay).filter(([, o]) => Number.isFinite(o) && o >= minOrders);
  const out = { d, state: "GRADED", target, population: population.length, onTime: 0, late: 0, unobservable: 0, winners: 0, winnersLate: 0, sides: {}, missed: 0, missedPicked: 0, classes: { FALSE_POSITIVE: 0, UNOBSERVABLE: 0, MISSED_REASON_UNKNOWN: 0 } };
  const win = new Set(), seen = new Set();
  for (const [id, base] of population) {
    if (onTime && Number.isFinite(onTime[id])) { out.onTime += 1; seen.add(id); if (isWin(base, onTime[id], line)) { out.winners += 1; win.add(id); } continue; }
    const late = lateDays.map((x) => ordersOf(x)?.[id]).find((y) => Number.isFinite(y));
    if (late !== undefined) { out.late += 1; if (isWin(base, late, line)) out.winnersLate += 1; } else out.unobservable += 1;
  }
  const pickedAny = new Set();
  for (const p of (sheet.picks || []).filter((x) => x.id)) {
    const id = String(p.id);
    const s = (out.sides[p.side] ||= { picks: 0, inPopulation: 0, graded: 0, hits: 0, unobservable: 0 });
    s.picks += 1;
    if (!(id in baseDay) || !(baseDay[id] >= minOrders)) continue; // outside the population: said, not graded here
    s.inPopulation += 1;
    if (!seen.has(id)) { s.unobservable += 1; out.classes.UNOBSERVABLE += 1; continue; }
    s.graded += 1;
    pickedAny.add(id);
    if (win.has(id)) s.hits += 1; else out.classes.FALSE_POSITIVE += 1;
  }
  out.missedPicked = [...win].filter((id) => pickedAny.has(id)).length;
  out.missed = out.winners - out.missedPicked;
  out.classes.MISSED_REASON_UNKNOWN = out.missed;
  return out;
}

/** All mornings together (pure): per side precision and recall with intervals, against the population's base rate. */
export function missedWinners(sheets = [], ordersOf, opts = {}) {
  const mornings = sheets.map((s) => morningOf(s, ordersOf, opts));
  const graded = mornings.filter((m) => m.state === "GRADED");
  const total = { mornings: graded.length, population: 0, onTime: 0, late: 0, unobservable: 0, winners: 0, winnersLate: 0, missed: 0, classes: { FALSE_POSITIVE: 0, UNOBSERVABLE: 0, MISSED_REASON_UNKNOWN: 0 } };
  const sides = {};
  for (const m of graded) {
    for (const k of ["population", "onTime", "late", "unobservable", "winners", "winnersLate", "missed"]) total[k] += m[k];
    for (const k of Object.keys(total.classes)) total.classes[k] += m.classes[k];
    for (const [name, s] of Object.entries(m.sides)) { const t = (sides[name] ||= { picks: 0, inPopulation: 0, graded: 0, hits: 0, unobservable: 0 }); for (const k of Object.keys(t)) t[k] += s[k]; }
  }
  const minGraded = opts.minGraded ?? MW.minGraded;
  const baseRate = total.onTime ? total.winners / total.onTime : null;
  const table = Object.fromEntries(Object.entries(sides).map(([name, s]) => [name, {
    ...s,
    evidence: s.graded >= minGraded ? "MEASURED" : "INSUFFICIENT_EVIDENCE",
    precision: s.graded ? s.hits / s.graded : null,
    precisionInterval: wilson(s.hits, s.graded),
    recallInPopulation: total.winners ? s.hits / total.winners : null,
    recallInterval: wilson(s.hits, total.winners),
  }]));
  return { version: MW.version, h: opts.h ?? MW.h, mornings, total: { ...total, baseRate, baseRateInterval: wilson(total.winners, total.onTime) }, sides: table, notDue: mornings.filter((m) => m.state === "NOT_DUE").length, noBase: mornings.filter((m) => m.state === "NO_BASE_READING").length };
}

/** The report's lines (pure; counts and shares only, never an item or a name). */
export function missedLines(r) {
  const pct = (x) => (x === null || x === undefined ? "n/a" : `${(x * 100).toFixed(1)}%`);
  const iv = (i) => (i ? `${(i[0] * 100).toFixed(1)}–${(i[1] * 100).toFixed(1)}%` : "n/a");
  const t = r.total;
  const lines = [
    `missed winners (${r.version}, look back, research only): ${t.mornings} sealed mornings graded at ${r.h} days · not due yet ${r.notDue} · no reading of the sheet's own day ${r.noBase}`,
    `population (listings the memory read that morning with the race's pool line): ${t.population} · read again exactly on the target day ${t.onTime} · read only late ${t.late} · unobservable ${t.unobservable}`,
    `winners on the target day: ${t.winners} of ${t.onTime} (the base rate a random pick expects: ${pct(t.baseRate)}, 95% interval ${iv(t.baseRateInterval)}) · winners seen only late, reported apart: ${t.winnersLate}`,
  ];
  for (const [name, s] of Object.entries(r.sides).sort()) lines.push(`side ${name}: picks ${s.picks} · in the population ${s.inPopulation} · graded on time ${s.graded} · hits ${s.hits} · precision ${pct(s.precision)} (${iv(s.precisionInterval)}) · recall within the population ${pct(s.recallInPopulation)} (${iv(s.recallInterval)}) · ${s.evidence}`);
  lines.push(`winners no side picked: ${t.missed} of ${t.winners} · why each was not picked: UNKNOWN (the race's candidate pool is not recorded outside the frozen run) · picks that missed (FALSE_POSITIVE) ${t.classes.FALSE_POSITIVE} · picks unobservable ${t.classes.UNOBSERVABLE}`);
  return lines;
}
