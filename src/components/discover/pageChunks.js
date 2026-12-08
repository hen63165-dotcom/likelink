// AURA phase 1: the heavy public pages load as their own chunks (React.lazy), so the home, the
// shop and a product page open without the radar's, the magic button's or the ledger's code.
// One loader per page; a loader called twice returns the same promise (the browser asks once).
// preloadRoute starts a page's chunk ahead of the click: on hover/touch/focus of a link to it,
// when the browser is idle, and in parallel with the public site's own chunk on a first visit.

const LOADERS = Object.freeze({
  radar: () => import("./radar.jsx"),
  radarPro: () => import("./radarPro.jsx"),
  magic: () => import("./magic.jsx"),
  join: () => import("./join.jsx"),
  status: () => import("./status.jsx"),
  ledger: () => import("./openLedger.jsx"),
});

/** The route types whose page is its own chunk. */
export const LAZY_PAGE_TYPES = Object.freeze(Object.keys(LOADERS));

const started = new Map();

/** The page module for a route type (once), or null for a page inside the public site's chunk. */
export function loadPage(type) {
  const load = LOADERS[type];
  if (!load) return null;
  if (!started.has(type)) {
    // A failed download is forgotten, so the next try (or React's retry) asks again.
    const p = load().catch((err) => { started.delete(type); throw err; });
    started.set(type, p);
  }
  return started.get(type);
}

/** Start a page's chunk without waiting for it; never throws. */
export function preloadRoute(type) {
  const p = loadPage(type);
  if (p) p.catch(() => {});
  return Boolean(p);
}

/** A lazy component from one named export of a page module. */
export function pageExport(type, name) {
  return () => loadPage(type).then((m) => ({ default: m[name] }));
}

/** Whether the visitor asked to save data (then nothing is fetched ahead of a click). */
export function savesData(nav = typeof navigator !== "undefined" ? navigator : null) {
  const c = nav?.connection;
  return Boolean(c && (c.saveData || /(^|-)2g$/.test(String(c.effectiveType || ""))));
}
