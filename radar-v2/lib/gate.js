// 🚦 V2's input circuit-breaker (the owner, 29.11: "Data Integrity Circuit-Breaker"). Before a day is sealed, the
// run checks the input it is about to lock forecasts on — Radar V1's morning reading, read only:
//   board     V1's board exists and is the reading of the day being sealed (and, from the real run, at most
//             GATE.maxAgeHours old);
//   v1_root   V1 sealed its own day (its ledger root is a SHA-256), so V2's day is tied to a finished reading;
//   readings  the measured items read on that day are at least GATE.minShare of the usual (the median of the
//             previous GATE.lookback days that had readings), once GATE.minHistory such days exist;
//   pool      the new-listings pool V2's entities come from is not empty.
// A day that fails is still sealed in the chain, as NO_LOCK: its input book says so, no sheet is sealed, no
// forecast opens and no grade is taken that morning, so a partial reading can neither lock noise nor move a
// record. The public text names the kind of failure only (partial_input / stale_input), never a number. Pure.
export const GATE = Object.freeze({ maxAgeHours: 30, minShare: 0.6, minHistory: 3, lookback: 7 });

const HEX = /^[0-9a-f]{64}$/;
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const STALE = new Set(["no_board", "stale_board", "v1_unsealed"]);

/** Measured items with a reading on each day (items.json: id → [[day, orders], …]). */
export function readingsPerDay(items = {}) {
  const per = {};
  for (const s of Object.values(items && typeof items === "object" ? items : {})) {
    if (!Array.isArray(s)) continue;
    const seen = new Set();
    for (const r of s) {
      const d = Array.isArray(r) ? String(r[0]) : "";
      if (!DAY.test(d) || seen.has(d) || !Number.isFinite(Number(r[1]))) continue;
      seen.add(d);
      per[d] = (per[d] || 0) + 1;
    }
  }
  return per;
}

const median = (xs) => { const s = [...xs].sort((a, b) => a - b); const n = s.length; return n ? (n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2) : null; };

/**
 * The gate for `today`. `now` (ms) is given by the real run only, so a test or a replay of a past day never
 * fails on the clock. Returns { lock, code, why, counts } — code: null · partial_input · stale_input.
 */
export function inputGate({ board = {}, items = {}, pool = {}, today, now = null } = {}, { rules = GATE } = {}) {
  const why = [];
  const at = Date.parse(String(board?.at || ""));
  if (!Number.isFinite(at)) why.push("no_board");
  else if (String(board.at).slice(0, 10) !== today || (Number.isFinite(now) && now - at > rules.maxAgeHours * 3_600_000)) why.push("stale_board");
  const root = board?.ledger?.sha256;
  // (V1 keeps an unchanged root's first day, so its day may be older than the board's: the root alone is checked.)
  if (!HEX.test(String(root || ""))) why.push("v1_unsealed");
  const per = readingsPerDay(items);
  const todayN = per[today] || 0;
  const before = Object.keys(per).filter((d) => d < today).sort().slice(-rules.lookback).map((d) => per[d]).filter((n) => n > 0);
  const usual = before.length >= rules.minHistory ? median(before) : null;
  if (!todayN) why.push("no_readings");
  else if (usual !== null && todayN < rules.minShare * usual) why.push("partial_readings");
  if (!Object.keys(pool && typeof pool === "object" ? pool : {}).length) why.push("no_pool");
  const lock = why.length === 0;
  return { lock, code: lock ? null : why.some((w) => STALE.has(w)) ? "stale_input" : "partial_input", why, counts: { today: todayN, usual, days: before.length } };
}

/** The input book's one line, as sealed: what was decided and the kind of failure, never a number. */
export const gateLine = (g) => (g?.lock ? "i|LOCK" : `i|NO_LOCK|${g?.code === "stale_input" ? "stale_input" : "partial_input"}`);

/** The decision a sealed input book's text holds: { lock: "LOCK" | "NO_LOCK", code } or null. */
export function gateOfText(t) {
  const m = /(?:^|\n)i\|(LOCK|NO_LOCK)(?:\|(partial_input|stale_input))?(?:\n|$)/.exec(String(t || ""));
  return m ? { lock: m[1], code: m[2] || null } : null;
}
