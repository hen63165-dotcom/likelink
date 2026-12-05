// 🌍 The world's reading on the runner (radar-v3/lib/world.js): Google's and YouTube's public
// suggestions for one name from every country of the world gap, asked by the hunter itself after both
// radars finished. The suggestion host's own robots.txt is read first, once a run; no key, no account.
// What is kept is counts and country ids, never a completion's text.
import { SUGGEST_HOST, SUGGEST_PATH, parseSuggest, robotsAllows } from "../../src/lib/growth/israelGap.js";
import { ORIGINS, WORLD, WORLD_IDS, cleanWorld, worldReading, worldVerdict } from "../../radar-v3/lib/world.js";

const UA = "LikeLink2-radar/1.0 (+https://likelink2.vercel.app/radar)";
const pause = (ms) => new Promise((r) => setTimeout(r, ms));
const keyOf = (name) => String(name || "").toLowerCase().replace(/\s+/g, " ").trim();
const daysBetween = (a, b) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000);

/** The address of one question to the box (the answer always asked for in UTF-8). */
export function boxUrl(q, { hl = "en", gl = "us", video = false } = {}) {
  const p = new URLSearchParams({ client: "firefox", ...(video ? { ds: "yt" } : {}), hl, gl, ie: "utf-8", oe: "utf-8", q: String(q || "").slice(0, 80) });
  return `${SUGGEST_HOST}${SUGGEST_PATH}?${p}`;
}

/** The suggestion host's door, by its own robots.txt (read once a run). */
export async function boxDoor(fetchImpl) {
  try {
    const r = await fetchImpl(`${SUGGEST_HOST}/robots.txt`, { headers: { "user-agent": UA, accept: "*/*" }, signal: AbortSignal.timeout(12_000) });
    return robotsAllows(r.status, r.status === 200 ? await r.text() : "", SUGGEST_PATH);
  } catch { return false; }
}

/** One question to the box: the completions, or null when there was no valid answer. */
export async function askBox(fetchImpl, q, o = {}) {
  try {
    const r = await fetchImpl(boxUrl(q, o), { headers: { "user-agent": UA, accept: "*/*", "accept-language": o.hl || "en" }, signal: AbortSignal.timeout(12_000) });
    return r.status === 200 ? parseSuggest(await r.text()) : null;
  } catch { return null; }
}

async function pool(jobs, n) {
  let k = 0;
  await Promise.all(Array.from({ length: Math.min(n, jobs.length) }, async () => { while (k < jobs.length) await jobs[k++](); }));
}

/**
 * The run's reader of the world. `read(name, { country, own })` → the kept reading (today's own, read
 * once a name a day), or null when it could not be made today (the door closed, the run's count or
 * clock used up, too few countries answered). `country`/`own`: a story's door country and its own name
 * in its own language.
 */
export function worldReader({ mine, today, fetchImpl = globalThis.fetch, log = () => {}, rules = WORLD } = {}) {
  const st = (mine.world ||= {});
  for (const [k, v] of Object.entries(st)) if (!v?.d || daysBetween(v.d, today) > rules.keepDays) delete st[k];
  const polite = fetchImpl === globalThis.fetch ? rules.pauseMs : 0; // a test's stand-in needs no pause
  const run = { names: 0, asked: 0, answered: 0, spent: 0, failRun: 0, stopped: false, door: null, why: {} };
  const read = async (name, { country = null, own = null } = {}) => {
    const key = keyOf(name);
    if (!key) return null;
    if (st[key]?.d === today) return st[key];
    if (run.door === null) run.door = await boxDoor(fetchImpl);
    if (!run.door || run.stopped || run.names >= rules.perRun || run.spent > rules.budgetMs) return null;
    run.names++;
    const t0 = Date.now();
    const answers = [];
    const jobs = WORLD_IDS.flatMap((id) => [false, true].map((video) => async () => {
      if (run.stopped) { answers.push({ id, yt: video, suggestions: null }); return; }
      run.asked++;
      const got = await askBox(fetchImpl, key, { hl: "en", gl: id, video });
      if (got) { run.answered++; run.failRun = 0; } else if (++run.failRun >= rules.maxFailures) run.stopped = true;
      answers.push({ id, yt: video, suggestions: got });
      if (polite) await pause(polite);
    }));
    await pool(jobs, rules.concurrency);
    // The place it was born, by its own name in its own language.
    let origin = null;
    const o = ORIGINS[String(country || "").toUpperCase()];
    if (o && own && !run.stopped) {
      const phrase = String(own).slice(0, 60);
      origin = { id: o.id, phrase, suggestions: await askBox(fetchImpl, phrase, { hl: o.hl, gl: o.id }), yt: await askBox(fetchImpl, phrase, { hl: o.hl, gl: o.id, video: true }) };
      run.asked += 2;
    }
    run.spent += Date.now() - t0;
    const w = worldReading({ phrase: key, answers, origin, d: today });
    if (w.state === "UNMEASURED") return null;
    st[key] = cleanWorld(w);
    return st[key];
  };
  /** Why a name is not before the world today (counted for the log), or null when it is. */
  const why = async (name, o = {}) => {
    const w = await read(name, o);
    const v = worldVerdict(w);
    run.why[v || "BEFORE_THE_WORLD"] = (run.why[v || "BEFORE_THE_WORLD"] || 0) + 1;
    return { why: v, world: w };
  };
  const report = () => {
    if (!run.names && run.door === null) return;
    log(`the world, read for the names about to be written (gate 5: ${WORLD_IDS.length} countries, Google's search box and YouTube's): the door ${run.door ? "open" : "closed by its own rules or unreadable"} · names read ${run.names} · questions ${run.asked}, answered ${run.answered}${run.stopped ? " · stopped after too many unusable answers in a row" : ""} · ${Object.entries(run.why).map(([k, n]) => `${k} ${n}`).join(" · ") || "-"}`);
  };
  return { read, why, report, run };
}
