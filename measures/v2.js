// 📏 One count for every door (the owner, 15.12: "every person, company and AI agent that asks the radar for the
// same measure gets the same result, with the same meaning and a proof that can be checked").
//
// Two faults found on 15.12, both in how records were READ and SHOWN, never in a forecast or a grade:
//  1. The database answers at most 1,000 rows a request. The manifest asked for every closed outcome in one
//     request (limit=20000), got 1,000 of the 1,700 and counted those: sample_size_closed 343 (all: 605),
//     trap_closed 106 (all: 178), versus the ranking -43.6 (all: -39.6). `allRows` reads every page.
//  2. The feed's graded post counted V2's growth AND trap claims as one line ("7 of 16" on 12.12 at 3 days),
//     while the proof page counts growth alone (5 of 8) and the traps apart (2 of 8). `sheetOf` is the one count
//     every door uses: growth per contender, V2's traps apart, V2's arrivals apart, unread apart.
// Nothing here changes a forecast, a grade, a threshold or a sealed text; the frozen files are untouched.

export const MEASUREMENT_VERSION = "measures-1";
export const PAGE = 1000;

/** Every row of a PostgREST query, page by page (the server caps a request at 1,000 rows). `path` must carry a
 *  stable order; `max` bounds the read. */
export async function allRows(db, path, { page = PAGE, max = 200_000 } = {}) {
  const out = [];
  const sep = path.includes("?") ? "&" : "?";
  for (let offset = 0; offset < max; offset += page) {
    const rows = (await db(`${path}${sep}limit=${page}&offset=${offset}`)) || [];
    out.push(...rows);
    if (rows.length < page) break;
  }
  return out;
}

const blank = () => ({ hits: 0, closed: 0, unread: 0 });

/** One count over outcome rows ({ result, v2_predictions: { d, h, kind, contender } }), optionally one sealed day
 *  and horizon: growth per contender, V2's traps (HIT = held under its line), V2's arrivals; UNREAD apart, never
 *  counted as closed. */
export function sheetOf(rows = [], { d = null, h = null } = {}) {
  const growth = {};
  const trap = blank();
  const arrival = blank();
  for (const r of Array.isArray(rows) ? rows : []) {
    const p = r?.v2_predictions;
    if (!p) continue;
    if (d != null && p.d !== d) continue;
    if (h != null && Number(p.h) !== Number(h)) continue;
    const kind = p.kind || "g";
    const box = kind === "t" ? (p.contender === "v2" ? trap : null) : kind === "a" ? (p.contender === "v2" ? arrival : null) : (growth[p.contender] ||= blank());
    if (!box) continue;
    if (r.result === "HIT") { box.hits += 1; box.closed += 1; } else if (r.result === "MISS") box.closed += 1;
    else if (r.result === "UNREAD") box.unread += 1;
  }
  return { growth, trap, arrival };
}

const ratio = (x) => (x.closed ? x.hits / x.closed : null);
/** Points between two shares, from the raw fractions, rounded once at the end. */
export const pointsBetween = (a, b) => (a.closed && b.closed ? Math.round((ratio(a) - ratio(b)) * 1000) / 10 : null);

/** The explicit counters the manifest carries beside its older fields (never instead of them). */
export function measuresOf(rows = [], { open = null, asOf = new Date().toISOString() } = {}) {
  const s = sheetOf(rows);
  const g = (c) => s.growth[c] || blank();
  const v = g("v2"); const k = g("rank"); const r = g("random");
  return {
    measurement_version: MEASUREMENT_VERSION,
    as_of: asOf,
    growth_closed: v.closed,
    growth_hits: v.hits,
    growth_unread: v.unread,
    trap_closed: s.trap.closed,
    trap_hits: s.trap.hits,
    trap_unread: s.trap.unread,
    arrival_closed: s.arrival.closed,
    arrival_hits: s.arrival.hits,
    ranking_closed: k.closed,
    ranking_hits: k.hits,
    chance_closed: r.closed,
    chance_hits: r.hits,
    open,
    unread: v.unread + s.trap.unread + s.arrival.unread,
    growth_vs_ranking_points: pointsBetween(v, k),
    growth_vs_chance_points: pointsBetween(v, r),
    definitions: {
      growth: "Radar V2's growth claims (kind g), every horizon: HIT or MISS on the due day; UNREAD never counted",
      trap: "Radar V2's trap claims (kind t): HIT = the product stayed under its line; counted apart, never in growth",
      arrival: "Radar V2's arrival claims (kind a), counted apart",
      ranking: "the simple ranking's growth claims, same days, horizons and lines",
      points: "share minus share from the raw fractions, rounded to one decimal once",
      sample_size_closed: "older field: every closed claim of V2 (growth + trap + arrival)",
    },
  };
}

/** The graded post's lines in Hebrew and English from one sheet: growth per contender, then the traps. */
export function sheetLines(sheet, { order, who, whoEn }) {
  const lines = [];
  const linesEn = [];
  for (const c of order) {
    const x = sheet.growth[c];
    if (!x?.closed) continue;
    lines.push(`צמיחה · ${who[c]}: ${x.hits} מתוך ${x.closed}`);
    linesEn.push(`Growth · ${whoEn[c]}: ${x.hits} of ${x.closed}`);
  }
  if (sheet.trap.closed) {
    lines.push(`מלכודות של רדאר V2 (נשארו מתחת לקו): ${sheet.trap.hits} מתוך ${sheet.trap.closed}`);
    linesEn.push(`Radar V2 traps (held under the line): ${sheet.trap.hits} of ${sheet.trap.closed}`);
  }
  return { lines, linesEn };
}
