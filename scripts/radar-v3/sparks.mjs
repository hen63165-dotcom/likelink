// ✨ The spark reader on the runner (radar-v3/lib/sparks.js): what YouTube's own search box completes
// after a maker's or an unboxer's opening words, in the US, Korea and Japan, each morning. The public
// suggestion host only (its own robots.txt first, once a run): no key, no account, never the API.
// The memory keeps the things named and the days, never a completion's own text.
import { SEEDS, SPARKS, mergeSeed, seedQueries, seedState, sparksOf } from "../../radar-v3/lib/sparks.js";
import { askBox, boxDoor } from "./world.mjs";

const pause = (ms) => new Promise((r) => setTimeout(r, ms));

/**
 * One morning: every seed not yet read today is read (each first letter in turn), joins its memory, and
 * the day's sparks come back. A seed most of whose questions went unanswered is not merged that morning
 * (a half-read morning would make tomorrow's old things look new).
 */
export async function sparkPass({ mine, today, fetchImpl = globalThis.fetch, log = () => {}, rules = SPARKS, seeds = SEEDS } = {}) {
  const st = (mine.sparks ||= { seeds: {} });
  st.seeds ||= {};
  const polite = fetchImpl === globalThis.fetch ? rules.pauseMs : 0;
  const tally = { seeds: seeds.length, read: 0, already: 0, unread: 0, deferred: 0, asked: 0, answered: 0, things: 0, filling: 0, sparks: 0, door: null };
  let failRun = 0;
  let stopped = false;
  // The seeds start at a place that moves every day, so the ones the question budget leaves for a later pass are
  // never the same seeds two mornings running (each seed's memory keeps its own days).
  const shift = Math.floor(Date.parse(`${today}T00:00:00Z`) / 86_400_000) % Math.max(1, seeds.length);
  const order = Number.isFinite(shift) ? [...seeds.slice(shift), ...seeds.slice(0, shift)] : seeds;
  for (const seed of order) {
    const had = st.seeds[seed.id];
    if (had?.days?.includes(today)) { tally.already++; continue; }
    if (tally.door === null) tally.door = await boxDoor(fetchImpl);
    if (!tally.door || stopped) { tally.unread++; continue; }
    const qs = seedQueries(seed);
    // The pass's question budget: a seed that would cross it waits for the day's later pass (not a failure).
    if (Number.isFinite(rules.maxAsks) && tally.asked + qs.length > rules.maxAsks) { tally.deferred++; continue; }
    const all = [];
    let ok = 0;
    let k = 0;
    await Promise.all(Array.from({ length: Math.min(rules.concurrency, qs.length) }, async () => {
      while (k < qs.length && !stopped) {
        const q = qs[k++];
        tally.asked++;
        const got = await askBox(fetchImpl, q, { hl: seed.hl, gl: seed.gl, video: !seed.web, shop: Boolean(seed.shop) });
        if (got) { ok++; tally.answered++; failRun = 0; all.push(...got); } else if (++failRun >= rules.maxFailures) stopped = true;
        if (polite) await pause(polite);
      }
    }));
    if (ok < Math.ceil(qs.length * 0.8)) { tally.unread++; continue; }
    st.seeds[seed.id] = mergeSeed(seed, had, today, all, { rules });
    tally.read++;
  }
  for (const id of Object.keys(st.seeds)) if (!seeds.some((s) => s.id === id)) delete st.seeds[id];
  // The seeds still unread today (budget or failure), for the day's business result: a later pass reads them.
  st.left = { d: today, n: seeds.filter((s) => !st.seeds[s.id]?.days?.includes(today)).length };
  const sparks = [];
  for (const seed of seeds) {
    const m = st.seeds[seed.id];
    if (!m) continue;
    tally.things += Object.keys(m.seen || {}).length;
    if (seedState(m, { rules }) === "FILLING") tally.filling++;
    if (m.days.includes(today)) sparks.push(...sparksOf(seed, m, today, { rules }));
  }
  tally.sparks = sparks.length;
  log(`sparks from Google's and YouTube's own search boxes (makers' and unboxers' opening words, and every category's first word in Israel and the world; the public suggestion host, no key): the door ${tally.door === null ? "not asked (every seed was read today)" : tally.door ? "open" : "closed by its own rules or unreadable"} · seeds ${tally.seeds}: read now ${tally.read}, read earlier today ${tally.already}, unread ${tally.unread} · left for the day's later pass by the question budget (${rules.maxAsks}) ${tally.deferred} · questions ${tally.asked}, answered ${tally.answered} · things in memory ${tally.things} · seeds still filling their memory (${rules.seedDays} mornings) ${tally.filling} · new today ${tally.sparks}`);
  return { sparks, tally };
}
