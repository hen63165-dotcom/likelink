#!/usr/bin/env node
// The scarcity watch's morning: node scripts/scarcity/watch.mjs <state.json> [find <words>]
// Reads the public suggestion host (after its robots.txt), merges the morning, writes the state back, and prints
// counts and the SHA-256 of the day's new names. `find` answers "when did the watch first have it?".
import { createHash } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { SCARCITY, findName, mergeMorning, questions, sealText } from "../../scarcity/lib/scarcity.js";

const [file, cmd, ...rest] = process.argv.slice(2);
if (!file) { console.error("usage: watch.mjs <state.json> [find <words>]"); process.exit(2); }
const state = existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : null;

if (cmd === "find") {
  const hits = findName(state, rest.join(" "));
  console.log(`scarcity find "${rest.join(" ")}": ${hits.length}`);
  for (const h of hits.slice(0, 20)) console.log(`  first ${h.first} · last ${h.last} · mornings ${h.mornings}${h.spark ? " · spark" : ""}${h.find ? ` · find ${h.find}` : ""}`);
  process.exit(0);
}

const HOST = "https://suggestqueries.google.com";
const UA = "likelink-scarcity-watch/1 (+https://likelink.ai)";
const get = async (url) => { const c = new AbortController(); const t = setTimeout(() => c.abort(), 12000); try { return await fetch(url, { headers: { "user-agent": UA }, signal: c.signal }); } finally { clearTimeout(t); } };

// robots.txt first: a rule that closes the path is respected; a missing file (404) is no rule; anything else stops.
const robots = await get(`${HOST}/robots.txt`).catch(() => null);
if (!robots) { console.log("scarcity: the host's robots.txt could not be read; nothing asked"); process.exit(0); }
if (robots.status !== 404) {
  const body = robots.ok ? await robots.text() : null;
  const closed = body === null || /^\s*disallow:\s*\/(complete)?\s*$/im.test(body.split(/user-agent:\s*\*/i)[1] || "");
  if (closed) { console.log(`scarcity: robots.txt answers ${robots.status} and closes the path or is unreadable; nothing asked`); process.exit(0); }
}

const day = new Date().toISOString().slice(0, 10);
const answers = [];
let failed = 0;
for (const { seed, q } of questions()) {
  let completions = null;
  try {
    const r = await get(`${HOST}/complete/search?client=firefox&hl=${SCARCITY.market.hl}&gl=${SCARCITY.market.gl}&q=${encodeURIComponent(q)}`);
    if (r.ok) { const j = JSON.parse(await r.text()); if (Array.isArray(j?.[1])) completions = j[1].map(String); }
  } catch { /* unread */ }
  if (completions === null) failed += 1;
  answers.push({ seed, q, completions });
  await new Promise((r) => setTimeout(r, 250));
  if (failed >= 15 && failed === answers.length) break; // the host answers nothing: stop asking
}
const out = mergeMorning(state, day, answers);
if (out.repeated) { console.log(`scarcity ${day}: already read today; nothing changed`); process.exit(0); }
writeFileSync(file, JSON.stringify(out.state));
const seal = createHash("sha256").update(sealText(day, out.state)).digest("hex");
console.log(`scarcity ${day}: asked ${answers.length}, read ${out.read}, unread ${failed} · names in memory ${Object.keys(out.state.names).length} · new today ${Object.values(out.state.names).filter((r) => r.first === day).length} · sparks ${out.sparks.length} · finds ${out.finds.length} · mornings ${out.state.days.length}`);
console.log(`scarcity sealed ${day}: sha256 ${seal}`);
