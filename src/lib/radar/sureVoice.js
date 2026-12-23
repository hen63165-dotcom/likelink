// 🎯 "The radar is sure" (the owner, 23.12: "yes, build it and merge it, without lying"). Every morning the frozen radar
// seals, for each item it measures, the chance that its 30-day orders grow by at least 10% within 3 days (radarPromise.js,
// read only). This module keeps only the calls it made at 50% or more: it speaks when it is sure and is quiet otherwise.
// What it is and is not, measured on 23.12 and printed on the page in the same words:
//   • sealed in advance and graded: 22 of 26 came true;
//   • on the public walk-forward cases, 18 of 32; the simple ranking, given the same mornings and the same number of
//     picks, named exactly the same items (a tie). So it picks no better than the ranking: it knows when to speak.
//   • only the 3-day window. The 7-day chance failed at 50% and over (5 of 39) and is never shown here.
// Pure and isomorphic: the page and the morning runner (sure.mjs) read the same rule. The page
// calls them "strong calls": the owner's rule of 20.11 keeps the word for "certain" off the radar page. A call still open is
// never named in the public file: its product opens on its grading day, hit or miss.
import { highCalls } from "./proven.js";

export const SURE = Object.freeze({ version: "sure-1", h: 3, from: 50, line: 10, minOrders: 10, keep: 40, slack: 6 });

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const ID = /^\d{6,20}$/;
const addDays = (d, n) => new Date(Date.parse(`${d}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
const int = (x) => (Number.isInteger(x) && x >= 0 ? x : null);

/** The sealed, graded record at 50% and over, from the board's own reliability bins: { n, hits, rate } or null. */
export function sureRecord(board) {
  const row = (Array.isArray(board?.promise?.chance) ? board.promise.chance : []).find((x) => x?.h === SURE.h);
  const { n, hits } = highCalls(row);
  return n ? { n, hits, rate: Math.round((1000 * hits) / n) / 10 } : null;
}

/** The open sure calls of one issued book (the state's `open` list): { id, d, due, orders, said }. */
export function sureOpen(open = []) {
  return (Array.isArray(open) ? open : [])
    .filter((e) => e?.h === SURE.h && Number.isFinite(e.c) && e.c >= SURE.from && ID.test(String(e.i)) && DAY.test(String(e.a)) && e.o >= SURE.minOrders)
    .map((e) => ({ id: String(e.i), d: e.a, due: addDays(e.a, SURE.h), orders: Math.round(e.o), said: Math.round(e.c) }));
}

/** Adds the newly seen open calls to the book; a call already kept is never changed. */
export function addSure(book = {}, open = []) {
  const calls = [...(book.calls || [])];
  const seen = new Set(calls.map((c) => `${c.id}|${c.d}`));
  for (const c of sureOpen(open)) if (!seen.has(`${c.id}|${c.d}`)) calls.push(c);
  return { ...book, v: 1, calls };
}

/**
 * Grades the due calls from the radar's own readings (`items`: id → [[day, orders]]): the reading on the due day or the
 * day after, by the chance's own rule (+10% and at least one more order). Unread past the slack: set aside as UNREAD,
 * never a miss. A grade is never changed.
 */
export function gradeSure(book = {}, items = {}, today) {
  return {
    ...book,
    calls: (book.calls || []).map((c) => {
      if (c.grade || today < c.due) return c;
      const rows = Array.isArray(items[c.id]) ? items[c.id] : [];
      const r = [c.due, addDays(c.due, 1)].map((d) => rows.find((x) => x?.[0] === d)).find(Boolean);
      const v = Number(r?.[1]);
      if (r && Number.isFinite(v)) return { ...c, after: Math.round(v), on: r[0], grade: v >= c.orders * (1 + SURE.line / 100) && v >= c.orders + 1 ? "HIT" : "MISS" };
      return today > addDays(c.due, SURE.slack) ? { ...c, grade: "UNREAD" } : c;
    }),
  };
}

/** The look back: the public walk-forward cases at 50% and over, and the simple ranking at the same count a morning. */
export function sureLookBack(doc) {
  const cols = Array.isArray(doc?.columns) ? doc.columns : [];
  const at = Object.fromEntries(cols.map((c, i) => [c, i]));
  if (!["horizon", "day", "item", "pacePerDay", "modelChancePct", "grew"].every((c) => c in at) || !Array.isArray(doc.cases)) return null;
  const by = {};
  for (const r of doc.cases) if (r[at.horizon] === SURE.h) (by[r[at.day]] ||= []).push(r);
  const days = Object.keys(by).sort();
  let hits = 0, of = 0, rankHits = 0;
  for (const d of days) {
    const sure = by[d].filter((r) => r[at.modelChancePct] >= SURE.from);
    if (!sure.length) continue;
    const top = [...by[d]].sort((a, b) => b[at.pacePerDay] - a[at.pacePerDay] || (String(a[at.item]) < String(b[at.item]) ? -1 : 1)).slice(0, sure.length);
    of += sure.length;
    hits += sure.filter((r) => r[at.grew]).length;
    rankHits += top.filter((r) => r[at.grew]).length;
  }
  return of ? { hits, of, rankHits, mornings: days.length, from: days[0], to: days[days.length - 1] } : null;
}

/** The public file: the open calls as counts and grading days, the graded ones opened (hit or miss alike). */
export function surePublic(book = {}, today, { nameOf = () => null, look = null } = {}) {
  const calls = book.calls || [];
  const open = calls.filter((c) => !c.grade);
  const days = {};
  for (const c of open) (days[c.d] ||= { d: c.d, due: c.due, n: 0 }).n++;
  const graded = calls.filter((c) => c.grade === "HIT" || c.grade === "MISS").sort((a, b) => (a.d < b.d ? 1 : a.d > b.d ? -1 : a.id < b.id ? -1 : 1));
  return {
    kind: "likelink-sure/1", day: today, rule: { h: SURE.h, from: SURE.from, line: SURE.line },
    open: Object.values(days).sort((a, b) => (a.d < b.d ? 1 : -1)),
    opened: graded.slice(0, SURE.keep).map((c) => ({ item: c.id, name: nameOf(c.id), d: c.d, on: c.on, said: c.said, orders: c.orders, after: c.after, grade: c.grade })),
    ...(look ? { look } : {}),
  };
}

/** The one way the public file reaches the page. */
export function cleanSure(doc) {
  if (doc?.kind !== "likelink-sure/1" || !DAY.test(String(doc.day || ""))) return null;
  const name = (x) => (typeof x === "string" && x.trim() ? x.replace(/[<>]/g, "").trim().slice(0, 60) : null);
  const l = doc.look;
  return {
    day: doc.day,
    open: (Array.isArray(doc.open) ? doc.open : []).filter((x) => DAY.test(String(x?.d)) && DAY.test(String(x?.due)) && int(x?.n)).slice(0, 10).map((x) => ({ d: x.d, due: x.due, n: x.n })),
    opened: (Array.isArray(doc.opened) ? doc.opened : []).filter((x) => ID.test(String(x?.item)) && DAY.test(String(x?.d)) && ["HIT", "MISS"].includes(x?.grade) && int(x?.orders) !== null && int(x?.after) !== null && int(x?.said) !== null).slice(0, SURE.keep).map((x) => ({ item: String(x.item), name: name(x.name), d: x.d, on: DAY.test(String(x.on)) ? x.on : null, said: Math.min(100, x.said), orders: x.orders, after: x.after, grade: x.grade })),
    look: l && DAY.test(String(l.from)) && DAY.test(String(l.to)) && int(l.of) && int(l.hits) !== null && int(l.rankHits) !== null && l.hits <= l.of && l.rankHits <= l.of ? { hits: l.hits, of: l.of, rankHits: l.rankHits, mornings: int(l.mornings) || 0, from: l.from, to: l.to } : null,
  };
}

/** A member's board carries the day's sealed book (`item|day|h|orders|range|range|chance%`): its sure calls, named. */
export function sureToday(board) {
  const text = board?.promise?.seal?.text;
  if (typeof text !== "string") return [];
  return text.split("\n").map((l) => l.split("|")).filter((p) => p.length === 7 && ID.test(p[0]) && Number(p[2]) === SURE.h && parseInt(p[6], 10) >= SURE.from && Number(p[3]) >= SURE.minOrders)
    .map((p) => ({ item: p[0], d: p[1], due: addDays(p[1], SURE.h), orders: Number(p[3]), said: parseInt(p[6], 10) }))
    .sort((a, b) => b.said - a.said || (a.item < b.item ? -1 : 1));
}
