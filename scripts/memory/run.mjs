// 🧠 The product memory's daily run (memory/lib/memory.js). On a runner, after the radar's morning reading:
//   node scripts/memory/run.mjs <dir of the radar's unpacked state> <work dir> [--dry]
//   node scripts/memory/run.mjs passport <work dir> <item number>
// It reads items.json and prices.json (read only), appends every day found there to its month's file, and keeps
// the files encrypted on the `product-memory` release. It asks no store and no site anything.
//
// The guard (the hunter's lesson of 10–13.12): the files already kept are read first and checked against
// GitHub's own size and SHA-256; a file that exists and cannot be read whole STOPS the run — an empty memory is
// never written over a real one; before the upload the release is read again and must be as it was; and what an
// earlier index promised (a day, its readings) must still hold, or nothing is written.
// The log prints counts and hashes only, never an item or a title.
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { appendDays, brokenPromises, coverage, daysIn, emptyShard, passportOf, shardIndex } from "../../memory/lib/memory.js";
import { open, seal } from "../../memory/lib/vault.js";
import { groupRows, servingRows } from "../../memory/lib/serve.js";

export const TAG = "product-memory";
const shaOf = (b) => createHash("sha256").update(b).digest("hex");
const readJson = (p, d) => { try { return JSON.parse(readFileSync(p, "utf8")); } catch { return d; } };
const gh = (args) => execFileSync("gh", args, { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });

/** The release's assets by name ({ name: { id, size, digest } }), or null when the release does not exist yet. */
export function releaseAssets(repo, { run = gh } = {}) {
  let raw;
  try { raw = run(["api", `repos/${repo}/releases/tags/${TAG}`]); } catch (e) {
    if (/404|Not Found/i.test(String(e?.stderr || e?.message || ""))) return null;
    throw new Error("release_unreadable");
  }
  const out = {};
  for (const a of JSON.parse(raw).assets || []) out[a.name] = { id: a.id, size: a.size, digest: String(a.digest || "").replace(/^sha256:/, "") };
  return out;
}

/** Why a downloaded copy is not the file GitHub holds, or null. */
export function copyProblem(buf, asset) {
  if (!buf || !buf.length) return "EMPTY_FILE";
  if (buf.length !== asset.size) return "SIZE_MISMATCH";
  if (asset.digest && shaOf(buf) !== asset.digest) return "SHA256_MISMATCH";
  return null;
}

/** Downloads one kept file whole (3 tries), or throws: a file that exists is never treated as absent. */
export function fetchKept(repo, name, asset, dir, { run = gh } = {}) {
  let why = "";
  for (let i = 0; i < 3; i += 1) {
    try {
      run(["release", "download", TAG, "--repo", repo, "--pattern", name, "--dir", dir, "--clobber"]);
      const buf = readFileSync(join(dir, name));
      why = copyProblem(buf, asset);
      if (!why) return buf;
    } catch { why = "DOWNLOAD_FAILED"; }
  }
  throw new Error(`kept_file_unreadable:${name}:${why}`);
}

export function runMemory({ stateDir, workDir, repo, secret, dry = false, log = console.log, run = gh }) {
  mkdirSync(workDir, { recursive: true });
  const items = readJson(join(stateDir, "items.json"), null);
  const prices = readJson(join(stateDir, "prices.json"), null);
  if (!items && !prices) throw new Error("radar_state_missing");
  const found = daysIn({ items: items || {}, prices: prices || {} });
  const months = [...new Set(Object.keys(found).map((d) => d.slice(0, 7)))].sort();
  log(`memory: the radar's state holds ${Object.keys(found).length} days over ${months.length} months (${Object.keys(found).sort()[0] || "none"} … ${Object.keys(found).sort().at(-1) || "none"})`);

  const before = releaseAssets(repo, { run });
  log(before === null ? "memory: no release yet (the first run)" : `memory: ${Object.keys(before).length} files kept`);
  const indexAsset = before?.["index.enc"];
  const index = indexAsset ? open(fetchKept(repo, "index.enc", indexAsset, workDir, { run }), secret) : { version: "memory-1", shards: {} };
  if (before && Object.keys(before).some((n) => /^\d{4}-\d{2}\.enc$/.test(n)) && !indexAsset) throw new Error("index_missing_beside_kept_months");

  const totals = { newDays: 0, added: 0, late: 0, conflicts: 0, same: 0 };
  const written = [];
  for (const month of months) {
    const name = `${month}.enc`;
    const kept = before?.[name];
    if (index.shards[month] && !kept) throw new Error(`kept_month_missing:${month}`);
    const shard = kept ? open(fetchKept(repo, name, kept, workDir, { run }), secret) : emptyShard(month);
    const broken0 = brokenPromises(index.shards[month], shard);
    if (broken0.length) throw new Error(`memory_broken_before_write:${month}:${broken0[0]}`);
    const days = Object.fromEntries(Object.entries(found).filter(([d]) => d.startsWith(month)));
    const { shard: next, report } = appendDays(shard, days);
    const broken = brokenPromises(index.shards[month], next);
    if (broken.length) throw new Error(`append_would_break_memory:${month}:${broken[0]}`);
    for (const k of Object.keys(totals)) totals[k] += report[k];
    if (report.newDays || report.added || report.late) {
      index.shards[month] = shardIndex(next);
      const buf = seal(next, secret);
      if (JSON.stringify(open(buf, secret)) !== JSON.stringify(next)) throw new Error("round_trip_failed");
      writeFileSync(join(workDir, name), buf);
      written.push(name);
    }
    log(`memory: ${month} · days ${Object.keys(next.days).length} · new days ${report.newDays} · readings added ${report.added} · late ${report.late} · already kept ${report.same} · conflicts dropped ${report.conflicts}`);
  }
  const cov = coverage(Object.values(index.shards));
  index.updatedAt = new Date().toISOString();
  index.coverage = cov;
  log(`memory: ${cov.days} days kept (${cov.firstDay} … ${cov.lastDay}) · ${cov.readings} readings · months ${cov.months.length}`);
  if (!written.length) { log("memory: nothing new to keep"); return { totals, coverage: cov, written, uploaded: false }; }
  writeFileSync(join(workDir, "index.enc"), seal(index, secret));
  written.push("index.enc");
  if (dry) { log(`memory: dry run, nothing uploaded (${written.length} files prepared)`); return { totals, coverage: cov, written, uploaded: false }; }

  // The release must be exactly as it was read: another run writing meanwhile stops this one.
  const now = releaseAssets(repo, { run });
  for (const [name, a] of Object.entries(before || {})) if (!now?.[name] || now[name].id !== a.id || now[name].digest !== a.digest) throw new Error(`release_changed_during_run:${name}`);
  if (before === null) run(["release", "create", TAG, "--repo", repo, "--prerelease", "--title", "Product memory (private, encrypted)", "--notes", "Every morning's readings of every item the radar reads, kept for good. Encrypted; counts only in the logs."]);
  // Months first, the index last: an index never names a month file that is not there.
  for (const name of written) run(["release", "upload", TAG, join(workDir, name), "--repo", repo, "--clobber"]);
  const after = releaseAssets(repo, { run });
  for (const name of written) { const why = copyProblem(readFileSync(join(workDir, name)), after?.[name] || { size: -1 }); if (why) throw new Error(`upload_not_verified:${name}:${why}`); }
  log(`memory: kept and read back: ${written.join(", ")}`);
  return { totals, coverage: cov, written, uploaded: true };
}

/**
 * Sends the serving copy to the site's API (memory/lib/serve.js): every month file kept is opened, one compact row
 * per listing is made, and the 64 groups go in small batches to the machine door, the index last. A failed send
 * leaves the API on its previous copy and is reported; the memory itself is already safe on the release.
 */
export async function publishServe({ workDir, repo, secret, url, token, fetchImpl = fetch, log = console.log, run = gh, batch = 8 }) {
  const assets = releaseAssets(repo, { run }) || {};
  const index = assets["index.enc"] ? open(fetchKept(repo, "index.enc", assets["index.enc"], workDir, { run }), secret) : null;
  if (!index) { log("memory serve: no memory kept yet, nothing sent"); return { sent: false }; }
  const shards = Object.keys(index.shards).sort().map((m) => open(fetchKept(repo, `${m}.enc`, assets[`${m}.enc`], workDir, { run }), secret));
  const rows = servingRows(shards);
  const groups = groupRows(rows);
  const names = Object.keys(groups).sort();
  const post = async (body) => {
    const r = await fetchImpl(url, { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${token}` }, body: JSON.stringify(body), signal: AbortSignal.timeout(60_000) });
    const j = await r.json().catch(() => null);
    if (r.status !== 200 || !j?.ok) throw new Error(`serve_refused:${r.status}:${String(j?.error || "").slice(0, 40)}`);
    return j;
  };
  let sentRows = 0, refused = 0;
  for (let i = 0; i < names.length; i += batch) {
    const part = Object.fromEntries(names.slice(i, i + batch).map((g) => [g, groups[g]]));
    const j = await post({ groups: part });
    sentRows += j.rows; refused += j.refused;
  }
  if (sentRows !== Object.keys(rows).length) throw new Error(`serve_rows_differ:${sentRows}/${Object.keys(rows).length}`);
  await post({ groups: {}, index: { items: sentRows, coverage: { firstDay: index.coverage?.firstDay, lastDay: index.coverage?.lastDay } } });
  log(`memory serve: ${sentRows} listings in ${names.length} groups sent and read back by the server · refused ${refused} · days ${index.coverage?.firstDay} … ${index.coverage?.lastDay}`);
  return { sent: true, listings: sentRows, refused };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const repo = process.env.GITHUB_REPOSITORY || "hen63165-dotcom/likelink";
  const secret = process.env.MEMORY_KEY || process.env.AUTOPILOT_SECRET || "";
  try {
    if (process.argv[2] === "passport") {
      const [, , , workDir, id] = process.argv;
      mkdirSync(workDir, { recursive: true });
      const assets = releaseAssets(repo) || {};
      const shards = Object.entries(assets).filter(([n]) => /^\d{4}-\d{2}\.enc$/.test(n)).map(([n, a]) => open(fetchKept(repo, n, a, workDir), secret));
      const p = passportOf(shards, id);
      // Counts only in a public log: the readings themselves stay in the file.
      console.log(`passport: ${p.status}${p.status === "IN_MEMORY" ? ` · first read ${p.firstSeenByRadar} · last ${p.lastSeenByRadar} · days read ${p.daysRead} · unread between ${p.daysUnread} · order readings ${p.orders30d.length} · price readings ${p.priceIls.length}` : ""}`);
      writeFileSync(join(workDir, "passport.json"), `${JSON.stringify(p, null, 1)}\n`);
    } else {
      const [, , stateDir, workDir = "memory-out"] = process.argv;
      if (!stateDir || !existsSync(stateDir)) throw new Error("state_dir_missing");
      const dry = process.argv.includes("--dry");
      runMemory({ stateDir, workDir, repo, secret, dry });
      const url = process.env.MEMORY_SERVE_URL, token = process.env.AUTOPILOT_SECRET;
      if (!dry && url && token) await publishServe({ workDir, repo, secret, url, token }).catch((e) => { console.log(`memory serve: NOT SENT (${String(e?.message || "error").slice(0, 100)}); the API keeps its previous copy`); process.exitCode = 1; });
      else console.log(dry ? "memory serve: dry run, nothing sent" : "memory serve: no address configured, nothing sent");
    }
  } catch (e) {
    console.log(`memory: STOPPED, nothing written (${String(e?.message || "error").slice(0, 120)})`);
    process.exit(1);
  }
}
