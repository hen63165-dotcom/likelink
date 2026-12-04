// 🗄️ The radar's point-in-time vault (the owner, 3.12: "PIT vault", phase A item 6). After every main run of the
// existing radar ("Trend radar"), its encrypted state exactly as that run uploaded it is copied, never
// opened, to the `radar-vault` pre-release under its day and the first 12 hex of its SHA-256, and an append-only
// index records each copy. This job holds no key: it only checks that a file is sealed (the LLRS header) before it
// keeps it, so a plaintext file is never archived. A copy that already exists (same digest) is skipped, so a rerun
// changes nothing. Reads the radar's releases; writes only to its own.
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

export const VAULT = "radar-vault";
export const SOURCES = Object.freeze([
  { kind: "v1-state", release: "radar", asset: "state.enc" },
]);
// (The second radar keeps its own hourly encrypted snapshot of its sealed book; its run state joins this vault
// after the freeze, with its own file list, so nothing of it is touched now.)
const SEALED = Buffer.from("LLRS");

/** The vault name for one copy: kind, the UTC day the source was uploaded, and 12 hex of its SHA-256. */
export const vaultName = (kind, updatedAt, sha256) => `${kind}-${String(updatedAt).slice(0, 10)}-${String(sha256).slice(0, 12)}.enc`;

/** Which sources still need a copy: a sealed file whose digest the vault does not hold yet. */
export function planCopies(found, vaultAssets = [], index = []) {
  const have = new Set([...vaultAssets, ...index.map((e) => e.file)]);
  const out = [];
  for (const f of found) {
    if (!f || !f.sealed || !/^[0-9a-f]{64}$/.test(String(f.sha256 || ""))) continue;
    const file = vaultName(f.kind, f.updatedAt, f.sha256);
    const sameDigest = [...have].some((n) => n.startsWith(`${f.kind}-`) && n.endsWith(`-${f.sha256.slice(0, 12)}.enc`));
    if (!sameDigest) out.push({ ...f, file });
  }
  return out;
}

/** The index only grows: entries already there are kept as they are, new ones appended once. */
export function appendIndex(index = [], entries = []) {
  const seen = new Set(index.map((e) => e.file));
  return [...index, ...entries.filter((e) => e && !seen.has(e.file) && seen.add(e.file))];
}

const gh = (args, opts = {}) => execFileSync("gh", args, { encoding: opts.binary ? "buffer" : "utf8", stdio: ["ignore", "pipe", "pipe"], maxBuffer: 1 << 30, ...opts });
const repo = process.env.GITHUB_REPOSITORY || "hen63165-dotcom/likelink";

function releaseAssets(tag) {
  try { return JSON.parse(gh(["api", `repos/${repo}/releases/tags/${tag}`, "--jq", "[.assets[] | {id, name, size, updated_at}]"])); } catch { return null; }
}

async function main() {
  const dir = join(process.env.RUNNER_TEMP || ".", "radar-vault");
  mkdirSync(dir, { recursive: true });
  if (!releaseAssets(VAULT)) {
    gh(["release", "create", VAULT, "--repo", repo, "--prerelease", "--title", "Radar vault (encrypted point-in-time copies)", "--notes", "Daily copies of the radar's encrypted states, exactly as each main run uploaded them. Never opened here; index.json lists each copy with its SHA-256."]);
  }
  const vault = releaseAssets(VAULT) || [];
  let index = [];
  if (vault.some((a) => a.name === "index.json")) {
    gh(["release", "download", VAULT, "--repo", repo, "--pattern", "index.json", "--dir", dir, "--clobber"]);
    try { index = JSON.parse(readFileSync(join(dir, "index.json"), "utf8")); } catch { index = []; }
    if (!Array.isArray(index)) index = [];
  }
  const found = [];
  for (const s of SOURCES) {
    const meta = (releaseAssets(s.release) || []).find((a) => a.name === s.asset);
    if (!meta) { console.log(`${s.kind}: ${s.release}/${s.asset} not found`); continue; }
    const to = join(dir, `${s.kind}.src`);
    gh(["release", "download", s.release, "--repo", repo, "--pattern", s.asset, "--output", to, "--clobber"]);
    const buf = readFileSync(to);
    const sealed = buf.subarray(0, 4).equals(SEALED);
    const sha256 = createHash("sha256").update(buf).digest("hex");
    console.log(`${s.kind}: ${buf.length} bytes, sealed ${sealed}, sha256 ${sha256.slice(0, 12)}…, uploaded ${meta.updated_at}`);
    if (!sealed) { process.exitCode = 1; console.log(`${s.kind}: not sealed, never archived`); continue; }
    found.push({ ...s, path: to, size: buf.length, sha256, sealed, updatedAt: meta.updated_at });
  }
  const todo = planCopies(found, vault.map((a) => a.name), index);
  const entries = [];
  for (const c of todo) {
    const named = join(dir, c.file);
    writeFileSync(named, readFileSync(c.path));
    gh(["release", "upload", VAULT, named, "--repo", repo]);
    entries.push({ file: c.file, kind: c.kind, source: `${c.release}/${c.asset}`, sha256: c.sha256, size: c.size, sourceUpdatedAt: c.updatedAt, copiedAt: new Date().toISOString(), run: process.env.GITHUB_RUN_ID || null });
    console.log(`copied ${c.file}`);
  }
  if (entries.length) {
    const next = appendIndex(index, entries);
    writeFileSync(join(dir, "index.json"), `${JSON.stringify(next, null, 1)}\n`);
    gh(["release", "upload", VAULT, join(dir, "index.json"), "--repo", repo, "--clobber"]);
  }
  console.log(`vault: ${entries.length} new, ${index.length + entries.length} in the index`);
}

if (import.meta.url === `file://${process.argv[1]}` && existsSync(process.argv[1])) {
  main().catch((e) => { console.error(`vault: ${e.message}`); process.exit(1); });
}
