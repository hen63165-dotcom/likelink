// 🏟️ The open trend test (the owner, 16.12: "do what nobody has done yet"; docs/standard/OPEN-BENCHMARK.md).
//
// Every trend company publishes an accuracy it measured itself. Here anyone (a person, a company, an AI agent)
// picks up to 20 listings from the radar's own sealed sample of the day, commits the SHA-256 of the pick before
// the next morning's reading, reveals it later, and is graded by exactly the rule the radar's sealed duel uses —
// on the same listings, the same days and the same store readings as the radar, the simple ranking and chance.
//
// Pure: no network, no clock, no file. It reads the radar's state only through what the run hands it, and it
// imports the frozen engine's own grading helpers read only (radarPromise.js), never anything it writes.
import { PROMISE, targetAt } from "../growth/radarPromise.js";
import { sha256Sync } from "./sha256.js";

export const BENCH = Object.freeze({
  version: 1,
  k: 20,                 // at most 20 listings a pick, like every contender of the duel
  horizons: [3, 7],      // the duel's horizons
  unreadDays: 3,         // a listing unread on its due day waits up to 3 days, then is left out
  cutoffHour: 5,         // a pick for day d counts only when its commitment exists before d+1 05:00 UTC
  keepDays: 30,          // pools and grades kept for 30 days
  minGraded: 20,         // a leaderboard line shows a share only from 20 graded listings
});

/** The duel's own lines (+10% at 3 days, +25% at 7), read from the frozen engine, never copied. */
export const LINES = Object.freeze(Object.fromEntries(BENCH.horizons.map((h) => [h, PROMISE.chanceLine[h]])));

export const HOUSE = Object.freeze({ leader: "likelink-radar", rank: "simple-ranking", random: "random" });

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const ID = /^\d{6,20}$/;
export const NAME = /^[a-z0-9][a-z0-9-]{1,31}$/;
const HEX = /^[0-9a-f]{64}$/;

const dayNum = (d) => Math.floor(Date.parse(`${d}T00:00:00Z`) / 86_400_000);
const addDays = (d, n) => new Date((dayNum(d) + n) * 86_400_000).toISOString().slice(0, 10);
const hex = (bytes) => Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
export const sha256Hex = (text) => hex(sha256Sync(String(text)));

/** The last moment a commitment for day d counts: the next morning, before the radar reads the store again. */
export function cutoffOf(day) {
  return `${addDays(day, 1)}T${String(BENCH.cutoffHour).padStart(2, "0")}:00:00Z`;
}

/** The day's pool as the radar sealed it: the sample's item numbers and each one's 30-day orders that day. */
export function poolOf(day, sheet, items = {}) {
  if (!DAY.test(String(day || "")) || !Array.isArray(sheet?.pool)) return null;
  const ids = [...new Set(sheet.pool.filter((id) => ID.test(String(id))))].sort();
  const base = {};
  for (const id of ids) {
    const r = (Array.isArray(items[id]) ? items[id] : []).find((x) => Array.isArray(x) && x[0] === day && Number.isFinite(x[1]));
    if (r) base[id] = r[1];
  }
  return { d: day, ids, base, cutoff: cutoffOf(day) };
}

/** The exact text whose SHA-256 a participant commits: two lines, the listings sorted. */
export function entryText({ day, name, ids }) {
  return `obench|${BENCH.version}|${day}|${name}\npick|${[...new Set(ids)].sort().join(",")}`;
}

/** Reads a revealed text back; anything else in the comment is ignored. */
export function parseReveal(raw) {
  const lines = String(raw || "").replace(/\r/g, "").split("\n").map((l) => l.trim());
  const i = lines.findIndex((l) => /^obench\|\d+\|\d{4}-\d{2}-\d{2}\|[a-z0-9-]+$/.test(l));
  if (i < 0 || !/^pick\|\d{6,20}(,\d{6,20})*$/.test(lines[i + 1] || "")) return null;
  const [, v, day, name] = lines[i].split("|");
  const ids = lines[i + 1].slice(5).split(",");
  return { v: Number(v), day, name, ids, text: `${lines[i]}\n${lines[i + 1]}` };
}

/** One commitment as GitHub keeps it: an issue titled "open-bench <day> <name>" whose body says "sha256: <hex>". */
export function parseCommit(issue) {
  const m = /^open-bench (\d{4}-\d{2}-\d{2}) ([a-z0-9][a-z0-9-]{1,31})$/.exec(String(issue?.title || "").trim());
  const h = /sha256:\s*([0-9a-f]{64})\b/i.exec(String(issue?.body || ""));
  if (!m || !h) return null;
  return { day: m[1], name: m[2], sha: h[1].toLowerCase(), at: String(issue.created_at || ""), by: String(issue.user?.login || ""), n: issue.number };
}

/**
 * A commitment with its reveal, judged: VALID, or the one reason it is not.
 * `comments` are the issue's comments; only one written by the issue's own author is read as the reveal.
 */
export function judgeEntry(commit, comments = [], pool) {
  if (!commit) return { state: "BAD_FORMAT" };
  if (Object.values(HOUSE).includes(commit.name)) return { state: "RESERVED_NAME" };
  if (!pool || pool.d !== commit.day) return { state: "NO_POOL" };
  if (!(Date.parse(commit.at) < Date.parse(pool.cutoff))) return { state: "LATE" };
  const own = comments.filter((c) => String(c?.user?.login || "") === commit.by);
  const reveals = own.map((c) => parseReveal(c.body)).filter(Boolean);
  if (!reveals.length) return { state: "NOT_REVEALED" };
  const r = reveals.find((x) => sha256Hex(x.text) === commit.sha);
  if (!r) return { state: "HASH_MISMATCH" };
  if (r.v !== BENCH.version || r.day !== commit.day || r.name !== commit.name) return { state: "BAD_FORMAT" };
  const ids = [...new Set(r.ids)];
  if (ids.length !== r.ids.length || !ids.length || ids.length > BENCH.k) return { state: "BAD_SIZE" };
  const inPool = new Set(pool.ids);
  if (!ids.every((id) => inPool.has(id))) return { state: "NOT_IN_POOL" };
  return { state: "VALID", ids: ids.sort() };
}

/**
 * A pick graded at h days by the duel's rule: grew when its 30-day orders reached +line% and one more order.
 * PENDING until due (and while an unread listing may still be read); unread listings are left out, never zero.
 */
export function gradeIds(ids, pool, items, h, today) {
  const due = addDays(pool.d, h);
  if (due > today) return { state: "PENDING", due };
  const line = LINES[h];
  let hits = 0, of = 0, unread = 0;
  for (const id of ids) {
    const o = pool.base[id];
    const y = targetAt(items[id], due, { rules: PROMISE });
    if (!y || !Number.isFinite(o)) { unread++; continue; }
    of++;
    if (y.v + 1e-9 >= o * (1 + line / 100) && y.v >= o + 1) hits++;
  }
  if (unread && addDays(due, BENCH.unreadDays) > today) return { state: "PENDING", due };
  return { state: "GRADED", due, hits, of, unread };
}

/** The house entrants of a day, straight from the radar's sealed sheet (per horizon, as the duel sealed them). */
export function houseEntries(sheet) {
  const out = [];
  for (const [key, name] of Object.entries(HOUSE)) {
    const byH = {};
    for (const h of BENCH.horizons) {
      const ids = (sheet?.picks?.[h]?.[key] || []).filter((id) => ID.test(String(id)));
      if (ids.length) byH[h] = [...ids].sort();
    }
    if (Object.keys(byH).length) out.push({ name, house: true, byH });
  }
  return out;
}

/**
 * The leaderboard: every entrant's graded listings and hits per horizon, and, against the simple ranking,
 * the mornings won, lost and tied on the same days. A share is printed only from BENCH.minGraded listings.
 */
export function boardOf(days, items, today) {
  const rows = {};
  const perDay = {};
  for (const { pool, entries } of days) {
    for (const e of entries) {
      for (const h of BENCH.horizons) {
        const ids = e.byH ? e.byH[h] : e.ids;
        if (!ids?.length) continue;
        const g = gradeIds(ids, pool, items, h, today);
        const r = (rows[e.name] ||= { name: e.name, house: !!e.house, h: {} });
        const s = (r.h[h] ||= { mornings: 0, graded: 0, hits: 0, pending: 0 });
        if (g.state !== "GRADED") { s.pending++; continue; }
        s.mornings++; s.graded += g.of; s.hits += g.hits;
        ((perDay[`${pool.d}|${h}`] ||= {})[e.name] = g.of ? g.hits / g.of : null);
      }
    }
  }
  for (const r of Object.values(rows)) {
    for (const h of BENCH.horizons) {
      const s = r.h[h];
      if (!s) continue;
      s.share = s.graded >= BENCH.minGraded ? Math.round((1000 * s.hits) / s.graded) / 10 : null;
      if (r.name === HOUSE.rank) continue;
      let won = 0, lost = 0, tied = 0;
      for (const [k, m] of Object.entries(perDay)) {
        if (!k.endsWith(`|${h}`) || m[r.name] == null || m[HOUSE.rank] == null) continue;
        if (m[r.name] > m[HOUSE.rank]) won++; else if (m[r.name] < m[HOUSE.rank]) lost++; else tied++;
      }
      s.vsRanking = { won, lost, tied, p: signTest(won, lost) };
    }
  }
  return Object.values(rows).sort((a, b) => (b.house ? 0 : 1) - (a.house ? 0 : 1) || a.name.localeCompare(b.name));
}

/** Two-sided sign test on mornings won and lost (ties left out). */
export function signTest(won, lost) {
  const n = won + lost;
  if (!n) return null;
  const k = Math.min(won, lost);
  let p = 0, c = 1;
  for (let i = 0; i <= n; i++) { if (i <= k) p += c; c = (c * (n - i)) / (i + 1); }
  return Math.min(1, Math.round((2 * p / 2 ** n) * 1000) / 1000);
}
