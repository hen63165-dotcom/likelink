// 🗄️ Radar V2's hourly snapshot (Actions → "Radar V2 sentinel", every hour, main only; the owner, 29.11).
// Asks the radar-v2 function for one encrypted, signed snapshot (radar-v2/edge/backup.js), checks the
// file's SHA-256 against the function's own record, puts the file on the repository's `radar-v2-backups`
// release (outside the database), marks it stored, then keeps the clean history — the newest 48 and one a
// day for 30 days — and marks what was let go. The file is never printed; the log line has its name, size
// and counts per part only.
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { BACKUP, NAME_RE, prunePlan } from "../../radar-v2/edge/backup.js";

const FN = process.env.V2_FUNCTION_URL || "https://vjitiuirqfysexsxdxqx.supabase.co/functions/v1/radar-v2";
const REPO = process.env.GITHUB_REPOSITORY || BACKUP.repo;
const gh = (args) => execFileSync("gh", args, { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], maxBuffer: 64 * 1024 * 1024 });

async function call(secret, path, body = {}) {
  try {
    const r = await fetch(`${FN}${path}`, { method: "POST", headers: { authorization: `Bearer ${secret}`, "content-type": "application/json" }, body: JSON.stringify(body) });
    let data = null;
    try { data = await r.json(); } catch { data = null; }
    return { status: r.status, data };
  } catch {
    return { status: 0, data: null };
  }
}

/** The release's snapshot files: [{ id, name, at }]. */
function releaseAssets() {
  const rel = JSON.parse(gh(["api", `repos/${REPO}/releases/tags/${BACKUP.release}`, "--jq", "{id: .id}"]));
  const lines = gh(["api", "--paginate", `repos/${REPO}/releases/${rel.id}/assets?per_page=100`, "--jq", ".[] | [.id, .name, .created_at] | @tsv"]).trim();
  return lines ? lines.split("\n").map((l) => { const [id, name, at] = l.split("\t"); return { id, name, at }; }) : [];
}

export async function main(secret = process.env.AUTOPILOT_SECRET || "") {
  if (secret.length < 8) { console.log("backup: not run (no machine secret)"); return 0; }
  const made = await call(secret, "/api/v2/backup/make");
  const d = made.data || {};
  if (made.status !== 200 || typeof d.file !== "string" || !NAME_RE.test(String(d.name || ""))) {
    console.log(`backup: the function made no snapshot (HTTP ${made.status}${d.error ? ` ${d.error}` : ""})`);
    return 1;
  }
  if (createHash("sha256").update(d.file).digest("hex") !== d.sha256) {
    console.log("backup: the file's SHA-256 differs from the function's record; nothing was stored");
    return 1;
  }
  const path = join(mkdtempSync(join(tmpdir(), "v2b-")), d.name);
  writeFileSync(path, d.file);
  // The release is made once, as a pre-release, so it never shows as the repository's latest release.
  try { gh(["release", "view", BACKUP.release, "--repo", REPO, "--json", "tagName"]); } catch {
    gh(["release", "create", BACKUP.release, "--repo", REPO, "--prerelease", "--title", "Radar V2 · hourly encrypted backups", "--notes",
      "Encrypted (AES-256-GCM) and signed (Ed25519) hourly snapshots of Radar V2's sealed book, vault settings and subscriptions, made by the radar-v2 function and readable only with its key. Kept: the newest 48 and one a day for 30 days. A restore runs from the command room and only adds rows that are missing."]);
  }
  gh(["release", "upload", BACKUP.release, path, "--repo", REPO, "--clobber"]);
  const stored = await call(secret, "/api/v2/backup/stored", { id: d.id, sha256: d.sha256 });
  if (stored.status !== 200) { console.log(`backup: ${d.name} is on the release, but the record was not marked stored (HTTP ${stored.status})`); return 1; }

  // The clean history.
  const assets = releaseAssets();
  const byName = new Map(assets.map((a) => [a.name, a]));
  const { keep, drop } = prunePlan(assets, { now: Date.now() });
  const gone = [];
  for (const n of drop) {
    try { gh(["api", "-X", "DELETE", `repos/${REPO}/releases/assets/${byName.get(n).id}`]); gone.push(n); } catch { /* tried again next hour */ }
  }
  for (let i = 0; i < gone.length; i += 200) await call(secret, "/api/v2/backup/pruned", { names: gone.slice(i, i + 200) });
  const parts = Object.entries(d.counts || {}).filter(([, n]) => n > 0).map(([k, n]) => `${k} ${n}`).join(", ") || "empty";
  console.log(`backup: ${d.name} · ${d.size} bytes · ${parts} · stored on ${BACKUP.release} · history: ${keep.length} kept, ${gone.length} let go`);
  return 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) process.exit(await main());
