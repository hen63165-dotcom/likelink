// The products the studio look is made for: the shop's listed products (the catalog copy merged with the live cloud,
// exactly what the build publishes, scripts/catalog/live-catalog.mjs), each with its store photos, cleanest first as
// the site already orders them (src/lib/v2/editorial.js imageCandidates). PILOT=n picks n across the shop's kinds.
import { readFileSync, writeFileSync } from "node:fs";
import { buildCatalog } from "../../catalog/live-catalog.mjs";
import { buildPublicGraph } from "../../../src/lib/publicDiscovery.js";
import { circleOf } from "../../../src/lib/homeShowcase.js";
import { imageCandidates } from "../../../src/lib/v2/editorial.js";

const snap = JSON.parse(readFileSync("public/snapshot/kv.json", "utf8"));
const { doc, live } = await buildCatalog(snap);
const keys = doc.keys || {};
const raw = new Map((keys["marketplace:products"] || []).map((p) => [p.id, p]));
const graph = buildPublicGraph({ products: keys["marketplace:products"] || [], marketers: keys["marketplace:marketers"] || [] });
const https = (u) => typeof u === "string" && /^https:\/\//.test(u);
const shape = (p) => ({
  id: p.id,
  kind: circleOf(p)?.en || p.category || "other",
  title: String(p.displayTitle || p.title || "").slice(0, 80),
  photos: [...new Set([...(Array.isArray(p.images) ? p.images : []), p.image].filter(https))].slice(0, 6),
  shown: imageCandidates(p).filter(https)[0] || null,
});
let list = graph.products.map((g) => shape({ ...(raw.get(g.id) || {}), ...g })).filter((p) => p.photos.length);
// A product on a showcase that the shop no longer lists (the home's quick-check samples) is read from the copy itself.
const anyById = (id) => list.find((p) => p.id === id) || (raw.get(id) ? shape(raw.get(id)) : null);
// ONLY=id,id: exactly these products, first (the owner, 30.11: "the bracelet is not clear in the pictures").
const only = String(process.env.ONLY || "").split(",").map((x) => x.trim()).filter(Boolean);
const pilot = Number(process.env.PILOT || 0);
const also = String(process.env.ALSO || "").split(",").map((x) => x.trim()).filter(Boolean);
if (only.length) list = only.map(anyById).filter(Boolean);
else if (pilot) {
  const byKind = new Map();
  for (const p of list) byKind.set(p.kind, [...(byKind.get(p.kind) || []), p]);
  const out = [];
  for (let round = 0; out.length < pilot && round < 50; round++) for (const ps of byKind.values()) if (ps[round] && out.length < pilot) out.push(ps[round]);
  list = out;
}
for (const id of also) if (!list.some((p) => p.id === id)) { const p = anyById(id); if (p && p.photos.length) list.push(p); }
writeFileSync(process.argv[2] || "studio-products.json", JSON.stringify(list, null, 1));
console.log(`catalog: live ${live}; ${graph.products.length} listed; ${list.length} for the studio look (${[...new Set(list.map((p) => p.kind))].length} kinds)`);
