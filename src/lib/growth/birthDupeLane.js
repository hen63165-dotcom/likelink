// 👶→🛍️ The channel's side of the hunter's birth dupes (the owner, 7.12). The hunter (the hunter's birthDupe.js) finds a
// newborn thing's clean look-alike and measures its orders over days; from main it writes the ready ones to the server
// (kv `hunter:birth-dupes`, op=birth-dupes). This file turns one into the channel engine's candidate. The site never
// loads the hunter's code (its zero-touch rule): the two meet only through that kv row.
/**
 * A ready dupe as the channel engine's candidate (selectNext / claimOf / dealsPost read these fields). The store's
 * Hebrew title, price and satisfaction are read again at send time (aliexpressItemFacts); the link is her own short
 * link made then. `lane: "dupe"` says "דיופ ללוק" in the post; it never says the market is open.
 */
export function channelCandidate(d = {}) {
  const id = String(d.itemId || "");
  if (!/^\d{6,20}$/.test(id)) return null;
  return {
    source: "birth_dupe", lane: "dupe", itemId: id, title: String(d.title || "").slice(0, 160), image: d.image || null,
    keys: [`item:${id}`], trend: { key: `birth:${String(d.birth || id).slice(0, 60)}` },
    link: `https://www.aliexpress.com/item/${id}.html`, linkKind: "store",
    evidence: { weekPct: Number.isFinite(d.weekPct) ? d.weekPct : null, after: Number.isFinite(d.orders) ? d.orders : null },
    heat: { score: null }, buy: { score: null }, of: 1,
  };
}

/**
 * A trend-shelf dupe of the morning (kv `shelf:dupes`, op=shelf-dupes; the owner, 9.12) as the channel engine's
 * candidate: the same fields as a birth dupe, its trend the look itself, so two posts in a row are two looks.
 */
export function shelfCandidate(d = {}) {
  const c = channelCandidate(d);
  if (!c) return null;
  const look = String(d.look || "").replace(/[^a-z0-9-]/gi, "").slice(0, 40);
  return { ...c, source: "shelf_dupe", trend: { key: `look:${look || c.itemId}` }, lookHe: d.lookHe ? String(d.lookHe).slice(0, 60) : null };
}
