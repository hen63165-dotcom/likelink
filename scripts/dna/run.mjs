// 🧬 Product DNA on the radar's real new-listings pool (read only).
//   node scripts/dna/run.mjs <dir of the radar's unpacked state> [out dir]
// Reads fresh.json (the pool), embeds.json (title vectors) and look-embeds.json (photo vectors) as the
// radar left them; writes nothing there. With DNA_PHOTOS=1 it reads the store photos (the CDN's small
// size, never the store's API) of listings whose words match another's and whose picture was not read,
// with the radar's own picture loader, up to DNA_PHOTO_MAX. The log prints counts only: never a title,
// an item number or a link. The matches and identities go to the out dir (kept on the runner only).
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { evidenceOf } from "../../dna/lib/evidence.js";
import { DNA, VERDICTS, candidatePairs, matchPair } from "../../dna/lib/match.js";
import { identitiesOf } from "../../dna/lib/cluster.js";

const readJson = (p, d) => { try { return JSON.parse(readFileSync(p, "utf8")); } catch { return d; } };
const unpack = (s) => { const b = Buffer.from(String(s || ""), "base64"); return Array.from(new Int8Array(b.buffer, b.byteOffset, b.length), (x) => x / 127); };
const vectors = (cache) => Object.fromEntries(Object.entries(cache?.vecs && typeof cache.vecs === "object" ? cache.vecs : {}).map(([id, s]) => [id, unpack(s)]).filter(([, v]) => v.length));

export async function runDna(dir, { out = null, photos = process.env.DNA_PHOTOS === "1", photoMax = Number(process.env.DNA_PHOTO_MAX) || 800, log = console.log, loadPhotos = null } = {}) {
  const pool = readJson(join(dir, "fresh.json"), {});
  const listings = Object.values(pool).filter((e) => e && /^\d{6,20}$/.test(String(e.id)) && e.title);
  const records = listings.map((e) => evidenceOf(e));
  const byId = new Map(records.map((r) => [r.id, r]));
  const vec = { title: vectors(readJson(join(dir, "embeds.json"), {})), photo: vectors(readJson(join(dir, "look-embeds.json"), {})) };
  log(`dna ${DNA.ruleset}: listings ${records.length} · title vectors ${Object.keys(vec.title).length} · photo vectors ${Object.keys(vec.photo).length} · with a store id ${records.filter((r) => r.shop).length} · with a price ${records.filter((r) => r.price).length}`);

  const pairs = candidatePairs(records);
  const judge = () => pairs.map(([x, y]) => matchPair(byId.get(x), byId.get(y), vec)).filter(Boolean);
  let matches = judge();
  const tally = (ms) => Object.fromEntries(VERDICTS.map((v) => [v, ms.filter((m) => m.verdict === v).length]));
  log(`dna: candidate pairs ${pairs.length} · kept ${matches.length} · ${Object.entries(tally(matches)).map(([k, v]) => `${k} ${v}`).join(", ")}`);

  if (photos) {
    const want = new Set();
    for (const m of matches) if (m.verdict === "UNKNOWN" && /picture unread/.test(m.why)) for (const id of [m.a, m.b]) if (!vec.photo[id] && pool[id]?.image) want.add(id);
    const todo = [...want].slice(0, photoMax).map((id) => ({ id, image: pool[id].image }));
    let read = 0, failed = 0;
    if (todo.length) {
      try {
        const load = loadPhotos || (await import("../catalog/radar-embed.mjs")).poolImageVectors;
        const r = await load(todo, {}, { max: photoMax, budgetMs: 600_000 });
        for (const [id, v] of Object.entries(r.vectors || {})) { vec.photo[id] = v; read++; }
        failed = r.failed || 0;
      } catch (e) { log(`dna: photo reading unavailable (${String(e?.message || e).slice(0, 80)})`); }
    }
    matches = judge();
    log(`dna: photos wanted ${want.size} · asked ${todo.length} · read ${read} · failed ${failed} · after the photos: ${Object.entries(tally(matches)).map(([k, v]) => `${k} ${v}`).join(", ")}`);
  }

  // What Radar 2's rule would join on words alone (an exact normalised title), judged by both families.
  const exact = matches.filter((m) => m.evidence[0].value === "exact");
  log(`dna: pairs with the exact same title ${exact.length} · ${Object.entries(tally(exact)).map(([k, v]) => `${k} ${v}`).join(", ")}`);
  const whys = {};
  for (const m of matches) whys[`${m.verdict}: ${m.why}`] = (whys[`${m.verdict}: ${m.why}`] || 0) + 1;
  for (const [k, v] of Object.entries(whys).sort((a, b) => b[1] - a[1])) log(`dna:   ${k} — ${v}`);

  const first = Object.fromEntries(listings.map((e) => [String(e.id), e.first || ""]));
  const ids = identitiesOf(matches, { first });
  const sizes = Object.values(ids.identities).map((g) => g.members.length + 1);
  const stores = Object.values(ids.identities).filter((g) => new Set([g.founder, ...g.members.map((m) => m.id)].map((id) => byId.get(id)?.shop).filter(Boolean)).size > 1).length;
  log(`dna: identities with more than one listing ${sizes.length} · listings in them ${sizes.reduce((s, n) => s + n, 0)} · the biggest ${sizes.length ? Math.max(...sizes) : 0} · across different stores ${stores} · variant links ${ids.variants.length} · joins refused (not with the founder) ${ids.refused}`);
  log("dna: precision and recall are unmeasured until pairs are labelled by eye (dna/lib/eval.js, the gate dna-gate-1); nothing here reaches a radar");

  if (out) {
    mkdirSync(out, { recursive: true });
    writeFileSync(join(out, "dna.json"), JSON.stringify({ ruleset: DNA.ruleset, day: new Date().toISOString().slice(0, 10), matches, identities: ids.identities, variants: ids.variants }));
  }
  return { listings: records.length, pairs: pairs.length, tally: tally(matches), identities: sizes.length, matches };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const dir = process.argv[2];
  if (!dir) { console.error("usage: node scripts/dna/run.mjs <state dir> [out dir]"); process.exit(2); }
  await runDna(dir, { out: process.argv[3] || null });
}
