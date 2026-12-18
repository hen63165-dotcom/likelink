// 🧪 EXP-009, the GENESIS challenge (research/lib/genesisChallenge.mjs). Opens the product memory read only through the
// existing loader (winner-study.mjs loadMemory: the release's monthly files, the vault key), runs the walk-forward
// look back and prints counts only, never an item number. With --write (main only) the newest morning's sheet is kept
// encrypted on the product-memory release beside EXP-007's, read back and compared; a branch or dry run keeps nothing.
//   node scripts/research/genesis-challenge.mjs <work dir> [--write]
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { createHash } from "node:crypto";
import { open as openVault, seal as sealVault } from "../../memory/lib/vault.js";
import { loadMemory } from "./winner-study.mjs";
import { challenge, evidenceDrill, forwardSheet, GC } from "../../research/lib/genesisChallenge.mjs";
import { evaluationLead } from "../../research/lib/genesisEvaluationLead.mjs";
import { rowsFromMemory } from "../../research/lib/genesisMemory.mjs";

const gh = (args) => execFileSync("gh", args, { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
const FILE = "genesis-sheets.enc";
const pct = (x) => (x == null ? "—" : `${(100 * x).toFixed(1)}%`);
const num = (x, k = 3) => (x == null ? "—" : Number(x).toPrecision(k));

export function protocolHash() {
  const src = readFileSync(new URL("../../research/lib/genesisChallenge.mjs", import.meta.url), "utf8");
  return createHash("sha256").update(src.slice(0, src.indexOf("import {"))).digest("hex");
}

export function reportLines(r) {
  const L = [];
  L.push(`genesis challenge ${r.version}: ${r.mornings} mornings · development ${r.development.from}…${r.development.to} (${r.development.n}) · evaluation ${r.evaluation.from}…${r.evaluation.to} (${r.evaluation.n}) · store calls ${r.storeCalls}`);
  for (const [s, v] of Object.entries(r.pooled)) {
    const e = v.evaluation, d = v.development;
    L.push(`  ${s.padEnd(10)} evaluation: precision ${pct(e.precision)} (${e.hits}/${e.graded}) · coverage ${pct(e.coverage)} · missing ${pct(e.missing)} · worst case ${pct(e.worstCase)} · mornings ${e.mornings} | development: ${pct(d.precision)} (${d.hits}/${d.graded})`);
  }
  for (const [s, d] of Object.entries(r.duels)) L.push(`  duel ${s} vs ${d.other}: won ${d.won} lost ${d.lost} tied ${d.tied} unread ${d.unread} · sign p ${num(d.p)} · Fisher p ${num(d.fisher)} · ${pct(d.precision)} vs ${pct(d.otherPrecision)} → ${d.verdict}`);
  const f = r.failureLearning;
  L.push(`  failure memory (veto vs adaptive): won ${f.won} lost ${f.lost} tied ${f.tied} unread ${f.unread} · ${f.verdict} · veto fired on ${r.vetoFired} evaluation mornings · learning chose ${JSON.stringify(r.adaptiveSelected)}`);
  L.push(`  stability (mean Jaccard of consecutive lists): ${Object.entries(r.stability).map(([s, v]) => `${s} ${num(v, 2)}`).join(" · ")}`);
  const l = r.lead;
  L.push(`  lead (genesis vs radar on hit listings): ${l.hitListings} hit listings · both listed ${l.both} (genesis first ${l.genesisEarlier}, radar first ${l.radarEarlier}, same day ${l.same}, median days genesis ahead ${l.medianDaysGenesisAhead ?? "—"}) · only genesis ${l.onlyGenesis} · only radar ${l.onlyRadar}`);
  const c = r.commercial;
  L.push(`  commercial (genesis-eligible pool, evaluation): demand up + price down ${pct(c.priceDownShare)} (${c.groups.DEMAND_UP_PRICE_DOWN?.hits ?? 0}/${c.groups.DEMAND_UP_PRICE_DOWN?.graded ?? 0}) vs demand up + price not down ${pct(c.priceNotDownShare)} (${c.groups.DEMAND_UP_PRICE_NOT_DOWN?.hits ?? 0}/${c.groups.DEMAND_UP_PRICE_NOT_DOWN?.graded ?? 0}) · Fisher p ${num(c.fisher)}`);
  const h = r.hunter;
  L.push(`  hunter (description only, not testable on history): exploration read on time ${h.explorationRead}/${h.exploration} · exploitation ${h.exploitationRead}/${h.exploitation}`);
  return L;
}

export function run({ workDir, repo, env = process.env, log = console.log, exec = gh, write = false }) {
  const { byDay, months } = loadMemory({ workDir, repo, env, exec });
  log(`genesis challenge: memory months ${months.length} · days ${Object.keys(byDay).length} · protocol sha256 ${protocolHash().slice(0, 16)}…`);
  const t0 = Date.now();
  const r = challenge(byDay);
  for (const l of reportLines(r)) log(l);
  const evaluationLeadDiagnostic = r.evaluation.n ? evaluationLead(r.evals, { from: r.evaluation.from, to: r.evaluation.to }) : null;
  log(`  evaluation-only lead diagnostic: ${JSON.stringify(evaluationLeadDiagnostic)}`);
  const rows = rowsFromMemory(byDay);
  const drills = r.evals.slice(Math.floor(r.evals.length / 2)).map((e) => evidenceDrill(rows, e.d));
  log(`  evidence: ${drills.length} evaluation mornings sealed · graded ${drills.filter((x) => x.graded).length} · tampered copies refused ${drills.reduce((s, x) => s + x.refused, 0)}/${drills.reduce((s, x) => s + x.tampered, 0)}`);
  log(`  compute ${((Date.now() - t0) / 1000).toFixed(0)} s · store calls 0`);
  const { evals, ...summary } = r;
  writeFileSync(join(workDir, "genesis-challenge.json"), JSON.stringify({ at: new Date().toISOString(), protocol: protocolHash(), ...summary, evaluationLeadDiagnostic, mornings: evals.map((e) => ({ d: e.d, pool: e.pool, winners: e.winners, grades: Object.fromEntries(Object.entries(e.grades).map(([k, g]) => [k, g && { picks: g.picks, graded: g.graded, hits: g.hits }])) })) }, null, 1));
  // The forward test: the newest memory morning's sheet, fingerprinted in this log before any outcome.
  const newest = Object.keys(byDay).sort().at(-1);
  const sheet = forwardSheet(byDay, rows, newest);
  if (!sheet) { log("genesis sealed: no sheet (the newest morning has no pool)"); return r; }
  log(`genesis sealed ${sheet.d}: sha256 ${sheet.sha} (${GC.version}; five lists of up to ${GC.top})`);
  const assets = JSON.parse(exec(["api", `repos/${repo}/releases/tags/product-memory`])).assets.map((a) => a.name);
  let book = {};
  if (assets.includes(FILE)) {
    exec(["release", "download", "product-memory", "--repo", repo, "--pattern", FILE, "--dir", workDir, "--clobber"]);
    book = openVault(readFileSync(join(workDir, FILE)), env.MEMORY_KEY || env.AUTOPILOT_SECRET || "").sheets || {};
  }
  const sealed = !book[sheet.d];
  log(`genesis book: ${Object.keys(book).length} sealed mornings · ${sealed ? "new today" : "already sealed"} · ${write ? "kept" : "not kept (a branch or dry run)"}`);
  if (write && sealed) {
    const next = { ...book, [sheet.d]: { d: sheet.d, text: sheet.text, sha: sheet.sha } };
    const secret = env.MEMORY_KEY || env.AUTOPILOT_SECRET || "";
    writeFileSync(join(workDir, FILE), sealVault({ version: 1, sheets: next }, secret));
    exec(["release", "upload", "product-memory", join(workDir, FILE), "--repo", repo, "--clobber"]);
    const back = join(workDir, "genesis-readback");
    mkdirSync(back, { recursive: true });
    exec(["release", "download", "product-memory", "--repo", repo, "--pattern", FILE, "--dir", back, "--clobber"]);
    const kept = openVault(readFileSync(join(back, FILE)), secret).sheets || {};
    const ok = kept[sheet.d]?.sha === sheet.sha && createHash("sha256").update(kept[sheet.d]?.text || "").digest("hex") === sheet.sha && Object.keys(kept).length === Object.keys(next).length;
    log(`genesis read back ${sheet.d}: ${ok ? "OK" : "MISMATCH"}`);
    if (!ok) throw new Error("genesis sheets read back differ from what was sealed");
  }
  return r;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  try { mkdirSync(process.argv[2] || "research-out", { recursive: true }); run({ workDir: process.argv[2] || "research-out", repo: process.env.GITHUB_REPOSITORY || "hen63165-dotcom/likelink", write: process.argv.includes("--write") }); }
  catch (e) { console.log(`::warning title=Genesis challenge::not computed (${String(e?.message || e).slice(0, 160)})`); process.exit(1); }
}
