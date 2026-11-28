// 🎥 The first creators (the owner, 22.11: "exactly the way the squishy was found, for every product,
// before it is a hit"). The worldwide check that day traced the squishy's path: Chinese factories sold
// it on the marketplaces first (the radar already reads their orders), then English-speaking bloggers
// showed what they had bought there in "haul" videos (late 2023), then a YouTuber said it was becoming a
// TikTok trend (16.8.2024), and only in 2026 did the trade reports (Faire, search surveys) name it. None
// of the big trend companies we checked had named it before. The radar now reads that second step every
// morning, through the official YouTube Data API with the owner's own free key: the newest haul and
// "finds" videos, the two-word product phrases in their titles and descriptions, and how many different
// channels show each phrase this week against the week before. A phrase that 3+ channels started to
// show, that AliExpress sells (3+ matching items, 300+ orders together), and that is no brand, unlisted
// kind or holiday, joins the radar as a trial concept, so the stages, the world gap and the sealed calls
// measure it from the next morning. Counts and phrases only; no video text is kept. Pure: the runner reads.

import { hasBrandName, isNotListedKind } from "./deals.js";
import { covered, phrasesOf } from "./radarDiscovery.js";
import { isSeasonal } from "./freshRisers.js";

export const HAULS = Object.freeze({
  // The squishy came from China and exploded in Korea before the West knew it: the first English videos
  // about Asia's finds are the earliest window the radar can read (22.11). 12 searches = 1,200 quota units.
  queries: Object.freeze(["aliexpress haul", "temu haul", "aliexpress finds", "temu finds", "amazon finds", "tiktok made me buy it",
    "daiso haul", "korea haul", "olive young haul", "japan haul", "taobao haul", "douyin finds"]),
  // YouTube Shorts (videos under 4 minutes): where TikTok's creators post the same clips, the closest open
  // door to TikTok, which has none (22.11, the owner: "without my help, automatically"). 4 searches, 400 units.
  shortQueries: Object.freeze(["tiktok made me buy it", "amazon finds", "temu finds", "aliexpress finds"]),
  days: 2, // each morning reads the videos of the last two days (the windows overlap; channels are counted once)
  minChannels: 3, // different channels that showed the phrase in the last 7 days
  keepDays: 21,
  perDay: 6, // phrases checked on AliExpress a run
  minItems: 3,
  minOrders: 300,
});

const API = "https://www.googleapis.com/youtube/v3";

/** The newest videos for one haul search (snippet: title and description; 100 quota units). */
export function haulSearchUrl(q, { key, now = Date.now(), days = HAULS.days, short = false } = {}) {
  const after = new Date(now - days * 86_400_000).toISOString().replace(/\.\d{3}Z$/, "Z");
  const p = new URLSearchParams({ part: "snippet", type: "video", q, publishedAfter: after, maxResults: "50", order: "date", relevanceLanguage: "en", ...(short ? { videoDuration: "short" } : {}), key: String(key || "") });
  return `${API}/search?${p}`;
}

/** A search answer's videos (null when it is no search answer). */
export function haulVideos(answer) {
  if (!answer || !Array.isArray(answer.items)) return null;
  return answer.items
    .map((i) => ({ id: i?.id?.videoId, channel: i?.snippet?.channelId, text: `${i?.snippet?.title || ""} ${String(i?.snippet?.description || "").slice(0, 300)}` }))
    .filter((v) => typeof v.id === "string" && typeof v.channel === "string" && v.channel);
}

// The haul's own vocabulary: says how the video was made, never what was bought.
const HAUL_WORDS = new Set(`haul hauls aliexpress temu amazon shein daiso olive young korea korean japan japanese taobao douyin china chinese seoul tokyo
finds find tiktok made buy bought buying unboxing review reviews
must have haves worth viral products links link part episode shopping order ordered orders try trying tried test testing honest
cheap dupes dupe under dollar dollars things stuff favorites favourites wishlist storefront code coupon discount affiliate
subscribe channel video videos shorts short vlog today week month 2025 2026 2027 here what this that these those you your`.split(/\s+/));

// A video description's own furniture (26.11's run: "https www", "download app", "search bar", "friday
// deals", "temufinds temuhaul" rose as phrases — links, app pitches and hashtags, never a product).
const PROMO_WORDS = new Set(`http https www com net org io app apps download install search bar code codes promo
deal deals sale sales friday black cyber monday prime day off percent free shipping link links bio description
follow instagram facebook pinterest snapchat youtube twitter telegram whatsapp discord website site store shop
shops page click below above comment comments like share save fyp foryou foryoupage trend trending
new newest latest best top favorite favourite gift gifts idea ideas christmas asmr satisfying relaxing sound sounds
unlock unlocked bundle bundles user users only check out now get got use using try buy bought order ordered
para digo que los las con por una del el la en de com sem mais muito
amp quot nbsp apos welcome getting ready`.split(/\s+/));
// 28.11's run, after 26.11's words: "unlock bundle", "users only", "check out" and "digo para" (an app's
// "new users only" pitch and Spanish/Portuguese descriptions) rose as phrases; and phrases stored before
// a word joined the list kept rising from the state. Every stored phrase is filtered again by today's
// rules (`keepsPhrase`), and with the year's listing vocabulary a phrase must end in a product word.
const HASHTAG_PART = /temu|haul|aliexpress|amazon|shein|tiktok|fyp|daiso|taobao|douyin|oliveyoung/;

/** The product phrases one video shows (two adjacent meaningful words, without the haul's own words). */
export function videoPhrases(text = "") {
  // YouTube's API sends titles HTML-escaped ("&amp;", "&#39;"): an entity is markup, never a word
  // (28.11's main run had "amp welcome" rising). Escaped quotes stay apostrophes; the rest is a break.
  const unescaped = String(text || "").replace(/&#0*39;|&apos;/gi, "'").replace(/&(?:#\d+|#x[0-9a-f]+|[a-z]+);/gi, " ");
  const noLinks = unescaped.toLowerCase().replace(/\b(?:https?:\/\/|www\.)\S+/g, " ").replace(/#\S+/g, " ");
  const clean = noLinks.split(/[^a-z0-9']+/).filter((w) => w && !HAUL_WORDS.has(w) && !PROMO_WORDS.has(w) && !HASHTAG_PART.test(w) && !/\d/.test(w)).join(" ");
  return [...phrasesOf(clean)];
}

/** A stored phrase still passes today's word rules (the same filter a video's text goes through). */
export const keepsPhrase = (phrase) => videoPhrases(phrase).includes(String(phrase || ""));

/** Today's channels per phrase merged into the kept days (state: phrase → day → channel ids). */
export function mergeHauls(state = {}, videos = [], today, { rules = HAULS } = {}) {
  const out = {};
  const oldest = new Date(Date.parse(`${today}T00:00:00Z`) - rules.keepDays * 86_400_000).toISOString().slice(0, 10);
  for (const [phrase, days] of Object.entries(state || {})) {
    if (!keepsPhrase(phrase)) continue;
    const kept = Object.fromEntries(Object.entries(days || {}).filter(([d]) => d >= oldest));
    if (Object.keys(kept).length) out[phrase] = kept;
  }
  for (const v of Array.isArray(videos) ? videos : []) {
    for (const p of videoPhrases(v.text)) {
      const day = (out[p] ||= {});
      const list = (day[today] ||= []);
      if (!list.includes(v.channel) && list.length < 50) list.push(v.channel);
    }
  }
  return out;
}

const channelsIn = (days, from, to) => new Set(Object.entries(days || {}).filter(([d]) => d > from && d <= to).flatMap(([, ch]) => ch));

/** The phrases that more channels started to show: this week's channels against the week before. */
export function haulRisers(state = {}, today, { concepts = [], vocab = null, rules = HAULS } = {}) {
  const day = (n) => new Date(Date.parse(`${today}T00:00:00Z`) - n * 86_400_000).toISOString().slice(0, 10);
  // The year's listing vocabulary (shopSignal.productVocab of the fresh pool's titles): when it is
  // big enough to judge, a phrase names a product only when its last word is one of its words.
  const words = vocab instanceof Set && vocab.size >= 50 ? vocab : null;
  const rows = [];
  for (const [phrase, days] of Object.entries(state || {})) {
    if (!keepsPhrase(phrase)) continue;
    if (words && !words.has(phrase.split(" ").at(-1))) continue;
    const now = channelsIn(days, day(7), today);
    if (now.size < rules.minChannels) continue;
    const before = channelsIn(days, day(14), day(7));
    if (now.size <= before.size) continue;
    if (hasBrandName(phrase) || isNotListedKind(phrase) || isSeasonal(phrase) || covered(phrase, concepts)) continue;
    rows.push({ phrase, channels: now.size, before: before.size });
  }
  return rows.sort((a, b) => b.channels - a.channels || b.channels - b.before - (a.channels - a.before) || (a.phrase < b.phrase ? -1 : 1));
}

/** Does AliExpress sell it? Items whose title holds every word of the phrase, and their orders together. */
export function haulOnStore(phrase, items = [], { rules = HAULS } = {}) {
  const words = String(phrase || "").split(" ").map((w) => w.replace(/(?:es|s)$/, "")).filter(Boolean);
  const match = (Array.isArray(items) ? items : []).filter((x) => { const t = String(x?.title || "").toLowerCase(); return words.every((w) => t.includes(w)); });
  const orders = match.reduce((s, x) => s + (Number(x.orders) || 0), 0);
  return { ok: match.length >= rules.minItems && orders >= rules.minOrders, items: match.length, orders };
}
