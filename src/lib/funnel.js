// First-party funnel events (marketplace:funnel, append-only, server-only read).
// Only real browser actions are recorded: automated browsers never write, and a
// failed write never blocks the user. The write policy keeps known fields only.
import { storage } from "./storage.js";
import { landingAttribution } from "./attribution.js";

export const FUNNEL_KEY = "marketplace:funnel";
export const FUNNEL_TYPES = Object.freeze(["studio_cta", "signup_completed", "signup_confirm_sent", "login_completed", "landing", "magic_check", "page"]);

// Search crawlers and link-preview bots run pages too; they are not visitors.
// (Pinterest's, Telegram's and Instagram's in-app browsers are real people:
// their fetchers are "…bot" and match on that, the apps themselves never do.)
export const BOT_UA = /bot\b|bot\/|crawl|spider|slurp|facebookexternalhit|embedly|headlesschrome|lighthouse|pagespeed|bingpreview/i;
const isAutomated = () => {
  try {
    if (typeof navigator === "undefined") return false;
    return navigator.webdriver === true || BOT_UA.test(String(navigator.userAgent || ""));
  } catch { return false; }
};
const rid = () => `f_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;

/** Record one funnel step. Never throws. */
export async function trackFunnel(type, place = "", extra = {}) {
  if (!FUNNEL_TYPES.includes(type) || isAutomated()) return false;
  let attr = {};
  try { attr = landingAttribution() || {}; } catch { attr = {}; }
  const ev = { id: rid(), type, ts: Date.now(), place: String(place || "").slice(0, 60), ...attr };
  // Which of the site's own addresses the visitor is on (15.12: likelink.ai beside the old address); never any other host.
  try { const h = String(window.location.hostname || ""); if (SITE_HOSTS.includes(h)) ev.host = h; } catch { /* no window */ }
  // The crowd sensor (src/lib/growth/crowdSensor.js): a magic check may carry the item number
  // (once per item per browser session), never anything about the person.
  if (type === "magic_check" && /^\d{6,20}$/.test(String(extra?.item || ""))) ev.item = String(extra.item);
  // The lens (src/lib/growth/lens.js): the kind a screenshot looks like, once per kind per session; never the picture.
  if (type === "magic_check" && /^[a-z0-9-]{3,48}$/.test(String(extra?.kind || ""))) ev.kind = String(extra.kind);
  try {
    await storage.set(FUNNEL_KEY, JSON.stringify([ev]), true, { anonymous: true });
    return true;
  } catch {
    return false;
  }
}

export const VISIT_FLAG = "ll_visit";

// The site's own addresses (src/lib/siteHosts.js and the canonical one); the write policy keeps the same list.
export const SITE_HOSTS = Object.freeze(["likelink.ai", "www.likelink.ai", "likelink2.vercel.app", "hen63165-dotcom.github.io"]);

/**
 * The section of a path the owner reads use of (15.12, the owner: "measure the real use of the radar"): until then
 * only the first page of a visit was recorded, so a visitor who came in on the home and went on to the radar was
 * never counted there. A section is the path's first part (/radar, /magic, /p, /en/radar…); null for none.
 */
export function sectionOf(path = "") {
  const parts = String(path || "").split("?")[0].split("/").filter(Boolean);
  if (!parts.length) return "/";
  const head = parts[0] === "en" && parts[1] ? `en/${parts[1]}` : parts[0];
  return /^[a-z0-9][a-z0-9/-]{0,30}$/i.test(head) ? `/${head.toLowerCase()}` : null;
}

/** A section opened in this visit, recorded once per section per browser session. Never throws. */
export function trackPage(path) {
  try {
    if (typeof window === "undefined") return false;
    const s = sectionOf(path ?? window.location.pathname);
    if (!s) return false;
    const flag = `ll_page_${s}`;
    try {
      if (sessionStorage.getItem(flag)) return false;
      sessionStorage.setItem(flag, "1");
    } catch { /* private mode: still record once per page load */ }
    trackFunnel("page", s);
    return true;
  } catch {
    return false;
  }
}

/**
 * A visit, recorded once per browser session: the page it landed on and where
 * it came from (utm_* / cid, else the referrer's host; landingAttribution).
 * This is the "כניסות" count the owner reads (2026-11-03: until then only a
 * marketing-engine creative's landing was recorded, so real visitors were not
 * counted at all). A landing from a marketing-engine creative (cid mk_…) is
 * also recorded once per creative, which the engine's learning reads. No IP,
 * no personal data; crawlers and preview bots are not visits. Never throws.
 */
export function trackLanding() {
  try {
    if (typeof window === "undefined") return false;
    const cid = new URLSearchParams(window.location.search).get("cid") || "";
    const creative = /^mk_[A-Za-z0-9_-]{1,57}$/.test(cid);
    const flag = creative ? `ll_landing_${cid}` : VISIT_FLAG;
    try {
      if (sessionStorage.getItem(flag)) return false;
      sessionStorage.setItem(flag, "1");
      if (creative) sessionStorage.setItem(VISIT_FLAG, "1"); // the creative's landing is the session's visit
    } catch { /* private mode: still record once per page load */ }
    trackFunnel("landing", window.location.pathname);
    return true;
  } catch {
    return false;
  }
}
