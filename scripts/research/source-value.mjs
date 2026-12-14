// Source value and the external benchmark on real data (research/lib/sourceValue.js; EXP-002, EXP-003).
// On a runner, read only:   node scripts/research/source-value.mjs <work dir>
// It downloads the hunter's sealed race sheets (the decision archive when it exists, else the hunter's own state),
// opens them, and prints counts and shares only. It writes nothing to any release and changes no rule.
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { openAny, stateKeys } from "../catalog/radar-state.mjs";
import { RACE, SIDES } from "../../radar-v3/lib/race.js";
import { SV, externalLead, sourceLines, sourceValue } from "../../research/lib/sourceValue.js";

const gh = (args) => execFileSync("gh", args, { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
export const protocolHash = () => createHash("sha256").update(readFileSync(new URL("../../research/lib/sourceValue.js", import.meta.url), "utf8").split("export const SV")[0]).digest("hex");

export function run({ workDir, repo, env = process.env, log = console.log, exec = gh, today = new Date().toISOString().slice(0, 10) }) {
  mkdirSync(workDir, { recursive: true });
  const get = (name) => { try { exec(["release", "download", "radar-v3", "--repo", repo, "--pattern", name, "--dir", workDir, "--clobber"]); return true; } catch { return false; } };
  const names = JSON.parse(exec(["api", `repos/${repo}/releases/tags/radar-v3`])).assets.map((a) => a.name);
  let sheets, from;
  if (names.includes("decisions.enc") && get("decisions.enc")) { sheets = Object.values(JSON.parse(openAny(readFileSync(join(workDir, "decisions.enc")), stateKeys(env)).files["decisions.json"]).sheets); from = "the decision archive"; }
  else { if (!get("hunter.enc")) throw new Error("hunter_state_unreadable"); sheets = JSON.parse(openAny(readFileSync(join(workDir, "hunter.enc")), stateKeys(env)).files["hunter.json"]).race?.sheets || []; from = "the hunter's own state"; }
  const a = sourceValue(sheets, { h: SV.h, line: RACE.line[SV.h], slack: RACE.slack, today });
  const b = externalLead(sheets, { today, worldHorizons: [...RACE.worldHorizons], worldLine: RACE.worldLine, slack: RACE.slack, sides: [...SIDES] });
  log(`source value: sheets from ${from} · sealed ${sheets.filter((s) => s && s.sha && !s.trial).length} of ${sheets.length} · protocol sha256 ${protocolHash().slice(0, 16)}…`);
  for (const l of sourceLines(a, b)) log(l);
  writeFileSync(join(workDir, "source-value.json"), JSON.stringify({ at: new Date().toISOString(), protocol: protocolHash(), value: a, external: b }));
  return { a, b };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  try { run({ workDir: process.argv[2] || "research-out", repo: process.env.GITHUB_REPOSITORY || "hen63165-dotcom/likelink" }); }
  catch (e) { console.log(`::warning title=Source value::not computed (${String(e?.message || e).slice(0, 120)})`); process.exit(1); }
}
