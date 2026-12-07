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
