import { attach013, report013 } from "../../research/lib/exp013.mjs";
// 🧪 EXP-009, the GENESIS challenge (research/lib/genesisChallenge.mjs). Opens the product memory read only through the
// existing loader (winner-study.mjs loadMemory: the release's monthly files, the vault key), runs the walk-forward
// look back and prints counts only, never an item number. With --write (main only) the newest morning's sheet is kept
// encrypted on the product-memory release beside EXP-007's, read back and compared; a branch or dry run keeps nothing.
//   node scripts/research/genesis-challenge.mjs <work dir> [--write]
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { isDeepStrictEqual } from "node:util";
import { fileURLToPath } from "node:url";
import { createHash } from "node:crypto";
import { open as openVault, seal as sealVault } from "../../memory/lib/vault.js";
import { loadMemory } from "./winner-study.mjs";
import { challenge, evidenceDrill, forwardLists, GC } from "../../research/lib/genesisChallenge.mjs";
import { sealForwardEvidence } from "../../research/lib/genesisForwardEvidence.mjs";
import { forwardVerdict, verifyEntry } from "../../research/lib/genesisForwardGrade.mjs";
import { sensitivity } from "../../research/lib/genesisSensitivity.mjs";
import { genesisNext, nextLines, nextForward, repeatDiagnosis } from "../../research/lib/genesisNext.mjs";
import { autopsy, autopsyLines } from "../../research/lib/genesisAutopsy.mjs";
import { embryo, embryoLines } from "../../research/lib/genesisEmbryo.mjs";
import { monthLab, monthLines } from "../../research/lib/monthLab.mjs";
import { monthForward, monthForwardLines } from "../../research/lib/monthForward.mjs";
import { memoryLab, satLines } from "../../research/lib/satisfactionLab.mjs";
import { OTS_CALENDARS, otsProof, toBase64, hexBytes } from "../../src/lib/growth/radarSeal.js";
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

export function nextProtocolHash() {
  const src = readFileSync(new URL("../../research/lib/genesisNext.mjs", import.meta.url), "utf8");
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

export async function run({ workDir, repo, env = process.env, log = console.log, exec = gh, write = false, fetchImpl = globalThis.fetch }) {
  if (env.GENESIS_COVERAGE_REPLAY === "1" && write) throw new Error("coverage replay requires read-only mode");
  const { byDay, months } = loadMemory({ workDir, repo, env, exec });
  log(`genesis challenge: memory months ${months.length} · days ${Object.keys(byDay).length} · protocol sha256 ${protocolHash().slice(0, 16)}…`);
  if (!write && env.GENESIS_COVERAGE_REPLAY === "1") {
    const { replayMeasurementCoverage, replayAdaptiveCoverage, replayDualMemoryCoverage, replayChampionGuard, replayFastGuard, coverageRiskDiagnostics } = await import("../../research/lib/genesisReplay.mjs");
    const adaptiveMode = env.GENESIS_ADAPTIVE_REPLAY === "1";
    const coverage = await replayMeasurementCoverage(byDay,{includeInformation:adaptiveMode});
    const totals = coverage.records.reduce((a,r)=>({baseline:a.baseline+r.baseline,challenger:a.challenger+r.challenger,slots:a.slots+r.slots}),{baseline:0,challenger:0,slots:0});
    log("GENESIS COVERAGE REPLAY " + JSON.stringify({metric:coverage.metric,mornings:coverage.records.length,...totals,callsMade:0,superiorityProven:false}));
    if(adaptiveMode){
      const adaptive=replayAdaptiveCoverage(coverage.records);
      const {decisions,...summary}=adaptive;
      log("GENESIS ADAPTIVE COVERAGE REPLAY "+JSON.stringify({...summary,information:coverage.records.reduce((n,r)=>n+r.information,0),windows:decisions.length}));
      const dual=replayDualMemoryCoverage(coverage.records);
      const {decisions:dualDecisions,...dualSummary}=dual;
      log("GENESIS DUAL MEMORY COVERAGE REPLAY "+JSON.stringify({...dualSummary,windows:dualDecisions.length}));
      const guard=replayChampionGuard(coverage.records);
      const {decisions:guardDecisions,...guardSummary}=guard;
      log("GENESIS CHAMPION GUARD REPLAY "+JSON.stringify({...guardSummary,windows:guardDecisions.length}));
      const fast=replayFastGuard(coverage.records);
      const {decisions:fastDecisions,...fastSummary}=fast;
      log("GENESIS FAST GUARD REPLAY "+JSON.stringify({...fastSummary,windows:fastDecisions.length}));
      const risk=coverageRiskDiagnostics(coverage.records);
      log("GENESIS PAIRED COVERAGE RISK "+JSON.stringify(risk));
      log("GENESIS PAIRED SLOT REPLAY " + JSON.stringify(coverage.paired));
      log("GENESIS EXACT DAY 7 AUDIT " + JSON.stringify({retrospective:true, arms:coverage.weekAudit, superiorityProven:false}));
      log("GENESIS FIRST SELECTION PER ITEM " + JSON.stringify({retrospective:true, arms:coverage.firstSelections, superiorityProven:false}));
      return {coverage,adaptive,dual,guard,fast,risk};
    }
    return coverage;
  }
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
  const sens = r.evaluation.n ? sensitivity(r.evals, { from: r.evaluation.from, to: r.evaluation.to }) : null;
  if (sens) log(`  EXP-010 sensitivity (look back): spaced mornings ${sens.spaced.mornings.length} won ${sens.spaced.won} lost ${sens.spaced.lost} tied ${sens.spaced.tied} unread ${sens.spaced.unread} · once per listing genesis ${sens.once.genesis.hits}/${sens.once.genesis.listings} vs radar ${sens.once.radar.hits}/${sens.once.radar.listings}, Fisher p ${sens.once.fisher == null ? "—" : sens.once.fisher.toPrecision(3)} → ${sens.verdict}`);
  // EXP-011, GENESIS NEXT: why EXP-010's lead vanished (repeats, overlap; EXP-009's own lists, descriptive), then the
  // pre-registered look back (counts only) and, when EXP-011.json names a forward contender, its forward list.
  if (r.evaluation.n) {
    const dx = repeatDiagnosis(r.evals, { from: r.evaluation.from, to: r.evaluation.to });
    log(`  EXP-010 diagnosis (EXP-009 evaluation lists): ${Object.entries(dx.sides).map(([k, v]) => `${k} ${v.graded} graded picks over ${v.distinct} listings (×${v.repeat?.toFixed(2) ?? "—"}), ${v.hitPicks} hit picks over ${v.hitListings} hit listings (×${v.hitRepeat?.toFixed(2) ?? "—"}), one listing up to ${v.maxTimesOneListing} times`).join(" · ")} · genesis∩radar listings ${dx.overlapGenesisRadar}`);
  }
  const t1 = Date.now();
  const rn = genesisNext(byDay);
  for (const l of nextLines(rn)) log(l);
  log(`  EXP-011 compute ${((Date.now() - t1) / 1000).toFixed(0)} s · store calls 0 · protocol sha256 ${nextProtocolHash().slice(0, 16)}…`);
  const { evals: nextEvals, ...nextSummary } = rn;
  writeFileSync(join(workDir, "genesis-next.json"), JSON.stringify({ at: new Date().toISOString(), protocol: nextProtocolHash(), ...nextSummary }, null, 1));
  // EXP-016, the autopsy: root cause of the loss to the simple method and the deterministic contenders (counts only;
  // look back, no forward sheet is changed).
  try {
    const t2 = Date.now();
    const ra = autopsy(byDay, { challengeEvals: r.evals });
    for (const l of autopsyLines(ra)) log(l);
    log(`  EXP-016 compute ${((Date.now() - t2) / 1000).toFixed(0)} s · store calls 0`);
    writeFileSync(join(workDir, "genesis-autopsy.json"), JSON.stringify({ at: new Date().toISOString(), ...ra }, null, 1));
  } catch (e) { log(`  EXP-016 autopsy failed: ${String(e?.message || e).slice(0, 200)}`); }
  // EXP-017, before the run: the embryo pool (under 10 orders) and the winners' visibility (counts only; look back).
  try {
    const re = embryo(byDay);
    for (const l of embryoLines(re)) log(l);
    writeFileSync(join(workDir, "genesis-embryo.json"), JSON.stringify({ at: new Date().toISOString(), ...re }, null, 1));
  } catch (e) { log(`  EXP-017 embryo failed: ${String(e?.message || e).slice(0, 200)}`); }
  // EXP-020, the month: the fastest weekly pace against steadier growth at 28 days (counts only; look back).
  try {
    for (const l of monthLines(monthLab(byDay))) log(l);
    for (const l of monthForwardLines(monthForward(byDay))) log(l);
  } catch (e) { log(`  EXP-020 month failed: ${String(e?.message || e).slice(0, 200)}`); }
  // EXP-012 forward: the buyers' satisfaction share the memory keeps daily from 19.12 (counts only).
  const ml = memoryLab(byDay);
  if (ml.pending) log(`  EXP-012 forward (memory): ${ml.valueDays} day(s) with satisfaction values · PENDING (no value day has its outcome day in the memory yet)`);
  else for (const l of satLines(ml)) log(`  ${l}`);
  const exp11 = JSON.parse(readFileSync(new URL("../../research/experiments/EXP-011.json", import.meta.url), "utf8"));
  const contender = exp11.forward_contender || null;
  // The forward test (EXP-009 "Forward"): the newest memory morning's eight strategies, by the look back's own
  // definitions (forwardLists → listsOf), committed with the source commit, the protocol, every item number, its base
  // orders, the prediction day and the outcome day; the sha printed here before any outcome; from main only the
  // commitment is kept encrypted and its sha sent to the OpenTimestamps calendars (the independent time witness).
  const newest = Object.keys(byDay).sort().at(-1);
  const assets = JSON.parse(exec(["api", `repos/${repo}/releases/tags/product-memory`])).assets.map((a) => a.name);
  const secret = env.MEMORY_KEY || env.AUTOPILOT_SECRET || "";
  let book = {};
  if (assets.includes(FILE)) {
    exec(["release", "download", "product-memory", "--repo", repo, "--pattern", FILE, "--dir", workDir, "--clobber"]);
    const opened = openVault(readFileSync(join(workDir, FILE)), secret);
    if (opened?.version !== 2 || !opened.sheets || typeof opened.sheets !== "object" || Array.isArray(opened.sheets)) {
      if (write) throw new Error("unrecognized genesis book, refusing to replace it");
      log("genesis book: unsupported format, nothing graded or written");
      return r;
    }
    book = opened.sheets;
    for (const [date, entry] of Object.entries(book)) {
      if (entry?.sheet?.body?.date !== date) throw new Error("genesis book date mismatch");
    }
  }
  const verdict = forwardVerdict(book, byDay);
  log(`  forward (EXP-009): ${verdict.sealed} sealed · ${verdict.graded} graded · ${verdict.pending} pending · counted ${verdict.counted}/${verdict.needed} · timestamped ${verdict.timestamped} · won ${verdict.won} lost ${verdict.lost} → ${verdict.verdict}`);
  const nv = forwardVerdict(book, byDay, "next");
  log(`  forward (EXP-011 next = ${contender ?? "none named yet, abstains"}): counted ${nv.counted}/${nv.needed} · won ${nv.won} lost ${nv.lost} → ${nv.verdict}`);
  log("EXP-013 forward " + JSON.stringify(report013(book,byDay)));
  // A rerun can have a new source commit or new readings. Only the original
  // stored commitment counts, even when this invocation is read-only.
  if (Object.hasOwn(book, newest)) {
    const entry = book[newest]; // forwardVerdict verified every entry above
    const { outcomeDate, sourceCommit } = entry.sheet.body;
    log(`genesis sealed ${newest} (outcome ${outcomeDate}): sha256 ${entry.sha} · source ${sourceCommit.slice(0, 12)} · verified original`);
    log(`genesis book: ${verdict.sealed} sealed mornings · already sealed · unchanged`);
    return r;
  }
  if (Object.keys(book).some(d => d > newest)) throw new Error("genesis book ahead of memory");
  const F = forwardLists(byDay, rows, newest, r.matured);
  if (!F) { log("genesis: no sheet (the newest morning has no pool)"); return r; }
  F.lists.next = nextForward(byDay, newest, contender, rn.state);
  const source = /^[a-f0-9]{40}$/.test(env.GITHUB_SHA || "") ? env.GITHUB_SHA : null;
  if (!source) { log("genesis: no source commit (GITHUB_SHA), nothing committed"); return r; }
  const original = sealForwardEvidence({ date: F.d, outcomeDate: F.outcomeDay, lists: F.lists, baseline: F.base, sourceCommit: source, protocolSha: protocolHash() });
  const sheet = attach013(original,book,byDay);
  log("EXP-013 new paired slots: " + (sheet.body.exp013?.candidate.length ?? "no new sheet"));
  const summaryLine = `${F.d} (outcome ${F.outcomeDay}): sha256 ${sheet.sha} · source ${source.slice(0, 12)} · ${sheet.body.selections.map((x) => `${x.strategy} ${x.status === "ABSTAIN" ? "abstains" : x.picks.length}`).join(", ")}`;
  log(`genesis candidate ${summaryLine}`);
  if (!write) {
    log(`genesis book: ${verdict.sealed} sealed mornings · not kept (a branch or dry run)`);
    return r;
  }
  const ots = [];
  for (const cal of OTS_CALENDARS) {
    try {
      const res = await fetchImpl(`${cal}/digest`, { method: "POST", headers: { Accept: "application/vnd.opentimestamps.v1", "Content-Type": "application/x-www-form-urlencoded" }, body: hexBytes(sheet.sha), signal: AbortSignal.timeout(20_000) });
      const proof = res.ok ? otsProof(sheet.sha, new Uint8Array(await res.arrayBuffer())) : null;
      if (proof) ots.push(toBase64(proof));
    } catch { /* a calendar that does not answer is named by the count below */ }
  }
  log(`genesis timestamp ${F.d}: ${ots.length} of ${OTS_CALENDARS.length} calendars`);
  const next = { ...book, [F.d]: { sheet, sha: sheet.sha, ots } };
  writeFileSync(join(workDir, FILE), sealVault({ version: 2, sheets: next }, secret));
  exec(["release", "upload", "product-memory", join(workDir, FILE), "--repo", repo, "--clobber"]);
  const back = join(workDir, "genesis-readback");
  mkdirSync(back, { recursive: true });
  exec(["release", "download", "product-memory", "--repo", repo, "--pattern", FILE, "--dir", back, "--clobber"]);
  const kept = openVault(readFileSync(join(back, FILE)), secret);
  // Check the full book, including previous dates and their timestamp receipts.
  const ok = kept?.version === 2 && isDeepStrictEqual(kept.sheets, next) && verifyEntry(kept.sheets[F.d]).integrity;
  log(`genesis read back ${F.d}: ${ok ? "OK" : "MISMATCH"}`);
  if (!ok) throw new Error("genesis sheets read back differ from what was sealed");
  log(`genesis sealed ${summaryLine}`);
  log(`genesis book: ${Object.keys(next).length} sealed mornings · new today · kept`);
  return r;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  try { mkdirSync(process.argv[2] || "research-out", { recursive: true }); await run({ workDir: process.argv[2] || "research-out", repo: process.env.GITHUB_REPOSITORY || "hen63165-dotcom/likelink", write: process.argv.includes("--write") }); }
  catch (e) { console.log(`::warning title=Genesis challenge::not computed (${String(e?.message || e).slice(0, 160)})`); process.exit(1); }
}
