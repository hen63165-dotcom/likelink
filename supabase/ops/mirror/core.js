// 🪞 The second home of the radars' memory (operations, outside the frozen radars; the owner, 5.12: "the radar must
// always run smoothly and reliably; there is no such thing as dependency").
//
// Why: each radar keeps its whole memory as ONE encrypted file on a GitHub release — the main radar's state.enc
// (its readings, its sealed books, its open calls and the seed of its signing key), Radar V2's state-v2.enc and the
// hunter's hunter.enc. Nothing else holds them: if GitHub lost or refused those files, the sealed history and the
// radar's signing key would be gone for good. The mirror copies each of them, as GitHub serves it publicly, into a
// private bucket of the site's own database (Supabase: another company, another country), checks every byte against
// GitHub's own SHA-256 of the file, and keeps a few days and weeks of copies. Nothing is decrypted (the files stay
// sealed with the radars' own keys), nothing of the radars changes, and the radars never read the mirror: it is the
// copy a person restores from on the day GitHub's is gone.
//
// Pure: no network, no file. The server (index.ts) and the tests use the same rules.

export const MIRROR = Object.freeze({
  bucket: "ops-mirror",
  repo: "hen63165-dotcom/likelink",
  // The files that live only on GitHub. Radar V2's hourly backups are snapshots OF this database, so their second
  // home is GitHub already; they are not copied back here.
  files: Object.freeze([
    Object.freeze({ tag: "radar", name: "state.enc" }),
    Object.freeze({ tag: "radar-v2", name: "state-v2.enc" }),
    Object.freeze({ tag: "radar-v3", name: "hunter.enc" }),
    // 14.12 (the owner's memory directive: "a second independent home"): the hunter's permanent decision archive
    // and the product memory. The memory's month files are named by their month, so they are listed by a pattern;
    // the `.prev.enc` copies beside them are GitHub-side leftovers of a replace and are never mirrored.
    Object.freeze({ tag: "radar-v3", name: "decisions.enc" }),
    Object.freeze({ tag: "product-memory", name: "index.enc" }),
    Object.freeze({ tag: "product-memory", pattern: "^\\d{4}-(0[1-9]|1[0-2])\\.enc$" }),
  ]),
  tags: Object.freeze(["radar", "radar-v2", "radar-v3", "product-memory"]),
  maxCallsPerTick: 6,
  partBytes: 20 * 1024 * 1024, // the project's upload limit is 50 MB a file; the main radar's memory grows
  maxBytes: 250 * 1024 * 1024, // a file over this is refused (a wrong file, or the bucket would overfill)
  keepNewest: 3, // the newest copies
  keepWeeks: 4, // and the newest copy of each of the last weeks
  bucketCapBytes: 600 * 1024 * 1024, // the mirror never grows past this (the project's free storage is 1 GB)
});

/** Is this release file one the mirror copies? (an exact name, or a listed pattern of its own release) */
export const isListed = (tag, name, { mirror = MIRROR } = {}) => typeof name === "string" && name.length <= 60 && mirror.files.some((f) => f.tag === tag && (f.name ? f.name === name : new RegExp(f.pattern).test(name)));

const DIGEST = /^sha256:[0-9a-f]{64}$/;
const STAMP = /^\d{8}T\d{4}Z-[0-9a-f]{12}$/;

/** The public address GitHub serves a release file at (the only address the mirror ever downloads). */
export const sourceUrl = (tag, name, { repo = MIRROR.repo } = {}) => `https://github.com/${repo}/releases/download/${tag}/${name}`;

/** A request to mirror one file, checked: only the listed files, from their own public address, with GitHub's digest. */
export function checkRequest(body = {}, { mirror = MIRROR } = {}) {
  const { tag, name, digest, size, updated } = body || {};
  if (!isListed(tag, name, { mirror })) return { ok: false, why: "not_listed" };
  if (!DIGEST.test(String(digest || ""))) return { ok: false, why: "bad_digest" };
  if (!Number.isSafeInteger(size) || size <= 0 || size > mirror.maxBytes) return { ok: false, why: "bad_size" };
  const at = Date.parse(String(updated || ""));
  if (!Number.isFinite(at)) return { ok: false, why: "bad_updated" };
  return { ok: true, tag, name, digest, size, updated: new Date(at).toISOString(), url: sourceUrl(tag, name, { repo: mirror.repo }) };
}

/** The folder of one copy: <tag>/<name>/<YYYYMMDDTHHMMZ of GitHub's update>-<first 12 hex of its SHA-256>. */
export function copyFolder(req) {
  const d = new Date(req.updated).toISOString();
  const stamp = `${d.slice(0, 4)}${d.slice(5, 7)}${d.slice(8, 10)}T${d.slice(11, 13)}${d.slice(14, 16)}Z-${req.digest.slice(7, 19)}`;
  return `${req.tag}/${req.name}/${stamp}`;
}

/** The parts a file of `size` bytes is cut into: [start, end) ranges of at most `partBytes`. */
export function partPlan(size, { partBytes = MIRROR.partBytes } = {}) {
  const out = [];
  for (let start = 0, i = 1; start < size; start += partBytes, i++) out.push({ name: `part-${String(i).padStart(2, "0")}`, start, end: Math.min(size, start + partBytes) });
  return out;
}

/** The manifest written beside the parts (what a person restoring needs, and what the read-back checks). */
export function manifestOf(req, parts, { at = new Date().toISOString() } = {}) {
  return { v: 1, kind: "likelink-ops-mirror", tag: req.tag, name: req.name, source: req.url, githubDigest: req.digest, size: req.size, githubUpdated: req.updated, mirroredAt: at, parts: parts.map((p) => ({ name: p.name, size: p.size, sha256: p.sha256 })), restore: "concatenate the parts in order; the result's SHA-256 is githubDigest" };
}

/** The read-back: every part stored at its own size, and the sizes adding up to the file. */
export function readBackOk(manifest, listed = []) {
  const size = new Map(listed.filter((o) => o && o.name).map((o) => [o.name, Number(o.metadata?.size ?? o.size)]));
  const each = manifest.parts.every((p) => size.get(p.name) === p.size);
  const total = manifest.parts.reduce((t, p) => t + p.size, 0) === manifest.size;
  return each && total && size.has("manifest.json");
}

/** ISO week key of a copy (from its folder's stamp). */
const weekOf = (stamp) => {
  const d = new Date(Date.UTC(+stamp.slice(0, 4), +stamp.slice(4, 6) - 1, +stamp.slice(6, 8)));
  const day = (d.getUTCDay() + 6) % 7;
  d.setUTCDate(d.getUTCDate() - day + 3);
  const firstThursday = new Date(Date.UTC(d.getUTCFullYear(), 0, 4));
  const week = 1 + Math.round(((d - firstThursday) / 86_400_000 - 3 + ((firstThursday.getUTCDay() + 6) % 7)) / 7);
  return `${d.getUTCFullYear()}-W${String(week).padStart(2, "0")}`;
};

/**
 * Which copies of one file stay: the newest `keepNewest`, and the newest copy of each of the last `keepWeeks` weeks.
 * Folders that are not copies (another shape of name) are never touched. Returns { keep, drop } (folder stamps).
 */
export function retention(stamps = [], { keepNewest = MIRROR.keepNewest, keepWeeks = MIRROR.keepWeeks, complete = null } = {}) {
  const all = [...new Set(stamps.filter((s) => STAMP.test(String(s))))].sort().reverse();
  // 15.12 (a cut mid-write, and two runs at once): a folder whose manifest is not stored is NOT a copy. It never
  // counts toward the newest copies or a week's copy (else three cut writes could push every good copy out), and it
  // is never deleted here either (it may be a parallel run still writing; a person decides). Without `complete`
  // every copy-shaped folder counts, as before.
  const done = complete == null ? null : new Set(complete);
  const copies = done ? all.filter((s) => done.has(s)) : all;
  const partial = done ? all.filter((s) => !done.has(s)) : [];
  const keep = new Set(copies.slice(0, keepNewest));
  const weeks = [];
  for (const s of copies) {
    const w = weekOf(s);
    if (weeks.includes(w)) continue;
    weeks.push(w);
    if (weeks.length <= keepWeeks) keep.add(s);
  }
  return { keep: copies.filter((s) => keep.has(s)), drop: copies.filter((s) => !keep.has(s)), partial };
}

/** The stamps whose folder holds its manifest (a copy that finished; the manifest is written after every part). */
export function completeStamps(folders = {}) {
  return Object.entries(folders).filter(([, names]) => Array.isArray(names) && names.some((n) => (typeof n === "string" ? n : n?.name) === "manifest.json")).map(([s]) => s);
}

/** Lower-case hex of a byte digest. */
export const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
