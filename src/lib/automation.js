// Our own automated checks spare the cloud (the owner, 3.12: the free plan's 5 GB of egress).
//
// Supabase's logs for 2–3.12 (≈16 hours, reads of the 1 MB product list): 211 by headless browsers
// (checks run from Claude sessions and workflows, Vercel's deployment screenshots), 121 by builds,
// 16 by real visitors and search crawlers. A headless browser therefore reads the copy shipped with
// the build (public/snapshot/kv.json) and the radar's public file instead of the cloud. Real
// visitors and search crawlers are unchanged. `?cloud=1` (kept for the tab) lets a check exercise
// the live path on purpose, as the check after every deployment does.

const HEADLESS = /HeadlessChrome/i;
// Search engines render with headless Chromium too; they must index the live catalog, never the copy.
const SEARCH_CRAWLER = /googlebot|google-inspectiontool|storebot-google|bingbot|bingpreview|applebot|duckduckbot|yandex|baiduspider/i;
const FORCE_KEY = "ll.cloud";

/** True for Playwright, Selenium, Puppeteer and headless Chrome; never for a search crawler. */
export function automatedBrowser(nav = typeof navigator === "undefined" ? null : navigator) {
  try {
    if (!nav) return false;
    const ua = String(nav.userAgent || "");
    if (SEARCH_CRAWLER.test(ua)) return false;
    return nav.webdriver === true || HEADLESS.test(ua);
  } catch {
    return false;
  }
}

/** `?cloud=1` in the address (remembered for the tab): the live path, on purpose. */
export function cloudForced(loc = typeof location === "undefined" ? null : location, store = sessionStore()) {
  try {
    const asked = new URLSearchParams(String(loc?.search || "")).get("cloud") === "1";
    if (asked) { try { store?.setItem(FORCE_KEY, "1"); } catch { /* private mode: this page only */ } return true; }
    return store?.getItem(FORCE_KEY) === "1";
  } catch {
    return false;
  }
}

function sessionStore() {
  try { return typeof sessionStorage === "undefined" ? null : sessionStorage; } catch { return null; }
}

/** An automated browser that did not ask for the live path: it reads the copy and the public files. */
export function sparesCloud(nav, loc, store) {
  return automatedBrowser(nav) && !cloudForced(loc, store);
}
