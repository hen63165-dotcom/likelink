// 🗄️ The hunter's permanent decision archive (14.12; the owner: "permanent decision memory", "exact time
// measurement", "decision reproducibility"). Pure: no node module, no network. It reads the race's book as the
// hunter keeps it and changes nothing of it: no rule, no threshold, no grade, no sheet.
//
// Why: the race keeps a sheet for 60 days (radar-v3/lib/race.js `keepDays`) and then drops it from the hunter's
// state. The first sheet (5.12) leaves about 3.2.2027. Before that happens every sheet, every pick, every reading
// with the day it was really made, and every grade must live somewhere that never drops them.
//
// What it keeps, forever: each sheet whole as the hunter wrote it (side, item number or door key, base, early or
// not, the market and world reasons the sheet itself carries, its fingerprint and timestamp proofs), every later
// reading (store orders, the world's, Israel's) with its own day, and one run record per run (when, on which code,
// which inputs by fingerprint, which output by fingerprint).
//
// Its three rules:
//   1. Append only. A sheet enters once. A later run may ADD a reading that was absent; it never changes a value
//      already kept. A differing value is a `conflict`: the first stays, the conflict is counted and kept apart.
//   2. A sheet's fingerprint is recomputed from its text on every run and must equal the one sealed that morning.
//   3. A correction is a new entry beside the original, never a rewrite.

export const ARCHIVE = Object.freeze({ version: "decisions-1" });
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const addDays = (d, n) => new Date(Date.parse(`${d}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
const diffDays = (a, b) => Math.round((Date.parse(`${a}T00:00:00Z`) - Date.parse(`${b}T00:00:00Z`)) / 86_400_000);
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const pickKey = (p) => `${p.side}|${p.id || `k:${p.key || p.name || ""}`}`;

export const emptyArchive = () => ({ version: ARCHIVE.version, sheets: {}, runs: [], conflicts: [] });

/** The reading fields a pick gathers after its sheet was written (each a map by horizon). */
export const READING_FIELDS = Object.freeze(["at", "w"]); // store orders by horizon; the world's reading by horizon (Israel's later reading rides inside it)

/**
 * Merges the hunter's current book into the archive (pure). Returns { archive, report }.
 * report: { newSheets, newReadings, same, conflicts, changedPicks } — counts only.
 */
export function archiveBook(archive, book = {}, { now = null } = {}) {
  const next = { version: ARCHIVE.version, sheets: { ...(archive?.sheets || {}) }, runs: [...(archive?.runs || [])], conflicts: [...(archive?.conflicts || [])] };
  const report = { newSheets: 0, newReadings: 0, same: 0, conflicts: 0, changedPicks: 0 };
  for (const sheet of book?.sheets || []) {
    if (!sheet || !DAY.test(String(sheet.d))) continue;
    const kept = next.sheets[sheet.d];
    if (!kept) { next.sheets[sheet.d] = JSON.parse(JSON.stringify({ ...sheet, archivedAt: now })); report.newSheets += 1; continue; }
    // The sheet itself (its picks' identity, base and early flag) must be the one kept: anything else is a conflict.
    const byKey = new Map((kept.picks || []).map((p) => [pickKey(p), p]));
    const incoming = new Map((sheet.picks || []).map((p) => [pickKey(p), p]));
    if (byKey.size !== incoming.size || [...incoming.keys()].some((k) => !byKey.has(k))) {
      report.conflicts += 1; report.changedPicks += 1;
      next.conflicts.push({ d: sheet.d, what: "picks_differ", at: now });
      continue;
    }
    const picks = (kept.picks || []).map((p) => {
      const inc = incoming.get(pickKey(p));
      if (p.base !== inc.base || p.early !== inc.early) { report.conflicts += 1; next.conflicts.push({ d: sheet.d, pick: pickKey(p), what: "base_or_early_differs", at: now }); return p; }
      let out = p;
      for (const f of READING_FIELDS) for (const [h, r] of Object.entries(inc[f] || {})) {
        const had = out[f]?.[h];
        if (had === undefined) { out = { ...out, [f]: { ...(out[f] || {}), [h]: r } }; report.newReadings += 1; }
        else if (same(had, r)) report.same += 1;
        else { report.conflicts += 1; next.conflicts.push({ d: sheet.d, pick: pickKey(p), field: f, h, what: "reading_differs", at: now }); }
      }
      return out;
    });
    next.sheets[sheet.d] = { ...kept, picks };
  }
  return { archive: next, report };
}

/** What an earlier archive held that a later one lost or changed (pure): the archive may only grow. */
export function archiveBroken(before, after) {
  const broken = [];
  for (const [d, was] of Object.entries(before?.sheets || {})) {
    const now = after?.sheets?.[d];
    if (!now) { broken.push(`${d}: sheet missing`); continue; }
    if ((was.sha || null) !== (now.sha || null)) broken.push(`${d}: fingerprint changed`);
    const byKey = new Map((now.picks || []).map((p) => [pickKey(p), p]));
    for (const p of was.picks || []) {
      const q = byKey.get(pickKey(p));
      if (!q) { broken.push(`${d}: a pick is missing`); break; }
      if (p.base !== q.base || p.early !== q.early) { broken.push(`${d}: a pick changed`); break; }
      for (const f of READING_FIELDS) for (const [h, r] of Object.entries(p[f] || {})) if (!same(q[f]?.[h], r)) { broken.push(`${d}: a reading changed`); break; }
    }
  }
  if ((after?.runs || []).length < (before?.runs || []).length) broken.push("run records lost");
  return broken;
}

/**
 * ⏱️ Exact time (pure): for every pick with an item number and every horizon, the target day, the day the reading
 * was really made, and the delay. ON_TIME = read on the target day; LATE = read 1..slack days after it (the
 * official frozen grade accepts it); UNREAD = past the slack with no reading; NOT_DUE. The official grade is not
 * touched: this is a research table beside it. `hit` is the race's own rule applied to the reading as kept.
 */
export function timingRows(archive, today, { horizons = [3, 7, 14], slack = 3, line = { 3: 10, 7: 100, 14: 50 } } = {}) {
  const rows = [];
  for (const [d, sheet] of Object.entries(archive?.sheets || {}).sort()) for (const p of (sheet.picks || []).filter((x) => x.id)) for (const h of horizons) {
    const target = addDays(d, h);
    const r = p.at?.[h];
    const row = { forecast_time: d, side: p.side, h, target_time: target, actual_measurement_time: r?.d || null, measurement_delay: r?.d ? diffDays(r.d, target) : null };
    if (r && Number.isFinite(r.orders) && r.d >= target) {
      row.measurement_quality = r.d === target ? "ON_TIME" : "LATE";
      row.hit = Number.isFinite(p.base) ? (r.orders + 1e-9 >= p.base * (1 + line[h] / 100) && r.orders >= p.base + 1) : null;
    } else row.measurement_quality = today < target ? "NOT_DUE" : today > addDays(target, slack) ? "UNREAD" : "WAITING";
    rows.push(row);
  }
  return rows;
}

/** The timing table per horizon (pure): counts, and hits apart for on-time and late readings. Never a blended rate. */
export function timingTable(rows = []) {
  const out = {};
  for (const r of rows) {
    const t = (out[r.h] ||= { ON_TIME: 0, LATE: 0, UNREAD: 0, WAITING: 0, NOT_DUE: 0, hitsOnTime: 0, hitsLate: 0, delays: {} });
    t[r.measurement_quality] += 1;
    if (r.measurement_quality === "ON_TIME" && r.hit) t.hitsOnTime += 1;
    if (r.measurement_quality === "LATE") { if (r.hit) t.hitsLate += 1; t.delays[r.measurement_delay] = (t.delays[r.measurement_delay] || 0) + 1; }
  }
  return out;
}

/** One run's record (pure): what ran, on what, and what came out, by fingerprint. A missing part says so. */
export function runRecord({ day, at, code = null, inputs = null, params = null, sheet = null, sheetSha = null, business = null }) {
  return {
    day, at,
    code_version: code || "NOT_RECORDED",
    input_snapshot: inputs || "NOT_RECORDED",
    parameters_hash: params || "NOT_RECORDED",
    // The whole candidate pool (the names every side read and rejected) lives only inside the race's run and its
    // sealed view; the race's code is frozen until 29.12, so it is not recorded here yet. Said, not hidden.
    candidate_universe_hash: "NOT_RECORDED",
    output: sheet ? { sheet_day: sheet.d, picks: (sheet.picks || []).length, sheet_sha256: sheet.sha || null, recomputed_sha256: sheetSha, reproduces: sheet.sha ? sheet.sha === sheetSha : null, timestamp_state: sheet.sha ? ((sheet.ots || []).length ? "TIMESTAMP_SUBMITTED" : "HASH_CREATED") : "NO_FINGERPRINT" } : "NO_SHEET_TODAY",
    success_definition: "the race's own rule (radar-v3/lib/race.js RACE.line, RACE.ruled, RACE.slack), as sealed before the first sheet",
    business,
  };
}

/** The archive's own summary line (counts only). */
export function archiveSummary(archive) {
  const days = Object.keys(archive?.sheets || {}).sort();
  const picks = days.reduce((n, d) => n + (archive.sheets[d].picks || []).length, 0);
  const readings = days.reduce((n, d) => n + (archive.sheets[d].picks || []).reduce((m, p) => m + READING_FIELDS.reduce((k, f) => k + Object.keys(p[f] || {}).length, 0), 0), 0);
  return { sheets: days.length, firstDay: days[0] || null, lastDay: days.at(-1) || null, picks, readings, runs: (archive?.runs || []).length, conflicts: (archive?.conflicts || []).length };
}
