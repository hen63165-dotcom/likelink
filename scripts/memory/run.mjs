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
import { SLOTS, groupRows, groupText, servingRows } from "../../memory/lib/serve.js";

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
  // A partial input is never kept as a whole day (14.12): one of the two files missing or unreadable stops the
  // run before anything is read from the release, and says which.
  const lacking = [!items || typeof items !== "object" ? "items.json" : null, !prices || typeof prices !== "object" ? "prices.json" : null].filter(Boolean);
  if (lacking.length) throw new Error(`radar_state_partial:${lacking.join("+")}`);
  // fresh.json (optional, read only): the store's satisfaction share, store id and category of the radar's new
  // listings (memory.js daysIn). Missing or unreadable, the orders and prices are kept as before.
  const fresh = readJson(join(stateDir, "fresh.json"), null);
  const found = daysIn({ items, prices, fresh: fresh && typeof fresh === "object" ? fresh : {} });
  if (!Object.keys(found).length) throw new Error("radar_state_empty");
  const months = [...new Set(Object.keys(found).map((d) => d.slice(0, 7)))].sort();
  log(`memory: the radar's state holds ${Object.keys(found).length} days over ${months.length} months (${Object.keys(found).sort()[0] || "none"} … ${Object.keys(found).sort().at(-1) || "none"})`);

  const before = releaseAssets(repo, { run });
  log(before === null ? "memory: no release yet (the first run)" : `memory: ${Object.keys(before).length} files kept`);
  const indexAsset = before?.["index.enc"];
  const index = indexAsset ? open(fetchKept(repo, "index.enc", indexAsset, workDir, { run }), secret) : { version: "memory-1", shards: {} };
  if (before && Object.keys(before).some((n) => /^\d{4}-\d{2}\.enc$/.test(n)) && !indexAsset) throw new Error("index_missing_beside_kept_months");

  // Every month the index promises is checked on every run, also the months that left the radar's own window
  // (14.12): by GitHub's SHA-256 against the fingerprint the index recorded when the file was written, or, for a
  // file written before fingerprints were recorded, by opening it whole and checking every day it promised.
  index.files ||= {};
  const opened = {};
  const verified = { fingerprint: 0, whole: 0 };
  for (const month of Object.keys(index.shards).sort()) {
    const name = `${month}.enc`;
    const kept = before?.[name];
    if (!kept) throw new Error(`kept_month_missing:${month}`);
    const fp = index.files[month];
    if (fp?.sha256 && kept.digest && fp.sha256 === kept.digest && fp.size === kept.size) { verified.fingerprint += 1; continue; }
    if (fp?.sha256 && kept.digest && fp.sha256 !== kept.digest) throw new Error(`kept_month_changed:${month}`);
    const buf = fetchKept(repo, name, kept, workDir, { run });
    const shard = open(buf, secret);
    const broken = brokenPromises(index.shards[month], shard);
    if (broken.length) throw new Error(`memory_broken_before_write:${month}:${broken[0]}`);
    opened[month] = { shard, buf };
    index.files[month] = { size: buf.length, sha256: shaOf(buf) };
    verified.whole += 1;
  }
  if (Object.keys(index.shards).length) log(`memory: every month the index promises is there and unchanged: ${verified.fingerprint} by fingerprint, ${verified.whole} opened whole`);

  const totals = { newDays: 0, added: 0, late: 0, conflicts: 0, same: 0 };
  const written = [];
  const previous = [];
  for (const month of months) {
    const name = `${month}.enc`;
    const kept = before?.[name];
    if (index.shards[month] && !kept) throw new Error(`kept_month_missing:${month}`);
    const keptBuf = kept ? (opened[month]?.buf || fetchKept(repo, name, kept, workDir, { run })) : null;
    const shard = kept ? (opened[month]?.shard || open(keptBuf, secret)) : emptyShard(month);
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
      // The file this run replaces is kept beside the new one, as the way back (never the only good copy gone).
      if (keptBuf) { writeFileSync(join(workDir, `${month}.prev.enc`), keptBuf); previous.push(`${month}.prev.enc`); }
      writeFileSync(join(workDir, name), buf);
      index.files[month] = { size: buf.length, sha256: shaOf(buf) };
      written.push(name);
    }
    log(`memory: ${month} · days ${Object.keys(next.days).length} · new days ${report.newDays} · readings added ${report.added} · late ${report.late} · already kept ${report.same} · conflicts dropped ${report.conflicts}`);
  }
  const cov = coverage(Object.values(index.shards));
  index.updatedAt = new Date().toISOString();
  index.coverage = cov;
  log(`memory: ${cov.days} days kept (${cov.firstDay} … ${cov.lastDay}) · ${cov.readings} readings · months ${cov.months.length} · calendar days with no reading between them: ${cov.missingDays.length}${cov.missingDays.length ? ` (${cov.missingDays.slice(0, 6).join(", ")}${cov.missingDays.length > 6 ? "…" : ""})` : ""}`);
  if (!written.length) { log("memory: nothing new to keep"); return { totals, coverage: cov, written, uploaded: false }; }
  if (indexAsset) { writeFileSync(join(workDir, "index.prev.enc"), readFileSync(join(workDir, "index.enc"))); previous.push("index.prev.enc"); }
  writeFileSync(join(workDir, "index.enc"), seal(index, secret));
  written.push("index.enc");
  if (dry) { log(`memory: dry run, nothing uploaded (${written.length} files prepared)`); return { totals, coverage: cov, written, uploaded: false }; }

  // The release must be exactly as it was read: another run writing meanwhile stops this one.
  const now = releaseAssets(repo, { run });
  for (const [name, a] of Object.entries(before || {})) if (!/\.prev\.enc$/.test(name)) if (!now?.[name] || now[name].id !== a.id || now[name].digest !== a.digest) throw new Error(`release_changed_during_run:${name}`);
  if (before === null) run(["release", "create", TAG, "--repo", repo, "--prerelease", "--title", "Product memory (private, encrypted)", "--notes", "Every morning's readings of every item the radar reads, kept for good. Encrypted; counts only in the logs."]);
  // The copies being replaced go up first (a failed run then still has both), then the months, the index last:
  // an index never names a month file that is not there.
  for (const name of previous) run(["release", "upload", TAG, join(workDir, name), "--repo", repo, "--clobber"]);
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
export const SERVE_BUSY = Object.freeze([502, 503, 504, 546]);
export const SERVE_RETRIES = 2;
export const SERVE_PAUSE_MS = 5000;

export async function publishServe({ workDir, repo, secret, url, token, fetchImpl = fetch, log = console.log, run = gh, batch = 3, wait = (ms) => new Promise((r) => setTimeout(r, ms)) }) {
  const assets = releaseAssets(repo, { run }) || {};
  const index = assets["index.enc"] ? open(fetchKept(repo, "index.enc", assets["index.enc"], workDir, { run }), secret) : null;
  if (!index) { log("memory serve: no memory kept yet, nothing sent"); return { sent: false }; }
  const shards = Object.keys(index.shards).sort().map((m) => open(fetchKept(repo, `${m}.enc`, assets[`${m}.enc`], workDir, { run }), secret));
  const rows = servingRows(shards);
  const groups = groupRows(rows);
  const names = Object.keys(groups).sort();
  // A busy server (502/503/504, or the Edge worker's own limit, 546) is asked again, twice at most, after a
  // pause: the same batch into the same unserved slot is the same write. Any other refusal is final at once
  // (22.12: one 546 on the first batch left the whole morning's copy unsent).
  const post = async (body) => {
    for (let attempt = 0; ; attempt++) {
      const r = await fetchImpl(url, { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${token}` }, body: JSON.stringify(body), signal: AbortSignal.timeout(60_000) });
      const j = await r.json().catch(() => null);
      if (r.status === 200 && j?.ok) return j;
      if (attempt < SERVE_RETRIES && SERVE_BUSY.includes(r.status)) { await wait(SERVE_PAUSE_MS * (attempt + 1)); continue; }
      throw new Error(`serve_refused:${r.status}:${String(j?.error || "").slice(0, 40)}`);
    }
  };
  // Which slot is served now: the new copy goes whole into the other one (memory/lib/serve.js SLOTS).
  const stateUrl = String(url).replace("op=memory-put", "op=memory-state");
  const sr = await fetchImpl(stateUrl, { method: "GET", headers: { authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(60_000) });
  const st = await sr.json().catch(() => null);
  if (sr.status !== 200 || !st?.ok || !SLOTS.includes(st.write)) throw new Error(`serve_refused:${sr.status}:state`);
  const slot = st.write;
  let sentRows = 0, refused = 0;
  for (let i = 0; i < names.length; i += batch) {
    const part = Object.fromEntries(names.slice(i, i + batch).map((g) => [g, groups[g]]));
    const j = await post({ slot, groups: part });
    sentRows += j.rows; refused += j.refused;
  }
  if (sentRows !== Object.keys(rows).length) throw new Error(`serve_rows_differ:${sentRows}/${Object.keys(rows).length}`);
  // One switch, after the server read every group back and its fingerprints equal ours.
  const hashes = Object.fromEntries(names.map((g) => [g, shaOf(groupText(groups[g]))]));
  const act = await post({ activate: { slot, hashes, items: sentRows, coverage: { firstDay: index.coverage?.firstDay, lastDay: index.coverage?.lastDay } } });
  log(`memory serve: ${sentRows} listings in ${names.length} groups written to slot ${slot}, each read back and fingerprinted by the server, then switched in one step (previous copy kept in slot ${act.previous || "none"}) · refused ${refused} · days ${index.coverage?.firstDay} … ${index.coverage?.lastDay} · webhooks ${act.hooks ? `${act.hooks.sent || 0} delivered, ${act.hooks.failed || 0} failed, ${act.hooks.waiting || 0} waiting` : "not reported"}`);
  return { sent: true, listings: sentRows, refused };
}

/**
 * 🛟 A restore drill (14.12), read only: everything the release holds is downloaded into a separate, empty folder
 * and rebuilt from nothing — the index, every month it promises, every day and its fingerprint, the calendar, the
 * reading counts and the serving rows. It writes nothing to the release and nothing to the API. Counts and hashes
 * only in the log. Throws on the first thing that does not reproduce.
 */
export function restoreDrill({ workDir, repo, secret, log = console.log, run = gh }) {
  mkdirSync(workDir, { recursive: true });
  const assets = releaseAssets(repo, { run });
  if (!assets?.["index.enc"]) throw new Error("drill_no_memory");
  const index = open(fetchKept(repo, "index.enc", assets["index.enc"], workDir, { run }), secret);
  const months = Object.keys(index.shards).sort();
  const shards = [];
  for (const month of months) {
    const a = assets[`${month}.enc`];
    if (!a) throw new Error(`drill_month_missing:${month}`);
    const buf = fetchKept(repo, `${month}.enc`, a, workDir, { run });
    const fp = index.files?.[month];
    if (fp?.sha256 && fp.sha256 !== shaOf(buf)) throw new Error(`drill_fingerprint_differs:${month}`);
    const shard = open(buf, secret);
    const broken = brokenPromises(index.shards[month], shard);
    if (broken.length) throw new Error(`drill_day_differs:${month}:${broken[0]}`);
    if (JSON.stringify(shardIndex(shard)) !== JSON.stringify(index.shards[month])) throw new Error(`drill_index_differs:${month}`);
    shards.push(shard);
  }
  const cov = coverage(shards.map(shardIndex));
  for (const k of ["days", "readings", "firstDay", "lastDay"]) if (index.coverage && cov[k] !== index.coverage[k]) throw new Error(`drill_coverage_differs:${k}`);
  const rows = servingRows(shards);
  const groups = groupRows(rows);
  const digest = shaOf(Object.keys(groups).sort().map((g) => shaOf(groupText(groups[g]))).join("|"));
  // A sample of listings: the passport rebuilt from the restored files equals the row the API would serve.
  const ids = Object.keys(rows).sort();
  const sample = ids.filter((_, i) => i % Math.max(1, Math.floor(ids.length / 25)) === 0).slice(0, 25);
  for (const id of sample) {
    const p = passportOf(shards, id);
    if (p.firstSeenByRadar !== rows[id].f || p.lastSeenByRadar !== rows[id].l || p.daysRead !== rows[id].n) throw new Error("drill_passport_differs");
  }
  const prev = Object.keys(assets).filter((n) => /\.prev\.enc$/.test(n)).length;
  log(`memory restore drill: rebuilt from the release in a separate folder · months ${months.length} · days ${cov.days} · readings ${cov.readings} · listings ${ids.length} · calendar gaps ${cov.missingDays.length} · ${sample.length} sample passports equal · every month equals its index and its fingerprint · serving fingerprint ${digest.slice(0, 16)}… · previous copies kept beside: ${prev}`);
  return { ok: true, months: months.length, days: cov.days, readings: cov.readings, listings: ids.length, gaps: cov.missingDays.length, sample: sample.length, digest, previous: prev };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const repo = process.env.GITHUB_REPOSITORY || "hen63165-dotcom/likelink";
  const secret = process.env.MEMORY_KEY || process.env.AUTOPILOT_SECRET || "";
  try {
    if (process.argv[2] === "drill") {
      restoreDrill({ workDir: process.argv[3] || "memory-drill", repo, secret });
    } else if (process.argv[2] === "passport") {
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
