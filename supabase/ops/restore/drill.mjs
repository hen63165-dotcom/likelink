// 🛟 The full restore drill (the owner, 14.12: "a full restore in an isolated environment, including decryption and
// verification against the source; reading an encrypted file alone is not a full restore").
//   node supabase/ops/restore/drill.mjs <empty work folder>
// On a runner, in a folder of its own, for EVERY memory file GitHub's listings promise:
//   1. the copy is downloaded FROM THE SECOND HOME (the private bucket, through the function ops-restore-read),
//      part by part; every part's size and SHA-256 must equal the copy's manifest;
//   2. the same file is downloaded from the source (GitHub's public address) and the two are compared byte by byte,
//      and with the SHA-256 GitHub lists now;
//   3. the SECOND HOME's bytes are opened with the file's own key, and what is inside is checked (the radars'
//      states: every JSON file in them parses; the product memory: every month the restored index promises is
//      there with the index's own fingerprint).
// It opens each file with the radars' OWN open functions, imported read only (no line of a radar is changed, and
// no radar loads this file); it lives with the operations code, outside the site and outside every radar.
// It writes nothing to GitHub, to the bucket or to any radar; counts and short hashes only in the log, never a
// name inside a state. From main it reports what it proved to the owner's control view. Exit 1 when any file fails.
import { createHash } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { MIRROR, isListed } from "../mirror/core.js";

const sha = (b) => createHash("sha256").update(b).digest("hex");

/** Pure: the files to restore, from GitHub's own listings ({ tag: assets[] }). An unread listing is an error, never "none". */
export function expectedFiles(listings) {
  const out = [];
  for (const tag of MIRROR.tags) {
    const assets = listings?.[tag];
    if (!Array.isArray(assets)) throw new Error(`listing_unread:${tag}`);
    for (const a of assets) if (isListed(tag, a.name)) out.push({ tag, name: a.name, digest: String(a.digest || "").replace(/^sha256:/, ""), size: a.size, updated: a.updated_at || null });
  }
  if (!out.length) throw new Error("nothing_expected");
  return out.sort((a, b) => `${a.tag}/${a.name}`.localeCompare(`${b.tag}/${b.name}`));
}

/** Pure: one file's verdict from the bytes of both homes and what opening found. */
export function judgeFile(f, { mirrorBytes, sourceBytes, parts = [], opened = null }) {
  const partsOk = parts.length > 0 && parts.every((p) => p.ok);
  const digest = mirrorBytes ? sha(mirrorBytes) : null;
  const bytesEqualSource = !!mirrorBytes && !!sourceBytes && mirrorBytes.length === sourceBytes.length && mirrorBytes.equals(sourceBytes);
  const equalsListed = !!digest && digest === f.digest;
  return { tag: f.tag, name: f.name, digest, size: mirrorBytes?.length ?? null, partsOk, bytesEqualSource, equalsListed, behindSource: !!digest && !!sourceBytes && !bytesEqualSource, opened: opened?.opened === true, checked: opened?.checked === true, inside: opened?.inside || null, ok: partsOk && bytesEqualSource && equalsListed && opened?.opened === true && opened?.checked === true };
}

/** Pure: the product memory's cross-check — every month the restored index promises is restored, with its fingerprint. */
export function memoryPromises(index, monthSha) {
  const months = Object.keys(index?.shards || {}).sort();
  const absent = months.filter((m) => !monthSha[m]);
  const differs = months.filter((m) => monthSha[m] && index.files?.[m]?.sha256 && index.files[m].sha256 !== monthSha[m]);
  return { months: months.length, absent, differs, ok: months.length > 0 && !absent.length && !differs.length };
}

/** How each file opens (injected in tests). Returns { opened, checked, inside } and never the contents. */
export async function openers(env = process.env) {
  const { openAny, stateKeys, open } = await import("../../../scripts/catalog/radar-state.mjs");
  const { v2Keys } = await import("../../../scripts/radar-v2/state.mjs");
  const vault = await import("../../../memory/lib/vault.js");
  const jsonFiles = (files) => { const names = Object.keys(files); let bad = 0; for (const n of names) if (/\.json$/.test(n)) { try { JSON.parse(files[n]); } catch { bad += 1; } } return { opened: true, checked: names.length > 0 && bad === 0, inside: { files: names.length, unparsed: bad } }; };
  const memorySecret = env.MEMORY_KEY || env.AUTOPILOT_SECRET || "";
  return {
    state: (buf) => jsonFiles(openAny(buf, stateKeys(env)).files),
    v2: (buf) => { let last = null; for (const k of v2Keys(env)) { try { return jsonFiles(open(buf, k.key)); } catch (e) { last = e; } } throw last || new Error("no_key"); },
    memory: (buf) => vault.open(buf, memorySecret),
  };
}

const get = async (url, init, fetchImpl) => { const r = await fetchImpl(url, { ...init, signal: AbortSignal.timeout(180_000) }); if (!r.ok) throw new Error(`http_${r.status}`); return r; };

export async function drill({ workDir, env = process.env, fetchImpl = fetch, log = console.log, open = null } = {}) {
  mkdirSync(workDir, { recursive: true });
  const started = Date.now();
  const repo = MIRROR.repo, secret = env.AUTOPILOT_SECRET || "", fn = env.OPS_MIRROR_URL || "";
  if (!secret || !fn) throw new Error("drill_needs_the_machine_secret_and_the_mirror_address");
  const o = open || (await openers(env));
  const gh = { headers: { accept: "application/vnd.github+json", "user-agent": "likelink-restore-drill", ...(env.GH_TOKEN ? { authorization: `Bearer ${env.GH_TOKEN}` } : {}) } };
  const listings = {};
  for (const tag of MIRROR.tags) listings[tag] = (await (await get(`https://api.github.com/repos/${repo}/releases/tags/${tag}`, gh, fetchImpl)).json()).assets;
  const files = expectedFiles(listings);
  const out = [], monthSha = {};
  let index = null;
  for (const f of files) {
    let v;
    try {
      const copy = await (await get(fn, { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${secret}` }, body: JSON.stringify({ tag: f.tag, name: f.name }) }, fetchImpl)).json();
      const parts = [], bufs = [];
      for (const p of copy.parts) { const b = Buffer.from(await (await get(p.url, {}, fetchImpl)).arrayBuffer()); bufs.push(b); parts.push({ ok: b.length === p.size && sha(b) === p.sha256 }); }
      const mirrorBytes = Buffer.concat(bufs);
      writeFileSync(join(workDir, `${f.tag}--${f.name}`), mirrorBytes);
      const sourceBytes = Buffer.from(await (await get(`https://github.com/${repo}/releases/download/${f.tag}/${f.name}`, { redirect: "follow" }, fetchImpl)).arrayBuffer());
      let opened = { opened: false, checked: false };
      try {
        if (f.tag === "product-memory") {
          const value = o.memory(mirrorBytes);
          if (f.name === "index.enc") { index = value; opened = { opened: true, checked: !!value?.shards && Object.keys(value.shards).length > 0, inside: { months: Object.keys(value?.shards || {}).length } }; }
          else { monthSha[f.name.replace(/\.enc$/, "")] = sha(mirrorBytes); opened = { opened: true, checked: !!value && typeof value === "object", inside: {} }; }
        } else opened = f.tag === "radar-v2" ? o.v2(mirrorBytes) : o.state(mirrorBytes);
      } catch { opened = { opened: false, checked: false }; }
      v = judgeFile(f, { mirrorBytes, sourceBytes, parts, opened });
    } catch (e) {
      v = { tag: f.tag, name: f.name, digest: null, listed: f.digest, ok: false, partsOk: false, bytesEqualSource: false, equalsListed: false, opened: false, checked: false, error: String(e.message).slice(0, 40) };
    }
    out.push(v);
    log(`restore drill: ${v.tag}/${v.name} · ${v.ok ? "OK" : "FAILED"} · from the second home ${v.size ?? "?"} bytes · parts ${v.partsOk ? "equal their manifest" : "DIFFER"} · bytes ${v.bytesEqualSource ? "equal the source" : v.behindSource ? "DIFFER from the source (the source was replaced since the copy, or the copy is wrong)" : "not compared"} · opened with its key: ${v.opened ? "yes" : "NO"} · contents checked: ${v.checked ? "yes" : "NO"}${v.inside ? ` · ${JSON.stringify(v.inside)}` : ""}${v.error ? ` · ${v.error}` : ""} · sha256 ${String(v.digest || "").slice(0, 12)}`);
  }
  // The memory's own promise, from the RESTORED index: a month missing from the second home fails the index's row.
  const mem = index ? memoryPromises(index, monthSha) : { ok: false, months: 0, absent: [], differs: [] };
  const idx = out.find((v) => v.tag === "product-memory" && v.name === "index.enc");
  if (idx) { idx.checked = idx.checked && mem.ok; idx.ok = idx.ok && mem.ok; }
  log(`restore drill: the product memory's index promises ${mem.months} month(s) · absent from the second home ${mem.absent.length} · fingerprint differs ${mem.differs.length}`);
  const ok = out.length > 0 && out.every((v) => v.ok);
  log(`restore drill: ${out.filter((v) => v.ok).length} of ${out.length} file(s) restored from the second home, equal to the source and opened with their keys → ${ok ? "PROVEN for these versions" : "NOT PROVEN"}`);
  // How long a real restore took, and the newest point it can restore to (the copy of the latest source version).
  const seconds = Math.round((Date.now() - started) / 1000);
  const point = files.map((f) => f.updated).filter(Boolean).sort().at(-1) || null;
  const cov = index?.coverage || null;
  const memory = cov ? { days: cov.days ?? null, readings: cov.readings ?? null, firstDay: cov.firstDay || null, lastDay: cov.lastDay || null, gaps: Array.isArray(cov.missingDays) ? cov.missingDays.length : null } : null;
  log(`restore drill: took ${seconds} second(s) · newest point that can be restored: ${point || "unknown"}${memory ? ` · the restored memory: ${memory.days} day(s) from ${memory.firstDay} to ${memory.lastDay}, ${memory.readings} reading(s), calendar gaps ${memory.gaps}` : ""}`);
  return { ok, files: out, seconds, point, memory };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  try {
    const res = await drill({ workDir: process.argv[2] || "restore-drill" });
    const url = process.env.RESTORE_STATUS_URL;
    if (url) {
      const r = await fetch(url, { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${process.env.AUTOPILOT_SECRET}` }, body: JSON.stringify({ run: process.env.GITHUB_RUN_ID, seconds: res.seconds, point: res.point, memory: res.memory, files: res.files.map((f) => ({ tag: f.tag, name: f.name, digest: f.digest || f.listed || "000000000000", bytesEqualSource: f.bytesEqualSource, opened: f.opened, checked: f.checked })) }), signal: AbortSignal.timeout(20_000) });
      console.log(`restore drill: reported to the control view (${r.status})`);
    } else console.log("restore drill: not reported (a branch run)");
    process.exit(res.ok ? 0 : 1);
  } catch (e) { console.log(`::error title=Restore drill::${String(e.message).slice(0, 120)}`); process.exit(1); }
}
