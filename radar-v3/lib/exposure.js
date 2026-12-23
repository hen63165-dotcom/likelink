// 🔦 The exposure study (the owner, 23–24.12: "information the simple ranking does not see, the whole world").
// Orders follow exposure: the marketplace itself chooses which listings stand in its hot list, per destination
// country, and the buyers come after. The probe of 23.12 found that list holds listings the radar measures none of,
// in an order that is not the order count, and a different part in every country. So every morning the study writes
// down who stands in the hot list (Israel and 24 more destination countries, the official affiliate account), with
// each listing's 30-day orders that morning, and three days and seven days later reads the same listings again.
//
// THE RULE, written here before the first sheet (24.12.2026) and never moved:
//   • a hit is the simple ranking's own line: +10% in 3 days, +25% in 7, from a base of 10+ orders and at least one
//     more order; a listing unread on its due day (or the two days after) is UNREAD, never a miss;
//   • three groups a morning: `listed` (stands in a hot list that morning), `entered` (stands today, stood in none of
//     the study's earlier mornings; from the study's fourth morning) and `wide` (stands in 5+ countries' lists);
//   • each is judged against the simple ranking's own 20 of the same morning (the radar's measured pool, fastest
//     weekly pace, the miss lab's reading): a group leads only with 10+ graded mornings, more mornings won than
//     lost, a two-sided sign test p ≤ 0.05 and a higher share of hits. Until then it is MEASURING, and a loss is
//     printed like a win.
// Look only: its own encrypted file, the log prints counts and the day's SHA-256, never an item.
import { reached, signP, dayNum, dayStr } from "./missLab.js";

export const EXPOSURE = Object.freeze({
  version: "exposure-1",
  countries: Object.freeze(["IL", "US", "GB", "DE", "FR", "ES", "IT", "BR", "MX", "CL", "SA", "AE", "KR", "JP", "AU", "CA", "PL", "NL", "TR", "IN", "ZA", "NG", "UA", "KZ", "TH"]),
  pages: 2, // of 50, per country
  horizons: Object.freeze([3, 7]),
  lines: Object.freeze({ 3: 10, 7: 25 }),
  minOrders: 10,
  wide: 5,
  enteredFrom: 4, // the study's fourth morning: three mornings of memory first
  slack: 2,
  minMornings: 10,
  keepDays: 60,
});

const ID = /^\d{6,20}$/;

/** The morning's sheet from what the hot lists answered: { country: [{ id, vol }] } → rows [id, base, countries]. */
export function exposureSheet(lists = {}, day, seenBefore = new Set(), mornings = 0, { rules = EXPOSURE } = {}) {
  const by = new Map();
  for (const [c, rows] of Object.entries(lists)) {
    for (const x of rows || []) {
      const id = String(x?.id || "");
      const vol = Number(x?.vol);
      if (!ID.test(id)) continue;
      const e = by.get(id) || { vol: null, c: new Set() };
      if (Number.isFinite(vol) && vol >= 0) e.vol = e.vol === null ? vol : Math.max(e.vol, vol);
      e.c.add(c);
      by.set(id, e);
    }
  }
  const rows = [...by.entries()].sort((a, b) => (a[0] < b[0] ? -1 : 1)).map(([id, e]) => [id, e.vol, e.c.size, mornings + 1 >= rules.enteredFrom && !seenBefore.has(id) ? 1 : 0]);
  return rows.length ? { d: day, n: mornings + 1, answered: Object.keys(lists).length, rows, grades: {} } : null;
}

/** The exact text whose SHA-256 is printed the morning the sheet is made: item numbers, bases, countries. */
export const exposureText = (sheet) => [`exposure|${sheet.d}|${EXPOSURE.version}`, ...sheet.rows.map((r) => `${r[0]}|${r[1] ?? "-"}|${r[2]}|${r[3]}`)].join("\n");

/** Listings whose reading is due today (a sheet's due day or the slack after it), not yet read for that horizon. */
export function exposureDue(book = {}, today, { rules = EXPOSURE } = {}) {
  const out = new Set();
  const t = dayNum(today);
  for (const s of Object.values(book.sheets || {})) {
    for (const h of rules.horizons) {
      const due = dayNum(s.d) + h;
      if (t < due || t > due + rules.slack) continue;
      for (const r of s.rows) if (r[1] >= rules.minOrders && s.grades?.[h]?.[r[0]] === undefined) out.add(r[0]);
    }
  }
  return [...out].sort();
}

/** Writes today's readings into the due sheets; closes a horizon past its slack (unread stays unread). */
export function gradeExposure(book = {}, readings = {}, today, { rules = EXPOSURE } = {}) {
  const t = dayNum(today);
  const sheets = {};
  for (const [d, s] of Object.entries(book.sheets || {})) {
    const grades = { ...(s.grades || {}) };
    const closed = { ...(s.closed || {}) };
    for (const h of rules.horizons) {
      const due = dayNum(s.d) + h;
      if (t < due || closed[h]) continue;
      const g = { ...(grades[h] || {}) };
      if (t <= due + rules.slack) for (const r of s.rows) if (r[1] >= rules.minOrders && g[r[0]] === undefined && Number.isFinite(readings[r[0]])) g[r[0]] = reached(r[1], readings[r[0]], rules.lines[h]) ? 1 : 0;
      grades[h] = g;
      if (t >= due + rules.slack) closed[h] = true;
    }
    sheets[d] = { ...s, grades, closed };
  }
  return { ...book, sheets };
}

export const pruneExposure = (book = {}, today, { rules = EXPOSURE } = {}) => ({ ...book, sheets: Object.fromEntries(Object.entries(book.sheets || {}).filter(([d]) => dayNum(today) - dayNum(d) <= rules.keepDays)) });

/** Every listing the study has seen before `day`. */
export const seenBefore = (book = {}, day) => new Set(Object.values(book.sheets || {}).filter((s) => s.d < day).flatMap((s) => s.rows.map((r) => r[0])));

const GROUPS = { listed: () => true, entered: (r) => r[3] === 1, wide: (r, rules) => r[2] >= rules.wide };

/**
 * The verdict per horizon and group against the simple ranking's own 20 of the same mornings.
 * `ranking`: { day: { h: { hits, of } } } (the miss lab's reading of the radar's pool).
 */
export function exposureVerdict(book = {}, ranking = {}, { rules = EXPOSURE } = {}) {
  const out = {};
  for (const h of rules.horizons) {
    out[h] = {};
    for (const [g, test] of Object.entries(GROUPS)) {
      const t = { mornings: 0, hits: 0, of: 0, unread: 0, rHits: 0, rOf: 0, won: 0, lost: 0, tied: 0 };
      for (const s of Object.values(book.sheets || {})) {
        if (!s.closed?.[h]) continue;
        const rk = ranking?.[s.d]?.[h];
        const rows = s.rows.filter((r) => r[1] >= rules.minOrders && test(r, rules));
        const graded = rows.filter((r) => s.grades?.[h]?.[r[0]] !== undefined);
        t.unread += rows.length - graded.length;
        if (!graded.length || !rk?.of) continue;
        const hits = graded.filter((r) => s.grades[h][r[0]] === 1).length;
        t.mornings++; t.hits += hits; t.of += graded.length; t.rHits += rk.hits; t.rOf += rk.of;
        const a = hits / graded.length, b = rk.hits / rk.of;
        if (a > b) t.won++; else if (a < b) t.lost++; else t.tied++;
      }
      t.p = signP(t.won, t.lost);
      t.state = t.mornings < rules.minMornings ? "MEASURING" : t.won > t.lost && t.p !== null && t.p <= 0.05 && t.of && t.rOf && t.hits / t.of > t.rHits / t.rOf ? "LEADS" : "NO_LEAD";
      out[h][g] = t;
    }
  }
  return out;
}

export function exposureLines(book = {}, verdict = {}, { rules = EXPOSURE } = {}) {
  const days = Object.keys(book.sheets || {}).sort();
  const pct = (a, b) => (b ? `${Math.round((1000 * a) / b) / 10}%` : "-");
  const lines = [`exposure study: ${days.length} sealed sheet(s)${days.length ? ` (${days[0]} … ${days[days.length - 1]})` : ""} · the marketplace's own hot list, ${rules.countries.length} destination countries`];
  for (const h of rules.horizons) for (const [g, t] of Object.entries(verdict[h] || {})) lines.push(`exposure ${h} days (+${rules.lines[h]}%), ${g}: ${t.mornings} morning(s) graded · ${t.hits}/${t.of} (${pct(t.hits, t.of)}) against the simple ranking ${t.rHits}/${t.rOf} (${pct(t.rHits, t.rOf)}) · mornings won ${t.won} lost ${t.lost} tied ${t.tied} (sign p ${t.p === null ? "-" : t.p.toFixed(3)}) · unread ${t.unread} · ${t.state === "MEASURING" ? `measuring (${rules.minMornings} graded mornings needed)` : t.state === "LEADS" ? "LEADS" : "no lead"}`);
  return lines;
}
export { dayStr };
