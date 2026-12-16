// LikeLink2's own social accounts. The site links to an account only once it
// really exists: the owner opens it (TikTok asks for her phone or e-mail), and
// then its handle goes here. Until then nothing links to a page that isn't
// there. The same list feeds the footer and the Organization JSON-LD
// `sameAs` in index.html (tests/tiktok.test.mjs keeps the two equal).
// TikTok: @likelink, opened by the owner on 2026-10-16 (a personal account:
// TikTok's business switch asked for company documents she doesn't have yet).
// Telegram: the deals channel @likelink_deals, opened by the owner on 2026-11-08
// (the Studio's AutoPilot posts to it through her bot).
export const SOCIAL_ACCOUNTS = Object.freeze({
  // 16.12, the owner: the @likelink link was wrong (no TikTok account is connected to her accounts); empty until hers.
  tiktok: Object.freeze({ handle: "", label: { he: "טיקטוק", en: "TikTok" }, url: (h) => `https://www.tiktok.com/@${h}` }),
  telegram: Object.freeze({ handle: "likelink_deals", label: { he: "טלגרם", en: "Telegram" }, url: (h) => `https://t.me/${h}` }),
});

/** The deals channel's public address ("" until it exists). */
export function telegramChannelUrl(accounts = SOCIAL_ACCOUNTS) {
  return socialProfiles(accounts).find((a) => a.network === "telegram")?.url || "";
}

const HANDLE = /^[A-Za-z0-9._]{2,24}$/;

/** The accounts that exist: [{ network, handle, url, label }]. */
export function socialProfiles(accounts = SOCIAL_ACCOUNTS) {
  return Object.entries(accounts)
    .filter(([, a]) => HANDLE.test(String(a?.handle || "")))
    .map(([network, a]) => ({ network, handle: a.handle, url: a.url(a.handle), label: a.label }));
}
