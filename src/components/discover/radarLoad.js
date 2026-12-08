// The radar's board, read once for every page that needs it (/radar, /radar-pro, /magic).
// Kept apart from radar.jsx so the magic button's page loads without the radar page's code
// (AURA phase 1, code splitting). radar.jsx re-exports all three names, so every older import
// keeps working. The behaviour is the one radar.jsx had: the same server door, the same
// sanitizer, the same public fallbacks.
import { BASE } from "../../lib/basePath.js";
import { sanitizeBoard } from "../../lib/growth/radarBoard.js";
import { sparesCloud } from "../../lib/automation.js";
import { getSessionToken } from "../../lib/auth.js";

export const RADAR_BOARD_HOME = "https://hen63165-dotcom.github.io/likelink/radar/board.json";

/** The board: the site's own address first (proxied to GitHub Pages), then GitHub Pages itself.
 *  Untrusted input from another host: only what sanitizeBoard keeps is ever rendered. */
/** The server's last answer about this visitor's access (radarGate.boardAccess), for the page. */
export let radarAccess = null;
export async function loadBoard() {
  // The server first (radarGate.js): the full board during the launch trial, her own trial or her
  // subscription; a 402 brings the teaser and why (sign in for a trial / subscribe). Our own
  // automated checks read the public file instead (src/lib/automation.js: the cloud's egress).
  if (!sparesCloud()) try {
    const token = await getSessionToken().catch(() => null);
    const res = await fetch("/api/store?mode=radar-board", { cache: "no-store", headers: token ? { Authorization: `Bearer ${token}` } : {} });
    if (res.ok || res.status === 402) {
      const body = await res.json();
      radarAccess = res.ok ? { reason: body?.access || "open", daysLeft: Number.isFinite(body?.daysLeft) ? body.daysLeft : null } : { reason: body?.error === "subscription_required" ? "subscription_required" : "sign_in_for_trial", trialDays: Number(body?.trialDays) || 7 };
      const doc = sanitizeBoard(res.ok ? body?.board : body?.teaser);
      if (doc) return doc;
    }
  } catch { /* no server answer: the public file */ }
  const urls = [...new Set([typeof location !== "undefined" ? `${location.origin}${BASE}/radar/board.json` : "", RADAR_BOARD_HOME].filter(Boolean))];
  for (const url of urls) {
    try {
      const res = await fetch(url, { cache: "no-cache" });
      if (!res.ok) continue;
      const doc = sanitizeBoard(await res.json());
      if (doc) return doc;
    } catch { /* an SPA fallback page or a network error: try the next address */ }
  }
  return null;
}
