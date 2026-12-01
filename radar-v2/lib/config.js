// 📡 Radar V2, shadow mode (the owner, 28.11: "כן לארכיטקטורה — stages 1 to 4, without touching the
// live database or the live site"). V2 lives only in new files (radar-v2/lib/, scripts/radar-v2/,
// .github/workflows/radar-v2.yml). It READS what Radar V1 measured (V1's encrypted state, read only)
// and writes only to its own release (`radar-v2` from main, `radar-v2-preview` from a branch). It
// never asks AliExpress or YouTube anything (V1's quotas stay V1's), never writes a V1 file or key,
// and V1 never reads anything of V2. Architecture: docs/radar-v2/ARCHITECTURE.md.
import { HORIZONS, RELEASE } from "./registry.js";

export const V2 = Object.freeze({
  version: RELEASE.format, // the sealed book's format (lib/registry.js): format 2 from the first seal
  engine: RELEASE.engine,
  // The first day V2's ledger seals (the owner, 28.11: "ספר חתימות שמתחיל לחתום ב־30.11"). Before
  // it a run computes everything and seals nothing (a rehearsal).
  startDay: "2026-11-30",
  // The growth horizons (3, 7, 14, 30), the arrival horizons (7, 14, 30) and the trap horizons (3, 7, 14): the registry's.
  horizons: HORIZONS.growth,
  arriveHorizons: HORIZONS.arrival,
  trapHorizons: HORIZONS.trap,
  // A growth claim is a hit when the entity's 30-day orders grew at least this much by its due day (3 days: the
  // existing radar's own 3-day line, +10%). A trap holds when its entity did NOT reach the same line.
  growLine: Object.freeze({ 3: 10, 7: 25, 14: 50, 30: 100 }),
  // An arrival claim is a hit when Google's suggestions complete the phrase in at least this many
  // countries (worldGap.js `spreadFrom`, the radar's SPREADING) by its due day.
  arriveFrom: 3,
  k: 20, // growth picks per horizon and contender a day
  kArrive: 10, // arrival picks per horizon a day
  kTrap: 10, // trap warnings per horizon a day
  trapLook: 60, // traps come from the simple ranking's top this-many (what a naive trader would pick)
  grace: 3, // days after the due day a reading may still come; then the claim is UNREAD, never counted
  minOrders: 10, // an entity under this many 30-day orders is not measured (V1's PROMISE.minOrders)
  maxOrders: 25_000, // above it a kind is past "early" (V1's EMERGING ceiling)
  satLine: 2_000, // matching listings above this = saturated (V1's FRESH.maxSimilar)
  revealAfter: 3, // a book's text is published this many days after its horizon's due day
  keepDays: 60, // graded predictions kept in the state this long after their due day
  // 🥇 The gold envelope (the owner, 29.11: "High-Conviction Gate"): at most one V2 pick a day, sealed in advance on
  // its growth line (`|gold=1`) only when every signal below agrees; a day without one is a quiet day, sealed as such
  // (no line carries the mark). A subset of V2's own picks: every pick is still sealed and graded, misses included,
  // and the gold record is kept beside V2's, never instead of it. Never in an answer, a page or a post (the black box).
  gold: Object.freeze({
    horizons: Object.freeze([14]), // the envelope's window: sealed on the 14-day sheet, opened with it
    top: 3, // among V2's own first this-many of the day
    maxSupply: 1_000, // matching listings measured and at most this many
    maxP: 0.01, // the growth beats the counting noise at this level
    exclusiveDays: 7, // one Business account may hold it alone this long (never past its opening day)
  }),
});

// The contenders of every sealed sheet: V2's early score after its audit, the simple ranking (the
// fastest weekly pace, none of V2's checks), chance (the day's hash order, chosen by nobody), each V2
// pick's twin (the closest product V2 did not pick: the synthetic control) and, when calibration has
// a candidate, the canary (that candidate tested forward beside V2 before it may replace it).
export const CONTENDERS = Object.freeze(["v2", "rank", "random", "twin", "canary"]);

export const DAY = /^\d{4}-\d{2}-\d{2}$/;
export const isDay = (d) => DAY.test(String(d || ""));
export const addDays = (d, n) => new Date(Date.parse(`${d}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
export const daysBetween = (a, b) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000);

/** FNV-1a 32-bit (deterministic, no crypto): the day's random order and the entity ids. */
export function fnv32(s) {
  let h = 0x811c9dc5;
  const t = String(s);
  for (let i = 0; i < t.length; i++) { h ^= t.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return h >>> 0;
}
