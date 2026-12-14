// 🎯 Missed winners on real data (research/lib/missedWinners.js). On a runner, read only:
//   node scripts/research/missed-winners.mjs <work dir>
// It downloads the product memory (the `product-memory` release) and the hunter's race sheets (the decision
// archive `decisions.enc` when it exists, else the hunter's own state) into a work folder, opens them, and prints
// counts and shares only. It writes nothing to any release, asks no store and no site, and changes no rule.
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { open as openMemory } from "../../memory/lib/vault.js";
import { openAny, stateKeys } from "../catalog/radar-state.mjs";
import { RACE } from "../../radar-v3/lib/race.js";
import { MW, missedLines, missedWinners } from "../../research/lib/missedWinners.js";

const gh = (args) => execFileSync("gh", args, { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
const sha = (b) => createHash("sha256").update(b).digest("hex");

export function protocolHash() {
  return sha(readFileSync(new URL("../../research/lib/missedWinners.js", import.meta.url), "utf8").split("export const MW")[0]);
}

export function run({ workDir, repo, env = process.env, log = console.log, exec = gh, today = new Date().toISOString().slice(0, 10) }) {
  mkdirSync(workDir, { recursive: true });
  const fetchAll = (tag, pattern) => { try { exec(["release", "download", tag, "--repo", repo, "--pattern", pattern, "--dir", workDir, "--clobber"]); return true; } catch { return false; } };
  const assets = (tag) => JSON.parse(exec(["api", `repos/${repo}/releases/tags/${tag}`])).assets.map((a) => a.name);
  // The memory: every month file.
  const secret = env.MEMORY_KEY || env.AUTOPILOT_SECRET || "";
  const months = assets("product-memory").filter((n) => /^\d{4}-\d{2}\.enc$/.test(n)).sort();
  const byDay = {};
  for (const name of months) { if (!fetchAll("product-memory", name)) throw new Error(`memory_month_unreadable:${name}`); for (const [d, day] of Object.entries(openMemory(readFileSync(join(workDir, name)), secret).days || {})) byDay[d] = day.o || {}; }
  // The sheets: the permanent archive when it is there, else the hunter's own state.
  const v3 = assets("radar-v3");
  let sheets, from;
  if (v3.includes("decisions.enc") && fetchAll("radar-v3", "decisions.enc")) { sheets = Object.values(JSON.parse(openAny(readFileSync(join(workDir, "decisions.enc")), stateKeys(env)).files["decisions.json"]).sheets); from = "the decision archive"; }
  else { if (!fetchAll("radar-v3", "hunter.enc")) throw new Error("hunter_state_unreadable"); sheets = JSON.parse(openAny(readFileSync(join(workDir, "hunter.enc")), stateKeys(env)).files["hunter.json"]).race?.sheets || []; from = "the hunter's own state (the archive is not written yet)"; }
  // Sealed sheets only (a sheet with its own fingerprint), in day order.
  const sealed = sheets.filter((s) => s && s.sha && !s.trial).sort((a, b) => (a.d < b.d ? -1 : 1));
  const r = missedWinners(sealed, (d) => byDay[d] || null, { h: MW.h, line: RACE.line[MW.h], minOrders: RACE.minOrders, slack: RACE.slack, today });
  log(`missed winners: sheets from ${from} · sealed sheets ${sealed.length} of ${sheets.length} · memory days ${Object.keys(byDay).length} · protocol sha256 ${protocolHash().slice(0, 16)}…`);
  for (const l of missedLines(r)) log(l);
  writeFileSync(join(workDir, "missed-winners.json"), JSON.stringify({ at: new Date().toISOString(), protocol: protocolHash(), total: r.total, sides: r.sides, mornings: r.mornings.map(({ d, state, population, onTime, winners, missed }) => ({ d, state, population, onTime, winners, missed })) }, null, 1));
  return r;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  try { run({ workDir: process.argv[2] || "research-out", repo: process.env.GITHUB_REPOSITORY || "hen63165-dotcom/likelink" }); }
  catch (e) { console.log(`::warning title=Missed winners::not computed (${String(e?.message || e).slice(0, 120)})`); process.exit(1); }
}
