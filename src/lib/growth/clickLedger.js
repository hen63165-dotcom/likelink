// 🖱️ The channel's real clicks (the owner, 9.12: "one confirmed purchase in 30 days is too slow a signal; count real
// clicks before the purchase, which post got the most presses in practice — on condition the count is real and never
// inflated"). Every product post's buy button opens LikeLink's own short address (/out/<post id>), which counts the
// press and forwards at once to the store link that post sent. Pure: no I/O; the door is api/_utils/outHandler.mjs.
//
// What counts as a click: a GET from a person's browser — never a crawler or a link-preview bot (BOT_UA, the funnel's
// own list, plus the preview bots of the messaging apps), and one press per visitor per post per Israel day (a visitor
// is 24 hex of SHA-256 over a daily salt, the address and the browser: no address, name or number is ever kept).
// What the report says: presses, distinct visitors, the first press after the post, and the store's own orders of
// that item in its 30-day order report (said as orders of the item in the window, never as orders the post caused).

export const CLICKS = Object.freeze({ keep: 400, perPost: 2000, days: 30 });
export const PREVIEW_UA = /bot\b|bot\/|crawl|spider|slurp|facebookexternalhit|embedly|headlesschrome|lighthouse|pagespeed|bingpreview|telegrambot|whatsapp|twitterbot|slackbot|discordbot|skypeuripreview|linkedinbot|pinterest|preview|python-requests|curl\/|wget|go-http-client|node-fetch|axios/i;
const POST_ID = /^[a-z]+_[a-z0-9]{4,12}_[a-z0-9]{1,12}$/;

/** A post id as the channel engine makes it (claimOf), else null. */
export function postIdOf(v) {
  const s = String(v || "").trim();
  return POST_ID.test(s) ? s : null;
}

/** A store link the door may forward to: the owner's tracked short link or an AliExpress item page, https only. */
export function forwardable(link) {
  const s = String(link || "");
  return /^https:\/\/s\.click\.aliexpress\.com\/e\/[A-Za-z0-9_-]+$/.test(s) || /^https:\/\/(?:[a-z]+\.)?aliexpress\.(?:com|us)\/item\/\d+\.html(?:\?[^\s]*)?$/.test(s) ? s : null;
}

/** A person's press, never a bot's, a preview's or a prefetch's. */
export function countable({ method = "GET", ua = "", purpose = "" } = {}) {
  if (String(method).toUpperCase() !== "GET") return false;
  if (/prefetch|preview/i.test(String(purpose || ""))) return false;
  const u = String(ua || "");
  return u.length >= 20 && !PREVIEW_UA.test(u);
}

/** The Israel day of a moment (UTC+2; the site's own day rule). */
export const israelDay = (t) => new Date(Number(t) + 2 * 3_600_000).toISOString().slice(0, 10);

/**
 * The ledger with one press added: { posts: { [postId]: { first, presses: [[t, visitor]] } } }. A second press by the
 * same visitor on the same post and day is kept out (never inflated). Returns { ledger, counted }.
 */
export function addPress(ledger, { postId, visitor, now = Date.now() } = {}) {
  const id = postIdOf(postId);
  const v = String(visitor || "").slice(0, 24);
  const base = ledger && typeof ledger === "object" && ledger.posts && typeof ledger.posts === "object" ? ledger : { posts: {} };
  if (!id || !/^[0-9a-f]{24}$/.test(v)) return { ledger: base, counted: false };
  const cur = base.posts[id] || { first: null, presses: [] };
  const day = israelDay(now);
  if (cur.presses.some(([t, who]) => who === v && israelDay(t) === day)) return { ledger: base, counted: false };
  const presses = [...cur.presses, [now, v]].slice(-CLICKS.perPost);
  const posts = { ...base.posts, [id]: { first: cur.first ?? now, presses } };
  // Keep the newest posts only (a bound on the server-only key).
  const ids = Object.keys(posts).sort((a, b) => (posts[b].first || 0) - (posts[a].first || 0)).slice(0, CLICKS.keep);
  return { ledger: { posts: Object.fromEntries(ids.map((k) => [k, posts[k]])) }, counted: true };
}

/**
 * One row per sent post, newest first: when it went out (the server's own time, kept at the send) and what the radar
 * measured at that moment, the presses at 1, 3 and 7 days and in all, distinct visitors, the hours to the first press,
 * and the item's orders in the store's 30-day order report.
 */
export function channelResults(history = [], ledger = {}, earnings = null, { now = Date.now() } = {}) {
  const items = earnings?.items && typeof earnings.items === "object" ? earnings.items : {};
  return (Array.isArray(history) ? history : [])
    .filter((h) => h && h.state === "SENT" && postIdOf(h.id))
    .map((h) => {
      const at = Date.parse(h.at);
      const presses = ledger?.posts?.[h.id]?.presses || [];
      const within = (d) => presses.filter(([t]) => t >= at && t - at <= d * 86_400_000).length;
      const first = presses.map(([t]) => t).filter((t) => t >= at).sort((a, b) => a - b)[0];
      const it = h.itemId ? items[String(h.itemId)] : null;
      return {
        post: h.id, at: h.at, ageDays: Number.isFinite(at) ? Math.floor((now - at) / 86_400_000) : null,
        itemId: h.itemId || null, title: h.title || null, lane: h.lane || null, trend: h.trend || null,
        atPost: h.snap || null, counted: Boolean(h.out),
        presses: { d1: within(1), d3: within(3), d7: within(7), all: presses.length },
        visitors: new Set(presses.map(([, v]) => v)).size,
        hoursToFirst: Number.isFinite(at) && Number.isFinite(first) ? Math.round((first - at) / 360_000) / 10 : null,
        itemOrders30d: it ? { orders: it.orders, estimatedCommission: it.estimatedCommission ?? null } : null,
      };
    })
    .sort((a, b) => String(b.at).localeCompare(String(a.at)));
}
