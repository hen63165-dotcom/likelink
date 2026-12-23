// ⚔️ The miss duel — the sealed forward test of the miss lab's finding (the owner, 23.12: "merge it and let us see a
// result"). The look back (probe run 51432763151): the simple ranking minus its fading and one-jump picks hit 64.2%
// against the ranking's 57.5% at 3 days on the later half of the mornings (14 won, 1 lost), and minus its fading picks
// 60.3% against 56.6% at 7 days (6 won, 0 lost). A look back proves nothing; this duel is written before any outcome.
//
// The rules, fixed before the first sheet and never changed after it:
//   • every morning, from the radar's own readings of that morning (read only): the lab's pool (≥ 10 orders, a pace
//     against a reading 5–9 days older), the simple ranking's top 20, and the same order with the marked picks left
//     out — `fadingOrJump` (the 3-day claim) and `fading` (the 7-day claim), 20 each;
//   • the sheet's text (day, side, item numbers and base orders) is hashed with SHA-256 and the hash is printed in
//     the public run log that morning, before any outcome;
//   • a pick is graded by the radar's own reading on its due day or the day after: +10% in 3 days, +25% in 7, and at
//     least one more order; a pick with no such reading is left out and counted as unread, never as a miss;
//   • the claim at a horizon holds only with at least 10 graded mornings, more mornings won than lost against the
//     simple ranking, a two-sided sign test p ≤ 0.05 and a higher hit share. Until then the line says "measuring",
//     with the raw counts as they are, losses included.
// Look only: its own encrypted file, nothing of a radar or of the hunter's race changes. Pure: no network, no file.
import { MISS, dayNum, dayStr, factsAt, reached, rowsOf, signP } from "./missLab.js";

export const MISS_DUEL = Object.freeze({ version: "miss-duel-1", k: 20, horizons: Object.freeze([3, 7]), claims: Object.freeze({ 3: "fadingOrJump", 7: "fading" }), sides: Object.freeze(["ranking", "fadingOrJump", "fading"]), minMornings: 10, keepDays: 120 });

/** The newest day the radar read anything: the morning a sheet is written for. */
export function latestDay(items) {
  let top = "";
  for (const s of Object.values(items || {})) for (const r of Array.isArray(s) ? s : []) if (typeof r?.[0] === "string" && r[0] > top) top = r[0];
  return top || null;
}

/** This morning's sheet: each side's 20 picks as [item, base orders]. Null on a thin morning. */
export function duelSheet(items, day, { rules = MISS_DUEL } = {}) {
  const n = dayNum(day);
  const pool = [];
  for (const [id, series] of Object.entries(items || {})) {
    const f = factsAt(rowsOf(series), n);
    if (f) pool.push({ id, ...f });
  }
  if (pool.length < MISS.minPool) return null;
  pool.sort((a, b) => b.pace - a.pace || (a.id < b.id ? -1 : 1));
  const take = (keep) => pool.filter(keep).slice(0, rules.k).map((x) => [x.id, x.c]);
  return { d: day, pool: pool.length, sides: { ranking: take(() => true), fadingOrJump: take((x) => !x.marks.fadingOrJump), fading: take((x) => !x.marks.fading) } };
}

/** The exact text that is hashed: nothing but the day, the sides, item numbers and base orders. */
export function duelText(sheet, { rules = MISS_DUEL } = {}) {
  return [`${rules.version}|${sheet.d}|pool=${sheet.pool}`, ...rules.sides.map((s) => `${s}|${(sheet.sides[s] || []).map(([id, c]) => `${id}:${c}`).join(",")}`)].join("\n");
}

/** A sheet joins the book once; a day already written is never written again. */
export function addSheet(book = {}, sheet, hash) {
  const sheets = { ...(book.sheets || {}) };
  if (!sheets[sheet.d]) sheets[sheet.d] = { ...sheet, hash, grades: {} };
  return { ...book, v: MISS_DUEL.version, sheets };
}

/** Grade every sheet's due horizons from the radar's readings; a grade once written is never changed. */
export function gradeBook(book = {}, items = {}, { rules = MISS_DUEL } = {}) {
  const last = latestDay(items);
  if (!last) return book;
  const sheets = {};
  const cache = new Map();
  const rows = (id) => { if (!cache.has(id)) cache.set(id, rowsOf(items[id])); return cache.get(id); };
  for (const [d, sh] of Object.entries(book.sheets || {})) {
    const grades = { ...(sh.grades || {}) };
    for (const h of rules.horizons) {
      if (grades[h]) continue;
      const due = dayNum(d) + h;
      if (due + 1 > dayNum(last)) continue; // the day after the due day must have been read (or passed) before a grade is final
      const g = {};
      for (const side of rules.sides) {
        let hits = 0, of = 0, unread = 0;
        for (const [id, base] of sh.sides[side] || []) {
          const r = rows(id);
          const after = r.find((x) => x[0] === due) || r.find((x) => x[0] === due + 1);
          if (!after) { unread++; continue; }
          of++;
          if (reached(base, after[1], MISS.lines[h])) hits++;
        }
        g[side] = { hits, of, unread };
      }
      grades[h] = g;
    }
    sheets[d] = { ...sh, grades };
  }
  return { ...book, sheets };
}

/** Sheets older than the keep window leave the book (their grades are in the log of their day). */
export function pruneBook(book = {}, today, { rules = MISS_DUEL } = {}) {
  const floor = dayStr(dayNum(today) - rules.keepDays);
  return { ...book, sheets: Object.fromEntries(Object.entries(book.sheets || {}).filter(([d]) => d >= floor)) };
}

/** The verdict at a horizon for the claimed side, by the rule above. */
export function duelVerdict(book = {}, h, { rules = MISS_DUEL } = {}) {
  const side = rules.claims[h];
  const out = { h, side, mornings: 0, won: 0, lost: 0, tied: 0, hits: 0, of: 0, unread: 0, rankHits: 0, rankOf: 0, rankUnread: 0, open: 0 };
  for (const sh of Object.values(book.sheets || {})) {
    const g = sh.grades?.[h];
    if (!g) { out.open++; continue; }
    out.mornings++;
    out.hits += g[side].hits; out.of += g[side].of; out.unread += g[side].unread;
    out.rankHits += g.ranking.hits; out.rankOf += g.ranking.of; out.rankUnread += g.ranking.unread;
    const diff = g[side].hits - g.ranking.hits;
    if (diff > 0) out.won++; else if (diff < 0) out.lost++; else out.tied++;
  }
  out.p = signP(out.won, out.lost);
  out.rate = out.of ? Math.round((out.hits / out.of) * 1000) / 10 : null;
  out.rankRate = out.rankOf ? Math.round((out.rankHits / out.rankOf) * 1000) / 10 : null;
  out.state = out.mornings < rules.minMornings ? "MEASURING" : out.won > out.lost && out.p !== null && out.p <= 0.05 && out.rate > out.rankRate ? "LEADS" : "NO_LEAD";
  return out;
}

/** The log's lines: counts only, never an item. */
export function duelLines(book = {}, { rules = MISS_DUEL } = {}) {
  const n = Object.keys(book.sheets || {}).length;
  const days = Object.keys(book.sheets || {}).sort();
  const lines = [`miss duel: ${n} sealed sheet(s)${n ? ` (${days[0]} … ${days[n - 1]})` : ""} · the simple ranking against the same order without its fading and one-jump picks`];
  for (const h of rules.horizons) {
    const v = duelVerdict(book, h, { rules });
    lines.push(`miss duel ${h} days (+${MISS.lines[h]}%), the claim "${v.side}": ${v.mornings} morning(s) graded, ${v.open} open · ${v.hits}/${v.of} (${v.rate ?? "-"}%) against the simple ranking ${v.rankHits}/${v.rankOf} (${v.rankRate ?? "-"}%) · mornings won ${v.won} lost ${v.lost} tied ${v.tied} (sign p ${v.p === null ? "-" : v.p.toFixed(3)}) · unread ${v.unread}/${v.rankUnread} · ${v.state === "LEADS" ? "LEADS by the rule" : v.state === "NO_LEAD" ? "no lead by the rule" : `measuring (${rules.minMornings} graded mornings needed)`}`);
  }
  return lines;
}
