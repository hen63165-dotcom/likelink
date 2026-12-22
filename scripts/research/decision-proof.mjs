// ⚖️ The decision proof on real data (research/lib/decisionProof.js, EXP-008). On a runner, read only on the memory:
// node scripts/research/decision-proof.mjs <work dir> [--write]
// It opens the product memory, grades the site's own price advice over every past morning (a look back, labelled as
// one), seals the newest morning's advice when it is not sealed yet (its SHA-256 printed here before any outcome),
// grades the sealed sheets, and prints counts only, never an item number. With --write (main only) the encrypted
// sheets go back to the `product-memory` release as decision-sheets.enc; nothing else is written anywhere.
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { open as openVault, seal as sealVault } from "../../memory/lib/vault.js";
import { decisionLines, decisionStudy, gradeSheets, sealDecisions } from "../../research/lib/decisionProof.js";
import { decisionPage, decisionPublic } from "../../research/lib/decisionPublic.js";
import { loadMemory } from "./winner-study.mjs";

const gh = (args) => execFileSync("gh", args, { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
const FILE = "decision-sheets.enc";
const PUBLIC = "decision-public.json";

export function run({ workDir, repo, env = process.env, log = console.log, exec = gh, write = false }) {
  const secret = env.MEMORY_KEY || env.AUTOPILOT_SECRET || "";
  const { byDay } = loadMemory({ workDir, repo, env, exec });
  for (const l of decisionLines(decisionStudy(byDay), "look back (not sealed) ")) log(l);
  const assets = JSON.parse(exec(["api", `repos/${repo}/releases/tags/product-memory`])).assets.map((a) => a.name);
  let book = {};
  if (assets.includes(FILE)) {
    exec(["release", "download", "product-memory", "--repo", repo, "--pattern", FILE, "--dir", workDir, "--clobber"]);
    book = openVault(readFileSync(join(workDir, FILE)), secret).sheets || {};
  }
  const { book: next, sealed } = sealDecisions(book, byDay);
  if (sealed) log(`decisions sealed ${sealed.d}: sha256 ${sealed.sha} (${sealed.list.length} advice lines)`);
  for (const l of decisionLines(gradeSheets(next, byDay), "sealed ")) log(l);
  log(`decision book: ${Object.keys(next).length} sealed mornings · ${sealed ? "sealed today" : "nothing new to seal"} · ${write ? "kept" : "not kept (a branch or dry run)"}`);
  if (write && sealed) {
    writeFileSync(join(workDir, FILE), sealVault({ version: 1, sheets: next }, secret));
    exec(["release", "upload", "product-memory", join(workDir, FILE), "--repo", repo, "--clobber"]);
    // Read back what was kept (18.12, an outside review): download it again, open it, and compare the morning's sheet.
    const back = join(workDir, "readback");
    mkdirSync(back, { recursive: true });
    exec(["release", "download", "product-memory", "--repo", repo, "--pattern", FILE, "--dir", back, "--clobber"]);
    const kept = openVault(readFileSync(join(back, FILE)), secret).sheets?.[sealed.d];
    const ok = kept?.sha === sealed.sha && Object.keys(openVault(readFileSync(join(back, FILE)), secret).sheets || {}).length === Object.keys(next).length;
    log(`decision read back ${sealed.d}: ${ok ? "OK, the kept sheet matches sha256 " + sealed.sha : "MISMATCH"}`);
    if (!ok) throw new Error("decision sheets read back differ from what was sealed");
  }
  // 📖 The public record (decisionPublic.js): counts and fingerprints only, kept from main on every run.
  const pub = decisionPublic(next, byDay, { now: Date.now() });
  writeFileSync(join(workDir, PUBLIC), JSON.stringify(pub));
  log(`decision public record: ${pub.sealedMornings} sealed mornings · ${pub.finalMornings} final · ${pub.categories.length} categories · ${write ? "kept" : "not kept (a branch or dry run)"}`);
  if (write) exec(["release", "upload", "product-memory", join(workDir, PUBLIC), "--repo", repo, "--clobber"]);
  return { book: next, sealed, pub };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  if (process.argv[2] === "page") {
    // node scripts/research/decision-proof.mjs page <decisions.json> <decisions.html> — the static page, for the deploy.
    writeFileSync(process.argv[4], decisionPage(JSON.parse(readFileSync(process.argv[3], "utf8"))));
    process.exit(0);
  }
  try { run({ workDir: process.argv[2] || "research-out", repo: process.env.GITHUB_REPOSITORY || "hen63165-dotcom/likelink", write: process.argv.includes("--write") }); }
  catch (e) { console.log(`::warning title=Decision proof::not computed (${String(e?.message || e).slice(0, 120)})`); process.exit(1); }
}
