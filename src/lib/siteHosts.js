// The site's addresses (the owner, 6.12: "זה לא הדומיין שקניתי… עדיין מופיע הדומיין הישן"). likelink.ai is the
// address people see and share; likelink2.vercel.app keeps serving the whole site, and the passkey sign-ins are
// bound to it (Radar V2's RP id, frozen until 29.12), so the command room (/admin) and the V2 accounts
// (/v2-account) open there (vercel.json sends them from likelink.ai). The canonical origin of the pages
// (PRODUCTION_ORIGIN) moves with the radars' freeze, after 29.12 and her yes.
export const SITE_ORIGIN = "https://likelink.ai";
// The address search engines and AI agents are told (canonical, sitemaps, titles): likelink.ai from 16.12, the owner's
// yes. The frozen src/constants/domain.js keeps PRODUCTION_ORIGIN for the radars' own links; the old host forwards.
export const CANONICAL_ORIGIN = SITE_ORIGIN;
export const SIGNIN_ORIGIN = "https://likelink2.vercel.app";
export const SITE_HOSTS = Object.freeze(["likelink.ai", "www.likelink.ai", "likelink2.vercel.app"]);
