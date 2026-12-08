// 👶 The birth certificate (תעודת לידה) — the hunter's one rule that joins every door it reads (the owner, 7.12: "a
// genius, mathematical, winning method that joins all the methods into one, the radar's own, like Coca-Cola's
// formula: know a thing was born, like a baby out of the hospital, long before the whole world").
//
// The idea, in one line: a thing is born when doors that know nothing of each other name it within the same few days.
// One door alone is noise (a search box offers new completions every day; makers launch new products every week). Two
// unrelated doors naming the same new thing in the same week is rare by chance, and how rare is computed, not guessed:
//
//   • each door d named n_d new things this window, out of a vocabulary of V possible things; the chance that one given
//     thing is among a door's names by coincidence is q_d = n_d / V;
//   • the chance that the same thing turns up in a set S of independent doors by coincidence is Π q_d (d ∈ S), and the
//     expected number of such coincidences across all things is E = V · Π q_d (the Bonferroni count over every thing);
//   • the birth's surprise is −log10(E): 2 means one such coincidence is expected in a hundred windows. A thing is born
//     only at a surprise at or above the bar, with at least two door kinds (a search box in two countries counts as two
//     doors only when the countries differ), and first named within the window (older is not a birth, it is growth).
//
// Each door's weight is learned from its own graded births (a birth that later reached the world counts as a hit):
// w_d = (hits_d + 1) / (births_d + 2) ÷ the base rate, kept in the hunter's encrypted state and never published — the
// recipe here is public, its learned weights and its sealed history are what nobody can copy (the Category-of-One
// Standard, law 1). Until a door has graded births its weight is 1.
//
// Look only: births are written to the hunter's encrypted view and the log prints counts and the day's SHA-256 only
// (radar-v3/mode.json seal: false — nothing goes to a timestamp calendar before the owner has seen the output).
// Pure: no network.
//
// 🎓 The grade (8.12, the owner: "why not from now? we spoke of it yesterday, like a birth"), written before the first
// grade. A birth claims the thing will reach the world while the world is still quiet; so it is read from Google's
// search box in the 13 core countries on its birth day and again at 7, 14 and 28 days (the early race's own reading
// and line: searched in 3 or more countries = reached the world). A birth the world already searched on its birth day
// is NOT_EARLY and never counted. Beside the births, every morning a control of as many things (at least one) that
// only ONE door named this week, in the day's hash order, read and graded the same way. The rule: the birth
// certificate works only when, at a horizon, ≥ 20 births and ≥ 20 controls are graded, the births reached the world
// in a larger share, and a one-sided Fisher exact test gives p ≤ 0.05. Every grade is kept as read, misses included;
// a reading 3 days past its day is left out (UNREAD), never counted as quiet.
import { fisherGreater } from "./race.js";

export const BIRTH = Object.freeze({
  version: "birth-1.0",
  windowDays: 7, // a thing first named within this many days can be born
  vocabulary: 50_000, // V: the distinct things the doors could plausibly name in a window (a conservative floor)
  minSurprise: 2, // −log10(expected coincidences): 2 = one chance coincidence in a hundred windows
  minDoors: 2,
  sameWords: 0.6, // two names are one thing when their content words overlap this much (Jaccard)
  keepDays: 90,
  maxBirths: 40,
  horizons: Object.freeze([7, 14, 28]),
  slack: 3,
  worldLine: 3, // of the 13 core countries (the early race's RACE.worldLine)
  minGraded: 20, // births and controls graded at a horizon before the rule is read
  p: 0.05,
  maxControls: 10,
});

const STOP = new Set("a an the of for and with in on to by new 2025 2026 2027 cute mini set kids women men girls boys style trendy viral".split(" "));
const HE_STOP = /^(?:של|עם|ל|ה|ו|חדש|חדשה|חדשים|לנשים|לגברים|לילדים|טרנד|דיופ)$/;

/** The content words of a name, singular-ish and sorted: the thing's key and its word set. */
export function wordsOf(name) {
  const s = String(name || "").toLowerCase().normalize("NFKC").replace(/[^\p{L}\p{N}\s]/gu, " ");
  const out = [];
  for (let w of s.split(/\s+/)) {
    if (!w || STOP.has(w) || HE_STOP.test(w) || /^\d+$/.test(w)) continue;
    if (/^[a-z]+$/.test(w) && w.length > 3) w = /ies$/.test(w) ? w.replace(/ies$/, "y") : /(?:ss|us|is)$/.test(w) ? w : /(?:sh|ch|x|z)es$/.test(w) ? w.slice(0, -2) : w.replace(/s$/, "");
    if (w.length >= 2) out.push(w);
  }
  return [...new Set(out)].sort();
}

const jaccard = (a, b) => {
  if (!a.length || !b.length) return 0;
  const B = new Set(b);
  const inter = a.filter((w) => B.has(w)).length;
  return inter / (a.length + b.length - inter);
};

const daysBetween = (a, b) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000);

/**
 * Today's births from every door's signals: [{ name, door, country, first }] (door: "spark", "maker", "story",
 * "shop", …; country: where the door read it, or null). `weights`: { door: w } learned from graded births.
 * → { births: [{ key, name, doors, countries, first, surprise, signals }], tally }.
 */
export function birthsOf(signals = [], today, { rules = BIRTH, weights = {} } = {}) {
  const fresh = signals
    .map((s) => ({ ...s, words: wordsOf(s.name), first: s.first || today }))
    .filter((s) => s.words.length && daysBetween(s.first, today) >= 0 && daysBetween(s.first, today) <= rules.windowDays);
  // A door is its kind and its country: Google's box in Israel and in the US are two doors that know nothing of each other.
  const doorId = (s) => `${s.door}${s.country ? `:${s.country}` : ""}`;
  const named = new Map();
  for (const s of fresh) named.set(doorId(s), (named.get(doorId(s)) || 0) + 1);
  // Group the signals into things by their words.
  const groups = [];
  for (const s of fresh) {
    const g = groups.find((x) => jaccard(x.words, s.words) >= rules.sameWords);
    if (g) { g.signals.push(s); if (s.words.length < g.words.length) g.words = s.words; } else groups.push({ words: s.words, signals: [s] });
  }
  const births = [];
  const singles = [];
  for (const g of groups) {
    const doors = [...new Set(g.signals.map(doorId))].sort();
    const kinds = new Set(g.signals.map((s) => s.door));
    if (doors.length < rules.minDoors) {
      if (doors.length === 1 && g.signals.some((s) => s.first === today)) singles.push({ key: g.words.join(" "), name: g.signals[0].name, doors, first: today });
      continue;
    }
    // Expected coincidences: V · Π (n_d / V), each door's chance lowered by its learned weight (a door whose births
    // came true is trusted more: its coincidence is counted as less likely).
    let logE = Math.log10(rules.vocabulary);
    for (const d of doors) {
      const w = Number(weights[d.split(":")[0]]) > 0 ? Number(weights[d.split(":")[0]]) : 1;
      logE += Math.log10(Math.min(1, (named.get(d) || 1) / rules.vocabulary / w));
    }
    const surprise = Math.round(-logE * 100) / 100;
    if (surprise < rules.minSurprise) continue;
    // Two kinds of door, or the same kind in two countries: never one door repeating itself.
    if (kinds.size < 2 && new Set(g.signals.map((s) => s.country)).size < 2) continue;
    const first = g.signals.map((s) => s.first).sort()[0];
    births.push({ key: g.words.join(" "), name: g.signals[0].name, doors, countries: [...new Set(g.signals.map((s) => s.country).filter(Boolean))].sort(), first, surprise, signals: g.signals.length });
  }
  births.sort((a, b) => b.surprise - a.surprise || (a.first < b.first ? -1 : 1));
  const tally = { signals: signals.length, fresh: fresh.length, doors: named.size, things: groups.length, births: Math.min(births.length, rules.maxBirths) };
  return { births: births.slice(0, rules.maxBirths), singles, tally };
}

const fnv = (s) => { let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; } return h; };
const mix = (s) => { let h = fnv(s); h ^= h >>> 16; h = Math.imul(h, 0x85ebca6b); h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35); h ^= h >>> 16; return h >>> 0; };
const addDays = (d, n) => new Date(Date.parse(`${d}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

/** The day's control: things only one door named today, in the day's hash order, as many as the births (≥ 1). */
export function controlsOf(singles = [], births = [], today, { rules = BIRTH } = {}) {
  const born = new Set(births.map((b) => b.key));
  const n = Math.min(rules.maxControls, Math.max(1, births.length));
  return singles.filter((x) => x.key && !born.has(x.key))
    .map((x) => ({ ...x, h: mix(`birth-control|${today}|${x.key}`) }))
    .sort((a, b) => a.h - b.h).slice(0, n).map(({ h, ...x }) => x);
}

/** Today's controls join the book once (role "control"), never over a birth. */
export function recordControls(book = {}, controls = [], today) {
  const next = { ...book };
  for (const c of controls) if (!next[c.key]) next[c.key] = { name: c.name, born: today, first: c.first, doors: c.doors, last: today, surprise: null, grade: null, role: "control" };
  return next;
}

/** The names due for a world reading today: on the birth day (w0), and at each horizon within its slack. */
export function birthDue(book = {}, today, { rules = BIRTH } = {}) {
  const out = [];
  for (const [key, v] of Object.entries(book)) {
    if (!v.born) continue;
    if (v.w0 && v.w0.searched >= rules.worldLine) continue; // known on its birth day: never read again
    const at0 = !v.w0 && today <= addDays(v.born, rules.slack);
    const atH = rules.horizons.some((h) => { const due = addDays(v.born, h); return due <= today && today <= addDays(due, rules.slack) && !v.w?.[h]; });
    if (at0 || atH) out.push({ key, name: v.name || key });
  }
  return out;
}

/** Keeps today's readings ({ key: { searched } }) as the birth-day reading or a horizon's; the 14-day grade sets HIT/MISS. */
export function recordBirthWorld(book = {}, readings = {}, today, { rules = BIRTH } = {}) {
  const next = { ...book };
  for (const [key, v] of Object.entries(book)) {
    const r = readings[key];
    if (!r || !Number.isFinite(r.searched)) continue;
    const e = { ...v, w: { ...(v.w || {}) } };
    if (!e.w0 && today <= addDays(v.born, rules.slack)) e.w0 = { d: today, searched: r.searched };
    for (const h of rules.horizons) {
      const due = addDays(v.born, h);
      if (!e.w[h] && due <= today && today <= addDays(due, rules.slack)) e.w[h] = { d: today, searched: r.searched };
    }
    const g14 = birthGrade(e, 14, today, { rules });
    if (e.role !== "control" && (g14 === "REACHED" || g14 === "QUIET")) e.grade = g14 === "REACHED" ? "HIT" : "MISS";
    next[key] = e;
  }
  return next;
}

/** One entry's grade at a horizon: NOT_EARLY, OPEN, UNREAD, REACHED or QUIET. */
export function birthGrade(v, h, today, { rules = BIRTH } = {}) {
  if (v.w0 && v.w0.searched >= rules.worldLine) return "NOT_EARLY";
  const due = addDays(v.born, h);
  if (today < due) return "OPEN";
  if (!v.w0) return today > addDays(v.born, rules.slack) ? "UNREAD" : "OPEN";
  const r = v.w?.[h];
  if (r) return r.searched >= rules.worldLine ? "REACHED" : "QUIET";
  return today > addDays(due, rules.slack) ? "UNREAD" : "OPEN";
}

/** The record per horizon, births against the control, and the rule written above. */
export function birthTables(book = {}, today, { rules = BIRTH } = {}) {
  const out = {};
  for (const h of rules.horizons) {
    const t = { birth: { born: 0, notEarly: 0, graded: 0, reached: 0, open: 0, unread: 0 }, control: { born: 0, notEarly: 0, graded: 0, reached: 0, open: 0, unread: 0 } };
    for (const v of Object.values(book)) {
      const side = t[v.role === "control" ? "control" : "birth"];
      side.born++;
      const g = birthGrade(v, h, today, { rules });
      if (g === "NOT_EARLY") side.notEarly++;
      else if (g === "OPEN") side.open++;
      else if (g === "UNREAD") side.unread++;
      else { side.graded++; if (g === "REACHED") side.reached++; }
    }
    const p = t.birth.graded && t.control.graded ? fisherGreater(t.birth.reached, t.birth.graded, t.control.reached, t.control.graded) : null;
    const enough = t.birth.graded >= rules.minGraded && t.control.graded >= rules.minGraded;
    const share = (x) => (x.graded ? x.reached / x.graded : null);
    const works = enough && share(t.birth) > share(t.control) && p !== null && p <= rules.p;
    out[h] = { ...t, p, enough, works };
  }
  return out;
}

/** The log's lines: counts only, never a name. */
export function birthLines(tables, { rules = BIRTH } = {}) {
  return rules.horizons.map((h) => {
    const x = tables[h];
    const s = (y) => `${y.reached}/${y.graded} reached (born ${y.born}, already known ${y.notEarly}, open ${y.open}, unread ${y.unread})`;
    return `births ${h} days (searched in ${rules.worldLine}+ of the 13 countries): births ${s(x.birth)} · control (one door) ${s(x.control)} · p ${x.p === null ? "-" : Math.round(x.p * 10000) / 10000} · ${x.works ? "WORKS (the rule written before the first grade)" : x.enough ? "does not work yet by the rule" : `measuring (${rules.minGraded} graded a side needed)`}`;
  });
}

/** A birth joins the book once, with the day it was first born; later days only add doors. */
export function recordBirths(book = {}, births = [], today, { rules = BIRTH } = {}) {
  const next = { ...book };
  for (const b of births) {
    const had = next[b.key];
    next[b.key] = had ? { ...had, doors: [...new Set([...had.doors, ...b.doors])].sort(), last: today, surprise: Math.max(had.surprise, b.surprise) } : { name: b.name, born: today, first: b.first, doors: b.doors, last: today, surprise: b.surprise, grade: null };
  }
  for (const [k, v] of Object.entries(next)) if (daysBetween(v.last || v.born, today) > rules.keepDays) delete next[k];
  return next;
}

/** The day's commitment: the births' keys and days, sorted, one per line (its SHA-256 is printed in the public log). */
export const birthText = (births = [], today) => births.map((b) => `${today}|${b.key}|${b.first}|${b.doors.length}`).sort().join("\n");

/** A door's learned weight from its graded births (Laplace-smoothed hit share over the base rate), 1 until graded. */
export function doorWeights(book = {}) {
  const per = {};
  let hits = 0; let n = 0;
  for (const v of Object.values(book)) {
    if (v.grade !== "HIT" && v.grade !== "MISS") continue;
    n++; if (v.grade === "HIT") hits++;
    for (const d of new Set((v.doors || []).map((x) => x.split(":")[0]))) {
      per[d] ||= { hits: 0, n: 0 };
      per[d].n++; if (v.grade === "HIT") per[d].hits++;
    }
  }
  const base = (hits + 1) / (n + 2);
  const out = {};
  for (const [d, x] of Object.entries(per)) out[d] = Math.round((((x.hits + 1) / (x.n + 2)) / base) * 1000) / 1000;
  return out;
}
