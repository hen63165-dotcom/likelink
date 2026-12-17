// 🌐 The big public rows, read once per change (16.12, after the 402 of 15–16.12: every visit read the 1 MB
// product list from the database). A visit first asks the database only for the row's version (`updated_at`,
// a few bytes). When the build's CDN copy (/kv/<key>.json, written by scripts/catalog/live-catalog.mjs) or this
// browser's own copy carries that same version, it is used; otherwise the row is read in full as before and kept.
// Never an older row than the database's: a copy is used only when its version equals the one just asked.
// Public, allowlisted rows only (the same rows the anon key already reads); nothing private is stored.
export const BIG_PUBLIC_KEYS = Object.freeze(["marketplace:products", "marketplace:marketers"]);
export const cdnPathOf = (key) => `/kv/${key.replace(/[^a-z0-9]+/gi, "-")}.json`;
const LS = (key) => `ll.kv.${key}`;

function readLocal(key, ls) {
  try { const d = JSON.parse(ls?.getItem(LS(key)) || "null"); return d && typeof d.v === "string" ? d : null; } catch { return null; }
}
function writeLocal(key, v, value, ls) {
  try { ls?.setItem(LS(key), JSON.stringify({ v, value })); } catch { /* full or blocked storage: the next visit asks again */ }
}

/**
 * probe(): the row's version string, null when the row is missing; throws on a failed read.
 * full(): { value, v } read from the database; throws on a failed read.
 * cdn(path): the parsed CDN copy or null. Returns { value, from } or null for a missing row.
 */
export async function versionedRead(key, { probe, full, cdn, ls = globalThis.localStorage } = {}) {
  const v = await probe();
  if (v === null) return null;
  const mine = readLocal(key, ls);
  if (mine?.v === v) return { value: mine.value, from: "browser" };
  try {
    const c = await cdn(cdnPathOf(key));
    if (c && c.key === key && c.v === v && typeof c.value === "string") { writeLocal(key, v, c.value, ls); return { value: c.value, from: "cdn" }; }
  } catch { /* the CDN copy is a saving, never a requirement */ }
  const r = await full();
  if (r?.value === undefined || r?.value === null) return null;
  if (typeof r.v === "string") writeLocal(key, r.v, r.value, ls);
  return { value: r.value, from: "database" };
}
