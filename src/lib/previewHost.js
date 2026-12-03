// Which Vercel preview addresses stay where they are (the owner, 3.12: "a preview link that stays on the long
// address instead of jumping to the old site"). Production is the one surface for customers, so an old,
// immutable deployment address (likelink2-<hash>-….vercel.app) still moves to it: a shared link to a stale build
// never shows stale code. Three kinds stay:
//   - every address of a bundle Vercel built as a preview (VERCEL_ENV=preview at build time): the version under
//     review, on its long deployment address or its branch address;
//   - a branch address (likelink2-git-<branch>-….vercel.app): Vercel points it at the branch's newest build;
//   - any preview opened with ?preview=1, remembered for the tab, so a reviewer can open one exact deployment.
export const PRODUCTION_HOST = "likelink2.vercel.app";
const KEEP = "ll.preview";

export function isPreviewHost(host) {
  const h = String(host || "").toLowerCase();
  return h.endsWith(".vercel.app") && h !== PRODUCTION_HOST && h.startsWith("likelink2-");
}

export function isBranchHost(host) {
  return isPreviewHost(host) && String(host).toLowerCase().startsWith("likelink2-git-");
}

/** The production address to move to, or null to stay. `loc` is window.location; `store` is sessionStorage. */
export function previewRedirect(loc, store = null, { buildEnv = "" } = {}) {
  const host = loc?.hostname || "";
  if (!isPreviewHost(host) || isBranchHost(host) || buildEnv === "preview") return null;
  let keep = false;
  try {
    keep = new URLSearchParams(loc.search || "").has("preview");
    if (keep) store?.setItem(KEEP, "1");
    else keep = store?.getItem(KEEP) === "1";
  } catch { /* storage closed: only the address decides */ }
  if (keep) return null;
  return `https://${PRODUCTION_HOST}${loc.pathname || "/"}${loc.search || ""}${loc.hash || ""}`;
}
