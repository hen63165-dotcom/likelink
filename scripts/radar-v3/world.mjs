// 🌍 The world's reading on the runner (radar-v3/lib/world.js): Google's and YouTube's public
// suggestions for one name from every country of the world gap, and the shopping box's (the same host,
// `ds=sh`) from the main radar's thirteen, asked by the hunter itself after both radars finished. The suggestion host's own robots.txt is read first, once a run; no key, no account.
// What is kept is counts and country ids, never a completion's text.
import { SUGGEST_HOST, SUGGEST_PATH, parseSuggest, robotsAllows } from "../../src/lib/growth/israelGap.js";
import { ORIGINS, SHOP, WORLD, WORLD_IDS, cleanWorld, worldReading, worldVerdict, worldVerdictBare } from "../../radar-v3/lib/world.js";

const UA = "LikeLink2-radar/1.0 (+https://likelink2.vercel.app/radar)";
const pause = (ms) => new Promise((r) => setTimeout(r, ms));
const keyOf = (name) => String(name || "").toLowerCase().replace(/\s+/g, " ").trim();
const daysBetween = (a, b) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000);

/** The address of one question to the box (the answer always asked for in UTF-8). */
export function boxUrl(q, { hl = "en", gl = "us", video = false, shop = false } = {}) {
  const p = new URLSearchParams({ client: "firefox", ...(video ? { ds: "yt" } : shop ? { ds: "sh" } : {}), hl, gl, ie: "utf-8", oe: "utf-8", q: String(q || "").slice(0, 80) });
  return `${SUGGEST_HOST}${SUGGEST_PATH}?${p}`;
}

/** The suggestion host's door, by its own robots.txt (read once a run). */
export async function boxDoor(fetchImpl) {
  try {
    const r = await fetchImpl(`${SUGGEST_HOST}/robots.txt`, { headers: { "user-agent": UA, accept: "*/*" }, signal: AbortSignal.timeout(12_000) });
    return robotsAllows(r.status, r.status === 200 ? await r.text() : "", SUGGEST_PATH);
  } catch { return false; }
}

/**
 * 📟 The suggestion host's meter (13.12): every question of the run, the usable answers and every failure by
 * its own code, so a morning that reads nothing says which source failed. Codes only, never a question's text.
 */
export const BOX_ASKS = { asked: 0, answered: 0, codes: {}, failRun: 0, retryAfterMs: 0 };
export const BOX_DOWN_AFTER = 8; // unusable answers in a row that open the breaker
/** Notes one answer of the suggestion host: a status (200 with `usable`), or a thrown error. */
export function noteBox({ status = null, usable = false, error = null, retryAfter = null } = {}) {
  BOX_ASKS.asked++;
  if (status === 200 && usable) { BOX_ASKS.answered++; BOX_ASKS.failRun = 0; return; }
  const code = error ? (error.name === "TimeoutError" || error.name === "AbortError" ? "TIMEOUT" : "NETWORK_ERROR") : status === 429 ? "RATE_LIMITED" : status === 200 ? "INVALID_RESPONSE" : status === 403 ? "SOURCE_NOT_PERMITTED" : `HTTP_${Number(status) || "x"}`;
  BOX_ASKS.codes[code] = (BOX_ASKS.codes[code] || 0) + 1;
  BOX_ASKS.failRun++;
  const ra = Number(retryAfter);
  if (Number.isFinite(ra) && ra > 0) BOX_ASKS.retryAfterMs = Math.min(ra * 1000, 10 * 60_000);
}
export const boxDown = () => BOX_ASKS.failRun >= BOX_DOWN_AFTER;
export const boxLine = () => `suggestion host asks so far: asked ${BOX_ASKS.asked} · answered ${BOX_ASKS.answered} · failed ${Object.entries(BOX_ASKS.codes).map(([k, v]) => `${k} ${v}`).join(", ") || "0"}`;

/** One question to the box: the completions, or null when there was no valid answer. */
export async function askBox(fetchImpl, q, o = {}) {
  try {
    const r = await fetchImpl(boxUrl(q, o), { headers: { "user-agent": UA, accept: "*/*", "accept-language": o.hl || "en" }, signal: AbortSignal.timeout(12_000) });
    const got = r.status === 200 ? parseSuggest(await r.text()) : null;
    noteBox({ status: r.status, usable: Array.isArray(got), retryAfter: r.headers?.get?.("retry-after") });
    return got;
  } catch (error) { noteBox({ error }); return null; }
}

/**
 * ⏳ A bounded wait for the suggestion host (exponential backoff with jitter, the host's own Retry-After
 * honoured, a few tries inside one budget): one small question a try. It never works around a refusal: when
 * the host still answers nothing, the caller leaves its readings UNREAD for today.
 */
export async function boxRecover(fetchImpl, { tries = 4, baseMs = 20_000, capMs = 120_000, budgetMs = 4 * 60_000, sleep = pause, random = Math.random, log = () => {} } = {}) {
  const t0 = Date.now();
  let waited = 0;
  for (let i = 0; i < tries; i++) {
    if (await askBox(fetchImpl, "new", { hl: "en", gl: "us" })) { log(`suggestion host: answering${i ? ` again after ${Math.round(waited / 1000)} s (${i} wait${i > 1 ? "s" : ""})` : ""}`); return { ok: true, tries: i + 1, waited }; }
    const wait = Math.round(Math.min(capMs, Math.max(BOX_ASKS.retryAfterMs, baseMs * 2 ** i)) * (0.75 + random() * 0.5));
    if (i === tries - 1 || Date.now() - t0 + wait > budgetMs) break;
    await sleep(wait);
    waited += wait;
  }
  log(`suggestion host: no usable answer after ${Math.round(waited / 1000)} s of waiting (${Object.entries(BOX_ASKS.codes).map(([k, v]) => `${k} ${v}`).join(", ") || "no code"}): its readings stay UNREAD today`);
  return { ok: false, tries, waited };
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
  const run = { names: 0, asked: 0, answered: 0, spent: 0, failRun: 0, stopped: false, door: null, why: {}, shop: { asked: 0, answered: 0, names: 0, alone: 0 } };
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
    // 🛒 The shopping box, from the main radar's own thirteen countries. An answer it did not give is
    // not a failure of the world's reading (it can only hold a name back).
    const shopJobs = SHOP.ids.map((id) => async () => {
      if (run.stopped) return;
      run.shop.asked++;
      const got = await askBox(fetchImpl, key, { hl: "en", gl: id, shop: true });
      if (got) run.shop.answered++;
      answers.push({ id, sh: true, suggestions: got });
      if (polite) await pause(polite);
    });
    await pool([...jobs, ...shopJobs], rules.concurrency);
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
    if (st[key].shop?.answered) { run.shop.names++; if (st[key].why && !worldVerdictBare(st[key])) run.shop.alone++; }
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
    if (run.shop.asked) log(`the shopping box (Google's own shopping search, the same public host, ${SHOP.ids.length} countries; it can only hold a name back): questions ${run.shop.asked}, answered ${run.shop.answered} · names it was read for ${run.shop.names} · names it alone held back today (the search box and YouTube read them before the world) ${run.shop.alone}`);
  };
  return { read, why, report, run };
}
