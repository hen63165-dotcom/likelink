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

export const BIRTH = Object.freeze({
  version: "birth-1.0",
  windowDays: 7, // a thing first named within this many days can be born
  vocabulary: 50_000, // V: the distinct things the doors could plausibly name in a window (a conservative floor)
  minSurprise: 2, // −log10(expected coincidences): 2 = one chance coincidence in a hundred windows
  minDoors: 2,
  sameWords: 0.6, // two names are one thing when their content words overlap this much (Jaccard)
  keepDays: 90,
  maxBirths: 40,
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
  for (const g of groups) {
    const doors = [...new Set(g.signals.map(doorId))].sort();
    const kinds = new Set(g.signals.map((s) => s.door));
    if (doors.length < rules.minDoors) continue;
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
  return { births: births.slice(0, rules.maxBirths), tally };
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
