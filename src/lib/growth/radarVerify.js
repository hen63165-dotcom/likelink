// 🔁 Check it yourself (the owner, 26.11, over an outside audit: "they publish accuracy nobody can check";
// the same week a forecasting scorecard elsewhere withdrew its numbers after an audit found scoring errors).
// Every visitor's own browser does the checking, with nothing to trust but the public files:
//   1. every sealed book on the board: SHA-256 of its published text = its fingerprint, and that
//      fingerprint = its line in the day's root; SHA-256 of the root's text = the root sealed in Bitcoin;
//   2. every graded call in the open evidence (the radar's new products and the yardsticks' picks):
//      its grade computed again from the store's own daily readings, by the rule printed in the file.
// A book whose text is too long to publish is said so (unchecked), never counted as checked.
// Pure; browser-safe (Web Crypto, which Node has too); tested.

import { parseLedgerText } from "./radarLedger.js";

// Where each book's seal sits on the board (radarCore.js INSTRUMENTS order; prices have no text on it).
export const BOOK_SEALS = Object.freeze({
  early: (b) => b?.early?.seal, stages: (b) => b?.stagesSeal, luck: (b) => b?.luck?.seal, baseline: (b) => b?.baseline?.seal, versus: (b) => b?.versus?.seal,
  fresh: (b) => b?.fresh?.seal, kinds: (b) => b?.kinds?.seal, prelaunch: (b) => b?.prelaunch?.seal, noise: (b) => b?.noise?.seal, supply: (b) => b?.supply?.seal, brain: (b) => b?.brain?.seal,
  promise: (b) => b?.promise?.seal, window: (b) => b?.window?.seal, globe: (b) => b?.globe?.seal, run: (b) => b?.receipt?.seal,
});

const SHA = /^[0-9a-f]{64}$/;
const DAY = /^\d{4}-\d{2}-\d{2}$/;

/** SHA-256 of a text, as hex (Web Crypto: the browser's own, and Node's). */
export async function sha256Hex(text) {
  const buf = await globalThis.crypto.subtle.digest("SHA-256", new TextEncoder().encode(String(text)));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/**
 * Every book on the board recomputed: `text` true/false (null: the text is too long to be published),
 * `root` true/false (null: the book is in another day's root). The root itself: its text's hash = its seal.
 */
export async function verifyBooks(board, { hash = sha256Hex } = {}) {
  const ledger = board?.ledger;
  const rootText = typeof ledger?.text === "string" ? ledger.text : null;
  const root = rootText && SHA.test(String(ledger.sha256 || "")) ? { d: DAY.test(String(ledger.d || "")) ? ledger.d : null, sha256: ledger.sha256, ok: (await hash(rootText)) === ledger.sha256 } : null;
  const lines = rootText ? parseLedgerText(rootText) : {};
  const rows = [];
  for (const [book, get] of Object.entries(BOOK_SEALS)) {
    const s = get(board);
    if (!s || !SHA.test(String(s.sha256 || ""))) continue;
    const text = typeof s.text === "string" ? (await hash(s.text)) === s.sha256 : null;
    const inRoot = lines[book] ? lines[book] === s.sha256 : null;
    rows.push({ book, sha256: s.sha256, text, root: inRoot, lines: typeof s.text === "string" && s.text ? s.text.split("\n").length : null });
  }
  return {
    root,
    rows,
    checked: rows.filter((r) => r.text !== null).length,
    matched: rows.filter((r) => root?.ok && r.text === true && r.root === true).length,
    unlinked: rows.filter((r) => r.text === true && r.root === null).map((r) => r.book),
    broken: rows.filter((r) => r.text === false || r.root === false).map((r) => r.book),
    unpublished: rows.filter((r) => r.text === null).map((r) => r.book),
  };
}

const validDay = (d) => typeof d === "string" && DAY.test(d) && Number.isFinite(Date.parse(d)) &&
  new Date(d).toISOString().slice(0, 10) === d;
const count = (v) => Number.isSafeInteger(v) && v >= 0;

// A missing value, conflicting readings or a later edit cannot stand in for the
// first available observation at grading time. Zero is a valid end reading.
function firstReading(series, from, through) {
  let day = null, value = null, conflict = false;
  for (const row of Array.isArray(series) ? series : []) {
    if (!Array.isArray(row)) continue;
    const [d, v] = row;
    if (!validDay(d) || d < from || (through && d > through) || (day && d > day)) continue;
    if (day === d) {
      if (v !== value) conflict = true;
    } else {
      day = d;
      value = v;
      conflict = false;
    }
  }
  return day && !conflict && count(value) ? { day, value } : null;
}

/** First reading on or after due, up to the recorded grading date, against the published base. */
export function regradeCall(c, hitPct) {
  if (!count(c?.base) || !c.base || !validDay(c.due) || !Number.isFinite(hitPct) || hitPct <= 0 ||
      (c.at != null && (!validDay(c.at) || c.at >= c.due)) ||
      (c.gradedAt != null && (!validDay(c.gradedAt) || c.gradedAt < c.due))) return { state: "UNREADABLE" };
  const after = firstReading(c.readings, c.due, c.gradedAt);
  if (!after) return { state: "UNREADABLE" };
  const growth = Math.round(((after.value - c.base) / c.base) * 1000) / 10;
  return { state: "GRADED", result: growth >= hitPct ? "HIT" : "MISS", growth, on: after.day };
}

/**
 * Every graded call in the evidence graded again by the file's own rule: the radar's new products and,
 * when present, the yardsticks' picks. Matched / differing (named) / unreadable (its due-day reading
 * is outside the published readings), per book.
 */
export function regradeEvidence(ev) {
  const hitPct = ev?.rule?.hitPct;
  if (!Number.isFinite(hitPct) || hitPct <= 0 || !Array.isArray(ev?.calls) ||
      (ev.at != null && !validDay(ev.at))) return null;
  const gradeDays = Number.isSafeInteger(ev.rule.gradeDays) && ev.rule.gradeDays > 0 ? ev.rule.gradeDays : null;
  const books = { fresh: ev.calls, naive: ev.baseline?.naive ?? [], random: ev.baseline?.random ?? [] };
  const out = {};
  const days = { fresh: new Set(), naive: new Set(), random: new Set() };
  const timing = { onTime: 0, onTimeHits: 0, lateHits: 0, sharedDays: 0 };
  // A matching HIT/MISS does not verify a numeric growth rate or its start and end dates.
  const audit = { graded: 0, matched: 0, late: 0, unreadable: 0, baseChecked: 0, baseDiff: 0,
    growthChecked: 0, growthDiff: 0, exact: 0 };
  for (const [k, list] of Object.entries(books)) {
    if (!Array.isArray(list)) return null;
    const t = { graded: 0, matched: 0, differ: [], unreadable: 0, hits: 0 };
    for (const c of list) {
      if (c?.result !== "HIT" && c?.result !== "MISS") continue;
      t.graded++;
      audit.graded++;
      if (c.result === "HIT") t.hits++;
      const base = validDay(c.at) && count(c.base) && c.base > 0 && firstReading(c.readings, c.at, c.at);
      if (base) {
        audit.baseChecked++;
        if (base.value !== c.base) audit.baseDiff++;
      }
      const g = (ev.at && c.gradedAt > ev.at) ? null :
        regradeCall({ ...c, gradedAt: c.gradedAt ?? ev.at }, hitPct);
      if (g?.state !== "GRADED") { t.unreadable++; audit.unreadable++; continue; }
      if (g.result === c.result) { t.matched++; audit.matched++; } else t.differ.push(String(c.id));
      if (g.on > c.due) audit.late++;
      if (Number.isFinite(c.growth)) {
        audit.growthChecked++;
        if (g.growth !== c.growth) audit.growthDiff++;
      }
      const windowMatches = gradeDays !== null &&
        validDay(c.at) && Date.parse(c.due) - Date.parse(c.at) === gradeDays * 86400000;
      // Keep the published rule (which allows late readings) and report
      // independently reproducible, on-schedule results alongside it.
      if (windowMatches && g.result === c.result && base?.value === c.base && g.growth === c.growth) {
        if (g.on === c.due) {
          audit.exact++;
          if (k === "fresh") {
            timing.onTime++;
            if (g.result === "HIT") timing.onTimeHits++;
          }
          // A reconstructed pick is evidence, but not a concurrent forecast.
          if (c.rebuilt == null && c.gradedAt === c.due) days[k].add(c.at);
        } else if (k === "fresh" && g.result === "HIT") timing.lateHits++;
      }
    }
    out[k] = t;
  }
  for (const day of days.fresh) if (days.naive.has(day) && days.random.has(day)) timing.sharedDays++;
  return { at: ev.at ?? null, hitPct, gradeDays, books: out, audit, timing };
}
