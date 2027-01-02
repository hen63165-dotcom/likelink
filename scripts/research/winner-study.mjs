// 🔬 The winner study on real data (research/lib/winnerStudy.js; EXP-004, EXP-005). On a runner, read only:
//   node scripts/research/winner-study.mjs <work dir>
// It downloads the product memory's month files, opens them and prints counts and shares only (never an item
// number). It writes nothing to any release, asks no store and no site, and changes no rule.
import { replay } from "../../research/lib/resilientRise.mjs";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { open as openMemory } from "../../memory/lib/vault.js";
import { studyLines, winnerStudy } from "../../research/lib/winnerStudy.js";
import { shortLines, shortPaceStudy } from "../../research/lib/shortPace.js";

const gh = (args) => execFileSync("gh", args, { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });

export function protocolHash() {
  const text = readFileSync(new URL("../../research/lib/winnerStudy.js", import.meta.url), "utf8").split("export const WS")[0];
  return createHash("sha256").update(text).digest("hex");
}

/** The whole product memory, opened (read only): { byDay, months }. */
export function loadMemory({ workDir, repo, env = process.env, exec = gh }) {
  mkdirSync(workDir, { recursive: true });
  const secret = env.MEMORY_KEY || env.AUTOPILOT_SECRET || "";
  const months = JSON.parse(exec(["api", `repos/${repo}/releases/tags/product-memory`])).assets.map((a) => a.name).filter((n) => /^\d{4}-\d{2}\.enc$/.test(n)).sort();
  const byDay = {};
  for (const name of months) {
    exec(["release", "download", "product-memory", "--repo", repo, "--pattern", name, "--dir", workDir, "--clobber"]);
    for (const [d, day] of Object.entries(openMemory(readFileSync(join(workDir, name)), secret).days || {})) byDay[d] = { o: day.o || {}, p: day.p || {}, ...(day.s ? { s: day.s } : {}), ...(day.h ? { h: day.h } : {}), ...(day.c ? { c: day.c } : {}) };
  }
  return { byDay, months };
}

export function run({ workDir, repo, env = process.env, log = console.log, exec = gh }) {
  const { byDay, months } = loadMemory({ workDir, repo, env, exec });
  const exp = JSON.parse(readFileSync(new URL("../../research/experiments/EXP-005.json", import.meta.url), "utf8"));
  const r = winnerStudy(byDay, { registeredOn: exp.registered });
  log(`winner study: memory months ${months.length} · days ${Object.keys(byDay).length} · protocol sha256 ${protocolHash().slice(0, 16)}…`);
  for (const l of studyLines(r)) log(l);
  const s = shortPaceStudy(byDay, { registeredOn: "2026-12-17" });
  for (const l of shortLines(s)) log(l);
  writeFileSync(join(workDir, "winner-study.json"), JSON.stringify({ at: new Date().toISOString(), protocol: protocolHash(), ...r, exp006: s }, null, 1));
  // Separate exploratory report. Reuse the already-opened snapshot without writing to the book.
  try {
    log("resilient-rise research only: " + JSON.stringify(replay(byDay)));
  } catch {
    log("::warning::resilient-rise unavailable; no result");
  }
  return r;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  try { run({ workDir: process.argv[2] || "research-out", repo: process.env.GITHUB_REPOSITORY || "hen63165-dotcom/likelink" }); }
  catch (e) { console.log(`::warning title=Winner study::not computed (${String(e?.message || e).slice(0, 120)})`); process.exit(1); }
}
