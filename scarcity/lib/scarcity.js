// 🧯 The scarcity watch (the owner, 22.12, over a squishy stress ball Americans queued for that the radar had not
// named: "find a method that catches these before"). When a thing starts to sell out, people type "restock",
// "where to buy" and "sold out" before trade reports name it. Checked that day from the public search box in the
// US: "restock n" completed to the toy's name and "where to buy n" to three phrases with it. So this reads, every
// morning, what the box completes after those words and every first letter, and keeps the day each name was first
// offered. A name the box did not offer on any earlier morning, after the seed has three mornings of memory, is a
// spark; a spark offered on two mornings is kept as a find, with its first day.
//
// Beside the radars, never inside them: its own files, its own state, no store account, no key. It reads only the
// public suggestion host, after that host's robots.txt. It names what people type, brands included (a register
// names a trend; it sells and posts nothing). Interest, never sales. A find is a record with a date; whether such
// finds come before the wider market is what its later grading has to show, and nothing here claims it.

export const SCARCITY = Object.freeze({
  version: "scarcity-1",
  seeds: Object.freeze(["restock", "where to buy", "sold out", "back in stock"]),
  letters: "abcdefghijklmnopqrstuvwxyz",
  market: Object.freeze({ hl: "en", gl: "us" }),
  warmup: 3,        // mornings of memory a seed needs before a new name is a spark
  confirm: 2,       // mornings a spark must be offered to be a find
  keepDays: 120,
  maxNames: 20000,
});

// Words that are part of asking, never the thing asked for.
const FILLER = new Set(("restock restocks restocked restocking where to buy sold out back in stock near me online today now 2025 2026 2027 the a an of for and in on at my how is are when will be get can i you find it them cheap best price prices " +
  "days day time times schedule alert alerts app apps tracker trackers notification notifications notifier notify date dates store stores shop shops website site sites usa us uk canada australia amazon walmart target costco " +
  "ebay etsy tiktok synonym synonyms meaning definition legit reviews review coupon code codes clothing supplies shelf simulator ave nyc again soon yet").split(" "));

/** The thing a completion asks about: its words without the asking words. Null when nothing is left. */
export function thingOf(completion, seed) {
  const text = String(completion || "").toLowerCase().replace(/[^a-z0-9\u00c0-\u024f' -]+/g, " ").trim();
  if (!text || !text.includes(seed.split(" ")[0])) return null;
  const words = text.split(/\s+/).filter((w) => w.length > 1 && !FILLER.has(w) && !/^\d+$/.test(w));
  if (!words.length || words.length > 5) return null;
  const name = words.join(" ");
  return name.length >= 3 && name.length <= 60 ? name : null;
}

/** The questions of one morning. */
export function questions() {
  const out = [];
  for (const seed of SCARCITY.seeds) for (const ch of SCARCITY.letters) out.push({ seed, q: `${seed} ${ch}` });
  return out;
}

const addDays = (d, n) => new Date(Date.parse(`${d}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10);

/** Merge one morning's answers ({ seed, q, completions } with completions null when unread) into the state. */
export function mergeMorning(state, day, answers) {
  const s = { v: SCARCITY.version, seeds: { ...(state?.seeds || {}) }, names: { ...(state?.names || {}) }, days: [...(state?.days || [])] };
  if (s.days.includes(day)) return { state: s, sparks: [], finds: [], read: 0, repeated: true };
  const sparks = [], finds = [];
  const seenToday = new Map();
  let read = 0;
  for (const a of answers) {
    if (!Array.isArray(a.completions)) continue; // unread is never "offered nothing"
    read += 1;
    for (const c of a.completions) { const t = thingOf(c, a.seed); if (t) { if (!seenToday.has(t)) seenToday.set(t, new Set()); seenToday.get(t).add(a.seed); } }
  }
  const readSeeds = new Set(answers.filter((a) => Array.isArray(a.completions)).map((a) => a.seed));
  const warm = (seed) => (s.seeds[seed] || 0) >= SCARCITY.warmup;
  for (const [name, seeds] of seenToday) {
    const rec = s.names[name];
    if (!rec) {
      const spark = [...seeds].some(warm);
      s.names[name] = { first: day, last: day, n: 1, seeds: [...seeds].sort(), spark };
      if (spark) sparks.push(name);
    } else {
      const was = rec.n;
      s.names[name] = { ...rec, last: day, n: rec.n + 1, seeds: [...new Set([...rec.seeds, ...seeds])].sort() };
      if (rec.spark && !rec.find && was + 1 >= SCARCITY.confirm) { s.names[name].find = day; finds.push(name); }
    }
  }
  for (const seed of readSeeds) s.seeds[seed] = (s.seeds[seed] || 0) + 1;
  if (read) s.days.push(day);
  // Bounded: names unseen for keepDays leave, then the oldest beyond the cap. A find is never dropped.
  const cut = addDays(day, -SCARCITY.keepDays);
  for (const [k, r] of Object.entries(s.names)) if (!r.find && r.last < cut) delete s.names[k];
  const keys = Object.keys(s.names);
  if (keys.length > SCARCITY.maxNames) for (const k of keys.filter((x) => !s.names[x].find).sort((a, b) => (s.names[a].last < s.names[b].last ? -1 : 1)).slice(0, keys.length - SCARCITY.maxNames)) delete s.names[k];
  return { state: s, sparks: sparks.sort(), finds: finds.sort(), read, repeated: false };
}

/** The text whose SHA-256 is printed in the public log the morning it is made: the day's new names, sorted. */
export function sealText(day, state) {
  const names = Object.entries(state.names).filter(([, r]) => r.first === day).map(([k]) => k).sort();
  return [`scarcity|${day}|${SCARCITY.version}`, ...names].join("\n");
}

/** "When did the watch first have it?" */
export function findName(state, words) {
  const w = String(words || "").toLowerCase().trim();
  if (!w) return [];
  return Object.entries(state?.names || {}).filter(([k]) => k.includes(w)).map(([name, r]) => ({ name, first: r.first, last: r.last, mornings: r.n, spark: !!r.spark, find: r.find || null })).sort((a, b) => (a.first < b.first ? -1 : 1));
}
