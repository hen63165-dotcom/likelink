// The saved products the public graph can show, newest saved first, each once, at most `max`.
// `favorites` is MarketplaceContext's list of product ids (kept on this device); an id the graph no longer lists is
// left out, never shown as an empty row. Pure: the header's heart (AuraDrawers.jsx) and its test read it.
export function savedProducts(favorites, graph, max = 30) {
  if (!graph?.byId) return [];
  const out = [];
  for (const id of [...(Array.isArray(favorites) ? favorites : [])].reverse()) {
    const p = graph.byId.get(id);
    if (p && !out.includes(p)) out.push(p);
    if (out.length >= max) break;
  }
  return out;
}
