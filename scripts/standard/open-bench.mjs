#!/usr/bin/env node
// 🏟️ The open trend test's daily run (docs/standard/OPEN-BENCHMARK.md, src/lib/standard/openBench.js).
//
//   node scripts/standard/open-bench.mjs <radar state dir> <out dir>
//
// Reads the radar's unpacked state READ ONLY (versus.json: the sealed duel sheets with their pools; items.json:
// the store's daily readings), reads the public commitments (GitHub issues titled "open-bench <day> <name>",
// through GitHub's REST API with GH_TOKEN), and writes two public files to <out dir>:
//   pools.json — the last 7 days' pools: item numbers, each one's 30-day orders that day, the commitment cutoff
//   board.json — the leaderboard: the radar, the simple ranking, chance and every valid participant
// It writes nothing back to the radar's state and prints counts only.
import { mkdirSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { BENCH, LINES, boardOf, houseEntries, judgeEntry, parseCommit, poolOf } from "../../src/lib/standard/openBench.js";

const [stateDir, outDir] = process.argv.slice(2);
if (!stateDir || !outDir) { console.error("usage: open-bench.mjs <state dir> <out dir>"); process.exit(2); }
const readJson = (p, d) => (existsSync(p) ? JSON.parse(readFileSync(p, "utf8")) : d);

const versus = readJson(join(stateDir, "versus.json"), {});
const items = readJson(join(stateDir, "items.json"), {});
const today = new Date().toISOString().slice(0, 10);
const repo = process.env.GITHUB_REPOSITORY || "hen63165-dotcom/likelink";

async function gh(path) {
  const r = await fetch(`https://api.github.com/${path}`, { headers: { accept: "application/vnd.github+json", ...(process.env.GH_TOKEN ? { authorization: `Bearer ${process.env.GH_TOKEN}` } : {}), "user-agent": "likelink-open-bench" } });
  if (!r.ok) throw new Error(`github ${r.status} on ${path.split("?")[0]}`);
  return r.json();
}

async function commitments() {
  const out = [];
  for (let page = 1; page <= 10; page++) {
    const list = await gh(`repos/${repo}/issues?state=all&per_page=100&page=${page}&sort=created&direction=desc`);
    for (const i of list) if (!i.pull_request && /^open-bench /.test(String(i.title || ""))) out.push(i);
    if (list.length < 100) break;
  }
  return out;
}

const days = Object.keys(versus.days || {}).filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d)).sort().slice(-BENCH.keepDays);
const pools = new Map(days.map((d) => [d, poolOf(d, versus.days[d], items)]).filter(([, p]) => p && p.ids.length));

let issues = [];
try { issues = await commitments(); } catch (e) { console.log(`open bench: commitments unread (${e.message}); the house entrants are graded alone`); }

const states = {};
const firstByDayName = new Map();
const owner = new Map();           // one name per GitHub account, and one account per name
const unrevealed = {};             // a commitment never revealed is counted against its name, never hidden
for (const issue of [...issues].sort((a, b) => String(a.created_at).localeCompare(String(b.created_at)))) {
  const c = parseCommit(issue);
  if (!c) { states.BAD_FORMAT = (states.BAD_FORMAT || 0) + 1; continue; }
  if ((owner.has(c.name) && owner.get(c.name) !== c.by) || [...owner].some(([n, by]) => by === c.by && n !== c.name)) { states.NAME_TAKEN = (states.NAME_TAKEN || 0) + 1; continue; }
  owner.set(c.name, c.by);
  const key = `${c.day}|${c.name}`;
  if (firstByDayName.has(key)) { states.DUPLICATE = (states.DUPLICATE || 0) + 1; continue; }
  let comments = [];
  try { comments = issue.comments ? await gh(`repos/${repo}/issues/${issue.number}/comments?per_page=100`) : []; } catch { /* unread → NOT_REVEALED */ }
  let j = judgeEntry(c, comments, pools.get(c.day));
  // A pick may stay hidden until its 7-day grading day; after that, a commitment never revealed counts against its name.
  const revealBy = new Date(Date.parse(`${c.day}T00:00:00Z`) + 7 * 86_400_000).toISOString().slice(0, 10);
  if (j.state === "NOT_REVEALED" && revealBy >= today) j = { state: "AWAITING_REVEAL" };
  states[j.state] = (states[j.state] || 0) + 1;
  if (j.state === "NOT_REVEALED" || j.state === "HASH_MISMATCH") unrevealed[c.name] = (unrevealed[c.name] || 0) + 1;
  firstByDayName.set(key, j.state === "VALID" ? { name: c.name, ids: j.ids, issue: c.n } : null);
}

const byDay = [];
for (const [d, pool] of pools) {
  const entries = houseEntries(versus.days[d]);
  for (const [key, e] of firstByDayName) if (e && key.startsWith(`${d}|`)) entries.push(e);
  byDay.push({ pool, entries });
}
const board = boardOf(byDay, items, today).map((r) => (unrevealed[r.name] ? { ...r, unrevealed: unrevealed[r.name] } : r));
for (const name of Object.keys(unrevealed)) if (!board.some((r) => r.name === name)) board.push({ name, house: false, h: {}, unrevealed: unrevealed[name] });

mkdirSync(outDir, { recursive: true });
const recent = [...pools.values()].slice(-7);
writeFileSync(join(outDir, "pools.json"), JSON.stringify({ v: BENCH.version, at: new Date().toISOString(), rules: { k: BENCH.k, lines: LINES, cutoffHour: BENCH.cutoffHour }, pools: recent }));
writeFileSync(join(outDir, "board.json"), JSON.stringify({ v: BENCH.version, at: new Date().toISOString(), today, days: pools.size, commitments: states, board }));

console.log(`open bench: ${pools.size} sealed pools (${days[0] || "-"} … ${days.at(-1) || "-"}), newest ${recent.at(-1)?.ids.length || 0} listings · commitments ${JSON.stringify(states)}`);
for (const r of board) for (const h of BENCH.horizons) {
  const s = r.h[h];
  if (!s) continue;
  const vs = s.vsRanking ? ` · vs the simple ranking ${s.vsRanking.won}-${s.vsRanking.lost}-${s.vsRanking.tied} (p ${s.vsRanking.p ?? "-"})` : "";
  console.log(`open bench ${r.name} ${h} days: ${s.hits}/${s.graded} over ${s.mornings} mornings${s.share == null ? "" : ` (${s.share}%)`}, pending ${s.pending}${vs}`);
}
