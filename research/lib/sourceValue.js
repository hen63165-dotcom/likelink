// Source value and the external benchmark (14.12; register R-05 and R-07; the owner: "which source is worth
// what" and "an independent benchmark for the lead time"). Pure: no node module, no network. Research only: it
// reads the hunter's sealed race sheets as they are kept, changes nothing, and promotes nothing.
//
// PROTOCOL A, SOURCE VALUE (research/experiments/EXP-002.json pins this block's hash):
//   Unit          : one listing on one sealed morning (a pick with an item number; the same listing picked by
//                   several sides that morning is ONE unit, so no listing is counted twice).
//   Sources       : what the sheet itself recorded about the unit when it was sealed: each lens vote of the lens
//                   council (lenses.js: 1 = the lens saw it, 0 = it read and did not, missing = unread) and the
//                   door a doors-side name came from. Nothing is recomputed and no vote is filled in.
//   Outcome       : the race's own hit rule at h days (RACE.line[h]), from the unit's reading ON its target day.
//                   A late reading (1..slack days after) is counted apart and never mixed in; no reading: left out.
//   Value         : the hit share of units the source voted 1 for, against the units it voted 0 for, each with a
//                   95% Wilson interval. Under `minGraded` units on either side: INSUFFICIENT_EVIDENCE.
//   A source helps: only when the lower bound WITH it is above the upper bound WITHOUT it. Six lenses are read at
//                   once, so a single source passing is a lead to test again, said as such, never a proof.
//
// PROTOCOL B, THE EXTERNAL BENCHMARK (research/experiments/EXP-003.json pins the same block's hash):
//   The outside clock : Google's public search box in the 13 core countries, read by the race at 7, 14 and 28
//                       days (race.js worldGradeOf). It is outside the store and outside LikeLink: nobody here
//                       decides when the world starts to search a name.
//   Unit              : an EARLY pick of a sealed sheet (the market open and the world quiet on its sealed day).
//   Arrival           : REACHED at the first horizon whose reading shows the name searched in `worldLine`+
//                       countries. The arrival day is known only as a band: after the previous horizon, by this one.
//   Lead              : for a unit that reached the world, the seal came before the arrival by a number of days
//                       inside that band. It is reported as the band, never as one number.
//   Baseline          : the simple ranking's early picks and chance's, by the same reading.
//   Not a lead        : a unit still quiet at 28 days, an unread horizon, a unit not early at its seal.

export const SV = Object.freeze({ version: "source-value-1", h: 7, minGraded: 20 });
const addDays = (d, n) => new Date(Date.parse(`${d}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

/** Wilson's 95% interval for k of n (pure): [low, high], or null for n = 0. */
export function wilson(k, n, z = 1.96) {
  if (!n) return null;
  const p = k / n, d = 1 + (z * z) / n, c = p + (z * z) / (2 * n), m = z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n));
  return [Math.max(0, (c - m) / d), Math.min(1, (c + m) / d)];
}
const isHit = (base, y, line) => Number.isFinite(base) && y + 1e-9 >= base * (1 + line / 100) && y >= base + 1;
const sealedOnly = (sheets) => sheets.filter((s) => s && s.sha && !s.trial).sort((a, b) => (a.d < b.d ? -1 : 1));

/** The units of the sealed sheets (pure): one per listing per morning, with the votes the sheet recorded. */
export function unitsOf(sheets = [], { h = SV.h, line = 100, slack = 3, today = null } = {}) {
  const out = [];
  for (const s of sealedOnly(sheets)) {
    const target = addDays(s.d, h);
    const seen = new Map();
    for (const p of (s.picks || []).filter((x) => x.id)) {
      const id = String(p.id);
      const u = seen.get(id) || { d: s.d, id, votes: {}, doors: new Set(), sides: new Set() };
      u.sides.add(p.side);
      if (p.door) u.doors.add(String(p.door));
      // A vote the sheet recorded stays as recorded; two sides' copies of one listing agree or the unread one yields.
      for (const [k, v] of Object.entries(p.lens || {})) if ((v === 0 || v === 1) && u.votes[k] === undefined) u.votes[k] = v;
      const r = p.at?.[h];
      if (u.state === undefined || u.state === "NO_READING") {
        if (today && today < target) u.state = "NOT_DUE";
        else if (r && Number.isFinite(r.orders) && r.d === target) { u.state = "ON_TIME"; u.hit = isHit(p.base, r.orders, line); }
        else if (r && Number.isFinite(r.orders) && r.d > target && r.d <= addDays(target, slack)) { u.state = "LATE"; u.hit = isHit(p.base, r.orders, line); }
        else u.state = "NO_READING";
      }
      seen.set(id, u);
    }
    out.push(...seen.values());
  }
  return out;
}

/** PROTOCOL A (pure): per source, the hit share with it and without it, on-time units only. */
export function sourceValue(sheets = [], opts = {}) {
  const units = unitsOf(sheets, opts);
  const onTime = units.filter((u) => u.state === "ON_TIME");
  const count = (s) => units.filter((u) => u.state === s).length;
  const names = [...new Set(onTime.flatMap((u) => Object.keys(u.votes)))].sort();
  const row = (list) => { const n = list.length, k = list.filter((u) => u.hit).length; return { n, hits: k, share: n ? k / n : null, ci: wilson(k, n) }; };
  const sources = {};
  for (const name of names) {
    const w = row(onTime.filter((u) => u.votes[name] === 1)), wo = row(onTime.filter((u) => u.votes[name] === 0));
    const enough = w.n >= (opts.minGraded ?? SV.minGraded) && wo.n >= (opts.minGraded ?? SV.minGraded);
    sources[`lens:${name}`] = { with: w, without: wo, unread: onTime.filter((u) => u.votes[name] === undefined).length, verdict: !enough ? "INSUFFICIENT_EVIDENCE" : w.ci[0] > wo.ci[1] ? "HELPS_IN_THIS_SAMPLE" : wo.ci[0] > w.ci[1] ? "HURTS_IN_THIS_SAMPLE" : "NO_DIFFERENCE_SHOWN" };
  }
  const doors = {};
  for (const d of [...new Set(onTime.flatMap((u) => [...u.doors]))].sort()) { const r = row(onTime.filter((u) => u.doors.has(d))); doors[`door:${d}`] = { ...r, verdict: r.n >= (opts.minGraded ?? SV.minGraded) ? "MEASURED" : "INSUFFICIENT_EVIDENCE" }; }
  return { version: SV.version, h: opts.h ?? SV.h, units: units.length, onTime: onTime.length, late: count("LATE"), notDue: count("NOT_DUE"), noReading: count("NO_READING"), all: row(onTime), sources, doors };
}

/** PROTOCOL B (pure): where each side's early picks stood against the world's search box, as bands. */
export function externalLead(sheets = [], { today, worldHorizons = [7, 14, 28], worldLine = 3, slack = 3, sides = ["radar", "rank", "chance", "doors", "gated", "council", "creators"] } = {}) {
  const blank = () => ({ early: 0, reachedBy: Object.fromEntries(worldHorizons.map((h) => [h, 0])), quietAtLast: 0, open: 0, unread: 0 });
  const out = Object.fromEntries(sides.map((s) => [s, blank()]));
  const last = worldHorizons.at(-1);
  for (const s of sealedOnly(sheets)) for (const p of s.picks || []) {
    if (p.early !== true || !out[p.side]) continue;
    const t = out[p.side];
    t.early += 1;
    let state = null;
    for (const h of worldHorizons) {
      const due = addDays(s.d, h), r = p.w?.[h];
      if (today < due) { state = "OPEN"; break; }
      if (r && Number.isFinite(r.searched) && r.d >= due) { if (r.searched >= worldLine) { state = h; break; } if (h === last) state = "QUIET"; continue; }
      state = today > addDays(due, slack) ? "UNREAD" : "OPEN";
      break;
    }
    if (typeof state === "number") t.reachedBy[state] += 1; else if (state === "QUIET") t.quietAtLast += 1; else if (state === "UNREAD") t.unread += 1; else t.open += 1;
  }
  // The band of days between the seal and the world's arrival, for a pick that reached by horizon h.
  const bands = Object.fromEntries(worldHorizons.map((h, i) => [h, { afterDay: i ? worldHorizons[i - 1] : 0, byDay: h }]));
  return { version: SV.version, worldLine, bands, sides: out };
}

const pct = (x) => (x === null ? "n/a" : `${Math.round(x * 1000) / 10}%`);
const ci = (c) => (c ? `[${pct(c[0])}–${pct(c[1])}]` : "");
/** The log lines (counts and shares only; never a name or an item number). */
export function sourceLines(a, b) {
  const out = [`source value (${a.h} days, on-time readings only): units ${a.units} · on time ${a.onTime} · late ${a.late} (apart) · not due ${a.notDue} · no reading ${a.noReading} · all: ${a.all.hits}/${a.all.n} ${pct(a.all.share)}`];
  for (const [k, s] of Object.entries(a.sources)) out.push(`source value · ${k}: with ${s.with.hits}/${s.with.n} ${pct(s.with.share)} ${ci(s.with.ci)} · without ${s.without.hits}/${s.without.n} ${pct(s.without.share)} ${ci(s.without.ci)} · unread ${s.unread} · ${s.verdict}`);
  for (const [k, s] of Object.entries(a.doors)) out.push(`source value · ${k}: ${s.hits}/${s.n} ${pct(s.share)} ${ci(s.ci)} · ${s.verdict}`);
  if (!a.onTime) out.push("source value: no unit has an on-time reading yet: NOT_PROVEN");
  if (b) for (const [side, t] of Object.entries(b.sides)) if (t.early) out.push(`external benchmark · ${side}: early ${t.early} · reached the world by day ${Object.entries(t.reachedBy).map(([h, n]) => `${h}: ${n}`).join(", ")} · quiet at the last horizon ${t.quietAtLast} · open ${t.open} · unread ${t.unread}`);
  if (b && !Object.values(b.sides).some((t) => Object.values(t.reachedBy).some(Boolean) || t.quietAtLast)) out.push("external benchmark: no early pick has a world reading on its day yet: NOT_PROVEN");
  return out;
}
