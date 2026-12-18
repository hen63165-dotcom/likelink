// 🔒 The sealed forward test of H-SHORT on real data (research/lib/edgeSeal.js, EXP-007). On a runner, read only on
// the memory: node scripts/research/edge-seal.mjs <work dir> [--write]
// It opens the product memory, seals the newest morning's three lists when that morning is not sealed yet (its
// SHA-256 printed here, in the public log, before any outcome exists), grades every sealed morning whose day + 7
// the memory holds, and prints counts only, never an item number. With --write (main only) the encrypted sheets go
// back to the `product-memory` release as edge-sheets.enc; nothing else is written anywhere.
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { open as openVault, seal as sealVault } from "../../memory/lib/vault.js";
import { edgeLines, edgeVerdict, gradeBook, sealNewest, sheetOf } from "../../research/lib/edgeSeal.js";
import { verifyEdgeBook, requireCheckpoints } from "./verify-edge-book.mjs";
import { loadMemory } from "./winner-study.mjs";

const gh = (args) => execFileSync("gh", args, { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
const FILE = "edge-sheets.enc";

export function run({ workDir, repo, env = process.env, log = console.log, exec = gh, write = false }) {
  const secret = env.MEMORY_KEY || env.AUTOPILOT_SECRET || "";
  const { byDay } = loadMemory({ workDir, repo, env, exec });
  const assets = JSON.parse(exec(["api", `repos/${repo}/releases/tags/product-memory`])).assets.map((a) => a.name);
  let book = {};
  if (assets.includes(FILE)) {
    exec(["release", "download", "product-memory", "--repo", repo, "--pattern", FILE, "--dir", workDir, "--clobber"]);
    book = openVault(readFileSync(join(workDir, FILE)), secret).sheets;
    verifyEdgeBook(book);
  }
  if (write) requireCheckpoints(book);
  const { book: next, sealed } = sealNewest(book, byDay);
  if (Object.keys(next).length) verifyEdgeBook(next);
  for (const l of edgeLines(edgeVerdict(gradeBook(next, byDay)), sealed)) log(l);
  // A look back, never the test: the same lists made for every past morning from its own readings, graded the same way.
  const past = {};
  for (const d of Object.keys(byDay).sort()) { const sh = sheetOf(byDay, d); if (sh) past[d] = sh; }
  for (const l of edgeLines(edgeVerdict(gradeBook(past, byDay)))) log(`look back (not sealed) ${l.trim()}`);
  log(`edge book: ${Object.keys(next).length} sealed mornings · ${sealed ? "sealed today" : "nothing new to seal"} · ${write ? "kept" : "not kept (a branch or dry run)"}`);
  if (write && sealed) {
    writeFileSync(join(workDir, FILE), sealVault({ version: 1, sheets: next }, secret));
    exec(["release", "upload", "product-memory", join(workDir, FILE), "--repo", repo, "--clobber"]);
    // Read back what was kept (18.12, an outside review): download it again, open it, and compare the morning's sheet.
    const back = join(workDir, "readback");
    mkdirSync(back, { recursive: true });
    exec(["release", "download", "product-memory", "--repo", repo, "--pattern", FILE, "--dir", back, "--clobber"]);
    const readBack = openVault(readFileSync(join(back, FILE)), secret).sheets;
    const ok = verifyEdgeBook(readBack, next);
    log(`edge read back ${sealed.d}: ${ok ? "OK, the kept sheet matches sha256 " + sealed.sha : "MISMATCH"}`);
    if (!ok) throw new Error("edge sheets read back differ from what was sealed");
  }
  return { book: next, sealed };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  try { run({ workDir: process.argv[2] || "research-out", repo: process.env.GITHUB_REPOSITORY || "hen63165-dotcom/likelink", write: process.argv.includes("--write") }); }
  catch (e) { console.log(`::warning title=Edge seal::not computed (${String(e?.message || e).slice(0, 120)})`); process.exit(1); }
}
