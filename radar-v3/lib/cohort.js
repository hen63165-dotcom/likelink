// 📒 The cohort book (5.12; the owner: "make it lead by a real gap, and only then merge and connect").
// The replay showed the radar's pool of best-selling new listings almost never holds the hunter's small
// objects (two or three a morning inside the band), and the hunter's own picks are one or none a morning,
// so a record of them alone would take months to say anything. The radar's unsold listings hold the
// stage before the market every morning: about 770 names that three to forty different stores started
// to list while nobody had bought them yet. The book writes down EVERY such name every morning, with
// what the hunter's doors outside the marketplace said of it that morning (creators in haul videos, new
// shop domains named after it), and grades each later by the stores that came to sell it.
//
// So the hunter's idea is tested on hundreds of names a morning, forward: does a name that a door outside
// the marketplace named go on to draw more stores than one it did not, than the simple ranking (the
// names that drew the most new stores in the last week) and than chance? Nothing is chosen by it, nothing
// is sealed or shown publicly: a practice book in the hunter's own encrypted state, its log in counts.
//
// What "more stores" means is said as it is: a store counts the first morning the radar saw it list a
// new, unsold listing with the name (the radar reads its areas daily and the world's other categories in
// rotation, the same for every name). Two lines: the hunter's own (the stores reach 25, from under 25)
// and the name's stores at least doubled. A name the radar's unsold book no longer holds on the grading
// day is unread and never counted. Pure: no network, no file.
import { HUNTER, fnv, indexSignals } from "./hunter.js";
import { keyOf } from "../../src/lib/growth/beforeNoise.js";

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const addDays = (d, n) => new Date(Date.parse(`${d}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

export const COHORT = Object.freeze({
  horizons: Object.freeze([7, 14]),
  keepDays: 24, // a sheet stays until its longest window is graded (the radar keeps a store's day 28 days)
  pick: 20, // the simple ranking's and chance's names a morning
  lineStores: HUNTER.hitStores, // the hunter's own line: 25 different stores
});

// Bits of a row's `f`: which doors outside the marketplace named it inside the hunter's window.
export const OUT = Object.freeze({ creators: 1, shops: 2 });
// 🌍 From 24.12: the hunter's own doors outside the marketplace, kept apart in a row's eighth cell so the earlier
// record stays as it was written: the search boxes of the world (Google, YouTube, the shopping box), the makers'
// shops and the trade press. A sheet marked this way carries `h2`.
export const OUT2 = Object.freeze({ box: 1, maker: 2, press: 4 });
const BIT_OF_DOOR = (door) => (/^spark/.test(String(door)) ? OUT2.box : door === "maker" ? OUT2.maker : door === "story" ? OUT2.press : 0);

/** Every two-word key a door's name holds (its words side by side, as written), for the radar's own key rule. */
export function keysOfName(name = "") {
  const w = String(name || "").toLowerCase().replace(/[^a-z0-9' ]+/g, " ").split(/\s+/).filter((x) => x.length >= 3);
  const out = new Set();
  for (let i = 0; i + 1 < w.length; i++) { const k = keyOf(`${w[i]} ${w[i + 1]}`); if (k) out.add(k); }
  return out;
}

/** key → the hunter's doors that named it inside the window ending today. Signals: [{ name, door, first }]. */
export function hunterBits(signals = [], today, { rules = HUNTER } = {}) {
  const since = addDays(today, -rules.windowDays);
  const out = new Map();
  for (const x of Array.isArray(signals) ? signals : []) {
    const bit = BIT_OF_DOOR(x?.door);
    const first = DAY.test(String(x?.first || "")) ? x.first : today;
    if (!bit || first <= since || first > today) continue;
    for (const k of keysOfName(x.name)) out.set(k, (out.get(k) || 0) | bit);
  }
  return out;
}

/** Marks today's sheet, once, with the hunter's doors (the eighth cell). A sheet already marked or graded stays. */
export function markHunterDoors(sheet, signals = [], today, { rules = HUNTER } = {}) {
  if (!sheet || sheet.d !== today || sheet.h2 || Object.keys(sheet.grades || {}).length) return 0;
  const bits = hunterBits(signals, today, { rules });
  let n = 0;
  for (const r of sheet.rows) { r[7] = bits.get(r[0]) || 0; if (r[7]) n++; }
  sheet.h2 = true;
  return n;
}

/** Per name (its key): every store and the first day the radar saw it list the name unsold. */
export function storesByKey(prelaunch = {}) {
  const out = new Map();
  for (const [ph, per] of Object.entries(prelaunch?.ps || {})) {
    const k = keyOf(ph);
    if (!k) continue;
    const m = out.get(k) || new Map();
    for (const [shop, d] of Object.entries(per || {})) if (DAY.test(String(d)) && (!m.has(shop) || d < m.get(shop))) m.set(shop, d);
    out.set(k, m);
  }
  return out;
}

/** The newest day the radar read its unsold listings. */
export const unsoldDay = (prelaunch = {}) => [...(prelaunch?.days || [])].filter((d) => DAY.test(String(d))).sort().pop() || null;

/**
 * The morning's sheet: every name inside the band of stores, with its stores, its new stores this week
 * and in the hunter's window, and the doors outside the marketplace that named it; then the simple
 * ranking's and chance's names. Rows: [key, stores, week, window, channels, domains, f].
 */
export function cohortSheet(state = {}, today, { rules = HUNTER, cohort = COHORT } = {}) {
  const byKey = storesByKey(state.prelaunch);
  const idx = indexSignals(state, today, { rules });
  const weekAgo = addDays(today, -7);
  const windowAgo = addDays(today, -rules.windowDays);
  const rows = [];
  for (const [k, shops] of byKey) {
    const dates = [...shops.values()].filter((d) => d <= today);
    const s = dates.length;
    if (s < rules.band.min || s > rules.band.max) continue;
    const week = dates.filter((d) => d > weekAgo).length;
    const win = dates.filter((d) => d > windowAgo).length;
    const channels = idx.creators.get(k)?.size || 0;
    const domains = idx.shops.get(k) || 0;
    const doors = idx.doors.get(k) || {};
    let f = 0;
    if (channels >= rules.minChannels) f |= OUT.creators;
    if (domains >= rules.minShopDomains || doors.shops) f |= OUT.shops;
    rows.push([k, s, week, win, channels, domains, f]);
  }
  rows.sort((a, b) => (a[0] < b[0] ? -1 : 1));
  const order = rows.map((r, i) => i);
  const rank = [...order].sort((a, b) => rows[b][2] - rows[a][2] || rows[b][1] - rows[a][1] || (rows[a][0] < rows[b][0] ? -1 : 1)).slice(0, cohort.pick);
  const chance = [...order].sort((a, b) => fnv(`cohort|${today}|${rows[a][0]}`) - fnv(`cohort|${today}|${rows[b][0]}`) || (rows[a][0] < rows[b][0] ? -1 : 1)).slice(0, cohort.pick);
  return { d: today, rows, rank, chance, grades: {} };
}

/**
 * The new stores of every row between the sheet's morning and its due day (a store whose first unsold
 * listing of the name the radar saw on a day after the morning and on or before the due day), or null
 * when the radar's book no longer holds the name. A window whose due day the radar has not read is open.
 */
export function gradeSheet(sheet, prelaunch = {}, { cohort = COHORT } = {}) {
  const last = unsoldDay(prelaunch);
  if (!sheet || !last) return sheet;
  const byKey = storesByKey(prelaunch);
  const grades = { ...(sheet.grades || {}) };
  for (const h of cohort.horizons) {
    if (grades[h]) continue;
    const due = addDays(sheet.d, h);
    if (due > last) continue;
    grades[h] = sheet.rows.map((r) => {
      const shops = byKey.get(r[0]);
      if (!shops) return null;
      let n = 0;
      for (const d of shops.values()) if (d > sheet.d && d <= due) n++;
      return n;
    });
  }
  return { ...sheet, grades };
}

/** The morning's step: grade what is due, write today's sheet once, drop sheets past their keep. */
export function cohortStep(book = {}, state = {}, today, { rules = HUNTER, cohort = COHORT } = {}) {
  const read = unsoldDay(state.prelaunch);
  let sheets = (Array.isArray(book?.sheets) ? book.sheets : []).filter((s) => s?.d && s.d > addDays(today, -cohort.keepDays));
  sheets = sheets.map((s) => gradeSheet(s, state.prelaunch, { cohort }));
  let wrote = null;
  // A sheet is written only on a morning the radar read its unsold listings, and once.
  if (read === today && !sheets.some((s) => s.d === today)) {
    wrote = cohortSheet(state, today, { rules, cohort });
    sheets.push(wrote);
  }
  return { book: { v: 1, sheets }, wrote, read };
}

// A two-sided p-value of two shares (a normal approximation; null with too few).
const erfc = (x) => { const z = Math.abs(x); const t = 1 / (1 + z / 2); const r = t * Math.exp(-z * z - 1.26551223 + t * (1.00002368 + t * (0.37409196 + t * (0.09678418 + t * (-0.18628806 + t * (0.27886807 + t * (-1.13520398 + t * (1.48851587 + t * (-0.82215223 + t * 0.17087277))))))))); return x >= 0 ? r : 2 - r; };
export function twoShares(h1, n1, h2, n2) {
  if (n1 < 20 || n2 < 20) return null;
  const p = (h1 + h2) / (n1 + n2);
  const se = Math.sqrt(p * (1 - p) * (1 / n1 + 1 / n2));
  if (!(se > 0)) return null;
  const z = (h1 / n1 - h2 / n2) / se;
  return Math.round(erfc(Math.abs(z) / Math.SQRT2) * 10000) / 10000;
}

/**
 * The tables: per group and window, rows graded, unread, the hunter's line reached, stores doubled, and
 * the mean of new stores; then the two comparisons that matter (a door outside against none, the simple
 * ranking against chance) with their p-values. A name written on many mornings counts on each morning
 * (each morning is its own question); `names` counts the different names.
 */
export function cohortTables(sheets = [], { cohort = COHORT } = {}) {
  const groups = {
    all: () => true,
    outside: (r) => r[6] > 0,
    none: (r) => r[6] === 0,
    twoWorlds: (r, i, s, rules) => r[6] > 0 && r[3] >= rules.minNewStores,
    creators: (r) => (r[6] & OUT.creators) > 0,
    shops: (r) => (r[6] & OUT.shops) > 0,
    rank: (r, i, s) => s.rank.includes(i),
    chance: (r, i, s) => s.chance.includes(i),
    // Sheets marked with the hunter's own doors only (from 24.12), each against the simple ranking of the same sheets.
    hunter: (r, i, s) => !!s.h2 && r[7] > 0,
    wide: (r, i, s) => !!s.h2 && (r[6] > 0 || r[7] > 0),
    rank2: (r, i, s) => !!s.h2 && s.rank.includes(i),
  };
  const out = { sheets: sheets.length, written: sheets.reduce((t, s) => t + s.rows.length, 0) };
  for (const h of cohort.horizons) {
    const t = {};
    for (const [g, test] of Object.entries(groups)) {
      let graded = 0, unread = 0, line = 0, doubled = 0, added = 0;
      const names = new Set();
      for (const s of sheets) {
        const gr = s.grades?.[h];
        if (!gr) continue;
        s.rows.forEach((r, i) => {
          if (!test(r, i, s, HUNTER)) return;
          if (gr[i] === null || gr[i] === undefined) { unread++; return; }
          graded++;
          names.add(r[0]);
          added += gr[i];
          if (r[1] < cohort.lineStores && r[1] + gr[i] >= cohort.lineStores) line++;
          if (gr[i] >= r[1]) doubled++;
        });
      }
      t[g] = { graded, unread, line, doubled, names: names.size, linePct: graded ? Math.round((1000 * line) / graded) / 10 : null, doubledPct: graded ? Math.round((1000 * doubled) / graded) / 10 : null, meanNew: graded ? Math.round((100 * added) / graded) / 100 : null };
    }
    t.compare = {
      outsideVsNone: { doubled: twoShares(t.outside.doubled, t.outside.graded, t.none.doubled, t.none.graded), line: twoShares(t.outside.line, t.outside.graded, t.none.line, t.none.graded) },
      rankVsChance: { doubled: twoShares(t.rank.doubled, t.rank.graded, t.chance.doubled, t.chance.graded), line: twoShares(t.rank.line, t.rank.graded, t.chance.line, t.chance.graded) },
      outsideVsRank: { doubled: twoShares(t.outside.doubled, t.outside.graded, t.rank.doubled, t.rank.graded), line: twoShares(t.outside.line, t.outside.graded, t.rank.line, t.rank.graded) },
      hunterVsRank: { doubled: twoShares(t.hunter.doubled, t.hunter.graded, t.rank2.doubled, t.rank2.graded), line: twoShares(t.hunter.line, t.hunter.graded, t.rank2.line, t.rank2.graded) },
      wideVsRank: { doubled: twoShares(t.wide.doubled, t.wide.graded, t.rank2.doubled, t.rank2.graded), line: twoShares(t.wide.line, t.wide.graded, t.rank2.line, t.rank2.graded) },
    };
    out[h] = t;
  }
  return out;
}

const c0 = (t) => t.compare;
/** The log's lines: counts only, never a name. */
export function cohortLines(step, tables, { cohort = COHORT } = {}) {
  const lines = [];
  const w = step?.wrote;
  if (w) {
    const out = w.rows.filter((r) => r[6] > 0).length;
    const two = w.rows.filter((r) => r[6] > 0 && r[3] >= HUNTER.minNewStores).length;
    lines.push(`cohort book: today ${w.rows.length} unsold names inside the band (3–40 stores, nobody bought yet) · named by a door outside the marketplace ${out} (creators ${w.rows.filter((r) => r[6] & OUT.creators).length}, new shop domains ${w.rows.filter((r) => r[6] & OUT.shops).length}) · of them with 3+ new stores in the window ${two}`);
  } else lines.push(`cohort book: no sheet written now (${step?.read ? `the radar's unsold listings were last read ${step.read}` : "the radar's unsold listings were not read"}, or today's sheet already stands)`);
  const label = { all: "every name", outside: "a door outside named it", none: "no door outside", twoWorlds: "two worlds", creators: "creators", shops: "new shop domains", rank: `the simple ranking (top ${cohort.pick})`, chance: `chance (${cohort.pick})` };
  for (const h of cohort.horizons) {
    const t = tables?.[h];
    if (!t || !t.all.graded) { lines.push(`cohort book, ${h} days: nothing graded yet (sheets ${tables?.sheets ?? 0}, rows written ${tables?.written ?? 0})`); continue; }
    lines.push(`cohort book, ${h} days: ${Object.entries(label).map(([g, name]) => `${name}: stores doubled ${t[g].doubled}/${t[g].graded} (${t[g].doubledPct ?? "-"}%), reached ${cohort.lineStores} ${t[g].line}, mean new stores ${t[g].meanNew ?? "-"}${t[g].unread ? `, unread ${t[g].unread}` : ""}`).join(" · ")}`);
    const c = t.compare;
    if (t.rank2.graded) lines.push(`cohort book, ${h} days, the hunter's own doors (sheets from 24.12): the boxes, makers and press named it: stores doubled ${t.hunter.doubled}/${t.hunter.graded} (${t.hunter.doubledPct ?? "-"}%), mean new stores ${t.hunter.meanNew ?? "-"} · any door outside: ${t.wide.doubled}/${t.wide.graded} (${t.wide.doubledPct ?? "-"}%), mean ${t.wide.meanNew ?? "-"} · the simple ranking of the same sheets: ${t.rank2.doubled}/${t.rank2.graded} (${t.rank2.doubledPct ?? "-"}%), mean ${t.rank2.meanNew ?? "-"} · p ${c0(t).hunterVsRank.doubled ?? "-"} / ${c0(t).wideVsRank.doubled ?? "-"}`);
    lines.push(`cohort book, ${h} days, p-values (two shares, normal approximation; under 20 a side none): outside vs none ${c.outsideVsNone.doubled ?? "-"} · outside vs the simple ranking ${c.outsideVsRank.doubled ?? "-"} · the simple ranking vs chance ${c.rankVsChance.doubled ?? "-"}`);
  }
  return lines;
}

/**
 * The book written backwards, once (a look back, said as one): a sheet for every past morning the radar
 * read its unsold listings, made only from what was known that morning (a store counts from the day the
 * radar first saw it list the name; the doors outside are read inside the window ending that morning),
 * graded by the mornings after it. The area's first reading only fills the radar's memory, so the first
 * morning is left out.
 */
export function cohortReplay(state = {}, { rules = HUNTER, cohort = COHORT } = {}) {
  const days = [...new Set((state.prelaunch?.days || []).filter((d) => DAY.test(String(d))))].sort();
  const last = days[days.length - 1];
  const sheets = [];
  for (const d of days.slice(1)) {
    if (!last || addDays(d, Math.min(...cohort.horizons)) > last) continue;
    sheets.push(gradeSheet(cohortSheet(state, d, { rules, cohort }), state.prelaunch, { cohort }));
  }
  return sheets;
}
