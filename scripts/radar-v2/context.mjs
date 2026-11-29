#!/usr/bin/env node
// 🌦️ V2's morning context (radar-v2/lib/context.js): the coming week's weather in 52 countries' main
// cities (MET Norway, CC BY 4.0) and their public holidays for the next 45 days (Nager.Date; Israel from
// Hebcal), each host's robots.txt read first, a User-Agent that names the site, at most 4 requests at a
// time. Written to v2-context.json in V2's state (encrypted by the pack step). Background only: no pick
// uses it until a candidate that does passes the proof gate. Prints counts only.
//   node scripts/radar-v2/context.mjs <v2-state dir>
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { CITIES, MET, contextDay, hebcalOf, hebcalUrl, holidaysOf, keepContext, metUrl, nagerUrl, weekOf } from "../../radar-v2/lib/context.js";
import { robotsAllows } from "../../src/lib/growth/israelGap.js";

const UA = "LikeLink2-radar-v2/1.0 (+https://likelink2.vercel.app/radar)";

async function getJson(url, fetchImpl) {
  try {
    const r = await fetchImpl(url, { headers: { "user-agent": UA, accept: "application/json" }, signal: AbortSignal.timeout(15_000) });
    if (r.status !== 200) return { status: r.status, body: null };
    return { status: 200, body: await r.json() };
  } catch {
    return { status: 0, body: null };
  }
}
async function door(origin, path, fetchImpl) {
  try {
    const r = await fetchImpl(`${origin}/robots.txt`, { headers: { "user-agent": UA }, redirect: "follow", signal: AbortSignal.timeout(12_000) });
    return robotsAllows(r.status, await r.text(), path);
  } catch {
    return false;
  }
}
async function pool(items, n, fn) {
  const out = [];
  let i = 0;
  await Promise.all(Array.from({ length: n }, async () => { while (i < items.length) { const k = i++; out[k] = await fn(items[k]); } }));
  return out;
}

export async function collectContext(today, { fetchImpl = globalThis.fetch } = {}) {
  const doors = {
    met: await door(MET.host, MET.path, fetchImpl),
    nager: await door("https://date.nager.at", "/api/v3/PublicHolidays/", fetchImpl),
    hebcal: await door("https://www.hebcal.com", "/hebcal", fetchImpl),
  };
  const ids = Object.keys(CITIES);
  const year = Number(today.slice(0, 4));
  const crosses = new Date(Date.parse(`${today}T00:00:00Z`) + 45 * 86_400_000).getUTCFullYear() !== year;
  const weather = {};
  const holidays = {};
  if (doors.met) {
    const res = await pool(ids, 4, async (id) => [id, await getJson(metUrl(CITIES[id]), fetchImpl)]);
    for (const [id, r] of res) weather[id] = r.status === 200 ? weekOf(r.body) : null;
  }
  if (doors.nager) {
    const res = await pool(ids.filter((id) => id !== "il"), 4, async (id) => {
      const a = await getJson(nagerUrl(year, id), fetchImpl);
      const b = crosses ? await getJson(nagerUrl(year + 1, id), fetchImpl) : { status: 200, body: [] };
      return [id, a.status === 200 && b.status === 200 ? [...(a.body || []), ...(b.body || [])] : null];
    });
    for (const [id, list] of res) holidays[id] = list ? holidaysOf(list, today) : null;
  }
  if (doors.hebcal) {
    const a = await getJson(hebcalUrl(year), fetchImpl);
    const b = crosses ? await getJson(hebcalUrl(year + 1), fetchImpl) : { status: 200, body: { items: [] } };
    holidays.il = a.status === 200 && b.status === 200 ? hebcalOf({ items: [...(a.body?.items || []), ...(b.body?.items || [])] }, today) : null;
  }
  return { day: contextDay(today, weather, holidays), doors };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const dir = process.argv[2] || "v2-state";
  const today = new Date().toISOString().slice(0, 10);
  const { day, doors } = await collectContext(today);
  const file = join(dir, "v2-context.json");
  const doc = existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : {};
  writeFileSync(file, JSON.stringify(keepContext(doc, day)));
  console.log(`context ${today}: doors met=${doors.met ? "open" : "closed"} nager=${doors.nager ? "open" : "closed"} hebcal=${doors.hebcal ? "open" : "closed"} · weather ${day.counts.weather}/${day.counts.of} countries · holidays ${day.counts.holidays}/${day.counts.of} countries (background only, no pick uses it)`);
}
