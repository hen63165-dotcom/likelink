// 🎓 The learn duel — the sealed forward test of the learn lab's finding (the owner, 24.12: "keep going until it beats
// the simple ranking, without lying"). The look back (scripts/radar-v3/learn-eval.py, probe run 51473058807): on the
// whole measured pool one learned order, trained each morning only on outcomes already known, hit 65.8% against the
// simple ranking's 52.7% at 3 days on the later half of the mornings (13 won, 0 lost) and 62.8% against 49.4% at 7
// days (7 won, 0 lost); on the earlier half, with little to learn from, it lost. A look back proves nothing.
//
// The rules, fixed before the first sheet and never changed after it:
//   • every morning, from the radar's own readings (read only): the miss lab's pool, the simple ranking's 20, and the
//     learned order's 20 for 3 days and for 7 days (scripts/radar-v3/learn-eval.py `sheet`: the audit's `strict` facts,
//     without anything that rests on how long a stored series is);
//   • the sheet's text is hashed with SHA-256 and the hash printed in the public log before any outcome;
//   • graded by the miss duel's own functions: the radar's reading on the due day or the day after, +10% in 3 days,
//     +25% in 7; an unread pick is counted apart and is never a hit, so naming what is not read again only costs;
//   • a horizon is won only with at least 10 graded mornings, more won than lost, a two-sided sign test p ≤ 0.05 and a
//     higher hit share. It says nothing about the blind test, whose question and 400-item sample are its own.
// Look only: its own encrypted file; nothing of a radar or of the hunter's race changes. Pure: no network, no file.
import { MISS } from "./missLab.js";
import { addSheet as add, duelVerdict } from "./missDuel.js";

export const LEARN_DUEL = Object.freeze({ version: "learn-duel-1", k: 20, horizons: Object.freeze([3, 7]), claims: Object.freeze({ 3: "learned3", 7: "learned7" }), sides: Object.freeze(["ranking", "learned3", "learned7"]), minMornings: 10, keepDays: 120 });

/** A sheet made on the runner, kept only when every side holds exactly k different item numbers with a base. */
export function cleanSheet(raw, day, { rules = LEARN_DUEL } = {}) {
  if (!raw || raw.d !== day || !(raw.pool >= MISS.minPool)) return null;
  const sides = {};
  for (const s of rules.sides) {
    const list = (Array.isArray(raw.sides?.[s]) ? raw.sides[s] : []).filter((p) => Array.isArray(p) && /^\d{6,20}$/.test(p[0]) && Number.isFinite(p[1]) && p[1] >= MISS.minOrders).map(([id, c]) => [id, c]);
    if (list.length !== rules.k || new Set(list.map(([id]) => id)).size !== rules.k) return null;
    sides[s] = list;
  }
  return { d: day, pool: raw.pool, sides };
}

export const addSheet = (book, sheet, hash) => ({ ...add(book, sheet, hash), v: LEARN_DUEL.version });

/** The log's lines: counts only, never an item. */
export function learnLines(book = {}, { rules = LEARN_DUEL } = {}) {
  const days = Object.keys(book.sheets || {}).sort();
  const out = [`learn duel: ${days.length} sealed sheet(s)${days.length ? ` (${days[0]} … ${days.at(-1)})` : ""} · the simple ranking against the learned order, the whole measured pool`];
  for (const h of rules.horizons) {
    const v = duelVerdict(book, h, { rules });
    out.push(`learn duel ${h} days (+${MISS.lines[h]}%): ${v.mornings} morning(s) graded, ${v.open} open · ${v.hits}/${v.of} (${v.rate ?? "-"}%) against the simple ranking ${v.rankHits}/${v.rankOf} (${v.rankRate ?? "-"}%) · mornings won ${v.won} lost ${v.lost} tied ${v.tied} (sign p ${v.p === null ? "-" : v.p.toFixed(3)}) · unread ${v.unread}/${v.rankUnread} · ${v.state === "LEADS" ? "LEADS by the rule" : v.state === "NO_LEAD" ? "no lead by the rule" : `measuring (${rules.minMornings} graded mornings needed)`}`);
  }
  return out;
}
