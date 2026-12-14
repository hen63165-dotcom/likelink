// 🗄️ The hunter's decision archive on the runner (radar-v3/lib/archive.js; 14.12). After the hunt kept its state:
//   node scripts/radar-v3/archive.mjs <radar state dir> <hunter out dir>
// It opens the hunter's own encrypted state (read only), merges the race's book into `decisions.enc` on the
// radar-v3 release (append only, encrypted with the hunter's own key), keeps the copy it replaces beside it, and
// prints counts only: sheets, picks, readings, the timing table and whether every sealed sheet still reproduces
// its fingerprint. It asks no store and no site, and changes nothing of the hunt, the race or its sheets.
//
// The guard is the hunter's own: an archive that exists and cannot be read whole stops this step — an empty
// archive is never written over a real one — and what the archive held before must all still be there after.
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { openAny, sealStrong, stateKeys } from "../catalog/radar-state.mjs";
import { RACE, raceSheetText } from "../../radar-v3/lib/race.js";
import { ARCHIVE, archiveBook, archiveBroken, archiveSummary, emptyArchive, runRecord, timingRows, timingTable } from "../../radar-v3/lib/archive.js";
import { assetOf, copyProblem } from "./state-guard.mjs";

export const ARCHIVE_FILE = "decisions.enc";
const TAG = "radar-v3";
const sha256 = (b) => createHash("sha256").update(b).digest("hex");

/** The fingerprint of the radar's unpacked state as this run read it: every JSON file's name and SHA-256. */
export function inputSnapshot(dir) {
  const files = readdirSync(dir).filter((f) => f.endsWith(".json")).sort();
  const parts = files.map((f) => `${f}:${sha256(readFileSync(join(dir, f)))}`);
  return { files: files.length, sha256: sha256(parts.join("\n")) };
}

/** Which archived sheets still reproduce the fingerprint sealed on their morning (pure over the archive). */
export function reproduce(archive) {
  const out = { verified: 0, differs: [], noFingerprint: 0 };
  for (const [d, s] of Object.entries(archive.sheets || {}).sort()) {
    if (!s.sha) { out.noFingerprint += 1; continue; }
    if (sha256(raceSheetText(s)) === s.sha) out.verified += 1; else out.differs.push(d);
  }
  return out;
}

export async function runArchive({ dir, out, env = process.env, log = console.log, fetchImpl = globalThis.fetch, upload = (file) => execFileSync("gh", ["release", "upload", TAG, file, "--repo", env.GITHUB_REPOSITORY, "--clobber"], { stdio: "ignore" }), now = new Date().toISOString(), dry = false }) {
  const stateFile = join(out, "hunter.enc");
  if (!existsSync(stateFile)) { log("decision archive: the hunter kept no state this run: nothing to archive"); return { ok: true, skipped: "NO_STATE" }; }
  const keys = stateKeys(env);
  const mine = JSON.parse(openAny(readFileSync(stateFile), keys).files["hunter.json"]);
  const book = mine.race && Array.isArray(mine.race.sheets) ? mine.race : { sheets: [] };
  const ctx = { repo: env.GITHUB_REPOSITORY, token: env.GH_TOKEN || env.GITHUB_TOKEN, fetchImpl, tag: TAG, name: ARCHIVE_FILE };

  // The archive as kept: absent only when the release holds none; a file that cannot be read whole stops here.
  const meta = await assetOf(ctx);
  let before = emptyArchive();
  let beforeBuf = null;
  if (meta) {
    let why = "NETWORK_ERROR";
    for (let i = 0; i < 3 && !beforeBuf; i += 1) {
      try {
        const r = await fetchImpl(`https://api.github.com/repos/${ctx.repo}/releases/assets/${meta.id}`, { headers: { authorization: `Bearer ${ctx.token}`, accept: "application/octet-stream" } });
        if (r.status !== 200) { why = `HTTP_${r.status}`; continue; }
        const buf = Buffer.from(await r.arrayBuffer());
        why = copyProblem(buf, meta);
        if (!why) beforeBuf = buf;
      } catch { why = "NETWORK_ERROR"; }
    }
    if (!beforeBuf) throw new Error(`the decision archive exists and could not be read whole (${why}): nothing is written in its place`);
    before = JSON.parse(openAny(beforeBuf, keys).files["decisions.json"]);
    if (before.version !== ARCHIVE.version) throw new Error("the decision archive is of another version: nothing is written");
  }

  const { archive, report } = archiveBook(before, book, { now });
  const todaySheet = book.sheets.find((s) => s.d === env.HUNTER_TODAY) || book.sheets.find((s) => s.d === new Date(now).toISOString().slice(0, 10)) || null;
  let business = null;
  try { const b = JSON.parse(readFileSync(join(out, "business.json"), "utf8")); business = { complete: b.complete === true, sheet: b.sheet === true, ordersDue: b.ordersDue, worldDue: b.worldDue, birthsDue: b.birthsDue }; } catch { business = null; }
  archive.runs.push(runRecord({
    day: new Date(now).toISOString().slice(0, 10), at: now, code: env.GITHUB_SHA || null,
    inputs: existsSync(dir) ? inputSnapshot(dir) : null,
    params: sha256(JSON.stringify(RACE)),
    sheet: todaySheet, sheetSha: todaySheet ? sha256(raceSheetText(todaySheet)) : null, business,
  }));
  const broken = archiveBroken(before, archive);
  if (broken.length) throw new Error(`the merge would lose what the archive held (${broken[0]}): nothing is written`);

  const sum = archiveSummary(archive);
  const rep = reproduce(archive);
  const table = timingTable(timingRows(archive, new Date(now).toISOString().slice(0, 10), { horizons: RACE.horizons, slack: RACE.slack, line: RACE.line }));
  log(`decision archive: ${sum.sheets} sheets kept for good (${sum.firstDay} … ${sum.lastDay}) · ${sum.picks} picks · ${sum.readings} readings · run records ${sum.runs} · this run: new sheets ${report.newSheets}, new readings ${report.newReadings}, already kept ${report.same}, conflicts ${report.conflicts} (the first value stays)`);
  log(`decision archive, fingerprints: ${rep.verified} sealed sheets reproduce their fingerprint from their own text · differing ${rep.differs.length}${rep.differs.length ? ` (${rep.differs.join(", ")})` : ""} · written before fingerprints ${rep.noFingerprint}`);
  for (const h of RACE.horizons) { const t = table[h]; if (t) log(`decision archive, exact time at ${h} days: read on the target day ${t.ON_TIME} (hits ${t.hitsOnTime}) · read late ${t.LATE} (hits ${t.hitsLate}; by days late: ${Object.entries(t.delays).map(([k, v]) => `+${k}d ${v}`).join(", ") || "none"}) · unread past the slack ${t.UNREAD} · waiting inside the slack ${t.WAITING} · not due yet ${t.NOT_DUE}`); }
  if (rep.differs.length) log(`::warning title=Decision archive::${rep.differs.length} archived sheet(s) no longer reproduce their sealed fingerprint: ${rep.differs.join(", ")}`);

  const key = keys[0].key;
  const text = JSON.stringify(archive);
  const sealed = sealStrong({ "decisions.json": text }, key);
  if (openAny(sealed, keys).files["decisions.json"] !== text) throw new Error("the decision archive did not survive its own seal");
  if (dry) { log("decision archive: dry run, nothing uploaded"); return { ok: true, dry: true, summary: sum, report, reproduce: rep, table }; }
  // Nobody replaced the archive meanwhile; the copy being replaced goes up first, as the way back.
  const again = await assetOf(ctx);
  if ((meta?.id || null) !== (again?.id || null)) throw new Error("the release's decision archive changed during this run: nothing is uploaded over it");
  if (beforeBuf) { const prev = join(out, "decisions.prev.enc"); writeFileSync(prev, beforeBuf); upload(prev); }
  const file = join(out, ARCHIVE_FILE);
  writeFileSync(file, sealed);
  upload(file);
  const after = await assetOf(ctx);
  const why = copyProblem(sealed, after || { size: -1 });
  if (why) throw new Error(`the decision archive was not verified after its upload (${why})`);
  log(`decision archive: kept and read back (${sealed.length} bytes · sha256 ${sha256(sealed).slice(0, 16)}…)${beforeBuf ? " · the copy it replaced is kept beside it" : ""}`);
  return { ok: true, summary: sum, report, reproduce: rep, table };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [dir = "hunter-in", out = "hunter-out"] = process.argv.slice(2);
  try { await runArchive({ dir, out, dry: process.argv.includes("--dry") }); }
  catch (e) { console.log(`::warning title=Decision archive::${String(e?.message || e).slice(0, 200)}`); process.exit(1); }
}
