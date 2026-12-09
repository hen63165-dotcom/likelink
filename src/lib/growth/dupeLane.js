// ✨ The dupe lane (the owner, 6.12: "חייב למצוא דרך כן לפרסם דיופים כי זה מה שהולך וזה מה שמוכר", then "כן למסלול
// דיופים בכל קטגוריה ומוצר שיש בעולם ורק ברמה הכי גבוהה שקיימת מבחינת כל פרמטר מכירתי פרסומי ויזואלי").
//
// Why a lane of its own: the channel engine (channelEngine.js, frozen with the radar until 29.12, read only here)
// posts only a product whose market reads OPEN (her rule of 1.12: never a saturated product). A look everyone wants
// is by nature a look thousands of sellers copy, so on 6.12 36 of the engine's 46 candidates were refused as
// saturated and nothing went out. The lane takes exactly those look-alikes back, and only at the highest bar:
//
//   • a dupe only: the look of a style the radar measures (match DUPE) or the best-selling look-alike of a brand wave
//     in any category (brand_look: brandWaves.js altPick, no brand name, character or logo in its title);
//   • legal, always: every gate of the engine except the market's own (photo from the store, her own affiliate link,
//     no brand name, no unlisted kind, a fresh measurement, growth beyond counting noise, satisfaction, the photo
//     showing the kind) — and in the runner the store's identity check, the guard's blocklist and one clean photo;
//   • hot now, above the engine's own bar: orders rising ≥ +20% a week (the engine: +10%), ≥ 500 orders in 30 days
//     (the engine: 300), the engine's heat and buy scores above its bar;
//   • a worthwhile price: within 25% of the cheapest seller the radar found rising for the same look;
//   • ≥ 95% satisfaction read from the store right before the post (the runner);
//   • at most two a day (Israel time), after the main lane: a find the market has not saturated always goes first.
// The post says "דיופ ללוק …" (channelCard.js); it never says the market is open. Pure: no network.

import { candidatesFrom, rankCandidates, rejectionOf } from "./channelEngine.js";

export const DUPE_LANE = Object.freeze({
  version: "dupe-1.0",
  minWeekPct: 20,
  minOrders: 500,
  maxOverCheapest: 1.25,
  perDay: 4, // 9.12, the owner: the channel is dupes only ("כל דיופ בעולם שהוא טרנד חם ולהיט"); was 2
  markets: Object.freeze(["SATURATED", "BUZZ"]), // OPEN goes through the main lane; UNMEASURED never posts
  satAtSend: Object.freeze(["95+", "97+"]),
});

/** A look-alike: a style look the radar measures, or a brand wave's legal look-alike. */
export const isDupe = (c) => c?.source === "brand_look" || c?.match?.label === "DUPE";

const israelDay = (ms) => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jerusalem", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(ms));

/** Why a candidate stays out of the dupe lane (a named reason), or null when it may be scored. */
export function dupeRejection(c = {}, { now = Date.now(), rules = DUPE_LANE } = {}) {
  if (!isDupe(c)) return "not_a_dupe";
  const m = c.market?.state;
  if (m === "OPEN") return "main_lane";
  if (!rules.markets.includes(m)) return "market_unmeasured";
  // Every gate of the engine but the market's: the same rule set, read only.
  const rest = rejectionOf({ ...c, market: { state: "OPEN" } }, { now });
  if (rest) return rest;
  const e = c.evidence || {};
  if (!(e.weekPct >= rules.minWeekPct)) return "dupe_not_hot_enough";
  if (!(e.after >= rules.minOrders)) return "dupe_too_few_orders";
  if (c.quality?.sat && !rules.satAtSend.includes(c.quality.sat)) return "dupe_low_satisfaction";
  const s = c.sellers;
  if (s?.compared >= 2 && s.cheapest > 0 && c.price?.value > 0 && c.price.value > s.cheapest * rules.maxOverCheapest) return "dupe_price_above_cheapest";
  return null;
}

/**
 * The lane's plan from the latest board: { ranked, rejected, counts }. A passing candidate keeps what its market
 * read (`was`) and carries `lane: "dupe"`; the engine's scores and bar rank it exactly like the main lane.
 */
export function dupePlan(board = null, products = [], { now = Date.now(), siteOrigin = "", rules = DUPE_LANE } = {}) {
  const all = candidatesFrom(board, products, { now, siteOrigin });
  const pass = [];
  const rejected = [];
  for (const c of all) {
    if (!isDupe(c)) continue;
    const why = dupeRejection(c, { now, rules });
    if (why) { rejected.push({ source: c.source, itemId: c.itemId || null, title: String(c.title || "").slice(0, 80), trend: c.trend?.key || null, weekPct: c.evidence?.weekPct ?? null, reason: why }); continue; }
    // The market is never shown in a post; for the engine's scoring it passes as read, with what it really was.
    pass.push({ ...c, lane: "dupe", market: { state: "OPEN", lane: "dupe", was: c.market?.state || null } });
  }
  const r = rankCandidates(pass, { now });
  const ranked = r.ranked.map((c) => ({ ...c, lane: "dupe" }));
  return {
    ranked,
    rejected: [...rejected, ...r.rejected],
    counts: { dupes: all.filter(isDupe).length, passed: pass.length, ranked: ranked.length },
    version: rules.version,
  };
}

/** How many dupe posts the channel sent (or holds a claim for) on this Israel day. */
export function dupesToday(history = [], { now = Date.now() } = {}) {
  const today = israelDay(now);
  return (Array.isArray(history) ? history : []).filter((e) => e && e.lane === "dupe" && (e.state === "SENT" || e.state === "CLAIMED") && israelDay(Date.parse(e.at || "") || 0) === today).length;
}

/** The store's satisfaction at send time is good enough for a dupe (read right before the post). */
export const dupeSatisfied = (facts, { rules = DUPE_LANE } = {}) => Boolean(facts && rules.satAtSend.includes(facts.sat));
